/* ==========================================================================
   ZONES DANGEREUSES (attaques de boss)
   Toutes sont annoncées avant de faire mal, pour pouvoir les esquiver :
     circle : zone ronde au sol. Un disque rouge se remplit depuis le centre
              pendant « warn » secondes ; quand il est plein, la zone frappe
              (dégâts si le joueur est dedans), puis un flash clair s'affiche.
     line   : trajectoire d'une charge (aucun dégât : c'est le boss qui
              blesse en fonçant). Le boss la met à jour lui-même pendant
              qu'il vise, puis la retire.
   Dessin 100 % pixel (paliers, pointillés), sous les personnages.
   ========================================================================== */
G.HazardSystem = class {
  constructor() {
    this.list = [];
    this.pool = [];
    this.ringCache = new Map();
  }

  spawn(props) {
    const h = this.pool.pop() || {};
    h.kind = 'circle';
    h.t = 0;
    h.warn = 1;
    h.damage = 0;
    h.r = 16;
    h.impact = 0;    // > 0 : flash après la frappe
    h.done = false;
    Object.assign(h, props);
    this.list.push(h);
    return h;
  }

  remove(h) {
    h.done = true;
  }

  clear() {
    while (this.list.length) this.pool.push(this.list.pop());
  }

  update(dt, game) {
    const cfg = G.CONFIG.hazards;
    const pl = game.player;
    for (const h of this.list) {
      if (h.done) continue;
      if (h.impact > 0) {
        h.impact -= dt;
        if (h.impact <= 0) h.done = true;
        continue;
      }
      h.t += dt;
      if (h.kind === 'circle' && h.t >= h.warn) {
        // Frappe !
        const dx = pl.x - h.x;
        const dy = pl.y - h.y;
        const r = h.r + pl.radius * 0.5;
        if (dx * dx + dy * dy <= r * r && h.damage > 0) pl.takeDamage(h.damage, game);
        game.effects.burst(h.x, h.y, cfg.edgeColor, 6);
        h.impact = cfg.impactTime;
      }
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      if (this.list[i].done) {
        this.pool.push(this.list[i]);
        this.list[i] = this.list[this.list.length - 1];
        this.list.pop();
      }
    }
  }

  /* Pixels d'un cercle de rayon r (calculés une fois par rayon). */
  ring(r) {
    let pts = this.ringCache.get(r);
    if (pts) return pts;
    pts = [];
    const seen = new Set();
    const n = Math.max(8, Math.ceil(Math.PI * 2 * r * 1.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const x = Math.round(Math.cos(a) * r);
      const y = Math.round(Math.sin(a) * r);
      const key = x * 1000 + y;
      if (seen.has(key)) continue;
      seen.add(key);
      pts.push(x, y);
    }
    this.ringCache.set(r, pts);
    return pts;
  }

  draw(ctx) {
    const cfg = G.CONFIG.hazards;
    const disc = G.Ambience.pixelDisc;
    for (const h of this.list) {
      if (h.done) continue;
      const x = Math.round(h.x);
      const y = Math.round(h.y);

      if (h.kind === 'circle') {
        if (h.impact > 0) {
          ctx.globalAlpha = 0.7;
          ctx.fillStyle = cfg.impactColor;
          disc(ctx, x, y, h.r);
          ctx.globalAlpha = 1;
          continue;
        }
        const k = Math.min(1, h.t / h.warn);
        // Fond rouge léger + disque qui se remplit (par paliers de 2 px).
        ctx.fillStyle = cfg.warnColor;
        ctx.globalAlpha = 0.28;
        disc(ctx, x, y, h.r);
        ctx.globalAlpha = 0.5;
        const fill = Math.round((h.r * k) / 2) * 2;
        if (fill > 0) disc(ctx, x, y, fill);
        // Bord qui clignote de plus en plus vite.
        const blink = Math.floor(h.t * (6 + k * 18)) % 2 === 0;
        ctx.globalAlpha = blink ? 1 : 0.55;
        ctx.fillStyle = cfg.edgeColor;
        const pts = this.ring(h.r);
        for (let i = 0; i < pts.length; i += 2) ctx.fillRect(x + pts[i], y + pts[i + 1], 1, 1);
        ctx.globalAlpha = 1;
      } else if (h.kind === 'line') {
        // Couloir de charge : bords en pointillés + flèches qui avancent.
        const ca = Math.cos(h.angle);
        const sa = Math.sin(h.angle);
        const half = h.width / 2;
        const locked = h.locked;
        ctx.fillStyle = cfg.chargeColor;
        ctx.globalAlpha = locked ? 1 : 0.7;
        for (let s = 0; s <= h.length; s += 3) {
          const cx = h.x + ca * s;
          const cy = h.y + sa * s;
          ctx.fillRect(Math.round(cx - sa * half), Math.round(cy + ca * half), 2, 2);
          ctx.fillRect(Math.round(cx + sa * half), Math.round(cy - ca * half), 2, 2);
        }
        // Remplissage léger en damier.
        ctx.fillStyle = cfg.warnColor;
        ctx.globalAlpha = locked ? 0.55 : 0.3;
        for (let s = 0; s <= h.length; s += 2) {
          for (let w = -half + 1; w < half; w += 2) {
            ctx.fillRect(Math.round(h.x + ca * s - sa * w), Math.round(h.y + sa * s + ca * w), 2, 2);
          }
        }
        // Chevrons qui défilent vers l'avant.
        ctx.fillStyle = cfg.impactColor;
        ctx.globalAlpha = locked ? 1 : 0.7;
        const offset = (h.t * 60) % 16;
        for (let s = offset; s < h.length; s += 16) {
          for (let w = -3; w <= 3; w++) {
            const back = Math.abs(w);
            const px = h.x + ca * (s - back) - sa * w;
            const py = h.y + sa * (s - back) + ca * w;
            ctx.fillRect(Math.round(px), Math.round(py), 2, 1);
          }
        }
        ctx.globalAlpha = 1;
      }
    }
  }
};
