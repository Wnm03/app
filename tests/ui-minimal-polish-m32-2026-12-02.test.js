'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const m32 = css.slice(css.indexOf('/* M32 '));

test('M32: blok CSS ada setelah M31 dan di akhir berkas, tema-netral, ada komentar rollback', () => {
  assert.ok(css.indexOf('/* M32 ') > css.indexOf('/* M31 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m32), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m32), 'tanpa [data-action]');
  assert.ok(/hapus blok ini/.test(m32.split('\n')[0]));
});

test('M32-1: baris ber-aksi kartu "Alur Bisnis" tinggi minimal 32px (18px pada >=600px sebelumnya); markup tidak berubah', () => {
  assert.ok(/#businessFlowBody \.u-pointer \{ min-height: 32px; display: flex; align-items: center; \}/.test(m32));
  assert.ok(/businessFlowBody/.test(read('index.html')));
});

test('M32-2: <summary class="u-pointer"> tinggi minimal 32px (31px sebelumnya); markup tidak berubah', () => {
  assert.ok(/\.page summary\.u-pointer \{ min-height: 32px; box-sizing: border-box; \}/.test(m32));
  assert.ok(/<summary[^>]*u-pointer/.test(read('index.html') + read('modules/shared/modules-render.js') + read('modules/finance/transaksi.js') + read('modules/asset/aset.js') + read('modules/asset/aset-misc.js') + read('modules/shared/modals.js')));
});

test('M32-3: header kartu boleh membungkus pada teks besar (Tagihan, Piutang & Utang, .u-flex.u-gap6.u-aic); aturan S2638 nowrap ditimpa; markup tidak berubah', () => {
  assert.ok(/\.card-title > \.u-flex\.u-gap6\.u-aic, #keuanganTab-utangpiutang \.card-title > \.u-flexc8, html body\[data-theme\] #keuanganTab-tagihan \.card-title > \.u-flex \{ flex-wrap: wrap; justify-content: flex-end; \}/.test(m32));
  assert.ok(/@media \(max-width:320px\)\{ html body\[data-theme\] #keuanganTab-tagihan \.card-title > \.u-flex \{ margin-left: 0; margin-right: -2px; \} \}/.test(m32));
  assert.ok(css.indexOf('#keuanganTab-tagihan .card-title > .u-flex{margin-left:auto;flex-wrap:nowrap}') < css.indexOf('/* M32 '), 'S2638 nowrap ada sebelum M32 (M32 menang urutan)');
  const html = read('index.html');
  assert.ok(/keuanganTab-tagihan/.test(html) && /keuanganTab-utangpiutang/.test(html));
});
