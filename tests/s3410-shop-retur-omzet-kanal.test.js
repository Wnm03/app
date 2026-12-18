'use strict';
// S3410: retur parsial berdana, pelacak omzet UMKM, laba per kanal.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const { loadSource } = require('./helpers/loadSource');

function setup(extra) {
  const D = Object.assign({
    accounts: [{ id: 'a1', name: 'Kas' }],
    products: [{ id: 'p1', name: 'Cobek', stock: 0 }, { id: 'p2', name: 'Ulekan', stock: 0 }],
    transactions: [{ id: 'tx1', type: 'income', amount: 190000, accountId: 'a1' }],
    piutang: [],
    cobek: [{
      id: 'sale-1', date: '2026-12-10', txLinkId: 'tx1', subtotal: 200000, diskon: 20000, ongkir: 10000, total: 190000,
      totalCogs: 120000, profit: 60000,
      items: [
        { productId: 'p1', name: 'Cobek', qty: 2, harga: 50000, unitCost: 30000, cogs: 60000 },
        { productId: 'p2', name: 'Ulekan', qty: 4, harga: 25000, unitCost: 15000, cogs: 60000 },
      ],
    }],
    shopInventoryLedger: [], shopReturns: [], shopStockAdjustments: [], shopAuditTrail: [],
  }, extra || {});
  const removed = [];
  const FinanceTxSOT = {
    create(tx) { D.transactions.push(tx); return tx; },
    removeById(id) { removed.push(id); D.transactions = D.transactions.filter((t) => t.id !== id); },
  };
  let n = 0;
  const loaded = loadSource([
    'modules/shop/shop-inventory-ledger.js',
    'modules/shop/generic/product-repository.js',
    'modules/shop/shop-p2.js',
  ], {
    D, save() { return true; }, uid() { return 'u' + (++n); }, todayStr() { return '2026-12-17'; },
    FinanceTxSOT, escapeHtml: (s) => String(s),
    captureShopSaleSnapshot() { return JSON.stringify(D); },
    restoreShopSaleSnapshot(s) { const o = JSON.parse(s); Object.keys(D).forEach((k) => delete D[k]); Object.assign(D, o); },
  }, ['ShopReturn', 'ShopTaxTrack', 'ShopChannelReport']);
  return { D, removed, R: loaded.ShopReturn, T: loaded.ShopTaxTrack, C: loaded.ShopChannelReport };
}

test('nilai retur: diskon dibagi sebanding, ongkir tidak ikut', () => {
  const { R } = setup();
  const sale = { subtotal: 200000, diskon: 20000, items: [{ productId: 'p1', qty: 2, harga: 50000, unitCost: 30000, cogs: 60000 }, { productId: 'p2', qty: 4, harga: 25000, unitCost: 15000, cogs: 60000 }] };
  const v = R.value(sale, { p1: 1 });
  assert.equal(v.refund, 45000); // 50.000 - 10% diskon
  assert.equal(v.cogs, 30000);
});

test('efek laba: restock mengembalikan modal, rusak tidak, biaya retur mengurangi', () => {
  const { R } = setup();
  assert.equal(R.profitDelta(45000, 30000, true, 5000), -20000);
  assert.equal(R.profitDelta(45000, 30000, false, 5000), -50000);
});

test('retur parsial layak jual: stok, kas, laba, omzet konsisten', () => {
  const { D, R } = setup();
  const r = R.post('sale-1', { qtyByProduct: { p1: 1 }, fee: 5000, restock: true });
  assert.equal(r.ok, true, r.message);
  const sale = D.cobek[0];
  assert.equal(D.products[0].stock, 1);
  assert.equal(sale.returnRefund, 45000);
  assert.equal(sale.profit, 60000 - 45000 + 30000 - 5000);
  const refundTx = D.transactions.find((t) => t.cobekReturnId);
  assert.equal(refundTx.type, 'expense');
  assert.equal(refundTx.amount, 50000);
  assert.equal(refundTx.accountId, 'a1');
  assert.equal(JSON.stringify(R.remaining(sale).map((x) => [x.productId, x.qty])), JSON.stringify([['p1', 1], ['p2', 4]]));
  assert.equal(sale.returnCompletionStatus, 'PARTIAL');
});

test('retur barang rusak: stok tidak bertambah, modal tidak kembali', () => {
  const { D, R } = setup();
  const r = R.post('sale-1', { qtyByProduct: { p2: 2 }, restock: false });
  assert.equal(r.ok, true, r.message);
  assert.equal(D.products[1].stock, 0);
  assert.equal(D.cobek[0].returnCogsReversed || 0, 0);
  assert.equal(D.shopReturns.length, 1, 'retur rusak tetap tercatat sebagai bukti');
  assert.equal(D.cobek[0].profit, 60000 - 45000);
});

test('retur ditolak: melebihi sisa, tanpa qty, piutang terbuka, refund melebihi batas', () => {
  const { D, R } = setup();
  assert.equal(R.post('sale-1', { qtyByProduct: { p1: 3 } }).ok, false);
  assert.equal(R.post('sale-1', { qtyByProduct: {} }).ok, false);
  assert.equal(R.post('sale-1', { qtyByProduct: { p1: 1 }, refund: 999999 }).ok, false);
  assert.equal(D.transactions.length, 1, 'tidak ada transaksi tertinggal setelah penolakan');
  D.piutang.push({ id: 'pt', lunas: false });
  D.cobek[0].piutangLinkId = 'pt';
  assert.match(R.blocked(D.cobek[0]), /piutang/);
});

test('batalkan transaksi menghapus pengeluaran retur', () => {
  const { D, removed, R } = setup();
  R.post('sale-1', { qtyByProduct: { p1: 1 } });
  const id = D.transactions.find((t) => t.cobekReturnId).id;
  R.onSaleDeleted(D.cobek[0]);
  assert.equal(JSON.stringify(removed), JSON.stringify([id]));
});

test('omzet UMKM: status per ambang dan proyeksi', () => {
  const { D, T } = setup();
  const mk = (amt) => { D.cobek = [{ id: 'x', date: '2026-06-01', items: [{}], subtotal: amt, diskon: 0 }]; return T.summary(new Date(2026, 11, 17)); };
  assert.equal(mk(100000000).status, 'AMAN');
  assert.equal(mk(360000000).status, 'MENDEKATI');
  const over = mk(600000000);
  assert.equal(over.status, 'LEWAT_BEBAS');
  assert.equal(over.taxDue, 500000);
  assert.equal(mk(5000000000).status, 'LEWAT_UMKM');
  D.cobek = [{ id: 'x', date: '2026-06-01', items: [{}], subtotal: 600000000, diskon: 0, returnRefund: 150000000 }];
  assert.equal(T.summary(new Date(2026, 11, 17)).omzet, 450000000, 'retur mengurangi omzet');
  D.cobek = [{ id: 'y', date: '2025-06-01', items: [{}], subtotal: 900000000, diskon: 0 }];
  assert.equal(T.summary(new Date(2026, 11, 17)).omzet, 0, 'tahun lain tidak dihitung');
});

test('laba per kanal: potongan nyata bila sudah cair, perkiraan bila belum', () => {
  const { C } = setup();
  const rows = C.aggregate([
    { items: [{}], subtotal: 100000, diskon: 0, totalCogs: 60000, profit: 30000 },
    { items: [{}], channel: 'shopee', subtotal: 100000, diskon: 0, totalCogs: 60000, fees: { total: 8000 }, profit: 32000 },
    { items: [{}], channel: 'shopee', subtotal: 100000, diskon: 0, totalCogs: 60000, fees: { total: 8000, packaging: 1000 }, settlement: { paidAt: 'x', actualCut: 12000 }, tax: { expense: 500 }, profit: 26500 },
  ]);
  const shopee = rows.find((r) => r.channel === 'shopee');
  assert.equal(shopee.count, 2);
  assert.equal(shopee.fee, 8000 + 13000);
  assert.equal(shopee.estimated, 1);
  assert.equal(shopee.profit, 58500);
  assert.equal(rows.find((r) => r.channel === 'offline').margin, 30);
});

test('kontrak sambungan: build, modal, baris riwayat, batal, edit, laporan', () => {
  const rd = (f) => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  assert.match(rd('scripts/build.js'), /modules\/shop\/shop-p2\.js/);
  assert.match(rd('index.html'), /id="shopReturnModal"/);
  const order = rd('modules/shop/cobek-order.js');
  assert.match(order, /ShopReturn\.canReturn\(t\)/);
  assert.match(order, /ShopReturn\.onSaleDeleted\(t\)/);
  assert.match(order, /ShopReturn\.hasReturns\(t\)/);
  assert.match(order, /ShopP2\.mountLaporan\(\)/);
  assert.match(order, /Number\(t\.returnRefund\)/);
});

test('shop-p2 hanya bergantung pada kode yang ikut bundle (bukan shop-sot-governance)', () => {
  const rd = (f) => fs.readFileSync(require('path').join(__dirname, '..', f), 'utf8');
  assert.doesNotMatch(rd('modules/shop/shop-p2.js'), /ShopSotGovernance/);
  const build = rd('scripts/build.js');
  assert.doesNotMatch(build, /shop-sot-governance/, 'jika governance masuk bundle, tinjau ulang pilihan ini');
});
