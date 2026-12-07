/* Petites fonctions mathématiques partagées. */
G.math = {
  clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  },
  lerp(a, b, t) {
    return a + (b - a) * t;
  },
  /* Générateur aléatoire reproductible : même seed → mêmes nombres. */
  seededRandom(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  },
  /* Tire une clé au hasard selon des poids : { basic: 5, tank: 1 } → 'basic' 5 fois plus souvent. */
  weightedPick(weights, rand = Math.random) {
    let total = 0;
    for (const k in weights) total += weights[k];
    let r = rand() * total;
    for (const k in weights) {
      r -= weights[k];
      if (r < 0) return k;
    }
    return Object.keys(weights)[0];
  },
  /* Écart entre deux angles, ramené entre -π et π. */
  angleDiff(a, b) {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  },
};
