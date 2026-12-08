/* ==========================================================================
   ÉCLAIR EN CHAÎNE
   Toutes les « cooldown » secondes, si un ennemi est à moins de « range »,
   « count » éclairs partent du joueur. Chaque éclair frappe l'ennemi le plus
   proche puis rebondit « chains » fois vers l'ennemi le plus proche pas
   encore touché (à moins de « jumpRange » pixels). Chaque rebond fait
   « falloff » fois les dégâts du précédent (1 = pas de perte).
   Rendu : zigzag pixel bleu clair à cœur blanc (couleurs dans fx.colors), qui crépite (le tracé change
   toutes les « flicker » secondes) puis s'éteint en « life » secondes.
   ========================================================================== */
G.ChainLightning = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.timer = 0.3;
    this.bolts = [];   // éclairs visibles : { pts: [x0, y0, x1, y1, …], t, seed }
    this.boltPool = [];
    this.hitList = [];
  }

  get jumpRange() {
    return this.stats.jumpRange * this.owner.areaMultiplier;
  }

  update(dt, game) {
    for (const b of this.bolts) b.t += dt;
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      if (this.bolts[i].t >= this.cfg.fx.life) {
        this.boltPool.push(this.bolts[i]);
        this.bolts[i] = this.bolts[this.bolts.length - 1];
        this.bolts.pop();
      }
    }

    if (this.timer > 0) {
      this.timer -= dt;
      return;
    }
    const o = this.owner;
    const first = game.findNearestEnemy(o.x, o.y, this.range);
    if (!first) return; // personne à portée : on attend
    this.hitList.length = 0;
    for (let n = 0; n < this.stats.count; n++) {
      // Éclairs suivants : de préférence vers une autre cible de départ.
      const start = n === 0 ? first : this.nearestUnhit(game, o.x, o.y, this.range) || first;
      this.strike(start, game);
    }
    this.timer = this.cooldown;
    G.sfx.play('chainLightning'); // un seul son par salve
    game.effects.burst(o.x, o.y - 6, this.cfg.fx.colors.light, 3);
  }

  /* Ennemi vivant le plus proche de (x, y), pas encore touché par cette salve. */
  nearestUnhit(game, x, y, maxDist) {
    let best = null;
    let bestD = Infinity;
    for (const e of game.queryEnemies(x, y, maxDist)) {
      if (!e.alive || this.hitList.includes(e)) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.radius;
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /* Un éclair : frappe la cible puis rebondit de proche en proche. */
  strike(target, game) {
    const o = this.owner;
    const s = this.stats;
    const bolt = this.boltPool.pop() || { pts: [] };
    bolt.pts.length = 0;
    bolt.t = 0;
    bolt.seed = Math.random() * 1000;
    bolt.pts.push(o.x, o.y - 6);
    let damage = this.damage;
    let cur = target;
    let fromX = o.x;
    let fromY = o.y;
    for (let jump = 0; cur && jump <= s.chains; jump++) {
      this.hitList.push(cur);
      bolt.pts.push(cur.x, cur.y - cur.topOffset * 0.5);
      const dx = cur.x - fromX;
      const dy = cur.y - fromY;
      const d = Math.hypot(dx, dy) || 1;
      const hitX = cur.x;
      const hitY = cur.y;
      cur.takeDamage(Math.max(1, Math.round(damage)), (dx / d) * s.knockback, (dy / d) * s.knockback, game);
      game.effects.burst(hitX, hitY, this.cfg.fx.colors.light, this.cfg.fx.impactSparks);
      fromX = hitX;
      fromY = hitY;
      damage *= s.falloff;
      cur = this.nearestUnhit(game, hitX, hitY, this.jumpRange);
    }
    this.bolts.push(bolt);
  }

  /* ---------- Rendu ---------- */

  draw(ctx, game) {
    const fx = this.cfg.fx;
    const m = fx.colors;
    for (const b of this.bolts) {
      const fade = b.t / fx.life; // 0 → 1
      // Le tracé change à chaque « flicker » : l'éclair crépite.
      let seed = b.seed + Math.floor(b.t / fx.flicker) * 17;
      const rand = () => {
        seed = (seed * 9301 + 49297) % 233280;
        return seed / 233280;
      };
      const pts = b.pts;
      for (let i = 0; i + 3 < pts.length; i += 2) {
        G.ChainLightning.zigzag(ctx, pts[i], pts[i + 1], pts[i + 2], pts[i + 3], fx, m, fade, rand);
      }
      // Éclat sur chaque ennemi touché : halo bleuté additif et étoile blanche.
      if (fade < 0.5) {
        const hr = fx.haloRadius;
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = fx.haloAlpha * (1 - fade * 2);
        for (let i = 2; i < pts.length; i += 2) {
          ctx.drawImage(game.ambience.halo(fx.haloColor, hr), Math.round(pts[i]) - hr, Math.round(pts[i + 1]) - hr);
        }
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        for (let i = 2; i < pts.length; i += 2) {
          G.LightShot.diamond(ctx, Math.round(pts[i]), Math.round(pts[i + 1]), 2, m.light);
          G.LightShot.diamond(ctx, Math.round(pts[i]), Math.round(pts[i + 1]), 1, m.core);
        }
      }
    }
  }

  /* Segment en zigzag entre deux points : points intermédiaires décalés au hasard. */
  static zigzag(ctx, x0, y0, x1, y1, fx, m, fade, rand) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const steps = Math.max(2, Math.round(len / fx.segment));
    let px = x0;
    let py = y0;
    for (let k = 1; k <= steps; k++) {
      const f = k / steps;
      const off = k === steps ? 0 : (rand() * 2 - 1) * fx.jitter;
      const qx = x0 + dx * f + nx * off;
      const qy = y0 + dy * f + ny * off;
      // Contour doré (épais au début, puis s'amincit), cœur blanc.
      if (fade < 0.6) G.ChainLightning.line(ctx, px + 1, py, qx + 1, qy, m.mid);
      G.ChainLightning.line(ctx, px, py + 1, qx, qy + 1, fade < 0.5 ? m.mid : m.dark);
      G.ChainLightning.line(ctx, px, py, qx, qy, fade < 0.35 ? m.core : m.light);
      px = qx;
      py = qy;
    }
  }

  /* Ligne pixel (1 px, sans anticrénelage). */
  static line(ctx, x0, y0, x1, y1, color) {
    ctx.fillStyle = color;
    x0 = Math.round(x0); y0 = Math.round(y0);
    x1 = Math.round(x1); y1 = Math.round(y1);
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) || 1;
    for (let i = 0; i <= n; i++) {
      ctx.fillRect(Math.round(x0 + ((x1 - x0) * i) / n), Math.round(y0 + ((y1 - y0) * i) / n), 1, 1);
    }
  }
};

G.registerWeapon('chainLightning', G.ChainLightning);
