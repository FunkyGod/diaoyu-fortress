/**
 * 程序化 Q 版角色绘制：作为原画精灵图缺位时的可靠后备，
 * 也用于卡牌与图鉴里的小头像。所有角色默认面朝右，脚底在原点 (0,0)。
 */

const OUT = '#2b2433';
const SKIN = '#ffe0bd';
const SKIN_SHADE = '#f2bd98';
const WOOD = '#8a5a35';
const WOOD_DARK = '#6b4227';
const GOLD = '#f6c453';
const IRON = '#5d666e';

type Ctx = CanvasRenderingContext2D;

function ell(ctx: Ctx, x: number, y: number, rx: number, ry: number, fill: string, stroke = true, lw = 2.2, rot = 0): void {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

function circ(ctx: Ctx, x: number, y: number, r: number, fill: string, stroke = true, lw = 2.2): void {
  ell(ctx, x, y, r, r, fill, stroke, lw);
}

function rr(ctx: Ctx, x: number, y: number, w: number, h: number, r: number, fill: string, stroke = true, lw = 2.2): void {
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
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.stroke();
  }
}

function line(ctx: Ctx, x1: number, y1: number, x2: number, y2: number, color: string, lw = 2.2, cap: CanvasLineCap = 'round'): void {
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.strokeStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = cap;
  ctx.stroke();
}

function poly(ctx: Ctx, pts: [number, number][], fill: string, stroke = true, lw = 2.2, close = true): void {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  if (close) ctx.closePath();
  if (fill !== 'none') {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.lineWidth = lw;
    ctx.strokeStyle = OUT;
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
}

function eye(ctx: Ctx, x: number, y: number, rx = 2.1, ry = 2.8, color = OUT): void {
  ell(ctx, x, y, rx, ry, color, false);
  circ(ctx, x - 0.7, y - 0.9, 0.75, '#ffffff', false);
}

function blush(ctx: Ctx, x: number, y: number, r = 2.4): void {
  ctx.globalAlpha = 0.55;
  ell(ctx, x, y, r * 1.5, r, '#ff8f8f', false);
  ctx.globalAlpha = 1;
}

function smile(ctx: Ctx, x: number, y: number, w = 3.2, depth = 1.6): void {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x, y + depth, x + w, y);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function star(ctx: Ctx, x: number, y: number, r: number, fill: string): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.45;
    ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
}

function flame(ctx: Ctx, x: number, y: number, s: number, t: number): void {
  const wob = Math.sin(t * 13 + x) * 0.15;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.beginPath();
  ctx.moveTo(0, 4);
  ctx.bezierCurveTo(-7, 2, -6, -5, -1 + wob * 4, -10);
  ctx.bezierCurveTo(-1, -5, 4, -6, 5 + wob * 3, -12);
  ctx.bezierCurveTo(10, -4, 7, 2, 0, 4);
  ctx.fillStyle = '#ff8a3d';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = '#8f3b22';
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 3);
  ctx.bezierCurveTo(-3, 1, -2, -3, 1, -7);
  ctx.bezierCurveTo(4, -2, 5, 1, 0, 3);
  ctx.fillStyle = '#ffe27a';
  ctx.fill();
  ctx.restore();
}

// ============================== 守军 ==============================

function drawCrossbow(ctx: Ctx, level: number, t: number, attack: number): void {
  const bob = Math.sin(t * 2.4 + 0.4) * 1.1;
  const recoil = attack > 0 ? -Math.sin(attack * Math.PI) * 4 : 0;
  ctx.save();
  ctx.translate(0, bob);
  // 腿与靴子
  rr(ctx, -9, -14, 8, 11, 3, '#4d3b36');
  rr(ctx, 2, -14, 8, 11, 3, '#4d3b36');
  rr(ctx, -10, -6, 10, 6, 3, '#3b2d2c');
  rr(ctx, 1, -6, 10, 6, 3, '#3b2d2c');
  // 披风/短衣
  ctx.beginPath();
  ctx.moveTo(-12, -32);
  ctx.quadraticCurveTo(-22, -20, -17, -8);
  ctx.quadraticCurveTo(-9, -12, -7, -24);
  ctx.closePath();
  ctx.fillStyle = '#23736c';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -12, -34, 24, 25, 8, '#2f9388');
  if (level >= 2) rr(ctx, -12, -35, 24, 6, 3, '#f1c766', true, 1.8);
  rr(ctx, -12, -21, 24, 5, 2, GOLD, true, 1.8);
  circ(ctx, 0, -18.5, 2, '#7a4a24');
  // 头部
  circ(ctx, -15, -45, 3.4, SKIN);
  circ(ctx, 15, -45, 3.4, SKIN);
  circ(ctx, 0, -46, 15.5, SKIN);
  // 头盔
  ctx.beginPath();
  ctx.arc(0, -49, 17, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#287c78';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -17, -51, 34, 6, 3, GOLD, true, 1.9);
  circ(ctx, 0, -53.5, 2.6, '#fff2c2', true, 1.4);
  // 红缨
  ctx.beginPath();
  ctx.moveTo(0, -65);
  ctx.quadraticCurveTo(7, -74, 12, -66);
  ctx.quadraticCurveTo(7, -68, 3, -62);
  ctx.closePath();
  ctx.fillStyle = '#e85743';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 五官
  eye(ctx, -5.5, -44);
  eye(ctx, 5.2, -44);
  blush(ctx, -10, -38.5);
  blush(ctx, 10, -38.5);
  smile(ctx, 0, -39.5, 3, 1.6);
  // 连弩
  ctx.save();
  ctx.translate(8 + recoil, -27);
  line(ctx, -2, 0, 26, 0, WOOD, 5);
  line(ctx, 3, -1, 25, -1, '#b07a45', 1.6);
  ctx.beginPath();
  ctx.moveTo(24, -10);
  ctx.quadraticCurveTo(31, 0, 24, 10);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.strokeStyle = '#c79352';
  ctx.lineWidth = 2.4;
  ctx.stroke();
  line(ctx, 24, -9, 24, 9, '#efe3c6', 1.2);
  line(ctx, 16, 0, 34, 0, '#f8edd2', 2);
  poly(ctx, [[34, 0], [29, -2.6], [29, 2.6]], '#ffe08a', true, 1.2);
  ctx.restore();
  circ(ctx, 8 + recoil, -26, 3.6, SKIN, true, 1.8);
  circ(ctx, 18 + recoil, -25, 3.2, SKIN, true, 1.8);
  ctx.restore();
}

function drawCatapult(ctx: Ctx, level: number, t: number, attack: number): void {
  const bob = Math.sin(t * 2.1 + 1.2) * 1;
  ctx.save();
  ctx.translate(0, bob);
  // 小投石机
  const arm = attack > 0 ? Math.sin(attack * Math.PI) : 0;
  line(ctx, 9, -8, 32, -8, WOOD_DARK, 5);
  circ(ctx, 11, -8, 5.8, WOOD, true, 2);
  circ(ctx, 29, -8, 5.8, WOOD, true, 2);
  circ(ctx, 11, -8, 2, '#e6c065', true, 1.3);
  circ(ctx, 29, -8, 2, '#e6c065', true, 1.3);
  line(ctx, 14, -9, 19, -33, WOOD_DARK, 4.2);
  line(ctx, 28, -9, 23, -33, WOOD_DARK, 4.2);
  circ(ctx, 21, -33, 3.2, GOLD, true, 1.8);
  const ang = -0.9 + arm * 1.4;
  const ax = 21 + Math.cos(ang) * 21;
  const ay = -33 + Math.sin(ang) * 21;
  line(ctx, 21, -33, ax, ay, WOOD, 4.6);
  // 石弹
  circ(ctx, ax + 2, ay - 3, 5.2, '#a9b0b3', true, 2);
  ell(ctx, ax, ay - 4.5, 2, 1.4, '#d9dfe0', false);
  // 小兵
  rr(ctx, -18, -14, 8, 11, 3, '#584237');
  rr(ctx, -7, -14, 8, 11, 3, '#584237');
  rr(ctx, -19, -6, 10, 6, 3, '#3e2e29');
  rr(ctx, -8, -6, 10, 6, 3, '#3e2e29');
  rr(ctx, -21, -35, 25, 25, 9, '#b77943');
  rr(ctx, -21, -22, 25, 5, 2, '#7e512c', true, 1.8);
  if (level >= 2) rr(ctx, 3, -32, 7, 13, 3, '#f1c766', true, 1.8);
  circ(ctx, -8, -47, 15, SKIN);
  // 头巾
  ctx.beginPath();
  ctx.arc(-8, -51, 15.5, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#d99b3e';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -24, -53, 32, 5.5, 2.5, '#f6c453', true, 1.8);
  line(ctx, 8, -52, 16, -48, '#d99b3e', 4);
  eye(ctx, -13, -46);
  eye(ctx, -3, -46);
  blush(ctx, -18, -40);
  blush(ctx, 2, -40);
  smile(ctx, -8, -41, 3, 1.5);
  circ(ctx, 4, -28, 3.8, SKIN, true, 1.8);
  ctx.restore();
}

function drawFire(ctx: Ctx, level: number, t: number, attack: number): void {
  const bob = Math.sin(t * 2.5 + 2) * 1.2;
  const throwY = attack > 0 ? -Math.sin(attack * Math.PI) * 5 : 0;
  ctx.save();
  ctx.translate(0, bob);
  // 腿
  rr(ctx, -8, -13, 7, 10, 3, '#f3c9a6');
  rr(ctx, 2, -13, 7, 10, 3, '#f3c9a6');
  rr(ctx, -9, -6, 9, 6, 3, '#8e3f38');
  rr(ctx, 1, -6, 9, 6, 3, '#8e3f38');
  // 衣裙
  poly(ctx, [[-11, -31], [11, -31], [16, -10], [-16, -10]], '#3f9480');
  line(ctx, -12, -13, 12, -13, GOLD, 2.4);
  if (level >= 2) line(ctx, 0, -30, 0, -14, '#8ed7c2', 2);
  rr(ctx, -11, -34, 22, 10, 5, '#34806f');
  // 手与火油罐
  ctx.save();
  ctx.translate(16, -24 + throwY);
  if (attack > 0) ctx.rotate(-attack * 0.8);
  circ(ctx, 0, 0, 9.2, '#c96b47', true, 2.2);
  rr(ctx, -6, -10, 12, 4.5, 2, '#8f4b35', true, 1.8);
  line(ctx, -6, -1, 6, -1, '#f4b277', 1.5);
  line(ctx, -5, 4, 5, 4, '#f4b277', 1.5);
  flame(ctx, 0, -10, 0.9, t);
  ctx.restore();
  circ(ctx, 12, -31 + throwY, 3.6, SKIN, true, 1.8);
  // 头发与双髻
  circ(ctx, 0, -45, 15.5, SKIN);
  circ(ctx, -15, -47, 4.6, '#3e2a2f');
  ctx.beginPath();
  ctx.arc(0, -47, 16, Math.PI * 1.03, Math.PI * 1.97);
  ctx.quadraticCurveTo(6, -55, -10, -52);
  ctx.closePath();
  ctx.fillStyle = '#4a2e32';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  circ(ctx, -16, -58, 6.2, '#4a2e32');
  circ(ctx, 16, -58, 6.2, '#4a2e32');
  // 发带
  line(ctx, -19, -58, -13, -56, '#ffa23e', 2.4);
  line(ctx, 13, -56, 19, -58, '#ffa23e', 2.4);
  // 五官
  eye(ctx, -5.6, -44);
  eye(ctx, 5.4, -44);
  blush(ctx, -10, -38.5);
  blush(ctx, 10, -38.5);
  smile(ctx, 0, -39, 3.2, 1.8);
  ctx.restore();
}

function drawHeavy(ctx: Ctx, level: number, t: number, attack: number): void {
  const bob = Math.sin(t * 2 + 0.8) * 0.8;
  const recoil = attack > 0 ? -Math.sin(attack * Math.PI) * 5 : 0;
  ctx.save();
  ctx.translate(0, bob);
  // 腿
  rr(ctx, -12, -15, 9, 12, 3, '#394654');
  rr(ctx, 3, -15, 9, 12, 3, '#394654');
  rr(ctx, -13, -7, 11, 7, 3, '#2c2f3a');
  rr(ctx, 2, -7, 11, 7, 3, '#2c2f3a');
  // 披风
  ctx.beginPath();
  ctx.moveTo(-13, -38);
  ctx.quadraticCurveTo(-26, -22, -18, -8);
  ctx.quadraticCurveTo(-9, -14, -8, -28);
  ctx.closePath();
  ctx.fillStyle = '#7d2d2d';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 身体
  rr(ctx, -14, -38, 28, 27, 8, '#3c5c7a');
  if (level >= 2) {
    rr(ctx, -14, -22, 28, 6, 2, GOLD, true, 1.8);
    rr(ctx, -7, -36, 14, 5, 2, '#d7e3ec', true, 1.6);
  }
  rr(ctx, -14, -24, 28, 5, 2, '#283b4e', true, 1.8);
  circ(ctx, 0, -21, 2.4, GOLD, true, 1.6);
  // 头
  circ(ctx, -15.5, -52, 3.4, SKIN);
  circ(ctx, 15.5, -52, 3.4, SKIN);
  circ(ctx, 0, -52, 15.5, SKIN);
  // 铁盔
  ctx.beginPath();
  ctx.arc(0, -55, 17, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#586b7d';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -17, -57, 34, 5.5, 2.5, '#d7e3ec', true, 1.8);
  poly(ctx, [[-14, -69], [-19, -78], [-9, -72]], '#d7e3ec', true, 1.8);
  poly(ctx, [[14, -69], [19, -78], [9, -72]], '#d7e3ec', true, 1.8);
  // 五官
  eye(ctx, -5.5, -50, 2, 2.6);
  eye(ctx, 5.3, -50, 2, 2.6);
  line(ctx, -9, -54.5, -3, -53.5, OUT, 1.8);
  line(ctx, 9, -54.5, 3, -53.5, OUT, 1.8);
  blush(ctx, -10.5, -45, 2.2);
  blush(ctx, 10.5, -45, 2.2);
  line(ctx, -2.4, -44.4, 2.6, -44.4, OUT, 1.6);
  // 神臂巨弩
  ctx.save();
  ctx.translate(6 + recoil, -30);
  line(ctx, -6, 0, 38, 0, WOOD, 6.5);
  line(ctx, 0, -1.5, 36, -1.5, '#b98552', 1.8);
  ctx.beginPath();
  ctx.moveTo(31, -19);
  ctx.quadraticCurveTo(45, -8, 43, 0);
  ctx.quadraticCurveTo(45, 8, 31, 19);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.strokeStyle = '#d7a35e';
  ctx.lineWidth = 3;
  ctx.stroke();
  line(ctx, 31, -18, 36, 0, '#f6ecd6', 1.5);
  line(ctx, 31, 18, 36, 0, '#f6ecd6', 1.5);
  line(ctx, 20, 0, 46, 0, '#fbf1dc', 2.8);
  poly(ctx, [[49, 0], [42, -4], [42, 4]], '#d7e3ec', true, 1.5);
  ctx.restore();
  circ(ctx, 12 + recoil, -28, 4, SKIN, true, 1.9);
  ctx.restore();
}

function drawDrummer(ctx: Ctx, level: number, t: number, attack: number): void {
  const bob = Math.abs(Math.sin(t * 5.2)) * 2.2;
  const hit = attack > 0 ? Math.sin(attack * Math.PI) : Math.abs(Math.sin(t * 5.2));
  ctx.save();
  ctx.translate(0, -bob * 0.5);
  rr(ctx, -10, -13, 8, 10, 3, '#5b4038');
  rr(ctx, 2, -13, 8, 10, 3, '#5b4038');
  rr(ctx, -11, -6, 10, 6, 3, '#3d2b27');
  rr(ctx, 1, -6, 10, 6, 3, '#3d2b27');
  // 红马甲
  rr(ctx, -12, -35, 24, 24, 9, '#c73e3a');
  rr(ctx, -4, -35, 8, 22, 3, '#f4e3bf', true, 1.6);
  line(ctx, -7, -33, -11, -24, GOLD, 2.2);
  line(ctx, 7, -33, 11, -24, GOLD, 2.2);
  // 战鼓
  circ(ctx, 0, -18, 11.5, '#e9d4ac', true, 2.2);
  circ(ctx, 0, -18, 9, '#b5342f', true, 1.8);
  circ(ctx, 0, -18, 3, '#f6c453', true, 1.4);
  if (level >= 2) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      circ(ctx, Math.cos(a) * 10.2, -18 + Math.sin(a) * 10.2, 1, GOLD, false);
    }
  }
  // 鼓槌
  const a1 = -0.9 + hit * 0.8;
  const a2 = -0.9 - hit * 0.35;
  line(ctx, -11, -31, -11 + Math.cos(a1) * 13, -31 - Math.sin(a1) * 13, '#8a5a35', 2.6);
  circ(ctx, -11 + Math.cos(a1) * 13, -31 - Math.sin(a1) * 13, 2.6, '#ffe6b8', true, 1.4);
  line(ctx, 11, -31, 11 + Math.cos(a2) * 13, -31 - Math.sin(a2) * 13, '#8a5a35', 2.6);
  circ(ctx, 11 + Math.cos(a2) * 13, -31 - Math.sin(a2) * 13, 2.6, '#ffe6b8', true, 1.4);
  // 头
  circ(ctx, 0, -47, 15.5, SKIN);
  ctx.beginPath();
  ctx.arc(0, -49, 16, Math.PI * 1.02, Math.PI * 1.98);
  ctx.quadraticCurveTo(0, -57, -12, -53);
  ctx.closePath();
  ctx.fillStyle = '#4a2e32';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  circ(ctx, -14, -61, 6.4, '#4a2e32');
  circ(ctx, 14, -61, 6.4, '#4a2e32');
  line(ctx, -18, -61, -11, -58, '#e85743', 2.4);
  line(ctx, 18, -61, 11, -58, '#e85743', 2.4);
  // 开心表情
  ctx.beginPath();
  ctx.arc(-5, -46, 2.4, Math.PI * 1.1, Math.PI * 1.9);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(5, -46, 2.4, Math.PI * 1.1, Math.PI * 1.9);
  ctx.stroke();
  blush(ctx, -10.5, -41.5);
  blush(ctx, 10.5, -41.5);
  ctx.beginPath();
  ctx.arc(0, -42.5, 3.4, 0.1, Math.PI - 0.1);
  ctx.closePath();
  ctx.fillStyle = '#d45b55';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.restore();
}

// ============================== 敌军 ==============================

function drawHorse(ctx: Ctx, body: string, mane: string, accent: string, t: number, speed = 1): void {
  const gallop = Math.sin(t * 9 * speed) * 2.4;
  // 尾巴
  ctx.beginPath();
  ctx.moveTo(-20, -30);
  ctx.quadraticCurveTo(-31, -29 + gallop * 0.6, -29, -16 + gallop);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 7;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.strokeStyle = mane;
  ctx.lineWidth = 4;
  ctx.stroke();
  // 远侧腿
  line(ctx, -13, -17, -16 - gallop, -3, OUT, 7);
  line(ctx, -13, -17, -16 - gallop, -3, body, 4);
  line(ctx, 13, -17, 19 + gallop, -3, OUT, 7);
  line(ctx, 13, -17, 19 + gallop, -3, body, 4);
  // 身体
  ell(ctx, 0, -25, 22, 13, body);
  // 鞍毯
  ctx.beginPath();
  ctx.moveTo(-10, -35);
  ctx.quadraticCurveTo(0, -39, 11, -35);
  ctx.lineTo(11, -22);
  ctx.quadraticCurveTo(0, -19, -10, -22);
  ctx.closePath();
  ctx.fillStyle = accent;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  line(ctx, -8, -23, 9, -23, GOLD, 1.8);
  // 近侧腿
  line(ctx, -8, -17, -8 + gallop, -3, OUT, 7.5);
  line(ctx, -8, -17, -8 + gallop, -3, body, 4.3);
  line(ctx, 17, -17, 15 - gallop, -3, OUT, 7.5);
  line(ctx, 17, -17, 15 - gallop, -3, body, 4.3);
  // 蹄
  rr(ctx, -11 + gallop, -5, 8, 5, 2, '#3b2b28', true, 1.6);
  rr(ctx, 11 - gallop, -5, 8, 5, 2, '#3b2b28', true, 1.6);
  // 脖子与头
  ctx.beginPath();
  ctx.moveTo(10, -33);
  ctx.quadraticCurveTo(20, -39, 23, -48);
  ctx.lineTo(31, -44);
  ctx.quadraticCurveTo(27, -34, 17, -27);
  ctx.closePath();
  ctx.fillStyle = body;
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 耳朵
  poly(ctx, [[20, -50], [21, -59], [26, -52]], body, true, 1.9);
  ell(ctx, 29, -42, 9, 8, body);
  ell(ctx, 34, -39, 6.4, 5.2, body, false);
  // 鬃毛
  ctx.beginPath();
  ctx.moveTo(14, -38);
  ctx.quadraticCurveTo(19, -52, 28, -54);
  ctx.quadraticCurveTo(23, -45, 24, -37);
  ctx.closePath();
  ctx.fillStyle = mane;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 眼睛、鼻息
  eye(ctx, 28.5, -44, 1.8, 2.3);
  circ(ctx, 37.5, -41, 1, '#3b2b28', false);
  // 缰绳
  line(ctx, 22, -39, 36, -42, '#b23a35', 1.8);
  line(ctx, 22, -39, 6, -32, '#b23a35', 1.8);
}

function drawRiderHead(ctx: Ctx, x: number, y: number, r = 10.5): void {
  circ(ctx, x, y, r, SKIN);
}

function drawEnemyLight(ctx: Ctx, t: number, phase: number): void {
  const bob = Math.sin(t * 9 + phase) * 1.2;
  ctx.save();
  ctx.translate(0, bob);
  drawHorse(ctx, '#d8a968', '#6d4a35', '#7d5ba6', t + phase * 0.2, 1.1);
  // 骑手
  ctx.translate(-2, 0);
  rr(ctx, -8, -45, 16, 16, 6, '#7d5ba6');
  line(ctx, -7, -38, 6, -36, '#f6c453', 2);
  // 手臂与短矛
  line(ctx, 5, -40, 15, -43, '#7d5ba6', 5);
  line(ctx, 14, -43, 31, -49, WOOD_DARK, 3.2);
  poly(ctx, [[31, -49], [38, -51], [33, -45]], '#d7e3ec', true, 1.6);
  circ(ctx, 15, -43, 3.2, SKIN, true, 1.7);
  drawRiderHead(ctx, 0, -55, 10);
  // 毛边帽
  ctx.beginPath();
  ctx.arc(0, -58, 11.5, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#f0d8ad';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -11.5, -60, 23, 4.6, 2, '#b7875a', true, 1.7);
  line(ctx, 11, -56, 14, -43, '#f0d8ad', 4.2);
  eye(ctx, -3.5, -53, 1.8, 2.4);
  eye(ctx, 3.8, -53, 1.8, 2.4);
  smile(ctx, 0, -49, 2.4, 1.2);
  ctx.restore();
}

function drawEnemyShield(ctx: Ctx, t: number, phase: number): void {
  const bob = Math.sin(t * 7 + phase) * 1;
  ctx.save();
  ctx.translate(0, bob);
  drawHorse(ctx, '#a36c48', '#43332e', '#8c4d3c', t + phase * 0.2, 0.9);
  ctx.translate(-2, 0);
  rr(ctx, -9, -46, 18, 17, 6, '#6c6e78');
  rr(ctx, -8, -40, 16, 4, 2, GOLD, true, 1.6);
  drawRiderHead(ctx, 0, -55, 10);
  // 铁盔
  ctx.beginPath();
  ctx.arc(0, -58, 12, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#707785';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -12, -60, 24, 5, 2, '#c6ccd3', true, 1.7);
  line(ctx, 0, -70, 0, -64, '#707785', 3);
  eye(ctx, -3.6, -53, 1.8, 2.3);
  eye(ctx, 3.6, -53, 1.8, 2.3);
  line(ctx, -5, -48, 4, -48, OUT, 1.5);
  // 圆盾
  circ(ctx, 15, -37, 13, '#9a6338', true, 2.2);
  circ(ctx, 15, -37, 9.5, '#b57945', true, 1.7);
  circ(ctx, 15, -37, 3.5, GOLD, true, 1.4);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.785;
    circ(ctx, 15 + Math.cos(a) * 9.5, -37 + Math.sin(a) * 9.5, 1.2, '#d7e3ec', false);
  }
  circ(ctx, 9, -36, 3.2, SKIN, true, 1.7);
  ctx.restore();
}

function drawEnemyArcher(ctx: Ctx, t: number, phase: number, drawArrow = false): void {
  const bob = Math.sin(t * 8 + phase) * 1.1;
  ctx.save();
  ctx.translate(0, bob);
  drawHorse(ctx, '#d2a65f', '#755233', '#4e8a6b', t + phase * 0.2, 1);
  ctx.translate(-2, 0);
  rr(ctx, -8, -45, 16, 16, 6, '#4e8a6b');
  line(ctx, -8, -37, 7, -35, '#f6c453', 1.8);
  drawRiderHead(ctx, 0, -55, 10);
  // 尖顶帽
  poly(ctx, [[-11, -60], [0, -73], [11, -60]], '#3b6f58', true, 2);
  rr(ctx, -12, -62, 24, 4.5, 2, '#f6c453', true, 1.6);
  eye(ctx, -3.6, -53, 1.8, 2.3);
  eye(ctx, 3.6, -53, 1.8, 2.3);
  line(ctx, -3, -48, 3, -48, OUT, 1.4);
  // 弓
  ctx.beginPath();
  ctx.moveTo(13, -52);
  ctx.quadraticCurveTo(24, -42, 27, -33);
  ctx.quadraticCurveTo(29, -26, 20, -20);
  ctx.strokeStyle = OUT;
  ctx.lineWidth = 4.6;
  ctx.stroke();
  ctx.strokeStyle = '#c79052';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  line(ctx, 13, -51, 20, -21, '#efe3c6', 1.1);
  if (drawArrow) line(ctx, 11, -37, 32, -36, '#f8edd2', 2);
  circ(ctx, 13, -37, 3.2, SKIN, true, 1.7);
  ctx.restore();
}

function drawEnemyShaman(ctx: Ctx, t: number, phase: number): void {
  const bob = Math.sin(t * 6 + phase) * 1.2;
  ctx.save();
  ctx.translate(0, bob);
  drawHorse(ctx, '#a9a3a0', '#5f5653', '#3f9a79', t + phase * 0.2, 0.8);
  ctx.translate(-2, 0);
  // 法杖
  line(ctx, 15, -36, 16, -66, WOOD_DARK, 3.2);
  circ(ctx, 16, -68, 5.2, '#6fe0b2', true, 2);
  ctx.globalAlpha = 0.35;
  circ(ctx, 16, -68, 9 + Math.sin(t * 3 + phase) * 1.5, '#6fe0b2', false);
  ctx.globalAlpha = 1;
  rr(ctx, -9, -46, 18, 17, 6, '#2f7d67');
  line(ctx, -8, -39, 7, -37, GOLD, 2);
  drawRiderHead(ctx, 0, -55, 10);
  // 羽冠
  const feathers: [number, number, string][] = [
    [-10, -74, '#f6c453'],
    [0, -82, '#e85743'],
    [10, -74, '#4fb7a3'],
  ];
  for (const [fx, fy, col] of feathers) {
    ctx.beginPath();
    ctx.moveTo(0, -63);
    ctx.quadraticCurveTo(fx * 0.5, fy + 6, fx, fy);
    ctx.strokeStyle = OUT;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = 2.8;
    ctx.stroke();
    circ(ctx, fx, fy, 2.2, col, true, 1.3);
  }
  // 面具感的脸
  eye(ctx, -3.6, -54, 1.8, 2.3);
  eye(ctx, 3.6, -54, 1.8, 2.3);
  line(ctx, -4, -48, 4, -48, '#b23a35', 1.8);
  line(ctx, 0, -64, 0, -66, GOLD, 2);
  ctx.restore();
}

function drawEnemyElite(ctx: Ctx, t: number, phase: number): void {
  const bob = Math.sin(t * 9 + phase) * 1.2;
  ctx.save();
  ctx.translate(0, bob);
  drawHorse(ctx, '#4a3a3e', '#211b20', '#8d2b2b', t + phase * 0.2, 1.15);
  ctx.translate(-2, 0);
  // 披风
  ctx.beginPath();
  ctx.moveTo(-8, -47);
  ctx.quadraticCurveTo(-24, -38, -26 - Math.sin(t * 8) * 2, -24);
  ctx.quadraticCurveTo(-14, -28, -8, -36);
  ctx.closePath();
  ctx.fillStyle = '#a42f2f';
  ctx.fill();
  ctx.lineWidth = 2.2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -9, -47, 18, 17, 6, '#40333f');
  rr(ctx, -9, -42, 18, 5, 2, '#8d2b2b', true, 1.6);
  line(ctx, -8, -36, 7, -34, GOLD, 1.8);
  drawRiderHead(ctx, 0, -56, 10);
  // 角盔
  ctx.beginPath();
  ctx.arc(0, -59, 12, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#4a3a44';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -12, -61, 24, 4.8, 2, GOLD, true, 1.6);
  poly(ctx, [[-11, -68], [-18, -78], [-5, -71]], '#d7e3ec', true, 1.8);
  poly(ctx, [[11, -68], [18, -78], [5, -71]], '#d7e3ec', true, 1.8);
  eye(ctx, -3.6, -55, 1.8, 2.4);
  eye(ctx, 3.6, -55, 1.8, 2.4);
  line(ctx, -5, -49, 4, -49, OUT, 1.5);
  // 长枪
  line(ctx, 6, -36, 38, -54, '#3d2c28', 4);
  poly(ctx, [[40, -55], [47, -60], [42, -51]], '#d7e3ec', true, 1.6);
  poly(ctx, [[25, -47], [20, -46], [24, -42]], '#e85743', true, 1.4);
  circ(ctx, 11, -37, 3.2, SKIN, true, 1.7);
  ctx.restore();
}

function drawEnemyRam(ctx: Ctx, t: number, phase: number): void {
  const roll = t * 5;
  ctx.save();
  // 旗
  line(ctx, -21, -40, -21, -64, WOOD_DARK, 3.2);
  ctx.beginPath();
  ctx.moveTo(-21, -63);
  ctx.quadraticCurveTo(-30, -58, -36, -63);
  ctx.quadraticCurveTo(-36, -52, -43, -50 - Math.sin(roll) * 2);
  ctx.lineTo(-21, -48);
  ctx.closePath();
  ctx.fillStyle = '#b23a35';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 轮子
  for (const wx of [-17, 14]) {
    circ(ctx, wx, -11, 11.5, '#4a3628', true, 2.4);
    circ(ctx, wx, -11, 7.4, '#a8784d', true, 1.8);
    circ(ctx, wx, -11, 2.5, GOLD, true, 1.4);
    for (let i = 0; i < 4; i++) {
      const a = roll + (i / 4) * Math.PI * 2;
      line(ctx, wx + Math.cos(a) * 3, -11 + Math.sin(a) * 3, wx + Math.cos(a) * 7, -11 + Math.sin(a) * 7, '#4a3628', 2);
    }
  }
  // 底盘与车身
  rr(ctx, -31, -23, 58, 13, 5, '#8b5a35');
  poly(ctx, [[-27, -23], [-15, -40], [18, -40], [31, -23]], '#a9794a');
  line(ctx, -20, -24, -12, -38, '#6f4527', 2);
  line(ctx, -8, -24, -2, -38, '#6f4527', 2);
  line(ctx, 4, -24, 10, -38, '#6f4527', 2);
  line(ctx, 16, -24, 20, -36, '#6f4527', 2);
  rr(ctx, -14, -34, 26, 5.5, 2, '#6b6b75', true, 1.6);
  circ(ctx, -5, -31, 2, GOLD, true, 1.2);
  circ(ctx, 7, -31, 2, GOLD, true, 1.2);
  // 小驾驶员
  circ(ctx, -2, -44, 6.2, SKIN);
  ctx.beginPath();
  ctx.arc(-2, -46, 7, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#6c6e78';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  eye(ctx, -4.2, -44, 1.3, 1.8);
  eye(ctx, 0.4, -44, 1.3, 1.8);
  // 撞木
  const ram = Math.sin(roll * 2) * 2;
  ctx.save();
  ctx.translate(ram, 0);
  rr(ctx, 10, -30, 38, 11, 5, '#6c4527', true, 2.2);
  line(ctx, 16, -27, 42, -27, '#9b6c3f', 1.8);
  rr(ctx, 43, -34, 12, 19, 5, '#d7a35e', true, 2.2);
  // 羊角
  ctx.beginPath();
  ctx.moveTo(46, -35);
  ctx.quadraticCurveTo(43, -44, 51, -45);
  ctx.quadraticCurveTo(49, -39, 51, -35);
  ctx.closePath();
  ctx.fillStyle = '#f4e3bf';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(53, -36);
  ctx.quadraticCurveTo(59, -45, 55, -48);
  ctx.quadraticCurveTo(60, -41, 57, -35);
  ctx.closePath();
  ctx.fillStyle = '#f4e3bf';
  ctx.fill();
  ctx.stroke();
  eye(ctx, 51, -28, 1.5, 1.8, '#b23a35');
  line(ctx, 47, -23, 52, -23, OUT, 1.5);
  ctx.restore();
  ctx.restore();
}

function drawEnemyBoss(ctx: Ctx, t: number, phase: number): void {
  const bob = Math.sin(t * 5 + phase) * 1.4;
  ctx.save();
  ctx.translate(0, bob);
  // 战旗
  line(ctx, -30, -55, -30, -96, WOOD_DARK, 4);
  ctx.beginPath();
  ctx.moveTo(-30, -95);
  ctx.quadraticCurveTo(-44, -88, -58, -96 - Math.sin(t * 4) * 3);
  ctx.quadraticCurveTo(-52, -78, -60, -68);
  ctx.lineTo(-30, -70);
  ctx.closePath();
  ctx.fillStyle = '#a72626';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  ctx.save();
  ctx.translate(-43, -81);
  ctx.fillStyle = GOLD;
  ctx.font = 'bold 15px "KaiTi","STKaiti",serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('蒙', 0, 0);
  ctx.restore();
  // 披风
  ctx.beginPath();
  ctx.moveTo(-12, -68);
  ctx.quadraticCurveTo(-37, -56, -40 - Math.sin(t * 5) * 3, -34);
  ctx.quadraticCurveTo(-20, -39, -8, -52);
  ctx.closePath();
  ctx.fillStyle = '#8f2226';
  ctx.fill();
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 战马（放大版）
  ctx.save();
  ctx.scale(1.45, 1.45);
  drawHorse(ctx, '#473937', '#1f1a1e', '#b0853a', t, 0.75);
  ctx.restore();
  // 骑手
  ctx.translate(-2, -4);
  rr(ctx, -12, -64, 24, 24, 8, '#352c36');
  rr(ctx, -12, -56, 24, 6, 2, '#8f2226', true, 1.8);
  rr(ctx, -8, -67, 16, 7, 3, GOLD, true, 1.8);
  line(ctx, -8, -50, 8, -47, GOLD, 2);
  circ(ctx, 0, -56, 3, '#d7e3ec', true, 1.5);
  // 弯刀
  line(ctx, 10, -52, 29, -48, '#6f4a28', 4);
  ctx.beginPath();
  ctx.moveTo(28, -49);
  ctx.quadraticCurveTo(44, -59, 50, -43);
  ctx.quadraticCurveTo(40, -51, 29, -44);
  ctx.closePath();
  ctx.fillStyle = '#d7e3ec';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  circ(ctx, 11, -51, 4, SKIN, true, 1.9);
  // 头
  circ(ctx, 0, -77, 14.5, SKIN);
  // 胡须
  ctx.beginPath();
  ctx.moveTo(-11, -73);
  ctx.quadraticCurveTo(-17, -64, -9, -67);
  ctx.quadraticCurveTo(0, -63, 9, -67);
  ctx.quadraticCurveTo(17, -64, 11, -73);
  ctx.quadraticCurveTo(0, -69, -11, -73);
  ctx.closePath();
  ctx.fillStyle = '#3a2b2f';
  ctx.fill();
  ctx.lineWidth = 1.8;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  // 金冠战盔
  ctx.beginPath();
  ctx.arc(0, -80, 16.5, Math.PI, 0);
  ctx.closePath();
  ctx.fillStyle = '#5d4038';
  ctx.fill();
  ctx.lineWidth = 2.4;
  ctx.strokeStyle = OUT;
  ctx.stroke();
  rr(ctx, -17, -82, 34, 6, 3, GOLD, true, 2);
  poly(ctx, [[-12, -91], [-10, -103], [-4, -94]], GOLD, true, 1.9);
  poly(ctx, [[-4, -94], [0, -108], [4, -94]], GOLD, true, 1.9);
  poly(ctx, [[4, -94], [10, -103], [12, -91]], GOLD, true, 1.9);
  circ(ctx, 0, -95, 3.2, '#e85743', true, 1.5);
  // 怒眉与眼
  line(ctx, -9, -80, -3, -78, OUT, 2.2);
  line(ctx, 9, -80, 3, -78, OUT, 2.2);
  eye(ctx, -5.2, -75, 2.2, 2.8);
  eye(ctx, 5.2, -75, 2.2, 2.8);
  line(ctx, -3, -67, 3, -67, OUT, 1.8);
  ctx.restore();
}

// ============================== 对外接口 ==============================

export type ChibiUnit = 'crossbow' | 'catapult' | 'fire' | 'heavy' | 'drummer';
export type ChibiEnemy = 'light' | 'shield' | 'archer' | 'ram' | 'shaman' | 'elite' | 'boss';

export interface ChibiState {
  level?: number;
  time?: number;
  attack?: number;
  phase?: number;
}

/** 在给定上下文绘制守军，脚底在 (0,0)。调用方负责缩放与翻转。 */
export function drawChibiUnit(ctx: Ctx, type: ChibiUnit, state: ChibiState = {}): void {
  const t = state.time ?? 0;
  const level = state.level ?? 1;
  const attack = state.attack ?? 0;
  switch (type) {
    case 'crossbow':
      drawCrossbow(ctx, level, t, attack);
      break;
    case 'catapult':
      drawCatapult(ctx, level, t, attack);
      break;
    case 'fire':
      drawFire(ctx, level, t, attack);
      break;
    case 'heavy':
      drawHeavy(ctx, level, t, attack);
      break;
    case 'drummer':
      drawDrummer(ctx, level, t, attack);
      break;
  }
}

/** 在给定上下文绘制敌军，脚底在 (0,0)，默认面朝右。 */
export function drawChibiEnemy(ctx: Ctx, type: ChibiEnemy, state: ChibiState = {}): void {
  const t = state.time ?? 0;
  const phase = state.phase ?? 0;
  switch (type) {
    case 'light':
      drawEnemyLight(ctx, t, phase);
      break;
    case 'shield':
      drawEnemyShield(ctx, t, phase);
      break;
    case 'archer':
      drawEnemyArcher(ctx, t, phase, state.attack === 1);
      break;
    case 'ram':
      drawEnemyRam(ctx, t, phase);
      break;
    case 'shaman':
      drawEnemyShaman(ctx, t, phase);
      break;
    case 'elite':
      drawEnemyElite(ctx, t, phase);
      break;
    case 'boss':
      drawEnemyBoss(ctx, t, phase);
      break;
  }
}

/** 程序化角色的局部包围高度（约等于绘制时脚底到最高点的像素）。 */
export const SPRITE_HEIGHTS: Record<string, number> = {
  unit_crossbow: 74,
  unit_catapult: 66,
  unit_fire: 74,
  unit_heavy: 82,
  unit_drummer: 73,
  enemy_light: 68,
  enemy_shield: 74,
  enemy_archer: 75,
  enemy_ram: 67,
  enemy_shaman: 88,
  enemy_elite: 82,
  enemy_boss: 114,
};

const UNIT_COLORS: Record<ChibiUnit, [string, string]> = {
  crossbow: ['#d9f2e7', '#2f9388'],
  catapult: ['#f7e8c9', '#b77943'],
  fire: ['#ffe5d4', '#e56b4d'],
  heavy: ['#dee8f2', '#3c5c7a'],
  drummer: ['#ffe0da', '#c73e3a'],
};

const ENEMY_COLORS: Record<ChibiEnemy, [string, string]> = {
  light: ['#e9def5', '#7d5ba6'],
  shield: ['#f0e1d4', '#8c5a3c'],
  archer: ['#def1e5', '#4e8a6b'],
  ram: ['#f4e5d2', '#9a6a3a'],
  shaman: ['#d9f3e9', '#3f9a79'],
  elite: ['#f3d9d6', '#b23a35'],
  boss: ['#fbe1c7', '#c9372c'],
};

/** 生成头像 DataURL，用于卡牌、图鉴与缺图兜底（输出 256×256，透明边缘）。 */
export function renderAvatar(spriteKey: string, size = 160): string {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = size * scale;
  canvas.height = size * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.scale(scale, scale);
  const isUnit = spriteKey.startsWith('unit_');
  const rawKey = spriteKey.replace(/^(unit|enemy)_/, '');
  const colors = isUnit ? UNIT_COLORS[rawKey as ChibiUnit] : ENEMY_COLORS[rawKey as ChibiEnemy];
  const [light, main] = colors ?? ['#eee5d8', '#888888'];

  const g = ctx.createRadialGradient(size * 0.5, size * 0.42, size * 0.08, size * 0.5, size * 0.55, size * 0.62);
  g.addColorStop(0, light);
  g.addColorStop(0.7, '#fff8ea');
  g.addColorStop(1, '#f1e2c4');
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size * 0.48, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = 'rgba(43,36,51,0.28)';
  ctx.stroke();

  // 装饰光圈
  ctx.globalAlpha = 0.16;
  ctx.beginPath();
  ctx.arc(size * 0.5, size * 0.48, size * 0.34, 0, Math.PI * 2);
  ctx.fillStyle = main;
  ctx.fill();
  ctx.globalAlpha = 1;

  // 地面小阴影
  ell(ctx, size * 0.5, size * 0.79, size * 0.24, size * 0.055, 'rgba(43,36,51,0.18)', false);

  ctx.save();
  const baseH = isUnit ? size * 0.58 : Math.min(size * 0.56, SPRITE_HEIGHTS[spriteKey] * (size / 150));
  const k = baseH / SPRITE_HEIGHTS[spriteKey];
  ctx.translate(size * 0.5, size * 0.8);
  ctx.scale(k, k);
  if (isUnit) drawChibiUnit(ctx, rawKey as ChibiUnit, { level: 1, time: rawKey === 'drummer' ? 0.3 : 0.15 });
  else drawChibiEnemy(ctx, rawKey as ChibiEnemy, { time: 0.1, phase: rawKey.length });
  ctx.restore();

  return canvas.toDataURL('image/png');
}
