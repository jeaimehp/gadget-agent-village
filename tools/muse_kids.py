#!/usr/bin/env python3
'''Dresses Muse's own drawing twelve ways, one for each background task she can have, so they can be told apart.
Writes tools/art/muse-kids-1..6-sprite.png, two looks in each. Run tools/make_art.py afterwards.'''
import os
from PIL import Image
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'art'); INK = (43, 31, 38, 255)
PINK = [(217, 95, 140), (239, 134, 172), (244, 154, 193), (249, 183, 206)]   # her four pinks, dark to light
COATS = [[(48, 96, 184), (88, 144, 232), (112, 164, 240), (168, 204, 252)],   # blue
         [(200, 136, 24), (244, 188, 56), (250, 204, 88), (254, 228, 152)],   # yellow
         [(112, 72, 176), (160, 116, 224), (176, 136, 234), (212, 184, 248)], # purple
         [(28, 120, 80), (56, 164, 108), (84, 184, 130), (148, 220, 176)],    # green
         [(192, 80, 24), (240, 124, 56), (246, 148, 84), (252, 192, 148)],    # orange
         [(92, 100, 116), (148, 158, 176), (170, 180, 196), (208, 214, 226)]] # gray
RED = (216, 56, 64, 255); GOLD = (252, 212, 72, 255); WHITE = (250, 250, 250, 255); TEAL = (40, 176, 184, 255); LEAF = (72, 184, 80, 255); NAVY = (48, 64, 128, 255)
# Drawn over the top of her head. The last line sits on the head's outline. '#' is ink, 'x' is the color, a space leaves her as she is.
HATS = dict(cap=(['   ####   ', '  #xxxx#  ', ' #xxxxxx##', '##########'], 1), crown=(['# #    # #', '#x##xx##x#', '#xxxxxxxx#', '##########'], 1), bow=(['##    ##  ', '#x####x#  ', '#xx##xx#  ', '##########'], 0),
            sprout=([' ##  ##   ', '#xx##xx#  ', ' ##xx##   ', '##########'], 1), band=(['          ', '          ', '##########', 'xxxxxxxxxx'], 0), top=(['  ######  ', '  #xxxx#  ', '  #xxxx#  ', '##########'], 1))
LOOKS = [('cap', RED), ('bow', NAVY), ('crown', GOLD), ('top', WHITE), ('sprout', LEAF), ('band', RED), ('crown', GOLD), ('top', TEAL), ('sprout', LEAF), ('cap', GOLD), ('bow', WHITE), ('cap', TEAL)]
SCARF = [WHITE, RED, TEAL, GOLD, NAVY, GOLD, GOLD, NAVY, GOLD, RED, TEAL, RED]
def dress(im, i):
    im = im.copy(); px = im.load(); coat = dict(zip(PINK, COATS[i % 6])); light = PINK[3]
    # A scarf: her light stripe under the face, the first wide run of it.
    wide = [y for y in range(20) if sum(px[x, y][:3] == light and px[x, y][3] > 0 for x in range(20)) >= 8][:1]
    top = next(y for y in range(20) if sum(px[x, y] == INK for x in range(20)) >= 8 or y == 19); xs = [x for x in range(20) if px[x, top] == INK]; xs = [x for i, x in enumerate(xs) if x - xs[0] == i]   # not her raised arm
    for y in range(20):
        for x in range(20):
            c = px[x, y]
            if c[3] and c[:3] in coat: px[x, y] = SCARF[i] if y in wide and c[:3] == light else coat[c[:3]] + (255,)
    rows, bare = HATS[LOOKS[i][0]]; left = (xs[0] + xs[-1] + 1) // 2 - 5
    for y in range(top):
        for x in range(left, left + 10): px[x, y] = (0, 0, 0, 0)        # her topknot goes under the hat
    for j, row in enumerate(rows):
        y = top - len(rows) + 1 + j
        for k, ch in enumerate(row):
            if ch != ' ' and 0 <= y: px[left + k, y] = INK if ch == '#' else LOOKS[i][1]
    return im
def main():
    src = Image.open(os.path.join(ART, 'muse-sprite.png')).convert('RGBA')
    for n in range(6):
        out = Image.new('RGBA', (220, 40))
        for half in (0, 1):
            for f in range(11): out.paste(dress(src.crop((20 * f, 0, 20 * f + 20, 20)), 2 * n + half), (20 * f, 20 * half))
        out.save(os.path.join(ART, 'muse-kids-%d-sprite.png' % (n + 1)))
if __name__ == '__main__': main()
