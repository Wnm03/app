'use strict';
// S2923 — ambang segmen ganjil (30%) & toleransi liter-vs-biaya (10%) bisa diatur di Pengaturan, default tetap.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ITEMS = ['pertalite', 'pertamax'].map((key) => ({ key }));
function load(D, extra) {
  return loadSource(['modules/finance/tx-bbm.js'], Object.assign({ D, uid: () => 'x', FuelPriceRef: { ITEMS }, save() { D._saved = (D._saved || 0) + 1; } }, extra || {}));
}
// 7 segmen konsisten 55 km/L (220 km / 4 L) + 1 segmen menyimpang +20% (264 km / 4 L = 66 km/L) di km 3000.
function logs(devKm) {
  const out = [];
  let km = 1000;
  for (let i = 0; i < 7; i++) { out.push({ id: 'h' + i, vehicleId: 'v1', date: '2026-0' + (i + 1) + '-10', km, liter: 4, fullTank: true }); km += 220; }
  out.push({ id: 'dev', vehicleId: 'v1', date: '2026-08-10', km: km - 220 + devKm, liter: 4, fullTank: true });
  return out;
}

test('s2923 default tetap 30% / 10% saat field belum pernah diisi (D.profile kosong atau tanpa D.profile)', () => {
  const a = load({ profile: {}, bbmLogs: [] });
  assert.equal(a.getFuelSegDeviationPct(), 30);
  assert.equal(a.getFuelSegDeviation(), 0.3);
  assert.equal(a.getFuelLiterCostTolerancePct(), 10);
  assert.equal(a.getFuelLiterCostTolerance(), 0.1);
  const b = load({ bbmLogs: [] }); // tanpa D.profile -> aman, tidak throw
  assert.equal(b.getFuelSegDeviationPct(), 30);
  assert.equal(b.getFuelLiterCostTolerancePct(), 10);
  assert.equal(b.setFuelSegDeviationPct(50), 30);
});

test('s2923 setter: simpan di D.profile, validasi rentang, nilai invalid -> default', () => {
  const D = { profile: {}, bbmLogs: [] };
  const c = load(D);
  assert.equal(c.setFuelSegDeviationPct('45'), 45);
  assert.equal(D.profile.fuelSegDeviationPct, 45);
  assert.equal(c.getFuelSegDeviation(), 0.45);
  assert.equal(c.setFuelSegDeviationPct(4), 30, 'di bawah 5 -> default');
  assert.equal(c.setFuelSegDeviationPct(91), 30, 'di atas 90 -> default');
  assert.equal(c.setFuelSegDeviationPct(''), 30);
  assert.equal(c.setFuelLiterCostTolerancePct('25'), 25);
  assert.equal(D.profile.fuelLiterCostTolerancePct, 25);
  assert.equal(c.setFuelLiterCostTolerancePct(0), 10, 'di bawah 1 -> default');
  assert.equal(c.setFuelLiterCostTolerancePct(51), 10, 'di atas 50 -> default');
  assert.equal(c.setFuelLiterCostTolerancePct('abc'), 10);
  // nilai korup di profile (string/NaN/di luar rentang) dibaca sebagai default
  D.profile.fuelSegDeviationPct = '30'; assert.equal(c.getFuelSegDeviationPct(), 30);
  D.profile.fuelSegDeviationPct = NaN; assert.equal(c.getFuelSegDeviationPct(), 30);
  D.profile.fuelLiterCostTolerancePct = 999; assert.equal(c.getFuelLiterCostTolerancePct(), 10);
});

test('s2923 listFuelSuspectSegments mengikuti ambang: segmen +20% ganjil di 15%, tidak di 30% (default) / 45%', () => {
  const D = { profile: {}, bbmLogs: logs(264) };
  const c = load(D);
  assert.equal(c.listFuelSuspectSegments('v1').length, 0, 'default 30% -> +20% belum ganjil');
  c.setFuelSegDeviationPct(15);
  const r = c.listFuelSuspectSegments('v1');
  assert.equal(r.length, 1);
  assert.equal(r[0].endId, 'dev');
  c.setFuelSegDeviationPct(45);
  assert.equal(c.listFuelSuspectSegments('v1').length, 0);
});

test('s2923 default menghasilkan perilaku identik S2920/S2922: segmen +60% ganjil di 30%', () => {
  const c = load({ profile: {}, bbmLogs: logs(352) }); // 352/4 = 88 km/L = +60%
  assert.equal(c.listFuelSuspectSegments('v1').length, 1);
});

test('s2923 checkFuelSegmentAnomaly-style check & analyzeFuelLogChangeImpact memakai ambang aktif', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/tx-bbm.js'), 'utf8');
  assert.ok(!/>FUEL_SEG_DEVIATION\b/.test(src), 'tidak ada pembanding yang masih hardcode konstanta');
  assert.ok(!/>FUEL_LITER_COST_TOLERANCE\b/.test(src));
  assert.equal((src.match(/getFuelSegDeviation\(\)/g) || []).length >= 2, true);
});

test('s2923 checkFuelLiterCostMismatch mengikuti toleransi aktif (biaya 100000 / 10000 = 10 L expected)', () => {
  const D = { profile: {}, bbmLogs: [] };
  const c = load(D);
  const o = (liter) => ({ liter, cost: 100000, harga: 10000 });
  assert.equal(c.checkFuelLiterCostMismatch(o(11.5)).mismatch, true, 'selisih 15% > 10% default');
  assert.equal(c.checkFuelLiterCostMismatch(o(10.5)).mismatch, false, '5% <= 10%');
  c.setFuelLiterCostTolerancePct(20);
  assert.equal(c.checkFuelLiterCostMismatch(o(11.5)).mismatch, false, '15% <= 20%');
  assert.equal(c.checkFuelLiterCostMismatch(o(13)).mismatch, true, '30% > 20%');
  c.setFuelLiterCostTolerancePct(2);
  assert.equal(c.checkFuelLiterCostMismatch(o(10.5)).mismatch, true, '5% > 2%');
});

test('s2923 hook Pengaturan: input ada di index.html, autosave menyimpan, render mengisi', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const id of ['sFuelSegDeviation', 'sFuelLiterCostTol']) {
    const m = html.match(new RegExp('<input[^>]*id="' + id + '"[^>]*>'));
    assert.ok(m, id + ' ada');
    assert.ok(/data-oninput="autoSaveProfile"/.test(m[0]), id + ' autosave via data-oninput (patuh CSP, tanpa inline handler)');
    assert.ok(!/\son(input|change|click)=/.test(m[0]));
  }
  const prof = fs.readFileSync(path.join(root, 'modules/shared/profil-pengaturan.js'), 'utf8');
  assert.ok(/getElementById\('sFuelSegDeviation'\)[\s\S]*setFuelSegDeviationPct\(/.test(prof));
  assert.ok(/getElementById\('sFuelLiterCostTol'\)[\s\S]*setFuelLiterCostTolerancePct\(/.test(prof));
  const render = fs.readFileSync(path.join(root, 'modules/shared/modules-render-b.js'), 'utf8');
  assert.ok(/sFuelSegDeviation[\s\S]*getFuelSegDeviationPct/.test(render));
  assert.ok(/sFuelLiterCostTol[\s\S]*getFuelLiterCostTolerancePct/.test(render));
});
