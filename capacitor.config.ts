import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.haocheng.hanzibuddy',
  appName: '皓盛识字',
  webDir: 'dist',
  android: {
    // 允许 WebView 访问 api.siliconflow.cn 的 HTTPS 请求
    mixedContentMode: 'never',
  },
};

export default config;
