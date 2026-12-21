/* ==========================================================================
   LA COURSE (niveau 5) : la princesse en voiture volante, avant l'arène
   Tant que la musique n'a pas atteint « endAt », le jeu est un tir vertical :
   la route néon défile, les ennemis descendent, la voiture tire toute seule.
   Tous les « killsPerCard » kills, une carte d'amélioration est gagnée ;
   à l'atterrissage, on choisit toutes ces cartes, puis la vague de l'arène
   continue au même endroit de la musique.
   Réglages : section « race » du niveau (data/niveau5.json).
     endAt        : instant de la musique (s) où la voiture atterrit
     view         : recul de la caméra pendant la course (1 = vue normale)
     killsPerCard : kills pour la 1re carte ; cardCostStep : kills en plus
                    pour chaque carte suivante (8, 11, 14…) ; maxCards : plafond
     shotsEvery   : cartes en plus pour un tir de plus (1, 2 puis 3 tirs)
     car          : { speed, hitbox }
     shot         : { every, speed, damage, range } (portée en px)
     spawn        : [{ from, every, batch, weights }] (comme les segments de vague)
     enemies      : { type: { hp, speed, damage, dive, shootEvery, shotSpeed } }
                    sprite et taille : ceux du type d'ennemi (data/enemies.json)
     scroll, dropScroll : vitesse du défilement (calme / pendant un drop)
   Tout se dessine en coordonnées d'écran : la route ne dépend pas de l'arène.
   ========================================================================== */
G.race = {
  active: false,

  get cfg() {
    return G.CONFIG.race;
  },

  /* Nouvelle partie : la course commence si le niveau en a une. */
  reset(game) {
    this.active = !!this.cfg;
    this.enemies = [];
    this.shots = [];
    this.enemyShots = [];
    this.sparks = [];
    this.popups = [];
    this.kills = 0;
    this.cards = 0;
    this.progress = 0;  // kills vers la prochaine carte
    this.fireTimer = 0;
    this.spawnTimer = 1;
    this.road = 0;      // défilement de la route (px)
    this.beat = -1;
    this.pulse = 0;
    this.lastDrop = -1;
    this.flash = 0;
    this.frame = 0;
    this.car = null;
    this.warned = false;
    if (!this.active) return;
    game.waves.state = 'race';
    game.viewFactor = this.cfg.view;
    game.resize();
  },

  /* ---------- Géométrie de la route (écran) ---------- */

  dims(game) {
    const W = game.canvas.width;
    const H = game.canvas.height;
    const horizon = Math.round(H * 0.3);
    const bottom = Math.min(W * 0.62, H * 1.1); // large : la route sort de l'écran en bas
    // k : les vitesses et la portée suivent la hauteur de l'écran (288 px de référence),
    // pour que la course soit aussi dure sur un petit écran que sur un grand.
    return { W, H, horizon, bottom, top: bottom * 0.1, cx: Math.round(W / 2), k: H / 288 };
  },

  /* Profondeur : 0 à l'horizon, 1 en bas de l'écran. */
  depth(d, y) {
    return G.math.clamp((y - d.horizon) / (d.H - d.horizon), 0, 1);
  },

  /* Demi-largeur de la route à la hauteur y. */
  halfAt(d, y) {
    const k = G.math.clamp((y - d.horizon) / (d.H - d.horizon), 0, 1);
    return d.top + (d.bottom - d.top) * k;
  },

  /* ---------- Mise à jour ---------- */

  update(dt, game) {
    const c = this.cfg;
    const d = this.dims(game);
    const p = game.player;
    const s = G.frenzy.songTime(dt);
    this.frame += dt;
    const car = this.placeCar(d);

    // Rythme : un battement à chaque temps, plus fort pendant un drop.
    const fz = G.CONFIG.frenzy;
    const P = 60 / fz.bpm;
    const beat = Math.floor((s - fz.offset) / P);
    const dropIndex = fz.drops.findIndex(([a, b]) => s >= a && s < b && a < c.endAt);
    this.drop = dropIndex >= 0;
    this.pulse = Math.max(0, this.pulse - dt * 5);
    this.flash = Math.max(0, this.flash - dt * 2.5);
    if (beat !== this.beat && beat >= 0) {
      this.beat = beat;
      this.pulse = this.drop ? 1 : (beat % 4 === 0 ? 0.5 : 0.15);
      if (this.drop) game.camera.shake(beat % 4 === 0 ? 2 : 1, 0.08);
    }
    if (this.drop && dropIndex !== this.lastDrop) {
      this.lastDrop = dropIndex;
      this.flash = 1;
      game.camera.shake(4, 0.5);
      game.showBanner('TURBO !', '');
      for (let i = 0; i < 8; i++) this.spawn('fast', d, -0.8 + i * 0.23, d.horizon - 10 - (i % 2) * 14);
    }
    const k = d.k;
    this.road += dt * k * (this.drop ? c.dropScroll : c.scroll);

    // Voiture : libre dans le bas de l'écran, sur la largeur de la route.
    car.prevX = car.x;
    car.prevY = car.y;
    const mv = G.input.getMoveVector();
    car.x += mv.x * c.car.speed * k * dt;
    car.y += mv.y * c.car.speed * k * dt;
    const minY = Math.round(d.H * 0.58);
    car.y = G.math.clamp(car.y, minY, d.H - 26);
    const half = Math.min(this.halfAt(d, car.y) - 22, d.W / 2 - 36);
    car.x = G.math.clamp(car.x, d.cx - half, d.cx + half);
    if (p.invuln > 0) p.invuln -= dt;

    // Tir automatique vers l'avant (1, 2 puis 3 tirs selon les cartes gagnées).
    this.fireTimer -= dt;
    if (this.fireTimer <= 0) {
      this.fireTimer = c.shot.every;
      const n = Math.min(3, 1 + Math.floor(this.cards / c.shotsEvery));
      for (let i = 0; i < n; i++) {
        const off = (i - (n - 1) / 2);
        // Position en « u » (fraction de la demi-largeur de la route) : le tir
        // file vers le point de fuite, comme les lignes de la route.
        const y0 = car.y - 22;
        const u = (car.x + off * 9 - d.cx) / Math.max(1, this.halfAt(d, y0));
        this.shots.push({ u, du: off * 0.12, x: car.x + off * 9, y: y0, left: c.shot.range * k });
      }
      G.sfx.play('shot');
    }
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const b = this.shots[i];
      // Plus lent au loin (perspective) : la vitesse suit la profondeur.
      const step = c.shot.speed * k * dt * (0.35 + 0.65 * this.depth(d, b.y));
      b.y -= step;
      b.left -= step;
      b.u += b.du * dt;
      b.x = d.cx + b.u * this.halfAt(d, b.y);
      if (b.y < d.horizon - 4 || b.left <= 0) { this.shots.splice(i, 1); continue; }
      for (const e of this.enemies) {
        if (e.hp <= 0 || Math.abs(e.x - b.x) > e.r + 2 || Math.abs(e.y - b.y) > e.r + 4) continue;
        e.hp -= c.shot.damage;
        e.hurt = 0.08;
        this.shots.splice(i, 1);
        if (e.hp <= 0) this.onKill(e, game);
        break;
      }
    }

    // Apparitions (calées sur la musique, comme les segments d'une vague).
    let seg = c.spawn[0];
    for (const sg of c.spawn) if (s >= sg.from) seg = sg;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && s < c.endAt - 1.5) {
      this.spawnTimer = seg.every;
      for (let i = 0; i < seg.batch; i++) {
        this.spawn(G.math.weightedPick(seg.weights), d, Math.random() * 1.7 - 0.85, d.horizon - 8 - Math.random() * 20);
      }
    }

    // Ennemis : ils descendent le long de la route (perspective), certains plongent ou tirent.
    const carU = (car.x - d.cx) / Math.max(1, this.halfAt(d, car.y));
    for (const e of this.enemies) {
      if (e.hp <= 0) continue;
      e.t += dt;
      e.hurt = Math.max(0, e.hurt - dt);
      // Lents au loin, rapides tout près : la perspective.
      e.y += e.speed * k * dt * (this.drop ? 1.25 : 1) * (0.45 + 0.9 * this.depth(d, e.y));
      if (e.def.dive && e.y > d.horizon + 20) e.u += G.math.clamp(carU - e.u, -1, 1) * dt * 1.4;
      e.u += Math.sin(e.t * 2 + e.phase) * dt * 0.15;
      e.x = d.cx + e.u * this.halfAt(d, e.y);
      if (e.def.shootEvery) {
        e.shootTimer -= dt;
        if (e.shootTimer <= 0 && e.y < car.y - 30) {
          e.shootTimer = e.def.shootEvery;
          const a = Math.atan2(car.y - e.y, car.x - e.x);
          const v = e.def.shotSpeed * k;
          this.enemyShots.push({ x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, dmg: e.def.damage });
        }
      }
      // Contact avec la voiture : dégâts, et l'ennemi explose.
      if (Math.hypot(e.x - car.x, e.y - car.y) < e.r + c.car.hitbox) {
        this.hitPlayer(e.def.damage, game);
        e.hp = 0;
        this.burst(e.x, e.y, '#ff2bd6', 8);
      }
      if (e.y > d.H + 30) e.hp = 0;
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);

    for (let i = this.enemyShots.length - 1; i >= 0; i--) {
      const b = this.enemyShots[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (Math.hypot(b.x - car.x, b.y - car.y) < c.car.hitbox + 2) {
        this.hitPlayer(b.dmg, game);
        this.enemyShots.splice(i, 1);
      } else if (b.y > d.H + 8 || b.x < -8 || b.x > d.W + 8) this.enemyShots.splice(i, 1);
    }

    for (const sp of this.sparks) { sp.x += sp.vx * dt; sp.y += sp.vy * dt; sp.life -= dt; }
    this.sparks = this.sparks.filter((sp) => sp.life > 0);
    for (const pp of this.popups) { pp.y -= 14 * dt; pp.life -= dt; }
    this.popups = this.popups.filter((pp) => pp.life > 0);

    if (s >= c.endAt - 3 && !this.warned) {
      this.warned = true;
      game.showBanner('ATTERRISSAGE', `${this.cards} carte${this.cards > 1 ? 's' : ''} gagnée${this.cards > 1 ? 's' : ''}`);
    }
    if (s >= c.endAt && game.state === 'playing') this.land(game, s);
  },

  /* La voiture, au milieu en bas (créée au premier besoin : la taille de l'écran est alors connue). */
  placeCar(d) {
    if (!this.car) this.car = { x: d.cx, y: d.H - 40, prevX: d.cx, prevY: d.H - 40 };
    return this.car;
  },

  spawn(type, d, u, y) {
    const def = this.cfg.enemies[type];
    const t = G.CONFIG.enemies.types[type];
    if (!def || !t) return;
    this.enemies.push({
      type, def, u, y, x: d.cx + u * this.halfAt(d, y),
      hp: def.hp, r: t.radius + 2, speed: def.speed * (0.85 + Math.random() * 0.3),
      t: 0, phase: Math.random() * 6, hurt: 0, shootTimer: (def.shootEvery || 0) * Math.random(), sprite: t.sprite,
    });
  },

  onKill(e, game) {
    const c = this.cfg;
    game.kills++;
    this.kills++;
    G.sfx.play('enemyDeath');
    this.burst(e.x, e.y, e.type === 'tank' ? '#ff2bd6' : '#00e5ff', 10);
    this.progress++;
    if (this.progress >= this.cardCost() && this.cards < c.maxCards) {
      this.progress = 0;
      this.cards++;
      this.popups.push({ x: this.car.x, y: this.car.y - 30, text: 'card', life: 1.2 });
      G.sfx.play('levelUp');
    }
  },

  /* Kills nécessaires pour la prochaine carte (de plus en plus). */
  cardCost() {
    return this.cfg.killsPerCard + this.cards * (this.cfg.cardCostStep || 0);
  },

  hitPlayer(dmg, game) {
    const p = game.player;
    const before = p.hp;
    if (!p.takeDamage(dmg, game)) return;
    this.popups.push({ x: this.car.x, y: this.car.y - 28, text: `${Math.round(before - p.hp)}`, color: '#ff4d6d', life: 0.7 });
  },

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = 30 + Math.random() * 70;
      this.sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.25 + Math.random() * 0.25, color });
    }
  },

  /* Atterrissage : retour à l'arène, la vague reprend au même instant de la musique,
     et chaque carte gagnée devient un niveau à choisir. */
  land(game, s) {
    this.active = false;
    const p = game.player;
    const w = game.waves;
    w.state = 'fight';
    w.time = s;
    w.spawnTimer = 0.5;
    const start = game.arena.start;
    p.x = p.prevX = start.x;
    p.y = p.prevY = start.y;
    p.invuln = 1.5;
    for (let i = 0; i < this.cards; i++) {
      p.level++;
      p.pendingLevelUps++;
      p.xpToNext = p.xpRequired(p.level);
    }
    game.camera.shake(4, 0.4);
    game.effects.burst(p.x, p.y, '#00e5ff', 20);
    game.showBanner('VAGUE 1', w.wave.title);
  },

  /* Debug (touche « phase suivante ») : la musique saute à l'atterrissage. */
  skip() {
    const t = G.audio.tracks[G.CONFIG.frenzy.music];
    const at = this.cfg.endAt - 0.05;
    if (t && t.el.duration) t.el.currentTime = at;
    G.frenzy.clock = at;
  },

  /* ---------- Dessin ---------- */

  draw(ctx, game, alpha) {
    const d = this.dims(game);
    const shake = game.camera.shakeOffset();
    ctx.save();
    ctx.translate(shake.x, shake.y);
    this.drawBackground(ctx, d);
    this.drawRoad(ctx, d);

    // Ennemis (du plus loin au plus proche), puis tirs, puis la voiture.
    this.enemies.sort((a, b) => a.y - b.y);
    for (const e of this.enemies) {
      const img = G.assets.get(e.sprite.key);
      const bob = Math.floor(e.t / e.sprite.bobPeriod) % 2 ? e.sprite.bobPixels : 0;
      const x = Math.round(e.x - e.sprite.anchorX);
      const y = Math.round(e.y - e.sprite.anchorY) - bob;
      if (img) ctx.drawImage(img, x, y);
      else { ctx.fillStyle = '#ff2bd6'; ctx.fillRect(Math.round(e.x - e.r), Math.round(e.y - e.r), e.r * 2, e.r * 2); }
      if (e.hurt > 0 && img) { // éclat blanc quand il est touché
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = 0.6;
        ctx.drawImage(img, x, y);
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
      }
    }
    ctx.fillStyle = '#ff2bd6';
    for (const b of this.enemyShots) ctx.fillRect(Math.round(b.x) - 2, Math.round(b.y) - 2, 4, 4);
    ctx.fillStyle = '#ffa6f0';
    for (const b of this.enemyShots) ctx.fillRect(Math.round(b.x) - 1, Math.round(b.y) - 1, 2, 2);
    for (const b of this.shots) { // plus courts et plus fins au loin
      const z = this.depth(d, b.y);
      const len = 2 + Math.round(5 * z);
      const w = z > 0.45 ? 2 : 1;
      ctx.fillStyle = '#00e5ff';
      ctx.fillRect(Math.round(b.x) - (w - 1), Math.round(b.y) - len, w, len);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(b.x), Math.round(b.y) - len, 1, Math.ceil(len / 2));
    }

    const car = this.placeCar(d); // visible aussi derrière l'intro et le menu
    {
      const p = game.player;
      const x = Math.round(G.math.lerp(car.prevX, car.x, alpha));
      const y = Math.round(G.math.lerp(car.prevY, car.y, alpha));
      const blink = p.invuln > 0 && Math.floor(p.invuln * 20) % 2 === 0;
      const img = G.assets.get(Math.floor(this.frame * 12) % 2 ? 'voiture_neon_2' : 'voiture_neon_1');
      const hover = Math.round(Math.sin(this.frame * 5)); // la voiture flotte d'un pixel
      if (!blink) {
        if (img) ctx.drawImage(img, x - 36, y - 26 + hover);
        else { ctx.fillStyle = '#00e5ff'; ctx.fillRect(x - 32, y - 8, 64, 16); }
      }
    }

    for (const sp of this.sparks) {
      ctx.globalAlpha = Math.min(1, sp.life * 4);
      ctx.fillStyle = sp.color;
      ctx.fillRect(Math.round(sp.x), Math.round(sp.y), 2, 2);
    }
    ctx.globalAlpha = 1;
    for (const pp of this.popups) {
      if (pp.text === 'card') this.drawCardIcon(ctx, pp.x - 3, pp.y, true);
      else G.pixelFont.drawNumber(ctx, pp.text, pp.x, pp.y, pp.color);
    }
    ctx.restore();

    if (this.flash > 0) {
      ctx.globalAlpha = this.flash * 0.25;
      ctx.fillStyle = '#ff2bd6';
      ctx.fillRect(0, 0, d.W, d.H);
      ctx.globalAlpha = 1;
    }
    if (game.state !== 'menu' && game.state !== 'story') this.drawCounter(ctx, d);
  },

  /* Ciel nuit, soleil néon rayé, immeubles des deux côtés. */
  drawBackground(ctx, d) {
    const { W, H, horizon, cx } = d;
    const sky = ['#05040c', '#0b0820', '#160c34', '#2a0f4a', '#4a1258'];
    const band = Math.ceil(horizon / sky.length);
    sky.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect(0, i * band, W, band + 1); });
    // Soleil : demi-disque rose coupé de bandes, il pulse avec la musique.
    const R = 26 + Math.round(this.pulse * 2);
    for (let y = -R; y < 0; y++) {
      if (y > -R * 0.5 && (y + 200) % 4 < 1 + (y + R) / R * 2) continue;
      const w = Math.round(Math.sqrt(R * R - y * y));
      ctx.fillStyle = y < -R * 0.6 ? '#fff23a' : (y < -R * 0.3 ? '#ff8a3d' : '#ff2bd6');
      ctx.fillRect(cx - w, horizon + y, w * 2, 1);
    }
    // Immeubles : silhouettes fixes (même tirage à chaque image), fenêtres néon.
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const side of [-1, 1]) {
      let x = side < 0 ? 0 : W;
      while (side < 0 ? x < cx - 34 : x > cx + 34) {
        const w = 10 + Math.floor(rnd() * 14);
        const h = 14 + Math.floor(rnd() * (horizon * 0.7));
        const bx = side < 0 ? x : x - w;
        ctx.fillStyle = '#0d0b1c';
        ctx.fillRect(bx, horizon - h, w, h);
        ctx.fillStyle = rnd() < 0.5 ? '#2a215c' : '#1d1844';
        ctx.fillRect(bx, horizon - h, w, 1);
        const lit = ['#00e5ff', '#ff2bd6', '#fff23a', '#a64dff'][Math.floor(rnd() * 4)];
        for (let wy = horizon - h + 3; wy < horizon - 2; wy += 4) {
          for (let wx = bx + 2; wx < bx + w - 2; wx += 3) {
            if (rnd() < 0.35) {
              ctx.globalAlpha = 0.5 + this.pulse * 0.5;
              ctx.fillStyle = lit;
              ctx.fillRect(wx, wy, 1, 2);
            }
          }
        }
        ctx.globalAlpha = 1;
        x -= side * (w + 1 + Math.floor(rnd() * 4)); // vers la route
      }
    }
    // Sol : sombre, avec une grille en perspective qui défile.
    ctx.fillStyle = '#07060f';
    ctx.fillRect(0, horizon, W, H - horizon);
    ctx.fillStyle = '#2a1a6a';
    for (const y of this.perspectiveLines(d, 18)) ctx.fillRect(0, y, W, 1);
    for (let i = -12; i <= 12; i++) {
      // Lignes qui partent du point de fuite.
      const xb = cx + i * d.bottom * 0.45;
      this.line(ctx, cx + i * d.top * 0.45, horizon, xb, H, '#1d1250');
    }
    ctx.fillStyle = '#ff2bd6';
    ctx.globalAlpha = 0.5 + this.pulse * 0.5;
    ctx.fillRect(0, horizon, W, 1);
    ctx.globalAlpha = 1;
  },

  /* Hauteurs des lignes horizontales qui défilent (plus serrées vers l'horizon). */
  perspectiveLines(d, spacing) {
    const out = [];
    const span = d.H - d.horizon;
    const phase = (this.road % spacing) / spacing;
    for (let i = 0; i < 14; i++) {
      const z = (i + phase) / 14;
      out.push(Math.round(d.horizon + span * z * z));
    }
    return out;
  },

  line(ctx, x0, y0, x1, y1, color) {
    ctx.fillStyle = color;
    const n = Math.ceil(Math.abs(y1 - y0));
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      ctx.fillRect(Math.round(x0 + (x1 - x0) * k), Math.round(y0 + (y1 - y0) * k), 1, 1);
    }
  },

  /* Route : bande sombre, bords néon roses, tirets cyan au milieu. */
  drawRoad(ctx, d) {
    const { H, horizon, cx } = d;
    for (let y = horizon; y < H; y++) {
      const h = Math.round(this.halfAt(d, y));
      ctx.fillStyle = '#0e0c22';
      ctx.fillRect(cx - h, y, h * 2, 1);
    }
    const edge = this.drop && this.pulse > 0.6 ? '#ffa6f0' : '#ff2bd6'; // bords roses, plus clairs sur le temps
    for (let y = horizon; y < H; y++) {
      const h = Math.round(this.halfAt(d, y));
      ctx.fillStyle = edge;
      ctx.fillRect(cx - h, y, 2, 1);
      ctx.fillRect(cx + h - 2, y, 2, 1);
    }
    // Lueur des bords au rythme
    if (this.pulse > 0.2) {
      ctx.globalAlpha = this.pulse * 0.35;
      for (let y = horizon; y < H; y += 1) {
        const h = Math.round(this.halfAt(d, y));
        ctx.fillRect(cx - h - 2, y, 2, 1);
        ctx.fillRect(cx + h, y, 2, 1);
      }
      ctx.globalAlpha = 1;
    }
    // Tirets des deux voies (aux tiers de la route).
    const lines = this.perspectiveLines(d, 18);
    for (let i = 0; i < lines.length - 1; i += 2) {
      for (let y = lines[i]; y < lines[i + 1]; y++) {
        const h = this.halfAt(d, y);
        ctx.fillStyle = '#00e5ff';
        ctx.fillRect(Math.round(cx - h / 3), y, 1, 1);
        ctx.fillRect(Math.round(cx + h / 3), y, 1, 1);
      }
    }
  },

  /* Petite carte (icône) : rose, liseré clair. */
  drawCardIcon(ctx, x, y, big) {
    const w = big ? 7 : 5;
    const h = big ? 9 : 7;
    ctx.fillStyle = '#ffa6f0';
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
    ctx.fillStyle = '#ff2bd6';
    ctx.fillRect(Math.round(x) + 1, Math.round(y) + 1, w - 2, h - 2);
    ctx.fillStyle = '#fff23a';
    ctx.fillRect(Math.round(x) + Math.floor(w / 2), Math.round(y) + Math.floor(h / 2), 1, 1);
  },

  /* En haut : cartes gagnées + jauge vers la prochaine carte. */
  drawCounter(ctx, d) {
    const c = this.cfg;
    const x = Math.round(d.W / 2) - 24;
    const y = 30; // sous le chrono de la vague
    this.drawCardIcon(ctx, x, y, false);
    G.pixelFont.drawNumber(ctx, this.cards, x + 12, y + 1, '#ffa6f0');
    const k = this.cards >= c.maxCards ? 1 : this.progress / this.cardCost();
    ctx.fillStyle = '#1d1844';
    ctx.fillRect(x + 20, y + 2, 30, 3);
    ctx.fillStyle = '#00e5ff';
    ctx.fillRect(x + 20, y + 2, Math.round(30 * k), 3);
  },
};
