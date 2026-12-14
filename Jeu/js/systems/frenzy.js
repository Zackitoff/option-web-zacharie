/* ==========================================================================
   LA TRANSE DU BRASIER (niveau 4, dernière vague et boss)
   Une musique hard techno, et l'écran qui vit à son rythme pour que la
   princesse soit dépassée par les événements :
     - à chaque temps : tremblement, flash de couleur, bords de l'écran en feu ;
     - à chaque mesure : coupures « glitch » de l'image, zones de feu en plus ;
     - au début de chaque « drop » : un cercle d'ennemis et un titre ;
     - pendant les passages calmes : fumée qui assombrit l'écran, puis montée
       (tremblements de plus en plus forts) juste avant le drop suivant.
   Réglages : « hardcore.frenzy » dans data/niveau4.json.
     wave    : numéro de la vague (le boss de cette vague compris)
     music   : clé du morceau (data/audio.json)
     bpm, offset : tempo et instant du premier temps (s), mesurés sur le morceau
     drops   : [début, fin] (s) des passages avec la grosse caisse
     flash   : opacité max des flashs (rester bas : pas de stroboscope)
     dropRing, dropEnemy : ennemis qui surgissent à chaque drop
     zonesEveryBars : zones de feu en plus toutes les N mesures pendant un drop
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
  },

  get cfg() {
    return G.CONFIG.hardcore && G.CONFIG.hardcore.frenzy;
  },

  /* Vrai pendant la vague (et son boss) qui a la transe. */
  wanted(game) {
    const c = this.cfg;
    const w = game.waves;
    if (!c || !w || w.number !== c.wave) return false;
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
      if (t && t.el.duration) this.clock %= t.el.duration;
    }
    return this.clock;
  },

  update(dt, game) {
    const c = this.cfg;
    const w = game.waves;
    this.on = this.wanted(game) && (w.state === 'fight' || w.state === 'boss');
    this.pulse = Math.max(0, this.pulse - dt * 6);
    this.barPulse = Math.max(0, this.barPulse - dt * 3);
    this.glitch = Math.max(0, this.glitch - dt);
    if (!this.on) return;
    const s = this.songTime(dt);
    const P = 60 / c.bpm;
    const beat = Math.floor((s - c.offset) / P);
    const dropIndex = c.drops.findIndex(([a, b]) => s >= a && s < b);
    this.drop = dropIndex >= 0;
    if (!this.drop) this.lastDrop = -1; // le prochain drop se déclenchera
    // Temps avant le prochain drop (pour la montée).
    const next = c.drops.find(([a]) => a > s);
    this.toDrop = next ? next[0] - s : 99;

    if (beat === this.lastBeat || beat < 0) {
      if (beat < this.lastBeat) this.lastBeat = beat; // la musique a bouclé
      return;
    }
    this.lastBeat = beat;
    const bar = beat % 4 === 0;
    const cam = game.camera;

    if (this.drop) {
      // Nouveau drop : ça déferle.
      if (dropIndex !== this.lastDrop) {
        this.lastDrop = dropIndex;
        this.barPulse = 1;
        cam.shake(4, 0.5);
        game.waves.spawnRing({ enemy: c.dropEnemy, count: c.dropRing });
        game.showBanner(c.dropTitles[dropIndex % c.dropTitles.length], '');
      }
      this.pulse = 1;
      cam.shake(bar ? 2 : 1, 0.09);
      if (bar) {
        this.barPulse = 1;
        this.color = (this.color + 1) % 3;
        if ((beat / 4) % 2 === 0) this.startGlitch(game);
        if ((beat / 4) % c.zonesEveryBars === 0) G.hardcore.spawnZones(game, c.zoneCount);
      }
    } else if (this.toDrop < 4 * P * 2) {
      // Montée : deux mesures avant le drop, ça tremble de plus en plus.
      const k = 1 - this.toDrop / (8 * P);
      this.pulse = 0.4 + k * 0.6;
      cam.shake(1 + Math.round(k * 2), 0.1);
      if (this.toDrop < 2 * P) this.startGlitch(game);
    } else if (bar) {
      this.pulse = 0.35; // passage calme : un battement sourd par mesure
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
      });
    }
  },

  /* Par-dessus le monde, en coordonnées écran (pixels du jeu). */
  draw(ctx, game) {
    if (!this.on || game.state !== 'playing') return; // pas pendant la cinématique de fin
    const c = this.cfg;
    const W = game.canvas.width;
    const H = game.canvas.height;
    const t = performance.now() / 1000;

    // Coupures glitch : on recopie des bandes de l'image, décalées.
    if (this.glitch > 0) {
      for (const sl of this.slices) ctx.drawImage(game.canvas, 0, sl.y, W, sl.h, sl.dx, sl.y, W, sl.h);
    }

    // Passage calme : la fumée assombrit l'écran.
    if (!this.drop) {
      ctx.globalAlpha = 0.22 + 0.06 * Math.sin(t * 2);
      ctx.fillStyle = '#0c0504';
      ctx.fillRect(0, 0, W, H);
    }

    // Flash au temps (doux : jamais plus que « flash »).
    const cols = ['#ff3a1a', '#ff8a1a', '#d01a4a'];
    ctx.globalAlpha = c.flash * this.pulse * (this.drop ? 1 : 0.5);
    ctx.fillStyle = cols[this.color];
    ctx.fillRect(0, 0, W, H);

    // Bords de l'écran rouges, qui pompent avec la grosse caisse.
    const edge = Math.round(4 + this.pulse * 8 + this.barPulse * 6);
    for (let i = 0; i < edge; i += 2) {
      ctx.globalAlpha = (1 - i / edge) * (0.35 + this.pulse * 0.4);
      ctx.fillStyle = i % 4 ? '#ff5a1a' : '#ac3232';
      ctx.fillRect(0, i, W, 2);
      ctx.fillRect(0, H - i - 2, W, 2);
      ctx.fillRect(i, 0, 2, H);
      ctx.fillRect(W - i - 2, 0, 2, H);
    }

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
    ctx.globalAlpha = 1;
  },
};
