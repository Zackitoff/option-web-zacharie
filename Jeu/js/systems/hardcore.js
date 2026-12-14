/* ==========================================================================
   MODE ULTRA (niveau 4 « La forêt en flammes »)
   Actif seulement si le niveau a une section « hardcore » (data/niveau4.json) :
     - brûlure : la princesse perd « burnPerSecond » PV par seconde pendant les
       combats (+ « burnPerWave » à chaque vague) ;
     - zones de feu : toutes les « zoneEvery » secondes (de plus en plus souvent,
       jusqu'à « zoneEveryMin »), des cercles de flammes s'annoncent au sol près
       d'elle puis frappent (« zoneDamage ») ;
     - la vie ne revient qu'en tuant : « healPerKill », « healElite », « healBoss » ;
     - noPotions : plus de potions ; noHealing : ni carte « Soin » ni soin de Vitalité.
   ========================================================================== */
G.hardcore = {
  get cfg() {
    return G.CONFIG.hardcore || null;
  },

  get active() {
    return !!this.cfg;
  },

  reset() {
    this.burnShown = 0;  // PV brûlés pas encore affichés
    this.burnTimer = 0;
    this.healShown = 0;  // PV regagnés pas encore affichés
    this.healTimer = 0;
    this.zoneTimer = this.cfg ? this.cfg.zoneEvery : 0;
    this.zoneMult = 1;
    this.burning = false; // < 1 : zones plus fréquentes (phase « Le brasier » du boss)
  },

  update(dt, game) {
    const c = this.cfg;
    const p = game.player;
    const w = game.waves;
    if (!c || p.hp <= 0) return;
    const fighting = w.state === 'fight' || w.state === 'boss';
    this.burning = fighting && !p.god; // la princesse affiche des flammes

    // Brûlure continue.
    if (fighting && !p.god) {
      const burn = (c.burnPerSecond + c.burnPerWave * w.index) * dt;
      p.hp = Math.max(0, p.hp - burn);
      this.burnShown += burn;
      if (p.hp <= 0) {
        game.onPlayerDeath();
        return;
      }
    }
    this.burnTimer -= dt;
    if (this.burnTimer <= 0) {
      this.burnTimer = 1;
      if (this.burnShown >= 1) {
        const n = Math.floor(this.burnShown);
        this.burnShown -= n;
        game.effects.damageNumber(p.x + 6, p.y - 24, n, '#ff8a2a');
      }
    }

    // Soins gagnés en tuant : affichés par paquets (pas un chiffre par ennemi).
    this.healTimer -= dt;
    if (this.healTimer <= 0 && this.healShown >= 1) {
      this.healTimer = 0.6;
      game.effects.damageNumber(p.x - 6, p.y - 30, `+${Math.floor(this.healShown)}`, '#5dff7a');
      this.healShown = 0;
    }

    // Zones de feu près de la princesse : une sur elle, les autres autour.
    if (fighting) {
      this.zoneTimer -= dt;
      if (this.zoneTimer <= 0) {
        const t = Math.min(1, game.time / 240); // de plus en plus souvent
        this.zoneTimer = (c.zoneEvery + (c.zoneEveryMin - c.zoneEvery) * t) * (this.zoneMult || 1);
        this.spawnZones(game, c.zoneCount);
      }
    }
  },

  /* Cercles de feu : un sur la princesse, les autres autour. */
  spawnZones(game, count) {
    const c = this.cfg;
    const p = game.player;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const d = i === 0 ? 0 : c.zoneSpread * (0.5 + Math.random() * 0.5);
      game.hazards.spawn({
        kind: 'circle',
        x: p.x + Math.cos(a) * d,
        y: p.y + Math.sin(a) * d,
        r: c.zoneRadius,
        warn: c.zoneWarn,
        damage: c.zoneDamage,
      });
    }
  },

  /* Un ennemi est mort : la princesse regagne un peu de vie. */
  onKill(enemy, game) {
    const c = this.cfg;
    if (!c) return;
    const gain = enemy.type.healOnKill ?? (enemy.isBoss ? c.healBoss : enemy.elite ? c.healElite : c.healPerKill);
    const p = game.player;
    const before = p.hp;
    p.heal(gain);
    this.healShown += p.hp - before;
  },
};
