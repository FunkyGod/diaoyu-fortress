import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { ENEMY_ORDER, UNIT_ORDER } from '../src/game/config';

const root = process.cwd();
const publicDir = path.join(root, 'public');
const manifestPath = path.join(publicDir, 'assets', 'art', 'manifest.json');

function readManifest() {
  return JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
}

function fileInfo(relPath: string) {
  const abs = path.join(publicDir, relPath.replace(/^\.?\//, ''));
  const exists = fs.existsSync(abs);
  const size = exists ? fs.statSync(abs).size : 0;
  const head = exists ? fs.readFileSync(abs).subarray(0, 12) : Buffer.alloc(0);
  return { abs, exists, size, head };
}

describe('美术与 3D 资源清单', () => {
  it('清单结构完整，5 守军与 7 敌军均有精灵和头像', () => {
    const m = readManifest();
    expect(m.version).toBe(1);
    for (const key of [...UNIT_ORDER.map((k) => `unit_${k}`), ...ENEMY_ORDER.map((k) => `enemy_${k}`)]) {
      expect(m.sprites[key], `sprites.${key}`).toBeTruthy();
      expect(m.portraits[key], `portraits.${key}`).toBeTruthy();
    }
    expect(Object.keys(m.sprites)).toHaveLength(12);
    expect(Object.keys(m.portraits)).toHaveLength(12);
    expect(m.backgrounds.battle).toBeTruthy();
  });

  it('第三轮主视觉背景：menu / victory / defeat 三张 9:16 JPG 已登记且有效', () => {
    const m = readManifest();
    for (const key of ['menu', 'victory', 'defeat']) {
      expect(m.backgrounds[key], `backgrounds.${key}`).toBeTruthy();
      const f = fileInfo(m.backgrounds[key]);
      expect(f.exists, m.backgrounds[key]).toBe(true);
      expect(f.size).toBeGreaterThan(100_000);
      expect(f.size).toBeLessThanOrEqual(900_000);
      expect(f.head[0]).toBe(0xff);
      expect(f.head[1]).toBe(0xd8);
    }
    expect(m.backgrounds.battle).toBeTruthy();
  });

  it('图鉴原画（首轮 48 + 第二轮 8 = 56 张）登记齐全且文件真实存在', () => {
    const m = readManifest();
    const gallery = [...m.gallery.units, ...m.gallery.enemies];
    expect(m.gallery.units).toHaveLength(25);
    expect(m.gallery.enemies).toHaveLength(31);
    expect(gallery).toHaveLength(56);
    for (const item of gallery) {
      const f = fileInfo(item.file);
      expect(f.exists, `${item.file} 应存在`).toBe(true);
      expect(f.size, `${item.file} 应有实际内容`).toBeGreaterThan(2048);
      // WebP: RIFF....WEBP
      expect(f.head.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(f.head.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
    const unitKeys = UNIT_ORDER.map((k) => `unit_${k}`);
    const enemyKeys = ENEMY_ORDER.map((k) => `enemy_${k}`);
    // 每名角色至少 4 款姿态（整装 / 出阵 / 警戒 / 欢庆）；守军追加“三阶觉醒”，Boss 追加“登场/暴怒/折鞭”
    for (const key of unitKeys) {
      const variants = gallery.filter((g: { key: string }) => g.key === key);
      expect(variants, `${key} 造型数量`).toHaveLength(5);
      expect(variants.some((g: { variant: string }) => g.variant === '三阶觉醒'), `${key} 应有三阶觉醒`).toBe(true);
    }
    for (const key of enemyKeys) {
      const variants = gallery.filter((g: { key: string }) => g.key === key);
      if (key === 'enemy_boss') {
        expect(variants, 'enemy_boss 造型数量').toHaveLength(7);
        for (const name of ['登场', '暴怒', '折鞭']) {
          expect(variants.some((g: { variant: string }) => g.variant === name), `Boss 缺少阶段 ${name}`).toBe(true);
        }
      } else {
        expect(variants, `${key} 造型数量`).toHaveLength(4);
      }
    }
  });

  it('第二轮象征资产：5 张三阶精灵、2 张 Boss 阶段精灵、7 枚徽章全部有效', () => {
    const m = readManifest();
    // 三阶觉醒精灵（unit_* → 256 WebP）
    expect(Object.keys(m.tierSprites).sort()).toEqual(UNIT_ORDER.map((k) => `unit_${k}`).sort());
    for (const [key, rel] of Object.entries(m.tierSprites)) {
      const f = fileInfo(String(rel));
      expect(f.exists, `tierSprites.${key} → ${rel}`).toBe(true);
      expect(f.size).toBeGreaterThan(4096);
      expect(f.head.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(f.head.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
    // Boss 阶段：enraged / defeated
    expect(Object.keys(m.bossPhases).sort()).toEqual(['defeated', 'enraged']);
    for (const [key, rel] of Object.entries(m.bossPhases)) {
      const f = fileInfo(String(rel));
      expect(f.exists, `bossPhases.${key} → ${rel}`).toBe(true);
      expect(f.size).toBeGreaterThan(4096);
      expect(f.head.subarray(0, 4).toString('ascii')).toBe('RIFF');
      expect(f.head.subarray(8, 12).toString('ascii')).toBe('WEBP');
    }
    // 七枚象征徽章（512 PNG，透明底）
    expect(m.emblems).toHaveLength(7);
    expect(m.emblems.map((e: { key: string }) => e.key)).toEqual(['city', 'whip', 'crossbow', 'catapult', 'fire', 'heavy', 'drum']);
    for (const e of m.emblems) {
      expect(e.name && e.symbol && e.desc, `emblems.${e.key} 文案`).toBeTruthy();
      const f = fileInfo(e.file);
      expect(f.exists, e.file).toBe(true);
      expect(f.size).toBeGreaterThan(4096);
      expect(Array.from(f.head.subarray(0, 4)).join(',')).toBe('137,80,78,71');
    }
  });

  it('全部精灵、头像、背景与主页立绘资源格式有效', () => {
    const m = readManifest();
    for (const key of Object.keys(m.sprites)) {
      const f = fileInfo(m.sprites[key]);
      expect(f.exists, m.sprites[key]).toBe(true);
      expect(f.size).toBeGreaterThan(1024);
    }
    for (const key of Object.keys(m.portraits)) {
      const f = fileInfo(m.portraits[key]);
      expect(f.exists, m.portraits[key]).toBe(true);
      expect(f.size).toBeGreaterThan(512);
    }
    const bg = fileInfo(m.backgrounds.battle);
    expect(bg.exists).toBe(true);
    expect(bg.size).toBeGreaterThan(100_000);
    expect(bg.head[0]).toBe(0xff);
    expect(bg.head[1]).toBe(0xd8);
    for (const hero of ['hero_heavy.webp', 'hero_crossbow.webp', 'hero_fire.webp']) {
      const f = fileInfo(`assets/art/menu/${hero}`);
      expect(f.exists, hero).toBe(true);
      expect(f.size).toBeGreaterThan(10_000);
      expect(f.head.subarray(0, 4).toString('ascii')).toBe('RIFF');
    }
  });

  it('11 件 3D 兵模（首两轮 6 件 + 第三轮轻骑与四守军）GLB 与预览图均有效', () => {
    const m = readManifest();
    expect(m.models).toHaveLength(11);
    expect(m.models.map((x: { key: string }) => x.key).sort()).toEqual(['catapult', 'crossbowman', 'drum', 'drummer', 'fire', 'gate', 'heavy', 'maiya', 'ram', 'rider_light', 'whip_flag']);
    for (const model of m.models) {
      expect(model.path, `${model.key}.path`).toBeTruthy();
      const glb = fileInfo(model.path);
      expect(glb.exists, model.path).toBe(true);
      expect(glb.head.subarray(0, 4).toString('ascii'), `${model.key} GLB 魔数`).toBe('glTF');
      expect(glb.size).toBeGreaterThan(50_000);
      const preview = fileInfo(model.preview);
      expect(preview.exists, model.preview).toBe(true);
      expect(preview.size).toBeGreaterThan(20_000);
      // 动画名称作为模型能力元数据存在
      expect(model.animation).toBeTruthy();
    }
    const anim = Object.fromEntries(m.models.map((x: { key: string; animation: string }) => [x.key, x.animation]));
    expect(anim).toEqual({
      maiya: 'Trot',
      ram: 'Charge',
      drum: 'Beat',
      gate: 'FlagWave',
      crossbowman: 'Shoot',
      whip_flag: 'Wave',
      rider_light: 'Attack',
      heavy: 'Shoot',
      fire: 'Throw',
      catapult: 'Shoot',
      drummer: 'Beat',
    });
    // 第三轮：轻骑与四守军都必须带骨骼、两段以上动作；在原文件层面再确认一次
    const round3: [string, string[], number][] = [
      ['rider_light', ['Attack', 'Idle', 'Trot'], 22],
      ['heavy', ['Idle', 'Shoot'], 12],
      ['fire', ['Idle', 'Throw'], 12],
      ['catapult', ['Idle', 'Shoot'], 12],
      ['drummer', ['Beat', 'Idle'], 12],
    ];
    const glbMeta = (rel: string) => {
      const buf = fs.readFileSync(path.join(publicDir, rel));
      const jsonLen = buf.readUInt32LE(12);
      expect(buf.readUInt32LE(16)).toBe(0x4e4f534a);
      return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as { animations?: { name?: string }[]; skins?: { joints?: unknown[] }[] };
    };
    for (const [key, clips, minJoints] of round3) {
      const meta = glbMeta(`assets/models/${key}.glb`);
      expect((meta.animations ?? []).map((a) => a.name).sort(), `${key} 动作`).toEqual(clips);
      expect(meta.skins?.[0]?.joints?.length ?? 0, `${key} 骨骼数`).toBeGreaterThanOrEqual(minJoints);
    }
    // 第二轮：城楼/连弩手/上帝之鞭的 GLB 必须带有效动作；在原文件层面再确认一次
    const glbJson = (rel: string) => {
      const buf = fs.readFileSync(path.join(publicDir, rel));
      const jsonLen = buf.readUInt32LE(12);
      const jsonType = buf.readUInt32LE(16);
      expect(jsonType).toBe(0x4e4f534a);
      return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8')) as { animations?: { name?: string }[]; skins?: { joints?: unknown[] }[] };
    };
    const gateJson = glbJson('assets/models/gate.glb');
    expect(gateJson.animations?.map((a) => a.name)).toContain('FlagWave');
    const bowJson = glbJson('assets/models/crossbowman.glb');
    expect(bowJson.animations?.map((a) => a.name).sort()).toEqual(['Idle', 'Shoot']);
    expect(bowJson.skins?.[0]?.joints?.length ?? 0).toBeGreaterThanOrEqual(12);
    const whipJson = glbJson('assets/models/whip_flag.glb');
    expect(whipJson.animations?.map((a) => a.name)).toContain('Wave');
  });
});
