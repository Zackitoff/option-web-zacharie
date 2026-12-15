/* Le joueur. Son épée fait partie de son sprite : aucune arme séparée n'est dessinée. */
G.Player = class {
  constructor(x, y) {
    const c = G.CONFIG.player;
    this.cfg = c;
    this.x = x;
    this.y = y;
    this.prevX = x; // position à la mise à jour précédente (pour l'interpolation)
    this.prevY = y;
    this.radius = c.hitboxRadius;

    // Statistiques (modifiées plus tard par les améliorations).
    this.maxHp = c.maxHp;
    this.hp = c.maxHp;
    this.speed = c.speed * ((G.CONFIG.frenzy && G.CONFIG.frenzy.playerSpeed) || 1); // niveau 5 : tout va vite
    this.defense = c.defense;
    this.pickupRadius = c.pickupRadius;
    this.damageMultiplier = c.damageMultiplier;
    this.attackSpeedMultiplier = c.attackSpeedMultiplier;
    this.areaMultiplier = c.areaMultiplier;

    // Progression (remise à zéro à chaque partie : un nouveau joueur est créé).
    this.level = 1;
    this.xp = 0;
    this.xpToNext = this.xpRequired(1);
    this.pendingLevelUps = 0;
    this.statLevels = {};

    this.weapons = [];
    c.startingWeapons.forEach((id) => this.addWeapon(id));

    this.facing = c.sprite.nativeFacing;
    this.facingLock = 0; // pendant une attaque, le joueur reste tourné vers sa cible
    this.moving = false;
    this.walkTime = 0;
    this.anim = null;    // animation en cours (attaque) ; null = idle
    this.invuln = 0;     // temps d'invincibilité restant après un coup
    this.god = false;    // mode invincible (debug)
    this.pushX = 0;      // poussée subie (onde de choc d'un boss), freinée à chaque image
    this.pushY = 0;
    this.hidden = false; // caché (cinématique : pas encore entré dans la scène)
  }

  /* ---------- Dégâts ---------- */

  /* Renvoie true si le coup a été encaissé (false pendant l'invincibilité). */
  takeDamage(amount, game, source = null) {
    if (this.invuln > 0 || this.god || this.hp <= 0) return false;
    // Réduction en % fournie par les armes (ex. champ de force actif), plafonnée à 80 %.
    let reduction = 0;
    for (const w of this.weapons) if (w.damageReduction) reduction += w.damageReduction();
    const dmg = Math.max(1, Math.round(amount * (1 - Math.min(0.8, reduction)) - this.defense));
    this.hp = Math.max(0, this.hp - dmg);
    this.invuln = this.cfg.invulnTime;
    game.effects.damageNumber(this.x, this.y - 24, dmg, this.cfg.hitColor);
    const cam = G.CONFIG.camera;
    game.camera.shake(cam.hitShake, cam.hitShakeTime);
    for (const w of this.weapons) if (w.onPlayerHit) w.onPlayerHit(source, dmg, game);
    if (this.hp <= 0) game.onPlayerDeath();
    return true;
  }

  /* Poussée (ex. onde de choc d'un boss). */
  push(vx, vy) {
    this.pushX += vx;
    this.pushY += vy;
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  /* ---------- Expérience et statistiques ---------- */

  xpRequired(level) {
    const c = G.CONFIG.xp;
    return c.base + c.step * (level - 1);
  }

  gainXp(amount) {
    this.xp += amount;
    while (this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.level++;
      this.pendingLevelUps++;
      this.xpToNext = this.xpRequired(this.level);
    }
  }

  applyStat(id) {
    const s = G.CONFIG.stats[id];
    this.statLevels[id] = (this.statLevels[id] || 0) + 1;
    for (const key in s.effect) {
      const v = s.effect[key];
      switch (key) {
        case 'maxHp': this.maxHp += v; break;
        case 'heal': if (!(G.hardcore.cfg && G.hardcore.cfg.noHealing)) this.heal(v); break; // pas en mode ultra
        case 'speedPercent': this.speed += (this.cfg.speed * v) / 100; break;
        case 'pickupPercent': this.pickupRadius += (this.cfg.pickupRadius * v) / 100; break;
        default: this[key] += v; // defense, damageMultiplier, attackSpeedMultiplier, areaMultiplier
      }
    }
  }

  /* Hauteur des pieds, pour le tri en profondeur avec le décor. */
  get sortY() {
    return this.y + this.cfg.sprite.height - this.cfg.sprite.anchorY - 4;
  }

  /* ---------- Armes ---------- */

  addWeapon(id) {
    if (this.getWeapon(id)) return null;
    const WeaponClass = G.weaponTypes[id];
    if (!WeaponClass) {
      console.warn(`[player] Arme inconnue : ${id}`);
      return null;
    }
    const w = new WeaponClass(id, this);
    this.weapons.push(w);
    return w;
  }

  getWeapon(id) {
    return this.weapons.find((w) => w.id === id) || null;
  }

  /* ---------- Orientation et animation ---------- */

  faceTowards(targetX) {
    if (targetX < this.x - 1) this.facing = -1;
    else if (targetX > this.x + 1) this.facing = 1;
    this.facingLock = 0.25;
  }

  playAnimation(name) {
    const def = this.cfg.sprite.animations[name];
    if (!def) return;
    // On ne garde que les frames réellement chargées.
    const frames = def.frames.filter((k) => G.assets.get(k));
    if (frames.length === 0) return; // pas encore de frames : on reste sur l'image de base
    this.anim = { frames, frameDuration: def.frameDuration, t: 0 };
  }

  currentFrameKey() {
    if (this.anim) {
      const i = Math.floor(this.anim.t / this.anim.frameDuration);
      if (i < this.anim.frames.length) return this.anim.frames[i];
    }
    return this.cfg.sprite.animations.idle.frames[0];
  }

  /* ---------- Mise à jour ---------- */

  update(dt, input, arena) {
    this.prevX = this.x;
    this.prevY = this.y;

    const move = input.getMoveVector();
    this.x += (move.x * this.speed + this.pushX) * dt;
    this.y += (move.y * this.speed + this.pushY) * dt;
    const f = Math.exp(-8 * dt);
    this.pushX *= f;
    this.pushY *= f;
    arena.clampCircle(this, this.radius);

    if (this.facingLock > 0) {
      this.facingLock -= dt;
    } else if (move.x < -0.2) { // seuil : pas de demi-tour sur un mouvement presque vertical
      this.facing = -1;
    } else if (move.x > 0.2) {
      this.facing = 1;
    }

    if (this.invuln > 0) this.invuln -= dt;

    if (this.anim) {
      this.anim.t += dt;
      if (this.anim.t >= this.anim.frames.length * this.anim.frameDuration) this.anim = null;
    }

    this.moving = move.x !== 0 || move.y !== 0;
    this.walkTime = this.moving ? this.walkTime + dt : 0;
  }

  updateWeapons(dt, game) {
    for (const w of this.weapons) w.update(dt, game);
  }

  /* Position interpolée entre les deux dernières mises à jour. */
  renderPos(alpha) {
    return {
      x: G.math.lerp(this.prevX, this.x, alpha),
      y: G.math.lerp(this.prevY, this.y, alpha),
    };
  }

  /* Mode ULTRA : petites flammes qui lèchent la princesse et braises qui montent. */
  drawBurning(ctx, x, top, feetY) {
    const t = performance.now() / 1000;
    const cols = ['#ac3232', '#e8641a', '#ffa236', '#fbf236'];
    // Lueur orange qui pulse autour d'elle.
    ctx.globalAlpha = 0.18 + 0.08 * Math.sin(t * 9);
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(x - 9, top + 6, 18, feetY - top - 4);
    ctx.globalAlpha = 1;
    const tongues = [-8, -5, -2, 1, 4, 7];
    tongues.forEach((dx, i) => {
      const h = 5 + Math.round((Math.sin(t * 11 + i * 2.1) + 1) * 3.5);
      const base = feetY - 1 - (i % 3) * 4;
      for (let k = 0; k < h; k++) {
        ctx.fillStyle = cols[Math.min(3, Math.floor((k * 4) / h))];
        const wob = Math.round(Math.sin(t * 7 + i + k * 0.6));
        ctx.fillRect(x + dx + wob, base - k, k < h - 2 ? 2 : 1, 1);
      }
    });
    // Braises qui s'envolent au-dessus de sa tête.
    for (let i = 0; i < 4; i++) {
      const k = (t * 0.9 + i * 0.25) % 1;
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = i % 2 ? '#ffa236' : '#fbf236';
      ctx.fillRect(Math.round(x - 5 + i * 3 + Math.sin(t * 3 + i) * 2), Math.round(feetY - 8 - k * (feetY - top)), 1, 1);
    }
    ctx.globalAlpha = 1;
  }

  draw(ctx, alpha) {
    if (this.hidden) return;
    const s = this.cfg.sprite;
    const p = this.renderPos(alpha);
    const x = Math.round(p.x);
    const y = Math.round(p.y);

    // Ombre en pixels (pas d'ellipse lissée).
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    const sy = y - s.anchorY + s.height - 3;
    ctx.fillRect(x - 6, sy, 12, 2);
    ctx.fillRect(x - 8, sy + 1, 16, 1);

    // Sautillement d'un pixel pendant la marche : déplace le sprite sans le déformer.
    const half = s.walkBobPeriod / 2;
    const bob = this.moving && !this.anim && (this.walkTime % s.walkBobPeriod) < half ? s.walkBobPixels : 0;

    const img = G.assets.get(this.currentFrameKey());
    const left = x - s.anchorX;
    const top = y - s.anchorY - bob;

    // Clignote pendant l'invincibilité (une image sur deux toutes les 0,06 s).
    // (basé sur l'horloge réelle : le héros reste visible pendant les pauses)
    const blinkHidden = this.invuln > 0 && Math.floor(performance.now() / 60) % 2 === 0;

    if (blinkHidden) {
      // rien : le sprite est masqué ce coup-ci
    } else if (img) {
      const flip = s.flipWithDirection && this.facing !== s.nativeFacing;
      if (flip) {
        ctx.save();
        ctx.translate(x * 2, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, left, top);
        ctx.restore();
      } else {
        ctx.drawImage(img, left, top);
      }
    } else {
      ctx.fillStyle = this.cfg.placeholderColor;
      ctx.fillRect(x - 8, top + 6, 16, 24);
    }

    if (G.hardcore.burning) this.drawBurning(ctx, x, top, sy);

    if (this.cfg.showHpBar && !(G.game && G.game.state === 'story')) { // pas de barre pendant les cinématiques
      const w = 20;
      const bx = x - w / 2;
      const by = sy + 4;
      ctx.fillStyle = '#120e1a';
      ctx.fillRect(bx - 1, by - 1, w + 2, 4);
      ctx.fillStyle = '#e04848';
      ctx.fillRect(bx, by, Math.ceil((w * this.hp) / this.maxHp), 2);
    }
  }
};
