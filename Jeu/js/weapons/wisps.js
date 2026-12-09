/* ==========================================================================
   FEUX FOLLETS
   « count » petits esprits lumineux flottent autour du joueur. Dès qu'un
   ennemi est à moins de « seekRange », un feu follet fonce dessus (vitesse
   « speed ») et explose au contact : dégâts + recul dans « radius ».
   Il réapparaît près du joueur après « cooldown » secondes (accéléré par la
   statistique de vitesse d'attaque).
   Rendu : lueur cyan additive, cœur blanc qui scintille, traînée de pixels.
   ========================================================================== */
G.Wisps = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.wisps = [];
    this.pops = []; // explosions (effet)
    this.time = 0;
    this.sync();
  }

  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  /* Ajoute les feux follets gagnés en montant de niveau. */
  sync() {
    while (this.wisps.length < this.stats.count) {
      this.wisps.push({
        state: 'spawn', t: 0, x: this.owner.x, y: this.owner.y,
        target: null, trail: [], phase: Math.random() * Math.PI * 2,
      });
    }
  }

  levelUp() {
    const ok = super.levelUp();
    this.sync();
    return ok;
  }

  /* Place au repos : en cercle autour du joueur, avec un léger flottement. */
  homePos(i) {
    const o = this.owner;
    const n = this.wisps.length;
    const a = this.time * 1.2 + (i / n) * Math.PI * 2;
    const r = this.cfg.orbitRadius;
    return {
      x: o.x + Math.cos(a) * r,
      y: o.y - 10 + Math.sin(a) * r * 0.5 + Math.sin(this.time * 3 + i) * 2,
    };
  }

  update(dt, game) {
    this.time += dt;
    const s = this.stats;
    this.wisps.forEach((w, i) => {
      w.t += dt;
      w.trail.push(w.x, w.y);
      if (w.trail.length > 10) w.trail.splice(0, 2);
      switch (w.state) {
        case 'dead':
          w.trail.length = 0;
          if (w.t >= this.cooldown) {
            w.state = 'spawn';
            w.t = 0;
            const h = this.homePos(i);
            w.x = h.x;
            w.y = h.y;
          }
          break;
        case 'spawn':
        case 'idle': {
          if (w.state === 'spawn' && w.t >= 0.3) w.state = 'idle';
          const h = this.homePos(i);
          const k = 1 - Math.exp(-10 * dt);
          w.x += (h.x - w.x) * k;
          w.y += (h.y - w.y) * k;
          if (w.state === 'idle') {
            const e = this.pickTarget(game, w);
            if (e) {
              w.state = 'dash';
              w.target = e;
            }
          }
          break;
        }
        case 'dash': {
          let e = w.target;
          if (!e || !e.alive) e = w.target = this.pickTarget(game, w);
          if (!e) {
            w.state = 'idle';
            break;
          }
          const dx = e.x - w.x;
          const dy = e.y - w.y;
          const d = Math.hypot(dx, dy) || 1;
          const step = s.speed * dt;
          if (d <= e.radius + 2 || step >= d) {
            this.explode(w, game);
          } else {
            w.x += (dx / d) * step;
            w.y += (dy / d) * step;
          }
          break;
        }
        default:
          break;
      }
    });
    for (let i = this.pops.length - 1; i >= 0; i--) {
      this.pops[i].t += dt;
      if (this.pops[i].t >= 0.3) this.pops.splice(i, 1);
    }
  }

  /* Ennemi le plus proche du joueur à portée, en évitant ceux déjà visés. */
  pickTarget(game, self) {
    const o = this.owner;
    const range = this.stats.seekRange;
    let best = null;
    let bestD = Infinity;
    for (const e of game.queryEnemies(o.x, o.y, range)) {
      if (!e.alive) continue;
      if (this.wisps.some((w) => w !== self && w.state === 'dash' && w.target === e)) continue;
      const d = Math.hypot(e.x - o.x, e.y - o.y);
      if (d <= range && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best || game.findNearestEnemy(o.x, o.y, range);
  }

  explode(w, game) {
    const r = this.range;
    const kb = this.stats.knockback;
    for (const e of game.queryEnemies(w.x, w.y, r)) {
      if (!e.alive) continue;
      const dx = e.x - w.x;
      const dy = e.y - w.y;
      const d = Math.hypot(dx, dy);
      if (d > r + e.radius) continue;
      e.takeDamage(this.damage, d ? (dx / d) * kb : 0, d ? (dy / d) * kb : 0, game);
    }
    game.effects.burst(w.x, w.y, '#5fcde4', 6);
    this.pops.push({ x: w.x, y: w.y, r, t: 0 });
    G.sfx.play('wisps');
    w.state = 'dead';
    w.t = 0;
    w.target = null;
  }

  /* Au-dessus des personnages : les esprits flottent. */
  draw(ctx, game) {
    ctx.globalCompositeOperation = 'lighter';
    for (const w of this.wisps) {
      if (w.state === 'dead') continue;
      const appear = w.state === 'spawn' ? Math.min(1, w.t / 0.3) : 1;
      // Traînée.
      ctx.fillStyle = '#5fcde4';
      const n = w.trail.length / 2;
      for (let i = 0; i < n; i++) {
        ctx.globalAlpha = 0.35 * appear * ((i + 1) / n);
        ctx.fillRect(Math.round(w.trail[i * 2]), Math.round(w.trail[i * 2 + 1]), 1, 1);
      }
      const x = Math.round(w.x);
      const y = Math.round(w.y);
      const flick = 0.8 + 0.2 * Math.sin(this.time * 14 + w.phase);
      ctx.globalAlpha = 0.55 * appear * flick;
      ctx.drawImage(game.ambience.halo('#5fcde4', 7), x - 7, y - 7);
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const w of this.wisps) {
      if (w.state === 'dead') continue;
      const x = Math.round(w.x);
      const y = Math.round(w.y);
      ctx.globalAlpha = w.state === 'spawn' ? Math.min(1, w.t / 0.3) : 1;
      // Flamme : base cyan 3×3, pointe en haut, cœur blanc.
      ctx.fillStyle = '#5fcde4';
      ctx.fillRect(x - 1, y - 1, 3, 3);
      ctx.fillRect(x, y - 3, 1, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x, y, 1, 1);
      if (Math.sin(this.time * 9 + w.phase) > 0) ctx.fillRect(x, y - 1, 1, 1);
    }
    // Petites explosions : anneau cyan.
    for (const p of this.pops) {
      const k = p.t / 0.3;
      const rr = Math.round(p.r * (0.5 + 0.6 * k));
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = k < 0.4 ? '#ffffff' : '#5fcde4';
      const steps = Math.max(12, rr * 4);
      for (let i = 0; i < steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ctx.fillRect(Math.round(p.x + Math.cos(a) * rr), Math.round(p.y + Math.sin(a) * rr), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }
};

G.registerWeapon('wisps', G.Wisps);
