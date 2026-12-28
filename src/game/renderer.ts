import {
  ENEMIES,
  GATE,
  GATE as GATE_POINT,
  PADS,
  PATH_WIDTH,
  UNITS,
  WARCRY_ENEMY_SLOW,
  unitStats,
} from './config';
import { GAME_PATH } from './path';
import { AssetStore, assetUrl } from './assets';
import { ChibiEnemy, ChibiUnit, SPRITE_HEIGHTS, drawChibiEnemy, drawChibiUnit } from './chibi';
import type { GameEngine } from './engine';
import type { Defender, Enemy, GameEvent, Point, Projectile, UnitType } from './types';

const W = 390;
const H = 844;
const BACK_SCALE = 2;

export const FIELD_HEIGHTS: Record<string, number> = {
  unit_crossbow: 78,
  unit_catapult: 74,
  unit_fire: 78,
  unit_heavy: 84,
  unit_drummer: 80,
  enemy_light: 68,
  enemy_shield: 74,
  enemy_archer: 73,
  enemy_ram: 86,
  enemy_shaman: 86,
  enemy_elite: 82,
  enemy_boss: 148,
};

export interface RenderOptions {
  selectedCard: UnitType | null;
  selectedDefenderId: number | null;
  hoverPad: number | null;
  dragging?: boolean;
}

const DEFAULT_OPTIONS: RenderOptions = { selectedCard: null, selectedDefenderId: null, hoverPad: null };

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  g: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  shape: 'circle' | 'square' | 'spark' | 'smoke' | 'leaf' | 'plus';
  rot: number;
  vr: number;
  drag: number;
}

interface Floater {
  x: number;
  y: number;
  text: string;
  color: string;
  size: number;
  life: number;
  maxLife: number;
  vy: number;
  enemyId?: number;
  kind?: string;
  amount?: number;
  hits?: number;
  lastAt?: number;
}

interface Ring {
  x: number;
  y: number;
  r0: number;
  r1: number;
  life: number;
  maxLife: number;
  color: string;
  width: number;
  fill?: boolean;
}

interface FirePatch {
  x: number;
  y: number;
  radius: number;
  life: number;
  maxLife: number;
}

interface Timer {
  life: number;
  maxLife: number;
  color: string;
}

interface BossFallFx {
  x: number;
  y: number;
  life: number;
  maxLife: number;
}

interface Petal {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rot: number;
  vr: number;
  color: string;
  phase: number;
}

interface EnemyArrowFx {
  x: number;
  y: number;
  tx: number;
  ty: number;
  t: number;
  dur: number;
}

interface Torch {
  x: number;
  y: number;
  size: number;
  phase: number;
}

const TORCHES: Torch[] = [
  { x: 137, y: 711, size: 5, phase: 0.2 },
  { x: 253, y: 711, size: 5, phase: 1.4 },
  { x: 54, y: 398, size: 4, phase: 2.1 },
  { x: 298, y: 396, size: 4, phase: 0.9 },
  { x: 128, y: 594, size: 4, phase: 3.0 },
  { x: 348, y: 118, size: 4.5, phase: 1.8 },
];

const RIVER_POINTS: Point[] = [
  { x: 372, y: 288 },
  { x: 369, y: 360 },
  { x: 362, y: 440 },
  { x: 366, y: 520 },
  { x: 356, y: 600 },
  { x: 344, y: 676 },
  { x: 348, y: 748 },
  { x: 358, y: 810 },
  { x: 360, y: 846 },
];

function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0xffffffff;
  };
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function fillRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, fill: string): void {
  roundRect(ctx, x, y, w, h, r);
  ctx.fillStyle = fill;
  ctx.fill();
}

function strokeRound(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number, stroke: string, lw: number): void {
  roundRect(ctx, x, y, w, h, r);
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lw;
  ctx.stroke();
}

function tracePath(ctx: CanvasRenderingContext2D, path = GAME_PATH): void {
  ctx.beginPath();
  for (let i = 0; i < path.samples.length; i++) {
    const p = path.samples[i];
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
}

function makeRiverPath(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.moveTo(RIVER_POINTS[0].x, RIVER_POINTS[0].y);
  for (let i = 1; i < RIVER_POINTS.length - 1; i++) {
    const p = RIVER_POINTS[i];
    const n = RIVER_POINTS[i + 1];
    ctx.quadraticCurveTo(p.x, p.y, (p.x + n.x) / 2, (p.y + n.y) / 2);
  }
  const last = RIVER_POINTS[RIVER_POINTS.length - 1];
  ctx.lineTo(last.x, last.y);
}

function drawMountainRidge(ctx: CanvasRenderingContext2D, baseY: number, pts: [number, number][], fill: string): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], baseY);
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(pts[pts.length - 1][0], baseY);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
}

function paintPine(ctx: CanvasRenderingContext2D, x: number, y: number, h: number, tint = 0): void {
  const dark = ['#1f4f46', '#22594b', '#2b6550'][tint % 3];
  const mid = ['#2f7259', '#357a5d', '#3d8563'][tint % 3];
  const light = ['#5a9b72', '#5f9f76', '#6aa77c'][tint % 3];
  ctx.save();
  ctx.translate(x, y);
  // 树干
  fillRound(ctx, -3.5, -h * 0.28, 7, h * 0.3, 2.5, '#65452f');
  ctx.strokeStyle = '#2a2623';
  ctx.lineWidth = 1.8;
  roundRect(ctx, -3.5, -h * 0.28, 7, h * 0.3, 2.5);
  ctx.stroke();
  // 三层树冠
  const layers: [number, number, string][] = [
    [-h * 0.27, 0.48, dark],
    [-h * 0.52, 0.39, mid],
    [-h * 0.75, 0.29, light],
  ];
  for (const [cy, rw, col] of layers) {
    ctx.beginPath();
    ctx.moveTo(0, cy - h * 0.3);
    ctx.quadraticCurveTo(h * rw * 0.9, cy + h * 0.02, h * rw, cy + h * 0.13);
    ctx.quadraticCurveTo(h * rw * 0.45, cy + h * 0.17, 0, cy + h * 0.12);
    ctx.quadraticCurveTo(-h * rw * 0.45, cy + h * 0.17, -h * rw, cy + h * 0.13);
    ctx.quadraticCurveTo(-h * rw * 0.9, cy + h * 0.02, 0, cy - h * 0.3);
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 2.2;
    ctx.strokeStyle = '#213d39';
    ctx.stroke();
    // 高光
    ctx.globalAlpha = 0.35;
    ctx.beginPath();
    ctx.moveTo(-h * rw * 0.45, cy);
    ctx.quadraticCurveTo(-h * rw * 0.2, cy - h * 0.15, 0, cy - h * 0.2);
    ctx.strokeStyle = '#c6e6b5';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function paintBush(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, tint = 0, flower?: string): void {
  const cols = ['#356f57', '#3f8161', '#56a072'];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.ellipse(0, 0, 16, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(22,42,38,0.25)';
  ctx.fill();
  const blobs: [number, number, number, string][] = [
    [-10, -4, 9, cols[tint % 3]],
    [0, -8, 12, cols[(tint + 2) % 3]],
    [11, -4, 9, cols[(tint + 1) % 3]],
    [-3, -3, 8, cols[(tint + 1) % 3]],
  ];
  for (const [bx, by, r, c] of blobs) {
    ctx.beginPath();
    ctx.arc(bx, by, r, 0, Math.PI * 2);
    ctx.fillStyle = c;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#25443e';
    ctx.stroke();
  }
  ctx.globalAlpha = 0.35;
  ctx.beginPath();
  ctx.arc(-4, -12, 5, Math.PI, Math.PI * 1.8);
  ctx.strokeStyle = '#bfe3ae';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.globalAlpha = 1;
  if (flower) {
    const pts: [number, number][] = [[-8, -10], [3, -15], [10, -7], [-1, -4]];
    for (const [fx, fy] of pts) {
      ctx.beginPath();
      ctx.arc(fx, fy, 1.8, 0, Math.PI * 2);
      ctx.fillStyle = flower;
      ctx.fill();
    }
  }
  ctx.restore();
}

function paintRock(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, tint = 0): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.ellipse(0, 0, 13, 4, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(20,40,38,0.25)';
  ctx.fill();
  const cols = ['#718278', '#8b9990', '#5e726a'];
  ctx.beginPath();
  ctx.moveTo(-11, 0);
  ctx.quadraticCurveTo(-12, -9, -5, -12);
  ctx.quadraticCurveTo(3, -16, 8, -8);
  ctx.quadraticCurveTo(14, -4, 11, 0);
  ctx.closePath();
  ctx.fillStyle = cols[tint % 3];
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#2d3f3c';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-5, -12);
  ctx.quadraticCurveTo(-1, -9, -3, -3);
  ctx.strokeStyle = 'rgba(231,241,230,0.45)';
  ctx.lineWidth = 1.8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function paintYurt(ctx: CanvasRenderingContext2D, x: number, y: number, s = 1, banner = false): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  // 阴影
  ctx.beginPath();
  ctx.ellipse(0, 1, 24, 6, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(18,36,34,0.28)';
  ctx.fill();
  // 毡帐主体
  ctx.beginPath();
  ctx.moveTo(-20, 0);
  ctx.quadraticCurveTo(-22, -17, -10, -22);
  ctx.quadraticCurveTo(0, -25, 10, -22);
  ctx.quadraticCurveTo(22, -17, 20, 0);
  ctx.closePath();
  ctx.fillStyle = '#e8d6b0';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = '#3a322d';
  ctx.stroke();
  // 顶饰
  ctx.beginPath();
  ctx.arc(0, -23, 6, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#b34032';
  ctx.fill();
  ctx.stroke();
  // 门
  fillRound(ctx, -6, -13, 12, 14, 4, '#8a4a32');
  ctx.strokeStyle = '#3a2b26';
  ctx.lineWidth = 1.8;
  roundRect(ctx, -6, -13, 12, 14, 4);
  ctx.stroke();
  // 纹饰
  ctx.beginPath();
  ctx.moveTo(-15, -13);
  ctx.quadraticCurveTo(0, -9, 15, -13);
  ctx.strokeStyle = '#b34032';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10, -20);
  ctx.quadraticCurveTo(0, -16, 10, -20);
  ctx.strokeStyle = '#c79a4e';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  if (banner) {
    ctx.beginPath();
    ctx.moveTo(-27, -3);
    ctx.lineTo(-27, -30);
    ctx.lineTo(-40, -26);
    ctx.lineTo(-27, -21);
    ctx.closePath();
    ctx.fillStyle = '#b23a35';
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#3a2b26';
    ctx.stroke();
  }
  ctx.restore();
}

function paintGatehouse(ctx: CanvasRenderingContext2D): void {
  // ---- 城墙 ----
  const wallGrad = ctx.createLinearGradient(0, 690, 0, 844);
  wallGrad.addColorStop(0, '#677873');
  wallGrad.addColorStop(0.5, '#52635f');
  wallGrad.addColorStop(1, '#394947');
  ctx.fillStyle = wallGrad;
  ctx.fillRect(0, 700, 160, 144);
  ctx.fillRect(230, 700, 160, 144);
  // 城墙砖纹
  const rand = rng(77);
  ctx.lineWidth = 1.4;
  for (let row = 0; row < 8; row++) {
    const y = 708 + row * 18;
    ctx.strokeStyle = 'rgba(25,37,36,0.42)';
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(160, y);
    ctx.moveTo(230, y);
    ctx.lineTo(390, y);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(214,229,215,0.16)';
    ctx.beginPath();
    ctx.moveTo(0, y + 1.5);
    ctx.lineTo(160, y + 1.5);
    ctx.moveTo(230, y + 1.5);
    ctx.lineTo(390, y + 1.5);
    ctx.stroke();
    for (let c = 0; c < 7; c++) {
      const x1 = row % 2 === 0 ? c * 28 + 8 : c * 28 - 6;
      if (x1 > 0 && x1 < 158) {
        ctx.beginPath();
        ctx.moveTo(x1, y);
        ctx.lineTo(x1, y + 18);
        ctx.stroke();
      }
      const x2 = 230 + (row % 2 === 0 ? c * 28 - 5 : c * 28 + 9);
      if (x2 > 230 && x2 < 390) {
        ctx.beginPath();
        ctx.moveTo(x2, y);
        ctx.lineTo(x2, y + 18);
        ctx.stroke();
      }
    }
    // 青苔
    if (rand() > 0.55) {
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = '#6b9c6a';
      ctx.beginPath();
      ctx.ellipse(rand() * 150, y + 4 + rand() * 8, 12 + rand() * 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(240 + rand() * 140, y + 6, 10 + rand() * 10, 3, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
  // 垛口
  for (let x = 4; x < 158; x += 26) {
    fillRound(ctx, x, 688, 16, 15, 2, '#6a7b75');
    ctx.strokeStyle = '#263633';
    ctx.lineWidth = 2;
    roundRect(ctx, x, 688, 16, 15, 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(214,229,215,0.25)';
    ctx.fillRect(x + 2, 690, 12, 2);
  }
  for (let x = 232; x < 386; x += 26) {
    if (x + 16 > 386) break;
    fillRound(ctx, x, 688, 16, 15, 2, '#6a7b75');
    ctx.strokeStyle = '#263633';
    ctx.lineWidth = 2;
    roundRect(ctx, x, 688, 16, 15, 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(214,229,215,0.25)';
    ctx.fillRect(x + 2, 690, 12, 2);
  }
  // 城墙外轮廓
  ctx.strokeStyle = '#253331';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 700);
  ctx.lineTo(164, 700);
  ctx.moveTo(226, 700);
  ctx.lineTo(390, 700);
  ctx.stroke();

  // ---- 两侧角楼 ----
  for (const side of [0, 1]) {
    const cx = side === 0 ? 34 : 356;
    const baseY = 704;
    fillRound(ctx, cx - 22, baseY - 34, 44, 54, 3, '#657671');
    ctx.strokeStyle = '#243230';
    ctx.lineWidth = 2.4;
    roundRect(ctx, cx - 22, baseY - 34, 44, 54, 3);
    ctx.stroke();
    // 角楼垛口
    for (let k = 0; k < 3; k++) {
      fillRound(ctx, cx - 22 + k * 16, baseY - 44, 12, 12, 2, '#74857f');
      ctx.strokeStyle = '#243230';
      ctx.lineWidth = 1.8;
      roundRect(ctx, cx - 22 + k * 16, baseY - 44, 12, 12, 2);
      ctx.stroke();
    }
    // 角楼屋顶
    ctx.beginPath();
    ctx.moveTo(cx - 27, baseY - 42);
    ctx.quadraticCurveTo(cx - 18, baseY - 54, cx, baseY - 64);
    ctx.quadraticCurveTo(cx + 18, baseY - 54, cx + 27, baseY - 42);
    ctx.closePath();
    ctx.fillStyle = '#a63a31';
    ctx.fill();
    ctx.strokeStyle = '#342426';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - 16, baseY - 47);
    ctx.quadraticCurveTo(cx, baseY - 58, cx + 16, baseY - 47);
    ctx.strokeStyle = '#e1955a';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    // 角楼窗
    fillRound(ctx, cx - 5, baseY - 20, 10, 14, 4, '#2c3336');
    ctx.strokeStyle = '#f6c453';
    ctx.lineWidth = 1.3;
    roundRect(ctx, cx - 5, baseY - 20, 10, 14, 4);
    ctx.stroke();
  }

  // ---- 城门基座 ----
  const g2 = ctx.createLinearGradient(0, 700, 0, 770);
  g2.addColorStop(0, '#7f8e86');
  g2.addColorStop(1, '#53635f');
  ctx.fillStyle = g2;
  fillRound(ctx, 158, 700, 74, 90, 4, '#7a8981');
  ctx.strokeStyle = '#253331';
  ctx.lineWidth = 2.8;
  roundRect(ctx, 158, 700, 74, 90, 4);
  ctx.stroke();
  // 基座砖纹
  ctx.strokeStyle = 'rgba(20,32,31,0.32)';
  ctx.lineWidth = 1.3;
  for (let y = 716; y < 756; y += 11) {
    ctx.beginPath();
    ctx.moveTo(159, y);
    ctx.lineTo(231, y);
    ctx.stroke();
  }
  for (let x = 172; x < 230; x += 15) {
    ctx.beginPath();
    ctx.moveTo(x, 702);
    ctx.lineTo(x, 712);
    ctx.stroke();
  }
  // 城门洞（拱形）
  ctx.beginPath();
  ctx.moveTo(174, 760);
  ctx.lineTo(174, 726);
  ctx.quadraticCurveTo(195, 700, 216, 726);
  ctx.lineTo(216, 760);
  ctx.closePath();
  ctx.fillStyle = '#211d24';
  ctx.fill();
  ctx.strokeStyle = '#1e2426';
  ctx.lineWidth = 3;
  ctx.stroke();
  // 城门木板
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(174, 760);
  ctx.lineTo(174, 726);
  ctx.quadraticCurveTo(195, 700, 216, 726);
  ctx.lineTo(216, 760);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = '#6d4931';
  ctx.fillRect(174, 710, 42, 52);
  ctx.strokeStyle = '#4c3020';
  ctx.lineWidth = 1.8;
  for (let x = 180; x < 216; x += 7) {
    ctx.beginPath();
    ctx.moveTo(x, 710);
    ctx.lineTo(x, 760);
    ctx.stroke();
  }
  ctx.strokeStyle = '#2b2628';
  ctx.lineWidth = 2.4;
  for (const y of [727, 740, 752]) {
    ctx.beginPath();
    ctx.moveTo(174, y);
    ctx.lineTo(216, y);
    ctx.stroke();
  }
  ctx.fillStyle = '#f6c453';
  for (const y of [727, 740, 752]) {
    for (const x of [181, 194, 207]) {
      ctx.beginPath();
      ctx.arc(x, y, 1.7, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 半开的门缝
  ctx.fillStyle = 'rgba(25,20,24,0.55)';
  ctx.fillRect(192, 712, 5, 48);
  ctx.restore();

  // 匾额
  fillRound(ctx, 176, 706, 38, 13, 3, '#31251f');
  ctx.strokeStyle = '#f6c453';
  ctx.lineWidth = 1.4;
  roundRect(ctx, 176, 706, 38, 13, 3);
  ctx.stroke();
  ctx.fillStyle = '#ffe29a';
  ctx.font = 'bold 9px "KaiTi","STKaiti","Songti SC",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('钓鱼城', 195, 713);

  // ---- 城楼屋顶 ----
  // 下层屋檐
  ctx.beginPath();
  ctx.moveTo(128, 704);
  ctx.quadraticCurveTo(136, 698, 152, 694);
  ctx.lineTo(238, 694);
  ctx.quadraticCurveTo(254, 698, 262, 704);
  ctx.quadraticCurveTo(246, 702, 230, 704);
  ctx.lineTo(160, 704);
  ctx.quadraticCurveTo(144, 702, 128, 704);
  ctx.closePath();
  const roof1 = ctx.createLinearGradient(0, 694, 0, 706);
  roof1.addColorStop(0, '#c34534');
  roof1.addColorStop(1, '#8f2a2b');
  ctx.fillStyle = roof1;
  ctx.fill();
  ctx.strokeStyle = '#332326';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 主屋面
  ctx.beginPath();
  ctx.moveTo(146, 697);
  ctx.quadraticCurveTo(160, 682, 174, 668);
  ctx.lineTo(216, 668);
  ctx.quadraticCurveTo(230, 682, 244, 697);
  ctx.closePath();
  const roof2 = ctx.createLinearGradient(0, 666, 0, 701);
  roof2.addColorStop(0, '#d85a3c');
  roof2.addColorStop(0.5, '#ba3c32');
  roof2.addColorStop(1, '#922a2e');
  ctx.fillStyle = roof2;
  ctx.fill();
  ctx.strokeStyle = '#332326';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  // 瓦楞
  ctx.strokeStyle = 'rgba(72,24,28,0.55)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    const topX = 178 + t * 34;
    const botX = 152 + t * 84;
    ctx.beginPath();
    ctx.moveTo(topX, 670);
    ctx.quadraticCurveTo((topX + botX) / 2, 686, botX, 696);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(255,200,138,0.35)';
  ctx.lineWidth = 1.4;
  for (let i = 0; i < 6; i++) {
    const t = (i + 0.5) / 6;
    const topX = 179 + t * 32;
    const botX = 155 + t * 78;
    ctx.beginPath();
    ctx.moveTo(topX, 672);
    ctx.quadraticCurveTo((topX + botX) / 2, 687, botX, 696);
    ctx.stroke();
  }
  // 屋脊与翘角
  ctx.strokeStyle = '#f6c453';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(168, 668);
  ctx.quadraticCurveTo(195, 662, 222, 668);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(128, 704);
  ctx.quadraticCurveTo(124, 700, 122, 694);
  ctx.moveTo(262, 704);
  ctx.quadraticCurveTo(266, 700, 268, 694);
  ctx.stroke();
  ctx.fillStyle = '#f6c453';
  for (const x of [168, 195, 222]) {
    ctx.beginPath();
    ctx.arc(x, x === 195 ? 664 : 667, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // 小旗
  ctx.strokeStyle = '#4a3428';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(195, 662);
  ctx.lineTo(195, 650);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(196, 651);
  ctx.lineTo(208, 655);
  ctx.lineTo(196, 659);
  ctx.closePath();
  ctx.fillStyle = '#e85743';
  ctx.fill();
}

function paintStaticScene(ctx: CanvasRenderingContext2D): void {
  const rand = rng(1259);

  // ---------- 天空与远山 ----------
  const sky = ctx.createLinearGradient(0, 0, 0, 180);
  sky.addColorStop(0, '#f6e4b5');
  sky.addColorStop(0.45, '#cfe8d3');
  sky.addColorStop(1, '#93c9b4');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, 190);

  const sun = ctx.createRadialGradient(322, 50, 4, 322, 50, 58);
  sun.addColorStop(0, 'rgba(255,246,205,0.95)');
  sun.addColorStop(0.35, 'rgba(255,221,150,0.5)');
  sun.addColorStop(1, 'rgba(255,221,150,0)');
  ctx.fillStyle = sun;
  ctx.fillRect(250, 0, 140, 130);
  ctx.beginPath();
  ctx.arc(322, 48, 22, 0, Math.PI * 2);
  ctx.fillStyle = '#fff2c9';
  ctx.fill();

  // 云
  const drawCloud = (x: number, y: number, s: number, alpha: number) => {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.ellipse(x, y, 26 * s, 8 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x - 17 * s, y + 3 * s, 14 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 19 * s, y + 2 * s, 16 * s, 6 * s, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#fffaf0';
    ctx.fill();
    ctx.globalAlpha = 1;
  };
  drawCloud(58, 42, 1.1, 0.75);
  drawCloud(188, 30, 0.85, 0.55);
  drawCloud(292, 85, 0.75, 0.45);

  drawMountainRidge(
    ctx,
    190,
    [
      [-10, 128],
      [22, 96],
      [48, 112],
      [78, 84],
      [106, 110],
      [138, 92],
      [170, 116],
      [206, 86],
      [240, 108],
      [270, 82],
      [300, 102],
      [330, 70],
      [356, 96],
      [384, 78],
      [400, 90],
    ],
    '#86b4a4',
  );
  drawMountainRidge(
    ctx,
    200,
    [
      [-10, 150],
      [30, 124],
      [60, 138],
      [100, 112],
      [132, 136],
      [168, 120],
      [204, 142],
      [242, 118],
      [280, 136],
      [318, 114],
      [350, 130],
      [400, 112],
    ],
    '#5e9484',
  );
  // 山间雾带
  const mist = ctx.createLinearGradient(0, 105, 0, 160);
  mist.addColorStop(0, 'rgba(255,248,228,0)');
  mist.addColorStop(0.5, 'rgba(255,248,228,0.34)');
  mist.addColorStop(1, 'rgba(255,248,228,0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, 100, W, 70);

  // ---------- 山地主体 ----------
  const ground = ctx.createLinearGradient(0, 90, 0, 844);
  ground.addColorStop(0, '#77aa86');
  ground.addColorStop(0.28, '#5b9275');
  ground.addColorStop(0.62, '#3f7a62');
  ground.addColorStop(1, '#295a52');
  ctx.beginPath();
  ctx.moveTo(0, 86);
  ctx.bezierCurveTo(38, 60, 86, 64, 132, 96);
  ctx.bezierCurveTo(174, 122, 228, 116, 276, 96);
  ctx.bezierCurveTo(318, 80, 356, 86, 390, 76);
  ctx.lineTo(390, 844);
  ctx.lineTo(0, 844);
  ctx.closePath();
  ctx.fillStyle = ground;
  ctx.fill();

  // 山体起伏明暗
  ctx.globalAlpha = 0.2;
  ctx.fillStyle = '#cbe3a9';
  ctx.beginPath();
  ctx.moveTo(0, 92);
  ctx.bezierCurveTo(38, 66, 86, 70, 132, 100);
  ctx.bezierCurveTo(174, 124, 228, 118, 276, 100);
  ctx.bezierCurveTo(318, 86, 356, 90, 390, 82);
  ctx.lineTo(390, 102);
  ctx.bezierCurveTo(340, 118, 300, 118, 256, 134);
  ctx.bezierCurveTo(190, 156, 140, 130, 92, 112);
  ctx.bezierCurveTo(55, 98, 25, 104, 0, 124);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 0.15;
  ctx.fillStyle = '#143f3c';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath();
    ctx.ellipse(60 + i * 68, 230 + (i % 2) * 34, 90, 26, -0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // 草地颗粒与草簇
  for (let i = 0; i < 230; i++) {
    const x = rand() * W;
    const y = 110 + rand() * 640;
    const bright = rand() > 0.5;
    ctx.globalAlpha = 0.16 + rand() * 0.22;
    ctx.fillStyle = bright ? '#bfe0a3' : '#1b4e44';
    ctx.beginPath();
    ctx.ellipse(x, y, 1.2 + rand() * 2.4, 0.8 + rand() * 1.2, rand() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 小草丛
  for (let i = 0; i < 36; i++) {
    const x = 8 + rand() * 374;
    const y = 116 + rand() * 610;
    // 避开道路与棋位附近
    if (GAME_PATH.distanceTo(x, y) < 32) continue;
    const col = rand() > 0.5 ? '#7fb588' : '#9bc790';
    ctx.strokeStyle = col;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 1.6;
    ctx.lineCap = 'round';
    for (let k = -1; k <= 1; k++) {
      ctx.beginPath();
      ctx.moveTo(x + k * 2.5, y);
      ctx.quadraticCurveTo(x + k * 5, y - 5, x + k * 5.5 + (rand() - 0.5) * 3, y - 8 - rand() * 3);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // 两侧山崖
  ctx.fillStyle = '#2f5f56';
  ctx.beginPath();
  ctx.moveTo(0, 260);
  ctx.bezierCurveTo(16, 300, 12, 360, 0, 420);
  ctx.lineTo(0, 760);
  ctx.bezierCurveTo(20, 720, 22, 660, 14, 610);
  ctx.bezierCurveTo(28, 540, 14, 460, 22, 400);
  ctx.bezierCurveTo(26, 350, 20, 300, 0, 260);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#386e60';
  ctx.beginPath();
  ctx.moveTo(390, 300);
  ctx.bezierCurveTo(378, 350, 384, 400, 390, 440);
  ctx.lineTo(390, 650);
  ctx.bezierCurveTo(376, 610, 380, 500, 386, 450);
  ctx.closePath();
  ctx.fill();

  // ---------- 河流 ----------
  ctx.lineCap = 'round';
  makeRiverPath(ctx);
  ctx.strokeStyle = '#1e4d51';
  ctx.lineWidth = 46;
  ctx.stroke();
  makeRiverPath(ctx);
  ctx.strokeStyle = '#2f7f89';
  ctx.lineWidth = 39;
  ctx.stroke();
  makeRiverPath(ctx);
  ctx.strokeStyle = '#3aa0aa';
  ctx.lineWidth = 31;
  ctx.stroke();
  makeRiverPath(ctx);
  ctx.strokeStyle = 'rgba(124,218,214,0.55)';
  ctx.lineWidth = 12;
  ctx.stroke();
  // 河岸石
  const bankRocks: [number, number, number][] = [
    [344, 310, 0.8],
    [346, 384, 0.65],
    [339, 466, 0.9],
    [344, 542, 0.6],
    [333, 616, 0.85],
    [369, 685, 0.7],
    [331, 716, 0.75],
  ];
  for (const [x, y, s] of bankRocks) paintRock(ctx, x, y, s, Math.floor(x) % 3);

  // ---------- 敌军营地（顶部） ----------
  paintYurt(ctx, 348, 96, 0.95, true);
  paintYurt(ctx, 366, 144, 0.72, false);
  // 营火
  ctx.beginPath();
  ctx.ellipse(336, 133, 10, 3.5, 0, 0, Math.PI * 2);
  ctx.fillStyle = '#634435';
  ctx.fill();
  fillRound(ctx, 328, 126, 16, 5, 2.5, '#7a5138');
  // 栅栏
  ctx.strokeStyle = '#6d4a32';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const x = 314 + i * 9;
    ctx.beginPath();
    ctx.moveTo(x, 160);
    ctx.lineTo(x + 1.5, 146 + (i % 2) * 3);
    ctx.stroke();
  }
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(313, 154);
  ctx.lineTo(363, 152);
  ctx.stroke();
  // 投石与拒马
  paintBush(ctx, 76, 82, 0.8, 2);
  // 顶部旗帜
  const flagPosts: [number, number, number][] = [
    [112, 92, 26],
    [232, 108, 22],
  ];
  for (const [x, y, len] of flagPosts) {
    ctx.strokeStyle = '#5b3b2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - len);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 1, y - len);
    ctx.lineTo(x + 21, y - len + 6);
    ctx.lineTo(x + 1, y - len + 13);
    ctx.closePath();
    ctx.fillStyle = '#b23a35';
    ctx.fill();
    ctx.strokeStyle = '#3a2727';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }

  // ---------- 松树、灌木、岩石 ----------
  paintPine(ctx, 28, 152, 58, 0);
  paintPine(ctx, 366, 232, 48, 1);
  paintPine(ctx, 24, 430, 54, 2);
  paintPine(ctx, 326, 520, 44, 0);
  paintPine(ctx, 304, 706, 56, 1);
  paintPine(ctx, 38, 736, 58, 2);
  paintBush(ctx, 84, 92, 0.9, 1);
  paintBush(ctx, 300, 82, 0.85, 2);
  paintBush(ctx, 58, 512, 0.95, 0, '#ffe29a');
  paintBush(ctx, 280, 592, 0.8, 1, '#ffb3a7');
  paintBush(ctx, 168, 716, 0.9, 0);
  paintBush(ctx, 352, 386, 0.75, 2);
  paintRock(ctx, 352, 360, 1.0, 1);
  paintRock(ctx, 228, 112, 0.8, 0);
  paintRock(ctx, 110, 120, 0.7, 2);
  paintRock(ctx, 60, 470, 0.75, 0);
  paintRock(ctx, 190, 540, 0.7, 1);
  paintRock(ctx, 330, 650, 0.85, 2);

  // 花丛
  const flowers = ['#fff0b8', '#ffb7c9', '#ffe08a', '#ccefff'];
  for (let i = 0; i < 16; i++) {
    const x = 12 + rand() * 366;
    const y = 150 + rand() * 560;
    if (GAME_PATH.distanceTo(x, y) < 34) continue;
    if (PADS.some((p) => Math.hypot(p.x - x, p.y - y) < 30)) continue;
    ctx.fillStyle = flowers[Math.floor(rand() * flowers.length)];
    ctx.globalAlpha = 0.85;
    ctx.beginPath();
    ctx.arc(x, y, 1.8, 0, Math.PI * 2);
    ctx.arc(x + 4, y - 2, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // ---------- 山路 ----------
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  tracePath(ctx);
  ctx.strokeStyle = 'rgba(24,36,35,0.55)';
  ctx.lineWidth = PATH_WIDTH + 12;
  ctx.stroke();
  tracePath(ctx);
  ctx.strokeStyle = '#6b503a';
  ctx.lineWidth = PATH_WIDTH + 5;
  ctx.stroke();
  tracePath(ctx);
  ctx.strokeStyle = '#9b7c5c';
  ctx.lineWidth = PATH_WIDTH;
  ctx.stroke();
  tracePath(ctx);
  ctx.strokeStyle = '#c5a982';
  ctx.lineWidth = PATH_WIDTH - 7;
  ctx.stroke();
  tracePath(ctx);
  ctx.strokeStyle = 'rgba(243,225,189,0.35)';
  ctx.lineWidth = 9;
  ctx.stroke();

  // 石板
  const stoneCols = ['#d6be98', '#bea27d', '#ccb18b', '#b59772', '#dcc6a2'];
  for (let d = 10; d < GAME_PATH.length - 6; d += 14) {
    const p = GAME_PATH.sample(d);
    const perp = { x: -Math.sin(p.angle), y: Math.cos(p.angle) };
    const off = (rand() - 0.5) * 22;
    const sx = p.x + perp.x * off;
    const sy = p.y + perp.y * off;
    const w = 8 + rand() * 4;
    const h = 5 + rand() * 2.5;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(p.angle + (rand() - 0.5) * 0.5);
    roundRect(ctx, -w / 2, -h / 2, w, h, 2.2);
    ctx.fillStyle = stoneCols[Math.floor(rand() * stoneCols.length)];
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = 'rgba(74,51,36,0.34)';
    ctx.stroke();
    ctx.globalAlpha = 0.45;
    ctx.beginPath();
    ctx.moveTo(-w / 2 + 2, -h / 2 + 1.5);
    ctx.lineTo(w / 2 - 3, -h / 2 + 1.5);
    ctx.strokeStyle = '#fff0d2';
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.restore();
  }
  // 路缘碎石
  for (let d = 6; d < GAME_PATH.length; d += 23) {
    const p = GAME_PATH.sample(d);
    const perp = { x: -Math.sin(p.angle), y: Math.cos(p.angle) };
    const side = rand() > 0.5 ? 1 : -1;
    const dist = PATH_WIDTH / 2 + 2 + rand() * 4;
    const x = p.x + perp.x * dist * side;
    const y = p.y + perp.y * dist * side;
    ctx.beginPath();
    ctx.ellipse(x, y, 3 + rand() * 2.5, 2 + rand(), p.angle, 0, Math.PI * 2);
    ctx.fillStyle = rand() > 0.5 ? '#b89d78' : '#8f7c63';
    ctx.fill();
  }
  // 入口木牌
  ctx.save();
  ctx.translate(118, 158);
  ctx.rotate(0.08);
  fillRound(ctx, -10, -26, 5, 28, 2, '#6d4a32');
  ctx.strokeStyle = '#3b2b22';
  ctx.lineWidth = 1.8;
  roundRect(ctx, -10, -26, 5, 28, 2);
  ctx.stroke();
  fillRound(ctx, -22, -34, 38, 16, 4, '#9b744b');
  ctx.strokeStyle = '#3b2b22';
  ctx.lineWidth = 2;
  roundRect(ctx, -22, -34, 38, 16, 4);
  ctx.stroke();
  ctx.fillStyle = '#3b2b22';
  ctx.font = 'bold 8px "KaiTi","STKaiti",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('钓鱼城', -3, -25);
  ctx.restore();

  // ---------- 城门与城楼 ----------
  paintGatehouse(ctx);

  // 城头大旗
  const wallFlags: [number, number, number][] = [
    [16, 655, 50],
    [374, 655, 50],
  ];
  for (const [x, y, len] of wallFlags) {
    ctx.strokeStyle = '#4a3428';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - len);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x, y - len + 2);
    ctx.quadraticCurveTo(x + 16, y - len + 5, x + 22, y - len + 12);
    ctx.lineTo(x + 14, y - len + 20);
    ctx.lineTo(x, y - len + 18);
    ctx.closePath();
    ctx.fillStyle = '#d94b3b';
    ctx.fill();
    ctx.strokeStyle = '#3a2727';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#ffe29a';
    ctx.font = 'bold 10px "KaiTi","STKaiti",serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('守', x + 9, y - len + 12);
  }

  // 近景暗角/雾
  const baseShade = ctx.createLinearGradient(0, 640, 0, 844);
  baseShade.addColorStop(0, 'rgba(13,32,34,0)');
  baseShade.addColorStop(1, 'rgba(11,27,31,0.4)');
  ctx.fillStyle = baseShade;
  ctx.fillRect(0, 640, W, 204);
}

/**
 * Canvas 2D 战场渲染器。场景静态部分只画一次，动态层每帧重绘。
 */
export class BattleRenderer {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly assets: AssetStore;
  private staticBg: HTMLCanvasElement;
  private particles: Particle[] = [];
  private floaters: Floater[] = [];
  private rings: Ring[] = [];
  private firePatches: FirePatch[] = [];
  private enemyArrows: EnemyArrowFx[] = [];
  private damageFloaters = new Map<number, Floater>();
  private bossFall: BossFallFx | null = null;
  private coinAccum = 0;
  private coinFlushAt = 0;
  private coinX = 0;
  private coinY = 0;
  private petals: Petal[] = [];
  private shake = 0;
  private flash: Timer | null = null;
  private warcryKick = 0;
  private gateFlash = 0;
  private lowGatePulse = 0;
  private time = 0;
  private frame = 0;
  private ambRand = rng(31415);

  constructor(canvas: HTMLCanvasElement, assets: AssetStore) {
    this.canvas = canvas;
    this.assets = assets;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas 2D 不可用');
    this.ctx = ctx;
    canvas.width = W * BACK_SCALE;
    canvas.height = H * BACK_SCALE;

    const bg = document.createElement('canvas');
    bg.width = W * BACK_SCALE;
    bg.height = H * BACK_SCALE;
    const bctx = bg.getContext('2d');
    if (bctx) {
      bctx.scale(BACK_SCALE, BACK_SCALE);
      paintStaticScene(bctx);
    }
    this.staticBg = bg;

    for (let i = 0; i < 22; i++) {
      this.petals.push({
        x: this.ambRand() * W,
        y: this.ambRand() * H,
        vx: -8 - this.ambRand() * 14,
        vy: 10 + this.ambRand() * 16,
        size: 2.2 + this.ambRand() * 2.6,
        rot: this.ambRand() * Math.PI * 2,
        vr: (this.ambRand() - 0.5) * 2.4,
        color: ['#f6c453', '#f3b071', '#e8a087', '#fbe6b0', '#c5dfae'][Math.floor(this.ambRand() * 5)],
        phase: this.ambRand() * Math.PI * 2,
      });
    }
  }

  resetEffects(): void {
    this.particles = [];
    this.floaters = [];
    this.rings = [];
    this.firePatches = [];
    this.enemyArrows = [];
    this.damageFloaters.clear();
    this.bossFall = null;
    this.coinAccum = 0;
    this.coinFlushAt = 0;
    this.shake = 0;
    this.flash = null;
    this.warcryKick = 0;
    this.gateFlash = 0;
    this.lowGatePulse = 0;
  }

  // ============================ 事件 → 特效 ============================

  handleEvents(events: GameEvent[]): void {
    for (const ev of events) this.handleEvent(ev);
  }

  private handleEvent(ev: GameEvent): void {
    switch (ev.type) {
      case 'impact':
        this.onImpact(ev);
        break;
      case 'damage':
        this.addDamageFloater(ev);
        break;
      case 'shot':
        this.onShot(ev);
        break;
      case 'death':
        this.onDeath(ev);
        break;
      case 'gateHit':
        this.onGateHit(ev);
        break;
      case 'waveStart':
        if (ev.boss) {
          this.flash = { life: 0.35, maxLife: 0.35, color: 'rgba(176,38,34,0.35)' };
          this.shake = Math.max(this.shake, 4);
        }
        break;
      case 'bossSpawn':
        this.flash = { life: 0.45, maxLife: 0.45, color: 'rgba(164,32,30,0.4)' };
        this.shake = Math.max(this.shake, 6);
        break;
      case 'bossAura':
        this.addRing(ev.x, ev.y, 22, (ev.radius ?? 120) * 1.05, 0.55, 'rgba(255,96,74,0.8)', 4);
        this.addFloater(ev.x, ev.y - 74, '铁蹄如潮！', '#ffb09a', 12, 1.1);
        break;
      case 'bossEnrage':
        this.flash = { life: 0.4, maxLife: 0.4, color: 'rgba(206,46,38,0.34)' };
        this.shake = Math.max(this.shake, 5);
        this.addFloater(ev.x, ev.y - 90, '大汗暴怒！', '#ff8a6e', 16, 1.3);
        this.addRing(ev.x, ev.y - 40, 18, 124, 0.62, 'rgba(255,104,74,0.92)', 4);
        this.spawnBurst(ev.x, ev.y - 50, 14, ['#ff5b47', '#ffd166', '#ff9a5a'], { speed: 150, life: 0.6, size: 4 });
        break;
      case 'enemyShot':
        // 箭的实际飞行时长由引擎给出，落点与击晕结算严格对齐
        this.enemyArrows.push({ x: ev.x, y: ev.y, tx: ev.tx, ty: ev.ty, t: 0, dur: Math.max(0.12, Number(ev.duration ?? 0.28)) });
        break;
      case 'stun':
        this.addRing(ev.x, ev.y, 8, 26, 0.35, 'rgba(255,225,120,0.85)', 2.5);
        this.spawnBurst(ev.x, ev.y, 4, ['#ffe27a', '#fff4cf'], { speed: 55, life: 0.35, size: 2 });
        break;
      case 'healPulse':
        this.addRing(ev.x, ev.y, 10, ev.radius ?? 80, 0.7, 'rgba(112,236,176,0.7)', 2.5);
        this.spawnHealPlus(ev.x, ev.y + 20, (ev.radius ?? 80) * 0.72);
        break;
      case 'combo':
        this.addFloater(GATE.x + 56, GATE.y - 120, `连破 ×${ev.count}`, '#ffd166', 14, 1.1);
        break;
      case 'deploy':
        this.addRing(ev.x, ev.y, 8, 34, 0.45, 'rgba(255,231,160,0.9)', 3);
        this.spawnBurst(ev.x, ev.y - 16, 8, ['#ffe9a9', '#ffffff', '#f6c453'], { speed: 80, life: 0.45, size: 2.4 });
        break;
      case 'upgrade':
        this.addRing(ev.x, ev.y, 10, 42, 0.55, 'rgba(255,220,120,0.95)', 3.5);
        this.spawnBurst(ev.x, ev.y - 26, 12, ['#ffe9a9', '#fff6d9', '#f6c453'], { speed: 110, life: 0.6, size: 2.8 });
        this.addFloater(ev.x, ev.y - 70, '升级！', '#ffe29a', 14, 0.9);
        break;
      case 'sell':
        this.addRing(ev.x, ev.y, 10, 30, 0.35, 'rgba(224,236,220,0.8)', 2.5);
        this.spawnSmoke(ev.x, ev.y - 14, 5);
        break;
      case 'warcry':
        this.warcryKick = 1;
        this.addRing(ev.x, ev.y, 20, 380, 0.75, 'rgba(255,214,110,0.9)', 5);
        this.addRing(ev.x, ev.y, 10, 240, 0.5, 'rgba(255,244,200,0.75)', 3);
        this.spawnBurst(ev.x, ev.y, 18, ['#ffd166', '#fff1c2', '#ff9d52'], { speed: 200, life: 0.7, size: 3.4 });
        this.addFloater(ev.x, ev.y - 68, '擂鼓助威！', '#ffe9a6', 18, 1.25);
        break;
      case 'finalPush':
        this.flash = { life: 0.5, maxLife: 0.5, color: 'rgba(170,40,32,0.3)' };
        this.shake = Math.max(this.shake, 4);
        break;
      case 'victory':
        this.flash = { life: 0.8, maxLife: 0.8, color: 'rgba(255,230,160,0.4)' };
        this.spawnBurst(GATE.x, GATE.y - 80, 34, ['#ffd166', '#ff8a7a', '#8ee0c4', '#fff3c4'], { speed: 210, life: 1.3, size: 4.2 });
        break;
      case 'defeat':
        this.flash = { life: 0.8, maxLife: 0.8, color: 'rgba(110,20,20,0.45)' };
        this.shake = Math.max(this.shake, 7);
        break;
      default:
        break;
    }
  }

  /** 出手瞬间的兵种专属枪口/投掷特效，位置由引擎按朝向与武器高度给出。 */
  private onShot(ev: GameEvent): void {
    const x = Number(ev.x ?? 0);
    const y = Number(ev.y ?? 0);
    const kind = String(ev.kind ?? 'bolt');
    if (kind === 'bolt') {
      this.spawnBurst(x, y, 2, ['#fff3c9', '#ffd166'], { speed: 46, life: 0.2, size: 1.6 });
    } else if (kind === 'heavy') {
      this.addRing(x, y, 2, 17, 0.22, 'rgba(188,236,255,0.9)', 2.2);
      this.spawnBurst(x, y, 5, ['#d8f4ff', '#ffffff', '#ffe6a3'], { speed: 95, life: 0.28, size: 2.2 });
    } else if (kind === 'stone') {
      this.spawnBurst(x, y, 4, ['#d8c6a8', '#fff0cf'], { speed: 55, life: 0.3, size: 2.4 });
      this.spawnSmoke(x, y + 2, 1);
    } else if (kind === 'firepot') {
      this.spawnBurst(x, y, 5, ['#ff9a4a', '#ffd166', '#fff0b8'], { speed: 58, life: 0.3, size: 2.2, gravity: -30 });
    }
  }

  private spawnHealPlus(x: number, y: number, radius: number): void {
    for (let i = 0; i < 5; i++) {
      const a = this.ambRand() * Math.PI * 2;
      const rr = Math.sqrt(this.ambRand()) * radius;
      this.pushParticle({
        x: x + Math.cos(a) * rr,
        y: y + Math.sin(a) * rr * 0.45,
        vx: (this.ambRand() - 0.5) * 8,
        vy: -18 - this.ambRand() * 14,
        g: -5,
        life: 0.55 + this.ambRand() * 0.35,
        maxLife: 0.9,
        size: 2.8 + this.ambRand() * 1.2,
        color: i % 2 === 0 ? '#9af4c6' : '#c8ffe2',
        shape: 'plus',
        drag: 0.96,
      });
    }
  }

  private onImpact(ev: GameEvent): void {
    const x = ev.x ?? 0;
    const y = ev.y ?? 0;
    const kind = ev.kind as string;
    if (kind === 'bolt') {
      this.spawnBurst(x, y, 3, ['#ffe7a8', '#ffffff'], { speed: 65, life: 0.28, size: 1.8 });
    } else if (kind === 'heavy') {
      this.addRing(x, y, 4, 22, 0.3, 'rgba(190,236,255,0.9)', 3);
      this.spawnBurst(x, y, 7, ['#d8f4ff', '#ffffff', '#ffe6a3'], { speed: 150, life: 0.4, size: 2.6 });
      this.shake = Math.max(this.shake, 2.2);
    } else if (kind === 'stone') {
      const r = ev.radius ?? 44;
      this.addRing(x, y, 8, r * 1.05, 0.48, 'rgba(255,224,160,0.85)', 3, true);
      this.spawnBurst(x, y, 12, ['#c6b18f', '#8f7b63', '#f0d7a1'], { speed: 120, life: 0.45, size: 3.2, gravity: 200 });
      this.spawnSmoke(x, y - 2, 4);
      this.shake = Math.max(this.shake, 3);
    } else if (kind === 'firepot') {
      const r = ev.radius ?? 38;
      this.addRing(x, y, 6, r * 1.15, 0.42, 'rgba(255,142,64,0.9)', 4, true);
      this.firePatches.push({ x, y, radius: r * 0.86, life: 1.05, maxLife: 1.05 });
      this.spawnBurst(x, y - 2, 9, ['#ff8a3d', '#ffd166', '#ff5c3b', '#ffe9a6'], {
        speed: 105,
        life: 0.5,
        size: 3.4,
        gravity: -40,
      });
      this.shake = Math.max(this.shake, 1.8);
    }
  }

  private damageColor(kind: string): string {
    switch (kind) {
      case 'pierce':
        return '#c4f2ff';
      case 'fire':
        return '#ffb45e';
      case 'burn':
        return '#ffae5c';
      case 'siege':
        return '#ffe08a';
      default:
        return '#fff6dc';
    }
  }

  private strongerDamageKind(a: string | undefined, b: string): string {
    const rank: Record<string, number> = { physical: 1, burn: 1, fire: 2, siege: 2, pierce: 3 };
    return (rank[b] ?? 0) > (rank[a ?? ''] ?? 0) ? b : a ?? b;
  }

  /** 同一敌人 250ms 内的多次伤害合并为一条跳字，避免 Boss 战满屏数字。 */
  private addDamageFloater(ev: GameEvent): void {
    const enemyId = Number(ev.enemyId ?? 0);
    const amount = Math.max(1, Math.round(Number(ev.amount ?? 0)));
    const kind = String(ev.kind ?? 'physical');
    const x = Number(ev.x ?? 0);
    const y = Number(ev.y ?? 0);
    if (!enemyId) return;
    const now = this.time;
    const prev = this.damageFloaters.get(enemyId);
    const live = !!prev && prev.life > 0 && this.floaters.includes(prev);

    if (prev && live) {
      if (now - (prev.lastAt ?? -99) <= 0.25) {
        prev.amount = (prev.amount ?? 0) + amount;
        prev.hits = (prev.hits ?? 1) + 1;
        prev.kind = this.strongerDamageKind(prev.kind, kind);
        prev.lastAt = now;
        prev.text = `${prev.amount}`;
        const base = prev.kind === 'pierce' ? 14 : prev.kind === 'burn' ? 10 : 11;
        prev.size = Math.min(17, base + ((prev.hits ?? 1) >= 3 ? 1 : 0) + ((prev.amount ?? 0) >= 100 ? 1 : 0));
        prev.color = this.damageColor(prev.kind);
        prev.x = x;
        prev.y = y;
        prev.life = Math.max(prev.life, 0.42);
        prev.maxLife = Math.max(prev.maxLife, 0.72);
        return;
      }
      // 窗口已过：复用同一个跳字对象，保证每个目标场上始终最多一条常规伤害数字
      prev.amount = amount;
      prev.hits = 1;
      prev.kind = kind;
      prev.lastAt = now;
      prev.text = `${amount}`;
      prev.size = kind === 'pierce' ? 14 : kind === 'burn' ? 10 : 11;
      prev.color = this.damageColor(kind);
      prev.x = x;
      prev.y = y;
      prev.life = 0.72;
      prev.maxLife = 0.72;
      prev.vy = -28 - prev.size * 0.4;
      const idx = this.floaters.indexOf(prev);
      if (idx >= 0) {
        this.floaters.splice(idx, 1);
        this.floaters.push(prev);
      }
      return;
    }

    if (this.floaters.length > 60) {
      const oldest = this.floaters.shift();
      if (oldest?.enemyId) this.damageFloaters.delete(oldest.enemyId);
    }
    const fresh: Floater = {
      x,
      y,
      text: `${amount}`,
      color: this.damageColor(kind),
      size: kind === 'pierce' ? 14 : kind === 'burn' ? 10 : 11,
      life: 0.72,
      maxLife: 0.72,
      vy: -28,
      enemyId,
      kind,
      amount,
      hits: 1,
      lastAt: now,
    };
    this.floaters.push(fresh);
    this.damageFloaters.set(enemyId, fresh);
  }

  private onDeath(ev: GameEvent): void {
    const x = ev.x;
    const y = ev.y;
    const isBoss = !!ev.boss;
    const scale = isBoss ? 2.0 : 1;
    // Boss 谢幕烟团减量并放到主体后层，给“折鞭”表情留出干净的画面中心
    this.spawnSmoke(x, y - 14, isBoss ? 6 : 5, scale);
    this.spawnBurst(x, y - 18, isBoss ? 24 : 10, isBoss ? ['#ffe29a', '#ff7a5c', '#ffffff', '#ffd166'] : ['#ffe29a', '#ffffff', '#d8f4e4'], {
      speed: isBoss ? 220 : 105,
      life: isBoss ? 1.1 : 0.45,
      size: isBoss ? 3.6 : 2.5,
    });
    if (isBoss) {
      // 首领奖励与未结算的普通金币合并后移到右上金币下方，不再盖住折鞭立绘；
      // 同时清理 Boss 周身旧飘字，保证“金冠落/战旗折”的主体清楚可读。
      const totalReward = Number(ev.reward ?? 0) + this.coinAccum;
      this.coinAccum = 0;
      this.coinFlushAt = 0;
      this.floaters = this.floaters.filter((f) => Math.abs(f.x - x) > 145 || f.y < y - 230 || f.y > y + 40);
      this.damageFloaters.clear();
      this.addFloater(304, 62, `+${totalReward}`, '#ffe08a', 18, 1.4);
      // “折鞭”阶段立绘停留 1.9 秒（大捷弹窗延后到 1.25 秒），让主体至少 1 秒无遮挡。
      if (this.assets.bossPhase('defeated')) {
        this.bossFall = { x, y, life: 1.9, maxLife: 1.9 };
      }
    } else {
      this.coinAccum += Number(ev.reward ?? 0);
      this.coinX = x;
      this.coinY = y - 28;
      if (this.coinFlushAt <= 0) this.coinFlushAt = this.time + 0.4;
    }
    if (isBoss) {
      this.flash = { life: 0.7, maxLife: 0.7, color: 'rgba(255,232,170,0.55)' };
      this.shake = Math.max(this.shake, 9);
      this.addRing(x, y - 40, 20, 190, 0.9, 'rgba(255,226,150,0.95)', 6);
      this.addRing(x, y - 40, 10, 110, 0.6, 'rgba(255,255,255,0.9)', 4);
    }
  }

  private onGateHit(ev: GameEvent): void {
    this.shake = Math.max(this.shake, ev.boss ? 11 : 4.5);
    this.gateFlash = 1;
    const x = GATE.x + (Math.random() - 0.5) * 40;
    const y = GATE.y - 32;
    this.addFloater(x, y, `城防 -${ev.amount}`, '#ff9a8e', ev.boss ? 20 : 14, 1.1);
    this.spawnBurst(GATE.x, GATE.y - 28, 7, ['#ff8a6e', '#ffd166', '#e6d4bd'], { speed: 100, life: 0.5, size: 3 });
  }

  // ============================ 特效辅助 ============================

  private addFloater(x: number, y: number, text: string, color: string, size: number, life: number): void {
    if (!text) return;
    if (this.floaters.length > 70) this.floaters.shift();
    this.floaters.push({ x, y, text, color, size, life, maxLife: life, vy: -26 - size * 0.4 });
  }

  private addRing(x: number, y: number, r0: number, r1: number, life: number, color: string, width: number, fill = false): void {
    if (this.rings.length > 40) this.rings.shift();
    this.rings.push({ x, y, r0, r1, life, maxLife: life, color, width, fill });
  }

  private spawnBurst(
    x: number,
    y: number,
    n: number,
    colors: string[],
    opts: { speed?: number; life?: number; size?: number; gravity?: number } = {},
  ): void {
    const speed = opts.speed ?? 100;
    const life = opts.life ?? 0.5;
    const size = opts.size ?? 2.6;
    for (let i = 0; i < n; i++) {
      const a = this.ambRand() * Math.PI * 2;
      const sp = speed * (0.35 + this.ambRand() * 0.75);
      this.pushParticle({
        x,
        y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - speed * 0.15,
        g: opts.gravity ?? 130,
        life: life * (0.65 + this.ambRand() * 0.55),
        maxLife: life,
        size: size * (0.6 + this.ambRand() * 0.7),
        color: colors[Math.floor(this.ambRand() * colors.length)],
        shape: this.ambRand() > 0.55 ? 'spark' : 'circle',
        rot: this.ambRand() * 6,
        vr: (this.ambRand() - 0.5) * 8,
        drag: 0.96,
      });
    }
  }

  private spawnSmoke(x: number, y: number, n: number, scale = 1): void {
    for (let i = 0; i < n; i++) {
      this.pushParticle({
        x: x + (this.ambRand() - 0.5) * 22 * scale,
        y: y + (this.ambRand() - 0.5) * 12 * scale,
        vx: (this.ambRand() - 0.5) * 28,
        vy: -14 - this.ambRand() * 26,
        g: -12,
        life: 0.5 + this.ambRand() * 0.35,
        maxLife: 0.8,
        size: (7 + this.ambRand() * 7) * scale,
        color: i % 3 === 0 ? '#fff2dc' : '#d9c9b4',
        shape: 'smoke',
        rot: 0,
        vr: 0,
        drag: 0.95,
      });
    }
  }

  private pushParticle(p: Omit<Particle, 'rot' | 'vr' | 'drag' | 'g' | 'maxLife'> & Partial<Particle>): void {
    if (this.particles.length > 280) this.particles.splice(0, 20);
    this.particles.push({
      g: 0,
      rot: 0,
      vr: 0,
      drag: 0.97,
      maxLife: p.life,
      ...p,
    } as Particle);
  }

  private flushCoinAccum(force = false): void {
    if (this.coinAccum <= 0) {
      if (force) this.coinFlushAt = 0;
      return;
    }
    if (!force && this.time < this.coinFlushAt) return;
    const amount = this.coinAccum;
    this.coinAccum = 0;
    this.coinFlushAt = 0;
    this.addFloater(this.coinX, this.coinY, `+${amount}`, '#ffe08a', amount >= 25 ? 16 : 13, 0.9);
  }

  // ============================ 每帧渲染 ============================

  render(engine: GameEngine, dt: number, opts: Partial<RenderOptions> = {}, paused = false): void {
    const options: RenderOptions = { ...DEFAULT_OPTIONS, ...opts };
    const step = paused ? 0 : Math.min(dt, 0.05);
    this.time += step;
    this.frame += 1;
    this.updateEffects(step);
    this.flushCoinAccum();
    this.updatePetals(step);

    const ctx = this.ctx;
    ctx.setTransform(BACK_SCALE, 0, 0, BACK_SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 震屏
    let ox = 0;
    let oy = 0;
    if (this.shake > 0.05) {
      ox = Math.sin(this.frame * 2.7) * this.shake;
      oy = Math.cos(this.frame * 3.3) * this.shake * 0.7;
    }
    ctx.save();
    ctx.translate(ox, oy);
    ctx.drawImage(this.staticBg, 0, 0, W, H);
    this.drawAmbientBack(ctx, engine);
    this.drawPads(ctx, engine, options);
    this.drawRanges(ctx, engine, options, false);
    // 火油灼烧区域先画在脚下，避免遮住角色与血条
    this.drawFirePatches(ctx);
    this.drawEntities(ctx, engine, options);
    this.drawProjectiles(ctx, engine);
    this.drawEnemyArrows(ctx, step);
    this.drawRings(ctx);
    this.drawRanges(ctx, engine, options, true);
    this.drawParticles(ctx);
    // 折鞭立绘画在烟雾/粒子之后、飘字之前，烟雾成为背景而不遮住表情
    this.drawBossFall(ctx);
    this.drawFloaters(ctx);
    this.drawAmbientFront(ctx);
    ctx.restore();

    this.drawOverlay(ctx, engine);
  }

  /** 菜单/加载时使用的静态战场氛围层。 */
  renderAmbient(dt: number): void {
    const step = Math.min(dt, 0.05);
    this.time += step;
    this.frame += 1;
    this.updatePetals(step);
    const ctx = this.ctx;
    ctx.setTransform(BACK_SCALE, 0, 0, BACK_SCALE, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.drawImage(this.staticBg, 0, 0, W, H);
    this.drawAmbientBack(ctx, null);
    // 氛围里也画出棋位
    for (const pad of PADS) this.drawPadBase(ctx, pad.x, pad.y, false, 0);
    this.drawAmbientFront(ctx);
    this.drawOverlay(ctx, null);
  }

  private drawAmbientBack(ctx: CanvasRenderingContext2D, engine: GameEngine | null): void {
    const t = this.time;
    // 河面波光
    ctx.save();
    for (let i = 0; i < 16; i++) {
      const y = 300 + i * 32;
      const baseX = 366 - Math.sin(i * 0.7) * 8;
      const shift = Math.sin(t * 1.2 + i * 1.7) * 5;
      ctx.strokeStyle = `rgba(228,255,250,${0.18 + 0.16 * Math.sin(t * 1.8 + i)})`;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(baseX - 9 + shift, y);
      ctx.quadraticCurveTo(baseX + shift, y + 3, baseX + 9 + shift * 0.4, y - 2);
      ctx.stroke();
    }
    ctx.restore();

    // 旗帜飘动（门楼、角楼、敌营）
    const flags: [number, number, number, string][] = [
      [196, 650, 12, '#e85743'],
      [113, 66, 18, '#b23a35'],
      [234, 86, 17, '#b23a35'],
      [42, 660, 18, '#d94b3b'],
      [350, 660, 18, '#d94b3b'],
    ];
    for (let i = 0; i < flags.length; i++) {
      const [x, y, w, color] = flags[i];
      const wave = Math.sin(t * 4.5 + i * 1.3);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + w * 0.5, y - 2 + wave * 2.2, x + w, y + 1 + wave * 3);
      ctx.lineTo(x + w * 0.82, y + 5 + wave * 1.2);
      ctx.lineTo(x + w, y + 9 + wave * 3);
      ctx.lineTo(x, y + 9);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = 'rgba(48,30,28,0.7)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    // 火把与灯笼光晕
    for (const torch of TORCHES) {
      const flick = 0.82 + Math.sin(t * 11 + torch.phase * 5) * 0.1 + Math.sin(t * 23 + torch.phase) * 0.08;
      const r = torch.size * 7.5 * flick;
      const g = ctx.createRadialGradient(torch.x, torch.y, 1, torch.x, torch.y, r);
      g.addColorStop(0, 'rgba(255,225,150,0.55)');
      g.addColorStop(0.45, 'rgba(255,170,80,0.22)');
      g.addColorStop(1, 'rgba(255,150,70,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(torch.x, torch.y, r, 0, Math.PI * 2);
      ctx.fill();
      this.drawTorch(ctx, torch.x, torch.y, torch.size, t + torch.phase);
    }

    // 顶部云雾（轻微流动）
    for (let i = 0; i < 2; i++) {
      const cx = ((t * (4 + i * 1.5) + i * 190) % 480) - 45;
      const cy = 118 + i * 16;
      ctx.globalAlpha = 0.11;
      ctx.fillStyle = '#fff7e6';
      ctx.beginPath();
      ctx.ellipse(cx, cy, 64, 12, 0, 0, Math.PI * 2);
      ctx.ellipse(cx + 46, cy + 4, 38, 9, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 蒙哥的暗红威压
    if (engine) {
      const boss = engine.activeBoss;
      if (boss) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
        const g = ctx.createRadialGradient(boss.x, boss.y - 50, 10, boss.x, boss.y - 50, 110);
        g.addColorStop(0, `rgba(255,80,60,${0.16 + pulse * 0.06})`);
        g.addColorStop(1, 'rgba(255,80,60,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(boss.x, boss.y - 50, 110, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  private drawTorch(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, t: number): void {
    // 灯杆/火把托
    ctx.strokeStyle = '#4a3428';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x, y + size * 2.2);
    ctx.lineTo(x, y + size * 0.4);
    ctx.stroke();
    fillRound(ctx, x - size * 0.85, y - size * 0.1, size * 1.7, size * 0.8, 1.5, '#8f5e3e');
    // 火焰
    const wob = Math.sin(t * 14) * 0.3;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.8, y);
    ctx.quadraticCurveTo(x - size * 1.2, y - size * 1.4, x - size * 0.1 + wob * size, y - size * 2.3);
    ctx.quadraticCurveTo(x + size * 0.2, y - size * 1.3, x + size * 0.9, y - size * 1.6);
    ctx.quadraticCurveTo(x + size * 1.3, y - size * 0.3, x + size * 0.8, y);
    ctx.closePath();
    ctx.fillStyle = '#ff9540';
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - size * 0.35, y - size * 0.1);
    ctx.quadraticCurveTo(x - size * 0.2, y - size * 1.1, x + wob * size, y - size * 1.65);
    ctx.quadraticCurveTo(x + size * 0.55, y - size * 0.5, x + size * 0.3, y - size * 0.1);
    ctx.closePath();
    ctx.fillStyle = '#ffe27a';
    ctx.fill();
    ctx.strokeStyle = '#8f3b22';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  private drawPadBase(ctx: CanvasRenderingContext2D, x: number, y: number, highlight: boolean, pulse: number): void {
    // 阴影
    ctx.beginPath();
    ctx.ellipse(x, y + 7, 25, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(18,28,28,0.3)';
    ctx.fill();
    // 石台
    ctx.beginPath();
    ctx.arc(x, y, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#334f49';
    ctx.fill();
    ctx.lineWidth = 2.6;
    ctx.strokeStyle = '#1e2929';
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, 18.2, 0, Math.PI * 2);
    const g = ctx.createRadialGradient(x - 5, y - 6, 2, x, y, 19);
    g.addColorStop(0, highlight ? '#b9d5a4' : '#93ad8b');
    g.addColorStop(1, highlight ? '#7ba27f' : '#637f6c');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.lineWidth = 1.8;
    ctx.strokeStyle = '#2f423c';
    ctx.stroke();
    // 八卦/云纹
    ctx.strokeStyle = 'rgba(36,58,50,0.55)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(x, y, 12.5, a - 0.3, a + 0.3);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(36,58,50,0.5)';
    ctx.stroke();
    // 四角金钉
    ctx.fillStyle = '#e9c36c';
    for (let i = 0; i < 4; i++) {
      const a = i * (Math.PI / 2) + Math.PI / 4;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 18.5, y + Math.sin(a) * 18.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    if (highlight) {
      ctx.beginPath();
      ctx.arc(x, y, 25.5 + pulse * 3, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,231,150,${0.55 + pulse * 0.35})`;
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, 19.5, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,240,190,${0.12 + pulse * 0.12})`;
      ctx.fill();
      // 加号
      ctx.strokeStyle = '#fff4cf';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x - 6.5, y);
      ctx.lineTo(x + 6.5, y);
      ctx.moveTo(x, y - 6.5);
      ctx.lineTo(x, y + 6.5);
      ctx.stroke();
    }
  }

  private drawPads(ctx: CanvasRenderingContext2D, engine: GameEngine, options: RenderOptions): void {
    const t = this.time;
    const placing = options.selectedCard != null && engine.status === 'playing';
    for (let i = 0; i < PADS.length; i++) {
      const pad = PADS[i];
      const occupied = !!engine.getDefenderAtPad(i);
      const highlight = placing && !occupied;
      const pulse = 0.5 + 0.5 * Math.sin(t * 5.2 - i * 0.75);
      this.drawPadBase(ctx, pad.x, pad.y, highlight, pulse);
      if (options.hoverPad === i && placing && !occupied) {
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, 28 + pulse * 2, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,250,220,0.95)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, 24, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(255,240,190,0.25)';
        ctx.fill();
      }
    }
    // 正在治疗的提示——萨满光环不画，避免画面太乱

    // 选中守军的底座光圈
    if (options.selectedDefenderId != null) {
      const d = engine.defenders.find((x) => x.id === options.selectedDefenderId);
      if (d) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 5);
        ctx.beginPath();
        ctx.arc(d.x, d.y, 25 + pulse * 2.5, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,239,180,0.95)';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(d.x, d.y, 28 + pulse * 3, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255,239,180,0.28)';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  }

  private drawRanges(ctx: CanvasRenderingContext2D, engine: GameEngine, options: RenderOptions, top: boolean): void {
    if (!top) {
      // 选中守军的射程圈
      if (options.selectedDefenderId != null) {
        const d = engine.defenders.find((x) => x.id === options.selectedDefenderId);
        if (d) {
          const r = d.currentRange || unitStats(d.type, d.level).range;
          const isAura = d.type === 'drummer';
          const color = isAura ? 'rgba(255,150,110,' : 'rgba(255,238,180,';
          ctx.beginPath();
          ctx.arc(d.x, d.y, r, 0, Math.PI * 2);
          ctx.fillStyle = `${color}0.07)`;
          ctx.fill();
          ctx.save();
          ctx.setLineDash([7, 7]);
          ctx.lineDashOffset = -this.time * 26;
          ctx.strokeStyle = `${color}0.8)`;
          ctx.lineWidth = 2.2;
          ctx.stroke();
          ctx.restore();
          // 小刻度
          ctx.strokeStyle = `${color}0.35)`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(d.x, d.y, r - 5, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      return;
    }
    // 放置预览射程圈
    if (options.selectedCard != null && options.hoverPad != null) {
      const pad = PADS[options.hoverPad];
      if (pad && !engine.getDefenderAtPad(options.hoverPad)) {
        const def = UNITS[options.selectedCard];
        const r = def.levels[0].range;
        const isAura = options.selectedCard === 'drummer';
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, r, 0, Math.PI * 2);
        ctx.fillStyle = isAura ? 'rgba(255,150,110,0.08)' : 'rgba(255,238,180,0.08)';
        ctx.fill();
        ctx.save();
        ctx.setLineDash([7, 7]);
        ctx.lineDashOffset = -this.time * 26;
        ctx.strokeStyle = isAura ? 'rgba(255,170,130,0.85)' : 'rgba(255,238,180,0.85)';
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  private drawEntities(ctx: CanvasRenderingContext2D, engine: GameEngine, options: RenderOptions): void {
    type Item = { kind: 'defender'; y: number; d: Defender } | { kind: 'enemy'; y: number; e: Enemy };
    const items: Item[] = [];
    for (const d of engine.defenders) items.push({ kind: 'defender', y: d.y + 7, d });
    for (const e of engine.enemies) items.push({ kind: 'enemy', y: e.y, e });
    items.sort((a, b) => a.y - b.y);

    // 放置预览幽灵
    if (options.selectedCard != null && options.hoverPad != null) {
      const pad = PADS[options.hoverPad];
      if (pad && !engine.getDefenderAtPad(options.hoverPad)) {
        ctx.save();
        ctx.globalAlpha = 0.62;
        this.drawUnitVisual(ctx, options.selectedCard, 1, pad.x, pad.y + 7, 0, 0, engine.time, 0, 0);
        ctx.restore();
      }
    }

    for (const item of items) {
      if (item.kind === 'defender') this.drawDefender(ctx, item.d, engine, options);
      else this.drawEnemy(ctx, item.e, engine);
    }
    // 所有血条、眩晕星与 Boss 标识最后绘制，保证不被技能特效盖住
    this.drawEnemyBars(ctx, engine);
  }

  private drawUnitVisual(
    ctx: CanvasRenderingContext2D,
    type: UnitType,
    level: number,
    x: number,
    y: number,
    facing: number,
    attack: number,
    t: number,
    phase: number,
    recoil: number,
  ): number {
    const key = `unit_${type}`;
    // 三阶使用专门的“觉醒”立绘；缺失时回退到普通精灵。
    const img = (level >= 3 ? this.assets.tierSprite(key) : null) ?? this.assets.sprite(key);
    const targetH = (FIELD_HEIGHTS[key] ?? 78) * (0.97 + 0.055 * (level - 1));
    ctx.save();
    ctx.translate(x + recoil * facing, y);
    ctx.scale(facing < 0 ? -1 : 1, 1);
    if (img && img.naturalWidth > 0) {
      const w = (img.naturalWidth / img.naturalHeight) * targetH;
      ctx.drawImage(img, -w / 2, -targetH, w, targetH);
    } else {
      const localH = SPRITE_HEIGHTS[key] ?? 72;
      const k = targetH / localH;
      ctx.scale(k, k);
      drawChibiUnit(ctx, type as ChibiUnit, { level, time: t, attack, phase });
    }
    ctx.restore();
    return targetH;
  }

  private drawDefender(ctx: CanvasRenderingContext2D, d: Defender, engine: GameEngine, options: RenderOptions): void {
    const t = this.time;
    const key = `unit_${d.type}`;
    const def = UNITS[d.type];
    const targetH = (FIELD_HEIGHTS[key] ?? 78) * (0.97 + 0.055 * (d.level - 1));
    const feetY = d.y + 7;

    // 阴影
    ctx.beginPath();
    ctx.ellipse(d.x, d.y + 8, 21, 7.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(16,26,26,0.32)';
    ctx.fill();

    // 三阶守军的金色脚环，与二颗/三颗星一起提示“已觉醒”
    if (d.level >= 3) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + d.id);
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 6, 25 + pulse * 2, 9.5 + pulse, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,222,132,${0.5 + pulse * 0.25})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }

    // 战鼓手光环：贴身鼓纹 + 按真实光环范围向外扩散的淡金声波
    if (d.type === 'drummer' && engine.time >= d.stunUntil) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2 + d.id);
      const auraR = Math.max(60, d.currentRange);
      const wave = (t * 0.55 + d.id * 0.31) % 1;
      ctx.beginPath();
      ctx.arc(d.x, d.y + 4, 26 + wave * (auraR - 26), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,203,128,${(1 - wave) * 0.2})`;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      for (const [r, a] of [
        [32 + pulse * 5, 0.34],
        [44 + pulse * 7, 0.16],
      ] as [number, number][]) {
        ctx.beginPath();
        ctx.arc(d.x, d.y + 4, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(255,193,109,${a})`;
        ctx.lineWidth = 2.4;
        ctx.stroke();
      }
    }

    // 吃到战鼓光环的守军：脚下一圈随鼓点呼吸的金色节拍环
    if (d.type !== 'drummer' && d.currentHaste > 0 && engine.time >= d.stunUntil) {
      const beat = 0.5 + 0.5 * Math.sin(t * 5.6 + d.id * 1.1);
      ctx.beginPath();
      ctx.ellipse(d.x, d.y + 7, 23.5, 8.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(255,208,120,${0.22 + beat * 0.24})`;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // 被眩晕 / 选中
    const stunned = engine.time < d.stunUntil;
    const age = engine.time - d.bornAt;
    const pop = age < 0.28 ? 1 + Math.sin((age / 0.28) * Math.PI) * 0.18 : 1;
    const upgradePop = engine.time < d.flashUntil ? 1 + Math.sin((1 - (d.flashUntil - engine.time) / 0.5) * Math.PI) * 0.08 : 1;

    // 朝向与动作
    const sinceShot = engine.time - d.lastShotAt;
    const attackPhase = sinceShot >= 0 && sinceShot < 0.3 ? 1 - sinceShot / 0.3 : 0;
    let facing = 1;
    if (Math.cos(d.angle) < -0.25) facing = -1;
    if (d.type === 'drummer') facing = 1;
    const bob = stunned ? 0 : Math.sin(t * 2.2 + d.id * 0.7) * 1.4;
    let recoil = 0;
    let attackHop = 0;
    if (sinceShot >= 0 && sinceShot < 0.2 && d.type !== 'drummer') {
      const recoilAmt = d.type === 'heavy' ? 5 : d.type === 'catapult' ? 4 : 3;
      recoil = -Math.sin((sinceShot / 0.2) * Math.PI) * recoilAmt;
      if (d.type === 'fire' || d.type === 'catapult') {
        attackHop = Math.sin((sinceShot / 0.2) * Math.PI) * 2.2;
      }
    }

    ctx.save();
    ctx.translate(d.x, feetY + bob - attackHop);
    ctx.scale(pop * upgradePop, pop * upgradePop);
    ctx.translate(-d.x, -(feetY + bob - attackHop));
    const drawnH = this.drawUnitVisual(ctx, d.type, d.level, d.x, feetY + bob - attackHop, facing, attackPhase, t, d.id, recoil);
    ctx.restore();

    // 等级星星
    if (d.level >= 2) {
      const starY = feetY - drawnH - 5 + bob;
      for (let i = 0; i < d.level; i++) {
        const sx = d.x + (i - (d.level - 1) / 2) * 9;
        drawStar(ctx, sx, starY, 4.6, '#ffd166', '#3b2b22');
      }
    }

    // 眩晕星星
    if (stunned) {
      const starY = feetY - drawnH + 2;
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i / 3) * Math.PI * 2;
        const sx = d.x + Math.cos(a) * 16;
        const sy = starY + Math.sin(a) * 5;
        drawStar(ctx, sx, sy, 4.2, '#ffe27a', '#3b2b22');
      }
    }

    // 选中提示小箭头
    if (options.selectedDefenderId === d.id) {
      const bounce = Math.sin(t * 5) * 2.5;
      drawTriangleDown(ctx, d.x, feetY - drawnH - 18 + bounce, 6, '#fff0b8', '#3b2b22');
    }

    // 升级光点
    if (engine.time < d.flashUntil) {
      const rem = (d.flashUntil - engine.time) / 0.5;
      ctx.globalAlpha = Math.max(0, rem) * 0.6;
      ctx.strokeStyle = '#ffe9a6';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(d.x, feetY - 28, 30 + (1 - rem) * 18, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    void def;
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, engine: GameEngine): void {
    const t = this.time;
    const def = ENEMIES[e.type];
    const key = def.spriteKey;
    const targetH = FIELD_HEIGHTS[key] ?? 72;
    const scale = targetH / 70;
    const isBoss = !!def.isBoss;
    // Boss 半血暴怒后切换“暴怒”阶段立绘；缺失时回退普通立绘。
    const img = (isBoss && e.enraged ? this.assets.bossPhase('enraged') : null) ?? this.assets.sprite(key);
    const stunned = engine.time < e.stunUntil && !isBoss;
    const burning = engine.time < e.burnUntil;
    const hasted = engine.time < e.speedUntil;
    const slowed = engine.warcryActive;
    const facing = Math.cos(e.angle) < -0.22 ? -1 : 1;

    // 阴影
    ctx.beginPath();
    const shadowRx = e.type === 'ram' ? 33 : isBoss ? 47 : 21 * (scale / 1.02);
    ctx.ellipse(e.x, e.y + 2, shadowRx, 7.5 * (isBoss ? 1.35 : Math.min(1.15, scale)), 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(17,26,28,0.3)';
    ctx.fill();

    // 灼烧火苗贴在脚边，先于角色绘制
    if (burning) {
      for (let i = 0; i < 2; i++) {
        const fx = e.x + (i === 0 ? -11 : 11) * (isBoss ? 1.4 : 1) + Math.sin(t * 11 + i + e.id) * 1.5;
        const fy = e.y + 1 - i * 2;
        drawSmallFlame(ctx, fx, fy, 4.6 + (isBoss ? 2.2 : 0), t + i + e.id * 0.3);
      }
    }

    // BOSS 威压光环
    if (isBoss && !e.dead) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.4 + e.id);
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, 46 + pulse * 6, 16 + pulse * 2.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = e.enraged
        ? `rgba(255,102,74,${0.65 + pulse * 0.25})`
        : `rgba(255,198,116,${0.45 + pulse * 0.2})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(e.x, e.y, 34, 11, 0, 0, Math.PI * 2);
      ctx.fillStyle = e.enraged ? 'rgba(255,70,50,0.16)' : 'rgba(255,180,80,0.12)';
      ctx.fill();
    }

    // 治疗 / 灼烧 / 眩晕装饰
    if (e.type === 'shaman') {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3 + e.id);
      ctx.beginPath();
      ctx.arc(e.x, e.y - 6, (def.healRange ?? 88) * (0.3 + pulse * 0.02), 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(113,235,174,${0.18 + pulse * 0.12})`;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 移动尘埃
    if (!stunned && (e.type === 'ram' || e.type === 'boss' || e.type === 'elite') && this.frame % 9 === 0) {
      this.pushParticle({
        x: e.x - facing * 14 + (Math.random() - 0.5) * 8,
        y: e.y + 1,
        vx: -facing * (6 + Math.random() * 8),
        vy: -4 - Math.random() * 8,
        g: -2,
        life: 0.42 + Math.random() * 0.2,
        maxLife: 0.6,
        size: e.type === 'ram' ? 6 : 4,
        color: '#e6d4b8',
        shape: 'smoke',
        drag: 0.94,
      });
    }

    ctx.save();
    if (stunned) {
      ctx.translate(e.x, e.y);
      ctx.rotate(Math.sin(t * 18) * 0.03);
      ctx.translate(-e.x, -e.y);
    }
    const bob = stunned ? 0 : Math.sin(t * (isBoss ? 4.5 : 9) + e.id * 1.3) * (isBoss ? 1.4 : 1.1);
    const hurtJolt = engine.time < e.hitFlashUntil ? 1.5 : 0;
    ctx.translate(e.x, e.y + bob);
    ctx.scale(facing, 1);
    ctx.translate(hurtJolt * -0.4, 0);

    if (img && img.naturalWidth > 0) {
      const w = (img.naturalWidth / img.naturalHeight) * targetH;
      ctx.drawImage(img, -w / 2, -targetH, w, targetH);
    } else {
      const localH = SPRITE_HEIGHTS[key] ?? 72;
      const k = targetH / localH;
      ctx.scale(k, k);
      drawChibiEnemy(ctx, e.type as ChibiEnemy, {
        time: t,
        phase: e.id * 0.73,
        attack: e.type === 'archer' && engine.time - e.spawnAt < 0.2 ? 1 : 0,
      });
    }
    ctx.restore();

    // 受击白光
    if (engine.time < e.hitFlashUntil) {
      ctx.save();
      ctx.globalAlpha = 0.24;
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - targetH * 0.45, targetH * 0.22, targetH * 0.26, 0, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.restore();
    }

    // 加速红箭头
    if (hasted) {
      const a = 0.45 + 0.25 * Math.sin(t * 10 + e.id);
      ctx.strokeStyle = `rgba(255,104,86,${a})`;
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 2; i++) {
        const yy = e.y - 16 - i * 8;
        ctx.beginPath();
        ctx.moveTo(e.x - 14 * facing, yy + 4);
        ctx.lineTo(e.x - 20 * facing, yy);
        ctx.lineTo(e.x - 14 * facing, yy - 4);
        ctx.stroke();
      }
    }
    // 减速冰晶
    if (slowed) {
      ctx.strokeStyle = 'rgba(160,236,255,0.75)';
      ctx.lineWidth = 1.8;
      const yy = e.y - targetH - 13;
      for (let i = 0; i < 3; i++) {
        const a = t * 1.8 + (i / 3) * Math.PI;
        ctx.beginPath();
        ctx.moveTo(e.x - Math.cos(a) * 4, yy - Math.sin(a) * 4);
        ctx.lineTo(e.x + Math.cos(a) * 4, yy + Math.sin(a) * 4);
        ctx.stroke();
      }
    }

    void scale;
  }

  /** Boss 被击败后以“折鞭”姿态短暂停留，衔接大捷弹窗。 */
  private drawBossFall(ctx: CanvasRenderingContext2D): void {
    const f = this.bossFall;
    if (!f || f.life <= 0) return;
    const img = this.assets.bossPhase('defeated');
    if (!img || !img.naturalWidth) return;
    const targetH = FIELD_HEIGHTS.enemy_boss ?? 148;
    const w = (img.naturalWidth / img.naturalHeight) * targetH;
    const appear = Math.min(1, (f.maxLife - f.life) / 0.22);
    const fade = f.life < 0.55 ? f.life / 0.55 : 1;
    const rise = (1 - appear) * 10;
    ctx.save();
    ctx.globalAlpha = Math.max(0, fade);
    // 柔和金色光晕
    const glow = ctx.createRadialGradient(f.x, f.y - 46, 6, f.x, f.y - 46, 100);
    glow.addColorStop(0, 'rgba(255,226,150,0.38)');
    glow.addColorStop(0.55, 'rgba(255,180,100,0.14)');
    glow.addColorStop(1, 'rgba(255,160,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(f.x, f.y - 46, 100, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(f.x, f.y + 2, 44, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(20,26,26,0.28)';
    ctx.fill();
    ctx.translate(f.x, f.y + 3 - rise);
    ctx.rotate(-0.05 + Math.sin(this.time * 5) * 0.015);
    ctx.drawImage(img, -w / 2, -targetH, w, targetH);
    ctx.restore();
  }

  /** 血条、眩晕星与 Boss 标识统一在实体之后绘制。 */
  private drawEnemyBars(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    const t = this.time;
    for (const e of engine.enemies) {
      if (e.dead) continue;
      const def = ENEMIES[e.type];
      const key = def.spriteKey;
      const targetH = FIELD_HEIGHTS[key] ?? 72;
      const isBoss = !!def.isBoss;
      const stunned = engine.time < e.stunUntil && !isBoss;

      if (!isBoss && e.hp < e.maxHp) {
        const w = e.type === 'ram' ? 40 : 30;
        const hx = e.x - w / 2;
        const hy = e.y - targetH - 8;
        fillRound(ctx, hx - 1, hy - 1, w + 2, 6.4, 3, 'rgba(28,25,32,0.86)');
        const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
        const fg = ctx.createLinearGradient(hx, 0, hx + w, 0);
        fg.addColorStop(0, '#ff5f4f');
        fg.addColorStop(1, '#ffc45c');
        roundRect(ctx, hx, hy, Math.max(2, w * ratio), 4.4, 2.2);
        ctx.fillStyle = fg;
        ctx.fill();
      }

      if (stunned) {
        const yy = e.y - targetH - 4;
        for (let i = 0; i < 3; i++) {
          const a = t * 5 + (i / 3) * Math.PI * 2;
          drawStar(ctx, e.x + Math.cos(a) * 16, yy + Math.sin(a) * 5, 4, '#ffe27a', '#3b2b22');
        }
      }

      if (isBoss) {
        const yy = e.y - targetH - 7 + Math.sin(t * 3) * 2;
        fillRound(ctx, e.x - 28, yy - 11, 56, 15, 7.5, 'rgba(40,22,24,0.82)');
        ctx.strokeStyle = 'rgba(255,210,130,0.6)';
        ctx.lineWidth = 1.2;
        roundRect(ctx, e.x - 28, yy - 11, 56, 15, 7.5);
        ctx.stroke();
        ctx.fillStyle = '#ffe29a';
        ctx.font = 'bold 9px "Noto Sans SC","Microsoft YaHei",sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('上帝之鞭', e.x, yy - 3.2);
      }
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, engine: GameEngine): void {
    for (const p of engine.projectiles) {
      if (p.hit) continue;
      if (p.kind === 'bolt' || p.kind === 'heavy') {
        const dx = p.tx - p.x;
        const dy = p.ty - p.y;
        const ang = Math.atan2(dy, dx);
        const len = p.kind === 'heavy' ? 17 : 10;
        const col = p.kind === 'heavy' ? '#d9f6ff' : '#fff0c4';
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(ang);
        // 拖尾
        const trail = ctx.createLinearGradient(-len * 2.2, 0, 0, 0);
        trail.addColorStop(0, 'rgba(255,240,190,0)');
        trail.addColorStop(1, p.kind === 'heavy' ? 'rgba(190,240,255,0.7)' : 'rgba(255,232,160,0.65)');
        ctx.strokeStyle = trail;
        ctx.lineWidth = p.kind === 'heavy' ? 3.2 : 2;
        ctx.beginPath();
        ctx.moveTo(-len * 2.2, 0);
        ctx.lineTo(0, 0);
        ctx.stroke();
        if (p.kind === 'heavy') {
          ctx.shadowColor = 'rgba(150,230,255,0.9)';
          ctx.shadowBlur = 10;
        }
        ctx.fillStyle = col;
        ctx.strokeStyle = '#3a2f2b';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(len, 0);
        ctx.lineTo(1, p.kind === 'heavy' ? -4 : -2.6);
        ctx.lineTo(-len * 0.55, p.kind === 'heavy' ? -2 : -1.5);
        ctx.lineTo(-len * 0.55, p.kind === 'heavy' ? 2 : 1.5);
        ctx.lineTo(1, p.kind === 'heavy' ? 4 : 2.6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // 箭羽
        ctx.strokeStyle = p.kind === 'heavy' ? '#7ab7d6' : '#e85743';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-len * 0.55, 0);
        ctx.lineTo(-len * 0.95, -3);
        ctx.moveTo(-len * 0.55, 0);
        ctx.lineTo(-len * 0.95, 3);
        ctx.stroke();
        ctx.restore();
      } else {
        const k = Math.min(1, p.t / p.duration);
        const lx = p.sx + (p.tx - p.sx) * k;
        const ly = p.sy + (p.ty - p.sy) * k;
        const dist = Math.hypot(p.tx - p.sx, p.ty - p.sy);
        const arc = Math.min(92, dist * 0.36);
        const vx = lx;
        const vy = ly - arc * Math.sin(Math.PI * k) - 4;
        // 地面投影
        ctx.beginPath();
        ctx.ellipse(lx, ly + 2, 7 - k * 2, 2.6, 0, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20,30,30,0.22)';
        ctx.fill();
        if (p.kind === 'stone') {
          ctx.save();
          ctx.translate(vx, vy);
          ctx.rotate(k * 5);
          ctx.beginPath();
          ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
          ctx.fillStyle = '#a8adb0';
          ctx.fill();
          ctx.strokeStyle = '#353338';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-1.8, -2, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(236,240,240,0.65)';
          ctx.fill();
          ctx.restore();
        } else {
          // 火油罐
          const fx = vx;
          const fy = vy;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(-k * 7 + 0.6);
          // 火焰拖尾
          for (let i = 1; i <= 3; i++) {
            drawSmallFlame(ctx, i * 6.5, 2 + Math.sin(this.time * 20 + i) * 1.5, 6.8 - i * 1.2, this.time + i * 0.3);
          }
          ctx.beginPath();
          ctx.arc(0, 0, 7, 0, Math.PI * 2);
          ctx.fillStyle = '#c76742';
          ctx.fill();
          ctx.strokeStyle = '#35282a';
          ctx.lineWidth = 2;
          ctx.stroke();
          fillRound(ctx, -4, -8.5, 8, 4, 1.8, '#8e4a33');
          ctx.strokeStyle = '#35282a';
          ctx.lineWidth = 1.4;
          roundRect(ctx, -4, -8.5, 8, 4, 1.8);
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(-4, -1);
          ctx.quadraticCurveTo(0, 0.8, 4, -1);
          ctx.strokeStyle = '#f5c088';
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();
        }
      }
    }
  }

  private drawEnemyArrows(ctx: CanvasRenderingContext2D, dt: number): void {
    for (const a of this.enemyArrows) {
      a.t += dt;
      const k = Math.min(1, a.t / a.dur);
      const x = a.x + (a.tx - a.x) * k;
      const y = a.y + (a.ty - a.y) * k - Math.sin(Math.PI * k) * 18;
      const ang = Math.atan2(a.ty - a.y, a.tx - a.x);
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang);
      ctx.strokeStyle = '#ffe9c4';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(5, 0);
      ctx.stroke();
      ctx.fillStyle = '#ffd9a1';
      ctx.beginPath();
      ctx.moveTo(7, 0);
      ctx.lineTo(2, -2.6);
      ctx.lineTo(2, 2.6);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#d94b3b';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10, 0);
      ctx.lineTo(-13, -2.6);
      ctx.moveTo(-10, 0);
      ctx.lineTo(-13, 2.6);
      ctx.stroke();
      ctx.restore();
    }
    this.enemyArrows = this.enemyArrows.filter((a) => a.t < a.dur + 0.05);
  }

  /** 火油灼烧地面：位于角色脚下，低对比、只保留 6 簇火舌。 */
  private drawFirePatches(ctx: CanvasRenderingContext2D): void {
    for (const f of this.firePatches) {
      const k = f.life / f.maxLife;
      const g = ctx.createRadialGradient(f.x, f.y, 2, f.x, f.y, f.radius);
      g.addColorStop(0, `rgba(255,176,84,${0.22 * k})`);
      g.addColorStop(1, 'rgba(255,120,60,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
      ctx.fill();
      const n = 6;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + this.time * 1.4;
        const rr = f.radius * (0.42 + (i % 3) * 0.18);
        const fx = f.x + Math.cos(a) * rr;
        const fy = f.y + Math.sin(a) * rr * 0.42 + 3;
        drawSmallFlame(ctx, fx, fy, 4.8 + Math.sin(this.time * 15 + i) * 1.1, this.time + i);
      }
    }
  }

  private drawRings(ctx: CanvasRenderingContext2D): void {
    for (const r of this.rings) {
      const k = 1 - r.life / r.maxLife;
      const eased = 1 - Math.pow(1 - k, 2.2);
      const radius = r.r0 + (r.r1 - r.r0) * eased;
      const alpha = Math.max(0, r.life / r.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      if (r.fill) {
        ctx.fillStyle = r.color;
        ctx.globalAlpha = alpha * 0.22;
        ctx.fill();
        ctx.globalAlpha = alpha;
      }
      ctx.strokeStyle = r.color;
      ctx.lineWidth = r.width * (0.5 + 0.5 * alpha);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    for (const p of this.particles) {
      const a = Math.max(0, Math.min(1, p.life / (p.maxLife * 0.6)));
      ctx.save();
      ctx.globalAlpha = a;
      if (p.shape === 'smoke') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1.2 - a * 0.4), 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      } else if (p.shape === 'spark') {
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.ellipse(0, 0, p.size * 1.6, p.size * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      } else if (p.shape === 'plus') {
        // 萨满治疗：上升的绿色小十字
        ctx.translate(p.x, p.y);
        ctx.strokeStyle = p.color;
        ctx.lineWidth = Math.max(1.6, p.size * 0.55);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-p.size, 0);
        ctx.lineTo(p.size, 0);
        ctx.moveTo(0, -p.size);
        ctx.lineTo(0, p.size);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.fill();
      }
      ctx.restore();
    }
  }

  private drawFloaters(ctx: CanvasRenderingContext2D): void {
    for (const f of this.floaters) {
      const a = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.45)));
      ctx.save();
      ctx.globalAlpha = a;
      const scale = f.life > f.maxLife - 0.1 ? 1.25 : 1;
      ctx.translate(f.x, f.y);
      ctx.scale(scale, scale);
      ctx.font = `900 ${f.size}px "Noto Sans SC","Microsoft YaHei","PingFang SC",sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2.6, f.size * 0.28);
      ctx.strokeStyle = 'rgba(36,28,34,0.92)';
      ctx.strokeText(f.text, 0, 0);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, 0, 0);
      ctx.restore();
    }
  }

  private drawAmbientFront(ctx: CanvasRenderingContext2D): void {
    // 落叶与花瓣
    for (const p of this.petals) {
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.globalAlpha = 0.78;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size * 1.55, p.size * 0.62, 0, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
      ctx.restore();
    }
    // 萤火虫
    for (let i = 0; i < 9; i++) {
      const fx = 20 + ((i * 71 + Math.sin(this.time * 0.5 + i) * 22 + 400) % 356);
      const fy = 350 + ((i * 53 + Math.cos(this.time * 0.7 + i * 2) * 16 + 300) % 340);
      const alpha = 0.25 + 0.35 * (0.5 + 0.5 * Math.sin(this.time * 2.2 + i * 1.7));
      ctx.save();
      ctx.globalAlpha = alpha;
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, 7);
      g.addColorStop(0, 'rgba(255,244,180,0.95)');
      g.addColorStop(0.35, 'rgba(255,230,130,0.5)');
      g.addColorStop(1, 'rgba(255,230,130,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawOverlay(ctx: CanvasRenderingContext2D, engine: GameEngine | null): void {
    // 顶部 / 底部暗角
    let g = ctx.createLinearGradient(0, 0, 0, 120);
    g.addColorStop(0, 'rgba(12,28,32,0.62)');
    g.addColorStop(0.55, 'rgba(12,28,32,0.22)');
    g.addColorStop(1, 'rgba(12,28,32,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, 120);

    g = ctx.createLinearGradient(0, 640, 0, H);
    g.addColorStop(0, 'rgba(9,22,27,0)');
    g.addColorStop(0.6, 'rgba(9,22,27,0.24)');
    g.addColorStop(1, 'rgba(9,22,27,0.6)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 640, W, 204);

    // 四角柔光暗角
    const v = ctx.createRadialGradient(W / 2, H * 0.45, 160, W / 2, H * 0.45, 480);
    v.addColorStop(0, 'rgba(8,22,24,0)');
    v.addColorStop(1, 'rgba(8,22,24,0.32)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, W, H);

    if (engine) {
      // 城门受击红闪
      if (this.gateFlash > 0.01) {
        const a = this.gateFlash * 0.28;
        const gg = ctx.createLinearGradient(0, 620, 0, 844);
        gg.addColorStop(0, 'rgba(214,46,40,0)');
        gg.addColorStop(1, `rgba(214,46,40,${a})`);
        ctx.fillStyle = gg;
        ctx.fillRect(0, 620, W, 224);
      }
      // 低城防警告
      if (engine.status === 'playing' && engine.gateHp <= 6) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 4.2);
        const gg = ctx.createRadialGradient(W / 2, H * 0.5, 150, W / 2, H * 0.5, 480);
        gg.addColorStop(0, 'rgba(220,50,40,0)');
        gg.addColorStop(1, `rgba(220,50,40,${0.12 + pulse * 0.1})`);
        ctx.fillStyle = gg;
        ctx.fillRect(0, 0, W, H);
      }
      // 擂鼓助威金光
      if (engine.warcryActive || this.warcryKick > 0.02) {
        const pulse = 0.5 + 0.5 * Math.sin(this.time * 8);
        const a = engine.warcryActive ? 0.16 + pulse * 0.08 : 0;
        const gg = ctx.createRadialGradient(W / 2, H * 0.45, 120, W / 2, H * 0.45, 460);
        gg.addColorStop(0, 'rgba(255,206,104,0)');
        gg.addColorStop(0.7, `rgba(255,190,84,${Math.max(a, this.warcryKick * 0.16)})`);
        gg.addColorStop(1, `rgba(255,160,60,${Math.max(a * 1.4, this.warcryKick * 0.26)})`);
        ctx.fillStyle = gg;
        ctx.fillRect(0, 0, W, H);
      }
    }

    // 闪屏
    if (this.flash) {
      const k = this.flash.life / this.flash.maxLife;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, k));
      ctx.fillStyle = this.flash.color;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
  }

  private updateEffects(dt: number): void {
    if (dt <= 0) {
      // 暂停时仍衰减界面型闪光，避免冻结
      return;
    }
    this.shake = Math.max(0, this.shake - dt * 26);
    this.warcryKick = Math.max(0, this.warcryKick - dt * 1.6);
    this.gateFlash = Math.max(0, this.gateFlash - dt * 2.2);
    if (this.flash) {
      this.flash.life -= dt;
      if (this.flash.life <= 0) this.flash = null;
    }
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += p.g * dt;
      p.vx *= Math.pow(p.drag, dt * 60);
      p.vy *= Math.pow(p.drag, dt * 60);
      p.rot += p.vr * dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const f of this.floaters) {
      f.life -= dt;
      f.y += f.vy * dt;
      f.vy += 12 * dt;
    }
    this.floaters = this.floaters.filter((f) => f.life > 0);
    for (const [id, f] of this.damageFloaters) {
      if (f.life <= 0 || !this.floaters.includes(f)) this.damageFloaters.delete(id);
    }
    for (const r of this.rings) r.life -= dt;
    this.rings = this.rings.filter((r) => r.life > 0);
    for (const f of this.firePatches) f.life -= dt;
    this.firePatches = this.firePatches.filter((f) => f.life > 0);
    if (this.bossFall) {
      this.bossFall.life -= dt;
      if (this.bossFall.life <= 0) this.bossFall = null;
    }
  }

  private updatePetals(dt: number): void {
    if (dt <= 0) return;
    for (const p of this.petals) {
      p.phase += dt;
      p.x += (p.vx + Math.sin(p.phase * 1.6) * 6) * dt;
      p.y += p.vy * dt;
      p.rot += p.vr * dt;
      if (p.x < -20) p.x = W + 16;
      if (p.y > H + 16) {
        p.y = -14;
        p.x = this.ambRand() * W;
      }
    }
  }
}

// ============================ 小绘图工具 ============================

function drawStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke = '#3b2b22'): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(a) * rad;
    const py = y + Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.2;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawTriangleDown(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, fill: string, stroke: string): void {
  ctx.beginPath();
  ctx.moveTo(x, y + r);
  ctx.lineTo(x - r * 1.1, y - r);
  ctx.lineTo(x, y - r * 0.45);
  ctx.lineTo(x + r * 1.1, y - r);
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  ctx.stroke();
}

function drawSmallFlame(ctx: CanvasRenderingContext2D, x: number, y: number, s: number, t: number): void {
  const wob = Math.sin(t * 13 + x * 0.2) * 0.3;
  ctx.save();
  ctx.translate(x, y);
  ctx.beginPath();
  ctx.moveTo(-s * 0.55, 0);
  ctx.quadraticCurveTo(-s * 0.9, -s * 0.7, -s * 0.05 + wob * s, -s * 1.5);
  ctx.quadraticCurveTo(s * 0.2, -s * 0.8, s * 0.65, -s * 0.9);
  ctx.quadraticCurveTo(s * 0.95, -s * 0.2, s * 0.5, 0);
  ctx.closePath();
  ctx.fillStyle = '#ff9440';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110,44,28,0.85)';
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-s * 0.25, -s * 0.05);
  ctx.quadraticCurveTo(-s * 0.1, -s * 0.65, s * 0.05 + wob * s * 0.6, -s * 1.05);
  ctx.quadraticCurveTo(s * 0.45, -s * 0.5, s * 0.25, -s * 0.05);
  ctx.closePath();
  ctx.fillStyle = '#ffe57e';
  ctx.fill();
  ctx.restore();
}
