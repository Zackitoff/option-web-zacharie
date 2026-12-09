/* Collisions entre ennemis (pour qu'ils ne s'empilent pas) et avec le joueur
   (dégâts de contact). Utilise la grille spatiale : on ne compare chaque
   ennemi qu'à ses voisins proches. */
G.collisions = {
  buffer: [],

  resolveEnemies(game) {
    const cfg = G.CONFIG.enemies;
    const strength = cfg.separation;
    const pl = game.player;
    const buf = this.buffer;

    for (const e of game.enemies) {
      if (!e.alive) continue;

      // Séparation : chaque paire n'est traitée qu'une fois (id croissant).
      game.grid.query(e.x, e.y, e.radius + game.maxEnemyRadius, buf);
      for (const o of buf) {
        if (o.id <= e.id || !o.alive) continue;
        const dx = o.x - e.x;
        const dy = o.y - e.y;
        const minD = e.radius + o.radius;
        const d2 = dx * dx + dy * dy;
        if (d2 >= minD * minD) continue;
        const d = Math.sqrt(d2) || 0.01;
        const push = ((minD - d) / d) * 0.5 * strength;
        // Les ennemis lourds (résistants au recul) se font moins pousser.
        const we = 1 - e.knockbackResist * 0.8;
        const wo = 1 - o.knockbackResist * 0.8;
        e.x -= dx * push * we;
        e.y -= dy * push * we;
        o.x += dx * push * wo;
        o.y += dy * push * wo;
      }

      // Contact avec le joueur : dégâts, puis l'ennemi est repoussé hors du joueur.
      const dx = e.x - pl.x;
      const dy = e.y - pl.y;
      const minD = e.radius + pl.radius;
      const d2 = dx * dx + dy * dy;
      if (d2 < minD * minD && e.damage > 0) {
        pl.takeDamage(e.damage, game, e);
        const d = Math.sqrt(d2) || 0.01;
        e.x = pl.x + (dx / d) * minD;
        e.y = pl.y + (dy / d) * minD;
      }

      game.arena.clampCircle(e, e.radius);
    }
  },
};
