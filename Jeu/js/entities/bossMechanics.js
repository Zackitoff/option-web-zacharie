/* ==========================================================================
   MÉCANIQUES DE BOSS (points faibles) — utilisées par le Roi (niveau 3)
   Une phase de boss peut avoir une « mechanic » en plus de ses attaques
   (voir data/niveau3.json). Tant que le boss est « protégé »
   (boss.untargetable), les armes ne le voient pas : elles visent le reste
   (joyaux, sbires…). Chaque mécanique a :
     update(dt, game)        appelé à chaque image pendant la phase
     blocking                vrai : le boss ne bouge plus et n'attaque plus (étourdi)
     end(game)               fin de phase
     drawBelow / draw        rendu au sol / au-dessus des personnages
   Types :
     jewels  : des joyaux tournent autour du boss ; protégé tant qu'il en reste.
     pillars : protégé, sauf quelques secondes après avoir chargé dans une
               colonne (option « obstacles » de l'attaque charge).
     pact    : bouclier d'ombre ; des dalles de lumière au sol se chargent quand
               le joueur se tient dessus, et un rayon brise le bouclier.
   Niveau 4 (le Seigneur des Cendres) :
     trail   : en fonçant, le boss laisse une traînée de feu qui brûle quelques
               secondes (« zoneMult » accélère aussi les zones de feu du mode ultra) ;
     imps    : des cendreux marchent vers le boss ; s'ils l'atteignent, ils le
               soignent. Les tuer avant soigne la princesse (healOnKill).
   ========================================================================== */

G.enemyBehaviors.orbit = (e, dt) => {
  const o = e.orbit;
  if (!o || !o.owner.alive) return;
  o.angle += o.spin * dt;
  e.x = o.owner.x + Math.cos(o.angle) * o.radius;
  e.y = o.owner.y - o.lift + Math.sin(o.angle) * o.radius * 0.7;
  e.moveX = Math.cos(o.angle) * 2; // pour l'orientation du sprite
  e.moveY = 0;
};

/* Un cendreux marche vers son maître (e.owner) ; arrivé, il le soigne et disparaît. */
G.enemyBehaviors.toOwner = (e, dt, game) => {
  const o = e.owner;
  if (!o || !o.alive) {
    G.enemyBehaviors.chase(e, dt, game);
    return;
  }
  const dx = o.x - e.x;
  const dy = o.y - e.y;
  const d = Math.hypot(dx, dy) || 1;
  e.moveX = (dx / d) * e.speed;
  e.moveY = (dy / d) * e.speed;
  if (d < o.radius + e.radius + 2) {
    const before = o.hp;
    o.hp = Math.min(o.maxHp, o.hp + (e.healOwner || 0));
    game.effects.damageNumber(o.x, o.y - o.topOffset - 4, `+${Math.round(o.hp - before)}`, '#5dff7a');
    game.effects.burst(o.x, o.y - 10, '#ffa236', 10);
    e.alive = false; // pas d'XP ni de soin pour la princesse : il a atteint le boss
  }
};

/* Flammes au sol (pixel art qui vacille). alpha : de 0 à 1. */
G.drawFirePatch = (ctx, x, y, r, t, alpha = 1) => {
  const cols = ['#ac3232', '#e8641a', '#ffa236', '#fbf236'];
  ctx.globalAlpha = alpha * 0.35;
  ctx.fillStyle = '#e8641a';
  ctx.fillRect(Math.round(x - r), Math.round(y - r * 0.5), r * 2, Math.round(r));
  ctx.globalAlpha = alpha;
  for (let i = 0; i < 6; i++) {
    const fx = Math.round(x + Math.sin(i * 2.3) * r * 0.8);
    const h = 2 + Math.round((Math.sin(t * 9 + i * 1.7) + 1) * 2);
    for (let k = 0; k < h; k++) {
      ctx.fillStyle = cols[Math.min(3, k)];
      ctx.fillRect(fx, Math.round(y + Math.cos(i * 1.9) * r * 0.4) - k, 2, 1);
    }
  }
  ctx.globalAlpha = 1;
};

/* Halo de protection autour du boss (bulle en pointillés qui tourne). */
G.drawBossShield = (ctx, boss, color, t) => {
  const x = Math.round(boss.x);
  const y = Math.round(boss.y - boss.topOffset / 2);
  const r = boss.radius + 10;
  ctx.fillStyle = color;
  const n = Math.round(r * 5);
  for (let i = 0; i < n; i += 2) {
    const a = t * 1.5 + (i / n) * Math.PI * 2;
    ctx.globalAlpha = 0.45 + 0.35 * Math.sin(a * 3 + t * 4);
    ctx.fillRect(Math.round(x + Math.cos(a) * r), Math.round(y + Math.sin(a) * r), 1, 1);
  }
  ctx.globalAlpha = 1;
};

/* Petite flèche verte (contour sombre) dont la pointe est en (x, y), orientée selon l'angle a. */
G.drawPixelArrow = function (ctx, x, y, a) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(a);
  const shape = (grow) => {
    ctx.beginPath();
    ctx.moveTo(0 + grow, 0);
    ctx.lineTo(-6 - grow, -5 - grow);
    ctx.lineTo(-6 - grow, -2 - grow);
    ctx.lineTo(-11 - grow, -2 - grow);
    ctx.lineTo(-11 - grow, 2 + grow);
    ctx.lineTo(-6 - grow, 2 + grow);
    ctx.lineTo(-6 - grow, 5 + grow);
    ctx.closePath();
    ctx.fill();
  };
  ctx.fillStyle = '#1a2a10';
  shape(1);
  ctx.fillStyle = '#6abe30';
  shape(0);
  ctx.restore();
};

G.bossMechanics = {
  /* ---------- Niveau 4 : traînée de feu derrière les charges ---------- */
  trail(brain, o, game) {
    const boss = brain.boss;
    const patches = [];
    let t = 0;
    let lastX = boss.x;
    let lastY = boss.y;
    let dist = 0;
    G.hardcore.zoneMult = o.zoneMult || 1;
    return {
      update(dt) {
        t += dt;
        const step = Math.hypot(boss.x - lastX, boss.y - lastY);
        if (dt > 0 && step / dt >= o.minSpeed) {
          dist += step;
          while (dist >= o.spacing) {
            dist -= o.spacing;
            patches.push({ x: boss.x, y: boss.y + 6, t: 0 });
          }
        }
        lastX = boss.x;
        lastY = boss.y;
        const p = game.player;
        for (let i = patches.length - 1; i >= 0; i--) {
          const f = patches[i];
          f.t += dt;
          if (f.t >= o.life) { patches.splice(i, 1); continue; }
          if (Math.hypot(p.x - f.x, p.y - f.y) <= o.radius + p.radius * 0.5) p.takeDamage(o.damage, game);
        }
      },
      end() {
        patches.length = 0;
        G.hardcore.zoneMult = 1;
      },
      drawBelow(ctx) {
        for (const f of patches) {
          const fade = Math.min(1, (o.life - f.t) / 0.8);
          G.drawFirePatch(ctx, f.x, f.y, o.radius, t + f.x * 0.1, fade);
        }
      },
    };
  },

  /* ---------- Niveau 4 : cendreux qui viennent soigner le boss ---------- */
  imps(brain, o, game) {
    const boss = brain.boss;
    let timer = 1.5;
    const a = game.arena;
    const spawn = () => {
      for (let i = 0; i < o.count; i++) {
        const ang = Math.random() * Math.PI * 2;
        const x = Math.max(20, Math.min(a.width - 20, boss.x + Math.cos(ang) * o.spawnDist));
        const y = Math.max(20, Math.min(a.height - 20, boss.y + Math.sin(ang) * o.spawnDist));
        const e = game.spawnEnemy(o.enemy, x, y, false, null, true);
        e.owner = boss;
        e.healOwner = o.heal;
        game.effects.burst(x, y, '#ffa236', 6);
      }
      if (o.text) game.showBanner(o.text, o.sub || '');
    };
    return {
      update(dt) {
        timer -= dt;
        if (timer <= 0) {
          timer = o.every;
          spawn();
        }
      },
      end() {},
    };
  },

  /* ---------- Phase 1 : les joyaux de la couronne ---------- */
  jewels(brain, o, game) {
    const boss = brain.boss;
    const list = [];
    let t = 0;
    let broken = false;
    boss.untargetable = true;
    for (let i = 0; i < o.count; i++) {
      const e = game.spawnEnemy(o.enemy, boss.x, boss.y, false, null, true);
      e.orbit = { owner: boss, angle: (i / o.count) * Math.PI * 2, radius: o.radius, spin: o.spin, lift: o.lift ?? 14 };
      G.enemyBehaviors.orbit(e, 0);
      list.push({ e, id: e.id });
    }
    // Un ennemi mort est recyclé (pool) pour un nouvel ennemi : on compare aussi
    // son identifiant, sinon un soldat réutilisé passerait pour un joyau vivant.
    const jewelAlive = (j) => j.e.alive && j.e.id === j.id;
    return {
      update(dt) {
        t += dt;
        if (broken) return;
        if (!list.some(jewelAlive)) {
          broken = true;
          boss.untargetable = false;
          game.effects.burst(boss.x, boss.y - 16, '#fbf236', 16);
          game.camera.shake(2, 0.3);
          if (o.brokenText) game.showBanner(o.brokenText, o.brokenSub || '');
        }
      },
      end() {
        boss.untargetable = false;
        for (const j of list) if (jewelAlive(j)) { j.e.alive = false; game.effects.burst(j.e.x, j.e.y, '#d95763', 5); }
      },
      draw(ctx) {
        if (!broken) G.drawBossShield(ctx, boss, '#fbf236', t);
      },
    };
  },

  /* ---------- Phase 2 : le sceptre (étourdi contre une colonne) ---------- */
  pillars(brain, o, game) {
    const boss = brain.boss;
    let t = 0;
    let stun = 0;
    boss.untargetable = true;
    const m = {
      get blocking() {
        return stun > 0;
      },
      /* Appelé par l'attaque charge quand le boss percute un obstacle. */
      onObstacle() {
        stun = o.stunTime;
        boss.untargetable = false;
        boss.flash = 0.2;
        game.camera.shake(4, 0.35);
        game.effects.burst(boss.x, boss.y - 10, '#cbdbfc', 14);
        G.sfx.play('bombExplode');
        if (o.stunText) game.showBanner(o.stunText, o.stunSub || '');
      },
      update(dt) {
        t += dt;
        if (stun > 0) {
          stun -= dt;
          boss.moveX = 0;
          boss.moveY = 0;
          if (stun <= 0) boss.untargetable = true;
        }
      },
      end() {
        boss.untargetable = false;
      },
      draw(ctx) {
        if (stun > 0) {
          // Étoiles qui tournent au-dessus de la couronne.
          const x = Math.round(boss.x);
          const y = Math.round(boss.y - boss.topOffset - 4);
          for (let i = 0; i < 3; i++) {
            const a = t * 5 + (i / 3) * Math.PI * 2;
            const sx = Math.round(x + Math.cos(a) * 10);
            const sy = Math.round(y + Math.sin(a) * 3);
            ctx.fillStyle = '#fbf236';
            ctx.fillRect(sx - 1, sy, 3, 1);
            ctx.fillRect(sx, sy - 1, 1, 3);
          }
        } else {
          G.drawBossShield(ctx, boss, '#cbdbfc', t);
        }
      },
    };
    return m;
  },

  /* ---------- Phase 3 : le pacte (dalles de lumière) ---------- */
  pact(brain, o, game) {
    const boss = brain.boss;
    let t = 0;
    let open = 0;      // temps restant sans bouclier
    let beam = null;   // { x, y, t } rayon de lumière en cours
    const slabs = o.slabs.map(([x, y]) => ({ x, y, charge: 0, cooldown: 0 }));
    boss.untargetable = true;
    return {
      update(dt) {
        t += dt;
        const p = game.player;
        for (const s of slabs) {
          if (s.cooldown > 0) { s.cooldown -= dt; s.charge = 0; continue; }
          const on = Math.hypot(p.x - s.x, p.y - s.y) <= o.radius;
          s.charge = on ? s.charge + dt / o.chargeTime : Math.max(0, s.charge - dt * 0.6);
          if (s.charge >= 1) {
            s.charge = 0;
            s.cooldown = o.cooldown;
            open = o.breakTime;
            boss.untargetable = false;
            beam = { x: s.x, y: s.y, t: 0 };
            game.camera.shake(3, 0.3);
            game.effects.burst(boss.x, boss.y - 12, '#5fcde4', 18);
            G.sfx.play('chainLightning');
            if (o.breakText) game.showBanner(o.breakText, o.breakSub || '');
          }
        }
        if (open > 0) {
          open -= dt;
          if (open <= 0) boss.untargetable = true;
        }
        if (beam) {
          beam.t += dt;
          if (beam.t > 0.5) beam = null;
        }
      },
      end() {
        boss.untargetable = false;
      },
      drawBelow(ctx, g) {
        for (const s of slabs) {
          const x = Math.round(s.x);
          const y = Math.round(s.y);
          const r = o.radius;
          const ready = s.cooldown <= 0;
          // Lueur qui grandit avec la charge.
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = ready ? 0.15 + 0.45 * s.charge + 0.05 * Math.sin(t * 4) : 0.05;
          ctx.drawImage(g.ambience.halo('#5fcde4', r + 6), x - r - 6, y - r - 6);
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
          // Dalle : carré de pierre, cadre cyan, losange central.
          ctx.fillStyle = '#7a6040';
          ctx.fillRect(x - r, y - Math.round(r * 0.6), r * 2 + 1, Math.round(r * 1.2) + 1);
          ctx.fillStyle = ready ? '#5fcde4' : '#3d6a72';
          ctx.fillRect(x - r, y - Math.round(r * 0.6), r * 2 + 1, 1);
          ctx.fillRect(x - r, y + Math.round(r * 0.6), r * 2 + 1, 1);
          ctx.fillRect(x - r, y - Math.round(r * 0.6), 1, Math.round(r * 1.2) + 1);
          ctx.fillRect(x + r, y - Math.round(r * 0.6), 1, Math.round(r * 1.2) + 1);
          for (let i = 0; i <= 4; i++) {
            ctx.fillRect(x - i, y - 4 + i, 1, 1);
            ctx.fillRect(x + i, y - 4 + i, 1, 1);
            ctx.fillRect(x - i, y + 4 - i, 1, 1);
            ctx.fillRect(x + i, y + 4 - i, 1, 1);
          }
          // Charge : la dalle se remplit de lumière, de bas en haut.
          if (s.charge > 0) {
            const hh = Math.round(r * 1.2) - 1;
            const fh = Math.round(hh * s.charge);
            ctx.globalAlpha = 0.75;
            ctx.fillStyle = s.charge > 0.85 ? '#cbf6ff' : '#5fcde4';
            ctx.fillRect(x - r + 1, y + Math.round(r * 0.6) - fh, r * 2 - 1, fh);
            ctx.globalAlpha = 1;
          }
        }
      },
      draw(ctx) {
        if (beam) {
          // Rayon de lumière de la dalle jusqu'au roi.
          const k = beam.t / 0.5;
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 1 - k;
          const bx = boss.x;
          const by = boss.y - 12;
          const n = Math.round(Math.hypot(bx - beam.x, by - beam.y) / 2);
          for (let i = 0; i <= n; i++) {
            const x = Math.round(beam.x + ((bx - beam.x) * i) / n);
            const y = Math.round(beam.y + ((by - beam.y) * i) / n);
            ctx.fillStyle = i % 3 ? '#5fcde4' : '#ffffff';
            ctx.fillRect(x - 1, y - 1, 3, 3);
          }
          ctx.globalCompositeOperation = 'source-over';
          ctx.globalAlpha = 1;
        }
        if (open <= 0) G.drawBossShield(ctx, boss, '#d77bba', t);
        // Charge en cours : anneau de lumière autour de la dalle qui se remplit
        // (dessiné par-dessus la princesse, pour rester visible quand elle est dessus).
        for (const s of slabs) {
          if (s.charge <= 0 || s.cooldown > 0) continue;
          // Colonne de lumière qui monte de la dalle et s'intensifie.
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = 0.08 + 0.22 * s.charge;
          ctx.fillStyle = '#5fcde4';
          ctx.fillRect(Math.round(s.x) - o.radius + 2, Math.round(s.y) - 44, o.radius * 2 - 3, 44);
          ctx.globalAlpha = 0.12 + 0.3 * s.charge;
          ctx.fillStyle = '#cbf6ff';
          ctx.fillRect(Math.round(s.x) - 3, Math.round(s.y) - 44, 7, 44);
          ctx.globalCompositeOperation = 'source-over';
          // Anneau : piste sombre complète, puis la partie chargée en lumière.
          const n = 40;
          const rx = o.radius + 9;
          const ry = Math.round(rx * 0.6);
          for (let pass = 0; pass < 2; pass++) {
            for (let i = 0; i < n; i++) {
              const lit = i / n < s.charge;
              if (pass === 1 && !lit) continue;
              const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
              const px = Math.round(s.x + Math.cos(a) * rx);
              const py = Math.round(s.y + Math.sin(a) * ry);
              if (pass === 0) {
                ctx.fillStyle = '#1a120b';
                ctx.fillRect(px - 2, py - 2, 4, 4);
              } else {
                ctx.fillStyle = s.charge > 0.85 ? '#ffffff' : (i % 2 ? '#5fcde4' : '#cbf6ff');
                ctx.fillRect(px - 1, py - 1, 3, 3);
              }
            }
          }
          ctx.globalAlpha = 1;
          // Étincelles qui montent de la dalle.
          if (Math.random() < s.charge * 0.5) game.effects.burst(s.x + (Math.random() * 2 - 1) * o.radius, s.y - 2, '#5fcde4', 1);
        }
        if (open > 0) return;
        // Bouclier levé : flèches vertes au-dessus des dalles prêtes, et une flèche
        // près de la princesse vers la dalle prête la plus proche.
        const p = game.player;
        let best = null;
        let bestD = Infinity;
        for (const s of slabs) {
          if (s.cooldown > 0) continue;
          const bob = Math.round(Math.sin(t * 6) * 2);
          if (s.charge <= 0) G.drawPixelArrow(ctx, Math.round(s.x), Math.round(s.y) - o.radius - 8 + bob, Math.PI / 2);
          const d = Math.hypot(s.x - p.x, s.y - p.y);
          if (d < bestD) { bestD = d; best = s; }
        }
        if (best && bestD > o.radius + 4) {
          const a = Math.atan2(best.y - p.y, best.x - p.x);
          const k = 26 + Math.sin(t * 6) * 2;
          G.drawPixelArrow(ctx, Math.round(p.x + Math.cos(a) * k), Math.round(p.y - 10 + Math.sin(a) * k), a);
        }
      },
    };
  },
};
