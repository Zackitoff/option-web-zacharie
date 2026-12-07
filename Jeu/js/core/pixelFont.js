/* Police pixel 3×5 pour les chiffres et le « + » (dégâts, soins, compteurs).
   Chaque chiffre est dessiné une seule fois, avec un contour sombre, dans un
   petit canvas mis en cache, puis recopié : rapide même avec beaucoup de chiffres. */
G.pixelFont = (() => {
  const GLYPHS = {
    0: ['111', '101', '101', '101', '111'],
    1: ['010', '110', '010', '010', '111'],
    2: ['111', '001', '111', '100', '111'],
    3: ['111', '001', '111', '001', '111'],
    4: ['101', '101', '111', '001', '001'],
    5: ['111', '100', '111', '001', '111'],
    6: ['111', '100', '111', '101', '111'],
    7: ['111', '001', '001', '001', '001'],
    8: ['111', '101', '111', '101', '111'],
    9: ['111', '101', '111', '001', '111'],
    '+': ['000', '010', '111', '010', '000'],
  };
  const W = 5; // 3 px + 1 px de contour de chaque côté
  const H = 7;
  const cache = new Map();

  function glyph(ch, color) {
    const key = ch + color;
    let c = cache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const g = c.getContext('2d');
    const rows = GLYPHS[ch];
    // Contour : le glyphe décalé dans les 8 directions, en sombre.
    g.fillStyle = '#120e1a';
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        rows.forEach((row, y) => [...row].forEach((b, x) => {
          if (b === '1') g.fillRect(x + 1 + ox, y + 1 + oy, 1, 1);
        }));
      }
    }
    g.fillStyle = color;
    rows.forEach((row, y) => [...row].forEach((b, x) => {
      if (b === '1') g.fillRect(x + 1, y + 1, 1, 1);
    }));
    cache.set(key, c);
    return c;
  }

  /* Dessine un nombre centré horizontalement sur x, y = haut du texte.
     value peut aussi être un texte fait de chiffres et de « + » (ex. « +25 »). */
  function drawNumber(ctx, value, x, y, color = '#ffffff') {
    const str = typeof value === 'string'
      ? [...value].filter((ch) => GLYPHS[ch]).join('')
      : String(Math.max(0, Math.round(value)));
    const advance = 4; // 3 px + 1 px d'espace (les contours se chevauchent)
    let cx = Math.round(x - (str.length * advance - 1) / 2) - 1;
    for (const ch of str) {
      ctx.drawImage(glyph(ch, color), cx, Math.round(y) - 1);
      cx += advance;
    }
  }

  return { drawNumber };
})();
