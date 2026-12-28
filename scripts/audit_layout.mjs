import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const port = 4174;
const base = `http://127.0.0.1:${port}`;

const server = spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, stdio: 'ignore' });
async function waitServer() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(base);
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 200));
  }
  throw new Error('server timeout');
}

const findings = [];
function report(name, data) {
  console.log(`\n— ${name}`);
  console.log(JSON.stringify(data, null, 1));
  findings.push({ name, data });
}

let browser;
try {
  await waitServer();
  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
  });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'zh-CN' });
  const page = await ctx.newPage();
  await page.goto(`${base}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DIAOYU__?.isReady(), null, { timeout: 25000 });

  // 菜单
  report(
    'menu',
    await page.evaluate(() => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom), right: Math.round(r.right), scrollW: el.scrollWidth, clientW: el.clientWidth, scrollH: el.scrollHeight, clientH: el.clientHeight };
      };
      return {
        title: box('.menu-title'),
        subtitle: box('.menu-subtitle'),
        tag: box('.menu-tag'),
        hero: box('.menu-hero'),
        bottom: box('.menu-bottom'),
        start: box('#btn-start'),
        record: box('#menu-record'),
        credit: box('.menu-credit'),
        era: box('.menu-era'),
        seal: box('.title-seal'),
      };
    }),
  );

  await page.click('#btn-start');
  await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
  await page.click('#deck .card[data-unit="heavy"]'); // 125
  await page.waitForTimeout(80);
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  const rect = await page.evaluate(() => {
    const r = document.getElementById('stage').getBoundingClientRect();
    return { l: r.left, t: r.top, w: r.width, h: r.height };
  });
  const client = (p) => ({ x: rect.l + (p.x / 390) * rect.w, y: rect.t + (p.y / 844) * rect.h });
  const pad0 = client(pads[0]);
  await page.mouse.click(pad0.x, pad0.y);
  await page.waitForTimeout(120);
  const unit = await client({ x: pads[0].x, y: pads[0].y - 24 });
  await page.mouse.click(unit.x, unit.y);
  await page.waitForTimeout(150);

  report(
    'unit-panel',
    await page.evaluate(() => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), scrollW: el.scrollWidth, clientW: el.clientWidth };
      };
      const trunc = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        return { text: el.innerText, scrollW: el.scrollWidth, clientW: el.clientWidth, truncated: el.scrollWidth > el.clientWidth + 1 };
      };
      return {
        panel: box('#unit-panel'),
        portrait: box('.up-portrait'),
        info: box('.up-info'),
        title: box('.up-title'),
        stats: trunc('.up-stats'),
        desc: trunc('.up-desc'),
        actions: box('.up-actions'),
        upgrade: { ...box('.up-btn.upgrade'), text: document.querySelector('.up-btn.upgrade')?.innerText },
        sell: { ...box('.up-btn.sell'), text: document.querySelector('.up-btn.sell')?.innerText },
        close: box('.up-btn.close'),
      };
    }),
  );

  // HUD 几何
  report(
    'hud',
    await page.evaluate(() => {
      const b = (sel) => {
        const el = document.querySelector(sel);
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) };
      };
      return { left: b('.hud-left'), center: b('.hud-center'), timer: b('#timer'), wavePill: b('#wave-pill'), right: b('.hud-right'), coin: b('.coin-pill'), pause: b('#pause-btn') };
    }),
  );

  // 用参考布阵推到 Boss 出现，检查 HUD 元素相互遮挡
  await page.click('#unit-panel [data-act="close"]');
  await page.click('#pause-btn');
  await page.click('#pause-restart');
  await page.waitForTimeout(200);
  await page.evaluate(() => window.__DIAOYU__.autoplay(136));
  await page.waitForTimeout(350);
  report(
    'boss-hud',
    await page.evaluate(() => {
      const b = (sel) => {
        const el = document.querySelector(sel);
        if (!el || el.classList.contains('hidden')) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) };
      };
      const overlap = (a, b) => (a && b ? !(a.right <= b.x || b.right <= a.x || a.bottom <= b.y || b.bottom <= a.y) : null);
      const boss = b('#boss-bar');
      const combo = b('#combo-chip');
      const banner = b('#wave-banner');
      const warcry = b('#warcry-btn');
      return {
        boss,
        combo,
        banner,
        warcry,
        deck: b('#deck'),
        bossComboOverlap: overlap(boss, combo),
        comboBannerOverlap: overlap(combo, banner),
        bossBannerOverlap: overlap(boss, banner),
        bossTimerOverlap: overlap(boss, b('.hud-center')),
        warcryDeckOverlap: overlap(warcry, b('#deck')),
        name: document.querySelector('#boss-bar')?.innerText.replace(/\n/g, ' | '),
        wavePill: document.querySelector('#wave-pill')?.innerText,
      };
    }),
  );

  // 结算界面
  await page.evaluate(() => window.__DIAOYU__.autoplay(60));
  await page.evaluate(() => window.__DIAOYU__.flushResult());
  await page.waitForSelector('#result-modal:not(.hidden)');
  await page.waitForTimeout(500);
  report(
    'result',
    await page.evaluate(() => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom), scrollH: el.scrollHeight, clientH: el.clientHeight };
      };
      const card = document.querySelector('.result-card');
      return {
        card: box('.result-card'),
        inner: box('.result-inner'),
        headline: box('.result-headline'),
        stars: box('.result-stars'),
        sub: box('.result-sub'),
        ribbon: box('.result-ribbon'),
        stats: box('.result-stats'),
        actions: box('.result-actions'),
        retry: box('[data-action="retry"]'),
        home: box('[data-action="home"]'),
        gallery: box('[data-action="gallery"]'),
        cardScrollable: card ? card.scrollHeight > card.clientHeight + 1 : null,
        text: card?.innerText.replace(/\n+/g, ' | '),
      };
    }),
  );

  // 赏兵阁（从结算进入）
  await page.click('[data-action="gallery"]');
  await page.waitForSelector('#screen-gallery:not(.hidden)');
  await page.waitForTimeout(300);
  report(
    'gallery-units',
    await page.evaluate(() => {
      const card = document.querySelector('.gallery-card');
      const r = card?.getBoundingClientRect();
      const body = card?.querySelector('.gallery-body');
      return {
        count: document.querySelectorAll('#gallery-content .gallery-card').length,
        scrollH: document.getElementById('gallery-content')?.scrollHeight,
        clientH: document.getElementById('gallery-content')?.clientHeight,
        firstCard: r ? { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } : null,
        descTrunc: body ? [...body.querySelectorAll('.gallery-desc')].map((e) => e.scrollWidth > e.clientWidth + 1) : null,
      };
    }),
  );
  await page.click('#screen-gallery .tab[data-tab="models"]');
  await page.waitForSelector('#model-stage canvas', { timeout: 12000 });
  await page.waitForTimeout(600);
  report(
    'gallery-model',
    await page.evaluate(() => {
      const box = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), bottom: Math.round(r.bottom) };
      };
      return { stage: box('#model-stage'), canvas: box('#model-stage canvas'), nav: box('.model-nav'), info: box('.model-info-card'), contentScroll: { sh: document.getElementById('gallery-content')?.scrollHeight, ch: document.getElementById('gallery-content')?.clientHeight } };
    }),
  );

  fs.writeFileSync(path.join(root, 'docs', 'screenshots', 'layout-audit.json'), JSON.stringify(findings, null, 2));
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
}
