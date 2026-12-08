/* ==========================================================================
   CONFIGURATION DU JEU
   Réglages techniques et visuels (affichage, arène, joueur, caméra, effets…).
   Le CONTENU du jeu est dans le dossier data/ (fichiers JSON) :
     data/weapons.json  armes et leurs niveaux (cartes d'arme)
     data/cards.json    cartes de level-up (statistiques, soin, tirage)
     data/enemies.json  types d'ennemis et élites
     data/waves.json    déroulement des vagues
     data/bosses.json   boss, leurs phases et leurs attaques
     data/items.json    objets au sol (potions de soin)
     data/audio.json    musique et bruitages (fichiers, volumes, fondus)
     data/assets.json   liste des images (sprites)
   Ils sont chargés au démarrage (js/core/data.js) et rangés dans G.CONFIG,
   comme le reste : les scripts lisent toujours G.CONFIG.
   Voir data/LISEZMOI.md pour le détail de chaque champ.
   ========================================================================== */

window.G = window.G || {};

/* Adresse d'un fichier avec son numéro de version (« ?v=… »), pour que le
   navigateur ne garde pas une vieille copie en cache après une mise en ligne.
   Les numéros sont calculés par tools/version.py (window.FILE_VERSIONS). */
G.versioned = (url) => {
  const v = window.FILE_VERSIONS && window.FILE_VERSIONS[url];
  return v ? `${url}?v=${v}` : url;
};

G.CONFIG = {
  display: {
    // Résolution « logique » de référence. Le jeu est agrandi d'un facteur
    // entier (×2, ×3…) pour garder des pixels nets, et la zone visible
    // s'adapte à la taille de la fenêtre.
    // PLUS CES VALEURS SONT PETITES, PLUS LES PIXELS SONT GROS.
    // 224×126 → ×8 sur un écran 1920×1080 (le héros fait ~256 px de haut).
    baseWidth: 224,
    baseHeight: 126,
    // Écran en hauteur (téléphone debout) : zone de référence « debout ».
    // Sinon le jeu cadrerait sur la largeur et montrerait 4× trop de terrain.
    // 140×224 → ×8 sur un iPhone 15 Pro (on voit ~147×320 pixels de jeu).
    portraitBaseWidth: 140,
    portraitBaseHeight: 224,
    voidColor: '#120e1a', // couleur au-delà de la forêt
  },

  /* ------------------------------------------------------------------------
     ARÈNE : FORÊT ENCHANTÉE
     Le décor est placé au hasard mais toujours de la même façon (seed).
     Change « seed » pour obtenir une autre disposition.
     ------------------------------------------------------------------------ */
  arena: {
    width: 1600,          // zone jouable, en pixels logiques
    height: 1600,
    tileSize: 32,
    border: 96,           // bande de forêt dessinée autour de la zone jouable
    seed: 7,
    fallbackColors: ['#2c2145', '#30244b'], // damier si les tuiles manquent

    // Tuiles de sol : clé d'image → fréquence relative.
    floorTiles: { floor_0: 5, floor_1: 4, floor_2: 3, floor_3: 2, floor_4: 2, floor_5: 1 },
    outsideTile: 'floor_5', // sol sous la lisière d'arbres

    // Chemins violet clair : clairière au centre, grande boucle, sentiers vers les bords.
    paths: {
      colors: {
        edge: '#5d4a8a',    // bordure (transition avec l'herbe)
        base: '#9079c6',
        light: '#a891db',
        dark: '#7b65b0',
        pebble: '#d6c8f5',
      },
      plazaRadius: 74,      // clairière autour du point de départ
      ringRadius: 520,      // grande boucle autour du centre
      ringWidth: 13,
      spokes: 5,            // sentiers qui partent du centre vers les bords
      spokeWidth: 10,
      widthVariation: 0.35, // la largeur varie le long du chemin (0 = constante)
      bulgeEvery: 70,       // élargissements ponctuels (px), pour un tracé organique
      edgeWidth: 3,

      // Lampes le long des chemins.
      lamps: {
        kinds: ['lamp', 'lamp', 'lamp_cyan'], // 2 dorées pour 1 cyan
        spacing: 120,       // distance entre deux lampes sur un chemin
        offset: 7,          // distance au bord du chemin
        plazaCount: 8,      // lampes autour de la clairière
        minDistance: 45,
      },
    },

    // Petits éléments posés à plat sur le sol (on marche dessus).
    groundDecor: {
      count: 320,
      weights: { grass: 6, flowers_pink: 2, flowers_cyan: 2, stones: 2, mushrooms: 2 },
    },
    // Éléments plus hauts, triés en profondeur avec les personnages (pas de collision).
    props: {
      count: 28,
      weights: { bush: 3, stump: 2, crystals: 2 },
    },
    clearRadius: 110,     // zone dégagée autour du point de départ

    // Lisière : rangées d'arbres tout autour de l'arène.
    borderTrees: {
      kinds: ['tree_pink', 'tree_dark'],
      spacing: 26,
      rows: 3,
    },

    // Halo lumineux (pulsant) sous certains éléments.
    lights: {
      mushrooms: { color: '#5ff2d8', radius: 14, alpha: 0.2 },
      crystals: { color: '#c9b5ff', radius: 16, alpha: 0.22 },
      flowers_cyan: { color: '#5ff2d8', radius: 8, alpha: 0.16 },
      flowers_pink: { color: '#e070b8', radius: 8, alpha: 0.16 },
      lamp: { color: '#ffe28a', radius: 26, alpha: 0.3, flicker: true },
      lamp_cyan: { color: '#5ff2d8', radius: 24, alpha: 0.28, flicker: true },
    },

    // Lucioles qui flottent au-dessus de la scène.
    fireflies: {
      count: 260,
      colors: ['#ffe28a', '#ffe28a', '#5ff2d8', '#ffc2e6'],
      speed: 9,            // px/s
      glowRadius: 3,
    },
  },

  player: {
    maxHp: 100,
    speed: 100,           // pixels logiques par seconde
    defense: 0,           // réduction fixe des dégâts subis (utilisée à l'étape 3)
    pickupRadius: 40,     // collecte d'XP (étape 5)
    invulnTime: 0.5,      // invincibilité après un coup (étape 3)
    hitboxRadius: 8,
    showHpBar: true,      // petite barre de vie sous le joueur
    hitColor: '#ff5a5a',  // couleur des dégâts subis

    // Multiplicateurs globaux appliqués à TOUTES les armes (améliorés à l'étape 5).
    damageMultiplier: 1,
    attackSpeedMultiplier: 1,
    areaMultiplier: 1,     // portée / rayon des armes

    startingWeapons: ['sword'],

    sprite: {
      width: 32,
      height: 32,
      anchorX: 16,        // point du sprite placé sur la position du joueur
      anchorY: 18,
      // Le sprite fourni est de face, épée à gauche. On le retourne
      // horizontalement quand le joueur va dans l'autre direction.
      flipWithDirection: true,
      nativeFacing: -1,   // -1 = gauche, 1 = droite
      walkBobPixels: 1,   // petit sautillement pendant la marche (sans déformer le sprite)
      walkBobPeriod: 0.3, // secondes

      // Animations : listes de clés d'images (voir G.ASSETS en bas du fichier).
      // Les frames absentes sont ignorées ; si aucune n'existe, on garde « idle ».
      animations: {
        idle: { frames: ['player_1'], frameDuration: 0.2 },
        // Coup d'épée : élan (2) → coup horizontal (3) → élan (2),
        // puis retour automatique à la frame de repos (1).
        attack: {
          frames: ['player_2', 'player_3', 'player_2'],
          frameDuration: 0.07,
        },
      },
    },
    placeholderColor: '#e8d27a',
  },

  /* Bombes et explosions (pixel art). sprite : clé dans G.ASSETS (null = dessin
     en pixels dans le code, à remplacer par ton sprite plus tard). */
  bombFx: {
    sprite: 'icon_bomb', // ton sprite 16×16 (null = bombe dessinée dans le code)
    sparkX: 4, sparkY: -7, // position de l'étincelle de mèche par rapport au centre du sprite
    body: '#2a2238', shine: '#6a5a8e', fuse: '#c9a25b', spark: '#fff0a8',
    arcHeight: 22,        // hauteur du lancer en cloche (px)
    blinkSpeed: 14,       // clignotement de la mèche avant l'explosion
    explosion: {
      duration: 0.38,     // durée de l'animation (s)
      colors: { core: '#fffbea', hot: '#ffd95e', fire: '#ff8a3d', deep: '#d8443a', smoke: '#4a3a5e' },
      smokePuffs: 7,
      shake: 2,           // tremblement de caméra (px)
      shakeTime: 0.12,
    },
    scorch: { color: '#120e1a', alpha: 0.35, life: 1.6 }, // trace au sol
    maxActive: 40,        // plafond de bombes + explosions en même temps
  },

  /* Palette « magie » partagée par le champ de force et les projectiles
     de lumière (étape 7) : mêmes couleurs, même style lumineux. */
  magic: {
    dark: '#8a6a24',     // jaune clair lumineux (même teinte que les lampes)
    mid: '#ffd95e',
    light: '#fff0a8',
    core: '#fffbea',
    accent: '#ffb85c',
    // Animation du champ de force.
    anim: {
      openTime: 0.15,     // déploiement (s)
      closeTime: 0.2,     // fermeture (s)
      spin: 1.6,          // vitesse de rotation des segments brillants (rad/s)
      segments: 3,        // nombre de segments brillants sur l'anneau
      runes: 4,           // runes en orbite
      runeSpin: 1.1,
      pulseTime: 0.14,    // durée de l'onde après un impact
      chargeDots: 8,      // points de recharge sous les pieds
      chargeRadius: 9,
      chargeOffsetY: 10,
    },
    // Rendu des orbes de lumière.
    shot: {
      bodyRadius: 3,      // losange de 7×7 pixels
      haloRadius: 9,      // halo en paliers autour de l'orbe
      haloAlpha: 0.5,
      trailLength: 5,     // nombre de positions gardées pour la traînée
      sparkleEvery: 0.08, // alternance « + » / « × » de l'étincelle (s)
      impactSparks: 5,
    },
  },

  /* ------------------------------------------------------------------------
     EXPÉRIENCE
     Niveau suivant = base + step × (niveau actuel − 1) points d'XP.
     Chaque ennemi lâche un cristal qui vaut son « xp » (voir enemies.types).
     ------------------------------------------------------------------------ */
  xp: {
    base: 5,
    step: 4,
    magnetSpeed: 70,       // vitesse de départ quand un cristal est attiré (px/s)
    magnetAccel: 600,      // accélération vers le joueur (px/s²)
    magnetMaxSpeed: 420,
    maxOrbs: 300,          // au-delà, les nouveaux cristaux fusionnent avec un existant
    // Apparence selon la valeur du cristal.
    tiers: [
      { min: 1, size: 3, light: '#c4fff3', base: '#5ff2d8', dark: '#2c8c98' },
      { min: 4, size: 5, light: '#ffc2e6', base: '#e070b8', dark: '#8a3a78' },
      { min: 15, size: 7, light: '#fff3c4', base: '#ffe28a', dark: '#c99a3c' },
    ],
  },

  /* Effets visuels (avec plafonds pour garder le jeu fluide). */
  effects: {
    hitFlashTime: 0.08,
    damageNumberLife: 0.6,
    damageNumberRise: 14,
    damageNumberColor: '#ffffff',
    maxDamageNumbers: 80,
    sparkCount: 4,
    sparkLife: 0.22,
    sparkSpeed: 70,
    sparkColor: '#fff4c2',
    maxSparks: 300,
  },

  input: {
    gamepadDeadzone: 0.2,
    touchJoystickRadius: 28,   // en pixels logiques
    touchDeadzone: 0.15,       // fraction du rayon
    showTouchJoystick: false,  // true : dessine le joystick sous le doigt
  },

  projectiles: {
    max: 500,
  },

  camera: {
    edgeMargin: 56,          // montre un peu de la lisière au bord de l'arène
    hitShake: 2,              // pixels, quand le joueur est touché
    hitShakeTime: 0.15,

    // Dézoom progressif : la zone visible grandit au fil de la partie.
    // Facteur de vue = 1 + perWave × (vagues écoulées) (+ bossExtra pendant un boss), plafonné à max.
    // Le zoom reste un multiple entier (pixels nets) : il change par crans,
    // avec une courte transition fluide. Ex. sur 1920×1080 : ×8 → ×7 → ×6.
    zoom: {
      enabled: true,
      perWave: 0.15,
      bossExtra: 0.1,
      max: 1.5,
      transitionTime: 0.8,   // secondes
    },
  },

  /* Zones dangereuses annoncées au sol (attaques de boss). */
  hazards: {
    warnColor: '#d8443a',
    edgeColor: '#ff8a6b',
    impactColor: '#fff0d8',
    impactTime: 0.15,
    chargeColor: '#ff8a6b',
  },

  /* Interface : titres, écrans et HUD. */
  ui: {
    title: 'THORN PRINCESS',
    subtitle: 'Survis à 3 vagues et terrasse leurs gardiens.',
    heartIcon: 'icon_vitality',   // sprite devant la barre de PV
    inputDelay: 0.25,             // délai avant de pouvoir valider un menu (s)
    endScreenDelay: 1.2,          // délai entre la mort / la victoire et l'écran de fin (s)
    pauseKeys: ['Escape', 'KeyP'],
    pausePadButton: 9,            // bouton Start de la manette
    pauseOnBlur: true,            // pause automatique si on change d'onglet
    hpWarnRatio: 0.5,             // barre de PV orange sous 50 %
    hpDangerRatio: 0.25,          // rouge et clignotante sous 25 %
    hpColors: { ok: '#5dd85d', warn: '#ffb347', danger: '#e04848' },
    levelName: 'La forêt enchantée', // nom du niveau 1 (les suivants : data/niveau2.json…)
    victoryTitle: 'VICTOIRE !',
    victorySub: 'Les trois gardiens sont tombés. La forêt est sauvée.',
    defeatTitle: 'DÉFAITE',
    defeatSub: 'La forêt a eu raison de toi… Réessaie !',
  },

  debug: {
    enabledAtStart: false,     // F3 pour afficher / masquer
    showHitboxes: true,        // hitboxes + zone du coup d'épée
    levelUpKey: 'F4',          // monte l'épée d'un niveau
    burstKey: 'F6',            // fait apparaître 50 ennemis d'un coup (test de charge)
    godModeKey: 'F7',          // joueur invincible
    skipKey: 'F8',             // passe à la phase suivante de la vague
    levelKey: 'F9',            // gagne un niveau tout de suite
    unlockKey: 'F2',           // débloque la prochaine arme non possédée
  },
};
