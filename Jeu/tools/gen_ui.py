"""Génère les éléments d'interface « chevaleresques » en pixel art (assets/ui/).

  panel.png          cadre doré à gemmes rouges (9-slice, coin 10 px)
  panel_silver.png   même cadre en argent (cartes non sélectionnées)
  button.png         bouton de pierre (9-slice, bord 5 px)
  button_on.png      bouton sélectionné : velours rouge et or
  banner.png         ruban rouge à queues fourchues (9-slice horizontal, bord 12 px)
  crest.png          blason : bouclier et épées croisées
  divider.png        séparateur doré avec gemme

Les cadres sont utilisés en CSS avec border-image (agrandis ×3, pixels nets).
Usage : python tools/gen_ui.py
"""
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'ui')
K = (0, 0, 0, 0)


def c(h):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), 255)


BLACK = c('#120e1a')
METALS = {
    'gold': (c('#fff0a8'), c('#ffcf3f'), c('#daa837'), c('#8f6a1e')),
    'silver': (c('#f6f0ff'), c('#c9c4d8'), c('#9a94ae'), c('#5d576e')),
}
GEM = (c('#ff8a8a'), c('#e04848'), c('#8a1f2c'))
INSIDE = c('#1e1630')
INSIDE_DARK = c('#140e22')


def save(img, name):
    os.makedirs(OUT, exist_ok=True)
    img.save(os.path.join(OUT, name + '.png'))
    print('écrit assets/ui/' + name + '.png')


def panel(metal):
    """Cadre 32×32 : bord métal de 2 px, coins ornés d'une gemme, intérieur sombre."""
    hi, base, mid, lo = METALS[metal]
    n = 32
    im = Image.new('RGBA', (n, n), INSIDE)
    p = im.putpixel
    for i in range(n):
        for j in range(n):
            # Contour noir.
            if i == 0 or j == 0 or i == n - 1 or j == n - 1:
                p((i, j), BLACK)
            # Bord métal : clair en haut / à gauche, sombre en bas / à droite.
            elif i in (1, 2) or j in (1, 2):
                p((i, j), hi if (i == 1 or j == 1) else base)
            elif i in (n - 2, n - 3) or j in (n - 2, n - 3):
                p((i, j), lo if (i == n - 2 or j == n - 2) else mid)
            elif i == 3 or j == 3 or i == n - 4 or j == n - 4:
                p((i, j), BLACK)
            elif i == 4 or j == 4:
                p((i, j), INSIDE_DARK)  # ombre intérieure
    # Coins : plaque de métal 9×9 avec une gemme.
    for (cx, cy) in ((0, 0), (n - 9, 0), (0, n - 9), (n - 9, n - 9)):
        for i in range(9):
            for j in range(9):
                x, y = cx + i, cy + j
                edge = i in (0, 8) or j in (0, 8)
                if edge:
                    p((x, y), BLACK)
                else:
                    p((x, y), hi if (i == 1 or j == 1) else (lo if (i == 7 or j == 7) else base))
        # Gemme en losange au centre de la plaque.
        gx, gy = cx + 4, cy + 4
        for dx, dy in ((0, -2), (-1, -1), (0, -1), (1, -1), (-2, 0), (-1, 0), (0, 0), (1, 0), (2, 0), (-1, 1), (0, 1), (1, 1), (0, 2)):
            col = GEM[1]
            if dx + dy <= -2:
                col = GEM[0]
            elif dx + dy >= 2:
                col = GEM[2]
            p((gx + dx, gy + dy), col)
        p((gx - 1, gy - 1), c('#ffffff'))
    return im


def button(on):
    """Bouton 24×12 aux coins arrondis : pierre, ou velours rouge cerclé d'or."""
    w, h = 24, 12
    im = Image.new('RGBA', (w, h), K)
    p = im.putpixel
    if on:
        face, light, shade, rim = c('#8a1f2c'), c('#c2414f'), c('#5a1420'), METALS['gold']
    else:
        face, light, shade, rim = c('#3f3a52'), c('#5e5878'), c('#2a2638'), METALS['silver']
    for x in range(w):
        for y in range(h):
            corner = (x in (0, w - 1)) and (y in (0, h - 1))
            if corner:
                continue
            if x == 0 or y == 0 or x == w - 1 or y == h - 1:
                p((x, y), BLACK)
            elif x == 1 or y == 1:
                p((x, y), rim[1])
            elif x == w - 2 or y == h - 2:
                p((x, y), rim[3])
            elif y == 2:
                p((x, y), light)
            elif y >= h - 4:
                p((x, y), shade)
            else:
                p((x, y), face)
    # Rivets aux deux bouts.
    for x in (3, w - 4):
        p((x, 5), rim[0])
        p((x, 6), rim[2])
    return im


def banner():
    """Ruban 48×20 : bande rouge centrale, queues fourchues pliées aux deux bouts."""
    w, h = 48, 20
    im = Image.new('RGBA', (w, h), K)
    p = im.putpixel
    red, red_hi, red_lo, red_fold = c('#a3263a'), c('#d0475a'), c('#6e1424'), c('#4a0e1a')
    gold = METALS['gold']
    # Queues (derrière), décalées vers le bas.
    for x in range(0, 12):
        for y in range(5, 19):
            notch = abs(y - 12) < (4 - x) if x < 4 else False
            if notch:
                continue
            p((x, y), red_lo)
            p((w - 1 - x, y), red_lo)
    # Pli sombre entre la queue et la bande.
    for y in range(13, 19):
        for x in range(8, 12):
            if y - 13 <= x - 8:
                p((x, y), red_fold)
                p((w - 1 - x, y), red_fold)
    # Bande principale.
    for x in range(8, w - 8):
        for y in range(1, 15):
            col = red
            if y == 2:
                col = red_hi
            elif y >= 12:
                col = red_lo
            p((x, y), col)
        p((x, 3), gold[1])
        p((x, 12), gold[2])
    # Contour noir autour de tout ce qui est dessiné.
    px = im.load()
    add = []
    for x in range(w):
        for y in range(h):
            if px[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if 0 <= xx < w and 0 <= yy < h and px[xx, yy][3] and px[xx, yy] != BLACK:
                        add.append((x, y))
                        break
    for q in add:
        p(q, BLACK)
    for x in range(8, w - 8):
        p((x, 0), BLACK)
    return im


def crest():
    """Blason 32×36 : épées croisées derrière un bouclier violet bordé d'or."""
    w, h = 32, 36
    im = Image.new('RGBA', (w, h), K)
    p = im.putpixel
    steel, steel_lo = c('#e6ecf2'), c('#8c9aa8')
    gold = METALS['gold']
    # Épées croisées (lames, gardes, poignées).
    for i in range(27):
        for (x, y, col) in ((2 + i, 1 + i, steel), (3 + i, 1 + i, steel_lo), (29 - i, 1 + i, steel), (28 - i, 1 + i, steel_lo)):
            if 0 <= x < w and 0 <= y < h:
                p((x, y), col)
    for (x, y) in ((24, 27), (25, 26), (26, 25), (27, 24), (28, 23)):
        p((x, y), gold[1])
        p((w - 1 - x, y), gold[1])
    for (x, y) in ((28, 29), (29, 30), (30, 31)):
        p((x, y), c('#8f563b'))
        p((w - 1 - x, y), c('#8f563b'))
    p((30, 32), gold[1])
    p((1, 32), gold[1])
    # Bouclier.
    body, body_hi, body_lo = c('#3f2c6d'), c('#5c3c91'), c('#2b1e4b')

    def inside(x, y):
        if y < 4 or y > 31:
            return False
        half = 10 if y < 20 else 10 - (y - 20) * 10 / 12
        return abs(x + 0.5 - 16) <= half
    for x in range(w):
        for y in range(h):
            if inside(x, y):
                border = not (inside(x - 2, y) and inside(x + 2, y) and inside(x, y - 2) and inside(x, y + 2))
                if border:
                    p((x, y), gold[1] if x < 16 else gold[2])
                else:
                    p((x, y), body_hi if x < 13 else (body_lo if x > 19 else body))
    # Étoile dorée au centre (rappel des projectiles de lumière).
    for (x, y, col) in ((16, 10, gold[0]), (15, 11, gold[1]), (16, 11, gold[0]), (17, 11, gold[1]),
                        (13, 13, gold[1]), (14, 13, gold[1]), (15, 13, gold[0]), (16, 13, c('#ffffff')), (17, 13, gold[0]), (18, 13, gold[1]), (19, 13, gold[1]),
                        (15, 12, gold[0]), (16, 12, gold[0]), (17, 12, gold[0]),
                        (15, 14, gold[1]), (16, 14, gold[0]), (17, 14, gold[1]), (16, 15, gold[1]), (16, 16, gold[2])):
        p((x, y), col)
    # Contour noir.
    px = im.load()
    add = []
    for x in range(w):
        for y in range(h):
            if px[x, y][3] == 0:
                for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    xx, yy = x + dx, y + dy
                    if 0 <= xx < w and 0 <= yy < h and px[xx, yy][3]:
                        add.append((x, y))
                        break
    for q in add:
        p(q, BLACK)
    return im


def divider():
    """Séparateur 80×7 : filet doré et gemme centrale."""
    w, h = 80, 7
    im = Image.new('RGBA', (w, h), K)
    p = im.putpixel
    gold = METALS['gold']
    for x in range(4, w - 4):
        p((x, 2), BLACK)
        p((x, 3), gold[1])
        p((x, 4), BLACK)
    for x in (2, 3, w - 4, w - 3):
        p((x, 3), gold[0])
    cx = w // 2
    for dx in range(-3, 4):
        for dy in range(-3, 4):
            if abs(dx) + abs(dy) == 3:
                p((cx + dx, 3 + dy), BLACK)
            elif abs(dx) + abs(dy) < 3:
                p((cx + dx, 3 + dy), GEM[0] if dx + dy < 0 else (GEM[2] if dx + dy > 0 else GEM[1]))
    return im


if __name__ == '__main__':
    save(panel('gold'), 'panel')
    save(panel('silver'), 'panel_silver')
    save(button(False), 'button')
    save(button(True), 'button_on')
    save(banner(), 'banner')
    save(crest(), 'crest')
    save(divider(), 'divider')
