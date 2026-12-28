import {
  ENEMIES,
  GAME_DURATION,
  GATE,
  MAX_DEPLOYED,
  MAX_OVERTIME,
  PADS,
  SELL_REFUND,
  SPAWN_EVENTS,
  START_COINS,
  START_GATE_HP,
  TOTAL_ENEMIES,
  UNITS,
  WARCRY_ATTACK_SPEED,
  WARCRY_COOLDOWN,
  WARCRY_DURATION,
  WARCRY_ENEMY_SLOW,
  WAVES,
  buildSpawnEvents,
  sellValue,
  unitInvested,
  unitStats,
  unitUpgradeCost,
} from './config';
import { GAME_PATH } from './path';
import type {
  DamageKind,
  Defender,
  Enemy,
  EnemyType,
  GameEvent,
  GameStats,
  GameStatus,
  Projectile,
  UnitType,
  WaveDef,
} from './types';

interface WaveRuntime {
  started: boolean;
  cleared: boolean;
  spawned: number;
  alive: number;
  total: number;
  bonusGiven: boolean;
}

export interface ActionResult {
  ok: boolean;
  reason?: string;
  defender?: Defender;
  value?: number;
}

interface PendingArrowShot {
  enemyId: number;
  targetId: number;
  landAt: number;
  stun: number;
}

export interface EngineOptions {
  waves?: WaveDef[];
  path?: typeof GAME_PATH;
  seed?: number;
  startCoins?: number;
}

const FIXED_STEP = 1 / 60;

/**
 * 纯逻辑的塔防引擎：不依赖 DOM、Canvas 或计时器，可在 Node 中完整推演一局。
 * 所有时间单位均为秒，坐标与 390×844 的逻辑画布一致。
 */
export class GameEngine {
  readonly waves: WaveDef[];
  readonly spawnEvents: { t: number; type: EnemyType; wave: number }[];
  readonly totalEnemies: number;
  readonly path: typeof GAME_PATH;

  status: GameStatus = 'idle';
  time = 0;
  coins = START_COINS;
  gateHp = START_GATE_HP;
  finalPush = false;
  defeatReason: '' | 'gate' | 'time' | 'overtime' = '';
  bossDefeated = false;
  bossSpawnTime: number | null = null;

  defenders: Defender[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  stats: GameStats = emptyStats();

  warcryUntil = -1;
  warcryReadyAt = 0;

  combo = 0;
  maxCombo = 0;
  lastKillAt = -999;

  private _events: GameEvent[] = [];
  private waveState: WaveRuntime[] = [];
  private nextSpawnIndex = 0;
  private pendingShots: PendingArrowShot[] = [];
  private nextId = 1;
  private startCoins: number;
  private rngState: number;

  constructor(options: EngineOptions = {}) {
    this.waves = (options.waves ?? WAVES).map((w) => ({ ...w, groups: w.groups.map((g) => ({ ...g })) }));
    this.spawnEvents = options.waves ? buildSpawnEventsFor(this.waves) : SPAWN_EVENTS;
    this.totalEnemies = this.spawnEvents.length;
    this.path = options.path ?? GAME_PATH;
    this.startCoins = options.startCoins ?? START_COINS;
    this.rngState = options.seed ?? 20251259;
    this.reset();
  }

  reset(): void {
    this.status = 'idle';
    this.time = 0;
    this.coins = this.startCoins;
    this.gateHp = START_GATE_HP;
    this.finalPush = false;
    this.defeatReason = '';
    this.bossDefeated = false;
    this.bossSpawnTime = null;
    this.defenders = [];
    this.enemies = [];
    this.projectiles = [];
    this.stats = emptyStats();
    this.warcryUntil = -1;
    this.warcryReadyAt = 0;
    this.combo = 0;
    this.maxCombo = 0;
    this.lastKillAt = -999;
    this._events = [];
    this.nextSpawnIndex = 0;
    this.pendingShots = [];
    this.nextId = 1;
    this.waveState = this.waves.map((w) => ({
      started: false,
      cleared: false,
      spawned: 0,
      alive: 0,
      total: w.groups.reduce((sum, g) => sum + g.count, 0),
      bonusGiven: false,
    }));
    this.rngState = 20251259;
  }

  start(): void {
    this.reset();
    this.status = 'playing';
    this._events.push({ type: 'battleStart' });
  }

  drainEvents(): GameEvent[] {
    const out = this._events;
    this._events = [];
    return out;
  }

  private emit(type: string, data: Record<string, any> = {}): void {
    this._events.push({ type, ...data });
  }

  private random(): number {
    // 仅用于极小的视觉扰动（如多支弩箭的偏移），保持可复现。
    this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
    return this.rngState / 0xffffffff;
  }

  get deployedCount(): number {
    return this.defenders.length;
  }

  get currentWaveIndex(): number {
    let idx = 0;
    for (let i = 0; i < this.waveState.length; i++) {
      if (this.waveState[i].started) idx = i;
    }
    return idx;
  }

  get wavesCleared(): number {
    return this.waveState.filter((w) => w.cleared).length;
  }

  get allWavesCleared(): boolean {
    return this.waveState.every((w) => w.cleared);
  }

  get enemiesRemaining(): number {
    return this.totalEnemies - this.stats.kills - this.stats.leaked;
  }

  get warcryActive(): boolean {
    return this.time < this.warcryUntil;
  }

  get warcryCooldownRemaining(): number {
    return Math.max(0, this.warcryReadyAt - this.time);
  }

  get warcryReady(): boolean {
    return this.status === 'playing' && !this.warcryActive && this.time >= this.warcryReadyAt;
  }

  get activeBoss(): Enemy | null {
    return this.enemies.find((e) => ENEMIES[e.type].isBoss && !e.dead) ?? null;
  }

  get liveCombo(): number {
    return this.time - this.lastKillAt <= 2.6 ? this.combo : 0;
  }

  get elapsed(): number {
    return this.time;
  }

  get remainingTime(): number {
    return Math.max(0, GAME_DURATION - this.time);
  }

  get stars(): number {
    if (this.status !== 'victory') return 0;
    if (this.gateHp >= 16) return 3;
    if (this.gateHp >= 8) return 2;
    return 1;
  }

  getDefenderAtPad(padIndex: number): Defender | undefined {
    return this.defenders.find((d) => d.padIndex === padIndex);
  }

  placeUnit(padIndex: number, type: UnitType): ActionResult {
    if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
    if (!Number.isInteger(padIndex) || padIndex < 0 || padIndex >= PADS.length) return { ok: false, reason: 'bad_pad' };
    if (this.getDefenderAtPad(padIndex)) return { ok: false, reason: 'occupied' };
    if (this.defenders.length >= MAX_DEPLOYED) return { ok: false, reason: 'full' };
    const def = UNITS[type];
    if (!def) return { ok: false, reason: 'bad_type' };
    if (this.coins < def.cost) return { ok: false, reason: 'poor' };
    this.coins -= def.cost;
    this.stats.coinsSpent += def.cost;
    this.stats.unitsDeployed += 1;
    const pad = PADS[padIndex];
    const stats = def.levels[0];
    const defender: Defender = {
      id: this.nextId++,
      type,
      padIndex,
      x: pad.x,
      y: pad.y,
      level: 1,
      cooldown: 0.18,
      stunUntil: -1,
      invested: def.cost,
      kills: 0,
      angle: Math.PI / 2,
      lastShotAt: -10,
      flashUntil: 0,
      bornAt: this.time,
      currentHaste: 0,
      currentRange: stats.range,
    };
    this.defenders.push(defender);
    this.emit('deploy', { x: pad.x, y: pad.y, unitType: type, padIndex });
    return { ok: true, defender };
  }

  upgradeUnit(defenderId: number): ActionResult {
    if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const d = this.defenders.find((x) => x.id === defenderId);
    if (!d) return { ok: false, reason: 'not_found' };
    const cost = unitUpgradeCost(d.type, d.level);
    if (cost == null) return { ok: false, reason: 'max_level' };
    if (this.coins < cost) return { ok: false, reason: 'poor' };
    this.coins -= cost;
    this.stats.coinsSpent += cost;
    this.stats.upgrades += 1;
    d.level += 1;
    d.invested += cost;
    d.cooldown = Math.min(d.cooldown, 0.25);
    d.flashUntil = this.time + 0.5;
    d.currentRange = unitStats(d.type, d.level).range;
    this.emit('upgrade', { x: d.x, y: d.y, unitType: d.type, level: d.level, cost });
    return { ok: true, defender: d, value: cost };
  }

  sellUnit(defenderId: number): ActionResult {
    if (this.status !== 'playing') return { ok: false, reason: 'not_playing' };
    const idx = this.defenders.findIndex((x) => x.id === defenderId);
    if (idx < 0) return { ok: false, reason: 'not_found' };
    const d = this.defenders[idx];
    const refund = sellValue(d.type, d.level);
    this.defenders.splice(idx, 1);
    this.coins += refund;
    this.stats.coinsRefunded += refund;
    this.emit('sell', { x: d.x, y: d.y, unitType: d.type, refund });
    return { ok: true, defender: d, value: refund };
  }

  useWarcry(): boolean {
    if (this.status !== 'playing') return false;
    if (this.warcryActive || this.time < this.warcryReadyAt) return false;
    this.warcryUntil = this.time + WARCRY_DURATION;
    this.warcryReadyAt = this.time + WARCRY_COOLDOWN;
    this.stats.warcryUses += 1;
    this.emit('warcry', { x: GATE.x, y: GATE.y - 40, duration: WARCRY_DURATION });
    return true;
  }

  update(dt: number): void {
    if (this.status !== 'playing') return;
    let remaining = Math.min(Math.max(dt, 0), 0.25);
    // 固定步长推进：游戏逻辑与帧率、测试设备性能解耦。
    while (remaining > 1e-9 && this.status === 'playing') {
      const step = Math.min(FIXED_STEP, remaining);
      this.stepSim(step);
      remaining -= step;
    }
  }

  private stepSim(dt: number): void {
    this.time += dt;

    // 1. 波次开始与敌军入场
    for (let i = 0; i < this.waves.length; i++) {
      const wave = this.waves[i];
      const rt = this.waveState[i];
      if (!rt.started && this.time >= wave.start) {
        rt.started = true;
        this.emit('waveStart', {
          index: wave.index,
          name: wave.name,
          subtitle: wave.subtitle,
          boss: !!wave.boss,
          total: rt.total,
        });
      }
    }
    while (this.nextSpawnIndex < this.spawnEvents.length && this.time >= this.spawnEvents[this.nextSpawnIndex].t) {
      const ev = this.spawnEvents[this.nextSpawnIndex++];
      this.spawnEnemy(ev.type, ev.wave);
    }

    // 2. 先结算此前已在飞行的冷箭（命中后才击晕），再让守军开火
    this.updatePendingShots();
    this.updateDefenders(dt);

    // 3. 飞行物、伤害结算
    this.updateProjectiles(dt);

    // 4. 敌军状态、移动、技能与灼烧
    this.updateEnemies(dt);

    // 5. 清理阵亡单位
    if (this.enemies.some((e) => e.dead)) {
      this.enemies = this.enemies.filter((e) => !e.dead);
    }
    if (this.projectiles.length) {
      this.projectiles = this.projectiles.filter((p) => !p.hit && p.t < p.duration + 0.2);
    }

    if (this.status !== 'playing') return;

    // 6. 波次清场奖励
    for (let i = 0; i < this.waves.length; i++) {
      const rt = this.waveState[i];
      if (rt.started && !rt.cleared && rt.spawned >= rt.total && rt.total > 0 && rt.alive <= 0) {
        rt.cleared = true;
        const bonus = this.waves[i].bonus;
        if (!rt.bonusGiven) {
          rt.bonusGiven = true;
          this.coins += bonus;
          this.stats.coinsEarned += bonus;
          this.emit('waveClear', { index: this.waves[i].index, bonus, name: this.waves[i].name });
        }
      }
    }

    // 7. 三分钟总攻与胜负判定
    if (this.time >= GAME_DURATION && !this.finalPush) {
      this.finalPush = true;
      this.emit('finalPush', {});
    }
    if (this.finalPush && this.time >= GAME_DURATION + MAX_OVERTIME) {
      this.endBattle('defeat', 'overtime');
      return;
    }
    if (this.allWavesCleared && this.enemies.length === 0 && this.nextSpawnIndex >= this.spawnEvents.length) {
      if (this.bossDefeated || !this.waves.some((w) => w.boss)) {
        this.endBattle('victory');
      }
    }
  }

  private spawnEnemy(type: EnemyType, waveIndex: number): void {
    const def = ENEMIES[type];
    const pos = this.path.sample(0);
    const enemy: Enemy = {
      id: this.nextId++,
      type,
      wave: waveIndex,
      dist: 0,
      x: pos.x,
      y: pos.y,
      angle: pos.angle,
      hp: def.hp,
      maxHp: def.hp,
      radius: def.radius,
      scale: def.scale,
      armor: def.armor,
      speed: def.speed,
      baseSpeed: def.speed,
      gateDamage: def.gateDamage,
      reward: def.reward,
      dead: false,
      reachedGate: false,
      spawnAt: this.time,
      hitFlashUntil: 0,
      slowUntil: -1,
      slowFactor: 1,
      speedUntil: -1,
      speedFactor: 1,
      stunUntil: -1,
      burnUntil: -1,
      burnDps: 0,
      burnAcc: 0,
      burnSource: 0,
      shootCooldown: def.shootInterval ? def.shootInterval * 0.45 : 0,
      abilityCooldown: def.auraInterval ?? 0,
      enraged: false,
      healAcc: 0,
      burnFloat: 0,
      lastDamageBy: 0,
      lastDamageType: 'physical',
    };
    this.enemies.push(enemy);
    if (this.waveState[waveIndex]) {
      this.waveState[waveIndex].spawned += 1;
      this.waveState[waveIndex].alive += 1;
    }
    this.emit('spawn', { enemyId: enemy.id, enemyType: type, x: enemy.x, y: enemy.y, boss: !!def.isBoss, wave: waveIndex });
    if (def.isBoss) {
      this.bossSpawnTime = this.time;
      this.emit('bossSpawn', { enemyId: enemy.id, name: def.name, x: enemy.x, y: enemy.y });
    }
  }

  private updateDefenders(dt: number): void {
    // 光环取最高值、不叠加；被眩晕的战鼓手无法提供光环。
    for (const d of this.defenders) {
      let bestHaste = 0;
      let bestRangeBonus = 0;
      for (const other of this.defenders) {
        if (other.type !== 'drummer') continue;
        if (this.time < other.stunUntil) continue;
        const aura = unitStats('drummer', other.level);
        if (Math.hypot(other.x - d.x, other.y - d.y) > aura.range) continue;
        if ((aura.auraHaste ?? 0) > bestHaste) {
          bestHaste = aura.auraHaste ?? 0;
          bestRangeBonus = aura.auraRangeBonus ?? 0;
        }
      }
      const stats = unitStats(d.type, d.level);
      d.currentHaste = d.type === 'drummer' ? 0 : bestHaste;
      d.currentRange = stats.range * (1 + (d.type === 'drummer' ? 0 : bestRangeBonus));

      if (this.time < d.stunUntil) continue;
      d.cooldown -= dt;
      if (d.cooldown > 0) continue;
      if (d.type === 'drummer') {
        d.cooldown = 0.25;
        continue;
      }
      if (this.time - d.bornAt < 0.12) continue;

      const warcry = this.warcryActive ? WARCRY_ATTACK_SPEED : 1;
      const effectiveInterval = stats.interval / ((1 + d.currentHaste) * warcry);
      if (this.tryFire(d)) {
        d.cooldown = effectiveInterval;
        d.lastShotAt = this.time;
      } else {
        // 没有目标时每 0.1 秒检查一次，避免空转。
        d.cooldown = 0.08;
      }
    }
  }

  private tryFire(d: Defender): boolean {
    const def = UNITS[d.type];
    const stats = unitStats(d.type, d.level);
    // 允许额外 4 像素的“擦边”容错，手机上更跟手。
    const range = d.currentRange + 4;
    const candidates = this.enemies.filter((e) => !e.dead && Math.hypot(e.x - d.x, e.y - d.y) <= range + e.radius * 0.4);
    if (candidates.length === 0) return false;

    const selectTarget = (pool: Enemy[], mode: UnitType): Enemy => {
      if (mode === 'heavy') {
        let best = pool[0];
        let bestScore = -Infinity;
        for (const e of pool) {
          const score = (ENEMIES[e.type].isBoss ? 1e7 : 0) + (e.armor >= 0.3 ? 1e5 : 0) + e.dist;
          if (score > bestScore) {
            bestScore = score;
            best = e;
          }
        }
        return best;
      }
      if (mode === 'catapult' || mode === 'fire') {
        const splash = stats.splash ?? 20;
        let best = pool[0];
        let bestScore = -Infinity;
        for (const e of pool) {
          let cluster = 0;
          for (const o of this.enemies) {
            if (o.dead) continue;
            if (Math.hypot(o.x - e.x, o.y - e.y) <= splash + 4) cluster += 1;
          }
          let priority = 0;
          if (mode === 'fire') {
            if (e.type === 'ram') priority += 55;
            if (e.type === 'shaman') priority += 20;
            if (e.type === 'archer') priority += 10;
          } else {
            if (e.type === 'shaman') priority += 45;
            if (e.type === 'ram') priority += 20;
          }
          const score = cluster * 100 + priority + e.dist * 0.02;
          if (score > bestScore) {
            bestScore = score;
            best = e;
          }
        }
        return best;
      }
      // 连弩手：优先攻击走得最靠前的敌人。
      let best = pool[0];
      for (const e of pool) if (e.dist > best.dist) best = e;
      return best;
    };

    if (d.type === 'crossbow') {
      const shots = stats.shots ?? 1;
      const first = selectTarget(candidates, 'crossbow');
      d.angle = Math.atan2(first.y - d.y, first.x - d.x);
      this.fireBolt(d, first, stats.damage);
      if (shots > 1) {
        // 三阶连弩：优先分射不同目标；只剩一个目标时两支弩箭齐发。
        const others = candidates.filter((e) => e.id !== first.id);
        const second = others.length ? selectTarget(others, 'crossbow') : first;
        this.fireBolt(d, second, stats.damage, 7);
      }
      return true;
    }

    const target = selectTarget(candidates, d.type);
    d.angle = Math.atan2(target.y - d.y, target.x - d.x);

    if (d.type === 'heavy') {
      const m = this.muzzlePoint(d, 13, 32);
      this.projectiles.push({
        id: this.nextId++,
        kind: 'heavy',
        x: m.x,
        y: m.y,
        sx: m.x,
        sy: m.y,
        tx: target.x,
        ty: target.y - target.radius * 0.6,
        targetId: target.id,
        t: 0,
        duration: 2.5,
        speed: 760,
        damage: stats.damage,
        splash: 0,
        sourceType: 'heavy',
        sourceId: d.id,
        level: d.level,
        stun: 0,
        pierce: !!stats.pierce,
        bossBonus: stats.bossBonus ?? 1,
        sourceX: m.x,
        sourceY: m.y,
        hit: false,
      });
      this.emit('shot', { kind: 'heavy', x: m.x, y: m.y, targetId: target.id, unitType: d.type });
      return true;
    }

    if (d.type === 'fire') {
      const m = this.muzzlePoint(d, 8, 28);
      this.projectiles.push({
        id: this.nextId++,
        kind: 'firepot',
        x: m.x,
        y: m.y,
        sx: m.x,
        sy: m.y,
        tx: target.x,
        ty: target.y,
        targetId: target.id,
        t: 0,
        duration: 0.62,
        speed: 0,
        damage: stats.damage,
        splash: stats.splash ?? 36,
        sourceType: 'fire',
        sourceId: d.id,
        level: d.level,
        stun: 0,
        pierce: false,
        bossBonus: 1,
        sourceX: m.x,
        sourceY: m.y,
        hit: false,
      });
      this.emit('shot', { kind: 'firepot', x: m.x, y: m.y, targetId: target.id, unitType: d.type });
      return true;
    }

    if (d.type === 'catapult') {
      const m = this.muzzlePoint(d, 5, 32);
      this.projectiles.push({
        id: this.nextId++,
        kind: 'stone',
        x: m.x,
        y: m.y,
        sx: m.x,
        sy: m.y,
        tx: target.x,
        ty: target.y,
        targetId: target.id,
        t: 0,
        duration: 0.74,
        speed: 0,
        damage: stats.damage,
        splash: stats.splash ?? 44,
        sourceType: 'catapult',
        sourceId: d.id,
        level: d.level,
        stun: stats.stun ?? 0,
        pierce: false,
        bossBonus: 1,
        sourceX: m.x,
        sourceY: m.y,
        hit: false,
      });
      this.emit('shot', { kind: 'stone', x: m.x, y: m.y, targetId: target.id, unitType: d.type });
      return true;
    }
    return false;
  }

  /** 计算守军出手点（沿朝向前伸、按兵种抬高到武器附近），让弹道起点与角色动作对齐。 */
  private muzzlePoint(d: Defender, forward: number, up: number, perpendicular = 0): { x: number; y: number } {
    const c = Math.cos(d.angle);
    const s = Math.sin(d.angle);
    return {
      x: d.x + c * forward - s * perpendicular,
      y: d.y - up + Math.max(-6, Math.min(6, s * forward * 0.35)) + c * perpendicular * 0.35,
    };
  }

  /** 估算已在飞行、且锁定该敌人的弩矢/重弩矢伤害。 */
  private incomingBoltDamage(enemy: Enemy): number {
    let total = 0;
    for (const p of this.projectiles) {
      if (p.hit || p.targetId !== enemy.id) continue;
      if (p.kind === 'bolt') total += p.damage * Math.max(0.2, 1 - enemy.armor);
      else if (p.kind === 'heavy') total += p.damage * (1 - enemy.armor * 0.3);
    }
    return total;
  }

  private fireBolt(d: Defender, target: Enemy, damage: number, offset = 0): void {
    const m = this.muzzlePoint(d, 8, 30, offset * 0.65);
    this.projectiles.push({
      id: this.nextId++,
      kind: 'bolt',
      x: m.x,
      y: m.y,
      sx: m.x,
      sy: m.y,
      tx: target.x,
      ty: target.y - target.radius * 0.6,
      targetId: target.id,
      t: 0,
      duration: 2.5,
      speed: 540,
      damage,
      splash: 0,
      sourceType: 'crossbow',
      sourceId: d.id,
      level: d.level,
      stun: 0,
      pierce: false,
      bossBonus: 1,
      sourceX: m.x,
      sourceY: m.y,
      hit: false,
    });
    this.emit('shot', { kind: 'bolt', x: m.x, y: m.y, targetId: target.id, unitType: d.type, offset });
  }

  private updateProjectiles(dt: number): void {
    for (const p of this.projectiles) {
      if (p.hit) continue;
      if (p.kind === 'stone' || p.kind === 'firepot') {
        p.t += dt;
        const k = Math.min(1, p.t / p.duration);
        p.x = p.sx + (p.tx - p.sx) * k;
        // 抛物线视觉高度不参与命中判定；落点以 tx,ty 为准。
        p.y = p.sy + (p.ty - p.sy) * k;
        if (k >= 1) {
          p.hit = true;
          this.landProjectile(p);
        }
        continue;
      }

      // 弩矢/重弩矢追踪目标；若目标已被其它攻击击杀，则就近改锁相邻敌人，避免伤害凭空消失。
      let target = p.targetId ? this.enemyById(p.targetId) : null;
      if (!target || target.dead) {
        let nearest: Enemy | null = null;
        let bestDist = 108;
        for (const e of this.enemies) {
          if (e.dead) continue;
          const dd = Math.hypot(e.x - p.x, e.y - p.y);
          if (dd < bestDist) {
            bestDist = dd;
            nearest = e;
          }
        }
        if (!nearest) {
          p.hit = true;
          continue;
        }
        target = nearest;
      }
      p.targetId = target.id;
      p.tx = target.x;
      p.ty = target.y - target.radius * 0.55;
      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const move = p.speed * dt;
      p.t += dt;
      if (dist <= move + 5) {
        p.x = p.tx;
        p.y = p.ty;
        p.hit = true;
        if (p.kind === 'heavy') this.impactHeavy(p, target);
        else this.impactBolt(p, target);
      } else {
        p.x += (dx / dist) * move;
        p.y += (dy / dist) * move;
      }
      if (p.t > p.duration) p.hit = true;
    }
  }

  private enemyById(id: number): Enemy | undefined {
    return this.enemies.find((e) => e.id === id && !e.dead);
  }

  private impactBolt(p: Projectile, target: Enemy): void {
    const amount = this.dealDamage(target, p.damage, 'physical', p.sourceId);
    this.emit('impact', { kind: 'bolt', x: p.tx, y: p.ty, amount, radius: 0 });
  }

  private impactHeavy(p: Projectile, target: Enemy): void {
    const amount = this.dealDamage(target, p.damage, 'pierce', p.sourceId, {
      bossBonus: p.bossBonus,
      armorPierce: 0.7,
    });
    this.emit('impact', { kind: 'heavy', x: p.tx, y: p.ty, amount, radius: 10 });
    if (p.pierce) {
      let second: Enemy | null = null;
      let bestDist = 74;
      for (const e of this.enemies) {
        if (e.dead || e.id === target.id) continue;
        const d = Math.hypot(e.x - target.x, e.y - target.y);
        if (d < bestDist) {
          bestDist = d;
          second = e;
        }
      }
      if (second) {
        const splashAmount = this.dealDamage(second, p.damage * 0.6, 'pierce', p.sourceId, {
          bossBonus: p.bossBonus,
          armorPierce: 0.7,
        });
        this.emit('impact', { kind: 'heavy', x: second.x, y: second.y - 20, amount: splashAmount, radius: 6 });
      }
    }
  }

  private landProjectile(p: Projectile): void {
    if (p.kind === 'stone') {
      let hits = 0;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.tx, e.y - p.ty) > p.splash + e.radius * 0.35) continue;
        this.dealDamage(e, p.damage, 'siege', p.sourceId);
        hits += 1;
        if (!e.dead && p.stun > 0 && !ENEMIES[e.type].isBoss) {
          e.stunUntil = Math.max(e.stunUntil, this.time + p.stun);
          this.emit('stun', {
            enemyId: e.id,
            defenderId: 0,
            x: e.x,
            y: e.y - 20,
            duration: p.stun,
            byDefenderId: p.sourceId,
          });
        }
      }
      this.emit('impact', {
        kind: 'stone',
        x: p.tx,
        y: p.ty,
        amount: p.damage,
        radius: p.splash,
        hits,
        stun: p.stun,
      });
    } else if (p.kind === 'firepot') {
      let hits = 0;
      for (const e of this.enemies) {
        if (e.dead) continue;
        if (Math.hypot(e.x - p.tx, e.y - p.ty) > p.splash + e.radius * 0.35) continue;
        this.dealDamage(e, p.damage, 'fire', p.sourceId);
        if (e.dead) continue;
        if (this.time >= e.burnUntil) e.burnDps = 0;
        e.burnUntil = Math.max(e.burnUntil, this.time + (UNITS.fire.levels[p.level - 1].burnDuration ?? 3));
        e.burnDps = Math.max(e.burnDps, UNITS.fire.levels[p.level - 1].burnDps ?? 8);
        e.burnSource = p.sourceId;
        hits += 1;
      }
      this.emit('impact', {
        kind: 'firepot',
        x: p.tx,
        y: p.ty,
        amount: p.damage,
        radius: p.splash,
        hits,
        burnDps: UNITS.fire.levels[p.level - 1].burnDps ?? 8,
      });
    }
  }

  private dealDamage(
    enemy: Enemy,
    raw: number,
    kind: DamageKind,
    sourceId: number,
    opts: { bossBonus?: number; armorPierce?: number } = {},
  ): number {
    if (enemy.dead) return 0;
    const def = ENEMIES[enemy.type];
    let mult = 1;
    switch (kind) {
      case 'physical':
        mult *= 1 - enemy.armor;
        break;
      case 'pierce':
        mult *= 1 - enemy.armor * (1 - (opts.armorPierce ?? 0.7));
        if (enemy.type === 'boss') mult *= opts.bossBonus ?? 1;
        break;
      case 'siege':
        mult *= 1 - enemy.armor * 0.4;
        break;
      case 'fire':
        if (def.fireWeak) mult *= def.fireWeak;
        break;
      case 'burn':
        if (enemy.type === 'ram') mult *= 1.2;
        break;
    }
    const amount = Math.max(1, Math.round(raw * mult));
    enemy.hp -= amount;
    enemy.hitFlashUntil = this.time + 0.09;
    enemy.lastDamageBy = sourceId;
    enemy.lastDamageType = kind;
    this.emit('damage', { x: enemy.x, y: enemy.y - 26 * enemy.scale, amount, kind, enemyId: enemy.id });
    if (enemy.hp <= 0) this.killEnemy(enemy, sourceId, kind);
    return amount;
  }

  private killEnemy(enemy: Enemy, sourceId: number, kind: DamageKind): void {
    if (enemy.dead) return;
    enemy.dead = true;
    enemy.hp = 0;
    const def = ENEMIES[enemy.type];
    const rt = this.waveState[enemy.wave];
    if (rt) rt.alive = Math.max(0, rt.alive - 1);

    this.coins += enemy.reward;
    this.stats.kills += 1;
    this.stats.coinsEarned += enemy.reward;
    const killer = this.defenders.find((d) => d.id === sourceId);
    if (killer) killer.kills += 1;

    if (this.time - this.lastKillAt <= 2.6) this.combo += 1;
    else this.combo = 1;
    this.lastKillAt = this.time;
    if (this.combo > this.maxCombo) {
      this.maxCombo = this.combo;
      this.stats.maxCombo = this.combo;
    }
    if (this.combo > 0 && this.combo % 5 === 0) {
      this.coins += 2;
      this.stats.coinsEarned += 2;
      this.emit('combo', { count: this.combo, bonus: 2 });
    }

    this.emit('death', {
      enemyId: enemy.id,
      enemyType: enemy.type,
      x: enemy.x,
      y: enemy.y,
      reward: enemy.reward,
      boss: !!def.isBoss,
      kind,
      combo: this.liveCombo,
    });
    if (def.isBoss) {
      this.bossDefeated = true;
      this.emit('bossDefeat', { x: enemy.x, y: enemy.y });
    }
  }

  private enemyReachedGate(enemy: Enemy): void {
    if (enemy.dead) return;
    enemy.dead = true;
    enemy.reachedGate = true;
    const def = ENEMIES[enemy.type];
    const rt = this.waveState[enemy.wave];
    if (rt) rt.alive = Math.max(0, rt.alive - 1);
    this.gateHp = Math.max(0, this.gateHp - enemy.gateDamage);
    this.stats.leaked += 1;
    this.emit('gateHit', {
      x: GATE.x,
      y: GATE.y - 20,
      amount: enemy.gateDamage,
      hp: this.gateHp,
      enemyType: enemy.type,
      boss: !!def.isBoss,
    });
    if (this.gateHp <= 0) {
      this.endBattle('defeat', 'gate');
    }
  }

  private updateEnemies(dt: number): void {
    for (const enemy of this.enemies) {
      if (enemy.dead) continue;
      const def = ENEMIES[enemy.type];

      // 灼烧伤害（无视护甲）
      if (this.time < enemy.burnUntil && enemy.burnDps > 0) {
        const dmg = enemy.burnDps * dt;
        enemy.burnAcc += dmg;
        enemy.burnFloat += dmg;
        enemy.hp -= dmg;
        enemy.lastDamageBy = enemy.burnSource;
        enemy.lastDamageType = 'burn';
        if (enemy.burnFloat >= 14) {
          const rounded = Math.round(enemy.burnFloat);
          enemy.burnFloat = 0;
          this.emit('damage', { x: enemy.x + 8, y: enemy.y - 28 * enemy.scale, amount: rounded, kind: 'burn', enemyId: enemy.id });
        }
        if (enemy.hp <= 0) {
          this.killEnemy(enemy, enemy.burnSource, 'burn');
          continue;
        }
      }

      // 萨满治疗光环
      if (def.healRange && def.healPerSec) {
        let healedAny = false;
        for (const other of this.enemies) {
          if (other.dead || other.id === enemy.id) continue;
          if (other.hp >= other.maxHp) continue;
          if (Math.hypot(other.x - enemy.x, other.y - enemy.y) > def.healRange) continue;
          const heal = Math.min(def.healPerSec * dt, other.maxHp - other.hp);
          other.hp += heal;
          enemy.healAcc += heal;
          healedAny = true;
        }
        if (healedAny && enemy.healAcc >= 5) {
          enemy.healAcc = 0;
          this.emit('healPulse', { x: enemy.x, y: enemy.y - 20, radius: def.healRange });
        }
      }

      // 弓骑手冷箭：打晕最近的守军
      if (def.shootInterval && def.shootRange && def.shootStun) {
        enemy.shootCooldown -= dt;
        if (enemy.shootCooldown <= 0) {
          let target: Defender | null = null;
          let bestDist = def.shootRange;
          for (const d of this.defenders) {
            const dd = Math.hypot(d.x - enemy.x, d.y - enemy.y);
            if (dd <= bestDist) {
              bestDist = dd;
              target = d;
            }
          }
          if (target) {
            const fromX = enemy.x;
            const fromY = enemy.y - 20;
            const toX = target.x;
            const toY = target.y - 28;
            // 箭实际飞行 0.16–0.36 秒；命中时才结算击晕，保证“冷箭落地→守军眩晕”同步。
            const travel = Math.min(0.36, Math.max(0.16, Math.hypot(toX - fromX, toY - fromY) / 300));
            enemy.shootCooldown = def.shootInterval;
            this.pendingShots.push({ enemyId: enemy.id, targetId: target.id, landAt: this.time + travel, stun: def.shootStun });
            this.emit('enemyShot', {
              enemyId: enemy.id,
              targetId: target.id,
              x: fromX,
              y: fromY,
              tx: toX,
              ty: toY,
              stun: def.shootStun,
              duration: travel,
            });
          }
        }
      }

      // 蒙哥大汗：上帝之鞭（加速周围敌军），半血后狂暴
      if (def.isBoss) {
        if (def.enrageAt && !enemy.enraged && enemy.hp / enemy.maxHp <= def.enrageAt) {
          enemy.enraged = true;
          this.emit('bossEnrage', { enemyId: enemy.id, x: enemy.x, y: enemy.y });
        }
        if (def.auraInterval && def.auraRange && def.auraSpeed && def.auraDuration) {
          enemy.abilityCooldown -= dt;
          if (enemy.abilityCooldown <= 0) {
            enemy.abilityCooldown = def.auraInterval;
            let affected = 0;
            for (const other of this.enemies) {
              if (other.dead) continue;
              if (Math.hypot(other.x - enemy.x, other.y - enemy.y) > def.auraRange) continue;
              other.speedUntil = Math.max(other.speedUntil, this.time + def.auraDuration);
              other.speedFactor = Math.max(other.speedFactor, def.auraSpeed);
              affected += 1;
            }
            this.emit('bossAura', {
              enemyId: enemy.id,
              x: enemy.x,
              y: enemy.y,
              radius: def.auraRange,
              duration: def.auraDuration,
              affected,
            });
          }
        }
      }

      // 定身（三阶投石附带）
      if (this.time < enemy.stunUntil && !def.isBoss) {
        const pos = this.path.sample(enemy.dist);
        enemy.x = pos.x;
        enemy.y = pos.y;
        enemy.angle = pos.angle;
        continue;
      }

      // 速度计算
      let speed = enemy.baseSpeed;
      if (this.time < enemy.speedUntil) speed *= enemy.speedFactor;
      if (def.isBoss && enemy.enraged) speed *= def.enrageSpeed ?? 1.3;
      if (this.warcryActive) speed *= WARCRY_ENEMY_SLOW;
      if (this.finalPush) speed *= 1.35;

      enemy.dist += speed * dt;
      if (enemy.dist >= this.path.length) {
        enemy.dist = this.path.length;
        const pos = this.path.sample(this.path.length);
        enemy.x = pos.x;
        enemy.y = pos.y;
        this.enemyReachedGate(enemy);
        if (this.status !== 'playing') return;
        continue;
      }
      const pos = this.path.sample(enemy.dist);
      enemy.x = pos.x;
      enemy.y = pos.y;
      enemy.angle = pos.angle;
    }
  }

  private updatePendingShots(): void {
    if (!this.pendingShots.length) return;
    const stillFlying: PendingArrowShot[] = [];
    for (const shot of this.pendingShots) {
      if (this.time < shot.landAt) {
        stillFlying.push(shot);
        continue;
      }
      const d = this.defenders.find((x) => x.id === shot.targetId);
      // 若箭落地前守军已撤退，则这支冷箭落空，不产生眩晕。
      if (!d) continue;
      d.stunUntil = Math.max(d.stunUntil, this.time + shot.stun);
      d.cooldown = Math.max(d.cooldown, 0);
      this.emit('stun', {
        defenderId: d.id,
        x: d.x,
        y: d.y - 30,
        duration: shot.stun,
        byEnemyId: shot.enemyId,
      });
    }
    this.pendingShots = stillFlying;
  }

  private endBattle(result: 'victory' | 'defeat', reason?: 'gate' | 'time' | 'overtime'): void {
    if (this.status !== 'playing') return;
    this.status = result;
    if (reason) this.defeatReason = reason;
    const payload = {
      result,
      reason: reason ?? '',
      time: this.time,
      gateHp: this.gateHp,
      stars: this.stars,
      stats: { ...this.stats, maxCombo: this.maxCombo },
    };
    this.emit(result, payload);
  }
}

function emptyStats(): GameStats {
  return {
    kills: 0,
    maxCombo: 0,
    coinsEarned: 0,
    coinsSpent: 0,
    unitsDeployed: 0,
    upgrades: 0,
    warcryUses: 0,
    bossDefeated: false,
    leaked: 0,
    coinsRefunded: 0,
  };
}

function buildSpawnEventsFor(waves: WaveDef[]): { t: number; type: EnemyType; wave: number }[] {
  const events: { t: number; type: EnemyType; wave: number }[] = [];
  for (const wave of waves) {
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        events.push({ t: wave.start + group.delay + i * group.interval, type: group.type, wave: wave.index });
      }
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

export const FIXED_DT = FIXED_STEP;
export { TOTAL_ENEMIES, SELL_REFUND, unitInvested };
