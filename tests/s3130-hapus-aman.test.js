'use strict';
// tests/s3130-hapus-aman.test.js
// S3130 sesi 5 (audit B1, B4, B6, C2, C3, C4, C7): guard & kebersihan tautan saat menghapus. Fixture kecil, bukan angka backup.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { loadSource } = require('./helpers/loadSource');
const { LinkRegistry, LINK_REGISTRY } = require('../modules/shared/link-registry.js');

// ---------- C2: delAcc memindahkan arsip tagihan ----------
function accCtx(D, extra = {}) {
  const toasts = [], confirms = [];
  const ctx = loadSource(['modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/finance/akun.js'], Object.assign({
    D, escapeHtml: (s) => s, fmt: (n) => 'Rp' + n, save: () => true, toast: (m) => toasts.push(m),
    askConfirm: async (m) => { confirms.push(m); return true; }, showChoiceModal: async () => 0,
    renderAccGrid() {}, populateAccFilters() {}, populateKeuFilters() {}, renderDashAccList() {}, renderLapAccList() {}, refreshBillEverywhere() {}, renderCnTab() {},
  }, extra));
  return { ctx, toasts, confirms };
}
test('C2: delAcc menghitung & memindahkan billsArchive (hanya arsip pun dianggap data terkait)', async () => {
  const D = { accounts: [{ id: 'a1', name: 'Cash' }, { id: 'a2', name: 'Bank' }], transactions: [], bills: [], billsArchive: [{ id: 'ba1', accountId: 'a1' }, { id: 'ba2', accountId: 'a2' }], bbmLogs: [], servisLogs: [], cobek: [], targets: [], assets: [] };
  const { ctx, confirms } = accCtx(D);
  await ctx.delAcc(0);
  assert.equal(D.accounts.length, 1);
  assert.equal(D.billsArchive[0].accountId, 'a2');
  assert.match(confirms[0], /dipindahkan/, 'pesan memakai jalur "ada data terkait"');
  assert.deepEqual(LinkRegistry.findOrphans(D, { ids: ['billArchive.accountId'] }), []);
});
test('C2: kontrak registri — tak ada lagi tautan ke akun yang guarded=false', () => {
  const toAcc = LINK_REGISTRY.filter((e) => [].concat(e.to).includes('accounts'));
  assert.deepEqual(toAcc.filter((e) => e.guarded === false).map((e) => e.id), []);
  assert.ok(toAcc.some((e) => e.id === 'billArchive.accountId' && e.guarded === true));
});

// ---------- C4 & B1: Etalase ----------
function etalaseCtx(D, extra = {}) {
  const confirms = [], toasts = [];
  const ctx = loadSource(['modules/shared/link-registry.js', 'modules/shop/cobek-etalase.js'], Object.assign({
    D, escapeHtml: (s) => s, toast: (m) => toasts.push(m), save: () => true, askConfirm: async (m) => { confirms.push(m); return true; },
    renderList() {}, document: { getElementById: () => null }, closeModal() {},
  }, extra));
  return { ctx, confirms, toasts };
}
test('C4: delKategori mengosongkan tx.kategoriId (transaksi tetap ada) dan produk', async () => {
  const D = { cobekKategori: [{ id: 'ck1', name: 'K1' }], products: [{ id: 'p1', kategoriId: 'ck1' }],
    transactions: [{ id: 1, kategoriId: 'ck1', amount: 5 }, { id: 2, kategoriId: 'ckX', amount: 7 }, { id: 3, amount: 1 }] };
  const { ctx, confirms } = etalaseCtx(D);
  await ctx.Etalase.delKategori('ck1');
  assert.equal(D.cobekKategori.length, 0);
  assert.equal(D.transactions.length, 3);
  assert.equal('kategoriId' in D.transactions[0], false);
  assert.equal(D.transactions[1].kategoriId, 'ckX', 'kategori lain tidak disentuh');
  assert.equal(D.products[0].kategoriId, '');
  assert.match(confirms[0], /1 produk dan 1 transaksi/);
});
test('B1: Etalase.delete memberi peringatan terhitung (transaksi pembelian + riwayat stok), tetap bisa dihapus, data keuangan tak diubah', async () => {
  const D = { products: [{ id: 'p1', name: 'Kotak' }, { id: 'p2', name: 'Lain' }], cobek: [], preorders: [],
    transactions: [{ id: 1, stockProductId: 'p1' }, { id: 2, stockItems: [{ productId: 'p1', qty: 1 }, { productId: 'p1', qty: 2 }] }, { id: 3, stockProductId: 'p2' }],
    shopInventoryLedger: [{ productId: 'p1' }, { productId: 'p1' }, { productId: 'p2' }] };
  const before = JSON.stringify(D.transactions);
  const { ctx, confirms } = etalaseCtx(D);
  await ctx.Etalase.delete(0);
  assert.match(confirms[0], /2 transaksi pembelian stok keuangan dan 2 baris riwayat stok/);
  assert.equal(D.products.length, 1);
  assert.equal(JSON.stringify(D.transactions), before);
});
test('B1: produk tanpa rujukan lain -> pesan tanpa peringatan tambahan', async () => {
  const D = { products: [{ id: 'p1', name: 'Kotak' }], cobek: [], preorders: [], transactions: [], shopInventoryLedger: [] };
  const { ctx, confirms } = etalaseCtx(D);
  await ctx.Etalase.delete(0);
  assert.doesNotMatch(confirms[0], /transaksi pembelian/);
  assert.equal(D.products.length, 0);
});

// ---------- B6: delVehicle konfirmasi rinci ----------
test('B6: delVehicle menyebut jumlah data yatim; perilaku hapus tak berubah (catatan tetap ada)', async () => {
  const D = { vehicles: [{ id: 'v1' }, { id: 'v2' }], bbmLogs: [{ id: 1, vehicleId: 'v1' }, { id: 2, vehicleId: 'v2' }], servisLogs: [{ id: 3, vehicleId: 'v1' }], kmLogs: [], partsStock: [{ id: 'st', vehicleId: 'v1' }] };
  const confirms = [];
  const ctx = loadSource(['modules/shared/link-registry.js', 'modules/vehicle/vehicle-core.js'], {
    D, askConfirm: async (m) => { confirms.push(m); return true; }, toast() {}, save: () => true,
    VehicleCanonicalWriter: { removeAt: (i) => D.vehicles.splice(i, 1) }, renderVehicleManageList() {}, renderVehicleSelect() {}, renderCnTab() {},
  });
  await ctx.delVehicle(0);
  assert.match(confirms[0], /1 catatan BBM, 1 catatan servis, 1 stok sparepart/);
  assert.equal(D.vehicles.length, 1);
  assert.equal(D.bbmLogs.length, 2, 'catatan tidak dihapus/dipindah');
  assert.equal(D.bbmLogs[0].vehicleId, 'v1');
});

// ---------- B4: delTx cascade stok bermeta + boundary ----------
test('B4: cascade hapus transaksi mencatat meta ledger (source finance-delete) per produk, kunci idempoten unik', () => {
  const calls = [];
  const D = { products: [{ id: 'p1', stock: 5 }], bbmLogs: [], servisLogs: [], cobek: [], partsStock: [] };
  const ctx = loadSource(['modules/finance/tx-list-cashflow.js'], {
    D, toast() {}, renderStockList() {}, renderShop() {}, renderShopRecent() {},
    ProductRepository: { mutateStockDelta: (p, d, meta) => { calls.push({ id: p.id, d, meta }); p.stock += d; return { ok: true }; } },
  });
  ctx.runTxDeleteCascades({ id: 9, stockItems: [{ productId: 'p1', qty: 1 }, { productId: 'p1', qty: 2 }] });
  ctx.runTxDeleteCascades({ id: 10, stockProductId: 'p1', stockQty: 1 });
  assert.equal(calls.length, 3);
  calls.forEach((c) => { assert.equal(c.meta.source, 'finance-delete'); assert.equal(c.meta.refType, 'transaction'); });
  assert.equal(new Set(calls.map((c) => c.meta.idempotencyKey)).size, 3);
  assert.equal(calls[0].meta.refId, 9);
});
test('B4: boundary atomik delTx memuat shopInventoryLedger & shopAuditTrail', () => {
  const src = fs.readFileSync('modules/finance/tx-list-cashflow.js', 'utf8');
  const i = src.indexOf('FinanceCrossEntityAtomic.begin([');
  const block = src.slice(i, i + 700);
  assert.ok(block.includes("'shopInventoryLedger'") && block.includes("'shopAuditTrail'"));
});

// ---------- C3: revertPurchase toleran beda tipe id ----------
function partCtx(part) {
  return loadSource(['modules/vehicle/stock-command-sot.js'], { D: { partsStock: [part] }, save() {}, AIBus: { emit() {} } });
}
test('C3 (reproduksi): txId string vs angka di riwayat -> riwayat & txRefs ikut dibersihkan', () => {
  const part = { id: 'st1', qty: 3, priceHistory: [{ txId: 100, qty: 1, price: 10, qtyBefore: 0, avgPriceBefore: null }, { txId: 101, qty: 2, price: 20, qtyBefore: 1, avgPriceBefore: 10 }], txRefs: [100, 101], lastTxId: 101 };
  const ctx = partCtx(part);
  const r = ctx.StockCommandSOT.revertPurchase('st1', 2, '101', { saveNow: false, emitEvent: false });
  assert.equal(r.ok, true);
  assert.deepEqual(part.priceHistory.map((h) => h.txId), [100]);
  assert.deepEqual(part.txRefs, [100]);
  assert.equal(part.lastTxId, 100);
  assert.equal(part.qty, 1);
});
test('C3: jalur tipe sama tetap bekerja; replay tidak mengurangi dua kali', () => {
  const part = { id: 'st1', qty: 3, priceHistory: [{ txId: 7, qty: 3, price: 10, qtyBefore: 0, avgPriceBefore: null }], txRefs: [7], lastTxId: 7 };
  const ctx = partCtx(part);
  assert.equal(ctx.StockCommandSOT.revertPurchase('st1', 3, 7, { emitEvent: false }).ok, true);
  assert.equal(part.qty, 0);
  const again = ctx.StockCommandSOT.revertPurchase('st1', 3, 7, { emitEvent: false });
  assert.equal(again.alreadyReverted, true);
  assert.equal(part.qty, 0);
});
const dhBase = () => ({ accounts: [], vehicles: [], bills: [], assets: [], bbmLogs: [], piutang: [], debts: [], budgets: [], categories: { income: [], expense: [] }, cobek: [], lifeBalanceSnapshots: [], products: [], servisLogs: [], wealthSnapshots: [], wishlist: [], workDays: [], renovProjects: [], targets: [] });
const dhRepairD = () => Object.assign(dhBase(), { transactions: [{ id: 1 }], partsStock: [{ id: 'st1', name: 'Oli', qty: 4, priceHistory: [{ txId: 1 }, { txId: 99 }], txRefs: [1, 99], lastTxId: 99 }] });
test('C3: DataHealth.repairPartHistory membuang entri yatim, stok & harga tak berubah, perlu konfirmasi', async () => {
  const D = dhRepairD();
  const confirms = [];
  const ctx = loadSource(['modules/shared/helper-teks.js', 'modules/vehicle/stock-command-sot.js', 'data-health-check.js'], {
    D, openModal() {}, toast() {}, save() {}, askConfirm: async (m) => { confirms.push(m); return true; },
  });
  await ctx.DataHealth.repairPartHistory('st1');
  const p = D.partsStock[0];
  assert.deepEqual(p.priceHistory.map((h) => h.txId), [1]);
  assert.deepEqual(p.txRefs, [1]);
  assert.equal(p.lastTxId, 1);
  assert.equal(p.qty, 4);
  assert.match(confirms[0], /1 entri riwayat harga dan 1 rujukan/);
});
test('C3: repairPartHistory dibatalkan -> data tak berubah', async () => {
  const D = dhRepairD(), before = JSON.stringify(D);
  const ctx = loadSource(['modules/shared/helper-teks.js', 'modules/vehicle/stock-command-sot.js', 'data-health-check.js'], {
    D, openModal() {}, toast() {}, save() {}, askConfirm: async () => false,
  });
  await ctx.DataHealth.repairPartHistory('st1');
  assert.equal(JSON.stringify(D), before);
});

// ---------- C7: biaya servis -> 0 mengembalikan stok pembelian ----------
function c7Ctx(D) {
  return loadSource(['modules/finance/tx-stok-sparepart.js'], {
    D, toast() {}, renderStockList() {}, save() {},
    revertStockUsage: (id, q) => { D.partsStock.find((p) => p.id === id).qty += q; },
    StockCommandSOT: { revertPurchase: (id, q) => { const p = D.partsStock.find((x) => x.id === id); if (p.qty < q) return { ok: false }; p.qty -= q; return { ok: true }; } },
  });
}
test('C7: tx pembelian part + part terpasang di servis -> usage dilepas dulu, lalu pembelian di-revert (stok net 0)', () => {
  const D = { partsStock: [{ id: 'st1', qty: 0 }] };
  const log = { id: 's1', usedPartId: 'st1', usedPartQty: 1, autoLinkedPartStock: true };
  const tx = { id: 5, partStockId: 'st1', partStockQty: 1 };
  const ctx = c7Ctx(D);
  assert.equal(ctx._servisRevertPartPurchaseForRemovedTx(log, tx), true);
  assert.equal(D.partsStock[0].qty, 0);
  assert.equal(log.usedPartId, null);
  assert.equal(log.usedPartQty, 0);
});
test('C7: tx tanpa partStockId tidak menyentuh stok; revert gagal melempar (jangan hapus tx diam-diam)', () => {
  const D = { partsStock: [{ id: 'st1', qty: 0 }] };
  const ctx = c7Ctx(D);
  assert.equal(ctx._servisRevertPartPurchaseForRemovedTx({ id: 's' }, { id: 1 }), false);
  assert.equal(ctx._servisRevertPartPurchaseForRemovedTx({ id: 's' }, null), false);
  assert.throws(() => ctx._servisRevertPartPurchaseForRemovedTx({ id: 's' }, { id: 2, partStockId: 'st1', partStockQty: 1 }), /STOCK_PURCHASE_REVERT_FAILED/);
});
test('C7: servis.js memanggil helper sebelum menghapus tx saat biaya jadi 0', () => {
  const src = fs.readFileSync('modules/vehicle/servis.js', 'utf8');
  const i = src.indexOf('if(cost===0){');
  assert.ok(i > 0);
  const seg = src.slice(i, i + 400);
  assert.ok(seg.indexOf('_servisRevertPartPurchaseForRemovedTx(s,tx)') >= 0);
  assert.ok(seg.indexOf('_servisRevertPartPurchaseForRemovedTx') < seg.indexOf('FinanceTxSOT.removeWhere'));
});

// ---------- registri: stockItems ----------
test('registri: tx.stockItems.productId terdaftar dan terdeteksi', () => {
  const o = LinkRegistry.findOrphans({ products: [{ id: 'p1' }], transactions: [{ id: 1, stockItems: [{ productId: 'p1' }, { productId: 'gone' }] }] }, { ids: ['tx.stockItems.productId'] });
  assert.deepEqual(o.map((x) => x.value), ['gone']);
});
