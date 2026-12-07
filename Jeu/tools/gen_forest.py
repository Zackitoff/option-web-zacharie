"""Génère les sprites « forêt enchantée » (pixel art) du jeu.

Utilisation (depuis le dossier Jeu) :
    python tools/gen_forest.py assets/sprites/decor apercu.png

Pour ne (re)générer que certains sprites sans écraser les autres
(par exemple ceux retouchés à la main dans LibreSprite) :
    ONLY=lamp,lamp_cyan python tools/gen_forest.py assets/sprites/decor apercu.png
"""
import math
import os
import random
import sys
from PIL import Image

OUT = sys.argv[1]
ONLY = set(filter(None, os.environ.get('ONLY', '').split(',')))
PREVIEW = sys.argv[2]
os.makedirs(OUT, exist_ok=True)

# ---------------------------------------------------------------- PALETTE
PAL = {
    'K': '#120e1a',   # contour
    # sol
    'g0': '#221838', 'g1': '#2c2145', 'g2': '#352852', 'g3': '#433262', 'g4': '#58437c',
    # feuillage
    'f0': '#1b1331', 'f1': '#2b1e4b', 'f2': '#3f2c6d', 'f3': '#58418f', 'f4': '#7c61b9', 'f5': '#a88ee2',
    # tronc / bois
    't0': '#1f1626', 't1': '#35263f', 't2': '#4e3b5a', 't3': '#6e5880',
    # lueur cyan
    'c0': '#2c8c98', 'c1': '#5ff2d8', 'c2': '#c4fff3',
    # rose magique
    'p0': '#8a3a78', 'p1': '#e070b8', 'p2': '#ffc2e6',
    # or (lucioles, cœurs de fleurs)
    'y0': '#c99a3c', 'y1': '#ffe28a',
    # pierre
    's0': '#2a2540', 's1': '#463f64', 's2': '#6b6292', 's3': '#9c92c4',
    # cristal lilas
    'l0': '#5d44a0', 'l1': '#9479de', 'l2': '#c9b5ff',
    # tiges de champignon
    'm0': '#8d7cb8', 'm1': '#d3c7ee',
    'W': '#f6f0ff',
}
RGB = {k: tuple(int(v[i:i + 2], 16) for i in (1, 3, 5)) for k, v in PAL.items()}
BAYER = [[0.125, 0.625], [0.875, 0.375]]


class Canvas:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = [[None] * w for _ in range(h)]

    def get(self, x, y):
        return self.px[y][x] if 0 <= x < self.w and 0 <= y < self.h else None

    def set(self, x, y, c, only_empty=False):
        if 0 <= x < self.w and 0 <= y < self.h:
            if only_empty and self.px[y][x] is not None:
                return
            self.px[y][x] = c

    def rect(self, x0, y0, w, h, c):
        for y in range(y0, y0 + h):
            for x in range(x0, x0 + w):
                self.set(x, y, c)

    def outline(self, color='K'):
        marks = []
        for y in range(self.h):
            for x in range(self.w):
                if self.px[y][x] is None and any(
                        self.get(x + dx, y + dy) not in (None, color)
                        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    marks.append((x, y))
        for x, y in marks:
            self.px[y][x] = color

    def image(self):
        img = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        for y in range(self.h):
            for x in range(self.w):
                c = self.px[y][x]
                if c:
                    img.putpixel((x, y), RGB[c] + (255,))
        return img

    def save(self, name):
        if ONLY and name not in ONLY:
            return
        self.image().save(os.path.join(OUT, name + '.png'))


def shade(ramp, i, x, y, dither=True):
    """i dans [0,1] → couleur de la rampe, avec tramage 2×2 aux transitions."""
    f = max(0.0, min(0.999, i)) * (len(ramp) - 1)
    base = int(f)
    if dither and base + 1 < len(ramp) and (f - base) > BAYER[y % 2][x % 2]:
        base += 1
    elif not dither:
        base = int(round(f))
    return ramp[min(base, len(ramp) - 1)]


LIGHT = (-0.55, -0.7, 0.45)
_n = math.sqrt(sum(v * v for v in LIGHT))
LIGHT = tuple(v / _n for v in LIGHT)


def sphere(cv, cx, cy, rx, ry, ramp, dither=True, bias=0.15, top_only=False, rim=None):
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            nx = (x + 0.5 - cx) / rx
            ny = (y + 0.5 - cy) / ry
            d = nx * nx + ny * ny
            if d > 1 or (top_only and ny > 0.05):
                continue
            nz = math.sqrt(1 - d)
            i = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]
            # liseré sombre en bas à droite si on recouvre déjà du feuillage : sépare les touffes
            if rim and d > 0.78 and (nx + ny) > 0.35 and cv.get(x, y) is not None:
                cv.set(x, y, rim)
                continue
            cv.set(x, y, shade(ramp, (i + bias) / (1 + bias), x, y, dither))


# ---------------------------------------------------------------- SOL (32×32)
def floor_tile(seed, grass=10, moss=0, flowers=0, pebbles=0, dark=0):
    rnd = random.Random(seed)
    cv = Canvas(32, 32)
    cv.rect(0, 0, 32, 32, 'g1')
    M = 3  # marge : rien ne touche les bords → aucune couture entre tuiles
    # taches de mousse claires (tramées)
    for _ in range(moss):
        cx, cy, r = rnd.uniform(9, 23), rnd.uniform(9, 23), rnd.uniform(4, 6.5)
        for y in range(32):
            for x in range(32):
                d = math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.4) / r
                if d < 1 and M <= x < 32 - M and M <= y < 32 - M:
                    if d < 0.6 or BAYER[y % 2][x % 2] > (d - 0.6) / 0.4:
                        cv.set(x, y, 'g2')
    # zones sombres
    for _ in range(dark):
        cx, cy, r = rnd.uniform(10, 22), rnd.uniform(10, 22), rnd.uniform(3, 5)
        for y in range(32):
            for x in range(32):
                d = math.hypot(x + 0.5 - cx, (y + 0.5 - cy) * 1.5) / r
                if d < 1 and (d < 0.55 or BAYER[y % 2][x % 2] > (d - 0.55) / 0.45):
                    cv.set(x, y, 'g0')
    # points de texture
    for _ in range(14):
        cv.set(rnd.randint(M, 31 - M), rnd.randint(M, 31 - M), rnd.choice(['g0', 'g0', 'g2']))
    # brins d'herbe
    tufts = [
        [(0, 0, 'g3'), (-1, -1, 'g3'), (1, -1, 'g3'), (1, -2, 'g4')],
        [(0, 0, 'g3'), (0, -1, 'g3'), (-1, -2, 'g4'), (1, -1, 'g3')],
        [(0, 0, 'g3'), (-1, -1, 'g4'), (2, 0, 'g3'), (2, -1, 'g3')],
    ]
    for _ in range(grass):
        x, y = rnd.randint(M + 1, 30 - M), rnd.randint(M + 2, 31 - M)
        for dx, dy, c in rnd.choice(tufts):
            cv.set(x + dx, y + dy, c)
        cv.set(x, y + 1, 'g0')  # petite ombre sous la touffe
    # petites fleurs d'1 pixel
    for _ in range(flowers):
        x, y = rnd.randint(M + 1, 30 - M), rnd.randint(M + 1, 30 - M)
        cv.set(x, y + 1, 'g3')
        cv.set(x, y, rnd.choice(['p1', 'c1', 'f5']))
    # cailloux
    for _ in range(pebbles):
        x, y = rnd.randint(M + 1, 29 - M), rnd.randint(M + 1, 29 - M)
        cv.set(x, y, 's1'); cv.set(x + 1, y, 's1'); cv.set(x, y - 1, 's2'); cv.set(x + 1, y + 1, 'g0')
    return cv


floors = [
    floor_tile(1, grass=6),
    floor_tile(2, grass=12, moss=1),
    floor_tile(3, grass=8, moss=2),
    floor_tile(4, grass=8, flowers=4),
    floor_tile(5, grass=5, pebbles=3),
    floor_tile(6, grass=6, dark=1, moss=1),
]
for i, cv in enumerate(floors):
    cv.save(f'floor_{i}')

# ---------------------------------------------------------------- ARBRE (48×64)
FOL = ['f0', 'f1', 'f2', 'f3', 'f4', 'f5']
FOL_DARK = ['f0', 'f0', 'f1', 'f2', 'f3', 'f4']


def tree(seed, blossom='p', dark=False):
    rnd = random.Random(seed)
    cv = Canvas(48, 64)
    ramp = FOL_DARK if dark else FOL
    # tronc court et large, avec racines évasées
    tx, top, base = 24, 34, 58
    for y in range(top, base + 1):
        flare = max(0, y - (base - 6))
        w = 4 + (flare * flare) // 4
        for x in range(tx - w, tx + w + 1):
            rel = (x - (tx - w)) / (2 * w)
            c = 't2' if rel < 0.28 else ('t1' if rel < 0.72 else 't0')
            if (x - tx) % 3 == 0 and rnd.random() < 0.5 and 0.15 < rel < 0.85:
                c = 't0'  # stries de l'écorce
            cv.set(x, y, c)
        if y < top + 3:  # ombre portée par la ramure
            for x in range(tx - w, tx + w + 1):
                cv.set(x, y, 't0')
    cv.set(tx - 1, 46, 't0'); cv.set(tx - 1, 47, 'K'); cv.set(tx, 47, 't0')  # creux dans l'écorce
    # ramure : des touffes du fond vers l'avant
    blobs = [
        (12, 30, 8, 7), (36, 30, 8, 7), (24, 33, 10, 6),
        (10, 21, 8, 8), (38, 20, 8, 8),
        (24, 15, 12, 10), (16, 26, 9, 7), (32, 25, 9, 7),
        (21, 9, 8, 7), (30, 12, 7, 6),
    ]
    for (cx, cy, rx, ry) in blobs:
        sphere(cv, cx + rnd.uniform(-1, 1), cy + rnd.uniform(-1, 1), rx, ry, ramp, dither=False, rim='f0')
    # fleurs / lueurs magiques sur la ramure (côté éclairé surtout)
    cols = {'p': ['p1', 'p2'], 'c': ['c1', 'c2']}[blossom]
    placed = 0
    while placed < 9:
        x, y = rnd.randint(6, 42), rnd.randint(4, 36)
        if cv.get(x, y) in ('f2', 'f3', 'f4') and cv.get(x + 1, y) in FOL:
            cv.set(x, y, cols[0]); cv.set(x + 1, y, cols[0]); cv.set(x, y - 1, cols[1])
            placed += 1
    cv.outline()
    # ombre au sol (après le contour, uniquement sous l'arbre)
    for y in range(57, 63):
        for x in range(8, 41):
            if ((x + 0.5 - 24) / 16) ** 2 + ((y + 0.5 - 59.5) / 3.2) ** 2 < 1:
                cv.set(x, y, 'g0', only_empty=True)
    return cv


tree(11, 'p').save('tree_pink')
tree(23, 'c', dark=True).save('tree_dark')

# ---------------------------------------------------------------- BUISSON (32×24)
def bush(seed):
    rnd = random.Random(seed)
    cv = Canvas(32, 24)
    for (cx, cy, rx, ry) in [(9, 15, 7, 6), (23, 15, 7, 6), (16, 11, 9, 8)]:
        sphere(cv, cx, cy, rx, ry, FOL, dither=False, rim='f0')
    n = 0
    while n < 5:
        x, y = rnd.randint(4, 27), rnd.randint(5, 19)
        if cv.get(x, y) in ('f2', 'f3', 'f4'):
            cv.set(x, y, 'p1'); cv.set(x, y - 1, 'p2'); n += 1
    cv.outline()
    for x in range(3, 29):
        cv.set(x, 22, 'g0', only_empty=True)
    return cv


bush(5).save('bush')

# ---------------------------------------------------------------- SOUCHE (24×18)
cv = Canvas(24, 18)
for y in range(6, 16):
    flare = max(0, y - 11)
    x0, x1 = 6 - flare, 17 + flare
    for x in range(x0, x1 + 1):
        rel = (x - x0) / (x1 - x0)
        c = 't2' if rel < 0.3 else ('t1' if rel < 0.72 else 't0')
        if (x - 6) % 3 == 1 and 0.2 < rel < 0.8 and y > 8:
            c = 't0'
        cv.set(x, y, c)
for y in range(3, 10):  # dessus avec cernes
    for x in range(4, 20):
        d = ((x + 0.5 - 11.5) / 6.5) ** 2 + ((y + 0.5 - 6) / 2.6) ** 2
        if d < 1:
            cv.set(x, y, 't3' if (d < 0.18 or 0.45 < d < 0.7) else 't2')
for x, y in [(6, 10), (7, 11), (6, 12), (16, 12), (17, 13)]:  # mousse
    cv.set(x, y, 'f3')
cv.set(7, 10, 'f4')
cv.outline()
cv.save('stump')

# ---------------------------------------------------------------- CHAMPIGNONS LUMINEUX (16×16)
def mushroom(cv, x, base, h, rx, ry):
    for y in range(base - h, base + 1):
        cv.set(x, y, 'm1'); cv.set(x + 1, y, 'm0')
    sphere(cv, x + 1, base - h, rx, ry, ['c0', 'c1', 'c1', 'c2', 'W'], top_only=True)
    cv.set(x - 1, base - h - 1, 'c2')


cv = Canvas(16, 16)
mushroom(cv, 4, 13, 5, 4.5, 4)
mushroom(cv, 11, 13, 3, 3, 3)
mushroom(cv, 8, 14, 1, 2.2, 2)
for x in range(2, 15):
    cv.set(x, 14, 'g3', only_empty=True)
cv.outline()
cv.save('mushrooms')

# ---------------------------------------------------------------- FLEURS (16×16)
def flowers(ramp, seed):
    rnd = random.Random(seed)
    cv = Canvas(16, 16)
    for (x, top) in [(4, 5), (10, 3), (12, 8), (6, 9)]:
        for y in range(top + 1, 15):
            cv.set(x, y, 'f3' if y % 3 else 'f2')
        cv.set(x - 1, top, ramp[1]); cv.set(x + 1, top, ramp[0])
        cv.set(x, top - 1, ramp[2]); cv.set(x, top + 1, ramp[0])
        cv.set(x, top, 'y1')
    cv.set(5, 12, 'f4'); cv.set(11, 11, 'f4')  # feuilles
    cv.outline()
    return cv


flowers(['p0', 'p1', 'p2'], 1).save('flowers_pink')
flowers(['c0', 'c1', 'c2'], 2).save('flowers_cyan')

# ---------------------------------------------------------------- PIERRES (16×12)
cv = Canvas(16, 12)
sphere(cv, 6, 7, 5, 3.6, ['s0', 's1', 's2', 's3'])
sphere(cv, 11.5, 8.5, 3.2, 2.4, ['s0', 's1', 's2', 's3'])
for x, y in [(4, 4), (5, 4), (6, 4), (3, 5), (11, 7)]:
    cv.set(x, y, 'f3')
cv.set(5, 3, 'f4')
cv.outline()
cv.save('stones')

# ---------------------------------------------------------------- CRISTAUX (16×24)
cv = Canvas(16, 24)
def shard(cx, base, h, w):
    for y in range(base - h, base + 1):
        t = (y - (base - h)) / h
        half = max(0, round(w * min(1, t * 2.2)))
        for x in range(cx - half, cx + half + 1):
            c = 'l2' if x < cx else ('l1' if x == cx else 'l0')
            if t < 0.25 and x <= cx:
                c = 'W'
            cv.set(x, y, c)
shard(5, 21, 12, 2)
shard(10, 21, 17, 3)
shard(13, 21, 8, 1)
for x in range(2, 15):
    cv.set(x, 22, 's1', only_empty=False)
cv.set(3, 22, 's2'); cv.set(8, 22, 's2')
cv.outline()
cv.save('crystals')

# ---------------------------------------------------------------- TOUFFE D'HERBE (16×12)
cv = Canvas(16, 12)
rnd = random.Random(9)
for x in range(2, 15, 2):
    h = rnd.randint(4, 9)
    lean = rnd.choice([-1, 0, 1])
    for k in range(h):
        xx = x + (lean if k > h * 0.6 else 0)
        cv.set(xx, 10 - k, 'f1' if k < 2 else ('f2' if k < h // 2 else ('f3' if k < h - 1 else 'f4')))
cv.outline()
cv.save('grass')

# ---------------------------------------------------------------- LAMPES (12×26)
def lamp(glow):
    """Petite lanterne magique sur un poteau. glow = (bord, verre, cœur)."""
    edge, glass, core = glow
    cv = Canvas(12, 26)
    # toit en pointe
    cv.set(5, 1, 'f4'); cv.set(6, 1, 'f3')
    for x in range(4, 8):
        cv.set(x, 2, 'f3' if x < 6 else 'f2')
    for x in range(3, 9):
        cv.set(x, 3, 'f3' if x < 5 else 'f2')
    # cadre + verre lumineux
    for x in range(3, 9):
        cv.set(x, 4, 't0'); cv.set(x, 11, 't0')
    for y in range(5, 11):
        cv.set(3, y, 't0'); cv.set(8, y, 't0')
        for x in range(4, 8):
            cv.set(x, y, glass)
    for y in range(6, 10):
        cv.set(5, y, core); cv.set(6, y, core)
    for x in range(4, 8):
        cv.set(x, 10, edge)
    cv.set(4, 5, 'W')  # reflet
    # col + poteau + socle de pierre
    cv.set(5, 12, 't1'); cv.set(6, 12, 't0')
    for y in range(13, 23):
        cv.set(5, y, 't2'); cv.set(6, y, 't1')
    cv.set(4, 16, 't1')  # petite branche décorative
    for x in range(3, 9):
        cv.set(x, 23, 's2' if x < 6 else 's1'); cv.set(x, 24, 's1' if x < 7 else 's0')
    cv.outline()
    return cv


lamp(('y0', 'y1', 'W')).save('lamp')
lamp(('c0', 'c1', 'c2')).save('lamp_cyan')

# ---------------------------------------------------------------- PALETTE .gpl (LibreSprite / GIMP)
if ONLY:
    print('ONLY :', sorted(ONLY))
    sys.exit(0)
with open(os.path.join(OUT, 'foret_enchantee.gpl'), 'w', encoding='utf-8') as f:
    f.write('GIMP Palette\nName: Foret enchantee\nColumns: 8\n#\n')
    for k, (r, g, b) in RGB.items():
        f.write(f'{r:3d} {g:3d} {b:3d}\t{k}\n')

# ---------------------------------------------------------------- PLANCHE D'APERÇU
files = sorted(p for p in os.listdir(OUT) if p.endswith('.png'))
S = 5
imgs = [Image.open(os.path.join(OUT, p)) for p in files]
W = sum(i.width * S + 12 for i in imgs[:9]) + 12
sheet = Image.new('RGBA', (max(W, 900), 2 * (64 * S + 24) + 12), RGB['g1'] + (255,))
x, y, rowh = 12, 12, 0
for im in imgs:
    big = im.resize((im.width * S, im.height * S), Image.NEAREST)
    if x + big.width > sheet.width:
        x, y = 12, y + rowh + 12
        rowh = 0
    sheet.paste(big, (x, y), big)
    x += big.width + 12
    rowh = max(rowh, big.height)
sheet = sheet.crop((0, 0, sheet.width, y + rowh + 12))
# mosaïque de sol 6×3 tuiles avec un peu de décor posé dessus
mos = Image.new('RGBA', (32 * 8, 32 * 4))
r = random.Random(4)
for ty in range(4):
    for tx in range(8):
        k = r.choice([0, 0, 0, 1, 1, 2, 3, 4, 5])
        mos.paste(Image.open(os.path.join(OUT, f'floor_{k}.png')), (tx * 32, ty * 32))
for name, pos in [('tree_pink', (8, 40)), ('mushrooms', (80, 90)), ('flowers_cyan', (120, 30)), ('stones', (150, 100)),
                  ('crystals', (190, 60)), ('bush', (100, 20)), ('tree_dark', (200, 30)), ('grass', (60, 110)), ('stump', (170, 20)), ('flowers_pink', (40, 20))]:
    im = Image.open(os.path.join(OUT, name + '.png'))
    mos.alpha_composite(im, (pos[0], pos[1] + 32 - im.height))
mos = mos.resize((mos.width * 4, mos.height * 4), Image.NEAREST)
full = Image.new('RGBA', (max(sheet.width, mos.width), sheet.height + mos.height + 12), RGB['K'] + (255,))
full.paste(sheet, (0, 0)); full.paste(mos, (0, sheet.height + 12))
full.save(PREVIEW)
print('fichiers :', files)
