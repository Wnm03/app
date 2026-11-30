'use strict';
// S18-LOG-03 (harness h18-C; keputusan pemilik: default): optimizeRoute menjumlahkan biaya jalan PENUH per leg, bukan per-pcs.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const LE = (extra = {}) => loadSource(['modules/logistics/logistics-engine.js'], Object.assign({
  OngkirCalc: { leg(b, j, p) { const rp = parseFloat(b) || 0, km = parseFloat(j) || 0, n = parseFloat(p) || 0; return n <= 0 ? 0 : (rp * km) / n; } },
  PriceReko: { roundNice: (v) => v },
  estimateRpPerKm: (id) => (id === 'v1' ? { rpPerKm: 500, kmPerLiter: 10, avgHarga: 5000 } : null),
}, extra), ['LogisticsEngine']).LogisticsEngine;

test('S18-LOG-03: stop A 10km/10pcs + B 20km/1pcs -> totalOngkir 20000 (biaya jalan penuh 20km x 1000), bukan 11000', () => {
  const r = LE().optimizeRoute({ stops: [{ name: 'A', km: 10, pcs: 10 }, { name: 'B', km: 20, pcs: 1 }], biayaPerKm: 1000, vehicleId: 'v1' });
  assert.strictEqual(r.totalKm, 20);
  assert.strictEqual(r.totalOngkir, 20000);
  assert.strictEqual(r.order[0].legOngkir, 10000);
  assert.strictEqual(r.order[0].legOngkirPerPcs, 1000, 'rincian per-pcs tetap tersedia');
  assert.strictEqual(r.order[1].legOngkir, 10000);
  assert.strictEqual(r.totalBiayaBBM, 10000, 'BBM 20km x 500');
  assert.strictEqual(r.profitKasar, 10000);
});

test('S18-LOG-03: kontrol — tanpa pcs (default 1) total tetap 20000', () => {
  const r = LE().optimizeRoute({ stops: [{ name: 'A', km: 10 }, { name: 'B', km: 20 }], biayaPerKm: 1000 });
  assert.strictEqual(r.totalOngkir, 20000);
});

test('S18-LOG-03: hasil tidak bergantung pada jumlah pcs per stop (biaya jalan fisik sama)', () => {
  const a = LE().optimizeRoute({ stops: [{ name: 'A', km: 10, pcs: 1 }, { name: 'B', km: 20, pcs: 1 }], biayaPerKm: 1000 }).totalOngkir;
  const b = LE().optimizeRoute({ stops: [{ name: 'A', km: 10, pcs: 50 }, { name: 'B', km: 20, pcs: 3 }], biayaPerKm: 1000 }).totalOngkir;
  assert.strictEqual(a, 20000);
  assert.strictEqual(b, 20000);
});

test('S18-LOG-03: tanpa OngkirCalc (fallback) juga biaya jalan penuh, tidak dikalikan pcs', () => {
  const r = LE({ OngkirCalc: undefined }).optimizeRoute({ stops: [{ name: 'A', km: 10, pcs: 10 }, { name: 'B', km: 20, pcs: 1 }], biayaPerKm: 1000 });
  assert.strictEqual(r.totalOngkir, 20000);
});
