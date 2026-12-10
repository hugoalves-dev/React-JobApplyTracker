import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'dev.hugojava.applywell',
  appName: 'Applywell',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    // Serve the bundled assets under the production web origin so the WebView is
    // same-site with jobapply-api.hugojava.dev: the existing CORS allow-list and the
    // SameSite=Lax refresh cookie keep working without loosening the backend.
    hostname: 'applywell.hugojava.dev',
  },
  android: {
    allowMixedContent: false,
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 0,
      launchAutoHide: false,
      backgroundColor: '#f9f9f8',
      showSpinner: false,
    },
    SystemBars: {
      insetsHandling: 'css',
    },
  },
}

export default config
