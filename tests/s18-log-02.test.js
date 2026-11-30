'use strict';
// S18-LOG-02 (harness h18-B; keputusan pemilik: default): ongkir = biaya pengiriman, dikurangkan SEKALI; BBM/operasional yang
// sudah ada di dalam ongkir tidak dikurangkan lagi di deliverySummary().
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const LE = () => loadSource(['modules/logistics/logistics-engine.js'], {
  OngkirCalc: { leg(b, j, p) { const rp = parseFloat(b) || 0, km = parseFloat(j) || 0, n = parseFloat(p) || 0; return n <= 0 ? 0 : (rp * km) / n; } },
  PriceReko: { roundNice: (v) => v }, estimateRpPerKm: () => null,
}, ['LogisticsEngine']).LogisticsEngine;

const BASE = { jarak: 100, biayaPerKm: 1000, konsumsiKmPerLiter: 10, hargaBBM: 10000, totalPenjualan: 1000000 };

test('S18-LOG-02: BBM 100000 sudah di dalam ongkir 200000 -> profit 800000 (bukan 700000)', () => {
  const r = LE().deliverySummary(Object.assign({ diskon: 0, marginPct: 0 }, BASE));
  assert.strictEqual(r.estimasiBBM.biayaBBM, 100000);
  assert.strictEqual(r.ongkir.subtotal, 200000);
  assert.strictEqual(r.profit.profitBersih, 800000);
  assert.strictEqual(r.profit.biayaBBM, 100000, 'rincian BBM tetap dilaporkan (informasi)');
  assert.strictEqual(r.profit.ongkirSudahMemuatBiaya, true);
});

test('S18-LOG-02: biaya sopir/operasional lain juga tidak terhitung dua kali', () => {
  const r = LE().deliverySummary(Object.assign({ marginPct: 0, biayaSopir: 50000, biayaOperasionalLain: 20000 }, BASE));
  assert.strictEqual(r.ongkir.totalOngkir, 270000); // jarak 100000 + BBM 100000 + sopir 50000 + operasional 20000
  assert.strictEqual(r.profit.profitBersih, 1000000 - 270000);
});

test('S18-LOG-02: margin tarif dengan definisi tunggal -> ongkir 300000, profit 700000 (margin bagian dari ongkir, bukan BBM ganda)', () => {
  const r = LE().deliverySummary(Object.assign({ marginPct: 50 }, BASE));
  assert.strictEqual(r.ongkir.totalOngkir, 300000);
  assert.strictEqual(r.profit.profitBersih, 700000);
});

test('S18-LOG-02: kontrol — profitCalculator() langsung dengan komponen terpisah tetap perilaku lama', () => {
  const p = LE().profitCalculator({ totalPenjualan: 1000000, diskon: 0, ongkir: 100000, biayaBBM: 100000, biayaOperasional: 50000 });
  assert.strictEqual(p.profitBersih, 750000);
  assert.strictEqual(p.ongkirSudahMemuatBiaya, false);
});
