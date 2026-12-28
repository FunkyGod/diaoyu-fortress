#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成抖音小站离线适配资源：WebP 全部转为 PNG/JPG，3D 兵模改为静态预览，manifest 内联。"""
import json
import os
import shutil
import sys
from PIL import Image

root = os.path.abspath(sys.argv[1])          # publish/douyin
dist = os.path.abspath(sys.argv[2])          # dist
art_out = os.path.join(root, 'assets', 'art')
models_out = os.path.join(root, 'assets', 'models')
os.makedirs(art_out, exist_ok=True)
os.makedirs(models_out, exist_ok=True)

def save_png(src, dst, size=None):
    im = Image.open(src).convert('RGBA')
    if size and (im.width > size[0] or im.height > size[1]):
        im.thumbnail(size, Image.LANCZOS)
    im.save(dst, 'PNG', optimize=True)

def save_jpg(src, dst, size=None, quality=82):
    im = Image.open(src)
    if im.mode in ('RGBA', 'LA', 'P'):
        bg = Image.new('RGB', im.size, (18, 42, 44))
        im = im.convert('RGBA')
        bg.paste(im, mask=im.split()[-1])
        im = bg
    else:
        im = im.convert('RGB')
    if size and (im.width > size[0] or im.height > size[1]):
        im.thumbnail(size, Image.LANCZOS)
    im.save(dst, 'JPEG', quality=quality, optimize=True)

# 背景与主视觉
for name in ['battle_bg.jpg']:
    save_jpg(os.path.join(dist, 'assets', 'art', name), os.path.join(art_out, name), (720, 1280), 78)
keyart_out = os.path.join(art_out, 'keyart')
os.makedirs(keyart_out, exist_ok=True)
for f in os.listdir(os.path.join(dist, 'assets', 'art', 'keyart')):
    if f.endswith('.jpg'):
        save_jpg(os.path.join(dist, 'assets', 'art', 'keyart', f), os.path.join(keyart_out, f), (720, 1280), 78)

# 透明立绘 / 头像 / 图鉴 / 徽章 -> PNG
for sub, size in [('sprites', None), ('sprites_tier3', None), ('sprites_boss', None), ('portraits', None), ('gallery', (192, 192)), ('emblems', (256, 256))]:
    src_dir = os.path.join(dist, 'assets', 'art', sub)
    dst_dir = os.path.join(art_out, sub)
    os.makedirs(dst_dir, exist_ok=True)
    for f in os.listdir(src_dir):
        if f.endswith('.webp'):
            save_png(os.path.join(src_dir, f), os.path.join(dst_dir, f[:-5] + '.png'), size)
        elif f.endswith('.png'):
            save_png(os.path.join(src_dir, f), os.path.join(dst_dir, f), size)
for sub in ['menu']:
    src_dir = os.path.join(dist, 'assets', 'art', sub)
    if os.path.isdir(src_dir):
        dst_dir = os.path.join(art_out, sub)
        os.makedirs(dst_dir, exist_ok=True)
        for f in os.listdir(src_dir):
            if f.endswith('.webp'):
                save_png(os.path.join(src_dir, f), os.path.join(dst_dir, f[:-5] + '.png'))
            elif f.endswith('.png') or f.endswith('.jpg'):
                shutil.copy2(os.path.join(src_dir, f), os.path.join(dst_dir, f))

# 3D 模型预览 -> JPG（模型 GLB 不打包，避免 Three.js r160 / WebP 贴图问题）
model_ext = {}
for f in os.listdir(os.path.join(dist, 'assets', 'models')):
    if f.endswith('.png'):
        key = f[:-4]
        save_jpg(os.path.join(dist, 'assets', 'models', f), os.path.join(models_out, key + '.jpg'), (384, 384), 82)
        model_ext[key] = '.jpg'

# manifest：所有 .webp 改为 .png；3D 模型 path 清空、preview 改 .jpg
with open(os.path.join(dist, 'assets', 'art', 'manifest.json'), 'r', encoding='utf-8') as fh:
    m = json.load(fh)
for section in ['sprites', 'portraits', 'tierSprites', 'bossPhases']:
    for k, v in list(m.get(section, {}).items()):
        m[section][k] = v[:-5] + '.png'
for key in ['units', 'enemies']:
    for item in m.get('gallery', {}).get(key, []):
        item['file'] = item['file'][:-5] + '.png'
for e in m.get('emblems', []):
    if e['file'].endswith('.webp'):
        e['file'] = e['file'][:-5] + '.png'
for model in m.get('models', []):
    model['path'] = ''
    key = os.path.basename(model.get('preview', '')).rsplit('.', 1)[0]
    model['preview'] = f'assets/models/{key}.jpg'
with open(os.path.join(art_out, 'manifest.json'), 'w', encoding='utf-8') as fh:
    json.dump(m, fh, ensure_ascii=False, separators=(',', ':'))

# 内联 manifest 供 game-bundle 读取（无 fetch）
with open(os.path.join(root, 'assets', 'manifest-data.js'), 'w', encoding='utf-8') as fh:
    fh.write('window.__DIAOYU_MANIFEST__=' + json.dumps(m, ensure_ascii=False, separators=(',', ':')) + ';\n')

total = 0
count = 0
for dp, _, fn in os.walk(os.path.join(root, 'assets')):
    for f in fn:
        total += os.path.getsize(os.path.join(dp, f))
        count += 1
print(f'douyin assets: {count} files, {total} B ({total/1048576:.2f} MiB)')
