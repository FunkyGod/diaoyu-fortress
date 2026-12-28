#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""小红书离线小工具资源压缩：WebP 化、移除非运行时资源、把 3D 兵模改为静态预览。"""
import json
import os
import sys
from PIL import Image

root = os.path.abspath(sys.argv[1])
art = os.path.join(root, 'assets', 'art')
models = os.path.join(root, 'assets', 'models')
manifest_path = os.path.join(art, 'manifest.json')

def to_webp(src, dst, quality=72, size=None):
    im = Image.open(src)
    if im.mode in ('RGBA', 'LA', 'P'):
        im = im.convert('RGBA')
    else:
        im = im.convert('RGB')
    if size and (im.width > size[0] or im.height > size[1]):
        im.thumbnail(size, Image.LANCZOS)
    im.save(dst, 'WEBP', quality=quality, method=6)

# 1) 删除运行时未使用的 1024 原图
sprites = os.path.join(art, 'sprites')
if os.path.isdir(sprites):
    for f in os.listdir(sprites):
        if f.endswith('.png'):
            os.remove(os.path.join(sprites, f))

# 2) 图鉴 WebP 再压缩
gallery = os.path.join(art, 'gallery')
for f in os.listdir(gallery):
    if f.endswith('.webp'):
        p = os.path.join(gallery, f)
        to_webp(p, p, quality=60, size=(192, 192))

# 3) 徽章 PNG -> WebP
emblems = os.path.join(art, 'emblems')
for f in os.listdir(emblems):
    if f.endswith('.png'):
        p = os.path.join(emblems, f)
        to_webp(p, p[:-4] + '.webp', quality=78, size=(256, 256))
        os.remove(p)

# 4) 主视觉 JPG -> WebP（保留 1080x1920）
keyart = os.path.join(art, 'keyart')
for f in os.listdir(keyart):
    if f.endswith('.jpg'):
        p = os.path.join(keyart, f)
        to_webp(p, p[:-4] + '.webp', quality=66, size=(720, 1280))
        os.remove(p)
for name, q in [('battle_bg.jpg', 70)]:
    p = os.path.join(art, name)
    if os.path.exists(p):
        to_webp(p, p[:-4] + '.webp', quality=q, size=(720, 1280))
        os.remove(p)

# 5) 3D 兵模：删除 GLB 与高清版，预览 PNG -> WebP
if os.path.isdir(models):
    for f in os.listdir(models):
        p = os.path.join(models, f)
        if f.endswith('.glb'):
            os.remove(p)
        elif f.endswith('.png'):
            to_webp(p, p[:-4] + '.webp', quality=64, size=(384, 384))
            os.remove(p)

# 6) 更新 manifest：只改文件名与 3D 路径
with open(manifest_path, 'r', encoding='utf-8') as fh:
    m = json.load(fh)
for k, v in list(m.get('backgrounds', {}).items()):
    m['backgrounds'][k] = v.rsplit('.', 1)[0] + '.webp'
for e in m.get('emblems', []):
    if e.get('file'):
        e['file'] = e['file'].rsplit('.', 1)[0] + '.webp'
for model in m.get('models', []):
    model['path'] = ''
    if model.get('preview'):
        model['preview'] = model['preview'].rsplit('.', 1)[0] + '.webp'
with open(manifest_path, 'w', encoding='utf-8') as fh:
    json.dump(m, fh, ensure_ascii=False, separators=(',', ':'))

# 7) 移除 PWA 大图标
for p in [os.path.join(root, 'icons', 'icon-512.png')]:
    if os.path.exists(p):
        os.remove(p)

total = 0
count = 0
for dp, _, fn in os.walk(root):
    for f in fn:
        total += os.path.getsize(os.path.join(dp, f))
        count += 1
print(f'xhs assets compressed: {count} files, {total} B ({total/1048576:.2f} MiB)')
