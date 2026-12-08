/* ==========================================================================
   CINÉMATIQUES : intro (au lancement depuis le menu) et fin (boss final vaincu)
   Textes et réglages : data/story.json.
   - Bandes noires « cinéma » en haut et en bas, interface du jeu cachée.
   - Boîte de dialogue : portrait (sprite du personnage, agrandi d'un facteur
     entier, jamais déformé), nom, texte écrit lettre par lettre.
   - Avancer : toucher l'écran, clic, Entrée, Espace ou bouton A de la manette.
     Un premier appui finit la réplique, le suivant passe à la suite.
   - « PASSER » (ou Échap) : saute toute la cinématique.
   Fin : ralenti + flash sur le coup final, la caméra glisse vers le roi,
   le dialogue, puis le roi s'efface dans une lumière dorée.
   ========================================================================== */
G.Cutscene = class {
  /* lines : répliques ; boss : le boss vaincu (fin) ou null (intro) ;
     onEnd : appelé à la fin (ou quand on passe). */
  constructor(game, lines, { boss = null, onEnd = () => {} } = {}) {
    this.game = game;
    this.lines = lines || [];
    this.boss = boss;
    this.onEnd = onEnd;
    this.cfg = G.CONFIG.story;
    this.timing = this.cfg.timing || {};
    this.t = 0;
    this.index = -1;
    this.shown = 0;          // lettres affichées de la réplique en cours
    this.ghostAlpha = 1;     // opacité du boss qui s'efface
    this.sparkTimer = 0;
    this.focus = null;       // point que la caméra regarde (null = le joueur)
    this.done = false;
    this.phase = boss ? 'slowmo' : 'enter';
    this.from = { x: game.player.x, y: game.player.y };

    const $ = (id) => document.getElementById(id);
    this.el = $('cine');
    this.dialog = $('dialog');
    this.portraitEl = $('dialog-portrait');
    this.nameEl = $('dialog-name');
    this.shownEl = this.dialog.querySelector('.shown');
    this.restEl = this.dialog.querySelector('.rest');
    this.flashEl = $('cine-flash');

    this.el.hidden = false;
    this.el.classList.remove('in', 'glow');
    this.dialog.hidden = true;
    void this.el.offsetWidth; // pour que les bandes glissent (transition CSS)
    this.el.classList.add('in');
    if (boss) {
      boss.flash = 0;
      boss.colorOverride = null; // sinon la teinte de phase ne s'efface pas avec lui
      this.flashEl.classList.remove('go');
      void this.flashEl.offsetWidth;
      this.flashEl.classList.add('go');
    }

    // Toucher / cliquer n'importe où : avancer. Le bouton « PASSER » : tout sauter.
    this.onPointer = (e) => {
      if (e.target.closest('#cine-skip')) return;
      this.advance();
    };
    this.onSkip = (e) => {
      e.stopPropagation();
      this.skip();
    };
    this.el.addEventListener('pointerdown', this.onPointer);
    $('cine-skip').addEventListener('click', this.onSkip);
  }

  /* Vitesse du monde (ralenti au moment du coup final). */
  get worldSpeed() {
    return this.phase === 'slowmo' ? (this.timing.slowMotionSpeed ?? 0.3) : 1;
  }

  update(dt, input) {
    if (this.done) return;
    this.t += dt;
    const T = this.timing;
    const confirm = ['Enter', 'NumpadEnter', 'Space'].some((k) => input.wasPressed(k)) || input.wasPadPressed(0);
    if (input.wasPressed('Escape') || input.wasPadPressed(9)) {
      this.skip();
      return;
    }

    switch (this.phase) {
      case 'slowmo':
        if (this.t >= (T.slowMotion ?? 1.2)) this.goTo('pan');
        break;
      case 'pan': {
        const k = Math.min(1, this.t / (T.cameraPan ?? 1));
        const e = k * k * (3 - 2 * k);
        this.focus = {
          x: G.math.lerp(this.from.x, this.boss.x, e),
          y: G.math.lerp(this.from.y, this.boss.y, e),
        };
        if (k >= 1) this.nextLine();
        break;
      }
      case 'enter':
        if (this.t >= 0.5) this.nextLine();
        break;
      case 'dialog': {
        const text = this.lines[this.index].text;
        if (this.shown < text.length) {
          this.shown = Math.min(text.length, this.shown + dt * (this.cfg.lettersPerSecond || 45));
          this.renderText();
        }
        if (confirm) this.advance();
        break;
      }
      case 'fade': {
        const k = Math.min(1, this.t / (T.fadeOut ?? 2));
        this.ghostAlpha = 1 - k;
        this.sparkTimer -= dt;
        if (this.sparkTimer <= 0 && k < 0.9) {
          this.sparkTimer = 0.1;
          const b = this.boss;
          const colors = ['#ffe28a', '#fff0d8', '#5ff2d8'];
          this.game.effects.burst(b.x + (Math.random() * 2 - 1) * 12, b.y - Math.random() * 24,
            colors[Math.floor(Math.random() * colors.length)], 3);
        }
        if (k >= 1) this.goTo('leave');
        break;
      }
      case 'leave':
        if (this.t >= 0.6) this.finish();
        break;
      default:
        break;
    }
  }

  goTo(phase) {
    this.phase = phase;
    this.t = 0;
    if (phase === 'fade') this.el.classList.add('glow');
    if (phase === 'leave') {
      this.dialog.hidden = true;
      this.el.classList.remove('in');
    }
  }

  /* Appui : finit la réplique en cours, ou passe à la suivante. */
  advance() {
    if (this.phase !== 'dialog') return;
    const text = this.lines[this.index].text;
    if (this.shown < text.length) {
      this.shown = text.length;
      this.renderText();
    } else {
      this.nextLine();
    }
  }

  nextLine() {
    this.index++;
    if (this.index >= this.lines.length) {
      this.dialog.hidden = true;
      this.goTo(this.boss ? 'fade' : 'leave');
      return;
    }
    this.phase = 'dialog';
    this.t = 0;
    this.shown = 0;
    const line = this.lines[this.index];
    const who = (this.cfg.speakers || {})[line.who] || {};
    const narrator = !who.name;
    this.dialog.classList.toggle('narrator', narrator);
    this.nameEl.textContent = who.name || '';
    this.setPortrait(narrator ? null : who.portrait);
    this.dialog.hidden = false;
    this.renderText();
  }

  /* Portrait : le sprite agrandi d'un facteur entier (×2, ×3…), vu en buste. */
  setPortrait(key) {
    const img = key ? G.assets.get(key) : null;
    this.portraitEl.hidden = !img;
    if (!img) return;
    const k = Math.max(1, Math.round(96 / Math.max(img.width, img.height)));
    this.portraitEl.style.backgroundImage = `url("${img.src}")`;
    this.portraitEl.style.backgroundSize = `${img.width * k}px ${img.height * k}px`;
  }

  /* Le texte entier est posé dès le début (partie pas encore écrite invisible) :
     les lignes ne sautent pas pendant l'écriture. */
  renderText() {
    const text = this.lines[this.index].text;
    const n = Math.floor(this.shown);
    this.shownEl.textContent = text.slice(0, n);
    this.restEl.textContent = text.slice(n);
    this.dialog.classList.toggle('complete', n >= text.length);
  }

  skip() {
    if (this.done) return;
    this.ghostAlpha = 0;
    this.finish();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.focus = null;
    this.close();
    this.onEnd();
  }

  /* Retire la cinématique de l'écran (aussi en cas de retour au menu). */
  close() {
    this.done = true;
    this.dialog.hidden = true;
    this.el.classList.remove('in', 'glow');
    this.el.hidden = true;
    this.el.removeEventListener('pointerdown', this.onPointer);
    document.getElementById('cine-skip').removeEventListener('click', this.onSkip);
  }
};
