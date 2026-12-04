'use strict';
// S3100: form Transaksi tertaut tanpa field ganda (kendaraan dari Kategori, item servis dari sparepart/keterangan).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const servis = fs.readFileSync(path.join(ROOT, 'modules/finance/tx-servis.js'), 'utf8');
const ux = fs.readFileSync(path.join(ROOT, 'modules/shared/pwa-ux-performance.js'), 'utf8');
const css = fs.readFileSync(path.join(ROOT, 'modern-ui-layer.css'), 'utf8');

function loadHelpers(doc, D) {
  const vm = require('vm');
  const m = /function _txServisDefaultItem\(\)\{[\s\S]*?\n\}\nfunction _txServisFillDefaultItem\(\)\{[\s\S]*?\n\}\n/.exec(servis);
  assert.ok(m, 'helper S3100 harus ada');
  const ctx = { document: doc, D, onTxServisItemInput() {}, typeof: undefined };
  vm.createContext(ctx);
  vm.runInContext(m[0] + ';this._d=_txServisDefaultItem;this._f=_txServisFillDefaultItem;', ctx);
  return ctx;
}
const mkDoc = (els) => ({ getElementById: (id) => els[id] || null });

test('S3100 item servis default: sparepart terpilih memakai nama dari partsStock, bukan label dropdown', () => {
  const els = {
    txAddStock: { checked: true },
    txStockItem: { value: 'p1', selectedOptions: [{ text: 'Oli X (stok 2 pcs)' }] },
    txNote: { value: 'catatan' },
  };
  const c = loadHelpers(mkDoc(els), { partsStock: [{ id: 'p1', name: 'Oli X' }] });
  assert.equal(c._d(), 'Oli X');
});

test('S3100 item servis default: label dropdown dibersihkan dari akhiran (stok N) bila record tidak ada', () => {
  const els = { txAddStock: { checked: true }, txStockItem: { value: 'p9', selectedOptions: [{ text: 'Kampas (stok 1 pcs)' }] } };
  assert.equal(loadHelpers(mkDoc(els), { partsStock: [] })._d(), 'Kampas');
});

test('S3100 item servis default: part baru -> nama baru; tanpa sumber -> kosong (kontrak S2777 tetap: ditolak)', () => {
  const els = { txAddStock: { checked: true }, txStockItem: { value: '__new__' }, txStockNewName: { value: 'Busi NGK' }, txSubCat: { value: 'Ban' } };
  assert.equal(loadHelpers(mkDoc(els), {})._d(), 'Busi NGK');
  const e2 = { txAddStock: { checked: false }, txNote: { value: '' }, txSubCat: { value: 'Ban' } };
  assert.equal(loadHelpers(mkDoc(e2), {})._d(), '');
});

test('S3100 fill hanya mengisi field kosong, tidak menimpa ketikan user', () => {
  const item = { value: 'Ganti ban' };
  const c = loadHelpers(mkDoc({ txServisItem: item, txNote: { value: 'abc' } }), {});
  c._f();
  assert.equal(item.value, 'Ganti ban');
  item.value = '';
  c._f();
  assert.equal(item.value, 'abc');
});

test('S3100 validasi & simpan servis memanggil fallback sebelum cek item kosong', () => {
  assert.match(servis, /_txServisFillDefaultItem\(\);\nconst item=\(\(document\.getElementById\('txServisItem'\)/);
  assert.match(servis, /_txServisFillDefaultItem\(\);\nconst item=document\.getElementById\('txServisItem'\)\.value\.trim\(\);/);
});

test('S3100 UX layer: chip kendaraan, lipatan filter sparepart, tanpa catch kosong, CSS tersedia', () => {
  assert.match(ux, /txVehChip-/);
  assert.match(ux, /txStockFilterFold/);
  assert.match(ux, /resolveTxContextVehicleId/);
  assert.doesNotMatch(ux, /catch\s*\(\s*\w*\s*\)\s*\{\s*\}/);
  assert.match(css, /\.tx-veh-chip/);
  assert.match(css, /\.tx-veh-collapsed\{display:none !important\}/);
  assert.match(css, /\.tx-inline-actions/);
  assert.match(css, /#txStockFilterFold > summary/);
});

test('S3100 pemicu panel Sparepart: sub non-part (Parkir/Pajak/Tol/Transportasi) tidak memicu; sub lain tetap memicu', () => {
  const src = fs.readFileSync(path.join(ROOT, 'modules/finance/transaksi.js'), 'utf8');
  const re = /const _TX_NON_PART_SUB_RE=(\/.*\/i);/.exec(src);
  assert.ok(re, 'regex non-part harus ada');
  const rx = eval(re[1]); // eslint-disable-line no-eval
  ['Parkir', 'Pajak', 'pajak tahunan', 'Tol', 'e-toll', 'Cuci', 'Denda', 'Asuransi', 'STNK', 'Transportasi'].forEach((x) => assert.equal(rx.test(x), true, x));
  ['Sparepart', 'Oli', 'Servis & Oli', 'Lain', 'Ban', 'cvt', 'Onderdil', 'Aksesoris', 'Vario 110', 'Perawatan kendaraan', ''].forEach((x) => assert.equal(rx.test(x), false, x));
  assert.match(src, /isSparepartSubName\(catName,subName\)\|\|!!\(_editTx&&_editTx\.partStockId\)/);
});
