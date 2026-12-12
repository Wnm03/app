'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const trx = read('modules/finance/transaksi.js');
const modals = read('modules/shared/modals.js');
const m25 = css.slice(css.indexOf('/* M25 '));

test('M25: blok CSS ada setelah M24 dan di akhir berkas, tema-netral', () => {
  assert.ok(css.indexOf('/* M24 ') > 0 && css.indexOf('/* M25 ') > css.indexOf('/* M24 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m25), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m25), 'tanpa [data-action]');
});

test('M25-1: Mobil BBM Ringkasan >=768px — periode & angka dulu, Fuel+Tren berdampingan, kartu lain selebar baris', () => {
  assert.ok(/@media \(min-width: 768px\)[\s\S]*#cnPeriodeWrap \{ order: -2; \}/.test(m25));
  assert.ok(/> \.bbm-stat-grid \{ order: -1; \}/.test(m25));
  assert.ok(/:not\(#fuelIntelWrap\):not\(#bbmTrendCard\) \{ grid-column: 1 \/ -1; \}/.test(m25));
  const tok = read('tokens.css');
  assert.ok(tok.includes('@media (min-width:768px) and (max-width:1279px)'), 'breakpoint grid 2 kolom di tokens.css berubah: sinkronkan M25-1');
});

test('M25-2: tombol KM/Katalog — kolom 96px, ikon di atas teks, kata tidak dipecah (>=700px)', () => {
  assert.ok(/@media \(min-width: 700px\)[\s\S]*repeat\(2, 96px\)/.test(m25));
  assert.ok(/\.cn-summary-action \{ flex-direction: column; gap: 3px; \}/.test(m25));
  assert.ok(/\.cn-summary-action span \{ overflow-wrap: normal; white-space: nowrap; \}/.test(m25));
});

test('M25-3: gauge BBM — tampilan 10px tetap, area ketuk diperluas via ::after (>=32px)', () => {
  assert.ok(/\.fuelcard-gauge \{ position: relative; \}/.test(m25));
  const m = m25.match(/\.fuelcard-gauge::after \{[^}]*inset: -(\d+)px 0;/);
  assert.ok(m && 10 + 2 * Number(m[1]) >= 32, 'tinggi area ketuk >= 32px');
  assert.ok(read('modules/vehicle/fuel-card.js').includes('role="button" tabindex="0" aria-label="Tap: koreksi estimasi BBM'));
});

test('M25-4: copy Pemilik Sumber Potongan mengikuti jenis transaksi; id & validasi tidak berubah', () => {
  assert.ok(modals.includes('id=\\"txDeductionOwnerLabel\\"') && modals.includes('id=\\"txDeductionOwnerHint\\"'));
  assert.ok(modals.includes('for=\\"txDeductionOwner\\">Pemilik Sumber Potongan</label>'), 'teks default pengeluaran tetap');
  assert.ok(/function updateTxDeductionOwnerCopy\(\)/.test(trx));
  assert.ok(/function setTxType\(t\)\{[\s\S]*?updateTxDeductionOwnerCopy\(\);\n\}/.test(trx));
  assert.ok(/wrap\.style\.display='block';\nupdateTxDeductionOwnerCopy\(\);/.test(trx));
});

test('M25-4: perilaku copy — pengeluaran tetap "dipotong", pemasukan "bertambah" tanpa kata potongan', () => {
  const els = { txDeductionOwnerLabel: { textContent: '' }, txDeductionOwnerHint: { textContent: '' } };
  const src = trx.slice(trx.indexOf('function updateTxDeductionOwnerCopy()'), trx.indexOf('function setTxType(t)'));
  const run = (type) => new Function('document', 'curTxType', src + '; updateTxDeductionOwnerCopy();')(
    { getElementById: (id) => els[id] }, type);
  run('expense');
  assert.match(els.txDeductionOwnerLabel.textContent, /Sumber Potongan/);
  assert.match(els.txDeductionOwnerHint.textContent, /dipotong 100%/);
  run('income');
  assert.ok(!/potong/i.test(els.txDeductionOwnerLabel.textContent + els.txDeductionOwnerHint.textContent));
  assert.match(els.txDeductionOwnerHint.textContent, /bertambah 100%/);
});
