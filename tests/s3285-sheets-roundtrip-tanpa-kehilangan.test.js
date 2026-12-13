'use strict';
// S3285: Sheets tidak boleh menghilangkan field di luar skema (categoryId, link renov/titipan, checklist servis, dst).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');
function load() {
  const ctx = { console, JSON, Set, Object, Array, Error };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'sheets-schema.js'), 'utf8'), ctx);
  return ctx;
}
const run = (ctx, code, g) => { Object.assign(ctx, g || {}); return vm.runInContext(code, ctx); };
const jj = (x) => JSON.parse(JSON.stringify(x));
// meniru perjalanan nyata: item -> sel -> (Sheets menyimpan sbg teks/angka) -> item
function roundtrip(ctx, mod, item) {
  const cells = jj(run(ctx, 'sheetsItemToCells(__m,__i)', { __m: mod, __i: item }));
  return jj(run(ctx, 'sheetsCellsToItem(__m,__id,__c)', { __m: mod, __id: item.id, __c: cells }));
}

test('S3285: transaksi — categoryId/subcategoryId & link renov/titipan ikut pulang utuh', () => {
  const ctx = load();
  const tx = { id: 'x1', date: '2026-12-01', type: 'expense', amount: 150000, category: 'Renov', subcategory: 'Material', accountId: 'acc_bri', payMethod: 'transfer', note: 'semen',
    categoryId: 'cat_renov_1', subcategoryId: 'sub_material_2', renovProjectLinkId: 'rp1', renovItemLinkId: 'ri9', deductionOwnerId: 'own_2', billPrevNextDue: '2026-11-01', hitungKas: false };
  const back = roundtrip(ctx, 'transactions', tx);
  assert.deepEqual(back, Object.assign({ stockProductId: '', stockQty: null, stockItems: null, produsenId: '', kategoriId: '', cobekLinkId: '', bbmLinkId: '', servisLinkId: '', billLinkId: '' }, tx));
});

test('S3285: servis — checklist/editHistory/costBreakdown (objek & array bersarang) kembali sama persis', () => {
  const ctx = load();
  const it = { id: 's1', vehicleId: 'veh_1', date: '2026-10-10', item: 'Oli', km: 1000, cost: 90000, note: '', categoryId: 'c', accountId: 'a', txLinkId: 't',
    checklist: [{ id: 1, state: 'ok' }], editHistory: [{ at: 'x', by: 'W' }], costBreakdown: { jasa: 1, part: 2 }, nextDueKm: 5000, idempotencyKey: 'k' };
  const back = roundtrip(ctx, 'servisLogs', it);
  ['checklist', 'editHistory', 'costBreakdown', 'nextDueKm', 'idempotencyKey'].forEach((k) => assert.deepEqual(back[k], it[k], k));
});

test('S3285: kolom skema tetap menang atas extra; tanpa field tambahan sel extra kosong', () => {
  const ctx = load();
  const cells = jj(run(ctx, `sheetsItemToCells('kmLogs',{id:'k',vehicleId:'v',date:'2026-01-01',km:10,note:''})`));
  assert.equal(cells.length, 5); assert.equal(cells[4], '');
  const item = jj(run(ctx, `sheetsCellsToItem('kmLogs','k',['v','2026-01-01',10,'', JSON.stringify({km:999,foo:1})])`));
  assert.equal(item.km, 10); assert.equal(item.foo, 1);
});

test('S3285: kompatibel mundur — baris lama tanpa kolom extra tetap terbaca', () => {
  const ctx = load();
  const item = jj(run(ctx, `sheetsCellsToItem('bbmLogs','b',['veh_1','2026-01-01',100,4,10000,40000,'',true,'n','acc','tx'])`));
  assert.equal(item.liter, 4); assert.equal(item.fullTank, true);
});

test('S3285: header & kolom terakhir bertambah satu (extra) di ujung; modul tanpa skema tetap 1 kolom data', () => {
  const ctx = load();
  const h = jj(run(ctx, `sheetsHeaderFor('transactions')`));
  assert.equal(h[h.length - 1], 'extra'); assert.equal(h.length, 20);
  assert.equal(run(ctx, `sheetsLastColFor('transactions')`), 'T');
  assert.deepEqual(jj(run(ctx, `sheetsHeaderFor('tukangAbsensi')`)), ['id', 'updatedAt', 'data']);
  const hs = jj(run(ctx, `SHEETS_MODULES.filter(m=>SHEETS_SCHEMAS[m]).every(m=>sheetsHeaderFor(m).length===2+SHEETS_SCHEMAS[m].length+1)`));
  assert.equal(hs, true);
});

test('S3285: field tambahan > batas sel ditandai & baris tidak dianggap lengkap saat tarik (bukan diam-diam rusak)', () => {
  const ctx = load();
  const big = 'x'.repeat(50000);
  const cells = jj(run(ctx, 'sheetsItemToCells("servisLogs",{id:"s",vehicleId:"v",blob:__b})', { __b: big }));
  const extra = cells[cells.length - 1];
  assert.ok(extra.length < 100 && /__tooBig/.test(extra));
  assert.throws(() => run(ctx, 'sheetsCellsToItem("servisLogs","s",__c)', { __c: cells }), /terlalu besar/);
});

test('S3285: id tautan numerik kembali berupa angka; id teks & kode bernol-depan tidak diubah', () => {
  const ctx = load();
  const back = roundtrip(ctx, 'bbmLogs', { id: 'b', vehicleId: 'veh_1', txLinkId: 1782816417058, accountId: 'acc_cash', spbu: '0123', note: '77' });
  assert.strictEqual(back.txLinkId, 1782816417058);
  assert.strictEqual(back.accountId, 'acc_cash');
  assert.strictEqual(back.spbu, '0123');
  assert.strictEqual(back.note, '77');
});
