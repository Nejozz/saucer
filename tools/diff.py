#!/usr/bin/env python3
"""Compare two frames pixel by pixel (decoded pixels, never file bytes).

usage: python3 tools/diff.py before.png after.png [--out diff.png] [--level 2]

Prints: pixels that differ at all, pixels over --level (per channel, 0-255), the largest
difference, and the box that holds every difference. Exit code 0 = identical, 1 = differs.
--out writes a picture with the differences in red over a dimmed "after".
"""
import sys
from PIL import Image, ImageChops

a = sys.argv[1:]
if len(a) < 2: print(__doc__); sys.exit(2)
out = a[a.index('--out') + 1] if '--out' in a else None
level = int(a[a.index('--level') + 1]) if '--level' in a else 2
A = Image.open(a[0]).convert('RGB'); B = Image.open(a[1]).convert('RGB')
if A.size != B.size: print('sizes differ:', A.size, B.size); sys.exit(1)
d = ImageChops.difference(A, B)
px = list(getattr(d, 'get_flattened_data', d.getdata)())
m = [max(p) for p in px]
any_ = sum(1 for v in m if v > 0); over = sum(1 for v in m if v > level)
print(f'size {A.size[0]}x{A.size[1]}  differ: {any_}  over level {level}: {over}  largest: {max(m)}  box: {d.getbbox()}')
if out:
    mask = Image.eval(d.convert('L'), lambda v: 255 if v > level else 0)
    base = Image.blend(B, Image.new('RGB', B.size, 'black'), 0.6)
    base.paste(Image.new('RGB', B.size, (255, 40, 40)), mask=mask); base.save(out)
sys.exit(0 if any_ == 0 else 1)
