/* perf-marks.js (S3088) — penanda performa HANYA mode dev (dimuat boot-early.js bila mode dev, tidak diprecache).
 * Membungkus fungsi panas dan mencatat durasi sinkron-nya lewat User Timing (DevTools → Performance → Timings)
 * plus ringkasan di window.__kwPerf. Tidak mengubah hasil, argumen, `this`, maupun exception fungsi asli.
 * Pakai: buka app dengan ?dev=1 (atau localStorage kw_dev=1), lakukan aksi, lalu console: __kwPerf.summary()
 * Catatan: untuk fungsi async hanya bagian sinkron sebelum await yang terukur. */
(function () {
  'use strict';
  var root = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
  if (!root || root.__kwPerf) return;
  var P = root.performance;
  if (!P || typeof P.now !== 'function') return;

  var entries = [];
  var MAX = 500;
  var wrapped = {};
  var TARGETS = [
    { label: 'refreshCurrentPage', owner: null, key: 'refreshCurrentPage' },
    { label: 'renderPageContent', owner: null, key: 'renderPageContent' },
    { label: 'save', owner: null, key: 'save' },
    { label: 'DashboardHub.render', owner: 'DashboardHub', key: 'render' },
    { label: 'DashboardHub.renderSection', owner: 'DashboardHub', key: 'renderSection' }
  ];

  function record(label, start, dur) {
    entries.push({ label: label, start: Math.round(start), ms: Math.round(dur * 100) / 100 });
    if (entries.length > MAX) entries.shift();
    try {
      if (typeof P.measure === 'function') P.measure('kw:' + label, { start: start, duration: dur });
    } catch (e) { void e; }
  }

  function wrap(t) {
    var obj = t.owner ? root[t.owner] : root;
    if (!obj || wrapped[t.label]) return;
    var f = obj[t.key];
    if (typeof f !== 'function' || f.__kwPerf) return;
    var w = function () {
      var s = P.now();
      try { return f.apply(this, arguments); }
      finally { record(t.label, s, P.now() - s); }
    };
    w.__kwPerf = true;
    try { obj[t.key] = w; } catch (e) { return; }
    if (obj[t.key] === w) wrapped[t.label] = true;
  }

  function attach() { TARGETS.forEach(wrap); }

  var longtasks = [];
  try {
    if (typeof root.PerformanceObserver === 'function') {
      new root.PerformanceObserver(function (l) {
        l.getEntries().forEach(function (e) { longtasks.push(Math.round(e.duration)); });
      }).observe({ type: 'longtask', buffered: true });
    }
  } catch (e) { void e; }

  root.__kwPerf = {
    entries: entries,
    longtasks: longtasks,
    attach: attach,
    status: function () {
      return TARGETS.map(function (t) { return t.label + ': ' + (wrapped[t.label] ? 'terpasang' : 'TIDAK terpasang'); });
    },
    summary: function () {
      var by = {};
      entries.forEach(function (e) {
        var s = by[e.label] || (by[e.label] = { n: 0, total: 0, max: 0, last: 0 });
        s.n++; s.total = Math.round((s.total + e.ms) * 100) / 100; s.max = Math.max(s.max, e.ms); s.last = e.ms;
      });
      return { fungsi: by, longtasks: longtasks.slice(), status: this.status() };
    },
    reset: function () { entries.length = 0; longtasks.length = 0; }
  };

  attach();
  // Modul malas/bundle dimuat bertahap: coba lagi setelah DOM siap, load, dan beberapa jeda.
  if (root.document && typeof root.document.addEventListener === 'function') {
    root.document.addEventListener('DOMContentLoaded', attach);
  }
  if (typeof root.addEventListener === 'function') root.addEventListener('load', attach);
  if (typeof root.setTimeout === 'function') [300, 1500, 4000].forEach(function (ms) { root.setTimeout(attach, ms); });
})();
