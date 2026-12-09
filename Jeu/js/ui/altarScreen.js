/* ==========================================================================
   AUTEL DES OFFRANDES (niveau 3)
   Avant le combat, la princesse choisit « picks » armes parmi toutes celles
   disponibles ; elles commencent au niveau « weaponLevel » (G.CONFIG.altar,
   défini dans data/niveau3.json). Les armes de départ sont remplacées.
   Contrôles : clic / toucher sur une arme pour la prendre ou la reposer ;
   flèches (ou ZQSD/WASD) + Entrée / Espace ; manette (croix + A).
   Quand le compte est bon, le bouton « OFFRIR » valide.
   ========================================================================== */
G.AltarScreen = class {
  constructor() {
    const $ = (id) => document.getElementById(id);
    this.el = $('altar');
    this.gridEl = $('altar-grid');
    this.countEl = $('altar-count');
    this.descEl = $('altar-desc');
    this.goEl = $('altar-go');
    this.items = [];     // { id, el }
    this.chosen = [];    // ids choisis, dans l'ordre
    this.cursor = 0;     // case sélectionnée (items.length = le bouton OFFRIR)
    this.lock = 0;
    this.onDone = null;
    // e.detail === 0 : « clic » produit par Entrée / Espace sur un bouton qui a le focus ;
    // le clavier est déjà géré dans update(), on l'ignore pour ne pas compter deux fois.
    this.goEl.addEventListener('click', (e) => { if (e.detail !== 0) this.confirm(); });
    this.goEl.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'touch') this.select(this.items.length);
    });
  }

  get isOpen() {
    return !this.el.hidden;
  }

  get picks() {
    return G.CONFIG.altar.picks;
  }

  show(onDone) {
    const cfg = G.CONFIG.altar;
    this.onDone = onDone;
    this.chosen = [];
    this.lock = 0.4;
    G.pixelText.apply(document.getElementById('altar-title'), cfg.title || "L'AUTEL", { size: 18, scale: 3, spacing: 1 });
    document.getElementById('altar-sub').textContent = cfg.subtitle
      || `Choisis ${cfg.picks} armes : elles commencent au niveau ${cfg.weaponLevel}`;
    G.pixelText.applyButton(this.goEl, cfg.button || 'OFFRIR', { size: 13, scale: 2, spacing: 1 });

    this.gridEl.innerHTML = '';
    this.items = Object.keys(G.CONFIG.weapons).filter((id) => G.weaponAvailable(id)).map((id, i) => {
      const wc = G.CONFIG.weapons[id];
      const el = document.createElement('button');
      el.className = 'altar-item';
      el.innerHTML = '<span class="altar-icon"></span><span class="altar-name"></span><span class="altar-check"></span>';
      const img = wc.icon ? G.assets.get(wc.icon) : null;
      const icon = el.querySelector('.altar-icon');
      if (img) {
        const sprite = document.createElement('img');
        sprite.src = img.src;
        sprite.alt = '';
        icon.appendChild(sprite);
      } else {
        icon.style.background = wc.color;
      }
      el.querySelector('.altar-name').textContent = wc.name;
      el.addEventListener('pointermove', (e) => {
        if (e.pointerType !== 'touch' && this.cursor !== i) this.select(i);
      });
      el.addEventListener('click', (e) => {
        if (e.detail === 0) return;
        this.select(i);
        this.toggle(i);
      });
      this.gridEl.appendChild(el);
      return { id, el };
    });
    this.el.hidden = false;
    this.select(0);
    this.refresh();
  }

  hide() {
    this.el.hidden = true;
  }

  /* Prend ou repose l'arme i. */
  toggle(i) {
    if (this.lock > 0) return;
    const id = this.items[i].id;
    const k = this.chosen.indexOf(id);
    if (k >= 0) this.chosen.splice(k, 1);
    else if (this.chosen.length < this.picks) this.chosen.push(id);
    else return; // déjà plein : il faut d'abord reposer une arme
    G.sfx.play(k >= 0 ? 'forceFieldOn' : 'runes');
    this.refresh();
    // Le compte est bon : le curseur saute sur « OFFRIR ».
    if (this.chosen.length === this.picks) this.select(this.items.length);
  }

  refresh() {
    const full = this.chosen.length >= this.picks;
    this.items.forEach(({ id, el }) => {
      const on = this.chosen.includes(id);
      el.classList.toggle('chosen', on);
      el.classList.toggle('dim', full && !on);
    });
    this.countEl.textContent = `${this.chosen.length} / ${this.picks}`;
    this.goEl.disabled = !full;
  }

  select(i) {
    const n = this.items.length + 1; // + le bouton
    this.cursor = (i + n) % n;
    if (this.cursor === this.items.length && this.goEl.disabled) this.cursor = Math.min(i, this.items.length - 1);
    this.items.forEach(({ el }, k) => el.classList.toggle('selected', k === this.cursor));
    this.goEl.classList.toggle('selected', this.cursor === this.items.length);
    const it = this.items[this.cursor];
    this.descEl.textContent = it ? G.CONFIG.weapons[it.id].description : '';
  }

  /* Nombre de colonnes réellement affichées (la grille s'adapte à l'écran). */
  columns() {
    const els = this.items.map((it) => it.el);
    if (!els.length) return 1;
    const top = els[0].offsetTop;
    const n = els.findIndex((el) => el.offsetTop !== top);
    return n < 0 ? els.length : n;
  }

  confirm() {
    if (this.lock > 0 || this.chosen.length < this.picks || !this.isOpen) return;
    const ids = this.chosen.slice();
    this.hide();
    if (this.onDone) this.onDone(ids);
  }

  update(dt, input) {
    if (this.lock > 0) {
      this.lock -= dt;
      return;
    }
    const cols = this.columns();
    const n = this.items.length;
    const onButton = this.cursor === n;
    const left = input.wasPressed('ArrowLeft') || input.wasPressed('KeyA') || input.wasPadPressed(14);
    const right = input.wasPressed('ArrowRight') || input.wasPressed('KeyD') || input.wasPadPressed(15);
    const up = input.wasPressed('ArrowUp') || input.wasPressed('KeyW') || input.wasPadPressed(12);
    const down = input.wasPressed('ArrowDown') || input.wasPressed('KeyS') || input.wasPadPressed(13);
    if (onButton) {
      if (up) this.select(n - 1);
    } else {
      if (left) this.select(this.cursor - 1);
      if (right) this.select(this.cursor + 1);
      if (up && this.cursor - cols >= 0) this.select(this.cursor - cols);
      if (down) this.select(this.cursor + cols < n ? this.cursor + cols : n);
    }
    if (input.wasPressed('Enter') || input.wasPressed('NumpadEnter') || input.wasPressed('Space') || input.wasPadPressed(0)) {
      if (this.cursor === n) this.confirm();
      else this.toggle(this.cursor);
    }
  }
};
