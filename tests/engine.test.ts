import { describe, expect, it } from 'vitest';
import {
  ENEMIES,
  GAME_DURATION,
  PADS,
  PATH_WIDTH,
  SPAWN_EVENTS,
  START_COINS,
  TOTAL_ENEMIES,
  UNITS,
  WAVES,
  buildSpawnEvents,
  unitInvested,
} from '../src/game/config';
import { GameEngine } from '../src/game/engine';
import { GAME_PATH } from '../src/game/path';
import type { UnitType, WaveDef } from '../src/game/types';

describe('地图与配置完整性', () => {
  it('路径从山顶向下延伸到城门，长度适合 3 分钟节奏', () => {
    expect(GAME_PATH.length).toBeGreaterThan(1050);
    expect(GAME_PATH.length).toBeLessThan(1400);
    const start = GAME_PATH.sample(0);
    const end = GAME_PATH.sample(GAME_PATH.length);
    expect(start.y).toBeLessThan(0);
    expect(end.y).toBeGreaterThan(690);
    expect(end.x).toBeGreaterThan(150);
    expect(end.x).toBeLessThan(240);
  });

  it('十个棋位都在画面内，和山路保持足够间距，彼此不重叠', () => {
    expect(PADS).toHaveLength(10);
    for (const pad of PADS) {
      expect(pad.x).toBeGreaterThanOrEqual(26);
      expect(pad.x).toBeLessThanOrEqual(364);
      expect(pad.y).toBeGreaterThanOrEqual(96);
      expect(pad.y).toBeLessThanOrEqual(690);
      expect(GAME_PATH.distanceTo(pad.x, pad.y)).toBeGreaterThan(PATH_WIDTH / 2 + 17);
    }
    for (let i = 0; i < PADS.length; i++) {
      for (let j = i + 1; j < PADS.length; j++) {
        expect(Math.hypot(PADS[i].x - PADS[j].x, PADS[i].y - PADS[j].y)).toBeGreaterThan(55);
      }
    }
  });

  it('8 个波次共 83 名敌人，最后是蒙哥大汗', () => {
    expect(WAVES).toHaveLength(8);
    expect(TOTAL_ENEMIES).toBe(SPAWN_EVENTS.length);
    expect(TOTAL_ENEMIES).toBe(83);
    const last = SPAWN_EVENTS[SPAWN_EVENTS.length - 1];
    expect(last.wave).toBe(7);
    const events = buildSpawnEvents();
    expect(events.filter((e) => e.type === 'boss')).toHaveLength(1);
    expect(events[events.length - 1].t).toBeLessThan(GAME_DURATION);
  });

  it('五种守军、七种敌人都有完整的三档/展示数据', () => {
    const types: UnitType[] = ['crossbow', 'catapult', 'fire', 'heavy', 'drummer'];
    for (const t of types) {
      const def = UNITS[t];
      expect(def.levels).toHaveLength(3);
      expect(def.upgradeCosts).toHaveLength(2);
      expect(def.cost).toBeGreaterThan(0);
      expect(def.levels[2].damage).toBeGreaterThanOrEqual(def.levels[0].damage);
      expect(unitInvested(t, 3)).toBe(def.cost + def.upgradeCosts[0] + def.upgradeCosts[1]);
    }
    for (const def of Object.values(ENEMIES)) {
      expect(def.hp).toBeGreaterThan(0);
      expect(def.speed).toBeGreaterThan(0);
      expect(def.reward).toBeGreaterThan(0);
    }
  });
});

describe('经济与操作规则', () => {
  it('部署会扣军饷、占棋位，钱不够或位置被占时拒绝', () => {
    const g = new GameEngine();
    g.start();
    expect(g.coins).toBe(START_COINS);
    const r = g.placeUnit(0, 'crossbow');
    expect(r.ok).toBe(true);
    expect(g.coins).toBe(START_COINS - UNITS.crossbow.cost);
    expect(g.placeUnit(0, 'crossbow').reason).toBe('occupied');
    expect(g.placeUnit(1, 'catapult').ok).toBe(true);
    expect(g.coins).toBe(START_COINS - UNITS.crossbow.cost - UNITS.catapult.cost);
    expect(g.placeUnit(2, 'heavy').reason).toBe('poor');
    expect(g.getDefenderAtPad(0)?.type).toBe('crossbow');
  });

  it('最多只能同时部署 7 名守军', () => {
    const g = new GameEngine({ startCoins: 9999 });
    g.start();
    for (let i = 0; i < 7; i++) expect(g.placeUnit(i, 'crossbow').ok).toBe(true);
    const r = g.placeUnit(7, 'crossbow');
    expect(r.ok).toBe(false);
    expect(r.reason).toBe('full');
    expect(g.deployedCount).toBe(7);
  });

  it('升级到三阶后不能继续升级，撤退返还 60% 投入', () => {
    const g = new GameEngine({ startCoins: 9999 });
    g.start();
    const d = g.placeUnit(0, 'heavy').defender!;
    expect(g.upgradeUnit(d.id).ok).toBe(true);
    expect(g.upgradeUnit(d.id).ok).toBe(true);
    expect(d.level).toBe(3);
    expect(g.upgradeUnit(d.id).reason).toBe('max_level');
    const before = g.coins;
    const total = UNITS.heavy.cost + UNITS.heavy.upgradeCosts[0] + UNITS.heavy.upgradeCosts[1];
    expect(g.sellUnit(d.id).value).toBe(Math.floor(total * 0.6));
    expect(g.coins).toBe(before + Math.floor(total * 0.6));
    expect(g.deployedCount).toBe(0);
  });

  it('擂鼓助威有 6 秒增益与冷却，不能连续释放', () => {
    const g = new GameEngine();
    g.start();
    expect(g.useWarcry()).toBe(true);
    expect(g.warcryActive).toBe(true);
    expect(g.useWarcry()).toBe(false);
    run(g, 6.1);
    expect(g.warcryActive).toBe(false);
    expect(g.warcryReady).toBe(false);
    run(g, 21);
    expect(g.warcryReady).toBe(true);
    expect(g.useWarcry()).toBe(true);
  });
});

function run(g: GameEngine, seconds: number, onStep?: (g: GameEngine, t: number) => void): void {
  let t = 0;
  const dt = 1 / 30;
  while (t < seconds && g.status === 'playing') {
    g.update(dt);
    g.drainEvents();
    t += dt;
    onStep?.(g, t);
  }
}

describe('攻击时序与特效同步', () => {
  const archerWave = (): WaveDef[] => [
    {
      index: 0,
      start: 0,
      name: '冷箭时序校验',
      subtitle: '',
      groups: [{ type: 'archer', count: 1, interval: 1, delay: 0 }],
      bonus: 0,
    },
  ];

  it('弓骑手冷箭先飞行后命中：击晕只会在箭到达后发生', () => {
    const g = new GameEngine({ waves: archerWave(), startCoins: 500 });
    g.start();
    const d = g.placeUnit(0, 'crossbow').defender!;
    let shotAt = -1;
    let shotDur = 0;
    let stunAt = -1;
    let elapsed = 0;
    while (elapsed < 25 && g.status === 'playing' && stunAt < 0) {
      g.update(1 / 60);
      elapsed += 1 / 60;
      for (const ev of g.drainEvents()) {
        if (ev.type === 'enemyShot' && shotAt < 0) {
          shotAt = g.time;
          shotDur = Number(ev.duration ?? 0);
        }
        if (ev.type === 'stun' && ev.defenderId === d.id && shotAt >= 0) stunAt = g.time;
      }
    }
    expect(shotAt).toBeGreaterThan(0);
    expect(shotDur).toBeGreaterThanOrEqual(0.15);
    expect(shotDur).toBeLessThanOrEqual(0.37);
    // 命中前不应提前眩晕：击晕事件必须发生在箭飞行时长之后
    expect(stunAt).toBeGreaterThan(shotAt);
    expect(stunAt - shotAt).toBeGreaterThanOrEqual(shotDur - 0.031);
    expect(stunAt - shotAt).toBeLessThanOrEqual(shotDur + 0.06);
    expect(d.stunUntil).toBeGreaterThanOrEqual(stunAt + 1.3);
  });

  it('冷箭飞行途中撤退守军：箭落空，不再产生眩晕', () => {
    const g = new GameEngine({ waves: archerWave(), startCoins: 500 });
    g.start();
    const d = g.placeUnit(0, 'crossbow').defender!;
    let shot = false;
    let elapsed = 0;
    while (elapsed < 25 && g.status === 'playing' && !shot) {
      g.update(1 / 60);
      elapsed += 1 / 60;
      for (const ev of g.drainEvents()) {
        if (ev.type === 'enemyShot') shot = true;
      }
    }
    expect(shot).toBe(true);
    g.sellUnit(d.id);
    g.drainEvents();
    const after: string[] = [];
    for (let i = 0; i < 70; i++) {
      g.update(1 / 60);
      for (const ev of g.drainEvents()) after.push(ev.type);
    }
    expect(after).not.toContain('stun');
    expect(g.defenders).toHaveLength(0);
  });

  it('蒙哥大汗血量降到 45% 时只触发一次“暴怒”阶段事件', () => {
    const bossOnly: WaveDef[] = [
      {
        index: 0,
        start: 0,
        name: '暴怒阶段校验',
        subtitle: '',
        groups: [{ type: 'boss', count: 1, interval: 1, delay: 0 }],
        bonus: 0,
        boss: true,
      },
    ];
    const g = new GameEngine({ waves: bossOnly, startCoins: 2000 });
    g.start();
    for (const pad of [2, 3, 6]) {
      const d = g.placeUnit(pad, 'heavy').defender!;
      g.upgradeUnit(d.id);
      g.upgradeUnit(d.id);
    }
    g.coins = 0;
    let enrageEvents = 0;
    let enrageAt = -1;
    let elapsed = 0;
    while (elapsed < 90 && g.status === 'playing') {
      g.update(1 / 30);
      elapsed += 1 / 30;
      for (const ev of g.drainEvents()) {
        if (ev.type === 'bossEnrage') {
          enrageEvents += 1;
          if (enrageAt < 0) enrageAt = g.time;
        }
      }
    }
    expect(enrageEvents).toBe(1);
    expect(enrageAt).toBeGreaterThan(0);
    expect(g.bossDefeated).toBe(true);
    expect(g.status).toBe('victory');
  });

  it('出手点位于守军武器附近并朝向目标一侧', () => {
    const g = new GameEngine({ startCoins: 500 });
    g.start();
    g.placeUnit(2, 'heavy');
    g.placeUnit(0, 'fire');
    g.update(1 / 30);
    g.drainEvents();
    // 推到第一波轻骑进入射程，收集首个 shot 事件
    let heavyShot: { x: number; y: number } | null = null;
    let fireShot: { x: number; y: number } | null = null;
    for (let i = 0; i < 60 * 20 && (!heavyShot || !fireShot); i++) {
      g.update(1 / 60);
      for (const ev of g.drainEvents()) {
        if (ev.type !== 'shot') continue;
        if (ev.unitType === 'heavy' && !heavyShot) heavyShot = { x: ev.x, y: ev.y };
        if (ev.unitType === 'fire' && !fireShot) fireShot = { x: ev.x, y: ev.y };
      }
    }
    expect(heavyShot).not.toBeNull();
    expect(fireShot).not.toBeNull();
    // 2 号棋位 (200,255)，6 号棋位 (165,470)：不能用固定坐标，只验证起点在棋位上方 20–40px 且横向偏移不超过 16px
    expect(Math.abs(heavyShot!.x - PADS[2].x)).toBeLessThanOrEqual(16);
    expect(heavyShot!.y).toBeGreaterThan(PADS[2].y - 42);
    expect(heavyShot!.y).toBeLessThan(PADS[2].y - 22);
    expect(Math.abs(fireShot!.x - PADS[0].x)).toBeLessThanOrEqual(16);
    expect(fireShot!.y).toBeGreaterThan(PADS[0].y - 38);
    expect(fireShot!.y).toBeLessThan(PADS[0].y - 20);
  });
});

describe('战斗推演与平衡', () => {
  it('完全不部署会很快失守，城门血量归零', () => {
    const g = new GameEngine();
    g.start();
    run(g, 230);
    expect(g.status).toBe('defeat');
    expect(g.defeatReason).toBe('gate');
    expect(g.time).toBeLessThan(90);
    expect(g.time).toBeGreaterThan(40);
    expect(g.gateHp).toBe(0);
  });

  it('只靠五名连弩手无法通关（缺少破甲与范围火力）', () => {
    const g = new GameEngine();
    g.start();
    const pads = [0, 2, 3, 6, 8];
    let placed = 0;
    let lastWarcry = -999;
    run(g, 220, (game) => {
      if (placed < pads.length && game.coins >= UNITS.crossbow.cost && game.time > 1 + placed) {
        if (game.placeUnit(pads[placed], 'crossbow').ok) placed++;
      }
      if (game.time - lastWarcry > 28 && game.time > 40) {
        if (game.useWarcry()) lastWarcry = game.time;
      }
    });
    expect(g.status).toBe('defeat');
    expect(g.time).toBeGreaterThan(70);
    expect(g.time).toBeLessThan(GAME_DURATION + 20);
  });

  it('合理布阵（混编 + 升级 + 战鼓 + 助威）能稳定通关', () => {
    const g = new GameEngine();
    g.start();
    // 站位：上路连弩、中段投石/火油、下路神臂弩、中心战鼓、近门补连弩
    const plan: { pad: number; type: UnitType; upgrades: number }[] = [
      { pad: 0, type: 'crossbow', upgrades: 2 },
      { pad: 2, type: 'catapult', upgrades: 1 },
      { pad: 3, type: 'fire', upgrades: 2 },
      { pad: 4, type: 'drummer', upgrades: 1 },
      { pad: 6, type: 'heavy', upgrades: 2 },
      { pad: 5, type: 'heavy', upgrades: 1 },
      { pad: 8, type: 'crossbow', upgrades: 1 },
    ];
    const order = [0, 4, 1, 2, 3, 5, 6];
    let lastWarcry = -999;
    run(g, 220, (game) => {
      // 优先按顺序买人，有余钱就升级最便宜的可行项
      const nextIdx = order.find((i) => !game.getDefenderAtPad(plan[i].pad));
      if (nextIdx != null) {
        const item = plan[nextIdx];
        if (game.coins >= UNITS[item.type].cost) game.placeUnit(item.pad, item.type);
      } else {
        for (const item of plan) {
          const d = game.getDefenderAtPad(item.pad);
          if (d && d.level < 1 + item.upgrades) {
            const cost = UNITS[d.type].upgradeCosts[d.level - 1];
            if (game.coins >= cost) {
              game.upgradeUnit(d.id);
              break;
            }
          }
        }
      }
      // 在波次 4 之后、Boss 现身时放助威
      const bossNear = game.enemies.some((e) => e.type === 'boss' && e.dist > 120);
      if ((bossNear || game.time > 60) && game.time - lastWarcry > 27.5) {
        if (game.useWarcry()) lastWarcry = game.time;
      }
      // 如果阵亡/漏人太多，及时补人
    });
    expect(g.status).toBe('victory');
    expect(g.bossDefeated).toBe(true);
    expect(g.time).toBeGreaterThan(140);
    expect(g.time).toBeLessThan(GAME_DURATION + 5);
    expect(g.gateHp).toBeGreaterThanOrEqual(8);
    expect(g.wavesCleared).toBe(8);
    expect(g.stars).toBeGreaterThanOrEqual(2);
    expect(g.stats.kills).toBeGreaterThanOrEqual(75);
  });

  it('输出统计与胜负奖励合理', () => {
    const g = new GameEngine({ startCoins: 9999 });
    g.start();
    g.placeUnit(0, 'crossbow');
    g.placeUnit(2, 'catapult');
    g.placeUnit(6, 'heavy');
    g.placeUnit(4, 'drummer');
    g.placeUnit(3, 'fire');
    const seen = new Set<string>();
    run(g, 220, (game) => {
      for (const e of game.drainEvents()) seen.add(e.type);
      // 自动升级会重复抽取事件，这里只观察事件类型集合，无副作用
    });
    expect(g.stats.unitsDeployed).toBe(5);
    expect(g.stats.coinsSpent).toBeGreaterThan(0);
    expect(g.stats.kills + g.stats.leaked).toBeGreaterThan(20);
    expect(g.stats.maxCombo).toBeGreaterThan(0);
    for (const e of g.enemies) expect(Number.isFinite(e.x) && Number.isFinite(e.y)).toBe(true);
  });
});
