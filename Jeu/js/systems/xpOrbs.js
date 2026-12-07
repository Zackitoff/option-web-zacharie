/* Cristaux d'expérience.
   - lâchés par les ennemis à leur mort (valeur = xp de l'ennemi) ;
   - attirés par le joueur quand il passe à moins de son rayon de collecte ;
   - recyclés (pool) ; au-delà de maxOrbs, un nouveau cristal fusionne avec
     le plus proche, pour garder le jeu fluide. */
G.XpOrbSystem = class {
  constructor() {
    this.cfg = G.CONFIG.xp;
    this.list = [];
    this.pool = [];
  }

  clear() {
    while (this.list.length) this.pool.push(this.list.pop());
  }

  tier(value) {
    let t = this.cfg.tiers[0];
    for (const x of this.cfg.tiers) if (value >= x.min) t = x;
    return t;
  }

  spawn(x, y, value) {
    if (this.list.length >= this.cfg.maxOrbs) {
      // Fusion avec le cristal le plus proche.
      let best = this.list[0];
      let bestD = Infinity;
      for (const o of this.list) {
        const d = (o.x - x) ** 2 + (o.y - y) ** 2;
        if (d < bestD) { bestD = d; best = o; }
      }
      best.value += value;
      return;
    }
    const o = this.pool.pop() || {};
    const a = Math.random() * Math.PI * 2;
    o.x = o.prevX = x;
    o.y = o.prevY = y;
    o.vx = Math.cos(a) * 30; // petit éclatement à l'apparition
    o.vy = Math.sin(a) * 30;
    o.value = value;
    o.attracted = false;
    o.speed = 0;
    o.t = Math.random() * 6;
    o.alive = true;
    this.list.push(o);
  }

  /* Tous les cristaux filent vers le joueur (fin de vague). */
  attractAll() {
    for (const o of this.list) {
      if (!o.attracted) { o.attracted = true; o.speed = this.cfg.magnetSpeed; }
    }
  }

  update(dt, game) {
    const p = game.player;
    const cfg = this.cfg;
    const r2 = p.pickupRadius * p.pickupRadius;
    const f = Math.exp(-8 * dt);
    for (const o of this.list) {
      o.prevX = o.x;
      o.prevY = o.y;
      o.t += dt;
      const dx = p.x - o.x;
      const dy = p.y - o.y;
      const d2 = dx * dx + dy * dy;
      if (!o.attracted && d2 < r2) {
        o.attracted = true;
        o.speed = cfg.magnetSpeed;
      }
      if (o.attracted) {
        const d = Math.sqrt(d2) || 1;
        o.speed = Math.min(cfg.magnetMaxSpeed, o.speed + cfg.magnetAccel * dt);
        const step = Math.min(d, o.speed * dt);
        o.x += (dx / d) * step;
        o.y += (dy / d) * step;
        if (d - step < p.radius + 3) {
          o.alive = false;
          p.gainXp(o.value);
          game.effects.burst(p.x, p.y - 4, this.tier(o.value).light, 2);
        }
      } else {
        o.x += o.vx * dt;
        o.y += o.vy * dt;
        o.vx *= f;
        o.vy *= f;
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (!this.list[i].alive) {
        const dead = this.list[i];
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
        this.pool.push(dead);
      }
    }
  }

  /* Losange pixel : haut clair, milieu normal, bas sombre, contour foncé. */
  static diamond(ctx, x, y, size, colorFn) {
    const half = (size - 1) / 2;
    for (let dy = -half; dy <= half; dy++) {
      const w = half - Math.abs(dy);
      ctx.fillStyle = colorFn(dy);
      ctx.fillRect(x - w, y + dy, w * 2 + 1, 1);
    }
  }

  draw(ctx, cam, alpha) {
    for (const o of this.list) {
      if (o.x < cam.x - 8 || o.x > cam.x + cam.w + 8 || o.y < cam.y - 8 || o.y > cam.y + cam.h + 8) continue;
      const t = this.tier(o.value);
      const x = Math.round(G.math.lerp(o.prevX, o.x, alpha));
      // Petit flottement d'un pixel quand le cristal est au sol.
      const bob = !o.attracted && Math.sin(o.t * 4) > 0 ? 1 : 0;
      const y = Math.round(G.math.lerp(o.prevY, o.y, alpha)) - bob;
      G.XpOrbSystem.diamond(ctx, x, y, t.size + 2, () => '#120e1a');
      G.XpOrbSystem.diamond(ctx, x, y, t.size, (dy) => (dy < 0 ? t.light : dy === 0 ? t.base : t.dark));
    }
  }
};
