/* Boucle de jeu à pas fixe (60 mises à jour / s), rendu à chaque image.
   Le pas fixe rend la physique identique quel que soit l'écran (60 Hz, 144 Hz…).
   « alpha » permet d'interpoler les positions entre deux mises à jour pour
   un mouvement fluide sur les écrans rapides. */
G.Loop = class {
  constructor(update, render, step = 1 / 60) {
    this.update = update;
    this.render = render;
    this.step = step;
    this.acc = 0;
    this.last = 0;
    this.fps = 0;
    this.fpsFrames = 0;
    this.fpsTime = 0;
    this.frame = this.frame.bind(this);
  }

  start() {
    this.last = performance.now();
    requestAnimationFrame(this.frame);
  }

  frame(now) {
    let dt = (now - this.last) / 1000;
    this.last = now;
    // Onglet en arrière-plan ou gros ralentissement : on ne rattrape pas des secondes entières.
    if (dt > 0.25) dt = 0.25;

    this.acc += dt;
    let steps = 0;
    while (this.acc >= this.step && steps < 5) {
      this.update(this.step);
      this.acc -= this.step;
      steps++;
    }
    if (steps === 5) this.acc = 0;

    this.render(this.acc / this.step);

    this.fpsFrames++;
    this.fpsTime += dt;
    if (this.fpsTime >= 0.5) {
      this.fps = Math.round(this.fpsFrames / this.fpsTime);
      this.fpsFrames = 0;
      this.fpsTime = 0;
    }
    requestAnimationFrame(this.frame);
  }
};
