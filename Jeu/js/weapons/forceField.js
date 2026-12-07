/* ==========================================================================
   CHAMP DE FORCE (arme magique)
   Cycle automatique :
     active   → la bulle est déployée « duration » secondes : toutes les
                « tickInterval » secondes elle blesse et repousse les ennemis
                qui la touchent, et réduit les dégâts reçus de « protection » ;
     cooldown → la bulle est éteinte « cooldown » secondes, puis se redéploie.
   Rendu 100 % pixel art, en couleurs pleines (+ un léger éclat additif) avec la palette
   G.CONFIG.magic (reprise par les projectiles de lumière) :
     - sous les personnages : disque lumineux en paliers (drawBelow) ;
     - au-dessus : anneau pixelisé avec segments brillants qui tournent,
       runes en orbite, onde à chaque impact (draw).
   ========================================================================== */
G.ForceField = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.state = 'active';
    this.timer = this.stats.duration;
    this.tickTimer = 0;    // 0 : frappe dès le déploiement
    this.open = 0;         // 0 = fermé, 1 = déployé (animation d'ouverture / fermeture)
    this.time = 0;         // horloge de l'animation
    this.pulse = 0;        // éclat de l'anneau après un impact
    this.ringCache = new Map();
    G.sfx.play('forceFieldOn'); // première apparition (arme obtenue)
  }

  /* Rayon effectif (agrandi par la statistique « zone » du joueur). */
  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  get cooldown() {
    return Math.max(this.cfg.minCooldown, this.stats.cooldown / this.owner.attackSpeedMultiplier);
  }

  get active() {
    return this.state === 'active';
  }

  /* Réduction de dégâts (0.2 = −20 %) lue par player.takeDamage. */
  damageReduction() {
    return this.active ? this.stats.protection : 0;
  }

  update(dt, game) {
    this.time += dt;
    const fx = G.CONFIG.magic.anim;
    if (this.pulse > 0) this.pulse -= dt;
    this.open = this.active
      ? Math.min(1, this.open + dt / fx.openTime)
      : Math.max(0, this.open - dt / fx.closeTime);

    this.timer -= dt;
    if (this.active) {
      this.tickTimer -= dt;
      if (this.tickTimer <= 0) {
        this.tickTimer = this.stats.tickInterval;
        this.hit(game);
      }
      if (this.timer <= 0) {
        this.state = 'cooldown';
        this.timer = this.cooldown;
      }
    } else if (this.timer <= 0) {
      this.state = 'active';
      G.sfx.play('forceFieldOn');
      this.timer = this.stats.duration;
      this.tickTimer = 0;
    }
  }

  hit(game) {
    const o = this.owner;
    const r = this.range * this.open;
    const damage = this.damage;
    const kb = this.stats.knockback;
    let touched = false;
    for (const e of game.queryEnemies(o.x, o.y, r)) {
      if (!e.alive) continue;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d > r + e.radius) continue;
      const nx = d > 0 ? dx / d : 1;
      const ny = d > 0 ? dy / d : 0;
      e.takeDamage(damage, nx * kb, ny * kb, game);
      touched = true;
    }
    if (touched) this.pulse = G.CONFIG.magic.anim.pulseTime;
  }

  /* ---------- Rendu ---------- */

  /* Pixels d'un cercle de rayon r (calculés une fois par rayon). */
  ring(r) {
    let pts = this.ringCache.get(r);
    if (pts) return pts;
    pts = [];
    const seen = new Set();
    const n = Math.max(8, Math.ceil(Math.PI * 2 * r * 1.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.round(Math.cos(a) * r);
      const y = Math.round(Math.sin(a) * r);
      const key = x * 1000 + y;
      if (seen.has(key)) continue;
      seen.add(key);
      pts.push({ x, y, a });
    }
    this.ringCache.set(r, pts);
    return pts;
  }

  center(game) {
    const p = this.owner.renderPos(game.renderAlpha);
    return { x: Math.round(p.x), y: Math.round(p.y) };
  }

  currentRadius() {
    // Ouverture « en marches » : le rayon grandit par paliers de 2 pixels.
    return Math.max(0, Math.round((this.range * this.open) / 2) * 2);
  }

  /* Disque lumineux au sol, sous les personnages. */
  drawBelow(ctx, game) {
    const r = this.currentRadius();
    if (r < 2) return;
    const m = G.CONFIG.magic;
    const c = this.center(game);
    const breathe = 1 + 0.15 * Math.sin(this.time * 4);
    // Voile jaune en couleur pleine (reste jaune même sur les chemins clairs),
    // puis petit éclat additif au centre.
    ctx.fillStyle = m.mid;
    ctx.globalAlpha = 0.13 * breathe;
    G.Ambience.pixelDisc(ctx, c.x, c.y, r);
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = m.dark;
    ctx.globalAlpha = 0.12 * breathe;
    G.Ambience.pixelDisc(ctx, c.x, c.y, Math.round(r * 0.7));
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* Anneau, runes et onde, au-dessus des personnages. */
  draw(ctx, game) {
    const m = G.CONFIG.magic;
    const fx = m.anim;
    const c = this.center(game);
    // Couleurs pleines (pas additives) : le jaune reste lisible sur tous les sols.
    ctx.globalCompositeOperation = 'source-over';

    const r = this.currentRadius();
    if (r >= 2) {
      const rot = this.time * fx.spin;
      const seg = (Math.PI * 2) / fx.segments;
      const glow = this.pulse > 0 ? 1 : 0.85;

      // Anneau : couleur selon la position dans les segments qui tournent.
      for (const p of this.ring(r)) {
        let t = ((p.a - rot) % seg + seg) % seg / seg; // 0..1 dans le segment
        if (t < 0.18) ctx.fillStyle = m.core;
        else if (t < 0.45) ctx.fillStyle = m.light;
        else if (t < 0.8) ctx.fillStyle = m.mid;
        else ctx.fillStyle = m.dark;
        ctx.globalAlpha = glow;
        ctx.fillRect(c.x + p.x, c.y + p.y, 1, 1);
      }
      // Liseré intérieur discret.
      ctx.fillStyle = m.mid;
      ctx.globalAlpha = 0.35;
      for (const p of this.ring(r - 1)) ctx.fillRect(c.x + p.x, c.y + p.y, 1, 1);

      // Runes en orbite (petites croix scintillantes), sens inverse.
      for (let i = 0; i < fx.runes; i++) {
        const a = -this.time * fx.runeSpin + (i / fx.runes) * Math.PI * 2;
        const rx = c.x + Math.round(Math.cos(a) * (r - 4));
        const ry = c.y + Math.round(Math.sin(a) * (r - 4));
        const twinkle = Math.sin(this.time * 6 + i * 1.7) > 0;
        ctx.globalAlpha = 0.9;
        ctx.fillStyle = m.accent;
        ctx.fillRect(rx - 1, ry, 3, 1);
        ctx.fillRect(rx, ry - 1, 1, 3);
        ctx.fillStyle = twinkle ? m.core : m.light;
        ctx.fillRect(rx, ry, 1, 1);
      }

      // Onde d'impact : un second anneau qui s'élargit brièvement.
      if (this.pulse > 0) {
        const k = 1 - this.pulse / fx.pulseTime;
        ctx.fillStyle = m.light;
        ctx.globalAlpha = 0.6 * (1 - k);
        for (const p of this.ring(r + 1 + Math.round(k * 4))) {
          if ((p.x + p.y) & 1) continue; // une case sur deux : effet « pixels »
          ctx.fillRect(c.x + p.x, c.y + p.y, 1, 1);
        }
      }
    }

    // Recharge : petits points qui s'allument un à un sous les pieds.
    if (!this.active && this.open === 0) {
      const progress = 1 - Math.max(0, this.timer) / this.cooldown;
      const n = fx.chargeDots;
      const lit = Math.floor(progress * n);
      const cy = c.y + fx.chargeOffsetY;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 - Math.PI / 2;
        const px = c.x + Math.round(Math.cos(a) * fx.chargeRadius);
        const py = cy + Math.round(Math.sin(a) * fx.chargeRadius * 0.5);
        ctx.fillStyle = i < lit ? m.light : m.dark;
        ctx.globalAlpha = i < lit ? 0.9 : 0.35;
        ctx.fillRect(px, py, 1, 1);
      }
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
};

G.registerWeapon('forceField', G.ForceField);
