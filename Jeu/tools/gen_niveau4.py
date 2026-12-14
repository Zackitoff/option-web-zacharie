"""Niveau 4 « La forêt en flammes » : version brûlée du décor du niveau 1.

Chaque sprite d'origine (assets/sprites/decor/) est recoloré, sans changer sa
taille ni sa forme : ses couleurs sont classées de la plus sombre à la plus
claire et remplacées, dans le même ordre, par une palette de feu ou de cendre.
Les petits éclats lumineux (pixels très saturés) deviennent des braises.
Résultat : assets/sprites/decor/feu/<nom>.png (clé « <nom>_feu » dans assets.json).
Aussi les personnages PROVISOIRES du niveau (assets/sprites/provisoires/) :
  n4_seigneur  le Seigneur des Cendres, boss (48×48, pieds en y = 46)
  n4_cendreux  petit démon de braise (16×16)
Les sprites d'origine ne sont jamais modifiés.
Usage : python tools/gen_niveau4.py
"""
import colorsys
import json
import os

from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'assets', 'sprites', 'decor')
OUT = os.path.join(SRC, 'feu')

ASH = ['#140b09', '#1e110d', '#2a1711', '#382017', '#4a2b1d']       # sol calciné
CHAR = ['#170e0c', '#24160f', '#352117', '#4a2e1f', '#5f3c27']      # bois brûlé
FIRE = ['#3a0f08', '#7a1d0b', '#b8360e', '#e8641a', '#ffa236', '#ffd56a']  # flammes
STONE = ['#1b1414', '#2c2220', '#40322d', '#58463d']
EMBER = ['#ff7a1a', '#ffb43c', '#fff0a0']
# Feuillage en feu : sombre et carbonisé, les reflets deviennent des flammes.
BURNING = ['#160c0a', '#22130e', '#331b13', '#4a2116', '#8a260c', '#d24a16', '#ff9a30', '#ffd56a']


def hexrgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def lum(c):
    return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]


def sat(c):
    return colorsys.rgb_to_hsv(*(v / 255 for v in c[:3]))[1]


def recolor(img, ramp, accent=EMBER, accent_sat=0.55, split=None, ramp2=None, trunk_y=None):
    """Remplace les couleurs par la palette, dans l'ordre de luminosité.
    split : seuil de saturation ; les couleurs moins saturées utilisent ramp2
    (ex. le tronc d'un arbre, plus gris que son feuillage).
    trunk_y : les lignes à partir de cette hauteur (le tronc) utilisent ramp2."""
    if trunk_y is not None:
        top = recolor(img.crop((0, 0, img.width, trunk_y)), ramp, accent, accent_sat)
        bottom = recolor(img.crop((0, trunk_y, img.width, img.height)), ramp2, accent, accent_sat)
        out = Image.new('RGBA', img.size)
        out.paste(top, (0, 0))
        out.paste(bottom, (0, trunk_y))
        return out
    img = img.convert('RGBA')
    px = img.load()
    colors = sorted({px[x, y][:3] for x in range(img.width) for y in range(img.height) if px[x, y][3] > 0}, key=lum)
    accents = {c for c in colors if sat(c) >= accent_sat and lum(c) > 120}
    groups = {}
    for c in colors:
        if c in accents:
            continue
        key = 'b' if (split is not None and sat(c) < split) else 'a'
        groups.setdefault(key, []).append(c)
    mapping = {}
    for key, cs in groups.items():
        r = ramp2 if key == 'b' else ramp
        for i, c in enumerate(cs):
            k = i / max(1, len(cs) - 1)
            mapping[c] = hexrgb(r[min(len(r) - 1, round(k * (len(r) - 1)))])
    acc = sorted(accents, key=lum)
    for i, c in enumerate(acc):
        mapping[c] = hexrgb(accent[min(len(accent) - 1, round(i / max(1, len(acc) - 1) * (len(accent) - 1)))])
    out = Image.new('RGBA', img.size)
    po = out.load()
    for y in range(img.height):
        for x in range(img.width):
            p = px[x, y]
            if p[3] > 0:
                po[x, y] = mapping[p[:3]] + (p[3],)
    return out


# nom : (palette, options)
PLAN = {
    **{f'floor_{i}': (ASH, {}) for i in range(6)},
    'tree_pink': (BURNING, {'trunk_y': 42, 'ramp2': CHAR}),
    'tree_dark': (BURNING, {'trunk_y': 42, 'ramp2': CHAR}),
    'bush': (BURNING, {}),
    'stump': (CHAR, {}),
    'grass': (['#3a1a0c', '#7a2a0e', '#c8501a', '#ff9a30'], {}),
    'stones': (STONE, {}),
    'mushrooms': (CHAR, {'accent': ['#ff7a1a', '#ffb43c'], 'accent_sat': 0.2}),
    'flowers_pink': (CHAR, {}),
    'flowers_cyan': (CHAR, {}),
    'lamp': (CHAR, {'accent': ['#ff9a30', '#ffe89a'], 'accent_sat': 0.3}),
    'lamp_cyan': (CHAR, {'accent': ['#ff9a30', '#ffe89a'], 'accent_sat': 0.3}),
    'crystals': (['#4a0f0a', '#8a1c0e', '#d0401a', '#ff8a3a', '#ffd08a'], {}),
}


# ---------- Personnages provisoires (même style que tools/gen_niveau3.py) ----------
import sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gen_niveau3 import Px  # noqa: E402

PROV = os.path.join(ROOT, 'assets', 'sprites', 'provisoires')
IRON = ['#1c1620', '#2e2633', '#463c4c', '#62566a', '#8a7e90']
FLAME = ['#ac3232', '#e8641a', '#ffa236', '#fbf236', '#fff6c8']


def lord():
    """Le Seigneur des Cendres : armure noire cornue, yeux de braise, cape en lambeaux, torche."""
    p = Px(48, 48)
    # Cape en lambeaux (rouge sombre), plus large en bas, bord déchiqueté.
    for y in range(20, 47):
        half = 10 + (y - 20) * 6 // 26
        p.rect(22 - half, y, half * 2 + 1, 1, '#4a1410')
        p.set(22 - half + 1, y, '#7a1d14')
    for x in range(12, 34, 3):
        p.set(x, 46, '#1a1525'); p.set(x + 1, 45, '#7a1d14')
    # Armure : torse et jambières.
    p.rect(15, 20, 15, 14, IRON[2]); p.rect(15, 20, 15, 2, IRON[3]); p.rect(27, 20, 3, 14, IRON[1])
    p.rect(17, 24, 11, 1, IRON[4]); p.rect(21, 22, 3, 10, IRON[1])        # plaques
    for (x, y) in ((18, 27), (26, 27), (22, 30)):
        p.set(x, y, FLAME[1])                                             # fissures de braise
    p.rect(16, 34, 13, 3, IRON[1]); p.rect(16, 34, 13, 1, IRON[3])        # ceinture
    p.rect(22, 34, 2, 3, FLAME[2])
    p.rect(16, 37, 5, 9, IRON[2]); p.rect(24, 37, 5, 9, IRON[2])          # jambes
    p.rect(16, 37, 1, 9, IRON[3]); p.rect(28, 37, 1, 9, IRON[1])
    p.rect(15, 45, 7, 2, IRON[0]); p.rect(23, 45, 7, 2, IRON[0])          # bottes
    # Épaulières à pointes.
    for x0, d in ((10, 1), (29, 1)):
        p.rect(x0, 18, 7, 5, IRON[3]); p.rect(x0, 18, 7, 1, IRON[4])
        p.set(x0 + 1, 17, IRON[3]); p.set(x0 + 5, 17, IRON[3]); p.set(x0 + 3, 16, IRON[4])
    # Casque cornu, visière avec yeux de braise.
    p.rect(17, 7, 11, 11, IRON[2]); p.rect(17, 7, 11, 2, IRON[3]); p.rect(26, 7, 2, 11, IRON[1])
    p.rect(18, 12, 9, 2, '#120c10')
    p.rect(19, 12, 2, 2, FLAME[2]); p.rect(24, 12, 2, 2, FLAME[2]); p.set(19, 12, FLAME[4]); p.set(24, 12, FLAME[4])
    p.rect(22, 14, 1, 3, '#120c10')
    for i in range(6):                                                    # cornes recourbées
        p.set(16 - i // 2, 8 - i, '#d6c6a8' if i < 4 else '#fff6c8')
        p.set(28 + i // 2, 8 - i, '#d6c6a8' if i < 4 else '#fff6c8')
        p.set(17 - i // 2, 8 - i, '#a89878')
        p.set(27 + i // 2, 8 - i, '#a89878')
    # Bras gauche (gantelet) et torche dans la main droite.
    p.rect(11, 23, 4, 9, IRON[2]); p.rect(11, 31, 4, 3, IRON[3])
    p.rect(36, 12, 2, 32, '#5a3a24'); p.rect(36, 12, 1, 32, '#7a5230')     # manche
    p.rect(33, 26, 6, 4, IRON[3])                                          # main
    p.rect(34, 10, 6, 3, IRON[1])                                          # coupe de la torche
    flame = ["..y...", ".yYy..", ".yYYy.", "yYWYy.", "yYWWYy", ".yYYy.", "..ro.."]
    col = {'y': FLAME[1], 'Y': FLAME[2], 'W': FLAME[3], 'r': FLAME[0], 'o': FLAME[1]}
    for y, row in enumerate(flame):
        for x, ch in enumerate(row):
            if ch in col:
                p.set(34 + x, 2 + y, col[ch])
    p.outline()
    return p


def imp():
    """Cendreux : petite boule de braise avec une croûte noire et deux yeux."""
    p = Px(16, 16)
    rows = ["......y.....", ".....yY..y..", "..y.yYYy.Y..", "..ycCCCCcy..", ".cCooYYooCc.",
            ".cCoWooWoCc.", ".cCooooooCc.", ".cCCoYYoCCc.", "..cCCCCCCc..", "...c.cc.c..."]
    col = {'y': FLAME[1], 'Y': FLAME[2], 'c': '#2a1711', 'C': '#4a2116', 'o': FLAME[1], 'W': FLAME[4]}
    for y, row in enumerate(rows):
        for x, ch in enumerate(row):
            if ch in col:
                p.set(x + 2, y + 4, col[ch])
    p.outline()
    return p


CHARACTERS = {'n4_seigneur': lord, 'n4_cendreux': imp}


def main():
    os.makedirs(OUT, exist_ok=True)
    for name, (ramp, opts) in PLAN.items():
        src = Image.open(os.path.join(SRC, name + '.png'))
        recolor(src, ramp, **opts).save(os.path.join(OUT, name + '.png'))
    for name, fn in CHARACTERS.items():
        fn().img.save(os.path.join(PROV, name + '.png'))
    # Déclare les nouvelles images dans data/assets.json (sans toucher au reste).
    path = os.path.join(ROOT, 'data', 'assets.json')
    text = open(path, encoding='utf8').read()
    added = [f'  "{n}_feu": "assets/sprites/decor/feu/{n}.png",' for n in PLAN if f'"{n}_feu"' not in text]
    added += [f'  "{n}": "assets/sprites/provisoires/{n}.png",' for n in CHARACTERS if f'"{n}"' not in text]
    if added:
        i = text.index('{') + 1
        text = text[:i] + '\n' + '\n'.join(added) + text[i:]
        json.loads(text)  # vérifie que le fichier reste valide
        open(path, 'w', encoding='utf8').write(text)
    print(f'{len(PLAN)} sprites dans {OUT}')


if __name__ == '__main__':
    main()
