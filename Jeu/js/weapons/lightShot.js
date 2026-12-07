/* ==========================================================================
   PROJECTILES DE LUMIÈRE
   Toutes les « cooldown » secondes, si un ennemi est à portée, une salve de
   « count » orbes part (un orbe toutes les « volleyDelay » secondes). Chaque
   orbe vise un ennemi différent (les plus proches d'abord) ; s'il y a moins
   d'ennemis que d'orbes, les orbes restants visent à nouveau les plus proches.
   Un orbe traverse « pierce » ennemis de plus avant de s'éteindre.
   Même langage visuel que le champ de force (G.CONFIG.magic) :
   losange pixel jaune clair (7×7), cœur blanc, étincelle orangée qui scintille,
   traînée en paliers et halo additif en escalier.
   ========================================================================== */
G.LightShot = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.timer = 0;
    this.queue = [];      // cibles des orbes restant à tirer dans la salve
    this.volleyTimer = 0;
    this.targetBuffer = [];
  }

  update(dt, game) {
    if (this.queue.length) {
      this.volleyTimer -= dt;
      if (this.volleyTimer <= 0) {
        this.fire(this.queue.shift(), game);
        this.volleyTimer = this.cfg.volleyDelay;
      }
      return;
    }
    if (this.timer > 0) {
      this.timer -= dt;
      return;
    }
    const targets = this.pickTargets(game);
    if (!targets.length) return; // personne à portée : on attend
    for (let i = 0; i < this.stats.count; i++) this.queue.push(targets[i % targets.length]);
    this.volleyTimer = 0;
    this.timer = this.cooldown;
  }

  /* Ennemis vivants à portée, du plus proche au plus loin (au plus « count »). */
  pickTargets(game) {
    const o = this.owner;
    const range = this.range;
    const list = this.targetBuffer;
    list.length = 0;
    for (const e of game.queryEnemies(o.x, o.y, range)) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - o.x, e.y - o.y) - e.radius;
      if (d <= range) list.push({ e, d });
    }
    list.sort((a, b) => a.d - b.d);
    const out = [];
    for (let i = 0; i < list.length && out.length < this.stats.count; i++) out.push(list[i].e);
    return out;
  }

  fire(target, game) {
    const o = this.owner;
    // Cible morte entre-temps : on reprend le plus proche.
    if (!target || !target.alive) target = game.findNearestEnemy(o.x, o.y, this.range);
    if (!target) return;
    G.sfx.play('lightShot');
    const s = this.stats;
    // Visée avec un peu d'anticipation sur le déplacement de la cible.
    const d = Math.hypot(target.x - o.x, target.y - o.y);
    const lead = d / s.speed;
    const tx = target.x + target.moveX * lead * 0.5;
    const ty = target.y + target.moveY * lead * 0.5;
    const a = Math.atan2(ty - (o.y - 6), tx - o.x);
    game.projectiles.spawn({
      team: 'player',
      x: o.x,
      y: o.y - 6, // part de la hauteur des mains
      vx: Math.cos(a) * s.speed,
      vy: Math.sin(a) * s.speed,
      radius: s.radius,
      damage: this.damage,
      pierce: s.pierce,
      knockback: s.knockback,
      life: s.life,
      color: G.CONFIG.magic.light,
      trailLength: G.CONFIG.magic.shot.trailLength,
      drawFn: G.LightShot.drawOrb,
      onHit: G.LightShot.onHit,
    });
  }

  /* Petite gerbe de pixels jaunes à l'impact. */
  static onHit(p, game) {
    const m = G.CONFIG.magic;
    game.effects.burst(p.x, p.y, m.light, m.shot.impactSparks);
  }

  /* Dessin d'un orbe (appelé par le système de projectiles). */
  static drawOrb(ctx, p, x, y, game) {
    const m = G.CONFIG.magic;
    const cfg = m.shot;

    // Halo additif en paliers (même technique que les lampes et le champ).
    const hr = cfg.haloRadius;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = cfg.haloAlpha;
    ctx.drawImage(game.ambience.halo(m.mid, hr), x - hr, y - hr);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    // Traînée : de la plus ancienne (sombre, 1 px) à la plus récente (claire, 3 px).
    const tr = p.trail;
    const n = tr.length / 2;
    for (let i = 0; i < n; i++) {
      const k = (i + 1) / n; // 0 → ancien, 1 → récent
      const tx = Math.round(tr[i * 2]);
      const ty = Math.round(tr[i * 2 + 1]);
      if (k > 0.75) G.LightShot.diamond(ctx, tx, ty, 1, m.light);
      else if (k > 0.45) {
        ctx.fillStyle = m.mid;
        ctx.fillRect(tx - 1, ty - 1, 2, 2);
      } else {
        ctx.fillStyle = m.dark;
        ctx.fillRect(tx, ty, 1, 1);
      }
    }

    // Corps : losange 7×7 (bord jaune doré, intérieur jaune pâle, cœur blanc).
    const r = cfg.bodyRadius;
    G.LightShot.diamond(ctx, x, y, r, m.mid);
    G.LightShot.diamond(ctx, x, y, r - 1, m.light);
    G.LightShot.diamond(ctx, x, y, r - 2, m.core);

    // Étincelle qui alterne « + » et « × », comme les runes du champ de force.
    const plus = Math.floor(p.t / cfg.sparkleEvery) % 2 === 0;
    const d = r + 2;
    const dd = r + 1;
    ctx.fillStyle = m.accent;
    if (plus) {
      ctx.fillRect(x, y - d, 1, 1);
      ctx.fillRect(x, y + d, 1, 1);
      ctx.fillRect(x - d, y, 1, 1);
      ctx.fillRect(x + d, y, 1, 1);
    } else {
      ctx.fillRect(x - dd, y - dd, 1, 1);
      ctx.fillRect(x + dd, y - dd, 1, 1);
      ctx.fillRect(x - dd, y + dd, 1, 1);
      ctx.fillRect(x + dd, y + dd, 1, 1);
    }
  }

  /* Losange pixel de « rayon » r (r = 0 : un seul pixel). */
  static diamond(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    for (let dy = -r; dy <= r; dy++) {
      const w = r - Math.abs(dy);
      ctx.fillRect(x - w, y + dy, w * 2 + 1, 1);
    }
  }
};

G.registerWeapon('lightShot', G.LightShot);
