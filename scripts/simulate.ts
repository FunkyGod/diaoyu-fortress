/**
 * 确定性数值推演：不依赖浏览器，直接驱动 GameEngine 验证布阵策略与平衡。
 * 运行：npm run simulate
 */
import { UNITS, unitUpgradeCost } from '../src/game/config';
import { GameEngine } from '../src/game/engine';
import type { UnitType } from '../src/game/types';

interface PlanItem {
  pad: number;
  type: UnitType;
  upgrades: number;
}

const REFERENCE_PLAN: PlanItem[] = [
  { pad: 0, type: 'crossbow', upgrades: 2 },
  { pad: 2, type: 'catapult', upgrades: 2 },
  { pad: 3, type: 'fire', upgrades: 2 },
  { pad: 4, type: 'drummer', upgrades: 2 },
  { pad: 6, type: 'heavy', upgrades: 2 },
  { pad: 5, type: 'heavy', upgrades: 2 },
  { pad: 8, type: 'crossbow', upgrades: 2 },
];
const REFERENCE_ORDER = [0, 1, 2, 4, 6, 3, 5];

const CROSSBOW_ONLY: PlanItem[] = [0, 2, 3, 4, 6, 5, 8].map((pad) => ({ pad, type: 'crossbow' as UnitType, upgrades: 0 }));

interface Strategy {
  name: string;
  plan: PlanItem[];
  order?: number[];
  upgrades: boolean;
  warcry: boolean;
  maxUpgradeLevel?: number;
  startCoins?: number;
}

const strategies: Strategy[] = [
  { name: '参考混编 · 满配', plan: REFERENCE_PLAN, order: REFERENCE_ORDER, upgrades: true, warcry: true },
  { name: '参考混编 · 不放助威', plan: REFERENCE_PLAN, order: REFERENCE_ORDER, upgrades: true, warcry: false },
  { name: '参考混编 · 不升级', plan: REFERENCE_PLAN, order: REFERENCE_ORDER, upgrades: false, warcry: true },
  { name: '参考混编 · 只升到二阶', plan: REFERENCE_PLAN, order: REFERENCE_ORDER, upgrades: true, warcry: true, maxUpgradeLevel: 1 },
  { name: '只放连弩手', plan: CROSSBOW_ONLY, upgrades: true, warcry: true },
  { name: '完全不部署', plan: [], upgrades: false, warcry: false },
];

function simulate(s: Strategy) {
  const g = new GameEngine({ startCoins: s.startCoins });
  g.start();
  const order = s.order ?? s.plan.map((_, i) => i);
  const maxUp = s.maxUpgradeLevel ?? 2;
  let lastWarcry = -999;
  let t = 0;
  const dt = 1 / 30;
  while (t < 240 && g.status === 'playing') {
    g.update(dt);
    g.drainEvents();
    t += dt;

    const nextIdx = order.find((i) => !g.getDefenderAtPad(s.plan[i].pad));
    if (nextIdx != null) {
      const item = s.plan[nextIdx];
      if (g.time > 0.8 && g.coins >= UNITS[item.type].cost) g.placeUnit(item.pad, item.type);
    } else if (s.upgrades) {
      for (const item of s.plan) {
        const d = g.getDefenderAtPad(item.pad);
        const targetUp = Math.min(item.upgrades, maxUp);
        if (d && d.level < 1 + targetUp) {
          const cost = unitUpgradeCost(d.type, d.level);
          if (cost != null && g.coins >= cost) {
            g.upgradeUnit(d.id);
            break;
          }
        }
      }
    }
    if (s.warcry && g.warcryReady && g.time - lastWarcry > 27.6) {
      const danger = g.enemies.some((e) => e.type === 'boss' && e.dist > 260) || g.enemies.length >= 8 || g.gateHp <= 15;
      if ((danger && g.time > 30) || g.time > 85) {
        if (g.useWarcry()) lastWarcry = g.time;
      }
    }
  }
  return g;
}

console.log('策略'.padEnd(24), '结果'.padEnd(8), '用时', ' 城防  歼敌  漏敌  升级  助威  星级');
let allOk = true;
for (const s of strategies) {
  const g = simulate(s);
  const line = [
    s.name.padEnd(24),
    (g.status === 'victory' ? '大捷' : '失守').padEnd(8),
    `${g.time.toFixed(1).padStart(5)}s`,
    String(g.gateHp).padStart(4),
    String(g.stats.kills).padStart(5),
    String(g.stats.leaked).padStart(5),
    String(g.stats.upgrades).padStart(5),
    String(g.stats.warcryUses).padStart(5),
    String(g.stars).padStart(5),
  ].join('  ');
  console.log(line);
  if (s.name.startsWith('参考混编 · 满配') && g.status !== 'victory') allOk = false;
}
if (!allOk) {
  console.error('参考策略未通关，请检查平衡或数值配置！');
  process.exitCode = 1;
}
