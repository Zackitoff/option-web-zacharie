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

G.bossMechanics = {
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
      list.push(e);
    }
    return {
      update(dt) {
        t += dt;
        if (broken) return;
        if (list.every((e) => !e.alive)) {
          broken = true;
          boss.untargetable = false;
          game.effects.burst(boss.x, boss.y - 16, '#fbf236', 16);
          game.camera.shake(2, 0.3);
          if (o.brokenText) game.showBanner(o.brokenText, o.brokenSub || '');
        }
      },
      end() {
        boss.untargetable = false;
        for (const e of list) if (e.alive) { e.alive = false; game.effects.burst(e.x, e.y, '#d95763', 5); }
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
          // Jauge de charge : le cadre se remplit en blanc.
          if (s.charge > 0) {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(x - r, y + Math.round(r * 0.6) + 2, Math.round((r * 2 + 1) * s.charge), 1);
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
      },
    };
  },
};
