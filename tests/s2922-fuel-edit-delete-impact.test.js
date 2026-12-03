'use strict';
// S2922 — peringatan segmen konsumsi saat EDIT dan HAPUS catatan BBM, tombol akses khusus di tab BBM.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ITEMS = ['pertalite', 'pertamax'].map((key) => ({ key }));
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// 7 segmen konsisten 55 km/L. Log 'm' (km 1990, 2 L, full) memecah segmen f4 -> f5 jadi dua bagian 110 km.
function logs() {
  const L = (id, km, liter, extra) => Object.assign({ id, vehicleId: 'v1', date: '2026-0' + (1 + Math.floor(km / 1000) % 8) + '-10', km, liter, fullTank: true, jenis: 'pertalite' }, extra || {});
  return [L('f0', 1000, 4), L('f1', 1220, 4), L('f2', 1440, 4), L('f3', 1660, 4), L('f4', 1880, 4), L('m', 1990, 2), L('f5', 2100, 2), L('f6', 2320, 4)];
}
function load(D, extra) {
  return loadSource(['modules/finance/tx-bbm.js'], Object.assign({ D, uid: () => 'x', FuelPriceRef: { ITEMS }, save() { D._saved = (D._saved || 0) + 1; } }, extra || {}));
}

test('s2922 analyze HAPUS: menghapus log tengah membuat segmen sesudahnya ganjil (dilaporkan)', () => {
  const D = { bbmLogs: logs() };
  const c = load(D);
  const r = c.analyzeFuelLogChangeImpact({ op: 'delete', logId: 'm' });
  assert.equal(r.checked, true);
  assert.equal(r.newSuspects.length, 1);
  assert.equal(r.newSuspects[0].endId, 'f5');
  assert.ok(r.newSuspects[0].deviation > 0.3);
  assert.equal(D.bbmLogs.length, 8, 'analisis murni baca, D tidak berubah');
});

test('s2922 analyze HAPUS: aman bila segmen tetap wajar; sampel kurang tidak memperingatkan', () => {
  const c = load({ bbmLogs: logs() });
  assert.equal(c.analyzeFuelLogChangeImpact({ op: 'delete', logId: 'f6' }).newSuspects.length, 0, 'hapus ujung riwayat');
  assert.equal(c.analyzeFuelLogChangeImpact({ op: 'delete', logId: 'tidak-ada' }).checked, false);
  const few = load({ bbmLogs: logs().slice(0, 5).concat([{ id: 'm2', vehicleId: 'v1', date: '2026-02-01', km: 1330, liter: 2, fullTank: true }]) });
  assert.equal(few.analyzeFuelLogChangeImpact({ op: 'delete', logId: 'm2' }).newSuspects.length, 0, 'kurang dari 5 segmen');
});

test('s2922 analyze HAPUS: segmen yang sudah ganjil sebelumnya tidak dilaporkan ulang; log berpenanda missed-fill ikut dihitung', () => {
  const l = logs();
  l[5].liter = 0.5; // m: segmen m->f5 sudah ganjil sebelum hapus (110/2)... f4->m = 110/0.5 = 220 km/L
  const c = load({ bbmLogs: l });
  const r = c.analyzeFuelLogChangeImpact({ op: 'delete', logId: 'f6' });
  assert.equal(r.newSuspects.length, 0);
  assert.ok(r.beforeCount >= 1);
});

test('s2922 analyze EDIT: segmen LAIN yang jadi ganjil dilaporkan, segmen log itu sendiri diabaikan', () => {
  const c = load({ bbmLogs: logs() });
  const r = c.analyzeFuelLogChangeImpact({ op: 'edit', logId: 'm', vehicleId: 'v1', patch: { km: 2050, liter: 2, fullTank: true }, ignoreEndId: 'm' });
  assert.equal(r.newSuspects.length, 1);
  assert.equal(r.newSuspects[0].endId, 'f5', 'm -> f5 jadi 50 km / 2 L = 25 km/L');
  assert.ok(r.newSuspects[0].deviation < 0);
  // tanpa ignoreEndId segmen m sendiri (170 km / 2 L = 85 km/L) ikut dilaporkan
  const all = c.analyzeFuelLogChangeImpact({ op: 'edit', logId: 'm', vehicleId: 'v1', patch: { km: 2050, liter: 2, fullTank: true } });
  assert.equal(all.newSuspects.length, 2);
});

test('s2922 analyze EDIT: tanpa perubahan angka = tanpa peringatan; tandai isi sebagian merapikan segmen', () => {
  const c = load({ bbmLogs: logs() });
  assert.equal(c.analyzeFuelLogChangeImpact({ op: 'edit', logId: 'm', vehicleId: 'v1', patch: { km: 1990, liter: 2, fullTank: true }, ignoreEndId: 'm' }).newSuspects.length, 0);
  assert.equal(c.analyzeFuelLogChangeImpact({ op: 'edit', logId: 'm', vehicleId: 'v1', patch: { km: 1990, liter: 2, fullTank: false }, ignoreEndId: 'm' }).newSuspects.length, 0);
  // kendaraan beda -> tidak dinilai
  assert.equal(c.analyzeFuelLogChangeImpact({ op: 'edit', logId: 'm', vehicleId: 'v2', patch: { km: 2050 } }).checked, false);
  // op tidak dikenal
  assert.equal(c.analyzeFuelLogChangeImpact({ op: 'x', logId: 'm' }).checked, false);
});

test('s2922 confirmFuelChangeImpact: sinkron bila aman, Promise + dialog hanya bila ada segmen baru', async () => {
  let asked = 0, msg = '';
  const mk = (ans) => load({ bbmLogs: logs() }, { askConfirm: async (m) => { asked++; msg = m; return ans; } });
  const safe = mk(true).confirmFuelChangeImpact({ checked: true, newSuspects: [] });
  assert.equal(typeof safe.then, 'undefined');
  assert.equal(safe.proceed, true);
  assert.equal(asked, 0);
  const c = mk(false);
  const imp = c.analyzeFuelLogChangeImpact({ op: 'edit', logId: 'm', vehicleId: 'v1', patch: { km: 2050, liter: 2, fullTank: true }, ignoreEndId: 'm' });
  const p = c.confirmFuelChangeImpact(imp);
  assert.equal(typeof p.then, 'function');
  assert.equal((await p).proceed, false);
  assert.match(msg, /1 segmen konsumsi akan jadi tidak wajar/);
  assert.equal((await mk(true).confirmFuelChangeImpact(imp)).proceed, true);
});

test('s2922 describeFuelImpact: ringkas, maksimal 3 segmen disebut', () => {
  const c = load({ bbmLogs: [] });
  assert.equal(c.describeFuelImpact({ newSuspects: [] }), '');
  const mkS = (i) => ({ date: '2026-01-0' + i, endKm: 1000 * i, kmpl: 100, median: 55, deviation: 0.8 });
  const t = c.describeFuelImpact({ newSuspects: [1, 2, 3, 4, 5].map(mkS) });
  assert.match(t, /^5 segmen konsumsi/);
  assert.match(t, /\+2 lainnya/);
  assert.match(t, /Tinjau segmen ganjil/);
});

// ---- Integrasi car-notes.js: BBM.del dan edit di modal ----
function carEnv(over, ans) {
  const els = {};
  const D = { vehicles: [{ id: 'v1', name: 'Vario', emoji: 'M' }], accounts: [{ id: 'a1', name: 'Cash' }], bbmLogs: logs(), transactions: [] };
  const calls = [], asks = [];
  const ctx = loadSource(['modules/finance/tx-bbm.js', 'car-notes.js'], Object.assign({
    document: { getElementById: (id) => els[id] || null }, D, curVehicleId: 'v1', FuelPriceRef: { ITEMS },
    uid: (() => { let n = 9000; return () => (n += 1); })(), escapeHtml: (s) => String(s), resolveVehicleTxCategory: () => 'Transportasi',
    FinanceTxSOT: { create: (o) => D.transactions.push(o), removeById: (id) => { D.transactions = D.transactions.filter((t) => t.id !== id); } },
    save: () => calls.push('save'), closeModal: () => calls.push('close'), toast: (m) => calls.push('toast:' + m),
    renderCnTab() {}, renderDashboard() {}, renderKeuangan() {}, withSaveGuard: (k, m, fn) => fn(),
    askConfirm: async (m, o) => { asks.push({ m, o }); return ans === undefined ? true : ans; },
    showChoiceModal: async () => 1,
  }, over || {}), ['BBM']);
  return { ctx, D, calls, asks, els };
}

test('s2922 BBM.del: peringatan segmen di dialog, tetap bisa dihapus, fuelState direkonsiliasi', async () => {
  const reconciled = [];
  const e = carEnv({}, true);
  e.ctx.reconcileFuelStateFromLogs = (v) => reconciled.push(v);
  await e.ctx.BBM.del('m');
  assert.equal(e.asks.length, 1);
  assert.match(e.asks[0].m, /^Hapus catatan ini\?/);
  assert.match(e.asks[0].m, /1 segmen konsumsi akan jadi tidak wajar/);
  assert.equal(e.asks[0].o.okText, 'Tetap hapus');
  assert.equal(e.D.bbmLogs.some((b) => b.id === 'm'), false);
  assert.deepEqual(reconciled, ['v1']);
});

test('s2922 BBM.del: batal = tidak ada yang terhapus; hapus aman = dialog lama persis (tanpa peringatan)', async () => {
  const e = carEnv({}, false);
  await e.ctx.BBM.del('m');
  assert.equal(e.D.bbmLogs.length, 8);
  const e2 = carEnv({}, true);
  await e2.ctx.BBM.del('f6');
  assert.equal(e2.asks[0].m, 'Hapus catatan ini? Catatan keuangan terkait juga akan dihapus.');
  assert.equal(e2.asks[0].o, undefined);
  assert.equal(e2.D.bbmLogs.length, 7);
});

function editForm(over) {
  return Object.assign({ bbmKm: '1990', bbmLiter: '2', bbmCost: '20000', bbmHarga: '10000', bbmSpbu: 'Bojong', bbmFull: true, bbmDate: '2026-02-10', bbmNote: '', bbmAcc: 'a1', bbmJenis: 'pertalite' }, over || {});
}
function fill(e, fields) {
  Object.keys(fields).forEach((id) => { e.els[id] = typeof fields[id] === 'boolean' ? { checked: fields[id] } : { value: fields[id] }; });
}

test('s2922 edit di modal: segmen lain jadi ganjil -> dialog; Periksa lagi = tidak tersimpan, Simpan tetap = tersimpan', async () => {
  // log 'm' diedit KM 1990 -> 2050 (segmen m->f5 jadi 25 km/L). Tanggal log 'm' dipertahankan (urutan tanggal = urutan KM) supaya cek KM per tanggal tidak menghalangi.
  const run = async (ans) => {
    const e = carEnv({}, ans);
    fill(e, editForm({ bbmKm: '2050', bbmDate: '2026-01-15' }));
    e.D.bbmLogs.forEach((b, i) => { b.date = '2026-01-' + String(10 + i); });
    e.ctx.BBM.editId = 'm';
    await e.ctx.BBM._saveInner();
    return e;
  };
  const no = await run(false);
  assert.equal(no.asks.length >= 1, true);
  assert.equal(no.D.bbmLogs.find((b) => b.id === 'm').km, 1990, 'batal -> tidak berubah');
  const yes = await run(true);
  assert.equal(yes.D.bbmLogs.find((b) => b.id === 'm').km, 2050);
  assert.ok(yes.asks.some((a) => /segmen konsumsi akan jadi tidak wajar/.test(a.m)));
});

test('s2922 edit di modal: perubahan yang aman tidak memunculkan dialog segmen baru', async () => {
  const e = carEnv({}, true);
  fill(e, editForm({ bbmNote: 'catatan baru', bbmDate: '2026-01-15' }));
  e.D.bbmLogs.forEach((b, i) => { b.date = '2026-01-' + String(10 + i); });
  e.ctx.BBM.editId = 'm';
  await e.ctx.BBM._saveInner();
  assert.equal(e.asks.filter((a) => /segmen/.test(a.m)).length, 0);
  assert.equal(e.D.bbmLogs.find((b) => b.id === 'm').km, 1990);
});

// ---- Tombol akses khusus (S2922 poin 2) ----
function toolEnv(D, over) {
  const calls = [], asks = [], els = {};
  ['bbmDataToolsCard', 'bbmToolReviewCount', 'bbmToolCleanupCount', 'bbmToolJenisCount'].forEach((id) => { els[id] = { textContent: '' }; });
  const ctx = loadSource(['modules/finance/tx-bbm.js'], Object.assign({
    D, uid: () => 'x', FuelPriceRef: { ITEMS }, curVehicleId: 'v1', save() { calls.push('save'); }, toast: (m) => calls.push('toast:' + m),
    renderCnTab() { calls.push('renderCn'); }, renderDashboard() { calls.push('renderDash'); },
    askConfirm: async (m, o) => { asks.push({ m, o }); return true; }, showChoiceModal: async () => 1,
    document: { getElementById: (id) => els[id] || null },
  }, over || {}));
  return { ctx, calls, asks, els };
}

test('s2922 renderBbmDataTools: badge jumlah dari fungsi yang sudah ada', () => {
  const l = logs();
  l[7].liter = 0.5; // f5 -> f6 segmen ganjil
  l[0].jenis = undefined; l[2].jenis = undefined; l[2].spbu = 'BBM Pertalite';
  const t = toolEnv({ bbmLogs: l });
  const st = t.ctx.renderBbmDataTools();
  assert.equal(st.suspect, 1);
  assert.ok(st.cleanup >= 1);
  assert.equal(t.els.bbmToolReviewCount.textContent, '(1)');
  assert.notEqual(t.els.bbmToolCleanupCount.textContent, '');
  // tanpa elemen kartu -> tidak error, tidak ada tulis DOM
  const t2 = toolEnv({ bbmLogs: [] }, { document: { getElementById: () => null } });
  assert.equal(t2.ctx.renderBbmDataTools(), null);
});

test('s2922 bbmToolReviewSegments: tidak ada segmen ganjil -> toast, dialog tidak dibuka; ada -> penanda tersimpan', async () => {
  let choices = 0;
  const none = toolEnv({ bbmLogs: logs() }, { showChoiceModal: async () => { choices++; return 1; } });
  await none.ctx.bbmToolReviewSegments();
  assert.equal(choices, 0);
  assert.ok(none.calls.some((c) => /Tidak ada segmen ganjil/.test(c)));
  const l = logs(); l[7].liter = 0.5;
  const t = toolEnv({ bbmLogs: l });
  const r = await t.ctx.bbmToolReviewSegments();
  assert.equal(r.confirmed, 1);
  assert.equal(l[7].segmentFlag, 'confirmed-ok');
  assert.ok(t.calls.includes('renderCn'));
});

test('s2922 bbmToolReviewSegments: pilihan Edit membuka modal edit lewat BBM.openModal', async () => {
  const l = logs(); l[7].liter = 0.5;
  const opened = [];
  const t = toolEnv({ bbmLogs: l }, { showChoiceModal: async () => 3, BBM: { openModal: (id) => opened.push(id) } });
  await t.ctx.bbmToolReviewSegments();
  assert.deepEqual(opened, ['f6']);
});

test('s2922 bbmToolCleanup: konfirmasi dulu; batal = data tidak berubah; setuju = dirapikan', async () => {
  const mk = () => [{ id: 'a', vehicleId: 'v1', date: '2026-01-01', km: 1000, liter: 3, spbu: 'BBM Pertalite' }];
  const l1 = mk();
  const no = toolEnv({ bbmLogs: l1 }, { askConfirm: async () => false });
  assert.equal(await no.ctx.bbmToolCleanup(), null);
  assert.equal(l1[0].spbu, 'BBM Pertalite');
  const l2 = mk();
  const yes = toolEnv({ bbmLogs: l2 });
  const r = await yes.ctx.bbmToolCleanup();
  assert.equal(r.changes.length, 1);
  assert.equal(l2[0].spbu, '');
  assert.equal(l2[0].jenis, 'pertalite');
  assert.ok(yes.calls.includes('save'));
  const clean = toolEnv({ bbmLogs: logs() });
  await clean.ctx.bbmToolCleanup();
  assert.ok(clean.calls.some((c) => /sudah rapi/.test(c)));
  assert.equal(clean.asks.length, 0);
});

test('s2922 bbmToolBackfillJenis: isi dari tetangga setelah konfirmasi; arahkan ke Rapikan bila jenis terbaca dari catatan', async () => {
  const l = logs(); l[3].jenis = undefined;
  const t = toolEnv({ bbmLogs: l });
  const r = await t.ctx.bbmToolBackfillJenis();
  assert.equal(r.changes.length, 1);
  assert.equal(l[3].jenis, 'pertalite');
  const l2 = logs(); l2[3].jenis = undefined; l2[3].spbu = 'Pertamax';
  const t2 = toolEnv({ bbmLogs: l2 });
  assert.equal(await t2.ctx.bbmToolBackfillJenis(), null);
  assert.ok(t2.calls.some((c) => /Rapikan data BBM/.test(c)));
  assert.equal(l2[3].jenis, undefined, 'tidak diubah diam-diam');
  const l3 = logs(); l3[3].jenis = undefined;
  const t3 = toolEnv({ bbmLogs: l3 }, { askConfirm: async () => false });
  assert.equal(await t3.ctx.bbmToolBackfillJenis(), null);
  assert.equal(l3[3].jenis, undefined);
});

// ---- Kontrak markup & wiring (tanpa inline handler, CSP) ----
test('s2922 markup: tombol data-action ada di index.html dan app_production.html, handler global tersedia', () => {
  ['index.html', 'app_production.html'].forEach((f) => {
    const html = read(f);
    ['bbmToolReviewSegments', 'bbmToolCleanup', 'bbmToolBackfillJenis'].forEach((a) => assert.ok(html.includes('data-action="' + a + '"'), f + ' ' + a));
    assert.ok(html.includes('id="bbmDataToolsCard"'));
    const card = html.slice(html.indexOf('id="bbmDataToolsCard"'), html.indexOf('id="bbmDataToolsCard"') + 1500);
    assert.doesNotMatch(card.slice(0, card.indexOf('Riwayat Isi BBM')), /\son[a-z]+=/i, 'tanpa inline handler');
  });
  const c = load({ bbmLogs: [] });
  ['bbmToolReviewSegments', 'bbmToolCleanup', 'bbmToolBackfillJenis', 'renderBbmDataTools'].forEach((fn) => assert.equal(typeof c[fn], 'function', fn));
  assert.match(read('car-notes.js'), /renderBbmDataTools/);
});

// ---- Edit log tertaut dari form Transaksi (applyTxBbmFromTx) ----
function txEnv(km, ans) {
  const D = { vehicles: [{ id: 'v1', name: 'Vario' }], accounts: [{ id: 'a1' }], bbmLogs: logs(), transactions: [{ id: 't1', bbmLinkId: 'm' }] };
  D.bbmLogs.forEach((b, i) => { b.date = '2026-01-' + String(10 + i); });
  const els = { txSyncBbm: { checked: true }, txBbmPanel: { style: { display: 'block' } }, txBbmKm: { value: String(km) }, txBbmLiter: { value: '2' }, txBbmHargaL: { value: '10000' },
    txBbmSpbu: { value: 'Bojong' }, txBbmFull: { checked: true }, txBbmVehicle: { value: 'v1' }, txBbmJenis: { value: 'pertalite' } };
  const asks = [];
  const c = loadSource(['modules/finance/tx-bbm.js'], { D, uid: () => 'x', FuelPriceRef: { ITEMS }, save() {}, toast() {}, document: { getElementById: (id) => els[id] || null },
    askConfirm: async (m) => { asks.push(m); return ans; }, showChoiceModal: async () => 1 }); // 1 = "Simpan apa adanya" pada dialog segmen log itu sendiri (S2919)
  return { c, D, asks };
}

test('s2922 edit dari form Transaksi: segmen lain jadi ganjil -> dialog; batal = log tidak berubah', async () => {
  const no = txEnv(2050, false);
  const r = await no.c.applyTxBbmFromTx('t1', 20000, '2026-01-15', 'a1', 'n', no.D.transactions[0]);
  assert.equal(r, false);
  assert.ok(no.asks.some((m) => /segmen konsumsi akan jadi tidak wajar/.test(m)));
  assert.equal(no.D.bbmLogs.find((b) => b.id === 'm').km, 1990);
  const yes = txEnv(2050, true);
  await yes.c.applyTxBbmFromTx('t1', 20000, '2026-01-15', 'a1', 'n', yes.D.transactions[0]);
  assert.equal(yes.D.bbmLogs.find((b) => b.id === 'm').km, 2050);
});

test('s2922 edit dari form Transaksi: perubahan aman tidak memunculkan dialog segmen', async () => {
  const e = txEnv(1990, true);
  await e.c.applyTxBbmFromTx('t1', 20000, '2026-01-15', 'a1', 'n', e.D.transactions[0]);
  assert.equal(e.asks.filter((m) => /segmen/.test(m)).length, 0);
});

// ---- Hapus transaksi tertaut BBM (cascade delTx) ----
function delEnv(answers) {
  const D = { vehicles: [{ id: 'v1' }], accounts: [{ id: 'a1', name: 'Cash' }], bbmLogs: logs(), transactions: [
    { id: 't1', type: 'expense', amount: 20000, accountId: 'a1', date: '2026-01-10', category: 'Transportasi', bbmLinkId: 'm' },
    { id: 't2', type: 'expense', amount: 40000, accountId: 'a1', date: '2026-01-11', category: 'Transportasi', bbmLinkId: 'f6' },
  ] };
  D.bbmLogs.find((b) => b.id === 'm').txLinkId = 't1';
  D.bbmLogs.find((b) => b.id === 'f6').txLinkId = 't2';
  const asks = [], reconciled = [];
  const noop = () => {};
  const ctx = loadSource(['modules/finance/tx-bbm.js', 'modules/finance/tx-list-cashflow.js'], {
    D, uid: () => 'u', FuelPriceRef: { ITEMS }, toast: noop, save: noop, renderAll: noop, renderKeuangan: noop, renderDashboard: noop, renderCnTab: noop, renderProductList: noop,
    askConfirm: async (m, o) => { asks.push({ m, o }); const a = answers.shift(); return a === undefined ? true : a; },
  }, ['delTx']);
  ctx.reconcileFuelStateFromLogs = (v) => reconciled.push(v);
  return { ctx, D, asks, reconciled };
}

test('s2922 delTx: transaksi tertaut BBM yang membuat segmen ganjil -> peringatan kedua; batal = tidak ada yang terhapus', async () => {
  const e = delEnv([true, false]);
  await e.ctx.delTx('t1');
  assert.equal(e.asks.length, 2);
  assert.equal(e.asks[0].m, 'Hapus transaksi ini?');
  assert.match(e.asks[1].m, /1 segmen konsumsi akan jadi tidak wajar/);
  assert.equal(e.D.transactions.length, 2);
  assert.equal(e.D.bbmLogs.length, 8);
});

test('s2922 delTx: konfirmasi -> transaksi + log BBM terhapus dan fuelState direkonsiliasi', async () => {
  const e = delEnv([true, true]);
  await e.ctx.delTx('t1');
  assert.equal(e.D.transactions.some((t) => t.id === 't1'), false);
  assert.equal(e.D.bbmLogs.some((b) => b.id === 'm'), false);
  assert.deepEqual(e.reconciled, ['v1']);
});

test('s2922 delTx: hapus yang aman tidak menambah dialog', async () => {
  const e = delEnv([true]);
  await e.ctx.delTx('t2');
  assert.equal(e.asks.length, 1);
  assert.equal(e.D.bbmLogs.some((b) => b.id === 'f6'), false);
});

// ---- Lepas tautan BBM lewat edit transaksi: kontrak wiring ----
test('s2922 delTx & edit transaksi: kontrak wiring peringatan segmen', () => {
  const del = read('modules/finance/tx-list-cashflow.js');
  assert.match(del, /S2922[\s\S]{0,400}analyzeFuelLogChangeImpact\(\{op:'delete',logId:t\.bbmLinkId\}\)/);
  assert.match(del, /Tetap hapus\?/);
  const edit = read('modules/finance/transaksi-b.js');
  assert.match(edit, /S2922[\s\S]{0,400}analyzeFuelLogChangeImpact\(\{op:'delete',logId:existingTx\.bbmLinkId\}\)/);
  const bbm = read('modules/finance/tx-bbm.js');
  assert.match(bbm, /function reconcileFuelStateFromLogs/);
});
