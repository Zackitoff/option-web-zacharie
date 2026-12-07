/* ==========================================================================
   LAMES ORBITALES
   « count » lames de lumière tournent en permanence autour du joueur, à
   « radius » pixels, à la vitesse « spin » (radians / s). Une lame blesse et
   repousse les ennemis qu'elle traverse ; un même ennemi ne peut être touché
   qu'une fois toutes les « hitInterval » secondes (quelle que soit la lame).
   Bonus du joueur : zone → rayon de l'orbite, vitesse d'attaque → rotation.
   Rendu : épées fantômes blanc bleuté (sprite pixel pré-tourné, contour sombre
   pour rester lisibles sur le champ de force), halo et images fantômes.
   ========================================================================== */
G.OrbitBlades = class extends G.Weapon {
  constructor(id, owner) {
    super(id, owner);
    this.angle = 0;
    this.time = 0;
    this.nextHit = new Map(); // ennemi → moment où il peut être retouché
    this.pruneTimer = 0;
    G.sfx.play('orbitBladesAppear'); // arme obtenue : les lames apparaissent
  }

  /* Une lame de plus : on rejoue le son d'apparition. */
  levelUp() {
    const before = this.stats.count;
    const ok = super.levelUp();
    if (ok && this.stats.count > before) G.sfx.play('orbitBladesAppear');
    return ok;
  }

  get range() {
    return this.stats.radius * this.owner.areaMultiplier;
  }

  get spin() {
    return this.stats.spin * this.owner.attackSpeedMultiplier;
  }

  /* Position de la lame i autour du point (x, y). */
  bladeAngle(i) {
    return this.angle + (i / this.stats.count) * Math.PI * 2;
  }

  update(dt, game) {
    this.time += dt;
    this.angle = (this.angle + this.spin * dt) % (Math.PI * 2);

    const o = this.owner;
    const s = this.stats;
    const r = this.range;
    const hitR = this.cfg.bladeHitRadius;
    const damage = this.damage;
    for (let i = 0; i < s.count; i++) {
      const a = this.bladeAngle(i);
      const bx = o.x + Math.cos(a) * r;
      const by = o.y - this.cfg.fx.offsetY + Math.sin(a) * r; // même hauteur que le dessin
      for (const e of game.queryEnemies(bx, by, hitR)) {
        if (!e.alive) continue;
        const dx = e.x - bx;
        const dy = e.y - by;
        if (dx * dx + dy * dy > (hitR + e.radius) ** 2) continue;
        const t = this.nextHit.get(e);
        if (t !== undefined && t > this.time) continue;
        this.nextHit.set(e, this.time + s.hitInterval);
        // Recul vers l'extérieur de l'orbite.
        const ox = e.x - o.x;
        const oy = e.y - o.y;
        const od = Math.hypot(ox, oy) || 1;
        e.takeDamage(damage, (ox / od) * s.knockback, (oy / od) * s.knockback, game);
        game.effects.burst(bx, by, this.cfg.fx.colors.light, 3);
      }
    }

    // Ménage : on oublie les ennemis qui peuvent de toute façon être retouchés.
    this.pruneTimer -= dt;
    if (this.pruneTimer <= 0) {
      this.pruneTimer = 2;
      for (const [e, t] of this.nextHit) if (t <= this.time || !e.alive) this.nextHit.delete(e);
    }
  }

  /* ---------- Rendu ---------- */

  /* Dessinées après les autres armes : visibles par-dessus le champ de force. */
  get drawOnTop() {
    return true;
  }

  draw(ctx, game) {
    const fx = this.cfg.fx;
    const frames = G.OrbitBlades.frames(fx);
    const n = frames.solid.length;
    const p = this.owner.renderPos(game.renderAlpha);
    const cx = Math.round(p.x);
    const cy = Math.round(p.y) - fx.offsetY; // l'orbite passe à hauteur de la taille
    const r = this.range;
    const dir = Math.sign(this.spin || 1);
    // Angle interpolé pour un mouvement fluide entre deux mises à jour.
    const base = this.angle - this.spin * (1 / 60) * (1 - game.renderAlpha);
    const frameAt = (a) => {
      const tip = a + fx.lean * dir; // pointe vers l'extérieur, penchée vers l'avant
      return ((Math.round((tip / (Math.PI * 2)) * n) % n) + n) % n;
    };

    for (let i = 0; i < this.stats.count; i++) {
      const a = base + (i / this.stats.count) * Math.PI * 2;

      // Images fantômes qui s'estompent derrière la lame.
      let alpha = fx.afterimageAlpha;
      for (let k = fx.afterimages; k >= 1; k--) {
        const ta = a - k * fx.afterimageStep * dir;
        const img = frames.ghost[frameAt(ta)];
        ctx.globalAlpha = alpha * (1 - (k - 1) / fx.afterimages);
        ctx.drawImage(img, Math.round(cx + Math.cos(ta) * r) - (img.width >> 1), Math.round(cy + Math.sin(ta) * r) - (img.height >> 1));
      }
      ctx.globalAlpha = 1;

      const bx = Math.round(cx + Math.cos(a) * r);
      const by = Math.round(cy + Math.sin(a) * r);

      // Halo bleuté additif.
      const hr = fx.haloRadius;
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = fx.haloAlpha;
      ctx.drawImage(game.ambience.halo(fx.haloColor, hr), bx - hr, by - hr);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      const img = frames.solid[frameAt(a)];
      ctx.drawImage(img, bx - (img.width >> 1), by - (img.height >> 1));
    }
  }

  /* Épée fantôme en pixel art (pointe en haut), une lettre par pixel :
     C cœur blanc, W lame claire, E ombre de la lame, G garde, g bouts de garde,
     H poignée, P pommeau. Le contour sombre est ajouté après la rotation. */
  static get SPRITE() {
    return [
      '...C...',
      '..WCW..',
      '..WCE..',
      '..WCE..',
      '..WCE..',
      '..WCE..',
      '..WCE..',
      '..WCE..',
      '..WCE..',
      'gGGGGGg',
      '.gGHGg.',
      '...H...',
      '..PPP..',
      '...P...',
    ];
  }

  /* Lame pré-dessinée dans « fx.frames » directions (rotation pixel à pixel,
     sans flou), en version pleine et en version fantôme. Calculé une fois. */
  static frames(fx) {
    if (G.OrbitBlades.cache) return G.OrbitBlades.cache;
    const src = G.OrbitBlades.SPRITE;
    const pal = fx.colors;
    const colorOf = { C: pal.core, W: pal.light, E: pal.shade, G: pal.guard, g: pal.guardDark, H: pal.grip, P: pal.pommel };
    const sh = src.length;
    const sw = src[0].length;
    const pivotX = (sw - 1) / 2;
    const pivotY = fx.pivotRow; // la lame tourne autour de ce point (milieu de la lame)
    const size = Math.ceil(Math.hypot(sw, sh) * 2) + 3;
    const half = (size - 1) / 2;
    const solid = [];
    const ghost = [];
    for (let k = 0; k < fx.frames; k++) {
      // Angle de la pointe ; dans le sprite source, la pointe est vers le haut.
      const theta = (k / fx.frames) * Math.PI * 2 + Math.PI / 2;
      const cos = Math.cos(-theta);
      const sin = Math.sin(-theta);
      const grid = new Array(size * size).fill(null);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const dx = x - half;
          const dy = y - half;
          const sx = Math.round(dx * cos - dy * sin + pivotX);
          const sy = Math.round(dx * sin + dy * cos + pivotY);
          if (sx < 0 || sy < 0 || sx >= sw || sy >= sh) continue;
          const ch = src[sy][sx];
          if (ch !== '.') grid[y * size + x] = colorOf[ch];
        }
      }
      const make = (fill, outline) => {
        const c = document.createElement('canvas');
        c.width = size;
        c.height = size;
        const g = c.getContext('2d');
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            const col = grid[y * size + x];
            if (col) {
              g.fillStyle = fill || col;
              g.fillRect(x, y, 1, 1);
            } else if (outline) {
              const near = (xx, yy) => xx >= 0 && yy >= 0 && xx < size && yy < size && grid[yy * size + xx];
              if (near(x - 1, y) || near(x + 1, y) || near(x, y - 1) || near(x, y + 1)) {
                g.fillStyle = outline;
                g.fillRect(x, y, 1, 1);
              }
            }
          }
        }
        return c;
      };
      solid.push(make(null, pal.outline));
      ghost.push(make(pal.ghost, null));
    }
    G.OrbitBlades.cache = { solid, ghost };
    return G.OrbitBlades.cache;
  }
};

G.registerWeapon('orbitBlades', G.OrbitBlades);
