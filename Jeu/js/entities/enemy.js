/* ==========================================================================
   ENNEMIS
   Un seul type d'objet G.Enemy, configuré par G.CONFIG.enemies.types.
   Le déplacement est délégué à un « comportement » (G.enemyBehaviors) :
   pour un nouveau type d'ennemi, il suffit souvent d'ajouter une entrée dans
   la config, et au besoin un nouveau comportement ici.
   Les ennemis sont recyclés (pool) : init() les remet à neuf.
   ========================================================================== */

G.enemyBehaviors = {
  /* Fonce droit sur le joueur. */
  chase(e, dt, game) {
    const p = game.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    e.moveX = (dx / d) * e.speed;
    e.moveY = (dy / d) * e.speed;
  },

  /* Garde ses distances, tourne autour du joueur et tire après un temps d'annonce. */
  ranged(e, dt, game) {
    const t = e.type;
    const p = game.player;
    const dx = p.x - e.x;
    const dy = p.y - e.y;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;

    let mx;
    let my;
    if (d > t.preferredDistance + 12) { mx = ux; my = uy; }          // trop loin : approche
    else if (d < t.preferredDistance - 12) { mx = -ux; my = -uy; }   // trop près : recule
    else { mx = -uy * e.strafeDir * 0.6; my = ux * e.strafeDir * 0.6; } // à bonne distance : tourne
    e.moveX = mx * e.speed;
    e.moveY = my * e.speed;

    if (e.windup > 0) {
      // Pendant l'annonce du tir, il ralentit fortement.
      e.moveX *= 0.2;
      e.moveY *= 0.2;
      e.windup -= dt;
      if (e.windup <= 0) {
        const pr = t.projectile;
        game.projectiles.spawn({
          team: 'enemy',
          x: e.x, y: e.y,
          vx: ux * pr.speed, vy: uy * pr.speed,
          radius: pr.radius,
          damage: Math.round(pr.damage * e.damageMult),
          life: pr.life,
          color: pr.color,
        });
      }
    } else {
      e.attackTimer -= dt;
      if (e.attackTimer <= 0 && d <= t.fireRange) {
        e.windup = t.windupTime;
        e.attackTimer = t.fireCooldown * (0.8 + Math.random() * 0.4);
      }
    }
  },
};

G.Enemy = class {
  static nextId = 1;

  /* typeId : clé dans G.CONFIG.enemies.types, ou directement un objet de config (boss). */
  init(typeId, x, y, elite, scale) {
    const cfg = G.CONFIG.enemies;
    const t = typeof typeId === 'string' ? cfg.types[typeId] : typeId;
    const el = cfg.elite;
    const s = scale || { hp: 1, damage: 1, speed: 1 }; // multiplicateurs de difficulté (vagues)

    this.id = G.Enemy.nextId++;
    this.typeId = typeof typeId === 'string' ? typeId : t.name;
    this.isBoss = false;
    this.brain = null;          // cerveau de boss (G.BossBrain), sinon null
    this.untargetable = false;  // boss protégé : ignoré par les armes (bossMechanics.js)
    this.orbit = null;          // tourne autour d'un autre ennemi (joyaux du roi)
    this.owner = null;          // maître à rejoindre (cendreux du niveau 4)
    this.healOwner = 0;
    this.invulnerable = false;  // boss pendant un changement de phase
    this.colorOverride = null;  // couleur de phase d'un boss (placeholder)
    this.type = t;
    this.elite = elite;
    this.behavior = G.enemyBehaviors[t.behavior] || G.enemyBehaviors.chase;

    this.damageMult = (elite ? el.damageMultiplier : 1) * s.damage;
    this.maxHp = Math.round(t.hp * (elite ? el.hpMultiplier : 1) * s.hp);
    this.hp = this.maxHp;
    this.damage = Math.round(t.damage * this.damageMult);
    const variation = 1 + (Math.random() * 2 - 1) * cfg.speedVariation;
    this.speed = t.speed * (elite ? el.speedMultiplier : 1) * s.speed * variation;
    const sizeMult = elite ? el.sizeMultiplier : 1;
    this.radius = t.radius * sizeMult;
    this.size = Math.round(t.size * sizeMult);
    this.xp = t.xp * (elite ? el.xpMultiplier : 1);
    this.knockbackResist = Math.min(1, (t.knockbackResist || 0) + (elite ? el.extraKnockbackResist : 0));

    this.x = this.prevX = x;
    this.y = this.prevY = y;
    this.vx = 0; // vitesse de recul
    this.vy = 0;
    this.moveX = 0; // vitesse voulue par le comportement
    this.moveY = 0;
    this.facing = 1;
    this.flash = 0;
    this.slowTime = 0;  // ralentissement (runes sylvestres)
    this.slowFactor = 1;
    this.animTime = Math.random() * 10; // décale les sautillements entre ennemis
    this.alive = true;

    // Spécifique aux tireurs.
    this.attackTimer = t.fireCooldown ? Math.random() * t.fireCooldown : 0;
    this.windup = 0;
    this.strafeDir = Math.random() < 0.5 ? -1 : 1;
    return this;
  }

  /* Hauteur des pieds, pour le tri en profondeur avec le décor. */
  get sortY() {
    const sp = this.type.sprite;
    if (sp && G.assets.get(sp.key)) return this.y + sp.feetY - sp.anchorY;
    return this.y + this.size / 2;
  }

  /* Haut du dessin (pour la barre de vie et les chiffres de dégâts). */
  get topOffset() {
    const sp = this.type.sprite;
    if (sp && G.assets.get(sp.key)) return sp.anchorY;
    return Math.floor(this.size / 2);
  }

  /* Ralentit l'ennemi (vitesse × factor) pendant « time » secondes ; le plus fort ralentissement l'emporte. */
  slowDown(factor, time) {
    if (this.slowTime <= 0 || factor < this.slowFactor) this.slowFactor = factor;
    this.slowTime = Math.max(this.slowTime, time);
  }

  takeDamage(amount, kx, ky, game) {
    if (!this.alive || this.invulnerable) return;
    this.hp -= amount;
    // Un boss ne peut pas sauter une phase d'un seul coup.
    if (this.brain) this.hp = Math.max(this.hp, this.brain.hpFloor());
    const k = 1 - this.knockbackResist;
    this.vx += kx * k;
    this.vy += ky * k;
    this.flash = G.CONFIG.effects.hitFlashTime;
    game.effects.damageNumber(this.x, this.y - this.topOffset - 8, amount);
    game.effects.burst(this.x, this.y);
    if (this.hp <= 0) {
      this.alive = false;
      game.effects.burst(this.x, this.y, this.type.color, this.elite ? 14 : 7);
      game.onEnemyKilled(this);
    }
  }

  update(dt, game) {
    this.prevX = this.x;
    this.prevY = this.y;

    this.behavior(this, dt, game);
    if (this.slowTime > 0) {
      this.slowTime -= dt;
      this.moveX *= this.slowFactor;
      this.moveY *= this.slowFactor;
    } else {
      this.slowFactor = 1;
    }
    this.x += (this.moveX + this.vx) * dt;
    this.y += (this.moveY + this.vy) * dt;

    const f = Math.exp(-G.CONFIG.enemies.friction * dt);
    this.vx *= f;
    this.vy *= f;
    if (this.flash > 0) this.flash -= dt;
    this.animTime += dt;
    if (this.moveX < -1) this.facing = -1;
    else if (this.moveX > 1) this.facing = 1;
  }

  draw(ctx, alpha) {
    const x = Math.round(G.math.lerp(this.prevX, this.x, alpha));
    const y = Math.round(G.math.lerp(this.prevY, this.y, alpha));
    const t = this.type;
    const size = this.size;
    const half = Math.floor(size / 2);

    // Annonce de tir : clignote en blanc.
    const telegraph = this.windup > 0 && Math.floor(this.windup * 20) % 2 === 0;
    const white = this.flash > 0 || telegraph;

    const sp = t.sprite;
    const img = sp ? G.assets.get(sp.key) : null;
    let top = y - half;
    if (img) {
      // Sprite à taille réelle (jamais déformé), retourné selon la direction.
      const feet = y + sp.feetY - sp.anchorY;
      // Ombre proportionnelle à la taille de l'ennemi.
      const sw = Math.max(5, Math.round(this.radius));
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x - sw, feet - 1, sw * 2, 1);
      ctx.fillRect(x - sw + 2, feet, sw * 2 - 4, 1);

      // Sautillement d'un pixel (marche du chevalier, battement d'ailes du moucheron).
      const bob = sp.bobPixels && (this.animTime % sp.bobPeriod) < sp.bobPeriod / 2 ? sp.bobPixels : 0;
      const flip = this.facing !== sp.nativeFacing;
      const left = flip ? x - (img.width - sp.anchorX) : x - sp.anchorX;
      top = y - sp.anchorY - bob;
      if (this.elite) {
        // Contour doré d'un pixel autour de la silhouette.
        const gold = G.Enemy.silhouette(img, G.CONFIG.enemies.elite.outlineColor);
        for (const [ox, oy] of G.Enemy.OUTLINE) this.blit(ctx, gold, left + ox, top + oy, flip);
      }
      this.blit(ctx, white ? G.Enemy.silhouette(img, '#ffffff') : img, left, top, flip);
      // Boss : teinte de la phase en cours (ex. rouge en phase 3).
      if (this.colorOverride && !white) {
        ctx.globalAlpha = G.CONFIG.enemies.phaseTintAlpha || 0.3;
        this.blit(ctx, G.Enemy.silhouette(img, this.colorOverride), left, top, flip);
        ctx.globalAlpha = 1;
      }
    } else {
      // Ombre
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.fillRect(x - half + 1, y + half - 1, size - 2, 2);
      if (this.elite) this.fillShape(ctx, t.shape, x, y, size + 2, G.CONFIG.enemies.elite.outlineColor);
      this.fillShape(ctx, t.shape, x, y, size, white ? '#ffffff' : (this.colorOverride || t.color));
      // Deux « yeux » pour voir la direction.
      if (!white) {
        ctx.fillStyle = '#120e1a';
        const ex = x + this.facing * Math.max(1, Math.floor(size / 5));
        ctx.fillRect(ex - 2, y - 2, 1, 2);
        ctx.fillRect(ex + 1, y - 2, 1, 2);
      }
    }

    // Barre de vie pour les ennemis costauds, quand ils sont blessés.
    if ((t.showHpBar || this.elite) && this.hp < this.maxHp) {
      const w = Math.max(10, size);
      const bx = x - Math.floor(w / 2);
      const by = top - 5;
      ctx.fillStyle = '#120e1a';
      ctx.fillRect(bx, by, w, 2);
      ctx.fillStyle = '#e04848';
      ctx.fillRect(bx, by, Math.max(0, Math.round((w * this.hp) / this.maxHp)), 2);
    }
  }

  /* Dessine une image, retournée horizontalement si besoin (sans déformation). */
  blit(ctx, img, left, top, flip) {
    if (!flip) {
      ctx.drawImage(img, left, top);
      return;
    }
    ctx.save();
    ctx.translate(left * 2 + img.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(img, left, top);
    ctx.restore();
  }

  fillShape(ctx, shape, x, y, size, color) {
    const half = Math.floor(size / 2);
    ctx.fillStyle = color;
    if (shape === 'circle') {
      // Disque « pixel » : des lignes horizontales, sans anticrénelage.
      const r = size / 2;
      for (let row = 0; row < size; row++) {
        const dy = row - r + 0.5;
        const w = Math.round(Math.sqrt(Math.max(0, r * r - dy * dy)) * 2);
        ctx.fillRect(x - Math.floor(w / 2), y - half + row, w, 1);
      }
    } else {
      ctx.fillRect(x - half, y - half, size, size);
    }
  }
};

/* Décalages du contour d'élite (4 directions, 1 pixel). */
G.Enemy.OUTLINE = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/* Silhouette unie d'un sprite (flash blanc, contour doré), calculée une fois. */
G.Enemy.silhouetteCache = new Map();
G.Enemy.silhouette = (img, color) => {
  const cache = G.Enemy.silhouetteCache;
  let byColor = cache.get(img);
  if (!byColor) cache.set(img, (byColor = new Map()));
  let c = byColor.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = img.width;
  c.height = img.height;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  g.globalCompositeOperation = 'source-in';
  g.fillStyle = color;
  g.fillRect(0, 0, c.width, c.height);
  byColor.set(color, c);
  return c;
};
