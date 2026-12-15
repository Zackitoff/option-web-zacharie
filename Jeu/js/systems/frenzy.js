/* ==========================================================================
   LA TRANSE : une musique, et le jeu qui vit à son rythme
   Utilisée par la dernière vague du niveau 4 (style « fire ») et par le
   niveau 5 bonus (style « neon »). Réglages : section « frenzy » du niveau.
     wave        : numéro de la vague (le boss de cette vague compris)
     music       : clé du morceau (data/audio.json)
     startOnFight: la musique démarre avec le combat (pas pendant le titre) ;
                   à mettre avec un morceau joué une fois (« loop »: false)
     bpm, offset : tempo et instant du premier temps (s), mesurés sur le morceau
     drops       : [début, fin] (s) des passages à fond
     style       : "fire" (flammes, fumée) ou "neon" (néons, grille, lasers)
     flash       : opacité max des flashs (rester bas : pas de stroboscope)
     dropRing, dropEnemy, dropTitles : à chaque drop, un cercle d'ennemis et un titre
     zonesEveryBars, zoneCount : zones de feu en plus pendant les drops (mode ultra)
     lasers      : { everyBeats, warnBeats, damage, width, count, calmEveryBeats }
                   rayons qui traversent l'arène : ils clignotent, puis
                   frappent pile sur un temps
     playerSpeed : multiplie la vitesse de la princesse
     trail       : traînée lumineuse derrière la princesse
     healZones   : { first, every, radius, life, healPerSecond, minDist, maxDist }
                   zones de soin qui apparaissent de temps en temps : rester
                   dedans rend de la vie
     syncWave    : le chrono de la vague suit la musique (la vague finit avec
                   elle) ; la musique s'arrête pendant la pause et les choix
   Pendant un drop : tremblement et flash à chaque temps, glitch toutes les
   2 mesures ; juste avant un drop : montée (tremblements de plus en plus forts).
   Le rythme suit la position réelle de la musique (ou une horloge interne
   si la musique est coupée).
   ========================================================================== */
G.frenzy = {
  reset() {
    this.clock = 0;
    this.lastBeat = -1;
    this.pulse = 0;      // 1 au temps, retombe vite
    this.barPulse = 0;   // 1 au début de la mesure
    this.glitch = 0;     // durée restante des coupures
    this.slices = [];
    this.drop = false;
    this.lastDrop = -1;
    this.color = 0;
    this.on = false;
    this.lasers = [];
    this.trail = [];
    this.trailTimer = 0;
    this.bars = new Array(40).fill(0); // égaliseur du style néon
    this.heals = [];
    this.healTimer = null;
    this.healShown = 0;
    this.healShowTimer = 0;
  },

  /* La musique de la transe attend pendant la pause, les choix de carte… */
  holdMusic(game) {
    const c = this.cfg;
    return !!(c && c.syncWave && G.audio.current === c.music && ['paused', 'levelup', 'tutorial'].includes(game.state));
  },

  get cfg() {
    return G.CONFIG.frenzy;
  },

  get neon() {
    return this.cfg && this.cfg.style === 'neon';
  },

  /* Vrai pendant la vague (et son boss) qui a la transe. */
  wanted(game) {
    const c = this.cfg;
    const w = game.waves;
    if (!c || !w || w.number !== c.wave) return false;
    if (c.startOnFight) return w.state === 'fight' || w.state === 'boss';
    return w.state === 'intro' || w.state === 'fight' || w.state === 'boss';
  },

  musicKey(game) {
    return this.wanted(game) ? this.cfg.music : null;
  },

  /* Position dans le morceau (s). */
  songTime(dt) {
    const t = G.audio.tracks[this.cfg.music];
    if (t && !t.el.paused && G.audio.current === this.cfg.music && t.el.currentTime > 0) {
      this.clock = t.el.currentTime;
    } else {
      this.clock += dt;
      if (t && t.el.duration && t.el.loop) this.clock %= t.el.duration;
    }
    return this.clock;
  },

  update(dt, game) {
    const c = this.cfg;
    const w = game.waves;
    this.on = !!c && this.wanted(game) && (w.state === 'fight' || w.state === 'boss');
    this.pulse = Math.max(0, this.pulse - dt * 6);
    this.barPulse = Math.max(0, this.barPulse - dt * 3);
    this.glitch = Math.max(0, this.glitch - dt);
    for (let i = 0; i < this.bars.length; i++) this.bars[i] = Math.max(0, this.bars[i] - dt * 3);
    if (!this.on) {
      this.lasers.length = 0;
      this.heals.length = 0;
      return;
    }
    const s = this.songTime(dt);
    const P = 60 / c.bpm;
    if (c.syncWave && w.state === 'fight') w.time = s; // la vague finit avec la musique
    this.updateTrail(dt, game);
    this.updateHeals(dt, game);
    this.updateLasers(s, P, game);

    const beat = Math.floor((s - c.offset) / P);
    const dropIndex = c.drops.findIndex(([a, b]) => s >= a && s < b);
    this.drop = dropIndex >= 0;
    if (!this.drop) this.lastDrop = -1; // le prochain drop se déclenchera
    const next = c.drops.find(([a]) => a > s);
    this.toDrop = next ? next[0] - s : 99;

    if (beat === this.lastBeat || beat < 0) {
      if (beat < this.lastBeat) this.lastBeat = beat; // la musique a bouclé
      return;
    }
    this.lastBeat = beat;
    const bar = beat % 4 === 0;
    const cam = game.camera;
    this.kickBars();

    if (this.drop) {
      if (dropIndex !== this.lastDrop) { // nouveau drop : ça déferle
        this.lastDrop = dropIndex;
        this.barPulse = 1;
        cam.shake(4, 0.5);
        if (c.dropRing) game.waves.spawnRing({ enemy: c.dropEnemy, count: c.dropRing });
        if (c.dropTitles) game.showBanner(c.dropTitles[dropIndex % c.dropTitles.length], '');
      }
      this.pulse = 1;
      cam.shake(bar ? 2 : 1, 0.09);
      if (bar) {
        this.barPulse = 1;
        this.color = (this.color + 1) % 3;
        if ((beat / 4) % 2 === 0) this.startGlitch(game);
        if (c.zonesEveryBars && G.hardcore.cfg && (beat / 4) % c.zonesEveryBars === 0) {
          G.hardcore.spawnZones(game, c.zoneCount);
        }
      }
      if (c.lasers && beat % c.lasers.everyBeats === 0) this.queueLasers(game, s, P, c.lasers.count);
    } else if (this.toDrop < 8 * P) {
      // Montée : deux mesures avant le drop, ça tremble de plus en plus.
      const k = 1 - this.toDrop / (8 * P);
      this.pulse = 0.4 + k * 0.6;
      cam.shake(1 + Math.round(k * 2), 0.1);
      if (this.toDrop < 2 * P) this.startGlitch(game);
    } else {
      if (bar) this.pulse = 0.35; // passage calme : un battement sourd par mesure
      if (c.lasers && c.lasers.calmEveryBeats && beat % c.lasers.calmEveryBeats === 0) this.queueLasers(game, s, P, 1);
    }
  },

  /* ---------- Lasers (style néon) ---------- */

  /* Prépare des rayons : ils clignotent pendant warnBeats temps, puis frappent. */
  queueLasers(game, s, P, count) {
    const L = this.cfg.lasers;
    const p = game.player;
    const a = game.arena;
    for (let i = 0; i < count; i++) {
      const horizontal = Math.random() < 0.5;
      // Le premier passe sur la princesse, les autres un peu à côté.
      const off = i === 0 ? 0 : (Math.random() * 2 - 1) * 70;
      this.lasers.push({
        horizontal,
        pos: G.math.clamp((horizontal ? p.y : p.x) + off, 8, (horizontal ? a.height : a.width) - 8),
        fireAt: s + L.warnBeats * P,
        endAt: s + L.warnBeats * P + 0.18,
        hit: false,
        color: ['#00e5ff', '#ff2bd6', '#39ff88'][Math.floor(Math.random() * 3)],
      });
    }
  },

  updateLasers(s, P, game) {
    const L = this.cfg.lasers;
    if (!L) return;
    const p = game.player;
    for (let i = this.lasers.length - 1; i >= 0; i--) {
      const l = this.lasers[i];
      if (s > l.endAt + 0.3 || s < l.fireAt - 10) { this.lasers.splice(i, 1); continue; }
      if (s >= l.fireAt && s < l.endAt) {
        if (!l.hit) {
          l.hit = true;
          game.camera.shake(2, 0.12);
        }
        const d = l.horizontal ? Math.abs(p.y - l.pos) : Math.abs(p.x - l.pos);
        if (d <= L.width / 2 + p.radius * 0.5) p.takeDamage(L.damage, game);
      }
    }
  },

  /* ---------- Zones de soin ---------- */

  updateHeals(dt, game) {
    const H = this.cfg.healZones;
    if (!H) return;
    const p = game.player;
    if (this.healTimer === null) this.healTimer = H.first;
    this.healTimer -= dt;
    if (this.healTimer <= 0) {
      this.healTimer = H.every;
      const a = game.arena;
      const ang = Math.random() * Math.PI * 2;
      const d = H.minDist + Math.random() * (H.maxDist - H.minDist);
      this.heals.push({
        x: G.math.clamp(p.x + Math.cos(ang) * d, 24, a.width - 24),
        y: G.math.clamp(p.y + Math.sin(ang) * d, 24, a.height - 24),
        t: 0,
      });
    }
    for (let i = this.heals.length - 1; i >= 0; i--) {
      const z = this.heals[i];
      z.t += dt;
      if (z.t >= H.life) { this.heals.splice(i, 1); continue; }
      if (Math.hypot(p.x - z.x, p.y - z.y) <= H.radius && p.hp < p.maxHp) {
        const before = p.hp;
        p.heal(H.healPerSecond * dt);
        this.healShown += p.hp - before;
      }
    }
    this.healShowTimer -= dt;
    if (this.healShowTimer <= 0 && this.healShown >= 1) {
      this.healShowTimer = 0.5;
      game.effects.damageNumber(p.x - 6, p.y - 30, `+${Math.floor(this.healShown)}`, '#39ff88');
      this.healShown = 0;
    }
  },

  drawHeals(ctx) {
    const H = this.cfg.healZones;
    if (!H) return;
    const t = performance.now() / 1000;
    for (const z of this.heals) {
      const left = H.life - z.t;
      const appear = Math.min(1, z.t / 0.3);
      const fading = left < 1.5 && Math.floor(left * 8) % 2 === 0; // clignote avant de disparaître
      const r = Math.round(H.radius * appear);
      const x = Math.round(z.x);
      const y = Math.round(z.y);
      ctx.globalAlpha = 0.18 + 0.08 * Math.sin(t * 6);
      ctx.fillStyle = '#39ff88';
      for (let dy = -r; dy <= r; dy += 2) {
        const w = Math.round(Math.sqrt(r * r - dy * dy));
        ctx.fillRect(x - w, y + dy, w * 2, 2);
      }
      // Anneau qui tourne + croix au centre.
      ctx.globalAlpha = fading ? 0.35 : 1;
      for (let i = 0; i < 28; i++) {
        const a = (i / 28) * Math.PI * 2 + t * 1.5;
        ctx.fillStyle = i % 2 ? '#39ff88' : '#b8ffd4';
        ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2);
      }
      const bob = Math.round(Math.sin(t * 4) * 2);
      ctx.fillStyle = '#b8ffd4';
      ctx.fillRect(x - 1, y - 6 + bob, 3, 9);
      ctx.fillRect(x - 4, y - 3 + bob, 9, 3);
      ctx.fillStyle = '#39ff88';
      ctx.fillRect(x, y - 5 + bob, 1, 7);
      ctx.fillRect(x - 3, y - 2 + bob, 7, 1);
    }
    ctx.globalAlpha = 1;
  },

  /* ---------- Traînée lumineuse de la princesse ---------- */

  updateTrail(dt, game) {
    if (!this.cfg.trail) return;
    for (const t of this.trail) t.life -= dt;
    while (this.trail.length && this.trail[0].life <= 0) this.trail.shift();
    this.trailTimer -= dt;
    const p = game.player;
    if (this.trailTimer <= 0 && p.moving) {
      this.trailTimer = 0.035;
      this.trail.push({ x: Math.round(p.x), y: Math.round(p.y), key: p.currentFrameKey(), flip: p.facing !== p.cfg.sprite.nativeFacing, life: 0.25 });
    }
  },

  kickBars() {
    for (let i = 0; i < this.bars.length; i++) {
      const v = (this.drop ? 0.5 : 0.2) + Math.random() * (this.drop ? 0.5 : 0.3);
      this.bars[i] = Math.max(this.bars[i], v);
    }
  },

  /* Coupures horizontales de l'image, décalées au hasard. */
  startGlitch(game) {
    this.glitch = 0.12;
    const h = game.canvas.height;
    this.slices = [];
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      this.slices.push({
        y: Math.floor(Math.random() * h),
        h: 2 + Math.floor(Math.random() * 10),
        dx: (Math.random() < 0.5 ? -1 : 1) * (3 + Math.floor(Math.random() * 8)),
        color: ['#00e5ff', '#ff2bd6'][Math.floor(Math.random() * 2)],
      });
    }
  },

  /* ---------- Dessin dans le monde (sous les personnages) ---------- */
  drawWorld(ctx, game) {
    if (!this.on) return;
    const c = this.cfg;
    this.drawHeals(ctx);
    if (game.state !== 'playing') return;
    // Traînée : silhouettes lumineuses qui s'effacent.
    if (c.trail) {
      const s = game.player.cfg.sprite;
      ctx.globalCompositeOperation = 'lighter';
      for (const t of this.trail) {
        const img = G.assets.get(t.key);
        if (!img) continue;
        ctx.globalAlpha = (t.life / 0.25) * 0.45;
        if (t.flip) {
          ctx.save();
          ctx.translate(t.x * 2, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(img, t.x - s.anchorX, t.y - s.anchorY);
          ctx.restore();
        } else ctx.drawImage(img, t.x - s.anchorX, t.y - s.anchorY);
      }
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }
    // Lasers : ligne pointillée qui clignote, puis rayon épais.
    if (c.lasers) {
      const a = game.arena;
      const s = this.clock;
      const W = c.lasers.width;
      for (const l of this.lasers) {
        const firing = s >= l.fireAt && s < l.endAt;
        const after = s >= l.endAt;
        const len = l.horizontal ? a.width : a.height;
        if (firing || after) {
          const k = after ? 1 - (s - l.endAt) / 0.3 : 1;
          ctx.globalAlpha = Math.max(0, k);
          ctx.fillStyle = l.color;
          const half = Math.round(W / 2);
          if (l.horizontal) ctx.fillRect(0, Math.round(l.pos) - half, len, W);
          else ctx.fillRect(Math.round(l.pos) - half, 0, W, len);
          ctx.fillStyle = '#ffffff';
          if (l.horizontal) ctx.fillRect(0, Math.round(l.pos) - 1, len, 2);
          else ctx.fillRect(Math.round(l.pos) - 1, 0, 2, len);
        } else {
          const left = l.fireAt - s;
          const blink = Math.floor(left * 12) % 2 === 0;
          ctx.globalAlpha = blink ? 0.9 : 0.35;
          ctx.fillStyle = l.color;
          for (let i = 0; i < len; i += 6) {
            if (l.horizontal) ctx.fillRect(i, Math.round(l.pos), 3, 1);
            else ctx.fillRect(Math.round(l.pos), i, 1, 3);
          }
          ctx.globalAlpha = 0.12;
          const half = Math.round(W / 2);
          if (l.horizontal) ctx.fillRect(0, Math.round(l.pos) - half, len, W);
          else ctx.fillRect(Math.round(l.pos) - half, 0, W, len);
        }
      }
      ctx.globalAlpha = 1;
    }
  },

  /* ---------- Par-dessus le monde, en coordonnées écran ---------- */
  draw(ctx, game) {
    if (!this.on || game.state !== 'playing') return; // pas pendant la cinématique de fin
    const c = this.cfg;
    const W = game.canvas.width;
    const H = game.canvas.height;
    const t = performance.now() / 1000;
    const neon = this.neon;

    // Coupures glitch : on recopie des bandes de l'image, décalées (et teintées en néon).
    if (this.glitch > 0) {
      for (const sl of this.slices) {
        ctx.drawImage(game.canvas, 0, sl.y, W, sl.h, sl.dx, sl.y, W, sl.h);
        if (neon) {
          ctx.globalAlpha = 0.25;
          ctx.fillStyle = sl.color;
          ctx.fillRect(0, sl.y, W, sl.h);
          ctx.globalAlpha = 1;
        }
      }
    }

    if (!this.drop && !neon) {
      // Passage calme du feu : la fumée assombrit l'écran.
      ctx.globalAlpha = 0.22 + 0.06 * Math.sin(t * 2);
      ctx.fillStyle = '#0c0504';
      ctx.fillRect(0, 0, W, H);
    }

    // Flash au temps (doux : jamais plus que « flash »).
    const cols = neon ? ['#00e5ff', '#ff2bd6', '#a64dff'] : ['#ff3a1a', '#ff8a1a', '#d01a4a'];
    ctx.globalAlpha = c.flash * this.pulse * (this.drop ? 1 : 0.5);
    ctx.fillStyle = cols[this.color];
    ctx.fillRect(0, 0, W, H);

    // Bords de l'écran qui pompent avec la grosse caisse.
    const edge = Math.round(4 + this.pulse * 8 + this.barPulse * 6);
    const e1 = neon ? (this.color % 2 ? '#ff2bd6' : '#00e5ff') : '#ff5a1a';
    const e2 = neon ? '#2a1a6a' : '#ac3232';
    for (let i = 0; i < edge; i += 2) {
      ctx.globalAlpha = (1 - i / edge) * (0.35 + this.pulse * 0.4);
      ctx.fillStyle = i % 4 ? e1 : e2;
      ctx.fillRect(0, i, W, 2);
      ctx.fillRect(0, H - i - 2, W, 2);
      ctx.fillRect(i, 0, 2, H);
      ctx.fillRect(W - i - 2, 0, 2, H);
    }

    if (neon) this.drawNeonScreen(ctx, W, H, t);
    else this.drawFireScreen(ctx, W, H, t);
    ctx.globalAlpha = 1;
  },

  drawFireScreen(ctx, W, H, t) {
    // Flammes qui lèchent le bas de l'écran.
    const fl = ['#ac3232', '#e8641a', '#ffa236', '#fbf236'];
    ctx.globalAlpha = 0.85;
    for (let x = 0; x < W; x += 4) {
      const h = Math.max(0, Math.round(3 + (Math.sin(x * 0.37 + t * 9) + 1) * 3 + this.pulse * 10 * (this.drop ? 1 : 0.4)));
      for (let k = 0; k < h; k++) {
        ctx.fillStyle = fl[Math.min(3, Math.floor((k * 4) / h))];
        ctx.fillRect(x, H - 1 - k, k < h - 2 ? 3 : 2, 1);
      }
    }
    // Braises qui montent partout sur l'écran.
    for (let i = 0; i < (this.drop ? 40 : 15); i++) {
      const k = (t * (0.3 + (i % 5) * 0.08) + i * 0.137) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = i % 3 ? '#ffa236' : '#fbf236';
      ctx.fillRect(Math.round((i * 97.3 + Math.sin(t + i) * 8) % W), Math.round(H - k * H), 1, 1);
    }
  },

  drawNeonScreen(ctx, W, H, t) {
    // Lignes de balayage d'un vieil écran.
    ctx.globalAlpha = 0.1;
    ctx.fillStyle = '#000000';
    for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1);
    // Égaliseur en bas de l'écran, qui saute sur chaque temps.
    const n = this.bars.length;
    const bw = W / n;
    const grad = ['#2a1a6a', '#a64dff', '#ff2bd6', '#00e5ff'];
    for (let i = 0; i < n; i++) {
      const h = Math.round(this.bars[i] * (this.drop ? 34 : 18));
      for (let k = 0; k < h; k += 2) {
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = grad[Math.min(3, Math.floor((k * 4) / Math.max(1, h)))];
        ctx.fillRect(Math.round(i * bw) + 1, H - 2 - k, Math.max(1, Math.round(bw) - 2), 1);
      }
    }
    // Pluie de pixels néon qui tombe.
    for (let i = 0; i < (this.drop ? 50 : 20); i++) {
      const k = (t * (0.5 + (i % 7) * 0.12) + i * 0.173) % 1;
      ctx.globalAlpha = 0.9 - k * 0.6;
      ctx.fillStyle = ['#00e5ff', '#ff2bd6', '#39ff88', '#fff23a'][i % 4];
      const x = Math.round((i * 61.7) % W);
      const y = Math.round(k * H);
      ctx.fillRect(x, y, 1, 3);
    }
  },
};
