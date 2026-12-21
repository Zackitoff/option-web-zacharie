/* ==========================================================================
   AMÉLIORATIONS (level-up)
   Construit les propositions selon la situation du joueur :
   - nouvelle arme : seulement les armes non possédées, programmées et
     disponibles dans ce niveau (G.weaponAvailable), tant qu'il reste de la place ;
   - niveau d'arme : seulement les armes possédées qui ne sont pas au maximum ;
   - statistique : tant que son niveau max n'est pas atteint ;
   - soin : seulement si le joueur est blessé (plus probable sous 50 % de PV).
   Les 3 propositions sont toujours différentes.
   ========================================================================== */
G.upgrades = {
  buildChoices(player) {
    const cfg = G.CONFIG.levelUp;
    const w = cfg.weights;
    const pool = [];
    const step = this.weaponStep;

    for (const id in G.CONFIG.weapons) {
      const wc = G.CONFIG.weapons[id];
      const owned = player.getWeapon(id);
      if (!owned) {
        if (G.weaponAvailable(id) && player.weapons.length < cfg.maxWeapons) {
          pool.push({ kind: 'unlock', id, weight: w.unlock, title: wc.name, desc: wc.description, color: wc.color, icon: wc.icon, tag: 'NOUVELLE ARME' });
        }
      } else if (!owned.isMaxed) {
        pool.push({
          kind: 'weapon', id, weight: w.weapon, title: wc.name, desc: owned.nextUpgradeDesc, color: wc.color, icon: wc.icon,
          tag: `Niv. ${owned.level} → ${Math.min(owned.maxLevel, owned.level + step)}`,
        });
      }
    }

    for (const id in G.CONFIG.stats) {
      const s = G.CONFIG.stats[id];
      const lvl = player.statLevels[id] || 0;
      if (lvl < s.maxLevel) {
        pool.push({ kind: 'stat', id, weight: w.stat, title: s.name, desc: s.desc, color: s.color, icon: s.icon, tag: `Niv. ${lvl} → ${lvl + 1}` });
      }
    }

    const hc = G.CONFIG.healCard;
    const heal = { kind: 'heal', weight: w.heal, title: hc.title, desc: `Rend ${cfg.healAmount} PV`, color: hc.color, icon: hc.icon, tag: hc.tag };
    const noHeal = G.hardcore.cfg && G.hardcore.cfg.noHealing; // mode ultra : pas de carte Soin
    if (player.hp < player.maxHp && !noHeal) {
      if (player.hp / player.maxHp < 0.5) heal.weight *= 3;
      pool.push(heal);
    }

    // Tirage pondéré sans remise.
    const result = [];
    while (result.length < cfg.choices && pool.length) {
      const total = pool.reduce((sum, c) => sum + c.weight, 0);
      let r = Math.random() * total;
      let i = 0;
      while (r >= pool[i].weight && i < pool.length - 1) { r -= pool[i].weight; i++; }
      result.push(pool.splice(i, 1)[0]);
    }
    // Tout est au maximum : on propose au moins un soin.
    if (!result.length && !noHeal) result.push(heal);
    return result;
  },

  /* Niveaux gagnés par carte d'arme (2 au niveau 5 bonus : frenzy.weaponStep). */
  get weaponStep() {
    return (G.CONFIG.frenzy && G.CONFIG.frenzy.weaponStep) || 1;
  },

  /* Carte tirée au hasard et appliquée tout de suite (sans écran de choix).
     La carte Soin seulement s'il n'y a plus rien d'autre. Renvoie la carte, ou null. */
  applyRandom(player) {
    const all = this.buildChoices(player);
    const pool = all.filter((x) => x.kind !== 'heal');
    const list = pool.length ? pool : all;
    if (!list.length) return null;
    const choice = list[Math.floor(Math.random() * list.length)];
    this.apply(player, choice);
    return choice;
  },

  apply(player, choice) {
    switch (choice.kind) {
      case 'unlock': player.addWeapon(choice.id); break;
      case 'weapon': {
        const w = player.getWeapon(choice.id);
        for (let i = 0; i < this.weaponStep && !w.isMaxed; i++) w.levelUp();
        break;
      }
      case 'stat': player.applyStat(choice.id); break;
      case 'heal': player.heal(G.CONFIG.levelUp.healAmount); break;
      default: break;
    }
  },
};
