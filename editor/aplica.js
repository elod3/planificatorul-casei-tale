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
  for (k in C) if (C.hasOwnProperty(k) && k.charAt(0) !== '_' && C[k] === null)
    ascunse.push(selector(k));
  var st = document.createElement('style');
  st.textContent = (ascunse.length ? ascunse.join(',') + '{display:none!important}' : '')
    /* blocurile adăugate își iau lățimea de la vecini; doar un cuvânt fără
       spații le-ar putea împinge peste margine pe telefon */
    + '.ed-txt{overflow-wrap:break-word}';
  (document.head || document.documentElement).appendChild(st);

  /* Blocurile de text adăugate de client. Fiecare are id-ul lui, deci
     modificările de mai jos îl găsesc chiar dacă pagina s-a regenerat. */
  function adaugate() {
    var lista = C.__adaugate;
    if (!Array.isArray(lista)) return;
    for (var i = 0; i < lista.length; i++) {
      var a = lista[i];
      if (!a || !a.id || document.getElementById(a.id)) continue;
      var dupa = window.CHEI.gaseste(a.dupa);
      if (!dupa) continue;
      var el = document.createElement(a.tag === 'li' ? 'li' : 'p');
      el.id = a.id;
      el.className = a.clasa || 'ed-txt';
      el.innerHTML = a.html || '';
      dupa.insertAdjacentElement('afterend', el);
    }
  }

  function texte() {
    adaugate();
    for (var k in C) {
      if (!C.hasOwnProperty(k) || k.charAt(0) === '_' || C[k] === null) continue;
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
