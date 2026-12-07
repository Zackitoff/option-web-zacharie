/* Écran de level-up : 3 cartes, le jeu est en pause.
   Choix possibles : clic / toucher, touches 1-2-3, flèches (ou Q/D) puis
   Entrée / Espace, manette (croix + bouton A). */
G.LevelUpScreen = class {
  constructor() {
    this.el = document.getElementById('levelup');
    this.cardsEl = document.getElementById('lu-cards');
    this.titleEl = document.getElementById('lu-title');
    this.choices = [];
    this.selected = 0;
    this.lock = 0;
    this.onPick = null;
  }

  get isOpen() {
    return !this.el.hidden;
  }

  show(level, choices, onPick) {
    this.choices = choices;
    this.onPick = onPick;
    this.selected = 0;
    this.lock = G.CONFIG.levelUp.inputDelay;
    G.pixelText.apply(this.titleEl, `NIVEAU ${level} !`, { size: 18, scale: 3, spacing: 1 });
    this.cardsEl.innerHTML = '';

    choices.forEach((c, i) => {
      const card = document.createElement('button');
      card.className = 'card' + (c.kind === 'unlock' ? ' card-new' : '');
      card.innerHTML = `
        <span class="card-key">${i + 1}</span>
        <span class="card-icon"></span>
        <span class="card-tag"></span>
        <span class="card-title"></span>
        <span class="card-desc"></span>`;
      // Icône : le sprite s'il existe, sinon un carré de la couleur de la carte.
      const iconEl = card.querySelector('.card-icon');
      const img = c.icon ? G.assets.get(c.icon) : null;
      if (img) {
        iconEl.classList.add('has-sprite');
        const sprite = document.createElement('img');
        sprite.src = img.src;
        sprite.alt = '';
        iconEl.appendChild(sprite);
      } else {
        iconEl.style.background = c.color;
      }
      card.querySelector('.card-tag').textContent = c.tag;
      card.querySelector('.card-title').textContent = c.title;
      card.querySelector('.card-desc').textContent = c.desc;
      // pointermove : une souris immobile sous une carte ne change pas le choix.
      card.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return; // au doigt : pas de survol
        if (this.selected !== i) this.select(i);
      });
      card.addEventListener('click', () => this.pick(i));
      this.cardsEl.appendChild(card);
    });
    this.select(0);
    this.el.hidden = false;
  }

  hide() {
    this.el.hidden = true;
  }

  select(i) {
    this.selected = (i + this.choices.length) % this.choices.length;
    [...this.cardsEl.children].forEach((c, k) => c.classList.toggle('selected', k === this.selected));
  }

  pick(i) {
    if (this.lock > 0 || !this.isOpen) return;
    const choice = this.choices[i];
    this.hide();
    if (this.onPick) this.onPick(choice);
  }

  update(dt, input) {
    if (this.lock > 0) {
      this.lock -= dt;
      return;
    }
    for (let i = 0; i < this.choices.length; i++) {
      if (input.wasPressed(`Digit${i + 1}`) || input.wasPressed(`Numpad${i + 1}`)) {
        this.pick(i);
        return;
      }
    }
    if (input.wasPressed('ArrowLeft') || input.wasPressed('KeyA') || input.wasPadPressed(14)) this.select(this.selected - 1);
    if (input.wasPressed('ArrowRight') || input.wasPressed('KeyD') || input.wasPadPressed(15)) this.select(this.selected + 1);
    if (input.wasPressed('Enter') || input.wasPressed('NumpadEnter') || input.wasPressed('Space') || input.wasPadPressed(0)) {
      this.pick(this.selected);
    }
  }
};
