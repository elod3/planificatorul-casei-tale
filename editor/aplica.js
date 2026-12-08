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
      if (!el) continue;
      if (typeof C[k] === 'string') { el.innerHTML = C[k]; continue; }
      var v = C[k];
      if (typeof v.html === 'string') el.innerHTML = v.html;
      if (typeof v.stil === 'string') el.style.cssText = v.stil;
      if (typeof v.src === 'string') el.setAttribute('src', v.src);
      if (typeof v.srcset === 'string') el.setAttribute('srcset', v.srcset);
      if (typeof v.alt === 'string') el.setAttribute('alt', v.alt);
    }
  }
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', texte);
  else texte();
})();
