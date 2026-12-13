import type { CapacitorConfig } from '@capacitor/cli';

// Never change appId: Android would treat it as a different app.
const config: CapacitorConfig = {
  appId: 'com.fazee.moneymanager',
  appName: 'Fazee Money Manager',
  webDir: 'dist',
};
export default config;
