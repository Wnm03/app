'use strict';
// S2921 — (5) peringatan liter vs biaya ÷ harga, (3) isi massal jenis BBM kosong dari catatan tetangga.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const ITEMS = ['pertalite', 'pertamax', 'pertamaxTurbo', 'pertaminaDex', 'dexlite', 'solar'].map((key) => ({ key }));
function load(D, extra) {
  return loadSource(['modules/finance/tx-bbm.js'], Object.assign({ D, uid: () => 'x', FuelPriceRef: { ITEMS }, save() { D._saved = (D._saved || 0) + 1; } }, extra || {}));
}

test('s2921 checkFuelLiterCostMismatch: cocok, tidak cocok, saran geser desimal, data kurang', () => {
  const c = load({ bbmLogs: [] });
  assert.equal(c.checkFuelLiterCostMismatch({ liter: 3.5, cost: 35000, harga: 10000 }).mismatch, false);
  assert.equal(c.checkFuelLiterCostMismatch({ liter: 3.6, cost: 35000, harga: 10000 }).mismatch, false, '2,9% masih wajar');
  const shift = c.checkFuelLiterCostMismatch({ liter: 47, cost: 47000, harga: 10000 });
  assert.equal(shift.mismatch, true);
  assert.equal(shift.suggestion, 4.7);
  const other = c.checkFuelLiterCostMismatch({ liter: 6, cost: 35000, harga: 10000 });
  assert.equal(other.mismatch, true);
  assert.equal(other.suggestion, null);
  assert.equal(c.checkFuelLiterCostMismatch({ liter: 3, cost: 0, harga: 10000 }).checked, false);
  assert.equal(c.checkFuelLiterCostMismatch({ liter: 3, cost: 30000, harga: NaN }).checked, false);
});

test('s2921 confirmFuelLiterCostMismatch: sinkron bila cocok, dialog bila tidak', async () => {
  let asked = 0;
  const mk = (ans) => load({ bbmLogs: [] }, { askConfirm: async () => { asked++; return ans; } });
  const ok = mk(true).confirmFuelLiterCostMismatch({ liter: 3.5, cost: 35000, harga: 10000 });
  assert.equal(typeof ok.then, 'undefined');
  assert.equal(ok.proceed, true);
  assert.equal(asked, 0);
  assert.equal((await mk(false).confirmFuelLiterCostMismatch({ liter: 47, cost: 47000, harga: 10000 })).proceed, false);
  assert.equal((await mk(true).confirmFuelLiterCostMismatch({ liter: 47, cost: 47000, harga: 10000 })).proceed, true);
  assert.equal(asked, 2);
});

test('s2921 planFuelJenisBackfill: isi hanya bila tetangga sepakat / satu sisi; beda -> dilewati', () => {
  const L = (id, date, km, jenis, v) => ({ id, vehicleId: v || 'v1', date, km, liter: 3, jenis });
  const D = { bbmLogs: [
    L(1, '2026-01-01', 100), // ujung awal: hanya tetangga sesudah (pertalite)
    L(2, '2026-01-10', 200, 'pertalite'),
    L(3, '2026-01-20', 300), // apit pertalite-pertalite
    L(4, '2026-01-30', 400, 'pertalite'),
    L(5, '2026-02-10', 500), // apit pertalite-pertamax -> lewati
    L(6, '2026-02-20', 600, 'pertamax'),
    L(7, '2026-03-01', 700), // ujung akhir: hanya sebelum (pertamax)
    L(8, '2026-01-05', 150, undefined, 'v2'), // kendaraan lain tanpa acuan -> lewati
  ] };
  const c = load(D);
  const plan = c.planFuelJenisBackfill();
  const got = Object.fromEntries(plan.changes.map((x) => [x.id, x.jenis]));
  assert.deepEqual(got, { 1: 'pertalite', 3: 'pertalite', 7: 'pertamax' });
  assert.equal(plan.skipped, 2);
  const before = JSON.stringify(D.bbmLogs.map((b) => [b.km, b.liter]));
  const done = c.applyFuelJenisBackfill();
  assert.equal(done.changes.length, 3);
  assert.equal(D.bbmLogs[0].jenis, 'pertalite');
  assert.equal(D.bbmLogs[4].jenis, undefined);
  assert.equal(JSON.stringify(D.bbmLogs.map((b) => [b.km, b.liter])), before);
  assert.equal(c.planFuelJenisBackfill().changes.length, 0, 'idempoten');
});

// ---- Integrasi BBM._saveInner ----
function saveEnv(fields, confirmAnswer) {
  const els = {};
  Object.keys(fields).forEach((id) => { els[id] = typeof fields[id] === 'boolean' ? { checked: fields[id] } : { value: fields[id] }; });
  const D = { vehicles: [{ id: 'v1', name: 'Vario', emoji: 'M' }], accounts: [{ id: 'a1', name: 'Cash' }], bbmLogs: [], transactions: [] };
  let asked = 0;
  const ctx = loadSource(['modules/finance/tx-bbm.js', 'car-notes.js'], {
    document: { getElementById: (id) => els[id] || null }, D, curVehicleId: 'v1', FuelPriceRef: { ITEMS },
    uid: (() => { let n = 9000; return () => (n += 1); })(), escapeHtml: (s) => String(s), resolveVehicleTxCategory: () => 'Transportasi',
    save() {}, closeModal() {}, toast() {}, renderCnTab() {}, renderDashboard() {}, renderKeuangan() {},
    askConfirm: async () => { asked++; return confirmAnswer; }, withSaveGuard: (k, m, fn) => fn(),
  }, ['BBM']);
  return { ctx, D, asked: () => asked };
}
const form = (o) => Object.assign({ bbmKm: '1000', bbmLiter: '3.5', bbmCost: '35000', bbmHarga: '10000', bbmSpbu: 'Bojong', bbmFull: true, bbmDate: '2026-08-10', bbmNote: '', bbmAcc: 'a1', bbmJenis: 'pertalite' }, o || {});

test('s2921 simpan BBM: liter cocok tersimpan sinkron; tidak cocok + "Periksa lagi" tidak tersimpan', async () => {
  const ok = saveEnv(form(), false);
  ok.ctx.BBM.editId = null;
  const p = ok.ctx.BBM._saveInner();
  assert.equal(ok.D.bbmLogs.length, 1, 'sinkron: tersimpan sebelum await');
  await p;
  const bad = saveEnv(form({ bbmLiter: '35' }), false);
  bad.ctx.BBM.editId = null;
  await bad.ctx.BBM._saveInner();
  assert.equal(bad.D.bbmLogs.length, 0);
  const force = saveEnv(form({ bbmLiter: '35' }), true);
  force.ctx.BBM.editId = null;
  await force.ctx.BBM._saveInner();
  assert.equal(force.D.bbmLogs.length, 1);
});
