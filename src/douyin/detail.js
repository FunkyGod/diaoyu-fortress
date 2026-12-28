// 详情页场景：Canvas 2D 完整玩法（复用主版本引擎与战场渲染器，HUD/卡组/面板/结算全部画在画布上）。
// 无 DOM 交互、无运行时音频合成、无外链；3D 兵模改为静态预览；最高战绩走 dy 云存档。

const W = 390;
const H = 844;
const DECK_Y = 756;

let shared = null; // { assets, engine, renderer, offscreen, loading, loaded, loadError, bgMenu, bgVictory, bgDefeat }

function getShared() {
  if (shared) return shared;
  const G = window.__DIAOYU_DY__;
  const assets = new G.AssetStore();
  const offscreen = document.createElement('canvas');
  const state = {
    G,
    assets,
    engine: null,
    renderer: null,
    offscreen,
    loading: null,
    loaded: false,
    loadError: false,
    bgMenu: null,
    bgVictory: null,
    bgDefeat: null,
  };
  state.loading = assets.load().then(function () {
    state.engine = new G.GameEngine();
    state.renderer = new G.BattleRenderer(offscreen, assets);
    state.bgMenu = assets.bg('menu') || assets.bg('battle');
    state.bgVictory = assets.bg('victory');
    state.bgDefeat = assets.bg('defeat');
    state.loaded = true;
  }).catch(function (err) {
    console.warn('[assets] load failed', err);
    state.loadError = true;
  });
  shared = state;
  return state;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function formatTime(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
}

function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

export function createScene() {
  let app = null;
  let S = null;
  let mode = 'loading'; // loading | menu | game | pause | result | gallery | howto
  let prevMode = 'menu';
  let selectedCard = null;
  let selectedDefenderId = null;
  let drag = null;
  let hoverPad = null;
  let coach = null;
  let coachAt = 0;
  let toasts = [];
  let banner = null;
  let bannerTimer = 0;
  let result = null;
  let resultOpen = false;
  let resultScheduled = false;
  let resultTimer = null;
  let battleEnding = false;
  let best = null;
  let tutorialSeen = false;
  let cloudLoaded = false;
  let cloudDirty = false;
  let cloudTimer = null;
  let cloudSaving = false;
  let gallery = { tab: 0, page: 0 };
  let howtoPage = 0;
  let press = null;
  let uiTime = 0;
  let lastWaveToast = null;
  let waveToastTimer = 0;
  let last = 0;

  // ---------------- 云存档 ----------------
  function mergeArchive(data) {
    if (!data || typeof data !== 'object') return;
    if (data.best && typeof data.best.stars === 'number') {
      const b = data.best;
      if (!best || b.stars > best.stars || (b.stars === best.stars && b.gateHp > best.gateHp)) best = b;
    }
    if (data.tutorialSeen) tutorialSeen = true;
  }
  function cloudStart() {
    if (cloudLoaded) return;
    try {
      const p = dy.loadArchive && dy.loadArchive();
      if (!p || typeof p.then !== 'function') { cloudLoaded = true; return; }
      p.then(function (res) {
        if (res && res.ok && res.exist) {
          try { mergeArchive(JSON.parse(res.archive)); } catch (e) { /* ignore */ }
        }
        cloudLoaded = true;
        if (cloudDirty) scheduleCloudSave();
      }).catch(function () { cloudLoaded = true; });
    } catch (e) { cloudLoaded = true; }
  }
  function scheduleCloudSave() {
    cloudDirty = true;
    if (!cloudLoaded || cloudSaving || cloudTimer !== null) return;
    cloudTimer = setTimeout(flushCloudSave, 600);
  }
  function flushCloudSave() {
    cloudTimer = null;
    if (!cloudLoaded || cloudSaving || !cloudDirty) return;
    cloudSaving = true;
    cloudDirty = false;
    try {
      const text = JSON.stringify({ best: best, tutorialSeen: tutorialSeen });
      const p = dy.saveArchive && dy.saveArchive(text);
      if (p && typeof p.then === 'function') {
        p.then(function () { cloudSaving = false; if (cloudDirty) scheduleCloudSave(); })
          .catch(function () { cloudSaving = false; cloudDirty = true; });
      } else {
        cloudSaving = false;
      }
    } catch (e) {
      cloudSaving = false;
      cloudDirty = true;
    }
  }

  // ---------------- 布局与坐标 ----------------
  function stageLayout() {
    const box = app.box || { left: 0, top: 0, right: 720, bottom: 1560, width: 720, height: 1560 };
    const bw = box.right - box.left;
    const bh = box.bottom - box.top;
    const s = Math.min(bw / W, bh / H);
    return { x: box.left + (bw - W * s) / 2, y: box.top + (bh - H * s) / 2, s: s, box: box };
  }
  function toLogical(p) {
    const L = stageLayout();
    return { x: (p.x - L.x) / L.s, y: (p.y - L.y) / L.s };
  }
  function inStage(q) {
    return q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H;
  }

  // ---------------- 游戏流程 ----------------
  function resetBattle() {
    const G = S.G;
    S.engine.reset();
    S.engine.start();
    S.renderer.resetEffects();
    selectedCard = null;
    selectedDefenderId = null;
    drag = null;
    hoverPad = null;
    coach = tutorialSeen ? null : 'select';
    coachAt = 0;
    toasts = [];
    banner = null;
    bannerTimer = 0;
    result = null;
    resultOpen = false;
    resultScheduled = false;
    battleEnding = false;
    if (resultTimer) { clearTimeout(resultTimer); resultTimer = null; }
    mode = 'game';
  }

  function handleEvents(events) {
    if (!events.length) return;
    S.renderer.handleEvents(events);
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'waveStart') {
        banner = { kicker: ev.boss ? '第 ' + (ev.index + 1) + ' 波 · 决战' : '第 ' + (ev.index + 1) + ' 波', name: ev.name || '', sub: ev.subtitle || '', boss: !!ev.boss, t: 0 };
        bannerTimer = ev.boss ? 3.6 : 2.6;
      } else if (ev.type === 'waveClear') {
        lastWaveToast = lastWaveToast || { count: 0, bonus: 0, index: 0 };
        lastWaveToast.count += 1;
        lastWaveToast.bonus += Number(ev.bonus || 0);
        lastWaveToast.index = Number(ev.index || 0);
        if (!waveToastTimer) {
          waveToastTimer = setTimeout(function () {
            waveToastTimer = 0;
            if (!lastWaveToast) return;
            const p = lastWaveToast;
            lastWaveToast = null;
            const text = p.count > 1 ? '连退 ' + p.count + ' 波 · 军饷 +' + p.bonus : '第 ' + (p.index + 1) + ' 波击退 · 军饷 +' + p.bonus;
            pushToast(text, '#ffe9b0', 1.8);
          }, 700);
        }
      } else if (ev.type === 'finalPush') {
        pushToast('最后总攻！残余敌军冲向城门', '#ffb199', 2.4);
      } else if (ev.type === 'victory' || ev.type === 'defeat') {
        scheduleResult(ev);
      }
    }
  }

  function pushToast(text, color, dur) {
    toasts.push({ text: text, color: color || '#fff4d6', life: dur || 1.6, max: dur || 1.6 });
    if (toasts.length > 3) toasts.shift();
  }

  function scheduleResult(ev) {
    if (resultScheduled) return;
    resultScheduled = true;
    battleEnding = true;
    selectedCard = null;
    selectedDefenderId = null;
    drag = null;
    hoverPad = null;
    coach = null;
    tutorialSeen = true;
    scheduleCloudSave();
    const payload = {
      type: ev.result,
      result: ev.result,
      time: ev.time || S.engine.time,
      gateHp: ev.gateHp != null ? ev.gateHp : S.engine.gateHp,
      stars: ev.stars != null ? ev.stars : S.engine.stars,
      kills: ev.stats ? ev.stats.kills : S.engine.stats.kills,
      maxCombo: ev.stats ? ev.stats.maxCombo : S.engine.maxCombo,
    };
    if (ev.result === 'victory') {
      const rec = { stars: payload.stars, gateHp: payload.gateHp, time: payload.time, kills: payload.kills };
      if (!best || rec.stars > best.stars || (rec.stars === best.stars && rec.gateHp > best.gateHp)) {
        best = rec;
        scheduleCloudSave();
      }
    }
    if (resultTimer) clearTimeout(resultTimer);
    resultTimer = setTimeout(function () {
      resultTimer = null;
      result = payload;
      resultOpen = true;
      mode = 'result';
      app.invalidate();
    }, ev.result === 'victory' ? 1250 : 780);
  }

  function placeUnit(type, padIndex) {
    const res = S.engine.placeUnit(padIndex, type);
    if (res.ok) {
      handleEvents(S.engine.drainEvents());
      selectedCard = null;
      if (coach === 'select') { coach = 'upgrade'; coachAt = S.engine.time; }
      app.vibrate();
    }
    return res.ok;
  }
  function upgradeSelected() {
    if (selectedDefenderId == null) return false;
    const res = S.engine.upgradeUnit(selectedDefenderId);
    if (res.ok) {
      handleEvents(S.engine.drainEvents());
      app.vibrate();
    } else if (res.reason === 'coins') {
      pushToast('军饷不足', '#ffb199', 1.2);
    }
    return res.ok;
  }
  function sellSelected() {
    if (selectedDefenderId == null) return false;
    const res = S.engine.sellUnit(selectedDefenderId);
    if (res.ok) {
      handleEvents(S.engine.drainEvents());
      selectedDefenderId = null;
      app.vibrate();
    }
    return res.ok;
  }
  function useWarcry() {
    if (S.engine.useWarcry()) {
      handleEvents(S.engine.drainEvents());
      if (coach) coach = null;
      app.vibrate();
      return true;
    }
    pushToast('擂鼓冷却中', '#ffb199', 1.2);
    return false;
  }
  function padAt(lx, ly, maxDist) {
    const pads = S.G.config.PADS;
    let bestIdx = null;
    let bestD = maxDist || 34;
    for (let i = 0; i < pads.length; i++) {
      const d = Math.hypot(pads[i].x - lx, pads[i].y - ly);
      if (d < bestD) { bestD = d; bestIdx = i; }
    }
    return bestIdx;
  }
  function defenderAt(lx, ly) {
    const defs = S.engine.defenders;
    let hit = null;
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      if (Math.abs(lx - d.x) <= 32 && ly >= d.y - 66 && ly <= d.y + 20) hit = d;
    }
    return hit;
  }

  // ---------------- 菜单 / 按钮布局 ----------------
  function menuButtons() {
    return {
      start: { x: 45, y: 610, w: 300, h: 64 },
      gallery: { x: 45, y: 690, w: 142, h: 50 },
      howto: { x: 203, y: 690, w: 142, h: 50 },
    };
  }
  function resultButtons() {
    return {
      retry: { x: 60, y: 600, w: 270, h: 58 },
      home: { x: 60, y: 674, w: 270, h: 50 },
    };
  }
  function pauseButtons() {
    return {
      resume: { x: 60, y: 380, w: 270, h: 56 },
      restart: { x: 60, y: 450, w: 270, h: 50 },
      howto: { x: 60, y: 512, w: 270, h: 50 },
      home: { x: 60, y: 574, w: 270, h: 50 },
    };
  }
  function deckCardRects() {
    const arr = [];
    const order = S.G.config.UNIT_ORDER;
    for (let i = 0; i < order.length; i++) {
      arr.push({ type: order[i], x: 8 + i * 76, y: 764, w: 70, h: 74 });
    }
    return arr;
  }
  function unitPanelButtons() {
    return {
      upgrade: { x: 18, y: 782, w: 116, h: 46 },
      sell: { x: 142, y: 782, w: 96, h: 46 },
      close: { x: 246, y: 782, w: 64, h: 46 },
    };
  }
  function galleryLayout() {
    return {
      tabs: [0, 1, 2, 3].map(function (i) { return { i: i, x: 18 + i * 88, y: 92, w: 84, h: 44 }; }),
      cards: [0, 1, 2, 3].map(function (i) { return { i: i, x: 20 + (i % 2) * 180, y: 152 + Math.floor(i / 2) * 236, w: 170, h: 220 }; }),
      prev: { x: 24, y: 700, w: 110, h: 48 },
      next: { x: 256, y: 700, w: 110, h: 48 },
      close: { x: 320, y: 28, w: 48, h: 48 },
    };
  }
  function galleryItems() {
    const m = S.assets.manifest;
    if (gallery.tab === 0) return m.gallery.units.map(function (x) { return { img: S.assets.galleryFile(x.file), title: x.name, sub: x.variant }; });
    if (gallery.tab === 1) return m.gallery.enemies.map(function (x) { return { img: S.assets.galleryFile(x.file), title: x.name, sub: x.variant }; });
    if (gallery.tab === 2) return m.emblems.map(function (x) { return { img: S.assets.galleryFile(x.file), title: x.name, sub: x.symbol }; });
    return m.models.map(function (x) { return { img: S.assets.galleryFile(x.preview), title: x.name, sub: x.role }; });
  }
  function galleryPages() {
    return Math.max(1, Math.ceil(galleryItems().length / 4));
  }
  function hit(r, q) { return r && q.x >= r.x && q.x <= r.x + r.w && q.y >= r.y && q.y <= r.y + r.h; }

  // ---------------- 输入 ----------------
  function onDown(q, e) {
    const L = stageLayout();
    let target = null;
    if (mode === 'menu') {
      const b = menuButtons();
      if (hit(b.start, q)) target = { kind: 'start' };
      else if (hit(b.gallery, q)) target = { kind: 'gallery' };
      else if (hit(b.howto, q)) target = { kind: 'howto' };
    } else if (mode === 'game') {
      if (q.x >= 336 && q.x <= 386 && q.y >= 6 && q.y <= 58) target = { kind: 'pause' };
      else if (Math.hypot(q.x - 346, q.y - 706) <= 42) target = { kind: 'warcry' };
      else if (selectedDefenderId != null && q.y >= DECK_Y) {
        const pb = unitPanelButtons();
        if (hit(pb.upgrade, q)) target = { kind: 'upgrade' };
        else if (hit(pb.sell, q)) target = { kind: 'sell' };
        else if (hit(pb.close, q)) target = { kind: 'close-panel' };
      } else if (q.y >= DECK_Y) {
        const cards = deckCardRects();
        for (let i = 0; i < cards.length; i++) {
          if (hit(cards[i], q)) { target = { kind: 'card', type: cards[i].type }; break; }
        }
      } else if (q.y < 748) {
        const pad = padAt(q.x, q.y, 34);
        const def = defenderAt(q.x, q.y);
        if (selectedCard && pad != null) target = { kind: 'place', pad: pad, type: selectedCard };
        else if (def) target = { kind: 'unit', id: def.id };
        else if (pad != null && S.engine.getDefenderAtPad(pad)) {
          const d = S.engine.getDefenderAtPad(pad);
          target = { kind: 'unit', id: d.id };
        } else if (selectedCard) target = { kind: 'cancel-select' };
      }
      // 拖动卡牌到棋位
      const cards = deckCardRects();
      for (let i = 0; i < cards.length; i++) {
        if (hit(cards[i], q)) { target = { kind: 'card', type: cards[i].type, draggable: true }; break; }
      }
    } else if (mode === 'pause') {
      const b = pauseButtons();
      if (hit(b.resume, q)) target = { kind: 'resume' };
      else if (hit(b.restart, q)) target = { kind: 'restart' };
      else if (hit(b.howto, q)) target = { kind: 'howto' };
      else if (hit(b.home, q)) target = { kind: 'home' };
    } else if (mode === 'result') {
      const b = resultButtons();
      if (hit(b.retry, q)) target = { kind: 'retry' };
      else if (hit(b.home, q)) target = { kind: 'home' };
    } else if (mode === 'gallery') {
      const gl = galleryLayout();
      if (hit(gl.close, q)) target = { kind: 'gallery-close' };
      else {
        for (let i = 0; i < gl.tabs.length; i++) if (hit(gl.tabs[i], q)) target = { kind: 'gallery-tab', tab: i };
        if (!target) {
          if (hit(gl.prev, q)) target = { kind: 'gallery-prev' };
          else if (hit(gl.next, q)) target = { kind: 'gallery-next' };
        }
      }
    } else if (mode === 'howto') {
      if (q.x >= 320 && q.x <= 372 && q.y >= 28 && q.y <= 80) target = { kind: 'howto-close' };
      else if (q.x >= 24 && q.x <= 144 && q.y >= 700 && q.y <= 752) target = { kind: 'howto-prev' };
      else if (q.x >= 246 && q.x <= 366 && q.y >= 700 && q.y <= 752) target = { kind: 'howto-next' };
      else target = { kind: 'howto-next' };
    }
    return target;
  }

  function activate(target, q) {
    if (!target) return;
    switch (target.kind) {
      case 'start':
      case 'retry':
        resetBattle();
        break;
      case 'restart':
        resetBattle();
        break;
      case 'resume':
        mode = 'game';
        break;
      case 'home':
        mode = 'menu';
        if (S.engine) S.engine.reset();
        break;
      case 'pause':
        if (mode === 'game' && S.engine.status === 'playing') { mode = 'pause'; selectedCard = null; selectedDefenderId = null; drag = null; }
        break;
      case 'warcry':
        useWarcry();
        break;
      case 'card':
        selectedDefenderId = null;
        selectedCard = selectedCard === target.type ? null : target.type;
        app.vibrate();
        break;
      case 'place':
        placeUnit(target.type, target.pad);
        break;
      case 'unit':
        selectedDefenderId = target.id;
        selectedCard = null;
        app.vibrate();
        break;
      case 'upgrade':
        upgradeSelected();
        break;
      case 'sell':
        sellSelected();
        break;
      case 'close-panel':
        selectedDefenderId = null;
        break;
      case 'cancel-select':
        selectedCard = null;
        break;
      case 'gallery':
        gallery = { tab: 0, page: 0 };
        mode = 'gallery';
        break;
      case 'gallery-close':
        mode = 'menu';
        break;
      case 'gallery-tab':
        gallery.tab = target.tab;
        gallery.page = 0;
        break;
      case 'gallery-prev':
        gallery.page = (gallery.page - 1 + galleryPages()) % galleryPages();
        break;
      case 'gallery-next':
        gallery.page = (gallery.page + 1) % galleryPages();
        break;
      case 'howto':
        howtoPage = 0;
        prevMode = mode === 'pause' ? 'pause' : 'menu';
        mode = 'howto';
        break;
      case 'howto-close':
        mode = prevMode || 'menu';
        break;
      case 'howto-next':
        if (howtoPage < 1) howtoPage += 1; else mode = prevMode || 'menu';
        break;
      case 'howto-prev':
        if (howtoPage > 0) howtoPage -= 1;
        break;
      default:
        break;
    }
  }

  // ---------------- 渲染：逻辑坐标 390×844 ----------------
  function drawText(ctx, text, x, y, size, color, align, bold) {
    ctx.font = (bold ? 'bold ' : '') + size + 'px ' + app.font;
    ctx.fillStyle = color;
    ctx.textAlign = align || 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y);
  }
  function drawPill(ctx, x, y, w, h, fill, stroke) {
    roundRect(ctx, x, y, w, h, h / 2);
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  }

  function drawMenuBg(ctx, img, dim) {
    const L = stageLayout();
    const dw = W * L.s;
    const dh = H * L.s;
    if (img) {
      const ir = img.width / img.height;
      const sr = dw / dh;
      let sw = img.width, sh = img.height, sx = 0, sy = 0;
      if (ir > sr) { sw = img.height * sr; sx = (img.width - sw) / 2; } else { sh = img.width / sr; sy = (img.height - sh) / 2; }
      ctx.drawImage(img, sx, sy, sw, sh, L.x, L.y, dw, dh);
    } else {
      ctx.fillStyle = '#143b3c';
      ctx.fillRect(L.x, L.y, dw, dh);
    }
    if (dim) {
      ctx.fillStyle = dim;
      ctx.fillRect(L.x, L.y, dw, dh);
    }
  }

  function drawMenu(ctx) {
    drawMenuBg(ctx, S.bgMenu, 'rgba(6,22,24,0.32)');
    const L = stageLayout();
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.scale(L.s, L.s);
    // 标题区
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 44px ' + app.font;
    ctx.fillStyle = '#2e1810';
    ctx.fillText('钓鱼城·折鞭', 195 + 2, 112 + 3);
    ctx.fillStyle = '#fff4d6';
    ctx.fillText('钓鱼城·折鞭', 195, 112);
    drawText(ctx, '上帝之鞭，折于此城', 195, 156, 17, '#f3e4c2', 'center', true);
    drawPill(ctx, 112, 180, 166, 26, 'rgba(16,48,50,0.78)', 'rgba(255,222,150,0.5)');
    drawText(ctx, '3 分钟 · Q 版竖屏 · 守城塔防', 195, 193, 12, '#ffe9b0', 'center');
    // 战绩
    const rec = best ? '最佳战绩：' + best.stars + ' 星 · 城防 ' + best.gateHp + '/20 · ' + formatTime(best.time) : '初来钓鱼城，等你写下第一笔战功';
    drawPill(ctx, 48, 560, 294, 30, 'rgba(8,26,28,0.62)', null);
    drawText(ctx, rec, 195, 575, 12, '#f6e3b4', 'center');
    const b = menuButtons();
    // 主按钮
    roundRect(ctx, b.start.x, b.start.y, b.start.w, b.start.h, 20);
    ctx.fillStyle = '#c94b36';
    ctx.fill();
    ctx.strokeStyle = '#ffe2a0';
    ctx.lineWidth = 3;
    roundRect(ctx, b.start.x + 2, b.start.y + 2, b.start.w - 4, b.start.h - 4, 18);
    ctx.stroke();
    drawText(ctx, '开始守城', 195, b.start.y + b.start.h / 2 + 1, 26, '#fff8e6', 'center', true);
    // 次按钮
    for (const [key, label, rect] of [['gallery', '赏兵阁', b.gallery], ['howto', '作战要诀', b.howto]]) {
      roundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
      ctx.fillStyle = 'rgba(14,44,46,0.82)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,222,150,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(ctx, label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1, 17, '#f6e3b4', 'center', true);
    }
    drawText(ctx, 'Q 版原画 × 可动 3D 兵模 × 程序化战场', 195, 782, 11, 'rgba(246,227,180,0.68)', 'center');
    ctx.restore();
  }

  function drawHud(ctx) {
    const eng = S.engine;
    // 顶部底板
    ctx.fillStyle = 'rgba(8,28,30,0.78)';
    ctx.fillRect(0, 0, W, 90);
    ctx.fillStyle = 'rgba(255,222,150,0.18)';
    ctx.fillRect(0, 90, W, 1);
    // 城防
    drawText(ctx, '城防', 14, 22, 13, '#d9f0e6', 'left', true);
    drawText(ctx, String(eng.gateHp), 48, 22, 16, '#ffe9b0', 'left', true);
    drawText(ctx, '/20', 76, 22, 11, 'rgba(217,240,230,0.7)', 'left');
    roundRect(ctx, 14, 36, 118, 9, 4.5);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fill();
    const ratio = clamp(eng.gateHp / 20, 0, 1);
    if (ratio > 0) {
      roundRect(ctx, 14, 36, Math.max(6, 118 * ratio), 9, 4.5);
      ctx.fillStyle = ratio > 0.5 ? '#6fe0a8' : ratio > 0.25 ? '#f6c453' : '#ff7a6b';
      ctx.fill();
    }
    // 计时与波次
    const remain = eng.remainingTime;
    const timerColor = eng.finalPush || remain <= 15 ? '#ff8f7d' : '#fff4d6';
    drawText(ctx, formatTime(remain), 195, 28, 28, timerColor, 'center', true);
    const waveText = eng.finalPush ? '最后总攻' : eng.currentWaveIndex >= 0 ? '第 ' + (eng.currentWaveIndex + 1) + '/8 波' : '备战';
    drawPill(ctx, 155, 50, 80, 22, eng.finalPush ? 'rgba(150,40,34,0.88)' : 'rgba(16,52,54,0.9)', 'rgba(255,222,150,0.45)');
    drawText(ctx, waveText, 195, 61, 11, '#ffe9b0', 'center', true);
    // 军饷
    ctx.beginPath();
    ctx.arc(305, 27, 7, 0, Math.PI * 2);
    ctx.fillStyle = '#f6c453';
    ctx.fill();
    drawText(ctx, String(eng.coins), 318, 28, 18, '#ffe9b0', 'left', true);
    // 暂停按钮（热区 50×50）
    roundRect(ctx, 344, 16, 32, 32, 10);
    ctx.fillStyle = 'rgba(18,56,58,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = '#fff4d6';
    ctx.fillRect(354, 25, 4, 14);
    ctx.fillRect(362, 25, 4, 14);
    // Boss 血条
    const boss = eng.activeBoss;
    if (boss) {
      roundRect(ctx, 282, 54, 100, 34, 8);
      ctx.fillStyle = 'rgba(22,10,10,0.82)';
      ctx.fill();
      ctx.strokeStyle = boss.enraged ? '#ff8f7d' : 'rgba(255,222,150,0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(ctx, '蒙哥', 289, 65, 11, '#fff4d6', 'left', true);
      drawText(ctx, Math.max(0, Math.round((boss.hp / boss.maxHp) * 100)) + '%', 375, 65, 10, '#ffe9b0', 'right', true);
      roundRect(ctx, 289, 74, 86, 6, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fill();
      const br = clamp(boss.hp / boss.maxHp, 0, 1);
      if (br > 0) {
        roundRect(ctx, 289, 74, Math.max(4, 86 * br), 6, 3);
        ctx.fillStyle = boss.enraged ? '#ff5b4d' : '#f6c453';
        ctx.fill();
      }
    }
    // 连破徽章
    if (eng.liveCombo >= 5) {
      drawPill(ctx, 312, 96, 66, 22, 'rgba(160,54,32,0.86)', 'rgba(255,222,150,0.55)');
      drawText(ctx, '连破 ×' + eng.liveCombo, 345, 107, 11, '#fff4d6', 'center', true);
    }
  }

  function drawDeck(ctx) {
    const eng = S.engine;
    const G = S.G;
    const cards = deckCardRects();
    ctx.fillStyle = 'rgba(8,26,28,0.88)';
    ctx.fillRect(0, DECK_Y, W, H - DECK_Y);
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i];
      const def = G.config.UNITS[c.type];
      const selected = selectedCard === c.type;
      const affordable = eng.coins >= def.cost;
      roundRect(ctx, c.x, c.y - (selected ? 4 : 0), c.w, c.h + (selected ? 4 : 0), 10);
      ctx.fillStyle = selected ? 'rgba(48,96,84,0.96)' : 'rgba(18,52,54,0.94)';
      ctx.fill();
      ctx.strokeStyle = selected ? '#f6c453' : 'rgba(255,222,150,0.28)';
      ctx.lineWidth = selected ? 2.5 : 1.2;
      ctx.stroke();
      ctx.globalAlpha = affordable ? 1 : 0.45;
      const img = S.assets.portrait(def.spriteKey);
      if (img) ctx.drawImage(img, c.x + 12, c.y - (selected ? 4 : 0) + 3, 46, 46);
      drawText(ctx, def.name, c.x + c.w / 2, c.y + 53, 11, '#fff4d6', 'center', true);
      ctx.beginPath();
      ctx.arc(c.x + 16, c.y + 65, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#f6c453';
      ctx.fill();
      drawText(ctx, String(def.cost), c.x + 24, c.y + 66, 11, '#ffe9b0', 'left', true);
      ctx.globalAlpha = 1;
    }
  }

  function drawUnitPanel(ctx) {
    const eng = S.engine;
    const d = eng.defenders.find(function (x) { return x.id === selectedDefenderId; });
    if (!d) { selectedDefenderId = null; return; }
    const def = S.G.config.UNITS[d.type];
    const pb = unitPanelButtons();
    ctx.fillStyle = 'rgba(8,26,28,0.92)';
    ctx.fillRect(0, DECK_Y, W, H - DECK_Y);
    drawText(ctx, def.name + ' · ' + ['一阶', '二阶', '三阶'][d.level - 1], 18, 770, 16, '#fff4d6', 'left', true);
    drawText(ctx, def.role, 130, 770, 11, 'rgba(246,227,180,0.8)', 'left');
    const cost = d.level < 3 ? S.G.unitUpgradeCost(d.type, d.level) : null;
    roundRect(ctx, pb.upgrade.x, pb.upgrade.y, pb.upgrade.w, pb.upgrade.h, 10);
    ctx.fillStyle = cost != null && eng.coins >= cost ? '#c94b36' : 'rgba(80,80,80,0.6)';
    ctx.fill();
    drawText(ctx, cost != null ? '升级 ' + cost : '已满级', pb.upgrade.x + pb.upgrade.w / 2, pb.upgrade.y + pb.upgrade.h / 2 + 1, 14, '#fff8e6', 'center', true);
    roundRect(ctx, pb.sell.x, pb.sell.y, pb.sell.w, pb.sell.h, 10);
    ctx.fillStyle = 'rgba(18,56,58,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, '撤退 +' + Math.floor(S.G.sellValue(d)), pb.sell.x + pb.sell.w / 2, pb.sell.y + pb.sell.h / 2 + 1, 12, '#ffe9b0', 'center', true);
    roundRect(ctx, pb.close.x, pb.close.y, pb.close.w, pb.close.h, 10);
    ctx.fillStyle = 'rgba(18,56,58,0.95)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.45)';
    ctx.stroke();
    drawText(ctx, '关闭', pb.close.x + pb.close.w / 2, pb.close.y + pb.close.h / 2 + 1, 12, '#ffe9b0', 'center', true);
  }

  function drawWarcry(ctx) {
    const eng = S.engine;
    const cx = 346, cy = 706, r = 33;
    const active = eng.warcryActive;
    const cd = eng.warcryCooldownRemaining;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r + (active ? 3 : 0), 0, Math.PI * 2);
    ctx.fillStyle = active ? '#e05a3c' : cd > 0 ? 'rgba(40,40,40,0.8)' : '#c94b36';
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = active ? '#fff4d6' : cd > 0 ? 'rgba(200,200,200,0.35)' : '#ffe2a0';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, r + (active ? 3 : 0), 0, Math.PI * 2);
    ctx.stroke();
    if (cd > 0 && !active) {
      drawText(ctx, String(Math.ceil(cd)), cx, cy - 4, 20, '#e6e6e6', 'center', true);
      drawText(ctx, '擂鼓', cx, cy + 14, 10, 'rgba(230,230,230,0.75)', 'center');
    } else {
      drawText(ctx, active ? '助威' : '擂鼓', cx, cy - 3, 15, '#fff8e6', 'center', true);
      drawText(ctx, active ? '中' : '助威', cx, cy + 14, 10, 'rgba(255,248,230,0.9)', 'center');
    }
  }

  function drawCoach(ctx) {
    if (!coach || selectedCard || drag || selectedDefenderId != null) return;
    const text = coach === 'select'
      ? '先点一张守军卡牌，再点山路上发光的棋位；也可以把卡牌拖到棋位。'
      : coach === 'upgrade'
        ? '点一下已部署的守军可以升级。军饷别攒着——升满主力才挡得住大汗！'
        : '右下角的擂鼓助威能让全军攻速提升、敌军减速。Boss 现身时敲响它！';
    roundRect(ctx, 10, 640, 292, 62, 12);
    ctx.fillStyle = 'rgba(8,26,28,0.88)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.55)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.font = '12px ' + app.font;
    ctx.fillStyle = '#fff4d6';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    wrapText(ctx, text, 22, 656, 268, 15);
  }
  function wrapText(ctx, text, x, y, maxW, lineH) {
    let line = '';
    let yy = y;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (ctx.measureText(line + ch).width > maxW && line.length > 0) {
        ctx.fillText(line, x, yy);
        line = ch;
        yy += lineH;
      } else line += ch;
    }
    if (line) ctx.fillText(line, x, yy);
  }

  function drawToasts(ctx) {
    let y = 112;
    for (let i = 0; i < toasts.length; i++) {
      const t = toasts[i];
      const alpha = Math.min(1, t.life / 0.3);
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 13px ' + app.font;
      const tw = Math.min(330, ctx.measureText(t.text).width + 32);
      drawPill(ctx, 195 - tw / 2, y, tw, 30, 'rgba(8,26,28,0.88)', 'rgba(255,222,150,0.45)');
      drawText(ctx, t.text, 195, y + 16, 13, t.color, 'center', true);
      ctx.globalAlpha = 1;
      y += 36;
    }
  }

  function drawBanner(ctx) {
    if (!banner) return;
    const alpha = banner.t < 0.25 ? banner.t / 0.25 : banner.t > bannerTimer - 0.3 ? Math.max(0, (bannerTimer - banner.t) / 0.3) : 1;
    ctx.globalAlpha = alpha;
    roundRect(ctx, 95, 128, 200, 56, 14);
    ctx.fillStyle = banner.boss ? 'rgba(130,30,26,0.9)' : 'rgba(10,40,42,0.9)';
    ctx.fill();
    ctx.strokeStyle = banner.boss ? '#ffb199' : '#ffe2a0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, banner.kicker, 195, 144, 11, '#ffe9b0', 'center', true);
    drawText(ctx, banner.name, 195, 161, 15, '#fff8e6', 'center', true);
    drawText(ctx, banner.sub, 195, 175, 10, 'rgba(255,248,230,0.8)', 'center');
    ctx.globalAlpha = 1;
  }

  function drawDrag(ctx, q) {
    if (!drag || !drag.moved || !drag.type) return;
    const def = S.G.config.UNITS[drag.type];
    const img = S.assets.portrait(def.spriteKey);
    ctx.save();
    ctx.globalAlpha = 0.85;
    if (img) ctx.drawImage(img, q.x - 28, q.y - 44, 56, 56);
    ctx.restore();
  }

  function drawPause(ctx) {
    ctx.fillStyle = 'rgba(4,14,16,0.72)';
    ctx.fillRect(0, 0, W, H);
    roundRect(ctx, 40, 250, 310, 400, 18);
    ctx.fillStyle = 'rgba(14,44,46,0.98)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, '已暂停', 195, 300, 26, '#fff4d6', 'center', true);
    drawText(ctx, '城防 ' + S.engine.gateHp + '/20 · 军饷 ' + S.engine.coins, 195, 338, 14, '#f6e3b4', 'center');
    const b = pauseButtons();
    const items = [['resume', '继续守城'], ['restart', '重新开始'], ['howto', '作战要诀'], ['home', '返回主页']];
    for (const [key, label] of items) {
      const r = b[key];
      roundRect(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.fillStyle = key === 'resume' ? '#c94b36' : 'rgba(22,62,64,0.96)';
      ctx.fill();
      ctx.strokeStyle = key === 'resume' ? '#ffe2a0' : 'rgba(255,222,150,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 17, '#fff8e6', 'center', true);
    }
  }

  function drawStars(ctx, cx, cy, count) {
    const r = 16;
    for (let i = 0; i < 3; i++) {
      const x = cx + (i - 1) * 44;
      ctx.beginPath();
      for (let k = 0; k < 10; k++) {
        const ang = -Math.PI / 2 + k * Math.PI / 5;
        const rad = k % 2 === 0 ? r : r * 0.45;
        const px = x + Math.cos(ang) * rad;
        const py = cy + Math.sin(ang) * rad;
        if (k === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fillStyle = i < count ? '#f6c453' : 'rgba(255,255,255,0.16)';
      ctx.fill();
      ctx.strokeStyle = i < count ? '#ffe9b0' : 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }

  function drawResult(ctx) {
    ctx.fillStyle = 'rgba(4,14,16,0.72)';
    ctx.fillRect(0, 0, W, H);
    const win = result && result.result === 'victory';
    roundRect(ctx, 24, 150, 342, 540, 20);
    ctx.fillStyle = 'rgba(14,44,46,0.98)';
    ctx.fill();
    ctx.strokeStyle = win ? '#ffe2a0' : 'rgba(255,180,160,0.7)';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, win ? '钓鱼城大捷' : '城门失守', 195, 205, 30, win ? '#ffe9b0' : '#ffb199', 'center', true);
    drawText(ctx, win ? '上帝之鞭就此折断' : '重整旗鼓，再守一城', 195, 240, 14, '#f3e4c2', 'center');
    if (win) {
      const stars = result ? result.stars : 0;
      drawStars(ctx, 195, 286, stars);
    } else {
      drawText(ctx, '守将锦囊：先铺阵，再升主力', 195, 286, 14, '#f6e3b4', 'center');
    }
    const rows = win
      ? [
          ['用时', formatTime(result ? result.time : 0)],
          ['城防', (result ? result.gateHp : 0) + ' / 20'],
          ['歼敌', (result ? result.kills : 0) + ' / 83'],
          ['击败蒙哥大汗', '是'],
        ]
      : [
          ['坚守时间', formatTime(result ? result.time : 0)],
          ['城防', (result ? result.gateHp : 0) + ' / 20'],
          ['歼敌', String(result ? result.kills : 0)],
        ];
    let ry = 350;
    for (const [k, v] of rows) {
      roundRect(ctx, 56, ry - 20, 278, 38, 10);
      ctx.fillStyle = 'rgba(8,26,28,0.6)';
      ctx.fill();
      drawText(ctx, k, 74, ry, 14, '#d9f0e6', 'left');
      drawText(ctx, v, 316, ry, 15, '#ffe9b0', 'right', true);
      ry += 46;
    }
    const b = resultButtons();
    roundRect(ctx, b.retry.x, b.retry.y, b.retry.w, b.retry.h, 14);
    ctx.fillStyle = '#c94b36';
    ctx.fill();
    ctx.strokeStyle = '#ffe2a0';
    ctx.lineWidth = 2;
    ctx.stroke();
    drawText(ctx, win ? '再守一城' : '重整旗鼓', 195, b.retry.y + b.retry.h / 2 + 1, 20, '#fff8e6', 'center', true);
    roundRect(ctx, b.home.x, b.home.y, b.home.w, b.home.h, 12);
    ctx.fillStyle = 'rgba(22,62,64,0.96)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.45)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    drawText(ctx, '返回主页', 195, b.home.y + b.home.h / 2 + 1, 16, '#ffe9b0', 'center', true);
  }

  function drawGallery(ctx) {
    drawMenuBg(ctx, S.bgMenu, 'rgba(6,22,24,0.82)');
    const L = stageLayout();
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.scale(L.s, L.s);
    drawText(ctx, '赏兵阁', 20, 46, 24, '#fff4d6', 'left', true);
    drawText(ctx, 'Q 版群像与 3D 兵模（静态预览）', 20, 72, 12, 'rgba(246,227,180,0.8)', 'left');
    const gl = galleryLayout();
    // 关闭
    roundRect(ctx, gl.close.x, gl.close.y, gl.close.w, gl.close.h, 12);
    ctx.fillStyle = 'rgba(14,44,46,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.5)';
    ctx.stroke();
    drawText(ctx, '×', 344, 52, 26, '#ffe9b0', 'center', true);
    const tabs = ['守军', '敌军', '象征', '3D 兵模'];
    for (let i = 0; i < gl.tabs.length; i++) {
      const t = gl.tabs[i];
      roundRect(ctx, t.x, t.y, t.w, t.h, 10);
      ctx.fillStyle = gallery.tab === i ? '#f6c453' : 'rgba(14,44,46,0.9)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,222,150,0.45)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      drawText(ctx, tabs[i], t.x + t.w / 2, t.y + t.h / 2 + 1, 13, gallery.tab === i ? '#2e1810' : '#ffe9b0', 'center', true);
    }
    const items = galleryItems();
    const start = gallery.page * 4;
    for (let i = 0; i < 4; i++) {
      const item = items[start + i];
      const c = gl.cards[i];
      roundRect(ctx, c.x, c.y, c.w, c.h, 14);
      ctx.fillStyle = 'rgba(10,34,36,0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,222,150,0.35)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (item) {
        if (item.img) {
          const boxW = c.w - 16, boxH = c.h - 52;
          const ir = item.img.width / item.img.height;
          let dw = boxW, dh = dw / ir;
          if (dh > boxH) { dh = boxH; dw = dh * ir; }
          ctx.drawImage(item.img, c.x + (c.w - dw) / 2, c.y + 8 + (boxH - dh) / 2, dw, dh);
        }
        drawText(ctx, item.title, c.x + c.w / 2, c.y + c.h - 30, 14, '#fff4d6', 'center', true);
        drawText(ctx, item.sub || '', c.x + c.w / 2, c.y + c.h - 12, 10, 'rgba(246,227,180,0.75)', 'center');
      }
    }
    const pages = galleryPages();
    for (const [key, label] of [['prev', '‹ 上一页'], ['next', '下一页 ›']]) {
      const r = gl[key];
      roundRect(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.fillStyle = 'rgba(14,44,46,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,222,150,0.45)';
      ctx.stroke();
      drawText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 14, '#ffe9b0', 'center', true);
    }
    drawText(ctx, (gallery.page + 1) + ' / ' + pages, 195, 725, 13, '#ffe9b0', 'center', true);
    ctx.restore();
  }

  function drawHowto(ctx) {
    drawMenuBg(ctx, S.bgMenu, 'rgba(6,22,24,0.85)');
    const L = stageLayout();
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.scale(L.s, L.s);
    drawText(ctx, '作战要诀', 20, 46, 24, '#fff4d6', 'left', true);
    roundRect(ctx, 320, 28, 48, 48, 12);
    ctx.fillStyle = 'rgba(14,44,46,0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,222,150,0.5)';
    ctx.stroke();
    drawText(ctx, '×', 344, 52, 26, '#ffe9b0', 'center', true);
    const lines = howtoPage === 0
      ? [
          ['三步守住钓鱼城', true],
          ['1. 点下方守军卡牌，再点山路旁发光的棋位部署；也可把卡牌拖到棋位。', false],
          ['2. 点已部署的守军，花军饷升级（最高三阶）或撤退（返还 60%）。', false],
          ['3. 右下角「擂鼓」：全军攻速 +50%、敌军减速 26%，持续 6 秒，冷却 27 秒。', false],
          ['目标：撑过 8 波共 83 骑，在第 8 波击败蒙哥大汗；城门 20 点城防归零或 Boss 抵达城门即失守。', false],
          ['守将口诀：弩手清轻骑，火油烧冲车，投石砸集群，神臂射大汗，战鼓放中间。', true],
          ['历史小笺：1259 年蒙哥大汗攻钓鱼城，守军凭山城坚守，钓鱼城因此被称为“上帝折鞭处”。本作为合家欢 Q 版幻想演绎。', false],
        ]
      : [
          ['守军（5 种 × 3 阶）', true],
          ['连弩手 60：速射清杂，三阶一次两箭。', false],
          ['投石兵 95：范围破盾，三阶附带击晕。', false],
          ['火油兵 85：灼烧克冲车，三阶范围更大。', false],
          ['神臂弩 125：重击斩将，对 Boss 伤害最高，三阶贯穿。', false],
          ['战鼓手 95：光环增幅周围友军攻速与射程。', false],
          ['敌军（7 种）', true],
          ['轻骑斥候 / 铁盾骑兵 / 弓骑手 / 攻城冲车 / 长生天萨满 / 怯薛重骑 / 蒙哥大汗（Boss 三阶段）。', false],
          ['开局 180 军饷，最多同时上阵 7 名守军，共 10 个棋位。', false],
        ];
    let y = 112;
    for (const [text, isTitle] of lines) {
      if (isTitle) {
        y += 6;
        drawText(ctx, text, 24, y, 16, '#ffe9b0', 'left', true);
        y += 30;
      } else {
        ctx.font = '13px ' + app.font;
        ctx.fillStyle = '#f3e4c2';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const before = y;
        wrapText(ctx, text, 24, y, 342, 19);
        const estLines = Math.max(1, Math.ceil(ctx.measureText(text).width / 342));
        y = before + estLines * 19 + 8;
      }
    }
    for (const [key, label] of [['prev', '‹ 上一页'], ['next', howtoPage < 1 ? '下一页 ›' : '完成']]) {
      const r = { x: key === 'prev' ? 24 : 246, y: 700, w: 120, h: 48 };
      roundRect(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.fillStyle = 'rgba(14,44,46,0.94)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,222,150,0.45)';
      ctx.stroke();
      drawText(ctx, label, r.x + r.w / 2, r.y + r.h / 2 + 1, 14, '#ffe9b0', 'center', true);
    }
    drawText(ctx, (howtoPage + 1) + ' / 2', 195, 725, 13, '#ffe9b0', 'center', true);
    ctx.restore();
  }

  function drawGame(ctx) {
    const L = stageLayout();
    // 先把战场渲染器画到离屏画布
    const opts = {
      selectedCard: selectedCard,
      selectedDefenderId: selectedDefenderId,
      hoverPad: hoverPad,
      dragging: !!(drag && drag.moved),
    };
    S.renderer.render(S.engine, last, opts, mode === 'pause' || resultOpen);
    ctx.drawImage(S.offscreen, 0, 0, S.offscreen.width, S.offscreen.height, L.x, L.y, W * L.s, H * L.s);
    ctx.save();
    ctx.translate(L.x, L.y);
    ctx.scale(L.s, L.s);
    drawHud(ctx);
    if (selectedDefenderId != null) drawUnitPanel(ctx); else drawDeck(ctx);
    drawWarcry(ctx);
    drawCoach(ctx);
    drawBanner(ctx);
    drawToasts(ctx);
    if (drag && drag.moved) drawDrag(ctx, drag.logical || { x: 0, y: 0 });
    if (mode === 'pause') drawPause(ctx);
    if (mode === 'result' && resultOpen) drawResult(ctx);
    ctx.restore();
  }

  function render(ctx) {
    if (!app) return;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#0b2226';
    ctx.fillRect(0, 0, app.canvas.width, app.canvas.height);
    app.applyDesignTransform(ctx);
    if (!S || !S.loaded) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff4d6';
      ctx.font = '34px ' + app.font;
      ctx.fillText(S && S.loadError ? '资源加载失败，请重试' : '正在点兵备战…', 360, 780);
      return;
    }
    if (mode === 'menu') { drawMenu(ctx); return; }
    if (mode === 'gallery') { drawGallery(ctx); return; }
    if (mode === 'howto') { drawHowto(ctx); return; }
    drawGame(ctx);
  }

  function update(dt) {
    last = dt;
    uiTime += dt;
    if (S && S.loaded && S.engine) {
      if (mode === 'game' && S.engine.status === 'playing' && !resultOpen && !battleEnding) {
        S.engine.update(dt);
        handleEvents(S.engine.drainEvents());
        if (coach === 'select' && S.engine.time - coachAt > 8 && S.engine.deployedCount === 0) { /* keep */ }
        if (coach === 'upgrade' && S.engine.time - coachAt > 12) coach = 'warcry';
      }
      if (banner) {
        banner.t += dt;
        if (banner.t >= bannerTimer) banner = null;
      }
      for (let i = toasts.length - 1; i >= 0; i--) {
        toasts[i].life -= dt;
        if (toasts[i].life <= 0) toasts.splice(i, 1);
      }
    }
    const busy = mode === 'game' && S && S.engine && (S.engine.status === 'playing' || battleEnding);
    return busy || (mode === 'game' && (toasts.length > 0 || !!banner || !!coach || !!selectedCard)) || (mode === 'menu' && uiTime < 0.1);
  }

  function pointer(q, type, e) {
    if (type === 'pointerdown') {
      const target = onDown(q, e);
      press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, lx: q.x, ly: q.y, target: target, moved: false };
      if (target && target.kind === 'card') drag = { type: target.type, moved: false, startX: q.x, startY: q.y, logical: { x: q.x, y: q.y }, pad: null };
      app.invalidate();
      return;
    }
    if (type === 'pointermove') {
      if (!press) return;
      if (drag && drag.type) {
        if (!drag.moved && Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > 12) {
          drag.moved = true;
          press.moved = true;
        }
        if (drag.moved) {
          drag.logical = { x: q.x, y: q.y };
          const p = q.y < 748 ? padAt(q.x, q.y, 42) : null;
          drag.pad = p;
          hoverPad = p;
          app.invalidate();
        }
      } else if (!press.moved && Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > 14) {
        press.moved = true;
      }
      return;
    }
    if (type === 'pointerup' || type === 'pointercancel') {
      if (!press) return;
      if (type === 'pointerup') {
        if (drag && drag.type && drag.moved) {
          if (drag.pad != null && mode === 'game') placeUnit(drag.type, drag.pad);
          drag = null;
          hoverPad = null;
        } else if (!press.moved && press.target) {
          activate(press.target, q);
        } else if (drag && drag.type && !drag.moved && press.target && press.target.kind === 'card') {
          activate(press.target, q);
          drag = null;
        } else {
          drag = null;
        }
      } else {
        drag = null;
        hoverPad = null;
      }
      press = null;
      app.invalidate();
    }
  }

  return {
    mount(hostApp) {
      app = hostApp;
      S = getShared();
      mode = 'loading';
      press = null;
      drag = null;
      selectedCard = null;
      selectedDefenderId = null;
      coach = null;
      toasts = [];
      banner = null;
      result = null;
      resultOpen = false;
      resultScheduled = false;
      battleEnding = false;
      last = 0;
      uiTime = 0;
      if (S.loaded) {
        mode = 'menu';
      } else {
        S.loading.then(function () {
          if (!app) return;
          if (S.loaded) mode = 'menu';
          app.invalidate();
        });
      }
      cloudStart();
    },
    unmount() {
      press = null;
      drag = null;
      app = null;
    },
    onLayout() {
      press = null;
      drag = null;
    },
    cancelPress() {
      press = null;
      drag = null;
      hoverPad = null;
    },
    update: update,
    onPointer(type, p, e) {
      if (!app) return;
      const q = toLogical(p);
      if (mode !== 'loading' && !inStage(q)) return;
      pointer(q, type, e);
      app.invalidate();
    },
    render: render,
  };
}
