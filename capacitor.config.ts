import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.shreejicomplex.finance',
  appName: 'Shreeji Finance',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      style: 'DARK',
      backgroundColor: '#0891b2',
    },
    Keyboard: {
      resize: 'body',
    },
  },
};

export default config;
