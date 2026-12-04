/* nav-scroll.js
   Selective liquid glass - floating nav scroll behavior.
   Berdiri sendiri, tidak import/bergantung ke modul lain, tidak
   mengubah app-bundle-a/b.min.js, jadi resiko regresi ke test suite
   yang ada = nol. Hanya toggle class 'nav-hidden' di elemen #mainNav
   berdasar arah scroll pada #scrollRoot.
   - Scroll ke bawah > threshold -> sembunyikan nav (translateY)
   - Scroll ke atas, atau dekat top/bottom -> tampilkan nav lagi
   - Menghormati prefers-reduced-motion: kalau aktif, nav selalu tampil
     (perilaku hide/show dimatikan total, bukan cuma transisinya)
*/
/* S3106 C — aria-current konsisten pada tab aktif.
   Bar tab utama (Uang/Shop) sudah memasang aria-current="page" lewat modulnya; bar lain (Pengaturan, Aset, Mobil,
   Pajak, sub-tab) hanya memakai class .active. Di sini class itu dicerminkan ke aria-current="true" tanpa mengubah
   class, markup, ID, atau kunci tab. Bar .prime-tabs tidak disentuh. Berdiri sendiri; tidak bergantung pada bundle. */
(function () {
  'use strict';
  var BARS = '.cn-tabs:not(.prime-tabs), [data-segmented-control]';
  var queued = false;
  function sync() {
    queued = false;
    var bars = document.querySelectorAll(BARS);
    for (var i = 0; i < bars.length; i++) {
      var kids = bars[i].children;
      for (var j = 0; j < kids.length; j++) {
        var b = kids[j];
        if (b.tagName !== 'BUTTON') continue;
        var on = /(^|\s)active(\s|$)/.test(b.className);
        if (on) { if (b.getAttribute('aria-current') !== 'true') b.setAttribute('aria-current', 'true'); }
        else if (b.getAttribute('aria-current') === 'true') b.removeAttribute('aria-current');
      }
    }
  }
  function queue() { if (!queued) { queued = true; (window.requestAnimationFrame || setTimeout)(sync); } }
  function start() {
    sync();
    if (!window.MutationObserver) return;
    new MutationObserver(queue).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'], childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();

(function () {
  'use strict';
  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) return;

  var root = document.getElementById('scrollRoot');
  var nav = document.getElementById('mainNav');
  if (!root || !nav) return;

  var THRESHOLD = 8;
  var lastY = root.scrollTop;
  var ticking = false;

  function onScroll() {
    var y = root.scrollTop;
    var delta = y - lastY;
    var nearBottomGuard = 24;
    var maxScroll = root.scrollHeight - root.clientHeight;

    if (y <= 0 || y >= maxScroll - nearBottomGuard) {
      nav.classList.remove('nav-hidden');
    } else if (delta > THRESHOLD) {
      nav.classList.add('nav-hidden');
    } else if (delta < -THRESHOLD) {
      nav.classList.remove('nav-hidden');
    }
    lastY = y;
    ticking = false;
  }

  root.addEventListener('scroll', function () {
    if (!ticking) {
      window.requestAnimationFrame(onScroll);
      ticking = true;
    }
  }, { passive: true });

  // A tab/action can replace the visible content while scrollRoot retains its
  // previous scroll offset. Reveal navigation on intentional UI interaction so
  // the next destination is never left below the viewport.
  document.addEventListener('click', function (event) {
    var target = event.target && event.target.closest
      ? event.target.closest('.cn-tab, .cni-subtab, .cnb-subtab, .nav-item, [data-action="setCnTab"], [data-action="setCnInsightTab"], [data-action="setCnBbmTab"]')
      : null;
    if (!target) return;
    nav.classList.remove('nav-hidden');
    lastY = root.scrollTop;
  }, true);
})();
