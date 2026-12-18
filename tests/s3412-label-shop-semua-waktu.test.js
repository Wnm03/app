'use strict';
// S3412: subkategori 'Cobek' tampil 'Shop' (hanya tampilan) dan label periode bawaan "Semua waktu".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('node:vm');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

function loadShopUI() {
  const ctx = { window: {}, escapeHtml: (s) => String(s), document: { addEventListener() {}, querySelectorAll: () => [], getElementById: () => null }, D: { products: [] } };
  vm.createContext(ctx);
  vm.runInContext(read('modules/shop/shop-ui.js') + '\nthis.ShopUI = ShopUI;', ctx);
  return ctx.ShopUI;
}

test('subLabel: hanya "Cobek" persis yang dipetakan, nilai lain utuh', () => {
  const U = loadShopUI();
  assert.equal(U.subLabel('Cobek'), 'Shop');
  for (const v of ['cobek', 'Cobek Batu', 'Makan', '', undefined]) assert.equal(U.subLabel(v), v);
});

test('identifier data tidak ikut berubah: semua penulis transaksi tetap memakai subcategory "Cobek"', () => {
  for (const f of ['modules/shop/cobek-order.js', 'modules/shop/cobek-etalase.js', 'modules/shop/shop-p1.js', 'modules/shop/shop-p2.js', 'chat-action-handlers.js']) {
    assert.match(read(f), /subcategory: ?'Cobek'/, f);
    assert.doesNotMatch(read(f), /subcategory: ?'Shop'/, f);
  }
  assert.match(read('modules/shared/data-default.js'), /name:'Cobek'/);
  assert.doesNotMatch(read('modules/shared/data-default.js'), /name:'Shop'/);
});

test('tampilan membaca lewat ShopUI.subLabel (daftar transaksi, tautan transaksi, pengelola kategori)', () => {
  assert.equal((read('modules/finance/tx-list-cashflow.js').match(/ShopUI\.subLabel\(t\.subcategory\)/g) || []).length, 2);
  assert.match(read('modules/finance/linktx.js'), /ShopUI\.subLabel\(t\.subcategory\)/);
  assert.match(read('modules/shared/modules-render.js'), /ShopUI\.subLabel\(s\.name\)/);
});

test('label periode: bawaan "selamanya" tampil "Semua waktu"', () => {
  assert.match(read('modules/shop/cobek-order.js'), /selamanya:'Semua waktu'/);
});

// S3413: label di opsi filter saja; ekspor/impor Keuangan tetap nilai asli (format tukar + kunci duplikat).
test('S3413: opsi filter subkategori berlabel tampilan tetapi value tetap nama asli', () => {
  assert.match(read('modules/finance/kategori.js'), /<option value="\$\{escapeHtml\(s\)\}">\$\{escapeHtml\(\(typeof ShopUI!=='undefined'\?ShopUI\.subLabel\(s\):s\)\)\}<\/option>/);
  assert.match(read('modules/finance/linktx.js'), /<option value="\$\{escapeHtml\(s\.name\)\}">\$\{escapeHtml\(\(typeof ShopUI!=='undefined'\?ShopUI\.subLabel\(s\.name\):s\.name\)\)\}<\/option>/);
});

test('S3413: ekspor XLSX/CSV dan kunci duplikat impor TIDAK memakai subLabel', () => {
  const br = read('modules/shared/backup-restore.js');
  assert.doesNotMatch(br, /subLabel/);
  assert.match(br, /t\.date,t\.type==='income'\?'Pemasukan':'Pengeluaran',t\.category,t\.subcategory\|\|''/);
  assert.match(br, /norm\(t\.subcategory\)/);
});
