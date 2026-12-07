/* Entrées : clavier, manette, joystick tactile.
   Tout est ramené à un seul vecteur de déplacement de longueur ≤ 1.

   Clavier : on lit e.code, qui correspond à la POSITION physique de la touche.
   « KeyW » est donc Z sur un clavier AZERTY et W sur un QWERTY :
   ZQSD et WASD fonctionnent tous les deux sans réglage. */
G.input = (() => {
  const cfg = G.CONFIG.input;

  const BINDINGS = {
    up: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'],
    left: ['KeyA', 'ArrowLeft'],
    right: ['KeyD', 'ArrowRight'],
  };
  const PREVENT_DEFAULT = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'F3', 'F4', 'F2', 'F6', 'F7', 'F8', 'F9']);

  const keys = new Set();     // touches maintenues
  const pressed = new Set();  // touches appuyées depuis la dernière mise à jour
  const touch = { active: false, id: null, baseX: 0, baseY: 0, x: 0, y: 0 };
  let lastSource = 'clavier';
  const padPrev = [];          // état des boutons de manette à la mise à jour précédente
  const padPressed = new Set(); // boutons appuyés depuis la dernière mise à jour

  /* À appeler au début de chaque mise à jour : détecte les nouveaux appuis manette. */
  function poll() {
    padPressed.clear();
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      pad.buttons.forEach((b, i) => {
        if (b.pressed && !padPrev[i]) padPressed.add(i);
        padPrev[i] = b.pressed;
      });
      break;
    }
  }

  /* Mode tactile (téléphone, tablette) : classe « touch » sur <body>.
     Le CSS s'en sert pour ne pas « survoler » un bouton d'avance et pour
     afficher les textes adaptés au doigt. Un clavier ou une souris le retire. */
  function setTouchMode(on) {
    document.body.classList.toggle('touch', on);
  }

  function init(canvas, toLogical) {
    if (window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches) setTouchMode(true);
    window.addEventListener('pointerdown', (e) => setTouchMode(e.pointerType === 'touch' || e.pointerType === 'pen'), true);
    window.addEventListener('keydown', () => setTouchMode(false), true);
    window.addEventListener('keydown', (e) => {
      if (!keys.has(e.code)) pressed.add(e.code);
      keys.add(e.code);
      if (PREVENT_DEFAULT.has(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => keys.delete(e.code));
    // Fenêtre qui perd le focus : on relâche tout pour éviter un joueur qui file tout seul.
    window.addEventListener('blur', () => { keys.clear(); touch.active = false; });

    // Joystick tactile « flottant » : il apparaît là où le doigt se pose.
    canvas.addEventListener('pointerdown', (e) => {
      if (e.pointerType !== 'touch' || touch.active) return;
      const p = toLogical(e.clientX, e.clientY);
      Object.assign(touch, { active: true, id: e.pointerId, baseX: p.x, baseY: p.y, x: p.x, y: p.y });
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!touch.active || e.pointerId !== touch.id) return;
      const p = toLogical(e.clientX, e.clientY);
      touch.x = p.x;
      touch.y = p.y;
      // Si le doigt dépasse le rayon, la base le suit.
      const dx = touch.x - touch.baseX;
      const dy = touch.y - touch.baseY;
      const d = Math.hypot(dx, dy);
      const r = cfg.touchJoystickRadius;
      if (d > r) {
        touch.baseX = touch.x - (dx / d) * r;
        touch.baseY = touch.y - (dy / d) * r;
      }
    });
    const end = (e) => { if (e.pointerId === touch.id) touch.active = false; };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
  }

  function held(codes) {
    return codes.some((c) => keys.has(c));
  }

  function readTouch() {
    const dx = touch.x - touch.baseX;
    const dy = touch.y - touch.baseY;
    const d = Math.hypot(dx, dy);
    const r = cfg.touchJoystickRadius;
    if (d < r * cfg.touchDeadzone) return { x: 0, y: 0 };
    const k = Math.min(d, r) / r / d;
    return { x: dx * k, y: dy * k };
  }

  function readGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    const dz = cfg.gamepadDeadzone;
    for (const pad of pads) {
      if (!pad) continue;
      let x = pad.axes[0] || 0;
      let y = pad.axes[1] || 0;
      const m = Math.hypot(x, y);
      if (m < dz) {
        x = 0; y = 0;
      } else {
        // Zone morte radiale, remise à l'échelle pour un démarrage progressif.
        const s = Math.min(1, (m - dz) / (1 - dz)) / m;
        x *= s; y *= s;
      }
      const b = pad.buttons;
      if (b[12] && b[12].pressed) y = -1;
      if (b[13] && b[13].pressed) y = 1;
      if (b[14] && b[14].pressed) x = -1;
      if (b[15] && b[15].pressed) x = 1;
      if (x || y) return normalize(x, y);
    }
    return null;
  }

  function normalize(x, y) {
    const m = Math.hypot(x, y);
    return m > 1 ? { x: x / m, y: y / m } : { x, y };
  }

  /* Vecteur de déplacement : priorité tactile > manette > clavier. */
  function getMoveVector() {
    if (touch.active) { lastSource = 'tactile'; return readTouch(); }
    const pad = readGamepad();
    if (pad) { lastSource = 'manette'; return pad; }
    const x = (held(BINDINGS.right) ? 1 : 0) - (held(BINDINGS.left) ? 1 : 0);
    const y = (held(BINDINGS.down) ? 1 : 0) - (held(BINDINGS.up) ? 1 : 0);
    if (x || y) lastSource = 'clavier';
    // Diagonale normalisée : même vitesse dans toutes les directions.
    return normalize(x, y);
  }

  return {
    init,
    poll,
    wasPadPressed: (i) => padPressed.has(i),
    anyPadButton: () => padPressed.size > 0,
    isTouch: () => document.body.classList.contains('touch'),
    getMoveVector,
    wasPressed: (code) => pressed.has(code),
    endUpdate: () => pressed.clear(),
    get source() { return lastSource; },
    touch,
  };
})();
