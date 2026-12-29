import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  define: {
    __TAPTAP_ADS__: JSON.stringify(process.env.TAPTAP_ADS === '1'),
  },
  server: { host: '0.0.0.0', port: 5173 },
  preview: { host: '127.0.0.1', port: 4173 },
  build: {
    target: 'es2022',
    outDir: 'dist',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 900,
  },
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
