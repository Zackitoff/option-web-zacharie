/* ==========================================================================
   MUSIQUE
   Réglages dans data/audio.json : un morceau par clé (menu, wave1…, boss),
   volume, durée des fondus, volume réduit en pause / level-up.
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
  tracks: {},      // clé → { el: HTMLAudioElement, gain: GainNode ou null, vol: volume actuel (0 à 1) }
  current: null,   // clé du morceau voulu
  duck: false,
  unlocked: false,
  muted: false,

  init() {
    const cfg = G.CONFIG.audio;
    try {
      this.muted = localStorage.getItem('musicMuted') === '1';
    } catch (e) { /* stockage indisponible : on garde la valeur par défaut */ }
    for (const [key, url] of Object.entries(cfg.music)) {
      const el = new Audio();
      el.src = G.versioned(url);
      el.loop = true;
      el.preload = key === 'menu' ? 'auto' : 'metadata'; // les autres se chargent à la demande
      el.volume = 0;
      el.addEventListener('error', () => console.warn(`[audio] Musique introuvable : ${url}`));
      this.tracks[key] = { el, gain: this.route(el), vol: 0 };
    }
    // Première action du joueur : le navigateur autorise enfin le son.
    const unlock = () => {
      if (this.unlocked) return;
      this.unlocked = true;
      this.prime();
      this.refresh();
    };
    for (const ev of ['keydown', 'pointerdown', 'touchstart', 'touchend', 'click']) {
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
      if (key === this.current && !this.muted) continue; // celui-là, refresh() le lance
      const p = t.el.play();
      if (p && p.then) p.then(() => { if (key !== this.current && t.vol <= 0.001) t.el.pause(); }).catch(() => {});
      else t.el.pause();
    }
  },

  setMusic(key) {
    if (key === this.current) return;
    this.current = key && this.tracks[key] ? key : null;
    this.refresh();
  },

  setDuck(on) {
    this.duck = on;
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
    if (!this.unlocked || this.muted || !this.current) return;
    const t = this.tracks[this.current];
    if (t.el.paused) {
      if (t.vol <= 0.001) t.el.currentTime = 0; // il avait été coupé : on repart du début
      t.el.play().catch(() => { this.unlocked = false; }); // refusé : on réessaiera à la prochaine action
    }
  },

  /* À appeler à chaque mise à jour : fondus et arrêt des morceaux devenus muets. */
  update(dt) {
    const cfg = G.CONFIG.audio;
    if (!this.unlocked && G.input.anyPadButton && G.input.anyPadButton()) this.unlockFromPad();
    const step = dt / cfg.fadeTime;
    const target = this.muted ? 0 : cfg.musicVolume * (this.duck ? cfg.duckVolume : 1);
    for (const [key, t] of Object.entries(this.tracks)) {
      const goal = key === this.current ? target : 0;
      if (t.vol < goal) t.vol = Math.min(goal, t.vol + step * cfg.musicVolume);
      else if (t.vol > goal) t.vol = Math.max(goal, t.vol - step * cfg.musicVolume);
      const v = Math.min(1, Math.max(0, t.vol));
      if (t.gain) t.gain.gain.value = v;
      else t.el.volume = v;
      if (t.vol <= 0.001 && !t.el.paused) t.el.pause();
    }
  },
};
