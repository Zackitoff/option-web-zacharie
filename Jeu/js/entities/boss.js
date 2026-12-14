/* ==========================================================================
   BOSS : cerveau (phases) + attaques (patterns)
   Un boss est un G.Enemy normal (comportement 'boss') auquel on attache un
   G.BossBrain. Le cerveau :
     - poursuit le joueur entre deux attaques ;
     - enchaîne les attaques de la phase en cours (ordre mélangé, jamais la
       même deux fois de suite) avec une pause entre chaque ;
     - change de phase quand les PV passent sous le seuil suivant : le boss
       devient invincible un court instant, les tirs et zones en cours
       disparaissent, le joueur est repoussé et un titre s'affiche.
   Chaque attaque est un petit objet { update(dt, game) → true quand finie,
   cancel(game) }. Pour en ajouter une : écrire une fonction dans
   G.bossPatterns, mettre ses valeurs par défaut dans G.CONFIG.bossPatterns.
   ========================================================================== */

G.enemyBehaviors.boss = (e, dt, game) => {
  if (e.brain) e.brain.update(dt, game);
  else G.enemyBehaviors.chase(e, dt, game);
};

G.BossBrain = class {
  constructor(boss, cfg, game) {
    this.boss = boss;
    this.cfg = cfg;
    this.phaseIndex = 0;
    this.pattern = null;
    this.order = [];
    this.last = -1;
    this.timer = 1.2; // petit délai avant la première attaque
    this.transition = 0;
    boss.invulnerable = false;
    boss.colorOverride = this.phase.color || null;
    this.mechanic = null;
    this.startMechanic(game);
  }

  /* Point faible de la phase (js/entities/bossMechanics.js), s'il y en a un. */
  startMechanic(game) {
    if (this.mechanic && this.mechanic.end) this.mechanic.end(game);
    this.mechanic = null;
    const m = this.phase.mechanic;
    if (m && G.bossMechanics[m.type]) this.mechanic = G.bossMechanics[m.type](this, m, game);
    if (this.phase.tutorial) game.queueTutorial(this.phase.tutorial); // écran d'explication
  }

  /* Appelé par l'attaque « charge » (option obstacles) quand le boss percute une colonne. */
  onObstacle(o, game) {
    if (this.mechanic && this.mechanic.onObstacle) this.mechanic.onObstacle(o, game);
  }

  drawBelow(ctx, game) {
    if (this.boss.alive && this.mechanic && this.mechanic.drawBelow) this.mechanic.drawBelow(ctx, game);
  }

  draw(ctx, game) {
    if (this.boss.alive && this.mechanic && this.mechanic.draw) this.mechanic.draw(ctx, game);
  }

  get phase() {
    return this.cfg.phases[this.phaseIndex];
  }

  get phaseCount() {
    return this.cfg.phases.length;
  }

  /* PV en dessous desquels le boss ne peut pas descendre tant que la phase
     suivante n'a pas commencé (empêche de sauter une phase d'un seul coup). */
  hpFloor() {
    const next = this.cfg.phases[this.phaseIndex + 1];
    return next ? Math.ceil(next.hpBelow * this.boss.maxHp) : -Infinity;
  }

  /* Seuils de phase (fractions), pour les repères sur la barre de vie. */
  thresholds() {
    return this.cfg.phases.slice(1).map((p) => p.hpBelow);
  }

  update(dt, game) {
    const b = this.boss;
    if (b.windup > 0) b.windup -= dt; // clignotement d'annonce

    // Changement de phase en cours : immobile et invincible.
    if (this.transition > 0) {
      b.moveX = 0;
      b.moveY = 0;
      this.transition -= dt;
      if (this.transition <= 0) b.invulnerable = false;
      return;
    }

    const next = this.cfg.phases[this.phaseIndex + 1];
    if (next && b.hp <= next.hpBelow * b.maxHp) {
      this.startPhase(this.phaseIndex + 1, game);
      return;
    }

    if (this.mechanic) {
      this.mechanic.update(dt, game);
      if (this.mechanic.blocking) { // étourdi : ni déplacement ni attaque
        if (this.pattern && this.pattern.cancel) this.pattern.cancel(game);
        this.pattern = null;
        this.timer = Math.max(this.timer, 0.8);
        b.moveX = 0;
        b.moveY = 0;
        return;
      }
    }

    if (this.pattern) {
      if (this.pattern.update(dt, game)) {
        this.pattern = null;
        this.timer = this.phase.pause;
      }
      return;
    }

    // Entre deux attaques : poursuite.
    this.chase(1, game);
    this.timer -= dt;
    if (this.timer <= 0) this.startPattern(game);
  }

  chase(mult, game) {
    const b = this.boss;
    const pl = game.player;
    const dx = pl.x - b.x;
    const dy = pl.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    const speed = b.speed * this.phase.speedMult * mult;
    b.moveX = (dx / d) * speed;
    b.moveY = (dy / d) * speed;
  }

  startPattern(game) {
    const list = this.phase.patterns;
    if (!this.order.length) {
      // Nouvel ordre mélangé (sans répéter la dernière attaque en premier).
      this.order = list.map((_, i) => i);
      for (let i = this.order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
      }
      if (this.order.length > 1 && this.order[this.order.length - 1] === this.last) {
        [this.order[0], this.order[this.order.length - 1]] = [this.order[this.order.length - 1], this.order[0]];
      }
    }
    const i = this.order.pop();
    this.last = i;
    const def = list[i];
    const opts = { ...G.CONFIG.bossPatterns[def.type], ...def };
    this.pattern = G.bossPatterns[def.type](this, opts, game);
  }

  startPhase(index, game) {
    const b = this.boss;
    if (this.pattern && this.pattern.cancel) this.pattern.cancel(game);
    this.pattern = null;
    this.order = [];
    this.phaseIndex = index;
    const tr = G.CONFIG.bossTransition;
    this.transition = this.cfg.transitionTime || tr.defaultTime;
    this.timer = 0.6;
    b.invulnerable = true;
    b.windup = this.transition;
    b.moveX = 0;
    b.moveY = 0;
    b.colorOverride = this.phase.color || b.colorOverride;
    game.hazards.clear();
    game.projectiles.clearTeam('enemy');
    // Onde de choc : repousse le joueur s'il est trop près.
    const pl = game.player;
    const dx = pl.x - b.x;
    const dy = pl.y - b.y;
    const d = Math.hypot(dx, dy) || 1;
    if (d < tr.pushRadius) pl.push((dx / d) * tr.pushSpeed, (dy / d) * tr.pushSpeed);
    game.effects.burst(b.x, b.y, b.colorOverride || b.type.color, 18);
    game.camera.shake(3, 0.3);
    game.showBanner(this.cfg.name.toUpperCase(), this.phase.name || `Phase ${index + 1}`);
    this.startMechanic(game);
  }

  /* Tir d'un projectile ennemi depuis le centre du boss. */
  fire(angle, o, game) {
    const b = this.boss;
    game.projectiles.spawn({
      team: 'enemy',
      x: b.x,
      y: b.y,
      vx: Math.cos(angle) * o.speed,
      vy: Math.sin(angle) * o.speed,
      radius: o.radius,
      damage: Math.max(1, Math.round(b.damage * o.damage)),
      life: o.life || 4,
      color: o.color,
    });
  }

  angleToPlayer(game) {
    const b = this.boss;
    return Math.atan2(game.player.y - b.y, game.player.x - b.x);
  }
};

/* ---------- Les attaques ---------- */
G.bossPatterns = {
  /* Charge : vise le joueur (trajectoire affichée), se verrouille, puis fonce. */
  charge(brain, o, game) {
    const b = brain.boss;
    let rep = 0;
    let state = 'windup';
    let t = 0;
    let angle = 0;
    let traveled = 0;
    let line = null;
    const begin = () => {
      state = 'windup';
      t = 0;
      angle = brain.angleToPlayer(game);
      b.windup = o.windup;
      line = game.hazards.spawn({ kind: 'line', x: b.x, y: b.y, angle, length: o.distance, width: b.radius * 2, warn: 999, locked: false });
    };
    begin();
    return {
      update(dt) {
        t += dt;
        if (state === 'windup') {
          b.moveX = 0;
          b.moveY = 0;
          if (t < o.trackTime) angle = brain.angleToPlayer(game);
          else line.locked = true;
          line.x = b.x;
          line.y = b.y;
          line.angle = angle;
          if (t >= o.windup) {
            game.hazards.remove(line);
            line = null;
            state = 'dash';
            traveled = 0;
          }
          return false;
        }
        if (state === 'dash') {
          b.moveX = Math.cos(angle) * o.speed;
          b.moveY = Math.sin(angle) * o.speed;
          traveled += o.speed * dt;
          const a = game.arena;
          const r = b.radius;
          const atEdge = b.x <= r || b.y <= r || b.x >= a.width - r || b.y >= a.height - r;
          // Option « obstacles » : percuter une colonne arrête la charge (et peut étourdir).
          const hit = o.obstacles && a.obstacles.find((ob) => Math.hypot(b.x - ob.x, b.y - ob.y) <= ob.r + r + 2);
          if (hit) {
            state = 'recover';
            t = 0;
            b.moveX = 0;
            b.moveY = 0;
            brain.onObstacle(hit, game);
            return false;
          }
          if (traveled >= o.distance || atEdge) {
            a.clampCircle(b, r);
            state = 'recover';
            t = 0;
            b.moveX = 0;
            b.moveY = 0;
          }
          return false;
        }
        // recover : souffle un instant (moment idéal pour le frapper).
        b.moveX = 0;
        b.moveY = 0;
        if (t >= o.recover) {
          rep++;
          if (rep >= o.repeats) return true;
          begin();
        }
        return false;
      },
      cancel() {
        if (line) game.hazards.remove(line);
      },
    };
  },

  /* Anneau : cercle de tirs lents avec une brèche (on passe par le trou). */
  ring(brain, o, game) {
    const b = brain.boss;
    let t = 0;
    let wave = 0;
    let next = o.windup;
    b.windup = o.windup;
    const offset = Math.random() * Math.PI * 2;
    return {
      update(dt) {
        t += dt;
        b.moveX = 0;
        b.moveY = 0;
        if (t < next) return false;
        // Brèche : « gap » tirs consécutifs manquants, placés au hasard.
        const gapStart = Math.floor(Math.random() * o.count);
        const step = (Math.PI * 2) / o.count;
        const shift = wave % 2 ? step / 2 : 0;
        for (let i = 0; i < o.count; i++) {
          if ((i - gapStart + o.count) % o.count < o.gap) continue;
          brain.fire(offset + shift + i * step, o, game);
        }
        wave++;
        next = t + o.waveDelay;
        return wave >= o.waves;
      },
    };
  },

  /* Éventail : quelques salves de tirs rapides en direction du joueur. */
  fan(brain, o, game) {
    const b = brain.boss;
    let t = 0;
    let volley = 0;
    let next = o.windup;
    b.windup = o.windup;
    return {
      update(dt) {
        t += dt;
        b.moveX = 0;
        b.moveY = 0;
        if (t < next) return false;
        const base = brain.angleToPlayer(game);
        const spread = (o.spread * Math.PI) / 180;
        for (let i = 0; i < o.count; i++) {
          const k = o.count > 1 ? i / (o.count - 1) - 0.5 : 0;
          brain.fire(base + k * spread, o, game);
        }
        volley++;
        next = t + o.volleyDelay;
        return volley >= o.volleys;
      },
    };
  },

  /* Spirale : le boss tourne sur lui-même et crache des tirs en bras de spirale. */
  spiral(brain, o, game) {
    const b = brain.boss;
    let t = 0;
    let shotTimer = 0;
    let angle = Math.random() * Math.PI * 2;
    b.windup = o.windup;
    return {
      update(dt) {
        t += dt;
        b.moveX = 0;
        b.moveY = 0;
        if (t < o.windup) return false;
        angle += o.spin * dt;
        shotTimer -= dt;
        if (shotTimer <= 0) {
          shotTimer = o.rate;
          for (let i = 0; i < o.arms; i++) brain.fire(angle + (i / o.arms) * Math.PI * 2, o, game);
        }
        return t >= o.windup + o.duration;
      },
    };
  },

  /* Frappes au sol : des zones apparaissent l'une après l'autre sous le joueur. */
  slam(brain, o, game) {
    return G.bossPatterns.zones(brain, o, game, () => ({ x: game.player.x, y: game.player.y }));
  },

  /* Pluie : des zones tombent au hasard autour du joueur. */
  rain(brain, o, game) {
    return G.bossPatterns.zones(brain, o, game, () => {
      const a = Math.random() * Math.PI * 2;
      const d = Math.sqrt(Math.random()) * o.spread;
      return { x: game.player.x + Math.cos(a) * d, y: game.player.y + Math.sin(a) * d };
    });
  },

  /* Base commune de slam et rain : « count » zones, une toutes les « interval » s. */
  zones(brain, o, game, place) {
    const b = brain.boss;
    let t = 0;
    let spawned = 0;
    let next = 0;
    const damage = Math.max(1, Math.round(b.damage * o.damage));
    return {
      update(dt) {
        t += dt;
        brain.chase(0.4, game); // il continue d'avancer doucement
        if (spawned < o.count && t >= next) {
          const pos = place();
          game.hazards.spawn({ kind: 'circle', x: pos.x, y: pos.y, r: o.radius, warn: o.warn, damage });
          spawned++;
          next = t + o.interval;
        }
        return spawned >= o.count && t >= next + o.warn;
      },
    };
  },

  /* Invocation : un cercle de sbires apparaît autour du boss. */
  summon(brain, o, game) {
    const b = brain.boss;
    let t = 0;
    b.windup = o.windup;
    return {
      update(dt) {
        t += dt;
        b.moveX = 0;
        b.moveY = 0;
        if (t < o.windup) return false;
        const base = Math.random() * Math.PI * 2;
        for (let i = 0; i < o.count; i++) {
          const a = base + (i / o.count) * Math.PI * 2;
          game.waves.spawnAt(o.enemy, b.x + Math.cos(a) * o.distance, b.y + Math.sin(a) * o.distance);
          game.effects.burst(b.x + Math.cos(a) * o.distance, b.y + Math.sin(a) * o.distance, b.type.color, 4);
        }
        return true;
      },
    };
  },
};
