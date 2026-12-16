# Brief agent IA — Portfolio « Zackito Homestudio » (version finale)

> À donner tel quel à un agent de code. La maquette fonctionnelle se trouve dans ce dossier
> (`index.html`, `style.css`, `script.js`, `config.js`, `assets/`). La version finale garde
> **le même principe et la même logique** ; on change surtout les assets et on fait une passe qualité.

## 1. Concept
Site portfolio en une seule scène plein écran : la chambre/home-studio de Zackito (bureau, clavier MIDI,
micro, écran, vinyles, néon, LED). On explore à la souris et on clique sur des objets. **Pas de menu** :
les objets sont la navigation.

| Objet | Action |
|---|---|
| Pochette vinyle (étagère du haut) | lecteur audio : musique. Un disque sort de la pochette et tourne pendant la lecture |
| Micro (bras articulé) | lecteur audio : podcast |
| Écran | fenêtre vidéo : doublage |
| Poubelle sous le bureau (easter egg) | papiers froissés qui sortent + panneau « Projets inachevés » (cartes titre / description / statut) |
| 3 emplacements d'easter eggs (néon STUDIO, guitare, casque) | désactivés, à activer via `config.js` |

## 2. Contraintes techniques (à respecter)
- HTML / CSS / JS **vanilla**, aucune dépendance, pas de build.
- Doit marcher en ouvrant `index.html` (file://) **et** via un serveur statique.
  → `config.js` est un script classique qui définit `window.SITE` (pas de module ES : bloqué en file://).
- 60 fps : seulement des `transform`/`opacity` animés, boucle `requestAnimationFrame` avec lerp
  indépendant du framerate, aucune écriture DOM quand la caméra est immobile, `will-change` uniquement sur les 4 calques.
- Accessibilité : hotspots = `<button>` (Tab + Entrée), `aria-label`, focus visible, recentrage caméra au focus
  clavier, flèches pour déplacer la vue, `prefers-reduced-motion` respecté (pas de parallaxe, exploration par glisser).
- Responsive : scène en mode *cover* × `overscan`, glisser au doigt sur mobile.

## 3. Architecture de la maquette
- `config.js` : **tout le contenu**. Ajouter un objet = ajouter une entrée dans `hotspots`.
  - `scene` : `ratio` (= largeur/hauteur du fond), `overscan` (1.12), `ease` (0.045), `background`, `debug`.
  - `layers` : facteur de parallaxe par calque (`background`, `furniture`, `objects`, `foreground`).
  - `hotspots[]` : `id, label, layer, x, y, w, h` (en **% de l'image de fond**, x/y = coin haut-gauche),
    `img`, `imgCss` (filtre appliqué au PNG), `color` (couleur du halo), `egg`, `enabled`, `hint`,
    `spinner { img, x, y, size, slide, tilt }`, `action`.
  - Types d'action : `audio {title, tracks[{title, src}]}`, `video {title, src | embed, poster}`,
    `panel {panel, fx:'paper'}`, `link {href, target}`.
  - `panels{}` : contenu des panneaux (`title`, `intro`, `html`, `cards[{title, desc, status: abandoned|paused|wip}]`).
  - `intro` : `logo`, `kicker`, `title`, `button`.
- `script.js` (sections numérotées) : construction de la scène, caméra (cover + parallaxe), entrées
  souris/tactile/clavier, curseur custom, mode debug, hotspots & actions, lecteur audio (un seul `<audio>`
  = un seul son à la fois), overlay (vidéo/panneau, croix / clic dehors / Échap, piège à focus), effet papier,
  easter eggs (`localStorage` clé `homestudio:eggs`), intro (débloque l'audio).
- Sans PNG : zone transparente cliquable (si un fond est défini) ou rectangle coloré (sans fond).
- **Mode debug** (`scene.debug: true`) : contours des zones, fantômes des emplacements désactivés,
  coordonnées souris en %, **Maj + glisser = mesure une zone** (x, y, w, h copiés dans le presse-papier).

## 4. Assets actuels (maquette) et ce qu'il faut pour la version finale

| Fichier actuel | État | Version finale attendue |
|---|---|---|
| `images/background.jpg` 1408×768 | fond **sans** micro ni écran, résolution trop basse | **2560 à 3840 px de large**, JPG/WebP ≤ 600 Ko. Les objets cliquables sont **retirés et repeints** (pas de trous). Mettre à jour `scene.ratio` |
| `images/mic.webp` | photo produit recadrée, angle approximatif | PNG/WebP détouré **dans la perspective de la scène** |
| `images/monitor.webp` (+ variante `monitor-front.webp` redressée) | photo produit, vue de 3/4 (la version 3/4 est préférée par l'auteur) | idem, cohérent avec l'éclairage |
| `images/vinyl.png` | logo déformé sur la pochette de l'étagère + lumière de la pièce | pochette finale à la même place (même méthode, voir §5) |
| `images/disc.png` | vinyle généré, logo en étiquette | idem, carré transparent |
| `images/logo.png` | logo Zackito détouré (fond #262626 retiré) | idéalement **SVG** ou PNG transparent ; sert aussi de favicon |
| `audio/set-my-home-on-fire.wav` (3:12, 53 Mo) | musique | **MP3 256 kbps** ou AAC/Opus (~6 Mo) |
| `audio/podcast-01.wav` (2:14, 23 Mo) | podcast | **MP3 128–192 kbps** (voix) |
| `video/doublage.mp4` (560×316, 22 s, 4 Mo) | doublage | **MP4 H.264 + AAC, 1080p**, + une image `poster` ; ou lien YouTube via `embed` |

Fichiers sources de l'auteur : musique `OneDrive\tout\SMHOF\SetMyHomeOnFireV8.wav`,
podcast `…\ICT 267\Podcast\podcast.Audition\export\podcast_mixage final.wav`,
doublage `…\OPTION - Multimédia\SON-Dialogue\rendu\doublage.mp4`, PSD de travail `fichier de travail/background.psd`.

**Format de livraison recommandé pour les PNG** : chaque objet exporté **à la taille complète du fond**,
transparent autour (un calque Photoshop exporté tel quel). Un script le recadre ensuite et calcule
automatiquement `x, y, w, h` en % → aucune mesure à la main.

## 5. Préparation des images (méthode utilisée, à reproduire en Python + Pillow)
- **Recadrage** : `getbbox()` sur le canal alpha (seuil > 8) + marge de 6 px pour le halo, export WebP q90, côté max ~900 px.
- **Détourage d'un fond uni** (logo) : algorithme *color-to-alpha* sur la couleur du fond.
- **Mise en perspective** : homographie 4 points → 4 points (`Image.transform(..., Image.PERSPECTIVE, coeffs)`,
  coefficients résolus par un système 8×8). Coins de la pochette sur le fond (px, image 1408×768) :
  `(537.3,43.3) (644,59.3) (655.3,161) (542.7,155)`.
- **Intégration lumière** : multiplier par un dégradé (plus sombre en haut, reflet violet des LED à gauche,
  chaud en bas) + léger flou 1 px, ou un `imgCss` du type
  `filter: brightness(.85) sepia(.25) saturate(1.2) drop-shadow(0 6px 6px rgba(0,0,0,.45))`.
- Le disque en lecture est incliné en CSS (`perspective(300px) rotateY(-14deg)`) pour suivre le plan de la pochette.

## 6. Points d'attention
- **Parallaxe** : tant que fond et objets viennent de la même image, garder `background = objects = 1`, sinon
  les objets glissent. Avec un fond « propre » + PNG séparés : essayer `background 0.9`, `foreground 1.1`.
  Un objet posé sur un meuble doit avoir le même facteur que ce meuble.
- Le viewport est en `overflow: clip` : sinon le focus clavier fait scroller la scène.
- Lecture audio/vidéo : lancer **dans** le geste utilisateur (le clic), sinon blocage autoplay.
- La barre de progression a besoin d'un serveur qui gère les requêtes `Range` (tous les hébergeurs statiques le font ;
  sans ça la durée est inconnue et le seek est désactivé automatiquement).
- Les cartes du panneau sont du texte (`textContent`) ; seul `panels.*.html` injecte du HTML (contenu de l'auteur uniquement).
- Remettre `scene.debug: false` avant la mise en ligne.

## 7. Checklist version finale
1. Intégrer le nouveau fond (haute déf.) et les PNG ; recalculer les positions (script ou mode debug).
2. Convertir audio en MP3/AAC, vidéo en MP4 H.264 1080p + `poster`.
3. Remplir `panels.unfinished.cards` avec les vrais projets ; décider des easter eggs à activer (`enabled: true`) et de leur contenu.
4. Remplacer le texte de l'intro si besoin ; logo en SVG si disponible.
5. Préchargement : afficher l'intro le temps que le fond soit chargé (`img.decode()`), poids total cible < 5 Mo hors médias.
6. Tester : Chrome, Firefox, Safari (macOS + iOS), mobile en portrait, navigation clavier, reduced motion.
7. `debug: false`, puis déployer sur un hébergeur statique (GitHub Pages, Netlify, Vercel…).

## 8. Améliorations possibles (optionnel)
- Écran : afficher une miniature/boucle vidéo dans la dalle (vidéo muette en perspective via CSS `matrix3d`).
- Visualiseur audio (Web Audio `AnalyserNode`) sur les LED ou le néon pendant la lecture.
- Sons d'interface discrets au survol (désactivables).
- Petit son ou animation quand tous les easter eggs sont trouvés.
