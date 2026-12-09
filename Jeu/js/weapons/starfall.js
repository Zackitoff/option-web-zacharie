/* ==========================================================================
   PLUIE D'ÉTOILES
   Toutes les « cooldown » secondes, « count » étoiles filantes visent des
   ennemis tirés au hasard à moins de « targetRange ». Un cercle doré au sol
   annonce l'impact ; l'étoile tombe en diagonale pendant « fallTime »,
   puis explose : dégâts + petit recul dans « radius ».
   Dernier niveau : chaque impact projette « shards » éclats d'étoile qui
   filent en étoile et blessent ce qu'ils traversent.
   ========================================================================== */
G.Starfall = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.timer = 0.5;
    this.stars = [];   // en chute
    this.impacts = []; // anneaux d'impact (effet)
    this.candidates = [];
  }

  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  update(dt, game) {
    this.timer -= dt;
    if (this.timer <= 0) {
      const n = this.launch(game);
      this.timer = n ? this.cooldown : 0.3; // personne à viser : on réessaie bientôt
    }
    const fall = this.stats.fallTime;
    for (let i = this.stars.length - 1; i >= 0; i--) {
      const s = this.stars[i];
      s.t += dt;
      if (s.t >= fall) {
        this.impact(s.tx, s.ty, game);
        this.stars.splice(i, 1);
      }
    }
    for (let i = this.impacts.length - 1; i >= 0; i--) {
      this.impacts[i].t += dt;
      if (this.impacts[i].t >= 0.35) this.impacts.splice(i, 1);
    }
  }

  /* Choisit des cibles différentes parmi les ennemis proches. */
  launch(game) {
    const o = this.owner;
    const tr = this.stats.targetRange;
    const list = this.candidates;
    list.length = 0;
    for (const e of game.queryEnemies(o.x, o.y, tr)) {
      if (e.alive && Math.hypot(e.x - o.x, e.y - o.y) <= tr) list.push(e);
    }
    if (!list.length) return 0;
    const n = Math.min(this.stats.count, this.cfg.maxStars - this.stars.length);
    for (let i = 0; i < n; i++) {
      // Sans cible restante, l'étoile tombe près d'un ennemi déjà visé.
      const k = Math.floor(Math.random() * list.length);
      const e = list[k];
      if (list.length > 1) list.splice(k, 1);
      const tx = e.x + e.moveX * this.stats.fallTime * 0.5 + (Math.random() * 2 - 1) * 4;
      const ty = e.y + e.moveY * this.stats.fallTime * 0.5 + (Math.random() * 2 - 1) * 4;
      this.stars.push({ tx, ty, t: -i * 0.08, seed: Math.random() });
    }
    return n;
  }

  impact(x, y, game) {
    const r = this.range;
    const kb = this.stats.knockback;
    for (const e of game.queryEnemies(x, y, r)) {
      if (!e.alive) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy);
      if (d > r + e.radius) continue;
      e.takeDamage(this.damage, d ? (dx / d) * kb : 0, d ? (dy / d) * kb : 0, game);
    }
    game.effects.burst(x, y, '#fbf236', 6);
    game.effects.burst(x, y, '#ffffff', 3);
    this.impacts.push({ x, y, r, t: 0 });
    game.camera.shake(1, 0.08);
    G.sfx.play('starfall');
    // Éclats (dernier niveau).
    const shards = this.stats.shards || 0;
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < shards; i++) {
      const a = a0 + (i / shards) * Math.PI * 2;
      game.projectiles.spawn({
        team: 'player',
        x, y,
        vx: Math.cos(a) * 140, vy: Math.sin(a) * 140,
        radius: 3,
        damage: Math.max(1, Math.round(this.damage * 0.4)),
        life: 0.45,
        pierce: 2,
        knockback: 30,
        color: '#ffe28a',
        trailLength: 3,
      });
    }
  }

  /* Au sol : cercle d'annonce qui se resserre. */
  drawBelow(ctx) {
    const fall = this.stats.fallTime;
    const r = Math.round(this.range);
    for (const s of this.stars) {
      if (s.t < 0) continue;
      const k = s.t / fall;
      const rr = Math.max(2, Math.round(r * (1.3 - 0.3 * k)));
      ctx.globalAlpha = 0.25 + 0.5 * k;
      ctx.fillStyle = '#ffe28a';
      const x = Math.round(s.tx);
      const y = Math.round(s.ty);
      // Anneau pointillé (une case sur deux), qui tourne.
      const steps = Math.max(12, rr * 3);
      const rot = s.t * 3;
      for (let i = 0; i < steps; i += 2) {
        const a = rot + (i / steps) * Math.PI * 2;
        ctx.fillRect(Math.round(x + Math.cos(a) * rr), Math.round(y + Math.sin(a) * rr * 0.6), 1, 1);
      }
      ctx.fillRect(x - 1, y, 3, 1);
      ctx.fillRect(x, y - 1, 1, 3);
    }
    ctx.globalAlpha = 1;
  }

  /* Étoiles en chute (avec traînée) et anneaux d'impact. */
  draw(ctx, game) {
    const fall = this.stats.fallTime;
    const dx = this.cfg.fallFromX;
    const dy = this.cfg.fallFromY;
    for (const s of this.stars) {
      if (s.t < 0) continue;
      const k = s.t / fall;
      const x = Math.round(s.tx + dx * (1 - k));
      const y = Math.round(s.ty + dy * (1 - k));
      // Traînée : pixels de plus en plus pâles en remontant la trajectoire.
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 1; i <= 6; i++) {
        const tk = Math.max(0, k - i * 0.035);
        ctx.globalAlpha = 0.5 * (1 - i / 7);
        ctx.fillStyle = i < 3 ? '#fff6b0' : '#5fcde4';
        ctx.fillRect(Math.round(s.tx + dx * (1 - tk)), Math.round(s.ty + dy * (1 - tk)), 2, 2);
      }
      ctx.globalAlpha = 0.6;
      ctx.drawImage(game.ambience.halo('#fbf236', 6), x - 6, y - 6);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      // Étoile en croix (5×5), cœur blanc.
      ctx.fillStyle = '#fbf236';
      ctx.fillRect(x - 2, y, 5, 1);
      ctx.fillRect(x, y - 2, 1, 5);
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, 1, 1);
    }
    // Anneau d'impact doré qui s'ouvre et s'efface.
    for (const im of this.impacts) {
      const k = im.t / 0.35;
      const rr = Math.round(im.r * (0.4 + 0.7 * k));
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.5 ? '#ffffff' : '#fbf236';
      const steps = Math.max(16, rr * 4);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ctx.fillRect(Math.round(im.x + Math.cos(a) * rr), Math.round(im.y + Math.sin(a) * rr * 0.7), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
};

G.registerWeapon('starfall', G.Starfall);
