import {
  ENEMIES,
  ENEMY_ORDER,
  GAME_DURATION,
  MAX_DEPLOYED,
  PADS,
  SELL_REFUND,
  START_GATE_HP,
  TOTAL_ENEMIES,
  UNITS,
  UNIT_ORDER,
  WAVES,
  sellValue,
  unitStats,
  unitUpgradeCost,
} from './game/config';
import type { GalleryItem, ModelItem } from './game/assets';
import { AssetStore, assetUrl } from './game/assets';
import { AudioEngine } from './game/audio';
import { renderAvatar } from './game/chibi';
import { GameEngine } from './game/engine';
import { BattleRenderer } from './game/renderer';
import type { Defender, EnemyType, GameEvent, GameStats, UnitType } from './game/types';
import { ICONS, icon, type IconName } from './ui/icons';
import './styles.css';

type Mode = 'loading' | 'menu' | 'game';
type SheetReturn = { type: 'menu' } | { type: 'pause' } | { type: 'result' };
type GalleryTab = 'units' | 'enemies' | 'models' | 'symbols';

interface SymbolCatalogItem {
  key: string;
  name: string;
  symbol: string;
  desc: string;
  glyph: string;
}
type CoachState = 'select' | 'upgrade' | 'warcry' | null;

interface DragState {
  type: UnitType;
  pointerId: number;
  startX: number;
  startY: number;
  moved: boolean;
}

interface BestRecord {
  stars: number;
  gateHp: number;
  time: number;
  kills: number;
}

interface ModelViewerHandle {
  dispose(): void;
  getAnimations(): string[];
  getActiveAnimation(): string | null;
  playAnimation(name: string): boolean;
}

const LS_TUTORIAL = 'diaoyu_tutorial_v1';
const LS_RECORD = 'diaoyu_record_v1';

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function fmtDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  if (s < 60) return `${s} 秒`;
  return `${Math.floor(s / 60)} 分 ${String(s % 60).padStart(2, '0')} 秒`;
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

function loadBestRecord(): BestRecord | null {
  try {
    const raw = localStorage.getItem(LS_RECORD);
    if (!raw) return null;
    const r = JSON.parse(raw) as BestRecord;
    if (typeof r.stars !== 'number' || typeof r.gateHp !== 'number') return null;
    return r;
  } catch {
    return null;
  }
}

function saveBestRecord(rec: BestRecord): void {
  try {
    localStorage.setItem(LS_RECORD, JSON.stringify(rec));
  } catch {
    /* ignore */
  }
}

function hasTutorialSeen(): boolean {
  try {
    return localStorage.getItem(LS_TUTORIAL) === '1';
  } catch {
    return false;
  }
}

function markTutorialSeen(): void {
  try {
    localStorage.setItem(LS_TUTORIAL, '1');
  } catch {
    /* ignore */
  }
}

// 最高难度通关的参考布阵（调试自动推演 & 测试用）
const BOT_PLAN: { pad: number; type: UnitType; upgrades: number }[] = [
  { pad: 0, type: 'crossbow', upgrades: 2 },
  { pad: 2, type: 'catapult', upgrades: 2 },
  { pad: 3, type: 'fire', upgrades: 2 },
  { pad: 4, type: 'drummer', upgrades: 2 },
  { pad: 6, type: 'heavy', upgrades: 2 },
  { pad: 5, type: 'heavy', upgrades: 2 },
  { pad: 8, type: 'crossbow', upgrades: 2 },
];
const BOT_BUY_ORDER = [0, 1, 2, 4, 6, 3, 5];

// 象征图谱：与 docs/GAME_STRATEGY.md 第三节一致；没有徽章图片时用汉字印章兜底。
const SYMBOL_CATALOG: SymbolCatalogItem[] = [
  { key: 'city', name: '钓鱼城', symbol: '守土 · 底线', glyph: '城', desc: '城楼与“守”字印。城门一破即失守，它象征不可退让的底线，也是整条山路的终点。' },
  { key: 'whip', name: '上帝之鞭', symbol: '征服 · 压力', glyph: '鞭', desc: '战旗与弯刀。它是蒙哥与蒙古铁骑的征服象征；每 6.5 秒的加速光环、半血暴怒与到门即失守，都是“鞭”的压力。' },
  { key: 'crossbow', name: '连弩', symbol: '警觉 · 机动', glyph: '弩', desc: '少年连弩手。红缨与短连弩代表警觉、机动与“平民也能守城”；三阶双箭专清轻骑与弓骑。' },
  { key: 'catapult', name: '礌石', symbol: '地利 · 厚重', glyph: '石', desc: '投石机与山石。把钓鱼城的山石变成武器，代表地利与厚重；范围破盾，三阶击晕。' },
  { key: 'fire', name: '火油', symbol: '生活 · 坚韧', glyph: '火', desc: '陶罐与炊火。来自江边人家的生活之火，变成克制冲车的灼烧之力。' },
  { key: 'heavy', name: '神臂弩', symbol: '工艺 · 决心', glyph: '臂', desc: '巨弩与铁盔。以最硬的弩回应最硬的敌，代表工艺、重器与决心；对 Boss 与重甲伤害最高。' },
  { key: 'drum', name: '战鼓', symbol: '同心 · 协作', glyph: '鼓', desc: '朱漆战鼓与双槌。鼓声一响，全军加速；它对应战鼓手光环与“擂鼓助威”，是民心与同心的象征。' },
];

export class GameApp {
  private els: ReturnType<typeof getEls>;
  private engine = new GameEngine();
  private assets = new AssetStore();
  private renderer: BattleRenderer;
  private audio = new AudioEngine();

  private scale = 1;
  private mode: Mode = 'loading';
  private ready = false;
  private paused = false;
  private battleEnding = false;
  private resultScheduled = false;
  private resultOpen = false;
  private debugHold = false;

  private selectedCard: UnitType | null = null;
  private selectedDefenderId: number | null = null;
  private hoverPad: number | null = null;
  private drag: DragState | null = null;
  private cardEls = new Map<UnitType, HTMLButtonElement>();
  private avatarCache = new Map<string, string>();

  private tutorialSeen = hasTutorialSeen();
  private coachState: CoachState = null;
  private coachShownAt = 0;

  private sheetReturn: SheetReturn | null = null;
  private galleryTab: GalleryTab = 'units';
  private galleryModelIndex = 0;
  private modelViewer: ModelViewerHandle | null = null;
  private modelLoadToken = 0;

  private waveBannerSeq = 0;
  private waveBannerTimer: number | null = null;
  private resultTimer: number | null = null;
  private bonusController: {
    updateMenu(): void;
    consumePendingBonus(): number;
    debugState(): Record<string, unknown>;
  } | null = null;
  private pendingResult: GameEvent | null = null;
  private comboPopTimer: number | null = null;
  private coinAnimTimer: number | null = null;
  private waveToastTimer: number | null = null;
  private pendingWaveClears = { count: 0, bonus: 0, lastIndex: -1 };

  private lastRaf = 0;
  private hudCache = {
    timer: '',
    timerUrgent: false,
    wave: '',
    gateHp: -1,
    gateClass: '',
    coins: -1,
    bossKey: '',
    warcryKey: '',
    comboKey: '',
    deckKey: '',
  };

  constructor() {
    this.els = getEls();
    this.renderer = new BattleRenderer(this.els.canvas, this.assets);
    this.injectStaticIcons();
    this.setupMenuCast();
    this.bindUi();
    if (__TAPTAP_ADS__) {
      void import('./taptapAds')
        .then(({ installDailyBonusEntry }) => {
          const menuBottom = this.els.btnStart.parentElement;
          if (!menuBottom) return;
          this.bonusController = installDailyBonusEntry({
            menuBottom,
            anchor: this.els.menuRecord,
            iconCoin: icon('coin'),
            toast: (text, kind, duration) => this.toast(text, kind, duration),
            uiSound: (kind) => this.audio.playUi(kind),
            unlockAudio: () => this.audio.unlock(),
          });
          if (this.mode === 'menu') this.bonusController.updateMenu();
        })
        .catch(() => {
          /* 额外奖励入口加载失败不影响游戏 */
        });
    }
    this.updateScale();
    window.addEventListener('resize', () => this.updateScale(), { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(() => this.updateScale(), 80));
    window.visualViewport?.addEventListener('resize', () => this.updateScale(), { passive: true });
    requestAnimationFrame((t) => this.rafLoop(t));
    this.installDebugApi();
    void this.boot();
  }

  // ============================ 启动 ============================

  private async boot(): Promise<void> {
    const start = performance.now();
    this.els.loadingFill.style.width = '6%';
    this.els.loadingText.textContent = '正在点兵备战…';
    await this.assets.load((loaded, total, label) => {
      const pct = Math.round((loaded / total) * 100);
      if (this.els.loadingFill) this.els.loadingFill.style.width = `${Math.max(8, pct)}%`;
      if (this.els.loadingText) this.els.loadingText.textContent = label ? `整理兵械：${label}` : '正在点兵备战…';
    });
    this.applyLoadedArt();
    if (!this.assets.manifest.models.length && !this.assets.bg('menu')) {
      this.els.loadingText.textContent = '布防完毕，准备迎敌…';
    }
    const elapsed = performance.now() - start;
    if (elapsed < 520) await sleep(520 - elapsed);
    this.els.loadingFill.style.width = '100%';
    this.els.loadingText.textContent = '布防完毕，准备迎敌！';
    this.els.loadingFill.parentElement?.classList.add('done');
    await sleep(180);
    this.els.screenLoading.classList.add('leaving');
    await sleep(360);
    this.els.screenLoading.classList.add('hidden');
    this.enterMenu();
    this.ready = true;
  }

  private enterMenu(): void {
    this.hideAllSheetsAndModals();
    this.resetWaveToast(true);
    this.mode = 'menu';
    this.bonusController?.updateMenu();
    this.engine.reset();
    this.renderer.resetEffects();
    this.els.hud.classList.add('hidden');
    this.els.deck.classList.add('hidden');
    this.els.unitPanel.classList.add('hidden');
    this.els.warcryBtn.classList.add('hidden');
    this.els.bossBar.classList.add('hidden');
    this.els.comboChip.classList.add('hidden');
    this.els.coach.classList.add('hidden');
    this.els.root.classList.remove('boss-active');
    this.els.screenMenu.classList.remove('hidden');
    this.applyMenuBackground();
    this.updateMenuRecord();
    this.updateSoundUi();
    if (this.audio.unlocked && !this.audio.isMuted) this.audio.startMusic();
  }

  private applyLoadedArt(): void {
    this.applyMenuBackground();
    this.rebuildCardArt();
    this.updateSoundUi();
  }

  private applyMenuBackground(): void {
    // 优先使用专属封面（已含角色群像时隐藏 HTML 群像），其次用 9:16 战场原画，最后回退到程序化战场。
    const custom = this.assets.bg('menu');
    const img = custom ?? this.assets.bg('battle');
    this.els.screenMenu.classList.toggle('has-keyart', !!custom);
    if (img) {
      if (this.els.menuBg.getAttribute('src') !== img.src) {
        this.els.menuBg.src = img.src;
        this.els.menuBg.alt = custom ? '钓鱼城 Q 版守城封面主视觉' : '钓鱼城 Q 版守城主题原画';
      }
      this.els.menuBg.classList.remove('hidden');
    } else {
      this.els.menuBg.classList.add('hidden');
      this.els.menuBg.removeAttribute('src');
    }
  }

  // ============================ 缩放与坐标 ============================

  private updateScale(): void {
    // 用视口内容盒（扣除刘海安全区）计算缩放，避免 HUD 与卡牌栏被系统区域遮挡
    const cs = getComputedStyle(this.els.viewport);
    const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
    const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
    const vw = Math.max(240, (this.els.viewport.clientWidth || window.innerWidth || 390) - padX);
    const vh = Math.max(320, (this.els.viewport.clientHeight || window.innerHeight || 844) - padY);
    let s = Math.min(vw / 390, vh / 844);
    if (vw >= 760 && vh >= 880) s = Math.min(s, 1.18);
    s = Math.max(0.3, s);
    this.scale = s;
    this.els.stage.style.width = `${390 * s}px`;
    this.els.stage.style.height = `${844 * s}px`;
    this.els.root.style.transform = `scale(${s})`;
  }

  private toGamePoint(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.els.canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * 390,
      y: ((clientY - rect.top) / rect.height) * 844,
    };
  }

  private padAt(x: number, y: number, maxDist = 32): number | null {
    let best: number | null = null;
    let bestDist = maxDist;
    for (let i = 0; i < PADS.length; i++) {
      const d = Math.hypot(PADS[i].x - x, PADS[i].y - y);
      if (d <= bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  private padAtClient(clientX: number, clientY: number, maxDist = 34): number | null {
    const p = this.toGamePoint(clientX, clientY);
    return this.padAt(p.x, p.y, maxDist);
  }

  // ============================ 静态 UI 绑定 ============================

  /** 主页主视觉：用美术团队交付的三名守军立绘在城楼前叠出 Q 版群像。 */
  private setupMenuCast(): void {
    if (this.els.screenMenu.querySelector('.menu-cast')) return;
    const cast = document.createElement('div');
    cast.className = 'menu-cast';
    cast.setAttribute('aria-hidden', 'true');
    cast.innerHTML = `
      <div class="cast-glow"></div>
      <div class="cast-shadow"></div>
      <img class="cast cast-crossbow" src="${assetUrl('assets/art/menu/hero_crossbow.webp')}" alt="" draggable="false" />
      <img class="cast cast-fire" src="${assetUrl('assets/art/menu/hero_fire.webp')}" alt="" draggable="false" />
      <img class="cast cast-heavy" src="${assetUrl('assets/art/menu/hero_heavy.webp')}" alt="" draggable="false" />`;
    this.els.screenMenu.appendChild(cast);
  }

  private injectStaticIcons(): void {
    const set = (el: HTMLElement, name: IconName) => {
      el.innerHTML = ICONS[name];
      el.classList.add('ico');
    };
    set(this.els.gateIcon, 'shield');
    set(this.els.coinIcon, 'coin');
    set(this.els.pauseBtn, 'pause');
    set(this.els.btnStartIcon, 'shield');
    set(this.els.btnGalleryIcon, 'cube');
    set(this.els.btnHowtoIcon, 'book');
    set(this.els.warcryIcon, 'drum');
    set(this.els.comboIco, 'flame');
    set(this.els.howtoClose, 'close');
    set(this.els.galleryClose, 'close');
    this.updateSoundUi();
  }

  private bindUi(): void {
    // 首次/每次手势：解锁音频
    window.addEventListener(
      'pointerdown',
      () => {
        this.audio.unlock();
        if (!this.audio.isMuted && !this.resultOpen && (this.mode === 'menu' || (this.mode === 'game' && !this.paused && this.engine.status === 'playing'))) {
          this.audio.startMusic();
        }
      },
      { capture: true, passive: true },
    );

    this.els.btnStart.addEventListener('click', () => this.startBattle());
    this.els.btnGallery.addEventListener('click', () => this.openGallery({ type: 'menu' }));
    this.els.btnHowto.addEventListener('click', () => this.openHowto({ type: 'menu' }));
    this.els.menuSound.addEventListener('click', () => this.toggleSound());
    this.els.howtoClose.addEventListener('click', () => this.closeSheet());
    this.els.galleryClose.addEventListener('click', () => this.closeSheet());

    this.els.pauseBtn.addEventListener('click', () => this.pauseBattle());
    this.els.pauseResume.addEventListener('click', () => this.resumeBattle());
    this.els.pauseRestart.addEventListener('click', () => this.startBattle());
    this.els.pauseHome.addEventListener('click', () => {
      this.paused = false;
      this.hidePauseModal();
      this.enterMenu();
    });
    this.els.pauseHowto.addEventListener('click', () => {
      this.hidePauseModal();
      this.openHowto({ type: 'pause' });
    });
    this.els.pauseSound.addEventListener('click', () => this.toggleSound());
    this.els.warcryBtn.addEventListener('click', () => this.useWarcry());
    this.els.coachClose.addEventListener('click', () => this.closeCoach(true));

    this.els.resultCard.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      if (action === 'retry') {
        this.audio.playUi('click');
        this.startBattle();
      } else if (action === 'home') {
        this.audio.playUi('click');
        this.resultOpen = false;
        this.enterMenu();
      } else if (action === 'gallery') {
        this.audio.playUi('click');
        this.els.resultModal.classList.add('hidden');
        this.openGallery({ type: 'result' });
      }
    });

    this.els.screenGallery.querySelectorAll<HTMLButtonElement>('.tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.tab as GalleryTab;
        if (tab === this.galleryTab && !this.els.galleryContent.dataset.fresh) return;
        this.galleryTab = tab;
        this.updateGalleryTabs();
        this.renderGallery();
        this.audio.playUi('click');
      });
    });

    this.els.galleryContent.addEventListener('click', (e) => {
      const target = e.target as HTMLElement;
      if (target.closest('[data-model-prev]')) {
        this.shiftModel(-1);
      } else if (target.closest('[data-model-next]')) {
        this.shiftModel(1);
      } else if (target.closest('[data-model-jump]')) {
        const idx = Number(target.closest<HTMLElement>('[data-model-jump]')?.dataset.modelJump ?? NaN);
        const list = this.assets.manifest.models;
        if (Number.isInteger(idx) && idx >= 0 && idx < list.length && idx !== this.galleryModelIndex) {
          this.galleryModelIndex = idx;
          this.renderGallery();
          this.audio.playUi('click');
        }
      } else if (target.closest('[data-anim]')) {
        const name = target.closest<HTMLElement>('[data-anim]')?.dataset.anim;
        if (name && this.modelViewer?.playAnimation(name)) {
          this.updateModelAnimButtons();
          this.audio.playUi('click');
        }
      }
    });

    this.els.unitPanel.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
      if (!btn || btn.hasAttribute('disabled')) return;
      const act = btn.dataset.act;
      if (act === 'upgrade') this.upgradeSelected();
      else if (act === 'sell') this.sellSelected();
      else if (act === 'close') this.closeUnitPanel();
    });

    this.els.canvas.addEventListener('pointerdown', (e) => this.onCanvasPointerDown(e));
    this.els.deck.addEventListener('pointerdown', (e) => this.onCardPointerDown(e));
    this.els.deck.addEventListener('click', (e) => {
      // 键盘 Enter/Space 触发的 click，detail 为 0
      if ((e as MouseEvent).detail !== 0) return;
      const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
      if (!card) return;
      const type = card.dataset.unit as UnitType | undefined;
      if (type) this.toggleSelectCard(type);
    });
    window.addEventListener('pointermove', (e) => this.onCardPointerMove(e), { passive: true });
    window.addEventListener('pointerup', (e) => this.onCardPointerUp(e));
    window.addEventListener('pointercancel', (e) => this.onCardPointerUp(e));

    window.addEventListener('keydown', (e) => this.onKeyDown(e));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.mode === 'game' && this.engine.status === 'playing' && !this.paused && !this.resultOpen && !this.debugHold) {
        this.pauseBattle();
      }
    });
  }

  private updateSoundUi(): void {
    const muted = this.audio.isMuted;
    this.els.menuSound.innerHTML = `<span class="ico">${ICONS[muted ? 'volumeOff' : 'volumeOn']}</span>`;
    this.els.menuSound.setAttribute('aria-label', muted ? '开启声音' : '关闭声音');
    this.els.pauseSound.textContent = muted ? '声音：关' : '声音：开';
  }

  private toggleSound(): void {
    const muted = this.audio.toggleMuted();
    this.updateSoundUi();
    if (muted) {
      this.audio.stopMusic();
    } else {
      this.audio.playUi('click');
      if (this.audio.unlocked && !this.resultOpen && (this.mode === 'menu' || (this.mode === 'game' && !this.paused && this.engine.status === 'playing'))) {
        this.audio.startMusic();
      }
    }
  }

  private resetDeckCache(): void {
    this.hudCache.deckKey = '';
  }

  private rebuildCardArt(): void {
    if (!this.cardEls.size) return;
    for (const [type, el] of this.cardEls) {
      const img = el.querySelector<HTMLImageElement>('.card-art img');
      if (img) img.src = this.avatarFor(UNITS[type].spriteKey);
    }
  }

  private buildDeck(): void {
    this.els.deck.innerHTML = UNIT_ORDER.map((type) => {
      const def = UNITS[type];
      const art = this.avatarFor(def.spriteKey);
      return `<button type="button" class="card" data-unit="${type}" aria-label="${esc(def.name)}，${def.cost} 军饷，${esc(def.role)}" aria-pressed="false" style="--card-accent:${def.accent}">
        <span class="card-key">${def.hotkey}</span>
        <span class="card-art"><img src="${art}" alt="" draggable="false" /></span>
        <span class="card-name">${def.name}</span>
        <span class="card-cost">${icon('coin')}${def.cost}</span>
      </button>`;
    }).join('');
    this.cardEls.clear();
    this.els.deck.querySelectorAll<HTMLButtonElement>('.card').forEach((el) => {
      const type = el.dataset.unit as UnitType;
      this.cardEls.set(type, el);
    });
    this.resetDeckCache();
  }

  private avatarFor(spriteKey: string): string {
    const p = this.assets.portrait(spriteKey);
    if (p) return p.src;
    let cached = this.avatarCache.get(spriteKey);
    if (!cached) {
      cached = renderAvatar(spriteKey, 160);
      this.avatarCache.set(spriteKey, cached);
    }
    return cached;
  }

  // ============================ 战斗流程 ============================

  private startBattle(): void {
    this.clearResultTimer();
    this.resultOpen = false;
    this.resultScheduled = false;
    this.battleEnding = false;
    this.pendingResult = null;
    this.paused = false;
    this.selectedCard = null;
    this.selectedDefenderId = null;
    this.hoverPad = null;
    this.drag = null;
    this.els.dragGhost.classList.add('hidden');
    this.els.coach.classList.add('hidden');
    this.coachState = null;
    this.resetWaveToast(true);

    this.hideAllSheetsAndModals();
    this.audio.unlock();
    this.audio.playUi('start');
    this.mode = 'game';
    this.engine.start();
    this.renderer.resetEffects();

    if (!this.cardEls.size) this.buildDeck();
    this.rebuildCardArt();
    this.els.screenMenu.classList.add('hidden');
    this.els.hud.classList.remove('hidden');
    this.els.deck.classList.remove('hidden');
    this.els.unitPanel.classList.add('hidden');
    this.els.warcryBtn.classList.remove('hidden');
    this.els.bossBar.classList.add('hidden');
    this.els.comboChip.classList.add('hidden');
    this.els.waveBanner.classList.add('hidden');
    this.els.waveBanner.classList.remove('show');
    this.els.toastLayer.innerHTML = '';
    this.els.root.classList.remove('boss-active');
    this.els.pauseModal.classList.add('hidden');
    this.els.resultModal.classList.add('hidden');
    this.els.coach.classList.add('hidden');
    this.els.resultCard.innerHTML = '';

    const bonus = this.bonusController?.consumePendingBonus() ?? 0;
    if (bonus > 0) {
      this.engine.coins += bonus;
      this.toast(`开局额外军饷 +${bonus} 已到账`, 'good', 1800);
    }

    this.resetHudCache();
    this.hudCache.coins = -1;
    this.updateHud();
    this.refreshDeck();
    this.coachState = this.tutorialSeen ? null : 'select';
    this.coachShownAt = this.engine.time;
    if (this.coachState) this.presentCoach(this.coachState);

    if (!this.audio.isMuted) this.audio.startMusic();
    this.renderNow();
  }

  private pauseBattle(): void {
    if (this.mode !== 'game' || this.paused || this.resultOpen || this.battleEnding || this.engine.status !== 'playing') return;
    this.paused = true;
    this.selectedCard = null;
    this.hoverPad = null;
    this.cancelDrag();
    this.els.pauseSound.textContent = this.audio.isMuted ? '声音：关' : '声音：开';
    this.els.pauseModal.classList.remove('hidden');
    this.audio.stopMusic();
    this.audio.playUi('open');
    this.refreshDeck();
  }

  private resumeBattle(): void {
    if (!this.paused) return;
    this.paused = false;
    this.hidePauseModal();
    this.audio.playUi('close');
    if (!this.audio.isMuted) this.audio.startMusic();
    this.refreshDeck();
  }

  private hidePauseModal(): void {
    this.els.pauseModal.classList.add('hidden');
  }

  private hideAllSheetsAndModals(): void {
    this.els.screenHowto.classList.add('hidden');
    this.els.screenGallery.classList.add('hidden');
    this.els.pauseModal.classList.add('hidden');
    this.els.resultModal.classList.add('hidden');
    this.els.screenMenu.classList.add('hidden');
    this.disposeModelViewer();
    this.sheetReturn = null;
  }

  private clearResultTimer(): void {
    if (this.resultTimer != null) {
      clearTimeout(this.resultTimer);
      this.resultTimer = null;
    }
  }

  // ============================ 引擎事件 ============================

  private handleEngineEvents(events: GameEvent[]): void {
    if (!events.length) return;
    this.renderer.handleEvents(events);
    this.audio.handleEvents(events);

    for (const ev of events) {
      switch (ev.type) {
        case 'waveStart':
          this.showWaveBanner(ev);
          break;
        case 'bossSpawn':
          this.els.root.classList.add('boss-active');
          break;
        case 'bossDefeat':
          this.els.comboChip.classList.add('hidden');
          this.audio.playUi('star');
          break;
        case 'waveClear':
          this.queueWaveClearToast(ev);
          break;
        case 'combo':
          // 连破由右上角连破徽章 + 画布飘字呈现，不再叠加第二条 DOM 提示
          break;
        case 'finalPush':
          this.toast('最后总攻！残余敌军全力冲向城门', 'warn', 2400);
          break;
        case 'victory':
        case 'defeat':
          this.scheduleResult(ev);
          break;
        default:
          break;
      }
    }
  }

  private resetWaveToast(clearTimer = false): void {
    if (clearTimer && this.waveToastTimer != null) {
      clearTimeout(this.waveToastTimer);
      this.waveToastTimer = null;
    }
    this.pendingWaveClears = { count: 0, bonus: 0, lastIndex: -1 };
  }

  /** 连续清场时把多条波次奖励合并成一条提示，避免 Boss 战信息刷屏。 */
  private queueWaveClearToast(ev: GameEvent): void {
    const p = this.pendingWaveClears;
    p.count += 1;
    p.bonus += Number(ev.bonus ?? 0);
    p.lastIndex = Number(ev.index ?? 0);
    if (this.waveToastTimer == null) {
      this.waveToastTimer = window.setTimeout(() => this.flushWaveClearToast(), 750);
    }
  }

  private flushWaveClearToast(): void {
    this.waveToastTimer = null;
    const p = this.pendingWaveClears;
    if (p.count <= 0) return;
    const text = p.count > 1 ? `连退 ${p.count} 波 · 军饷 +${p.bonus}` : `第 ${p.lastIndex + 1} 波击退 · 军饷 +${p.bonus}`;
    this.pendingWaveClears = { count: 0, bonus: 0, lastIndex: -1 };
    this.toast(text, 'good', 1600);
  }

  private showWaveBanner(ev: GameEvent): void {
    const seq = ++this.waveBannerSeq;
    this.els.waveKicker.textContent = ev.boss ? `第 ${ev.index + 1} 波 · 决战` : `第 ${ev.index + 1} 波`;
    this.els.waveName.textContent = ev.name ?? '';
    this.els.waveSub.textContent = ev.subtitle ?? '';
    this.els.waveBanner.classList.toggle('boss', !!ev.boss);
    this.els.waveBanner.classList.remove('hidden');
    // 触发重排以重新播放滑入动画
    void this.els.waveBanner.offsetWidth;
    this.els.waveBanner.classList.add('show');
    if (this.waveBannerTimer != null) clearTimeout(this.waveBannerTimer);
    this.waveBannerTimer = window.setTimeout(() => {
      if (seq !== this.waveBannerSeq) return;
      this.els.waveBanner.classList.remove('show');
      window.setTimeout(() => {
        if (seq === this.waveBannerSeq) this.els.waveBanner.classList.add('hidden');
      }, 300);
    }, ev.boss ? 3600 : 2600);
  }

  private scheduleResult(ev: GameEvent): void {
    if (this.resultScheduled) return;
    this.resultScheduled = true;
    this.battleEnding = true;
    this.pendingResult = ev;
    this.selectedCard = null;
    this.selectedDefenderId = null;
    this.hoverPad = null;
    this.cancelDrag();
    this.coachState = null;
    this.els.coach.classList.add('hidden');
    this.resetWaveToast(true);
    this.audio.stopMusic();
    this.tutorialSeen = true;
    markTutorialSeen();

    if (ev.result === 'victory') {
      const rec: BestRecord = { stars: ev.stars ?? 0, gateHp: ev.gateHp ?? 0, time: ev.time ?? 0, kills: ev.stats?.kills ?? 0 };
      const prev = loadBestRecord();
      if (!prev || rec.stars > prev.stars || (rec.stars === prev.stars && rec.gateHp > prev.gateHp)) {
        saveBestRecord(rec);
      }
    }

    this.clearResultTimer();
    this.resultTimer = window.setTimeout(
      () => {
        this.resultTimer = null;
        this.showResult();
      },
      ev.result === 'victory' ? 1250 : 780,
    );
  }

  private showResult(): void {
    const ev = this.pendingResult;
    if (!ev) return;
    this.resultOpen = true;
    this.battleEnding = false;
    this.paused = false;
    const result: 'victory' | 'defeat' = ev.result;
    const stats = this.statsForResult();
    const victory = result === 'victory';
    const stars = ev.stars ?? 0;
    const gateHp = ev.gateHp ?? this.engine.gateHp;
    const time = ev.time ?? this.engine.time;
    const bossDead = !!this.engine.bossDefeated || stats.kills >= TOTAL_ENEMIES;

    const headline = victory ? '钓鱼城大捷' : '城门失守';
    const eyebrow = victory ? '战后军报 · 大捷' : ev.reason === 'overtime' ? '战后军报 · 超时' : '战后军报 · 城破';
    const badge = victory ? `守城 ${fmtDuration(time)}` : `坚持 ${fmtDuration(time)}`;
    const subVictory = `<b>蒙哥大汗</b>倒在了钓鱼城下，<b>上帝之鞭就此折断</b>！<br />钓鱼城仍屹立嘉陵江畔，守军士气大振。`;
    let subDefeat = '蒙哥大汗的铁蹄踏破了城门……';
    let tip = '';
    if (!victory) {
      if (ev.reason === 'overtime') {
        subDefeat = '三分钟已到，残敌仍在城下，城门最终被攻破。';
        tip = '下次试试把<b>神臂弩</b>升满，并在蒙哥现身时敲响<b>战鼓助威</b>。';
      } else if (stats.unitsDeployed < 4) {
        subDefeat = '守军尚未站稳，敌军便已冲至城下。';
        tip = '开局先放下 <b>连弩手</b> 和 <b>投石兵</b>，前两波就能攒出升级军饷。';
      } else if (this.engine.bossSpawnTime != null || stats.leaked >= 1) {
        const bossAlive = !!this.engine.activeBoss;
        if (bossAlive || bossDead === false) {
          subDefeat = '蒙哥大汗冲到了城门口，上帝之鞭险些无人可挡。';
          tip = '把<b>神臂弩</b>放在靠后的弯道并升满，Boss 现身时立刻<b>擂鼓助威</b>；军饷别攒着，升级比多放一个低阶守军更划算。';
        } else {
          subDefeat = '冲车与重骑耗尽了城防，城门轰然倒塌。';
          tip = '用<b>火油兵</b>专门招呼冲车，<b>投石兵</b>清理盾骑集群，<b>战鼓手</b>放在阵地中央。';
        }
      } else {
        subDefeat = '敌军冲破了城门，钓鱼城暂时落入敌手。';
        tip = '试试混编五种守军：连弩清轻骑、火油烧冲车、投石砸集群、神臂射大汗，战鼓放中间。';
      }
    }

    const customBg = this.assets.bg(victory ? 'victory' : 'defeat');
    const bg = customBg ?? this.assets.bg('battle');
    const bgHtml = bg ? `<img class="result-bg" src="${bg.src}" alt="" />` : '';
    const starsHtml = victory
      ? `<div class="result-stars" aria-label="获得 ${stars} 颗星">${[1, 2, 3]
          .map((i) => {
            const on = i <= stars;
            return `<span class="result-star ${on ? 'pop' : 'off'}" style="animation-delay:${0.22 + i * 0.16}s">${icon(on ? 'star' : 'starOutline')}</span>`;
          })
          .join('')}</div>`
      : '';
    const ribbon = victory
      ? `${icon('star')} 击败蒙哥大汗 · 歼敌 ${stats.kills}/${TOTAL_ENEMIES}${stats.leaked === 0 ? ' · 零漏敌' : ` · 漏敌 ${stats.leaked}`}`
      : `${icon('info')} 敌军漏过 ${stats.leaked} 名 · 歼敌 ${stats.kills}/${TOTAL_ENEMIES} · 再战一局吧`;
    const tipHtml = tip ? `<div class="result-tip"><b>守将锦囊：</b>${tip}</div>` : '';
    const subHtml = victory ? subVictory : `<span>${subDefeat}</span>`;
    const statItems: [string, string][] = [
      ['城防剩余', `${Math.max(0, gateHp)}<small>/ ${START_GATE_HP}</small>`],
      ['击败敌军', `${stats.kills}<small>/ ${TOTAL_ENEMIES}</small>`],
      ['守城用时', fmtDuration(time)],
      ['升级守军', `${stats.upgrades}<small>次</small>`],
      ['最高连破', `×${Math.max(stats.maxCombo, 0)}`],
      ['擂鼓助威', `${stats.warcryUses}<small>次</small>`],
    ];
    const statsHtml = statItems.map(([k, v]) => `<div class="result-stat"><div class="k">${k}</div><div class="v">${v}</div></div>`).join('');
    const actionLabel = victory ? '再守一城' : '重整旗鼓';

    this.els.resultCard.className = `result-card ${victory ? 'victory' : 'defeat'}${customBg ? ' has-result-bg' : ''}`;
    this.els.resultCard.innerHTML = `
      ${bgHtml}
      <div class="result-shade"></div>
      <div class="result-inner">
        <div class="result-top">
          <p class="eyebrow">${eyebrow}</p>
          <span class="result-badge">${badge}</span>
        </div>
        <h2 class="result-headline">${headline}</h2>
        ${starsHtml}
        <p class="result-sub">${subHtml}</p>
        <div class="result-ribbon">${ribbon}</div>
        <div class="result-stats">${statsHtml}</div>
        ${tipHtml}
        <div class="result-actions">
          <button type="button" class="btn btn-primary" data-action="retry">${icon('retry')}${actionLabel}</button>
          <div class="result-row">
            <button type="button" class="btn btn-ghost" data-action="home">${icon('home')}返回主页</button>
            <button type="button" class="btn btn-ghost" data-action="gallery">${icon('cube')}赏兵阁</button>
          </div>
        </div>
      </div>`;
    this.els.resultModal.classList.remove('hidden');
    this.els.resultModal.scrollTop = 0;
    this.updateMenuRecord();
  }

  private statsForResult(): GameStats {
    return { ...this.engine.stats, maxCombo: this.engine.maxCombo };
  }

  private updateMenuRecord(): void {
    const rec = loadBestRecord();
    if (!rec) {
      this.els.menuRecord.textContent = '初来钓鱼城，等你写下第一笔战功';
      return;
    }
    const stars = '★'.repeat(Math.max(0, Math.min(3, rec.stars))) + '☆'.repeat(Math.max(0, 3 - rec.stars));
    this.els.menuRecord.textContent = `最佳战绩 ${stars} · 城防 ${rec.gateHp}/${START_GATE_HP} · 用时 ${fmtDuration(rec.time)}`;
  }

  // ============================ HUD 与卡牌状态 ============================

  private resetHudCache(): void {
    this.hudCache = {
      timer: '',
      timerUrgent: false,
      wave: '',
      gateHp: -1,
      gateClass: '',
      coins: -1,
      bossKey: '',
      warcryKey: '',
      comboKey: '',
      deckKey: '',
    };
  }

  private updateHud(): void {
    if (this.mode !== 'game') return;
    const engine = this.engine;
    const cache = this.hudCache;

    // 计时器
    const timerText = fmtTime(engine.remainingTime);
    if (timerText !== cache.timer) {
      cache.timer = timerText;
      this.els.timer.textContent = timerText;
    }
    const urgent = (engine.finalPush || (engine.status === 'playing' && engine.remainingTime <= 30 && engine.time >= WAVES[0].start)) && engine.status === 'playing';
    if (urgent !== cache.timerUrgent) {
      cache.timerUrgent = urgent;
      this.els.timer.classList.toggle('urgent', urgent);
    }

    // 波次
    let waveText = '备战';
    if (engine.status === 'victory') waveText = '守城大捷';
    else if (engine.status === 'defeat') waveText = '城门失守';
    else if (engine.finalPush) waveText = '最后总攻';
    else if (engine.allWavesCleared) waveText = '清场';
    else if (engine.time >= WAVES[0].start) waveText = `第 ${engine.currentWaveIndex + 1}/${WAVES.length} 波`;
    if (waveText !== cache.wave) {
      cache.wave = waveText;
      this.els.wavePill.textContent = waveText;
    }

    // 城防
    if (engine.gateHp !== cache.gateHp) {
      cache.gateHp = engine.gateHp;
      this.els.gateHp.textContent = String(engine.gateHp);
      this.els.gateFill.style.width = `${Math.max(0, Math.min(100, (engine.gateHp / START_GATE_HP) * 100))}%`;
    }
    const gateClass = engine.gateHp <= 6 ? 'danger' : engine.gateHp <= 12 ? 'warn' : '';
    if (gateClass !== cache.gateClass) {
      cache.gateClass = gateClass;
      this.els.gateTrack.classList.remove('warn', 'danger');
      if (gateClass) this.els.gateTrack.classList.add(gateClass);
    }

    // 军饷
    const coins = engine.coins;
    const coinText = String(coins);
    if (this.els.coinCount.textContent !== coinText) {
      this.els.coinCount.textContent = coinText;
      if (cache.coins >= 0 && coins !== cache.coins) this.animateCoin(coins > cache.coins ? 'bump' : 'spend');
    }
    cache.coins = coins;

    // BOSS 血条
    const boss = engine.activeBoss;
    if (boss) {
      const pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
      const key = `${boss.id}|${Math.round(pct * 2)}|${boss.enraged ? 1 : 0}`;
      if (key !== cache.bossKey) {
        cache.bossKey = key;
        const pctText = `${Math.max(0, Math.ceil(pct))}%`;
        this.els.bossFill.style.width = `${pct}%`;
        this.els.bossHpPct.textContent = pctText;
        this.els.bossHpText.textContent = `${Math.max(0, Math.ceil(boss.hp))} / ${boss.maxHp}`;
        this.els.bossBar.classList.toggle('enraged', boss.enraged);
        this.els.bossBar.setAttribute('aria-label', `蒙哥大汗 · 上帝之鞭，生命 ${pctText}${boss.enraged ? '，已暴怒' : ''}`);
      }
      if (this.els.bossBar.classList.contains('hidden')) {
        this.els.bossBar.classList.remove('hidden');
        this.els.root.classList.add('boss-active');
      }
    } else {
      if (cache.bossKey !== '') {
        cache.bossKey = '';
        this.els.bossBar.classList.add('hidden');
        this.els.bossBar.classList.remove('enraged');
        this.els.root.classList.remove('boss-active');
      }
    }

    // 连破
    const combo = engine.status === 'playing' ? engine.liveCombo : 0;
    if (combo >= 2) {
      const key = String(combo);
      if (key !== cache.comboKey) {
        cache.comboKey = key;
        this.els.comboCount.textContent = `×${combo}`;
        this.els.comboChip.classList.remove('hidden');
        this.els.comboChip.classList.remove('pop');
        void this.els.comboChip.offsetWidth;
        this.els.comboChip.classList.add('pop');
      }
    } else if (cache.comboKey !== '') {
      cache.comboKey = '';
      this.els.comboChip.classList.add('hidden');
    }

    // 擂鼓助威按钮
    this.updateWarcryButton();

    // 底栏按需刷新
    const deckKey = `${engine.coins}|${engine.deployedCount}|${this.selectedCard}|${engine.status}|${this.paused}|${this.battleEnding}|${this.resultOpen}`;
    if (deckKey !== cache.deckKey) {
      cache.deckKey = deckKey;
      this.refreshDeck();
    }
    if (this.selectedDefenderId != null) {
      this.refreshUnitPanel(false);
    }

    // 新手提示推进
    this.advanceCoach();
  }

  private updateWarcryButton(): void {
    const engine = this.engine;
    const btn = this.els.warcryBtn;
    let key: string;
    if (engine.warcryActive) key = 'active';
    else if (engine.warcryCooldownRemaining > 0.05) key = `cool:${Math.ceil(engine.warcryCooldownRemaining)}`;
    else key = 'ready';
    if (key === this.hudCache.warcryKey) return;
    this.hudCache.warcryKey = key;
    btn.classList.remove('active', 'cooling', 'ready');
    if (key === 'active') {
      btn.classList.add('active');
      this.els.warcryLabel.textContent = '助威中';
      this.els.warcryCd.classList.add('hidden');
      btn.setAttribute('aria-label', '擂鼓助威进行中');
    } else if (key.startsWith('cool:')) {
      const sec = Number(key.slice(5));
      btn.classList.add('cooling');
      this.els.warcryLabel.textContent = '擂鼓';
      this.els.warcryCd.textContent = String(Math.max(1, sec));
      this.els.warcryCd.classList.remove('hidden');
      btn.setAttribute('aria-label', `擂鼓助威冷却中，还需 ${sec} 秒`);
    } else {
      btn.classList.add('ready');
      this.els.warcryLabel.textContent = '擂鼓';
      this.els.warcryCd.classList.add('hidden');
      btn.setAttribute('aria-label', '擂鼓助威，已就绪');
    }
  }

  private animateCoin(kind: 'bump' | 'spend'): void {
    const el = this.els.coinCount.parentElement;
    if (!el) return;
    el.classList.remove('bump', 'spend');
    void el.offsetWidth;
    el.classList.add(kind);
    if (this.coinAnimTimer != null) clearTimeout(this.coinAnimTimer);
    this.coinAnimTimer = window.setTimeout(() => {
      el.classList.remove('bump', 'spend');
      this.coinAnimTimer = null;
    }, 300);
  }

  private refreshDeck(): void {
    if (!this.cardEls.size) return;
    const engine = this.engine;
    const active = this.mode === 'game' && engine.status === 'playing' && !this.paused && !this.battleEnding && !this.resultOpen;
    const full = engine.deployedCount >= MAX_DEPLOYED;
    for (const [type, el] of this.cardEls) {
      const def = UNITS[type];
      const affordable = engine.coins >= def.cost;
      const can = active && affordable && !full;
      el.classList.toggle('disabled', !can);
      el.classList.toggle('selected', this.selectedCard === type);
      el.setAttribute('aria-disabled', String(!can));
      el.setAttribute('aria-pressed', String(this.selectedCard === type));
    }
  }

  private flashCard(type: UnitType): void {
    const el = this.cardEls.get(type);
    if (!el) return;
    el.classList.remove('poor-flash');
    void el.offsetWidth;
    el.classList.add('poor-flash');
    window.setTimeout(() => el.classList.remove('poor-flash'), 320);
  }

  private toast(text: string, kind: 'good' | 'warn' | 'info' = 'info', duration = 1500): void {
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.style.setProperty('--dur', `${duration}ms`);
    el.textContent = text;
    this.els.toastLayer.appendChild(el);
    while (this.els.toastLayer.children.length > 3) this.els.toastLayer.firstElementChild?.remove();
    window.setTimeout(() => el.remove(), duration + 400);
  }

  // ============================ 选择、部署、升级 ============================

  private cardBlocksReason(type: UnitType): string | null {
    const def = UNITS[type];
    if (this.engine.status !== 'playing' || this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) return '此刻无法部署';
    if (this.engine.deployedCount >= MAX_DEPLOYED) return `守军席位已满（${MAX_DEPLOYED}/${MAX_DEPLOYED}），可先撤退一名守军`;
    if (this.engine.coins < def.cost) return `军饷不足，还差 ${def.cost - this.engine.coins}`;
    return null;
  }

  private toggleSelectCard(type: UnitType): void {
    if (this.mode !== 'game') return;
    if (this.selectedCard === type) {
      this.selectedCard = null;
      this.hoverPad = null;
      this.audio.playUi('click');
      this.refreshDeck();
      return;
    }
    const block = this.cardBlocksReason(type);
    if (block) {
      this.flashCard(type);
      this.toast(block, 'warn', 1400);
      this.audio.playUi('error');
      return;
    }
    this.selectedCard = type;
    this.selectedDefenderId = null;
    this.hoverPad = null;
    this.els.unitPanel.classList.add('hidden');
    this.els.deck.classList.remove('hidden');
    this.audio.playUi('click');
    this.refreshDeck();
    this.updateHud();
    this.coachOnManualAction('select');
  }

  private selectDefender(id: number): void {
    const d = this.engine.defenders.find((x) => x.id === id);
    if (!d) return;
    this.selectedDefenderId = id;
    this.selectedCard = null;
    this.hoverPad = null;
    this.cancelDrag();
    this.els.deck.classList.add('hidden');
    this.els.unitPanel.classList.remove('hidden');
    this.refreshUnitPanel(true);
    this.audio.playUi('click');
    this.resetDeckCache();
    this.coachOnManualAction('upgrade');
  }

  private closeUnitPanel(): void {
    this.selectedDefenderId = null;
    this.els.unitPanel.classList.add('hidden');
    this.els.deck.classList.remove('hidden');
    this.audio.playUi('close');
    this.resetDeckCache();
    this.updateHud();
  }

  private refreshUnitPanel(force: boolean): void {
    const id = this.selectedDefenderId;
    if (id == null) {
      this.els.unitPanel.classList.add('hidden');
      this.els.deck.classList.remove('hidden');
      return;
    }
    const d = this.engine.defenders.find((x) => x.id === id);
    if (!d || this.mode !== 'game' || this.engine.status !== 'playing') {
      this.closeUnitPanel();
      return;
    }
    const key = `${d.id}|${d.level}|${d.type}`;
    if (!force && this.els.unitPanel.dataset.key === key) {
      this.updateUnitPanelButtons(d);
      return;
    }
    const def = UNITS[d.type];
    const stats = unitStats(d.type, d.level);
    const lvlLabel = d.level >= 3 ? '三阶' : d.level === 2 ? '二阶' : '一阶';
    let statsLine: string;
    if (d.type === 'drummer') {
      const next = d.level < 3 ? def.levels[d.level] : null;
      statsLine = `光环 攻速 +${Math.round((stats.auraHaste ?? 0) * 100)}% · 射程 +${Math.round((stats.auraRangeBonus ?? 0) * 100)}% · 范围 ${Math.round(d.currentRange)}`;
      if (next) statsLine += ` → +${Math.round((next.auraHaste ?? 0) * 100)}%`;
    } else {
      const haste = d.currentHaste > 0 ? ` · 鼓舞+${Math.round(d.currentHaste * 100)}%` : '';
      statsLine = `伤害 ${stats.damage} · 间隔 ${stats.interval.toFixed(2)}s · 射程 ${Math.round(d.currentRange)}${haste}`;
    }
    const art = this.avatarFor(def.spriteKey);
    this.els.unitPanel.dataset.key = key;
    this.els.unitPanel.innerHTML = `
      <div class="up-portrait"><img src="${art}" alt="" draggable="false" /></div>
      <div class="up-info">
        <div class="up-title"><span>${def.name}</span><small>${def.nickname}</small><span class="up-level">${lvlLabel}</span><span class="up-role">${def.role}</span></div>
        <div class="up-stats">${statsLine}</div>
        <div class="up-desc">${def.desc}</div>
      </div>
      <div class="up-actions">
        <button type="button" class="up-btn upgrade" data-act="upgrade">${this.upgradeButtonHtml(d)}</button>
        <div class="up-row">
          <button type="button" class="up-btn sell" data-act="sell">撤退 +${sellValue(d.type, d.level)}</button>
          <button type="button" class="up-btn close" data-act="close" aria-label="关闭守军详情">${icon('close')}</button>
        </div>
      </div>`;
    this.updateUnitPanelButtons(d);
  }

  private upgradeButtonHtml(d: Defender): string {
    const cost = unitUpgradeCost(d.type, d.level);
    if (cost == null) return '已满阶 ★';
    return `升级 ${icon('coin')}${cost}`;
  }

  private updateUnitPanelButtons(d: Defender): void {
    const btn = this.els.unitPanel.querySelector<HTMLButtonElement>('[data-act="upgrade"]');
    if (!btn) return;
    const cost = unitUpgradeCost(d.type, d.level);
    if (cost == null) {
      btn.disabled = true;
      btn.classList.add('maxed');
      btn.classList.remove('poor');
      btn.innerHTML = '已满阶 ★';
    } else {
      btn.classList.remove('maxed');
      const affordable = this.engine.coins >= cost && this.engine.status === 'playing' && !this.paused && !this.battleEnding && !this.resultOpen;
      btn.disabled = !affordable;
      btn.innerHTML = `升级 ${icon('coin')}${cost}`;
    }
  }

  private upgradeSelected(): void {
    const id = this.selectedDefenderId;
    if (id == null) return;
    const res = this.engine.upgradeUnit(id);
    if (!res.ok) {
      if (res.reason === 'poor') this.toast('军饷不足，先击退几波敌军吧', 'warn');
      else if (res.reason === 'max_level') this.toast('这名守军已经满阶啦', 'info');
      this.audio.playUi('error');
      return;
    }
    this.handleEngineEvents(this.engine.drainEvents());
    this.updateHud();
    this.refreshUnitPanel(true);
    this.resetDeckCache();
    this.coachOnManualAction('upgrade');
  }

  private sellSelected(): void {
    const id = this.selectedDefenderId;
    if (id == null) return;
    const res = this.engine.sellUnit(id);
    if (!res.ok) return;
    this.handleEngineEvents(this.engine.drainEvents());
    this.selectedDefenderId = null;
    this.els.unitPanel.classList.add('hidden');
    this.els.deck.classList.remove('hidden');
    this.toast(`守军撤退 · 返还军饷 +${res.value ?? 0}`, 'info', 1300);
    this.audio.playUi('close');
    this.updateHud();
    this.refreshDeck();
  }

  private tryPlace(type: UnitType, padIndex: number): boolean {
    const res = this.engine.placeUnit(padIndex, type);
    if (!res.ok) {
      let msg = '这里暂时不能部署';
      if (res.reason === 'occupied') msg = '这个棋位已经有守军啦';
      else if (res.reason === 'full') msg = `守军席位已满（${MAX_DEPLOYED}/${MAX_DEPLOYED}），可先撤退一名守军`;
      else if (res.reason === 'poor') msg = '军饷不足';
      this.toast(msg, 'warn', 1400);
      this.audio.playUi('error');
      return false;
    }
    this.handleEngineEvents(this.engine.drainEvents());
    this.selectedCard = null;
    this.selectedDefenderId = null;
    this.hoverPad = null;
    this.cancelDrag();
    this.els.unitPanel.classList.add('hidden');
    this.els.deck.classList.remove('hidden');
    this.updateHud();
    this.refreshDeck();
    this.coachOnManualAction('select');
    return true;
  }

  private useWarcry(): void {
    if (this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) return;
    const engine = this.engine;
    if (engine.status !== 'playing') return;
    if (engine.warcryActive) {
      this.toast('战鼓正响，全军正在奋勇杀敌！', 'info', 1100);
      return;
    }
    if (!engine.useWarcry()) {
      const remain = Math.ceil(engine.warcryCooldownRemaining);
      this.toast(`战鼓还在冷却，再等 ${remain} 秒`, 'warn', 1200);
      this.audio.playUi('error');
      return;
    }
    this.handleEngineEvents(engine.drainEvents());
    this.updateHud();
    this.coachOnManualAction('warcry');
  }

  private cancelDrag(): void {
    this.drag = null;
    this.hoverPad = null;
    this.els.dragGhost.classList.add('hidden');
  }

  // ============================ 指针交互 ============================

  private onCardPointerDown(e: PointerEvent): void {
    if (this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) return;
    const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
    if (!card) return;
    const type = card.dataset.unit as UnitType | undefined;
    if (!type) return;
    const block = this.cardBlocksReason(type);
    if (block) {
      this.flashCard(type);
      this.toast(block, 'warn', 1400);
      this.audio.playUi('error');
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.audio.unlock();
    this.drag = { type, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, moved: false };
  }

  private onCardPointerMove(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    if (this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) {
      this.cancelDrag();
      return;
    }
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.startX, e.clientY - drag.startY) < 7) return;
      drag.moved = true;
      const block = this.cardBlocksReason(drag.type);
      if (block) {
        this.toast(block, 'warn', 1400);
        this.audio.playUi('error');
        this.cancelDrag();
        return;
      }
      this.selectedCard = drag.type;
      this.selectedDefenderId = null;
      this.els.unitPanel.classList.add('hidden');
      this.els.deck.classList.remove('hidden');
      this.els.dragGhost.innerHTML = `<img src="${this.avatarFor(UNITS[drag.type].spriteKey)}" alt="" draggable="false" />`;
      this.els.dragGhost.classList.remove('hidden');
      this.refreshDeck();
    }
    const p = this.toGamePoint(e.clientX, e.clientY);
    this.els.dragGhost.style.left = `${Math.max(8, Math.min(382, p.x))}px`;
    this.els.dragGhost.style.top = `${Math.max(8, Math.min(836, p.y))}px`;
    const pad = this.padAtClient(e.clientX, e.clientY, 36);
    this.hoverPad = pad != null && !this.engine.getDefenderAtPad(pad) ? pad : null;
  }

  private onCardPointerUp(e: PointerEvent): void {
    const drag = this.drag;
    if (!drag || e.pointerId !== drag.pointerId) return;
    const wasMoved = drag.moved;
    const type = drag.type;
    const pad = wasMoved ? this.hoverPad : null;
    this.drag = null;
    this.hoverPad = null;
    this.els.dragGhost.classList.add('hidden');
    if (!wasMoved) {
      this.toggleSelectCard(type);
      return;
    }
    if (pad != null) {
      this.tryPlace(type, pad);
    } else {
      // 松手在空处：保留卡牌选中，方便改为“点棋位”部署
      const p = this.toGamePoint(e.clientX, e.clientY);
      const nearest = this.padAt(p.x, p.y, 34);
      if (nearest != null && this.engine.getDefenderAtPad(nearest)) {
        this.toast('这个棋位已经有守军啦', 'warn', 1200);
      }
      this.refreshDeck();
    }
  }

  private onCanvasPointerDown(e: PointerEvent): void {
    if (this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) return;
    if (this.engine.status !== 'playing') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    this.audio.unlock();
    const p = this.toGamePoint(e.clientX, e.clientY);
    const pad = this.padAt(p.x, p.y, 34);

    // 拖拽过程中由 window 的 pointerup 处理落点，避免误触
    if (this.drag?.moved) return;

    if (this.selectedCard) {
      const type = this.selectedCard;
      if (pad != null) {
        if (this.engine.getDefenderAtPad(pad)) {
          this.toast('这个棋位已经有守军啦', 'warn', 1200);
        } else {
          this.tryPlace(type, pad);
        }
        return;
      }
      const hit = this.hitDefender(p.x, p.y);
      if (hit) {
        this.selectDefender(hit.id);
        return;
      }
      // 点在空地：取消选中，不做惩罚
      this.selectedCard = null;
      this.audio.playUi('click');
      this.refreshDeck();
      return;
    }

    const hit = this.hitDefender(p.x, p.y);
    if (hit) {
      this.selectDefender(hit.id);
      return;
    }
    if (pad != null) {
      const occupied = !!this.engine.getDefenderAtPad(pad);
      if (!occupied) {
        this.toast('先在下方选一张守军卡牌，再点这个棋位部署', 'info', 1400);
        this.audio.playUi('click');
      }
      return;
    }
    if (this.selectedDefenderId != null) this.closeUnitPanel();
  }

  private hitDefender(x: number, y: number): Defender | null {
    let best: Defender | null = null;
    let bestD = 999;
    for (const d of this.engine.defenders) {
      // 命中区域覆盖角色立绘与底座
      const cx = d.x;
      const cy = d.y - 24;
      const dx = (x - cx) / 30;
      const dy = (y - cy) / 44;
      const dist = dx * dx + dy * dy;
      if (dist <= 1.05 && dist < bestD) {
        bestD = dist;
        best = d;
      }
    }
    return best;
  }

  private onKeyDown(e: KeyboardEvent): void {
    const key = e.key.toLowerCase();
    if (key === 'escape') {
      if (!this.els.screenGallery.classList.contains('hidden') || !this.els.screenHowto.classList.contains('hidden')) {
        this.closeSheet();
        e.preventDefault();
      } else if (this.resultOpen) {
        // 结算界面等待玩家明确选择
      } else if (!this.els.pauseModal.classList.contains('hidden')) {
        this.resumeBattle();
        e.preventDefault();
      } else if (this.mode === 'game' && this.engine.status === 'playing' && (this.selectedDefenderId != null || this.selectedCard != null)) {
        if (this.selectedDefenderId != null) this.closeUnitPanel();
        if (this.selectedCard != null) {
          this.selectedCard = null;
          this.hoverPad = null;
          this.refreshDeck();
          this.resetDeckCache();
        }
        e.preventDefault();
      } else if (this.mode === 'game' && this.engine.status === 'playing') {
        this.pauseBattle();
        e.preventDefault();
      }
      return;
    }
    if (key === 'm') {
      this.toggleSound();
      return;
    }
    if (this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) return;
    if (!this.els.screenGallery.classList.contains('hidden') || !this.els.screenHowto.classList.contains('hidden')) return;
    if (key === 'p') {
      this.pauseBattle();
      return;
    }
    const shortcut: Record<string, UnitType> = {
      q: 'crossbow',
      w: 'catapult',
      e: 'fire',
      r: 'heavy',
      t: 'drummer',
      '1': 'crossbow',
      '2': 'catapult',
      '3': 'fire',
      '4': 'heavy',
      '5': 'drummer',
    };
    const type = shortcut[key];
    if (type) {
      e.preventDefault();
      this.toggleSelectCard(type);
      return;
    }
    if (key === ' ' || key === 'spacebar') {
      e.preventDefault();
      this.useWarcry();
    }
  }

  // ============================ 新手提示 ============================

  private presentCoach(step: Exclude<CoachState, null>): void {
    this.coachState = step;
    this.coachShownAt = this.engine.time;
    const text =
      step === 'select'
        ? '先点一张<b>守军卡牌</b>，再点山路上发光的<b>棋位</b>；也可以直接把卡牌拖到棋位。'
        : step === 'upgrade'
          ? '点一下已部署的守军可以<b>升级</b>。军饷别攒着——升满主力才挡得住大汗！'
          : '右下角的<b>战鼓助威</b>能让全军攻速提升、敌军减速。Boss 现身时敲响它！';
    this.els.coach.dataset.step = step;
    this.els.coachText.innerHTML = text;
    this.els.coach.classList.remove('hidden');
    this.syncCoachVisibility();
  }

  /** 选卡或开始拖拽时收起教学气泡，空出手指操作棋盘；取消选中后再恢复。 */
  private syncCoachVisibility(): void {
    const hide = !this.coachState || this.mode !== 'game' || this.selectedCard != null || !!this.drag?.moved || this.battleEnding || this.resultOpen;
    this.els.coach.classList.toggle('hidden', hide);
  }

  private advanceCoach(): void {
    if (!this.coachState || this.mode !== 'game' || this.paused || this.battleEnding || this.resultOpen) return;
    const engine = this.engine;
    const elapsed = engine.time - this.coachShownAt;
    if (this.coachState === 'select') {
      if (engine.deployedCount > 0) {
        this.presentCoach('upgrade');
        return;
      }
    } else if (this.coachState === 'upgrade') {
      if (this.selectedDefenderId != null || engine.stats.upgrades > 0 || elapsed > 11) {
        this.presentCoach('warcry');
        return;
      }
    } else if (this.coachState === 'warcry') {
      if (engine.stats.warcryUses > 0 || elapsed > 12 || engine.bossSpawnTime != null) {
        this.closeCoach(true);
        return;
      }
    }
    this.syncCoachVisibility();
  }

  private coachOnManualAction(action: 'select' | 'upgrade' | 'warcry'): void {
    if (!this.coachState) return;
    if (action === 'select' && this.coachState === 'select' && this.engine.deployedCount > 0) {
      this.presentCoach('upgrade');
    } else if (action === 'upgrade' && this.coachState === 'upgrade') {
      this.presentCoach('warcry');
    } else if (action === 'warcry' && this.coachState === 'warcry') {
      this.closeCoach(true);
    }
  }

  private closeCoach(markSeen: boolean): void {
    this.coachState = null;
    this.els.coach.classList.add('hidden');
    if (markSeen) {
      this.tutorialSeen = true;
      markTutorialSeen();
    }
  }

  // ============================ 作战要诀 / 赏兵阁 ============================

  private buildHowto(): void {
    const unitCounters: Record<UnitType, string> = {
      crossbow: '轻骑 · 弓骑',
      catapult: '盾骑 · 集群 · 萨满',
      fire: '冲车 · 盾骑集群',
      heavy: '盾骑 · 怯薛 · 蒙哥',
      drummer: '增幅附近守军',
    };
    const unitRows = UNIT_ORDER.map((type) => {
      const def = UNITS[type];
      return `<div class="counter-row">
        <div class="counter-avatar"><img src="${this.avatarFor(def.spriteKey)}" alt="" loading="lazy" /></div>
        <div class="counter-main"><b>${def.name} <span style="color:#ffcf86;font-weight:600">· ${def.role}</span></b><span>${def.desc}</span></div>
        <div class="counter-tag">${unitCounters[type]}</div>
      </div>`;
    }).join('');
    const enemyRows = ENEMY_ORDER.map((type) => {
      const def = ENEMIES[type];
      return `<div class="counter-row">
        <div class="counter-avatar"><img src="${this.avatarFor(def.spriteKey)}" alt="" loading="lazy" /></div>
        <div class="counter-main"><b>${def.name} <span style="color:#ffcf86;font-weight:600">· ${def.role}</span></b><span>${def.desc}</span></div>
        <div class="counter-tag">${def.counter ?? ''}</div>
      </div>`;
    }).join('');
    this.els.howtoContent.innerHTML = `
      <div class="howto-intro">你是<b>钓鱼城守将</b>。1259 年，蒙哥大汗亲率“上帝之鞭”沿山道压境——你只有<b>三分钟</b>。敌军从山顶一路往下，<b>别让任何一名敌人踏进最下方的城门</b>！</div>
      <div class="howto-step">
        <div class="howto-num">1</div>
        <div><h3>选卡落子，棋位布防</h3><p>点下方守军卡牌，再点山路上<b>发光的棋位</b>部署；也可以直接把卡牌拖到棋位。每个棋位只能站一名守军，最多同时上阵 <em>7</em> 名。</p></div>
      </div>
      <div class="howto-step">
        <div class="howto-num">2</div>
        <div><h3>点选守军，花军饷升级</h3><p>点已部署的守军打开详情，花军饷升到二、三阶：伤害、射程、攻速都会提升，三阶还有专属强化。军饷来自击杀和波次奖励，<em>别攒着不花</em>。</p></div>
      </div>
      <div class="howto-step">
        <div class="howto-num">3</div>
        <div><h3>擂鼓助威，决战蒙哥</h3><p>右下角「擂鼓」可让全军攻速提升 50%、敌军减速 26%，持续 6 秒，冷却 27 秒。第 8 波（约 <em>2 分 07 秒</em>）蒙哥大汗亲征，务必留好助威！</p></div>
      </div>
      <div class="howto-section-title">守军与克制</div>
      <div class="counter-list">${unitRows}</div>
      <div class="howto-section-title">敌军图鉴</div>
      <div class="counter-list">${enemyRows}</div>
      <div class="howto-note">
        <p><b>三分钟节奏：</b>第 1 波在 3.5 秒抵达；第 8 波约在 2 分 07 秒，蒙哥大汗率亲卫出阵。若拖到 3:00，残余敌军会进入“最后总攻”。</p>
        <p><b>守将口诀：</b>弩手清轻骑，火油烧冲车，投石砸集群，神臂射大汗，战鼓放中间，军饷别攒着。</p>
        <p><b>历史小笺：</b>1259 年，蒙哥汗亲征钓鱼城，王坚、张珏等守军凭山城天险坚守数月，蒙哥殁于城下，蒙古大军北撤。钓鱼城因此被誉为“上帝折鞭处”。</p>
      </div>`;
    this.els.howtoContent.scrollTop = 0;
  }

  private openHowto(returnTo: SheetReturn): void {
    this.sheetReturn = returnTo;
    if (returnTo.type === 'pause') this.hidePauseModal();
    if (returnTo.type === 'menu') this.els.screenMenu.classList.add('hidden');
    this.buildHowto();
    this.els.screenHowto.classList.remove('hidden');
    this.audio.playUi('open');
  }

  private openGallery(returnTo: SheetReturn): void {
    this.sheetReturn = returnTo;
    if (returnTo.type === 'menu') this.els.screenMenu.classList.add('hidden');
    if (returnTo.type === 'result') this.els.resultModal.classList.add('hidden');
    this.galleryTab = 'units';
    this.galleryModelIndex = 0;
    this.updateGalleryTabs();
    this.renderGallery();
    this.els.screenGallery.classList.remove('hidden');
    this.audio.playUi('open');
  }

  private updateGalleryTabs(): void {
    this.els.screenGallery.querySelectorAll<HTMLButtonElement>('.tab').forEach((btn) => {
      const active = btn.dataset.tab === this.galleryTab;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
    });
  }

  private closeSheet(): void {
    const from = this.sheetReturn;
    this.sheetReturn = null;
    this.els.screenHowto.classList.add('hidden');
    this.els.screenGallery.classList.add('hidden');
    this.disposeModelViewer();
    this.audio.playUi('close');
    if (!from) return;
    if (from.type === 'menu') {
      this.els.screenMenu.classList.remove('hidden');
    } else if (from.type === 'pause') {
      this.els.pauseModal.classList.remove('hidden');
    } else if (from.type === 'result') {
      this.els.resultModal.classList.remove('hidden');
    }
  }

  private shiftModel(delta: number): void {
    const models = this.assets.manifest.models;
    if (!models.length) return;
    this.galleryModelIndex = (this.galleryModelIndex + delta + models.length) % models.length;
    this.renderGallery();
    this.audio.playUi('click');
  }

  private disposeModelViewer(): void {
    this.modelLoadToken += 1;
    if (this.modelViewer) {
      try {
        this.modelViewer.dispose();
      } catch {
        /* ignore */
      }
      this.modelViewer = null;
    }
  }

  private renderGallery(): void {
    this.disposeModelViewer();
    let html = '';
    if (this.galleryTab === 'units') html = this.galleryCategoryHtml('units');
    else if (this.galleryTab === 'enemies') html = this.galleryCategoryHtml('enemies');
    else if (this.galleryTab === 'symbols') html = this.gallerySymbolsHtml();
    else html = this.galleryModelsHtml();
    this.els.galleryContent.innerHTML = html;
    this.els.galleryContent.scrollTop = 0;
    if (this.galleryTab === 'models') {
      this.centerActiveModelThumb();
      void this.mountCurrentModel();
    }
  }

  /** 3D 缩略图条保持选中模型滚入可见区，切到第 7–11 件时不至于“看不见当前项”。 */
  private centerActiveModelThumb(): void {
    const strip = this.els.galleryContent.querySelector<HTMLElement>('.model-thumbs');
    const active = strip?.querySelector<HTMLElement>('.model-thumb.active');
    if (!strip || !active) return;
    const target = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
    strip.scrollTo({ left: Math.max(0, target), behavior: 'smooth' });
  }

  private galleryCategoryHtml(category: 'units' | 'enemies'): string {
    const isUnits = category === 'units';
    const order = isUnits ? UNIT_ORDER : ENEMY_ORDER;
    const saved = isUnits ? this.assets.manifest.gallery.units : this.assets.manifest.gallery.enemies;
    const byKey = new Map<string, GalleryItem[]>();
    for (const item of saved) {
      const key = item.key.includes('_') ? item.key.split('_').pop()! : item.key;
      const list = byKey.get(key) ?? [];
      list.push(item);
      byKey.set(key, list);
    }
    const mainCards = order
      .map((key) => {
        const isBoss = key === 'boss';
        const variants = byKey.get(key) ?? [];
        const firstImg = variants.map((v) => this.assets.galleryFile(v.file)).find((img) => !!img);
        let src: string;
        if (firstImg) src = firstImg.src;
        else {
          const spriteKey = isUnits ? `unit_${key}` : `enemy_${key}`;
          src = this.avatarFor(spriteKey);
        }
        let name = '';
        let role = '';
        let desc = '';
        let stat = '';
        if (isUnits) {
          const def = UNITS[key as UnitType];
          name = def.name;
          role = def.role;
          desc = def.desc;
          stat = `军饷 ${def.cost} · 射程 ${def.levels[0].range} · 升级 ${def.upgradeCosts[0]} / ${def.upgradeCosts[1]}`;
        } else {
          const def = ENEMIES[key as EnemyType];
          name = def.name;
          role = def.role;
          desc = def.desc;
          stat = def.isBoss
            ? `生命 ${def.hp} · 破门即失守 · 克制：${def.counter}`
            : `生命 ${def.hp} · 速度 ${def.speed} · 破门 ${def.gateDamage} · 克制：${def.counter}`;
        }
        const variantNote = variants.length > 1 ? `<div class="gallery-stat">原画造型 ×${variants.length}</div>` : '';
        return `<article class="gallery-card ${isBoss ? 'wide' : ''}">
          <div class="gallery-art"><img src="${src}" alt="${esc(name)} Q 版造型" loading="lazy" /></div>
          <div class="gallery-body">
            <h3>${name}</h3>
            <span class="gallery-role">${role}</span>
            <p class="gallery-desc">${desc}</p>
            <div class="gallery-stat">${stat}</div>
            ${variantNote}
          </div>
        </article>`;
      })
      .join('');

    const variantsHtml: string[] = [];
    for (const key of order) {
      const variants = byKey.get(key) ?? [];
      for (const v of variants) {
        const img = this.assets.galleryFile(v.file);
        if (!img) continue;
        variantsHtml.push(`<article class="gallery-card">
          <div class="gallery-art"><img src="${img.src}" alt="${esc(v.name)} ${esc(v.variant)}" loading="lazy" /></div>
          <div class="gallery-body">
            <h3>${esc(v.name)}</h3>
            <span class="gallery-role">${esc(v.variant)}</span>
            <div class="gallery-stat">Q 版原画设定</div>
          </div>
        </article>`);
      }
    }
    const countText = isUnits ? '5 种守军 · 各 3 阶强化' : '7 种敌军 · 83 骑压境';
    const intro = isUnits
      ? '从巴渝少年到神臂弩大力士，五位守军各有绝活。升到二、三阶后，头顶会亮起星标。'
      : '“上帝之鞭”自山顶倾泻而下：轻骑、铁盾、弓骑、冲车、萨满、怯薛，直到蒙哥大汗亲临。';
    let out = `<p class="gallery-note">${intro} <span style="color:#ffd47b">${countText}</span></p><div class="gallery-grid">${mainCards}</div>`;
    if (variantsHtml.length) {
      out += `<div class="howto-section-title">原画造型变体 · ${variantsHtml.length} 张</div>
        <p class="gallery-note">同一角色的不同 Q 版造型探索，均由团队原画师为钓鱼城绘制。</p>
        <div class="gallery-grid">${variantsHtml.join('')}</div>`;
    }
    out += `<p class="gallery-foot">美术说明：角色立绘与造型变体为团队原画产出；若原画师尚未交付某一造型，游戏会自动用同一套 Q 版程序化角色补位，保证战斗与图鉴完整可玩。</p>`;
    return out;
  }

  private gallerySymbolsHtml(): string {
    const savedByKey = new Map(this.assets.manifest.emblems.map((e) => [e.key, e]));
    const cards = SYMBOL_CATALOG.map((base) => {
      const saved = savedByKey.get(base.key);
      const name = saved?.name || base.name;
      const symbol = saved?.symbol || base.symbol;
      const desc = saved?.desc || base.desc;
      const img = saved?.file ? this.assets.galleryFile(saved.file) : null;
      const art = img
        ? `<img src="${img.src}" alt="${esc(name)}象征徽章" loading="lazy" />`
        : `<span class="symbol-fallback" aria-hidden="true">${base.glyph}</span>`;
      const wide = base.key === 'city' || base.key === 'whip';
      const glyphTag = img ? '' : '<span class="symbol-pending">纹章绘制中 · 先用字印</span>';
      return `<article class="symbol-card ${wide ? 'wide' : ''}" data-symbol="${base.key}">
        <div class="symbol-art">${art}</div>
        <div class="symbol-body">
          <span class="symbol-glyph">${base.glyph}字印</span>
          <h3>${esc(name)}</h3>
          <span class="symbol-role">${esc(symbol)}</span>
          <p class="symbol-desc">${esc(desc)}</p>
          ${glyphTag}
        </div>
      </article>`;
    }).join('');
    return `<p class="gallery-note">七枚象征徽章，把“城、鞭、五守军”的战略含义收进金线纹章：前两枚是<strong style="color:#ffd47b">守土</strong>与<strong style="color:#ffd47b">压力</strong>的对峙，后五枚是守军五种精神——警觉、地利、生活、工艺、同心。</p>
      <div class="symbol-grid">${cards}</div>
      <p class="gallery-foot">原画师交付 EMBLEM 纹章后会自动替换为正式图；未交付时先用汉字印章兜底，不影响阅读。完整设定见 docs/GAME_STRATEGY.md。</p>`;
  }

  private galleryModelsHtml(): string {
    const models = this.assets.manifest.models;
    if (!models.length) {
      return `<div class="gallery-empty">${icon('cube')}<br /><b>3D 兵模正在打磨中</b><br />原画师与建模师正用 Blender / Sculta 制作带骨骼的 Q 版兵模；导出后会在这里旋转展示。现在仍可先欣赏守军与敌军的 Q 版原画。</div>`;
    }
    const idx = Math.max(0, Math.min(models.length - 1, this.galleryModelIndex));
    const m = models[idx];
    const preview = m.preview ? this.assets.galleryFile(m.preview) : null;
    const previewSrc = preview?.src ?? (m.preview ? assetUrl(m.preview) : '');
    const animZh: Record<string, string> = {
      Trot: '小跑',
      Walk: '行走',
      Idle: '待机',
      Hello: '招呼',
      Shoot: '射击',
      Throw: '投掷',
      Attack: '攻击',
      Charge: '冲撞',
      Beat: '击鼓',
      FlagWave: '挥旗',
      Wave: '挥舞',
      Swipe: '挥击',
      GateOpen: '开城',
    };
    const skeletal = m.credit === 'Blender' || m.key === 'maiya' || m.key === 'crossbowman';
    const animLabel = m.animation
      ? `${skeletal ? '骨骼动画' : '动作'}：${animZh[m.animation] ?? m.animation}`
      : '静态展示';
    const chips = [m.role, animLabel, m.credit ? `制作：${m.credit}` : null]
      .filter(Boolean)
      .map((c) => `<span class="model-chip">${esc(c as string)}</span>`)
      .join('');
    const thumbs = models
      .map((mm, i) => {
        const pv = mm.preview ? (this.assets.galleryFile(mm.preview)?.src ?? assetUrl(mm.preview)) : '';
        return `<button type="button" class="model-thumb ${i === idx ? 'active' : ''}" data-model-jump="${i}" title="${esc(mm.name)}" aria-label="查看 ${esc(mm.name)} 3D 模型" aria-pressed="${i === idx}">
          ${pv ? `<img src="${pv}" alt="" loading="lazy" />` : '<span class="thumb-ph">3D</span>'}
          <span>${esc(mm.name)}</span>
        </button>`;
      })
      .join('');
    return `<p class="gallery-note">3D 兵模由原画造型经 Blender / Sculta 加工、绑定并导出为 GLB，可拖动旋转查看；若带骨骼动画会自动播放。</p>
      <div class="model-view">
        <div class="model-stage" id="model-stage">
          <span class="model-badge">GLB · 3D 兵模</span>
          ${previewSrc ? `<img class="model-preview" src="${previewSrc}" alt="${esc(m.name)} 3D 预览" />` : ''}
          ${!previewSrc && m.path ? '<div class="model-error" style="background:transparent">正在加载 3D 兵模…</div>' : ''}
        </div>
      </div>
      <div class="model-nav">
        <button type="button" class="btn btn-ghost" data-model-prev aria-label="上一个 3D 兵模">‹ 上一件</button>
        <span class="model-count">${idx + 1} / ${models.length}</span>
        <button type="button" class="btn btn-ghost" data-model-next aria-label="下一个 3D 兵模">下一件 ›</button>
      </div>
      <div class="model-thumbs" role="group" aria-label="3D 兵模快速选择">${thumbs}</div>
      <div class="model-info-card">
        <h3>${esc(m.name)}</h3>
        <p>${esc(m.desc)}</p>
        <div class="model-chips">${chips}</div>
        <div id="model-anims" class="model-anims"></div>
      </div>`;
  }

  private async mountCurrentModel(): Promise<void> {
    const models = this.assets.manifest.models;
    const m: ModelItem | undefined = models[this.galleryModelIndex];
    if (!m) return;
    if (!m.path) return; // 仅有预览图时直接展示图片
    const stage = this.els.galleryContent.querySelector<HTMLElement>('#model-stage');
    if (!stage) return;
    const token = this.modelLoadToken;
    const loadingEl = stage.querySelector<HTMLElement>('.model-error');
    try {
      const mod = await import('./game/modelViewer');
      if (token !== this.modelLoadToken) return;
      const handle = await mod.createModelViewer(stage, m.path, m.animation);
      if (token !== this.modelLoadToken) {
        handle.dispose();
        return;
      }
      this.modelViewer = handle;
      loadingEl?.remove();
      stage.querySelector('.model-preview')?.remove();
      this.updateModelAnimButtons();
    } catch (err) {
      if (token !== this.modelLoadToken) return;
      if (!stage.querySelector('.model-preview')) {
        const el = document.createElement('div');
        el.className = 'model-error';
        el.textContent = '当前设备无法启用 3D 预览（WebGL 不可用），可稍后在支持 WebGL 的浏览器中查看。';
        stage.appendChild(el);
      } else {
        const note = document.createElement('div');
        note.className = 'model-badge';
        note.style.left = 'auto';
        note.style.right = '10px';
        note.textContent = '静态预览';
        stage.appendChild(note);
      }
    }
  }

  private animZh(name: string): string {
    const map: Record<string, string> = {
      Idle: '待机',
      Walk: '行走',
      Trot: '小跑',
      Hello: '招呼',
      Shoot: '射击',
      Throw: '投掷',
      Attack: '攻击',
      Charge: '冲撞',
      Beat: '击鼓',
      FlagWave: '挥旗',
      GateOpen: '开城',
      Wave: '挥舞',
      Swipe: '挥击',
      Reload: '装填',
      Hit: '受击',
    };
    return map[name] ?? name;
  }

  /** 把 GLB 中真实存在的动作列成按钮；点击即可精确回放对应的攻击/待机/移动动作。 */
  private updateModelAnimButtons(): void {
    const box = this.els.galleryContent.querySelector<HTMLElement>('#model-anims');
    if (!box) return;
    const viewer = this.modelViewer;
    if (!viewer) {
      box.innerHTML = '';
      return;
    }
    const names = viewer.getAnimations();
    if (!names.length) {
      box.innerHTML = '';
      return;
    }
    const active = viewer.getActiveAnimation();
    box.innerHTML = names
      .map((name) => {
        const on = name === active;
        return `<button type="button" class="anim-btn ${on ? 'active' : ''}" data-anim="${esc(name)}" aria-pressed="${on}" title="${esc(name)}">${esc(this.animZh(name))}<small>${esc(name)}</small></button>`;
      })
      .join('');
  }

  // ============================ 主循环 ============================

  private rafLoop(ts: number): void {
    const now = ts / 1000;
    let dt = this.lastRaf === 0 ? 0.016 : now - this.lastRaf;
    this.lastRaf = now;
    dt = Math.min(0.05, Math.max(0, dt));

    if (!this.debugHold) {
      if (this.mode === 'game') {
        if (!this.paused && !this.resultOpen) {
          if (this.engine.status === 'playing') {
            this.engine.update(dt);
            this.handleEngineEvents(this.engine.drainEvents());
          } else if (this.battleEnding) {
            // 结算延迟期间继续消费特效事件
            const ev = this.engine.drainEvents();
            if (ev.length) this.handleEngineEvents(ev);
          }
          this.updateHud();
        }
        const opts = this.getRenderOptions();
        this.renderer.render(this.engine, dt, opts, this.paused || this.resultOpen);
      } else {
        this.renderer.renderAmbient(dt);
      }
    }
    requestAnimationFrame((t) => this.rafLoop(t));
  }

  private getRenderOptions() {
    return {
      selectedCard: this.mode === 'game' && !this.paused && !this.battleEnding && !this.resultOpen ? this.selectedCard : null,
      selectedDefenderId: this.selectedDefenderId,
      hoverPad: this.hoverPad,
      dragging: !!this.drag?.moved,
    };
  }

  private renderNow(): void {
    this.renderer.render(this.engine, 0.016, this.getRenderOptions(), this.paused || this.resultOpen);
  }

  // ============================ 调试接口（仅 ?debug=1） ============================

  private installDebugApi(): void {
    let params: URLSearchParams;
    try {
      params = new URLSearchParams(window.location.search);
    } catch {
      return;
    }
    if (!params.has('debug')) return;
    // 调试测试不需要真实音频，避免自动化环境中的噪音
    this.audio.setMuted(true);
    const api = {
      app: this,
      engine: this.engine,
      assets: this.assets,
      pads: PADS,
      isReady: () => this.ready,
      state: () => this.debugState(),
      advance: (seconds: number) => this.debugAdvance(seconds),
      place: (type: UnitType, pad: number) => {
        const ok = this.tryPlace(type, pad);
        this.renderNow();
        this.hudCache.deckKey = '';
        this.updateHud();
        return ok;
      },
      upgrade: (id: number) => {
        this.selectedDefenderId = id;
        this.upgradeSelected();
        this.renderNow();
        return true;
      },
      warcry: () => {
        this.useWarcry();
        this.renderNow();
      },
      flushResult: () => this.flushResultNow(),
      autoplay: (maxSeconds = 230) => this.debugAutoplay(maxSeconds),
      forceFinish: () => this.debugForceResult(),
      tier3Demo: () => this.debugTier3Demo(),
    };
    (window as unknown as { __DIAOYU__: typeof api }).__DIAOYU__ = api;
  }

  private debugState() {
    const boss = this.engine.activeBoss;
    return {
      ready: this.ready,
      mode: this.mode,
      paused: this.paused,
      resultOpen: this.resultOpen,
      battleEnding: this.battleEnding,
      status: this.engine.status,
      defeatReason: this.engine.defeatReason,
      time: this.engine.time,
      coins: this.engine.coins,
      gateHp: this.engine.gateHp,
      kills: this.engine.stats.kills,
      leaked: this.engine.stats.leaked,
      deployed: this.engine.deployedCount,
      selectedCard: this.selectedCard,
      selectedDefenderId: this.selectedDefenderId,
      hoverPad: this.hoverPad,
      tutorialSeen: this.tutorialSeen,
      coachState: this.coachState,
      ...(this.bonusController?.debugState() ?? {}),
      bossHp: boss ? boss.hp : null,
      bossDist: boss ? boss.dist : null,
      bossEnraged: boss ? boss.enraged : null,
      scale: this.scale,
      manifest: {
        sprites: Object.keys(this.assets.manifest.sprites).length,
        portraits: Object.keys(this.assets.manifest.portraits).length,
        tierSprites: this.assets.tierSprites.size,
        bossPhases: this.assets.bossPhases.size,
        emblems: this.assets.manifest.emblems.length,
        loadedEmblems: this.assets.manifest.emblems.filter((e) => !!this.assets.galleryFile(e.file)).length,
        galleryUnits: this.assets.manifest.gallery.units.length,
        galleryEnemies: this.assets.manifest.gallery.enemies.length,
        models: this.assets.manifest.models.length,
        menuBg: !!(this.assets.bg('menu') ?? this.assets.bg('battle')),
        customMenuBg: !!this.assets.bg('menu'),
        customVictoryBg: !!this.assets.bg('victory'),
        customDefeatBg: !!this.assets.bg('defeat'),
      },
    };
  }

  private debugAdvance(seconds: number): void {
    this.debugHold = true;
    try {
      const dt = 1 / 60;
      let left = seconds;
      while (left > 1e-9 && this.engine.status === 'playing') {
        const step = Math.min(dt, left);
        this.engine.update(step);
        this.handleEngineEvents(this.engine.drainEvents());
        left -= step;
      }
      this.hudCache.deckKey = '';
      this.updateHud();
      this.renderNow();
    } finally {
      this.debugHold = false;
    }
  }

  private debugAutoplay(maxSeconds = 230): void {
    this.debugHold = true;
    try {
      const g = this.engine;
      if (g.status !== 'playing') return;
      const dt = 1 / 30;
      let t = 0;
      let lastWarcry = -999;
      while (t < maxSeconds && g.status === 'playing') {
        g.update(dt);
        let ev = g.drainEvents();
        for (const e of ev) {
          if (e.type === 'bossSpawn') this.els.root.classList.add('boss-active');
          if (e.type === 'waveClear') this.queueWaveClearToast(e);
        }
        this.renderer.handleEvents(ev);
        t += dt;

        const nextIdx = BOT_BUY_ORDER.find((i) => !g.getDefenderAtPad(BOT_PLAN[i].pad));
        if (nextIdx != null) {
          const item = BOT_PLAN[nextIdx];
          if (g.time > 0.8 && g.coins >= UNITS[item.type].cost) {
            g.placeUnit(item.pad, item.type);
            const placedEvents = g.drainEvents();
            this.renderer.handleEvents(placedEvents);
          }
        } else {
          for (const item of BOT_PLAN) {
            const d = g.getDefenderAtPad(item.pad);
            if (d && d.level < 1 + item.upgrades) {
              const cost = unitUpgradeCost(d.type, d.level);
              if (cost != null && g.coins >= cost) {
                g.upgradeUnit(d.id);
                const upEvents = g.drainEvents();
                this.renderer.handleEvents(upEvents);
                break;
              }
            }
          }
        }
        if (g.warcryReady && g.time - lastWarcry > 27.6) {
          const danger = g.enemies.some((e) => e.type === 'boss' && e.dist > 260) || g.enemies.length >= 8 || g.gateHp <= 15;
          if ((danger && g.time > 30) || g.time > 85) {
            if (g.useWarcry()) {
              lastWarcry = g.time;
              const es = g.drainEvents();
              this.renderer.handleEvents(es);
            }
          }
        }
        if (g.status !== 'playing') {
          this.handleEngineEvents(g.drainEvents());
        }
      }
      this.hudCache.deckKey = '';
      this.hudCache.coins = -1;
      this.updateHud();
      this.renderNow();
      if (g.status !== 'playing' && !this.resultScheduled) {
        if (g.status === 'victory') {
          this.scheduleResult({
            type: 'victory',
            result: 'victory',
            reason: '',
            time: g.time,
            gateHp: g.gateHp,
            stars: g.stars,
            stats: { ...g.stats, maxCombo: g.maxCombo },
          });
        } else {
          this.scheduleResult({
            type: 'defeat',
            result: 'defeat',
            reason: g.defeatReason,
            time: g.time,
            gateHp: g.gateHp,
            stars: 0,
            stats: { ...g.stats, maxCombo: g.maxCombo },
          });
        }
      }
    } finally {
      this.debugHold = false;
    }
  }

  /** 调试用：在空战场摆出五名三阶觉醒守军，便于截图验收与视觉走查。 */
  private debugTier3Demo(): boolean {
    const g = this.engine;
    if (this.mode !== 'game' || g.status !== 'playing' || this.paused || this.resultOpen) return false;
    const plan: [number, UnitType][] = [
      [0, 'crossbow'],
      [2, 'catapult'],
      [3, 'fire'],
      [4, 'drummer'],
      [6, 'heavy'],
    ];
    g.coins = 5000;
    for (const [pad, type] of plan) {
      const existing = g.getDefenderAtPad(pad);
      if (existing) g.sellUnit(existing.id);
      const res = g.placeUnit(pad, type);
      if (!res.ok || !res.defender) continue;
      g.upgradeUnit(res.defender.id);
      g.upgradeUnit(res.defender.id);
    }
    g.coins = 20;
    this.handleEngineEvents(g.drainEvents());
    this.selectedCard = null;
    this.selectedDefenderId = null;
    this.hoverPad = null;
    this.els.unitPanel.classList.add('hidden');
    this.els.deck.classList.remove('hidden');
    this.resetHudCache();
    this.updateHud();
    this.refreshDeck();
    this.renderNow();
    return g.defenders.length === 5 && g.defenders.every((d) => d.level === 3);
  }

  private debugForceResult(): void {
    const g = this.engine;
    if (g.status === 'playing') {
      this.debugAutoplay(230);
      return;
    }
    if (!this.pendingResult) {
      this.pendingResult = {
        type: g.status,
        result: g.status,
        reason: g.defeatReason,
        time: g.time,
        gateHp: g.gateHp,
        stars: g.stars,
        stats: { ...g.stats, maxCombo: g.maxCombo },
      };
    }
    this.clearResultTimer();
    this.showResult();
  }

  private flushResultNow(): void {
    if (this.resultScheduled && !this.resultOpen) {
      if (!this.pendingResult) {
        const g = this.engine;
        this.pendingResult = {
          type: g.status,
          result: g.status === 'victory' ? 'victory' : 'defeat',
          reason: g.defeatReason,
          time: g.time,
          gateHp: g.gateHp,
          stars: g.stars,
          stats: { ...g.stats, maxCombo: g.maxCombo },
        };
      }
      this.clearResultTimer();
      this.resultTimer = null;
      this.showResult();
    }
  }
}

// ============================ DOM 引用 ============================

function byId<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`缺少必要的界面元素 #${id}`);
  return el as T;
}

function getEls() {
  const gateFill = byId<HTMLDivElement>('gate-fill');
  const gateTrack = gateFill.parentElement as HTMLDivElement;
  return {
    viewport: byId<HTMLDivElement>('viewport'),
    stage: byId<HTMLElement>('stage'),
    root: byId<HTMLDivElement>('game-root'),
    canvas: byId<HTMLCanvasElement>('game-canvas'),
    hud: byId<HTMLElement>('hud'),
    gateIcon: byId<HTMLElement>('gate-icon'),
    gateHp: byId<HTMLElement>('gate-hp'),
    gateTrack,
    gateFill,
    coinIcon: byId<HTMLElement>('coin-icon'),
    coinCount: byId<HTMLElement>('coin-count'),
    pauseBtn: byId<HTMLButtonElement>('pause-btn'),
    timer: byId<HTMLDivElement>('timer'),
    wavePill: byId<HTMLDivElement>('wave-pill'),
    bossBar: byId<HTMLDivElement>('boss-bar'),
    bossTag: byId<HTMLSpanElement>('boss-tag'),
    bossName: byId<HTMLElement>('boss-name'),
    bossHpText: byId<HTMLSpanElement>('boss-hp-text'),
    bossHpPct: byId<HTMLSpanElement>('boss-hp-pct'),
    bossFill: byId<HTMLDivElement>('boss-fill'),
    waveBanner: byId<HTMLDivElement>('wave-banner'),
    waveKicker: byId<HTMLDivElement>('wave-kicker'),
    waveName: byId<HTMLDivElement>('wave-name'),
    waveSub: byId<HTMLDivElement>('wave-sub'),
    comboChip: byId<HTMLDivElement>('combo-chip'),
    comboIco: byId<HTMLSpanElement>('combo-ico'),
    comboCount: byId<HTMLElement>('combo-count'),
    warcryBtn: byId<HTMLButtonElement>('warcry-btn'),
    warcryIcon: byId<HTMLSpanElement>('warcry-icon'),
    warcryLabel: byId<HTMLSpanElement>('warcry-label'),
    warcryCd: byId<HTMLSpanElement>('warcry-cd'),
    coach: byId<HTMLDivElement>('coach'),
    coachText: byId<HTMLDivElement>('coach-text'),
    coachClose: byId<HTMLButtonElement>('coach-close'),
    deck: byId<HTMLDivElement>('deck'),
    unitPanel: byId<HTMLElement>('unit-panel'),
    toastLayer: byId<HTMLDivElement>('toast-layer'),
    dragGhost: byId<HTMLDivElement>('drag-ghost'),
    screenLoading: byId<HTMLElement>('screen-loading'),
    loadingFill: byId<HTMLDivElement>('loading-fill'),
    loadingText: byId<HTMLParagraphElement>('loading-text'),
    screenMenu: byId<HTMLElement>('screen-menu'),
    menuBg: byId<HTMLImageElement>('menu-bg'),
    menuSound: byId<HTMLButtonElement>('menu-sound'),
    btnStart: byId<HTMLButtonElement>('btn-start'),
    btnStartIcon: byId<HTMLSpanElement>('btn-start-icon'),
    btnGallery: byId<HTMLButtonElement>('btn-gallery'),
    btnGalleryIcon: byId<HTMLSpanElement>('btn-gallery-icon'),
    btnHowto: byId<HTMLButtonElement>('btn-howto'),
    btnHowtoIcon: byId<HTMLSpanElement>('btn-howto-icon'),
    menuRecord: byId<HTMLDivElement>('menu-record'),
    screenHowto: byId<HTMLElement>('screen-howto'),
    howtoClose: byId<HTMLButtonElement>('howto-close'),
    howtoContent: byId<HTMLDivElement>('howto-content'),
    screenGallery: byId<HTMLElement>('screen-gallery'),
    galleryClose: byId<HTMLButtonElement>('gallery-close'),
    galleryContent: byId<HTMLDivElement>('gallery-content'),
    pauseModal: byId<HTMLDivElement>('pause-modal'),
    pauseResume: byId<HTMLButtonElement>('pause-resume'),
    pauseHowto: byId<HTMLButtonElement>('pause-howto'),
    pauseSound: byId<HTMLButtonElement>('pause-sound'),
    pauseRestart: byId<HTMLButtonElement>('pause-restart'),
    pauseHome: byId<HTMLButtonElement>('pause-home'),
    resultModal: byId<HTMLDivElement>('result-modal'),
    resultCard: byId<HTMLDivElement>('result-card'),
    fadeLayer: byId<HTMLDivElement>('fade-layer'),
  };
}
