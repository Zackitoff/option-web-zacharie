"""Icônes PROVISOIRES des armes magiques (16×16), dessinées pixel par pixel.

Une lettre = une couleur de PAL (palette des vrais sprites du jeu), « . » = transparent.
Écrites dans assets/sprites/provisoires/ :
  icon_starfall (Pluie d'étoiles)   icon_runes (Runes sylvestres)
  icon_wisps (Feux follets)         icon_thorns (Armure d'épines)
Usage : python tools/gen_armes.py   (ajoute PREVIEW=1 pour un aperçu ×8)
"""
import os

from PIL import Image

OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'sprites', 'provisoires')

PAL = {
    'K': '#1a1525',
    'Y': '#fbf236', 'y': '#ffe28a', 'o': '#d9a066', 'W': '#ffffff',
    'c': '#5fcde4', 'C': '#cbdbfc', 'b': '#306082', 'B': '#5b6ee1',
    'g': '#99e550', 'G': '#6abe30', 'v': '#4b692f',
    'r': '#d95763', 'R': '#ac3232', 'L': '#8f563b', 'l': '#663931',
    'S': '#9badb7', 's': '#595652', 'p': '#d77bba',
}

ICONS = {
    # Étoile filante : étoile dorée et sa traînée.
    'icon_starfall': [
        "..........K.....",
        ".........KYK....",
        "........KYWYK...",
        "...KKKKKYWWYKKK.",
        "...KyYYYWWWYYYK.",
        "....KyYYYWYYYK..",
        ".....KyYYYYYK...",
        "....KyYYKKYYK...",
        "...KcKyK..KyK...",
        "..KcCKK....KK...",
        ".KcCK...........",
        "KcCK............",
        "KCK.............",
        ".K..............",
        "................",
        "................",
    ],
    # Cercle de runes vertes lumineuses.
    'icon_runes': [
        "................",
        ".....KKKKKK.....",
        "...KKgGGGGgKK...",
        "..KgGKKKKKKGgK..",
        "..KGK.KggK.KGK..",
        ".KgK.KgWWgK.KgK.",
        ".KGK.KgKKgK.KGK.",
        ".KGKKgWKKWgKKGK.",
        ".KGKKgWKKWgKKGK.",
        ".KGK.KgKKgK.KGK.",
        ".KgK.KgWWgK.KgK.",
        "..KGK.KggK.KGK..",
        "..KgGKKKKKKGgK..",
        "...KKgGGGGgKK...",
        ".....KKKKKK.....",
        "................",
    ],
    # Feu follet : flamme bleu-cyan avec deux yeux.
    'icon_wisps': [
        "........K.......",
        ".......KcK......",
        "......KcCK......",
        "......KcCcK.....",
        ".....KccCWcK....",
        "....KcBccCWcK...",
        "....KcBcccCcK...",
        "...KcBcKccKccK..",
        "...KcBcKccKccK..",
        "...KcBBccccccK..",
        "...KbBBBccccBK..",
        "....KbBBBBBBK...",
        ".....KbbbbbK....",
        "......KKKKK..K..",
        ".K..........KcK.",
        "KcK..........K..",
    ],
    # Armure d'épines : bouclier vert entouré de ronces.
    'icon_thorns': [
        "....K.....K.....",
        "...KrK...KrK....",
        "..KKKKKKKKKKKK..",
        ".KvKSSSSSSSSKvK.",
        "KvGKSCCSSSSsKGvK",
        ".KKKSCSSGSSsKKK.",
        "..KvKSSGgGSsKvK.",
        ".KvGKSSSGSSsKGvK",
        "..KKKSSSGSSsKKK.",
        "...KvKSSSSsKvK..",
        "..KvGKKSSSsKGvK.",
        "...KKvKSSsKvKK..",
        ".....KvKsKvK....",
        "......KKKKK.....",
        ".......KrK......",
        "........K.......",
    ],
}


def draw(rows):
    img = Image.new('RGBA', (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in PAL:
                c = PAL[ch].lstrip('#')
                img.putpixel((x, y), tuple(int(c[i:i + 2], 16) for i in (0, 2, 4)) + (255,))
    return img


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, rows in ICONS.items():
        img = draw(rows)
        path = os.path.join(OUT, name + '.png')
        img.save(path)
        if os.environ.get('PREVIEW'):
            img.resize((128, 128), Image.NEAREST).save(path.replace('.png', '_apercu.png'))
        print('écrit', os.path.normpath(path))
