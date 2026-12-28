// 构建 TapTap Play 社区版适配包：node scripts/build_taptap_play.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dist = path.join(root, 'dist');
const out = path.join(root, 'publish', 'taptap-play');
fs.mkdirSync(out, { recursive: true });
for (const e of fs.readdirSync(out)) {
  try {
    fs.rmSync(path.join(out, e), { recursive: true, force: true });
  } catch (err) {
    console.warn('clean skip', e, err.code);
  }
}
fs.mkdirSync(path.join(out, 'locales'), { recursive: true });
fs.cpSync(dist, out, { recursive: true });
// 沙箱 iframe 内不需要 PWA manifest / Service Worker
fs.rmSync(path.join(out, 'manifest.webmanifest'), { force: true });
fs.rmSync(path.join(out, 'sw.js'), { force: true });
// 去掉未使用的 1024 原图与 maiya_hd，减小包体（运行时只用 WebP / maiya.glb）
for (const f of fs.readdirSync(path.join(out, 'assets', 'art', 'sprites'))) {
  if (f.endsWith('.png')) fs.rmSync(path.join(out, 'assets', 'art', 'sprites', f), { force: true });
}
fs.rmSync(path.join(out, 'assets', 'models', 'maiya_hd.glb'), { force: true });
fs.copyFileSync(path.join(root, 'publish', 'materials', 'cover-600x800.webp'), path.join(out, 'cover.webp'));
const bridge = `/*
 * TapTap Play host bridge for 《钓鱼城·折鞭》
 * classic script; postMessage only (__h host -> __g game); feedStore localStorage shim;
 * safe area CSS vars --tap-t/b/r/l; ready + state heartbeat.
 */
(function () {
  'use strict';
  var IN_FEED = window.parent !== window;
  var host = { inFeed: IN_FEED, mode: 'human', running: !IN_FEED, muted: false, safe: { top: 0, bottom: 0, right: 0, left: 0 }, ready: false };
  window.__TAP_PLAY__ = host;
  function send(type, payload) {
    if (!IN_FEED) return;
    try {
      var msg = { __g: 1, type: type };
      if (payload) for (var k in payload) if (Object.prototype.hasOwnProperty.call(payload, k)) msg[k] = payload[k];
      parent.postMessage(msg, '*');
    } catch (e) {}
  }
  var feedStore = {};
  if (IN_FEED) {
    try { feedStore = (JSON.parse(window.name || '{}').feedStore) || {}; } catch (e) { feedStore = {}; }
    var shim = {
      getItem: function (key) { return Object.prototype.hasOwnProperty.call(feedStore, key) ? feedStore[key] : null; },
      setItem: function (key, val) { feedStore[key] = String(val); send('store', { data: feedStore }); },
      removeItem: function (key) { delete feedStore[key]; send('store', { data: feedStore }); },
      clear: function () { feedStore = {}; send('store', { data: feedStore }); },
      key: function (i) { var keys = Object.keys(feedStore); return i >= 0 && i < keys.length ? keys[i] : null; }
    };
    try { Object.defineProperty(window, 'localStorage', { configurable: true, get: function () { return shim; } }); }
    catch (e) { try { window.localStorage = shim; } catch (e2) {} }
  }
  function applySafe(s) {
    s = s || {};
    host.safe = { top: Number(s.top) || 0, bottom: Number(s.bottom) || 0, right: Number(s.right) || 0, left: Number(s.left) || 0 };
    var st = document.documentElement.style;
    st.setProperty('--tap-t', host.safe.top + 'px');
    st.setProperty('--tap-b', host.safe.bottom + 'px');
    st.setProperty('--tap-r', host.safe.right + 'px');
    st.setProperty('--tap-l', host.safe.left + 'px');
    try { window.dispatchEvent(new Event('resize')); } catch (e) {}
  }
  window.addEventListener('message', function (e) {
    var m = e.data;
    if (!m || m.__h !== 1 || (IN_FEED && e.source !== window.parent)) return;
    if (m.type === 'init') { if (m.safe) applySafe(m.safe); host.mode = m.mode || 'human'; host.muted = !!m.muted; }
    else if (m.type === 'run') host.running = !!m.on;
    else if (m.type === 'mode') host.mode = m.mode || 'human';
    else if (m.type === 'safe') applySafe(m.safe || {});
    else if (m.type === 'mute') host.muted = !!m.muted;
  });
  var readyTries = 0;
  function markReady() {
    if (host.ready) return;
    var booted = Boolean(window.__DIAOYU__ && window.__DIAOYU__.isReady && window.__DIAOYU__.isReady());
    if (!booted && readyTries++ < 180) { setTimeout(markReady, 80); return; }
    host.ready = true;
    send('ready', { state: 'start' });
  }
  if (document.readyState === 'complete' || document.readyState === 'interactive') setTimeout(markReady, 0);
  else window.addEventListener('DOMContentLoaded', markReady);
  setInterval(function () {
    if (!IN_FEED || !host.ready || !host.running) return;
    var state = 'start';
    try {
      var s = window.__DIAOYU__ && window.__DIAOYU__.state && window.__DIAOYU__.state();
      if (s) state = s.mode === 'menu' ? 'start' : s.resultOpen ? 'result' : s.paused ? 'paused' : s.mode;
    } catch (e) {}
    send('state', { state: state });
  }, 1000);
})();
`;
fs.writeFileSync(path.join(out, 'tap-host-bridge.js'), bridge);
let html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
html = html.replace(/\s*<link rel="manifest"[^>]*>/g, '');
const inject = `<style id="tap-play-safe">
:root{--tap-t:0px;--tap-b:0px;--tap-r:0px;--tap-l:0px}
#viewport{padding:calc(env(safe-area-inset-top,0px) + var(--tap-t)) calc(env(safe-area-inset-right,0px) + var(--tap-r)) calc(env(safe-area-inset-bottom,0px) + var(--tap-b)) calc(env(safe-area-inset-left,0px) + var(--tap-l))}
</style>
<script src="./tap-host-bridge.js"></script>
`;
html = html.replace('</head>', inject + '</head>');
fs.writeFileSync(path.join(out, 'index.html'), html);
// 去掉 Service Worker 注册（沙箱内不需要，也避免无 sw.js 的 404）
const jsDir = path.join(out, 'assets');
for (const f of fs.readdirSync(jsDir)) {
  if (!f.endsWith('.js') || f.startsWith('modelViewer')) continue;
  const p = path.join(jsDir, f);
  let js = fs.readFileSync(p, 'utf8');
  const before = js;
  js = js.replace('navigator.serviceWorker.register("./sw.js").catch(()=>{})', 'Promise.resolve()');
  if (js !== before) fs.writeFileSync(p, js);
}
const game = {
  title: '钓鱼城 · 折鞭',
  slug: 'diaoyu-fortress',
  desc: '3分钟竖屏Q版守城塔防：部署五类守军、升级三阶、擂鼓助威，击败蒙哥大汗守住钓鱼城！',
  category: 'strategy',
  tags: ['塔防', 'Q版', '古风', '策略'],
  howto: [
    '点守军卡牌，再点山路旁发光棋位部署；也可把卡牌拖到棋位',
    '点已部署的守军，花军饷升级（最高三阶）或撤退（返还60%）',
    '右下角「擂鼓」：全军攻速+50%、敌军减速26%，持续6秒，冷却27秒',
    '撑过8波共83骑，第8波在蒙哥大汗到城门前击败他；城防归零失守',
  ],
  hint: '点卡落子，升级守军，擂鼓助威，守住钓鱼城',
  inputs: ['tap', 'drag', 'mouse', 'keyboard'],
  platforms: ['mobile', 'desktop'],
  orientation: 'portrait',
  cover: 'cover.webp',
  poster: '#143b3c',
  mark: '🛡️',
  ai: false,
  devModel: 'undisclosed',
};
fs.writeFileSync(path.join(out, 'game.json'), JSON.stringify(game, null, 2) + '\n');
const langs = {
  'zh-CN': { title: game.title, desc: game.desc, howto: game.howto, hint: game.hint, tags: game.tags },
  'zh-TW': { title: '釣魚城 · 折鞭', desc: '3 分鐘直屏 Q 版守城塔防：點選或拖曳五類守軍守住山路，升級三階、擂鼓助威，在第 8 波擊敗蒙哥大汗，守住釣魚城！', hint: '點卡落子，升級守軍，擂鼓助威，三分鐘守住釣魚城' },
  en: { title: 'Diaoyu Fortress: Broken Whip', desc: 'A 3-minute portrait chibi tower defense: place five defender types along the mountain road, upgrade to tier 3, beat the war drum, and defeat Möngke Khan in wave 8!', hint: 'Tap to deploy, upgrade defenders, beat the drum' },
  ja: { title: '釣魚城・折鞭', desc: '3分間の縦画面Q版タワーディフェンス。5種の守備兵を山道に配置し、三段階に強化、太鼓で援護して第8波のモンケ・ハンを撃退しよう！', hint: 'カードを置き、強化し、太鼓を鳴らそう' },
  ko: { title: '조어성 · 절편', desc: '3분 세로형 Q버전 타워 디펜스. 다섯 종류의 수비병을 산길에 배치하고 3단계까지 강화해 8번째 웨이브의 몽케 칸을 물리치세요!', hint: '카드 배치, 강화, 북 치기' },
  es: { title: 'Fortaleza Diaoyu: Látigo Roto', desc: 'Defensa de torres chibi vertical de 3 minutos: despliega cinco tipos de defensores, mejora a nivel 3 y derrota a Möngke Kan en la oleada 8.', hint: 'Toca para desplegar, mejora y toca el tambor' },
  fr: { title: 'Forteresse Diaoyu : Fouet Brisé', desc: 'Tower defense chibi vertical de 3 minutes : placez cinq types de défenseurs, améliorez au niveau 3 et battez Möngke Khan à la vague 8.', hint: 'Touchez pour déployer, améliorez, battez le tambour' },
  de: { title: 'Festung Diaoyu: Gebrochene Peitsche', desc: '3-Minuten-Chibi-Tower-Defense im Hochformat: Stelle fünf Verteidigertypen auf, verbessere sie auf Stufe 3 und besiege Möngke Khan in Welle 8.', hint: 'Tippen zum Aufstellen, verbessern, Trommel schlagen' },
  'pt-BR': { title: 'Fortaleza Diaoyu: Chicote Quebrado', desc: 'Tower defense chibi vertical de 3 minutos: posicione cinco tipos de defensores, melhore até o nível 3 e derrote Möngke Khan na onda 8.', hint: 'Toque para posicionar, melhore e toque o tambor' },
  ru: { title: 'Крепость Дяоюй: Сломанный кнут', desc: 'Вертикальная chibi-защита башни на 3 минуты: расставьте пять типов защитников, улучшите их до 3 уровня и победите Мункэ-хана в 8 волне.', hint: 'Коснитесь, чтобы расставить, улучшить и ударить в барабан' },
  id: { title: 'Benteng Diaoyu: Cambuk Patah', desc: 'Tower defense chibi vertikal 3 menit: tempatkan lima jenis pasukan, tingkatkan ke level 3, dan kalahkan Möngke Khan di gelombang 8.', hint: 'Ketuk untuk menempatkan, tingkatkan, dan tabuh drum' },
  th: { title: 'ป้อมเตียวหยู: แตกแส้', desc: 'เกมป้องกันฐานแนวตั้งสไตล์ชิบิ 3 นาที: วางทหาร 5 ประเภท อัปเกรดถึงระดับ 3 และเอาชนะเมิงเค่อข่านในเวฟที่ 8', hint: 'แตะเพื่อวาง อัปเกรด และตีกลอง' },
  vi: { title: 'Thành Điếu Ngư: Gãy Roi', desc: 'Game thủ thành chibi dọc 3 phút: triển khai 5 loại quân, nâng cấp tới cấp 3 và đánh bại Mông Kha Hãn ở đợt 8.', hint: 'Chạm để triển khai, nâng cấp và gõ trống' },
  ar: { title: 'قلعة دياويو: السوط المكسور', desc: 'لعبة دفاع أبراج عمودية بأسلوب تشيبي لمدة 3 دقائق: انشر خمسة أنواع من المدافعين، وارتقِ إلى المستوى 3، واهزم مونكو خان في الموجة الثامنة.', hint: 'اضغط للنشر والترقية وقرع الطبل' },
};
for (const [lang, m] of Object.entries(langs)) {
  const pack = { _meta: { title: m.title, desc: m.desc, howto: m.howto || game.howto, hint: m.hint, ...(m.tags ? { tags: m.tags } : {}) } };
  fs.writeFileSync(path.join(out, 'locales', `${lang}.json`), JSON.stringify(pack, null, 2) + '\n');
}
let size = 0, count = 0;
const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else { size += fs.statSync(p).size; count++; } } };
walk(out);
console.log(`taptap-play built: ${count} files, ${size} B (${(size / 1048576).toFixed(2)} MiB) -> ${out}`);
