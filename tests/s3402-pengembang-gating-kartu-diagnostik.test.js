'use strict';
// S3402: alat pengembang (Debug Console + 3 tes) disembunyikan di Pengaturan > Diagnostik kecuali mode pengembang,
// dan tidak muncul di pencarian Hub. Mode pengembang dinyalakan dengan ketuk "Versi build" 7x.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');
const root = path.join(__dirname, '..');
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('index.html: 4 kartu alat pengembang bertanda data-dev-tool, kartu berguna TIDAK', () => {
  const html = rd('index.html');
  const g6 = html.slice(html.indexOf('id="stgGroup6"'));
  const tandai = (marker) => {
    const j = g6.indexOf(marker);
    assert.ok(j > 0, marker + ' hilang');
    const k = Math.max(g6.lastIndexOf('<div class="card "', j), g6.lastIndexOf('<div class="card card-collapse', j), g6.lastIndexOf('<div class="card"', j));
    return /data-dev-tool="1"/.test(g6.slice(k, g6.indexOf('>', k)));
  };
  assert.ok(tandai('id="btnToggleDebugConsole"'), 'Debug Console harus dev-only');
  assert.ok(tandai('id="selfTestResults"'), 'Tes Otomatis harus dev-only');
  assert.ok(tandai('id="navSmokeResults"'), 'Tes Navigasi harus dev-only');
  assert.ok(tandai('id="modalSweepResults"'), 'Tes Modal harus dev-only');
  // kontrol negatif: kartu yang berguna untuk pengguna biasa tetap tampil
  assert.ok(!tandai('id="fileSizeCurrent"'), 'Ukuran File jangan dev-only');
  assert.ok(!tandai('id="cardStgErrorLogBody"'), 'Log Error jangan dev-only');
  assert.ok(!tandai('id="cardStgCekKesehatanDataBody"'), 'Cek Kesehatan Data jangan dev-only');
  assert.equal((html.match(/data-dev-tool="1"/g) || []).length, 4);
});

test('app_production.html (cermin) memuat tanda yang sama', () => {
  assert.equal((rd('app_production.html').match(/data-dev-tool="1"/g) || []).length, 4);
});

test('renderSettings menyembunyikan kartu dev-only memakai isDevMode()', () => {
  const src = rd('modules/shared/modules-render-b.js');
  assert.ok(/isDevMode\(\)/.test(src) && /#stgGroup6 \[data-dev-tool\]/.test(src));
});

test('registry: stg-debug & stg-selftest devOnly; stg-about & stg-diagnostik-versi tidak', () => {
  const ctx = loadSource(['modules/dashboard-hub/dashboard-hub-registry.js'], {}, ['FEATURE_REGISTRY']);
  const all = ctx.FEATURE_REGISTRY.flatMap((c) => c.features || []);
  const by = (k) => all.find((f) => f.key === k);
  assert.equal(by('stg-debug').devOnly, true);
  assert.equal(by('stg-selftest').devOnly, true);
  assert.ok(!by('stg-about').devOnly);
  assert.ok(!by('stg-diagnostik-versi').devOnly);
  assert.equal(all.length, 64, 'jumlah kartu registry tidak boleh berubah');
});

test('pencarian Hub: devOnly disembunyikan di mode biasa, muncul di mode pengembang', () => {
  const files = ['modules/dashboard-hub/dashboard-hub-registry.js', 'modules/dashboard-hub/dashboard-hub-search.js'];
  const biasa = loadSource(files, { isDevMode: () => false }, ['FEATURE_REGISTRY', 'dashHubSearchFeatures']);
  assert.ok(!biasa.dashHubSearchFeatures('debug', biasa.FEATURE_REGISTRY).some((r) => r.key === 'stg-debug'));
  assert.ok(!biasa.dashHubSearchFeatures('self-test', biasa.FEATURE_REGISTRY).some((r) => r.key === 'stg-selftest'));
  assert.ok(biasa.dashHubSearchFeatures('tentang', biasa.FEATURE_REGISTRY).some((r) => r.key === 'stg-about'));
  const dev = loadSource(files, { isDevMode: () => true }, ['FEATURE_REGISTRY', 'dashHubSearchFeatures']);
  assert.ok(dev.dashHubSearchFeatures('debug', dev.FEATURE_REGISTRY).some((r) => r.key === 'stg-debug'));
  // tanpa isDevMode sama sekali (konteks tes lama) -> dianggap bukan dev, tidak error
  const tanpa = loadSource(files, {}, ['FEATURE_REGISTRY', 'dashHubSearchFeatures']);
  assert.ok(!tanpa.dashHubSearchFeatures('debug', tanpa.FEATURE_REGISTRY).some((r) => r.key === 'stg-debug'));
});

function sandboxKetuk({ stored = null, devAktifLain = false } = {}) {
  const store = new Map(); if (stored) store.set('kw_dev', stored);
  const toasts = []; let t = 1000, renders = 0;
  const ctx = loadSource(['modules/shared/debug-console.js'], {
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
    toast: (m) => toasts.push(m),
    isDevMode: () => devAktifLain || store.get('kw_dev') === '1',
    renderSettings: () => { renders++; },
    Date: { now: () => t },
  }, ['tapBuildVersionForDev']);
  return { ctx, store, toasts, renders: () => renders, ketuk: (n, jeda = 300) => { for (let i = 0; i < n; i++) { t += jeda; ctx.tapBuildVersionForDev(); } }, tunggu: (ms) => { t += ms; } };
}

test('ketuk 6x tidak mengaktifkan; ketuk ke-7 mengaktifkan kw_dev dan render ulang', () => {
  const s = sandboxKetuk();
  s.ketuk(6);
  assert.equal(s.store.get('kw_dev'), undefined);
  assert.equal(s.toasts.length, 0);
  s.ketuk(1);
  assert.equal(s.store.get('kw_dev'), '1');
  assert.equal(s.renders(), 1);
  assert.ok(/diaktifkan/.test(s.toasts[0]));
});

test('jeda >2 detik mengulang hitungan', () => {
  const s = sandboxKetuk();
  s.ketuk(5); s.tunggu(2500); s.ketuk(5);
  assert.equal(s.store.get('kw_dev'), undefined);
  s.ketuk(2);
  assert.equal(s.store.get('kw_dev'), '1');
});

test('ketuk 7x lagi saat aktif dari kw_dev mematikannya', () => {
  const s = sandboxKetuk({ stored: '1' });
  s.ketuk(7);
  assert.equal(s.store.has('kw_dev'), false);
  assert.ok(/dimatikan/.test(s.toasts[0]));
  assert.equal(s.renders(), 1);
});

test('dev aktif karena ?dev=1/localhost/file:// tidak diubah, hanya diberi tahu', () => {
  const s = sandboxKetuk({ devAktifLain: true });
  s.ketuk(7);
  assert.equal(s.store.has('kw_dev'), false);
  assert.ok(/aktif/.test(s.toasts[0]));
  assert.equal(s.renders(), 0);
});

test('baris Versi build bisa dijangkau keyboard/pembaca layar (role + tabindex + aria-label)', () => {
  const html = rd('index.html');
  assert.ok(/data-action="tapBuildVersionForDev" role="button" tabindex="0" aria-label="[^"]+">Versi build:/.test(html));
});
