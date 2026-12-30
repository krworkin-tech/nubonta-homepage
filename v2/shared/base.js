/* Nubonta shared behaviour: reveals, parallax, video controls, lattice texture.
   Plain JS + GSAP/ScrollTrigger (loaded with defer). Everything degrades to a static page. */
(function () {
  var NB = (window.NB = window.NB || {});
  NB.RM = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  NB.gsap = function () { return window.gsap && window.ScrollTrigger ? window.gsap : null; };

  /* ---- lattice: seeded jittered grid joined by slightly curved struts (trabecular bone) ---- */
  function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; var t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  NB.lattice = function (el, seed) {
    var w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    var cell = 48, rand = rng(seed || 7), cols = Math.ceil(w / cell) + 1, rows = Math.ceil(h / cell) + 1, pts = [], i, j;
    for (j = 0; j < rows; j++) for (i = 0; i < cols; i++) pts.push({ x: i * cell + (rand() - 0.5) * cell * 0.7, y: j * cell + (rand() - 0.5) * cell * 0.7, i: i, j: j });
    var at = function (a, b) { return (a >= 0 && b >= 0 && a < cols && b < rows) ? pts[b * cols + a] : null; };
    var d = '', dots = '', links = [[1, 0], [0, 1], [1, 1], [-1, 1]];
    pts.forEach(function (p) {
      links.forEach(function (l) {
        var q = at(p.i + l[0], p.j + l[1]); if (!q || rand() < 0.35) return;
        var mx = (p.x + q.x) / 2 + (rand() - 0.5) * 14, my = (p.y + q.y) / 2 + (rand() - 0.5) * 14;
        d += 'M' + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + 'Q' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' ' + q.x.toFixed(1) + ' ' + q.y.toFixed(1);
      });
      if (rand() < 0.28) dots += '<circle cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (1.5 + rand() * 1.5).toFixed(1) + '"/>';
    });
    el.innerHTML = '<svg viewBox="0 0 ' + w + ' ' + h + '" preserveAspectRatio="none" aria-hidden="true"><path d="' + d + '" fill="none" stroke="currentColor" stroke-width="1" stroke-linecap="round"/><g fill="currentColor">' + dots + '</g></svg>';
  };
  function lattices() { [].forEach.call(document.querySelectorAll('.lattice'), function (el, k) { NB.lattice(el, 7 + k * 13); }); }

  /* ---- video controls (WCAG 2.2.2: autoplaying motion can be paused) ---- */
  function videos() {
    [].forEach.call(document.querySelectorAll('[data-nb-video]'), function (wrap) {
      var v = wrap.querySelector('video'), btn = wrap.querySelector('.video-toggle'); if (!v) return;
      function sync() { if (!btn) return; var playing = !v.paused && !v.ended; btn.setAttribute('aria-label', playing ? 'Pause video' : 'Play video'); btn.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-' + (playing ? 'pause' : 'play') + '"/></svg>'; }
      if (NB.RM) { v.removeAttribute('autoplay'); v.pause(); try { v.currentTime = 0; } catch (e) {} }
      ['play', 'pause', 'ended'].forEach(function (ev) { v.addEventListener(ev, sync); });
      if (btn) btn.addEventListener('click', function () { if (v.paused || v.ended) { if (v.ended) v.currentTime = 0; v.play(); } else { v.pause(); } });
      sync();
    });
  }

  /* ---- scroll reveals + parallax ---- */
  function reveals(g) {
    var els = [].slice.call(document.querySelectorAll('[data-reveal]')); if (!els.length) return;
    g.registerPlugin(window.ScrollTrigger);
    window.ScrollTrigger.batch(els, {
      start: 'top 88%', once: true,
      onEnter: function (batch) { g.to(batch, { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, overwrite: true }); }
    });
  }
  function parallax(g) {
    [].forEach.call(document.querySelectorAll('.parallax'), function (box) {
      var img = box.querySelector('img'); if (!img) return;
      var amt = parseFloat(box.getAttribute('data-parallax') || '8');
      g.fromTo(img, { yPercent: -amt / 2 }, { yPercent: amt / 2, ease: 'none', scrollTrigger: { trigger: box, start: 'top bottom', end: 'bottom top', scrub: true } });
    });
  }

  /* ---- image-sequence player for scroll-scrubbed 3D (Apple-style canvas) ----
     NB.sequence(canvas, { path: '../shared/media/seq/tub/', count: 90, fit: 'contain' }) -> { set(frameFloat) } */
  NB.sequence = function (canvas, opts) {
    var ctx = canvas.getContext('2d'), n = opts.count, imgs = [], api = { frame: opts.start || 0 };
    function src(i) { var m = window.NB_SEQ && window.NB_SEQ[opts.path]; return m ? m[i] : opts.path + String(i + 1).padStart(4, '0') + '.webp'; }   /* NB_SEQ: inlined frames in standalone exports */
    function size() { var r = canvas.getBoundingClientRect(), d = Math.min(window.devicePixelRatio || 1, 2); canvas.width = Math.max(1, Math.round(r.width * d)); canvas.height = Math.max(1, Math.round(r.height * d)); }
    function pick(i) { if (imgs[i] && imgs[i].naturalWidth) return imgs[i]; for (var k = 1; k < n; k++) { if (imgs[i - k] && imgs[i - k].naturalWidth) return imgs[i - k]; if (imgs[i + k] && imgs[i + k].naturalWidth) return imgs[i + k]; } return null; }
    function draw() {
      var i = Math.max(0, Math.min(n - 1, Math.round(api.frame))), img = pick(i); if (!img) return;
      var cw = canvas.width, ch = canvas.height, iw = img.naturalWidth, ih = img.naturalHeight;
      var s = (opts.fit === 'contain' ? Math.min(cw / iw, ch / ih) : Math.max(cw / iw, ch / ih)) * (opts.scale || 1), w = iw * s, h = ih * s;
      ctx.clearRect(0, 0, cw, ch); ctx.drawImage(img, (cw - w) / 2, (ch - h) / 2, w, h);
    }
    for (var i = 0; i < n; i++) { (function (k) { var im = new Image(); im.decoding = 'async'; im.onload = function () { if (Math.round(api.frame) === k || k === 0) draw(); }; imgs.push(im); })(i); }
    imgs[opts.start || 0].src = src(opts.start || 0);                     /* first frame first, then the rest */
    setTimeout(function () { imgs.forEach(function (im, k) { if (!im.src) im.src = src(k); }); }, 50);
    size(); window.addEventListener('resize', function () { size(); draw(); });
    api.set = function (f) { api.frame = f; draw(); };
    return api;
  };

  /* ---- count-up numbers: <span data-count="2000">2,000</span> (final value stays in the HTML for no-JS) ---- */
  function counters(g) {
    [].forEach.call(document.querySelectorAll('[data-count]'), function (el) {
      var end = parseFloat(el.getAttribute('data-count')), o = { v: 0 };
      el.textContent = '0';
      g.to(o, { v: end, duration: 1.4, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        onUpdate: function () { el.textContent = Math.round(o.v).toLocaleString('en-US'); } });
    });
  }
  /* ---- self-drawing lines: <path data-draw> ---- */
  function lines(g) {
    [].forEach.call(document.querySelectorAll('[data-draw]'), function (p) {
      var len = p.getTotalLength(); p.style.strokeDasharray = len; p.style.strokeDashoffset = len;
      g.to(p, { strokeDashoffset: 0, duration: 1.6, ease: 'power2.inOut', scrollTrigger: { trigger: p, start: 'top 90%', once: true } });
    });
  }

  document.addEventListener('DOMContentLoaded', function () {
    lattices(); videos();
    var g = NB.gsap();
    if (!g || NB.RM) { document.documentElement.classList.remove('motion'); return; }
    reveals(g); parallax(g); counters(g); lines(g);
    document.fonts && document.fonts.ready.then(function () { window.ScrollTrigger.refresh(); });
    window.addEventListener('load', function () { window.ScrollTrigger.refresh(); });
    var t; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(lattices, 150); });
  });
})();

/* ---- dropdowns (2026-11-26, user: one designed dropdown everywhere). Every <select> keeps its own trigger look and stays the real form
   field (value, validation, change events); with a mouse or keyboard it opens a Nubonta list instead of the browser's grey one.
   On touch screens the phone's own picker opens (it's what people expect there and it's the most accessible). ---- */
(function () {
  var dd, sel, opts, active = -1, typed = '', typedT;
  var CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  function list(s) { return [].filter.call(s.options, function (o) { return !(o.disabled && o.value === ''); }); }
  function place() {
    if (!dd || !sel) return;
    var r = (sel.closest('[data-dd-anchor]') || sel).getBoundingClientRect(), h = dd.offsetHeight, below = innerHeight - r.bottom - 8;   /* 2026-11-27: a wrapper with data-dd-anchor (e.g. a Shop card option row) sets the list's width and place */
    dd.style.minWidth = r.width + 'px';
    dd.style.maxWidth = (innerWidth - 16) + 'px';   /* never wider than the screen (long options wrap) */
    dd.style.left = Math.max(8, Math.min(r.left, innerWidth - dd.offsetWidth - 8)) + 'px';
    dd.style.top = (below < h && r.top - 8 > below ? r.top - h - 8 : r.bottom + 8) + 'px';
  }
  function setActive(i) {
    if (!opts.length) return;
    active = (i + opts.length) % opts.length;
    var lis = dd.querySelectorAll('.nb-dd__opt');   /* options only: group headings (optgroup) are not choosable */
    [].forEach.call(lis, function (li, k) { li.classList.toggle('is-active', k === active); });
    var li = lis[active]; li.scrollIntoView({ block: 'nearest' });
    dd.setAttribute('aria-activedescendant', li.id);
  }
  function open(s) {
    close(); sel = s; opts = list(s);
    dd = document.createElement('ul'); dd.className = 'nb-dd'; dd.setAttribute('role', 'listbox');
    var lab = s.labels && s.labels[0]; dd.setAttribute('aria-label', (lab ? lab.textContent : s.getAttribute('aria-label') || 'Options').replace('*', '').trim());
    var grp = null;
    opts.forEach(function (o, k) {
      var g = o.parentElement && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null;   /* 2026-12-02: <optgroup> = a heading row in the list */
      if (g && g !== grp) { var h = document.createElement('li'); h.className = 'nb-dd__group'; h.setAttribute('role', 'presentation'); h.textContent = g.label; h.addEventListener('mousedown', function (e) { e.preventDefault(); }); dd.appendChild(h); }
      grp = g;
      var li = document.createElement('li'); li.className = 'nb-dd__opt'; li.id = 'nb-dd-' + k; li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', o.selected && o.value !== '' ? 'true' : 'false');
      li.innerHTML = '<span></span>' + CHECK; li.firstChild.textContent = o.dataset.dd || o.textContent;
      if (o.dataset.ddSub) { var sm = document.createElement('small'); sm.className = 'nb-dd__sub'; sm.textContent = o.dataset.ddSub; li.firstChild.appendChild(sm); }   /* second, muted line (bag plan: ships every N weeks) */   /* data-dd = shorter text for the list (the group heading says the rest) */
      li.addEventListener('mousedown', function (e) { e.preventDefault(); });
      li.addEventListener('click', function () { choose(k); });
      li.addEventListener('mousemove', function () { if (active !== k) setActive(k); });
      dd.appendChild(li);
    });
    ((s.closest && s.closest('dialog[open]')) || document.body).appendChild(dd); place();   /* inside an open dialog (the cart) so it shows above it */
    s.setAttribute('aria-expanded', 'true');
    var cur = opts.indexOf(s.options[s.selectedIndex]); setActive(cur < 0 ? 0 : cur);
    requestAnimationFrame(function () { dd && dd.classList.add('is-open'); });
  }
  function close() {
    if (!dd) return;
    sel.setAttribute('aria-expanded', 'false'); dd.remove(); dd = null; sel = null; active = -1;
  }
  function choose(k) {
    var s = sel, o = opts[k]; if (!o || o.disabled) return;
    if (s.value !== o.value) { s.value = o.value; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); }
    close(); s.focus();
  }
  /* 2026-11-27 (user: the designed list must show every time a dropdown opens): a click anywhere on the select's own label / wrapper opens it,
     and touch screens get the designed list too (was: the phone's own picker) */
  function target(t) {
    if (!t.closest) return null;
    var s = t.closest('select'); if (s) return s;
    var w = t.closest('label, [data-dd-anchor]'); return w ? w.querySelector('select') : null;
  }
  var touchAt = 0, t0 = null;
  document.addEventListener('touchstart', function (e) { var p = e.touches[0]; t0 = p ? { x: p.clientX, y: p.clientY } : null; }, { capture: true, passive: true });
  document.addEventListener('touchend', function (e) {   /* a tap (not a swipe, so the page still scrolls over the rows) opens the designed list */
    var s = target(e.target), p = e.changedTouches[0]; if (!s || s.multiple || s.size > 1 || s.disabled || !t0 || !p) return;
    if (Math.abs(p.clientX - t0.x) > 10 || Math.abs(p.clientY - t0.y) > 10) return;
    e.preventDefault(); touchAt = Date.now(); s.focus({ preventScroll: true });
    if (sel === s) close(); else open(s);
  }, { capture: true, passive: false });
  document.addEventListener('touchstart', function (e) { var s = target(e.target); if (s) touchAt = Date.now(); }, { capture: true, passive: true });   /* keeps the synthetic mousedown from opening it twice */
  document.addEventListener('mousedown', function (e) {
    if (Date.now() - touchAt < 800) { if (dd && !dd.contains(e.target) && !target(e.target)) close(); return; }   /* the touch already opened it */
    var s = target(e.target);
    if (s && !s.multiple && !(s.size > 1) && !s.disabled) {
      e.preventDefault(); s.focus();
      if (sel === s) close(); else open(s);
      return;
    }
    if (dd && !dd.contains(e.target)) close();
  }, true);
  document.addEventListener('keydown', function (e) {
    var s = e.target.closest && e.target.closest('select');
    if (!dd) {
      if (s && !s.multiple && !s.disabled && (e.key === ' ' || e.key === 'Enter' || e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); open(s); }
      return;
    }
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(opts.length - 1); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') { e.preventDefault(); var t = sel; close(); t.focus(); }
    else if (e.key === 'Tab') { close(); }
    else if (e.key.length === 1) {   /* type to jump */
      typed += e.key.toLowerCase(); clearTimeout(typedT); typedT = setTimeout(function () { typed = ''; }, 600);
      var hit = opts.findIndex(function (o) { return o.textContent.trim().toLowerCase().indexOf(typed) === 0; }); if (hit > -1) setActive(hit);
    }
  }, true);
  addEventListener('resize', close);
  addEventListener('scroll', function (e) { if (dd && !dd.contains(e.target)) close(); }, true);
})();

/* ---- Cart drawer (2026-12-02, user: "design the cart once an item is added"). One shared component for every page:
   every Add to bag / Add bundle button (homepage, Shop, product-page pairings, blog / recipe / story shop rows) and the product page's
   own Add to bag put the item in the bag and open this drawer; the header bag icon opens it too. 480px from the right, full screen
   on phones. Free-shipping bar to $129, items with a months field + quantity stepper (round 2, user: "change how many months from the card",
   like healthybonesco.com's cart: a field under each item, and a months field + Add on every "add more" product), "Subscribe & save" on
   one-time items, "Pairs well with" (cross-sells live here, the product page stays about one product), subtotal + savings + Checkout.
   The bag is kept in localStorage so it follows you across pages. PROTOTYPE: placeholder prices (the PDP rules: subscribe 10 / 15 / 20 %,
   one-time 0 / 5 / 10 % for 1 / 3 / 6 months), Checkout goes nowhere.
   window.NBCart.add({ name, variant, img, list, m, plan, canSub, months }) adds an item from code (the product page uses it). ---- */
(function () {
  /* 3 / 6 months show 3 / 6 packs (2026-12-03, tools/make_qty_packs.py) */
  var PACKS = ['annatrol-2026-12-23', 'collagen-basic-pouch-2026-12-03', 'collagen-bone-pouch-2026-12-30', 'collagen-chocolate-pouch-2026-12-03', 'collagen-total-pouch-2026-12-02', 'creatine-2026-12-01', 'creatine-plus', 'd3k2-plus', 'd3k2', 'daily-minerals-2026-12-02', 'magnesium', 'omega3', 'osteofrax'];
  function packPic(src, m) {
    src = (src || '').replace(/products\/qty\/([^/]+)-[36](-bag)?\.webp$/, 'products/$1.webp');   /* a card already showing a pack: back to the one-pack picture first */
    var k = /products\/([^/]+)\.webp$/.exec(src || ''); if (!k || m < 3 || PACKS.indexOf(k[1]) < 0) return src;
    return src.replace(/products\/([^/]+)\.webp$/, 'products/qty/$1-' + m + '-bag.webp');   /* -bag = trimmed + centred for the bag thumbnail */
  }
  var KEY = 'nbBag2', FREE = 129, OFF_SUB = { 1: 0.10, 2: 0.125, 3: 0.15, 6: 0.20 }, OFF_ONE = { 1: 0, 2: 0.025, 3: 0.05, 6: 0.10 };
  var cur = document.currentScript && document.currentScript.src;
  var BASE = cur && /base\.js/.test(cur) ? cur.replace(/base\.js.*$/, '') : '/v2/shared/';   /* live PDP (/pdp/v1/) inlines base.js: its media lives in /v2/shared/ */   /* .../shared/ (the PDP export inlines base.js: relative) */
  var PAIRS = [   /* cross-sells (homepage card data, list price a month) */
    { name: 'Annatrol®', img: 'media/products/annatrol-2026-12-23.webp', list: 69 },
    { name: 'Magnesium Bisglycinate', img: 'media/products/magnesium.webp', list: 20 },
    { name: 'Omega-3', img: 'media/products/omega3.webp', list: 43 },
    { name: 'D3/K2+', img: 'media/products/d3k2-plus.webp', list: 36 },
    { name: 'Creatine+', img: 'media/products/creatine-plus.webp', list: 49.99 }
  ];
  function shopHref() {   /* the header's own Shop link (page.html locally, /shop/ on the live site) */
    var a = document.querySelector('header a[href$="shop.html"], header a[href="/shop/"], a[href$="shop.html"], a[href="/shop/"]');
    return a ? a.getAttribute('href') : 'shop.html';
  }
  var pairM = {};   /* chosen months on each cross-sell */
  var items = [];
  try { items = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { items = []; }
  var money = function (n) { return '$' + n.toFixed(2); };
  var esc = function (t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var mLabel = function (m) { return m === 1 ? '1 month' : m + ' months'; };
  var wasOf = function (it) { return it.list * it.m; };
  var priceOf = function (it) { return it.list * it.m * (1 - (it.plan === 'sub' ? OFF_SUB : OFF_ONE)[it.m]); };
  var subOf = function (it) { return it.list * it.m * (1 - OFF_SUB[it.m]); };
  function save() { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch (e) {} }
  function count() { return items.reduce(function (n, it) { return n + it.qty; }, 0); }
  function sum(f) { return items.reduce(function (n, it) { return n + f(it) * it.qty; }, 0); }
  var ICON = { x: '<path d="M6 6l12 12M18 6 6 18"/>', minus: '<path d="M6 12h12"/>', plus: '<path d="M12 6v12M6 12h12"/>', bag: '<path d="M5 8h14l-1 12H6L5 8Z"/><path d="M9 8V7a3 3 0 0 1 6 0v1"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>' };
  var svg = function (k) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>'; };
  function monthsField(attr, months, m, label) {
    return '<label class="nb-cart__field"><span class="sr-only">' + esc(label) + '</span><span class="nb-cart__box"><select ' + attr + '>' +
      months.map(function (k) { return '<option value="' + k + '"' + (k === m ? ' selected' : '') + '>' + mLabel(k) + '</option>'; }).join('') + '</select></span></label>';
  }
  function same(a, b) { return a.name === b.name && a.variant === b.variant && a.plan === b.plan && a.m === b.m ; }
  /* plan field (user 2026-12-02): "once or repeat", the delivery timing follows the pack size (1 month = every 4 weeks, 3 = 12, 6 = 24),
     so a pack always arrives as the last one runs out. Two choices: One-time only / Subscribe & save N% (N = 10 / 15 / 20 by months).
     The list shows "Ships every N weeks" as a second line (data-dd-sub); under the field a muted "Ships every N weeks" line when subscribed.
     Earlier version with free intervals (4 / 8 / 12 / 24 weeks): v2/_backup-2026-12-02/base-plan-dropdown-intervals-version.js */
  function every(it) { return it.m * 4; }
  function planField(it) {
    var pc = +(OFF_SUB[it.m] * 100).toFixed(1), sub = it.plan === 'sub';
    return '<label class="nb-cart__field"><span class="sr-only">Purchase plan for ' + esc(it.name) + '</span><span class="nb-cart__box"><select data-c="plan">' +
      '<option value="one"' + (sub ? '' : ' selected') + '>One-time only</option>' +
      '<option value="sub"' + (sub ? ' selected' : '') + ' data-dd-sub="Ships every ' + every(it) + ' weeks">Subscribe &amp; save ' + pc + '%</option>' +
      '</select></span></label>' + (sub ? '<p class="nb-cart__muted nb-cart__ships">Ships every ' + every(it) + ' weeks</p>' : '');
  }

  var dlg, list, live;
  function build() {
    dlg = document.createElement('dialog');
    dlg.className = 'nb-cart'; dlg.setAttribute('aria-labelledby', 'nb-cart-title');
    dlg.innerHTML =
      '<div class="nb-cart__panel">' +
        '<div class="nb-cart__head"><h2 id="nb-cart-title" class="nb-cart__title">Your bag <span class="nb-cart__count" data-c-count></span></h2>' +
        '<button class="nb-cart__x" type="button" aria-label="Close bag" data-c-close>' + svg('x') + '</button></div>' +
        '<div class="nb-cart__ship" data-c-ship><p data-c-shiptext></p><div class="nb-cart__bar"><span data-c-bar></span></div></div>' +
        '<div class="nb-cart__body" data-c-body></div>' +
        '<div class="nb-cart__foot" data-c-foot>' +
          '<form class="nb-cart__code" data-c-code novalidate><label class="sr-only" for="nb-cart-code">Discount code</label>' +
            '<input id="nb-cart-code" type="text" placeholder="Discount code" autocomplete="off">' +
            '<button type="submit">Apply</button></form>' +
          '<p class="nb-cart__codemsg" data-c-codemsg hidden></p>' +
          '<div class="nb-cart__row nb-cart__row--save" data-c-saverow><span>You save</span><span data-c-save></span></div>' +
          '<div class="nb-cart__row nb-cart__row--total"><span>Subtotal</span><span data-c-sub></span></div>' +
          '<p class="nb-cart__note">Shipping and taxes are calculated at checkout.</p>' +
          '<a class="btn btn--dark nb-cart__checkout" href="#" data-c-checkout>Checkout</a>' +
        '</div>' +
        '<p class="sr-only" aria-live="polite" data-c-live></p>' +
      '</div>';
    document.body.appendChild(dlg);
    list = dlg.querySelector('[data-c-body]'); live = dlg.querySelector('[data-c-live]');
    dlg.addEventListener('click', function (e) {
      if (e.target.closest('[data-c-close]')) { close(); return; }
      if (e.target === dlg) {   /* backdrop = a click outside the panel's box (a click that starts on a field and ends on its dropdown list also reports the dialog) */
        var pr = dlg.getBoundingClientRect();
        if (e.clientX < pr.left || e.clientX > pr.right || e.clientY < pr.top || e.clientY > pr.bottom) close();
        return;
      }
      if (e.target.closest('[data-c-checkout]')) { e.preventDefault(); return; }
      var b = e.target.closest('button');
      if (b && b.dataset.pair) {
        var p = PAIRS[+b.dataset.pair];
        add({ name: p.name, variant: '', img: BASE + p.img, list: p.list, m: pairM[b.dataset.pair] || 1, plan: 'sub', canSub: true }, true);   /* one-time, like the cards (user 2026-12-02: like HBC); the bag offers Subscribe & save */
        dlg.querySelector('[data-c-close]').focus(); return;
      }
      var row = e.target.closest('[data-i]');
      if (!row || !b) return;
      var idx = +row.dataset.i, it = items[idx], gone = false;
      if (b.dataset.c === 'plus') it.qty = Math.min(it.qty + 1, 20);
      else if (b.dataset.c === 'minus') { if (it.qty > 1) it.qty -= 1; else gone = true; }
      else if (b.dataset.c === 'remove') gone = true;
      else if (b.dataset.c === 'tosub') { it.plan = 'sub'; merge(idx); live.textContent = it.name + ' switched to Subscribe & save.'; }
      if (gone) { items.splice(idx, 1); live.textContent = it.name + ' removed from your bag.'; }
      save(); render();
      var again = !gone && dlg.querySelector('[data-i="' + idx + '"] [data-c="' + (b.dataset.c === 'tosub' ? 'plus' : b.dataset.c) + '"]');
      (again || dlg.querySelector('[data-c-close]')).focus();
    });
    dlg.addEventListener('change', function (e) {
      var s = e.target;
      if (s.dataset.pairm != null) { pairM[s.dataset.pairm] = +s.value; render(); refocus('[data-pairm="' + s.dataset.pairm + '"]'); return; }
      var row = s.closest('[data-i]'); if (!row) return;
      var idx = +row.dataset.i, it = items[idx];
      if (s.dataset.c === 'months') { it.m = +s.value; live.textContent = it.name + ': ' + mLabel(it.m) + '.'; }
      else if (s.dataset.c === 'plan') {
        it.plan = s.value === 'sub' ? 'sub' : 'one';
        live.textContent = it.name + (it.plan === 'sub' ? ': subscribe and save, ships every ' + every(it) + ' weeks.' : ': one-time purchase.');
      } else return;
      idx = merge(idx);
      save(); render(); refocus('[data-i="' + idx + '"] [data-c="' + s.dataset.c + '"]');
    });
    dlg.querySelector('[data-c-code]').addEventListener('submit', function (e) {   /* PROTOTYPE: nothing is checked, the code is kept for checkout */
      e.preventDefault();
      var v = this.querySelector('input').value.trim(), m = dlg.querySelector('[data-c-codemsg]');
      m.hidden = false; m.textContent = v ? 'Code ' + v.toUpperCase() + ' will be applied at checkout.' : 'Enter a discount code.';
    });
    dlg.addEventListener('cancel', function (e) { e.preventDefault(); close(); });
  }
  function refocus(q) { var el = dlg.querySelector(q); if (el) el.focus(); }
  function merge(idx) {   /* the changed line now equals another one: add them together */
    var it = items[idx];
    for (var k = 0; k < items.length; k++) if (k !== idx && same(items[k], it)) { items[k].qty += it.qty; items.splice(idx, 1); return k < idx ? k : k - 1; }
    return idx;
  }

  function render() {
    if (!dlg) build();
    var n = count(), sub = sum(priceOf), saved = sum(function (it) { return Math.max(0, wasOf(it) - priceOf(it)); });
    dlg.querySelector('[data-c-count]').textContent = n ? '(' + n + ')' : '';
    dlg.querySelector('[data-c-ship]').hidden = !n;
    var hasBundle = items.some(function (it) { return /^(Clinical Bone Strength|Bone Renewal Ritual|Ultimate Bone Strength)/.test(it.name); });   /* bundles always ship free, everything else (subscriptions too) over $129, like healthybonesco.com (2026-12-30) */
    dlg.querySelector('[data-c-shiptext]').innerHTML = (sub >= FREE || hasBundle) ? 'You&rsquo;ve unlocked <strong>free shipping</strong>.' : 'You&rsquo;re <strong>' + money(FREE - sub) + '</strong> away from free shipping.';
    dlg.querySelector('[data-c-bar]').style.width = (hasBundle ? 100 : Math.min(100, sub / FREE * 100)) + '%';
    dlg.querySelector('[data-c-foot]').hidden = !n;
    dlg.querySelector('[data-c-sub]').textContent = money(sub);
    dlg.querySelector('[data-c-save]').textContent = '−' + money(saved);
    dlg.querySelector('[data-c-saverow]').hidden = saved < 0.005;
    if (!n) {
      list.innerHTML = '<div class="nb-cart__empty"><span class="nb-cart__emptyicon">' + svg('bag') + '</span>' +
        '<p class="nb-cart__emptytitle">Your bag is empty.</p><p class="nb-cart__muted">Start with the formulas people take every day.</p>' +
        '<a class="btn btn--dark" href="' + shopHref() + '">Shop bestsellers<svg class="icon" aria-hidden="true"><use href="#i-arrow"/></svg></a></div>';
    } else {
      var names = items.map(function (it) { return it.name; });
      var pairs = PAIRS.map(function (p, k) { return [p, k]; }).filter(function (x) { return names.indexOf(x[0].name) < 0; }).slice(0, 2);
      list.innerHTML = '<ul class="nb-cart__items">' + items.map(function (it, i) {
        var u = priceOf(it), w = wasOf(it);
        return '<li class="nb-cart__item" data-i="' + i + '">' +
          '<span class="nb-cart__pic"><img src="' + esc(packPic(it.img, it.m)) + '" alt=""></span>' +
          '<div class="nb-cart__info">' +
            '<div class="nb-cart__line"><p class="nb-cart__name">' + esc(it.name) + '</p><button class="nb-cart__remove" type="button" data-c="remove" aria-label="Remove ' + esc(it.name) + '">' + svg('trash') + '</button></div>' +
            (it.variant ? '<p class="nb-cart__muted">' + esc(it.variant) + '</p>' : '') +
            monthsField('data-c="months"', it.months || [1, 3, 6], it.m, 'Supply for ' + it.name) +
            (it.canSub ? planField(it) : '<p class="nb-cart__muted nb-cart__onlyone">One-time purchase</p>') +
            '<div class="nb-cart__line nb-cart__line--ctrl"><div class="nb-cart__step" role="group" aria-label="Quantity of ' + esc(it.name) + '">' +
              '<button type="button" data-c="minus" aria-label="' + (it.qty > 1 ? 'One less' : 'Remove') + '">' + svg('minus') + '</button>' +
              '<span>' + it.qty + '</span>' +
              '<button type="button" data-c="plus" aria-label="One more">' + svg('plus') + '</button></div>' +
            '<p class="nb-cart__price">' + (w - u > 0.005 ? '<s><span class="sr-only">Was </span>' + money(w * it.qty) + '</s> ' : '') + '<span class="sr-only">Now </span>' + money(u * it.qty) + '</p></div>' +
          '</div></li>';
      }).join('') + '</ul>' +
      (pairs.length ? '<div class="nb-cart__pairs"><p class="nb-cart__band">Pairs well with</p><ul>' + pairs.map(function (x) {
        var p = x[0], m = pairM[x[1]] || 1, pr = { list: p.list, m: m, plan: 'sub' };   /* subscribe price with the full price struck next to it (user 2026-12-02) */
        return '<li class="nb-cart__pair"><span class="nb-cart__pic nb-cart__pic--card"><img src="' + BASE + p.img + '" alt=""></span>' +
          '<p class="nb-cart__name">' + esc(p.name) + '</p>' +
          monthsField('data-pairm="' + x[1] + '"', [1, 3, 6], m, 'Supply for ' + p.name) +
          '<p class="nb-cart__price">' + (wasOf(pr) - priceOf(pr) > 0.005 ? '<s><span class="sr-only">Was </span>' + money(wasOf(pr)) + '</s> ' : '') + money(priceOf(pr)) + '</p>' +   /* user 2026-12-02: price right above Add to bag */
          '<button class="nb-cart__add" type="button" data-pair="' + x[1] + '">Add to bag<span class="sr-only">: ' + esc(p.name) + '</span></button></li>';
      }).join('') + '</ul></div>' : '');
    }
    var c = document.querySelector('[data-bag] [data-count]');
    if (c) { c.textContent = n; c.dataset.count = n; c.parentElement.setAttribute('aria-label', 'Bag, ' + n + (n === 1 ? ' item' : ' items')); }
  }

  var opener;
  function open() {
    render(); if (dlg.open) return;
    opener = document.activeElement;
    document.documentElement.classList.add('nb-cart-open');
    dlg.classList.remove('is-out'); dlg.showModal();
  }
  function close() {
    if (!dlg || !dlg.open) return;
    var done = function () { dlg.close(); dlg.classList.remove('is-out'); document.documentElement.classList.remove('nb-cart-open'); if (opener && opener.focus) opener.focus({ preventScroll: true }); };
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { done(); return; }
    dlg.classList.add('is-out'); setTimeout(done, 280);
  }
  function add(it, stay) {
    it.qty = it.qty || 1; it.m = +it.m || 1; it.variant = it.variant || '';
    if (/^shared\//.test(it.img || '')) it.img = BASE + it.img.slice(7);   /* the product page passes shared/... paths: on the live PDP they live in /v2/shared/ */
    var hit = items.filter(function (x) { return same(x, it); })[0];
    if (hit) hit.qty += it.qty; else items.push(it);
    save();
    if (stay) { render(); live.textContent = it.name + ' added to your bag.'; } else setTimeout(open, 250);
  }

  /* read an item from a product / bundle card */
  function fromCard(btn) {
    var card = btn.closest('.bs-card, .bd-card'); if (!card) return null;
    var h = card.querySelector('h3'), name = (h ? h.textContent : btn.dataset.name || 'Item').trim().replace(/\s+/g, ' ');
    var img = card.querySelector('.bs-card__img, .bd-card__img, img');
    var now = card.querySelector('.bs-card__price, .bd-card__price'), was = card.querySelector('.bs-card__was, .bd-card__was');
    var num = function (el) { return el ? parseFloat(el.textContent.replace(/[^0-9.]/g, '')) : 0; };
    var price = num(now), wasP = was && !was.hidden ? num(was) : price;
    var q = card.querySelector('[data-o="qty"]'), one = card.hasAttribute('data-one') || !!q && (/^o/.test(q.value) || (q.hasAttribute('data-sub') && !document.querySelector('[data-sh-sub]'))),   /* homepage cards sell one-time (like HBC); Shop keeps its switch */ m = q ? parseInt(q.value.replace('o', ''), 10) : 1;   /* o1/o3/o6 = one-time (2026-12-02) */
    var sw = document.querySelector('[data-sh-sub]');
    var canSub = card.hasAttribute('data-sub') || price < wasP - 0.005 || !!(q && (q.querySelector('optgroup') || q.hasAttribute('data-sub')));
    var plan = canSub && !one && !(sw && sw.getAttribute('aria-checked') === 'false') ? 'sub' : 'one';
    var listM = plan === 'sub' ? wasP / m : price / (1 - OFF_ONE[m]) / m;
    var parts = card.classList.contains('bd-card') ? ['Bundle'] : card.dataset.variant ? [card.dataset.variant] : [];
    card.querySelectorAll('.sco select, .bd-fl select').forEach(function (s) {   /* .bd-fl = bundle flavor field (2026-12-03) */
      var f = s.closest('.sco__f'); if (s.dataset.o === 'qty' || (f && f.hidden)) return;
      parts.push((s.dataset.o === 'minerals' && card.classList.contains('bd-card') ? 'Daily Minerals: ' : '') + (s.options[s.selectedIndex].dataset.l || s.options[s.selectedIndex].text));   /* data-l = full name (phones show a short one) */   /* bundle flavor = the Daily Minerals one (2026-12-02) */
    });
    var months = q ? [].map.call(q.options, function (o) { return parseInt(o.value.replace('o', ''), 10); }).filter(function (v, k, a) { return a.indexOf(v) === k; }) : (card.classList.contains('bd-card') ? [1, 3] : [1, 3, 6]);
    return { name: name, variant: parts.join(' · '), img: img ? img.currentSrc || img.src : '', list: Math.round(listM * 100) / 100, m: m, plan: plan, canSub: canSub, months: months };
  }

  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('.bs-add, .bd-add');
    if (b && !b.disabled) { var it = fromCard(b); if (it) add(it); return; }
    var bag = e.target.closest && e.target.closest('[data-bag]');
    if (bag) { e.preventDefault(); open(); }
  });
  window.NBCart = { add: add, open: open, close: close, items: function () { return items; } };
  document.addEventListener('DOMContentLoaded', function () { if (items.length) setTimeout(render, 0); });
})();

/* Card flavor field (2026-12-03): an option with data-img / data-alt / data-href swaps the card's pack shot, hover photo and links;
   the first option brings back what the card had. Used by the Collagen (Bone Health) card on the homepage and Shop. */
document.addEventListener('change', function (e) {
  var s = e.target; if (!s.matches || !s.matches('.bs-card select[data-o="flavor"]')) return;
  var card = s.closest('.bs-card'), img = card.querySelector('.bs-card__img'), alt = card.querySelector('.bs-card__alt'), links = card.querySelectorAll('a[href]');
  if (!card._fl0) card._fl0 = { img: img && img.getAttribute('src'), alt: alt && alt.getAttribute('src'), href: [].map.call(links, function (a) { return a.getAttribute('href'); }) };
  var o = s.options[s.selectedIndex].dataset, d = card._fl0;
  if (img) img.setAttribute('src', o.img || d.img);
  if (alt) alt.setAttribute('src', o.alt || d.alt);
  [].forEach.call(links, function (a, i) { a.setAttribute('href', o.href || d.href[i]); });
});
