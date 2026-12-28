// 构建抖音小站离线适配工程：node scripts/build_douyin.mjs
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const tpl = path.join(root, '.tmp', 'dy-template');
const out = path.join(root, 'publish', 'douyin');

const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(' ')} failed: ${r.status}`);
};

// 1) 清理并复制模板支撑文件
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'scenes'), { recursive: true });
fs.mkdirSync(path.join(out, 'detail'), { recursive: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const f of ['douyin-interact-bridge-sdk.js', 'safe-layout.js', 'pointer-coordinates.js', 'layer-cache.js', 'cloud-progress.js']) {
  fs.copyFileSync(path.join(tpl, f), path.join(out, f));
}
fs.cpSync(path.join(tpl, '.dy'), path.join(out, '.dy'), { recursive: true });
fs.copyFileSync(path.join(tpl, 'fonts', 'OFL-NotoSansSC.txt'), path.join(out, 'fonts', 'OFL-NotoSansSC.txt'));

// 2) main.js：字体改为 .otf
let mainJs = fs.readFileSync(path.join(tpl, 'main.js'), 'utf8');
mainJs = mainJs.replace("fonts/NotoSansSC-Subset.ttf", "fonts/NotoSansSC-Subset.otf");
fs.writeFileSync(path.join(out, 'main.js'), mainJs);

// 3) Feed / Detail 场景
fs.copyFileSync(path.join(root, 'src', 'douyin', 'feed.js'), path.join(out, 'scenes', 'feed.js'));
fs.copyFileSync(path.join(root, 'src', 'douyin', 'detail.js'), path.join(out, 'scenes', 'detail.js'));

// 4) 打包引擎 + 战场渲染器（assets.ts 改为读取内联 manifest，不发起 fetch）
const target = "const res = await fetch(assetUrl('assets/art/manifest.json'), { cache: 'no-store' });\n      if (res.ok) {\n        const data = (await res.json()) as Partial<ArtManifest>;";
const replacement = "const data = (window as unknown as { __DIAOYU_MANIFEST__?: Partial<ArtManifest> }).__DIAOYU_MANIFEST__;\n      if (data) {";
await build({
  entryPoints: [path.join(root, 'src', 'douyin', 'entry.ts')],
  bundle: true,
  format: 'iife',
  target: 'es2017',
  minify: true,
  legalComments: 'none',
  outfile: path.join(out, 'detail', 'game-bundle.js'),
  plugins: [
    {
      name: 'douyin-inline-manifest',
      setup(b) {
        b.onLoad({ filter: /src[\\/]game[\\/]renderer\.ts$/ }, async (args) => {
          let code = (await fs.promises.readFile(args.path, 'utf8')).replace(/\r\n/g, '\n');
          code = code.replace('ctx.shadowBlur = 10;', 'ctx.shadowBlur = 0;');
          return { contents: code, loader: 'ts' };
        });
        b.onLoad({ filter: /src[\\/]game[\\/]assets\.ts$/ }, async (args) => {
          let code = (await fs.promises.readFile(args.path, 'utf8')).replace(/\r\n/g, '\n');
          if (!code.includes(target)) throw new Error('assets.ts fetch target not found');
          code = code.replace(target, replacement);
          return { contents: code, loader: 'ts' };
        });
      },
    },
  ],
});

// 5) 资源转换（WebP -> PNG/JPG、3D 模型静态预览、内联 manifest）
run('python', [path.join(root, 'scripts', 'compress_douyin_assets.py'), out, path.join(root, 'dist')]);

// 6) 字体子集（覆盖全部界面文字）
const fullFont = path.join(root, '.tmp', 'NotoSansSC.otf');
if (!fs.existsSync(fullFont)) {
  run('python', ['-c', "from fontTools.ttLib import TTFont; f=TTFont('.tmp/noto.woff2'); f.flavor=None; f.save('.tmp/NotoSansSC.otf')"]);
}
run('python', [
  path.join(root, 'scripts', 'subset_douyin_font.py'),
  fullFont,
  path.join(out, 'fonts', 'NotoSansSC-Subset.otf'),
  path.join(root, 'src', 'douyin'),
  path.join(root, 'src', 'game', 'config.ts'),
  path.join(root, 'src', 'app.ts'),
  path.join(out, 'scenes'),
  path.join(out, 'main.js'),
]);

// 7) index.html 与 openplay.json
fs.writeFileSync(
  path.join(out, 'index.html'),
  `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="openplay-orientation" content="portrait">
<title>钓鱼城·折鞭</title>
<style>html,body{margin:0;height:100%;background:#0b2226;overflow:hidden;touch-action:none;-webkit-user-select:none;user-select:none}canvas{display:block;width:100%;height:100%}</style>
<script src="douyin-interact-bridge-sdk.js"></script>
<script src="assets/manifest-data.js"></script>
<script src="detail/game-bundle.js"></script>
</head>
<body>
<script type="module" src="main.js"></script>
</body>
</html>
`,
);
fs.writeFileSync(
  path.join(out, 'openplay.json'),
  JSON.stringify({ detailEntry: 'scenes/detail.js', orientation: 'portrait', feedOrientation: 'portrait', customDetailEntryButton: true }, null, 2) + '\n',
);

// 8) 基础自检
let webp = 0;
let total = 0;
const walk = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else {
      total += fs.statSync(p).size;
      if (e.name.endsWith('.webp')) webp++;
    }
  }
};
walk(out);
if (webp) throw new Error(`douyin package still contains ${webp} webp file(s)`);
console.log(`douyin built: ${(total / 1048576).toFixed(2)} MiB -> ${out}`);
