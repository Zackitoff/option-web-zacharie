/* ==========================================================================
   RUNES SYLVESTRES
   Toutes les « cooldown » secondes, « count » cercles de runes apparaissent
   au sol, au milieu des groupes d'ennemis (à moins de « placeRange »).
   Pendant « duration » secondes, tout ennemi dans le cercle est ralenti
   (vitesse × « slow »). Puis la rune explose : dégâts + recul dans « radius ».
   Rendu pixel art : anneau vert, anneau intérieur pointillé qui tourne,
   glyphes qui orbitent, lueur additive ; flash blanc-vert à l'explosion.
   ========================================================================== */
G.Runes = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.timer = 0.8;
    this.runes = [];
    this.blasts = [];
    this.candidates = [];
  }

  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  update(dt, game) {
    this.timer -= dt;
    if (this.timer <= 0) {
      let placed = 0;
      for (let i = 0; i < this.stats.count && this.runes.length < this.cfg.maxRunes; i++) {
        if (this.place(game)) placed++;
      }
      this.timer = placed ? this.cooldown : 0.3;
    }

    const r = this.range;
    for (let i = this.runes.length - 1; i >= 0; i--) {
      const ru = this.runes[i];
      ru.t += dt;
      // Ralentit tout ce qui est dans le cercle (rafraîchi à chaque image).
      for (const e of game.queryEnemies(ru.x, ru.y, r)) {
        if (!e.alive) continue;
        const dx = e.x - ru.x;
        const dy = e.y - ru.y;
        if (dx * dx + dy * dy <= (r + e.radius) * (r + e.radius)) e.slowDown(this.stats.slow, 0.15);
      }
      if (ru.t >= this.stats.duration) {
        this.explode(ru, game);
        this.runes.splice(i, 1);
      }
    }
    for (let i = this.blasts.length - 1; i >= 0; i--) {
      this.blasts[i].t += dt;
      if (this.blasts[i].t >= 0.4) this.blasts.splice(i, 1);
    }
  }

  /* Pose une rune sur le groupe le plus dense parmi quelques ennemis tirés au
     hasard, en évitant d'empiler deux runes au même endroit. */
  place(game) {
    const o = this.owner;
    const pr = this.stats.placeRange;
    const list = this.candidates;
    list.length = 0;
    for (const e of game.queryEnemies(o.x, o.y, pr)) {
      if (e.alive && Math.hypot(e.x - o.x, e.y - o.y) <= pr) list.push(e);
    }
    if (!list.length) return false;
    const r = this.range;
    let best = null;
    let bestScore = -Infinity;
    for (let i = 0; i < 6; i++) {
      const e = list[Math.floor(Math.random() * list.length)];
      let n = 0;
      for (const other of game.queryEnemies(e.x, e.y, r)) {
        if (other.alive && Math.hypot(other.x - e.x, other.y - e.y) <= r) n++;
      }
      for (const ru of this.runes) if (Math.hypot(ru.x - e.x, ru.y - e.y) < r * 1.5) n -= 6;
      if (n > bestScore) {
        bestScore = n;
        best = e;
      }
    }
    // Pas deux runes l'une sur l'autre : sinon on attend le prochain cycle.
    if (this.runes.some((ru) => Math.hypot(ru.x - best.x, ru.y - best.y) < r)) return false;
    this.runes.push({ x: best.x, y: best.y, t: 0, rot: Math.random() * Math.PI * 2 });
    return true;
  }

  explode(ru, game) {
    const r = this.range;
    const kb = this.stats.knockback;
    for (const e of game.queryEnemies(ru.x, ru.y, r)) {
      if (!e.alive) continue;
      const dx = e.x - ru.x;
      const dy = e.y - ru.y;
      const d = Math.hypot(dx, dy);
      if (d > r + e.radius) continue;
      e.takeDamage(this.damage, d ? (dx / d) * kb : 0, d ? (dy / d) * kb : 0, game);
    }
    game.effects.burst(ru.x, ru.y, '#99e550', 8);
    this.blasts.push({ x: ru.x, y: ru.y, r, t: 0 });
    G.sfx.play('runes');
  }

  /* Tout est au sol, sous les personnages. */
  drawBelow(ctx, game) {
    const dur = this.stats.duration;
    for (const ru of this.runes) {
      const x = Math.round(ru.x);
      const y = Math.round(ru.y);
      const appear = Math.min(1, ru.t / 0.25);
      const r = Math.round(this.range * appear);
      const late = ru.t > dur - 0.5; // va exploser : clignote
      const blink = late && Math.floor(ru.t * 16) % 2 === 0;
      // Lueur.
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 * appear;
      ctx.drawImage(game.ambience.halo('#99e550', r), x - r, y - r);
      ctx.globalCompositeOperation = 'source-over';
      // Anneau extérieur (aplati : vu en perspective).
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = blink ? '#ffffff' : '#6abe30';
      this.ring(ctx, x, y, r, 0, 1);
      // Anneau intérieur pointillé qui tourne.
      ctx.fillStyle = blink ? '#ffffff' : '#99e550';
      this.ring(ctx, x, y, Math.round(r * 0.66), ru.rot + ru.t * 1.5, 2);
      // Glyphes : petites croix qui orbitent dans l'autre sens.
      ctx.fillStyle = '#e8ffa8';
      const glyphs = 5;
      for (let i = 0; i < glyphs; i++) {
        const a = ru.rot - ru.t * 1.1 + (i / glyphs) * Math.PI * 2;
        const gx = Math.round(x + Math.cos(a) * r * 0.84);
        const gy = Math.round(y + Math.sin(a) * r * 0.84 * 0.6);
        ctx.fillRect(gx - 1, gy, 3, 1);
        ctx.fillRect(gx, gy - 1, 1, 3);
      }
      ctx.globalAlpha = 1;
    }
    // Explosion : disque clair qui s'ouvre puis anneau qui s'efface.
    for (const b of this.blasts) {
      const k = b.t / 0.4;
      const rr = Math.round(b.r * (0.6 + 0.5 * k));
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.drawImage(game.ambience.halo('#e8ffa8', rr), Math.round(b.x) - rr, Math.round(b.y) - rr);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.4 ? '#ffffff' : '#99e550';
      this.ring(ctx, Math.round(b.x), Math.round(b.y), rr, 0, 1);
    }
    ctx.globalAlpha = 1;
  }

  /* Cercle de pixels aplati (×0,6 en hauteur) ; every = 2 : un pixel sur deux. */
  ring(ctx, x, y, r, rot, every) {
    const steps = Math.max(12, Math.round(r * 4));
    for (let i = 0; i < steps; i += every) {
      const a = rot + (i / steps) * Math.PI * 2;
      ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r * 0.6), 1, 1);
    }
  }
};

G.registerWeapon('runes', G.Runes);
