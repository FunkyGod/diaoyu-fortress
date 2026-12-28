/**
 * 验证发布 zip：解压 → 用包内自带的零依赖 serve.mjs 启动 → 真实浏览器加载并部署一名守军。
 * 运行：npm run verify:release（需要本机 Python 3 用于解压）
 */
import { chromium } from 'playwright-core';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const zip = path.join(root, 'release', 'diaoyu-fortress-web.zip');
const work = path.join(root, 'release', '_verify_tmp');
const port = 8091;
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let server = null;
let browser = null;
let ok = false;

async function cleanup() {
  if (browser) {
    await browser.close().catch(() => {});
    browser = null;
  }
  if (server) {
    server.kill();
    server = null;
  }
  for (let i = 0; i < 8; i++) {
    await sleep(120);
    try {
      fs.rmSync(work, { recursive: true, force: true });
      if (!fs.existsSync(work)) return;
    } catch {
      /* 等待文件句柄释放后重试 */
    }
  }
}

try {
  if (!fs.existsSync(zip)) throw new Error('找不到 release/diaoyu-fortress-web.zip');
  fs.rmSync(work, { recursive: true, force: true });
  fs.mkdirSync(work, { recursive: true });
  const unzip = spawnSync('python', ['-m', 'zipfile', '-e', zip, work], { encoding: 'utf8' });
  if (unzip.status !== 0) throw new Error(`解压失败：${unzip.stderr || unzip.stdout}`);
  const appDir = path.join(work, 'diaoyu-fortress-web');
  if (!fs.existsSync(path.join(appDir, 'index.html'))) throw new Error('zip 内缺少 index.html');
  console.log('✓ 已解压 release zip 到临时目录');

  server = spawn(process.execPath, ['serve.mjs', String(port)], { cwd: appDir, stdio: ['ignore', 'pipe', 'pipe'] });
  let serverLog = '';
  server.stdout.on('data', (d) => (serverLog += d.toString()));
  server.stderr.on('data', (d) => (serverLog += d.toString()));

  let up = false;
  for (let i = 0; i < 60; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/`);
      if (r.ok) {
        up = true;
        break;
      }
    } catch {
      /* retry */
    }
    await sleep(200);
  }
  if (!up) throw new Error(`服务器未启动：${serverLog}`);

  const index = await fetch(`http://127.0.0.1:${port}/`);
  const html = await index.text();
  if (!index.ok || !html.includes('<canvas id="game-canvas"')) throw new Error('发布包首页无法正常返回');
  console.log('✓ 包内 serve.mjs 启动成功，index.html 可访问');
  const sw = await fetch(`http://127.0.0.1:${port}/sw.js`);
  const man = await fetch(`http://127.0.0.1:${port}/assets/art/manifest.json`);
  const glb = await fetch(`http://127.0.0.1:${port}/assets/models/maiya.glb`);
  const glbBuf = Buffer.from(await glb.arrayBuffer());
  if (!sw.ok || !man.ok || !glb.ok || glbBuf.subarray(0, 4).toString('ascii') !== 'glTF') throw new Error('静态资源 MIME/内容异常');
  console.log('✓ sw.js、manifest.json、GLB 模型均以正确内容返回', `GLB=${(glbBuf.length / 1024).toFixed(0)}KB`);

  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errs.push(m.text());
  });
  await page.goto(`http://127.0.0.1:${port}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DIAOYU__?.isReady(), null, { timeout: 25000 });
  await page.waitForSelector('#screen-menu:not(.hidden)');
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
  await page.click('#deck .card[data-unit="crossbow"]');
  const rect = await page.evaluate(() => {
    const r = document.getElementById('stage').getBoundingClientRect();
    return { l: r.left, t: r.top, w: r.width, h: r.height };
  });
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  await page.mouse.click(rect.l + (pads[0].x / 390) * rect.w, rect.t + (pads[0].y / 844) * rect.h);
  await page.waitForTimeout(250);
  const s = await page.evaluate(() => window.__DIAOYU__.state());
  if (s.deployed !== 1 || s.coins !== 120) throw new Error(`发布包内无法完成部署：${JSON.stringify(s)}`);
  if (errs.length) throw new Error(`发布包运行出现错误：${errs.slice(0, 2).join(' | ')}`);
  console.log('✓ 真实浏览器从发布包加载：进入主页 → 开始守城 → 点选连弩手 → 棋位部署成功，无控制台错误');
  console.log('发布包验证通过 ✅');
  ok = true;
} catch (err) {
  console.error('✗', err.message || String(err));
  process.exitCode = 1;
} finally {
  await cleanup();
}
if (ok) process.exit(0);
