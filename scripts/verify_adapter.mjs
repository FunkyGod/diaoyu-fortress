// 适配包无头验收：node scripts/verify_adapter.mjs <目录> [label]
import { chromium } from 'playwright-core';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(process.argv[2] || 'publish/taptap-play');
const label = process.argv[3] || path.basename(dir);
const chromePath =
  process.env.CHROME_PATH ||
  ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
if (!chromePath) throw new Error('no chrome');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.glb': 'model/gltf-binary', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p.endsWith('/')) p += 'index.html';
  const file = path.join(dir, p);
  if (!file.startsWith(dir) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const base = `http://127.0.0.1:${port}/`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ executablePath: chromePath, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
let failed = 0;
const check = (ok, msg, extra = '') => {
  console.log(`${ok ? '✓' : '✗'} ${msg}${extra ? ' — ' + extra : ''}`);
  if (!ok) failed++;
};
try {
  for (const vp of [{ width: 390, height: 844 }, { width: 320, height: 568 }]) {
    const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
    const page = await ctx.newPage();
    const errs = [];
    const external = [];
    page.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message));
    page.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE ' + m.text()));
    page.on('response', (r) => {
      if (r.status() >= 400) errs.push(`HTTP ${r.status()} ${r.url()}`);
      if (!r.url().startsWith(base) && !r.url().startsWith('data:') && !r.url().startsWith('blob:')) external.push(r.url());
    });
    await page.goto(base + '?debug=1', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.__DIAOYU__ && window.__DIAOYU__.isReady(), null, { timeout: 30000 });
    await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 5000 });
    await sleep(400);
    const title = await page.title();
    check(title.includes('钓鱼城'), `[${label} ${vp.width}×${vp.height}] 标题`, title);
    await page.click('#btn-start');
    await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
    await sleep(300);
    await page.click('.card[data-unit="crossbow"]');
    await sleep(200);
    const pt = await page.evaluate(() => {
      const r = document.getElementById('stage').getBoundingClientRect();
      const p = window.__DIAOYU__.pads[0];
      return { x: r.left + (p.x / 390) * r.width, y: r.top + (p.y / 844) * r.height };
    });
    await page.mouse.click(pt.x, pt.y);
    await sleep(300);
    const st = await page.evaluate(() => window.__DIAOYU__.state());
    check(st.deployed >= 1 && st.coins === 120, `[${label} ${vp.width}×${vp.height}] 点选部署成功`, `deployed=${st.deployed} coins=${st.coins}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    check(overflow, `[${label} ${vp.width}×${vp.height}] 无横向溢出`);
    check(errs.length === 0, `[${label} ${vp.width}×${vp.height}] 无错误/资源失败`, errs.slice(0, 3).join(' | '));
    check(external.length === 0, `[${label} ${vp.width}×${vp.height}] 无外部请求`, external.slice(0, 3).join(' | '));
    await ctx.close();
  }
} finally {
  await browser.close();
  server.close();
}
console.log(failed ? `FAILED: ${failed}` : 'ALL PASS');
process.exit(failed ? 1 : 0);
