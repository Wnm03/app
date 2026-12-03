'use strict';
// S2924 — Pembanding Harga Kulak membandingkan harga REAL dari pembelian stok per supplier
// (tx.stockItems + po.receipts), bukan hanya penawaran manual. Fungsi engine murni: tidak menulis data.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const engine = () => loadSource(['modules/shop/purchase-compare-engine.js'], {}, ['PurchaseCompareEngine']).PurchaseCompareEngine;
const product = { id: 'p1', name: 'Cobek 21cm', satuan: 'pcs', hargaByProdusen: { s1: 15000, s2: 18000 } };
const tx = (id, date, items, extra = {}) => ({ id, type: 'expense', date, amount: items.reduce((s, i) => s + i.qty * i.hargaBeli, 0), stockItems: items, ...extra });
const item = (qty, hargaBeli, produsenId, productId = 'p1') => ({ productId, qty, hargaBeli, produsenId });

test('realPurchases: baris ganda produk+supplier dalam 1 transaksi digabung tertimbang; tx penerimaan PO tidak dihitung dobel', () => {
  const e = engine();
  const txs = [
    tx('t1', '2026-10-01', [item(3, 4000, 's1'), item(1, 6000, 's1')]),
    tx('t2', '2026-10-02', [item(5, 9999, 's1')], { shopPurchaseId: 'po1' }),
  ];
  const r = e.realPurchases(txs, [], product);
  assert.equal(r.observations.length, 1);
  assert.equal(r.observations[0].qty, 4);
  assert.equal(r.observations[0].unitCost, 4500);
});

test('realPurchases: format lama, tanpa supplier, harga/tanggal tidak valid dikeluarkan dengan alasan (tidak ditebak)', () => {
  const e = engine();
  const txs = [
    { id: 'legacy', type: 'expense', date: '2026-08-03', amount: 30000, stockProductId: 'p1', stockQty: 3, produsenId: 's1' },
    tx('nosup', '2026-09-01', [item(1, 10000, '')]),
    tx('zero', '2026-09-02', [item(1, 0, 's1')]),
    tx('baddate', 'kemarin', [item(1, 10000, 's1')]),
    tx('ok', '2026-09-03', [item(2, 10000, 's1')]),
  ];
  const r = e.realPurchases(txs, [], product);
  assert.equal(r.observations.length, 1);
  assert.equal(r.excluded.length, 4);
  assert.match(r.excluded.find(x => x.refId === 'legacy').reason, /format lama/);
  assert.match(r.excluded.find(x => x.refId === 'nosup').reason, /Supplier tidak tercatat/);
});

test('realPurchases: selisih total transaksi vs rincian diberi peringatan, harga barang tetap harga rincian', () => {
  const e = engine();
  const t = tx('t1', '2026-10-20', [item(1, 16000, 's1'), item(3, 25000, 's1', 'lain')]);
  t.amount = 80000; // rincian 91000
  const r = e.realPurchases([t], [], product);
  assert.equal(r.observations[0].unitCost, 16000);
  assert.match(r.observations[0].warnings[0], /Rp11\.000 lebih kecil/);
});

test('realPurchases: penerimaan PO memakai amount/qty (sudah termasuk ongkir PO dari penawaran)', () => {
  const e = engine();
  const po = { id: 'po1', productId: 'p1', supplierId: 's2', receipts: [{ qty: 4, amount: 74000, unitCost: 1, date: '2026-11-05T03:00:00.000Z' }, { qty: 0, amount: 0 }] };
  const r = e.realPurchases([], [po], product);
  assert.equal(r.observations.length, 1);
  assert.equal(r.observations[0].unitCost, 18500);
  assert.equal(r.observations[0].source, 'po');
  assert.equal(r.observations[0].date, '2026-11-05');
  assert.equal(e.realPurchases([], [{ id: 'x', productId: 'p1', receipts: [{ qty: 1, amount: 1000, date: '2026-11-05' }] }], product).excluded.length, 1);
});

test('compareReal: urut harga pembelian terakhir termurah; peringatan usang, selisih master, dan supplier tidak di master', () => {
  const e = engine();
  const txs = [
    tx('a1', '2026-07-01', [item(1, 13000, 's1')]),
    tx('a2', '2026-11-01', [item(2, 15000, 's1')]),
    tx('b1', '2026-11-19', [item(1, 18000, 's2')]),
    tx('c1', '2026-11-20', [item(1, 9000, 'hilang')]),
  ];
  const obs = e.realPurchases(txs, [], product).observations;
  const c = e.compareReal(obs, product, { requiredQty: 10, today: '2026-12-03', supplierIds: ['s1', 's2'] });
  assert.equal(c.ranked.map(r => r.supplierId).join(','), 's1,s2'); // join: hindari deepEqual lintas-realm vm sandbox
  assert.equal(c.winner.lastUnitCost, 15000);
  assert.equal(c.winner.totalCost, 150000);
  assert.equal(c.ranked[1].differenceFromCheapest, 30000);
  assert.equal(c.winner.purchaseCount, 2);
  assert.equal(c.winner.weightedAvg, 14333);
  assert.equal(c.winner.changePct, 15.38);
  assert.equal(c.winner.warnings.length, 0, 'harga master 15000 sama dgn pembelian terakhir & pembelian 32 hari lalu');
  assert.equal(c.excluded.length, 1);
  const stale = e.compareReal(obs, product, { today: '2027-03-01', supplierIds: ['s1', 's2'] });
  assert.match(stale.ranked[0].warnings.join('|'), /hari lalu/);
  const drift = e.compareReal(obs, { ...product, hargaByProdusen: { s1: 14000 } }, { today: '2026-12-03', supplierIds: ['s1', 's2'] });
  assert.match(drift.ranked[0].warnings.join('|'), /Harga master supplier Rp14\.000 berbeda/);
});

test('compareReal: tanpa data -> ranked kosong dan tidak melempar error', () => {
  const e = engine();
  const c = e.compareReal([], product, {});
  assert.equal(c.ranked.length, 0); assert.equal(c.winner, null);
  assert.equal(e.compareReal(null, null, {}).ranked.length, 0);
});

test('realPriceIncreases: kenaikan >=10% antara 2 pembelian terakhir supplier yang sama', () => {
  const e = engine();
  const txs = [tx('a', '2026-09-01', [item(1, 20000, 's1')]), tx('b', '2026-10-31', [item(1, 22000, 's1')]), tx('c', '2026-09-01', [item(1, 10000, 's2')]), tx('d', '2026-10-31', [item(1, 10500, 's2')])];
  const up = e.realPriceIncreases(txs, [], [product], 10, { supplierIds: ['s1', 's2'] });
  assert.equal(up.length, 1); assert.equal(up[0].supplierId, 's1'); assert.equal(up[0].increasePct, 10);
  assert.equal(e.realPriceIncreases(txs, [], [product], 10, { supplierIds: ['s2'] }).length, 0);
});

test('priceAnomalies: penawaran dengan bonus tidak lagi memberi deviasi palsu (median memakai faktor+bonus)', () => {
  const e = engine();
  const mk = (i) => ({ id: 'q' + i, productId: 'p1', supplierId: 's1', baseUnit: 'pcs', purchaseUnit: 'dus', conversionFactor: 10, bonusBaseQtyPerPackage: 10, unitPrice: 200000, createdAt: '2026-0' + i + '-01T00:00:00Z' });
  assert.equal(e.priceAnomalies([mk(1), mk(2), mk(3), mk(4), mk(5)]).length, 0);
});

function uiCtx(D) {
  const fields = {};
  const field = (id, value) => { fields[id] = { value: String(value), innerHTML: '', textContent: '', style: {}, classList: { add() {}, remove() {}, toggle() {} }, scrollIntoView() {} }; };
  ['pcCompareProduct', 'pcNeedQty', 'pcCompareBaseUnit', 'pcCompareResult', 'pcDashboard', 'pcSupplierDetail', 'pcSupplierResult', 'pcHistoryProduct', 'pcHistoryResult', 'pcProduct', 'pcSupplier', 'pcBaseUnit'].forEach(id => field(id, ''));
  fields.pcCompareProduct.value = 'p1'; fields.pcNeedQty.value = '10'; fields.pcSupplierDetail.value = 's1'; fields.pcHistoryProduct.value = 'p1';
  return { fields, ctx: loadSource(['modules/shop/purchase-compare-engine.js', 'modules/shop/purchase-compare-ui.js'], { D, document: { getElementById: id => fields[id] || null }, todayStr: () => '2026-12-03', withSaveGuard: (_k, _m, fn) => fn(), save() {}, toast() {} }, ['ShopPurchaseCompare', 'PurchaseCompareEngine']) };
}

test('UI: perbandingan menampilkan harga beli nyata per supplier walau belum ada satu pun penawaran', () => {
  const D = { products: [product], produsen: [{ id: 's1', name: 'Selo' }, { id: 's2', name: 'Andan' }], purchaseQuotes: [], purchaseOrders: [], transactions: [tx('a', '2026-11-01', [item(2, 15000, 's1')]), tx('b', '2026-11-19', [item(1, 18000, 's2')])] };
  const { fields, ctx } = uiCtx(D);
  ctx.ShopPurchaseCompare.compare();
  const html = fields.pcCompareResult.innerHTML;
  assert.match(html, /Harga beli nyata dari pembelian stok/);
  assert.match(html, /Termurah:<\/b> Selo Rp 15\.000\/pcs/);
  assert.match(html, /Andan/);
  assert.match(html, /Penawaran supplier \(simulasi\)/);
});

test('UI: dashboard menghitung peluang hemat + kenaikan nyata, barang berpembanding tidak lagi disebut tanpa pembanding; detail supplier & riwayat memuat pembelian nyata', () => {
  const D = { products: [product, { id: 'p2', name: 'Kosong', satuan: 'pcs' }], produsen: [{ id: 's1', name: 'Selo' }, { id: 's2', name: 'Andan' }], purchaseQuotes: [], purchaseOrders: [], transactions: [tx('a', '2026-09-01', [item(1, 13000, 's1')]), tx('b', '2026-11-01', [item(2, 15000, 's1')]), tx('c', '2026-11-19', [item(1, 18000, 's2')])] };
  const { fields, ctx } = uiCtx(D);
  ctx.ShopPurchaseCompare.renderDashboard();
  const dash = fields.pcDashboard.innerHTML;
  assert.match(dash, /Cobek 21cm — Selo lebih murah Rp 3\.000 per pcs dari Andan/);
  assert.match(dash, /Cobek 21cm — Selo naik 15\.38%/);
  assert.match(dash, /Barang tanpa pembanding<\/b><p>Kosong<\/p>/);
  ctx.ShopPurchaseCompare.renderSupplier();
  assert.match(fields.pcSupplierResult.innerHTML, /Cobek 21cm: Rp 15\.000 \/ pcs · 2026-11-01 · 2x beli/);
  ctx.ShopPurchaseCompare.renderHistory();
  assert.match(fields.pcHistoryResult.innerHTML, /Riwayat pembelian nyata/);
  assert.match(fields.pcHistoryResult.innerHTML, /Andan/);
});

test('UI: pembanding nyata tidak mengubah data (tidak ada tulis ke D)', () => {
  const D = { products: [product], produsen: [{ id: 's1', name: 'Selo' }], purchaseQuotes: [], purchaseOrders: [], transactions: [tx('a', '2026-11-01', [item(2, 15000, 's1')])] };
  const before = JSON.stringify(D);
  const { ctx } = uiCtx(D);
  ctx.ShopPurchaseCompare.compare(); ctx.ShopPurchaseCompare.renderDashboard(); ctx.ShopPurchaseCompare.renderSupplier(); ctx.ShopPurchaseCompare.renderHistory();
  assert.equal(JSON.stringify(D), before);
});
