/* Editorul de pagină pentru Alin.
 *
 * Se încarcă doar cu ?editor în adresă. Lasă clientul să schimbe textele și
 * să ascundă blocuri, direct pe pagina live. Nu atinge fișierul HTML:
 * modificările se țin separat, în continut.js, și se aplică la fiecare
 * încărcare. Dacă pagina se regenerează din build_audit.py, modificările
 * rămân în picioare.
 */
(function () {
  'use strict';
  if (window.__editorPornit) return;
  window.__editorPornit = true;

  var S = window.EDITOR_CONFIG || {};
  var SALVARE = S.salvare || 'salveaza.php';
  var PAROLA = (location.search.match(/[?&]editor=([^&]*)/) || [])[1] || '';
  var schimbari = Object.assign({}, window.CONTINUT || {});
  if (S.demo) {
    try {
      var salvat = localStorage.getItem('ed-' + (S.pagina || location.pathname));
      if (salvat) schimbari = JSON.parse(salvat);
    } catch (e) { }
  }
  var initiale = JSON.stringify(schimbari);
  var mod = 'text';

  var cheie = window.CHEI.cheie, gaseste = window.CHEI.gaseste;

  /* ── ce se poate edita: elemente care conțin doar text și marcaje în linie ── */
  var TEXT = 'h1,h2,h3,h4,h5,h6,p,li,a,button,figcaption,td,th,blockquote,summary,dt,dd,label';
  var INLINE = { B:1, I:1, EM:1, STRONG:1, SPAN:1, A:1, BR:1, SMALL:1, SUP:1, SUB:1, U:1, MARK:1, CODE:1 };

  function eText(el) {
    if (!el.matches(TEXT)) return false;
    for (var i = 0; i < el.children.length; i++)
      if (!INLINE[el.children[i].tagName]) return false;
    return el.textContent.trim().length > 0;
  }

  /* ── ce se poate ascunde: blocuri, nu litere ─────────────────────── */
  function eBloc(el) {
    if (el.closest('.ed-bara, .ed-ajutor')) return false;
    if (el === document.body || el.tagName === 'HTML') return false;
    var r = el.getBoundingClientRect();
    return r.width > 24 && r.height > 12;
  }

  /* ── interfața ───────────────────────────────────────────────────── */
  var css = document.createElement('style');
  css.textContent = [
    '.ed-bara{position:fixed;left:50%;bottom:1.1rem;transform:translateX(-50%);z-index:2147483000;',
    '  display:flex;align-items:center;gap:.5rem;padding:.45rem .5rem;border-radius:11px;',
    '  background:#1d1b18;color:#F4F0E5;box-shadow:0 10px 34px rgba(0,0,0,.34);',
    '  font:500 13px/1 ui-sans-serif,system-ui,sans-serif}',
    '.ed-bara button{font:inherit;cursor:pointer;border:0;border-radius:8px;padding:.5rem .8rem;',
    '  background:transparent;color:rgba(244,240,229,.62)}',
    '.ed-bara button:hover{color:#F4F0E5;background:rgba(244,240,229,.09)}',
    '.ed-bara button[aria-pressed=true]{background:rgba(244,240,229,.14);color:#F4F0E5}',
    '.ed-bara .ed-sep{width:1px;height:20px;background:rgba(244,240,229,.18)}',
    '.ed-bara .ed-salv{background:#E8836B;color:#1d1b18;font-weight:600}',
    '.ed-bara .ed-salv:hover{background:#f0957f;color:#1d1b18}',
    '.ed-bara .ed-salv[disabled]{opacity:.4;cursor:default;background:#E8836B}',
    '.ed-bara .ed-stare{padding:0 .5rem;font-size:12px;color:rgba(244,240,229,.55);white-space:nowrap}',
    '[data-ed-tinta]{outline:2px solid #E8836B;outline-offset:3px;cursor:text}',
    'body.ed-ascunde [data-ed-tinta]{cursor:pointer;outline-color:#c0392b}',
    '[contenteditable=true]{outline:2px solid #E8836B;outline-offset:3px;background:rgba(232,131,107,.08)}',
    '.ed-fantoma{outline:1px dashed rgba(192,57,43,.6);outline-offset:2px;opacity:.28;',
    '  position:relative;cursor:pointer}',
    '.ed-ajutor{position:fixed;left:50%;bottom:4.4rem;transform:translateX(-50%);z-index:2147483000;',
    '  background:rgba(29,27,24,.94);color:rgba(244,240,229,.8);padding:.4rem .7rem;border-radius:8px;',
    '  font:400 12px/1.4 ui-sans-serif,system-ui,sans-serif;max-width:min(92vw,30rem);text-align:center}'
  ].join('\n');
  document.head.appendChild(css);

  var bara = document.createElement('div');
  bara.className = 'ed-bara';
  bara.innerHTML =
    '<button data-mod="text" aria-pressed="true">Text</button>' +
    '<button data-mod="ascunde" aria-pressed="false">Ascunde</button>' +
    '<span class="ed-sep"></span>' +
    '<span class="ed-stare"></span>' +
    '<button class="ed-anul">Anulează tot</button>' +
    '<button class="ed-salv" disabled>Salvează</button>';
  document.body.appendChild(bara);

  var ajutor = document.createElement('div');
  ajutor.className = 'ed-ajutor';
  document.body.appendChild(ajutor);

  var stare = bara.querySelector('.ed-stare');
  var butonSalv = bara.querySelector('.ed-salv');

  function numar() {
    var n = 0; for (var k in schimbari) if (schimbari.hasOwnProperty(k)) n++;
    return n;
  }
  function desen() {
    var n = numar(), murdar = JSON.stringify(schimbari) !== initiale;
    stare.textContent = n === 0 ? 'nicio modificare' : n === 1 ? '1 modificare' : n + ' modificări';
    butonSalv.disabled = !murdar;
    ajutor.textContent = mod === 'text'
      ? 'Apasă pe un text ca să-l schimbi. Enter sau clic în altă parte îl închide.'
      : 'Apasă pe ce vrei să dispară de pe pagină. Apasă din nou pe urma lui ca să revină.';
  }

  /* ── aplicarea modificărilor pe pagină ───────────────────────────── */
  function aplica() {
    var el, k;
    document.querySelectorAll('[data-ed-ascuns]').forEach(function (e) {
      e.removeAttribute('data-ed-ascuns');
      e.classList.remove('ed-fantoma');
      e.style.display = e.dataset.edDisplay || '';
      delete e.dataset.edDisplay;
    });
    for (k in schimbari) {
      if (!schimbari.hasOwnProperty(k)) continue;
      el = gaseste(k);
      if (!el) continue;
      if (schimbari[k] === null) {
        el.setAttribute('data-ed-ascuns', '');
        el.classList.add('ed-fantoma');
      } else {
        el.innerHTML = schimbari[k];
      }
    }
    desen();
  }


  /* ── evidențierea la trecerea cu mausul ──────────────────────────── */
  var tinta = null;
  function marcheaza(el) {
    if (tinta === el) return;
    if (tinta) tinta.removeAttribute('data-ed-tinta');
    tinta = el;
    if (tinta) tinta.setAttribute('data-ed-tinta', '');
  }

  document.addEventListener('mousemove', function (ev) {
    if (document.querySelector('[contenteditable=true]')) return;
    var el = ev.target;
    if (el.closest('.ed-bara, .ed-ajutor')) { marcheaza(null); return; }
    if (mod === 'text') {
      while (el && el !== document.body && !eText(el)) el = el.parentElement;
      marcheaza(el && el !== document.body ? el : null);
    } else {
      marcheaza(eBloc(el) ? el : null);
    }
  }, true);

  /* ── clic ────────────────────────────────────────────────────────── */
  document.addEventListener('click', function (ev) {
    if (ev.target.closest('.ed-bara')) return;
    var fantoma = ev.target.closest('.ed-fantoma');
    if (fantoma) {
      ev.preventDefault(); ev.stopPropagation();
      delete schimbari[cheie(fantoma)];
      aplica();
      return;
    }
    if (!tinta) return;
    ev.preventDefault(); ev.stopPropagation();

    if (mod === 'ascunde') {
      schimbari[cheie(tinta)] = null;
      marcheaza(null);
      aplica();
      return;
    }

    var el = tinta, k = cheie(el), original = el.innerHTML;
    marcheaza(null);
    el.contentEditable = 'true';
    el.focus();
    var sel = window.getSelection(), rng = document.createRange();
    rng.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(rng);

    function gata() {
      el.contentEditable = 'false';
      el.removeEventListener('blur', gata);
      el.removeEventListener('keydown', taste);
      var nou = el.innerHTML.trim();
      if (nou === '') { el.innerHTML = original; desen(); return; }
      if (nou === original) { delete schimbari[k]; } else { schimbari[k] = nou; }
      desen();
    }
    function taste(e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') { el.innerHTML = original; el.blur(); }
    }
    el.addEventListener('blur', gata);
    el.addEventListener('keydown', taste);
  }, true);

  /* ── bara ────────────────────────────────────────────────────────── */
  bara.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.mod) {
      mod = b.dataset.mod;
      document.body.classList.toggle('ed-ascunde', mod === 'ascunde');
      bara.querySelectorAll('[data-mod]').forEach(function (x) {
        x.setAttribute('aria-pressed', String(x.dataset.mod === mod));
      });
      marcheaza(null);
      desen();
      return;
    }
    if (b.classList.contains('ed-anul')) {
      schimbari = JSON.parse(initiale);
      location.reload();
      return;
    }
    if (b.classList.contains('ed-salv')) salveaza();
  });

  function salveaza() {
    butonSalv.disabled = true;
    stare.textContent = 'se salvează…';

    /* previzualizarea de pe GitHub Pages n-are server: modificările rămân
       doar în browserul celui care le face, ca să poată încerca editorul */
    if (S.demo) {
      try { localStorage.setItem('ed-' + (S.pagina || location.pathname), JSON.stringify(schimbari)); } catch (e) { }
      initiale = JSON.stringify(schimbari);
      stare.textContent = 'salvat aici, în browserul tău';
      setTimeout(desen, 2600);
      return;
    }

    fetch(SALVARE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        parola: decodeURIComponent(PAROLA),
        pagina: S.pagina || location.pathname,
        schimbari: schimbari
      })
    }).then(function (r) {
      return r.json().catch(function () { return { ok: r.ok }; });
    }).then(function (j) {
      if (!j.ok) { stare.textContent = j.mesaj || 'nu s-a salvat'; butonSalv.disabled = false; return; }
      initiale = JSON.stringify(schimbari);
      stare.textContent = 'salvat';
      setTimeout(desen, 1600);
    }).catch(function () {
      stare.textContent = 'serverul nu răspunde';
      butonSalv.disabled = false;
    });
  }

  window.addEventListener('beforeunload', function (e) {
    if (JSON.stringify(schimbari) !== initiale) { e.preventDefault(); e.returnValue = ''; }
  });

  aplica();
})();
