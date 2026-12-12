'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const html = read('index.html');
const m20 = css.slice(css.indexOf('/* M20 '));

test('M20–M22: blok CSS ada, urut, di akhir berkas', () => {
  const a = css.indexOf('/* M20 '), b = css.indexOf('/* M21 '), c = css.indexOf('/* M22 ');
  assert.ok(a > 0 && b > a && c > b);
  assert.ok(css.indexOf('/* M19 ') < a);
});

test('M20–M22: tema-netral, tanpa [data-action], tanpa position:relative pada acc-card-edit/del', () => {
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m20), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m20), 'tanpa [data-action]');
  assert.ok(!/\.acc-card-(edit|del)[^{]*\{[^}]*position:\s*relative/.test(m20));
});

test('M20: variabel domain mengikuti aksen tema (4 varian domain)', () => {
  for (const d of ['pwa-domain-page', 'pwa-domain-shop', 'pwa-domain-car', 'pwa-domain-tax']) {
    assert.ok(m20.includes('.pwa-domain-page.' + d), d);
  }
  assert.ok(/--domain-accent:\s*var\(--accent\)/.test(m20));
  assert.ok(/--domain-soft:\s*var\(--accent-soft\)/.test(m20));
  assert.ok(/\.btn-primary[^{]*\{\s*color:\s*var\(--on-accent\)\s*!important/.test(m20));
});

test('--on-accent terdefinisi di empat tema', () => {
  const st = read('docs/css-annotated/styles.annotated.css');
  for (const t of ['dark', 'graphite', 'light', 'modern']) assert.ok(st.includes(`[data-theme="${t}"]`) && /--on-accent/.test(st));
});

test('M21: kontras — Graphite chip/tombol aktif memakai --text; badge & teks aksen memakai color-mix', () => {
  assert.ok(/\[data-theme="graphite"\] \.chip-btn\.active[\s\S]{0,300}color:\s*var\(--text\)\s*!important/.test(css));
  assert.ok(/\[data-theme="graphite"\] \.btn-primary \{[^}]*color:\s*var\(--text\)\s*!important/.test(css));
  assert.ok(/\.stat-val\.orange[^{]*\{\s*color:\s*color-mix\(in srgb, var\(--accent4\) 80%, var\(--text\)\)\s*!important/.test(css));
  assert.ok(/\.dashhub-analytics-badge\s*\{\s*color:\s*var\(--on-accent\)\s*!important/.test(css));
});

test('Token terkunci: light --accent4 tetap #9a5a22; graphite --accent4 #a3a9b1', () => {
  const st = read('docs/css-annotated/styles.annotated.css');
  assert.ok(st.includes('--accent4:#9a5a22'));
  assert.ok(st.includes('--accent4:#a3a9b1'));
  assert.ok(!st.includes('--accent4:#9298a0'));
});

test('M22: area sentuh diperluas lewat ::after / min-size', () => {
  assert.ok(/\.findash-card-sub-link::after\s*\{[^}]*inset:\s*-8px/.test(m20));
  assert.ok(/\.fuelcard-gauge::after/.test(m20));
  assert.ok(/\.budget-del-btn\s*\{\s*min-width:\s*40px;\s*min-height:\s*40px/.test(m20));
  assert.ok(/min-width:\s*32px;\s*min-height:\s*32px/.test(m20));
});

test('Terjemahan: label Inggris diganti, id/handler tetap', () => {
  assert.ok(!html.includes('>WORKSPACE<') && html.includes('>RUANG KERJA<'));
  assert.ok(html.includes('Simpan JSON Pemulihan') && html.includes('data-action="downloadS2013RestoreDiagnostic"'));
  assert.ok(html.includes('(DP Pelanggan)') && html.includes('Dasbor Kendaraan') && html.includes('>Portofolio Aset<') && html.includes('>Perawatan Aset<'));
  const vip = read('modules/vehicle/vehicle-insight-presenter.js');
  assert.ok(vip.includes("'Pengingat Aktif") && !vip.includes("'Reminder Aktif"));
});
