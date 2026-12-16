/* =========================================================
   HOMESTUDIO — SCRIPT
   1. Setup & utilitaires          7. Lecteur audio
   2. Construction de la scène     8. Overlay (vidéo / panneau)
   3. Caméra (cover + parallaxe)   9. Effet papier froissé
   4. Entrées souris/tactile/clavier 10. Easter eggs
   5. Curseur custom              11. Intro
   6. Hotspots & actions          12. Boucle rAF + démarrage
   ========================================================= */
(() => {
  'use strict';

  /* ---------- 1. Setup & utilitaires ---------- */
  const SITE = window.SITE;
  if (!SITE) { console.error('[homestudio] config.js introuvable'); return; }

  const $ = (sel, root = document) => root.querySelector(sel);
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const make = (tag, cls, attrs) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (attrs) for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };

  const html = document.documentElement;
  const mqReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const mqFine = matchMedia('(hover: hover) and (pointer: fine)');
  let reduced = mqReduce.matches;
  let entered = false;
  let lastInput = 'pointer';           // 'pointer' | 'keyboard'

  const dom = {
    viewport: $('#viewport'),
    scene: $('#scene'),
    fx: $('#fx'),
    toast: $('#toast'),
    cursor: $('#cursor'),
    cursorDot: $('.cursor__dot'),
    cursorRing: $('.cursor__ring'),
    eggs: $('#eggs'),
    eggCount: $('#egg-count'),
    intro: $('#intro'),
  };

  const LAYER_NAMES = ['background', 'furniture', 'objects', 'foreground'];
  const layers = {};                    // nom -> { el, f }
  const factor = (name) => (reduced ? 1 : layers[name].f);   // pas de parallaxe si reduced motion

  /* ---------- 2. Construction de la scène ---------- */
  function buildScene() {
    for (const name of LAYER_NAMES) {
      const el = make('div', `layer layer--${name}`);
      dom.scene.append(el);
      layers[name] = { el, f: SITE.layers?.[name] ?? 1 };
    }

    // Fond : image fournie ou placeholder CSS
    const bg = layers.background.el;
    if (SITE.scene.background) {
      bg.append(make('img', 'room-img', { src: SITE.scene.background, alt: '', draggable: 'false' }));
    } else {
      bg.innerHTML = '<div class="room" aria-hidden="true"><div class="room__wall"></div>'
        + '<div class="room__floor"></div><div class="room__led"></div><div class="room__glow"></div></div>';
    }

    (SITE.decor || []).forEach((d) => addItem(d, false));
    (SITE.hotspots || []).forEach((h) => {
      if (h.enabled !== false) addItem(h, true);
      else if (debug.on) addItem({ ...h, label: `${h.id} (désactivé)` }, false, true);  // fantôme visible en debug
    });
  }

  // Sans PNG : rectangle coloré, ou zone transparente si une image de fond est fournie
  const zoneMode = !!SITE.scene.background;

  function addItem(def, interactive, ghost = false) {
    const layer = layers[def.layer] || layers.objects;
    const node = make(interactive ? 'button' : 'div', `item ${interactive ? 'hotspot' : 'decor'}${ghost ? ' debug-ghost' : ''}`);
    node.style.left = def.x + '%';
    node.style.top = def.y + '%';
    node.style.width = def.w + '%';
    node.style.height = def.h + '%';
    node.style.setProperty('--c', def.color || '#777');

    // Visuel : PNG si fourni, sinon rectangle coloré + label
    const visual = make('span', 'item__visual');
    if (def.css) visual.style.cssText = def.css;
    if (def.img) {
      const img = make('img', null, { src: def.img, alt: '', draggable: 'false', decoding: 'async' });
      if (def.imgCss) img.style.cssText = def.imgCss;      // retouche du PNG (teinte, ombre…)
      visual.append(img);
      node.classList.add('has-img');
    } else {
      const zone = zoneMode && (interactive || ghost);
      visual.classList.add(zone ? 'is-zone' : 'is-placeholder');
      if (zone) node.classList.add('has-zone');
      if (def.label) {
        const label = make('span', 'item__label');
        label.textContent = def.label;
        visual.append(label);
      }
    }

    if (!interactive) {
      node.setAttribute('aria-hidden', 'true');
      node.append(visual);
      layer.el.append(node);
      return;
    }

    node.type = 'button';
    node.dataset.id = def.id;
    node.setAttribute('aria-label', def.label || def.id);
    if (def.egg) node.classList.add('is-egg');
    if (def.hint ?? !def.egg) node.classList.add('has-hint');
    if (eggs.found.has(def.id)) node.classList.add('is-visited');

    if (def.spinner && (def.spinner.img || !zoneMode)) {   // en mode zone : disque seulement si PNG fourni
      const disc = make('span', 'hotspot__disc', { 'aria-hidden': 'true' });
      // Réglages optionnels : position/taille (% de l'objet), sortie à la lecture, inclinaison 3D
      const sp = def.spinner;
      if (sp.x != null) disc.style.setProperty('--disc-x', sp.x + '%');
      if (sp.y != null) disc.style.setProperty('--disc-y', sp.y + '%');
      if (sp.size != null) disc.style.setProperty('--disc-size', sp.size + '%');
      if (sp.slide != null) disc.style.setProperty('--disc-slide', sp.slide + '%');
      if (sp.tilt) disc.style.setProperty('--disc-tilt', sp.tilt);
      const inner = make('span', 'hotspot__disc-inner');
      if (def.spinner.img) {
        inner.classList.add('has-img');
        inner.append(make('img', null, { src: def.spinner.img, alt: '', draggable: 'false' }));
      }
      disc.append(inner);
      node.append(disc);
    }

    const tip = make('span', 'hotspot__tip', { 'aria-hidden': 'true' });
    tip.textContent = def.label || '';
    node.append(visual, tip);

    if (node.classList.contains('has-hint')) guides.add(def, node);
    node.addEventListener('click', () => onHotspot(def, node));
    node.addEventListener('focus', () => { if (lastInput === 'keyboard') panTo(def); });
    layer.el.append(node);
  }

  /* ---------- 3. Caméra : taille cover + parallaxe ---------- */
  const cam = { x: 0, y: 0, tx: 0, ty: 0, sw: 0, sh: 0, maxX: 0, maxY: 0, dirty: true };

  function resize() {
    const vw = innerWidth, vh = innerHeight;
    const ratio = SITE.scene.ratio || 16 / 9;
    const over = SITE.scene.overscan || 1.3;
    let w = vw, h = vw / ratio;
    if (h < vh) { h = vh; w = vh * ratio; }       // cover
    w *= over; h *= over;

    cam.sw = w; cam.sh = h;
    cam.maxX = (w - vw) / 2;
    cam.maxY = (h - vh) / 2;
    cam.tx = clamp(cam.tx, -cam.maxX, cam.maxX);
    cam.ty = clamp(cam.ty, -cam.maxY, cam.maxY);
    cam.dirty = true;

    const s = dom.scene.style;
    s.width = w + 'px';
    s.height = h + 'px';
    s.left = (vw - w) / 2 + 'px';
    s.top = (vh - h) / 2 + 'px';
    s.setProperty('--u', w / 100 + 'px');          // 1 % de largeur de scène (tailles relatives)
  }

  // Centre la caméra sur un hotspot (navigation clavier) — calcul pur, aucune lecture DOM
  function panTo(def) {
    const f = factor(def.layer in layers ? def.layer : 'objects');
    const cx = (def.x + def.w / 2) / 100;
    const cy = (def.y + def.h / 2) / 100;
    cam.tx = clamp((cam.sw * (0.5 - cx)) / f, -cam.maxX, cam.maxX);
    cam.ty = clamp((cam.sh * (0.5 - cy)) / f, -cam.maxY, cam.maxY);
  }

  function renderCamera(dt) {
    const ease = reduced ? 1 : 1 - Math.pow(1 - (SITE.scene.ease || 0.075), dt / 16.67); // indépendant du framerate
    const dx = cam.tx - cam.x, dy = cam.ty - cam.y;
    if (!cam.dirty && Math.abs(dx) < 0.1 && Math.abs(dy) < 0.1) return;   // immobile : aucune écriture

    cam.x = Math.abs(dx) < 0.1 ? cam.tx : cam.x + dx * ease;
    cam.y = Math.abs(dy) < 0.1 ? cam.ty : cam.y + dy * ease;
    for (const name of LAYER_NAMES) {
      const f = factor(name);
      layers[name].el.style.transform = `translate3d(${(cam.x * f).toFixed(2)}px, ${(cam.y * f).toFixed(2)}px, 0)`;
    }
    cam.dirty = false;
    guides.dirty = true;
  }

  /* ---------- 4. Entrées : souris, tactile, clavier ---------- */
  const drag = { active: false, id: null, sx: 0, sy: 0, stx: 0, sty: 0, moved: 0 };
  let suppressClick = false;

  // Souris : la scène suit le curseur (sens opposé). Tactile ou reduced motion : drag.
  window.addEventListener('pointermove', (e) => {
    lastInput = 'pointer';
    if (e.pointerType === 'mouse') {
      cursor.x = e.clientX; cursor.y = e.clientY; cursor.dirty = true;
      html.classList.remove('cursor-out');
      if (entered && !reduced && !overlay.open && !debug.start) {
        cam.tx = -(e.clientX / innerWidth - 0.5) * 2 * cam.maxX;
        cam.ty = -(e.clientY / innerHeight - 0.5) * 2 * cam.maxY;
      }
    }
    if (drag.active && e.pointerId === drag.id) {
      const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy;
      drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
      cam.tx = clamp(drag.stx + dx, -cam.maxX, cam.maxX);
      cam.ty = clamp(drag.sty + dy, -cam.maxY, cam.maxY);
    }
  }, { passive: true });

  dom.viewport.addEventListener('pointerdown', (e) => {
    suppressClick = false;
    if (e.button !== 0 || (e.pointerType === 'mouse' && !reduced)) return;
    Object.assign(drag, { active: true, id: e.pointerId, sx: e.clientX, sy: e.clientY, stx: cam.tx, sty: cam.ty, moved: 0 });
  });

  const endDrag = (e) => {
    if (!drag.active || e.pointerId !== drag.id) return;
    drag.active = false;
    if (drag.moved > 8) suppressClick = true;      // un drag n'est pas un clic
  };
  window.addEventListener('pointerup', endDrag);
  window.addEventListener('pointercancel', endDrag);

  dom.scene.addEventListener('click', (e) => {
    if (suppressClick) { e.stopPropagation(); e.preventDefault(); suppressClick = false; }
  }, true);

  // Sécurité : le viewport ne doit jamais scroller (focus clavier)
  dom.viewport.addEventListener('scroll', () => { dom.viewport.scrollTop = 0; dom.viewport.scrollLeft = 0; });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Tab') lastInput = 'keyboard';

    if (e.key === 'Escape' && overlay.open) { closeOverlay(); return; }
    if (e.key === 'Tab' && overlay.open) { trapFocus(e); return; }

    // Flèches : déplacer la scène
    const arrows = { ArrowLeft: [1, 0], ArrowRight: [-1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    if (entered && !overlay.open && arrows[e.key] && !e.target.matches('input, textarea, select')) {
      const [ax, ay] = arrows[e.key];
      cam.tx = clamp(cam.tx + ax * cam.sw * 0.08, -cam.maxX, cam.maxX);
      cam.ty = clamp(cam.ty + ay * cam.sh * 0.08, -cam.maxY, cam.maxY);
      e.preventDefault();
    }
  });

  let resizeQueued = false;
  window.addEventListener('resize', () => {
    if (resizeQueued) return;
    resizeQueued = true;
    requestAnimationFrame(() => { resizeQueued = false; resize(); });
  });

  mqReduce.addEventListener?.('change', (e) => { reduced = e.matches; cam.dirty = true; updateHint(); });

  /* ---------- 5. Curseur custom ---------- */
  const cursor = { enabled: mqFine.matches && SITE.scene.customCursor !== false,x: innerWidth / 2, y: innerHeight / 2, rx: innerWidth / 2, ry: innerHeight / 2, dirty: true };

  if (cursor.enabled) {
    html.classList.add('has-cursor');
    document.addEventListener('pointerover', (e) => {
      dom.cursor.classList.toggle('is-hover', !!e.target.closest?.('.hotspot, button, a, input'));
    });
    document.addEventListener('pointerdown', () => dom.cursor.classList.add('is-down'));
    document.addEventListener('pointerup', () => dom.cursor.classList.remove('is-down'));
    document.documentElement.addEventListener('mouseleave', () => html.classList.add('cursor-out'));
  }

  function renderCursor(dt) {
    if (!cursor.enabled) return;
    const k = reduced ? 1 : 1 - Math.pow(1 - 0.25, dt / 16.67);
    const ddx = cursor.x - cursor.rx, ddy = cursor.y - cursor.ry;
    if (!cursor.dirty && Math.abs(ddx) < 0.1 && Math.abs(ddy) < 0.1) return;
    cursor.rx += ddx * k;
    cursor.ry += ddy * k;
    dom.cursorDot.style.transform = `translate3d(${cursor.x}px, ${cursor.y}px, 0)`;
    dom.cursorRing.style.transform = `translate3d(${cursor.rx.toFixed(1)}px, ${cursor.ry.toFixed(1)}px, 0)`;
    cursor.dirty = false;
  }

  /* ---------- 5b. Debug : aide au placement (scene.debug: true) ---------- */
  // Affiche la position souris en % de scène. Maj + glisser = mesure une zone (x, y, w, h copiés).
  const debug = { on: !!SITE.scene.debug, hud: null, start: null };

  function toScenePct(cx, cy) {
    const f = factor('objects');
    const left = (innerWidth - cam.sw) / 2 + cam.x * f;
    const top = (innerHeight - cam.sh) / 2 + cam.y * f;
    return { x: ((cx - left) / cam.sw) * 100, y: ((cy - top) / cam.sh) * 100 };
  }

  function setupDebug() {
    if (!debug.on) return;
    html.classList.add('is-debug');
    debug.hud = make('div', 'debug-hud');
    debug.hud.textContent = 'DEBUG · Maj + glisser pour mesurer une zone';
    document.body.append(debug.hud);

    window.addEventListener('pointermove', (e) => {
      if (debug.start) return;
      const p = toScenePct(e.clientX, e.clientY);
      debug.hud.textContent = `x ${p.x.toFixed(1)} · y ${p.y.toFixed(1)}   (Maj + glisser = mesurer)`;
    });
    window.addEventListener('pointerdown', (e) => {
      if (!e.shiftKey || !entered) return;
      debug.start = toScenePct(e.clientX, e.clientY);
      debug.hud.textContent = 'Mesure… relâche pour obtenir la zone';
      e.preventDefault();
    }, true);
    window.addEventListener('pointerup', (e) => {
      if (!debug.start) return;
      const a = debug.start, b = toScenePct(e.clientX, e.clientY);
      debug.start = null;
      suppressClick = true;                         // pas d'action sur le hotspot mesuré
      const r = (n) => n.toFixed(1);
      const txt = `x: ${r(Math.min(a.x, b.x))}, y: ${r(Math.min(a.y, b.y))}, w: ${r(Math.abs(b.x - a.x))}, h: ${r(Math.abs(b.y - a.y))}`;
      debug.hud.textContent = `${txt}  ✓ copié`;
      console.log('[homestudio]', txt);
      navigator.clipboard?.writeText(txt).catch(() => {});
    });
  }

  /* ---------- 6. Hotspots & actions ---------- */
  let pendingAction = null;

  function onHotspot(def, node) {
    node.classList.add('is-visited');
    guides.dirty = true;
    if (def.egg) eggs.discover(def, node);

    // Micro-animation (Web Animations API : pas de reflow forcé)
    if (!reduced) {
      node.animate(
        [{ transform: 'scale(1.06)' }, { transform: 'scale(.9)' }, { transform: 'scale(1.12)' }, { transform: 'scale(1.06)' }],
        { duration: 380, easing: 'ease-out' }
      );
    }

    // Audio et liens : immédiat (geste utilisateur requis par le navigateur). Le reste : après le bounce.
    const type = def.action?.type;
    clearTimeout(pendingAction);
    if (reduced || type === 'audio' || type === 'link') runAction(def, node);
    else pendingAction = setTimeout(() => runAction(def, node), 200);
  }

  function runAction(def, node) {
    const a = def.action || {};
    switch (a.type) {
      case 'audio': player.toggle(def, node); break;
      case 'video': openVideo(def, node); break;
      case 'panel':
        if (a.fx === 'paper' && !reduced) {
          paperBurst(node);
          pendingAction = setTimeout(() => openPanel(def, node), 520);
        } else openPanel(def, node);
        break;
      case 'link': window.open(a.href, a.target || '_blank', 'noopener'); break;
      default: if (a.type) console.warn(`[homestudio] action inconnue "${a.type}" sur ${def.id}`);
    }
  }

  /* ---------- 7. Lecteur audio (un seul <audio> = un seul son à la fois) ---------- */
  const player = (() => {
    const audio = new Audio();
    audio.preload = 'metadata';
    const ui = {
      root: $('#player'), title: $('#player-title'), sub: $('#player-sub'),
      play: $('#player-play'), prev: $('#player-prev'), next: $('#player-next'),
      close: $('#player-close'), seek: $('#player-seek'), time: $('#player-time'), status: $('#player-status'),
    };
    let owner = null;          // { def, node } du hotspot qui joue
    let tracks = [];
    let index = 0;
    let seeking = false;

    const fmt = (s) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

    function setPlaying(on) {
      ui.root.classList.toggle('is-playing', on);
      ui.play.setAttribute('aria-label', on ? 'Pause' : 'Lecture');
      owner?.node.classList.toggle('is-playing', on);
    }

    function setProgress() {
      if (seeking) return;
      const d = audio.duration, t = audio.currentTime;
      const known = Number.isFinite(d) && d > 0;          // durée inconnue si le serveur ne gère pas le Range
      const pct = known ? (t / d) * 100 : 0;
      ui.seek.value = pct * 10;
      ui.seek.disabled = !known;
      ui.seek.style.setProperty('--p', pct + '%');
      ui.time.textContent = known ? `${fmt(t)} / ${fmt(d)}` : fmt(t);
    }

    function play() {
      overlay.pauseMedia();
      audio.play().catch((err) => {
        if (err.name === 'NotAllowedError') ui.status.textContent = 'Appuie sur lecture pour démarrer.';
      });
    }

    function load(i) {
      index = (i + tracks.length) % tracks.length;
      const t = tracks[index];
      ui.status.textContent = '';
      ui.title.textContent = t.title || 'Sans titre';
      ui.sub.textContent = `${owner.def.action.title || owner.def.label}${tracks.length > 1 ? ` · ${index + 1}/${tracks.length}` : ''}`;
      audio.src = t.src;
      setProgress();
      play();
    }

    function show() { ui.root.classList.add('is-visible'); }

    function stop() {
      audio.pause();
      setPlaying(false);
      audio.removeAttribute('src');
      audio.load();
      owner = null;
      ui.root.classList.remove('is-visible');
    }

    function toggle(def, node) {
      if (owner?.def.id === def.id) {          // même objet : play/pause
        audio.paused ? play() : audio.pause();
        show();
        return;
      }
      if (owner) { audio.pause(); setPlaying(false); }   // autre piste en cours : on l'arrête
      owner = { def, node };
      const a = def.action;
      tracks = a.tracks?.length ? a.tracks : [{ title: a.title, src: a.src }];
      ui.prev.hidden = ui.next.hidden = tracks.length < 2;
      ui.root.style.setProperty('--c', def.color || '');
      show();
      load(0);
    }

    audio.addEventListener('play', () => setPlaying(true));
    audio.addEventListener('pause', () => setPlaying(false));
    audio.addEventListener('timeupdate', setProgress);
    audio.addEventListener('loadedmetadata', setProgress);
    audio.addEventListener('ended', () => {
      if (index < tracks.length - 1) load(index + 1);
      else { setPlaying(false); audio.currentTime = 0; }
    });
    audio.addEventListener('error', () => {
      if (!audio.getAttribute('src')) return;
      setPlaying(false);
      ui.status.textContent = `Fichier introuvable : ${tracks[index].src}`;
    });

    ui.play.addEventListener('click', () => { if (owner) (audio.paused ? play() : audio.pause()); });
    ui.prev.addEventListener('click', () => owner && load(index - 1));
    ui.next.addEventListener('click', () => owner && load(index + 1));
    ui.close.addEventListener('click', stop);
    ui.seek.addEventListener('input', () => {
      seeking = true;
      ui.seek.style.setProperty('--p', ui.seek.value / 10 + '%');
      if (audio.duration) ui.time.textContent = `${fmt((ui.seek.value / 1000) * audio.duration)} / ${fmt(audio.duration)}`;
    });
    ui.seek.addEventListener('change', () => {
      seeking = false;
      if (audio.duration) audio.currentTime = (ui.seek.value / 1000) * audio.duration;
    });

    return { toggle, pause: () => audio.pause(), prime: () => audio.load() };
  })();

  /* ---------- 8. Overlay (vidéo / panneau) ---------- */
  const overlay = {
    root: $('#overlay'),
    dialog: $('.overlay__dialog'),
    title: $('#overlay-title'),
    body: $('.overlay__body'),
    closeBtn: $('.overlay__close'),
    open: false,
    returnFocus: null,
    timer: null,
    pauseMedia() { overlay.body.querySelectorAll('video').forEach((v) => v.pause()); },
  };

  function openOverlay({ title, variant, content, returnFocus }) {
    clearTimeout(overlay.timer);
    overlay.title.textContent = title || '';
    overlay.body.replaceChildren(content);
    overlay.dialog.className = `overlay__dialog overlay__dialog--${variant}`;
    overlay.returnFocus = returnFocus;
    overlay.root.hidden = false;
    overlay.open = true;
    dom.viewport.inert = true;
    html.classList.add('overlay-open');
    guides.dirty = true;
    requestAnimationFrame(() => requestAnimationFrame(() => overlay.root.classList.add('is-open')));
    overlay.closeBtn.focus({ preventScroll: true });
  }

  function closeOverlay() {
    if (!overlay.open) return;
    overlay.open = false;
    overlay.pauseMedia();
    overlay.root.classList.remove('is-open');
    dom.viewport.inert = false;
    html.classList.remove('overlay-open');
    guides.dirty = true;
    overlay.timer = setTimeout(() => { overlay.root.hidden = true; overlay.body.replaceChildren(); }, reduced ? 0 : 320);
    // Rendre le focus à l'objet seulement en navigation clavier (sinon contour indésirable après un clic souris)
    if (lastInput === 'keyboard') overlay.returnFocus?.focus({ preventScroll: true });
    else document.activeElement?.blur();
  }

  overlay.root.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeOverlay(); });

  function trapFocus(e) {
    const items = [...overlay.dialog.querySelectorAll('button, [href], input, iframe, video[controls], [tabindex]:not([tabindex="-1"])')];
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { last.focus(); e.preventDefault(); }
    else if (!e.shiftKey && document.activeElement === last) { first.focus(); e.preventDefault(); }
  }

  function openVideo(def, node) {
    const a = def.action;
    const wrap = make('div', 'video-wrap');
    player.pause();

    if (a.embed) {
      wrap.append(make('iframe', 'video-frame', {
        src: a.embed,
        title: a.title || def.label,
        allow: 'autoplay; fullscreen; picture-in-picture; encrypted-media',
        allowfullscreen: '',
      }));
    } else {
      const video = make('video', 'video-frame', { controls: '', playsinline: '', preload: 'metadata' });
      if (a.poster) video.poster = a.poster;
      video.addEventListener('play', () => player.pause());
      video.addEventListener('error', () => {
        const msg = make('p', 'media-msg');
        msg.textContent = `Vidéo introuvable : ${a.src}`;
        wrap.replaceChildren(msg);
      });
      video.src = a.src;
      wrap.append(video);
      video.play().catch(() => {});      // autoplay si autorisé, sinon contrôles visibles
    }
    openOverlay({ title: a.title || def.label, variant: 'video', content: wrap, returnFocus: node });
  }

  const STATUS = { abandoned: 'Abandonné', paused: 'En pause', wip: 'En cours' };

  function openPanel(def, node) {
    const key = def.action.panel;
    const data = SITE.panels?.[key] || { title: def.label, intro: `Panneau "${key}" introuvable dans config.js` };
    const root = make('div', 'panel');

    if (data.intro) {
      const p = make('p', 'panel__intro');
      p.textContent = data.intro;
      root.append(p);
    }
    if (data.html) {
      const box = make('div', 'panel__html');
      box.innerHTML = data.html;            // contenu libre, défini par toi dans config.js
      root.append(box);
    }
    if (data.cards?.length) {
      const list = make('ul', 'cards');
      data.cards.forEach((c, i) => {
        const li = make('li', 'card');
        li.style.setProperty('--i', i);
        li.style.setProperty('--r', `${(i % 2 ? 1 : -1) * (0.6 + (i % 3) * 0.5)}deg`);
        const h = make('h3', 'card__title'); h.textContent = c.title;
        const d = make('p', 'card__desc'); d.textContent = c.desc || '';
        const b = make('span', `badge badge--${c.status || 'paused'}`); b.textContent = STATUS[c.status] || c.status || '';
        li.append(h, d, b);
        list.append(li);
      });
      root.append(list);
    }
    openOverlay({ title: data.title || def.label, variant: 'panel', content: root, returnFocus: node });
  }

  /* ---------- 9. Effet papier froissé ---------- */
  function paperBurst(node) {
    const r = node.getBoundingClientRect();            // une seule lecture, au clic
    const x0 = r.left + r.width / 2, y0 = r.top + r.height * 0.25;
    for (let i = 0; i < 8; i++) {
      const p = make('span', 'paper');
      p.style.cssText =
        `--x0:${x0}px;--y0:${y0}px;--s:${14 + Math.random() * 16}px;` +
        `--dx:${(Math.random() - 0.5) * 300}px;--dy:${-(120 + Math.random() * 200)}px;` +
        `--r:${(Math.random() - 0.5) * 900}deg;animation-delay:${i * 45}ms`;
      p.addEventListener('animationend', () => p.remove(), { once: true });
      dom.fx.append(p);
    }
  }

  /* ---------- 10. Easter eggs (compteur + localStorage) ---------- */
  const eggs = (() => {
    const KEY = 'homestudio:eggs';
    const ids = (SITE.hotspots || []).filter((h) => h.egg && h.enabled !== false).map((h) => h.id);
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch { /* stockage indisponible */ }
    const found = new Set(Array.isArray(saved) ? saved.filter((id) => ids.includes(id)) : []);
    let toastTimer = null;

    function render() {
      dom.eggs.hidden = ids.length === 0;
      dom.eggCount.textContent = `${found.size}/${ids.length}`;
    }

    function toast(msg) {
      dom.toast.textContent = msg;
      dom.toast.classList.add('is-visible');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), 2600);
    }

    function discover(def) {
      if (found.has(def.id)) return;
      found.add(def.id);
      try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch { /* ignore */ }
      render();
      toast(`Easter egg trouvé ! ${found.size}/${ids.length}`);
      if (!reduced) dom.eggs.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.2)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
    }

    return { found, render, discover };
  })();

  /* ---------- 11. Intro ---------- */
  function updateHint() {
    const hint = $('#intro-hint');
    if (!hint) return;
    hint.textContent = !mqFine.matches ? 'Glisse ton doigt pour explorer'
      : reduced ? 'Clique-glisse pour explorer'
      : 'Bouge la souris pour explorer';
  }

  function unlockAudio() {
    // Son silencieux joué dans le geste utilisateur : débloque l'audio (iOS / Safari)
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        const ctx = new AC();
        const src = ctx.createBufferSource();
        src.buffer = ctx.createBuffer(1, 1, 22050);
        src.connect(ctx.destination);
        src.start(0);
        setTimeout(() => ctx.close?.(), 300);
      }
    } catch { /* ignore */ }
    player.prime();
  }

  function enter() {
    if (entered) return;
    entered = true;
    unlockAudio();
    html.classList.add('is-entered');
    guides.dirty = true;
    dom.viewport.inert = false;
    dom.intro.classList.add('is-leaving');
    setTimeout(() => dom.intro.remove(), reduced ? 0 : 750);
  }

  function setupIntro() {
    const t = SITE.intro || {};
    if (t.kicker) $('#intro-kicker').textContent = t.kicker;
    if (t.logo) {
      // Logo à la place du sur-titre dans l'intro + petit logo en haut à gauche
      const kicker = $('#intro-kicker');
      const logo = make('img', 'intro__logo', { src: t.logo, alt: t.kicker || 'Logo' });
      kicker.replaceWith(logo);
      const brand = $('#brand');
      brand.append(make('img', null, { src: t.logo, alt: t.kicker || 'Logo' }));
      brand.hidden = false;
    }
    if (t.title) $('#intro-title').textContent = t.title;
    if (t.button) $('#intro-enter').textContent = t.button;
    updateHint();
    $('#intro-enter').addEventListener('click', enter);
  }

  /* ---------- 11b. Flèches de guidage (tactile) ----------
     Au bord de l'écran, une flèche pointe vers chaque objet à découvrir hors champ.
     Positions calculées depuis la caméra : aucune lecture DOM. Un tap recentre la vue. */
  const guides = {
    list: [],
    root: null,
    dirty: true,
    add(def, node) {
      if (!this.root) {
        this.root = make('div', 'guides', { 'aria-hidden': 'true' });
        document.body.append(this.root);
      }
      const el = make('button', 'guide', { type: 'button', tabindex: '-1' });
      el.addEventListener('click', () => { panTo(def); });
      this.root.append(el);
      this.list.push({ def, node, el, on: false });
    },
    render() {
      if (!this.dirty) return;
      this.dirty = false;
      const active = entered && !mqFine.matches && !overlay.open;
      const vw = innerWidth, vh = innerHeight, m = 34;
      for (const g of this.list) {
        const d = g.def;
        const f = factor(d.layer in layers ? d.layer : 'objects');
        const x = (vw - cam.sw) / 2 + cam.x * f + ((d.x + d.w / 2) / 100) * cam.sw;
        const y = (vh - cam.sh) / 2 + cam.y * f + ((d.y + d.h / 2) / 100) * cam.sh;
        const off = x < 0 || x > vw || y < 0 || y > vh;
        const on = active && off && !g.node.classList.contains('is-visited');
        if (on !== g.on) { g.el.classList.toggle('is-on', on); g.on = on; }
        if (!on) continue;
        const ex = clamp(x, m, vw - m), ey = clamp(y, m + 40, vh - m - 40);
        g.el.style.transform = `translate(${ex.toFixed(1)}px, ${ey.toFixed(1)}px)`;
        g.el.style.setProperty('--a', Math.atan2(y - ey, x - ex) + 'rad');
      }
    },
  };

  /* ---------- 12. Boucle rAF + démarrage ---------- */
  let last = performance.now();
  function tick(now) {
    const dt = Math.min(64, now - last);
    last = now;
    renderCamera(dt);
    renderCursor(dt);
    guides.render();
    requestAnimationFrame(tick);
  }

  if (SITE.scene.grain) html.style.setProperty('--grain', SITE.scene.grain);
  buildScene();
  eggs.render();
  setupIntro();
  setupDebug();
  resize();
  requestAnimationFrame(tick);
})();
