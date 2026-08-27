import type { CapacitorConfig } from '@capacitor/cli';
const config: CapacitorConfig = { appId: 'com.wealthos.app', appName: 'Wealth OS', webDir: 'frontend', bundledWebRuntime: false, android: { allowMixedContent: false }, plugins: { Keyboard: { resize: 'body', resizeOnFullScreen: true }, StatusBar: { style: 'DARK', backgroundColor: '#0F172A' } } };
export default config;
