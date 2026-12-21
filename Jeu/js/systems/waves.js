/* ==========================================================================
   GESTIONNAIRE DE VAGUES
   Déroulement d'une vague :
     intro   → titre affiché, aucun ennemi
     fight   → les ennemis apparaissent selon les « segments » et « events »
     boss    → le boss apparaît (+ quelques ennemis normaux)
     cleared → boss vaincu : les ennemis restants disparaissent, courte pause
   Une vague dont le boss est « null » (dans la liste des boss) se termine sans boss :
   on passe directement à « cleared » à la fin du chrono.
   Puis vague suivante, ou victoire après la dernière.
   Toutes les valeurs sont dans G.CONFIG.waves et G.CONFIG.bosses.
   ========================================================================== */
G.WaveManager = class {
  constructor(game) {
    this.game = game;
    this.cfg = G.CONFIG.waves;
    this.startWave(0);
  }

  get wave() {
    return this.cfg.list[this.index];
  }

  get number() {
    return this.index + 1;
  }

  get count() {
    return this.cfg.list.length;
  }

  /* Secondes restantes avant le boss (0 pendant le boss). */
  get timeLeft() {
    if (this.state === 'intro') return this.wave.duration;
    if (this.state === 'race') return Math.max(0, this.wave.duration - G.frenzy.clock); // niveau 5 : la course compte
    if (this.state === 'fight') return Math.max(0, this.wave.duration - this.time);
    return 0;
  }

  startWave(i) {
    this.index = i;
    this.state = 'intro';
    this.timer = this.cfg.introTime;
    this.time = 0;
    this.spawnTimer = 0;
    this.firedEvents = new Set();
    this.boss = null;
    this.bossDefeated = false;
    this.game.showBanner(`VAGUE ${this.number}`, this.wave.title);
  }

  update(dt) {
    switch (this.state) {
      case 'intro':
        this.timer -= dt;
        if (this.timer <= 0) this.state = 'fight';
        break;

      case 'fight':
        this.time += dt;
        this.spawnTick(dt, 1);
        this.runEvents();
        if (this.time >= this.wave.duration) this.startBoss();
        break;

      case 'boss':
        if (this.bossDefeated) {
          this.onBossDefeated();
          if (this.index + 1 >= this.count) {
            // Boss final : cinématique de fin (data/story.json), puis la victoire.
            this.state = 'done';
            this.game.startEnding(this.boss);
          }
          break;
        }
        this.spawnTick(dt, this.cfg.bossPhaseSpawnMultiplier);
        break;

      case 'cleared':
        this.timer -= dt;
        if (this.timer <= 0) {
          if (this.index + 1 < this.count) this.startWave(this.index + 1);
          else {
            // Dernière vague sans boss (ex. niveau 5) : cinématique de fin s'il y en a une.
            this.state = 'done';
            this.game.startEnding(null);
          }
        }
        break;

      default:
        break;
    }
  }

  /* Segment actif : le dernier dont « from » est dépassé. */
  segment() {
    let seg = this.wave.segments[0];
    for (const s of this.wave.segments) if (this.time >= s.from) seg = s;
    return seg;
  }

  spawnTick(dt, multiplier) {
    if (multiplier <= 0) return;
    this.spawnTimer -= dt;
    if (this.spawnTimer > 0) return;
    const seg = this.segment();
    this.spawnTimer = seg.interval / multiplier;
    for (let i = 0; i < seg.batch; i++) {
      if (this.game.enemies.length >= this.wave.maxAlive) return;
      this.spawnRandom(seg);
    }
  }

  spawnRandom(seg = this.segment()) {
    const type = G.math.weightedPick(seg.weights);
    const pos = G.spawnPositionOutsideView(this.game);
    this.spawnAt(type, pos.x, pos.y, Math.random() < (seg.eliteChance || 0));
  }

  spawnAt(type, x, y, elite = false) {
    const a = this.game.arena;
    return this.game.spawnEnemy(type, G.math.clamp(x, 16, a.width - 16), G.math.clamp(y, 16, a.height - 16), elite, this.wave.scale);
  }

  /* ---------- Événements (cercle, essaim) ---------- */

  runEvents() {
    for (const ev of this.wave.events || []) {
      if (this.firedEvents.has(ev) || this.time < ev.at) continue;
      this.firedEvents.add(ev);
      if (ev.type === 'ring') this.spawnRing(ev);
      else if (ev.type === 'swarm') this.spawnSwarm(ev);
    }
  }

  /* Cercle d'ennemis juste hors de l'écran, tout autour du joueur. */
  spawnRing(ev) {
    const g = this.game;
    const r = Math.hypot(g.camera.w, g.camera.h) / 2 + 12;
    for (let i = 0; i < ev.count; i++) {
      const a = (i / ev.count) * Math.PI * 2;
      this.spawnAt(ev.enemy, g.player.x + Math.cos(a) * r, g.player.y + Math.sin(a) * r, !!ev.elite);
    }
  }

  /* Groupe serré qui arrive d'un seul côté. */
  spawnSwarm(ev) {
    const pos = G.spawnPositionOutsideView(this.game);
    for (let i = 0; i < ev.count; i++) {
      this.spawnAt(ev.enemy, pos.x + (Math.random() * 2 - 1) * 20, pos.y + (Math.random() * 2 - 1) * 20, !!ev.elite);
    }
  }

  /* ---------- Boss ---------- */

  startBoss() {
    const bossCfg = G.CONFIG.bosses[this.index];
    if (!bossCfg) { // vague sans boss : courte pause, puis vague suivante
      this.onBossDefeated();
      return;
    }
    this.state = 'boss';
    // « spawnAt » : le boss apparaît à un endroit précis (ex. le roi se lève de son trône).
    const pos = bossCfg.spawnAt || G.spawnPositionOutsideView(this.game);
    if (bossCfg.spawnAt && bossCfg.spawnAt.prop) this.game.arena.showProp(bossCfg.spawnAt.prop, false);
    this.boss = this.game.spawnEnemy(bossCfg, pos.x, pos.y, false, null, true);
    this.boss.isBoss = true;
    if (bossCfg.phases) this.boss.brain = new G.BossBrain(this.boss, bossCfg, this.game);
    this.game.showBanner('BOSS', bossCfg.bannerSub || bossCfg.name); // bannerSub : consigne (ex. « brise les joyaux »)
  }

  onEnemyKilled(enemy) {
    if (enemy === this.boss) this.bossDefeated = true;
  }

  onBossDefeated() {
    const g = this.game;
    this.state = 'cleared';
    this.timer = this.cfg.clearedTime;
    // Les ennemis restants disparaissent : moment de répit.
    for (const e of g.enemies) {
      if (!e.alive) continue;
      e.alive = false;
      g.effects.burst(e.x, e.y, e.type.color, 5);
      g.onEnemyKilled(e);
    }
    g.projectiles.clear();
    g.hazards.clear();
    g.orbs.attractAll(); // toute l'XP restante file vers le joueur
    if (this.index + 1 < this.count) g.showBanner(`VAGUE ${this.number} TERMINÉE`, 'Prépare-toi…');
  }

  /* Debug : passe directement à la phase suivante. */
  skip() {
    if (this.state === 'intro') this.timer = 0;
    else if (this.state === 'fight') this.time = this.wave.duration;
    else if (this.state === 'boss' && this.boss) {
      this.boss.takeDamage(this.boss.hp, 0, 0, this.game);
    } else if (this.state === 'cleared') this.timer = 0;
  }
};
