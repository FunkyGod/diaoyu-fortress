import { PATH_POINTS } from './config';
import type { Point } from './types';

export interface PathSample extends Point {
  angle: number;
  dist: number;
}

function catmullRom(p0: Point, p1: Point, p2: Point, p3: Point, t: number): Point {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1.x +
      (-p0.x + p2.x) * t +
      (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
      (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
  const y =
    0.5 *
    (2 * p1.y +
      (-p0.y + p2.y) * t +
      (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
      (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3);
  return { x, y };
}

/** 由控制点生成平滑且长度均匀采样的山路折线。 */
export class GamePath {
  readonly samples: PathSample[] = [];
  readonly length: number;

  constructor(points: Point[] = PATH_POINTS, perSegment = 26) {
    const raw: Point[] = [];
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[Math.max(0, i - 1)];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[Math.min(points.length - 1, i + 2)];
      for (let s = 0; s < perSegment; s++) {
        raw.push(catmullRom(p0, p1, p2, p3, s / perSegment));
      }
    }
    raw.push(points[points.length - 1]);

    const cum: number[] = [0];
    for (let i = 1; i < raw.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(raw[i].x - raw[i - 1].x, raw[i].y - raw[i - 1].y));
    }
    const total = cum[cum.length - 1];

    // 重新按固定弧长间隔采样，查找更快、表现更稳定。
    const step = total / Math.ceil(total / 6);
    const count = Math.round(total / step);
    for (let i = 0; i <= count; i++) {
      const d = Math.min(total, i * step);
      const p = sampleRaw(raw, cum, d);
      this.samples.push({ x: p.x, y: p.y, angle: 0, dist: d });
    }
    for (let i = 0; i < this.samples.length; i++) {
      const a = this.samples[Math.max(0, i - 1)];
      const b = this.samples[Math.min(this.samples.length - 1, i + 1)];
      this.samples[i].angle = Math.atan2(b.y - a.y, b.x - a.x);
    }
    this.length = total;
  }

  sample(dist: number): PathSample {
    const d = Math.max(0, Math.min(this.length, dist));
    const arr = this.samples;
    const step = this.length / (arr.length - 1);
    const f = d / step;
    const i = Math.min(arr.length - 2, Math.floor(f));
    const t = Math.min(1, f - i);
    const a = arr[i];
    const b = arr[i + 1];
    return {
      x: a.x + (b.x - a.x) * t,
      y: a.y + (b.y - a.y) * t,
      angle: a.angle + (b.angle - a.angle) * t,
      dist: d,
    };
  }

  /** 某点到路径的最短距离，用于验收棋位和道路不重叠。 */
  distanceTo(x: number, y: number): number {
    let best = Infinity;
    for (const p of this.samples) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < best) best = d;
    }
    return best;
  }
}

function sampleRaw(raw: Point[], cum: number[], d: number): Point {
  let lo = 0;
  let hi = cum.length - 1;
  while (lo < hi - 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] <= d) lo = mid;
    else hi = mid;
  }
  const span = cum[hi] - cum[lo] || 1;
  const t = Math.max(0, Math.min(1, (d - cum[lo]) / span));
  return {
    x: raw[lo].x + (raw[hi].x - raw[lo].x) * t,
    y: raw[lo].y + (raw[hi].y - raw[lo].y) * t,
  };
}

export const GAME_PATH = new GamePath();
