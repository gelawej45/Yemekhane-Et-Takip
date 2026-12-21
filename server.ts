import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

const ALLOWED_OCR_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);

const MAX_BASE64_LENGTH = 11_000_000; // ~8 MB raw file

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '14mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.get('/.well-known/assetlinks.json', (_req, res) => {
    const pkg = process.env.TWA_PACKAGE_NAME?.trim();
    const rawFingerprints = process.env.TWA_SHA256_FINGERPRINT?.trim();
    if (!pkg || !rawFingerprints) {
      res.status(200).json([]);
      return;
    }
    const sha256_cert_fingerprints = rawFingerprints
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    res.setHeader('Content-Type', 'application/json');
    res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: pkg,
          sha256_cert_fingerprints,
        },
      },
    ]);
  });

  app.post('/api/ocr', async (req, res) => {
    try {
      const { base64Data, mimeType, hintModule } = req.body ?? {};

      if (typeof base64Data !== 'string' || typeof mimeType !== 'string') {
        res.status(400).json({ error: 'Dosya verisi veya MIME türü eksik.' });
        return;
      }

      const normalizedMime = mimeType.toLowerCase().trim();
      if (!ALLOWED_OCR_MIMES.has(normalizedMime)) {
        res.status(400).json({
          error: 'Desteklenmeyen dosya türü. Sadece JPG, PNG, WebP veya PDF yükleyin.',
        });
        return;
      }

      const cleanedBase64 = base64Data.includes(',')
        ? base64Data.slice(base64Data.indexOf(',') + 1).trim()
        : base64Data.trim();

      if (!cleanedBase64 || cleanedBase64.length > MAX_BASE64_LENGTH) {
        res.status(400).json({
          error: 'Dosya boyutu çok büyük (maksimum 8 MB) veya boş.',
        });
        return;
      }

      if (!/^[A-Za-z0-9+/=\s]+$/.test(cleanedBase64)) {
        res.status(400).json({ error: 'Geçersiz base64 dosya içeriği.' });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'OCR servisi için GEMINI_API_KEY tanımlı değil. Lütfen Settings > Secrets panelinden API anahtarınızı kontrol edin.',
        });
        return;
      }

      const contentBlock =
        normalizedMime === 'application/pdf'
          ? {
              type: 'document' as const,
              mime_type: normalizedMime,
              data: cleanedBase64,
            }
          : {
              type: 'image' as const,
              mime_type: normalizedMime,
              data: cleanedBase64,
            };

      const safeHint = typeof hintModule === 'string' ? hintModule.slice(0, 40) : 'genel';

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Sen Türkçe yemekhane ve et deposu belgelerini (irsaliye, fatura, stok sayım listesi, teslimat fişi, reçete tablosu) okuyan hassas bir OCR asistanısın. Tüm metni oku, ürün satırlarını, miktarları (kg cinsinden sayı), birim fiyatları (TL cinsinden sayı), varsa SKT (YYYY-MM-DD), parti/lot no, irsaliye no, tedarikçi firma adını ve belge tarihini (YYYY-MM-DD) çıkar. Emin olmadığın alanları uydurma, boş bırak.',
        input: [
          contentBlock,
          {
            type: 'text',
            text: `Bu belgeyi Türkçe OCR ile analiz et ve yapılandırılmış JSON olarak döndür (hedef modül: ${safeHint}). Ürün miktarlarını kilogram (kg) sayı olarak ver.`,
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              documentType: {
                type: 'string',
                enum: ['irsaliye', 'fatura', 'liste', 'diger'],
              },
              waybillNo: { type: 'string' },
              supplier: { type: 'string' },
              date: { type: 'string' },
              totalAmountTry: { type: 'number' },
              items: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    quantityKg: { type: 'number' },
                    unitPriceTry: { type: 'number' },
                    expiryDate: { type: 'string' },
                    lotNo: { type: 'string' },
                  },
                  required: ['name', 'quantityKg'],
                },
              },
              rawText: { type: 'string' },
              notes: { type: 'string' },
            },
            required: ['documentType', 'items', 'rawText'],
          },
        },
        store: false,
      });

      const rawOutput = interaction.output_text?.trim();
      if (!rawOutput) {
        res.status(502).json({
          error: 'Belgeden metin çıkarılamadı. Lütfen daha net bir görsel veya PDF deneyin.',
        });
        return;
      }

      const parsed = JSON.parse(rawOutput);
      res.json({ ok: true, result: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
        res.status(429).json({
          error: 'OCR kotası geçici olarak doldu. Lütfen biraz bekleyip tekrar deneyin.',
        });
        return;
      }
      if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
        res.status(403).json({
          error: 'API anahtarı geçersiz veya yetkisiz. Settings > Secrets panelinden kontrol edin.',
        });
        return;
      }
      console.error('OCR route error:', msg);
      res.status(500).json({
        error: 'Belge okunurken beklenmedik bir hata oluştu.',
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Yemekhane Pro server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
