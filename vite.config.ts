/// <reference types="vitest/config" />
import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径：打包成 APK 后从本地 file:// 加载资源也能正常工作
  base: './',
  // 公共目录用独立目录，避免把早期遗留的 public/hanzi-data/ 一起打进包
  publicDir: 'public-app',
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 4000,
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
  },
});
