'use strict';
// S18-LOG-04 (harness h18-D; keputusan pemilik: default): kapasitas tak diketahui -> penanda kapasitasDiketahui:false,
// tanpa menambah nilai status (kontrak tiga nilai AMAN / HAMPIR_OVERLOAD / OVERLOAD tetap).
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const LE = () => loadSource(['modules/logistics/logistics-engine.js'], {
  OngkirCalc: { leg: (b, j, p) => (p > 0 ? (b * j) / p : 0) }, PriceReko: { roundNice: (v) => v }, estimateRpPerKm: () => null,
}, ['LogisticsEngine']).LogisticsEngine;

test('S18-LOG-04: kapasitas tak diketahui -> status tetap AMAN tetapi kapasitasDiketahui:false', () => {
  const d = LE().vehicleCapacityCheck({ totalBeratKg: 5000, totalVolumeM3: 20 });
  assert.strictEqual(d.status, 'AMAN');
  assert.strictEqual(d.percentUsed, null);
  assert.strictEqual(d.kapasitasDiketahui, false);
});

test('S18-LOG-04: kapasitas diketahui -> kapasitasDiketahui:true dan tiga status tetap benar', () => {
  const L = LE();
  const aman = L.vehicleCapacityCheck({ totalBeratKg: 10, kapasitasBeratKg: 100 });
  const hampir = L.vehicleCapacityCheck({ totalBeratKg: 90, kapasitasBeratKg: 100 });
  const over = L.vehicleCapacityCheck({ totalBeratKg: 150, kapasitasBeratKg: 100 });
  assert.deepStrictEqual([aman.status, hampir.status, over.status], ['AMAN', 'HAMPIR_OVERLOAD', 'OVERLOAD']);
  assert.ok([aman, hampir, over].every((x) => x.kapasitasDiketahui === true));
});

test('S18-LOG-04: tidak ada nilai status baru (hanya tiga nilai kontrak)', () => {
  const L = LE();
  const seen = new Set([
    L.vehicleCapacityCheck({}).status, L.vehicleCapacityCheck({ totalBeratKg: 1, kapasitasBeratKg: 100 }).status,
    L.vehicleCapacityCheck({ totalBeratKg: 85, kapasitasBeratKg: 100 }).status, L.vehicleCapacityCheck({ totalBeratKg: 101, kapasitasBeratKg: 100 }).status,
  ]);
  seen.forEach((v) => assert.ok(['AMAN', 'HAMPIR_OVERLOAD', 'OVERLOAD'].includes(v), v));
});

test('S18-LOG-04: deliverySummary() meneruskan penanda ke ringkasan', () => {
  const r = LE().deliverySummary({ jarak: 10, biayaPerKm: 1000, totalBeratKg: 500 });
  assert.strictEqual(r.statusKendaraan, 'AMAN');
  assert.strictEqual(r.kapasitasDiketahui, false);
  const r2 = LE().deliverySummary({ jarak: 10, biayaPerKm: 1000, totalBeratKg: 500, kapasitasBeratKg: 1000 });
  assert.strictEqual(r2.kapasitasDiketahui, true);
});
