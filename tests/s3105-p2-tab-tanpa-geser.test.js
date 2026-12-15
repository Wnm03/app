'use strict';
// S3105 P2 — tab Pengaturan/Aset/Mobil tanpa geser horizontal + label Shop utuh. Murni CSS.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'docs/css-annotated/modern-ui-layer.annotated.css'), 'utf8');
const block = css.slice(css.indexOf('/* ===== S3105 P2'));

test('S3105: blok CSS ada dan memakai wrap tanpa mask/scroll', () => {
  assert.ok(block.length > 100);
  assert.match(block, /flex-wrap: wrap/);
  assert.match(block, /mask-image: none/);
  assert.match(block, /min-height: 44px/);
});
test('S3105: selektor menjangkau Pengaturan, Aset, Mobil tanpa bergantung pada .sw-hint-r', () => {
  for (const s of ['#page-settings .cn-tabs', '#page-aset > .cn-tabs', '#page-carnotes .cn-tabs'])
    assert.ok(block.includes(s), s);
  assert.doesNotMatch(block, /#page-(aset|carnotes)[^{]*sw-hint-r/);
});
test('S3105: Pengaturan 4 kolom (7 tab = 2 baris), breadcrumb ganda disembunyikan', () => {
  assert.match(block, /#page-settings \.cn-tabs > \.cn-tab \{ flex-basis: calc\(25% - 6px\)/);
  assert.match(block, /#page-settings > \.page-breadcrumb \{ display: none/);
});
test('S3105: label Shop tidak dipecah di tengah kata', () => {
  assert.match(block, /#page-shop \.cn-tabs\.prime-tabs > \.cn-tab \{ overflow-wrap: normal/);
  assert.match(block, /max-width: 380px/);
});
test('S3105: tombol tab Pengaturan tetap 7 (tidak ada fitur dihapus)', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  const keys = [...html.matchAll(/data-action="setSettingsTab" data-args='\["([a-z]+)"/g)].map((m) => m[1]);
  assert.deepEqual(keys, ['profil', 'keuangan', 'pengingat', 'notifbackup', 'keamanan', 'kepemilikan', 'diagnostik']);
});

test('S3105: kartu Pengaturan "Profil" diberi nama berbeda dari "Profil Pribadi" (isi/ID tidak berubah)', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const html = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    const i = html.indexOf('id="cardStgProfil"');
    assert.ok(i > 0, f);
    assert.ok(html.slice(i, i + 700).includes('Nama &amp; Gaji</span>') && html.slice(i, i + 700).includes('#i-user'), f);
    assert.ok(html.includes('id="sNama"') && html.includes('id="cardStgProfilPribadi"'), f);
  }
});

test('S3105: Shop — Modal Stok tersembunyi di Kasir juga sebelum atribut tab terpasang', () => {
  assert.match(css, /#page-shop:not\(\[data-active-shop-tab\]\) #shopModalStokCard \{ display: none; \}/);
  assert.match(css, /#page-shop\[data-active-shop-tab="kasir"\] #shopModalStokCard/);
});
