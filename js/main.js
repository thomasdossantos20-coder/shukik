/* SHUKIK : démarrage */
(function (S) {
  'use strict';
  function boot() {
    const first = function () { S.Audio && S.Audio.unlock(); removeEventListener('pointerdown', first); removeEventListener('keydown', first); };
    addEventListener('pointerdown', first); addEventListener('keydown', first);
    const splash = document.getElementById('splash');
    const ready = S.Scene ? Promise.resolve(S.Scene.init(document.getElementById('stage'))).catch(function (e) { console.warn('Scène indisponible', e); }) : Promise.resolve();
    // on n'attend jamais la 3D plus de 4 s : les menus restent utilisables
    Promise.race([ready, new Promise(function (r) { setTimeout(r, 4000); })]).then(function () {
      S.Scene && S.Scene.setMode('menu');
      S.Audio && S.Audio.ambience('menu');
      S.Menus && S.Menus.show('accueil');
      if (splash) { splash.classList.add('fin'); setTimeout(function () { splash.remove(); }, 500); }
    });
  }
  if (document.readyState === 'loading') addEventListener('DOMContentLoaded', boot); else boot();
})(window.SHUKIK);
