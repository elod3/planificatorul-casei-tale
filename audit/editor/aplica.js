/* Aplică pe pagină modificările făcute de client în editor.
 *
 * Se pune în <head>, după chei.js și continut.js. Ascunderile intră printr-o
 * regulă de stil scrisă înainte ca pagina să se deseneze, deci nu clipește
 * nimic; textele se schimbă de îndată ce există elementele.
 */
(function () {
  'use strict';
  var C = window.CONTINUT;
  if (!C) return;

  var selector = window.CHEI.selector;

  var ascunse = [], k;
  for (k in C) if (C.hasOwnProperty(k) && C[k] === null) ascunse.push(selector(k));
  if (ascunse.length) {
    var st = document.createElement('style');
    st.textContent = ascunse.join(',') + '{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  }

  function texte() {
    for (var k in C) {
      if (!C.hasOwnProperty(k) || C[k] === null) continue;
      var el = window.CHEI.gaseste(k);
      if (el) el.innerHTML = C[k];
    }
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', texte);
  else texte();
})();
