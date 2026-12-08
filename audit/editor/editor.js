/* Editorul de pagină, pentru clienți.
 *
 * Arată ca un panou de proprietăți de editor grafic: unealta sus, apoi
 * tipografia, culoarea și lista secțiunilor. Se încarcă doar când adresa are
 * ?editor=<jeton>, iar jetonul vine semnat de la panoul agenției.
 *
 * Nu atinge fișierul HTML: ce schimbă clientul se ține separat, în
 * continut.js, și se aplică la fiecare încărcare. Pagina poate fi regenerată.
 *
 * Tot ce se poate schimba e ales ca să NU strice aranjarea pe telefon:
 * mărimile și spațierile sunt în `em` și cresc odată cu restul, culorile vin
 * din variabilele sitului, greutățile sunt cele pe care fontul le are deja
 * încărcate. Nimic nu are lățimi, poziții sau margini în pixeli.
 */
(function () {
  'use strict';
  if (window.__editorPornit) return;
  window.__editorPornit = true;

  var S = window.EDITOR_CONFIG || {};
  var API = S.api || 'editor/api.php';
  var cheie = window.CHEI.cheie, gaseste = window.CHEI.gaseste;

  /* jetonul iese imediat din bara de adrese: rămâne doar în memorie, ca să nu
     ajungă în istoric, în bookmarkuri sau într-un link trimis mai departe */
  var JETON = decodeURIComponent((location.search.match(/[?&]editor=([^&]*)/) || [])[1] || '');
  try {
    var fara = location.search.replace(/([?&])editor=[^&]*(&|$)/, '$1').replace(/[?&]$/, '');
    history.replaceState(null, '', location.pathname + fara + location.hash);
  } catch (e) { }

  var schimbari = Object.assign({}, window.CONTINUT || {});
  if (S.demo) {
    try {
      var vechi = localStorage.getItem('ed-' + (S.pagina || location.pathname));
      if (vechi) schimbari = JSON.parse(vechi);
    } catch (e) { }
  }
  var initiale = JSON.stringify(schimbari);
  var mod = 'text';
  var inEditare = null, cheieCurenta = '', htmlLaStart = '';

  try { document.execCommand('styleWithCSS', false, false); } catch (e) { }

  /* ── ce se poate atinge ──────────────────────────────────────────── */
  var TEXT = 'h1,h2,h3,h4,h5,h6,p,li,a,button,figcaption,td,th,blockquote,summary,dt,dd,label';
  var INLINE = { B: 1, I: 1, EM: 1, STRONG: 1, SPAN: 1, A: 1, BR: 1, SMALL: 1, SUP: 1, SUB: 1, U: 1, MARK: 1, CODE: 1 };

  function eText(el) {
    if (!el.matches(TEXT)) return false;
    for (var i = 0; i < el.children.length; i++)
      if (!INLINE[el.children[i].tagName]) return false;
    return el.textContent.trim().length > 0;
  }
  function eBloc(el) {
    if (el === document.body || el.tagName === 'HTML') return false;
    var r = el.getBoundingClientRect();
    return r.width > 24 && r.height > 12;
  }
  function potrivit(el) {
    return mod === 'text' ? eText(el) : mod === 'poza' ? el.tagName === 'IMG' : eBloc(el);
  }

  /* ── modificările: null = ascuns, altfel {html, stil, src, srcset, alt} ── */
  /* `__adaugate` nu e un element, e lista blocurilor noi: buclele o sar */
  function eCheie(k) { return k.charAt(0) !== '_'; }
  function adaugate() {
    if (!Array.isArray(schimbari.__adaugate)) schimbari.__adaugate = [];
    return schimbari.__adaugate;
  }

  function val(k) {
    var v = schimbari[k];
    if (v === null) return null;
    if (typeof v === 'string') return { html: v };        // format vechi
    return v ? Object.assign({}, v) : {};
  }
  function pune(k, v) {
    var gol = true;
    for (var a in v) if (v.hasOwnProperty(a) && v[a] !== '' && v[a] != null) gol = false;
    if (gol) delete schimbari[k]; else schimbari[k] = v;
  }

  /* ── valorile permise ────────────────────────────────────────────── */
  /* Scările merg de la mic la mare, cu „normal" (valoarea sitului, adică șirul
     gol) la locul ei firească în mijloc: altfel butonul + ar micșora. */
  var MARIMI  = ['0.8em', '0.88em', '0.94em', '', '1.08em', '1.2em', '1.35em', '1.55em'];
  var GROSIMI = [['400', 'subțire'], ['', 'normal'], ['500', 'mediu'],
                 ['600', 'semi'], ['700', 'gros'], ['800', 'foarte gros']];
  var RANDURI = ['1.1', '1.25', '', '1.55', '1.75', '2'];
  var SPATII  = ['-0.02em', '-0.01em', '', '0.03em', '0.06em', '0.12em'];

  /* Paleta e a sitului, nu a mea: întâi variabilele lui CSS, iar dacă n-are
     destule, culorile pe care le folosește deja în text. Așa clientul nu are
     de unde să aleagă un verde fosforescent. */
  function culori() {
    var cs = getComputedStyle(document.documentElement);
    var vrute = S.culori || ['--ink', '--ink-2', '--ink-3', '--text', '--text-2', '--fg',
      '--brand', '--brand-deep', '--accent', '--accent-2', '--primary',
      '--amber-l', '--green-l', '--blue-l', '--red'];
    var out = [], i, c;
    for (i = 0; i < vrute.length; i++) {
      c = cs.getPropertyValue(vrute[i]).trim();
      if (c && c.charAt(0) !== 'v' && out.indexOf(c) === -1) out.push(c);
    }
    if (out.length < 4) {
      var probe = document.querySelectorAll('body,h1,h2,h3,p,a,strong,em,small,li');
      for (i = 0; i < probe.length && out.length < 8; i++) {
        c = getComputedStyle(probe[i]).color;
        if (c && c.indexOf('rgba(0, 0, 0, 0)') === -1 && out.indexOf(c) === -1) out.push(c);
      }
    }
    return out.slice(0, 8);
  }

  /* ══════════════════ interfața ══════════════════ */
  var css = document.createElement('style');
  css.textContent = [
    ':root{--edg:#0d99ff}',
    '.ed-p,.ed-p *{box-sizing:border-box}',
    '.ed-p{position:fixed;top:0;right:0;bottom:0;width:248px;z-index:2147483000;',
    '  background:#2c2c2c;color:#e6e6e6;border-left:1px solid #000;overflow:auto;',
    '  font:400 11px/1.45 ui-sans-serif,-apple-system,"Segoe UI",Roboto,sans-serif;',
    '  -webkit-font-smoothing:antialiased;transition:transform .16s ease}',
    'body.ed-strans .ed-p{transform:translateX(248px)}',

    '.ed-cap{display:flex;align-items:center;gap:8px;height:40px;padding:0 10px;',
    '  border-bottom:1px solid #1c1c1c;position:sticky;top:0;background:#2c2c2c;z-index:2}',
    '.ed-nume{font-weight:600;font-size:12px;letter-spacing:.01em}',
    '.ed-nr{margin-left:auto;color:#8a8a8a;font-size:10px;white-space:nowrap}',

    '.ed-g{border-bottom:1px solid #1c1c1c;padding:9px 10px 11px}',
    '.ed-t{font-size:10px;font-weight:600;letter-spacing:.07em;text-transform:uppercase;',
    '  color:#8a8a8a;margin:0 0 8px}',
    '.ed-r{display:flex;align-items:center;gap:4px;margin-bottom:6px}',
    '.ed-r:last-child{margin-bottom:0}',
    '.ed-l{width:52px;flex:0 0 52px;color:#9a9a9a}',

    '.ed-p button{font:inherit;cursor:pointer;border:1px solid transparent;border-radius:4px;',
    '  background:#383838;color:#e6e6e6;height:26px;padding:0 8px;line-height:1}',
    '.ed-p button:hover{background:#454545}',
    '.ed-p button[aria-pressed=true]{background:var(--edg);border-color:var(--edg);color:#fff}',
    '.ed-p button:disabled{opacity:.35;cursor:default}',

    '.ed-seg{display:flex;background:#1f1f1f;border-radius:5px;padding:2px;gap:2px;flex:1}',
    '.ed-seg button{flex:1;height:22px;background:transparent;border-radius:3px;padding:0 4px}',
    '.ed-seg button:hover{background:#383838}',
    '.ed-seg button[aria-pressed=true]{background:#4a4a4a;border-color:transparent;color:#fff}',

    '.ed-pas{display:flex;align-items:center;background:#1f1f1f;border-radius:5px;flex:1;height:26px}',
    '.ed-pas button{background:transparent;width:24px;padding:0;color:#b4b4b4;height:24px}',
    '.ed-pas span{flex:1;text-align:center;font-variant-numeric:tabular-nums;color:#d8d8d8}',

    '.ed-ic{width:28px;padding:0;flex:0 0 28px}',
    '.ed-p svg{width:12px;height:12px;display:block;margin:0 auto;fill:none;',
    '  stroke:currentColor;stroke-width:1.5;stroke-linecap:round}',
    '.ed-b{font-weight:800}.ed-i{font-style:italic;font-family:Georgia,serif}',
    '.ed-u{text-decoration:underline;text-underline-offset:2px}',

    '.ed-lat{width:100%;text-align:center}',
    /* Blocul nou își ia lățimea din clasele vecinului, deci se îngustează
       odată cu el pe telefon. Aici se rezolvă doar singurul lucru care l-ar
       putea împinge peste margine: un cuvânt fără spații, un link lipit. */
    '.ed-txt{overflow-wrap:break-word}',
    '.ed-cul{display:flex;flex-wrap:wrap;gap:5px}',
    '.ed-cul button{width:20px;height:20px;padding:0;border-radius:4px;',
    '  box-shadow:inset 0 0 0 1px rgba(255,255,255,.22)}',
    '.ed-cul button:hover{outline:2px solid var(--edg);outline-offset:1px}',
    '.ed-cul .ed-fara{background:#383838;font-size:13px;line-height:18px;color:#9a9a9a}',

    '.ed-tinta{font:400 10px/1.5 ui-monospace,SFMono-Regular,Menlo,monospace;color:#8a8a8a;',
    '  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}',

    '.ed-lista{list-style:none;margin:0;padding:0;max-height:210px;overflow:auto}',
    '.ed-lista li{display:flex;align-items:center;gap:6px;height:24px;padding:0 2px;border-radius:4px}',
    '.ed-lista li:hover{background:#383838}',
    '.ed-lista .ed-et{flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}',
    '.ed-lista button{width:22px;height:20px;padding:0;background:transparent;color:#7a7a7a}',
    '.ed-lista li.ed-off .ed-et{color:#6a6a6a;text-decoration:line-through}',
    '.ed-lista li.ed-off button{color:var(--edg)}',

    '.ed-jos{display:flex;align-items:center;gap:6px;padding:10px}',
    '.ed-salv{background:var(--edg)!important;color:#fff!important;font-weight:600;flex:1}',
    '.ed-salv:hover{background:#2aa5ff!important}',
    '.ed-salv:disabled{background:#3a4a57!important;color:#8fa6b8!important}',
    '.ed-stare{display:block;padding:0 10px 10px;color:#8a8a8a;min-height:14px}',

    '.ed-link{display:none;gap:4px;margin-top:6px}',
    'body.ed-cer-link .ed-link{display:flex}',
    '.ed-link input{flex:1;min-width:0;font:inherit;height:26px;padding:0 7px;border:1px solid #1f1f1f;',
    '  border-radius:4px;background:#1f1f1f;color:#e6e6e6}',
    '.ed-link input:focus{outline:none;border-color:var(--edg)}',

    '.ed-maner{position:fixed;top:8px;right:248px;z-index:2147483001;width:26px;height:26px;',
    '  border:0;border-radius:4px 0 0 4px;background:#2c2c2c;color:#b4b4b4;cursor:pointer;',
    '  font:400 13px/1 ui-sans-serif,system-ui,sans-serif;transition:right .16s ease}',
    'body.ed-strans .ed-maner{right:0;border-radius:4px}',

    /* conturul de selecție, desenat peste pagină: nu mișcă nimic în ea */
    '.ed-contur{position:fixed;z-index:2147482999;pointer-events:none;display:none;',
    '  border:1px solid var(--edg)}',
    '.ed-contur i{position:absolute;width:5px;height:5px;background:#fff;',
    '  border:1px solid var(--edg);border-radius:1px}',
    '.ed-contur i:nth-child(1){left:-3px;top:-3px}.ed-contur i:nth-child(2){right:-3px;top:-3px}',
    '.ed-contur i:nth-child(3){left:-3px;bottom:-3px}.ed-contur i:nth-child(4){right:-3px;bottom:-3px}',
    'body.ed-ascunde .ed-contur{border-color:#e5484d}',
    'body.ed-ascunde .ed-contur i{border-color:#e5484d}',
    'body.ed-poza .ed-contur{border-style:dashed}',

    '[contenteditable=true]{outline:1px solid var(--edg);outline-offset:2px;',
    '  background:rgba(13,153,255,.07)}',
    '.ed-fantoma{outline:1px dashed rgba(229,72,77,.65);outline-offset:2px;opacity:.3;cursor:pointer}',

    '@media (max-width:760px){.ed-p{width:100%;top:auto;height:58vh}',
    '  body.ed-strans .ed-p{transform:translateY(58vh)}',
    '  .ed-maner{right:4px;top:auto;bottom:calc(58vh + 4px);border-radius:4px}',
    '  body.ed-strans .ed-maner{bottom:4px}}'
  ].join('\n');
  document.head.appendChild(css);

  function svg(d) {
    return '<svg viewBox="0 0 12 12" aria-hidden="true">' + d + '</svg>';
  }
  var IC_ST = svg('<path d="M1 2h10M1 5h6M1 8h9M1 11h5"/>');
  var IC_CE = svg('<path d="M1 2h10M3 5h6M2 8h8M4 11h4"/>');
  var IC_DR = svg('<path d="M1 2h10M5 5h6M2 8h9M6 11h5"/>');

  var pastile = culori().map(function (c) {
    return '<button data-culoare="' + c + '" style="background:' + c + '" title="' + c + '"></button>';
  }).join('') + '<button class="ed-fara" data-culoare="" title="Fără culoare">&times;</button>';

  var p = document.createElement('aside');
  p.className = 'ed-p';
  p.innerHTML =
    '<div class="ed-cap"><span class="ed-nume">Editor</span><span class="ed-nr"></span></div>' +

    '<div class="ed-g"><p class="ed-t">Unealtă</p>' +
      '<div class="ed-r"><span class="ed-seg" data-grup="mod">' +
        '<button data-mod="text" aria-pressed="true">Text</button>' +
        '<button data-mod="poza" aria-pressed="false">Poze</button>' +
        '<button data-mod="ascunde" aria-pressed="false">Ascunde</button>' +
      '</span></div>' +
      '<p class="ed-tinta">nimic selectat</p>' +
    '</div>' +

    '<div class="ed-g" data-cand="text"><p class="ed-t">Tipografie</p>' +
      '<div class="ed-r">' +
        '<button class="ed-ic ed-b" data-cmd="bold" title="Aldin">B</button>' +
        '<button class="ed-ic ed-i" data-cmd="italic" title="Cursiv">I</button>' +
        '<button class="ed-ic ed-u" data-cmd="underline" title="Subliniat">U</button>' +
        '<button data-cmd="link" title="Pune un link">Link</button>' +
      '</div>' +
      '<div class="ed-r"><button data-el="adauga" class="ed-lat">+ Text nou dedesubt</button></div>' +
      '<div class="ed-r"><button data-el="curata" class="ed-lat">Înapoi la cum era</button></div>' +
      '<div class="ed-link">' +
        '<input type="url" placeholder="https://… sau #sectiune">' +
        '<button data-cmd="link-pune">OK</button>' +
        '<button data-cmd="link-scoate" title="Scoate linkul">&times;</button>' +
      '</div>' +
      '<div class="ed-r"><span class="ed-l">Mărime</span>' + pas('marime') + '</div>' +
      '<div class="ed-r"><span class="ed-l">Grosime</span>' + pas('grosime') + '</div>' +
      '<div class="ed-r"><span class="ed-l">Rânduri</span>' + pas('randuri') + '</div>' +
      '<div class="ed-r"><span class="ed-l">Spațiere</span>' + pas('spatii') + '</div>' +
      '<div class="ed-r"><span class="ed-l">Aliniere</span><span class="ed-seg" data-grup="aliniere">' +
        '<button data-aliniere="" title="Stânga">' + IC_ST + '</button>' +
        '<button data-aliniere="center" title="Centru">' + IC_CE + '</button>' +
        '<button data-aliniere="right" title="Dreapta">' + IC_DR + '</button>' +
      '</span></div>' +
      '<div class="ed-r"><span class="ed-l">Majuscule</span><span class="ed-seg" data-grup="caps">' +
        '<button data-caps="" aria-pressed="true" title="Cum e scris">Aa</button>' +
        '<button data-caps="uppercase" title="Tot majuscule">AA</button>' +
        '<button data-caps="lowercase" title="Tot litere mici">aa</button>' +
      '</span></div>' +
    '</div>' +

    '<div class="ed-g" data-cand="text"><p class="ed-t">Culoare</p>' +
      '<div class="ed-cul">' + pastile + '</div>' +
    '</div>' +

    '<div class="ed-g"><p class="ed-t">Secțiuni</p><ul class="ed-lista"></ul></div>' +

    '<div class="ed-jos">' +
      '<button class="ed-anul">Anulează tot</button>' +
      '<button class="ed-salv" disabled>Salvează</button>' +
    '</div>' +
    '<span class="ed-stare"></span>';
  document.body.appendChild(p);

  function pas(nume) {
    return '<span class="ed-pas" data-pas="' + nume + '">' +
      '<button data-sens="-1">&minus;</button><span>—</span><button data-sens="1">+</button></span>';
  }

  var maner = document.createElement('button');
  maner.className = 'ed-maner';
  maner.title = 'Ascunde panoul';
  maner.textContent = '›';
  document.body.appendChild(maner);
  maner.addEventListener('click', function () {
    document.body.classList.toggle('ed-strans');
    maner.textContent = document.body.classList.contains('ed-strans') ? '‹' : '›';
  });

  var contur = document.createElement('div');
  contur.className = 'ed-contur';
  contur.innerHTML = '<i></i><i></i><i></i><i></i>';
  document.body.appendChild(contur);

  var alege = document.createElement('input');
  alege.type = 'file';
  alege.accept = 'image/jpeg,image/png,image/webp,image/avif';
  alege.style.display = 'none';
  document.body.appendChild(alege);

  var elNr = p.querySelector('.ed-nr');
  var elStare = p.querySelector('.ed-stare');
  var elTinta = p.querySelector('.ed-tinta');
  var elSalv = p.querySelector('.ed-salv');
  var campLink = p.querySelector('.ed-link input');
  var lista = p.querySelector('.ed-lista');

  /* ── conturul care urmărește elementul ───────────────────────────── */
  /* ── blocurile de text adăugate de client ────────────────────────── */
  /* Se inserează ca frate al unui text care există deja, în același
     container: își iau lățimea, fontul și pragurile de la vecini, deci sunt
     responsive fără să știe nimic despre pagină. Fiecare are id propriu, ca
     să rămână găsibil și după ce pagina se regenerează. */
  /* Blocul nou primește clasele vecinului, ca să arate exact ca el: aceeași
     lățime maximă, același font, aceleași praguri. Clasa de animație iese,
     altfel ar rămâne invizibil: observatorul care o pornește a trecut demult. */
  function claseleVecinului(langa) {
    var din = (langa.className || '').split(/\s+/);
    var out = [];
    for (var i = 0; i < din.length; i++) {
      var c = din[i];
      if (!c || c === 'rv' || c === 'in' || c.indexOf('ed-') === 0) continue;
      out.push(c);
    }
    out.push('ed-txt');
    return out.join(' ');
  }

  function insereazaNoile() {
    var lista = adaugate();
    for (var i = 0; i < lista.length; i++) {
      var a = lista[i];
      if (!a || !a.id || document.getElementById(a.id)) continue;
      var dupa = gaseste(a.dupa);
      if (!dupa) continue;
      var el = document.createElement(a.tag === 'li' ? 'li' : 'p');
      el.id = a.id;
      el.className = a.clasa || 'ed-txt';
      el.innerHTML = a.html || '';
      dupa.insertAdjacentElement('afterend', el);
    }
  }

  function eNou(el) {
    if (!el || !el.id) return null;
    var lista = adaugate();
    for (var i = 0; i < lista.length; i++) if (lista[i].id === el.id) return lista[i];
    return null;
  }

  function adaugaText() {
    var langa = inEditare || (tinta && eText(tinta) ? tinta : null);
    if (!langa) { spune('apasă întâi pe textul sub care vrei unul nou'); return; }
    if (inEditare) inchideEditarea();

    var a = {
      id: 'ed-' + Date.now().toString(36),
      dupa: cheie(langa),
      tag: langa.tagName === 'LI' ? 'li' : 'p',
      clasa: claseleVecinului(langa),
      html: 'Scrie aici.'
    };
    adaugate().push(a);
    schimbari['#' + a.id] = { html: a.html };
    insereazaNoile();
    desen();
    var el = document.getElementById(a.id);
    if (el) { el.scrollIntoView({ block: 'center' }); editeaza(el); }
  }

  function stergeNou(a, el) {
    var lista = adaugate();
    lista.splice(lista.indexOf(a), 1);
    delete schimbari['#' + a.id];
    if (el && el.parentNode) el.parentNode.removeChild(el);
    desen();
  }

  var tinta = null;
  function marcheaza(el) {
    tinta = el;
    if (!el) { contur.style.display = 'none'; return; }
    var r = el.getBoundingClientRect();
    contur.style.display = 'block';
    contur.style.left = r.left + 'px';
    contur.style.top = r.top + 'px';
    contur.style.width = r.width + 'px';
    contur.style.height = r.height + 'px';
  }

  /* ── desenarea panoului ──────────────────────────────────────────── */
  function spune(t) { elStare.textContent = t; }

  function stilCurent() {
    var d = document.createElement('div');
    d.style.cssText = (val(cheieCurenta) || {}).stil || '';
    return d.style;
  }

  function desen() {
    var n = 0, k;
    for (k in schimbari) if (schimbari.hasOwnProperty(k) && eCheie(k)) n++;
    n += adaugate().length;
    elNr.textContent = n === 0 ? '' : n === 1 ? '1 modificare' : n + ' modificări';
    elSalv.disabled = JSON.stringify(schimbari) === initiale;

    var activ = !!inEditare;
    p.querySelectorAll('[data-cand=text] button, [data-cand=text] input').forEach(function (b) {
      b.disabled = !activ && b.dataset.el !== 'adauga';
    });

    elTinta.textContent = inEditare
      ? '<' + inEditare.tagName.toLowerCase() + '> ' + inEditare.textContent.trim().slice(0, 30)
      : mod === 'text' ? 'apasă pe un text'
      : mod === 'poza' ? 'apasă pe o poză'
      : 'apasă pe ce vrei să dispară (textele adăugate de tine se șterg de tot)';

    var st = stilCurent();
    arataPas('marime', MARIMI, st.fontSize, function (v) { return v === '' ? 'normal' : v.replace('em', '×'); });
    arataPas('grosime', GROSIMI.map(function (g) { return g[0]; }), st.fontWeight,
             function (v) { for (var i = 0; i < GROSIMI.length; i++) if (GROSIMI[i][0] === v) return GROSIMI[i][1]; return v; });
    arataPas('randuri', RANDURI, st.lineHeight, function (v) { return v === '' ? 'normal' : v; });
    arataPas('spatii', SPATII, st.letterSpacing, function (v) { return v === '' ? 'normal' : v.replace('em', ''); });

    seteazaSeg('aliniere', 'aliniere', st.textAlign || '');
    seteazaSeg('caps', 'caps', st.textTransform || '');
    deseneazaLista();
  }

  function listaDe(nume) {
    return nume === 'marime' ? MARIMI : nume === 'grosime' ? GROSIMI.map(function (g) { return g[0]; })
         : nume === 'randuri' ? RANDURI : SPATII;
  }
  function arataPas(nume, valori, acum, cum) {
    var sp = p.querySelector('[data-pas=' + nume + '] span');
    var i = valori.indexOf(acum || '');
    sp.textContent = cum(valori[i === -1 ? valori.indexOf('') : i]);
  }
  function seteazaSeg(grup, atr, acum) {
    p.querySelectorAll('[data-grup=' + grup + '] button').forEach(function (b) {
      b.setAttribute('aria-pressed', String((b.dataset[atr] || '') === (acum === 'left' ? '' : acum)));
    });
  }

  /* ── lista secțiunilor ───────────────────────────────────────────── */
  function sectiuni() {
    var out = [], v = document.querySelectorAll(
      'body > header, body > nav, body > main, body > footer, body > section, body > div[id], ' +
      'main > section, main > div[id], main > article');
    v.forEach(function (el) {
      if (el.closest('.ed-p') || el === contur || el === maner) return;
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'ASIDE') return;
      if (!eBloc(el)) return;
      if (out.indexOf(el) === -1) out.push(el);
    });
    return out.slice(0, 40);
  }

  function deseneazaLista() {
    lista.textContent = '';
    sectiuni().forEach(function (el) {
      var k = cheie(el), ascuns = schimbari[k] === null;
      var li = document.createElement('li');
      if (ascuns) li.className = 'ed-off';
      var et = document.createElement('span');
      et.className = 'ed-et';
      var text = el.textContent.replace(/\s+/g, ' ').trim();
      et.textContent = (el.id ? '#' + el.id : el.tagName.toLowerCase())
        + (text ? ' · ' + text.slice(0, 22) : '');
      et.title = 'Du-mă acolo';
      et.addEventListener('click', function () { el.scrollIntoView({ behavior: 'smooth', block: 'center' }); });
      var ochi = document.createElement('button');
      ochi.textContent = ascuns ? '◌' : '◉';
      ochi.title = ascuns ? 'Arată la loc' : 'Ascunde';
      ochi.addEventListener('click', function () {
        if (ascuns) delete schimbari[k]; else schimbari[k] = null;
        aplica();
      });
      li.appendChild(et); li.appendChild(ochi);
      lista.appendChild(li);
    });
  }

  /* ── aplicarea modificărilor pe pagină ───────────────────────────── */
  function aplica() {
    document.querySelectorAll('[data-ed-ascuns]').forEach(function (e) {
      e.removeAttribute('data-ed-ascuns');
      e.classList.remove('ed-fantoma');
    });
    insereazaNoile();
    for (var k in schimbari) {
      if (!schimbari.hasOwnProperty(k) || !eCheie(k)) continue;
      var el = gaseste(k);
      if (!el) continue;
      var v = val(k);
      if (v === null) { el.setAttribute('data-ed-ascuns', ''); el.classList.add('ed-fantoma'); continue; }
      if (typeof v.html === 'string' && el !== inEditare) el.innerHTML = v.html;
      if (typeof v.stil === 'string') el.style.cssText = v.stil;
      ['src', 'srcset', 'alt'].forEach(function (a) {
        if (typeof v[a] === 'string') el.setAttribute(a, v[a]);
      });
    }
    desen();
  }

  /* ── mișcarea mausului prin pagină ───────────────────────────────── */
  document.addEventListener('mousemove', function (ev) {
    if (inEditare) return;
    var el = ev.target;
    if (el.closest('.ed-p, .ed-maner')) { marcheaza(null); return; }
    if (mod === 'ascunde') { marcheaza(eBloc(el) ? el : null); return; }
    while (el && el !== document.body && !potrivit(el)) el = el.parentElement;
    marcheaza(el && el !== document.body ? el : null);
  }, true);

  window.addEventListener('scroll', function () { if (tinta) marcheaza(tinta); }, true);
  window.addEventListener('resize', function () { if (tinta) marcheaza(tinta); });

  /* ── clic în pagină ──────────────────────────────────────────────── */
  document.addEventListener('click', function (ev) {
    if (ev.target.closest('.ed-p, .ed-maner')) return;
    if (inEditare && ev.target.closest('[contenteditable=true]')) return;

    var fantoma = ev.target.closest('.ed-fantoma');
    if (fantoma) {
      ev.preventDefault(); ev.stopPropagation();
      delete schimbari[cheie(fantoma)];
      aplica();
      return;
    }
    if (inEditare) { inchideEditarea(); return; }
    if (!tinta) return;
    ev.preventDefault(); ev.stopPropagation();

    if (mod === 'ascunde') {
      var nou = eNou(tinta);
      if (nou) { stergeNou(nou, tinta); marcheaza(null); return; }
      schimbari[cheie(tinta)] = null; marcheaza(null); aplica(); return;
    }
    if (mod === 'poza') { pozaTinta = tinta; alege.value = ''; alege.click(); return; }
    editeaza(tinta);
  }, true);

  /* ── editarea unui text ──────────────────────────────────────────── */
  function editeaza(el) {
    inEditare = el;
    cheieCurenta = cheie(el);
    htmlLaStart = el.innerHTML;
    marcheaza(null);
    el.contentEditable = 'true';
    el.focus();
    var sel = window.getSelection(), rng = document.createRange();
    rng.selectNodeContents(el); sel.removeAllRanges(); sel.addRange(rng);
    el.addEventListener('keydown', taste);
    el.addEventListener('paste', lipeste);
    desen();
  }

  /* Lipitul aduce text curat. Altfel, un copy-paste din Word sau de pe un
     site vine cu lățimi, tabele și fonturi care rup aranjarea pe telefon. */
  function lipeste(e) {
    e.preventDefault();
    var t = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, t.replace(/\s*\n\s*/g, ' '));
  }

  function taste(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); inchideEditarea(); }
    if (e.key === 'Escape') { if (inEditare) inEditare.innerHTML = htmlLaStart; inchideEditarea(); }
  }

  function inchideEditarea() {
    var el = inEditare;
    if (!el) return;
    el.removeEventListener('keydown', taste);
    el.removeEventListener('paste', lipeste);
    el.contentEditable = 'false';
    document.body.classList.remove('ed-cer-link');
    inEditare = null;

    var v = val(cheieCurenta) || {};
    var nou = el.innerHTML.trim();
    if (nou === '') el.innerHTML = htmlLaStart;
    else if (nou !== htmlLaStart || typeof v.html === 'string') v.html = nou;
    pune(cheieCurenta, v);
    desen();
  }

  /* ── formatarea selecției ────────────────────────────────────────── */
  function peSelectie(fn) {
    var sel = window.getSelection();
    if (!inEditare) return false;
    if (!sel || sel.rangeCount === 0 || sel.isCollapsed) { spune('selectează întâi textul'); return false; }
    if (!inEditare.contains(sel.anchorNode)) return false;
    spune('');
    fn(sel);
    return true;
  }

  function coloreaza(c) {
    peSelectie(function (sel) {
      var r = sel.getRangeAt(0);
      if (c === '') {
        /* scoaterea culorii: curăță formatarea de culoare din selecție */
        document.execCommand('removeFormat', false, null);
        return;
      }
      var sp = document.createElement('span');
      sp.style.color = c;
      try { r.surroundContents(sp); }
      catch (e) { sp.appendChild(r.extractContents()); r.insertNode(sp); }
      sel.removeAllRanges();
      var nr = document.createRange(); nr.selectNodeContents(sp); sel.addRange(nr);
    });
  }

  /* ── schimbări pe tot elementul ──────────────────────────────────── */
  function scrieStil(st) {
    var v = val(cheieCurenta) || {};
    v.stil = st.cssText;
    pune(cheieCurenta, v);
    if (inEditare) inEditare.style.cssText = st.cssText;
    desen();
  }
  function paseste(nume, sens) {
    if (!inEditare) return;
    var valori = listaDe(nume);
    var prop = nume === 'marime' ? 'font-size' : nume === 'grosime' ? 'font-weight'
             : nume === 'randuri' ? 'line-height' : 'letter-spacing';
    var st = stilCurent();
    var acum = st.getPropertyValue(prop) || '';
    var i = valori.indexOf(acum);
    if (i === -1) i = valori.indexOf('');
    i = Math.max(0, Math.min(valori.length - 1, i + sens));
    if (valori[i] === '') st.removeProperty(prop); else st.setProperty(prop, valori[i]);
    scrieStil(st);
  }

  /* ── panoul ──────────────────────────────────────────────────────── */
  /* mousedown oprit: altfel textul în editare pierde focusul și selecția */
  p.addEventListener('mousedown', function (ev) {
    if (ev.target.tagName !== 'INPUT') ev.preventDefault();
  });

  p.addEventListener('click', function (ev) {
    var b = ev.target.closest('button');
    if (!b || b.disabled) return;
    var d = b.dataset;

    if (d.sens) { paseste(b.parentElement.dataset.pas, parseInt(d.sens, 10)); return; }

    if (d.el === 'adauga') { adaugaText(); return; }

    if (d.el === 'curata') {
      peSelectie(function () { document.execCommand('removeFormat', false, null); });
      var v0 = val(cheieCurenta) || {};
      delete v0.stil;
      if (inEditare) { inEditare.style.cssText = ''; inEditare.focus(); }
      pune(cheieCurenta, v0);
      desen();
      return;
    }

    if ('culoare' in d) { coloreaza(d.culoare); if (inEditare) inEditare.focus(); return; }

    if ('aliniere' in d || 'caps' in d) {
      if (!inEditare) return;
      var st = stilCurent();
      var prop = 'aliniere' in d ? 'text-align' : 'text-transform';
      var v = 'aliniere' in d ? d.aliniere : d.caps;
      if (v === '') st.removeProperty(prop); else st.setProperty(prop, v);
      scrieStil(st);
      inEditare.focus();
      return;
    }

    if (d.cmd) {
      var c = d.cmd;
      if (c === 'bold' || c === 'italic' || c === 'underline') {
        peSelectie(function () { document.execCommand(c, false, null); });
      } else if (c === 'link') {
        if (peSelectie(function () { })) {
          document.body.classList.add('ed-cer-link');
          campLink.value = '';
          setTimeout(function () { campLink.focus(); }, 0);
        }
      } else if (c === 'link-pune') {
        var a = campLink.value.trim();
        if (/^(https?:\/\/|\/|#|mailto:|tel:)/i.test(a)) {
          document.execCommand('createLink', false, a);
          document.body.classList.remove('ed-cer-link');
          spune('');
        } else spune('adresa trebuie să înceapă cu https:// sau #');
      } else if (c === 'link-scoate') {
        document.execCommand('unlink', false, null);
        document.body.classList.remove('ed-cer-link');
      }
      if (inEditare) { inEditare.focus(); desen(); }
      return;
    }

    if (d.mod) {
      inchideEditarea();
      mod = d.mod;
      document.body.classList.toggle('ed-ascunde', mod === 'ascunde');
      document.body.classList.toggle('ed-poza', mod === 'poza');
      p.querySelectorAll('[data-mod]').forEach(function (x) {
        x.setAttribute('aria-pressed', String(x.dataset.mod === mod));
      });
      marcheaza(null);
      desen();
      return;
    }
    if (b.classList.contains('ed-anul')) { schimbari = JSON.parse(initiale); location.reload(); return; }
    if (b.classList.contains('ed-salv')) { inchideEditarea(); salveaza(); }
  });

  campLink.addEventListener('keydown', function (e) {
    if (e.key === 'Enter') { e.preventDefault(); p.querySelector('[data-cmd=link-pune]').click(); }
    if (e.key === 'Escape') { document.body.classList.remove('ed-cer-link'); if (inEditare) inEditare.focus(); }
  });

  /* ── poze ────────────────────────────────────────────────────────── */
  var pozaTinta = null;

  alege.addEventListener('change', function () {
    var f = alege.files && alege.files[0];
    if (!f || !pozaTinta) return;
    if (f.size > 8 * 1024 * 1024) { spune('poza e prea mare (peste 8 MB)'); return; }
    var k = cheie(pozaTinta);

    if (S.demo) {
      var cit = new FileReader();
      cit.onload = function () { var v = val(k) || {}; v.src = cit.result; v.srcset = ''; pune(k, v); aplica(); };
      cit.readAsDataURL(f);
      return;
    }

    var date = new FormData();
    date.append('jeton', JETON);
    date.append('poza', f);
    spune('se încarcă poza…');
    fetch(API + '?ce=poza', { method: 'POST', body: date })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j.ok) { spune(j.mesaj || 'poza nu s-a încărcat'); return; }
        var v = val(k) || {}; v.src = j.adresa; v.srcset = '';
        pune(k, v); spune(''); aplica();
      })
      .catch(function () { spune('serverul nu răspunde'); });
  });

  /* ── salvarea ────────────────────────────────────────────────────── */
  function salveaza() {
    elSalv.disabled = true;
    spune('se salvează…');

    /* previzualizarea n-are server: modificările rămân în browserul celui
       care le face, ca editorul să se poată încerca */
    if (S.demo) {
      try { localStorage.setItem('ed-' + (S.pagina || location.pathname), JSON.stringify(schimbari)); } catch (e) { }
      initiale = JSON.stringify(schimbari);
      spune('salvat aici, în browserul tău');
      setTimeout(function () { spune(''); desen(); }, 2600);
      return;
    }

    fetch(API + '?ce=salveaza', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jeton: JETON, pagina: S.pagina || 'index', schimbari: schimbari })
    }).then(function (r) {
      return r.json().catch(function () { return { ok: false, mesaj: 'răspuns neînțeles' }; });
    }).then(function (j) {
      if (!j.ok) { spune(j.mesaj || 'nu s-a salvat'); elSalv.disabled = false; return; }
      initiale = JSON.stringify(schimbari);
      spune('salvat');
      setTimeout(function () { spune(''); desen(); }, 1600);
    }).catch(function () { spune('serverul nu răspunde'); elSalv.disabled = false; });
  }

  window.addEventListener('beforeunload', function (e) {
    if (JSON.stringify(schimbari) !== initiale) { e.preventDefault(); e.returnValue = ''; }
  });

  aplica();
})();
