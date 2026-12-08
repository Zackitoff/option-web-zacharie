/* Point d'entrée : charge les données (JSON), puis les images, puis démarre le jeu. */
window.addEventListener('load', async () => {
  try {
    await G.data.load();
  } catch (err) {
    G.data.explain(err);
    return;
  }
  await G.assets.load(G.ASSETS);
  G.sfx.init(); // avant la musique : elle passe par son contexte audio
  G.audio.init();
  await G.pixelText.ready();
  G.game = new G.Game(document.getElementById('game'));
  G.game.start();
  G.ribbons.init(); // rubans rouges : texte sur une seule ligne
});

/* Appli (PWA) : mode hors-ligne, voir sw.js. Pas en ouvrant le fichier directement. */
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* pas grave : le jeu marche quand même */ });
}
