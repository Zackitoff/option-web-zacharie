/* ==========================================================================
   SIMULATEUR D'ÉQUILIBRAGE (outil de développement, pas chargé par le jeu)
   Joue des parties complètes en accéléré avec un « bot » et affiche un
   résumé : niveau, PV, armes à chaque vague, temps pour tuer chaque boss,
   moment de la mort.

   Utilisation : lancer le jeu, ouvrir la console du navigateur (F12) puis :
     await import('./tools/sim.js');           // charge le simulateur
     await G.sim.run({ games: 5, skill: 'bon' });
   skill : 'bon' (esquive bien, ramasse l'XP) ou 'moyen' (esquive tard, ramasse moins).
   ========================================================================== */
G.sim = {
  /* Direction de déplacement choisie par le bot. */
  steer(g, skill) {
    const p = g.player;
    const good = skill === 'bon';
    const fear = good ? 70 : 38;   // distance à laquelle il fuit un ennemi
    let fx = 0;
    let fy = 0;
    for (const e of g.queryEnemies(p.x, p.y, fear)) {
      if (!e.alive) continue;
      const dx = p.x - e.x;
      const dy = p.y - e.y;
      const d = Math.max(1, Math.hypot(dx, dy) - e.radius);
      if (d > fear) continue;
      const w = (fear - d) / fear * (e.isBoss ? 3 : 1);
      fx += (dx / d) * w;
      fy += (dy / d) * w;
    }
    // Projectiles ennemis.
    for (const pr of g.projectiles.list) {
      if (!pr.alive || pr.team !== 'enemy') continue;
      const dx = p.x - pr.x;
      const dy = p.y - pr.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d < (good ? 45 : 20)) { fx += (dx / d) * 1.5; fy += (dy / d) * 1.5; }
    }
    // Zones annoncées : sortir du cercle (le bot moyen réagit tard).
    for (const h of g.hazards.list) {
      if (h.done || h.impact > 0) continue;
      if (h.kind === 'line') {
        // Trajectoire de charge : s'écarter sur le côté (le bot moyen réagit moins bien).
        const ux = Math.cos(h.angle);
        const uy = Math.sin(h.angle);
        const rx = p.x - h.x;
        const ry = p.y - h.y;
        const along = rx * ux + ry * uy;
        const side = rx * -uy + ry * ux;
        const half = h.width / 2 + p.radius + 6;
        if (along > -10 && along < h.length + 10 && Math.abs(side) < half) {
          const s = side >= 0 ? 1 : -1;
          const k = good ? 5 : (h.locked ? 3 : 0);
          fx += -uy * s * k;
          fy += ux * s * k;
        }
        continue;
      }
      if (h.kind !== 'circle') continue;
      if (!good && h.t < h.warn * 0.6) continue;
      const dx = p.x - h.x;
      const dy = p.y - h.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      if (d < h.r + 14) { fx += (dx / d) * 4; fy += (dy / d) * 4; }
    }
    // Boss : on tourne autour à distance de tir (comme un joueur), sans fuir trop loin.
    const b = g.waves.state === 'boss' ? g.waves.boss : null;
    if (b && b.alive) {
      const dx = b.x - p.x;
      const dy = b.y - p.y;
      const d = Math.max(1, Math.hypot(dx, dy));
      const far = good ? 95 : 120;
      if (d > far) { fx += (dx / d) * 1.2; fy += (dy / d) * 1.2; }
      // Composante tangentielle : on tourne autour.
      fx += (-dy / d) * 0.5;
      fy += (dx / d) * 0.5;
    }
    // Rien de dangereux : aller vers le cristal le plus proche (ou rester au centre).
    if (Math.hypot(fx, fy) < 0.15) {
      let best = null;
      let bd = good ? 260 : 90;
      for (const o of g.orbs.list) {
        const d = Math.hypot(o.x - p.x, o.y - p.y);
        if (d < bd) { bd = d; best = o; }
      }
      if (best) { fx += (best.x - p.x) / bd; fy += (best.y - p.y) / bd; }
    }
    // Ne pas se coincer contre les bords de l'arène.
    const cx = g.arena.width / 2 - p.x;
    const cy = g.arena.height / 2 - p.y;
    const cd = Math.hypot(cx, cy);
    if (cd > 160) { fx += (cx / cd) * 0.6; fy += (cy / cd) * 0.6; }
    const m = Math.hypot(fx, fy);
    return m > 0.05 ? { x: fx / m, y: fy / m } : { x: 0, y: 0 };
  },

  /* Choix de carte : soin si bas, sinon nouvelle arme > arme > stat. */
  pick(choices, p) {
    const rank = (c) => {
      if (c.kind === 'heal') return p.hp / p.maxHp < 0.4 ? 0 : 9;
      if (c.kind === 'stat' && c.id === 'vitality' && p.hp / p.maxHp < 0.5) return 1;
      return { unlock: 2, weapon: 3, stat: 4 }[c.kind] + Math.random() * 1.5;
    };
    let best = 0;
    choices.forEach((c, i) => { if (rank(c) < rank(choices[best])) best = i; });
    return best;
  },

  async run({ games = 5, skill = 'bon', maxMinutes = 8 } = {}) {
    const g = G.game;
    const loopUpdate = g.loop.update;
    const loopRender = g.loop.render;
    g.loop.update = () => {};
    g.loop.render = () => {};
    const getMove = G.input.getMoveVector;
    const results = [];
    try {
      for (let n = 0; n < games; n++) {
        g.startGame();
        const r = { waves: [], damageTaken: 0, levelUps: 0 };
        let move = { x: 0, y: 0 };
        G.input.getMoveVector = () => move;
        let lastWave = -1;
        let bossStart = 0;
        let lastHp = g.player.hp;
        const dt = 1 / 60;
        for (let f = 0; f < maxMinutes * 3600; f++) {
          if (g.state === 'levelup') {
            const ls = g.levelUpScreen;
            ls.lock = 0;
            ls.pick(G.sim.pick(ls.choices, g.player));
            r.levelUps++;
            continue;
          }
          if (g.state !== 'playing') break;
          if (f % 3 === 0) move = G.sim.steer(g, skill);
          const w = g.waves;
          if (w.index !== lastWave) {
            lastWave = w.index;
            r.waves.push({ wave: w.number, t: Math.round(g.time), lvl: g.player.level, hp: Math.round(g.player.hp), maxHp: g.player.maxHp,
              weapons: g.player.weapons.map((x) => `${x.id}${x.level}`).join(' ') });
          }
          if (w.state === 'boss' && !bossStart) bossStart = g.time;
          const before = g.player.hp;
          g.update(dt);
          if (g.player.hp < before) r.damageTaken += before - g.player.hp;
          if (w.state !== 'boss' && bossStart) {
            r.waves[r.waves.length - 1].bossTime = Math.round(g.time - bossStart);
            bossStart = 0;
          }
          lastHp = g.player.hp;
        }
        r.result = g.state === 'victory' ? 'VICTOIRE' : g.state === 'dead' ? 'MORT' : 'TEMPS';
        r.time = Math.round(g.time);
        r.kills = g.kills;
        r.level = g.player.level;
        r.endWave = g.waves.number;
        r.endState = g.waves.state;
        if (bossStart) r.bossTimeAtEnd = Math.round(g.time - bossStart);
        r.hp = Math.round(lastHp);
        results.push(r);
      }
    } finally {
      G.input.getMoveVector = getMove;
      g.loop.update = loopUpdate;
      g.loop.render = loopRender;
      g.goToMenu();
    }
    return results;
  },
};
