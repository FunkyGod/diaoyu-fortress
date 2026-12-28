#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成《钓鱼城·折鞭》各平台发布素材到 publish/materials/（不修改 dist/ 与 release/）。"""
import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
KEY = os.path.join(ROOT, 'public', 'assets', 'art', 'keyart', 'menu_bg.jpg')
ICON = os.path.join(ROOT, 'public', 'icons', 'icon-512.png')
OUT = os.path.join(ROOT, 'publish', 'materials')
os.makedirs(OUT, exist_ok=True)
FONT_BOLD = 'C:/Windows/Fonts/msyhbd.ttc'
FONT_ART = 'C:/Windows/Fonts/STHUPO.TTF'
FONT_KAI = 'C:/Windows/Fonts/STXINGKA.TTF'

def font(path, size):
    return ImageFont.truetype(path, size)

def save(im, name, **kw):
    p = os.path.join(OUT, name)
    im.save(p, **kw)
    print(name, im.size, os.path.getsize(p))

def add_title(im, main='钓鱼城', sub='折鞭 · 三分钟竖屏守城塔防', main_size=120, sub_size=40, top=24, color=(255, 244, 214), stroke=(46, 24, 16)):
    im = im.convert('RGBA')
    layer = Image.new('RGBA', im.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    f = font(FONT_ART, main_size)
    st = max(5, main_size // 14)
    bbox = d.textbbox((0, 0), main, font=f, stroke_width=st)
    tw = bbox[2] - bbox[0]
    x = (im.width - tw) // 2 - bbox[0]
    y = top
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0))
    sd = ImageDraw.Draw(sh)
    sd.text((x + main_size // 20, y + main_size // 16), main, font=f, fill=(8, 16, 16, 190), stroke_width=st, stroke_fill=(8, 16, 16, 190))
    sh = sh.filter(ImageFilter.GaussianBlur(max(2, main_size // 26)))
    im = Image.alpha_composite(im, sh)
    d = ImageDraw.Draw(layer)
    for dy in range(st + 4, 0, -2):
        d.text((x, y + dy), main, font=f, fill=stroke + (255,), stroke_width=st, stroke_fill=stroke + (255,))
    d.text((x, y), main, font=f, fill=color + (255,), stroke_width=st, stroke_fill=stroke + (255,))
    d.text((x, y), main, font=f, fill=color + (255,), stroke_width=2, stroke_fill=(255, 250, 235, 235))
    # 副标题
    if sub:
        fs = font(FONT_BOLD, sub_size)
        ss = max(3, sub_size // 12)
        bb = d.textbbox((0, 0), sub, font=fs, stroke_width=ss)
        sw = bb[2] - bb[0]
        shh = bb[3] - bb[1]
        sx = (im.width - sw) // 2 - bb[0]
        sy = y + (bbox[3] - bbox[1]) + main_size // 4
        pad = max(10, sub_size // 2)
        d.rounded_rectangle(
            [(im.width - sw) // 2 - pad, sy - pad // 2, (im.width + sw) // 2 + pad, sy + shh + pad],
            radius=pad,
            fill=(168, 44, 34, 235),
            outline=(255, 222, 150, 255),
            width=max(2, sub_size // 14),
        )
        d.text((sx, sy), sub, font=fs, fill=(255, 250, 236, 255), stroke_width=ss, stroke_fill=(96, 24, 18, 255))
    return Image.alpha_composite(im, layer).convert('RGB')

key = Image.open(KEY).convert('RGB')
W, H = key.size  # 1080x1920

# 1) 图标 512x512
Image.open(ICON).convert('RGB').resize((512, 512), Image.LANCZOS).save(os.path.join(OUT, 'icon-512.png'), optimize=True)
print('icon-512.png', os.path.getsize(os.path.join(OUT, 'icon-512.png')))

# 2) 3:4 主视觉（无文字，TapTap Play / 通用封面）
c34 = key.crop((0, 480, W, 1920)).resize((600, 800), Image.LANCZOS)
save(c34, 'cover-600x800.webp', format='WEBP', quality=88, method=6)
save(c34, 'cover-600x800.jpg', format='JPEG', quality=90, optimize=True)

# 3) 小红书封面 600x800（含标题）
xhs = add_title(c34.copy(), main_size=78, sub='三分钟竖屏 Q 版守城塔防', sub_size=22, top=16)
save(xhs, 'cover-600x800-xhs.jpg', format='JPEG', quality=92, optimize=True)

# 4) 抖音封面 900x1200（含标题）
dy = add_title(key.crop((0, 480, W, 1920)).resize((900, 1200), Image.LANCZOS), main_size=118, sub='三分钟竖屏 Q 版守城塔防', sub_size=32, top=26)
save(dy, 'cover-900x1200.jpg', format='JPEG', quality=92, optimize=True)

# 5) 横版宣传图 1920x1080：整幅 16:9 主视觉裁切（五守军 + 城楼），顶部仅叠加完整游戏标题
banner = key.crop((0, 790, W, 1398)).resize((1920, 1080), Image.LANCZOS).convert('RGBA')
shade = Image.new('RGBA', (1920, 1080), (0, 0, 0, 0))
sd = ImageDraw.Draw(shade)
for y in range(0, 330):
    a = int(150 * (1 - y / 330))
    sd.line([(0, y), (1920, y)], fill=(8, 24, 26, a))
banner = Image.alpha_composite(banner, shade).convert('RGB')
d = ImageDraw.Draw(banner)
f1 = font(FONT_ART, 150)
title = '钓鱼城·折鞭'
bbox = d.textbbox((0, 0), title, font=f1, stroke_width=9)
tw = bbox[2] - bbox[0]
tx = (1920 - tw) // 2 - bbox[0]
ty = 42 - bbox[1]
for dy in range(13, 0, -2):
    d.text((tx, ty + dy), title, font=f1, fill=(46, 24, 16), stroke_width=9, stroke_fill=(46, 24, 16))
d.text((tx, ty), title, font=f1, fill=(255, 244, 214), stroke_width=9, stroke_fill=(46, 24, 16))
save(banner, 'banner-1920x1080.png', format='PNG', optimize=True)
save(banner, 'banner-1920x1080.jpg', format='JPEG', quality=92, optimize=True)

# 6) 方图宣传图 1440x1440：主视觉方形构图 + 完整游戏标题
sq = key.crop((0, 560, W, 1640)).resize((1440, 1440), Image.LANCZOS)
sq = add_title(sq, main='钓鱼城·折鞭', main_size=132, sub='', top=40)
save(sq, 'square-1440x1440.png', format='PNG', optimize=True)
save(sq, 'square-1440x1440.jpg', format='JPEG', quality=92, optimize=True)

print('materials done ->', OUT)
