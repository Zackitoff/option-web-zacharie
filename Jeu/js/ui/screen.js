/* ==========================================================================
   ÉCRAN À MENU (menu principal, pause, victoire, défaite)
   Un écran = un élément HTML contenant des <button data-action="...">.
   Commandes :
     - souris / tactile : survol pour choisir, clic pour valider ;
     - clavier : ↑ ↓ (ou W/S, Z/S en AZERTY), Entrée / Espace pour valider ;
     - manette : croix haut / bas, bouton A pour valider ;
     - Échap / bouton B : action « back » si l'écran en a une.
   actions : { nomAction: fonction } appelée quand on valide le bouton.
   ========================================================================== */
G.Screen = class {
  constructor(id, actions, back = null) {
    this.el = document.getElementById(id);
    this.actions = actions;
    this.back = back;
    this.selected = 0;
    this.lock = 0;
    this.buttons = [...this.el.querySelectorAll('button[data-action]')];
    this.buttons.forEach((btn, i) => {
      // pointermove (et pas pointerenter) : une souris immobile qui se retrouve
      // sous un bouton quand l'écran apparaît ne doit pas changer le choix.
      btn.addEventListener('pointermove', (e) => {
        if (e.pointerType === 'touch') return; // au doigt : pas de survol
        if (this.selected !== i) this.select(i);
      });
      btn.addEventListener('click', () => {
        this.select(i);
        this.activate();
      });
    });
  }

  get isOpen() {
    return !this.el.hidden;
  }

  /* lockTime : délai pendant lequel les commandes sont ignorées (évite un appui accidentel). */
  show(lockTime = G.CONFIG.ui.inputDelay) {
    this.el.hidden = false;
    this.lock = lockTime;
    this.select(0);
  }

  hide() {
    this.el.hidden = true;
  }

  /* Un bouton caché (hidden) est sauté. */
  select(i) {
    const n = this.buttons.length;
    if (!n) return;
    const dir = i < this.selected ? -1 : 1;
    let k = ((i % n) + n) % n;
    for (let t = 0; t < n && this.buttons[k].hidden; t++) k = (((k + dir) % n) + n) % n;
    this.selected = k;
    this.buttons.forEach((b, k) => b.classList.toggle('selected', k === this.selected));
  }

  activate() {
    if (this.lock > 0 || !this.isOpen) return;
    const action = this.buttons[this.selected].dataset.action;
    if (this.actions[action]) this.actions[action]();
  }

  update(dt, input) {
    if (this.lock > 0) {
      this.lock -= dt;
      return;
    }
    const up = input.wasPressed('ArrowUp') || input.wasPressed('KeyW') || input.wasPadPressed(12);
    const down = input.wasPressed('ArrowDown') || input.wasPressed('KeyS') || input.wasPadPressed(13);
    if (up) this.select(this.selected - 1);
    if (down) this.select(this.selected + 1);
    if (input.wasPressed('Enter') || input.wasPressed('NumpadEnter') || input.wasPressed('Space') || input.wasPadPressed(0)) {
      this.activate();
    } else if (this.back && (input.wasPressed('Escape') || input.wasPadPressed(1))) {
      this.back();
    }
  }
};
