/* ==========================================================================
   RUBANS ROUGES : le texte reste toujours sur une seule ligne
   Le ruban a une hauteur fixe : un texte qui passe à la ligne en déborde
   (petits écrans, iPhone). Ici, un texte trop long pour l'écran est
   simplement écrit un peu plus petit.
   Automatique : à chaque changement de texte, écran affiché, rotation…
   ========================================================================== */
G.ribbons = {
  minSize: 9, // taille de texte minimale (px)

  /* Ajuste un ruban : taille normale si elle tient, sinon réduite. */
  fit(ribbon) {
    const span = ribbon.firstElementChild;
    if (!span) return;
    span.style.fontSize = '';
    if (!ribbon.getClientRects().length) return; // caché : on verra à l'affichage
    const cs = getComputedStyle(ribbon);
    const maxW = Math.min(window.innerWidth * 0.94, parseFloat(cs.maxWidth) || Infinity);
    const avail = maxW - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth)
      - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const natural = span.scrollWidth;
    if (natural <= avail) return;
    const size = parseFloat(getComputedStyle(span).fontSize);
    span.style.fontSize = `${Math.max(this.minSize, Math.floor((size * avail) / natural * 10) / 10)}px`;
  },

  fitAll() {
    document.querySelectorAll('.ribbon').forEach((r) => this.fit(r));
  },

  init() {
    let queued = false;
    const later = () => {
      if (queued) return;
      queued = true;
      requestAnimationFrame(() => {
        queued = false;
        this.fitAll();
      });
    };
    const watch = new MutationObserver(later);
    // Un écran ou un ruban qui apparaît…
    watch.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['hidden'] });
    // …ou un texte de ruban qui change.
    document.querySelectorAll('.ribbon').forEach((r) => {
      watch.observe(r, { subtree: true, childList: true, characterData: true });
    });
    window.addEventListener('resize', later);
    if (document.fonts) document.fonts.ready.then(later); // la police change la largeur
    later();
  },
};
