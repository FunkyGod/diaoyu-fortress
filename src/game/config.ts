import type { EnemyDef, EnemyType, PadDef, Point, UnitDef, UnitType, WaveDef } from './types';

export const VIEW_W = 390;
export const VIEW_H = 844;
export const GAME_DURATION = 180;
export const MAX_OVERTIME = 32;
export const START_COINS = 180;
export const MAX_DEPLOYED = 7;
export const START_GATE_HP = 20;
export const SELL_REFUND = 0.6;

export const WARCRY_DURATION = 6;
export const WARCRY_COOLDOWN = 27;
export const WARCRY_ATTACK_SPEED = 1.5;
export const WARCRY_ENEMY_SLOW = 0.74;

export const HUD_H = 92;
export const DECK_TOP = 756;

/** 钓鱼城山路：从北侧山隘蜿蜒而下，直抵南侧城门。 */
export const PATH_POINTS: Point[] = [
  { x: 72, y: -34 },
  { x: 78, y: 72 },
  { x: 92, y: 138 },
  { x: 145, y: 178 },
  { x: 258, y: 195 },
  { x: 326, y: 252 },
  { x: 336, y: 318 },
  { x: 300, y: 366 },
  { x: 250, y: 386 },
  { x: 168, y: 393 },
  { x: 98, y: 423 },
  { x: 70, y: 482 },
  { x: 76, y: 548 },
  { x: 102, y: 604 },
  { x: 150, y: 646 },
  { x: 186, y: 672 },
  { x: 194, y: 700 },
  { x: 195, y: 714 },
];

export const GATE: Point = { x: 195, y: 722 };
export const PATH_WIDTH = 38;

/** 十个棋位：分布在弯道内侧与城门两侧，彼此留有呼吸感。 */
export const PADS: PadDef[] = [
  { x: 232, y: 134 },
  { x: 45, y: 220 },
  { x: 200, y: 255 },
  { x: 288, y: 312 },
  { x: 112, y: 330 },
  { x: 315, y: 445 },
  { x: 165, y: 470 },
  { x: 34, y: 565 },
  { x: 252, y: 632 },
  { x: 96, y: 668 },
];

export const UNIT_ORDER: UnitType[] = ['crossbow', 'catapult', 'fire', 'heavy', 'drummer'];

export const UNITS: Record<UnitType, UnitDef> = {
  crossbow: {
    id: 'crossbow',
    name: '连弩手',
    nickname: '小弩',
    role: '速射 · 清杂',
    desc: '手稳心细的巴渝少年，连发弩箭专点轻骑。升到三阶后一次射出两支箭。',
    cost: 60,
    upgradeCosts: [55, 90],
    levels: [
      { range: 118, interval: 0.64, damage: 12, shots: 1 },
      { range: 126, interval: 0.58, damage: 18, shots: 1 },
      { range: 136, interval: 0.52, damage: 22, shots: 2 },
    ],
    attackKind: 'bolt',
    color: '#2f9388',
    accent: '#f6b84b',
    spriteKey: 'unit_crossbow',
    hotkey: 'Q',
  },
  catapult: {
    id: 'catapult',
    name: '投石兵',
    nickname: '石敢当',
    role: '范围 · 破盾',
    desc: '圆滚滚的投石好手，抛出的礌石砸出一片范围伤害。三阶附带短暂击晕。',
    cost: 95,
    upgradeCosts: [70, 110],
    levels: [
      { range: 152, interval: 1.9, damage: 32, splash: 44 },
      { range: 162, interval: 1.8, damage: 48, splash: 50 },
      { range: 172, interval: 1.7, damage: 64, splash: 58, stun: 0.55 },
    ],
    attackKind: 'stone',
    color: '#b77943',
    accent: '#f4d35e',
    spriteKey: 'unit_catapult',
    hotkey: 'W',
  },
  fire: {
    id: 'fire',
    name: '火油兵',
    nickname: '火妞',
    role: '灼烧 · 克冲车',
    desc: '抱着火油罐的机灵丫头，点燃一片山路持续灼烧，对攻城冲车格外有效。',
    cost: 85,
    upgradeCosts: [60, 95],
    levels: [
      { range: 106, interval: 1.75, damage: 14, splash: 36, burnDps: 8, burnDuration: 3.2 },
      { range: 114, interval: 1.65, damage: 21, splash: 42, burnDps: 12, burnDuration: 3.5 },
      { range: 122, interval: 1.55, damage: 28, splash: 48, burnDps: 17, burnDuration: 4.0 },
    ],
    attackKind: 'firepot',
    color: '#e56b4d',
    accent: '#ffd166',
    spriteKey: 'unit_fire',
    hotkey: 'E',
  },
  heavy: {
    id: 'heavy',
    name: '神臂弩',
    nickname: '铁臂',
    role: '重击 · 斩将',
    desc: '沉稳的大力士，操持神臂巨弩专射重甲与首领。三阶弩矢可贯穿两名敌人。',
    cost: 125,
    upgradeCosts: [85, 125],
    levels: [
      { range: 168, interval: 2.25, damage: 82, pierce: false, bossBonus: 1.35 },
      { range: 178, interval: 2.05, damage: 122, pierce: false, bossBonus: 1.5 },
      { range: 190, interval: 1.85, damage: 172, pierce: true, bossBonus: 1.75 },
    ],
    attackKind: 'heavy',
    color: '#3c5c7a',
    accent: '#d7e3ec',
    spriteKey: 'unit_heavy',
    hotkey: 'R',
  },
  drummer: {
    id: 'drummer',
    name: '战鼓手',
    nickname: '鼓娃',
    role: '光环 · 增幅',
    desc: '把战鼓敲得震天响的小胖墩。鼓舞范围内的守军，提高他们的攻速与射程，自身不攻击。',
    cost: 95,
    upgradeCosts: [70, 100],
    levels: [
      { range: 118, interval: 1, damage: 0, auraHaste: 0.2, auraRangeBonus: 0.05 },
      { range: 130, interval: 1, damage: 0, auraHaste: 0.28, auraRangeBonus: 0.08 },
      { range: 142, interval: 1, damage: 0, auraHaste: 0.36, auraRangeBonus: 0.1 },
    ],
    attackKind: 'aura',
    color: '#c73e3a',
    accent: '#ffd166',
    spriteKey: 'unit_drummer',
    hotkey: 'T',
  },
};

export const ENEMY_ORDER: EnemyType[] = ['light', 'shield', 'archer', 'ram', 'shaman', 'elite', 'boss'];

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  light: {
    id: 'light',
    name: '轻骑斥候',
    role: '轻骑 · 疾行',
    desc: '来去如风的蒙古轻骑。血量薄、跑得快，最适合用连弩手快速点掉。',
    hp: 38,
    speed: 64,
    armor: 0,
    gateDamage: 1,
    reward: 4,
    radius: 13,
    scale: 0.84,
    counter: '连弩手',
    spriteKey: 'enemy_light',
    color: '#7d5ba6',
  },
  shield: {
    id: 'shield',
    name: '铁盾骑兵',
    role: '重甲 · 护盾',
    desc: '举着圆盾的重骑兵，物理箭矢只能造成部分伤害。投石与神臂弩能有效破盾。',
    hp: 92,
    speed: 47,
    armor: 0.42,
    gateDamage: 2,
    reward: 7,
    radius: 15,
    scale: 0.92,
    counter: '投石兵 / 神臂弩',
    spriteKey: 'enemy_shield',
    color: '#8c5a3c',
  },
  archer: {
    id: 'archer',
    name: '弓骑手',
    role: '远程 · 扰阵',
    desc: '骑射娴熟的弓骑兵，靠近后会放冷箭短暂打晕一名守军。优先击杀或晕住他。',
    hp: 67,
    speed: 52,
    armor: 0.1,
    gateDamage: 2,
    reward: 7,
    radius: 14,
    scale: 0.88,
    shootInterval: 4.8,
    shootRange: 122,
    shootStun: 1.35,
    counter: '连弩手 / 火油兵',
    spriteKey: 'enemy_archer',
    color: '#4e8a6b',
  },
  ram: {
    id: 'ram',
    name: '攻城冲车',
    role: '攻城 · 厚甲',
    desc: '裹着铁皮的庞然大物，移动缓慢但血量极高，对城门伤害巨大，最怕火攻。',
    hp: 298,
    speed: 30,
    armor: 0.48,
    gateDamage: 4,
    reward: 13,
    radius: 21,
    scale: 1.04,
    fireWeak: 1.6,
    counter: '火油兵',
    spriteKey: 'enemy_ram',
    color: '#9a6a3a',
  },
  shaman: {
    id: 'shaman',
    name: '长生天萨满',
    role: '辅助 · 治疗',
    desc: '跳着祈神舞的萨满，持续为周围敌军恢复生命。留着他是隐患，范围火力先清掉。',
    hp: 110,
    speed: 41,
    armor: 0.05,
    gateDamage: 1,
    reward: 9,
    radius: 15,
    scale: 0.9,
    healRange: 88,
    healPerSec: 6,
    counter: '投石兵 / 火油兵',
    spriteKey: 'enemy_shaman',
    color: '#3f9a79',
  },
  elite: {
    id: 'elite',
    name: '怯薛重骑',
    role: '精锐 · 冲锋',
    desc: '大汗的亲卫怯薛军，甲厚马快，攻守兼备。需要神臂弩与战鼓配合集火。',
    hp: 204,
    speed: 57,
    armor: 0.3,
    gateDamage: 3,
    reward: 10,
    radius: 17,
    scale: 0.98,
    counter: '神臂弩',
    spriteKey: 'enemy_elite',
    color: '#b23a35',
  },
  boss: {
    id: 'boss',
    name: '蒙哥大汗',
    role: '首领 · 上帝之鞭',
    desc: '蒙古大汗亲率怯薛压境，战旗过处铁蹄如潮。击败他，上帝之鞭便在此折断。',
    hp: 2000,
    speed: 26.5,
    armor: 0.32,
    gateDamage: 99,
    reward: 100,
    radius: 29,
    scale: 1.5,
    isBoss: true,
    auraInterval: 6.5,
    auraRange: 126,
    auraSpeed: 1.3,
    auraDuration: 3,
    enrageAt: 0.45,
    enrageSpeed: 1.3,
    counter: '神臂弩 + 战鼓 + 擂鼓助威',
    spriteKey: 'enemy_boss',
    color: '#c9372c',
  },
};

export const WAVES: WaveDef[] = [
  {
    index: 0,
    start: 3.5,
    name: '轻骑试探',
    subtitle: '蒙古轻骑沿山道摸上来了！',
    groups: [{ type: 'light', count: 6, interval: 1.25, delay: 0 }],
    bonus: 16,
  },
  {
    index: 1,
    start: 21,
    name: '盾骑压境',
    subtitle: '铁盾骑兵掩护轻骑推进。',
    groups: [
      { type: 'light', count: 3, interval: 1.15, delay: 0 },
      { type: 'shield', count: 4, interval: 1.5, delay: 4.5 },
    ],
    bonus: 19,
  },
  {
    index: 2,
    start: 39,
    name: '弓骑扰阵',
    subtitle: '弓骑手会放冷箭打晕守军，当心！',
    groups: [
      { type: 'archer', count: 3, interval: 1.6, delay: 0 },
      { type: 'shield', count: 3, interval: 1.35, delay: 4 },
      { type: 'light', count: 4, interval: 1.0, delay: 6.5 },
    ],
    bonus: 22,
  },
  {
    index: 3,
    start: 57,
    name: '冲车开路',
    subtitle: '铁皮冲车皮糙肉厚，用火油兵招呼它！',
    groups: [
      { type: 'ram', count: 1, interval: 1, delay: 0 },
      { type: 'shield', count: 4, interval: 1.3, delay: 2.5 },
      { type: 'light', count: 4, interval: 0.95, delay: 7 },
      { type: 'archer', count: 2, interval: 1.5, delay: 10 },
    ],
    bonus: 26,
  },
  {
    index: 4,
    start: 76,
    name: '长生天号令',
    subtitle: '萨满在后方为敌军疗伤，范围火力覆盖他们。',
    groups: [
      { type: 'shaman', count: 2, interval: 4.5, delay: 0 },
      { type: 'shield', count: 4, interval: 1.25, delay: 2 },
      { type: 'elite', count: 2, interval: 2.6, delay: 8 },
      { type: 'light', count: 4, interval: 0.9, delay: 11.5 },
    ],
    bonus: 29,
  },
  {
    index: 5,
    start: 95,
    name: '铁蹄洪流',
    subtitle: '大队骑兵蜂拥而至，别让阵线漏人。',
    groups: [
      { type: 'light', count: 5, interval: 0.9, delay: 0 },
      { type: 'archer', count: 3, interval: 1.3, delay: 3 },
      { type: 'shield', count: 3, interval: 1.2, delay: 6.5 },
      { type: 'ram', count: 1, interval: 1, delay: 9.5 },
      { type: 'elite', count: 2, interval: 2.2, delay: 12 },
    ],
    bonus: 32,
  },
  {
    index: 6,
    start: 113,
    name: '决死冲锋',
    subtitle: '怯薛重骑亲自冲阵！稳住，大汗就要来了。',
    groups: [
      { type: 'elite', count: 2, interval: 1.7, delay: 0 },
      { type: 'ram', count: 1, interval: 1, delay: 2.5 },
      { type: 'shield', count: 4, interval: 1.2, delay: 4.5 },
      { type: 'archer', count: 2, interval: 1.4, delay: 8 },
      { type: 'light', count: 5, interval: 0.8, delay: 10 },
    ],
    bonus: 37,
  },
  {
    index: 7,
    start: 127,
    name: '蒙哥大汗亲征',
    subtitle: '上帝之鞭亲临钓鱼城！集火蒙哥，守住城门！',
    groups: [
      { type: 'boss', count: 1, interval: 1, delay: 1.5 },
      { type: 'shield', count: 2, interval: 2.2, delay: 5 },
      { type: 'archer', count: 2, interval: 1.8, delay: 8 },
      { type: 'light', count: 4, interval: 1.0, delay: 11 },
    ],
    bonus: 48,
    boss: true,
  },
];

export function buildSpawnEvents(): { t: number; type: EnemyType; wave: number }[] {
  const events: { t: number; type: EnemyType; wave: number }[] = [];
  for (const wave of WAVES) {
    for (const group of wave.groups) {
      for (let i = 0; i < group.count; i++) {
        events.push({
          t: wave.start + group.delay + i * group.interval,
          type: group.type,
          wave: wave.index,
        });
      }
    }
  }
  return events.sort((a, b) => a.t - b.t);
}

export const SPAWN_EVENTS = buildSpawnEvents();
export const TOTAL_ENEMIES = SPAWN_EVENTS.length;

export function unitStats(type: UnitType, level: number) {
  const def = UNITS[type];
  return def.levels[Math.max(0, Math.min(2, level - 1))];
}

export function unitInvested(type: UnitType, level: number): number {
  const def = UNITS[type];
  let total = def.cost;
  for (let i = 0; i < level - 1; i++) total += def.upgradeCosts[i];
  return total;
}

export function unitUpgradeCost(type: UnitType, currentLevel: number): number | null {
  if (currentLevel >= 3) return null;
  return UNITS[type].upgradeCosts[currentLevel - 1];
}

export function sellValue(type: UnitType, level: number): number {
  return Math.floor(unitInvested(type, level) * SELL_REFUND);
}

export const ART = {
  menuBg: 'assets/art/menu_bg.jpg',
  victoryBg: 'assets/art/victory_bg.jpg',
  defeatBg: 'assets/art/defeat_bg.jpg',
  storyStrip: 'assets/art/story_strip.jpg',
  spritesDir: 'assets/art/sprites/',
  portraitsDir: 'assets/art/portraits/',
  models: {
    maiya: 'assets/models/maiya.glb',
  },
} as const;
