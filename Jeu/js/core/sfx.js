/* ==========================================================================
   BRUITAGES (effets sonores)
   Réglages dans data/audio.json (« sfxVolume » et la liste « sfx ») :
     "clé": { "file": chemin du son, "volume": 0 à 1,
              "pitch": variation de hauteur au hasard (0.1 = ±10 %),
              "minInterval": délai minimum entre deux lectures (s),
              "maxVoices": nombre maximum de lectures en même temps }
   - G.sfx.play('enemyDeath') joue un son (ignoré s'il n'existe pas).
   - Web Audio : les sons sont décodés une fois, puis rejoués sans délai,
     même des dizaines de fois par seconde (ennemis qui meurent en groupe).
   - Le navigateur n'autorise le son qu'après la première action du joueur.
   - Bouton « BRUITAGES : OUI / NON » : coupe / remet (mémorisé, localStorage).
   ========================================================================== */
G.sfx = {
  ctx: null,
  master: null,
  buffers: {},   // clé → AudioBuffer décodé
  last: {},      // clé → moment de la dernière lecture
  voices: {},    // clé → nombre de lectures en cours
  muted: false,

  init() {
    const cfg = G.CONFIG.audio;
    try {
      this.muted = localStorage.getItem('sfxMuted') === '1';
    } catch (e) { /* stockage indisponible */ }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return; // navigateur trop ancien : pas de bruitages
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : cfg.sfxVolume;
    this.master.connect(this.ctx.destination);

    // Chargement en arrière-plan (le jeu n'attend pas les sons).
    for (const [key, def] of Object.entries(cfg.sfx || {})) {
      fetch(G.versioned(def.file))
        .then((r) => {
          if (!r.ok) throw new Error(r.status);
          return r.arrayBuffer();
        })
        .then((data) => this.ctx.decodeAudioData(data))
        .then((buf) => { this.buffers[key] = buf; })
        .catch(() => console.warn(`[sfx] Son introuvable ou illisible : ${def.file}`));
    }
    // Le contexte audio démarre « suspendu » (ou « interrompu » sur iPhone, après
    // un appel, une notification…) : on le réveille à CHAQUE action du joueur tant
    // qu'il ne tourne pas. Certains gestes ne suffisent pas sur iPhone (début du
    // toucher) : on réessaie donc au suivant (fin du toucher, clic).
    const unlock = () => {
      if (this.ctx.state === 'running') return;
      this.ctx.resume().catch(() => {});
      // iPhone : jouer un son vide pendant le geste réveille vraiment le contexte.
      try {
        const s = this.ctx.createBufferSource();
        s.buffer = this.ctx.createBuffer(1, 1, 22050);
        s.connect(this.ctx.destination);
        s.start(0);
      } catch (e) { /* rien */ }
    };
    for (const ev of ['keydown', 'pointerdown', 'pointerup', 'mousedown', 'touchstart', 'touchend', 'click']) {
      window.addEventListener(ev, unlock, { capture: true });
    }
    this.unlock = unlock;
    // Appli en arrière-plan (téléphone) : on coupe tout le son, on le rend au retour.
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume().catch(() => {}); // refusé : le prochain toucher s'en charge
    });
  },

  play(key) {
    if (!this.ctx || this.muted || this.ctx.state !== 'running') return;
    const buf = this.buffers[key];
    const def = G.CONFIG.audio.sfx[key];
    if (!buf || !def) return;
    const now = this.ctx.currentTime;
    if (def.minInterval && now - (this.last[key] || -1) < def.minInterval) return;
    if (def.maxVoices && (this.voices[key] || 0) >= def.maxVoices) return;
    this.last[key] = now;
    this.voices[key] = (this.voices[key] || 0) + 1;

    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (def.pitch) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * def.pitch;
    const gain = this.ctx.createGain();
    gain.gain.value = def.volume ?? 1;
    src.connect(gain).connect(this.master);
    src.onended = () => { this.voices[key]--; };
    src.start();
  },

  toggleMute() {
    this.muted = !this.muted;
    try {
      localStorage.setItem('sfxMuted', this.muted ? '1' : '0');
    } catch (e) { /* rien */ }
    if (this.master) this.master.gain.value = this.muted ? 0 : G.CONFIG.audio.sfxVolume;
    return this.muted;
  },
};
