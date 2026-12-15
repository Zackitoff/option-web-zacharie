/* ==========================================================================
   CHARGEMENT DES DONNÉES (dossier data/, fichiers JSON)
   Au démarrage, chaque fichier est lu puis rangé dans G.CONFIG (et G.ASSETS)
   pour que le reste du jeu n'ait pas à savoir d'où viennent les valeurs.

   Attention : un navigateur refuse de lire des fichiers JSON quand le jeu
   est ouvert par double-clic (adresse file://). Il faut passer par un petit
   serveur : lancer-jeu.bat (Windows), ou n'importe quel hébergement web.
   ========================================================================== */
G.data = {
  files: {
    weapons: 'data/weapons.json',
    cards: 'data/cards.json',
    enemies: 'data/enemies.json',
    waves: 'data/waves.json',
    bosses: 'data/bosses.json',
    items: 'data/items.json',
    audio: 'data/audio.json',
    assets: 'data/assets.json',
    story: 'data/story.json',
    level2: 'data/niveau2.json', // niveau 2 : seulement ce qui change (voir js/core/levels.js)
    level3: 'data/niveau3.json', // niveau 3 : le sanctuaire du trône
    level4: 'data/niveau4.json', // niveau 4 : la forêt en flammes (mode ultra)
    level5: 'data/niveau5.json', // niveau 5 bonus : néon (une vague calée sur la musique)
  },

  async load() {
    const entries = await Promise.all(Object.entries(this.files).map(async ([key, url]) => {
      let response;
      try {
        response = await fetch(G.versioned(url), { cache: 'no-cache' });
      } catch (err) {
        throw new Error(`Impossible de lire ${url}.`);
      }
      if (!response.ok) throw new Error(`Fichier introuvable : ${url} (${response.status}).`);
      const text = await response.text();
      try {
        return [key, JSON.parse(text)];
      } catch (err) {
        // Erreur de syntaxe dans un JSON (virgule en trop, guillemet oublié…).
        throw new Error(`Erreur dans ${url} : ${err.message}`);
      }
    }));
    const d = Object.fromEntries(entries);

    const C = G.CONFIG;
    C.weapons = d.weapons;
    C.levelUp = d.cards.levelUp;
    C.stats = d.cards.stats;
    C.healCard = d.cards.heal;
    C.enemies = d.enemies;
    C.waves = d.waves;
    C.bosses = d.bosses.bosses;
    C.bossPatterns = d.bosses.patterns;
    C.bossTransition = d.bosses.transition;
    C.items = d.items;
    C.audio = d.audio;
    C.story = d.story;
    G.ASSETS = d.assets;
    G.levels.init([d.level2, d.level3, d.level4, d.level5]);
  },

  /* Message affiché à la place du jeu si les données ne se chargent pas. */
  explain(err) {
    const el = document.getElementById('message');
    const local = location.protocol === 'file:';
    el.textContent = local
      ? 'Le jeu doit être lancé avec lancer-jeu.bat\n(ou depuis un serveur web) :\nle navigateur bloque les fichiers JSON\nquand on ouvre index.html par double-clic.'
      : `Les données du jeu n'ont pas pu être chargées.\n${err.message}`;
    el.hidden = false;
    console.error('[data]', err);
  },
};
