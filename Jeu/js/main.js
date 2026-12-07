/* Point d'entrée : charge les données (JSON), puis les images, puis démarre le jeu. */
window.addEventListener('load', async () => {
  try {
    await G.data.load();
  } catch (err) {
    G.data.explain(err);
    return;
  }
  await G.assets.load(G.ASSETS);
  G.audio.init();
  G.sfx.init();
  await G.pixelText.ready();
  G.game = new G.Game(document.getElementById('game'));
  G.game.start();
});
