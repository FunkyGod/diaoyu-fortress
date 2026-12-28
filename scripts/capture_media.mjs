// 生成各平台发布素材：6 张 780×1688 实机截图 + 780×1688 实机玩法录屏（约 28 秒）。
// 用法：node scripts/capture_media.mjs [--no-video]
import { chromium } from 'playwright-core';
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const OUT = path.join(root, 'publish', 'materials');
const SHOTS = path.join(OUT, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const TMP = path.join(root, '.tmp', 'video-frames');
const FFMPEG =
  process.env.FFMPEG_PATH ||
  (() => {
    try {
      return execFileSync('python', ['-c', 'import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())'], { encoding: 'utf8' }).trim();
    } catch {
      return 'ffmpeg';
    }
  })();
const chromePath =
  process.env.CHROME_PATH ||
  ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
if (!chromePath) throw new Error('找不到 Chrome/Edge');

const PORT = 4178;
const BASE = `http://127.0.0.1:${PORT}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT)], {
  cwd: root,
  stdio: 'ignore',
});
async function waitServer(url, timeout = 25000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {}
    await sleep(250);
  }
  throw new Error('预览服务器启动超时');
}

const snap = async (page, name) => {
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, type: 'png', scale: 'device' });
  const buf = fs.readFileSync(file);
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  console.log('shot', name, `${w}x${h}`, buf.length, 'B');
};

const state = (page) => page.evaluate(() => window.__DIAOYU__.state());

async function stagePoint(page, x, y) {
  const m = await page.evaluate(() => {
    const r = document.getElementById('stage').getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  });
  return { x: m.left + (x / 390) * m.width, y: m.top + (y / 844) * m.height };
}
async function clickPad(page, index) {
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  const p = await stagePoint(page, pads[index].x, pads[index].y);
  await page.mouse.click(p.x, p.y);
}
async function clickUnit(page, padIndex, offsetY = -24) {
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  const p = await stagePoint(page, pads[padIndex].x, pads[padIndex].y + offsetY);
  await page.mouse.click(p.x, p.y);
}

async function boot(browser) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push('PAGEERROR: ' + e.message));
  page.on('console', (m) => m.type() === 'error' && errs.push('CONSOLE: ' + m.text()));
  page.on('response', (r) => r.status() >= 400 && errs.push(`HTTP ${r.status()} ${r.url()}`));
  await page.goto(`${BASE}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DIAOYU__ && window.__DIAOYU__.isReady(), null, { timeout: 30000 });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 5000 });
  await sleep(450);
  return { ctx, page, errs };
}

async function captureScreenshots(browser) {
  const { ctx, page, errs } = await boot(browser);
  // 1 主页
  await snap(page, 'shot-01-menu');
  // 2 开局教学 + 首次部署
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
  await sleep(400);
  await page.click('.card[data-unit="crossbow"]');
  await sleep(150);
  await clickPad(page, 0);
  await sleep(220);
  await page.click('.card[data-unit="catapult"]');
  await sleep(120);
  await clickPad(page, 2);
  await sleep(600);
  await snap(page, 'shot-02-game-start');
  // 3 中期战斗（约 80 秒）
  await page.evaluate(() => window.__DIAOYU__.autoplay(82));
  await sleep(450);
  await snap(page, 'shot-03-game-mid');
  // 4 Boss 登场
  await page.evaluate(() => window.__DIAOYU__.autoplay(52));
  await sleep(900);
  let s = await state(page);
  console.log('boss state', s.time.toFixed(1), s.bossHp, s.deployed);
  await snap(page, 'shot-04-boss');
  // 5 Boss 暴怒（半血）
  for (let k = 0; k < 14; k++) {
    await page.evaluate(() => window.__DIAOYU__.autoplay(2.0));
    await sleep(120);
    s = await state(page);
    if (s.bossEnraged) break;
    if (s.status !== 'playing') break;
  }
  await sleep(280);
  await snap(page, 'shot-05-boss-enraged');
  // 6 击败 Boss 折鞭瞬间
  await page.evaluate(() => window.__DIAOYU__.autoplay(80));
  await sleep(680);
  await snap(page, 'shot-06-boss-defeated');
  // 7 大捷结算
  await page.evaluate(() => window.__DIAOYU__.flushResult());
  await page.waitForSelector('#result-modal:not(.hidden)', { timeout: 3000 });
  await sleep(800);
  await snap(page, 'shot-07-victory');
  // 8 赏兵阁 3D 兵模
  await page.click('#result-card [data-action="home"]');
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 5000 });
  await sleep(400);
  await page.click('#btn-gallery');
  await page.waitForSelector('#screen-gallery:not(.hidden)');
  await sleep(250);
  await page.click('#screen-gallery .tab[data-tab="models"]');
  await page.waitForSelector('#model-stage canvas', { timeout: 15000 });
  await sleep(1200);
  await snap(page, 'shot-08-gallery-3d');
  console.log('screenshots done; errors:', errs.length, errs.slice(0, 5));
  await ctx.close();
}

// ---------------- 录屏 ----------------
async function recordClip(browser, name, fn, maxSeconds = 30) {
  const { ctx, page, errs } = await boot(browser);
  const cdp = await ctx.newCDPSession(page);
  const frames = [];
  cdp.on('Page.screencastFrame', async (ev) => {
    frames.push({ ts: ev.metadata.timestamp, data: ev.data });
    try {
      await cdp.send('Page.screencastFrameAck', { sessionId: ev.sessionId });
    } catch {}
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, maxWidth: 780, maxHeight: 1688, everyNthFrame: 1 });
  await fn(page);
  await cdp.send('Page.stopScreencast').catch(() => {});
  await sleep(150);
  await ctx.close();
  console.log('clip', name, 'frames', frames.length, 'errs', errs.length);
  return frames;
}

function framesToMp4(frames, outFile, fps = 30) {
  const dir = path.join(TMP, path.basename(outFile, '.mp4'));
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const list = [];
  const first = frames[0].ts;
  const last = frames[frames.length - 1].ts;
  for (let i = 0; i < frames.length; i++) {
    const fname = `f-${String(i).padStart(5, '0')}.jpg`;
    fs.writeFileSync(path.join(dir, fname), Buffer.from(frames[i].data, 'base64'));
    const next = i + 1 < frames.length ? frames[i + 1].ts : frames[i].ts + 0.033;
    const dur = Math.max(0.01, Math.min(0.4, next - frames[i].ts));
    list.push(`file '${fname}'`, `duration ${dur.toFixed(4)}`);
  }
  list.push(`file 'f-${String(frames.length - 1).padStart(5, '0')}.jpg'`);
  fs.writeFileSync(path.join(dir, 'list.txt'), list.join('\n'));
  execFileSync(
    FFMPEG,
    ['-y', '-f', 'concat', '-safe', '0', '-i', path.join(dir, 'list.txt'), '-vf', `fps=${fps},scale=780:1688:flags=lanczos,format=yuv420p`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '21', '-movflags', '+faststart', '-an', outFile],
    { stdio: 'ignore' },
  );
  console.log('clip file', path.basename(outFile), fs.statSync(outFile).size, 'B', 'span', (last - first).toFixed(1) + 's');
}

async function recordGameplay(browser) {
  // 片段 A：开局真实点按部署（约 6 秒）
  const framesA = await recordClip(browser, 'A', async (page) => {
    await page.click('#btn-start');
    await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
    await sleep(500);
    await page.click('.card[data-unit="crossbow"]');
    await sleep(350);
    await clickPad(page, 0);
    await sleep(450);
    await page.click('.card[data-unit="catapult"]');
    await sleep(350);
    await clickPad(page, 2);
    await sleep(1200);
    await page.evaluate(() => window.__DIAOYU__.advance(34));
    await sleep(600);
    await page.click('.card[data-unit="fire"]');
    await sleep(300);
    await clickPad(page, 3);
    await sleep(700);
    await page.evaluate(() => window.__DIAOYU__.advance(16));
    await sleep(1500);
  });

  // 片段 B：中后期战斗 + Boss 登场/暴怒/折鞭（约 24 秒）
  const framesB = await recordClip(browser, 'B', async (page) => {
    await page.click('#btn-start');
    await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
    await page.evaluate(() => window.__DIAOYU__.autoplay(122));
    await sleep(600);
    // 真实点按擂鼓助威（先等冷却与 Boss 临近）
    await page.evaluate(() => window.__DIAOYU__.advance(7.5));
    await sleep(500);
    // 真实点击右下擂鼓按钮
    const wc = await page.evaluate(() => {
      const r = document.getElementById('warcry-btn').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(wc.x, wc.y);
    await sleep(3800);
    // Boss 登场后继续实时战斗
    await sleep(6000);
    // 推进到 Boss 半血暴怒附近（保留实时画面）
    await page.evaluate(() => window.__DIAOYU__.advance(6));
    await sleep(2500);
    await page.evaluate(() => window.__DIAOYU__.advance(5));
    await sleep(3200);
    // 第二次擂鼓助威（冷却已好），击败 Boss，展示折鞭瞬间
    const wc2 = await page.evaluate(() => {
      const r = document.getElementById('warcry-btn').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    });
    await page.mouse.click(wc2.x, wc2.y);
    await sleep(700);
    await page.evaluate(() => window.__DIAOYU__.advance(14));
    await sleep(1500);
    await page.evaluate(() => window.__DIAOYU__.advance(4));
    await sleep(1500);
    const s = await state(page);
    console.log('clip B end state', s.status, s.time.toFixed(1), s.bossHp, s.gateHp);
  });

  const parts = [];
  const aFile = path.join(TMP, 'clipA.mp4');
  const bFile = path.join(TMP, 'clipB.mp4');
  fs.mkdirSync(TMP, { recursive: true });
  framesToMp4(framesA, aFile);
  framesToMp4(framesB, bFile);
  parts.push(aFile, bFile);
  const listFile = path.join(TMP, 'clips.txt');
  fs.writeFileSync(listFile, parts.map((p) => `file '${p.replace(/\\/g, '/')}'`).join('\n'));
  const out = path.join(OUT, 'gameplay-demo.mp4');
  execFileSync(FFMPEG, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', '-movflags', '+faststart', out], { stdio: 'ignore' });
  console.log('final video', out, fs.statSync(out).size, 'B');
}

(async () => {
  await waitServer(`${BASE}/`);
  const browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'],
  });
  try {
    if (!process.argv.includes('--no-shots')) await captureScreenshots(browser);
    if (!process.argv.includes('--no-video')) await recordGameplay(browser);
  } finally {
    await browser.close();
    server.kill();
  }
})().catch((e) => {
  console.error(e);
  try {
    server.kill();
  } catch {}
  process.exit(1);
});
