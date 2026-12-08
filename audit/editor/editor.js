/* Editorul de pagină pentru client.
 *
 * Se încarcă doar când adresa are ?editor=<jeton>, iar jetonul vine de la
 * panoul agenției și e semnat. Lasă clientul să schimbe textele, să înlocuiască
 * pozele și să ascundă blocuri, direct pe situl live.
 *
 * Nu atinge fișierul HTML: modificările se țin separat, în continut.js, și se
 * aplică la fiecare încărcare. Pagina poate fi regenerată oricând.
 */
(function () {
  'use strict';
  if (window.__editorPornit) return;
  window.__editorPornit = true;

  var S = window.EDITOR_CONFIG || {};
  var API = S.api || 'editor/api.php';
  var cheie = window.CHEI.cheie, gaseste = window.CHEI.gaseste;

  /* jetonul iese imediat din bara de adrese: rămâne doar în memorie, ca să
     nu ajungă în istoric, în bookmarkuri sau într-un link trimis mai departe */
  var JETON = (location.search.match(/[?&]editor=([^&]*)/) || [])[1] || '';
  JETON = decodeURIComponent(JETON);
  try {
    var curat = location.search.replace(/([?&])editor=[^&]*(&|$)/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + curat + location.hash);
  } catch (e) { }

  var schimbari = Object.assign({}, window.CONTINUT || {});
  if (S.demo) {
    try {
      var salvat = localStorage.getItem('ed-' + (S.pagina || location.pathname));
      if (salvat) schimbari = JSON.parse(salvat);
    } catch (e) { }
  }
  var initiale = JSON.stringify(schimbari);
  var mod = 'text';

  /* ── ce se poate atinge, pe fiecare mod ──────────────────────────── */
  var TEXT = 'h1,h2,h3,h4,h5,h6,p,li,a,button,figcaption,td,th,blockquote,summary,dt,dd,label';
  var INLINE = { B: 1, I: 1, EM: 1, STRONG: 1, SPAN: 1, A: 1, BR: 1, SMALL: 1, SUP: 1, SUB: 1, U: 1, MARK: 1, CODE: 1 };

  function eText(el) {
    if (!el.matches(TEXT)) return false;
    for (var i = 0; i < el.children.length; i++)
      if (!INLINE[el.children[i].tagName]) return false;
    return el.textContent.trim().length > 0;
  }
  function ePoza(el) { return el.tagName === 'IMG'; }
  function eBloc(el) {
    if (el === document.body || el.tagName === 'HTML') return false;
    var r = el.getBoundingClientRect();
    return r.width > 24 && r.height > 12;
  }
  function potrivit(el) {
    return mod === 'text' ? eText(el) : mod === 'poza' ? ePoza(el) : eBloc(el);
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
    'body.ed-poza [data-ed-tinta]{cursor:copy;outline-color:#4a7c8c}',
    '[contenteditable=true]{outline:2px solid #E8836B;outline-offset:3px;background:rgba(232,131,107,.08)}',
    '.ed-fantoma{outline:1px dashed rgba(192,57,43,.6);outline-offset:2px;opacity:.28;cursor:pointer}',
    '.ed-ajutor{position:fixed;left:50%;bottom:4.4rem;transform:translateX(-50%);z-index:2147483000;',
    '  background:rgba(29,27,24,.94);color:rgba(244,240,229,.8);padding:.4rem .7rem;border-radius:8px;',
    '  font:400 12px/1.4 ui-sans-serif,system-ui,sans-serif;max-width:min(92vw,32rem);text-align:center}'
  ].join('\n');
  document.head.appendChild(css);

  var bara = document.createElement('div');
  bara.className = 'ed-bara';
  bara.innerHTML =
    '<button data-mod="text" aria-pressed="true">Text</button>' +
    '<button data-mod="poza" aria-pressed="false">Poze</button>' +
    '<button data-mod="ascunde" aria-pressed="false">Ascunde</button>' +
    '<span class="ed-sep"></span>' +
    '<span class="ed-stare"></span>' +
    '<button class="ed-anul">Anulează tot</button>' +
    '<button class="ed-salv" disabled>Salvează</button>';
  document.body.appendChild(bara);

  var ajutor = document.createElement('div');
  ajutor.className = 'ed-ajutor';
  document.body.appendChild(ajutor);

  var alege = document.createElement('input');
  alege.type = 'file';
  alege.accept = 'image/jpeg,image/png,image/webp,image/avif';
  alege.style.display = 'none';
  document.body.appendChild(alege);

  var stare = bara.querySelector('.ed-stare');
  var butonSalv = bara.querySelector('.ed-salv');

  function desen() {
    var n = 0, k;
    for (k in schimbari) if (schimbari.hasOwnProperty(k)) n++;
    stare.textContent = n === 0 ? 'nicio modificare' : n === 1 ? '1 modificare' : n + ' modificări';
    butonSalv.disabled = JSON.stringify(schimbari) === initiale;
    ajutor.textContent =
      mod === 'text' ? 'Apasă pe un text ca să-l schimbi. Enter sau clic în altă parte îl închide.' :
      mod === 'poza' ? 'Apasă pe o poză și alege alta de pe calculator. JPG, PNG sau WEBP, până în 8 MB.' :
                       'Apasă pe ce vrei să dispară. Apasă din nou pe urma lui ca să revină.';
  }

  /* ── aplicarea modificărilor pe pagină ───────────────────────────── */
  function aplica() {
    document.querySelectorAll('[data-ed-ascuns]').forEach(function (e) {
      e.removeAttribute('data-ed-ascuns');
      e.classList.remove('ed-fantoma');
    });
    for (var k in schimbari) {
      if (!schimbari.hasOwnProperty(k)) continue;
      var el = gaseste(k);
      if (!el) continue;
      if (schimbari[k] === null) {
        el.setAttribute('data-ed-ascuns', '');
        el.classList.add('ed-fantoma');
      } else if (typeof schimbari[k] === 'string') {
        el.innerHTML = schimbari[k];
      } else {
        for (var a in schimbari[k])
          if (schimbari[k].hasOwnProperty(a)) el.setAttribute(a, schimbari[k][a]);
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
    if (mod === 'ascunde') { marcheaza(eBloc(el) ? el : null); return; }
    while (el && el !== document.body && !potrivit(el)) el = el.parentElement;
    marcheaza(el && el !== document.body ? el : null);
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
    if (mod === 'poza') { cerePoza(tinta); return; }
    editeaza(tinta);
  }, true);

  function editeaza(el) {
    var k = cheie(el), original = el.innerHTML;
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
      if (nou === original) delete schimbari[k]; else schimbari[k] = nou;
      desen();
    }
    function taste(e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); el.blur(); }
      if (e.key === 'Escape') { el.innerHTML = original; el.blur(); }
    }
    el.addEventListener('blur', gata);
    el.addEventListener('keydown', taste);
  }

  /* ── poze ────────────────────────────────────────────────────────── */
  var pozaTinta = null;
  function cerePoza(img) { pozaTinta = img; alege.value = ''; alege.click(); }

  alege.addEventListener('change', function () {
    var f = alege.files && alege.files[0];
    if (!f || !pozaTinta) return;
    if (f.size > 8 * 1024 * 1024) { stare.textContent = 'poza e prea mare (peste 8 MB)'; return; }

    if (S.demo) {
      var cit = new FileReader();
      cit.onload = function () {
        schimbari[cheie(pozaTinta)] = { src: cit.result, srcset: '' };
        aplica();
      };
      cit.readAsDataURL(f);
      return;
    }

    var date = new FormData();
    date.append('jeton', JETON);
    date.append('poza', f);
    stare.textContent = 'se încarcă poza…';
    fetch(API + '?ce=poza', { method: 'POST', body: date })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { stare.textContent = j.mesaj || 'poza nu s-a încărcat'; return; }
        schimbari[cheie(pozaTinta)] = { src: j.adresa, srcset: '' };
        aplica();
      })
      .catch(function () { stare.textContent = 'serverul nu răspunde'; });
  });

  /* ── bara ────────────────────────────────────────────────────────── */
  bara.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b) return;
    if (b.dataset.mod) {
      mod = b.dataset.mod;
      document.body.classList.toggle('ed-ascunde', mod === 'ascunde');
      document.body.classList.toggle('ed-poza', mod === 'poza');
      bara.querySelectorAll('[data-mod]').forEach(function (x) {
        x.setAttribute('aria-pressed', String(x.dataset.mod === mod));
      });
      marcheaza(null);
      desen();
      return;
    }
    if (b.classList.contains('ed-anul')) { schimbari = JSON.parse(initiale); location.reload(); return; }
    if (b.classList.contains('ed-salv')) salveaza();
  });

  function salveaza() {
    butonSalv.disabled = true;
    stare.textContent = 'se salvează…';

    /* previzualizarea n-are server: modificările rămân în browserul celui
       care le face, ca editorul să se poată încerca */
    if (S.demo) {
      try { localStorage.setItem('ed-' + (S.pagina || location.pathname), JSON.stringify(schimbari)); } catch (e) { }
      initiale = JSON.stringify(schimbari);
      stare.textContent = 'salvat aici, în browserul tău';
      setTimeout(desen, 2600);
      return;
    }

    fetch(API + '?ce=salveaza', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jeton: JETON, pagina: S.pagina || 'index', schimbari: schimbari })
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, mesaj: 'răspuns neînțeles' }; });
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
