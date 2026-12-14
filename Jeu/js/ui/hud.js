/* ==========================================================================
   HUD (interface en jeu, en HTML par-dessus le canvas)
     haut         : barre d'XP sur toute la largeur
     haut gauche  : PV (barre + chiffres), niveau, emplacements d'armes
     haut centre  : vague et chrono (ou « BOSS »), barre de vie du boss
     haut droite  : ennemis vaincus, temps de jeu
   Le DOM n'est réécrit que si une valeur change (pas de travail inutile).
   ========================================================================== */
G.Hud = class {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = $('hud');
    this.hpFill = $('hp-fill');
    this.hpText = $('hp-text');
    this.hpTrack = $('hp-track');
    this.level = $('hud-level');
    this.xpFill = $('xp-fill');
    this.slots = $('weapon-slots');
    this.waveLabel = $('wave-label');
    this.waveTimer = $('wave-timer');
    this.kills = $('kills');
    this.runTime = $('run-time');
    this.bossBar = $('boss-bar');
    this.bossName = $('boss-name');
    this.bossFill = $('boss-fill');
    this.bossTicks = $('boss-ticks');
    this.bossFor = null;
    this.weaponsKey = '';
    this.cache = new Map();

    // Petit cœur devant la barre de PV (sprite choisi dans la config).
    const heart = $('hud-heart');
    const img = G.assets.get(G.CONFIG.ui.heartIcon);
    if (img) heart.src = img.src;
    else heart.hidden = true;
  }

  show(visible) {
    this.el.hidden = !visible;
  }

  /* Écrit une valeur seulement si elle a changé. */
  set(el, prop, value) {
    const key = el.id + prop;
    if (this.cache.get(key) === value) return;
    this.cache.set(key, value);
    if (prop === 'text') el.textContent = value;
    else el.style[prop] = value;
  }

  static formatTime(seconds) {
    const t = Math.max(0, Math.floor(seconds));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  }

  update(game) {
    const p = game.player;
    const ui = G.CONFIG.ui;

    // PV : la barre passe à l'orange puis au rouge quand ils baissent.
    const hpRatio = Math.max(0, p.hp / p.maxHp);
    this.set(this.hpFill, 'width', `${(hpRatio * 100).toFixed(1)}%`);
    const color = hpRatio <= ui.hpDangerRatio ? ui.hpColors.danger
      : hpRatio <= ui.hpWarnRatio ? ui.hpColors.warn : ui.hpColors.ok;
    this.set(this.hpFill, 'backgroundColor', color);
    this.set(this.hpText, 'text', `${Math.ceil(p.hp)} / ${p.maxHp}`);
    this.hpTrack.classList.toggle('danger', hpRatio <= ui.hpDangerRatio);
    this.hpTrack.classList.toggle('burning', G.hardcore.active); // mode ultra : la barre brûle

    this.set(this.level, 'text', `NIV. ${p.level}`);
    this.set(this.xpFill, 'width', `${Math.min(100, (p.xp / p.xpToNext) * 100).toFixed(1)}%`);

    // Vague + chrono.
    const w = game.waves;
    this.set(this.waveLabel, 'text', `VAGUE ${w.number}/${w.count}`);
    let timer;
    if (w.state === 'boss') timer = 'BOSS';
    else if (w.state === 'cleared' || w.state === 'done') timer = 'TERMINÉE';
    else timer = G.Hud.formatTime(Math.ceil(w.timeLeft));
    this.set(this.waveTimer, 'text', timer);
    this.waveTimer.classList.toggle('boss', w.state === 'boss');

    this.set(this.kills, 'text', `${game.kills}`);
    this.set(this.runTime, 'text', G.Hud.formatTime(game.time));

    this.updateWeapons(p);
    this.updateBoss(game);
  }

  /* Emplacements d'armes : icône + niveau. Reconstruits seulement si ça change. */
  updateWeapons(player) {
    const key = player.weapons.map((wp) => `${wp.id}:${wp.level}`).join(',');
    if (key === this.weaponsKey) return;
    this.weaponsKey = key;
    G.Hud.fillWeaponSlots(this.slots, player, G.CONFIG.levelUp.maxWeapons);
  }

  /* Remplit un conteneur avec les armes du joueur (aussi utilisé sur l'écran de fin). */
  static fillWeaponSlots(container, player, slotCount) {
    container.innerHTML = '';
    for (let i = 0; i < slotCount; i++) {
      const wp = player.weapons[i];
      const slot = document.createElement('div');
      slot.className = 'weapon-slot' + (wp ? '' : ' empty');
      if (wp) {
        const icon = document.createElement('div');
        icon.className = 'slot-icon';
        const img = wp.cfg.icon ? G.assets.get(wp.cfg.icon) : null;
        if (img) {
          const im = document.createElement('img');
          im.src = img.src;
          im.alt = wp.cfg.name;
          icon.appendChild(im);
        } else {
          icon.style.background = wp.cfg.color;
          icon.classList.add('placeholder');
        }
        const lvl = document.createElement('span');
        lvl.className = 'slot-level' + (wp.isMaxed ? ' max' : '');
        lvl.textContent = wp.isMaxed ? 'MAX' : `${wp.level}`;
        slot.title = `${wp.cfg.name} — niveau ${wp.level}`;
        slot.append(icon, lvl);
      }
      container.appendChild(slot);
    }
  }

  /* Barre de vie du boss, avec un repère doré par changement de phase. */
  updateBoss(game) {
    const w = game.waves;
    const boss = w.state === 'boss' && w.boss && w.boss.alive ? w.boss : null;
    this.bossBar.hidden = !boss;
    if (!boss) {
      this.bossFor = null;
      return;
    }
    if (this.bossFor !== boss) {
      this.bossFor = boss;
      this.bossTicks.innerHTML = '';
      for (const f of boss.brain ? boss.brain.thresholds() : []) {
        const tick = document.createElement('span');
        tick.className = 'boss-tick';
        tick.style.left = `${f * 100}%`;
        this.bossTicks.appendChild(tick);
      }
    }
    const br = boss.brain;
    const phase = br && br.phaseCount > 1 ? `  ·  ${br.phaseIndex + 1}/${br.phaseCount}` : '';
    this.set(this.bossName, 'text', boss.type.name.toUpperCase() + phase);
    this.set(this.bossFill, 'width', `${Math.max(0, (boss.hp / boss.maxHp) * 100).toFixed(1)}%`);
    this.bossBar.classList.toggle('invulnerable', boss.invulnerable);
  }
};
