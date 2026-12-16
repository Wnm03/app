'use strict';
// S3385: (1) komponen hasil DEDUP tetap tercentang saat sesi dibuka ulang & tidak digandakan saat disimpan lagi;
//        (2) baseline pengingat catatan impor lama memakai tindakan tiap komponen, bukan tindakan baris.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const mutSrc = read('modules/vehicle/service-session-mutation-s2047.js');

function sandbox(logs) {
  const ctx = { console, JSON, Date, Map, Set, Array, Object, String, Number };
  ctx.globalThis = ctx; ctx.D = { servisLogs: logs, transactions: [], partsStock: [], sparepartCats: [], vehicles: [] };
  let n = 0; ctx.uid = () => 'u' + (++n); ctx.save = () => {};
  vm.createContext(ctx); vm.runInContext(mutSrc, ctx); return ctx;
}
const base = { vehicleId: 'v1', date: '2026-06-01', km: 15917 };
const comp = (id, name, act) => Object.assign({ itemId: id, itemName: name, serviceComponentId: id, actionType: act }, base);

test('simpan kedua: komponen DEDUP ikut payload tapi tidak digandakan, tanpa ADDED/DEDUP baru, biaya baris asli utuh', async () => {
  const legacy = Object.assign({ id: 610, item: 'Pembersihan Rem', cost: 0, actionType: 'ganti', checklist: [comp('kampas', 'Kampas', 'bersih'), comp('minyak-rem', 'Minyak Rem', 'ganti'), comp('cakram', 'Cakram', 'bersih')] }, base);
  const twin = Object.assign({ id: 608, item: 'Minyak Rem', serviceComponentId: 'minyak-rem', actionType: 'ganti', cost: 8000, txLinkId: 99, checklist: [comp('minyak-rem', 'Minyak Rem', 'ganti')] }, base);
  const g = sandbox([twin, legacy]);
  const M = g.ServiceSessionMutationS2047;
  await M.reconcileAfterSave({ vehicleId: 'v1', sessionId: '610', originalRows: [legacy], selected: legacy, date: base.date, km: base.km }, legacy.checklist.map((c) => Object.assign({}, c)));
  const rows1 = g.D.servisLogs.filter((r) => r.sessionId === '610');
  assert.strictEqual(rows1.length, 2);
  const owner = g.D.servisLogs.find((r) => r.id === 610);
  const hist1 = owner.editHistory.length;
  // buka ulang: sesi = baris bersessionId; checklist UI = baris sesi + komponen tertaut
  const orig = JSON.parse(JSON.stringify(g.D.servisLogs.filter((r) => r.sessionId === '610')));
  const payload = [...orig.flatMap((r) => r.checklist), twin.checklist[0]].map((c) => Object.assign({}, c));
  const res = await M.reconcileAfterSave({ vehicleId: 'v1', sessionId: '610', originalRows: orig, selected: orig[0], date: base.date, km: base.km }, payload);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(g.D.servisLogs.filter((r) => r.serviceComponentId === 'minyak-rem').length, 1);
  const t = g.D.servisLogs.find((r) => r.id === 608);
  assert.strictEqual(t.cost, 8000); assert.strictEqual(t.txLinkId, 99); assert.ok(!t.sessionId);
  assert.strictEqual(g.D.servisLogs.find((r) => r.id === 610).editHistory.length, hist1, 'tanpa entri riwayat baru');
});

test('kembaran tanpa jejak DEDUP pada sesi bersessionId tidak ikut dibuang', async () => {
  const r1 = Object.assign({ id: 1, sessionId: 's', serviceJobId: 's', item: 'Kampas', serviceComponentId: 'kampas', actionType: 'bersih', checklist: [comp('kampas', 'Kampas', 'bersih')] }, base);
  const lone = Object.assign({ id: 3, item: 'Minyak Rem', serviceComponentId: 'minyak-rem', actionType: 'ganti' }, base);
  const g = sandbox([r1, lone]);
  await g.ServiceSessionMutationS2047.reconcileAfterSave({ vehicleId: 'v1', sessionId: 's', originalRows: [r1], selected: r1, date: base.date, km: base.km }, [comp('kampas', 'Kampas', 'bersih'), comp('minyak-rem', 'Minyak Rem', 'ganti')]);
  assert.strictEqual(g.D.servisLogs.filter((r) => r.sessionId === 's').length, 2);
});

test('kontrak kode: seeding checklist memuat komponen DEDUP; baseline memakai tindakan entri checklist', () => {
  const servis = require('./helpers/carNotesSource').readServisMain();
  assert.ok(servis.includes("c.type==='DEDUP'") && servis.includes('_linkedChecklist'));
  const sb = read('modules/vehicle/servis-b.js');
  const i = sb.indexOf('_matchesActionTypeForReset(log,cat,actionTypeFilter,forReminder){');
  assert.ok(i > 0 && sb.slice(i, i + 1800).includes('log.checklist.length>1') && sb.slice(i, i + 1800).includes('hit.actionType'));
});
