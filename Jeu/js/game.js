/* Le jeu : relie l'arène, le joueur, les ennemis, les armes, la caméra et la boucle. */
G.Game = class {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = new G.Camera();
    G.levels.apply(G.levels.lastChosen); // niveau proposé au lancement (voir js/core/levels.js)
    this.arena = new G.Arena(G.CONFIG.arena);
    this.ambience = new G.Ambience(this.arena);
    this.grid = new G.SpatialGrid(this.arena.width, this.arena.height, 32);
    this.effects = new G.Effects();
    this.projectiles = new G.ProjectileSystem();
    this.hazards = new G.HazardSystem();
    this.orbs = new G.XpOrbSystem();
    this.potions = new G.PotionSystem();
    this.levelUpScreen = new G.LevelUpScreen();
    this.altarScreen = new G.AltarScreen();
    this.bossTutorial = new G.BossTutorial();

    this.enemies = [];
    this.enemyPool = [];
    this.queryBuffer = [];
    this.drawList = []; // réutilisée à chaque image pour le tri en profondeur

    this.updateMaxEnemyRadius();

    this.debug = G.CONFIG.debug.enabledAtStart;
    this.debugEl = document.getElementById('debug');
    this.debugMaxBtn = document.getElementById('debug-max');
    this.debugMaxBtn.addEventListener('click', (e) => {
      e.currentTarget.blur(); // Espace / Entrée ne doivent pas le recliquer en jouant
      this.debugMaxAll();
    });
    this.bannerEl = document.getElementById('banner');
    this.hud = new G.Hud();
    this.endTimer = 0; // délai avant l'écran de fin (on voit d'abord le coup final)

    // Écrans à menu.
    const ui = G.CONFIG.ui;
    // Titres et boutons en lettres pixel dorées (voir js/ui/pixelText.js).
    const pt = G.pixelText;
    pt.apply(document.getElementById('menu-title'), ui.title, { size: 20, scale: 3, spacing: 1 });
    document.getElementById('menu-sub').textContent = ui.subtitle;
    pt.apply(document.getElementById('pause-title'), 'PAUSE', { size: 18, scale: 3, spacing: 2 });
    document.querySelectorAll('.menu-buttons button').forEach((b) => {
      pt.applyButton(b, b.textContent.trim(), { size: 13, scale: 2, spacing: 1 });
    });
    this.menuScreen = new G.Screen('screen-menu', {
      play: () => this.startGame(true),
      level: () => this.nextLevel(),
      music: () => this.toggleMusic(),
      sfx: () => this.toggleSfx(),
    });
    this.pauseScreen = new G.Screen('screen-pause', {
      resume: () => this.resume(),
      restart: () => this.startGame(),
      music: () => this.toggleMusic(),
      sfx: () => this.toggleSfx(),
      menu: () => this.goToMenu(),
    }, () => this.resume());
    this.endScreen = new G.Screen('screen-end', {
      next: () => this.playNextLevel(),
      replay: () => this.startGame(),
      // Niveau suivant tout juste débloqué : le menu le propose directement.
      menu: () => (this.justUnlocked ? this.setLevel(this.justUnlocked) : this.goToMenu()),
    });
    // Fenêtre cachée (autre onglet, autre appli) : pause automatique.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && ui.pauseOnBlur && this.state === 'playing') this.pause();
    });
    this.updateMusicButtons();
    this.updateLevelButton();
    // Bouton pause pour le tactile (pas de touche Échap sur un téléphone).
    document.getElementById('pause-btn').addEventListener('click', () => this.pause());
    this.debugTimer = 0;
    this.scale = 1;
    this.viewFactor = 1;     // 1 = vue de départ ; 1.5 = on voit 50 % plus loin
    this.zoomAnim = null;    // transition en cours entre deux crans de zoom

    this.resize();
    window.addEventListener('resize', () => this.resize());
    G.input.init(canvas, (cx, cy) => this.toLogical(cx, cy));

    this.goToMenu();
    this.loop = new G.Loop((dt) => this.update(dt), (alpha) => this.render(alpha));
  }

  /* Rayon du plus gros ennemi possible (élite compris) : sert aux recherches dans la grille. */
  updateMaxEnemyRadius() {
    const ecfg = G.CONFIG.enemies;
    this.maxEnemyRadius = Math.max(
      Math.max(...Object.values(ecfg.types).map((t) => t.radius)) * ecfg.elite.sizeMultiplier,
      ...G.CONFIG.bosses.filter(Boolean).map((b) => b.radius), // null = vague sans boss
    );
  }

  /* ---------- Niveaux ---------- */

  /* Change de niveau (depuis le menu) : données, décor, puis retour au menu. */
  setLevel(n) {
    this.justUnlocked = 0;
    G.levels.apply(n);
    this.arena = new G.Arena(G.CONFIG.arena);
    this.ambience = new G.Ambience(this.arena);
    this.updateMaxEnemyRadius();
    document.getElementById('menu-sub').textContent = G.CONFIG.ui.subtitle;
    this.updateLevelButton();
    this.goToMenu();
    const i = this.menuScreen.buttons.findIndex((b) => b.dataset.action === 'level');
    if (i >= 0) this.menuScreen.select(i);
  }

  /* Bouton « NIVEAU SUIVANT » de l'écran de victoire : lance directement le niveau d'après. */
  playNextLevel() {
    const next = G.levels.current + 1;
    if (next > G.levels.unlocked) return;
    this.setLevel(next);
    this.startGame(true); // avec l'intro du niveau
  }

  /* Bouton « NIVEAU N » : passe au niveau débloqué suivant (puis revient au 1). */
  nextLevel() {
    const max = G.levels.unlocked;
    this.setLevel(G.levels.current >= max ? 1 : G.levels.current + 1);
  }

  /* Le bouton n'apparaît qu'une fois le niveau 2 débloqué. */
  updateLevelButton() {
    const btn = document.querySelector('#screen-menu button[data-action="level"]');
    if (!btn) return;
    btn.hidden = G.levels.unlocked < 2;
    G.pixelText.applyButton(btn, `NIVEAU ${G.levels.current} / ${G.levels.unlocked}`, { size: 13, scale: 2, spacing: 1 });
  }

  /* Remet tout à zéro pour une nouvelle partie. */
  reset() {
    if (this.cutscene) this.cutscene.close(); // retour au menu pendant une cinématique
    this.cutscene = null;
    const start = this.arena.start;
    this.player = new G.Player(start.x, start.y);
    for (const pr of this.arena.props) { // le roi retrouve son trône, le trône redevient de pierre
      pr.hidden = false;
      if (pr.key !== pr.baseKey) pr.setKey(pr.baseKey);
    }
    if (this.arena.door) { this.arena.door.open = 1; this.arena.door.runes = this.arena.door.runeSpots.length; }
    while (this.enemies.length) this.enemyPool.push(this.enemies.pop());
    this.projectiles.clear();
    this.hazards.clear();
    this.orbs.clear();
    this.potions.clear();
    this.levelUpScreen.hide();
    this.altarScreen.hide();
    this.bossTutorial.hide();
    this.pendingTutorial = null;
    document.getElementById('finale').hidden = true;
    this.zoomAnim = null;
    this.camera.shakeTime = 0; // nouvelle partie : plus aucun tremblement
    this.camera.shakeMag = 0;
    this.viewFactor = 1; // nouvelle partie : retour au zoom de départ, sans transition
    this.resize();
    this.kills = 0;
    this.time = 0;
    // États : 'menu' | 'playing' | 'paused' | 'levelup' | 'story' (cinématique) | 'dead' | 'victory'
    this.state = 'playing';
    this.endTimer = 0;
    this.waves = new G.WaveManager(this);
    G.hardcore.reset(); // mode ultra (niveau 4)
    G.frenzy.reset();   // transe de la dernière vague (niveau 4)
    G.race.reset(this); // niveau 5 : la course en voiture volante avant l'arène
  }

  /* ---------- Écrans ---------- */

  /* Menu principal : l'arène est affichée en fond, rien ne bouge. */
  goToMenu() {
    this.reset();
    this.state = 'menu';
    this.bannerEl.classList.remove('show'); // pas de titre « VAGUE 1 » derrière le menu
    this.hud.show(false);
    this.pauseScreen.hide();
    this.endScreen.hide();
    this.menuScreen.show();
  }

  /* Nouvelle partie (depuis le menu, la pause ou l'écran de fin).
     withIntro : la courte intro (data/story.json) avant la première vague ;
     seulement depuis le menu, pas pour « Rejouer » / « Recommencer ». */
  startGame(withIntro = false) {
    this.justUnlocked = 0;
    this.menuScreen.hide();
    this.pauseScreen.hide();
    this.endScreen.hide();
    this.reset();
    const intro = withIntro && G.CONFIG.story && G.CONFIG.story.intro;
    const begin = () => {
      this.state = 'playing';
      this.hud.show(true);
      this.waves.startWave(0); // relance la vague 1 (et son titre) maintenant
    };
    if (!intro || !intro.length) {
      if (G.CONFIG.altar) this.openAltar(begin);
      else this.hud.show(true);
      return;
    }
    this.state = 'story';
    this.hud.show(false);
    this.bannerEl.classList.remove('show'); // le titre « VAGUE 1 » attendra la fin de l'intro
    this.cutscene = new G.Cutscene(this, intro, {
      onEnd: () => {
        this.cutscene = null;
        if (G.CONFIG.altar) this.openAltar(begin);
        else begin();
      },
    });
  }

  /* Autel des offrandes (niveau 3) : les armes choisies remplacent celles de
     départ et commencent directement au niveau « weaponLevel ». */
  openAltar(onDone) {
    this.state = 'altar';
    this.hud.show(false);
    this.bannerEl.classList.remove('show');
    this.altarScreen.show((ids) => {
      const p = this.player;
      p.weapons.length = 0;
      for (const id of ids) {
        const w = p.addWeapon(id);
        while (w && w.level < G.CONFIG.altar.weaponLevel && w.levelUp());
      }
      onDone();
    });
  }

  /* Boss final vaincu : cinématique de fin, puis l'écran de victoire. */
  startEnding(boss) {
    const lines = G.CONFIG.story && G.CONFIG.story.ending;
    if (!lines || !lines.length) {
      this.onVictory();
      return;
    }
    this.state = 'story';
    this.hud.show(false);
    this.bannerEl.classList.remove('show');
    this.cutscene = new G.Cutscene(this, lines, {
      boss,
      onEnd: () => {
        this.cutscene = null;
        if (G.CONFIG.ui.credits) this.showFinale();
        else this.onVictory(0.4);
      },
    });
  }

  /* Dernier niveau : écran « FIN » avec les crédits (G.CONFIG.ui.credits),
     puis l'écran de victoire habituel. Les lignes apparaissent une à une. */
  showFinale() {
    const ui = G.CONFIG.ui;
    const el = document.getElementById('finale');
    G.pixelText.apply(document.getElementById('finale-title'), ui.finaleTitle || 'FIN', { size: 22, scale: 4, spacing: 2, palette: 'gold' });
    const lines = document.getElementById('finale-lines');
    lines.replaceChildren(...ui.credits.map((line, i) => {
      const s = document.createElement('span');
      const big = line.startsWith('#');
      s.textContent = big ? line.slice(1).trim() : line;
      if (big) s.className = 'big';
      s.style.animationDelay = `${1 + i * 0.9}s`;
      return s;
    }));
    const wait = 1 + ui.credits.length * 0.9;
    document.getElementById('finale-hint').style.animationDelay = `${wait}s`;
    this.state = 'finale';
    this.finaleTimer = wait;
    this.hud.show(false);
    el.hidden = false;
    const close = () => {
      if (this.state !== 'finale' || this.finaleTimer > 0) return;
      el.hidden = true;
      el.removeEventListener('pointerdown', close);
      this.onVictory(0.2);
    };
    this.closeFinale = close;
    el.addEventListener('pointerdown', close);
  }

  pause() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.pauseScreen.show();
  }

  resume() {
    if (this.state !== 'paused') return;
    this.pauseScreen.hide();
    this.state = 'playing';
  }

  /* Écran de victoire / défaite avec le résumé de la partie. */
  showEndScreen() {
    const ui = G.CONFIG.ui;
    const won = this.state === 'victory';
    const el = this.endScreen.el;
    el.classList.toggle('victory', won);
    el.classList.toggle('defeat', !won);
    const $ = (id) => document.getElementById(id);
    G.pixelText.apply($('end-title'), won ? ui.victoryTitle : ui.defeatTitle,
      { size: 20, scale: 3, spacing: 1, palette: won ? 'gold' : 'red' });
    const unlocked = won && this.justUnlocked && G.levels.list[this.justUnlocked - 1];
    // Armes qui n'apparaissent qu'à partir du niveau débloqué.
    const newWeapons = unlocked ? Object.values(G.CONFIG.weapons)
      .filter((wc) => wc.fromLevel === this.justUnlocked).map((wc) => wc.name) : [];
    $('end-sub').textContent = unlocked
      ? `Niveau ${this.justUnlocked} débloqué : ${unlocked.name} !`
        + (newWeapons.length ? ` Nouvelles armes : ${newWeapons.join(', ')}.` : '')
      : (won ? ui.victorySub : ui.defeatSub);
    $('end-time').textContent = G.Hud.formatTime(this.time);
    $('end-wave').textContent = `${this.waves.number} / ${this.waves.count}`;
    $('end-level').textContent = `${this.player.level}`;
    $('end-kills').textContent = `${this.kills}`;
    G.Hud.fillWeaponSlots($('end-weapons'), this.player, this.player.weapons.length);
    // Victoire et un niveau d'après débloqué : bouton « NIVEAU SUIVANT » (choisi d'office).
    this.endScreen.el.querySelector('button[data-action="next"]').hidden =
      !(won && G.levels.current < G.levels.unlocked);
    this.hud.show(false);
    this.endScreen.show();
  }

  /* Grand titre temporaire au centre de l'écran. */
  showBanner(title, subtitle = '') {
    G.pixelText.apply(document.getElementById('banner-title'), title, { size: 18, scale: 3, spacing: 1 });
    document.getElementById('banner-sub').textContent = subtitle;
    document.getElementById('banner-ribbon').hidden = !subtitle;
    this.bannerEl.classList.remove('show');
    void this.bannerEl.offsetWidth; // relance l'animation CSS
    this.bannerEl.classList.add('show');
  }

  start() {
    this.loop.start();
  }

  /* ---------- Ennemis ---------- */

  /* force = true : ignore le plafond d'ennemis (boss). */
  spawnEnemy(typeId, x, y, elite = false, scale = null, force = false) {
    if (!force && this.enemies.length >= G.CONFIG.enemies.maxAlive) return null;
    const e = (this.enemyPool.pop() || new G.Enemy()).init(typeId, x, y, elite, scale);
    this.enemies.push(e);
    return e;
  }

  onEnemyKilled(enemy) {
    this.kills++;
    G.sfx.play('enemyDeath');
    this.waves.onEnemyKilled(enemy);
    this.orbs.spawn(enemy.x, enemy.y, enemy.xp);
    this.potions.onEnemyKilled(enemy, this);
    G.hardcore.onKill(enemy, this);
    const healed = G.frenzy.killHeal(this); // niveau 5 : +1 PV tous les 5 kills
    if (healed > 0) this.effects.damageNumber(this.player.x - 6, this.player.y - 30, `+${healed}`, '#39ff88');
  }

  /* Explication d'une phase de boss (js/ui/bossTutorial.js) : demandée par le boss,
     ouverte à la fin de la mise à jour (pour ne pas croiser l'écran de niveau). */
  queueTutorial(def) {
    this.pendingTutorial = def;
  }

  openTutorial() {
    const def = this.pendingTutorial;
    this.pendingTutorial = null;
    this.state = 'tutorial';
    this.bossTutorial.show(def, () => {
      this.state = 'playing';
    });
  }

  /* Ouvre l'écran de choix ; s'enchaîne s'il y a plusieurs niveaux gagnés d'un coup. */
  openLevelUp() {
    const p = this.player;
    // Niveau 5 (frenzy.randomCards) : carte au hasard, sans écran ni pause de la musique.
    if (G.CONFIG.frenzy && G.CONFIG.frenzy.randomCards) {
      while (p.pendingLevelUps > 0) {
        const c = G.upgrades.applyRandom(p);
        p.pendingLevelUps--;
        if (c) this.effects.burst(p.x, p.y - 8, c.color || '#fff23a', 12);
      }
      G.sfx.play('levelUp');
      return;
    }
    const choices = G.upgrades.buildChoices(p);
    // Plus rien à améliorer (et pas de carte Soin, ex. mode ultra) : pas d'écran
    // vide qui bloquerait la partie, on passe simplement ces niveaux.
    if (!choices.length) {
      p.pendingLevelUps = 0;
      return;
    }
    this.state = 'levelup';
    const shownLevel = p.level - p.pendingLevelUps + 1;
    this.levelUpScreen.show(shownLevel, choices, (choice) => {
      G.upgrades.apply(p, choice);
      p.pendingLevelUps--;
      this.state = 'playing';
    });
  }

  onVictory(delay = G.CONFIG.ui.endScreenDelay) {
    this.state = 'victory';
    this.endTimer = delay;
    // Victoire : le niveau suivant se débloque.
    const next = G.levels.current + 1;
    if (G.levels.unlock(next)) {
      this.justUnlocked = next;
      this.updateLevelButton();
    }
  }

  onPlayerDeath() {
    this.state = 'dead';
    this.endTimer = G.CONFIG.ui.endScreenDelay;
  }

  /* Ennemis potentiellement à moins de r du point (à filtrer par distance exacte). */
  queryEnemies(x, y, r) {
    return this.grid.query(x, y, r + this.maxEnemyRadius, this.queryBuffer);
  }

  /* Ennemi vivant le plus proche dont le bord est à moins de maxDist. */
  findNearestEnemy(x, y, maxDist) {
    let best = null;
    let bestD = Infinity;
    for (const e of this.queryEnemies(x, y, maxDist)) {
      if (!e.alive) continue;
      const d = Math.hypot(e.x - x, e.y - y) - e.radius;
      if (d <= maxDist && d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  /* Retire les ennemis morts et les remet dans le pool. */
  cleanupEnemies() {
    const list = this.enemies;
    for (let i = list.length - 1; i >= 0; i--) {
      if (!list[i].alive) {
        const dead = list[i];
        list[i] = list[list.length - 1];
        list.pop();
        this.enemyPool.push(dead);
      }
    }
  }

  /* ---------- Affichage ---------- */

  /* Agrandissement entier (×2, ×3…) calculé en pixels physiques de l'écran :
     chaque pixel du jeu devient un carré net. La zone visible s'étend pour
     remplir toute la fenêtre, quel que soit son format. */
  /* Facteur d'agrandissement entier pour une vue donnée. */
  scaleFor(viewFactor) {
    const d = G.CONFIG.display;
    const dpr = window.devicePixelRatio || 1;
    const pw = window.innerWidth * dpr;
    const ph = window.innerHeight * dpr;
    const portrait = ph > pw;
    const bw = portrait ? d.portraitBaseWidth || d.baseHeight : d.baseWidth;
    const bh = portrait ? d.portraitBaseHeight || d.baseWidth : d.baseHeight;
    return Math.max(1, Math.floor(Math.min(pw / (bw * viewFactor), ph / (bh * viewFactor))));
  }

  /* animate = true : transition fluide depuis l'ancien zoom (changement de cran en jeu). */
  resize(animate = false) {
    const dpr = window.devicePixelRatio || 1;
    const pw = window.innerWidth * dpr;
    const ph = window.innerHeight * dpr;
    const scale = this.scaleFor(this.viewFactor);
    if (animate && scale !== this.scale) {
      // Au début de la transition, on « zoome » le nouveau rendu pour retrouver l'ancien cadrage.
      this.zoomAnim = { from: this.scale / scale, t: 0 };
    }
    const w = Math.ceil(pw / scale);
    const h = Math.ceil(ph / scale);

    this.scale = scale;
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.width = `${(w * scale) / dpr}px`;
    this.canvas.style.height = `${(h * scale) / dpr}px`;
    // Redimensionner un canvas réinitialise son contexte : on recoupe le lissage.
    this.ctx.imageSmoothingEnabled = false;
    this.camera.resize(w, h);
  }

  toLogical(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    return {
      x: ((clientX - r.left) * this.canvas.width) / r.width,
      y: ((clientY - r.top) * this.canvas.height) / r.height,
    };
  }

  /* ---------- Mise à jour ---------- */

  update(dt) {
    G.input.poll();
    this.handleDebugKeys();
    // M : KeyM en QWERTY, Semicolon en AZERTY (les touches sont lues par position).
    if (G.CONFIG.audio.muteKeys.some((k) => G.input.wasPressed(k))) this.toggleMusic();
    G.audio.setMusic(this.musicKey());
    G.audio.setDuck(this.state === 'paused' || this.state === 'levelup' || this.state === 'tutorial');
    G.audio.setHold(G.frenzy.holdMusic(this)); // niveau 5 : la musique attend avec la vague
    G.audio.update(dt);
    this.ambience.update(dt); // l'ambiance continue même sur l'écran de défaite / victoire

    const ui = G.CONFIG.ui;
    const pausePressed = ui.pauseKeys.some((k) => G.input.wasPressed(k)) || G.input.wasPadPressed(ui.pausePadButton);
    switch (this.state) {
      case 'menu':
        this.menuScreen.update(dt, G.input);
        G.input.endUpdate();
        return;
      case 'finale': {
        this.finaleTimer -= dt;
        const ok = ['Enter', 'NumpadEnter', 'Space', 'Escape'].some((k) => G.input.wasPressed(k)) || G.input.wasPadPressed(0);
        if (ok && this.closeFinale) this.closeFinale();
        G.input.endUpdate();
        return;
      }
      case 'tutorial':
        this.bossTutorial.update(dt, G.input);
        G.input.endUpdate();
        return;
      case 'altar':
        this.altarScreen.update(dt, G.input);
        G.input.endUpdate();
        return;
      case 'levelup':
        this.levelUpScreen.update(dt, G.input);
        G.input.endUpdate();
        return;
      case 'paused':
        if (pausePressed && this.pauseScreen.lock <= 0) this.resume();
        else this.pauseScreen.update(dt, G.input);
        G.input.endUpdate();
        return;
      case 'story': {
        // Cinématique : le monde est figé (au ralenti pour les effets du coup final).
        const cs = this.cutscene;
        const speed = cs ? cs.worldSpeed : 1;
        if (cs) cs.update(dt, G.input);
        this.effects.update(dt * speed);
        this.camera.update(dt);
        G.input.endUpdate();
        return;
      }
      case 'dead':
      case 'victory':
        // Le monde continue un instant (effets, coup final), puis l'écran de fin.
        // La caméra aussi : sinon un tremblement en cours ne s'arrête jamais.
        this.effects.update(dt);
        this.camera.update(dt);
        if (this.endTimer > 0) {
          this.endTimer -= dt;
          if (this.endTimer <= 0) this.showEndScreen();
        } else {
          this.endScreen.update(dt, G.input);
          if (G.input.wasPressed('KeyR')) this.startGame();
        }
        G.input.endUpdate();
        return;
      default:
        break;
    }
    if (pausePressed) {
      this.pause();
      G.input.endUpdate();
      return;
    }

    this.time += dt;
    if (G.race.active) { // niveau 5 : la course remplace l'arène jusqu'à l'atterrissage
      G.race.update(dt, this);
      this.camera.update(dt);
      G.input.endUpdate();
      return;
    }
    this.player.update(dt, G.input, this.arena);
    this.waves.update(dt);
    for (const e of this.enemies) e.update(dt, this);

    this.grid.rebuild(this.enemies);
    G.collisions.resolveEnemies(this);

    if (this.state === 'playing') {
      this.player.updateWeapons(dt, this);
      this.projectiles.update(dt, this);
      this.hazards.update(dt, this);
      this.orbs.update(dt, this);
      this.potions.update(dt, this);
      G.hardcore.update(dt, this); // brûlure et zones de feu (niveau 4)
      G.frenzy.update(dt, this);   // effets au rythme de la musique (niveau 4)
    }
    this.effects.update(dt);
    this.camera.update(dt);
    this.updateZoom(dt);
    this.cleanupEnemies();
    if (this.state === 'playing' && this.pendingTutorial) this.openTutorial();
    else if (this.state === 'playing' && this.player.pendingLevelUps > 0) this.openLevelUp();
    G.input.endUpdate();
  }

  /* ---------- Musique ---------- */

  /* Morceau qui correspond à la situation (clés de data/audio.json). */
  musicKey() {
    if (this.state === 'menu' || this.state === 'altar') return 'menu';
    // Intro : la musique du menu continue jusqu'au début de la vague 1.
    if (this.state === 'story' && this.cutscene && !this.cutscene.boss && this.waves.state !== 'done') return 'menu';
    const w = this.waves;
    const lastWave = w.index + 1 >= w.count;
    // Victoire : dès que le dernier boss tombe, et jusqu'à l'écran de fin.
    if (this.state === 'victory' || this.state === 'finale' || w.state === 'done' || (w.state === 'cleared' && lastWave)) return 'victory';
    // Défaite : le jingle, puis la musique du menu sur l'écran de fin.
    if (this.state === 'dead') {
      if (!G.audio.ended('defeat')) return 'defeat';
      return this.endScreen.isOpen ? 'menu' : null;
    }
    if (G.race.active) return G.CONFIG.frenzy.music; // la course démarre avec la musique du niveau
    if (G.frenzy.musicKey(this) && !(w.state === 'intro' && w.index > 0 && !G.audio.ended('waveClear'))) {
      return G.frenzy.musicKey(this); // niveau 4 : la hard techno de la dernière vague, boss compris
    }
    if (w.state === 'boss') return 'boss';
    // Vague réussie : le jingle pendant la pause et le titre de la vague suivante.
    if (w.state === 'cleared') return 'waveClear';
    if (w.state === 'intro' && w.index > 0 && !G.audio.ended('waveClear')) return 'waveClear';
    // Musique de la vague (s'il y a plus de vagues que de morceaux, on reprend le dernier).
    for (let n = w.number; n >= 1; n--) if (G.audio.tracks[`wave${n}`]) return `wave${n}`;
    return null;
  }

  toggleMusic() {
    G.audio.toggleMute();
    this.updateMusicButtons();
  }

  toggleSfx() {
    G.sfx.toggleMute();
    this.updateMusicButtons();
  }

  /* Texte des boutons « MUSIQUE / BRUITAGES : OUI / NON » (lettres pixel). */
  updateMusicButtons() {
    const set = (action, label) => {
      document.querySelectorAll(`button[data-action="${action}"]`).forEach((b) => {
        G.pixelText.applyButton(b, label, { size: 13, scale: 2, spacing: 1 });
      });
    };
    set('music', `MUSIQUE : ${G.audio.muted ? 'NON' : 'OUI'}`);
    set('sfx', `BRUITAGES : ${G.sfx.muted ? 'NON' : 'OUI'}`);
  }

  handleDebugKeys() {
    const d = G.CONFIG.debug;
    if (G.input.wasPressed('F3')) this.debug = !this.debug;
    if (!this.debug) return;
    if (G.input.wasPressed(d.levelUpKey)) {
      const sword = this.player.getWeapon('sword');
      if (sword) sword.levelUp();
    }
    if (G.input.wasPressed(d.burstKey)) {
      for (let i = 0; i < 50; i++) this.waves.spawnRandom();
    }
    if (G.input.wasPressed(d.skipKey)) {
      if (G.race.active) G.race.skip();
      else this.waves.skip();
    }
    if (G.input.wasPressed(d.godModeKey)) this.player.god = !this.player.god;
    if (G.input.wasPressed(d.maxKey)) this.debugMaxAll();
  }

  /* Debug : toutes les armes possibles et toutes les améliorations au maximum. */
  debugMaxAll() {
    const p = this.player;
    for (let n = 0; n < 1000; n++) {
      const c = G.upgrades.buildChoices(p).filter((x) => x.kind !== 'heal');
      if (!c.length) break;
      for (const x of c) G.upgrades.apply(p, x);
    }
    p.hp = p.maxHp;
    this.effects.damageNumber(p.x, p.y - 30, 'MAX', '#fbf236');
  }

  /* Dézoom progressif : calcule la vue voulue et change de cran si besoin. */
  updateZoom(dt) {
    const z = G.CONFIG.camera.zoom;
    if (this.zoomAnim) {
      this.zoomAnim.t += dt / z.transitionTime;
      if (this.zoomAnim.t >= 1) this.zoomAnim = null;
    }
    if (!z.enabled || G.race.active) return;
    const w = this.waves;
    const progress = w.state === 'fight' ? Math.min(1, w.time / w.wave.duration)
      : (w.state === 'intro' || w.state === 'race' ? 0 : 1);
    const factor = Math.min(z.max, 1 + z.perWave * (w.index + progress) + (w.state === 'boss' ? z.bossExtra : 0));
    this.viewFactor = factor;
    if (this.scaleFor(factor) !== this.scale) this.resize(true);
  }

  /* Zoom de rendu pendant une transition (1 = aucun). */
  renderZoom() {
    if (!this.zoomAnim) return 1;
    const t = this.zoomAnim.t;
    const ease = t * t * (3 - 2 * t);
    return G.math.lerp(this.zoomAnim.from, 1, ease);
  }

  render(alpha) {
    const ctx = this.ctx;
    const cam = this.camera;

    ctx.fillStyle = G.CONFIG.display.voidColor;
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    if (G.race.active) { // niveau 5 : la course se dessine sur tout l'écran
      G.race.draw(ctx, this, alpha);
      this.drawCutsceneFade();
      this.drawTouchJoystick();
      if (this.state !== 'menu') this.hud.update(this);
      this.updateDebug();
      return;
    }
    // Pendant une transition de zoom, la caméra voit une zone plus petite, agrandie de k.
    const k = this.renderZoom();
    cam.resize(this.canvas.width / k, this.canvas.height / k);

    const p = this.player.renderPos(alpha);
    // Cinématique : la caméra peut regarder ailleurs (le roi vaincu).
    const focus = (this.cutscene && this.cutscene.focus) || p;
    cam.follow(Math.round(focus.x), Math.round(focus.y), this.arena);
    // Pas de tremblement quand le jeu est figé (menu, pause, level-up).
    const frozen = this.state === 'menu' || this.state === 'paused' || this.state === 'levelup';
    const shake = frozen ? { x: 0, y: 0 } : cam.shakeOffset();

    // --- Monde ---
    ctx.save();
    if (k !== 1) ctx.scale(k, k);
    ctx.translate(-Math.round(cam.x) + shake.x, -Math.round(cam.y) + shake.y);
    this.arena.draw(ctx);
    this.ambience.drawLights(ctx, cam);
    this.orbs.draw(ctx, cam, alpha);
    this.potions.draw(ctx, cam, this);
    this.hazards.draw(ctx);
    const brain = this.waves.boss && this.waves.boss.brain;
    if (brain) brain.drawBelow(ctx, this); // dalles de lumière (point faible du roi)
    this.renderAlpha = alpha; // pour les armes qui suivent la position interpolée du joueur
    for (const w of this.player.weapons) if (w.drawBelow) w.drawBelow(ctx, this);
    G.frenzy.drawWorld(ctx, this); // lasers et traînée néon (sous les personnages)
    this.drawEntities(ctx, alpha);
    this.drawFallenBoss(ctx, alpha);
    this.projectiles.draw(ctx, alpha, this);
    if (brain) brain.draw(ctx, this); // bouclier, étoiles d'étourdissement…
    // Deux passes : les armes « drawOnTop » (ex. lames orbitales) passent par-dessus les autres.
    for (const w of this.player.weapons) if (!w.drawOnTop) w.draw(ctx, this);
    for (const w of this.player.weapons) if (w.drawOnTop) w.draw(ctx, this);
    this.effects.draw(ctx);
    this.ambience.drawFireflies(ctx, cam);
    if (this.debug && G.CONFIG.debug.showHitboxes) this.drawHitboxes(alpha);
    ctx.restore();
    this.ambience.drawOverlay(ctx, cam); // rayons de soleil, voile (si le niveau en a)
    if (!frozen) G.frenzy.draw(ctx, this); // transe du niveau 4 (flashs, glitch, flammes)
    this.drawCutsceneFade();

    // --- Écran (interface) ---
    this.drawTouchJoystick();
    if (this.state !== 'menu') this.hud.update(this);
    this.updateDebug();
  }

  drawCutsceneFade() {
    const ctx = this.ctx;
    if (this.cutscene && this.cutscene.black > 0) { // fondu au noir d'une cinématique
      ctx.globalAlpha = this.cutscene.black;
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);
      ctx.globalAlpha = 1;
    }
  }

  /* Dessine joueur et ennemis du plus haut au plus bas de l'écran,
     pour que ceux « devant » recouvrent ceux « derrière ». */
  drawEntities(ctx, alpha) {
    const list = this.drawList;
    list.length = 0;
    list.push(this.player);
    for (const e of this.enemies) {
      if (e.alive && this.camera.isVisible(e.x, e.y)) list.push(e);
    }
    for (const p of this.arena.props) {
      if (p.isVisible(this.camera)) list.push(p);
    }
    // Tri sur la position des « pieds » : ce qui est plus bas passe devant.
    list.sort((a, b) => a.sortY - b.sortY);
    for (const o of list) o.draw(ctx, alpha);
  }

  /* Cinématique de fin : le roi vaincu reste visible, puis s'efface. */
  drawFallenBoss(ctx, alpha) {
    const cs = this.cutscene;
    if (!cs || !cs.boss || cs.ghostAlpha <= 0) return;
    ctx.globalAlpha = cs.ghostAlpha;
    cs.boss.draw(ctx, alpha);
    ctx.globalAlpha = 1;
  }

  drawHitboxes(alpha) {
    const ctx = this.ctx;
    ctx.lineWidth = 1;
    const circle = (x, y, r, color) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(Math.round(x) + 0.5, Math.round(y) + 0.5, r, 0, Math.PI * 2);
      ctx.stroke();
    };
    const p = this.player.renderPos(alpha);
    circle(p.x, p.y, this.player.radius, '#5dff7a');
    for (const e of this.enemies) {
      if (this.camera.isVisible(e.x, e.y)) circle(e.x, e.y, e.radius, '#ff6b6b');
    }
  }

  drawTouchJoystick() {
    const t = G.input.touch;
    if (!t.active || !G.CONFIG.input.showTouchJoystick) return;
    const ctx = this.ctx;
    const r = G.CONFIG.input.touchJoystickRadius;
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(Math.round(t.baseX), Math.round(t.baseY), r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(Math.round(t.x), Math.round(t.y), Math.round(r * 0.45), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  updateDebug() {
    this.debugEl.hidden = !this.debug;
    this.debugMaxBtn.hidden = !this.debug || this.state === 'menu';
    if (!this.debug) return;
    const now = performance.now();
    if (now - this.debugTimer < 250) return; // pas besoin de réécrire le texte à chaque image
    this.debugTimer = now;
    const pl = this.player;
    const d = G.CONFIG.debug;
    this.debugEl.textContent =
      `FPS ${this.loop.fps}\n` +
      `PV ${pl.hp}/${pl.maxHp}${pl.god ? '  (invincible)' : ''}\n` +
      `Ennemis ${this.enemies.length}   Tués ${this.kills}   Projectiles ${this.projectiles.list.length}\n` +
      `Position ${Math.round(pl.x)}, ${Math.round(pl.y)}   Entrée ${G.input.source}\n` +
      pl.weapons.map((w) => `${w.cfg.name} niv. ${w.level}/${w.maxLevel}  dégâts ${w.damage}  recharge ${w.cooldown.toFixed(2)}s  portée ${Math.round(w.range)}`).join('\n') + '\n' +
      `Vague ${this.waves.number} · phase ${this.waves.state} · t=${this.waves.time.toFixed(1)}s\n` +
      `XP ${pl.xp}/${pl.xpToNext}   Cristaux ${this.orbs.list.length}   Stats ${JSON.stringify(pl.statLevels)}\n` +
      `F3 masquer · ${d.levelUpKey} épée +1 · ${d.burstKey} +50 ennemis · ${d.godModeKey} invincible · ${d.skipKey} phase suivante · ${d.maxKey} tout au max`;
  }
};
