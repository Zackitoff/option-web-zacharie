"""Niveau 2 « La Moisissure » : sprites PROVISOIRES et décor vert.

1. Ennemis et boss, dessinés pixel par pixel ci-dessous (une lettre = une
   couleur de PAL, « . » = transparent), avec la palette des vrais sprites du
   jeu. Écrits dans assets/sprites/provisoires/ :
     n2_champignon (32×32)  n2_spore (16×16)   n2_souche (32×32)
     n2_vesse (24×24)       n2_amanite (40×40)  n2_vesse_geante (40×40)
     n2_reine (48×48)
   Le dessin est calé en bas du carré : les pieds sont sur l'avant-dernière
   ligne (feetY = taille − 2 dans data/niveau2.json).
2. Forêt guérie : les sprites de décor existants recolorés (violet → vert,
   troncs bruns, sol en herbe), sans rien redessiner. Écrits dans
   assets/sprites/decor/vert/ (les originaux ne sont pas touchés).

Usage : python tools/gen_niveau2.py   (ajoute PREVIEW=1 pour un aperçu ×8)
"""
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..')
OUT = os.path.join(ROOT, 'assets', 'sprites', 'provisoires')

PAL = {
    'K': '#1a1525',                                   # contour
    'A': '#76428a', 'a': '#45283c', 'Z': '#d77bba',   # chapeaux violets
    'W': '#ffffff', 'w': '#cbdbfc', 'S': '#9badb7',   # blancs laiteux
    'g': '#99e550', 'Y': '#fbf236', 'c': '#5fcde4',   # lueurs
    'R': '#ac3232', 'r': '#d95763', 'X': '#663931',   # amanite
    'L': '#8f563b', 'l': '#663931', 'D': '#45283c',   # bois pourri
    'V': '#4b692f', 'v': '#6abe30',                   # mousse
}

SPRITES = {}

# Champignon marcheur (ennemi de base) — 32×32
SPRITES['n2_champignon'] = (32, [
    ".....KKKKKK.....",
    "...KKAZZAAAKK...",
    "..KAZZWAAAWAAK..",
    ".KAZWWAAAAWWAaK.",
    ".KAAAAAWAAAAAaK.",
    "KAAWAAAAAAAWAaaK",
    "KaAAAAAAAAAAAaaK",
    ".KKaaaaaaaaaaKK.",
    "...KKwwwwwwSKK..",
    "....KwgwwwgSK...",
    "....KwgwwwgSK...",
    "....KwwwwwwSK...",
    "....KwwKKwwSK...",
    "...KKwwwwwwSKK..",
    "..KwKwwwwwwSKSK.",
    "..KwK.KwwwSK.KK.",
    "..KK..KwwwSK....",
    "......KSKKSK....",
    ".....KSK..KSK...",
    ".....KKK..KKK...",
])

# Spore volante (rapide) — 16×16
SPRITES['n2_spore'] = (16, [
    "....KKKK....",
    "..KKZZAAKK..",
    ".KZZWZAAAaK.",
    ".KZWgggAAaK.",
    "KAZgYYggAaaK",
    "KAAgYgggAaaK",
    "KAAAgggAAaaK",
    ".KAAAAAAaaK.",
    ".KaAAAAaaaK.",
    "..KKaaaaKK..",
    "....KKKK....",
])

# Souche moisie (costaud) — 32×32
SPRITES['n2_souche'] = (32, [
    "....KKKKKKKKKKKK....",
    "...KlLLLlLLLLlLLK...",
    "..KlLDDDDDDDDDlLLK..",
    "..KLLDlllllllDLLLK..",
    "..KLLLDDDDDDDLLlLK..",
    ".KKLLLLLLLLLLLLlLKK.",
    "KZAKLLgKLLLgKLLlKAZK",
    "KAaKLLLLLLLLLLLlKAaK",
    ".KKKLLKKKKKKLLLlKKK.",
    "...KLLKaaaaKLLLlK...",
    "..KZAKLLLLLLLLlKAK..",
    "..KAaKLLLLLLLLlKaK..",
    "...KKLLLLVLLLLlKK...",
    "...KLLLVVvVLLLLlK...",
    "..KLLLLLLLLLLLLLlK..",
    ".KlLLKLLLKKLLLKLLlK.",
    ".KllK.KlK..KlK.KllK.",
    ".KKK..KKK..KKK..KKK.",
])

# Vesse cracheuse (à distance) — 24×24
SPRITES['n2_vesse'] = (24, [
    ".......KKKK.......",
    "......KwKKwK......",
    ".....KwwKKwSK.....",
    "...KKwwwwwwwSKK...",
    "..KwwwAwwwwwwSSK..",
    ".KwwWwwwwwAwwwSSK.",
    ".KwWwwgwwgwwwwSSK.",
    "KwwwwwwwwwwwwAwSSK",
    "KwwAwwwKKwwwwwwSSK",
    "KwwwwwwwwwwAwwwSSK",
    ".KwwwwAwwwwwwwSSK.",
    ".KSwwwwwwwwwwSSSK.",
    "..KSSwwwwwwSSSSK..",
    "...KKSSSSSSSSKK...",
    "....KVVvVVvVVK....",
    "....KKKKKKKKKK....",
])

# Boss 1 : l'Amanite — 40×40
SPRITES['n2_amanite'] = (40, [
    "...........KKKKKKKK...........",
    "........KKKrrRRRRRRRKKK........",
    "......KKrrWWrRRRRRWWRRRKK......",
    ".....KrrRWWWWRRRRRWWWRRRRK.....",
    "....KrRRRWWRRRRWWRRRRRRWWRK....",
    "...KrRRRRRRRRRWWWWRRRRWWWWRK...",
    "..KrWWRRRRRRRRWWWRRRRRRWWRRRK..",
    "..KRWWWRRRRWWRRRRRRWWRRRRRRXK..",
    ".KRRWWRRRRWWWWRRRRWWWWRRRRRXXK.",
    ".KRRRRRRRRRWWRRRRRRWWRRRRRXXXK.",
    ".KXRRRRRRRRRRRRRRRRRRRRRRXXXXK.",
    "..KKXXXXXXXXXXXXXXXXXXXXXXXKK..",
    "....KKKKKwwwwwwwwwwwwSKKKKK....",
    ".........KwwwwwwwwwwwSK........",
    ".........KwwKKwwwwKKwSK........",
    ".........KwwwgKwwKgwwSK........",
    ".........KwwwwwwwwwwwSK........",
    ".........KwwwKKKKKKwwSK........",
    "........KKwwwKaaaaKwwSKK.......",
    ".......KWWWWWWWWWWWWWWWSK......",
    "......KWWWWwWWWwWWWwWWWSSK.....",
    ".......KKKwwwwwwwwwwwSKKK......",
    "......KSK.KwwwwwwwwwwSK.KSK....",
    ".....KSK..KwwwwwwwwwwSK..KSK...",
    ".....KK...KwwwwwwwwwwSK...KK...",
    "..........KwwwwwwwwwwSK........",
    ".........KlwwwwwwwwwwSlK.......",
    "........KlLLwwwwwwwwSLLlK......",
    ".......KlLLKKLLLLLLKKLLLlK.....",
    "......KlLK..KlLLLlK..KLLlK.....",
    "......KKK....KKKKK....KKKK.....",
])

# Boss 2 : la Vesse géante — 40×40
SPRITES['n2_vesse_geante'] = (40, [
    "..........A......A............",
    "............KKKKKK............",
    "..........KKwKKKKwKK..........",
    "........KKwwwKKKKwwSKK........",
    "......KKwwwwwwwwwwwwSSKK......",
    ".....KwwWWwwwwAwwwwwwSSSK.....",
    "....KwwWWwwwwwwwwwwAwwwSSK....",
    "...KwwWwwwAwwwwwwwwwwwwwSSK...",
    "..KwwWwwwwwwwwwwwwwwwAwwwSSK..",
    "..KwwwwwwwKKwwwwwwKKwwwwwSSK..",
    ".KwwwwwwwKggKwwwwKggKwwwwSSSK.",
    ".KwwAwwwwwKKwwwwwwKKwwwwwwSSK.",
    ".KwwwwwwwwwwwwwwwwwwwwAwwwSSK.",
    "KwwwwwwwwwwKKKKKKKKwwwwwwwwSSK",
    "KwwwwwwwwwKaaaaaaaaKwwwwwwSSSK",
    "KwwwwAwwwwKaaggggaaKwwwwwwwSSK",
    "KwwwwwwwwwwKKKKKKKKwwwwAwwSSSK",
    "KSwwwwwwwwwwwwwwwwwwwwwwwwSSSK",
    ".KSwwwwwwAwwwwwwwwwwwwwwwSSSK.",
    ".KSSwwwwwwwwwwwwwAwwwwwwSSSSK.",
    "..KSSSwwwwwwwwwwwwwwwwSSSSSK..",
    "...KSSSSSwwwwwwwwwwwSSSSSSK...",
    "....KKSSSSSSSSSSSSSSSSSSKK....",
    "...KVVKKKKKKKKKKKKKKKKKKVVK...",
    "..KVvVVVvVVVVvVVVVvVVVvVVVVK..",
    "..KKKKKKKKKKKKKKKKKKKKKKKKKK..",
])

# Boss final : la Reine Mycélium — 48×48
SPRITES['n2_reine'] = (48, [
    "..............KKKKKK..............",
    "...........KKKAAZZAAKKK...........",
    ".........KKAAZZcAAAAAAAKK.........",
    ".......KKAAZZAAAAAAcAAAAAKK.......",
    ".....KKAAAZAAcAAAAAAAAAAAAaKK.....",
    "....KAAAAAAAAAAAAAAAcAAAAAAaaK....",
    "...KAAcAAAAAAAAAAAAAAAAAAcAAaaK...",
    "..KAAAAAAAAAcAAAAAAAAAAAAAAAaaaK..",
    ".KaAAAAAAAAAAAAAAAAAAAAAAAAAaaaaK.",
    ".KKaaaaaaaaaaaaaaaaaaaaaaaaaaaKKK.",
    "...KKKKKKKKwwwwwwwwwwwKKKKKKKKK...",
    "..w.K.w.K.KwwwwwwwwwwSK.K.w.K.w...",
    "..w...w...KwwKwwwwKwwSK...w...w...",
    "..w.......KwwcKwwKcwwSK.......w...",
    "..........KwwwwwwwwwwSK...........",
    "..........KwwwwZZwwwwSK...........",
    "...........KwwwwwwwwSK............",
    "........KKKKAwwwwwwSAKKKK.........",
    ".......KAAAAAAAwwwwAAAAAAAK.......",
    "......KAAZAAAAAAAAAAAAAAAAaK......",
    ".....KwKAAAAAAAccAAAAAAAAaKwK.....",
    ".....KwKAAAAAAAAAAAAAAAAAaKwK.....",
    "......KKAAAAAAAAAAAAAAAAAaKK......",
    ".......KAAAAAAAAAAAAAAAAAaK.......",
    "......KAAAAAAAAAAAAAAAAAAAaK......",
    "......KAwAAAAAAwAAAAAAAwAAaK......",
    ".....KAAwAAAAAAwAAAAAAAwAAaaK.....",
    ".....KAAwAAAwAAwAAAwAAAwAAaaK.....",
    "....KAAAwAAAwAAAAAAwAAAwAAAaaK....",
    "....KAAAAAAAwAAAAAAwAAAAAAAaaK....",
    "...KAAAAAAAAAAAAAAAAAAAAAAAAaaK...",
    "...KwKwKwKwKwKwKwKwKwKwKwKwKwK....",
    "....w...w...w...w...w...w...w.....",
    "..KcK.....................KcK.....",
    ".KcccK...................KcccK....",
    "..KSK.....................KSK.....",
])


def draw(size, rows):
    img = Image.new('RGBA', (size, size), (0, 0, 0, 0))
    width = max(len(r) for r in rows)
    ox = (size - width) // 2
    oy = size - len(rows) - 1
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in PAL:
                c = PAL[ch].lstrip('#')
                img.putpixel((ox + x, oy + y), tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,))
    return img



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



def sprites():
    for name, (size, rows) in SPRITES.items():
        img = draw(size, rows)
        path = os.path.join(OUT, name + '.png')
        img.save(path)
        if os.environ.get('PREVIEW'):
            img.resize((size * 8, size * 8), Image.NEAREST).save(path.replace('.png', '_apercu.png'))
        print('écrit', os.path.normpath(path))


if __name__ == '__main__':
    sprites()
    forest()
