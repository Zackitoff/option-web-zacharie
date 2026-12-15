/* ==========================================================================
   MUSIQUE
   Réglages dans data/audio.json : un morceau par clé (menu, wave1…, boss),
   volume, durée des fondus, volume réduit en pause / level-up.
   Un morceau s'écrit "chemin.mp3" (joué en boucle) ou
   { "file": "chemin.mp3", "loop": false } (joué une seule fois, ex. défaite).
   - G.audio.ended('defeat') : vrai quand un morceau joué une fois est fini.
   - G.audio.setMusic('boss') : fondu enchaîné vers ce morceau (null = silence).
     Un morceau relancé après avoir été coupé repart du début.
   - G.audio.setDuck(true) : baisse le volume (pause, choix de carte).
   - Les navigateurs interdisent le son avant la première action du joueur :
     la musique démarre au premier appui (clavier, souris, toucher, manette).
   - Touche M (muteKeys) ou bouton du menu : coupe / remet la musique.
     Le choix est mémorisé (localStorage).
   - iPhone / iPad : le volume d'un <audio> ne peut pas être changé par le code.
     Chaque morceau passe donc par un « gain » Web Audio (contexte de G.sfx),
     et tous les morceaux sont « amorcés » au premier toucher (sinon iOS
     refuse de lancer plus tard la musique de la manche suivante).
   Un fichier absent est simplement ignoré.
   ========================================================================== */
G.audio = {
  tracks: {},      // clé → { el: HTMLAudioElement, gain: GainNode ou null, vol: volume actuel (0 à 1), ended }
  current: null,   // clé du morceau voulu
  duck: false,
  unlocked: false,
  muted: false,

  init() {
    const cfg = G.CONFIG.audio;
    try {
      this.muted = localStorage.getItem('musicMuted') === '1';
    } catch (e) { /* stockage indisponible : on garde la valeur par défaut */ }
    for (const [key, def] of Object.entries(cfg.music)) {
      const url = typeof def === 'string' ? def : def.file;
      const loop = typeof def === 'string' || def.loop !== false;
      const el = new Audio();
      el.src = G.versioned(url);
      el.loop = loop;
      // Le menu et les courts morceaux joués une fois sont chargés d'avance (ils doivent
      // partir tout de suite) ; les autres se chargent à la demande.
      el.preload = key === 'menu' || !loop ? 'auto' : 'metadata';
      el.volume = 0;
      const t = { el, gain: this.route(el), vol: 0, ended: false, reloads: 0, stuck: 0, lastTime: 0 };
      // Erreur de chargement (réseau coupé, mise à jour en cours…) : on recharge
      // le morceau (3 essais), au lieu de le laisser muet jusqu'à la prochaine ouverture.
      el.addEventListener('error', () => {
        if (t.reloads >= 3) return console.warn(`[audio] Musique introuvable : ${url}`);
        t.reloads++;
        setTimeout(() => this.reload(key), 1000 * t.reloads);
      });
      el.addEventListener('ended', () => { t.ended = true; });
      this.tracks[key] = t;
    }
    // Première action du joueur : le navigateur autorise enfin le son.
    // À chaque action, on (re)lance ce qui n'a pas encore pu l'être : un geste
    // refusé par le navigateur (fréquent sur iPhone) est rattrapé au suivant.
    const unlock = () => {
      this.unlocked = true;
      this.prime();
      this.refresh();
    };
    for (const ev of ['keydown', 'pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click']) {
      window.addEventListener(ev, unlock, { capture: true });
    }
    this.unlockFromPad = unlock;
  },

  /* Fait passer le morceau par un gain Web Audio (volume réglable partout, iOS compris). */
  route(el) {
    const ctx = G.sfx && G.sfx.ctx;
    if (!ctx || !ctx.createMediaElementSource) return null;
    try {
      const gain = ctx.createGain();
      gain.gain.value = 0;
      ctx.createMediaElementSource(el).connect(gain).connect(ctx.destination);
      el.volume = 1; // c'est le gain qui fait le volume
      return gain;
    } catch (e) {
      return null; // pas grave : on garde el.volume
    }
  },

  /* Pendant le premier geste du joueur : lance puis arrête chaque morceau,
     pour qu'iOS accepte de les jouer plus tard sans nouveau toucher. */
  prime() {
    for (const [key, t] of Object.entries(this.tracks)) {
      if (t.primed || !t.el.paused) continue;
      if (key === this.current && !this.muted) continue; // celui-là, refresh() le lance
      t.priming = true; // update() ne doit pas l'arrêter avant la réponse du navigateur
      const p = t.el.play();
      const done = (ok) => {
        t.priming = false;
        t.primed = t.primed || ok;
        if (key !== this.current && t.vol <= 0.001) t.el.pause();
      };
      if (p && p.then) p.then(() => done(true), () => done(false));
      else done(true);
    }
  },

  setMusic(key) {
    if (key === this.current) return;
    this.current = key && this.tracks[key] ? key : null;
    const t = this.tracks[this.current];
    if (t && !t.el.loop) { // morceau joué une fois : on le reprend du début
      t.ended = false;
      if (t.el.paused) t.el.currentTime = 0;
      if (!this.muted) t.vol = G.CONFIG.audio.musicVolume; // pas de fondu d'entrée : il part fort
    }
    this.refresh();
  },

  /* Recharge un morceau en panne, et le relance s'il est voulu. */
  reload(key) {
    const t = this.tracks[key];
    t.stuck = 0;
    t.el.load(); // repart de zéro (il est alors à l'arrêt)
    if (key === this.current) this.refresh();
  },

  /* Vrai si ce morceau (joué une fois) est terminé, ou s'il n'existe pas. */
  ended(key) {
    const t = this.tracks[key];
    return !t || t.ended;
  },

  setDuck(on) {
    this.duck = on;
  },

  /* Met le morceau en cours en attente (il reprend où il en était), ex. la
     musique du niveau 5 pendant la pause, pour qu'elle reste calée sur la vague. */
  setHold(on) {
    if (on === !!this.hold) return;
    this.hold = on;
    const t = this.tracks[this.current];
    if (on && t && !t.el.paused) t.el.pause();
    if (!on) this.refresh();
  },

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('musicMuted', this.muted ? '1' : '0');
    } catch (e) { /* rien */ }
    this.refresh();
    return this.muted;
  },

  /* Lance le morceau voulu s'il est arrêté (après le déblocage du son). */
  refresh() {
    if (!this.unlocked || this.muted || !this.current || this.hold) return;
    if (G.sfx && G.sfx.unlock) G.sfx.unlock(); // la musique passe par le contexte audio
    const t = this.tracks[this.current];
    if (t.el.paused && !t.ended) {
      if (t.vol <= 0.001) t.el.currentTime = 0; // il avait été coupé : on repart du début
      t.retry = 1; // refusé ? update() réessaie chaque seconde, et chaque action aussi
      const p = t.el.play();
      if (p && p.then) p.then(() => { t.primed = true; }).catch(() => {});
    }
  },

  /* À appeler à chaque mise à jour : fondus et arrêt des morceaux devenus muets. */
  update(dt) {
    const cfg = G.CONFIG.audio;
    if (G.input.anyPadButton && G.input.anyPadButton()) this.unlockFromPad();
    // Le morceau voulu est arrêté alors qu'il devrait jouer (lecture refusée) : on relance.
    const cur = this.tracks[this.current];
    if (cur && this.unlocked && !this.muted && !this.hold && cur.el.paused && !cur.ended) {
      cur.retry = (cur.retry || 0) - dt;
      if (cur.retry <= 0) this.refresh();
    }
    // Le morceau voulu « joue » mais n'avance plus depuis 3 s (bloqué) : on le recharge.
    if (cur && !cur.el.paused && G.sfx.ctx && G.sfx.ctx.state === 'running') {
      if (cur.el.currentTime === cur.lastTime && cur.el.readyState >= 3) { // >= 3 : il a de quoi jouer (pas un simple chargement lent)
        cur.stuck += dt;
        if (cur.stuck > 3) this.reload(this.current);
      } else cur.stuck = 0;
      cur.lastTime = cur.el.currentTime;
    }
    const step = dt / cfg.fadeTime;
    const full = this.muted ? 0 : cfg.musicVolume;
    const target = full * (this.duck ? cfg.duckVolume : 1);
    for (const [key, t] of Object.entries(this.tracks)) {
      // Les morceaux joués une fois (jingles) ne sont pas baissés pendant le choix de carte.
      const goal = key !== this.current ? 0 : t.el.loop ? target : full;
      if (t.vol < goal) t.vol = Math.min(goal, t.vol + step * cfg.musicVolume);
      else if (t.vol > goal) t.vol = Math.max(goal, t.vol - step * cfg.musicVolume);
      const v = Math.min(1, Math.max(0, t.vol));
      if (t.gain) t.gain.gain.value = v;
      else t.el.volume = v;
      if (t.vol <= 0.001 && !t.el.paused && !t.priming) t.el.pause();
    }
  },
};
