export type UnitType = 'crossbow' | 'catapult' | 'fire' | 'heavy' | 'drummer';
export type EnemyType = 'light' | 'shield' | 'archer' | 'ram' | 'shaman' | 'elite' | 'boss';
export type DamageKind = 'physical' | 'pierce' | 'siege' | 'fire' | 'burn';

export interface Point {
  x: number;
  y: number;
}

export interface UnitLevelStats {
  range: number;
  interval: number;
  damage: number;
  shots?: number;
  splash?: number;
  burnDps?: number;
  burnDuration?: number;
  stun?: number;
  pierce?: boolean;
  bossBonus?: number;
  auraHaste?: number;
  auraRangeBonus?: number;
}

export interface UnitDef {
  id: UnitType;
  name: string;
  nickname: string;
  role: string;
  desc: string;
  cost: number;
  upgradeCosts: [number, number];
  levels: [UnitLevelStats, UnitLevelStats, UnitLevelStats];
  attackKind: 'bolt' | 'stone' | 'firepot' | 'heavy' | 'aura';
  color: string;
  accent: string;
  spriteKey: string;
  hotkey: string;
}

export interface EnemyDef {
  id: EnemyType;
  name: string;
  role: string;
  desc: string;
  hp: number;
  speed: number;
  armor: number;
  gateDamage: number;
  reward: number;
  radius: number;
  scale: number;
  isBoss?: boolean;
  fireWeak?: number;
  shootInterval?: number;
  shootRange?: number;
  shootStun?: number;
  healRange?: number;
  healPerSec?: number;
  auraInterval?: number;
  auraRange?: number;
  auraSpeed?: number;
  auraDuration?: number;
  enrageAt?: number;
  enrageSpeed?: number;
  counter?: string;
  spriteKey: string;
  color: string;
}

export interface WaveGroup {
  type: EnemyType;
  count: number;
  interval: number;
  delay: number;
}

export interface WaveDef {
  index: number;
  start: number;
  name: string;
  subtitle: string;
  groups: WaveGroup[];
  bonus: number;
  boss?: boolean;
}

export interface PadDef {
  x: number;
  y: number;
}

export interface Defender {
  id: number;
  type: UnitType;
  padIndex: number;
  x: number;
  y: number;
  level: number;
  cooldown: number;
  stunUntil: number;
  invested: number;
  kills: number;
  angle: number;
  lastShotAt: number;
  flashUntil: number;
  bornAt: number;
  currentHaste: number;
  currentRange: number;
}

export interface Enemy {
  id: number;
  type: EnemyType;
  wave: number;
  dist: number;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  radius: number;
  scale: number;
  armor: number;
  speed: number;
  baseSpeed: number;
  gateDamage: number;
  reward: number;
  dead: boolean;
  reachedGate: boolean;
  spawnAt: number;
  hitFlashUntil: number;
  slowUntil: number;
  slowFactor: number;
  speedUntil: number;
  speedFactor: number;
  stunUntil: number;
  burnUntil: number;
  burnDps: number;
  burnAcc: number;
  burnSource: number;
  shootCooldown: number;
  abilityCooldown: number;
  enraged: boolean;
  healAcc: number;
  burnFloat: number;
  lastDamageBy: number;
  lastDamageType: DamageKind;
}

export interface Projectile {
  id: number;
  kind: 'bolt' | 'stone' | 'firepot' | 'heavy';
  x: number;
  y: number;
  sx: number;
  sy: number;
  tx: number;
  ty: number;
  targetId: number | null;
  t: number;
  duration: number;
  speed: number;
  damage: number;
  splash: number;
  sourceType: UnitType;
  sourceId: number;
  level: number;
  stun: number;
  pierce: boolean;
  bossBonus: number;
  sourceX: number;
  sourceY: number;
  hit: boolean;
}

export interface GameEvent {
  type: string;
  [key: string]: any;
}

export type GameStatus = 'idle' | 'playing' | 'victory' | 'defeat';

export interface GameStats {
  kills: number;
  maxCombo: number;
  coinsEarned: number;
  coinsSpent: number;
  unitsDeployed: number;
  upgrades: number;
  warcryUses: number;
  bossDefeated: boolean;
  leaked: number;
  coinsRefunded: number;
}
