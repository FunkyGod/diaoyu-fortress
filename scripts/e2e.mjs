import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const shotsDir = path.join(root, 'docs', 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

const PORT = 4173;
const BASE = `http://127.0.0.1:${PORT}`;
const chromePath =
  process.env.CHROME_PATH ||
  ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'].find((p) => fs.existsSync(p));
if (!chromePath) throw new Error('找不到可用的 Chrome/Edge 可执行文件');

const log = [];
const failures = [];
let pageErrors = [];

function check(cond, label, extra = '') {
  const line = `${cond ? '✓' : '✗'} ${label}${extra ? ` — ${extra}` : ''}`;
  log.push(line);
  console.log(line);
  if (!cond) failures.push(label);
}

function section(name) {
  console.log(`\n=== ${name} ===`);
  log.push(`\n## ${name}`);
}

async function waitServer(url, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('预览服务器启动超时');
}

async function stageMetrics(page) {
  return page.evaluate(() => {
    const r = document.getElementById('stage').getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height, vw: window.innerWidth, vh: window.innerHeight };
  });
}

async function toClient(page, x, y) {
  const m = await stageMetrics(page);
  return { x: m.left + (x / 390) * m.width, y: m.top + (y / 844) * m.height };
}

async function clickPad(page, index) {
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  const p = await toClient(page, pads[index].x, pads[index].y);
  await page.mouse.click(p.x, p.y);
}

async function clickUnit(page, padIndex, offsetY = -24) {
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  const p = await toClient(page, pads[padIndex].x, pads[padIndex].y + offsetY);
  await page.mouse.click(p.x, p.y);
}

async function state(page) {
  return page.evaluate(() => window.__DIAOYU__.state());
}

async function snap(page, name) {
  const file = path.join(shotsDir, `${name}.jpg`);
  await page.screenshot({ path: file, type: 'jpeg', quality: 84 });
  console.log(`  📸 docs/screenshots/${name}.jpg`);
}

function attachErrorCollectors(page, bucket) {
  page.on('pageerror', (err) => bucket.push(`PAGEERROR: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') bucket.push(`CONSOLE: ${msg.text()}`);
  });
  page.on('response', (res) => {
    if (res.status() >= 400) bucket.push(`HTTP ${res.status()}: ${res.url()}`);
  });
}

async function bootPage(browser, viewport, opts = {}) {
  const ctx = await browser.newContext({
    viewport,
    deviceScaleFactor: opts.dpr ?? 2,
    isMobile: opts.isMobile ?? (viewport.width < 760),
    hasTouch: opts.hasTouch ?? (viewport.width < 760),
    locale: 'zh-CN',
    reducedMotion: 'no-preference',
  });
  const page = await ctx.newPage();
  const errs = [];
  attachErrorCollectors(page, errs);
  await page.goto(`${BASE}/?debug=1`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__DIAOYU__ && window.__DIAOYU__.isReady(), null, { timeout: 25000 });
  await page.waitForSelector('#screen-menu:not(.hidden)', { timeout: 5000 });
  return { ctx, page, errs };
}

// ============================================================
// 主流程：390×844 手机竖屏
// ============================================================
async function runMainFlow(browser) {
  section('1. 启动、主页与 390×844 竖屏适配');
  const { ctx, page, errs } = await bootPage(browser, { width: 390, height: 844 });
  pageErrors = errs;
  let s = await state(page);
  let m = await stageMetrics(page);
  check(s.ready && s.mode === 'menu', '加载完成并进入主页');
  check(Math.abs(m.width - 390) < 1.1 && Math.abs(m.height - 844) < 1.1, '390×844 视口下舞台满屏', `stage=${m.width.toFixed(1)}×${m.height.toFixed(1)}`);
  check(s.manifest.sprites === 12 && s.manifest.portraits === 12, '原画精灵与头像清单已载入', `sprites=${s.manifest.sprites}, portraits=${s.manifest.portraits}`);
  check(s.manifest.galleryUnits === 25 && s.manifest.galleryEnemies === 31, '图鉴原画 56 张已登记（48 张首轮 + 8 张三阶/Boss 阶段）', `${s.manifest.galleryUnits + s.manifest.galleryEnemies} 张`);
  check(s.manifest.tierSprites === 5 && s.manifest.bossPhases === 2, '三阶觉醒精灵 5 张 + Boss 阶段精灵 2 张已载入', `tier=${s.manifest.tierSprites}, bossPhases=${s.manifest.bossPhases}`);
  check(s.manifest.emblems === 7 && s.manifest.loadedEmblems === 7, '七枚象征徽章已登记并加载', `${s.manifest.loadedEmblems}/${s.manifest.emblems}`);
  check(s.manifest.models === 11, '3D 兵模清单 11 件（首两轮 6 件 + 轻骑与四守军 5 件）', `${s.manifest.models} 件`);
  check(s.manifest.customMenuBg && s.manifest.customVictoryBg && s.manifest.customDefeatBg, '第三轮主视觉背景已载入（menu / victory / defeat）');
  check(s.manifest.menuBg, '主页背景图已启用');
  const menuOverflow = await page.evaluate(() => ({
    sw: document.documentElement.scrollWidth,
    vw: window.innerWidth,
    btn: (() => {
      const r = document.getElementById('btn-start').getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height, bottom: r.bottom };
    })(),
  }));
  check(menuOverflow.sw <= menuOverflow.vw + 1, '主页无横向溢出');
  check(menuOverflow.btn.w > 300 && menuOverflow.btn.h >= 54 && menuOverflow.btn.bottom <= 844, '开始按钮尺寸与位置可点', `w=${menuOverflow.btn.w.toFixed(0)}, h=${menuOverflow.btn.h.toFixed(0)}`);
  const menuBgLoaded = await page.evaluate(() => {
    const img = document.getElementById('menu-bg');
    return img && !img.classList.contains('hidden') && img.naturalWidth > 0 && img.complete;
  });
  check(menuBgLoaded, '主页背景图实际加载成功');
  const hasKeyart = await page.evaluate(() => document.getElementById('screen-menu').classList.contains('has-keyart'));
  check(hasKeyart === s.manifest.customMenuBg, '专属封面存在时自动启用封面模式（隐藏 HTML 群像叠层）', `has-keyart=${hasKeyart}, customMenuBg=${s.manifest.customMenuBg}`);
  const cast = await page.evaluate(() => {
    const imgs = [...document.querySelectorAll('.menu-cast img')].map((im) => ({ loaded: im.complete && im.naturalWidth > 0, ...(() => { const r = im.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height }; })() }));
    const title = document.querySelector('.menu-hero').getBoundingClientRect();
    const bottom = document.querySelector('.menu-bottom').getBoundingClientRect();
    return { imgs, titleBottom: title.bottom, bottomTop: bottom.top };
  });
  if (s.manifest.customMenuBg) {
    const keyartInfo = await page.evaluate(() => {
      const img = document.getElementById('menu-bg');
      const castEl = document.querySelector('.menu-cast');
      const castDisplay = castEl ? getComputedStyle(castEl).display : 'none';
      const title = document.querySelector('.menu-title').getBoundingClientRect();
      const tag = document.querySelector('.menu-tag').getBoundingClientRect();
      const start = document.getElementById('btn-start').getBoundingClientRect();
      return { naturalW: img.naturalWidth, naturalH: img.naturalHeight, castDisplay, titleBottom: title.bottom, tagBottom: tag.bottom, startTop: start.top };
    });
    check(keyartInfo.naturalW >= 1000 && keyartInfo.naturalH >= 1700, '第三轮专属封面主视觉已加载（9:16 高清）', `${keyartInfo.naturalW}×${keyartInfo.naturalH}`);
    check(keyartInfo.castDisplay === 'none', '专属封面模式下隐藏 HTML 三守军叠层');
    check(keyartInfo.titleBottom < keyartInfo.startTop && keyartInfo.tagBottom < keyartInfo.startTop, '封面标题/标签与开始按钮区域不冲突', `tagBottom=${Math.round(keyartInfo.tagBottom)}, startTop=${Math.round(keyartInfo.startTop)}`);
  } else {
    check(cast.imgs.length === 3 && cast.imgs.every((i) => i.loaded), '主页守军群像三张立绘已加载');
    const artTop = Math.min(...cast.imgs.map((i) => i.top));
    const artBottom = Math.max(...cast.imgs.map((i) => i.bottom));
    check(artTop > 260 && artBottom <= 662, '主页群像位于标题与按钮之间，不压字不压按钮', `top=${Math.round(artTop)}, bottom=${Math.round(artBottom)}, titleBottom=${Math.round(cast.titleBottom)}, bottomTop=${Math.round(cast.bottomTop)}`);
  }
  await snap(page, '01_menu');

  section('2. 开始守城：点选卡牌、棋位部署、升级守军');
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
  await page.waitForTimeout(250);
  s = await state(page);
  check(s.status === 'playing', '游戏进入战斗状态');
  check(s.coachState === 'select', '新手引导第一步出现');
  check((await page.locator('#deck .card').count()) === 5, '底栏 5 张守军卡牌');
  const cardsLoaded = await page.evaluate(() =>
    [...document.querySelectorAll('#deck .card-art img')].every((img) => img.complete && img.naturalWidth > 0),
  );
  check(cardsLoaded, '卡牌头像均加载成功');
  const cardLayout = await page.evaluate(() => {
    const card = document.querySelector('#deck .card');
    const r = (sel) => {
      const b = card.querySelector(sel).getBoundingClientRect();
      return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, h: b.height };
    };
    return { card: card.getBoundingClientRect().toJSON(), art: r('.card-art'), name: r('.card-name'), cost: r('.card-cost') };
  });
  check(cardLayout.art.bottom <= cardLayout.name.top + 2, '卡牌头像与名称不重叠', `art.bottom=${cardLayout.art.bottom.toFixed(1)}, name.top=${cardLayout.name.top.toFixed(1)}`);
  check(cardLayout.name.bottom <= cardLayout.cost.top - 1, '卡牌名称与价格不重叠', `name.bottom=${cardLayout.name.bottom.toFixed(1)}, cost.top=${cardLayout.cost.top.toFixed(1)}`);
  const coachStart = await page.locator('#coach').boundingBox();
  check(coachStart && coachStart.y + coachStart.height <= 756 && coachStart.x + coachStart.width <= 318, '新手气泡位于卡组上方左侧，避开城门与擂鼓按钮', coachStart ? `x=${Math.round(coachStart.x)}..${Math.round(coachStart.x + coachStart.width)}, bottom=${Math.round(coachStart.y + coachStart.height)}` : 'missing');
  await snap(page, '02_game_start_tutorial');

  // 点选连弩手
  await page.click('#deck .card[data-unit="crossbow"]');
  await page.waitForTimeout(140);
  s = await state(page);
  check(s.selectedCard === 'crossbow', '点选卡牌后进入布防状态');
  check(await page.evaluate(() => document.getElementById('coach').classList.contains('hidden')), '选中卡牌后教学气泡自动收起');
  await clickPad(page, 0);
  await page.waitForTimeout(160);
  s = await state(page);
  check(s.deployed === 1 && s.coins === 120, '首次部署扣 60 军饷并占用棋位', `coins=${s.coins}`);
  check(s.selectedCard === null, '部署完成后自动收起卡牌选中态');
  check(s.coachState === 'upgrade', '新手引导推进到“升级守军”');
  check(await page.locator('#coach').isVisible(), '部署完成后升级教学气泡重新出现');
  check((await page.locator('#warcry-btn').isVisible()), '擂鼓助威按钮可见');

  // 点选守军 → 升级
  await clickUnit(page, 0);
  await page.waitForTimeout(150);
  check(await page.locator('#unit-panel').isVisible(), '点击守军打开详情面板');
  const panelTitle = await page.locator('#unit-panel .up-title').innerText();
  check(panelTitle.includes('连弩手') && panelTitle.includes('一阶'), '详情面板显示名称与阶位', panelTitle.replace(/\s+/g, ' '));
  await snap(page, '03_unit_panel');
  await page.click('#unit-panel [data-act="upgrade"]');
  await page.waitForTimeout(150);
  let level = await page.evaluate(() => window.__DIAOYU__.engine.defenders[0]?.level);
  s = await state(page);
  check(level === 2 && s.coins === 65, '花 55 军饷升级到二阶', `level=${level}, coins=${s.coins}`);
  const upgradedTitle = await page.locator('#unit-panel .up-title').innerText();
  check(upgradedTitle.includes('二阶'), '面板即时刷新为二阶');
  await snap(page, '04_unit_upgraded');
  await page.click('#unit-panel [data-act="close"]');
  check(!(await page.locator('#unit-panel').isVisible()), '关闭详情后卡牌栏恢复');
  check(await page.locator('#deck').isVisible(), '卡牌栏重新显示');

  section('3. 擂鼓助威、暂停与作战要诀');
  await page.click('#warcry-btn');
  await page.waitForTimeout(150);
  s = await state(page);
  check(await page.evaluate(() => window.__DIAOYU__.engine.warcryActive), '擂鼓助威释放后进入 6 秒增益');
  check(s.coachState === null, '首次助威后新手引导完成');
  check(await page.locator('#warcry-btn').evaluate((el) => el.classList.contains('active')), '助威按钮显示进行中状态');

  await page.click('#pause-btn');
  await page.waitForTimeout(150);
  s = await state(page);
  check(s.paused && (await page.locator('#pause-modal').isVisible()), '暂停按钮冻结战斗并打开暂停面板');
  await snap(page, '05_pause');
  const tPaused = s.time;
  await page.waitForTimeout(450);
  s = await state(page);
  check(Math.abs(s.time - tPaused) < 0.02, '暂停期间战斗时间不流逝');
  await page.click('#pause-howto');
  await page.waitForTimeout(200);
  check((await page.locator('#screen-howto').isVisible()) && !(await page.locator('#pause-modal').isVisible()), '暂停中可打开作战要诀');
  const howtoText = await page.locator('#howto-content').innerText();
  check(howtoText.includes('守将口诀') && howtoText.includes('历史小笺') && howtoText.includes('擂鼓助威'), '作战要诀包含玩法、克制与历史说明');
  check((await page.locator('#howto-content .counter-row').count()) === 12, '作战要诀列出 5 守军 + 7 敌军');
  await page.locator('#howto-content').evaluate((el) => (el.scrollTop = 420));
  await snap(page, '06_howto');
  await page.click('#howto-close');
  await page.waitForTimeout(150);
  check(await page.locator('#pause-modal').isVisible(), '关闭要诀后回到暂停面板');
  await page.click('#pause-resume');
  await page.waitForTimeout(150);
  s = await state(page);
  check(!s.paused && s.status === 'playing', '继续守城恢复战斗');

  section('4. 触屏点击与拖拽两种部署方式');
  // 推演到第 1 波清场后，再测试触屏和拖拽
  await page.evaluate(() => window.__DIAOYU__.advance(28));
  await page.waitForTimeout(150);
  s = await state(page);
  check(s.coins >= 95, '第 1 波后军饷足够继续部署', `coins=${s.coins}, kills=${s.kills}, time=${s.time.toFixed(1)}`);
  // 触屏点击部署投石兵到 2 号棋位
  const pads = await page.evaluate(() => window.__DIAOYU__.pads);
  const catapultCard = await page.locator('#deck .card[data-unit="catapult"]').boundingBox();
  await page.touchscreen.tap(catapultCard.x + catapultCard.width / 2, catapultCard.y + catapultCard.height / 2);
  await page.waitForTimeout(100);
  s = await state(page);
  check(s.selectedCard === 'catapult', '触屏点选卡牌进入布防');
  const pad2 = await toClient(page, pads[2].x, pads[2].y);
  await page.touchscreen.tap(pad2.x, pad2.y);
  await page.waitForTimeout(150);
  s = await state(page);
  check(s.deployed === 2, '触屏点按棋位成功部署投石兵', `deployed=${s.deployed}`);
  // 推演攒够火油兵的军饷（同时推进到第 3 波附近，便于截取中期画面）
  for (let i = 0; i < 4; i++) {
    s = await state(page);
    if (s.coins >= 110 || s.status !== 'playing') break;
    await page.evaluate(() => window.__DIAOYU__.advance(12));
    await page.waitForTimeout(80);
  }
  s = await state(page);
  check(s.coins >= 85 && s.status === 'playing', '推演后攒够火油兵军饷', `coins=${s.coins}, time=${s.time.toFixed(1)}`);
  // 拖拽火油兵到 3 号棋位
  const fireBox = await page.locator('#deck .card[data-unit="fire"]').boundingBox();
  const pad3 = await toClient(page, pads[3].x, pads[3].y);
  await page.mouse.move(fireBox.x + fireBox.width / 2, fireBox.y + fireBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(fireBox.x + fireBox.width / 2 + 8, fireBox.y + fireBox.height / 2 - 24, { steps: 3 });
  await page.mouse.move(pad3.x, pad3.y, { steps: 12 });
  await page.waitForTimeout(80);
  const dragging = await page.evaluate(() => ({
    ghost: !document.getElementById('drag-ghost').classList.contains('hidden'),
    hover: window.__DIAOYU__.state().hoverPad,
    selected: window.__DIAOYU__.state().selectedCard,
  }));
  check(dragging.ghost && dragging.hover === 3 && dragging.selected === 'fire', '拖拽时出现幽灵头像并高亮目标棋位', JSON.stringify(dragging));
  await snap(page, '07_dragging');
  await page.mouse.up();
  await page.waitForTimeout(180);
  s = await state(page);
  const padsState = await page.evaluate(() =>
    window.__DIAOYU__.engine.defenders.map((d) => ({ pad: d.padIndex, type: d.type, lvl: d.level })),
  );
  check(padsState.some((d) => d.pad === 3 && d.type === 'fire'), '拖拽松手成功部署火油兵', JSON.stringify(padsState));
  check(await page.evaluate(() => document.getElementById('drag-ghost').classList.contains('hidden')), '松手后幽灵头像隐藏');
  await snap(page, '08_game_mid');

  section('5. 完整通关推演：Boss 现身 → 击败蒙哥 → 大捷结算');
  await page.click('#pause-btn');
  await page.waitForTimeout(100);
  await page.click('#pause-restart');
  await page.waitForTimeout(250);
  s = await state(page);
  check(s.status === 'playing' && s.time < 1 && s.deployed === 0, '暂停中“重新开始”重置战斗');
  check(s.coachState === null, '已学会操作后重开不再弹出新手引导');

  await page.evaluate(() => window.__DIAOYU__.autoplay(133.5));
  await page.waitForTimeout(1050);
  s = await state(page);
  check(s.status === 'playing', '推演到 133 秒仍在战斗');
  check(s.bossHp != null && s.bossHp > 0, '第 8 波 Boss 蒙哥大汗已现身', `bossHp=${s.bossHp != null ? Math.round(s.bossHp) : null}`);
  check(s.deployed === 7, '参考布阵部署满 7 名守军', `units=${s.deployed}`);
  check(await page.locator('#boss-bar').isVisible(), 'Boss 血条显示在 HUD 下方');
  const bossText = await page.locator('#boss-bar').innerText();
  const bossAria = await page.locator('#boss-bar').getAttribute('aria-label');
  check(bossText.includes('蒙哥') && bossText.includes('%') && (bossAria ?? '').includes('上帝之鞭'), '紧凑 Boss 血条显示“蒙哥 + 百分比”，无障碍标签含称号', `${bossText.replace(/\s+/g, ' ')} / ${bossAria}`);
  const bossLayout = await page.evaluate(() => {
    const box = (sel) => {
      const el = document.querySelector(sel);
      if (!el || el.classList.contains('hidden')) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, w: r.width, h: r.height, right: r.right, bottom: r.bottom };
    };
    const overlap = (a, b) => (a && b ? !(a.right <= b.x + 1 || b.right <= a.x + 1 || a.bottom <= b.y + 1 || b.bottom <= a.y + 1) : false);
    const boss = box('#boss-bar');
    const combo = box('#combo-chip');
    const banner = box('#wave-banner');
    const toasts = [...document.querySelectorAll('#toast-layer .toast')].map((el) => {
      const r = el.getBoundingClientRect();
      return { x: r.left, y: r.top, right: r.right, bottom: r.bottom, text: el.textContent };
    });
    const toastRects = toasts;
    const pads = window.__DIAOYU__.pads;
    const pad0 = pads[0];
    // 首棋位角色面部与星级区域（立绘高约 78px，脚底在 pad.y+7）
    const face = { x: pad0.x - 34, y: pad0.y - 82, right: pad0.x + 34, bottom: pad0.y - 16 };
    return {
      boss, combo, banner, toastCount: toasts.length, toastTexts: toasts.map((t) => t.text), face,
      bossCompactOk: boss ? boss.x >= 276 && boss.x + boss.w <= 384 && boss.bottom <= 96 : false,
      bossFaceOverlap: overlap(boss, face),
      overlaps: {
        bossCombo: overlap(boss, combo), bossBanner: overlap(boss, banner), comboBanner: overlap(combo, banner),
        bossToast: toastRects.some((t) => overlap(boss, t)), bannerToast: toastRects.some((t) => overlap(banner, t)),
      },
    };
  });
  check(bossLayout.bossCompactOk, 'Boss 血条压缩为右上两行小条（宽 100，右对齐）', `boss x=${Math.round(bossLayout.boss.x)}..${Math.round(bossLayout.boss.x + bossLayout.boss.w)}, bottom=${Math.round(bossLayout.boss.bottom)}`);
  check(!bossLayout.bossFaceOverlap, 'Boss 血条不遮挡首棋位守军的脸与星级', `boss.x=${Math.round(bossLayout.boss.x)}, face.right=${Math.round(bossLayout.face.right)}`);
  check(!bossLayout.overlaps.bossCombo && !bossLayout.overlaps.bossBanner && !bossLayout.overlaps.comboBanner, 'Boss 血条、连破徽章与波次横幅互不遮挡', JSON.stringify(bossLayout.overlaps));
  check(bossLayout.toastCount <= 1, 'Boss 战波次奖励合并为单条提示', `count=${bossLayout.toastCount}, texts=${bossLayout.toastTexts.join(' / ')}`);
  check(!bossLayout.overlaps.bossToast && !bossLayout.overlaps.bannerToast, '提示条不遮挡 Boss 血条与波次横幅');
  check(s.manifest.tierSprites === 5, '三阶觉醒换绘资源已预载入', `tierSprites=${s.manifest.tierSprites}`);
  await snap(page, '09_boss');

  // 继续推演到 Boss 半血，验证“暴怒”阶段切换
  let enragedSeen = false;
  for (let k = 0; k < 12; k++) {
    await page.evaluate(() => window.__DIAOYU__.autoplay(2.2));
    await page.waitForTimeout(130);
    const st = await state(page);
    if (st.bossEnraged) {
      enragedSeen = true;
      break;
    }
    if (st.status !== 'playing' || st.bossHp == null) break;
  }
  check(enragedSeen, 'Boss 半血后进入暴怒阶段（立绘切换条件成立）');
  if (enragedSeen) {
    await page.waitForTimeout(260);
    await snap(page, '09b_boss_enraged');
  }

  await page.evaluate(() => window.__DIAOYU__.autoplay(80));
  s = await state(page);
  check(s.status === 'victory', '完整推演结果为胜利', `status=${s.status}, time=${s.time.toFixed(1)}, gate=${s.gateHp}, kills=${s.kills}`);
  check(s.bossHp === null, '蒙哥大汗已被击败');
  check(s.gateHp >= 8, '通关时城防仍有充足余量', `gateHp=${s.gateHp}`);
  check(s.time >= 140 && s.time <= 180, '通关时长落在 3 分钟设计区间', `${s.time.toFixed(1)} 秒`);
  check(s.kills >= 80, '击败绝大多数敌军', `${s.kills}/83`);
  const victoryArt = await page.evaluate(() => !!window.__DIAOYU__.assets.bg('victory'));
  // 大捷弹窗延迟 1.25 秒：先截下 Boss 以“折鞭”姿态停留、脸部无遮挡的画面（约 0.65–0.8 秒）
  await page.waitForTimeout(650);
  await snap(page, '09c_boss_defeated');
  await page.evaluate(() => window.__DIAOYU__.flushResult());
  await page.waitForSelector('#result-modal:not(.hidden)', { timeout: 3000 });
  await page.waitForTimeout(750);
  const resultText = await page.locator('#result-card').innerText();
  check((await page.locator('#result-card').evaluate((el) => el.classList.contains('has-result-bg'))) === victoryArt, '大捷结算：有专属胜利背景时启用背景模式', `customVictoryBg=${victoryArt}`);
  check(resultText.includes('钓鱼城大捷') && resultText.includes('上帝之鞭就此折断'), '胜利结算标题与主题文案');
  check((await page.locator('.result-star:not(.off)').count()) >= 2, '胜利结算显示 2–3 颗星', `${await page.locator('.result-star:not(.off)').count()} 星`);
  check((await page.locator('.result-stat').count()) === 6, '结算面板展示 6 项战绩');
  check(resultText.includes('击败蒙哥大汗'), '结算文案明确记录击败蒙哥大汗');
  await snap(page, '10_victory');

  section('6. 赏兵阁：56 张原画、7 枚徽章、11 件 3D 兵模');
  await page.click('[data-action="gallery"]');
  await page.waitForSelector('#screen-gallery:not(.hidden)');
  await page.waitForTimeout(250);
  check((await page.locator('#gallery-content .gallery-card').count()) >= 5 + 20, '守军页含 5 名主将 + 20 张造型变体', `${await page.locator('#gallery-content .gallery-card').count()} 张`);
  await snap(page, '11_gallery_units');
  await page.click('#screen-gallery .tab[data-tab="enemies"]');
  await page.waitForTimeout(250);
  const enemyCards = await page.locator('#gallery-content .gallery-card').count();
  check(enemyCards >= 7 + 28, '敌军页含 7 名主将 + 28 张造型变体', `${enemyCards} 张`);
  const bossCard = await page.locator('#gallery-content .gallery-card.wide').count();
  check(bossCard === 1, '蒙哥大汗使用宽幅主视觉卡片');
  await snap(page, '12_gallery_enemies');

  await page.click('#screen-gallery .tab[data-tab="symbols"]');
  await page.waitForTimeout(280);
  const symbolInfo = await page.evaluate(() => {
    const cards = [...document.querySelectorAll('#gallery-content .symbol-card')];
    return {
      count: cards.length,
      images: document.querySelectorAll('#gallery-content .symbol-art img').length,
      fallbacks: document.querySelectorAll('#gallery-content .symbol-fallback').length,
      text: cards.map((c) => c.innerText).join(' | '),
      names: cards.map((c) => c.dataset.symbol),
    };
  });
  check(symbolInfo.count === 7, '赏兵阁新增“象征”页：7 枚象征', symbolInfo.names.join('/'));
  check(['钓鱼城', '上帝之鞭', '连弩', '礌石', '火油', '神臂弩', '战鼓'].every((n) => symbolInfo.text.includes(n)), '象征页覆盖“城、鞭”与五守军精神');
  check(symbolInfo.text.includes('守土') && symbolInfo.text.includes('压力') && symbolInfo.text.includes('同心'), '象征页写明守土/压力/同心等含义');
  let s2 = await state(page);
  if (s2.manifest.emblems > 0) {
    check(s2.manifest.emblems === 7 && s2.manifest.loadedEmblems === 7 && symbolInfo.images === 7 && symbolInfo.fallbacks === 0, '七枚象征徽章图片全部加载并替换字印', `emblems=${s2.manifest.emblems}, loaded=${s2.manifest.loadedEmblems}, imgs=${symbolInfo.images}`);
  } else {
    check(symbolInfo.fallbacks === 7, '象征徽章未到货时用 7 枚汉字印章兜底');
  }
  await snap(page, '12b_symbols');

  await page.click('#screen-gallery .tab[data-tab="models"]');
  await page.waitForTimeout(400);
  check((await page.locator('#gallery-content .model-nav').count()) === 1, '3D 兵模页显示模型切换栏');
  let canvasOk = false;
  try {
    await page.waitForSelector('#model-stage canvas', { timeout: 12000 });
    canvasOk = true;
  } catch {
    canvasOk = false;
  }
  check(canvasOk, 'GLB 模型在 Three.js 画布中加载');
  check((await page.locator('#model-stage .model-error').count()) === 0, '3D 画面没有回退为错误提示');
  const modelInfo1 = await page.locator('.model-info-card').innerText();
  check(modelInfo1.includes('麦芽') || modelInfo1.length > 10, '展示第一件 3D 兵模信息', modelInfo1.split('\n')[0]);
  // 等 GLB 动作解析完成并生成默认动作按钮，再做断言（避免加载较慢时误判）
  await page.waitForSelector('#model-anims .anim-btn.active[data-anim="Trot"]', { timeout: 15000 });
  const anim1 = await page.evaluate(() => ({
    names: [...document.querySelectorAll('#model-anims .anim-btn')].map((b) => b.getAttribute('data-anim')),
    active: document.querySelector('#model-anims .anim-btn.active')?.getAttribute('data-anim') ?? '',
  }));
  check(anim1.names.length >= 2 && anim1.names.includes('Idle') && anim1.names.includes('Trot') && anim1.names.includes('Hello'), '3D 展示列出 GLB 真实动作按钮', anim1.names.join('/'));
  check(anim1.active === 'Trot', '麦芽默认播放 manifest 指定的 Trot（小跑）动作', anim1.active);
  await page.click('#model-anims .anim-btn[data-anim="Hello"]');
  await page.waitForTimeout(250);
  check(await page.locator('#model-anims .anim-btn[data-anim="Hello"]').evaluate((el) => el.classList.contains('active')), '点击动作按钮可精确切换到 Hello（招呼）动作');
  await page.click('#model-anims .anim-btn[data-anim="Trot"]');
  await page.waitForTimeout(200);
  await snap(page, '13_gallery_model_1');
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Charge"].active', { timeout: 12000 });
  const countText = await page.locator('.model-count').innerText();
  check(countText.trim().startsWith('2 /'), '可切换到第二件 3D 兵模', countText.trim());
  const modelInfo2 = await page.locator('.model-info-card').innerText();
  check(modelInfo2.includes('卷角冲车') && modelInfo2.includes('动作：冲撞'), '器械模型标注为“动作：冲撞”而非骨骼动画', modelInfo2.replace(/\n+/g, ' / '));
  const anim2 = await page.evaluate(() => ({ names: [...document.querySelectorAll('#model-anims .anim-btn')].map((b) => b.getAttribute('data-anim')), active: document.querySelector('#model-anims .anim-btn.active')?.getAttribute('data-anim') ?? '' }));
  check(anim2.names.includes('Charge') && anim2.active === 'Charge', '卷角冲车默认播放 Charge（冲撞）动作', `${anim2.active}`);
  try {
    await page.waitForSelector('#model-stage canvas', { timeout: 12000 });
    canvasOk = true;
  } catch {
    canvasOk = false;
  }
  check(canvasOk, '第二件 3D 兵模（冲车）加载成功');
  await snap(page, '14_gallery_model_2');

  // 第三件：小虎战鼓（Beat）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Beat"].active', { timeout: 12000 });
  const modelInfo3 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('3 /') && modelInfo3.includes('小虎战鼓') && modelInfo3.includes('动作：击鼓'), '第三件 3D 兵模：小虎战鼓 / 动作：击鼓', modelInfo3.replace(/\n+/g, ' / '));

  // 第四件：钓鱼城城楼（FlagWave）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="FlagWave"].active', { timeout: 15000 });
  const modelInfo4 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('4 /') && modelInfo4.includes('钓鱼城城楼') && modelInfo4.includes('守土象征') && modelInfo4.includes('动作：挥旗'), '第四件 3D 兵模：钓鱼城城楼 / 动作：挥旗（守土象征）', modelInfo4.replace(/\n+/g, ' / '));
  check((await page.locator('#model-stage canvas').count()) === 1, '城楼 GLB 在 Three.js 中加载成功');
  await page.waitForTimeout(450);
  await snap(page, '14b_model_gate');

  // 第五件：Q 版连弩手（骨骼动画 Idle / Shoot）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Shoot"].active', { timeout: 15000 });
  const modelInfo5 = await page.locator('.model-info-card').innerText();
  const anim5 = await page.evaluate(() => [...document.querySelectorAll('#model-anims .anim-btn')].map((b) => b.getAttribute('data-anim')));
  check((await page.locator('.model-count').innerText()).trim().startsWith('5 /') && modelInfo5.includes('连弩手') && modelInfo5.includes('守军象征') && modelInfo5.includes('骨骼动画：射击'), '第五件 3D 兵模：Q 版连弩手 / 骨骼动画：射击', modelInfo5.replace(/\n+/g, ' / '));
  check(anim5.includes('Idle') && anim5.includes('Shoot'), '连弩手 GLB 同时提供 Idle 与 Shoot 两段动作', anim5.join('/'));
  await page.click('#model-anims .anim-btn[data-anim="Idle"]');
  await page.waitForTimeout(350);
  check(await page.locator('#model-anims .anim-btn[data-anim="Idle"]').evaluate((el) => el.classList.contains('active')), '连弩手可切换回 Idle（待机）动作');
  await page.waitForTimeout(450);
  await snap(page, '14c_model_crossbowman');

  // 第六件：上帝之鞭（Wave）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Wave"].active', { timeout: 15000 });
  const modelInfo6 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('6 /') && modelInfo6.includes('上帝之鞭') && modelInfo6.includes('征服象征') && modelInfo6.includes('动作：挥舞'), '第六件 3D 兵模：上帝之鞭 / 动作：挥舞（征服象征）', modelInfo6.replace(/\n+/g, ' / '));
  await page.waitForTimeout(500);
  await snap(page, '14d_model_whip');

  // 缩略图导航：11 件模型均可快速跳转；点击第 7 件「轻骑斥候」
  const thumbCount = await page.locator('#gallery-content .model-thumb').count();
  check(thumbCount === 11, '3D 兵模缩略图导航共 11 件', `${thumbCount} 个缩略图`);
  await page.click('#gallery-content .model-thumb[data-model-jump="6"]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Attack"].active', { timeout: 15000 });
  const modelInfo7 = await page.locator('.model-info-card').innerText();
  const anim7 = await page.evaluate(() => [...document.querySelectorAll('#model-anims .anim-btn')].map((b) => b.getAttribute('data-anim')));
  check((await page.locator('.model-count').innerText()).trim().startsWith('7 /') && modelInfo7.includes('轻骑斥候') && modelInfo7.includes('草原轻骑') && modelInfo7.includes('骨骼动画：攻击'), '第 7 件：Q 版轻骑斥候（麦芽 + 骑手）/ 骨骼动画：攻击', modelInfo7.replace(/\n+/g, ' / '));
  check(anim7.includes('Attack') && anim7.includes('Idle') && anim7.includes('Trot'), '轻骑斥候 GLB 提供 Attack / Idle / Trot 三段动作', anim7.join('/'));
  check((await page.locator('#model-stage canvas').count()) === 1, '轻骑斥候 GLB 在 Three.js 中加载成功');
  await page.waitForTimeout(650);
  const thumbView = await page.evaluate(() => {
    const strip = document.querySelector('.model-thumbs');
    const active = strip?.querySelector('.model-thumb.active');
    if (!strip || !active) return { jump: '', inView: false };
    const sr = strip.getBoundingClientRect();
    const ar = active.getBoundingClientRect();
    return { jump: active.getAttribute('data-model-jump') ?? '', inView: ar.left >= sr.left - 2 && ar.right <= sr.right + 2 };
  });
  check(thumbView.jump === '6' && thumbView.inView, '缩略图条自动横向滚动，选中的第 7 件保持可见', JSON.stringify(thumbView));
  await snap(page, '14e_model_rider');

  // 第 8 件：神臂弩（Idle / Shoot）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Shoot"].active', { timeout: 15000 });
  const modelInfo8 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('8 /') && modelInfo8.includes('神臂弩') && modelInfo8.includes('守军重器') && modelInfo8.includes('骨骼动画：射击'), '第 8 件：Q 版神臂弩 / 骨骼动画：射击', modelInfo8.replace(/\n+/g, ' / '));
  await page.waitForTimeout(450);
  await snap(page, '14f_model_heavy');

  // 第 9 件：火油兵（Idle / Throw）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Throw"].active', { timeout: 15000 });
  const modelInfo9 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('9 /') && modelInfo9.includes('火油兵') && modelInfo9.includes('守军火攻') && modelInfo9.includes('骨骼动画：投掷'), '第 9 件：Q 版火油兵 / 骨骼动画：投掷', modelInfo9.replace(/\n+/g, ' / '));
  await page.waitForTimeout(450);
  await snap(page, '14g_model_fire');

  // 第 10 件：投石兵（Idle / Shoot）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Shoot"].active', { timeout: 15000 });
  const modelInfo10 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('10 /') && modelInfo10.includes('投石兵') && modelInfo10.includes('守军破阵') && modelInfo10.includes('骨骼动画：射击'), '第 10 件：Q 版投石兵 / 骨骼动画：射击', modelInfo10.replace(/\n+/g, ' / '));
  await page.waitForTimeout(450);
  await snap(page, '14h_model_catapult');

  // 第 11 件：战鼓手（Idle / Beat）
  await page.click('[data-model-next]');
  await page.waitForSelector('#model-anims .anim-btn[data-anim="Beat"].active', { timeout: 15000 });
  const modelInfo11 = await page.locator('.model-info-card').innerText();
  check((await page.locator('.model-count').innerText()).trim().startsWith('11 /') && modelInfo11.includes('战鼓手') && modelInfo11.includes('守军助威') && modelInfo11.includes('骨骼动画：击鼓'), '第 11 件：Q 版战鼓手 / 骨骼动画：击鼓', modelInfo11.replace(/\n+/g, ' / '));
  await page.waitForTimeout(450);
  await snap(page, '14i_model_drummer');

  await page.click('#gallery-close');
  await page.waitForTimeout(250);
  check(await page.locator('#result-modal').isVisible(), '从结算进入赏兵阁后关闭可回到结算');

  section('7. 返回主页、最佳战绩、作战要诀与失败流程');
  await page.click('[data-action="home"]');
  await page.waitForTimeout(300);
  check(await page.locator('#screen-menu').isVisible(), '结算后可返回主页');
  const recordText = await page.locator('#menu-record').innerText();
  check(recordText.includes('最佳战绩') && /★/.test(recordText) && recordText.includes('城防'), '主页记录最佳战绩', recordText);
  await snap(page, '15_menu_record');

  await page.click('#btn-howto');
  await page.waitForTimeout(200);
  check(await page.locator('#screen-howto').isVisible(), '主页可打开作战要诀');
  await page.click('#howto-close');
  await page.waitForTimeout(150);
  check(await page.locator('#screen-menu').isVisible(), '关闭要诀回到主页');

  // 失败流程：重开一局，不部署任何守军，直接推演到城破
  await page.click('#btn-start');
  await page.waitForFunction(() => window.__DIAOYU__.state().status === 'playing');
  await page.evaluate(() => window.__DIAOYU__.advance(95));
  s = await state(page);
  check(s.status === 'defeat' && s.defeatReason === 'gate', '不部署任何守军会城破失败', `t=${s.time.toFixed(1)}, gate=${s.gateHp}`);
  await page.evaluate(() => window.__DIAOYU__.flushResult());
  await page.waitForSelector('#result-modal:not(.hidden)');
  await page.waitForTimeout(500);
  const defeatText = await page.locator('#result-card').innerText();
  const defeatArt = await page.evaluate(() => !!window.__DIAOYU__.assets.bg('defeat'));
  check((await page.locator('#result-card').evaluate((el) => el.classList.contains('has-result-bg'))) === defeatArt, '失败结算：有专属失守背景时启用背景模式', `customDefeatBg=${defeatArt}`);
  check(defeatText.includes('城门失守') && defeatText.includes('再战一局'), '失败结算展示标题与鼓励文案');
  check(defeatText.includes('守将锦囊'), '失败结算给出针对性布阵建议');
  await snap(page, '16_defeat');
  await page.click('[data-action="retry"]');
  await page.waitForFunction(() => window.__DIAOYU__.state().status === 'playing');
  s = await state(page);
  check(s.status === 'playing' && s.time < 1 && s.deployed === 0, '失败后“重整旗鼓”可立即重开');

  // 专门的五守军三阶觉醒合影（验证双弩/星石/双罐/金角/鼓环与脚底金环）
  const tier3Ok = await page.evaluate(() => window.__DIAOYU__.tier3Demo());
  await page.waitForTimeout(160);
  const tiers = await page.evaluate(() => window.__DIAOYU__.engine.defenders.map((d) => ({ type: d.type, level: d.level })));
  check(tier3Ok && tiers.length === 5 && tiers.every((d) => d.level === 3), '三阶觉醒合影：五名守军均升至三阶', tiers.map((d) => `${d.type}=Lv${d.level}`).join(', '));
  await page.evaluate(() => window.__DIAOYU__.advance(1.5));
  await page.waitForTimeout(260);
  await snap(page, '09d_tier3_lineup');

  check(errs.length === 0, '主流程无控制台错误、页面异常或资源 4xx/5xx', errs.slice(0, 3).join(' | '));
  fs.writeFileSync(path.join(shotsDir, 'console-main.json'), JSON.stringify(errs, null, 2));
  await ctx.close();
}

// ============================================================
// 多尺寸适配测试
// ============================================================
async function runResponsive(browser) {
  section('8. 多尺寸适配：小屏、大屏、平板与桌面');
  const viewports = [
    { name: '360×640 小屏', width: 360, height: 640, mobile: true },
    { name: '430×932 大屏手机', width: 430, height: 932, mobile: true },
    { name: '820×1180 平板竖屏', width: 820, height: 1180, mobile: true },
    { name: '1440×900 桌面', width: 1440, height: 900, mobile: false },
  ];
  for (const vp of viewports) {
    const { ctx, page, errs } = await bootPage(browser, { width: vp.width, height: vp.height }, { isMobile: vp.mobile, hasTouch: vp.mobile, dpr: vp.mobile ? 2 : 1 });
    const m = await stageMetrics(page);
    const fits = m.left >= -1 && m.top >= -1 && m.left + m.width <= vp.width + 1 && m.top + m.height <= vp.height + 1;
    check(fits, `${vp.name} 舞台完整适配在视口内`, `stage=${m.width.toFixed(1)}×${m.height.toFixed(1)} @${m.left.toFixed(1)},${m.top.toFixed(1)}`);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1 && document.documentElement.scrollHeight <= window.innerHeight + 1);
    check(overflow, `${vp.name} 无页面级滚动溢出`);
    const menuButtonInside = await page.evaluate(() => {
      const r = document.getElementById('btn-start').getBoundingClientRect();
      return r.left >= 0 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1 && r.width > 180;
    });
    check(menuButtonInside, `${vp.name} 开始按钮在可视区域内`);
    await page.click('#btn-start');
    await page.waitForFunction(() => window.__DIAOYU__.state().mode === 'game');
    await page.waitForTimeout(150);
    await page.click('#deck .card[data-unit="crossbow"]');
    await clickPad(page, 0);
    await page.waitForTimeout(150);
    const s = await state(page);
    check(s.deployed === 1, `${vp.name} 可按压卡牌并点击棋位部署`, `deployed=${s.deployed}, scale=${s.scale.toFixed(2)}`);
    // 画布实际绘制：检查像素方差而非只看元素存在
    const canvasStats = await page.evaluate(() => {
      const c = document.getElementById('game-canvas');
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let n = 0, sum = 0, sum2 = 0;
      for (let i = 0; i < d.length; i += 4 * 997) {
        const v = (d[i] + d[i + 1] + d[i + 2]) / 3;
        sum += v;
        sum2 += v * v;
        n++;
      }
      const mean = sum / n;
      return { mean, variance: sum2 / n - mean * mean, w: c.width, h: c.height };
    });
    check(canvasStats.variance > 120 && canvasStats.mean > 25, `${vp.name} 战场画布有正常像素内容`, `var=${canvasStats.variance.toFixed(0)}, mean=${canvasStats.mean.toFixed(0)}`);
    if (vp.width === 360) await snap(page, '17_responsive_360x640');
    if (vp.width === 1440) await snap(page, '18_desktop_1440x900');
    check(errs.length === 0, `${vp.name} 无控制台错误`, errs.slice(0, 2).join(' | '));
    await ctx.close();
  }

  // 横屏提示/适配：保证能完整显示，不崩溃
  const { ctx, page, errs } = await bootPage(browser, { width: 844, height: 390 }, { isMobile: true, hasTouch: true, dpr: 2 });
  const m = await stageMetrics(page);
  check(m.width <= 844 && m.height <= 390 && m.left >= 0 && m.top >= 0, '844×390 横屏下舞台整体适配不裁切', `${m.width.toFixed(0)}×${m.height.toFixed(0)}`);
  await ctx.close();
}

// ============================================================
// 主入口
// ============================================================
const server = spawn(process.execPath, [path.join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
let serverLog = '';
server.stdout.on('data', (d) => (serverLog += d.toString()));
server.stderr.on('data', (d) => (serverLog += d.toString()));

let browser;
try {
  await waitServer(BASE);
  browser = await chromium.launch({
    executablePath: chromePath,
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--disable-gpu-sandbox',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
  await runMainFlow(browser);
  await runResponsive(browser);
} catch (err) {
  failures.push(`FATAL: ${err.message}`);
  console.error('\n💥 测试中断:', err.stack || err);
} finally {
  if (browser) await browser.close().catch(() => {});
  server.kill();
  fs.writeFileSync(path.join(shotsDir, 'e2e-report.md'), `# E2E 验收记录\n\n${log.join('\n')}\n\n${failures.length ? `## 失败项 (${failures.length})\n${failures.map((f) => `- ${f}`).join('\n')}` : '## 结果\n全部通过'}\n`);
}

console.log(`\n========== E2E 汇总 ==========`);
console.log(`通过 ${log.filter((l) => l.startsWith('✓')).length} 项，失败 ${failures.length} 项`);
if (failures.length) {
  console.log('失败项：');
  for (const f of failures) console.log(' -', f);
  if (serverLog) console.log('server log:', serverLog.slice(-800));
  process.exitCode = 1;
} else {
  console.log('全部通过 ✅');
}
