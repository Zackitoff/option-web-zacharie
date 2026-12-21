# Données du jeu (JSON)

Ces fichiers contiennent le **contenu** du jeu : armes, cartes, ennemis, vagues, boss, objets, musique et images.
Tu peux les modifier sans toucher au code. Recharge la page pour voir le changement.

> **Lancer le jeu :** double-clique sur `lancer-jeu.bat` (à la racine du dossier `Jeu`).
> Le navigateur refuse de lire les JSON si on ouvre `index.html` directement par double-clic.
> Une fois le jeu hébergé en ligne, ça marche normalement.

**Règles du JSON :**
- les textes sont entre guillemets doubles `"..."` ;
- pas de virgule après le dernier élément d'une liste ou d'un objet ;
- pas de commentaires.

Si un fichier contient une erreur, le jeu affiche le nom du fichier et l'erreur au lieu de démarrer.

---

## `weapons.json` : les armes (et leurs cartes)

Une entrée par arme. La clé (`sword`, `forceField`, `lightShot`, `bomb`, `orbitBlades`, `chainLightning`, `starfall`, `runes`, `wisps`, `thorns`) est l'identifiant utilisé par le code.

| Champ | Rôle |
|---|---|
| `name` | Nom affiché sur la carte |
| `description` | Texte de la carte « NOUVELLE ARME » |
| `icon` | Clé de l'icône dans `assets.json` (sinon, carré de couleur) |
| `color` | Couleur du carré si l'icône manque |
| `base` | Statistiques au niveau 1 |
| `upgrades` | Ce que **chaque** niveau suivant **ajoute** (niveau 2, 3…). Niveau max = nombre d'upgrades + 1. `desc` est le texte de la carte. |
| `minCooldown` | Temps de recharge minimum, quels que soient les bonus |
| `fromLevel` | *(optionnel)* L'arme n'est proposée qu'à partir de ce niveau du jeu (ex. `2` : Runes sylvestres et Armure d'épines n'apparaissent qu'au niveau 2). Absent = dès le niveau 1. |

Statistiques propres à chaque arme :
- **Épée** : `damage`, `cooldown`, `range`, `arc` (degrés), `knockback`.
- **Champ de force** : `damage`, `tickInterval`, `radius`, `duration`, `cooldown`, `knockback`, `protection` (0.2 = −20 % de dégâts reçus).
- **Projectiles de lumière** : `damage`, `cooldown`, `count`, `pierce`, `speed`, `range`, `life`, `radius`, `knockback`, plus `volleyDelay`.
- **Bombes** : `damage`, `cooldown`, `count`, `radius`, `throwRange`, `flightTime`, `fuse`, `knockback`, plus `throwDelay` et `candidates`.
- **Lames orbitales** : `damage`, `count` (nombre de lames), `radius` (rayon de l'orbite), `spin` (vitesse de rotation, en radians/s), `hitInterval` (délai avant de pouvoir retoucher le même ennemi), `knockback`, plus `bladeHitRadius` et `fx` (apparence).
- **Éclair en chaîne** : `damage`, `cooldown`, `count` (éclairs par décharge), `chains` (nombre de rebonds), `falloff` (dégâts gardés à chaque rebond, 1 = 100 %), `range` (portée de la 1re cible), `jumpRange` (distance d'un rebond), `knockback`, plus `fx` (apparence).
- **Pluie d'étoiles** : `damage`, `cooldown`, `count` (étoiles par salve), `radius` (zone d'impact), `targetRange`, `fallTime` (durée de la chute), `knockback`, `shards` (éclats projetés à l'impact, 0 = aucun), plus `maxStars`, `fallFromX` / `fallFromY` (d'où tombe l'étoile, en px).
- **Runes sylvestres** : `damage`, `cooldown`, `count` (runes par cycle), `radius`, `duration` (avant l'explosion), `slow` (vitesse des ennemis dans la rune : 0.5 = moitié), `placeRange`, `knockback`, plus `maxRunes`. Un upgrade négatif sur `slow` ralentit **davantage**.
- **Feux follets** : `damage`, `cooldown` (avant qu'un feu follet réapparaisse), `count`, `radius` (explosion), `speed`, `seekRange`, `knockback`, plus `orbitRadius`.
- **Armure d'épines** : `damage` et `tickInterval` (blessure au contact), `reach` (portée des épines, en px), `burstDamage`, `radius` et `knockback` (riposte quand tu es touchée), `protection` (comme le champ de force).

Avec 10 armes pour 6 emplacements (`maxWeapons` dans `cards.json`), il faut choisir : chaque partie est différente.

Pour une **nouvelle arme**, il faut aussi un fichier de code dans `js/weapons/` (voir `js/weapons/weapon.js`).

## `cards.json` : les cartes de level-up

- **`levelUp`** : règles du tirage.
  - `choices` : nombre de cartes proposées.
  - `maxWeapons` : nombre maximum d'armes.
  - `healAmount` : PV rendus par la carte Soin.
  - `inputDelay` : délai avant de pouvoir choisir, pour éviter un clic par erreur.
  - `weights` : probabilité relative de chaque famille de cartes (`unlock`, `weapon`, `stat`, `heal`).
- **`heal`** : la carte Soin (`title`, `icon`, `color`, `tag`).
- **`stats`** : les statistiques améliorables. Chacune a `name`, `desc`, `icon`, `maxLevel`, `color` et `effect`.
  - `maxHp`, `heal` et `defense` s'ajoutent tels quels.
  - `speedPercent` et `pickupPercent` ajoutent un % de la valeur de départ.
  - `damageMultiplier`, `attackSpeedMultiplier` et `areaMultiplier` s'ajoutent au multiplicateur (0.1 = +10 %).

## `enemies.json` : les ennemis

**`types`** : un type par entrée (`basic` = chevalier, `fast` = moucheron, `tank`, `ranged`).
- Valeurs de base : `hp`, `speed`, `damage` (au contact), `radius` (hitbox), `xp`, `knockbackResist` (0 à 1).
- **`behavior`** :
  - `"chase"` : fonce sur le joueur.
  - `"ranged"` : garde ses distances et tire. Il utilise en plus `preferredDistance`, `fireRange`, `fireCooldown`, `windupTime` et `projectile`.
- **`sprite`** : `null` (forme de couleur `shape` / `size` / `color`), ou un objet :
  - `key` : clé de l'image dans `assets.json`, affichée à taille réelle.
  - `anchorX` / `anchorY` : pixel du sprite placé au centre de la hitbox.
  - `feetY` : ligne des pieds (ombre et tri devant/derrière).
  - `nativeFacing` : sens du dessin d'origine (1 = vers la droite, −1 = vers la gauche).
  - `bobPixels` / `bobPeriod` : petit sautillement.

**`elite`** : multiplicateurs appliqués aux élites, et couleur du contour doré.

Les autres champs sont des réglages généraux : `maxAlive`, `spawnMargin`, `friction`, `separation`, `speedVariation`.

## `waves.json` : les vagues

- `introTime` / `clearedTime` : pauses avant et après une vague.
- `bossPhaseSpawnMultiplier` : rythme d'apparition des ennemis pendant le boss.
- **`list`** : une entrée par vague.
  - `title` et `duration` (secondes avant le boss).
  - `maxAlive` : nombre maximum d'ennemis en même temps.
  - `scale` : multiplicateurs de difficulté (`hp`, `damage`, `speed`).
  - **`segments`** : à partir de la seconde `from`, un groupe de `batch` ennemis apparaît toutes les `interval` secondes. Le type est tiré selon `weights`, avec `eliteChance` (0 à 1) d'être une élite.
  - **`events`** : moments forts.
    - `"ring"` : un cercle d'ennemis autour du joueur.
    - `"swarm"` : un groupe serré qui arrive d'un côté.

## `bosses.json` : les boss

- **`bosses`** : un boss par vague, dans l'ordre.
  - Mêmes champs qu'un ennemi, avec en plus `transitionTime` et `phases`.
  - Chaque **phase** a :
    - `hpBelow` : la phase commence sous cette fraction des PV (1 = dès le début) ;
    - `speedMult` : multiplicateur de vitesse ;
    - `pause` : répit entre deux attaques ;
    - `color` (optionnel) et `name` : titre affiché au changement de phase ;
    - `patterns` : liste des attaques. Chaque attaque a un `type` et peut remplacer n'importe quelle valeur par défaut.
- **`patterns`** : valeurs par défaut de chaque attaque.
  - Types : `charge`, `ring`, `fan`, `spiral`, `slam`, `rain`, `summon`.
  - `damage` = fraction des dégâts de contact du boss.
  - `windup` = durée de l'annonce avant l'attaque.
- **`transition`** : onde de choc au changement de phase (`pushRadius`, `pushSpeed`, `defaultTime`).

## `items.json` : les objets au sol

**`potion`** : potions de soin posées par terre.
- `heal` : PV rendus.
- `sprite` : clé de l'image dans `assets.json` (par défaut `icon_heal`, la même potion que la carte Soin).
- `pickupRadius` : distance de ramassage (on marche dessus).
- `onlyWhenHurt` : `true` = on ne la ramasse pas quand les PV sont pleins (elle reste là pour plus tard).
- `spawnEvery` / `spawnJitter` : une potion apparaît toutes les `spawnEvery` secondes (± `spawnJitter`), pendant les combats.
- `maxOnMap` : nombre maximum de potions par terre en même temps.
- `minDistance` / `maxDistance` : distance d'apparition autour du joueur.
- `lifetime` / `blinkBefore` : durée de vie, et clignotement pendant les dernières secondes.
- `eliteDropChance` : probabilité qu'une élite en lâche une (0 à 1).
- `bossDrop` : nombre de potions lâchées par un boss vaincu.
- `glowColor` / `textColor` : couleur de la lueur et du « +PV ».

## `audio.json` : la musique et les bruitages

- `musicVolume` : volume de la musique (0 à 1).
- `fadeTime` : durée du fondu entre deux morceaux (secondes).
- `duckVolume` : volume gardé en pause et pendant le choix de carte (0.35 = 35 %).
- `muteKeys` : touches pour couper / remettre la musique (`KeyM` = M en QWERTY, `Semicolon` = M en AZERTY).
- **`music`** : un fichier par moment du jeu. `"chemin.mp3"` est joué en boucle ;
  `{ "file": "chemin.mp3", "loop": false }` est joué une seule fois.
  - `menu` : menu principal (et écran de fin après une défaite).
  - `wave1`, `wave2`, `wave3` : pendant chaque vague. S'il y a plus de vagues que de morceaux, le dernier est réutilisé.
  - `boss` : pendant les combats de boss.
  - `waveClear` (une fois) : boss vaincu, pendant la pause et le titre de la vague suivante.
  - `victory` : dès que le dernier boss tombe, et sur l'écran de victoire.
  - `defeat` (une fois) : quand le joueur meurt ; ensuite la musique du menu revient.

- `sfxVolume` : volume général des bruitages (0 à 1).
- **`sfx`** : les bruitages. Chacun a :
  - `file` : le fichier son ;
  - `volume` : son volume (0 à 1) ;
  - `pitch` : variation de hauteur au hasard (0.1 = ±10 %), pour que les sons répétés ne soient pas tous identiques ;
  - `minInterval` : délai minimum entre deux lectures (secondes) ;
  - `maxVoices` : nombre maximum de lectures en même temps.
  - Clés utilisées par le jeu : `enemyDeath` (ennemi tué), `lightShot` (tir d'orbe), `forceFieldOn` (le champ de force apparaît), `orbitBladesAppear` (lames orbitales obtenues ou lame en plus), `bombExplode` (une bombe explose), `chainLightning` (salve d'éclairs), `starfall` (impact d'étoile), `runes` (une rune explose), `wisps` (un feu follet explose), `thorns` (riposte de l'armure d'épines). Les 4 derniers réutilisent des sons existants en attendant les leurs.

Un morceau ou un bruitage absent est ignoré. Les navigateurs bloquent le son jusqu'à la première touche ou au premier clic : c'est normal que le menu soit muet tant qu'on n'a rien appuyé.

## `assets.json` : les images

Une ligne par image, sous la forme `"clé": "chemin/vers/image.png"`.

Pour ajouter un sprite :
1. Mets le PNG dans `assets/sprites/...`.
2. Ajoute une ligne ici.
3. Utilise sa clé dans les autres fichiers (`icon`, `sprite.key`…).

Si une image est absente, le jeu affiche une forme de couleur à la place et continue de marcher.

### ⚠️ Sprites *provisoires*

Les sprites du dossier `assets/sprites/provisoires/` sont **provisoires**. Ils ont été générés par `tools/gen_provisoires.py` en attendant les vrais :
- icônes Épée, Champ de force, Hâte, Envergure, Lames orbitales, Éclair en chaîne ;
- icônes Pluie d'étoiles, Runes sylvestres, Feux follets, Armure d'épines, dessinées pixel par pixel dans `tools/gen_armes.py` ;
- tout le niveau 3 (`n3_…` : dalles, murs, colonnes, porte, bornes, autel, trône et trône fleuri, le Roi, ses joyaux), dessiné par `tools/gen_niveau3.py`. Le Roi du niveau 3 (`n3_roi`, un vieil homme) est différent du Roi déchu squelette du niveau 1 (`boss_roi`) ;
- ennemis Résistant (golem) et Tireur (mage) ;
- les 3 boss ;
- tout le niveau 2 (`n2_…` : Champignon, Spore, Souche moisie, Vesse cracheuse, Amanite, Vesse géante, Reine Mycélium), dessinés pixel par pixel dans `tools/gen_niveau2.py` (une lettre = une couleur).

La forêt verte du niveau 2 (`assets/sprites/decor/vert/`) n'est pas redessinée : ce sont les sprites de décor du niveau 1, recolorés par `tools/gen_niveau2.py` (mêmes dessins, autre palette).

Pour en remplacer un, mets ton PNG dans `assets/sprites/...` et change son chemin ici ; la clé reste la même. Si la taille change, ajuste aussi `anchorX`, `anchorY` et `feetY` dans `enemies.json` ou `bosses.json`.

## `story.json` : l'intro et la cinématique de fin

- `lettersPerSecond` : vitesse d'écriture du texte (lettres par seconde).
- **`speakers`** : les personnages qui parlent. Chacun a un `name` (affiché en doré) et un `portrait` (clé d'une image de `assets.json`, agrandie sans être déformée). `narrator` n'a pas de nom : son texte s'affiche en italique, sans portrait.
- **`intro`** : les répliques affichées quand on clique sur JOUER depuis le menu (pas pour « Rejouer » ni « Recommencer »). Chaque réplique : `{ "who": "princess", "text": "…" }`. Liste vide `[]` : pas d'intro.
- **`ending`** : les répliques après la mort du boss final, avant l'écran de victoire. Liste vide : victoire directe, comme avant.
- **`timing`** (fin) : `slowMotion` durée du ralenti après le coup final (s), `slowMotionSpeed` vitesse pendant ce ralenti (0.3 = 30 %), `cameraPan` durée du glissement de la caméra vers le roi (s), `fadeOut` durée de l'effacement du roi (s).

En jeu : toucher l'écran, clic, Entrée, Espace ou bouton A pour avancer ; « PASSER » ou Échap pour tout sauter.

## `niveau2.json` : le niveau 2, « La Moisissure »

Il se débloque en battant le Roi déchu (mémorisé dans le navigateur). Le menu affiche alors un bouton **NIVEAU 1 / 2** pour changer de niveau.

Le fichier ne contient **que ce qui change** par rapport au niveau 1 ; tout le reste (armes, cartes, joueur, musique…) est repris tel quel :
- un **objet** est fusionné clé par clé : `"arena": { "paths": { "colors": { "base": "#b08d57" } } }` ne change que cette couleur ;
- une **liste** remplace entièrement celle du niveau 1 (vagues, boss, répliques…).

Sections possibles :
- `name` : nom du niveau (affiché quand il se débloque) ;
- **`skins`** : remplace une image par une autre, partout où elle est dessinée (ex. `"floor_0": "floor_0_vert"`). Les deux clés doivent exister dans `assets.json` ;
- `display`, `arena` : couleurs, décor, lucioles (mêmes noms que dans `js/config.js`) ;
- dans `arena`, trois effets de lumière que seul le niveau 2 utilise (absents = rien) :
  - `sunRays` : rayons de soleil obliques. `count` nombre, `spacing` écart (px), `width` largeur, `angle` inclinaison (degrés), `color`, `alpha` intensité, `parallax` (0 = fixes à l'écran, 1 = collés au sol), `sway` balancement (px), `pulse` vitesse de « respiration » ;
  - `haze` : voile lumineux qui tombe du haut de l'écran (`color`, `alpha`, `reach` = jusqu'où il descend, de 0 à 1) ;
  - `vignette` : bords de l'écran assombris (`color`, `alpha`, `inner` = taille de la zone claire au centre, de 0 à 1) ;
- `ui` : `subtitle` (ruban du menu), `victorySub`… ;
- `enemies` : les nouveaux types d'ennemis (même format que `enemies.json`) ;
- `waves`, `bosses` : même format que `waves.json` et `bosses.json` (un boss par vague, dans l'ordre) ;
- `story` : `intro`, `ending` et les nouveaux `speakers` (même format que `story.json`).

Pour revenir au niveau 1 seul pendant les tests : dans la console du navigateur, `localStorage.removeItem('levelUnlocked')` puis recharge la page.

## `niveau3.json` : le niveau 3, « Le Sanctuaire du Trône »

Il se débloque en battant la Reine Mycélium. Même principe que `niveau2.json` (seulement ce qui change). Le déroulement : cinématique d'entrée → autel → 2 vagues de combat (« Le parvis du sanctuaire », « La garde royale ») → le Roi → cinématique de fin → écran « FIN » → victoire.

**La salle** (`arena`) : petite salle fermée (`width`, `height`), sans chemins (`"paths": null`) ni décor au hasard.
- `floorTiles`, `outsideTile` (mur autour), `wallFace` (façade du mur du haut) ;
- `floorRunes` : lignes gravées au sol (`lines` : `[x1, y1, x2, y2]`, `circles` : `[x, y, rayon]`, `color`, `bright`) ;
- `fixedProps` : décor placé à la main (`key`, `x`, `y` = la base ; `id` pour s'en servir dans une cinématique : `throne`, `king`) ;
- `obstacles` : cercles infranchissables `{ x, y, r }` (les colonnes, l'autel). Le roi s'y assomme en phase 2 ;
- `door` : la porte de l'intro (`runeSpots` = position des runes sur le battant) ;
- `playerStart` : point de départ de la princesse.

**L'autel** (`altar`) : `picks` (nombre d'armes à choisir), `weaponLevel` (leur niveau de départ), `title`, `subtitle`, `button`. Sans section `altar`, pas d'autel (niveaux 1 et 2).

**Vagues sans boss** : dans `bosses`, mettre `null` à la place d'un boss (ici `[null, null, { le Roi }]`). La vague se termine alors à la fin du chrono, par une courte pause, sans boss.

**Le Roi** (`bosses`) : un boss normal, avec en plus :
- `spawnAt` : `{ x, y, prop }` il apparaît là, et le décor `prop` (le roi assis) disparaît ;
- `bannerSub` : la consigne affichée à son arrivée ;
- dans chaque phase, une **`mechanic`** (le point faible, code dans `js/entities/bossMechanics.js`). Tant que le roi est protégé, les armes ne le visent pas :
  - `jewels` : `count` joyaux (type d'ennemi `enemy`, ici `joyau` défini dans `enemies`) tournent autour de lui (`radius`, `spin`) ; protégé tant qu'il en reste ;
  - `pillars` : protégé, sauf pendant `stunTime` secondes après avoir percuté une colonne en chargeant (il faut `"obstacles": true` sur ses attaques `charge`) ;
  - `pact` : bouclier ; rester `chargeTime` secondes sur une des `slabs` (`[x, y]`, rayon `radius`) le brise pendant `breakTime` secondes ; la dalle se recharge en `cooldown` secondes ;
  - `brokenText` / `stunText` / `breakText` (+ `…Sub`) : la bannière affichée à ce moment.
- dans chaque phase, un **`tutorial`** (facultatif) : au début de la phase, le jeu se met en pause et affiche un écran d'explication. `title`, `text` (la consigne), `anim` (la petite animation : `jewels`, `pillars` ou `pact`, dessinées dans `js/ui/bossTutorial.js`), `button` (par défaut « COMPRIS »).

**Les cinématiques** (`story.intro`, `story.ending`) mélangent répliques et actions de mise en scène (`{ "do": … }`) : `fade`, `focus`, `player`, `walk`, `door`, `vanish`, `prop`, `wait`, `shake`, `sound`. Détail en tête de `js/ui/cutscene.js`.

**L'écran « FIN »** (`ui`) : `finaleTitle` et `credits` (une ligne par entrée ; une ligne qui commence par `#` est écrite en grand et en doré). Sans `credits`, la victoire s'affiche directement.

## `niveau4.json` : le niveau 4, « La forêt en flammes » (mode ULTRA)

Il se débloque en finissant le niveau 3. C'est la carte du niveau 1, en feu : les images `…_feu` (`assets/sprites/decor/feu/`) sont des versions recolorées des originaux, fabriquées par `tools/gen_niveau4.py` (qui dessine aussi le boss `n4_seigneur` et les `n4_cendreux`, provisoires).

**`hardcore`** (les règles du mode ULTRA, code dans `js/systems/hardcore.js`) :
- `burnPerSecond`, `burnPerWave` : PV perdus par seconde pendant les combats, et en plus à chaque vague ;
- `healPerKill`, `healElite`, `healBoss` : PV rendus en tuant (un type d'ennemi peut avoir son propre `healOnKill`) ;
- `zoneEvery` → `zoneEveryMin` (s), `zoneCount`, `zoneRadius`, `zoneWarn`, `zoneDamage`, `zoneSpread` : les cercles de feu qui tombent près de la princesse ;
- `noPotions` : plus de potions ; `noHealing` : ni carte « Soin » ni soin de Vitalité.

**Le Seigneur des Cendres** (boss final) : trois mécaniques dans `js/entities/bossMechanics.js` :
- `trail` : traînée de feu derrière ses charges (`spacing`, `life`, `radius`, `damage`, `minSpeed` ; `zoneMult` < 1 rend les cercles de feu plus fréquents) ;
- `imps` : `count` cendreux (`enemy`) toutes les `every` secondes, à `spawnDist` du boss ; s'ils l'atteignent, ils le soignent de `heal` PV.
Les écrans d'explication utilisent les animations `trail`, `imps` et `blaze`.

**`frenzy`** (la transe, code dans `js/systems/frenzy.js`, aussi utilisée par le niveau 5) : pendant la vague `wave` (son boss compris), la musique `music` (clé de `audio.json`) remplace celles de la vague et du boss, et l'écran vit à son rythme : flashs doux, bords qui pompent sur chaque temps, coupures « glitch », et au début de chaque drop un cercle de `dropRing` ennemis (`dropEnemy`) avec un titre (`dropTitles`). `style` : `fire` (flammes, fumée, `zonesEveryBars` zones de feu en plus) ou `neon` (égaliseur, pluie de pixels, `lasers`). `startOnFight` : la musique démarre avec le combat. `playerSpeed` multiplie la vitesse de la princesse, `trail` lui ajoute une traînée lumineuse. `bpm`, `offset` (premier temps, en s) et `drops` ([début, fin] en s) ont été mesurés sur le morceau : à refaire si on change de musique. `flash` reste bas (pas de stroboscope).

## `niveau5.json` : le niveau 5 bonus, « Néon »

Il se débloque en finissant le niveau 4. Une seule vague (`duration` = la durée de la musique) sans boss (`bosses: [null]`) : il faut survivre jusqu'à la dernière note. Le décor et les ennemis sont des copies néon des originaux (`assets/sprites/neon/`, clés `…_neon`), fabriquées par `tools/gen_niveau5.py`. Toute l'ambiance est dans sa section `frenzy` (style `neon`, lasers, `playerSpeed`, `trail`) ; les « segments » de la vague commencent pile aux drops de la musique. Quand la dernière vague n'a pas de boss, la cinématique `story.ending` se joue à la fin de la vague. `frenzy.killHeal` (`every`, `heal`) : la princesse regagne `heal` PV tous les `every` ennemis tués, course comprise (niveau 5 : +1 PV tous les 5 kills). `frenzy.randomCards` : à chaque niveau gagné, une carte au hasard est appliquée tout de suite (pas d'écran de choix, la musique ne s'arrête plus). `frenzy.bannedWeapons` : armes jamais proposées dans le niveau (niveau 5 : le champ de force, trop puissant). Sa section `items` met `potion.eliteDropChance` à 0 : avec autant d'élites à la fin, elles lâchaient trop de potions (la potion qui apparaît toute seule reste).

**`race`** (la course, code dans `js/systems/race.js`) : le niveau commence en voiture volante. Jusqu'à `endAt` secondes de musique, c'est un tir vertical : la route néon défile, les ennemis descendent (`spawn`, comme des segments de vague, et `enemies` pour leurs PV, vitesse, dégâts, `dive` = plonge vers la voiture, `shootEvery`/`shotSpeed` = tire), la voiture tire toute seule (`shot` : cadence `every`, `speed`, `damage`, portée `range`). Tous les `killsPerCard` kills (+ `cardCostStep` de plus à chaque carte), une carte est gagnée (au plus `maxCards`) ; toutes les `shotsEvery` cartes, un tir de plus (3 au maximum). À l'atterrissage, les cartes sont tirées au hasard et appliquées d'un coup (pas d'écran de choix), puis la vague de l'arène reprend au même instant de la musique ; `endAt` est le début du 2e drop, on atterrit donc en plein drop. `view` : recul de la caméra pendant la course. La voiture (`voiture_neon_1/2`) est dessinée par `tools/gen_niveau5.py`. `formations` : sur le premier temps d'une mesure (toutes les `everyBars` mesures, `dropEveryBars` pendant un drop), une formation de la liste arrive, à tour de rôle : `wall` (mur avec un trou de 2 places), `v` (V), `snake` (file qui ondule), `turrets` (tireurs alignés). `spread` d'un ennemi : nombre de tirs en éventail pendant les drops. Sans section `race`, un niveau commence normalement.
