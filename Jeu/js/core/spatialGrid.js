/* Grille spatiale : l'arène est découpée en cases. Chaque ennemi est rangé
   dans la case qui contient son centre. Pour trouver les ennemis proches d'un
   point, on ne regarde que les cases voisines au lieu de tous les ennemis :
   les collisions restent rapides même avec des centaines d'ennemis. */
G.SpatialGrid = class {
  constructor(width, height, cellSize) {
    this.cell = cellSize;
    this.cols = Math.ceil(width / cellSize) + 1;
    this.rows = Math.ceil(height / cellSize) + 1;
    this.cells = Array.from({ length: this.cols * this.rows }, () => []);
  }

  cellIndex(x, y) {
    const cx = G.math.clamp(Math.floor(x / this.cell), 0, this.cols - 1);
    const cy = G.math.clamp(Math.floor(y / this.cell), 0, this.rows - 1);
    return cy * this.cols + cx;
  }

  rebuild(entities) {
    for (const c of this.cells) c.length = 0;
    for (const e of entities) {
      // Un boss protégé (untargetable) n'est pas rangé : les armes ne le voient pas.
      if (e.alive && !e.untargetable) this.cells[this.cellIndex(e.x, e.y)].push(e);
    }
  }

  /* Remplit « out » avec les entités des cases touchées par le cercle (x, y, r).
     Ce sont des candidats : il faut encore tester la distance exacte. */
  query(x, y, r, out) {
    out.length = 0;
    const c = this.cell;
    const x0 = G.math.clamp(Math.floor((x - r) / c), 0, this.cols - 1);
    const x1 = G.math.clamp(Math.floor((x + r) / c), 0, this.cols - 1);
    const y0 = G.math.clamp(Math.floor((y - r) / c), 0, this.rows - 1);
    const y1 = G.math.clamp(Math.floor((y + r) / c), 0, this.rows - 1);
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        const cell = this.cells[cy * this.cols + cx];
        for (let i = 0; i < cell.length; i++) out.push(cell[i]);
      }
    }
    return out;
  }
};
