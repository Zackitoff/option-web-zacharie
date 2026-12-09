"""Niveau 3 « Le Sanctuaire du Trône » : décor PROVISOIRE, dessiné pixel par pixel.

Inspiration : les sanctuaires anciens (pierre de grès beige et brune, lignes cyan
lumineuses et géométriques, salle épurée). Seul le trône est envahi de
ronces : c'est là que le roi s'est installé.

Palette des vrais sprites du jeu (DB32), contour #1a1525. Écrits dans
assets/sprites/provisoires/ :
  n3_floor_0..3   dalles de pierre (32×32)       n3_wall       mur sombre (32×32)
  n3_wall_face    façade du mur du haut (32×32)   n3_pillar     colonne (20×48)
  n3_throne       trône de pierre et ronces (36×44)
  n3_brazier      borne lumineuse cyan (14×22)                 n3_door       porte : cadre (48×40)
  n3_door_panel   porte : battant qui s'enfonce dans le sol (28×30)
  n3_altar        autel des offrandes (34×30)
  n3_throne_vivant  le trône de ronces fleuries de la princesse (36×44) — fin du jeu
  n3_roi          le Roi, père de la princesse (48×48) — boss, pieds en y = 46
  n3_joyau        joyau de la couronne (16×16) — phase 1 du boss
Les runes de la porte s'allument en jeu (dessinées par le code, pas ici).
Usage : python tools/gen_niveau3.py   (ajoute PREVIEW=1 pour un aperçu ×6)
"""
import os
import random

from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sprites', 'provisoires')

K = '#1a1525'          # contour
STONE = ['#4a3826', '#7a6040', '#9c7f56', '#b99a6c', '#d6bd8e']  # grès beige-brun, du plus sombre au plus clair
MOSS = ['#2f4a1f', '#4b692f', '#6abe30']
GOLD = ['#8f563b', '#d9a066', '#fbf236']
RED = ['#ac3232', '#d95763']
RUNE = '#3d6a72'       # ligne gravée, éteinte
GLOW = ['#2e7fa0', '#5fcde4', '#cbf6ff']  # lignes allumées


def rgb(h):
    h = h.lstrip('#')
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4)) + (255,)


class Px:
    def __init__(self, w, h):
        self.img = Image.new('RGBA', (w, h), (0, 0, 0, 0))
        self.w, self.h = w, h

    def set(self, x, y, c):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.img.putpixel((x, y), rgb(c))

    def rect(self, x, y, w, h, c):
        for j in range(h):
            for i in range(w):
                self.set(x + i, y + j, c)

    def get(self, x, y):
        return self.img.getpixel((x, y))[3] if 0 <= x < self.w and 0 <= y < self.h else 0

    def outline(self):
        """Contour d'un pixel autour de tout ce qui est opaque."""
        pts = []
        for y in range(self.h):
            for x in range(self.w):
                if self.get(x, y) == 0 and any(self.get(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1))):
                    pts.append((x, y))
        for x, y in pts:
            self.set(x, y, K)


def floor(seed):
    """Dalles 16×16 décalées, joints sombres, arête claire en haut à gauche, mousse."""
    r = random.Random(seed)
    p = Px(32, 32)
    p.rect(0, 0, 32, 32, STONE[0])
    slabs = [(0, 0, 16, 16), (16, 0, 16, 16), (0, 16, 10, 16), (10, 16, 22, 16)] if seed % 2 else \
            [(0, 0, 20, 16), (20, 0, 12, 16), (0, 16, 16, 16), (16, 16, 16, 16)]
    for (x, y, w, h) in slabs:
        base = STONE[1] if r.random() < 0.5 else STONE[2]
        p.rect(x + 1, y + 1, w - 1, h - 1, base)
        p.rect(x + 1, y + 1, w - 1, 1, STONE[3])          # arête éclairée
        p.rect(x + 1, y + 1, 1, h - 1, STONE[3])
        for _ in range(3):                                # grain
            p.set(x + 2 + r.randrange(w - 3), y + 2 + r.randrange(h - 3), STONE[0 if r.random() < 0.5 else 3])
        if r.random() < 0.15:                             # fissure
            cx, cy = x + 3 + r.randrange(w - 6), y + 3 + r.randrange(h - 6)
            for _ in range(4):
                p.set(cx, cy, STONE[0])
                cx += r.choice((-1, 0, 1))
                cy += 1
    if seed == 3:                                         # rainure géométrique gravée
        for i in range(4, 28):
            p.set(i, 8, RUNE)
        p.set(4, 9, RUNE); p.set(27, 9, RUNE); p.set(4, 7, RUNE); p.set(27, 7, RUNE)
    return p


def wall():
    p = Px(32, 32)
    p.rect(0, 0, 32, 32, '#2e2218')
    for row in range(4):
        off = 8 if row % 2 else 0
        for col in range(-1, 3):
            x = col * 16 + off
            p.rect(x + 1, row * 8 + 1, 15, 7, '#4a3826')
            p.rect(x + 1, row * 8 + 1, 15, 1, '#5e4a33')
    return p


def wall_face():
    """Façade du mur du haut : grosses pierres éclairées par le bas, frise de runes."""
    p = Px(32, 32)
    p.rect(0, 0, 32, 32, STONE[0])
    for row in range(3):
        off = 8 if row % 2 else 0
        for col in range(-1, 3):
            x = col * 16 + off
            y = row * 9 + 1
            p.rect(x + 1, y, 15, 8, STONE[1] if row < 2 else STONE[2])
            p.rect(x + 1, y + 7, 15, 1, STONE[3] if row == 2 else STONE[2])
    p.rect(0, 28, 32, 1, STONE[4])                        # rebord
    p.rect(0, 29, 32, 3, STONE[0])
    # Frise de lignes lumineuses (motif en créneaux).
    for x in range(32):
        y = 21 if (x // 8) % 2 else 24
        p.set(x, y, GLOW[0])
        if x % 8 == 0:
            for yy in range(21, 25):
                p.set(x, yy, GLOW[0])
    p.set(4, 24, GLOW[1]); p.set(12, 21, GLOW[1]); p.set(20, 24, GLOW[1]); p.set(28, 21, GLOW[1])
    return p


def pillar():
    p = Px(20, 48)
    # Socle, fût, chapiteau.
    p.rect(1, 40, 18, 7, STONE[2]); p.rect(1, 40, 18, 1, STONE[4]); p.rect(1, 46, 18, 1, STONE[0])
    p.rect(4, 8, 12, 32, STONE[2])
    p.rect(4, 8, 2, 32, STONE[3]); p.rect(14, 8, 2, 32, STONE[1])
    for y in range(10, 40, 6):                            # joints
        p.rect(5, y, 10, 1, STONE[1])
    p.rect(1, 2, 18, 6, STONE[2]); p.rect(1, 2, 18, 1, STONE[4]); p.rect(1, 7, 18, 1, STONE[0])
    # Ligne lumineuse qui court le long du fût, et un losange au milieu.
    for y in range(9, 40):
        p.set(9, y, GLOW[0] if y % 7 else GLOW[1])
    for (x, y) in ((9, 20), (8, 21), (10, 21), (7, 22), (11, 22), (8, 23), (10, 23), (9, 24)):
        p.set(x, y, GLOW[1])
    p.set(9, 22, GLOW[2])
    p.rect(2, 43, 16, 1, GLOW[0])
    p.outline()
    return p


def throne():
    p = Px(36, 44)
    # Dossier haut en ogive.
    p.rect(8, 4, 20, 26, STONE[2])
    for i in range(5):
        p.rect(8 + i, 4 - (i // 2) + 0, 20 - i * 2, 1, STONE[2])
    p.rect(9, 1, 18, 3, STONE[2])
    p.rect(12, 0, 12, 1, STONE[3])
    p.rect(10, 5, 16, 22, STONE[1])                       # creux du dossier
    p.rect(10, 5, 16, 1, STONE[0])
    # Accoudoirs.
    p.rect(3, 22, 7, 10, STONE[3]); p.rect(26, 22, 7, 10, STONE[3])
    p.rect(3, 22, 7, 1, STONE[4]); p.rect(26, 22, 7, 1, STONE[4])
    # Assise et marches.
    p.rect(9, 27, 18, 6, STONE[3]); p.rect(9, 27, 18, 1, STONE[4])
    p.rect(2, 33, 32, 5, STONE[2]); p.rect(2, 33, 32, 1, STONE[4])
    p.rect(0, 38, 36, 5, STONE[1]); p.rect(0, 38, 36, 1, STONE[3])
    # Couronne gravée en or au sommet du dossier.
    for x in (14, 18, 22):
        p.set(x, 7, GOLD[2]); p.set(x, 8, GOLD[1])
    p.rect(14, 9, 9, 2, GOLD[1]); p.rect(14, 10, 9, 1, GOLD[0])
    # Ronces qui envahissent le trône, avec des roses.
    r = random.Random(3)
    for side in (0, 1):
        x = 4 if side == 0 else 31
        for y in range(40, 8, -2):
            x += r.choice((-1, 0, 1)) if 2 < x < 33 else 0
            x = max(1, min(34, x))
            p.set(x, y, MOSS[1]); p.set(x, y - 1, MOSS[0])
            if r.random() < 0.3:
                p.set(x + (1 if side == 0 else -1), y, '#d95763')
    for (x, y) in ((6, 24), (29, 20), (12, 35), (24, 36)):
        p.rect(x, y, 2, 2, RED[0]); p.set(x, y, RED[1])
    p.outline()
    return p


def brazier():
    """Borne : socle de pierre et orbe cyan lumineux."""
    p = Px(14, 22)
    p.rect(3, 9, 8, 11, STONE[2]); p.rect(3, 9, 8, 1, STONE[4]); p.rect(9, 10, 2, 10, STONE[1])
    p.rect(1, 19, 12, 2, STONE[3]); p.rect(1, 19, 12, 1, STONE[4])
    p.rect(6, 11, 2, 7, GLOW[0]); p.set(6, 14, GLOW[1]); p.set(7, 14, GLOW[1])
    # Orbe.
    for (x, y) in ((6, 1), (7, 1), (5, 2), (8, 2), (4, 3), (9, 3), (4, 4), (9, 4), (4, 5), (9, 5), (5, 6), (8, 6), (6, 7), (7, 7)):
        p.set(x, y, GLOW[1])
    p.rect(5, 3, 4, 3, GLOW[1]); p.rect(6, 2, 2, 5, GLOW[1])
    p.set(6, 3, GLOW[2]); p.set(6, 4, '#ffffff'); p.set(7, 3, GLOW[2])
    p.rect(5, 8, 4, 1, STONE[3])
    p.outline()
    return p


def door():
    """Cadre en arche (le battant est un sprite à part)."""
    p = Px(48, 40)
    p.rect(2, 6, 44, 34, STONE[2])
    for i in range(6):
        p.rect(2 + i * 2, 6 - i, 44 - i * 4, 1, STONE[2])
    p.rect(2, 6, 44, 1, STONE[4])
    # Ouverture (noire) : là où le battant se trouve.
    p.rect(10, 10, 28, 30, '#0d0a14')
    p.rect(9, 9, 30, 1, STONE[0])
    # Gros blocs du cadre.
    for y in range(12, 40, 7):
        p.rect(3, y, 6, 1, STONE[1]); p.rect(39, y, 6, 1, STONE[1])
    # Clé de voûte avec une rune.
    p.rect(20, 1, 8, 7, STONE[3]); p.rect(20, 1, 8, 1, STONE[4])
    for (x, y) in ((23, 3), (24, 3), (22, 4), (25, 4), (23, 5), (24, 5)):
        p.set(x, y, GLOW[1])
    for y in range(10, 39):                               # lignes lumineuses du cadre
        p.set(6, y, GLOW[0]); p.set(41, y, GLOW[0])
    p.outline()
    return p


def door_panel():
    p = Px(28, 30)
    p.rect(0, 0, 28, 30, STONE[1])
    p.rect(0, 0, 28, 1, STONE[3])
    p.rect(13, 0, 2, 30, STONE[0])                        # jointure des deux battants
    for y in (9, 19):
        p.rect(0, y, 28, 1, STONE[0])
    for x in range(2, 26):                                # motif géométrique gravé
        if x not in (13, 14):
            p.set(x, 27, RUNE)
    # 5 emplacements de runes gravées (s'allument en jeu).
    for (cx, cy) in ((6, 5), (21, 5), (6, 14), (21, 14), (14, 24)):
        for (dx, dy) in ((0, -2), (-1, -1), (1, -1), (-1, 0), (1, 0), (0, 1), (0, 2)):
            p.set(cx + dx, cy + dy, RUNE)
    return p


def altar():
    """Autel : table de pierre à deux pieds, dalle gravée de lignes cyan, orbe flottant."""
    p = Px(34, 30)
    # Marche au sol.
    p.rect(1, 25, 32, 4, STONE[1]); p.rect(1, 25, 32, 1, STONE[3])
    # Pieds.
    p.rect(5, 16, 7, 9, STONE[2]); p.rect(22, 16, 7, 9, STONE[2])
    p.rect(5, 16, 2, 9, STONE[3]); p.rect(22, 16, 2, 9, STONE[3])
    p.rect(12, 18, 10, 7, STONE[0])                       # ombre sous la table
    # Dalle.
    p.rect(2, 11, 30, 6, STONE[3]); p.rect(2, 11, 30, 1, STONE[4]); p.rect(2, 16, 30, 1, STONE[1])
    for x in range(4, 30):                                # ligne lumineuse
        p.set(x, 14, GLOW[0] if x % 5 else GLOW[1])
    for (x, y) in ((8, 20), (25, 20)):                    # losanges sur les pieds
        p.set(x, y, GLOW[1]); p.set(x - 1, y + 1, GLOW[0]); p.set(x + 1, y + 1, GLOW[0]); p.set(x, y + 2, GLOW[1])
    # Orbe d'offrande qui flotte au-dessus.
    for (x, y) in ((16, 1), (17, 1), (15, 2), (18, 2), (15, 3), (18, 3), (16, 4), (17, 4)):
        p.set(x, y, GLOW[1])
    p.rect(16, 2, 2, 2, GLOW[2]); p.set(16, 2, '#ffffff')
    p.set(16, 7, GLOW[0]); p.set(17, 8, GLOW[0])          # étincelles
    p.outline()
    return p


def king():
    """Le Roi : vieil homme fatigué, barbe grise, couronne, cape pourpre et hermine, sceptre."""
    p = Px(48, 48)
    SK, SKd = '#eec39a', '#d9a066'
    GR, GRl, GRd = '#9badb7', '#cbdbfc', '#696a6a'
    RB, RBd, RBl = '#ac3232', '#663931', '#d95763'
    # Cape : trapèze qui s'élargit vers le bas.
    for y in range(22, 47):
        half = 9 + (y - 22) * 6 // 24
        p.rect(22 - half, y, half * 2 + 1, 1, RB)
        p.rect(22 + half - 3, y, 3, 1, RBd)               # côté dans l'ombre
        p.set(22 - half + 1, y, RBl)                      # reflet
    p.rect(21, 28, 3, 18, '#d9a066')                      # bande dorée centrale
    p.rect(21, 28, 1, 18, '#fbf236')
    p.rect(10, 45, 25, 1, '#d9a066')                      # ourlet doré
    # Col d'hermine.
    p.rect(12, 20, 21, 5, '#ffffff'); p.rect(12, 24, 21, 1, GRl)
    for (x, y) in ((14, 21), (18, 23), (22, 21), (26, 23), (30, 21)):
        p.set(x, y, '#1a1525')
    # Tête.
    p.rect(17, 9, 11, 11, SK); p.rect(26, 9, 2, 11, SKd)
    # Cheveux gris sur les côtés.
    p.rect(15, 9, 2, 9, GR); p.rect(28, 9, 2, 9, GRd)
    # Yeux fatigués (cernes) et sourcils.
    p.rect(19, 12, 2, 1, GRd); p.rect(24, 12, 2, 1, GRd)
    p.set(19, 13, '#1a1525'); p.set(24, 13, '#1a1525')
    p.rect(19, 14, 2, 1, SKd); p.rect(24, 14, 2, 1, SKd)
    p.set(22, 15, SKd)                                    # nez
    # Longue barbe grise en pointe.
    for y in range(16, 30):
        half = max(1, 6 - max(0, y - 21) * 6 // 8)
        p.rect(22 - half, y, half * 2 + 1, 1, GR)
        p.set(22 + half, y, GRd)
        if y % 3 == 0:
            p.set(22 - half + 1, y, GRl)
    p.rect(20, 17, 5, 1, '#8f563b')                       # bouche
    # Couronne.
    p.rect(16, 5, 13, 4, '#d9a066'); p.rect(16, 5, 13, 1, '#fbf236')
    for x in (16, 22, 28):
        p.set(x, 4, '#fbf236'); p.set(x, 3, '#fbf236'); p.set(x, 2, '#d9a066')
    p.set(19, 4, '#fbf236'); p.set(25, 4, '#fbf236')
    p.rect(21, 6, 3, 2, RB); p.set(22, 6, RBl)            # rubis
    # Main gauche posée sur la cape.
    p.rect(13, 30, 4, 3, SK)
    # Sceptre (main droite) : bâton d'or, orbe pourpre du pacte.
    p.rect(35, 11, 2, 34, '#d9a066'); p.rect(35, 11, 1, 34, '#fbf236')
    p.rect(32, 26, 5, 3, SK)                              # main
    for (x, y) in ((35, 5), (36, 5), (34, 6), (37, 6), (34, 7), (37, 7), (34, 8), (37, 8), (35, 9), (36, 9)):
        p.set(x, y, '#45283c')
    p.rect(35, 6, 2, 3, '#76428a'); p.set(35, 6, '#d77bba')
    p.rect(33, 10, 6, 1, '#d9a066')
    p.outline()
    return p


def jewel():
    """Joyau de la couronne : gros rubis taillé dans une monture d'or."""
    p = Px(16, 16)
    rows = ["....yyyyyy....", "...yRRrrRRy...", "..yRRrWrRRRy..", ".yRRRrrRRRRRy.",
            ".yRRRRRRRRRdy.", "..yRRRRRRRdy..", "...yRRRRRdy...", "....yRRRdy....",
            ".....yRdy.....", "......yy......"]
    col = {'y': '#d9a066', 'R': '#ac3232', 'r': '#d95763', 'W': '#ffffff', 'd': '#663931'}
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in col:
                p.set(x + 1, y + 4, col[ch])
    p.outline()
    return p


def living_throne():
    """Fin du jeu : les ronces ont recouvert le trône, en fleurs, avec une couronne de roses."""
    p = throne()
    r = random.Random(11)
    LEAF = ['#2f4a1f', '#4b692f', '#6abe30', '#99e550']
    # Lianes épaisses qui montent le long du dossier et des accoudoirs.
    for x0 in (5, 9, 26, 30):
        x = x0
        for y in range(41, 6, -1):
            if p.get(x, y):
                p.set(x, y, LEAF[1] if y % 3 else LEAF[2])
                if r.random() < 0.25:
                    p.set(x + r.choice((-1, 1)), y, LEAF[3])
            x = max(2, min(33, x + r.choice((-1, 0, 0, 1))))
    # Feuilles et roses un peu partout sur la pierre.
    for _ in range(26):
        x, y = r.randrange(3, 33), r.randrange(4, 40)
        if p.get(x, y) and p.img.getpixel((x, y))[:3] != (0x1a, 0x15, 0x25):
            p.set(x, y, LEAF[2])
    for (x, y) in ((6, 22), (29, 18), (11, 34), (24, 35), (4, 30), (31, 29), (17, 30), (13, 12), (23, 12)):
        p.rect(x, y, 2, 2, '#d95763'); p.set(x, y, '#ffffff'); p.set(x + 1, y + 1, RED[0])
    # Couronne de roses au sommet (à la place de la couronne d'or).
    p.rect(14, 7, 9, 4, STONE[1])
    for x in (13, 16, 19, 22):
        p.rect(x, 7, 2, 2, '#d95763'); p.set(x, 7, '#ffc2e6')
        p.set(x + 1, 9, LEAF[2])
    # Lueur vert tendre sur l'assise.
    for x in range(10, 26):
        p.set(x, 27, LEAF[3] if x % 3 else '#e8ffa8')
    return p


SPRITES = {
    'n3_floor_0': lambda: floor(0), 'n3_floor_1': lambda: floor(1),
    'n3_floor_2': lambda: floor(2), 'n3_floor_3': lambda: floor(3),
    'n3_wall': wall, 'n3_wall_face': wall_face, 'n3_pillar': pillar,
    'n3_throne': throne, 'n3_brazier': brazier, 'n3_door': door, 'n3_door_panel': door_panel,
    'n3_altar': altar, 'n3_roi': king, 'n3_throne_vivant': living_throne, 'n3_joyau': jewel,
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, fn in SPRITES.items():
        img = fn().img
        path = os.path.join(OUT, name + '.png')
        img.save(path)
        if os.environ.get('PREVIEW'):
            img.resize((img.width * 6, img.height * 6), Image.NEAREST).save(path.replace('.png', '_apercu.png'))
        print('écrit', os.path.normpath(path))
