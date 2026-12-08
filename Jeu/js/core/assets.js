/* Chargement des images.
   Une image manquante ne bloque pas le jeu : get() renvoie null et l'entité
   dessine son placeholder (carré ou rond de couleur). */
G.assets = {
  images: {},

  load(manifest) {
    const jobs = Object.entries(manifest).map(([key, src]) => new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { this.images[key] = img; resolve(); };
      img.onerror = () => {
        console.warn(`[assets] Image introuvable : ${src} → placeholder utilisé`);
        this.images[key] = null;
        resolve();
      };
      img.src = G.versioned(src);
    }));
    return Promise.all(jobs);
  },

  skin: {}, // image de remplacement selon le niveau (voir js/core/levels.js)

  get(key) {
    const alt = this.skin[key];
    return (alt && this.images[alt]) || this.images[key] || null;
  },
};
