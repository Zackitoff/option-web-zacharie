/* Projectiles des ennemis et du joueur.
   team = 'enemy'  → touche le joueur ;
   team = 'player' → touche les ennemis, en traverse « pierce » de plus,
                     sans jamais toucher deux fois le même.
   drawFn (optionnel) : fonction de dessin propre à une arme.
   Objets recyclés et nombre plafonné. */
G.ProjectileSystem = class {
  constructor() {
    this.list = [];
    this.pool = [];
    this.max = G.CONFIG.projectiles.max;
  }

  spawn(props) {
    if (this.list.length >= this.max) return null;
    const p = this.pool.pop() || {};
    p.team = 'enemy';
    p.radius = 2;
    p.damage = 1;
    p.life = 2;
    p.color = '#ffffff';
    p.onHit = null;
    p.trailLength = 0;
    p.pierce = 0;
    p.knockback = 0;
    p.drawFn = null;
    p.hits = p.hits || [];   // ennemis déjà touchés (réutilisé)
    p.hits.length = 0;
    p.trail = p.trail || []; // positions précédentes (traînée)
    p.trail.length = 0;
    Object.assign(p, props);
    p.prevX = p.x;
    p.prevY = p.y;
    p.t = 0;
    p.alive = true;
    this.list.push(p);
    return p;
  }

  clear() {
    while (this.list.length) this.pool.push(this.list.pop());
  }

  /* Supprime seulement les projectiles d'une équipe ('enemy' ou 'player'). */
  clearTeam(team) {
    for (const p of this.list) if (p.team === team) p.alive = false;
  }

  update(dt, game) {
    const pl = game.player;
    const a = game.arena;
    for (const p of this.list) {
      p.prevX = p.x;
      p.prevY = p.y;
      if (p.trailLength) {
        p.trail.push(p.x, p.y);
        if (p.trail.length > p.trailLength * 2) p.trail.splice(0, 2);
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.t += dt;
      if (p.t >= p.life || p.x < -8 || p.y < -8 || p.x > a.width + 8 || p.y > a.height + 8) {
        p.alive = false;
        continue;
      }
      if (p.team === 'enemy') {
        const dx = p.x - pl.x;
        const dy = p.y - pl.y;
        const r = p.radius + pl.radius;
        if (dx * dx + dy * dy < r * r && pl.takeDamage(p.damage, game)) {
          p.alive = false;
          game.effects.burst(p.x, p.y, p.color, 4);
        }
      } else {
        this.hitEnemies(p, game);
      }
    }
    // Retrait des projectiles terminés (par échange, sans décaler le tableau).
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (!this.list[i].alive) {
        const dead = this.list[i];
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
        this.pool.push(dead);
      }
    }
  }

  hitEnemies(p, game) {
    for (const e of game.queryEnemies(p.x, p.y, p.radius)) {
      if (!e.alive || p.hits.includes(e.id)) continue;
      const dx = e.x - p.x;
      const dy = e.y - p.y;
      const r = p.radius + e.radius;
      if (dx * dx + dy * dy >= r * r) continue;
      p.hits.push(e.id);
      const sp = Math.hypot(p.vx, p.vy) || 1;
      e.takeDamage(p.damage, (p.vx / sp) * p.knockback, (p.vy / sp) * p.knockback, game);
      if (p.onHit) p.onHit(p, game);
      if (p.hits.length > p.pierce) {
        p.alive = false;
        return;
      }
    }
  }

  draw(ctx, alpha, game) {
    for (const p of this.list) {
      const x = Math.round(G.math.lerp(p.prevX, p.x, alpha));
      const y = Math.round(G.math.lerp(p.prevY, p.y, alpha));
      if (p.drawFn) {
        p.drawFn(ctx, p, x, y, game);
        continue;
      }
      const r = Math.round(p.radius);
      // Croix pixel + cœur clair : lisible sans effet lissé.
      ctx.fillStyle = p.color;
      ctx.fillRect(x - r, y - r + 1, r * 2, r * 2 - 2);
      ctx.fillRect(x - r + 1, y - r, r * 2 - 2, r * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(x - 1, y - 1, 2, 2);
    }
  }
};
