/* list-clamp.js (M35, audit UI kartu 2026-12-03)
 * Daftar panjang di Etalase Shop dan Servis Mobil menampilkan N item pertama + tombol "Tampilkan semua (n)".
 * Murni presentasi: tidak mengubah data, urutan, atau fungsi render; item tersembunyi hanya diberi atribut data-lc-hidden (display:none lewat CSS).
 * Rollback: hapus <script> list-clamp.js di index.html/app_production.html/sw.js dan blok M35 di modern-ui-layer.css.
 */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined' || window.ListClamp) return;
  // id daftar -> jumlah item yang ditampilkan lebih dulu
  var TARGETS = {
    productList: 12,
    stockRekoWidgetList: 6,
    priceRekoWidgetList: 5,
    sparepartCatList: 10,
    stockList: 8
  };
  var SLACK = 2; // jangan menyembunyikan hanya 1-2 item
  var MORE_CLASS = 'lc-more';
  var scheduled = false;
  var applying = false;

  function items(el) {
    return Array.prototype.filter.call(el.children, function (k) { return !(k.classList && k.classList.contains(MORE_CLASS)); });
  }
  function moreBtn(el) {
    var s = el.nextElementSibling;
    return s && s.classList && s.classList.contains(MORE_CLASS) && s.getAttribute('data-lc-for') === el.id ? s : null;
  }
  function label(btn, expanded, total) {
    btn.textContent = expanded ? 'Ringkas daftar ▴' : 'Tampilkan semua (' + total + ') ▾';
    btn.setAttribute('aria-expanded', expanded ? 'true' : 'false');
  }
  function applyOne(id) {
    var el = document.getElementById(id);
    if (!el || !el.parentNode) return;
    var limit = TARGETS[id];
    var list = items(el);
    var btn = moreBtn(el);
    if (list.length <= limit + SLACK) {
      list.forEach(function (k) { if (k.hasAttribute('data-lc-hidden')) k.removeAttribute('data-lc-hidden'); });
      if (btn) btn.parentNode.removeChild(btn);
      return;
    }
    var expanded = el.getAttribute('data-lc-expanded') === '1';
    list.forEach(function (k, i) {
      var hide = !expanded && i >= limit;
      if (hide !== k.hasAttribute('data-lc-hidden')) {
        if (hide) k.setAttribute('data-lc-hidden', ''); else k.removeAttribute('data-lc-hidden');
      }
    });
    if (!btn) {
      btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-sm btn-full ' + MORE_CLASS;
      btn.setAttribute('data-lc-for', id);
      btn.setAttribute('aria-controls', id);
      btn.addEventListener('click', function () { toggle(id); });
      el.parentNode.insertBefore(btn, el.nextSibling);
    }
    label(btn, expanded, list.length);
  }
  function applyAll() {
    scheduled = false;
    applying = true;
    try { Object.keys(TARGETS).forEach(applyOne); } catch (e) { void e; }
    applying = false;
  }
  function schedule() {
    if (scheduled || applying) return;
    scheduled = true;
    (window.requestAnimationFrame || window.setTimeout)(applyAll, 0);
  }
  function toggle(id, force) {
    var el = document.getElementById(id);
    if (!el) return;
    var next = typeof force === 'boolean' ? force : el.getAttribute('data-lc-expanded') !== '1';
    if (next) el.setAttribute('data-lc-expanded', '1'); else el.removeAttribute('data-lc-expanded');
    applyOne(id);
  }
  window.ListClamp = { apply: applyAll, expand: function (id) { toggle(id, true); }, collapse: function (id) { toggle(id, false); }, targets: TARGETS };

  function start() {
    var obs = new MutationObserver(function (muts) {
      for (var i = 0; i < muts.length; i++) {
        var m = muts[i];
        var own = true;
        var nodes = Array.prototype.slice.call(m.addedNodes).concat(Array.prototype.slice.call(m.removedNodes));
        if (!nodes.length) continue;
        for (var j = 0; j < nodes.length; j++) {
          if (!(nodes[j].classList && nodes[j].classList.contains(MORE_CLASS))) { own = false; break; }
        }
        if (!own) { schedule(); return; }
      }
    });
    obs.observe(document.body, { childList: true, subtree: true });
    schedule();
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
