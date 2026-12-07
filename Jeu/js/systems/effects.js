/* Effets visuels légers : chiffres de dégâts et étincelles d'impact.
   Les objets sont recyclés (pool) au lieu d'être recréés, et leur nombre est
   plafonné, pour rester fluide pendant les vagues intenses. */
G.Effects = class {
  constructor() {
    this.cfg = G.CONFIG.effects;
    this.numbers = [];
    this.sparks = [];
    this.pool = [];
  }

  obtain() {
    return this.pool.pop() || {};
  }

  damageNumber(x, y, value, color = this.cfg.damageNumberColor) {
    if (this.numbers.length >= this.cfg.maxDamageNumbers) return;
    const n = this.obtain();
    n.x = x + (Math.random() * 6 - 3);
    n.y = y;
    n.value = value;
    n.color = color;
    n.t = 0;
    this.numbers.push(n);
  }

  burst(x, y, color = this.cfg.sparkColor, count = this.cfg.sparkCount) {
    for (let i = 0; i < count; i++) {
      if (this.sparks.length >= this.cfg.maxSparks) return;
      const a = Math.random() * Math.PI * 2;
      const speed = this.cfg.sparkSpeed * (0.5 + Math.random() * 0.5);
      const s = this.obtain();
      s.x = x;
      s.y = y;
      s.vx = Math.cos(a) * speed;
      s.vy = Math.sin(a) * speed;
      s.color = color;
      s.t = 0;
      this.sparks.push(s);
    }
  }

  update(dt) {
    this.age(this.numbers, dt, this.cfg.damageNumberLife);
    for (const s of this.sparks) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
    this.age(this.sparks, dt, this.cfg.sparkLife);
  }

  /* Fait vieillir une liste et retire les éléments expirés (retrait par échange, sans décaler le tableau). */
  age(list, dt, life) {
    for (let i = list.length - 1; i >= 0; i--) {
      const o = list[i];
      o.t += dt;
      if (o.t >= life) {
        list[i] = list[list.length - 1];
        list.pop();
        this.pool.push(o);
      }
    }
  }

  draw(ctx) {
    for (const s of this.sparks) {
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    const life = this.cfg.damageNumberLife;
    for (const n of this.numbers) {
      const k = n.t / life;
      // Monte vite puis ralentit, et s'efface sur le dernier tiers.
      const rise = this.cfg.damageNumberRise * (1 - (1 - k) * (1 - k));
      ctx.globalAlpha = k > 0.66 ? (1 - k) / 0.34 : 1;
      G.pixelFont.drawNumber(ctx, n.value, n.x, n.y - rise, n.color);
    }
    ctx.globalAlpha = 1;
  }
};
