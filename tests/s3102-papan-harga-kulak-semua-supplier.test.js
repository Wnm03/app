'use strict';
// S3102 — Banding Kulak menampilkan SEMUA supplier (termasuk yang belum ada harga) + Papan Harga Kulak
// (semua barang x semua supplier) dengan pencarian. Read-only: tidak menulis data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const engine = () => loadSource(['modules/shop/purchase-compare-engine.js'], {}, ['PurchaseCompareEngine']).PurchaseCompareEngine;
const sups = [{ id: 's1', name: 'Toko Alfa' }, { id: 's2', name: 'Grosir Beta' }, { id: 's3', name: 'CV Gamma' }, { id: 's4', name: 'UD Delta' }];
const tx = (id, date, items) => ({ id, type: 'expense', date, amount: items.reduce((s, i) => s + i.qty * i.hargaBeli, 0), stockItems: items });
const it = (qty, hargaBeli, produsenId, productId) => ({ productId, qty, hargaBeli, produsenId });

test('priceTable: semua supplier muncul — real, master, supplier utama; sisanya di noPrice; urut termurah', () => {
  const e = engine();
  const p = { id: 'p1', name: 'Cobek 21cm', satuan: 'pcs', hargaBeli: 12000, produsenId: 's3', hargaByProdusen: { s2: 9000 } };
  const t = e.priceTable(p, sups, [tx('t1', '2026-11-01', [it(2, 10000, 's1', 'p1')])], [], { today: '2026-12-04' });
  assert.equal(t.rows.map(r => r.supplierId).join(','), 's2,s1,s3');
  assert.equal(t.rows.map(r => r.source).join(','), 'master,real,produk');
  assert.equal(t.noPrice.join(','), 's4');
  assert.equal(t.best.supplierId, 's2');
  assert.equal(t.rows[1].diff, 1000);
  assert.equal(t.rows[0].best, true);
});

test('priceTable: harga nyata menang atas master; supplier utama tanpa hargaBeli valid tidak dikarang', () => {
  const e = engine();
  const p = { id: 'p1', satuan: 'pcs', hargaBeli: 0, produsenId: 's3', hargaByProdusen: { s1: 5000 } };
  const t = e.priceTable(p, sups, [tx('t1', '2026-11-01', [it(1, 7000, 's1', 'p1')])], [], { today: '2026-12-04' });
  assert.equal(t.rows.length, 1);
  assert.equal(t.rows[0].price, 7000);
  assert.equal(t.rows[0].master, 5000);
  assert.equal(t.noPrice.join(','), 's2,s3,s4');
});

test('priceTable: harga sama = keduanya termurah; produk tanpa id / tanpa supplier aman', () => {
  const e = engine();
  const p = { id: 'p1', satuan: 'pcs', hargaByProdusen: { s1: 5000, s2: 5000, s3: 6000 } };
  const t = e.priceTable(p, sups, [], [], {});
  assert.equal(t.rows.map(r => r.best).join(','), 'true,true,false');
  assert.equal(e.priceTable(null, sups, [], []).rows.length, 0);
  assert.equal(e.priceTable({ id: 'x' }, [], [], []).rows.length, 0);
});

function ui(D) {
  const ctx = loadSource(['modules/shop/purchase-compare-engine.js', 'modules/shop/purchase-compare-ui.js'], { D, todayStr: () => '2026-12-04' }, ['PurchaseCompareEngine', 'ShopPurchaseCompare']);
  return ctx.ShopPurchaseCompare;
}
const D0 = () => ({
  purchaseOrders: [], transactions: [tx('t1', '2026-11-20', [it(2, 10000, 's1', 'p1')])],
  produsen: sups,
  products: [
    { id: 'p1', name: 'Cobek 21cm', satuan: 'pcs', hargaByProdusen: { s2: 9000 } },
    { id: 'p2', name: 'Ulekan Batu', satuan: 'pcs', hargaByProdusen: { s3: 20000 } },
  ],
});

test('Banding Kulak per barang: supplier tanpa harga tampil di lipatan, tidak hilang', () => {
  const U = ui(D0());
  const html = U._realCompareHtml(D0(), D0().products[0], 3);
  assert.match(html, /Toko Alfa/); assert.match(html, /Grosir Beta/);
  assert.match(html, /2 supplier belum ada harga/); assert.match(html, /CV Gamma/); assert.match(html, /UD Delta/);
  assert.match(html, /Termurah:<\/b> Grosir Beta/);
});

test('Papan Harga mode Per Barang: semua barang, semua supplier berharga, pencarian barang & supplier', () => {
  const d = D0(); const U = ui(d);
  U._board.q = ''; U._board.mode = 'barang';
  let h = U.boardHtml(d);
  assert.match(h, /Cobek 21cm/); assert.match(h, /Ulekan Batu/); assert.match(h, /2 dari 2 barang|2 dari 2/);
  U._board.q = 'ulekan'; h = U.boardHtml(d);
  assert.match(h, /Ulekan Batu/); assert.doesNotMatch(h, /Cobek 21cm/);
  U._board.q = 'gamma'; h = U.boardHtml(d);   // cari supplier -> barang yang punya harga dari supplier itu
  assert.match(h, /Ulekan Batu/); assert.doesNotMatch(h, /Cobek 21cm/);
  U._board.q = 'tidak-ada'; assert.match(U.boardHtml(d), /Tidak ada barang atau supplier yang cocok/);
});

test('Papan Harga mode Per Supplier: semua supplier tampil, termasuk yang belum punya harga', () => {
  const d = D0(); const U = ui(d);
  U._board.q = ''; U._board.mode = 'supplier';
  const h = U.boardHtml(d);
  ['Toko Alfa', 'Grosir Beta', 'CV Gamma', 'UD Delta'].forEach(n => assert.match(h, new RegExp(n)));
  assert.match(h, /0 barang berharga/); assert.match(h, /4 dari 4 supplier/);
});

test('Papan Harga: paginasi 20 grup + tombol lanjut; render tidak menulis D', () => {
  const d = D0();
  for (let i = 0; i < 30; i++) d.products.push({ id: 'x' + i, name: 'Barang ' + i, satuan: 'pcs', hargaByProdusen: { s1: 1000 + i } });
  const before = JSON.stringify(d); const U = ui(d);
  U._board.q = ''; U._board.mode = 'barang'; U._board.limit = 20;
  let h = U.boardHtml(d);
  assert.match(h, /Tampilkan 12 lagi \(20 dari 32\)/);
  U._board.limit = 40; h = U.boardHtml(d);
  assert.doesNotMatch(h, /Tampilkan \d+ lagi/);
  assert.equal(JSON.stringify(d), before);
});

test('Markup: kartu papan ada di index.html & app_production.html (paritas) dan pencarian lama tetap ada', () => {
  const fs = require('node:fs'), path = require('node:path');
  ['index.html', 'app_production.html'].forEach(f => {
    const s = fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
    assert.ok(s.includes('id="pcBoardSearch"') && s.includes('id="pcBoardResult"'), f);
    assert.ok(s.includes('id="pcCompareProduct"') && s.includes('id="pcNeedQty"'), f + ' pembanding lama harus tetap');
  });
});
