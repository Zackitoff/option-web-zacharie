/* ==========================================================================
   ARÈNE : FORÊT ENCHANTÉE
   - Le sol (tuiles + petit décor à plat) est dessiné UNE SEULE FOIS dans un
     canvas hors écran, puis recopié à chaque image : très peu coûteux.
   - Les éléments hauts (buissons, souches, cristaux, arbres de la lisière)
     sont des « props » triés en profondeur avec les personnages : le héros
     passe devant ou derrière selon sa position.
   - Les halos lumineux et lucioles sont gérés par G.Ambience.
   Si une image manque, on retombe sur un damier de couleur.
   ========================================================================== */

/* Élément de décor vertical, ancré par le bas (ses « pieds »). */
G.Prop = class {
  constructor(key, x, y, flip = false) {
    this.key = key;
    this.img = G.assets.get(key);
    this.x = Math.round(x);
    this.y = Math.round(y); // base de l'élément (sert au tri en profondeur)
    this.flip = flip;
  }

  get sortY() {
    return this.y;
  }

  isVisible(cam) {
    const img = this.img;
    if (!img) return false;
    return this.x + img.width / 2 > cam.x && this.x - img.width / 2 < cam.x + cam.w
      && this.y > cam.y && this.y - img.height < cam.y + cam.h;
  }

  draw(ctx) {
    const img = this.img;
    const left = this.x - Math.floor(img.width / 2);
    const top = this.y - img.height;
    if (this.flip) {
      ctx.save();
      ctx.translate(this.x * 2, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, left, top);
      ctx.restore();
    } else {
      ctx.drawImage(img, left, top);
    }
  }
};

G.Arena = class {
  constructor(cfg) {
    this.cfg = cfg;
    this.width = cfg.width;
    this.height = cfg.height;
    this.rand = G.math.seededRandom(cfg.seed);
    this.props = [];
    this.lights = []; // { x, y, key } : positions des éléments lumineux
    this.canvas = this.prerenderGround();
    this.placeLamps();
    this.placeProps();
    this.placeBorderTrees();
  }

  /* ---------- Sol ---------- */

  prerenderGround() {
    const { width, height, tileSize: t, border: b } = this.cfg;
    const c = document.createElement('canvas');
    c.width = width + b * 2;
    c.height = height + b * 2;
    const g = c.getContext('2d');
    const rand = this.rand;

    // Tuiles (y compris sous la lisière, qui utilise une tuile plus sombre).
    for (let y = -b; y < height + b; y += t) {
      for (let x = -b; x < width + b; x += t) {
        const inside = x >= 0 && y >= 0 && x < width && y < height;
        const key = inside ? G.math.weightedPick(this.cfg.floorTiles, rand) : this.cfg.outsideTile;
        const img = G.assets.get(key);
        if (img) {
          g.drawImage(img, x + b, y + b);
        } else {
          g.fillStyle = this.cfg.fallbackColors[((x + y) / t) & 1];
          g.fillRect(x + b, y + b, t, t);
        }
      }
    }

    this.drawPaths(g);

    // Petit décor à plat (pas d'herbe ni de fleurs au milieu des chemins).
    const gd = this.cfg.groundDecor;
    for (let i = 0; i < gd.count; i++) {
      const key = G.math.weightedPick(gd.weights, rand);
      const img = G.assets.get(key);
      const pos = this.randomFreePosition(16);
      if (!img || !pos) continue;
      if (key !== 'stones' && this.onPath(pos.x, pos.y - 2)) continue;
      g.drawImage(img, Math.round(pos.x - img.width / 2) + b, Math.round(pos.y - img.height) + b);
      if (this.cfg.lights[key]) this.lights.push({ key, x: pos.x, y: pos.y - img.height / 2 });
    }
    return c;
  }

  /* ---------- Chemins ---------- */

  /* 0 = herbe, 1 = bordure du chemin, 2 = chemin. */
  onPath(x, y) {
    const m = this.pathMask;
    if (!m) return false;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return false;
    return m[iy * this.width + ix] > 0;
  }

  /* Trace les chemins dans un masque, puis les colorie pixel par pixel
     (texture, cailloux, bordure irrégulière) directement dans le sol. */
  drawPaths(g) {
    const p = this.cfg.paths;
    if (!p) return;
    const W = this.width;
    const H = this.height;
    const mask = new Uint8Array(W * H);
    const rand = this.rand;

    const stamp = (cx, cy, r, val) => {
      const ri = Math.ceil(r);
      for (let dy = -ri; dy <= ri; dy++) {
        const y = Math.round(cy) + dy;
        if (y < 0 || y >= H) continue;
        const half = Math.floor(Math.sqrt(Math.max(0, r * r - dy * dy)));
        for (let dx = -half; dx <= half; dx++) {
          const x = Math.round(cx) + dx;
          if (x < 0 || x >= W) continue;
          const i = y * W + x;
          if (mask[i] < val) mask[i] = val;
        }
      }
    };
    // Une courbe = une suite de points ; on tamponne bordure puis chemin.
    const curves = [];
    const cx = W / 2;
    const cy = H / 2;

    // Chaque point de courbe = [x, y, largeur]. La largeur varie pour un tracé organique.
    const widthAt = (base, d, ph) => base * (1
      + p.widthVariation * 0.65 * Math.sin(d * 0.019 + ph)
      + p.widthVariation * 0.35 * Math.sin(d * 0.053 + ph * 2.3));

    // Clairière centrale aux bords irréguliers (plusieurs disques qui se chevauchent).
    const plaza = [[cx, cy, p.plazaRadius * 0.72]];
    const php = rand() * 6.28;
    for (let a = 0; a < Math.PI * 2; a += 0.12) {
      const r = p.plazaRadius * (0.25 + 0.1 * Math.sin(a * 3 + php) + 0.06 * Math.sin(a * 7 + php * 2));
      plaza.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r, p.plazaRadius * (0.7 + 0.08 * Math.sin(a * 5 + php))]);
    }
    curves.push({ pts: plaza, lamps: false });

    // Grande boucle ondulée.
    const ring = [];
    const ph1 = rand() * 6.28;
    const ph2 = rand() * 6.28;
    const ph3 = rand() * 6.28;
    let dist = 0;
    let prev = null;
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.003) {
      const r = p.ringRadius + Math.sin(a * 3 + ph1) * 55 + Math.sin(a * 5 + ph2) * 24 + Math.sin(a * 11 + ph3) * 8;
      const x = cx + Math.cos(a) * r;
      const y = cy + Math.sin(a) * r;
      if (prev) dist += Math.hypot(x - prev[0], y - prev[1]);
      prev = [x, y];
      ring.push([x, y, widthAt(p.ringWidth, dist, ph1)]);
    }
    curves.push({ pts: ring, lamps: true });

    // Sentiers sinueux du centre vers les bords (deux ondulations superposées).
    for (let k = 0; k < p.spokes; k++) {
      const ang = (k / p.spokes) * Math.PI * 2 + rand() * 0.5;
      const len = Math.max(W, H);
      const f1 = 0.007 + rand() * 0.005;
      const f2 = 0.02 + rand() * 0.01;
      const amp1 = 30 + rand() * 30;
      const amp2 = 6 + rand() * 8;
      const ph = rand() * 6.28;
      const pts = [];
      for (let d = 0; d < len; d += 2) {
        const ramp = Math.min(1, d / 140);
        const off = (Math.sin(d * f1 + ph) * amp1 + Math.sin(d * f2 + ph * 1.7) * amp2) * ramp;
        const x = cx + Math.cos(ang) * d - Math.sin(ang) * off;
        const y = cy + Math.sin(ang) * d + Math.cos(ang) * off;
        if (x < -10 || y < -10 || x > W + 10 || y > H + 10) break;
        pts.push([x, y, widthAt(p.spokeWidth, d, ph)]);
      }
      curves.push({ pts, lamps: true });
    }

    // Élargissements ponctuels : de petites « flaques » de chemin sur les côtés.
    const bulges = [];
    for (const c of curves) {
      if (!c.lamps) continue;
      let acc = 0;
      for (let i = 1; i < c.pts.length; i++) {
        acc += Math.hypot(c.pts[i][0] - c.pts[i - 1][0], c.pts[i][1] - c.pts[i - 1][1]);
        if (acc < p.bulgeEvery * (0.6 + rand() * 0.8)) continue;
        acc = 0;
        const [x, y, w] = c.pts[i];
        const a = rand() * 6.28;
        bulges.push([x + Math.cos(a) * w * 0.6, y + Math.sin(a) * w * 0.6, w * (0.6 + rand() * 0.5)]);
      }
    }
    curves.push({ pts: bulges, lamps: false });

    for (const c of curves) for (const [x, y, w] of c.pts) stamp(x, y, w + p.edgeWidth, 1);
    for (const c of curves) for (const [x, y, w] of c.pts) stamp(x, y, w, 2);
    this.pathCurves = curves;
    this.pathMask = mask;

    // Coloriage direct des pixels du sol.
    const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
    const col = {
      edge: hex(p.colors.edge), base: hex(p.colors.base), light: hex(p.colors.light),
      dark: hex(p.colors.dark), pebble: hex(p.colors.pebble),
    };
    // Hachage déterministe : la texture se fait par petits blocs, pas pixel par pixel.
    const hash = (x, y) => {
      let h = (x * 374761393 + y * 668265263 + this.cfg.seed * 1442695041) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const isPath = (x, y) => x >= 0 && y >= 0 && x < W && y < H && mask[y * W + x] === 2;
    const b = this.cfg.border;
    const img = g.getImageData(b, b, W, H);
    const d = img.data;
    for (let i = 0; i < mask.length; i++) {
      const m = mask[i];
      if (!m) continue;
      const x = i % W;
      const y = (i / W) | 0;
      let c;
      if (m === 1) {
        if (hash(x, y) < 0.3) continue; // bordure irrégulière : l'herbe mord un peu sur le chemin
        c = col.edge;
      } else {
        // Taches de 2×2 px plus claires ou plus sombres.
        const r = hash(x >> 1, y >> 1);
        c = r < 0.07 ? col.light : r < 0.14 ? col.dark : col.base;
        // Petits cailloux de 2 px avec une ombre dessous, sur une grille 6×6 décalée.
        const cell = hash((x / 6) | 0, ((y / 6) | 0) + 999);
        if (cell < 0.08) {
          const px = ((x / 6) | 0) * 6 + 2;
          const py = ((y / 6) | 0) * 6 + 2;
          if ((x === px || x === px + 1) && y === py && isPath(px, py + 1)) c = col.pebble;
          else if ((x === px || x === px + 1) && y === py + 1) c = col.dark;
        }
      }
      const o = i * 4;
      d[o] = c[0];
      d[o + 1] = c[1];
      d[o + 2] = c[2];
    }
    g.putImageData(img, b, b);
  }

  /* Lampes : tout autour de la clairière, puis régulièrement le long des
     chemins, en alternant les côtés. */
  placeLamps() {
    const lc = this.cfg.paths && this.cfg.paths.lamps;
    if (!lc || !this.pathCurves) return;
    const kinds = lc.kinds.filter((k) => G.assets.get(k));
    if (!kinds.length) return;
    const placed = [];
    const p = this.cfg.paths;
    const tryPlace = (x, y) => {
      if (x < 12 || y < 30 || x > this.width - 12 || y > this.height - 6) return;
      if (this.onPathCore(x, y)) return; // jamais au milieu du chemin
      if (placed.some((q) => Math.hypot(q[0] - x, q[1] - y) < lc.minDistance)) return;
      placed.push([x, y]);
      const key = kinds[Math.floor(this.rand() * kinds.length)];
      this.props.push(new G.Prop(key, x, y));
      this.lights.push({ key, x, y: y - 18 }); // la lumière est dans la lanterne, en haut du poteau
    };

    // Autour de la clairière.
    const cx = this.width / 2;
    const cy = this.height / 2;
    for (let i = 0; i < lc.plazaCount; i++) {
      const a = (i / lc.plazaCount) * Math.PI * 2 + 0.3;
      const r = p.plazaRadius + p.edgeWidth + lc.offset + 4;
      tryPlace(cx + Math.cos(a) * r, cy + Math.sin(a) * r + 6);
    }

    // Le long des chemins.
    for (const c of this.pathCurves) {
      if (!c.lamps) continue;
      let acc = lc.spacing * 0.5;
      let side = 1;
      for (let i = 1; i < c.pts.length; i++) {
        const [x0, y0] = c.pts[i - 1];
        const [x1, y1, w] = c.pts[i];
        const seg = Math.hypot(x1 - x0, y1 - y0);
        acc += seg;
        if (acc < lc.spacing || seg === 0) continue;
        acc = 0;
        // Normale au chemin, côté alterné.
        const nx = -(y1 - y0) / seg;
        const ny = (x1 - x0) / seg;
        const off = w + p.edgeWidth + lc.offset;
        tryPlace(x1 + nx * off * side, y1 + ny * off * side);
        side = -side;
      }
    }
  }

  /* Vrai au cœur du chemin (pas sur sa bordure). */
  onPathCore(x, y) {
    const m = this.pathMask;
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    if (!m || ix < 0 || iy < 0 || ix >= this.width || iy >= this.height) return false;
    return m[iy * this.width + ix] === 2;
  }

  /* Position dans l'arène, hors de la zone dégagée du départ. */
  randomFreePosition(margin) {
    const cx = this.width / 2;
    const cy = this.height / 2;
    for (let tries = 0; tries < 20; tries++) {
      const x = margin + this.rand() * (this.width - margin * 2);
      const y = margin + this.rand() * (this.height - margin * 2);
      if (Math.hypot(x - cx, y - cy) > this.cfg.clearRadius) return { x, y };
    }
    return null;
  }

  /* ---------- Éléments hauts ---------- */

  placeProps() {
    const p = this.cfg.props;
    for (let i = 0; i < p.count; i++) {
      const key = G.math.weightedPick(p.weights, this.rand);
      const pos = this.randomFreePosition(24);
      if (!pos || !G.assets.get(key)) continue;
      this.props.push(new G.Prop(key, pos.x, pos.y, this.rand() < 0.5));
      if (this.cfg.lights[key]) this.lights.push({ key, x: pos.x, y: pos.y - G.assets.get(key).height / 2 });
    }
  }

  /* Rangées d'arbres juste à l'extérieur de la zone jouable, sur les 4 côtés. */
  placeBorderTrees() {
    const bt = this.cfg.borderTrees;
    const kinds = bt.kinds.filter((k) => G.assets.get(k));
    if (!kinds.length) return;
    const { width: w, height: h } = this;
    const sp = bt.spacing;
    const jitter = () => (this.rand() * 2 - 1) * sp * 0.3;
    const add = (x, y) => {
      const key = kinds[Math.floor(this.rand() * kinds.length)];
      this.props.push(new G.Prop(key, x + jitter(), y + jitter() * 0.5, this.rand() < 0.5));
    };

    for (let row = 0; row < bt.rows; row++) {
      const off = row * 22;          // chaque rangée plus loin dans la forêt
      const shift = (row % 2) * sp / 2; // rangées décalées : pas de trous
      // Haut : la base des arbres juste au-dessus de la zone jouable.
      for (let x = -sp * 2 + shift; x < w + sp * 2; x += sp) add(x, -2 - off);
      // Bas : arbres plus enfoncés pour ne pas trop cacher le bas de l'arène.
      for (let x = -sp * 2 + shift; x < w + sp * 2; x += sp) add(x, h + 44 + off);
      // Côtés.
      for (let y = 10 + shift; y < h + 40; y += sp * 0.75) {
        add(-14 - off, y);
        add(w + 14 + off, y);
      }
    }
  }

  /* Garde une entité circulaire à l'intérieur de la zone jouable. */
  clampCircle(e, r) {
    e.x = G.math.clamp(e.x, r, this.width - r);
    e.y = G.math.clamp(e.y, r, this.height - r);
  }

  draw(ctx) {
    const b = this.cfg.border;
    ctx.drawImage(this.canvas, -b, -b);
  }
};
