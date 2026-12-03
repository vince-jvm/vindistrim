import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.vindistream.app',
  appName: 'VindiStream',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
    url: 'https://www.vindistream.com',
    cleartext: false
  }
};

export default config;