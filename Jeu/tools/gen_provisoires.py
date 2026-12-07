"""Génère les sprites PROVISOIRES (à remplacer par les vrais sprites).

Tout est écrit dans assets/sprites/provisoires/ :
  icônes 16×16 : icon_sword, icon_forcefield, icon_haste, icon_reach,
                 icon_orbit, icon_chain
  ennemis      : enemy_tank (32×32), enemy_ranged (24×24)
  boss         : boss_gardien (40×40), boss_sentinelle (40×40), boss_roi (48×48)

Style : contour noir d'un pixel, aplats avec une lumière en haut à gauche et
une ombre en bas à droite, comme les sprites existants.
Usage : python tools/gen_provisoires.py   (ajoute PREVIEW=1 pour un aperçu ×8)
"""
import math
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sprites', 'provisoires')
BLACK = (0, 0, 0, 255)


def rgb(h, a=255):
    h = h.lstrip('#')
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


class Sprite:
    def __init__(self, w, h):
        self.w, self.h = w, h
        self.px = {}

    def set(self, x, y, c):
        x, y = int(round(x)), int(round(y))
        if 0 <= x < self.w and 0 <= y < self.h:
            self.px[(x, y)] = rgb(c) if isinstance(c, str) else c

    def rect(self, x0, y0, x1, y1, c):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, c)

    def ellipse(self, cx, cy, rx, ry, base, light=None, dark=None, edge=0.62):
        """Ellipse remplie, éclairée en haut à gauche."""
        for y in range(self.h):
            for x in range(self.w):
                dx = (x + 0.5 - cx) / rx
                dy = (y + 0.5 - cy) / ry
                if dx * dx + dy * dy > 1:
                    continue
                n = (dx + dy) / 2
                c = base
                if light and n < -edge * 0.55:
                    c = light
                elif dark and n > edge * 0.45:
                    c = dark
                self.set(x, y, c)

    def ring(self, cx, cy, r0, r1, pick):
        for y in range(self.h):
            for x in range(self.w):
                d = math.hypot(x + 0.5 - cx, y + 0.5 - cy)
                if r0 <= d <= r1:
                    c = pick(math.atan2(y + 0.5 - cy, x + 0.5 - cx), d)
                    if c:
                        self.set(x, y, c)

    def line(self, x0, y0, x1, y1, c):
        n = int(max(abs(x1 - x0), abs(y1 - y0))) or 1
        for i in range(n + 1):
            self.set(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c)

    def outline(self, color=BLACK):
        """Contour d'un pixel autour de tout ce qui est dessiné."""
        add = []
        for (x, y) in list(self.px):
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                p = (x + dx, y + dy)
                if p not in self.px and 0 <= p[0] < self.w and 0 <= p[1] < self.h:
                    add.append(p)
        for p in add:
            self.px[p] = color

    def save(self, name):
        img = Image.new('RGBA', (self.w, self.h), (0, 0, 0, 0))
        for (x, y), c in self.px.items():
            img.putpixel((x, y), c)
        os.makedirs(OUT, exist_ok=True)
        path = os.path.join(OUT, name + '.png')
        img.save(path)
        if os.environ.get('PREVIEW'):
            img.resize((self.w * 8, self.h * 8), Image.NEAREST).save(path.replace('.png', '_apercu.png'))
        print('écrit', os.path.normpath(path))


# --------------------------------------------------------------------------
# ICÔNES 16×16
# --------------------------------------------------------------------------
def icon_sword():
    s = Sprite(16, 16)
    # Lame en diagonale (pointe en haut à droite).
    for i in range(8):
        s.set(13 - i, 1 + i, '#eef3f7')
        s.set(13 - i, 2 + i, '#9badb7')
    s.set(14, 1, '#ffffff')
    # Garde perpendiculaire.
    for x, y in ((3, 6), (4, 7), (5, 8), (6, 9), (7, 10), (8, 11)):
        s.set(x, y, '#ffcf3f')
    for x, y in ((4, 6), (5, 7), (6, 8), (7, 9), (8, 10)):
        s.set(x, y, '#daa837')
    # Poignée et pommeau.
    for x, y in ((4, 10), (3, 11), (4, 11), (3, 12)):
        s.set(x, y, '#8f563b')
    s.rect(1, 13, 2, 14, '#ffcf3f')
    s.set(2, 14, '#daa837')
    s.outline()
    s.save('icon_sword')


def icon_forcefield():
    s = Sprite(16, 16)
    cx = cy = 8

    def pick(a, d):
        # Lumière en haut à gauche, ombre en bas à droite.
        k = math.cos(a + math.pi * 0.75)
        if d > 6.0:
            return '#daa837' if k < -0.2 else '#ffd95e'
        return '#fffbea' if k > 0.55 else ('#fff0a8' if k > -0.3 else '#ffd95e')
    s.ring(cx, cy, 4.6, 6.9, pick)
    # Intérieur crème (bulle), un peu plus doré en bas à droite.
    for y in range(16):
        for x in range(16):
            if math.hypot(x + 0.5 - cx, y + 0.5 - cy) < 4.6:
                s.set(x, y, '#fff3c4' if (x + y) < 17 else '#ffe28a')
    s.set(6, 6, '#ffffff')
    s.set(7, 6, '#ffffff')
    s.set(6, 7, '#ffffff')
    # Reflet et runes.
    s.set(5, 5, '#ffffff')
    s.set(6, 4, '#ffffff')
    for x, y in ((8, 0), (15, 8), (8, 15), (0, 8)):
        s.set(x, y, '#ffb85c')
    s.outline()
    s.save('icon_forcefield')


def icon_haste():
    s = Sprite(16, 16)
    # Sablier : cadre doré, verre bleuté, sable qui coule.
    s.rect(2, 1, 13, 2, '#daa837')
    s.rect(2, 1, 13, 1, '#ffcf3f')
    s.rect(2, 13, 13, 14, '#daa837')
    s.rect(2, 13, 13, 13, '#ffcf3f')
    widths = [5, 4, 3, 2, 1, 1, 2, 3, 4, 5]
    for i, w in enumerate(widths):
        y = 3 + i
        s.rect(8 - w, y, 7 + w, y, '#cbdbfc')
        s.set(8 - w, y, '#9badb7')
    # Sable : reste en haut, filet au centre, tas en bas.
    for y, w in ((5, 2), (6, 1)):
        s.rect(8 - w, y, 7 + w, y, '#ffcf3f')
    s.set(7, 7, '#ffcf3f')
    s.set(7, 8, '#ffcf3f')
    s.set(7, 9, '#ffcf3f')
    s.rect(5, 11, 10, 12, '#ffcf3f')
    s.rect(6, 10, 9, 10, '#ffcf3f')
    s.rect(8, 11, 10, 12, '#daa837')
    # Petites lignes de vitesse.
    s.set(14, 6, '#fff0a8')
    s.set(15, 6, '#fff0a8')
    s.set(14, 9, '#fff0a8')
    s.outline()
    s.save('icon_haste')


def icon_reach():
    s = Sprite(16, 16)
    light, base, dark = '#f6f0ff', '#c9b5ff', '#7b65b0'
    # Quatre flèches qui partent du centre.
    for d in range(3, 6):
        s.set(7, 7 - d + 1, base)
        s.set(8, 8 + d - 1, base)
        s.set(7 - d + 1, 8, base)
        s.set(8 + d - 1, 7, base)
    heads = {
        'up': [(7, 1), (6, 2), (7, 2), (8, 2), (5, 3), (6, 3), (7, 3), (8, 3), (9, 3)],
        'down': [(8, 14), (7, 13), (8, 13), (9, 13), (6, 12), (7, 12), (8, 12), (9, 12), (10, 12)],
        'left': [(1, 8), (2, 7), (2, 8), (2, 9), (3, 6), (3, 7), (3, 8), (3, 9), (3, 10)],
        'right': [(14, 7), (13, 6), (13, 7), (13, 8), (12, 5), (12, 6), (12, 7), (12, 8), (12, 9)],
    }
    for pts in heads.values():
        for x, y in pts:
            s.set(x, y, base)
    for x, y in ((7, 1), (1, 8), (6, 2), (2, 7)):
        s.set(x, y, light)
    for x, y in ((8, 14), (14, 7), (9, 13), (13, 8)):
        s.set(x, y, dark)
    # Cœur rond au centre.
    s.ellipse(8, 8, 2.6, 2.6, base, light, dark)
    s.outline()
    s.save('icon_reach')


def icon_orbit():
    """Lames orbitales : deux lames de lumière qui tournent autour d'un cœur."""
    s = Sprite(16, 16)
    light, mid, dark, core = '#fff0a8', '#ffd95e', '#b07a1e', '#fffbea'
    # Anneau pointillé (trajectoire).
    s.ring(7.5, 7.5, 5.3, 6.2, lambda a, d: dark if int((a + math.pi) / (math.pi / 5)) % 2 == 0 else None)
    # Lame en haut à droite, dans le sens de la rotation ; l'autre est sa symétrique.
    blade = [((10, 1), light), ((11, 2), light), ((12, 3), light), ((13, 4), core),
             ((11, 1), mid), ((12, 2), mid), ((13, 3), mid),
             ((9, 2), dark), ((10, 3), dark), ((8, 3), dark)]
    for (x, y), c in blade:
        s.set(x, y, c)
        s.set(15 - x, 15 - y, c)
    # Cœur.
    s.ellipse(8, 8, 2.1, 2.1, mid, core, dark)
    s.outline()
    s.save('icon_orbit')


def icon_chain():
    """Éclair en chaîne : un éclair en zigzag qui relie trois points lumineux."""
    s = Sprite(16, 16)
    light, mid, dark, core = '#fff0a8', '#ffd95e', '#b07a1e', '#fffbea'
    pts = [(2, 3), (7, 6), (5, 9), (11, 8), (13, 13)]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        s.line(x0, y0 + 1, x1, y1 + 1, dark)
        s.line(x0, y0, x1, y1, light)
    for (x, y) in (pts[0], pts[2], pts[4]):
        s.rect(x - 1, y - 1, x + 1, y + 1, mid)
        s.set(x, y, core)
    s.outline()
    s.save('icon_chain')


# --------------------------------------------------------------------------
# ENNEMIS
# --------------------------------------------------------------------------
def enemy_tank():
    """Golem de pierre orangée, trapu, aux yeux jaunes (32×32)."""
    s = Sprite(32, 32)
    base, light, dark = '#b5653a', '#d9895a', '#7a3f24'
    # Jambes.
    s.rect(10, 25, 13, 29, dark)
    s.rect(19, 25, 22, 29, dark)
    s.rect(10, 25, 12, 28, base)
    s.rect(19, 25, 21, 28, base)
    # Corps.
    s.ellipse(16, 18, 11, 9, base, light, dark)
    # Tête.
    s.ellipse(16, 9, 6.5, 5.5, base, light, dark)
    # Poings.
    s.ellipse(4.5, 22, 3.6, 3.6, base, light, dark)
    s.ellipse(27.5, 22, 3.6, 3.6, base, light, dark)
    # Bras (liaison).
    s.rect(6, 18, 8, 21, base)
    s.rect(24, 18, 26, 21, dark)
    # Fissures.
    for x, y in ((12, 15), (13, 16), (13, 17), (14, 18), (20, 20), (21, 21), (21, 22), (17, 23)):
        s.set(x, y, '#5a2c1a')
    # Yeux brillants.
    s.rect(13, 8, 14, 9, '#ffe28a')
    s.rect(18, 8, 19, 9, '#ffe28a')
    s.set(13, 8, '#ffffff')
    s.set(18, 8, '#ffffff')
    # Mousse violette sur la tête (rappel de la forêt).
    for x in range(12, 21):
        s.set(x, 4 if x % 3 else 5, '#9479de')
    s.outline()
    s.save('enemy_tank')


def enemy_ranged():
    """Petit mage encapuchonné bleu avec un bâton à orbe orange (24×24)."""
    s = Sprite(24, 24)
    base, light, dark = '#4aa0d8', '#8fd0f5', '#2a6a9c'
    # Robe (trapèze).
    for i, y in enumerate(range(11, 22)):
        w = 4 + i // 2
        for x in range(10 - w, 10 + w):
            n = (x - (10 - w)) / (2 * w)
            s.set(x, y, light if n < 0.25 else (dark if n > 0.7 else base))
    # Capuche.
    s.ellipse(10, 8, 5.5, 5.2, base, light, dark)
    # Visage dans l'ombre + yeux.
    s.ellipse(10.5, 9.5, 3, 2.6, '#1a1525')
    s.set(9, 9, '#ffb85c')
    s.set(12, 9, '#ffb85c')
    # Pointe de capuche.
    s.set(7, 3, base)
    s.set(6, 2, base)
    # Bâton.
    s.line(18, 6, 18, 22, '#8f563b')
    s.line(19, 7, 19, 22, '#5d3a26')
    # Orbe.
    s.ellipse(18.5, 4, 2.6, 2.6, '#ff7a45', '#ffd95e', '#d8443a')
    # Main sur le bâton.
    s.rect(16, 14, 17, 15, '#eec39a')
    s.outline()
    s.save('enemy_ranged')


# --------------------------------------------------------------------------
# BOSS
# --------------------------------------------------------------------------
def boss_gardien():
    """Gardien des ruines : statue de pierre cornue aux runes rouges (40×40)."""
    s = Sprite(40, 40)
    base, light, dark = '#7d7a8c', '#a9a6b8', '#4f4c5e'
    rune = '#ff5f5f'
    # Jambes / socle.
    s.rect(11, 32, 17, 37, dark)
    s.rect(22, 32, 28, 37, dark)
    s.rect(11, 32, 16, 36, base)
    s.rect(22, 32, 27, 36, base)
    # Corps massif.
    s.rect(8, 15, 31, 33, base)
    s.rect(8, 15, 12, 33, light)
    s.rect(27, 15, 31, 33, dark)
    s.rect(8, 31, 31, 33, dark)
    # Épaules.
    s.ellipse(7, 17, 5, 4.5, base, light, dark)
    s.ellipse(33, 17, 5, 4.5, base, light, dark)
    # Bras / poings.
    s.rect(3, 20, 7, 29, base)
    s.rect(3, 20, 4, 29, light)
    s.rect(33, 20, 37, 29, dark)
    s.ellipse(5, 31, 3.5, 3, base, light, dark)
    s.ellipse(35, 31, 3.5, 3, base, light, dark)
    # Tête casquée + cornes.
    s.rect(13, 5, 26, 15, base)
    s.rect(13, 5, 15, 15, light)
    s.rect(24, 5, 26, 15, dark)
    for i in range(5):
        s.set(12 - i, 6 - i, '#d8d2c0')
        s.set(12 - i, 7 - i, '#a89f86')
        s.set(27 + i, 6 - i, '#d8d2c0')
        s.set(27 + i, 7 - i, '#a89f86')
    # Fente des yeux (runes rouges).
    s.rect(15, 9, 24, 10, '#1a1525')
    s.rect(16, 9, 17, 9, rune)
    s.rect(22, 9, 23, 9, rune)
    # Rune sur le torse.
    for x, y in ((19, 19), (20, 19), (19, 20), (18, 21), (21, 21), (19, 22), (20, 22), (19, 23), (20, 24), (19, 25), (20, 25)):
        s.set(x, y, rune)
    # Fissures.
    for x, y in ((10, 24), (11, 25), (11, 26), (28, 18), (29, 19), (25, 28), (26, 29)):
        s.set(x, y, '#3a3848')
    s.outline()
    s.save('boss_gardien')


def boss_sentinelle():
    """Sentinelle : œil-sphère violet flottant entouré de cristaux (40×40)."""
    s = Sprite(40, 40)
    # Cristaux autour (haut, bas, gauche, droite).
    cr, crl, crd = '#c9b5ff', '#f6f0ff', '#7b65b0'
    for (cx, cy, dx, dy) in ((20, 2, 0, 1), (20, 37, 0, -1), (2, 20, 1, 0), (37, 20, -1, 0)):
        for i in range(4):
            w = 3 - i if i < 3 else 0
            for k in range(-w, w + 1):
                x = cx + dx * i + (k if dy else 0)
                y = cy + dy * i + (k if dx else 0)
                s.set(x, y, crl if k < 0 else (crd if k > 0 else cr))
    # Sphère.
    s.ellipse(20, 20, 14, 14, '#8e44ad', '#b26bd1', '#5b2a73')
    # Anneau doré.
    for x in range(7, 33):
        s.set(x, 26, '#daa837')
        s.set(x, 27, '#8f6a1e')
    # Œil.
    s.ellipse(20, 18, 7, 5.2, '#f6f0ff', None, '#cbdbfc')
    s.ellipse(20, 18, 3.2, 3.6, '#e04848', '#ff8a8a', '#a02c3c')
    s.rect(19, 17, 20, 19, '#1a1525')
    s.set(18, 16, '#ffffff')
    # Reflet sur la sphère.
    s.set(12, 11, '#e9c8f5')
    s.set(13, 10, '#e9c8f5')
    s.outline()
    s.save('boss_sentinelle')


def boss_roi():
    """Roi déchu : roi squelette en cape, couronne de travers, sceptre (48×48)."""
    s = Sprite(48, 48)
    cape, capel, caped = '#3a2a5e', '#5c3c91', '#221a3a'
    # Cape (trapèze large).
    for i, y in enumerate(range(16, 45)):
        w = 9 + i // 2
        for x in range(24 - w, 24 + w):
            n = (x - (24 - w)) / (2 * w)
            s.set(x, y, capel if n < 0.22 else (caped if n > 0.72 else cape))
    # Bordure dorée de la cape.
    for x in range(10, 38):
        s.set(x, 44, '#daa837')
    # Col / épaulettes dorées.
    s.ellipse(14, 18, 5, 3.5, '#ffcf3f', '#fff0a8', '#daa837')
    s.ellipse(34, 18, 5, 3.5, '#ffcf3f', '#fff0a8', '#daa837')
    # Crâne.
    s.ellipse(24, 12, 7.5, 7.5, '#e8e2d0', '#ffffff', '#b8b09a')
    s.rect(20, 18, 28, 21, '#d8d2c0')
    for x in (21, 23, 25, 27):
        s.set(x, 21, '#1a1525')
    # Orbites et yeux orange.
    s.rect(19, 11, 22, 14, '#1a1525')
    s.rect(26, 11, 29, 14, '#1a1525')
    s.rect(20, 12, 21, 13, '#ff7a45')
    s.rect(27, 12, 28, 13, '#ff7a45')
    s.set(20, 12, '#ffd95e')
    s.set(27, 12, '#ffd95e')
    s.set(24, 16, '#8a826c')
    # Couronne de travers.
    for i in range(12):
        x = 17 + i
        y = 4 - i // 6
        s.set(x, y, '#ffcf3f')
        s.set(x, y + 1, '#daa837')
    for x, y in ((17, 2), (21, 1), (25, 0), (28, 0)):
        s.set(x, y, '#ffcf3f')
        s.set(x, y + 1, '#ffcf3f')
    s.set(23, 3, '#e04848')
    # Sceptre (à droite).
    s.line(40, 12, 40, 44, '#8f6a1e')
    s.line(41, 13, 41, 44, '#5d4210')
    s.ellipse(40.5, 9, 3.4, 3.4, '#d35400', '#ff8a3d', '#8a3000')
    s.set(39, 8, '#ffd95e')
    # Main osseuse.
    s.rect(37, 26, 39, 28, '#e8e2d0')
    s.outline()
    s.save('boss_roi')


if __name__ == '__main__':
    icon_sword()
    icon_forcefield()
    icon_haste()
    icon_reach()
    icon_orbit()
    icon_chain()
    enemy_tank()
    enemy_ranged()
    boss_gardien()
    boss_sentinelle()
    boss_roi()
