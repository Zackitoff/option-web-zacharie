/* ==========================================================================
   ÉPÉE (arme de départ)
   L'épée est celle du sprite du joueur : aucune épée séparée n'est dessinée.
   Fonctionnement :
     - quand le temps de recharge est écoulé, on cherche l'ennemi le plus proche
       à portée ; s'il n'y en a pas, l'épée attend (pas de coup dans le vide) ;
     - le coup touche TOUS les ennemis dans un arc de cercle orienté vers la cible ;
     - le joueur se tourne vers la cible et joue son animation d'attaque.
   ========================================================================== */
G.Sword = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.timer = 0;
    this.lastSwing = null; // pour l'affichage debug de la zone touchée
  }

  update(dt, game) {
    if (this.timer > 0) this.timer -= dt;
    if (this.lastSwing) {
      this.lastSwing.t -= dt;
      if (this.lastSwing.t <= 0) this.lastSwing = null;
    }
    if (this.timer > 0) return;

    const o = this.owner;
    const target = game.findNearestEnemy(o.x, o.y, this.range);
    if (!target) return;

    this.swing(target, game);
    this.timer = this.cooldown;
  }

  swing(target, game) {
    const o = this.owner;
    const range = this.range;
    const dir = Math.atan2(target.y - o.y, target.x - o.x);
    const halfArc = (this.stats.arc * Math.PI) / 360;
    const damage = this.damage;
    const kb = this.stats.knockback;

    const candidates = game.queryEnemies(o.x, o.y, range);
    for (const e of candidates) {
      if (!e.alive) continue;
      const dx = e.x - o.x;
      const dy = e.y - o.y;
      const d = Math.hypot(dx, dy);
      if (d > range + e.radius) continue;

      // Test « secteur de cercle » : on élargit l'angle selon la taille de l'ennemi.
      if (d > e.radius) {
        const diff = Math.abs(G.math.angleDiff(Math.atan2(dy, dx), dir));
        const pad = Math.asin(Math.min(1, e.radius / d));
        if (diff > halfArc + pad) continue;
      }

      const nx = d > 0 ? dx / d : Math.cos(dir);
      const ny = d > 0 ? dy / d : Math.sin(dir);
      e.takeDamage(damage, nx * kb, ny * kb, game);
    }

    o.faceTowards(target.x);
    o.playAnimation('attack');
    this.lastSwing = { dir, halfArc, range, t: 0.12 };
  }

  /* L'épée ne dessine rien en jeu ; en mode debug, on montre la zone du coup. */
  draw(ctx, game) {
    if (!game.debug || !G.CONFIG.debug.showHitboxes || !this.lastSwing) return;
    const s = this.lastSwing;
    const x = Math.round(this.owner.x) + 0.5;
    const y = Math.round(this.owner.y) + 0.5;
    ctx.strokeStyle = '#ffd34d';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, s.range, s.dir - s.halfArc, s.dir + s.halfArc);
    ctx.closePath();
    ctx.stroke();
  }
};

G.registerWeapon('sword', G.Sword);
