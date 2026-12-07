"""Numéros de version des fichiers du jeu (contre les vieilles copies en cache).

GitHub Pages laisse le navigateur garder chaque fichier 10 minutes sans le
retélécharger. Après une mise en ligne, on pouvait donc jouer avec un mélange
d'anciens et de nouveaux fichiers. Ce script ajoute à chaque adresse un
« ?v=xxxxxxxx » calculé à partir du CONTENU du fichier : dès qu'un fichier
change, son adresse change, et le navigateur est obligé de prendre le nouveau.
Les fichiers qui n'ont pas changé gardent leur numéro (pas de retéléchargement).

Ce qu'il met à jour :
  - css/style.css : les images des cadres (url(...)) ;
  - index.html    : les <script>, la feuille de style, les <img>, et la liste
                    window.FILE_VERSIONS utilisée par le jeu pour les images,
                    les musiques et les JSON chargés depuis le code
                    (voir G.versioned dans js/config.js).

À lancer avant chaque mise en ligne (avant de committer) :
    python tools/version.py
Optionnel : pour qu'il se lance tout seul à chaque commit, installer le hook git :
    python tools/version.py --install-hook
"""
import hashlib
import json
import os
import re
import sys

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
VERSIONED_DIRS = ('assets', 'data')  # fichiers chargés depuis le code


def file_hash(rel):
    with open(os.path.join(ROOT, rel), 'rb') as f:
        return hashlib.md5(f.read()).hexdigest()[:8]


def read(rel):
    with open(os.path.join(ROOT, rel), encoding='utf-8', newline='') as f:
        return f.read()


def write(rel, text):
    with open(os.path.join(ROOT, rel), 'w', encoding='utf-8', newline='') as f:
        f.write(text)


def strip_version(url):
    return re.sub(r'\?v=[0-9a-f]*$', '', url)


def update_css():
    rel = 'css/style.css'
    css = read(rel)

    def repl(m):
        url = strip_version(m.group(1))
        target = os.path.normpath(os.path.join('css', url))
        if not os.path.isfile(os.path.join(ROOT, target)):
            return m.group(0)
        return f'url({url}?v={file_hash(target)})'

    new = re.sub(r'url\(([^)"\']+)\)', repl, css)
    if new != css:
        write(rel, new)
    return new != css


def update_html():
    rel = 'index.html'
    html = read(rel)

    def repl(m):
        attr, url = m.group(1), strip_version(m.group(2))
        if url.startswith(('http:', 'https:', '//', 'data:')) or not os.path.isfile(os.path.join(ROOT, url)):
            return m.group(0)
        return f'{attr}="{url}?v={file_hash(url)}"'

    new = re.sub(r'\b(src|href)="([^"]+)"', repl, html)

    # Liste des fichiers chargés par le code (images, musiques, JSON).
    versions = {}
    for d in VERSIONED_DIRS:
        for base, _, files in os.walk(os.path.join(ROOT, d)):
            for name in sorted(files):
                if name.lower().endswith(('.md', '.txt', '.py')):
                    continue
                path = os.path.relpath(os.path.join(base, name), ROOT).replace(os.sep, '/')
                versions[path] = file_hash(path)
    block = ('<script id="file-versions">window.FILE_VERSIONS = '
             + json.dumps(dict(sorted(versions.items())), separators=(',', ':'))
             + ';</script>')
    if 'id="file-versions"' in new:
        new = re.sub(r'<script id="file-versions">.*?</script>', lambda _: block, new, flags=re.S)
    else:
        new = new.replace('</head>', f'  <!-- Généré par tools/version.py : ne pas modifier à la main. -->\n  {block}\n</head>', 1)
    if new != html:
        write(rel, new)
    return new != html


HOOK = """#!/bin/sh
# Installé par Jeu/tools/version.py : met à jour les numéros de version du jeu
# (contre les vieilles copies en cache) quand un fichier du jeu est commité.
if git diff --cached --name-only | grep -q '^Jeu/'; then
  python "Jeu/tools/version.py" || exit 1
  git add "Jeu/index.html" "Jeu/css/style.css"
fi
"""


def install_hook():
    git_dir = os.path.normpath(os.path.join(ROOT, '..', '.git'))
    path = os.path.join(git_dir, 'hooks', 'pre-commit')
    if os.path.exists(path) and 'tools/version.py' not in open(path, encoding='utf-8').read():
        print('Un hook pre-commit existe déjà, il n\'a pas été remplacé :', path)
        return
    with open(path, 'w', encoding='utf-8', newline='\n') as f:
        f.write(HOOK)
    os.chmod(path, 0o755)
    print('Hook installé :', path)


if __name__ == '__main__':
    if '--install-hook' in sys.argv:
        install_hook()
    css = update_css()
    html = update_html()
    print('Versions à jour' + (' (fichiers modifiés : ' + ', '.join(
        n for n, c in (('css/style.css', css), ('index.html', html)) if c) + ')' if css or html else ' (rien à changer)'))
