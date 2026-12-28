import { defineConfig } from 'vite';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));

/** 小红书离线小工具：不联网、无 fetch/XHR、无 Service Worker、不打包 Three.js。 */
function xhsOfflinePlugin() {
  return {
    name: 'xhs-offline',
    enforce: 'pre' as const,
    transform(code: string, id: string) {
      if (id.replace(/\\/g, '/').endsWith('/src/game/assets.ts')) {
        const target = "const res = await fetch(assetUrl('assets/art/manifest.json'), { cache: 'no-store' });\n      if (res.ok) {\n        const data = (await res.json()) as Partial<ArtManifest>;";
        if (code.includes(target)) {
          return code.replace(
            target,
            'const data = (window as unknown as { __DIAOYU_MANIFEST__?: Partial<ArtManifest> }).__DIAOYU_MANIFEST__;\n      if (data) {',
          );
        }
      }
      if (id.replace(/\\/g, '/').endsWith('/src/main.ts')) {
        return code.replace(/\/\/ 生产环境注册离线缓存[\s\S]*$/, '');
      }
      return null;
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [xhsOfflinePlugin()],
  resolve: {
    alias: [
      { find: /^\.\/game\/modelViewer$/, replacement: path.resolve(root, 'scripts/modelViewerStub.ts') },
    ],
  },
  build: {
    target: 'es2017',
    outDir: '.tmp/xhs-build',
    emptyOutDir: true,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 2000,
    rollupOptions: {
      output: {
        format: 'iife',
        inlineDynamicImports: true,
        entryFileNames: 'assets/app.js',
        assetFileNames: 'assets/[name][extname]',
        chunkFileNames: 'assets/[name].js',
      },
    },
  },
});
