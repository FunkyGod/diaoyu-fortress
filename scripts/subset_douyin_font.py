#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""从 Noto Sans SC 生成覆盖游戏全部界面文字的 OTF 子集。"""
import os
import sys
from fontTools.ttLib import TTFont

src_font, out_font = sys.argv[1], sys.argv[2]
text_dirs = sys.argv[3:]
chars = set()
for d in text_dirs:
    if os.path.isfile(d):
        files = [d]
    else:
        files = []
        for dp, _, fn in os.walk(d):
            for f in fn:
                if f.endswith(('.ts', '.js', '.html', '.json', '.txt')):
                    files.append(os.path.join(dp, f))
    for fp in files:
        try:
            with open(fp, 'r', encoding='utf-8') as fh:
                chars.update(fh.read())
        except Exception:
            pass
# 基础字符集兜底
chars.update(' 0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz.,:;!?+-*/%=()[]{}<>"\'~_|\\#@&^，。！？：；、“”‘’（）【】《》·—…×÷←→↑↓★☆')
chars = {c for c in chars if ord(c) >= 32}
f = TTFont(src_font)
cmap = f.getBestCmap()
keep = ''.join(sorted(c for c in chars if ord(c) in cmap))
missing = sorted(c for c in chars if ord(c) not in cmap and ord(c) > 127)
print('subset chars:', len(keep), 'missing:', ''.join(missing)[:80])
opts = f['CFF '].cff.topDictIndex[0] if 'CFF ' in f else None
from fontTools import subset
subsetter = subset.Subsetter(options=subset.Options())
subsetter.populate(text=keep)
subsetter.subset(f)
f.save(out_font)
print('font saved:', out_font, os.path.getsize(out_font), 'B')
