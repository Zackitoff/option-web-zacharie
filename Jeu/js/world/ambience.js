/* ==========================================================================
   AMBIANCE : halos lumineux pulsants et lucioles.
   Les halos sont des disques « en escalier » (3 paliers d'opacité) dessinés
   une fois dans un petit canvas, puis recopiés en mode additif ('lighter') :
   ça reste pixel art (pas de dégradé lissé) et c'est très rapide.
   ========================================================================== */
G.Ambience = class {
  constructor(arena) {
    this.arena = arena;
    this.cfg = arena.cfg;
    this.time = 0;
    this.haloCache = new Map();

    // Phase aléatoire par lumière : elles ne pulsent pas toutes ensemble.
    const rand = G.math.seededRandom(this.cfg.seed + 1);
    this.lights = arena.lights.map((l) => ({ ...l, phase: rand() * Math.PI * 2 }));

    const ff = this.cfg.fireflies;
    this.fireflies = [];
    for (let i = 0; i < ff.count; i++) {
      this.fireflies.push({
        x: rand() * arena.width,
        y: rand() * arena.height,
        // Trajectoire « flottante » : somme de deux oscillations.
        ax: 6 + rand() * 10, ay: 4 + rand() * 8,
        fx: 0.3 + rand() * 0.5, fy: 0.4 + rand() * 0.6,
        vx: (rand() * 2 - 1) * ff.speed, vy: (rand() * 2 - 1) * ff.speed,
        phase: rand() * Math.PI * 2,
        blink: 0.8 + rand() * 1.6,
        color: ff.colors[Math.floor(rand() * ff.colors.length)],
      });
    }
  }

  /* Disque pixel de rayon r rempli dans un contexte (lignes horizontales). */
  static pixelDisc(g, cx, cy, r) {
    for (let dy = -r; dy <= r; dy++) {
      const w = Math.floor(Math.sqrt(r * r - dy * dy));
      g.fillRect(cx - w, cy + dy, w * 2 + 1, 1);
    }
  }

  halo(color, radius) {
    const key = color + radius;
    let c = this.haloCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = c.height = radius * 2 + 1;
    const g = c.getContext('2d');
    g.fillStyle = color;
    [[1, 0.25], [0.7, 0.35], [0.4, 0.5]].forEach(([k, a]) => {
      g.globalAlpha = a;
      G.Ambience.pixelDisc(g, radius, radius, Math.max(1, Math.round(radius * k)));
    });
    this.haloCache.set(key, c);
    return c;
  }

  update(dt) {
    this.time += dt;
    const a = this.arena;
    for (const f of this.fireflies) {
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      // Elles rebouclent d'un bord à l'autre de l'arène.
      if (f.x < -40) f.x += a.width + 80; else if (f.x > a.width + 40) f.x -= a.width + 80;
      if (f.y < -40) f.y += a.height + 80; else if (f.y > a.height + 40) f.y -= a.height + 80;
    }
  }

  /* Halos au sol, sous les personnages. */
  drawLights(ctx, cam) {
    ctx.globalCompositeOperation = 'lighter';
    for (const l of this.lights) {
      const def = this.cfg.lights[l.key];
      const r = def.radius;
      if (l.x + r < cam.x || l.x - r > cam.x + cam.w || l.y + r < cam.y || l.y - r > cam.y + cam.h) continue;
      // Lampes : vacillement rapide comme une flamme ; le reste : pulsation lente.
      const t = this.time;
      const k = def.flicker
        ? 0.85 + 0.1 * Math.sin(t * 11 + l.phase) * Math.sin(t * 7.3 + l.phase * 2) + 0.05 * Math.sin(t * 2 + l.phase)
        : 0.7 + 0.3 * Math.sin(t * 2 + l.phase);
      ctx.globalAlpha = def.alpha * k;
      ctx.drawImage(this.halo(def.color, r), Math.round(l.x - r), Math.round(l.y - r));
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* Rayons de soleil et voile lumineux (niveau 2), par-dessus la scène, en
     coordonnées d'écran. Réglages : cfg.sunRays et cfg.haze (absents = rien).
     Les rayons glissent un peu moins vite que le décor (effet de profondeur)
     et respirent lentement. Deux paliers d'opacité : bords nets, style pixel. */
  drawOverlay(ctx, cam) {
    const rays = this.cfg.sunRays;
    const haze = this.cfg.haze;
    const vig = this.cfg.vignette;
    if (!rays && !haze && !vig) return;
    const W = ctx.canvas.width;
    const H = ctx.canvas.height;
    if (vig) {
      // Bords assombris (ombre des feuillages) : le centre paraît plus lumineux.
      if (!this.vigGrad || this.vigW !== W || this.vigH !== H) {
        this.vigW = W;
        this.vigH = H;
        const r = Math.hypot(W, H) / 2;
        this.vigGrad = ctx.createRadialGradient(W / 2, H / 2, r * (vig.inner ?? 0.45), W / 2, H / 2, r);
        this.vigGrad.addColorStop(0, 'rgba(0,0,0,0)');
        this.vigGrad.addColorStop(1, vig.color);
      }
      ctx.globalAlpha = vig.alpha;
      ctx.fillStyle = this.vigGrad;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.globalCompositeOperation = 'lighter';
    if (haze) {
      // Voile chaud qui tombe du haut de l'écran.
      if (!this.hazeGrad || this.hazeH !== H) {
        this.hazeH = H;
        this.hazeGrad = ctx.createLinearGradient(0, 0, 0, H);
        this.hazeGrad.addColorStop(0, haze.color);
        this.hazeGrad.addColorStop(haze.reach ?? 0.7, 'rgba(0,0,0,0)');
      }
      ctx.globalAlpha = haze.alpha;
      ctx.fillStyle = this.hazeGrad;
      ctx.fillRect(0, 0, W, H);
    }
    if (rays) {
      const t = this.time;
      const slope = Math.tan((rays.angle * Math.PI) / 180); // décalage horizontal par pixel de hauteur
      const span = rays.spacing * rays.count;
      ctx.fillStyle = rays.color;
      for (let i = 0; i < rays.count; i++) {
        // Position du rayon en haut de l'écran, qui reboucle quand la caméra avance.
        let x = (i * rays.spacing - cam.x * rays.parallax) % span;
        if (x < -rays.spacing) x += span;
        x += Math.sin(t * 0.13 + i * 1.7) * rays.sway;
        const w = rays.width * (0.6 + 0.4 * ((i * 7) % 5) / 4);
        const breathe = 0.55 + 0.45 * Math.sin(t * rays.pulse + i * 2.3);
        const len = H + 2; // jusqu'en bas : pas de coupure visible
        for (const [k, a] of [[1, 0.5], [0.5, 1]]) {
          const hw = (w * k) / 2;
          const top = Math.round(x);
          ctx.globalAlpha = rays.alpha * a * breathe;
          ctx.beginPath();
          ctx.moveTo(top - hw, -2);
          ctx.lineTo(top + hw, -2);
          ctx.lineTo(Math.round(top + hw * 1.6 - len * slope), len);
          ctx.lineTo(Math.round(top - hw * 1.6 - len * slope), len);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /* Lucioles, au-dessus de tout le reste. */
  drawFireflies(ctx, cam) {
    const t = this.time;
    const gr = this.cfg.fireflies.glowRadius;
    ctx.globalCompositeOperation = 'lighter';
    for (const f of this.fireflies) {
      const x = Math.round(f.x + Math.sin(t * f.fx + f.phase) * f.ax);
      const y = Math.round(f.y + Math.cos(t * f.fy + f.phase) * f.ay);
      if (x < cam.x - gr || x > cam.x + cam.w + gr || y < cam.y - gr || y > cam.y + cam.h + gr) continue;
      // Clignotement doux : allumée la plupart du temps, s'éteint par moments.
      const glow = Math.max(0, Math.sin(t * f.blink + f.phase));
      if (glow < 0.05) continue;
      ctx.globalAlpha = 0.3 * glow;
      ctx.drawImage(this.halo(f.color, gr), x - gr, y - gr);
      ctx.globalAlpha = glow;
      ctx.fillStyle = f.color;
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
};
