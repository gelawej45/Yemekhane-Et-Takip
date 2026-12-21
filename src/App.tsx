import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Lock,
  LogOut,
  Menu,
  Moon,
  PackagePlus,
  Sun,
  UtensilsCrossed,
} from 'lucide-react';
import { CompassWheel } from './components/CompassWheel';
import { ExitConfirmModal } from './components/ExitConfirmModal';
import { HeaderStatusBar } from './components/HeaderStatusBar';
import { BrandEmblem } from './components/icons/BrandEmblem';
import { ArsivView } from './components/modules/ArsivView';
import { CariView } from './components/modules/CariView';
import { EkipmanView } from './components/modules/EkipmanView';
import { FireView } from './components/modules/FireView';
import { HakedisView } from './components/modules/HakedisView';
import { IrsaliyeView } from './components/modules/IrsaliyeView';
import { IsrafView } from './components/modules/IsrafView';
import { MalKabulView } from './components/modules/MalKabulView';
import { MaliyetView } from './components/modules/MaliyetView';
import { MutfakView } from './components/modules/MutfakView';
import { NumuneView } from './components/modules/NumuneView';
import { OcrView } from './components/modules/OcrView';
import { PanelView } from './components/modules/PanelView';
import { PersonelView } from './components/modules/PersonelView';
import { PlanlayiciView } from './components/modules/PlanlayiciView';
import { RadyoView } from './components/modules/RadyoView';
import { ReceteView } from './components/modules/ReceteView';
import { SayimView } from './components/modules/SayimView';
import { SicaklikView } from './components/modules/SicaklikView';
import { SiparisView } from './components/modules/SiparisView';
import { SistemView } from './components/modules/SistemView';
import { SktView } from './components/modules/SktView';
import { TabldotView } from './components/modules/TabldotView';
import { TedarikciView } from './components/modules/TedarikciView';
import { TemizlikView } from './components/modules/TemizlikView';
import { TransferView } from './components/modules/TransferView';
import { UrunlerView } from './components/modules/UrunlerView';
import { ZamanlayiciView } from './components/modules/ZamanlayiciView';
import { NavigationDrawer } from './components/NavigationDrawer';
import { RelatedModulesBar } from './components/RelatedModulesBar';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PinLockOverlay } from './components/PinLockOverlay';
import { PWAInstallButton } from './components/PWAInstallButton';
import { Toast, type ToastMessage } from './components/Toast';
import { MODULES } from './data/seed';
import { useInventoryStore } from './hooks/useInventoryStore';
import { useRadioPlayer } from './hooks/useRadioPlayer';
import type { CompassGroup, ModuleId } from './types/inventory';
import { computeStockSummary, formatKg } from './utils/inventoryLogic';
import { getDaysUntilExpiry, isTempOutOfRange } from './utils/proLogic';

const MOBILE_TABS: { id: ModuleId; label: string; icon: typeof BarChart3 }[] = [
  { id: 'panel', label: 'Panel', icon: BarChart3 },
  { id: 'mal-kabul', label: 'Kabul', icon: PackagePlus },
  { id: 'mutfak', label: 'Mutfak', icon: UtensilsCrossed },
  { id: 'recete', label: 'Reçete', icon: BookOpen },
];

export default function App() {
  const store = useInventoryStore();
  const radio = useRadioPlayer();
  const [activeModule, setActiveModule] = useState<ModuleId>('panel');
  const [activeGroup, setActiveGroup] = useState<CompassGroup>('depo');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [exitModalOpen, setExitModalOpen] = useState(false);
  const [exitedState, setExitedState] = useState<null | 'saved' | 'discarded'>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const [viewResetKey, setViewResetKey] = useState(0);
  const [timerPreset, setTimerPreset] = useState({
    minutes: 25,
    label: 'Mutfak Sayacı',
    key: 0,
  });
  const [isLocked, setIsLocked] = useState<boolean>(
    () =>
      Boolean(
        store.state.settings.pinEnabled &&
          store.state.settings.pinHash &&
          store.state.settings.pinSalt
      )
  );

  const bypassGuardRef = useRef(false);
  const exitTimerRef = useRef<number | null>(null);

  const isLightMode = store.state.settings.theme === 'light';

  // Sync light/dark theme attribute on document root
  useEffect(() => {
    document.documentElement.setAttribute(
      'data-theme',
      isLightMode ? 'light' : 'dark'
    );
  }, [isLightMode]);

  useEffect(() => {
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
    };
  }, []);

  const hasPin = Boolean(
    store.state.settings.pinEnabled &&
      store.state.settings.pinHash &&
      store.state.settings.pinSalt
  );

  const summary = useMemo(() => computeStockSummary(store.state), [store.state]);

  const sktAlertCount = useMemo(
    () =>
      store.state.lots.filter(
        (l) => l.remainingKg > 0 && getDaysUntilExpiry(l.expiryDate) <= 7
      ).length,
    [store.state.lots]
  );

  const tempAlertCount = useMemo(
    () => store.state.tempLogs.filter((t) => isTempOutOfRange(t)).length,
    [store.state.tempLogs]
  );

  const notify = useCallback((type: 'success' | 'error', text: string) => {
    setToast({ id: Date.now(), type, text });
  }, []);

  const handleSelectModule = useCallback(
    (id: ModuleId) => {
      setActiveModule(id);
      const def = MODULES.find((m) => m.id === id);
      if (def && (def.group === 'depo' || def.group === 'pro')) {
        setActiveGroup(def.group);
      }
      store.vibrate(8);
    },
    [store]
  );

  const handleStartTimer = useCallback(
    (minutes: number, label: string) => {
      setTimerPreset({ minutes, label, key: Date.now() });
      handleSelectModule('zamanlayici');
      notify('success', `${label} (${minutes} dk) zamanlayıcısı hazırlandı.`);
    },
    [handleSelectModule, notify]
  );

  // Guard Android Back button / browser back via history sentinel
  useEffect(() => {
    const sentinel = { yemekhaneGuard: true };
    if (!window.history.state?.yemekhaneGuard) {
      window.history.pushState(sentinel, '', window.location.href);
    }

    const handlePopState = () => {
      if (bypassGuardRef.current) return;
      window.history.pushState(sentinel, '', window.location.href);
      setDrawerOpen(false);
      setExitModalOpen(true);
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  // Warn browser tab close when session has unsaved/recent changes
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (bypassGuardRef.current) return;
      if (store.sessionChanges.count > 0) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [store.sessionChanges.count]);

  const performExit = useCallback(
    (mode: 'saved' | 'discarded') => {
      bypassGuardRef.current = true;
      setExitModalOpen(false);
      setDrawerOpen(false);
      radio.stop();

      if (mode === 'saved') {
        store.commitSession();
      } else {
        store.discardSessionChanges();
        setViewResetKey((k) => k + 1);
      }

      // Attempt real close for standalone TWA/PWA windows and Android back exit
      try {
        window.close();
      } catch {
        // Ignored by browser security policy in regular tabs
      }

      try {
        if (window.history.length > 2) {
          window.history.go(-2);
        }
      } catch {
        // Ignored if history navigation is restricted
      }

      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
      }
      exitTimerRef.current = window.setTimeout(() => {
        setExitedState(mode);
      }, 350);
    },
    [radio, store]
  );

  const handleConfirmExit = useCallback(() => {
    performExit('saved');
  }, [performExit]);

  const handleDiscardAndExit = useCallback(() => {
    performExit('discarded');
  }, [performExit]);

  const handleReopenApp = useCallback(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    bypassGuardRef.current = false;
    setExitedState(null);
    setActiveModule('panel');
    setActiveGroup('depo');
    try {
      window.history.pushState({ yemekhaneGuard: true }, '', window.location.href);
    } catch {
      // ignore
    }
  }, []);

  if (exitedState !== null) {
    return (
      <div className="min-h-dvh flex items-center justify-center p-6">
        <div className="surface-card rounded-3xl max-w-md w-full p-7 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-cyan-500/15 border border-cyan-400/35 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-8 h-8 text-cyan-300" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-bold text-white">Uygulama Kapatıldı</h1>
            <p className="text-sm text-slate-400 leading-relaxed">
              {exitedState === 'saved'
                ? 'Tüm verileriniz cihazınızda güvenle kaydedildi. Bu sekmeyi kapatabilir veya aşağıdan tekrar açabilirsiniz.'
                : 'Bu oturumdaki değişiklikler geri alındı ve form taslakları temizlendi.'}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2.5 justify-center pt-1">
            <button
              type="button"
              onClick={handleReopenApp}
              className="min-h-[44px] px-6 rounded-xl btn-cyan text-sm font-bold cursor-pointer"
            >
              Tekrar Aç
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderModule = () => {
    switch (activeModule) {
      case 'panel':
        return (
          <PanelView
            key={`panel-${viewResetKey}`}
            state={store.state}
            onNavigate={handleSelectModule}
            onApplyCount={store.applyCount}
            onReceiveStock={store.receiveStock}
            onNotify={notify}
          />
        );
      case 'urunler':
        return (
          <UrunlerView
            key={`ur-${viewResetKey}`}
            state={store.state}
            onSaveCatalogProduct={store.saveCatalogProduct}
            onDeleteCatalogProduct={store.deleteCatalogProduct}
            onAddOrder={store.addOrder}
            onNotify={notify}
          />
        );
      case 'mal-kabul':
        return (
          <MalKabulView
            key={`mk-${viewResetKey}`}
            state={store.state}
            onReceive={store.receiveStock}
            onNotify={notify}
          />
        );
      case 'mutfak':
        return (
          <MutfakView
            key={`mt-${viewResetKey}`}
            state={store.state}
            onDeduct={store.deductUsage}
            onNotify={notify}
          />
        );
      case 'irsaliye':
        return (
          <IrsaliyeView
            key={`ir-${viewResetKey}`}
            state={store.state}
            onSaveWaybill={store.saveWaybill}
            onNotify={notify}
          />
        );
      case 'sayim':
        return (
          <SayimView
            key={`sy-${viewResetKey}`}
            state={store.state}
            onApplyCount={store.applyCount}
            onNotify={notify}
          />
        );
      case 'planlayici':
        return (
          <PlanlayiciView
            key={`pl-${viewResetKey}`}
            state={store.state}
            onAddPlan={store.addPlan}
            onDeletePlan={store.deletePlan}
            onNotify={notify}
          />
        );
      case 'arsiv':
        return (
          <ArsivView
            key={`ar-${viewResetKey}`}
            state={store.state}
            onReceiveStock={store.receiveStock}
            onDeductUsage={store.deductUsage}
            onNotify={notify}
          />
        );
      case 'sistem':
        return (
          <SistemView
            key={`sys-${viewResetKey}`}
            state={store.state}
            onSaveCapacity={store.saveCapacity}
            onUpdateFacilityName={store.updateFacilityName}
            onToggleHaptics={store.toggleHaptics}
            onUpdatePinConfig={store.updatePinConfig}
            onLockNow={() => setIsLocked(true)}
            onAddProduct={store.addProduct}
            onImportBackup={store.importBackup}
            onResetAll={store.resetAllData}
            onNotify={notify}
          />
        );
      case 'skt':
        return (
          <SktView
            key={`skt-${viewResetKey}`}
            state={store.state}
            onAddLot={store.addLot}
            onUpdateRemaining={store.updateLotRemaining}
            onDeleteLot={store.deleteLot}
            onNotify={notify}
          />
        );
      case 'fire':
        return (
          <FireView
            key={`fire-${viewResetKey}`}
            state={store.state}
            onAddWasteLog={store.addWasteLog}
            onDeleteWasteLog={store.deleteWasteLog}
            onNotify={notify}
          />
        );
      case 'sicaklik':
        return (
          <SicaklikView
            key={`sic-${viewResetKey}`}
            state={store.state}
            onAddTempLog={store.addTempLog}
            onDeleteTempLog={store.deleteTempLog}
            onToggleHygiene={store.toggleHygieneCheck}
            onResetHygiene={store.resetHygieneChecks}
            onNotify={notify}
          />
        );
      case 'siparis':
        return (
          <SiparisView
            key={`sip-${viewResetKey}`}
            state={store.state}
            onAddOrder={store.addOrder}
            onAddBulkOrders={store.addBulkOrders}
            onUpdateOrderStatus={store.updateOrderStatus}
            onDeleteOrder={store.deleteOrder}
            onNotify={notify}
          />
        );
      case 'tedarikci':
        return (
          <TedarikciView
            key={`ted-${viewResetKey}`}
            state={store.state}
            onSaveSupplier={store.saveSupplier}
            onAddPrice={store.addSupplierPrice}
            onDeleteSupplier={store.deleteSupplier}
            onNotify={notify}
          />
        );
      case 'maliyet':
        return (
          <MaliyetView
            key={`mal-${viewResetKey}`}
            state={store.state}
            onNotify={notify}
          />
        );
      case 'recete':
        return (
          <ReceteView
            key={`rec-${viewResetKey}`}
            state={store.state}
            onSaveRecipe={store.saveRecipe}
            onDeleteRecipe={store.deleteRecipe}
            onAddToPlan={store.addPlan}
            onStartTimer={handleStartTimer}
            onNotify={notify}
          />
        );
      case 'ocr':
        return (
          <OcrView
            key={`ocr-${viewResetKey}`}
            state={store.state}
            onReceiveStock={store.receiveStock}
            onSaveWaybill={store.saveWaybill}
            onAddLot={store.addLot}
            onNotify={notify}
          />
        );
      case 'radyo':
        return (
          <RadyoView
            key={`rad-${viewResetKey}`}
            state={store.state}
            current={radio.current}
            playing={radio.playing}
            loading={radio.loading}
            volume={radio.volume}
            error={radio.error}
            onVolumeChange={radio.setVolume}
            onPlayStation={radio.playStation}
            onTogglePlay={radio.togglePlay}
            onStop={radio.stop}
            onToggleFavorite={store.toggleRadioFavorite}
            onNotify={notify}
          />
        );
      case 'zamanlayici':
        return (
          <ZamanlayiciView
            key={`tm-${timerPreset.key}-${viewResetKey}`}
            state={store.state}
            initialMinutes={timerPreset.minutes}
            initialLabel={timerPreset.label}
            currentStation={radio.current}
            radioPlaying={radio.playing}
            onNotify={notify}
          />
        );
      case 'tabldot':
        return (
          <TabldotView
            key={`tb-${viewResetKey}`}
            state={store.state}
            onSaveMenu={store.saveTabldotMenu}
            onDeleteMenu={store.deleteTabldotMenu}
            onMarkServed={store.markTabldotServed}
            onNotify={notify}
          />
        );
      case 'numune':
        return (
          <NumuneView
            key={`nm-${viewResetKey}`}
            state={store.state}
            onAddSample={store.addWitnessSample}
            onMarkDisposed={store.markWitnessSampleDisposed}
            onDeleteSample={store.deleteWitnessSample}
            onNotify={notify}
          />
        );
      case 'personel':
        return (
          <PersonelView
            key={`pr-${viewResetKey}`}
            state={store.state}
            onSaveStaff={store.saveStaffMember}
            onSetAttendance={store.setStaffAttendance}
            onDeleteStaff={store.deleteStaffMember}
            onNotify={notify}
          />
        );
      case 'temizlik':
        return (
          <TemizlikView
            key={`tmz-${viewResetKey}`}
            state={store.state}
            onAddTask={store.addCleaningTask}
            onToggleTask={store.toggleCleaningTask}
            onResetTasks={store.resetCleaningTasks}
            onDeleteTask={store.deleteCleaningTask}
            onNotify={notify}
          />
        );
      case 'ekipman':
        return (
          <EkipmanView
            key={`eq-${viewResetKey}`}
            state={store.state}
            onSaveAsset={store.saveEquipmentAsset}
            onUpdateStatus={store.updateEquipmentStatus}
            onDeleteAsset={store.deleteEquipmentAsset}
            onNotify={notify}
          />
        );
      case 'cari':
        return (
          <CariView
            key={`cr-${viewResetKey}`}
            state={store.state}
            onAddInvoice={store.addInvoice}
            onAddPayment={store.addInvoicePayment}
            onDeleteInvoice={store.deleteInvoice}
            onNotify={notify}
          />
        );
      case 'israf':
        return (
          <IsrafView
            key={`isr-${viewResetKey}`}
            state={store.state}
            onAddLog={store.addLeftoverLog}
            onDeleteLog={store.deleteLeftoverLog}
            onNotify={notify}
          />
        );
      case 'hakedis':
        return (
          <HakedisView
            key={`hk-${viewResetKey}`}
            state={store.state}
            onUpdateSettings={store.updateHakedisSettings}
            onNotify={notify}
          />
        );
      case 'transfer':
        return (
          <TransferView
            key={`trf-${viewResetKey}`}
            state={store.state}
            onAddLocation={store.addWarehouseLocation}
            onAddTransfer={store.addWarehouseTransfer}
            onUpdateStatus={store.updateTransferStatus}
            onDeleteTransfer={store.deleteWarehouseTransfer}
            onNotify={notify}
          />
        );
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <div className="w-full max-w-6xl mx-auto px-4 sm:px-6 pt-4 sm:pt-6 pb-24 lg:pb-10 flex-1">
        {/* Top App Bar — MENÜ on the LEFT matching left-opening drawer */}
        <header className="surface-card rounded-2xl sm:rounded-3xl px-3 sm:px-5 py-3 flex items-center justify-between gap-2 sm:gap-4 mb-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Menüyü aç"
              className="min-h-[38px] sm:min-h-[42px] px-3 sm:px-4 rounded-full border border-cyan-400/55 bg-cyan-500/8 text-cyan-300 text-xs sm:text-sm font-semibold tracking-wider hover:bg-cyan-500/18 hover:border-cyan-300 transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Menu className="w-4 h-4 shrink-0" />
              <span>MENÜ</span>
            </button>

            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-2xl bg-[#161e2e] border border-slate-700/60 flex items-center justify-center shrink-0">
              <BrandEmblem className="w-5 h-5 sm:w-7 sm:h-7" />
            </div>
            <div className="min-w-0">
              <h1 className="text-[14px] sm:text-xl font-bold text-white tracking-tight truncate">
                Yemekhane Pro
              </h1>
              <p className="text-[11px] sm:text-sm text-slate-400 whitespace-nowrap truncate">
                Et Takip &amp; Stok · {store.state.settings.facilityName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="hidden md:block">
              <PWAInstallButton compact />
            </div>
            <button
              type="button"
              onClick={store.toggleTheme}
              aria-label={isLightMode ? 'Koyu moda geç' : 'Açık moda geç'}
              title={isLightMode ? 'Koyu Mod' : 'Açık Mod'}
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-slate-700/80 bg-slate-900/60 text-slate-300 flex items-center justify-center hover:text-cyan-300 hover:border-cyan-400/50 transition-colors shrink-0 cursor-pointer"
            >
              {isLightMode ? (
                <Moon className="w-4 h-4" />
              ) : (
                <Sun className="w-4 h-4" />
              )}
            </button>
            {hasPin && (
              <button
                type="button"
                onClick={() => setIsLocked(true)}
                aria-label="Ekranı kilitle"
                title="Ekranı Kilitle"
                className="w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-slate-700/80 bg-slate-900/60 text-slate-300 flex items-center justify-center hover:text-cyan-300 hover:border-cyan-400/50 transition-colors shrink-0 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setExitModalOpen(true)}
              aria-label="Çıkış"
              title="Çıkış"
              className="relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border border-cyan-400/45 bg-cyan-500/10 text-cyan-300 flex items-center justify-center hover:bg-cyan-500/20 hover:border-cyan-300 transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-300"
            >
              <LogOut className="w-4 h-4" />
              {store.sessionChanges.count > 0 && (
                <span
                  aria-label={`${store.sessionChanges.count} kaydedilmemiş oturum değişikliği`}
                  className="absolute -top-1 -right-1 min-w-[16px] h-[16px] px-1 rounded-full bg-cyan-400 text-[9px] font-mono font-bold text-slate-950 flex items-center justify-center border border-[#050b14]"
                >
                  {store.sessionChanges.count}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Integrated Status Bar: Live Clock, Batman Weather & Inline Radio Player */}
        <HeaderStatusBar
          facilityName={store.state.settings.facilityName}
          currentStation={radio.current}
          radioPlaying={radio.playing}
          onToggleRadioPlay={radio.togglePlay}
          onOpenRadio={() => handleSelectModule('radyo')}
        />

        {/* Responsive Workspace Grid */}
        <main className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left Column: Dual-Ring Compass Wheel + quick desktop status */}
          <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-4">
            <CompassWheel
              activeModule={activeModule}
              activeGroup={activeGroup}
              onGroupChange={setActiveGroup}
              onSelect={handleSelectModule}
              criticalCount={summary.criticalProducts.length}
              sktAlertCount={sktAlertCount}
              tempAlertCount={tempAlertCount}
              radioPlaying={radio.playing}
            />

            {/* Quick status strip visible only on desktop beneath compass */}
            <div className="hidden lg:grid grid-cols-3 gap-3">
              <div className="surface-subcard rounded-2xl px-3.5 py-3">
                <p className="text-[11px] text-slate-500">Toplam Stok</p>
                <p className="text-base font-bold font-mono text-white tabular-nums mt-0.5">
                  {formatKg(summary.totalStockKg)}
                </p>
              </div>
              <div className="surface-subcard rounded-2xl px-3.5 py-3">
                <p className="text-[11px] text-slate-500">Doluluk</p>
                <p className="text-base font-bold font-mono text-cyan-300 tabular-nums mt-0.5">
                  %{summary.occupancyPct}
                </p>
              </div>
              <div className="surface-subcard rounded-2xl px-3.5 py-3">
                <p className="text-[11px] text-slate-500">Uyarılar</p>
                <p className="text-base font-bold font-mono text-amber-300 tabular-nums mt-0.5">
                  {summary.criticalProducts.length + sktAlertCount + tempAlertCount} kayıt
                </p>
              </div>
            </div>
          </div>

          {/* Right Column: Active Module Content Panel */}
          <div className="lg:col-span-7 min-w-0">
            <RelatedModulesBar activeModule={activeModule} onSelect={handleSelectModule} />
            {renderModule()}
          </div>
        </main>
      </div>

      {/* Fixed Bottom Thumb Navigation Bar (mobile only) — Menü on the LEFT */}
      <nav
        aria-label="Hızlı Mobil Navigasyon"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#060d18]/92 backdrop-blur-md border-t border-cyan-500/15 pb-safe"
      >
        <div className="grid grid-cols-5 h-15 max-w-lg mx-auto">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-slate-400 hover:text-slate-200 transition-colors cursor-pointer"
          >
            <Menu className="w-[18px] h-[18px]" />
            <span className="text-[10px] font-medium leading-none">Menü</span>
          </button>
          {MOBILE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectModule(tab.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 transition-colors cursor-pointer ${
                  active ? 'text-cyan-300' : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon className="w-[18px] h-[18px]" />
                <span className="text-[10px] font-medium leading-none">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Slide-over Navigation Drawer (opens from LEFT) */}
      <NavigationDrawer
        isOpen={drawerOpen}
        activeModule={activeModule}
        onSelect={handleSelectModule}
        onClose={() => setDrawerOpen(false)}
        onRequestExit={() => setExitModalOpen(true)}
        sessionChangeCount={store.sessionChanges.count}
      />

      {/* Session-aware Exit Confirmation Modal */}
      <ExitConfirmModal
        open={exitModalOpen}
        changeCount={store.sessionChanges.count}
        changedLabels={store.sessionChanges.labels}
        onGoBack={() => setExitModalOpen(false)}
        onDiscardAndExit={handleDiscardAndExit}
        onConfirmExit={handleConfirmExit}
      />

      {/* Local PIN Lock Overlay */}
      {isLocked && hasPin && store.state.settings.pinHash && store.state.settings.pinSalt && (
        <PinLockOverlay
          facilityName={store.state.settings.facilityName}
          pinHash={store.state.settings.pinHash}
          pinSalt={store.state.settings.pinSalt}
          onUnlock={() => setIsLocked(false)}
        />
      )}

      {/* Offline indicator & Toast */}
      <OfflineIndicator />
      <Toast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}
