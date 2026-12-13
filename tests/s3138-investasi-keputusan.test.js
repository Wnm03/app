'use strict';
// S3138: keputusan audit S3125–S3135 — #4 (XIRR/CAGR tak bermakna), #6 (BOM CSV), #9 (reset filter),
// #16 (restore tanpa investments), #18 (jendela grafik gabungan), #3/#17 (label), #8 (label tanggal), #25 (chip tabel).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');

function load(investments) {
  const D = { investments, investmentTx: [], assetAllocation: {} };
  const ctx = { D, console, document: { getElementById: () => ({}) }, escapeHtml: (x) => String(x), fmt: (n) => String(n),
    sameId: (a, b) => String(a) === String(b), window: {}, todayStr: () => '2026-12-05' };
  vm.createContext(ctx);
  vm.runInContext(read('modules/asset/investasi.js'), ctx);
  return { I: vm.runInContext('Investment', ctx), D };
}
const H = (o) => Object.assign({ id: 1, name: 'X', type: 'Emas', unit: 1, avgPrice: 100, currentPrice: 100, fundSource: 'sendiri' }, o);

test('#4: XIRR dengan harga kini = modal ditandai flat (tidak bermakna)', () => {
  const { I } = load([H({ unit: 10, avgPrice: 100, currentPrice: 100, purchaseDate: '2024-01-01' })]);
  const x = I.portfolioXirr();
  assert.strictEqual(x.flat, true);
});

test('#4: XIRR dengan untung nyata TIDAK flat', () => {
  const { I } = load([H({ unit: 10, avgPrice: 100, currentPrice: 150, purchaseDate: '2024-01-01' })]);
  const x = I.portfolioXirr();
  assert.strictEqual(x.flat, false);
  assert.ok(x.ratePct > 0);
});

test('#18: holding berriwayat <3 titik tidak menyempitkan/menghilangkan grafik gabungan', () => {
  const long = H({ id: 1, unit: 1, currentPrice: 130, priceHistory: [{ d: '2026-11-01', p: 100 }, { d: '2026-11-15', p: 110 }, { d: '2026-12-05', p: 130 }] });
  const short = H({ id: 2, unit: 1, currentPrice: 50, priceHistory: [{ d: '2026-12-04', p: 48 }, { d: '2026-12-05', p: 50 }] });
  const ph = load([long, short]).I.portfolioHistory();
  assert.strictEqual(ph.length, 3);
  assert.strictEqual(ph[0].d, '2026-11-01'); // jendela tetap dari holding berriwayat cukup
  const onlyShort = load([short]).I.portfolioHistory();
  assert.strictEqual(onlyShort.length, 0);
});

test('#6: ekspor CSV diawali BOM UTF-8; #9: _anyFilterActive + reset urutan; #3/#17/#8 label', () => {
  const src = read('modules/asset/investasi-list-view.js');
  assert.match(src, /const csv = '\\uFEFF' \+ Investment\.portfolioCsv\(\)/);
  assert.match(src, /_anyFilterActive\(\)/);
  assert.match(src, /onFilterResetAll\(\) \{\s*InvestmentListUI\.sortKey = '';/);
  assert.match(src, /\(porsi Anda\)/);
  assert.match(src, /di luar porto Anda/);
  assert.match(src, /tidak ditandai zakatable/);
  assert.match(src, /Kupon\/dividen berikut</);
  assert.match(src, /XIRR belum bermakna/);
});

test('#16: restore tanpa kunci investments memberi tahu bahwa holding dipertahankan', () => {
  const src = read('modules/shared/backup-restore.js');
  assert.match(src, /Backup ini tidak memuat Investasi/);
});

test('#25: tabel desktop Uang menampilkan chip Catatan saja', () => {
  const src = read('modules/finance/tx-list-cashflow.js');
  const fn = src.slice(src.indexOf('function txTableRowHTML'), src.indexOf('function txTableHTML'));
  assert.match(fn, /!isCashEffective\(t\)\?' <span class="acc-chip">📝 Catatan saja<\/span>'/);
});

test('Porsi per Pemilik: persen diformat maks 1 desimal (bukan 83.86465934423394%)', () => {
  const src = read('modules/finance/filter-laporan.js');
  assert.match(src, /\(\$\{\+\(Number\(o\.porsi\)\|\|0\)\.toFixed\(1\)\}%\): Modal/);
});
