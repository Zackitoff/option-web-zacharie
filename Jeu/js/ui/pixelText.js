/* ==========================================================================
   TEXTE PIXEL À EMPATTEMENTS (titres « chevaleresques »)
   Une police serif (Georgia) est dessinée en petit sur un canvas, puis :
     - seuillée (pixels pleins ou vides, aucun anti-crénelage) ;
     - colorée en 3 bandes verticales (clair / moyen / sombre), comme du métal ;
     - entourée d'un contour sombre et d'une ombre d'1 pixel.
   Le canvas obtenu est agrandi en CSS (×2, ×3…) avec des pixels nets.
   Les rendus sont mis en cache : un même texte n'est calculé qu'une fois.
   ========================================================================== */
G.pixelText = {
  palettes: {
    gold: ['#fff0a8', '#ffcf3f', '#b07a1e'],
    cream: ['#fff6dc', '#e8d5a8', '#c9b183'],
    red: ['#ffb0a0', '#e04848', '#8a1f2c'],
    silver: ['#ffffff', '#d3cce6', '#8d86a3'],
  },
  outline: '#120e1a',
  font: "'Chiffres', Georgia, 'Times New Roman', serif", // 'Chiffres' : voir css/style.css
  alphaThreshold: 110,
  cache: new Map(),

  /* À attendre avant le premier rendu : charge les polices locales du canvas. */
  ready() {
    if (!document.fonts) return Promise.resolve();
    return Promise.all([
      document.fonts.load(`bold 16px ${this.font}`, '0123456789'),
      document.fonts.load(`16px ${this.font}`, '0123456789'),
    ]).catch(() => {});
  },

  /* Renvoie un canvas (non agrandi) contenant le texte. */
  render(text, { size = 16, palette = 'gold', spacing = 0 } = {}) {
    const key = `${text}|${size}|${palette}|${spacing}`;
    const cached = this.cache.get(key);
    if (cached) return cached;

    const colors = this.palettes[palette] || palette;
    const fontCss = `bold ${size}px ${this.font}`;
    const tmp = document.createElement('canvas');
    let ctx = tmp.getContext('2d', { willReadFrequently: true });
    ctx.font = fontCss;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
    const w = Math.ceil(ctx.measureText(text).width) + 6;
    const h = Math.ceil(size * 1.4) + 6;
    tmp.width = w;
    tmp.height = h;
    ctx = tmp.getContext('2d', { willReadFrequently: true }); // le redimensionnement remet le contexte à zéro
    ctx.font = fontCss;
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${spacing}px`;
    ctx.fillStyle = '#fff';
    const baseline = Math.round(size * 1.05) + 3;
    ctx.fillText(text, 2, baseline);

    // Masque : pixel plein si assez opaque.
    const src = ctx.getImageData(0, 0, w, h).data;
    const mask = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) mask[i] = src[i * 4 + 3] >= this.alphaThreshold ? 1 : 0;
    const at = (x, y) => (x >= 0 && y >= 0 && x < w && y < h ? mask[y * w + x] : 0);
    // Contour : pixel vide touchant une lettre (8 voisins).
    const ring = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (mask[y * w + x]) continue;
        for (let dy = -1; dy <= 1 && !ring[y * w + x]; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (at(x + dx, y + dy)) { ring[y * w + x] = 1; break; }
          }
        }
      }
    }

    const out = document.createElement('canvas');
    out.width = w + 1; // +1 pour l'ombre
    out.height = h + 1;
    const o = out.getContext('2d');
    const img = o.createImageData(out.width, out.height);
    const px = img.data;
    const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
    const [dark] = [rgb(this.outline)];
    const bands = colors.map(rgb);
    const put = (x, y, c) => {
      const i = (y * out.width + x) * 4;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2]; px[i + 3] = 255;
    };
    // Bandes calées sur la hauteur des majuscules (les accents restent clairs).
    const top = baseline - size * 0.72;
    const span = baseline - top;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (mask[k] || ring[k]) put(x + 1, y + 1, dark); // ombre
      }
    }
    for (let y = 0; y < h; y++) {
      const f = (y - top) / span;
      const band = f < 0.3 ? bands[0] : f < 0.65 ? bands[1] : bands[2];
      for (let x = 0; x < w; x++) {
        const k = y * w + x;
        if (mask[k]) put(x, y, band);
        else if (ring[k]) put(x, y, dark);
      }
    }
    o.putImageData(img, 0, 0);
    this.cache.set(key, out);
    return out;
  },

  /* Crée une copie affichable du rendu, agrandie de `scale` avec des pixels nets. */
  canvas(text, opts = {}) {
    const scale = opts.scale || 3;
    const src = this.render(text, opts);
    const c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    c.getContext('2d').drawImage(src, 0, 0);
    c.className = 'pixel-text' + (opts.className ? ` ${opts.className}` : '');
    // Taille voulue (en px) ; le CSS la réduit si l'écran est trop petit
    // (téléphone), en gardant les proportions (voir .pixel-text dans style.css).
    c.style.setProperty('--pw', src.width * scale);
    c.style.setProperty('--ph', src.height * scale);
    return c;
  },

  /* Remplace le contenu d'un élément par le texte pixel (lisible par les lecteurs d'écran). */
  apply(el, text, opts = {}) {
    el.replaceChildren(this.canvas(text, opts));
    el.setAttribute('aria-label', text);
  },

  /* Deux rendus dans un bouton : un normal et un « sélectionné » (le CSS choisit). */
  applyButton(el, text, opts = {}) {
    const off = this.canvas(text, { ...opts, palette: opts.palette || 'cream', className: 'pt-off' });
    const on = this.canvas(text, { ...opts, palette: opts.paletteOn || 'gold', className: 'pt-on' });
    el.replaceChildren(off, on);
    el.setAttribute('aria-label', text);
  },
};
