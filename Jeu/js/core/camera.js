/* Caméra qui suit une cible et reste dans les limites de l'arène. */
G.Camera = class {
  constructor() {
    this.x = 0;
    this.y = 0;
    this.w = 0;
    this.h = 0;
    this.shakeTime = 0;
    this.shakeMag = 0;
  }

  shake(magnitude, duration) {
    this.shakeMag = Math.max(this.shakeMag, magnitude);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  update(dt) {
    if (this.shakeTime > 0) this.shakeTime -= dt;
    else this.shakeMag = 0;
  }

  /* Décalage entier (pixel art) à appliquer au rendu pendant un tremblement. */
  shakeOffset() {
    if (this.shakeTime <= 0) return { x: 0, y: 0 };
    const m = this.shakeMag;
    return { x: Math.round((Math.random() * 2 - 1) * m), y: Math.round((Math.random() * 2 - 1) * m) };
  }

  resize(w, h) {
    this.w = w;
    this.h = h;
  }

  follow(tx, ty, arena) {
    const m = G.CONFIG.camera.edgeMargin;
    // Math.floor sur la demi-largeur : le joueur reste sur une position
    // entière à l'écran, sans tremblement d'un pixel.
    this.x = this.axis(tx - Math.floor(this.w / 2), this.w, arena.width, m);
    this.y = this.axis(ty - Math.floor(this.h / 2), this.h, arena.height, m);
  }

  axis(pos, view, size, margin) {
    if (size + margin * 2 <= view) return (size - view) / 2; // arène plus petite que l'écran : on centre
    return G.math.clamp(pos, -margin, size + margin - view);
  }

  /* Utile plus tard pour ne dessiner que ce qui est à l'écran. */
  isVisible(x, y, margin = 32) {
    return x > this.x - margin && x < this.x + this.w + margin
      && y > this.y - margin && y < this.y + this.h + margin;
  }
};
