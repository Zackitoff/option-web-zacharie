/* ==========================================================================
   MODE HORS-LIGNE (service worker de l'appli / PWA)
   Le navigateur fait passer chaque chargement du jeu par ce fichier :
   - la page (index.html) vient d'Internet si possible, sinon de la copie
     gardée sur l'appareil (jeu jouable sans connexion) ;
   - les autres fichiers ont un numéro de version (?v=…, voir tools/version.py) :
     une fois gardés, ils sont repris de l'appareil, sans retéléchargement.
   - À chaque ouverture en ligne, la liste des fichiers est lue dans
     index.html : les nouveaux sont téléchargés, les anciens effacés.
     Rien à modifier ici quand le jeu change.
   - Sur localhost (développement) : toujours Internet d'abord.
   ========================================================================== */
const CACHE = 'foret-enchantee';
const SCOPE = self.registration.scope;  // …/Jeu/
const INDEX = SCOPE + 'index.html';
const DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

/* Adresses de tous les fichiers du jeu, lues dans index.html (et le CSS). */
async function wantedUrls(html) {
  const urls = new Set([INDEX]);
  for (const m of html.matchAll(/(?:src|href)="([^"]+\?v=[0-9a-f]+)"/g)) urls.add(new URL(m[1], SCOPE).href);
  const fv = html.match(/window\.FILE_VERSIONS = (\{.*?\});/s);
  if (fv) {
    for (const [path, v] of Object.entries(JSON.parse(fv[1]))) urls.add(new URL(`${path}?v=${v}`, SCOPE).href);
  }
  // Images des cadres, citées dans le CSS.
  for (const url of [...urls].filter((u) => u.includes('.css?'))) {
    try {
      const css = await (await fetch(url)).text();
      for (const m of css.matchAll(/url\(([^)"']+\?v=[0-9a-f]+)\)/g)) urls.add(new URL(m[1], url).href);
    } catch (e) { /* hors-ligne : tant pis */ }
  }
  return urls;
}

/* Garde une copie de chaque fichier voulu et efface ceux qui ne servent plus. */
async function sync(html) {
  const cache = await caches.open(CACHE);
  const wanted = await wantedUrls(html);
  const have = new Set((await cache.keys()).map((r) => r.url));
  for (const url of have) if (!wanted.has(url)) await cache.delete(url);
  await Promise.all([...wanted].filter((u) => !have.has(u) && u !== INDEX).map(async (url) => {
    try {
      const res = await fetch(url);
      if (res.ok) await cache.put(url, res);
    } catch (e) { /* on réessaiera à la prochaine ouverture */ }
  }));
}

/* La page, gardée sans trace de redirection (Safari les refuse). */
async function storeIndex(html) {
  const cache = await caches.open(CACHE);
  await cache.put(INDEX, new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
}

/* iPhone : la musique est demandée par morceaux (« Range ») ; on découpe la copie. */
async function partial(res, range) {
  const blob = await res.blob();
  const m = /bytes=(\d+)-(\d*)/.exec(range);
  const start = m ? +m[1] : 0;
  const end = m && m[2] ? Math.min(+m[2], blob.size - 1) : blob.size - 1;
  return new Response(blob.slice(start, end + 1), {
    status: 206,
    headers: {
      'Content-Type': res.headers.get('Content-Type') || 'audio/mpeg',
      'Content-Range': `bytes ${start}-${end}/${blob.size}`,
      'Content-Length': String(end - start + 1),
      'Accept-Ranges': 'bytes',
    },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const html = await (await fetch(INDEX, { cache: 'no-store' })).text();
    await storeIndex(html);
    await sync(html);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !req.url.startsWith(SCOPE)) return;

  // La page : Internet d'abord (dernière version), sinon la copie.
  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-store' });
        if (res.ok) {
          const html = await res.clone().text();
          event.waitUntil(storeIndex(html).then(() => sync(html)));
        }
        return res;
      } catch (e) {
        return (await caches.match(INDEX)) || Response.error();
      }
    })());
    return;
  }

  event.respondWith((async () => {
    const range = req.headers.get('range');
    const cached = await caches.match(req.url);
    if (cached && !DEV) return range ? partial(cached, range) : cached;
    try {
      return await fetch(req);
    } catch (e) {
      if (cached) return range ? partial(cached, range) : cached;
      throw e;
    }
  })());
});
