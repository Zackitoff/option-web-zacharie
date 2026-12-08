"""Niveau 2 « Les Bûcherons de fer » : sprites PROVISOIRES et décor vert.

1. Ennemis et boss provisoires (même style que tools/gen_provisoires.py),
   écrits dans assets/sprites/provisoires/ :
     n2_bucheron (32×32)    n2_scie (16×16)        n2_automate (32×32)
     n2_lanceur (24×24)     n2_contremaitre (40×40) n2_abatteuse (40×40)
     n2_baron (48×48)
2. Forêt guérie : les sprites de décor existants recolorés (violet → vert,
   troncs bruns, sol en herbe), sans rien redessiner. Écrits dans
   assets/sprites/decor/vert/ (les originaux ne sont pas touchés).

Usage : python tools/gen_niveau2.py   (ajoute PREVIEW=1 pour un aperçu ×8)
"""
import math
import os

from PIL import Image

from gen_provisoires import Sprite

ROOT = os.path.join(os.path.dirname(__file__), '..')

# Fer, bois, cuir : palette commune des bûcherons.
IRON, IRON_L, IRON_D = '#8a93a0', '#c3cad3', '#525a66'
WOOD, WOOD_D = '#8f563b', '#5d3a26'
PLAID, PLAID_D = '#c0392b', '#7d2219'
EMBER, EMBER_L = '#ff7a45', '#ffd95e'
SKIN = '#eec39a'


def axe_head(s, x, y, flip=1):
    """Fer de hache (6×5) dont le manche arrive en (x, y)."""
    for i in range(5):
        for k in range(3 + (1 if 1 <= i <= 3 else 0)):
            s.set(x + flip * (1 + k), y - 2 + i, IRON_L if k == 3 or (k == 2 and i in (0, 4)) else IRON)
    s.set(x + flip, y - 2, IRON_D)
    s.set(x + flip, y + 2, IRON_D)


# --------------------------------------------------------------------------
# ENNEMIS
# --------------------------------------------------------------------------
def bucheron():
    """Bûcheron de fer : casque à visière, chemise à carreaux, hache (32×32)."""
    s = Sprite(32, 32)
    # Jambes et bottes.
    s.rect(12, 23, 14, 28, '#3d3346')
    s.rect(17, 23, 19, 28, '#2b2433')
    s.rect(11, 28, 14, 29, WOOD_D)
    s.rect(17, 28, 20, 29, WOOD_D)
    # Torse : chemise à carreaux.
    for y in range(14, 24):
        for x in range(10, 22):
            c = PLAID if ((x // 2) + (y // 2)) % 2 else PLAID_D
            if x >= 19:
                c = PLAID_D
            s.set(x, y, c)
    s.rect(10, 21, 21, 22, WOOD)  # ceinture
    s.set(15, 21, EMBER_L)
    # Épaulières de fer.
    s.ellipse(10, 15, 3, 2.4, IRON, IRON_L, IRON_D)
    s.ellipse(21, 15, 3, 2.4, IRON, IRON_L, IRON_D)
    # Casque de fer et visière lumineuse.
    s.ellipse(16, 9, 6, 5.5, IRON, IRON_L, IRON_D)
    s.rect(11, 9, 21, 10, '#1a1525')
    s.rect(13, 9, 14, 9, EMBER)
    s.rect(18, 9, 19, 9, EMBER)
    for x in range(14, 19):
        s.set(x, 3, IRON_D)  # crête
    # Barbe rousse sous la visière.
    s.rect(13, 12, 19, 13, '#b5653a')
    # Bras droit et hache levée.
    s.rect(22, 16, 24, 19, PLAID_D)
    s.rect(23, 19, 24, 20, SKIN)
    s.line(25, 22, 25, 7, WOOD)
    s.line(26, 21, 26, 8, WOOD_D)
    axe_head(s, 26, 8)
    s.outline()
    s.save('n2_bucheron')


def scie():
    """Scie volante : lame circulaire dentée avec un œil rouge (16×16)."""
    s = Sprite(16, 16)
    cx = cy = 7.5

    def teeth(a, d):
        k = int((a + math.pi) / (math.pi / 6))
        return IRON_L if k % 2 == 0 else IRON_D

    s.ring(cx, cy, 5.6, 7.4, lambda a, d: teeth(a, d) if int((a + math.pi) / (math.pi / 8)) % 2 == 0 else None)
    s.ellipse(cx, cy, 5.8, 5.8, IRON, IRON_L, IRON_D)
    s.ellipse(cx, cy, 2.4, 2.4, '#3d3346')
    s.rect(7, 7, 8, 8, '#e04848')
    s.set(7, 7, '#ff8a8a')
    # Reflet.
    s.set(4, 4, '#ffffff')
    s.set(5, 3, '#ffffff')
    s.outline()
    s.save('n2_scie')


def automate():
    """Automate de fer : golem riveté, chaudière rougeoyante, cheminée (32×32)."""
    s = Sprite(32, 32)
    # Jambes.
    s.rect(9, 24, 13, 29, IRON_D)
    s.rect(19, 24, 23, 29, IRON_D)
    s.rect(9, 24, 11, 28, IRON)
    s.rect(19, 24, 21, 28, IRON)
    # Corps carré.
    s.rect(6, 10, 25, 25, IRON)
    s.rect(6, 10, 9, 25, IRON_L)
    s.rect(22, 10, 25, 25, IRON_D)
    s.rect(6, 24, 25, 25, IRON_D)
    # Foyer.
    s.rect(12, 16, 19, 21, '#1a1525')
    s.rect(13, 18, 18, 21, EMBER)
    s.rect(14, 19, 17, 21, EMBER_L)
    for x in (13, 15, 17):
        s.set(x, 16, IRON_D)
    # Rivets.
    for x, y in ((8, 12), (23, 12), (8, 22), (23, 22)):
        s.set(x, y, '#e8e2d0')
    # Tête et yeux.
    s.rect(11, 4, 20, 10, IRON)
    s.rect(11, 4, 12, 10, IRON_L)
    s.rect(19, 4, 20, 10, IRON_D)
    s.rect(13, 6, 14, 7, EMBER_L)
    s.rect(17, 6, 18, 7, EMBER_L)
    # Cheminée.
    s.rect(22, 3, 24, 9, '#3d3346')
    s.rect(21, 2, 25, 3, IRON_D)
    # Bras-pinces.
    s.ellipse(3.5, 18, 3, 4, IRON, IRON_L, IRON_D)
    s.ellipse(28.5, 18, 3, 4, IRON, IRON_L, IRON_D)
    s.rect(2, 22, 3, 24, IRON_D)
    s.rect(28, 22, 29, 24, IRON_D)
    s.outline()
    s.save('n2_automate')


def lanceur():
    """Lanceur de haches : petit bûcheron à capuche, une hache prête à partir (24×24)."""
    s = Sprite(24, 24)
    # Jambes.
    s.rect(8, 18, 9, 21, '#3d3346')
    s.rect(12, 18, 13, 21, '#2b2433')
    # Torse à carreaux.
    for y in range(11, 19):
        for x in range(6, 16):
            s.set(x, y, PLAID if ((x // 2) + (y // 2)) % 2 else PLAID_D)
    s.rect(6, 17, 15, 17, WOOD)
    # Capuche de cuir et casque.
    s.ellipse(10.5, 7, 5, 4.6, WOOD, '#b07a52', WOOD_D)
    s.rect(7, 7, 14, 8, '#1a1525')
    s.set(9, 7, EMBER)
    s.set(12, 7, EMBER)
    s.rect(8, 2, 13, 3, IRON)
    # Bras levé et hache.
    s.rect(16, 9, 17, 12, PLAID_D)
    s.rect(16, 8, 17, 8, SKIN)
    s.line(17, 8, 17, 2, WOOD)
    axe_head(s, 17, 3)
    # Hache de rechange à la ceinture.
    s.rect(4, 15, 5, 18, IRON)
    s.outline()
    s.save('n2_lanceur')


# --------------------------------------------------------------------------
# BOSS
# --------------------------------------------------------------------------
def contremaitre():
    """Contremaître : colosse barbu en armure de fer, grande hache double (40×40)."""
    s = Sprite(40, 40)
    # Jambes.
    s.rect(13, 30, 18, 37, '#3d3346')
    s.rect(22, 30, 27, 37, '#2b2433')
    s.rect(12, 36, 18, 37, WOOD_D)
    s.rect(22, 36, 28, 37, WOOD_D)
    # Torse : plastron de fer sur chemise.
    for y in range(14, 31):
        for x in range(9, 31):
            s.set(x, y, PLAID if ((x // 2) + (y // 2)) % 2 else PLAID_D)
    s.ellipse(20, 21, 8, 7, IRON, IRON_L, IRON_D)
    s.rect(9, 28, 30, 29, WOOD)
    s.rect(18, 28, 21, 29, EMBER_L)
    # Épaulières.
    s.ellipse(8, 15, 5, 4, IRON, IRON_L, IRON_D)
    s.ellipse(32, 15, 5, 4, IRON, IRON_L, IRON_D)
    # Tête : casque à cornes de fer, grosse barbe.
    s.ellipse(20, 8, 7, 6, IRON, IRON_L, IRON_D)
    s.rect(14, 8, 26, 9, '#1a1525')
    s.rect(16, 8, 17, 8, EMBER)
    s.rect(23, 8, 24, 8, EMBER)
    s.ellipse(20, 13, 6, 3.5, '#b5653a', '#d9895a', '#7a3f24')
    for i in range(4):
        s.set(12 - i, 6 - i, IRON_L)
        s.set(28 + i, 6 - i, IRON_L)
    # Hache double (à droite).
    s.line(35, 36, 35, 6, WOOD)
    s.line(36, 35, 36, 7, WOOD_D)
    for i in range(7):
        w = 3 - abs(i - 3) // 2
        for k in range(1, 3 + w):
            s.set(36 + k, 4 + i, IRON_L if k == 2 + w else IRON)
            s.set(35 - k, 4 + i, IRON_L if k == 2 + w else IRON)
    s.rect(33, 18, 36, 20, SKIN)
    s.outline()
    s.save('n2_contremaitre')


def abatteuse():
    """Abatteuse : machine à chenilles, scie géante à l'avant, cheminée fumante (40×40)."""
    s = Sprite(40, 40)
    # Chenilles.
    s.rect(4, 31, 31, 37, '#2b2433')
    for x in range(5, 31, 3):
        s.rect(x, 32, x + 1, 36, '#4d4458')
    s.ellipse(6, 34, 3, 3, IRON_D)
    s.ellipse(29, 34, 3, 3, IRON_D)
    # Carrosserie.
    s.rect(5, 16, 30, 31, '#c9a227')
    s.rect(5, 16, 8, 31, '#ecc94b')
    s.rect(27, 16, 30, 31, '#8a6d16')
    for x in range(5, 31, 4):  # bandes de danger
        s.line(x, 29, x + 2, 27, '#1a1525')
    # Cabine et hublot.
    s.rect(9, 8, 21, 16, IRON)
    s.rect(9, 8, 11, 16, IRON_L)
    s.rect(12, 10, 18, 14, '#1a1525')
    s.rect(13, 11, 14, 12, EMBER)
    s.rect(16, 11, 17, 12, EMBER)
    # Cheminée.
    s.rect(23, 4, 26, 16, '#3d3346')
    s.rect(22, 3, 27, 4, IRON_D)
    # Scie géante à l'avant (à droite).
    s.ring(32, 22, 6.2, 8, lambda a, d: IRON_L if int((a + math.pi) / (math.pi / 8)) % 2 == 0 else None)
    s.ellipse(32, 22, 6.4, 6.4, IRON, IRON_L, IRON_D)
    s.ellipse(32, 22, 2, 2, '#3d3346')
    s.set(32, 22, '#e04848')
    s.outline()
    s.save('n2_abatteuse')


def baron():
    """Baron de Fer : marcheur à vapeur, le baron en haut-de-forme aux commandes (48×48)."""
    s = Sprite(48, 48)
    # Jambes mécaniques.
    for (x0, x1) in ((13, 17), (30, 34)):
        s.rect(x0, 34, x1, 42, IRON_D)
        s.rect(x0, 34, x0 + 1, 42, IRON)
        s.rect(x0 - 2, 42, x1 + 2, 45, '#3d3346')
    # Chaudière (corps).
    s.ellipse(24, 29, 15, 9, IRON, IRON_L, IRON_D)
    s.rect(15, 28, 33, 31, '#1a1525')
    s.rect(16, 29, 32, 31, EMBER)
    s.rect(19, 30, 29, 31, EMBER_L)
    for x in range(12, 37, 4):
        s.set(x, 24, '#e8e2d0')  # rivets
    # Bras-scies.
    s.rect(5, 24, 9, 27, IRON_D)
    s.rect(39, 24, 43, 27, IRON_D)
    for cx in (5, 43):
        s.ring(cx, 31, 4, 5.4, lambda a, d: IRON_L if int((a + math.pi) / (math.pi / 6)) % 2 == 0 else None)
        s.ellipse(cx, 31, 4.2, 4.2, IRON, IRON_L, IRON_D)
        s.set(cx, 31, '#3d3346')
    # Cabine.
    s.rect(16, 12, 32, 21, '#3d3346')
    s.rect(17, 13, 31, 20, '#5a4e6e')
    # Le baron : visage, monocle, moustache, haut-de-forme.
    s.ellipse(24, 15, 4, 3.6, SKIN, '#f7d8b8', '#c99a72')
    s.rect(21, 17, 27, 17, '#3d3346')  # moustache
    s.set(22, 14, '#1a1525')
    s.ellipse(26, 14, 1.4, 1.4, EMBER_L)
    s.set(26, 14, '#1a1525')
    s.rect(19, 10, 29, 11, '#1a1525')  # bord du chapeau
    s.rect(21, 2, 27, 10, '#2b2433')
    s.rect(21, 8, 27, 8, '#c0392b')
    s.rect(21, 2, 22, 10, '#3d3346')
    # Cheminées sur les épaules.
    s.rect(10, 15, 12, 23, IRON_D)
    s.rect(36, 15, 38, 23, IRON_D)
    s.rect(9, 14, 13, 15, IRON)
    s.rect(35, 14, 39, 15, IRON)
    s.outline()
    s.save('n2_baron')


# --------------------------------------------------------------------------
# FORÊT GUÉRIE : recoloration du décor
# --------------------------------------------------------------------------
GREEN = {
    # Feuillage violet → verts lumineux, tirant sur le jaune dans les lumières.
    '#120e1a': '#14260f', '#1b1331': '#1f3a14', '#221838': '#28481a', '#2b1e4b': '#33591e',
    '#3f2c6d': '#3e6a22', '#58418f': '#568a2a', '#7c61b9': '#7cad34', '#a88ee2': '#b5d84e',
    # Troncs → bruns chauds.
    '#1f1626': '#2e2013', '#35263f': '#4d3620', '#4e3b5a': '#6d4f2e', '#6e5880': '#8f6d40',
    # Sol → herbe claire et ensoleillée (le vert des anciens chemins).
    '#2c2145': '#7aa842', '#352852': '#6a973a', '#433262': '#8dba4e', '#58437c': '#a3cc5e',
    # Pierres → gris moussu.
    '#2a2540': '#3c4632', '#463f64': '#5e6a4c', '#6b6292': '#8a9670', '#9c92c4': '#bcc59a',
}
DECOR = ['floor_0', 'floor_1', 'floor_2', 'floor_3', 'floor_4', 'floor_5', 'tree_pink', 'tree_dark',
         'bush', 'stump', 'grass', 'stones', 'mushrooms', 'flowers_pink', 'flowers_cyan', 'lamp', 'lamp_cyan']


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def forest():
    table = {hexrgb(k): hexrgb(v) for k, v in GREEN.items()}
    src = os.path.join(ROOT, 'assets', 'sprites', 'decor')
    out = os.path.join(src, 'vert')
    os.makedirs(out, exist_ok=True)
    for name in DECOR:
        im = Image.open(os.path.join(src, name + '.png')).convert('RGBA')
        px = im.load()
        for y in range(im.height):
            for x in range(im.width):
                r, g, b, a = px[x, y]
                if a and (r, g, b) in table:
                    px[x, y] = table[(r, g, b)] + (a,)
        im.save(os.path.join(out, name + '.png'))
        print('écrit', os.path.normpath(os.path.join(out, name + '.png')))


if __name__ == '__main__':
    bucheron()
    scie()
    automate()
    lanceur()
    contremaitre()
    abatteuse()
    baron()
    forest()
