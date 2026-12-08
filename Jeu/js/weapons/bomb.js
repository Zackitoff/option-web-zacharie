/* ==========================================================================
   BOMBES
   Cycle : toutes les « cooldown » secondes, s'il y a des ennemis à moins de
   « throwRange », « count » bombes sont lancées (une toutes les
   « throwDelay » secondes). Chaque bombe vise le groupe le plus dense parmi
   quelques ennemis tirés au hasard, vole en cloche, atterrit, grésille
   « fuse » secondes puis explose : dégâts + recul à tous les ennemis dans
   « radius ». Les bombes ne blessent jamais le joueur.
   Rendu pixel art (G.CONFIG.bombFx) : bombe ronde + mèche qui clignote,
   ombre au sol pendant le vol, explosion en disques « en paliers » qui
   s'ouvrent en anneau, bouffées de fumée, trace noire qui s'efface.
   ========================================================================== */
G.Bomb = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.timer = 0;
    this.toThrow = 0;     // bombes restant à lancer dans ce lancer
    this.throwTimer = 0;
    this.bombs = [];      // en vol ou au sol
    this.blasts = [];     // explosions en cours
    this.scorches = [];   // traces au sol
    this.pool = [];
    this.candidates = [];
  }

  /* Rayon d'explosion effectif (agrandi par la statistique « zone »). */
  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  get active() {
    return this.bombs.length + this.blasts.length;
  }

  obtain() {
    return this.pool.pop() || {};
  }

  update(dt, game) {
    // Lancer en cours : une bombe toutes les « throwDelay » secondes.
    if (this.toThrow > 0) {
      this.throwTimer -= dt;
      if (this.throwTimer <= 0) {
        this.throwOne(game);
        this.toThrow--;
        this.throwTimer = this.cfg.throwDelay;
      }
    } else if (this.timer > 0) {
      this.timer -= dt;
    } else if (game.findNearestEnemy(this.owner.x, this.owner.y, this.stats.throwRange)) {
      this.toThrow = this.stats.count;
      this.throwTimer = 0;
      this.timer = this.cooldown;
    }

    this.updateBombs(dt, game);
    this.age(this.blasts, dt, G.CONFIG.bombFx.explosion.duration);
    this.age(this.scorches, dt, G.CONFIG.bombFx.scorch.life);
  }

  /* Choisit la cible : parmi quelques ennemis à portée tirés au hasard,
     celui qui a le plus de voisins dans le rayon d'explosion. */
  pickTarget(game) {
    const o = this.owner;
    const tr = this.stats.throwRange;
    const list = this.candidates;
    list.length = 0;
    for (const e of game.queryEnemies(o.x, o.y, tr)) {
      if (e.alive && Math.hypot(e.x - o.x, e.y - o.y) <= tr) list.push(e);
    }
    if (!list.length) return null;
    const r = this.range;
    let best = null;
    let bestCount = -1;
    for (let i = 0; i < this.cfg.candidates; i++) {
      const e = list[Math.floor(Math.random() * list.length)];
      let n = 0;
      for (const other of game.queryEnemies(e.x, e.y, r)) {
        if (other.alive && Math.hypot(other.x - e.x, other.y - e.y) <= r + other.radius) n++;
      }
      if (n > bestCount) {
        bestCount = n;
        best = e;
      }
    }
    return best;
  }

  throwOne(game) {
    if (this.active >= G.CONFIG.bombFx.maxActive) return;
    const target = this.pickTarget(game);
    if (!target) return;
    const o = this.owner;
    const s = this.stats;
    const b = this.obtain();
    b.sx = o.x;
    b.sy = o.y - 6;
    // Vise un peu en avant de la cible (elle avance pendant le vol).
    b.tx = target.x + target.moveX * s.flightTime * 0.6 + (Math.random() * 2 - 1) * 4;
    b.ty = target.y + target.moveY * s.flightTime * 0.6 + (Math.random() * 2 - 1) * 4;
    b.t = 0;
    b.landed = false;
    b.fuse = s.fuse;
    b.x = b.sx;
    b.y = b.sy;
    b.h = 0;
    this.bombs.push(b);
    o.faceTowards(b.tx);
  }

  updateBombs(dt, game) {
    const s = this.stats;
    const list = this.bombs;
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      if (!b.landed) {
        b.t += dt;
        const k = Math.min(1, b.t / s.flightTime);
        b.x = G.math.lerp(b.sx, b.tx, k);
        b.y = G.math.lerp(b.sy, b.ty, k);
        b.h = 4 * k * (1 - k) * G.CONFIG.bombFx.arcHeight; // parabole
        if (k >= 1) {
          b.landed = true;
          b.h = 0;
        }
      } else {
        b.fuse -= dt;
        if (b.fuse <= 0) {
          this.explode(b.x, b.y, game);
          list[i] = list[list.length - 1];
          list.pop();
          this.pool.push(b);
        }
      }
    }
  }

  explode(x, y, game) {
    G.sfx.play('bombExplode');
    const r = this.range;
    const damage = this.damage;
    const kb = this.stats.knockback;
    for (const e of game.queryEnemies(x, y, r)) {
      if (!e.alive) continue;
      const dx = e.x - x;
      const dy = e.y - y;
      const d = Math.hypot(dx, dy);
      if (d > r + e.radius) continue;
      const nx = d > 0 ? dx / d : 1;
      const ny = d > 0 ? dy / d : 0;
      e.takeDamage(damage, nx * kb, ny * kb, game);
    }
    const fx = G.CONFIG.bombFx;
    const blast = this.obtain();
    blast.x = x;
    blast.y = y;
    blast.r = r;
    blast.t = 0;
    blast.seed = Math.random() * Math.PI * 2;
    this.blasts.push(blast);
    const sc = this.obtain();
    sc.x = x;
    sc.y = y;
    sc.r = Math.round(r * 0.55);
    sc.t = 0;
    this.scorches.push(sc);
    game.camera.shake(fx.explosion.shake, fx.explosion.shakeTime);
  }

  /* Fait vieillir une liste et recycle ce qui a dépassé « life ». */
  age(list, dt, life) {
    for (let i = list.length - 1; i >= 0; i--) {
      list[i].t += dt;
      if (list[i].t >= life) {
        this.pool.push(list[i]);
        list[i] = list[list.length - 1];
        list.pop();
      }
    }
  }

  /* ---------- Rendu ---------- */

  /* Au sol, sous les personnages : traces et ombres des bombes. */
  drawBelow(ctx, game) {
    const fx = G.CONFIG.bombFx;
    const disc = G.Ambience.pixelDisc;
    ctx.fillStyle = fx.scorch.color;
    for (const sc of this.scorches) {
      ctx.globalAlpha = fx.scorch.alpha * (1 - sc.t / fx.scorch.life);
      disc(ctx, Math.round(sc.x), Math.round(sc.y), sc.r);
    }
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#000000';
    for (const b of this.bombs) {
      // Ombre au sol : plus petite quand la bombe est haute.
      const w = b.h > 10 ? 2 : 3;
      ctx.fillRect(Math.round(b.x) - w, Math.round(b.y) + 3, w * 2 + 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  /* Bombes et explosions, au-dessus des personnages. */
  draw(ctx, game) {
    for (const b of this.bombs) this.drawBomb(ctx, b);
    for (const bl of this.blasts) this.drawBlast(ctx, bl, game);
  }

  drawBomb(ctx, b) {
    const fx = G.CONFIG.bombFx;
    const x = Math.round(b.x);
    const y = Math.round(b.y - b.h);
    const img = fx.sprite ? G.assets.get(fx.sprite) : null;
    if (img) {
      ctx.drawImage(img, x - Math.floor(img.width / 2), y - Math.floor(img.height / 2));
    } else {
      // Corps rond 7×7, reflet, mèche.
      ctx.fillStyle = fx.body;
      G.Ambience.pixelDisc(ctx, x, y, 3);
      ctx.fillStyle = fx.shine;
      ctx.fillRect(x - 2, y - 1, 1, 1);
      ctx.fillRect(x - 1, y - 2, 1, 1);
      ctx.fillStyle = fx.fuse;
      ctx.fillRect(x + 1, y - 4, 1, 1);
      ctx.fillRect(x + 2, y - 5, 1, 1);
    }
    // Étincelle de mèche ; au sol, elle clignote de plus en plus vite.
    const blinkOn = !b.landed || Math.floor(b.fuse * fx.blinkSpeed * (1.5 - b.fuse)) % 2 === 0;
    if (blinkOn) {
      ctx.fillStyle = fx.spark;
      if (img) ctx.fillRect(x + fx.sparkX, y + fx.sparkY, 2, 2);
      else ctx.fillRect(x + 2, y - 6, 2, 2);
    }
    if (b.landed && !blinkOn) {
      // Flash rouge du corps juste avant l'explosion.
      ctx.fillStyle = fx.explosion.colors.deep;
      ctx.fillRect(x - 1, y - 1, 3, 3);
    }
  }

  drawBlast(ctx, bl, game) {
    const ex = G.CONFIG.bombFx.explosion;
    const c = ex.colors;
    const disc = G.Ambience.pixelDisc;
    const k = bl.t / ex.duration;      // 0 → 1
    const x = Math.round(bl.x);
    const y = Math.round(bl.y);
    const R = bl.r;
    // Rayon extérieur : s'ouvre vite puis se stabilise (par paliers de 2 px).
    const out = Math.max(2, Math.round((R * (0.45 + 0.55 * Math.min(1, k * 2.5))) / 2) * 2);

    // Halo additif au début.
    if (k < 0.5) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.5 * (1 - k * 2);
      const hr = Math.round(R * 1.2);
      ctx.drawImage(game.ambience.halo(c.hot, hr), x - hr, y - hr);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    if (k < 0.55) {
      // Boule de feu : couches de l'extérieur (rouge) vers le cœur (blanc),
      // les couches intérieures disparaissent les premières.
      const inner = 1 - k / 0.55;
      ctx.fillStyle = c.deep;
      disc(ctx, x, y, out);
      ctx.fillStyle = c.fire;
      disc(ctx, x, y, Math.round(out * (0.55 + 0.25 * inner)));
      if (inner > 0.25) {
        ctx.fillStyle = c.hot;
        disc(ctx, x, y, Math.round(out * 0.55 * inner));
      }
      if (inner > 0.55) {
        ctx.fillStyle = c.core;
        disc(ctx, x, y, Math.round(out * 0.35 * inner));
      }
    } else {
      // Fin : anneau rouge troué (une case sur deux) qui s'efface.
      const fade = (k - 0.55) / 0.45;
      ctx.fillStyle = fade < 0.5 ? c.fire : c.deep;
      const thick = fade < 0.5 ? 2 : 1;
      for (let dy = -out; dy <= out; dy++) {
        for (let dx = -out; dx <= out; dx++) {
          const d2 = dx * dx + dy * dy;
          if (d2 > out * out || d2 < (out - thick) * (out - thick)) continue;
          if (((dx + dy) & 1) && fade > 0.3) continue;
          ctx.fillRect(x + dx, y + dy, 1, 1);
        }
      }
    }

    // Bouffées de fumée qui s'éloignent et montent.
    if (k > 0.25) {
      const sk = (k - 0.25) / 0.75;
      ctx.fillStyle = c.smoke;
      for (let i = 0; i < ex.smokePuffs; i++) {
        const a = bl.seed + (i / ex.smokePuffs) * Math.PI * 2;
        const dist = R * (0.5 + 0.5 * sk);
        const px = Math.round(x + Math.cos(a) * dist);
        const py = Math.round(y + Math.sin(a) * dist * 0.7 - sk * 8);
        const size = sk < 0.6 ? 3 : 2;
        ctx.fillRect(px - 1, py - 1, size, size);
      }
    }
  }
};

G.registerWeapon('bomb', G.Bomb);
