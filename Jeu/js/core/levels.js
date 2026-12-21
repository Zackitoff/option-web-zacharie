/* ==========================================================================
   NIVEAUX
   Le niveau 1 est le jeu de base (data/*.json, js/config.js).
   Un niveau suivant (ex. data/niveau2.json) ne contient QUE ce qui change :
   ses sections remplacent ou complètent celles du niveau 1.
     - un objet est fusionné clé par clé (on peut ne changer qu'une couleur) ;
     - une liste (vagues, boss, répliques…) remplace entièrement l'ancienne.
   « skins » : remplace une image par une autre (ex. floor_0 → floor_0_vert),
   sans toucher au code qui les dessine.
   Niveau débloqué en battant le précédent ; mémorisé (localStorage).
   ========================================================================== */
G.levels = {
  // Sections de G.CONFIG qu'un niveau peut modifier.
  SECTIONS: ['display', 'arena', 'enemies', 'waves', 'bosses', 'bossPatterns', 'story', 'ui', 'altar', 'hardcore', 'frenzy', 'race', 'items'],
  base: null,     // copie des sections du niveau 1
  list: [],       // [niveau 1, niveau 2, …]
  current: 1,

  /* extra : les fichiers des niveaux suivants, dans l'ordre. */
  init(extra) {
    const C = G.CONFIG;
    this.base = {};
    for (const s of this.SECTIONS) this.base[s] = structuredClone(C[s]);
    this.list = [{ name: C.ui.levelName || 'Niveau 1' }, ...extra.filter(Boolean)];
  },

  get count() {
    return this.list.length;
  },

  /* En local (localhost, 127.0.0.1) : tous les niveaux sont ouverts, pour tester. */
  get devMode() {
    return ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
  },

  /* Plus haut niveau débloqué (1 au début ; tous en local). */
  get unlocked() {
    if (this.devMode) return this.count;
    const n = Number(localStorage.getItem('levelUnlocked')) || 1;
    return Math.max(1, Math.min(this.count, n));
  },

  /* Débloque le niveau n ; renvoie true s'il ne l'était pas encore. */
  unlock(n) {
    if (n > this.count || n <= this.unlocked) return false;
    localStorage.setItem('levelUnlocked', String(n));
    return true;
  },

  /* Dernier niveau choisi dans le menu (reproposé au lancement suivant). */
  get lastChosen() {
    return Math.min(this.unlocked, Number(localStorage.getItem('levelChosen')) || 1);
  },

  /* Met en place le niveau n dans G.CONFIG (le jeu reconstruit ensuite l'arène). */
  apply(n) {
    const level = this.list[n - 1] || {};
    const C = G.CONFIG;
    for (const s of this.SECTIONS) {
      const copy = structuredClone(this.base[s]);
      C[s] = n === 1 || level[s] === undefined ? copy : this.merge(copy, level[s]);
    }
    G.assets.skin = n === 1 ? {} : level.skins || {};
    this.current = n;
    localStorage.setItem('levelChosen', String(n));
  },

  /* Fusion : objets clé par clé, le reste (listes, nombres, textes) remplacé. */
  merge(target, src) {
    const isObj = (v) => v && typeof v === 'object' && !Array.isArray(v);
    if (!isObj(target) || !isObj(src)) return structuredClone(src);
    for (const k of Object.keys(src)) target[k] = this.merge(target[k], src[k]);
    return target;
  },
};
