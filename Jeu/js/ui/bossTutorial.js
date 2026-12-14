/* ==========================================================================
   EXPLICATION D'UNE PHASE DE BOSS (niveau 3)
   Au début de chaque phase qui a une section « tutorial » (data/niveau3.json),
   le jeu se met en pause et affiche : un titre, une petite animation en boucle
   (dessinée avec les sprites du jeu) et la consigne. « COMPRIS » pour reprendre.
     tutorial : { title, text, anim }   anim = "jewels" | "pillars" | "pact"
                (niveau 3) ou "trail" | "imps" | "blaze" (niveau 4, sol en cendres)
   Contrôles : clic / toucher sur le bouton, Entrée, Espace, bouton A.
   ========================================================================== */
G.BossTutorial = class {
  static W = 160; // taille de l'animation, en pixels du jeu
  static H = 96;

  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = $('tuto');
    this.canvas = $('tuto-anim');
    this.canvas.width = G.BossTutorial.W;
    this.canvas.height = G.BossTutorial.H;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.goEl = $('tuto-go');
    this.t = 0;
    this.lock = 0;
    this.onDone = null;
    this.goEl.addEventListener('click', (e) => { if (e.detail !== 0) this.close(); });
  }

  get isOpen() {
    return !this.el.hidden;
  }

  show(def, onDone) {
    this.def = def;
    this.onDone = onDone;
    this.t = 0;
    this.lock = 0.7; // évite de fermer par erreur en jouant
    G.pixelText.apply(document.getElementById('tuto-title'), def.title || 'ATTENTION', { size: 18, scale: 3, spacing: 1 });
    document.getElementById('tuto-text').textContent = def.text || '';
    G.pixelText.applyButton(this.goEl, def.button || 'COMPRIS', { size: 13, scale: 2, spacing: 1 });
    this.goEl.classList.add('selected');
    this.el.hidden = false;
    this.draw();
  }

  hide() {
    this.el.hidden = true;
  }

  close() {
    if (this.lock > 0 || !this.isOpen) return;
    this.hide();
    G.sfx.play('runes');
    if (this.onDone) this.onDone();
  }

  update(dt, input) {
    this.t += dt;
    this.draw();
    if (this.lock > 0) {
      this.lock -= dt;
      return;
    }
    if (['Enter', 'NumpadEnter', 'Space'].some((k) => input.wasPressed(k)) || input.wasPadPressed(0)) this.close();
  }

  /* ---------- Dessin ---------- */

  draw() {
    const ctx = this.ctx;
    const { W, H } = G.BossTutorial;
    if (['trail', 'imps', 'blaze'].includes(this.def.anim)) {
      // Forêt en flammes : sol de cendres et braises.
      ctx.fillStyle = '#2a1711';
      ctx.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = i % 5 ? '#382017' : '#ff7a1a';
        ctx.fillRect((i * 37) % W, (i * 53) % H, i % 5 ? 2 : 1, 1);
      }
    } else {
      // Sol du sanctuaire : dalles de grès.
      ctx.fillStyle = '#9c7f56';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#7a6040';
      for (let y = 0; y < H; y += 12) {
        ctx.fillRect(0, y, W, 1);
        for (let x = (y / 12) % 2 ? 0 : 12; x < W; x += 24) ctx.fillRect(x, y, 1, 12);
      }
    }
    const anim = this[`anim_${this.def.anim}`];
    if (anim) anim.call(this, ctx, this.t);
  }

  /* Sprite par son point d'ancrage (sans déformation). */
  sprite(key, x, y, ax, ay, flip = false, alpha = 1) {
    const img = G.assets.get(key);
    if (!img) return;
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    if (flip) {
      ctx.save();
      ctx.translate(Math.round(x), 0);
      ctx.scale(-1, 1);
      ctx.drawImage(img, -ax, Math.round(y - ay));
      ctx.restore();
    } else {
      ctx.drawImage(img, Math.round(x - ax), Math.round(y - ay));
    }
    ctx.globalAlpha = 1;
  }

  princess(x, y, faceRight = false) {
    const s = G.CONFIG.player.sprite;
    this.sprite(s.animations.idle.frames[0], x, y, s.anchorX, s.anchorY, faceRight === (s.nativeFacing < 0));
  }

  king(x, y, flash = false, key = 'n3_roi') {
    this.sprite(key, x, y, 24, 30);
    if (flash) {
      const ctx = this.ctx;
      ctx.globalCompositeOperation = 'lighter';
      this.sprite(key, x, y, 24, 30, false, 0.6);
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  lord(x, y, flash = false) {
    this.king(x, y, flash, 'n4_seigneur');
  }

  /* Petit chiffre de soin vert qui monte (ex. « + »). */
  plus(x, y, k) {
    if (k < 0 || k > 1) return;
    const ctx = this.ctx;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = '#5dff7a';
    const yy = Math.round(y - k * 8);
    ctx.fillRect(x - 2, yy, 5, 1);
    ctx.fillRect(x, yy - 2, 1, 5);
    ctx.globalAlpha = 1;
  }

  shield(x, y, color, t) {
    G.drawBossShield(this.ctx, { x, y: y + 6, topOffset: 24, radius: 13 }, color, t);
  }

  /* Étincelle de lumière qui va de (x1, y1) à (x2, y2) ; k de 0 à 1. */
  spark(x1, y1, x2, y2, k) {
    if (k < 0 || k > 1) return;
    const ctx = this.ctx;
    const x = Math.round(x1 + (x2 - x1) * k);
    const y = Math.round(y1 + (y2 - y1) * k);
    ctx.fillStyle = '#fff0d8';
    ctx.fillRect(x - 1, y - 1, 3, 3);
    ctx.fillStyle = '#fbf236';
    ctx.fillRect(x, y, 1, 1);
  }

  /* Petite explosion (anneau de pixels) ; k de 0 à 1. */
  pop(x, y, k, color) {
    if (k < 0 || k > 1) return;
    const ctx = this.ctx;
    ctx.fillStyle = color;
    ctx.globalAlpha = 1 - k;
    const r = 2 + k * 8;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  /* Coups répétés de la princesse vers une cible, à partir du temps t0. */
  hits(px, py, tx, ty, t, t0, t1) {
    if (t < t0 || t > t1) return false;
    const k = ((t - t0) % 0.35) / 0.35;
    this.spark(px, py - 8, tx, ty, k);
    return k > 0.8;
  }

  /* ---------- Phase 1 : détruire les 4 joyaux ---------- */
  anim_jewels(ctx, time) {
    const T = 6;
    const t = time % T;
    const kx = 80;
    const ky = 38;
    const px = 80;
    const py = 86;
    const pops = [1.0, 1.8, 2.6, 3.4]; // moment où chaque joyau éclate
    const broken = t > pops[3] + 0.3;
    this.king(kx, ky, broken && this.hits(px, py, kx, ky, t, 4.0, 5.6));
    if (!broken) this.shield(kx, ky, '#fbf236', t);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + t * 1.2;
      const jx = kx + Math.cos(a) * 26;
      const jy = ky - 10 + Math.sin(a) * 18;
      if (t < pops[i]) {
        this.sprite('n3_joyau', jx, jy, 8, 8);
        this.spark(px, py - 8, jx, jy, (t - (pops[i] - 0.35)) / 0.35);
      } else {
        this.pop(jx, jy, (t - pops[i]) / 0.4, '#d95763');
      }
    }
    if (broken) this.hits(px, py, kx, ky, t, 4.0, 5.6);
    this.princess(px, py);
    this.counter(4 - pops.filter((p) => t >= p).length, broken);
  }

  /* Compteur de joyaux restants en haut à gauche. */
  counter(n, broken) {
    const ctx = this.ctx;
    for (let i = 0; i < 4; i++) this.sprite('n3_joyau', 10 + i * 12, 10, 8, 8, false, i < n ? 1 : 0.25);
    if (broken) {
      ctx.fillStyle = '#fbf236';
      ctx.fillRect(56, 6, 2, 6);
      ctx.fillRect(56, 13, 2, 2);
    }
  }

  /* ---------- Phase 2 : le roi charge contre une colonne ---------- */
  anim_pillars(ctx, time) {
    const T = 6;
    const t = time % T;
    const pillarX = 98;
    const y = 62;
    const startX = 24;
    const hitX = pillarX - 19; // le roi s'arrête contre la colonne
    // 0–1.2 : il vise (ligne rouge clignotante), 1.2–1.7 : il fonce, puis étourdi.
    let kx = startX;
    if (t > 1.2) kx = Math.min(hitX, startX + ((t - 1.2) / 0.5) * (hitX - startX));
    const stunned = t > 1.7;
    if (t < 1.2) { // il vise : ligne rouge qui clignote vers la princesse
      ctx.fillStyle = Math.floor(t * 6) % 2 ? '#d95763' : '#ff9aa2';
      for (let x = startX + 14; x < 128; x += 4) ctx.fillRect(x, y - 3, 3, 2);
    }
    this.king(kx, y - 8, stunned && this.hits(136, y + 4, kx, y - 10, t, 2.2, 5.6));
    this.sprite('n3_pillar', pillarX, y + 10, 10, 48);
    if (!stunned) this.shield(kx, y - 8, '#cbdbfc', t);
    if (stunned) {
      this.hits(136, y + 4, kx, y - 10, t, 2.2, 5.6);
      this.pop(hitX + 8, y - 10, (t - 1.7) / 0.4, '#ffffff');
      // Étoiles qui tournent au-dessus de sa tête.
      ctx.fillStyle = '#fbf236';
      for (let i = 0; i < 3; i++) {
        const a = t * 5 + (i / 3) * Math.PI * 2;
        ctx.fillRect(Math.round(kx + Math.cos(a) * 10), Math.round(y - 42 + Math.sin(a) * 3), 2, 2);
      }
    }
    // La princesse se cache derrière la colonne.
    this.princess(136, y + 4);
  }

  /* ---------- Niveau 4, phase 1 : la charge et sa traînée de feu ---------- */
  anim_trail(ctx, time) {
    const T = 6;
    const t = time % T;
    const y = 50;
    const x0 = 22;
    const x1 = 128;
    // 0–1 : il vise ; 1–1.6 : il fonce en laissant du feu ; ensuite il souffle.
    let lx = x0;
    if (t > 1) lx = Math.min(x1, x0 + ((t - 1) / 0.6) * (x1 - x0));
    if (t > 4.6) lx = x1;
    for (let x = x0 + 8; x < lx - 6; x += 8) {
      const born = 1 + ((x - x0) / (x1 - x0)) * 0.6;
      const fade = Math.min(1, (born + 4 - t) / 0.8);
      if (fade > 0) G.drawFirePatch(ctx, x, y + 6, 7, t + x * 0.1, fade);
    }
    if (t < 1) {
      ctx.fillStyle = Math.floor(t * 6) % 2 ? '#d95763' : '#ff9aa2';
      for (let x = x0 + 14; x < x1; x += 4) ctx.fillRect(x, y - 2, 3, 2);
    }
    // La princesse s'écarte de la trajectoire, puis frappe.
    const dodge = Math.max(0, Math.min(1, (t - 0.3) / 0.6));
    const px = 132;
    const py = y + 2 + dodge * 32;
    const hit = t > 1.8 && this.hits(px, py, lx, y - 10, t, 1.8, 5.8);
    this.lord(lx, y - 6, hit);
    this.princess(px, py);
  }

  /* ---------- Niveau 4, phase 2 : les cendreux viennent soigner le boss ---------- */
  anim_imps(ctx, time) {
    const T = 6;
    const t = time % T;
    const lx = 80;
    const ly = 36;
    const px = 120;
    const py = 84;
    const imps = [
      { x: 14, y: 80, die: 1.6 },   // abattu par la princesse
      { x: 150, y: 30, die: 2.8 },  // abattu
      { x: 30, y: 10, die: 99 },    // atteint le boss : il le soigne
    ];
    let healed = -1;
    imps.forEach((m, i) => {
      const k = Math.min(1, t / 3.6);
      const x = m.x + (lx - m.x) * k * 0.92;
      const y = m.y + (ly - m.y) * k * 0.92;
      if (t < m.die) {
        if (k < 1) {
          this.sprite('n4_cendreux', x, y, 8, 9);
          if (m.die < 99) this.spark(px, py - 8, x, y, (t - (m.die - 0.35)) / 0.35);
        } else healed = 3.6;
      } else {
        this.pop(x, y, (t - m.die) / 0.4, '#ffa236');
        this.plus(px, py - 26, (t - m.die) / 0.8); // la princesse regagne de la vie
      }
    });
    this.lord(lx, ly, false);
    if (t >= 3.6) this.plus(lx, ly - 34, (t - 3.6) / 0.9); // le boss, lui, est soigné
    this.princess(px, py, false);
  }

  /* ---------- Niveau 4, phase 3 : le brasier (zones de feu partout) ---------- */
  anim_blaze(ctx, time) {
    const T = 6;
    const t = time % T;
    const lx = 40;
    const ly = 40;
    // Zones qui s'annoncent puis frappent, toujours là où était la princesse.
    const spots = [[112, 70, 0.2], [96, 48, 1.4], [128, 40, 2.6], [104, 76, 3.8]];
    const path = [[112, 70], [96, 48], [128, 40], [104, 76], [112, 70]];
    for (const [x, y, t0] of spots) {
      const k = (t - t0) / 1.1;
      if (k >= 0 && k < 1) {
        ctx.fillStyle = '#d95763';
        ctx.globalAlpha = 0.55;
        const r = Math.round(14 * k);
        ctx.fillRect(x - r, y - Math.round(r * 0.6), r * 2, Math.round(r * 1.2));
        ctx.globalAlpha = 1;
        ctx.fillStyle = Math.floor(t * 8) % 2 ? '#ff5a5a' : '#ffd0d0';
        for (let i = 0; i < 24; i++) {
          const a = (i / 24) * Math.PI * 2;
          ctx.fillRect(Math.round(x + Math.cos(a) * 14) - 1, Math.round(y + Math.sin(a) * 8) - 1, 2, 2);
        }
      } else if (k >= 1 && k < 1.6) {
        G.drawFirePatch(ctx, x, y, 12, t, 1 - (k - 1) / 0.6);
      }
    }
    // La princesse quitte chaque zone avant qu'elle frappe.
    const seg = Math.min(3, Math.floor(t / 1.2));
    const kk = Math.min(1, ((t % 1.2) - 0.3) / 0.5);
    const a = path[seg];
    const b = path[seg + 1];
    const m = Math.max(0, kk);
    const px = a[0] + (b[0] - a[0]) * m;
    const py = a[1] + (b[1] - a[1]) * m + 4;
    const hit = this.hits(px, py, lx, ly - 10, t, 0, 6);
    this.lord(lx, ly, hit);
    this.princess(px, py, false);
  }

  /* ---------- Phase 3 : la dalle de lumière brise le bouclier ---------- */
  anim_pact(ctx, time) {
    const T = 6.5;
    const t = time % T;
    const kx = 36;
    const ky = 40;
    const sx = 122;
    const sy = 70;
    const r = 12;
    // 0.3–1.5 : la princesse marche jusqu'à la dalle ; 1.5–3 : charge ; 3 : rayon.
    const walk = Math.max(0, Math.min(1, (t - 0.3) / 1.2));
    const px = 84 + (sx - 84) * walk;
    const py = 88 + (sy + 4 - 88) * walk;
    const charge = Math.max(0, Math.min(1, (t - 1.5) / 1.5));
    const broken = t > 3;
    // Dalle.
    ctx.fillStyle = '#7a6040';
    ctx.fillRect(sx - r, sy - 7, r * 2 + 1, 15);
    ctx.fillStyle = broken ? '#3d6a72' : '#5fcde4';
    ctx.strokeStyle = ctx.fillStyle;
    ctx.fillRect(sx - r, sy - 7, r * 2 + 1, 1);
    ctx.fillRect(sx - r, sy + 7, r * 2 + 1, 1);
    ctx.fillRect(sx - r, sy - 7, 1, 15);
    ctx.fillRect(sx + r, sy - 7, 1, 15);
    if (charge > 0 && !broken) {
      const fh = Math.round(13 * charge);
      ctx.globalAlpha = 0.75;
      ctx.fillRect(sx - r + 1, sy + 7 - fh, r * 2 - 1, fh);
      ctx.globalAlpha = 1;
    }
    this.king(kx, ky, broken && this.hits(px, py, kx, ky, t, 3.6, 6.2));
    if (!broken) this.shield(kx, ky, '#d77bba', t);
    else this.pop(kx, ky - 6, (t - 3) / 0.5, '#d77bba');
    if (broken) this.hits(px, py, kx, ky, t, 3.6, 6.2);
    // Rayon de la dalle vers le roi.
    if (t > 3 && t < 3.5) {
      ctx.globalAlpha = 1 - (t - 3) / 0.5;
      for (let i = 0; i <= 30; i++) {
        ctx.fillStyle = i % 3 ? '#5fcde4' : '#ffffff';
        ctx.fillRect(Math.round(sx + ((kx - sx) * i) / 30) - 1, Math.round(sy + ((ky - 8 - sy) * i) / 30) - 1, 3, 3);
      }
      ctx.globalAlpha = 1;
    }
    this.princess(px, py, true);
    // Anneau de charge et flèche verte (comme en jeu).
    if (charge > 0 && !broken) {
      for (let i = 0; i < 24; i++) {
        const a = -Math.PI / 2 + (i / 24) * Math.PI * 2;
        ctx.fillStyle = i / 24 < charge ? '#cbf6ff' : '#1a120b';
        ctx.fillRect(Math.round(sx + Math.cos(a) * (r + 6)) - 1, Math.round(sy + Math.sin(a) * (r + 6) * 0.6) - 1, 2, 2);
      }
    }
    if (charge <= 0) G.drawPixelArrow(ctx, sx, sy - r - 4 + Math.round(Math.sin(t * 6) * 2), Math.PI / 2);
  }
};
