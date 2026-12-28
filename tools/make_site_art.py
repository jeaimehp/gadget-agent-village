#!/usr/bin/env python3
"""Cuts the website's pictures out of the village's own art. Run it after make_art.py.
It only reads phone/img and web/, and writes docs/images/village/ and docs/images/share.png."""
import json, os, re
from PIL import Image, ImageDraw, ImageFont
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'); OUT = os.path.join(R, 'docs', 'images', 'village'); os.makedirs(OUT, exist_ok=True)
GR, GR2, GR3 = (128,208,120), (112,192,104), (152,224,136); SAND, SAND2, EDGE = (240,224,168), (224,200,136), (176,152,96); INK = (43,31,38); PLATE = (248,248,248)
TOWN = json.loads(re.search(r'const TOWN = (\{.*\});', open(os.path.join(R, 'web', 'town.js')).read()).group(1)); SHEET = Image.open(os.path.join(R, 'web', 'town.png')).convert('RGBA'); PEOPLE = Image.open(os.path.join(R, 'phone', 'img', 'sprites.png')).convert('RGBA')
FRAMES = ['stand', 'walk1', 'walk2', 'work1', 'work2', 'wave1', 'wave2', 'sleep1', 'sleep2', 'dizzy', 'jump']
WHO = dict(blue=0, green=1, purple=2, yellow=3, explorer=4, planner=5, web=6, helper=7, duet=8, opencode=9, muse=11, qwen=18, codex=20, antigravity=22, cursor=24)
def save(im, name): im.save(os.path.join(OUT, name + '.png'), optimize=True)
def cut(name): x, y, w, h = TOWN[name]; return SHEET.crop((x, y, x + w, y + h))
def fire():      # the phone app draws the flames itself, so the cutout has only the stones
    im = Image.new('RGBA', (38, 34)); im.alpha_composite(cut('fire'), (0, 7)); d = ImageDraw.Draw(im); d.polygon(((13, 18), (16, 9), (19, 2), (22, 9), (25, 18)), fill=(248, 128, 56)); d.polygon(((16, 18), (19, 9), (22, 18)), fill=(255, 232, 112)); return im
def who(name, frame='stand'): x, y = FRAMES.index(frame) * 40, WHO[name] * 40; return PEOPLE.crop((x, y, x + 40, y + 40)).resize((20, 20), Image.NEAREST)
def big(im, s): return im.resize((im.width * s, im.height * s), Image.NEAREST)
def dots(im, rows, c, x0, y0):
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch != '.': im.putpixel((x0 + x, y0 + y), c + (255,))
def ground():
    im = Image.new('RGBA', (16, 16), GR + (255,))
    for tx, ty in ((1, 0), (0, 1)): dots(im, ['.a..a.', 'a.aa.a'], GR2, tx*8+1, ty*8+2)
    for tx, ty in ((0, 0), (1, 1)): dots(im, ['b.b', '.b.'], GR3, tx*8+2, ty*8+4)
    return im
def road():
    im = Image.new('RGBA', (32, 16), SAND + (255,)); d = ImageDraw.Draw(im); d.rectangle((0, 0, 31, 0), fill=EDGE); d.rectangle((0, 15, 31, 15), fill=EDGE); d.rectangle((0, 13, 31, 13), fill=SAND2)
    for x, y in ((3, 4), (12, 9), (20, 3), (27, 7), (8, 11), (17, 6)): d.rectangle((x, y, x+1, y), fill=SAND2)
    return im
def path():      # the same dirt road, running down the page
    im = Image.new('RGBA', (12, 32), SAND + (255,)); d = ImageDraw.Draw(im); d.rectangle((0, 0, 0, 31), fill=EDGE); d.rectangle((11, 0, 11, 31), fill=EDGE)
    for x, y in ((3, 4), (7, 12), (4, 20), (7, 27)): d.rectangle((x, y, x+1, y), fill=SAND2)
    return im
def pre():       # the phone itself, with a tiny village on it
    im = Image.new('RGBA', (22, 34)); d = ImageDraw.Draw(im); d.rounded_rectangle((0, 0, 21, 33), 5, fill=INK); d.rounded_rectangle((1, 1, 20, 32), 4, fill=(58, 61, 75)); d.rectangle((3, 5, 18, 26), fill=GR); d.rectangle((3, 14, 18, 16), fill=SAND); d.rectangle((3, 23, 18, 26), fill=PLATE); d.rectangle((9, 29, 12, 29), fill=(200, 204, 216))
    for x, c in ((4, (232,88,80)), (10, (72,184,168)), (15, (152,112,216))): d.rectangle((x, 8, x+3, 9), fill=c); d.rectangle((x, 10, x+3, 13), fill=PLATE)
    d.rectangle((8, 18, 12, 20), fill=(217,119,87)); return im
def scene(name, frame='stand', bubble=None, dark=False):
    """One character on grass, the way it looks on the phone."""
    im = Image.new('RGBA', (32, 32)); g = ground(); [im.paste(g, (x, y)) for x in (0, 16) for y in (0, 16)]; im.alpha_composite(who(name, frame), (6, 11))
    if bubble:
        d = ImageDraw.Draw(im); d.rectangle((9, 1, 21, 11), fill=INK); d.rectangle((10, 2, 20, 10), fill=PLATE); d.rectangle((14, 12, 16, 12), fill=INK)
        dots(im, {'?': ['.xxx.', 'x...x', '...x.', '..x..', '.....', '..x..'], '!': ['..x..', '..x..', '..x..', '..x..', '.....', '..x..'], '...': ['.......', '.......', 'x..x..x']}[bubble], INK, 12 if bubble != '...' else 12, 3)
    if frame == 'jump':
        for i, (x, y) in enumerate(((3,4), (9,2), (15,5), (22,3), (27,7), (5,11), (28,14), (2,17))): ImageDraw.Draw(im).rectangle((x, y, x+1, y+1), fill=((232,88,80), (80,136,232), (248,208,88), (255,255,255))[i % 4])
    if dark: im = Image.blend(im, Image.new('RGBA', im.size, (24, 24, 56, 255)), .74)
    return im
def share():
    """The picture shown when someone shares a link: 1200x630."""
    s = 6; im = Image.new('RGBA', (200, 105)); g, r = ground(), road(); [im.paste(g, (x, y)) for x in range(0, 200, 16) for y in range(48, 105, 16)]; ImageDraw.Draw(im).rectangle((0, 0, 199, 34), fill=GR)
    [im.paste(g, (x, 32)) for x in range(0, 200, 16)]; ImageDraw.Draw(im).rectangle((0, 0, 199, 31), fill=GR); [im.paste(r, (x, 87)) for x in range(0, 200, 32)]
    for n, x in (('library', 3), ('tower', 58), ('forge', 99), ('studio', 151)): b = cut(n); im.alpha_composite(b, (x, 89 - b.height))
    for n, f, x in (('blue', 'walk1', 20), ('codex', 'stand', 53), ('purple', 'wave1', 88), ('opencode', 'stand', 124), ('antigravity', 'walk2', 160)): im.alpha_composite(who(n, f), (x, 82))
    im = big(im, s).convert('RGB').resize((1200, 630), Image.NEAREST); d = ImageDraw.Draw(im); f = ImageFont.truetype(os.path.join(R, 'tools', 'font', 'PressStart2P.ttf'), 56); d.fontmode = '1'; d.text((52, 56), 'Agent Village', font=f, fill=(43, 47, 69)); im.quantize(200, dither=Image.Dither.NONE).save(os.path.join(R, 'docs', 'images', 'share.png'), optimize=True)
for n, f in (('library', 'library'), ('studio', 'workshop'), ('tower', 'tower'), ('forge', 'forge'), ('tree', 'tree'), ('fence', 'fence'), ('flowers', 'flowers'), ('grass', 'tallgrass'), ('pond', 'pond'), ('house0', 'house')): save(cut(n), f)
for n in WHO: save(who(n), n)
save(who('blue', 'walk1'), 'blue-walk'); save(who('purple', 'wave1'), 'purple-wave')
for n, a in dict(thinking=('blue', 'stand', '...'), question=('green', 'wave1', '?'), permission=('purple', 'wave1', '!'), done=('yellow', 'jump'), resting=('blue', 'sleep1'), error=('green', 'dizzy'), dark=('purple', 'stand', None, True), working=('yellow', 'work1')).items(): save(scene(*a), 'see-' + n)
save(fire(), 'campfire'); save(pre(), 'pre'); save(ground(), 'ground'); save(road(), 'road'); save(path(), 'path'); share()
