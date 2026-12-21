const config = {
  appId: 'com.batmanyemekhane.pro',
  appName: 'Yemekhane Pro',
  webDir: 'dist',
  bundledWebRuntime: false,
  backgroundColor: '#050b14',
  android: {
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: false,
    backgroundColor: '#050b14',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      backgroundColor: '#050b14',
      androidSplashResourceName: 'splash',
      showSpinner: false,
    },
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#060c16',
    },
  },
};

export default config;
