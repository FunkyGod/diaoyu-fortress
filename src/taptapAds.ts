/**
 * TapTap 开发者平台 H5 可选激励视频入口。
 * 仅在 TAPTAP_ADS=1 构建时由 app.ts 动态加载；其它平台构建通过 __TAPTAP_ADS__ 常量折叠完全剔除。
 * 官方接入要求：必须玩家主动点击；仅 onClose 的 isEnded === true 才发奖；
 * 加载/展示失败、取消或无 SDK 时平滑降级，不阻塞主线玩法。
 */
export const TAPTAP_AD_CONFIG = Object.freeze({
  appId: '1224030',
  spaceId: '1065042',
  orientation: 'portrait' as const,
  dailyRewardCoins: 100,
});

const DAILY_KEY = 'diaoyu_tap_ad_daily_v1';

type RewardedAdResult = {
  status: 'rewarded' | 'cancelled' | 'failed' | 'unavailable' | 'busy';
  code?: number;
  message?: string;
};

interface RewardedAdLike {
  load?: () => Promise<unknown>;
  show: () => Promise<unknown>;
  onLoad?: (cb: () => void) => void;
  onError?: (cb: (err: unknown) => void) => void;
  onClose?: (cb: (res: { isEnded?: boolean } | undefined) => void) => void;
  destroy?: () => void;
}

type Pending = {
  resolve: (ended: boolean) => void;
  reject: (err: unknown) => void;
};

export interface DailyBonusHost {
  menuBottom: HTMLElement;
  anchor: HTMLElement | null;
  iconCoin: string;
  toast: (text: string, kind: 'good' | 'warn' | 'info', duration?: number) => void;
  uiSound: (kind: 'click' | 'star') => void;
  unlockAudio: () => void;
}

export interface DailyBonusController {
  updateMenu(): void;
  consumePendingBonus(): number;
  debugState(): Record<string, unknown>;
}

let rewarded: RewardedAdLike | null = null;
let pending: Pending | null = null;
let showing = false;
let handlersBound = false;
let memoryClaimKey = '';

function todayKey(): string {
  const d = new Date();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

function dailyRewardClaimedToday(): boolean {
  const key = todayKey();
  if (memoryClaimKey === key) return true;
  try {
    return localStorage.getItem(DAILY_KEY) === key;
  } catch {
    return false;
  }
}

function markDailyRewardClaimed(): void {
  const key = todayKey();
  memoryClaimKey = key;
  try {
    localStorage.setItem(DAILY_KEY, key);
  } catch {
    /* 存储不可用时仍由内存标记兜底，避免本局重复领取 */
  }
}

function getTap(): { createRewardedVideoAd?: (opts: Record<string, unknown>) => RewardedAdLike } | undefined {
  return (window as unknown as { tap?: { createRewardedVideoAd?: (opts: Record<string, unknown>) => RewardedAdLike } }).tap;
}

function isRewardedAdSupported(): boolean {
  try {
    const tap = getTap();
    return !!tap && typeof tap.createRewardedVideoAd === 'function';
  } catch {
    return false;
  }
}

function adErrorCode(err: unknown): number {
  const e = (err ?? {}) as { errCode?: unknown; errno?: unknown; code?: unknown };
  const raw = e.errCode !== undefined ? e.errCode : e.errno !== undefined ? e.errno : e.code;
  const n = Number(raw);
  return Number.isFinite(n) ? n : -1;
}

function adErrorMessage(err: unknown): string {
  const e = (err ?? {}) as { errMsg?: unknown; message?: unknown };
  return String(e.errMsg ?? e.message ?? 'unknown');
}

function ensureRewardedAd(): RewardedAdLike | null {
  if (rewarded) return rewarded;
  const tap = getTap();
  if (!tap || typeof tap.createRewardedVideoAd !== 'function') return null;
  try {
    rewarded = tap.createRewardedVideoAd({
      adUnitId: TAPTAP_AD_CONFIG.spaceId,
      orientation: TAPTAP_AD_CONFIG.orientation,
    });
  } catch {
    rewarded = null;
    return null;
  }
  if (!rewarded) return null;
  if (!handlersBound) {
    handlersBound = true;
    try {
      rewarded.onClose?.((res) => {
        const current = pending;
        pending = null;
        if (current) current.resolve(Boolean(res && res.isEnded === true));
      });
      rewarded.onError?.((err) => {
        const current = pending;
        pending = null;
        if (current) current.reject(err);
      });
    } catch {
      /* 回调注册失败时按加载失败降级 */
    }
  }
  return rewarded;
}

async function showRewardedAd(): Promise<RewardedAdResult> {
  if (showing) return { status: 'busy' };
  if (!isRewardedAdSupported()) return { status: 'unavailable' };
  showing = true;
  let timer: number | null = null;
  try {
    const ad = ensureRewardedAd();
    if (!ad) return { status: 'unavailable' };
    try {
      if (typeof ad.load === 'function') await ad.load();
    } catch (err) {
      return { status: 'failed', code: adErrorCode(err), message: adErrorMessage(err) };
    }
    const ended = await new Promise<boolean>((resolve, reject) => {
      pending = { resolve, reject };
      timer = window.setTimeout(() => {
        if (pending && pending.resolve === resolve) {
          pending = null;
          resolve(false);
        }
      }, 180_000);
      Promise.resolve()
        .then(() => ad.show())
        .catch((err) => {
          if (pending && pending.reject === reject) {
            pending = null;
            reject(err);
          }
        });
    });
    return ended ? { status: 'rewarded' } : { status: 'cancelled' };
  } catch (err) {
    return { status: 'failed', code: adErrorCode(err), message: adErrorMessage(err) };
  } finally {
    if (timer != null) window.clearTimeout(timer);
    pending = null;
    showing = false;
  }
}

export function installDailyBonusEntry(host: DailyBonusHost): DailyBonusController {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.id = 'btn-daily-ad';
  btn.className = 'btn btn-ghost ad-daily-btn';
  host.menuBottom.insertBefore(btn, host.anchor);
  let busy = false;
  let pendingBonus = 0;

  const updateMenu = (): void => {
    const claimed = dailyRewardClaimedToday();
    btn.disabled = busy || claimed;
    btn.innerHTML = claimed
      ? `${host.iconCoin}<span>今日额外军饷已领取 · 明日再来</span>`
      : `${host.iconCoin}<span>看视频领每日军饷 +${TAPTAP_AD_CONFIG.dailyRewardCoins}</span><span class="ad-tag">自愿</span>`;
    btn.setAttribute(
      'aria-label',
      claimed ? '今日激励视频奖励已领取' : `自愿观看激励视频领取每日额外军饷 ${TAPTAP_AD_CONFIG.dailyRewardCoins}`,
    );
  };

  const onClick = async (): Promise<void> => {
    if (busy) return;
    host.unlockAudio();
    host.uiSound('click');
    if (dailyRewardClaimedToday()) {
      host.toast('今日额外军饷已领取，明天再来', 'info', 1600);
      updateMenu();
      return;
    }
    if (!isRewardedAdSupported()) {
      host.toast('当前环境暂不支持激励视频，守城照常进行', 'info', 1900);
      return;
    }
    busy = true;
    updateMenu();
    try {
      const res = await showRewardedAd();
      if (res.status === 'rewarded') {
        markDailyRewardClaimed();
        pendingBonus = TAPTAP_AD_CONFIG.dailyRewardCoins;
        host.uiSound('star');
        host.toast(`已看完激励视频，下一局开局军饷 +${pendingBonus}`, 'good', 2200);
      } else if (res.status === 'cancelled') {
        host.toast('视频未看完，本次不发放奖励，守城照常进行', 'info', 1900);
      } else {
        host.toast('激励视频暂时不可用，不影响守城', 'info', 1900);
      }
    } catch {
      host.toast('激励视频暂时不可用，不影响守城', 'info', 1900);
    } finally {
      busy = false;
      updateMenu();
    }
  };

  btn.addEventListener('click', () => void onClick());
  updateMenu();

  return {
    updateMenu,
    consumePendingBonus() {
      const bonus = pendingBonus;
      pendingBonus = 0;
      return bonus;
    },
    debugState() {
      return {
        adPendingBonus: pendingBonus,
        adButton: true,
        adBusy: busy,
        adSdk: isRewardedAdSupported(),
        adClaimedToday: dailyRewardClaimedToday(),
      };
    },
  };
}
