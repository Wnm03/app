'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

function jalankan(search, opts) {
  const src = read('modules/shared/pwa-ux-performance.js');
  const kode = src.slice(src.indexOf('// S3232:'));
  const calls = [];
  const vib = [];
  const win = {
    addEventListener() {},
    matchMedia: () => ({ matches: !!(opts && opts.reduced) }),
  };
  const ctx = {
    window: win, console, setTimeout: (f) => { f(); return 0; },
    document: { readyState: 'loading', getElementById: () => ({}) },
    getComputedStyle: () => ({ display: 'block' }),
    location: { search, href: 'https://x.test/app_production.html' + search },
    history: { replaceState: (a, b, u) => calls.push('url:' + u) },
    URLSearchParams, URL,
    navigator: { vibrate: (ms) => vib.push(ms) },
    openTxModal: (t) => calls.push('tx:' + t),
    openOrderModal: () => calls.push('order'),
    showPage: (p) => calls.push('page:' + p),
    D: { profile: { haptic: opts && opts.haptic } },
  };
  ctx.matchMedia = win.matchMedia;
  vm.runInNewContext(kode, ctx);
  return { win, calls, vib, ctx };
}

test('S3232: ?aksi=pengeluaran membuka modal pengeluaran dan membersihkan URL', () => {
  const r = jalankan('?aksi=pengeluaran');
  r.win.PwaAksi.jalankan();
  assert.ok(r.calls.includes('tx:expense'));
  assert.ok(r.calls.some((c) => c.startsWith('url:') && !/aksi=/.test(c)));
});

test('S3232: ?aksi=kasir membuka halaman Shop lalu order; aksi tak dikenal diabaikan', () => {
  const r = jalankan('?aksi=kasir');
  r.win.PwaAksi.jalankan();
  assert.deepEqual(r.calls.filter((c) => !c.startsWith('url:')), ['page:shop', 'order']);
  const x = jalankan('?aksi=hapus-semua');
  x.win.PwaAksi.jalankan();
  assert.deepEqual(x.calls, []);
});

test('S3232: getaran hanya untuk toast sukses, hormati reduced-motion dan pengaturan', () => {
  const r = jalankan('');
  r.win.kwHapticOk('Tersimpan ✓'); r.win.kwHapticOk('Gagal menyimpan'); r.win.kwHapticOk('✅ Transaksi disimpan');
  assert.equal(r.vib.length, 2);
  const m = jalankan('', { reduced: true }); m.win.kwHapticOk('Berhasil');
  assert.equal(m.vib.length, 0);
  const h = jalankan('', { haptic: false }); h.win.kwHapticOk('Berhasil');
  assert.equal(h.vib.length, 0);
});

test('S3232: manifest punya shortcuts yang valid, toast memanggil getaran, CSS sentuh ada', () => {
  const m = JSON.parse(read('manifest.json'));
  assert.equal(m.shortcuts.length, 3);
  for (const s of m.shortcuts) assert.match(s.url, /^\.\/app_production\.html\?aksi=(pengeluaran|pemasukan|kasir)$/);
  assert.match(read('modules/shared/format-tema.js'), /kwHapticOk\(msg\)/);
  assert.match(read('modern-ui-layer.css'), /prefers-reduced-motion: no-preference\) \{\s+html body\[data-theme\]\[data-theme\] \.btn, /);
});
