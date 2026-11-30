'use strict';
// R4 (audit Bagian A): parser nominal Indonesia bersama — temuan 67, 69, 70, 73, 75.
// Pola loadSource (perilaku). Kasus yang hanya membaca sumber diberi tanda "[baca-sumber]".
// Tiap kasus gagal di kode R3 (sebelum patch ini) dan lulus sesudahnya.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

const KI = 'modules/shared/kalkulator-input.js';
const parser = () => loadSource([KI], { document: { getElementById: () => null, addEventListener() {} } }, ['parseIdNumber']).parseIdNumber;

// ── parser bersama ──
test('R4-parser: tabel kasus (ribuan, desimal, Rp, pengali, minus)', () => {
  const p = parser();
  const cases = [
    ['12.500,50', 12500.5], ['2,5', 2.5], ['Rp 12.500', 12500], ['Rp. 50.000', 50000], ['1.300', 1300], ['1.500.000', 1500000],
    ['0.125', 0.125], ['12.5', 12.5], ['12.5rb', 12500], ['1.5k', 1500], ['1,5jt', 1500000], ['2jt', 2000000], ['12.500rb', 12500000],
    ['-5000', -5000], ['(5.000)', -5000], ['1,234.50', 1234.5],
  ];
  cases.forEach(([raw, want]) => assert.equal(p(raw), want, raw));
  ['abc', '12abc34', '1.2.3', '', '  ', '1e3'].forEach((raw) => assert.ok(Number.isNaN(p(raw)), 'NaN: ' + raw));
});
test('R4-parser: mode money membaca satu koma + 3 digit sebagai ribuan; batas min/max', () => {
  const p = parser();
  assert.equal(p('12,500', { money: true }), 12500);
  assert.equal(p('12,500'), 12.5);
  assert.ok(Number.isNaN(p('-5000', { min: 0 })));
  assert.ok(Number.isNaN(p('1000000000000', { max: 999000000000 })));
});

// ── #67 impor CSV Shop ──
function shopIO() {
  return loadSource([KI, 'modules/business/shop-data-io-api.js'], { document: { getElementById: () => null, addEventListener() {} }, D: { products: [], produsen: [] } }, ['ShopDataIO']).ShopDataIO;
}
test('R4-67: CSV Shop \'"12.500,50"\' jadi 12501 (dibulatkan), bukan 1250050; stok "2,5" jadi 2,5', () => {
  const io = shopIO();
  const rows = io.parseShopCSV('nama,harga_jual,stok\nKopi,"12.500,50","2,5"\n');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].hargaJual, 12501);
  assert.equal(rows[0].stok, 2.5);
  assert.equal(rows[0].peringatan, undefined);
});
test('R4-67: CSV Shop nilai minus/teks ditolak (undefined + peringatan), bukan jadi positif', () => {
  const io = shopIO();
  const rows = io.parseShopCSV('nama,harga_jual,harga_beli\nTeh,-5000,abc\n');
  assert.equal(rows[0].hargaJual, undefined);
  assert.equal(rows[0].hargaBeli, undefined);
  assert.equal(rows[0].peringatan.length, 2);
});
function editHarga(file, rowsName, fn, value, awal) {
  const toasts = [];
  const c = loadSource([KI, file], { document: { getElementById: () => null, addEventListener() {} }, toast: (m) => toasts.push(m), shopPdfImportUiRenderPreview() {}, shopScanUiRenderPreview() {}, D: { products: [] } }, [fn, rowsName]);
  c[rowsName].push({ nama: 'X', harga: awal, included: true });
  c[fn](0, 'harga', value);
  return { harga: c[rowsName][0].harga, toasts };
}
['pdf', 'scan'].forEach((k) => {
  const file = k === 'pdf' ? 'modules/business/shop-pdf-import-ui.js' : 'modules/business/shop-scan-ui.js';
  const rows = k === 'pdf' ? '_shopPdfImportRows' : '_shopScanRows';
  const fn = k === 'pdf' ? 'shopPdfImportUiEditField' : 'shopScanUiEditField';
  test(`R4-67 (${k}): edit harga "Rp 12.500,5" jadi 12501; "-5000" ditolak dan nilai lama tetap`, () => {
    assert.equal(editHarga(file, rows, fn, 'Rp 12.500,5', 1).harga, 12501);
    const r = editHarga(file, rows, fn, '-5000', 777);
    assert.equal(r.harga, 777);
    assert.ok(r.toasts.some((m) => /tidak valid/.test(m)));
  });
});

// ── #69 teks katalog Cobek ──
function cobekIO() {
  const c = loadSource([KI, 'modules/shop/cobek-io.js'], { document: { getElementById: () => null, querySelectorAll: () => [], addEventListener() {} }, D: { products: [], produsen: [] } }, ['ImportKatalog', 'ImportShopExcel']);
  return c;
}
test('R4-69: _parsePrice "12.5rb" = 12500, "1.5k" = 1500, "1,5jt" = 1500000, "Rp 12.500" = 12500', () => {
  const src = read('modules/shop/cobek-io.js');
  const name = /const (\w+)=\{[\s\S]{0,400}?_parsePrice\(tok\)/.exec(src);
  const holder = name ? name[1] : 'ImportKatalog';
  const c = loadSource([KI, 'modules/shop/cobek-io.js'], { document: { getElementById: () => null, querySelectorAll: () => [], addEventListener() {} }, D: { products: [], produsen: [] } }, [holder]);
  const o = c[holder];
  assert.equal(o._parsePrice('12.5rb'), 12500);
  assert.equal(o._parsePrice('1.5k'), 1500);
  assert.equal(o._parsePrice('1,5jt'), 1500000);
  assert.equal(o._parsePrice('Rp 12.500'), 12500);
  assert.equal(o._parsePrice('15rb'), 15000);
  const items = o._parse('Nasi Goreng  1,5jt\nTeh  5rb\n');
  assert.ok(JSON.stringify(items).includes('1500000'), 'baris dengan jt terbaca');
});

// ── #70 sel teks Excel Shop ──
function excel() {
  const box = { innerHTML: '' };
  const c = loadSource([KI, 'modules/shop/cobek-io.js'], {
    document: { getElementById: (id) => (id === 'importShopExcelPreview' ? box : null), querySelectorAll: () => [], addEventListener() {} },
    D: { products: [], produsen: [] }, escapeHtml: (s) => String(s), fmtFull: (n) => 'Rp ' + n,
  }, ['ImportShopExcel']);
  const o = c.ImportShopExcel;
  o.target = 'etalase';
  return { o, box };
}
test('R4-70: sel teks "Rp 12.500" dan "2,5" terbaca (dulu NaN -> 0 / 12,5); minus jadi 0', () => {
  const { o } = excel();
  o._parse([{ 'Nama Produk': 'Kopi', 'Harga Jual': 'Rp 12.500', Stok: '2,5', 'Harga Beli': '-100', 'Harga Reseller': 'Rp 10.000' }]);
  const r = o.parsedRows[0];
  assert.equal(r.hargaJual, 12500);
  assert.equal(r.stock, 2.5);
  assert.equal(r.hargaBeli, 0);
  assert.equal(r.hargaReseller, 10000);
});
test('R4-70: sel angka asli tidak berubah; pratinjau menandai harga jual 0', () => {
  const { o, box } = excel();
  o._parse([{ 'Nama Produk': 'A', 'Harga Jual': 15000, Stok: 3 }, { 'Nama Produk': 'B', 'Harga Jual': 'gratis', Stok: 1 }]);
  assert.equal(o.parsedRows[0].hargaJual, 15000);
  assert.equal(o.parsedRows[1].hargaJual, 0);
  o._renderPreview();
  assert.equal((box.innerHTML.match(/harga jual 0/g) || []).length, 1);
});

// ── #73 / #75 impor transaksi (backup-restore.js) ──
function imp() {
  const c = loadSource(['modules/shared/kalkulator-input.js', 'modules/shared/backup-restore.js'], {
    document: { getElementById: () => null, addEventListener() {} }, D: { accounts: [{ id: 'a1', name: 'Kas' }], transactions: [], categories: { income: [], expense: [] } },
    uid: (() => { let n = 0; return () => 'id' + (++n); })(), toast() {}, save() {}, escapeHtml: (s) => String(s),
  }, ['parseCSVImport', 'parseCashewDate', '_impNum']);
  return c;
}
test('R4-73: Cashew "1.500.000" jadi 1500000 (dulu 1,5); "Rp 50.000" jadi 50000', () => {
  const c = imp();
  const csv = 'Date,Amount,Income,Category name,Title\n2026-11-15,"1.500.000",false,Makan,Nasi\n2026-11-16,"Rp 50.000",false,Makan,Teh\n';
  const rows = c.parseCSVImport(csv, 'cashew');
  assert.deepEqual(rows.map((r) => r.amount), [1500000, 50000]);
});
test('R4-73: tanggal "2026/11/15" dan "15/11/26" jadi 2026-11-15; tanggal mustahil jatuh ke perilaku lama (hari ini)', () => {
  const c = imp();
  assert.equal(c.parseCashewDate('2026/11/15'), '2026-11-15');
  assert.equal(c.parseCashewDate('15/11/26'), '2026-11-15');
  assert.equal(c.parseCashewDate('15/11/2026 10:30'), '2026-11-15');
  assert.notEqual(c.parseCashewDate('31/02/2026'), '2026-02-31');
});
test('R4-75: _impNum untuk biaya/km: "Rp 50.000" 50000, km "1.300" 1300, kosong 0', () => {
  const c = imp();
  assert.equal(c._impNum('Rp 50.000', true), 50000);
  assert.equal(c._impNum('1.300', false), 1300);
  assert.equal(c._impNum('', true), 0);
  assert.equal(c._impNum('abc', true), 0);
});
test('R4-75: [baca-sumber] importCarData memakai _impNum untuk biaya dan km (parseFloat mentah dibuang)', () => {
  const src = read('modules/shared/backup-restore.js');
  assert.ok(src.includes('_impNum(cols[idxJumlah],true)') && src.includes('_impNum(cols[idxKm],false)'));
  assert.ok(!/parseFloat\(String\(cols\[idxJumlah\]\)/.test(src) && !/parseFloat\(String\(cols\[idxKm\]\)/.test(src));
});
