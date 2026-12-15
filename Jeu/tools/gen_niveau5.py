"""Niveau 5 bonus « Néon » : version néon futuriste du décor et des ennemis.

Chaque sprite d'origine est recoloré sans changer sa taille ni sa forme :
  - ses couleurs, de la plus sombre à la plus claire, deviennent une palette
    sombre (violet nuit) ;
  - ses pixels de bord (ceux qui touchent la transparence) deviennent un
    contour néon (cyan, rose, vert ou jaune selon le sprite) ;
  - le sol devient une dalle sombre traversée d'une grille néon.
Résultat : assets/sprites/neon/<nom>.png (clé « <nom>_neon » dans assets.json).
Les sprites d'origine ne sont jamais modifiés.
Usage : python tools/gen_niveau5.py
"""
import json
import os
import sys

from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_niveau4 import hexrgb, lum  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets', 'sprites', 'neon')

NIGHT = ['#07060f', '#0d0b1c', '#141130', '#1d1844', '#2a215c']   # corps sombres
MOB = ['#0d0b1c', '#1d1844', '#2e2466', '#45388a', '#6a55b8']  # corps des ennemis, plus lisibles
FLOOR = ['#06050d', '#090817', '#0c0a1d', '#0f0d24']              # dalles
CYAN = ['#00e5ff', '#9ffcff']
PINK = ['#ff2bd6', '#ffa6f0']
GREEN = ['#39ff88', '#b8ffd4']
YELLOW = ['#fff23a', '#fffbb0']
VIOLET = ['#a64dff', '#e0b8ff']


def neon(img, edge, body=NIGHT, inner=None):
    """Corps sombre + contour néon (pixels opaques qui touchent le vide).
    inner : couleur des pixels les plus clairs du corps (yeux, éclats), sinon le corps."""
    img = img.convert('RGBA')
    w, h = img.size
    px = img.load()
    colors = sorted({px[x, y][:3] for x in range(w) for y in range(h) if px[x, y][3] > 0}, key=lum)
    mapping = {}
    for i, c in enumerate(colors):
        k = i / max(1, len(colors) - 1)
        mapping[c] = hexrgb(body[min(len(body) - 1, round(k * (len(body) - 1)))])
        if inner and k > 0.85:
            mapping[c] = hexrgb(inner)
    out = Image.new('RGBA', img.size)
    po = out.load()

    def solid(x, y):
        return 0 <= x < w and 0 <= y < h and px[x, y][3] > 0

    for y in range(h):
        for x in range(w):
            p = px[x, y]
            if p[3] == 0:
                continue
            border = not all(solid(x + dx, y + dy) for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)))
            if border:
                # haut et gauche plus clairs : petit relief lumineux
                light = not solid(x, y - 1) or not solid(x - 1, y)
                po[x, y] = hexrgb(edge[1] if light else edge[0]) + (255,)
            else:
                po[x, y] = mapping[p[:3]] + (p[3],)
    return out


def floor(img, i):
    """Dalle sombre (recolorée) + grille néon sur les bords haut et gauche."""
    img = img.convert('RGBA')
    w, h = img.size
    px = img.load()
    colors = sorted({px[x, y][:3] for x in range(w) for y in range(h)}, key=lum)
    out = Image.new('RGBA', img.size)
    po = out.load()
    for y in range(h):
        for x in range(w):
            k = colors.index(px[x, y][:3]) / max(1, len(colors) - 1)
            po[x, y] = hexrgb(FLOOR[min(len(FLOOR) - 1, round(k * (len(FLOOR) - 1)))]) + (255,)
    grid = hexrgb('#2a1a6a')
    glow = hexrgb('#5a2ab0')
    for t in range(w):
        po[t, 0] = glow if t % 4 == 0 else grid
        po[0, t] = glow if t % 4 == 0 else grid
    if i % 3 == 0:  # une dalle sur trois a un point lumineux au croisement
        po[0, 0] = hexrgb('#00e5ff')
    return out


DECOR = os.path.join('assets', 'sprites', 'decor')
PLAN = {
    'tree_pink': (DECOR, PINK, None),
    'tree_dark': (DECOR, CYAN, None),
    'bush': (DECOR, VIOLET, None),
    'stump': (DECOR, VIOLET, None),
    'grass': (DECOR, GREEN, None),
    'stones': (DECOR, CYAN, None),
    'mushrooms': (DECOR, PINK, '#ff2bd6'),
    'flowers_pink': (DECOR, PINK, '#ffa6f0'),
    'flowers_cyan': (DECOR, CYAN, '#9ffcff'),
    'lamp': (DECOR, YELLOW, '#fff23a'),
    'lamp_cyan': (DECOR, CYAN, '#00e5ff'),
    'crystals': (DECOR, PINK, '#ffa6f0'),
    # Ennemis
    'chevalier': (os.path.join('assets', 'sprites', 'enemies'), CYAN, '#ff2bd6'),
    'moucheron': (os.path.join('assets', 'sprites', 'enemies'), YELLOW, '#ff2bd6'),
    'enemy_tank': (os.path.join('assets', 'sprites', 'provisoires'), PINK, '#00e5ff'),
    'enemy_ranged': (os.path.join('assets', 'sprites', 'provisoires'), GREEN, '#ff2bd6'),
}


def main():
    os.makedirs(OUT, exist_ok=True)
    for i in range(6):
        src = Image.open(os.path.join(ROOT, DECOR, f'floor_{i}.png'))
        floor(src, i).save(os.path.join(OUT, f'floor_{i}.png'))
    for name, (folder, edge, inner) in PLAN.items():
        src = Image.open(os.path.join(ROOT, folder, name + '.png'))
        body = NIGHT if folder == DECOR else MOB
        neon(src, edge, body=body, inner=inner).save(os.path.join(OUT, name + '.png'))

    # Clés « <nom>_neon » ajoutées en tête de assets.json (une seule fois).
    path = os.path.join(ROOT, 'data', 'assets.json')
    text = open(path, encoding='utf8').read()
    names = [f'floor_{i}' for i in range(6)] + list(PLAN)
    added = [f'  "{n}_neon": "assets/sprites/neon/{n}.png",' for n in names if f'"{n}_neon"' not in text]
    if added:
        text = text.replace('{\n', '{\n' + '\n'.join(added) + '\n', 1)
        open(path, 'w', encoding='utf8').write(text)
    json.loads(text)
    print(f'{len(names)} sprites dans {OUT}')


if __name__ == '__main__':
    main()
