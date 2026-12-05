'use strict';
// S3134: subjenis Reksa Dana, selisih target per kelas, saran dana baru, pengingat, riwayat gabungan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
function load(investments, risk) {
  const D = { investments, investmentTx: [], assetAllocation: risk ? { risk } : {} };
  const ctx = { D, console, document: { getElementById: () => ({}) }, escapeHtml: (x) => String(x), fmt: (n) => String(n),
    sameId: (a, b) => String(a) === String(b), window: {}, todayStr: () => '2026-12-05' };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/investasi.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/aset-misc.js'), 'utf8').split('\n').slice(5, 27).join('\n') + '\nthis.ALOKASI_PRESETS=ALOKASI_PRESETS;', ctx);
  return { I: vm.runInContext('Investment', ctx), D };
}
const H = (o) => Object.assign({ id: 1, name: 'X', type: 'Emas', unit: 1, avgPrice: 100, currentPrice: 100, fundSource: 'sendiri' }, o);
const NOW = new Date('2026-12-05T00:00:00').getTime();

test('reksaSubType: eksplisit menang, tebakan dari nama, null = tak diketahui', () => {
  const { I } = load([]);
  assert.strictEqual(I.reksaSubType(H({ type: 'Reksa Dana', name: 'Schroder Dana Mantap Plus II', subType: 'Campuran' })), 'Campuran');
  assert.strictEqual(I.reksaSubType(H({ type: 'Reksa Dana', name: 'BNI AM Pasar Uang' })), 'Pasar Uang');
  assert.strictEqual(I.reksaSubType(H({ type: 'Reksa Dana', name: 'Foo Fund' })), null);
  assert.strictEqual(I.reksaSubType(H({ type: 'Emas' })), null);
});
test('updateHolding: subType hanya untuk Reksa Dana, tanggal divalidasi, kosong = hapus', () => {
  const { I } = load([H({ id: 1, type: 'Reksa Dana' }), H({ id: 2, type: 'Obligasi' })]);
  I.updateHolding(1, { subType: 'Pasar Uang', maturityDate: '2027-01-31', nextPayoutDate: 'rusak' });
  const h = I.getHolding(1);
  assert.strictEqual(h.subType, 'Pasar Uang');
  assert.strictEqual(h.maturityDate, '2027-01-31');
  assert.strictEqual(h.nextPayoutDate, undefined);
  I.updateHolding(2, { subType: 'Saham' });
  assert.strictEqual(I.getHolding(2).subType, undefined);
  I.updateHolding(1, { subType: '', maturityDate: '' });
  assert.strictEqual(I.getHolding(1).subType, undefined);
  assert.strictEqual(I.getHolding(1).maturityDate, undefined);
});
test('targetDrift: Reksa Dana Pasar Uang masuk RDPU, Campuran terbagi dua', () => {
  const { I } = load([H({ id: 1, type: 'Reksa Dana', name: 'A', subType: 'Pasar Uang', currentPrice: 600, avgPrice: 600 }),
    H({ id: 2, type: 'Reksa Dana', name: 'B', subType: 'Campuran', currentPrice: 400, avgPrice: 400 })], 'moderat');
  const rows = Object.fromEntries(I.targetDrift().rows.map((r) => [r.kelas, r.aktual]));
  assert.ok(Math.abs(rows['RDPU / Deposito'] - 60) < 0.01);
  assert.ok(Math.abs(rows['Reksadana Saham / Saham'] - 20) < 0.01);
  assert.ok(Math.abs(rows['Obligasi / Sukuk Ritel'] - 20) < 0.01);
});
test('newMoneyAdvice: hanya ke kelas kurang, total = nominal, tanpa profil = null', () => {
  const { I } = load([H({ id: 1, type: 'Emas', currentPrice: 1000, avgPrice: 1000 })], 'moderat');
  const r = I.newMoneyAdvice(1000);
  const sum = r.rows.reduce((s, x) => s + x.amount, 0);
  assert.ok(Math.abs(sum - 1000) <= r.rows.length);
  assert.ok(!r.rows.some((x) => x.kelas === 'Emas'));
  assert.strictEqual(load([H({})]).I.newMoneyAdvice(1000), null);
  assert.strictEqual(I.newMoneyAdvice(0), null);
});
test('upcomingEvents: jendela, terlewat, urut terdekat', () => {
  const { I } = load([H({ id: 1, name: 'ORI', type: 'Obligasi', maturityDate: '2026-12-20', nextPayoutDate: '2026-12-01' }),
    H({ id: 2, name: 'Depo', type: 'Deposito', maturityDate: '2027-06-01' })]);
  const e = I.upcomingEvents(30, NOW);
  assert.strictEqual(e.length, 2);
  assert.strictEqual(e[0].daysLeft, -4);
  assert.strictEqual(e[1].daysLeft, 15);
});
test('portfolioHistory: S3138 (#18) holding berriwayat <3 titik tidak menentukan jendela (dihitung datar), unit sekarang tetap', () => {
  const { I } = load([
    H({ id: 1, unit: 2, currentPrice: 130, priceHistory: [{ d: '2026-12-01', p: 100 }, { d: '2026-12-03', p: 110 }, { d: '2026-12-05', p: 130 }] }),
    H({ id: 2, unit: 1, currentPrice: 50, priceHistory: [{ d: '2026-12-02', p: 40 }, { d: '2026-12-05', p: 50 }] }),
    H({ id: 3, unit: 1, currentPrice: 10 })]);
  const ph = I.portfolioHistory();
  assert.strictEqual(ph[0].d, '2026-12-01');
  assert.strictEqual(ph.length, 3);
  assert.strictEqual(ph[0].p, 2 * 100 + 50 + 10); // holding 2 (2 titik) dihitung datar di harga kini sebelum titik pertamanya
  assert.strictEqual(ph[2].p, 2 * 130 + 50 + 10);
  assert.strictEqual(load([H({})]).I.portfolioHistory().length, 0);
});
test('dataHealth: Reksa Dana tanpa subjenis ditandai', () => {
  const { I } = load([H({ id: 1, type: 'Reksa Dana', name: 'Foo', purchaseDate: '2024-01-01', unit: 5 })]);
  assert.ok(I.dataHealth(NOW)[0].issues.some((x) => x.includes('Subjenis')));
});
