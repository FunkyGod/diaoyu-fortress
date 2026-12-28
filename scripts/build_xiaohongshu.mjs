// 构建小红书小工具离线 ZIP：node scripts/build_xiaohongshu.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(root, '.tmp', 'xhs-build');
const outDir = path.join(root, 'publish', 'xiaohongshu');
const zipFile = path.join(root, 'publish', 'diaoyu-fortress-xhs-1.0.0.zip');

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.status}`);
};

// 1) Vite 经典 IIFE 构建（stub 掉 modelViewer / 移除 sw / manifest 改读内联）
run(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--config', 'vite.xhs.config.ts']);

// 2) 复制到 publish/xiaohongshu
fs.rmSync(outDir, { recursive: true, force: true });
fs.cpSync(buildDir, outDir, { recursive: true });
fs.rmSync(path.join(outDir, 'manifest.webmanifest'), { force: true });
fs.rmSync(path.join(outDir, 'sw.js'), { force: true });

// 3) 图片压缩 / WebP 化 / 3D 模型改为静态预览
run('python', [path.join(root, 'scripts', 'compress_xhs_assets.py'), outDir]);

// 4) 内联 manifest 为经典脚本，去掉所有网络请求
const manifest = fs.readFileSync(path.join(outDir, 'assets', 'art', 'manifest.json'), 'utf8');
fs.writeFileSync(path.join(outDir, 'assets', 'manifest-data.js'), `window.__DIAOYU_MANIFEST__=${manifest};`);

// 5) index.html：经典脚本、去 manifest、去 crossorigin
let html = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8');
html = html.replace(/\s*<link rel="manifest"[^>]*>/g, '');
html = html.replace(/<script type="module" crossorigin src="\.\/assets\/app\.js"><\/script>/, '<script src="./assets/manifest-data.js"></script>\n    <script defer src="./assets/app.js"></script>');
html = html.replace(/<link rel="stylesheet" crossorigin href="\.\/assets\/style\.css">/, '<link rel="stylesheet" href="./assets/style.css">');
fs.writeFileSync(path.join(outDir, 'index.html'), html);

// 6) CSS Chrome 61 回退：展开 inset、env() 前补 padding:0
const cssPath = path.join(outDir, 'assets', 'style.css');
let css = fs.readFileSync(cssPath, 'utf8');
css = css.replace(/inset:\s*(-?[0-9.]+px|-?0)\s*([;}])/g, (_m, v, tail) => `top:${v};right:${v};bottom:${v};left:${v}${tail}`);
css = css.replace(/padding:\s*env\(safe-area-inset-top\)\s+env\(safe-area-inset-right\)\s+env\(safe-area-inset-bottom\)\s+env\(safe-area-inset-left\);/g, 'padding:0;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);');
fs.writeFileSync(cssPath, css);

// 7) 自检：不允许 fetch / XHR / 外链 / module
const appJs = fs.readFileSync(path.join(outDir, 'assets', 'app.js'), 'utf8');
for (const bad of ['fetch(', 'XMLHttpRequest', 'import(', 'serviceWorker']) {
  if (appJs.includes(bad)) throw new Error(`XHS app.js still contains forbidden token: ${bad}`);
}
if (/type="module"/.test(html)) throw new Error('index.html still contains type=module');

// 8) 打包 zip（根目录直接 index.html）
fs.mkdirSync(path.dirname(zipFile), { recursive: true });
fs.rmSync(zipFile, { force: true });
const zipScript = `
import os, zipfile, sys
root = sys.argv[1]; out = sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for dp, _, fn in os.walk(root):
        for f in sorted(fn):
            full = os.path.join(dp, f)
            arc = os.path.relpath(full, root).replace('\\\\', '/')
            z.write(full, arc)
`;
run('python', ['-c', zipScript, outDir, zipFile]);
const buf = fs.readFileSync(zipFile);
const sha = createHash('sha256').update(buf).digest('hex');
const md5 = createHash('md5').update(buf).digest('hex');
console.log(`XHS zip: ${zipFile} ${buf.length} B (${(buf.length / 1048576).toFixed(2)} MiB) sha256=${sha} md5=${md5}`);
