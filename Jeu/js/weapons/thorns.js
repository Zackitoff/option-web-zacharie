/* ==========================================================================
   ARMURE D'ÉPINES
   Arme passive, pour rester au cœur de la mêlée :
   - des ronces entourent le joueur : toutes les « tickInterval » secondes,
     chaque ennemi au contact (à moins de « reach » px du bord du joueur)
     prend « damage » ;
   - quand le joueur est touché, les épines jaillissent : « burstDamage »
     + recul à tous les ennemis dans « radius » ;
   - « protection » : réduit les dégâts reçus (en %, comme le champ de force).
   Rendu : couronne de ronces qui tourne lentement sous le joueur ; à
   l'explosion, des épines rouges sortent en étoile.
   ========================================================================== */
G.Thorns = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.tickTimer = 0;
    this.time = 0;
    this.bursts = [];
    this.pricks = []; // petites piqûres au contact (effet)
  }

  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  get burstDamage() {
    return Math.round(this.stats.burstDamage * this.owner.damageMultiplier);
  }

  damageReduction() {
    return this.stats.protection;
  }

  update(dt, game) {
    this.time += dt;
    const o = this.owner;
    this.tickTimer -= dt;
    if (this.tickTimer <= 0) {
      this.tickTimer = this.stats.tickInterval;
      const reach = this.stats.reach;
      for (const e of game.queryEnemies(o.x, o.y, o.radius + reach)) {
        if (!e.alive) continue;
        const d = Math.hypot(e.x - o.x, e.y - o.y);
        if (d > o.radius + e.radius + reach) continue;
        e.takeDamage(this.damage, 0, 0, game);
        this.pricks.push({ x: (e.x + o.x) / 2, y: (e.y + o.y) / 2 - 4, t: 0 });
      }
    }
    this.age(this.bursts, dt, 0.35);
    this.age(this.pricks, dt, 0.2);
  }

  /* Appelé par le joueur quand il encaisse un coup. */
  onPlayerHit(source, amount, game) {
    const o = this.owner;
    const r = this.range;
    const kb = this.stats.knockback;
    for (const e of game.queryEnemies(o.x, o.y, r)) {
      if (!e.alive) continue;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d > r + e.radius) continue;
      e.takeDamage(this.burstDamage, d ? (dx / d) * kb : 0, d ? (dy / d) * kb : 0, game);
    }
    this.bursts.push({ r, t: 0, rot: Math.random() * Math.PI });
    G.sfx.play('thorns');
  }

  age(list, dt, life) {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].t += dt;
      if (list[i].t >= life) list.splice(i, 1);
    }
  }

  /* Couronne de ronces au sol, autour des pieds. */
  drawBelow(ctx, game) {
    const o = this.owner;
    const p = o.renderPos(game.renderAlpha);
    const x = Math.round(p.x);
    const s = o.cfg.sprite;
    const y = Math.round(p.y + s.height - s.anchorY - 3); // au niveau des pieds
    const r = o.radius + 6;
    const n = 18;
    for (let i = 0; i < n; i++) {
      const a = this.time * 0.6 + (i / n) * Math.PI * 2;
      const px = Math.round(x + Math.cos(a) * r);
      const py = Math.round(y + Math.sin(a) * r * 0.5);
      ctx.fillStyle = i % 2 ? '#4b692f' : '#6abe30';
      ctx.fillRect(px - 1, py, 3, 1);
      ctx.fillRect(px, py - 1, 1, 1);
      if (i % 3 === 0) {
        // Épine qui pointe vers l'extérieur.
        ctx.fillStyle = '#d95763';
        ctx.fillRect(Math.round(x + Math.cos(a) * (r + 2)), Math.round(y + Math.sin(a) * (r + 2) * 0.5), 1, 1);
      }
    }
  }

  /* Épines qui jaillissent en étoile, piqûres au contact. */
  draw(ctx, game) {
    const o = this.owner;
    const p = o.renderPos(game.renderAlpha);
    for (const b of this.bursts) {
      const k = b.t / 0.35;
      const spikes = 12;
      ctx.globalAlpha = 1 - k * 0.7;
      for (let i = 0; i < spikes; i++) {
        const a = b.rot + (i / spikes) * Math.PI * 2;
        const len = b.r * Math.min(1, k * 3);
        // Épine : trait vert, pointe rouge.
        for (let s = 8; s < len; s += 2) {
          ctx.fillStyle = s > len - 4 ? '#d95763' : '#6abe30';
          ctx.fillRect(Math.round(p.x + Math.cos(a) * s), Math.round(p.y - 6 + Math.sin(a) * s * 0.7), 1, 1);
        }
      }
    }
    ctx.fillStyle = '#d95763';
    for (const pr of this.pricks) {
      ctx.globalAlpha = 1 - pr.t / 0.2;
      ctx.fillRect(Math.round(pr.x) - 1, Math.round(pr.y), 3, 1);
      ctx.fillRect(Math.round(pr.x), Math.round(pr.y) - 1, 1, 3);
    }
    ctx.globalAlpha = 1;
  }
};

G.registerWeapon('thorns', G.Thorns);
