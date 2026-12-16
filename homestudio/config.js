/* =========================================================
   HOMESTUDIO — CONFIG
   Tout le contenu du site vit ici. Ajouter un objet = ajouter une entrée.

   Script classique (pas un module ES) : index.html s'ouvre directement
   en double-clic (file://) sans erreur CORS.

   Coordonnées (en % de l'image de fond) :
     x, y = coin haut-gauche · w, h = largeur, hauteur
   Calques : 'background' | 'furniture' | 'objects' | 'foreground'
   img     : null = zone transparente sur le fond (ou rectangle coloré sans fond)
             'assets/images/xxx.png' = ton PNG détouré
   css     : (optionnel) style inline appliqué au visuel, ex. 'transform: rotate(-3deg)'
   imgCss  : (optionnel) style appliqué au PNG lui-même, ex. pour l'accorder à la lumière du fond

   Actions des hotspots :
     { type: 'audio', title, tracks: [{ title, src }] }   (ou { src, title } pour une piste)
     { type: 'video', title, src, poster }                 fichier local (<video>)
     { type: 'video', title, embed: 'https://www.youtube-nocookie.com/embed/ID' }
     { type: 'panel', panel: 'cléDansPanels', fx: 'paper' } (fx optionnel)
     { type: 'link',  href: 'https://…', target: '_blank' }

   Options hotspot : egg: true (compte comme easter egg), enabled: false (désactivé),
                     hint: false (pas de point lumineux), spinner: { img } (disque qui tourne)

   Placement : scene.debug = true → contours visibles + coordonnées souris en bas à gauche.
               Maj + glisser sur la scène = mesure une zone, copiée dans le presse-papier.
   ========================================================= */

window.SITE = {
  intro: {
    kicker: 'Zackito',                    // texte alternatif du logo
    logo: 'assets/images/logo.png',       // null = sur-titre texte
    title: 'Bienvenue dans ma chambre',
    button: 'Clique pour entrer',
  },

  scene: {
    ratio: 1408 / 768,   // = largeur / hauteur de ton image de fond (à mettre à jour si elle change)
    overscan: 1.04,      // marge d'exploration : 1.0 = aucune, 1.3 = beaucoup
    ease: 0.035,         // douceur du suivi souris (0.03 = très doux, 0.15 = nerveux)
    background: 'assets/images/background.jpg',       // null = fond CSS de démo
    customCursor: false, // true = curseur rond custom, false = curseur normal
    grain: 0.07,         // grain argentique par-dessus la scène (0 = aucun, 0.15 = fort)
    debug: false,        // true = contours des zones + mesure (Maj + glisser)
  },

  // Facteur de parallaxe par calque (1 = référence).
  // Tant que tout est dans une seule image, fond et objets restent à 1 (sinon les zones glissent).
  // Quand tu auras un fond SANS les objets + des PNG détourés : essaie background 0.9, foreground 1.1.
  layers: {
    background: 1,
    furniture: 1,
    objects: 1,
    foreground: 1.1,
  },

  /* ---------- Décor non cliquable (PNG d'avant-plan, etc.) ---------- */
  // Exemple : { id: 'plante', layer: 'foreground', x: -2, y: 70, w: 12, h: 32, img: 'assets/images/plante.png' }
  decor: [],

  /* ---------- Objets cliquables ---------- */
  hotspots: [
    {
      id: 'vinyl', label: 'Ma musique', layer: 'objects',
      x: 38.16, y: 5.64, w: 8.38, h: 15.33,      // pochette sur l'étagère du haut
      img: 'assets/images/vinyl.webp', color: '#ffb347',
      // Disque caché derrière la pochette, sort et tourne pendant la lecture.
      // x, y, size : en % de l'objet · slide : sortie · tilt : inclinaison pour coller à la perspective
      spinner: { img: 'assets/images/disc.webp', x: 4, y: 13, size: 86, slide: 55, tilt: 'perspective(300px) rotateY(-14deg)' },
      action: {
        type: 'audio', title: 'Ma musique',
        tracks: [
          { title: 'Set My Home On Fire', src: 'assets/audio/set-my-home-on-fire.wav' },
          // { title: 'Titre 02', src: 'assets/audio/music-02.mp3' },
        ],
      },
    },
    {
      id: 'mic', label: 'Mon podcast', layer: 'objects',
      x: 26.8, y: 39.5, w: 8.5, h: 10,           // suspendu au bout du bras
      img: 'assets/images/mic.webp', color: '#5cc8a1',
      imgCss: 'filter: brightness(.85) sepia(.25) saturate(1.2) drop-shadow(0 6px 6px rgba(0,0,0,.45))',
      action: {
        type: 'audio', title: 'Mon podcast',
        tracks: [
          { title: 'Épisode 01', src: 'assets/audio/podcast-01.wav' },
          // { title: 'Épisode 02', src: 'assets/audio/podcast-02.mp3' },
        ],
      },
    },
    {
      id: 'monitor', label: 'Mon doublage', layer: 'objects',
      x: 42.6, y: 31.25, w: 14.3, h: 28,         // entre les enceintes, posé sur le bureau
      // Variante redressée de face : img 'assets/images/monitor-front.webp' avec x: 42.26, y: 35.09, w: 14.91, h: 24.28
      img: 'assets/images/monitor.webp', color: '#6fa8ff',
      imgCss: 'filter: brightness(.8) sepia(.3) saturate(1.3) drop-shadow(0 8px 8px rgba(0,0,0,.5))',
      action: {
        type: 'video', title: 'Mon doublage',
        src: 'assets/video/doublage.mp4', poster: null,
        // embed: 'https://www.youtube-nocookie.com/embed/VIDEO_ID',  // ← remplace src si vidéo en ligne
      },
    },
    {
      id: 'trash', label: 'La poubelle', layer: 'objects',
      x: 44.9, y: 85.3, w: 8.5, h: 11.3,         // sous le bureau (à ajuster selon ton futur PNG)
      img: null, color: '#c9c9d1',
      egg: true,
      action: { type: 'panel', panel: 'unfinished', fx: 'paper' },
    },

    /* ----- Emplacements d'easter eggs (passe enabled à true pour activer) ----- */
    {
      id: 'egg-neon', label: '???', layer: 'objects', enabled: false,
      x: 81.2, y: 30.2, w: 10.4, h: 7.8, img: null, color: '#ff5a5a', egg: true,   // néon STUDIO
      action: { type: 'panel', panel: 'egg-neon' },
    },
    {
      id: 'egg-guitar', label: '???', layer: 'objects', enabled: false,
      x: 87.7, y: 44.3, w: 10.2, h: 45, img: null, color: '#ffb347', egg: true,  // guitare
      action: { type: 'panel', panel: 'egg-guitar' },
    },
    {
      id: 'egg-headphones', label: '???', layer: 'objects', enabled: false,
      x: 10, y: 39.3, w: 6.8, h: 20.5, img: null, color: '#c25cff', egg: true, // casque
      action: { type: 'panel', panel: 'egg-headphones' },
    },
  ],

  /* ---------- Contenus des panneaux ---------- */
  // status : 'abandoned' (Abandonné) | 'paused' (En pause) | 'wip' (En cours)
  // html   : (optionnel) contenu libre affiché sous l'intro
  panels: {
    unfinished: {
      title: 'Projets inachevés',
      intro: 'Tout ce qui a fini à la poubelle… pour l’instant.',
      cards: [
        { title: 'EP lo-fi « Nuits »', desc: '4 maquettes sur 6, le mix attend toujours.', status: 'paused' },
        { title: 'Podcast fiction', desc: 'Pilote écrit, casting jamais lancé.', status: 'abandoned' },
        { title: 'Remix orchestral', desc: 'Trop ambitieux pour mon CPU de l’époque.', status: 'abandoned' },
        { title: 'Court-métrage doublé', desc: 'Il manque deux voix et un week-end.', status: 'paused' },
      ],
    },
    'egg-neon':       { title: 'Secret #2', intro: 'Contenu à définir.' },
    'egg-guitar':     { title: 'Secret #3', intro: 'Contenu à définir.' },
    'egg-headphones': { title: 'Secret #4', intro: 'Contenu à définir.' },
  },
};
