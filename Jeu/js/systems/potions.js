/* ==========================================================================
   POTIONS DE SOIN (posées par terre)
   Réglages dans data/items.json (« potion ») :
     - une potion apparaît toutes les « spawnEvery » s (± « spawnJitter »),
       entre « minDistance » et « maxDistance » du joueur, jamais plus de
       « maxOnMap » en même temps ;
     - une élite en lâche une avec « eliteDropChance », un boss en lâche « bossDrop » ;
     - on la ramasse en marchant dessus : rend « heal » PV. Avec « onlyWhenHurt »,
       on ne la ramasse pas quand les PV sont pleins (on peut la garder pour plus tard) ;
     - elle disparaît après « lifetime » s, en clignotant les « blinkBefore » dernières.
   ========================================================================== */
G.PotionSystem = class {
  constructor() {
    this.list = [];
    this.pool = [];
    this.timer = 0;
  }

  get cfg() {
    return G.CONFIG.items.potion;
  }

  clear() {
    while (this.list.length) this.pool.push(this.list.pop());
    this.resetTimer();
  }

  resetTimer() {
    const c = this.cfg;
    this.timer = c.spawnEvery + (Math.random() * 2 - 1) * c.spawnJitter;
  }

  /* Pose une potion en (x, y) ; « pop » : petit saut à l'apparition (butin). */
  spawn(x, y, game, pop = false) {
    const p = this.pool.pop() || {};
    p.x = G.math.clamp(x, 12, game.arena.width - 12);
    p.y = G.math.clamp(y, 12, game.arena.height - 12);
    p.t = 0;
    p.hop = pop ? 0.35 : 0; // durée restante du saut
    p.alive = true;
    this.list.push(p);
    return p;
  }

  /* Apparition au hasard autour du joueur, sur une zone libre de l'arène. */
  spawnNearPlayer(game) {
    const c = this.cfg;
    const pl = game.player;
    for (let tries = 0; tries < 12; tries++) {
      const a = Math.random() * Math.PI * 2;
      const d = c.minDistance + Math.random() * (c.maxDistance - c.minDistance);
      const x = pl.x + Math.cos(a) * d;
      const y = pl.y + Math.sin(a) * d;
      if (x < 20 || y < 20 || x > game.arena.width - 20 || y > game.arena.height - 20) continue;
      this.spawn(x, y, game);
      game.effects.burst(x, y - 4, c.glowColor, 6);
      return;
    }
  }

  /* Appelé à la mort d'un ennemi : butin éventuel. */
  onEnemyKilled(enemy, game) {
    const c = this.cfg;
    if (G.hardcore.cfg && G.hardcore.cfg.noPotions) return; // mode ultra : pas de potions
    if (enemy.isBoss) {
      for (let i = 0; i < c.bossDrop; i++) {
        const a = (i / Math.max(1, c.bossDrop)) * Math.PI * 2;
        this.spawn(enemy.x + Math.cos(a) * 14, enemy.y + Math.sin(a) * 14, game, true);
      }
    } else if (enemy.elite && Math.random() < c.eliteDropChance) {
      this.spawn(enemy.x, enemy.y, game, true);
    }
  }

  update(dt, game) {
    const c = this.cfg;
    const pl = game.player;
    const w = game.waves.state;

    // Apparitions régulières pendant les combats (jamais en mode ultra).
    const allowed = !(G.hardcore.cfg && G.hardcore.cfg.noPotions);
    if (allowed && (w === 'fight' || w === 'boss')) {
      this.timer -= dt;
      if (this.timer <= 0) {
        this.resetTimer();
        if (this.list.length < c.maxOnMap) this.spawnNearPlayer(game);
      }
    }

    const reach = c.pickupRadius + pl.radius;
    const hurt = pl.hp < pl.maxHp;
    for (const p of this.list) {
      p.t += dt;
      if (p.hop > 0) p.hop -= dt;
      if (p.t >= c.lifetime) {
        p.alive = false;
        continue;
      }
      if (p.hop > 0 || (c.onlyWhenHurt && !hurt)) continue;
      const dx = pl.x - p.x;
      const dy = pl.y - p.y;
      if (dx * dx + dy * dy <= reach * reach) {
        p.alive = false;
        const before = pl.hp;
        pl.heal(c.heal);
        const gained = Math.round(pl.hp - before);
        game.effects.damageNumber(pl.x, pl.y - 26, `+${gained}`, c.textColor);
        game.effects.burst(pl.x, pl.y - 6, c.textColor, 8);
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (!this.list[i].alive) {
        this.pool.push(this.list[i]);
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
      }
    }
  }

  draw(ctx, cam, game) {
    const c = this.cfg;
    const img = G.assets.get(c.sprite);
    for (const p of this.list) {
      if (!cam.isVisible(p.x, p.y)) continue;
      // Clignote avant de disparaître (de plus en plus vite).
      const left = c.lifetime - p.t;
      if (left < c.blinkBefore) {
        const speed = left < c.blinkBefore / 3 ? 12 : 6;
        if (Math.floor(p.t * speed) % 2 === 0) continue;
      }
      const x = Math.round(p.x);
      // Saut d'apparition (butin), puis léger flottement d'un pixel.
      const hop = p.hop > 0 ? Math.round(Math.sin((p.hop / 0.35) * Math.PI) * 6) : 0;
      const bob = p.hop > 0 ? 0 : (Math.sin(p.t * 3) > 0 ? 1 : 0);
      const y = Math.round(p.y) - hop - bob;

      // Ombre sous la fiole.
      const foot = Math.round(p.y) + (img ? (img.height >> 1) - 1 : 4);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x - 4, foot, 9, 1);
      // Lueur additive qui pulse doucement.
      const hr = 9;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.25 + 0.15 * Math.sin(p.t * 4);
      ctx.drawImage(game.ambience.halo(c.glowColor, hr), x - hr, y - hr);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (img) {
        ctx.drawImage(img, x - (img.width >> 1), y - (img.height >> 1));
      } else {
        // Sans sprite : petite fiole verte.
        ctx.fillStyle = '#120e1a';
        ctx.fillRect(x - 3, y - 3, 7, 7);
        ctx.fillStyle = '#5dff7a';
        ctx.fillRect(x - 2, y - 2, 5, 5);
      }
    }
  }
};
