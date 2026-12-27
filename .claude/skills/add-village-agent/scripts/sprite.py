#!/usr/bin/env python3
"""Turns two small drawings into a full village character: 11 poses, plus 11 for its helper.
  sprite.py --example > tools/art/NAME.json    a design to edit
  sprite.py NAME                               tools/art/NAME.json -> tools/art/NAME-sprite.png
In a drawing, '.' is empty, L and R are the top left corners of the eyes, and other letters are colors. big is at most 14 wide and 12 tall, small 10 by 9.
Eyes are 2x3 on big and 1x2 on small. arms and legs name a color for the left and the right one. shoulder is the row the arms grow from.
Optional: "face": "prompt" draws >_ instead of eyes. "float": true gives it no legs and a shadow, for a body that has its own feet or none. "tuckArms": true hides an arm until it's raised."""
import json, os, sys
from PIL import Image
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.realpath(__file__)), '../../../..')); INK = (43, 31, 38, 255)
FRAMES = ['stand', 'walk1', 'walk2', 'work1', 'work2', 'wave1', 'wave2', 'sleep1', 'sleep2', 'dizzy', 'jump']
EXAMPLE = '''{
  "colors": {"a": "#f0a040", "b": "#d88028", "w": "#fff0d8", "eye": "#2b1f26"},
  "arms": ["b", "b"], "legs": ["b", "b"], "shoulder": 6,
  "big":   ["...aaaaaa...", ".aaaaaaaaaa.", "aaaaaaaaaaaa", "aaLaaaaaRaaa", "aaaaaaaaaaaa", "aaaaaaaaaaaa", "aaaawwwwaaaa", "aaawwwwwwaaa", ".aawwwwwwaa.", "..bbbbbbbb.."],
  "small": ["..aaaa..", ".aaaaaa.", "aLaaaaRa", "aaaaaaaa", "aaawwaaa", "aawwwwaa", ".bbbbbb."], "smallShoulder": 4
}'''
def die(m): sys.exit('sprite.py: ' + m)
def rgb(h): return tuple(int(h[i:i+2], 16) for i in (1, 3, 5)) + (255,)
def dark(c, f=.8): return tuple(int(v * f) for v in c[:3]) + (255,)
def draw(d, frame, small):
    rows = d['small' if small else 'big']; w = len(rows[0]); C = {k: rgb(v) for k, v in d['colors'].items()}; sh = d['smallShoulder' if small else 'shoulder']; eyes = []
    if any(len(r) != w for r in rows): die('every row of a drawing must be the same width')
    if w > (10 if small else 14) or len(rows) > (9 if small else 12): die('%s is too big: %dx%d' % ('small' if small else 'big', w, len(rows)))
    grid = [list(r) for r in rows]
    for j, r in enumerate(grid):
        for i, ch in enumerate(r):
            if ch in 'LR': eyes.append((i, j)); r[i] = next((k for k in r[i-1:i] + r[i+1:i+2] if k in C), None) or die('an eye needs a color beside it')
            elif ch != '.' and ch not in C: die('no color for "%s"' % ch)
    if len(eyes) != 2: die('each drawing needs one L and one R')
    prompt = d.get('face') == 'prompt'; floats = d.get('float'); eh, ew = (3 if small else 5, 1 if small else 2) if prompt else (2, 1) if small else (3, 2); asleep = frame.startswith('sleep')
    if asleep and not floats: grid = grid[:max(y for _, y in eyes) + eh] + grid[-1:]
    x0 = (20 - w) // 2; y0 = 18 - len(grid) - (frame == 'sleep1') if asleep else 15 - len(grid) - {'jump': 2, 'walk1': 1, 'walk2': 1, 'work2': 1}.get(frame, 0); im = Image.new('RGBA', (20, 20))
    def box(x, y, X, Y, c):
        for b in range(y, Y + 1):
            for a in range(x, X + 1):
                if 0 <= a < 20 and 0 <= b < 20: im.putpixel((a, b), c)
    for j, r in enumerate(grid):
        for i, ch in enumerate(r):
            if ch in C: box(x0 + i, y0 + j, x0 + i, y0 + j, C[ch])
    x1 = x0 + w - 1; bot = y0 + len(grid) - 1; s = y0 + sh; L, R = (C[k] for k in d['arms'])
    if not asleep:
        lifted = {'walk1': (0,), 'walk2': (1,), 'jump': (0, 1)}.get(frame, ())
        for i, x in enumerate(() if floats else (x0 + 1, x1 - 2) if small else (x0 + 2, x1 - 3)): box(x, bot + 1, x + 1, bot + 1 if i in lifted else 16, dark(C[d['legs'][i]]))
        la, ra = {'work1': (-3, 0), 'work2': (0, -3), 'wave1': (0, -6), 'wave2': (0, -4), 'jump': (-4, -4)}.get(frame, (0, 0)); ra = max(ra, 1 - s); la = max(la, 1 - s)
        def edge(y, left):   # arms start where the body does on that row
            r = grid[max(0, min(len(grid) - 1, y - y0))]; f = [i for i, c in enumerate(r) if c != '.']; return x0 + (f[0] if left else f[-1])
        ea, eb = edge(s, True), edge(s, False); tuck = d.get('tuckArms')
        if la or not tuck: box(x0 - 2, s + la, x0 - 1, s + la + 1, L); box(x0 - 1, s, ea, s + (not tuck), L) if ea > x0 else None
        if ra or not tuck: box(x1 + 1, s + ra, x1 + 2, s + ra + 1, R); box(eb, s, x1 + 1, s + (not tuck), R) if eb < x1 else None
        if la < -1: box(x0 - 1, s + la + 1, x0 - 1, s, L)
        if ra < -1: box(x1 + 1, s + ra + 1, x1 + 1, s, R)
    E = C['eye']
    for i, j in eyes:
        x, y = x0 + i, y0 + j
        if asleep: box(x, y + eh - 1, x + 1, y + eh - 1, E)
        elif prompt and frame not in ('dizzy', 'jump'):
            if i == eyes[0][0]: [box(x + a, y + b, x + a, y + b, E) for a, b in (((0,0),(1,1),(0,2)) if small else ((0,0),(1,1),(2,2),(1,3),(0,4)))]
            else: box(x, y + eh - 1, x + (1 if small else 3), y + eh - 1, E)
        elif frame == 'dizzy': [box(x + a - (not small), y + b, x + a - (not small), y + b, E) for a, b in (((0,0),(1,1)) if small else ((0,0),(2,0),(1,1),(0,2),(2,2)))]
        elif frame == 'jump' and not small: box(x, y, x + 1, y, E); box(x - 1, y + 1, x - 1, y + 1, E); box(x + 2, y + 1, x + 2, y + 1, E)
        elif frame == 'jump': box(x, y, x, y, E)
        else: box(x, y, x + ew - 1, y + eh - 1, E)
    o = im.copy()
    for y in range(20):
        for x in range(20):
            if im.getpixel((x, y))[3]: continue
            if any(0 <= x+a < 20 and 0 <= y+b < 20 and im.getpixel((x+a, y+b))[3] for a, b in ((1,0),(-1,0),(0,1),(0,-1))): o.putpixel((x, y), INK)
    edge_ = [p for p in range(20) if im.getpixel((p, 0))[3] or im.getpixel((0, p))[3] or im.getpixel((19, p))[3]]
    if edge_: print('Warning: %s%s touches the edge, so its outline is cut' % ('small ' if small else '', frame))
    if floats:
        for x in range(6 if small else 5, 14 if small else 15): o.putpixel((x, 18), (43, 31, 38, 90)) if not o.getpixel((x, 18))[3] else None
    return o
if __name__ == '__main__':
    if len(sys.argv) != 2: die('name one agent, or --example')
    if sys.argv[1] == '--example': print(EXAMPLE); sys.exit()
    f = os.path.join(ROOT, 'tools/art', sys.argv[1]); d = json.load(open(f + '.json')); out = Image.new('RGBA', (220, 40))
    for j in (0, 1):
        for i, p in enumerate(FRAMES): out.paste(draw(d, p, bool(j)), (20 * i, 20 * j))
    out.save(f + '-sprite.png', optimize=True); print('Saved ' + f + '-sprite.png')
