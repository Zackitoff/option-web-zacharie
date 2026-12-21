/* ==========================================================================
   BASE COMMUNE DES ARMES
   Pour ajouter une arme :
     1. ajouter sa configuration dans G.CONFIG.weapons (base + upgrades) ;
     2. créer js/weapons/<nom>.js avec une classe qui étend G.Weapon ;
     3. appeler G.registerWeapon('<id>', Classe) à la fin du fichier ;
     4. ajouter la balise <script> dans index.html.
   ========================================================================== */

G.weaponTypes = {};
G.registerWeapon = (id, WeaponClass) => {
  G.weaponTypes[id] = WeaponClass;
};

/* Arme programmée et proposée dans le niveau en cours ?
   (« fromLevel » dans weapons.json : niveau à partir duquel elle apparaît ;
   « frenzy.bannedWeapons » du niveau : armes jamais proposées, ex. niveau 5.) */
G.weaponAvailable = (id) => {
  const wc = G.CONFIG.weapons[id];
  const banned = (G.CONFIG.frenzy && G.CONFIG.frenzy.bannedWeapons) || [];
  return !!(G.weaponTypes[id] && wc && (wc.fromLevel || 1) <= G.levels.current && !banned.includes(id));
};

G.Weapon = class {
  constructor(id, owner) {
    this.id = id;
    this.owner = owner;
    this.cfg = G.CONFIG.weapons[id];
    this.level = 1;
    this.stats = { ...this.cfg.base }; // copie : la config n'est jamais modifiée
  }

  get maxLevel() {
    return this.cfg.upgrades.length + 1;
  }

  get isMaxed() {
    return this.level >= this.maxLevel;
  }

  /* Description du prochain niveau (pour l'écran d'amélioration). */
  get nextUpgradeDesc() {
    return this.isMaxed ? null : this.cfg.upgrades[this.level - 1].desc;
  }

  levelUp() {
    if (this.isMaxed) return false;
    const up = this.cfg.upgrades[this.level - 1];
    for (const key in up) {
      if (key !== 'desc') this.stats[key] += up[key];
    }
    this.level++;
    return true;
  }

  /* Statistiques effectives = stats de l'arme × multiplicateurs du joueur. */
  get damage() {
    return Math.round(this.stats.damage * this.owner.damageMultiplier);
  }

  get cooldown() {
    const min = this.cfg.minCooldown || 0.05;
    return Math.max(min, this.stats.cooldown / this.owner.attackSpeedMultiplier);
  }

  get range() {
    return this.stats.range * this.owner.areaMultiplier;
  }

  // À redéfinir dans chaque arme.
  update(dt, game) {}
  draw(ctx, game) {}
};
