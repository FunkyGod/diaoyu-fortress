// 构建 TapTap 开发者平台 H5 包（仅此构建启用可选激励视频）：node scripts/build_taptap_platform.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const buildDir = path.join(root, '.tmp', 'taptap-platform-dist');
const stageRoot = path.join(root, '.tmp', 'taptap-platform-stage');
const stageApp = path.join(stageRoot, 'diaoyu-fortress');
const outDir = path.join(root, 'publish', 'taptap-platform');
const zipFile = path.join(outDir, 'diaoyu-fortress-h5.zip');

const run = (cmd, args, env = {}) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.status}`);
};

// 1) 类型检查 + Vite 构建（TAPTAP_ADS=1 时 __TAPTAP_ADS__ 为 true，仅此包编译进广告代码）
run(process.execPath, [path.join(root, 'node_modules', 'typescript', 'bin', 'tsc'), '--noEmit']);
fs.rmSync(buildDir, { recursive: true, force: true });
run(
  process.execPath,
  [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', buildDir, '--emptyOutDir'],
  { TAPTAP_ADS: '1' },
);

// 2) 整理目录：zip 内唯一根目录 diaoyu-fortress/
fs.rmSync(stageRoot, { recursive: true, force: true });
fs.mkdirSync(stageApp, { recursive: true });
fs.cpSync(buildDir, stageApp, { recursive: true });
for (const f of fs.readdirSync(path.join(stageApp, 'assets', 'art', 'sprites'))) {
  if (f.endsWith('.png')) fs.rmSync(path.join(stageApp, 'assets', 'art', 'sprites', f), { force: true });
}
fs.rmSync(path.join(stageApp, 'assets', 'models', 'maiya_hd.glb'), { force: true });

// 3) 确认广告代码确实进入本包
const jsFiles = [];
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else jsFiles.push(p);
  }
};
walk(path.join(stageApp, 'assets'));
const jsText = jsFiles.filter((f) => f.endsWith('.js')).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
if (!jsText.includes('createRewardedVideoAd') || !jsText.includes('1065042')) {
  throw new Error('TapTap ad code missing from bundled JS');
}
const html = fs.readFileSync(path.join(stageApp, 'index.html'), 'utf8');
if (!html.includes('./assets/')) throw new Error('unexpected index.html');

// 4) 打包 zip（根目录 diaoyu-fortress/）
fs.mkdirSync(outDir, { recursive: true });
fs.rmSync(zipFile, { force: true });
const zipScript = `
import os, sys, zipfile
root = sys.argv[1]; out = sys.argv[2]
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    files = []
    for dp, _, fn in os.walk(root):
        for f in fn:
            full = os.path.join(dp, f)
            arc = os.path.relpath(full, root).replace('\\\\', '/')
            files.append((full, arc))
    for full, arc in sorted(files, key=lambda x: x[1]):
        z.write(full, arc)
`;
run('python', ['-c', zipScript, stageRoot, zipFile]);

const buf = fs.readFileSync(zipFile);
const sha = createHash('sha256').update(buf).digest('hex');
let count = 0;
const countWalk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) countWalk(p);
    else count++;
  }
};
countWalk(stageRoot);
console.log(`TapTap platform H5 zip: ${zipFile}`);
console.log(`entries=${count} size=${buf.length} B (${(buf.length / 1048576).toFixed(2)} MiB) sha256=${sha}`);
