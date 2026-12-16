'use strict';
// S3384: (1) gaya checklist servis pindah ke kelas CSS (tokens.css), target sentuh 44px, petunjuk geser chip;
//        (2) simpan ulang catatan impor lama tidak menggandakan komponen yang sudah punya baris tersendiri.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const servis = require('./helpers/carNotesSource').readServisMain();
const tokens = fs.readFileSync(path.join(root, 'tokens.css'), 'utf8');
const mutSrc = fs.readFileSync(path.join(root, 'modules/vehicle/service-session-mutation-s2047.js'), 'utf8');

test('kartu checklist & chip kategori tidak lagi memakai gaya inline; kelas ada di tokens.css', () => {
  const i = servis.indexOf('const cards=groups.map(found=>');
  const j = servis.indexOf('if(typeof Servis.ensureServiceJobTypeUI', i);
  const blok = servis.slice(i, j);
  assert.ok(!/style=\\?"/.test(blok), 'tak ada style= di blok kartu checklist');
  const c = servis.indexOf('class="sc-cat-title"');
  assert.ok(c > 0 && !/style="/.test(servis.slice(c, servis.indexOf('\n', c))), 'chip kategori tanpa style inline');
  ['sc-act', 'sc-toggle', 'sc-res', 'sc-sum', 'sc-group', 'sc-cat-scroll', 'sc-cat-chip', 'sc-cat-hint', 'sc-has-more'].forEach((k) => {
    assert.ok(tokens.includes('.' + k), 'kelas ada: ' + k);
  });
});

test('kontrol sentuh kartu servis memakai --touch-min (44px), bukan 36px', () => {
  const m = tokens.slice(tokens.indexOf('S3384'));
  assert.ok(/\.sc-act,html body \.sc-row \.sc-toggle\{[^}]*var\(--touch-min,44px\)/.test(m));
  assert.ok(/\.sc-res\{[^}]*var\(--touch-min,44px\)/.test(m));
  assert.ok(/\.sc-cat-chip\{[^}]*var\(--touch-min,44px\)/.test(m));
  assert.ok(!/36px/.test(m), 'tidak ada 36px tersisa di blok S3384');
  assert.ok(!/#[0-9a-fA-F]{3,6}\b/.test(m.replace(/--[a-z0-9-]+/g, '')), 'tema-netral: tanpa warna hex');
});

function sandbox(logs) {
  const ctx = { console, JSON, Date, Map, Set, Array, Object, String, Number };
  ctx.globalThis = ctx;
  ctx.D = { servisLogs: logs, transactions: [], partsStock: [], sparepartCats: [], vehicles: [] };
  let n = 0; ctx.uid = () => 'u' + (++n);
  ctx.save = () => {};
  vm.createContext(ctx);
  vm.runInContext(mutSrc, ctx);
  return ctx;
}
const base = { vehicleId: 'v1', date: '2026-06-01', km: 15917 };
const comp = (id, name, act) => Object.assign({ itemId: id, itemName: name, serviceComponentId: id, actionType: act, masterCategoryId: 'sistem-pengereman' }, base);

test('pemecahan catatan impor lama: komponen yang sudah punya baris tersendiri tidak digandakan', async () => {
  const legacy = Object.assign({ id: 610, item: 'Pembersihan Rem', note: 'Import: Pembersihan Rem', cost: 0, actionType: 'ganti', checklist: [comp('kampas-rem-depan', 'Kampas Rem Depan', 'bersih'), comp('minyak-rem', 'Minyak Rem', 'ganti'), comp('cakram-rem-depan', 'Cakram Rem Depan', 'bersih')] }, base);
  const twin = Object.assign({ id: 608, item: 'Minyak Rem', serviceComponentId: 'minyak-rem', actionType: 'ganti', cost: 8000, txLinkId: 99, note: 'Import: Brake Fluid' }, base);
  const other = Object.assign({ id: 5, item: 'Oli', serviceComponentId: 'oli', actionType: 'ganti', cost: 1 }, base, { date: '2026-01-01' });
  const g = sandbox([other, twin, legacy]);
  const payload = legacy.checklist.map((c) => Object.assign({}, c, { note: legacy.note }));
  const res = await g.ServiceSessionMutationS2047.reconcileAfterSave({ vehicleId: 'v1', sessionId: '610', originalRows: [legacy], selected: legacy, txId: null, date: base.date, km: base.km, legacyCost: 0 }, payload);
  assert.strictEqual(res.ok, true);
  const logs = g.D.servisLogs;
  assert.strictEqual(logs.filter((r) => r.serviceComponentId === 'minyak-rem').length, 1, 'Minyak Rem tetap satu baris');
  const t = logs.find((r) => r.id === 608);
  assert.strictEqual(t.cost, 8000); assert.strictEqual(t.txLinkId, 99); assert.ok(!t.sessionId, 'baris asli tidak diadopsi/diubah');
  assert.strictEqual(logs.length, 3 + 1, 'kampas + cakram: 610 dipakai ulang + 1 baru; total 4');
  const owner = logs.find((r) => r.id === 610);
  assert.ok(owner.editHistory[0].changes.some((c) => c.type === 'DEDUP' && c.component === 'minyak-rem' && c.refId === 608));
});

test('tanpa kembaran: tetap dipecah satu baris per komponen (perilaku lama tak berubah)', async () => {
  const legacy = Object.assign({ id: 610, item: 'Pembersihan Rem', cost: 0, actionType: 'ganti', checklist: [comp('kampas-rem-depan', 'Kampas Rem Depan', 'bersih'), comp('minyak-rem', 'Minyak Rem', 'ganti')] }, base);
  const g = sandbox([legacy]);
  await g.ServiceSessionMutationS2047.reconcileAfterSave({ vehicleId: 'v1', sessionId: '610', originalRows: [legacy], selected: legacy, date: base.date, km: base.km }, legacy.checklist.map((c) => Object.assign({}, c)));
  assert.strictEqual(g.D.servisLogs.length, 2);
});

test('kembaran berbeda tindakan/KM tidak dianggap duplikat', async () => {
  const legacy = Object.assign({ id: 610, item: 'X', cost: 0, actionType: 'ganti', checklist: [comp('kampas-rem-depan', 'Kampas', 'bersih'), comp('minyak-rem', 'Minyak Rem', 'ganti')] }, base);
  const beda = Object.assign({ id: 608, item: 'Minyak Rem', serviceComponentId: 'minyak-rem', actionType: 'periksa', cost: 0 }, base);
  const g = sandbox([beda, legacy]);
  await g.ServiceSessionMutationS2047.reconcileAfterSave({ vehicleId: 'v1', sessionId: '610', originalRows: [legacy], selected: legacy, date: base.date, km: base.km }, legacy.checklist.map((c) => Object.assign({}, c)));
  assert.strictEqual(g.D.servisLogs.filter((r) => r.serviceComponentId === 'minyak-rem').length, 2);
});

test('edit sesi normal (sudah bersessionId) tidak disentuh dedup', async () => {
  const r1 = Object.assign({ id: 1, sessionId: 's', serviceJobId: 's', item: 'Kampas', serviceComponentId: 'kampas-rem-depan', actionType: 'bersih', checklist: [comp('kampas-rem-depan', 'Kampas', 'bersih')] }, base);
  const r2 = Object.assign({ id: 2, sessionId: 's', serviceJobId: 's', item: 'Minyak Rem', serviceComponentId: 'minyak-rem', actionType: 'ganti', checklist: [comp('minyak-rem', 'Minyak Rem', 'ganti')] }, base);
  const lone = Object.assign({ id: 3, item: 'Minyak Rem', serviceComponentId: 'minyak-rem', actionType: 'ganti' }, base);
  const g = sandbox([r1, r2, lone]);
  await g.ServiceSessionMutationS2047.reconcileAfterSave({ vehicleId: 'v1', sessionId: 's', originalRows: [r1, r2], selected: r1, date: base.date, km: base.km }, [comp('kampas-rem-depan', 'Kampas', 'bersih'), comp('minyak-rem', 'Minyak Rem', 'ganti')]);
  assert.strictEqual(g.D.servisLogs.filter((r) => r.sessionId === 's').length, 2);
});
