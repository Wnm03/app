'use strict';
// S2919 — kualitas data BBM: (1) peringatan segmen ganjil saat simpan, (2) jenis BBM wajib + default dari
// catatan sebelumnya, (3) SPBU bersih (daftar favorit, bukan nama jenis BBM). Sumber: modules/finance/tx-bbm.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const ITEMS = ['pertalite', 'pertamax', 'pertamaxTurbo', 'pertaminaDex', 'dexlite', 'solar'].map((key) => ({ key, label: key }));
function load(D, extra) {
  let n = 5000;
  return loadSource(['modules/finance/tx-bbm.js'], Object.assign({ D, uid: () => String(n++), FuelPriceRef: { ITEMS }, save() { D._saved = (D._saved || 0) + 1; } }, extra || {}));
}
// 7 full-tank (km 1000..2320) yang konsisten 55 km/L (6 segmen historis).
function history(extra) {
  const logs = [];
  let km = 1000;
  for (let i = 0; i < 7; i++) {
    logs.push({ id: 'h' + i, vehicleId: 'v1', date: '2026-0' + (i + 1) + '-10', km, liter: 4.0, fullTank: true, jenis: 'pertalite', spbu: 'Bojong' });
    km += 220; // 220 km / 4 L = 55 km/L
  }
  return logs.concat(extra || []);
}

test('s2919: fuelJenisFromText & isFuelTypeSpbuName', () => {
  const c = load({ bbmLogs: [] });
  assert.equal(c.fuelJenisFromText('BBM Pertalite'), 'pertalite');
  assert.equal(c.fuelJenisFromText('Import: BBM Pertamax Turbo'), 'pertamaxTurbo');
  assert.equal(c.fuelJenisFromText('isi Dexlite'), 'dexlite');
  assert.equal(c.fuelJenisFromText('Pertamina Dex'), 'pertaminaDex');
  assert.equal(c.fuelJenisFromText('bojong'), null);
  assert.equal(c.isFuelTypeSpbuName('BBM Pertalite'), true);
  assert.equal(c.isFuelTypeSpbuName('Pertamax'), true);
  assert.equal(c.isFuelTypeSpbuName('Solar'), true);
  assert.equal(c.isFuelTypeSpbuName('Pertamina Borobudur'), false);
  assert.equal(c.isFuelTypeSpbuName('bambu runcing'), false);
  assert.equal(c.isFuelTypeSpbuName(''), false);
});

test('s2919: getSpbuFavorites — urut frekuensi, ejaan seragam, tanpa nama jenis BBM', () => {
  const D = { bbmLogs: [
    { spbu: 'BBM Pertalite', date: '2026-01-01' }, { spbu: 'BBM Pertalite', date: '2026-01-02' },
    { spbu: 'bambu runcing', date: '2026-01-03' }, { spbu: 'bambu runcing', date: '2026-01-04' }, { spbu: 'Bambu runcing', date: '2026-01-05' },
    { spbu: 'bojong', date: '2026-01-06' }, { spbu: '', date: '2026-01-07' },
  ] };
  const c = load(D);
  assert.deepEqual(Array.from(c.getSpbuFavorites()), ['Bambu Runcing', 'Bojong']);
});

test('s2919: normalizeSpbuName — nama jenis BBM dikosongkan, ejaan mengikuti favorit', () => {
  const D = { bbmLogs: [{ spbu: 'Bambu Runcing' }, { spbu: 'Bambu Runcing' }] };
  const c = load(D);
  const a = c.normalizeSpbuName('  bambu   runcing ');
  assert.equal(a.name, 'Bambu Runcing');
  const b = c.normalizeSpbuName('BBM Pertalite');
  assert.equal(b.name, '');
  assert.equal(b.wasFuelType, true);
  assert.equal(b.jenis, 'pertalite');
  assert.equal(c.normalizeSpbuName('sawangan').name, 'Sawangan');
  assert.equal(c.normalizeSpbuName('Shell Selatan').name, 'Shell Selatan');
});

test('s2919: prepareFuelLogFields — jenis wajib; nama jenis di SPBU menurunkan jenis', () => {
  const c = load({ bbmLogs: [] });
  assert.equal(c.prepareFuelLogFields({ spbu: 'Bojong', jenis: '' }).ok, false);
  assert.equal(c.prepareFuelLogFields({ spbu: 'Bojong', jenis: 'bukan-jenis' }).ok, false);
  const ok = c.prepareFuelLogFields({ spbu: 'Bojong', jenis: 'pertamax' });
  assert.equal(ok.ok, true);
  assert.equal(ok.jenis, 'pertamax');
  const derived = c.prepareFuelLogFields({ spbu: 'BBM Pertalite', jenis: '' });
  assert.equal(derived.ok, true);
  assert.equal(derived.spbu, '');
  assert.equal(derived.jenis, 'pertalite');
  assert.equal(derived.notices.length, 1);
});

test('s2919: getDefaultFuelJenis — catatan terakhir kendaraan, lalu pilihan tersimpan', () => {
  const D = { bbmLogs: [
    { id: 'a', vehicleId: 'v1', date: '2026-01-01', km: 100, jenis: 'pertalite' },
    { id: 'b', vehicleId: 'v1', date: '2026-02-01', km: 200, jenis: 'pertamax' },
    { id: 'c', vehicleId: 'v2', date: '2026-03-01', km: 300, jenis: 'solar' },
    { id: 'd', vehicleId: 'v1', date: '2026-03-01', km: 400 },
  ], fuelPriceRef: { lastType: 'dexlite', lastTypeByVehicle: { v3: 'pertamaxTurbo' } } };
  const c = load(D);
  assert.equal(c.getDefaultFuelJenis('v1'), 'pertamax');
  assert.equal(c.getDefaultFuelJenis('v2'), 'solar');
  assert.equal(c.getDefaultFuelJenis('v3'), 'pertamaxTurbo');
  assert.equal(c.getDefaultFuelJenis('v9'), 'dexlite');
  assert.equal(c.getDefaultFuelJenis('v1', { beforeDate: '2026-01-15' }), 'pertalite');
  assert.equal(c.getDefaultFuelJenis('v1', { beforeDate: '2025-01-01' }), null);
  assert.equal(c.getDefaultFuelJenis('v1', { excludeId: 'b' }), 'pertalite');
});

test('s2919: analyzeFuelSegmentAnomaly — segmen wajar lolos, segmen ganjil ditandai', () => {
  const D = { bbmLogs: history() };
  const c = load(D);
  const base = { vehicleId: 'v1', date: '2026-08-10', fullTank: true };
  const okSeg = c.analyzeFuelSegmentAnomaly({ ...base, km: 2320 + 220, liter: 4.0 });
  assert.equal(okSeg.checked, true);
  assert.equal(okSeg.anomaly, false);
  // 679 km dengan 4,7 L ~ 144 km/L (kasus 14 Feb 2026 di backup): terlalu tinggi
  const high = c.analyzeFuelSegmentAnomaly({ ...base, km: 2320 + 679, liter: 4.7 });
  assert.equal(high.anomaly, true);
  assert.equal(high.direction, 'tinggi');
  assert.ok(high.kmpl > 140 && high.kmpl < 148);
  // 59 km dengan 4,5 L ~ 13 km/L: terlalu rendah
  const low = c.analyzeFuelSegmentAnomaly({ ...base, km: 2320 + 59, liter: 4.5 });
  assert.equal(low.anomaly, true);
  assert.equal(low.direction, 'rendah');
  // deviasi 20% masih wajar (ambang 30%)
  assert.equal(c.analyzeFuelSegmentAnomaly({ ...base, km: 2320 + 220, liter: 3.3 }).anomaly, false);
});

test('s2919: analyzeFuelSegmentAnomaly — tidak dicek bila parsial / sampel kurang; edit mengecualikan log sendiri', () => {
  const D = { bbmLogs: history() };
  const c = load(D);
  assert.equal(c.analyzeFuelSegmentAnomaly({ vehicleId: 'v1', date: '2026-08-10', km: 4000, liter: 4, fullTank: false }).checked, false);
  const few = load({ bbmLogs: history().slice(0, 4) });
  const r = few.analyzeFuelSegmentAnomaly({ vehicleId: 'v1', date: '2026-08-10', km: 5000, liter: 4, fullTank: true });
  assert.equal(r.checked, false);
  assert.equal(r.reason, 'sampel-kurang');
  // edit log terakhir dengan nilai yang sama tidak membandingkan dirinya dengan dirinya sendiri
  const last = D.bbmLogs[D.bbmLogs.length - 1];
  const same = c.analyzeFuelSegmentAnomaly({ vehicleId: 'v1', date: last.date, km: last.km, liter: last.liter, fullTank: true, existingBbmId: last.id });
  assert.equal(same.anomaly, false);
});

test('s2919: confirmFuelSegmentAnomaly — 4 pilihan dialog', async () => {
  const D = { bbmLogs: history() };
  const opts = { vehicleId: 'v1', date: '2026-08-10', km: 2320 + 679, liter: 4.7, fullTank: true };
  const run = async (idx) => load(D, { showChoiceModal: async () => idx }).confirmFuelSegmentAnomaly(opts);
  const cancel = await run(0);
  assert.equal(cancel.proceed, false);
  assert.equal((await run(null)).proceed, false);
  const asIs = await run(1);
  assert.deepEqual([asIs.proceed, asIs.fullTank, asIs.segmentFlag], [true, true, 'confirmed-ok']);
  const partial = await run(2);
  assert.deepEqual([partial.proceed, partial.fullTank, partial.segmentFlag], [true, false, null]);
  const missed = await run(3);
  assert.deepEqual([missed.proceed, missed.fullTank, missed.segmentFlag], [true, true, 'missed-fill']);
  // segmen wajar: tidak ada dialog sama sekali
  let asked = false;
  const quiet = await load(D, { showChoiceModal: async () => { asked = true; return 0; } }).confirmFuelSegmentAnomaly({ ...opts, km: 2540, liter: 4 });
  assert.equal(asked, false);
  assert.equal(quiet.proceed, true);
  assert.equal(quiet.segmentFlag, null);
});

test('s2919: recordBbmLog menyimpan / menghapus segmentFlag', () => {
  const D = { bbmLogs: [] };
  const c = load(D);
  const r = c.recordBbmLog({ vehicleId: 'v1', date: '2026-09-07', km: 12000, liter: 3.5, harga: 10000, cost: 35000, spbu: 'Bojong', fullTank: false, accountId: 'a', jenis: 'pertalite', txId: 't1', segmentFlag: 'missed-fill' });
  assert.equal(D.bbmLogs[0].segmentFlag, 'missed-fill');
  c.recordBbmLog({ vehicleId: 'v1', date: '2026-09-07', km: 12000, liter: 3.5, harga: 10000, cost: 35000, spbu: 'Bojong', fullTank: false, accountId: 'a', jenis: 'pertalite', existingBbmId: r.bbmId });
  assert.equal(D.bbmLogs[0].segmentFlag, 'missed-fill', 'undefined = tidak diubah');
  c.recordBbmLog({ vehicleId: 'v1', date: '2026-09-07', km: 12000, liter: 3.5, harga: 10000, cost: 35000, spbu: 'Bojong', fullTank: false, accountId: 'a', jenis: 'pertalite', existingBbmId: r.bbmId, segmentFlag: null });
  assert.equal('segmentFlag' in D.bbmLogs[0], false, 'null = dihapus');
});

test('s2919: planBbmFieldCleanup / applyBbmFieldCleanup — hanya SPBU & jenis, nominal tidak berubah', () => {
  const D = { bbmLogs: [
    { id: 1, spbu: 'BBM Pertalite', note: 'Import: BBM Pertalite', km: 10, liter: 2, cost: 20000 },
    { id: 2, spbu: 'bambu runcing', jenis: 'pertalite', km: 20, liter: 2, cost: 20000 },
    { id: 3, spbu: 'Bambu runcing', jenis: 'pertalite', km: 30, liter: 2, cost: 20000 },
    { id: 4, spbu: 'bambu runcing', jenis: 'pertalite', km: 40, liter: 2, cost: 20000 },
    { id: 5, spbu: 'Sukorejo', note: '', km: 50, liter: 2, cost: 20000 },
    { id: 6, spbu: 'Bojong', jenis: 'pertamax', km: 60, liter: 2, cost: 20000 },
  ] };
  const c = load(D);
  const plan = c.planBbmFieldCleanup();
  assert.equal(plan.spbuFixed, 4); // #1 dikosongkan; #2, #3, #4 diseragamkan ke 'Bambu Runcing'
  assert.equal(plan.jenisFilled, 1);
  assert.equal(plan.noJenis, 1);
  const before = JSON.stringify(D.bbmLogs.map((b) => [b.km, b.liter, b.cost]));
  const done = c.applyBbmFieldCleanup();
  assert.ok(done.changes.length >= 3);
  assert.equal(D.bbmLogs[0].spbu, '');
  assert.equal(D.bbmLogs[0].jenis, 'pertalite');
  assert.deepEqual(D.bbmLogs.slice(1, 4).map((b) => b.spbu), ['Bambu Runcing', 'Bambu Runcing', 'Bambu Runcing']);
  assert.equal(D.bbmLogs[4].jenis, undefined, 'jenis tidak ditebak');
  assert.equal(JSON.stringify(D.bbmLogs.map((b) => [b.km, b.liter, b.cost])), before);
  assert.equal(c.planBbmFieldCleanup().changes.length, 0, 'idempoten');
});

test('s2919: validateTxBbmBeforeSave menolak jenis BBM kosong', () => {
  const els = {
    txSyncBbm: { checked: true }, txBbmPanel: { style: { display: 'block' } }, txBbmKm: { value: '1000' },
    txBbmLiter: { value: '3' }, txBbmSpbu: { value: 'Bojong' }, txBbmJenis: { value: '' },
  };
  const D = { bbmLogs: [] };
  const c = load(D, { document: { getElementById: (id) => els[id] || null } });
  assert.match(c.validateTxBbmBeforeSave(), /Jenis BBM wajib/);
  els.txBbmJenis.value = 'pertalite';
  assert.equal(c.validateTxBbmBeforeSave(), null);
});

// ---- Integrasi: BBM._saveInner (car-notes.js, modal "Catat Isi BBM") ----
function saveEnv(fields, choiceIdx) {
  const els = {};
  Object.keys(fields).forEach((id) => { els[id] = typeof fields[id] === 'boolean' ? { checked: fields[id] } : { value: fields[id] }; });
  const D = { vehicles: [{ id: 'v1', name: 'Vario', emoji: 'M' }], accounts: [{ id: 'a1', name: 'Cash' }], bbmLogs: history(), transactions: [] };
  const calls = [];
  let asked = 0;
  const ctx = loadSource(['modules/finance/tx-bbm.js', 'car-notes.js'], {
    document: { getElementById: (id) => els[id] || null }, D, curVehicleId: 'v1', FuelPriceRef: { ITEMS },
    uid: (() => { let n = 9000; return () => (n += 1); })(), escapeHtml: (s) => String(s), resolveVehicleTxCategory: () => 'Transportasi',
    save: () => calls.push('save'), closeModal: () => calls.push('close'), toast: (m) => calls.push('toast:' + m),
    renderCnTab() {}, renderDashboard() {}, renderKeuangan() {}, askConfirm: async () => false, withSaveGuard: (k, m, fn) => fn(),
    showChoiceModal: async () => { asked++; return choiceIdx; },
  }, ['BBM']);
  return { ctx, D, calls, asked: () => asked };
}
function form(over) {
  return Object.assign({ bbmKm: String(2320 + 220), bbmLiter: '4', bbmCost: '40000', bbmHarga: '10000', bbmSpbu: 'Bojong', bbmFull: true, bbmDate: '2026-08-10', bbmNote: '', bbmAcc: 'a1', bbmJenis: 'pertalite' }, over || {});
}

test('s2919 simpan BBM: segmen wajar tersimpan tanpa dialog', async () => {
  const e = saveEnv(form(), 0);
  e.ctx.BBM.editId = null;
  await e.ctx.BBM._saveInner();
  assert.equal(e.asked(), 0);
  assert.equal(e.D.bbmLogs.length, 8);
});

test('s2919 simpan BBM: segmen ganjil + "Periksa lagi" -> tidak tersimpan', async () => {
  const e = saveEnv(form({ bbmKm: String(2320 + 679), bbmLiter: '4.7', bbmCost: '47000' }), 0);
  e.ctx.BBM.editId = null;
  await e.ctx.BBM._saveInner();
  assert.equal(e.asked(), 1);
  assert.equal(e.D.bbmLogs.length, 7);
  assert.equal(e.D.transactions.length, 0);
});

test('s2919 simpan BBM: segmen ganjil + "isi sebagian" -> tersimpan fullTank=false', async () => {
  const e = saveEnv(form({ bbmKm: String(2320 + 679), bbmLiter: '4.7', bbmCost: '47000' }), 2);
  e.ctx.BBM.editId = null;
  await e.ctx.BBM._saveInner();
  const last = e.D.bbmLogs[e.D.bbmLogs.length - 1];
  assert.equal(last.fullTank, false);
  assert.equal(last.segmentFlag, undefined);
});

test('s2919 simpan BBM: segmen ganjil + "pengisian terlewat" -> tersimpan dengan penanda', async () => {
  const e = saveEnv(form({ bbmKm: String(2320 + 679), bbmLiter: '4.7', bbmCost: '47000' }), 3);
  e.ctx.BBM.editId = null;
  await e.ctx.BBM._saveInner();
  const last = e.D.bbmLogs[e.D.bbmLogs.length - 1];
  assert.equal(last.fullTank, true);
  assert.equal(last.segmentFlag, 'missed-fill');
});

test('s2919 simpan BBM: jenis BBM kosong ditolak; SPBU berisi nama jenis BBM dikosongkan', async () => {
  const e1 = saveEnv(form({ bbmJenis: '' }), 1);
  e1.ctx.BBM.editId = null;
  await e1.ctx.BBM._saveInner();
  assert.equal(e1.D.bbmLogs.length, 7);
  assert.ok(e1.calls.some((c) => /Jenis BBM wajib/.test(c)));
  const e2 = saveEnv(form({ bbmSpbu: 'BBM Pertalite' }), 1);
  e2.ctx.BBM.editId = null;
  await e2.ctx.BBM._saveInner();
  const last = e2.D.bbmLogs[e2.D.bbmLogs.length - 1];
  assert.equal(last.spbu, '');
  assert.equal(last.jenis, 'pertalite');
});
