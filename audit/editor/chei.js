/* Cheia unui element: cum îl recunoaștem de la o încărcare la alta.
 *
 * Se ancorează în cel mai apropiat id din sus (#pret>p:2), ca modificările
 * să supraviețuiască regenerării paginii din build_audit.py: atâta vreme cât
 * secțiunea își păstrează id-ul, cheia ține chiar dacă s-a schimbat altceva
 * în jur. Fără niciun id deasupra, cheia pornește din <body>.
 */
(function (root) {
  'use strict';

  function cheie(el) {
    var parti = [], n = el, i;
    while (n && n !== document.body) {
      if (n.id) { parti.unshift('#' + n.id); break; }
      var p = n.parentElement;
      if (!p) break;
      var frati = [];
      for (i = 0; i < p.children.length; i++)
        if (p.children[i].tagName === n.tagName) frati.push(p.children[i]);
      parti.unshift(n.tagName.toLowerCase() + (frati.length > 1 ? ':' + frati.indexOf(n) : ''));
      n = p;
    }
    return parti.join('>');
  }

  function selector(k) {
    return k.split('>').map(function (p) {
      if (p.charAt(0) === '#') return p;
      var b = p.split(':');
      return b.length === 1 ? b[0] : b[0] + ':nth-of-type(' + (parseInt(b[1], 10) + 1) + ')';
    }).join(' > ');
  }

  function gaseste(k) {
    try { return document.querySelector(selector(k)); } catch (e) { return null; }
  }

  root.CHEI = { cheie: cheie, selector: selector, gaseste: gaseste };
})(window);
