'use strict';
// S3133: setEmasHaircut, priceAgeDays, dataHealth, portfolioCsv.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
function load(investments) {
  const D = { investments, investmentTx: [] };
  const ctx = { D, console, document: { getElementById: () => ({}) }, escapeHtml: (x) => String(x), fmt: (n) => String(n),
    sameId: (a, b) => String(a) === String(b), window: {}, todayStr: () => '2026-12-05' };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/investasi.js'), 'utf8'), ctx);
  return { I: vm.runInContext('Investment', ctx), D };
}
const NOW = new Date('2026-12-05T00:00:00').getTime();
const H = (o) => Object.assign({ id: 1, name: 'X', type: 'Emas', unit: 1, avgPrice: 100, currentPrice: 100, fundSource: 'sendiri' }, o);
test('setEmasHaircut: valid disimpan, invalid ditolak', () => {
  const { I, D } = load([H({ type: 'Emas', unit: 10, avgPrice: 100, currentPrice: 100 })]);
  assert.strictEqual(I.setEmasHaircut('12,5'), 12.5);
  assert.strictEqual(D.investSettings.emasHaircutPct, 12.5);
  assert.strictEqual(I.emasLikuidasi().haircutPct, 12.5);
  assert.strictEqual(I.setEmasHaircut(''), null);
  assert.strictEqual(I.setEmasHaircut(100), null);
  assert.strictEqual(I.setEmasHaircut(-1), null);
  assert.strictEqual(D.investSettings.emasHaircutPct, 12.5);
});
test('priceAgeDays dari priceUpdatedAt / priceHistory / kosong', () => {
  const { I } = load([]);
  assert.strictEqual(I.priceAgeDays({ priceUpdatedAt: '2026-12-01T00:00:00' }, NOW), 4);
  assert.strictEqual(I.priceAgeDays({ priceHistory: [{ d: '2026-11-25', p: 1 }] }, NOW), 10);
  assert.strictEqual(I.priceAgeDays({}, NOW), null);
});
test('dataHealth: tandai kripto unit=1, tanpa tanggal, tanpa harga otomatis, harga basi', () => {
  const { I } = load([
    H({ id: 1, name: 'BTC', type: 'Kripto' }),
    H({ id: 2, name: 'Emas OK', type: 'Emas', unit: 5, avgPrice: 90, currentPrice: 100, purchaseDate: '2024-01-01' }),
    H({ id: 3, name: 'ETH', type: 'Kripto', unit: 2, avgPrice: 1, currentPrice: 2, purchaseDate: '2024-01-01', autoPrice: { provider: 'crypto' }, priceUpdatedAt: '2026-11-01T00:00:00' }),
    H({ id: 4, name: 'TAO', type: 'Kripto', unit: 2, avgPrice: 1, currentPrice: 2, purchaseDate: '2024-01-01', autoPrice: { provider: 'crypto' }, priceError: 'limit' }),
  ]);
  const r = I.dataHealth(NOW);
  const by = (n) => r.find((x) => x.name === n);
  assert.ok(by('BTC').issues.length === 3);
  assert.strictEqual(by('Emas OK'), undefined);
  assert.ok(by('ETH').issues[0].includes('34 hari'));
  assert.ok(by('TAO').issues[0].includes('gagal'));
});
test('portfolioCsv: header, baris, kutip koma, baris XIRR', () => {
  const { I } = load([H({ id: 1, name: 'Kalung, 750', unit: 10, avgPrice: 100, currentPrice: 110, purchaseDate: '2024-01-01' })]);
  const lines = I.portfolioCsv(NOW).split('\n');
  assert.ok(lines[0].startsWith('Nama,Jenis,Unit'));
  assert.ok(lines[1].startsWith('"Kalung, 750",Emas,10,100,110,1100,1000,100,10.00,'));
  assert.ok(lines[lines.length - 1].startsWith('XIRR % per tahun'));
});
