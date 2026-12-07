/* Position d'apparition : un point juste hors de l'écran, dans l'arène.
   Utilisé par le gestionnaire de vagues (js/systems/waves.js). */
G.spawnPositionOutsideView = (game) => {
  const cam = game.camera;
  const a = game.arena;
  const m = G.CONFIG.enemies.spawnMargin;
  let x = 0;
  let y = 0;
  for (let tries = 0; tries < 12; tries++) {
    switch (Math.floor(Math.random() * 4)) {
      case 0: x = cam.x + Math.random() * cam.w; y = cam.y - m; break;          // haut
      case 1: x = cam.x + Math.random() * cam.w; y = cam.y + cam.h + m; break;  // bas
      case 2: x = cam.x - m; y = cam.y + Math.random() * cam.h; break;          // gauche
      default: x = cam.x + cam.w + m; y = cam.y + Math.random() * cam.h; break; // droite
    }
    x = G.math.clamp(x, 16, a.width - 16);
    y = G.math.clamp(y, 16, a.height - 16);
    const inView = x > cam.x && x < cam.x + cam.w && y > cam.y && y < cam.y + cam.h;
    if (!inView) return { x, y };
  }
  return { x, y }; // cas rare (joueur collé dans un coin) : on accepte le dernier essai
};
