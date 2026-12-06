'use strict';
// S2925 — alat ralat "pindah produk pada catatan pembelian": plan murni, apply atomik & idempoten,
// stok/penjualan tidak berubah. Memakai loadSource; perbandingan lintas-realm lewat JSON/join (bukan deepStrictEqual).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const FILES = ['modules/shop/purchase-compare-engine.js', 'modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js', 'modules/shop/shop-canonical-writer.js', 'modules/shop/purchase-reassign-engine.js'];
const SRC = 'p_src', SMALL = 'p_sedang', BIG = 'p_besar';
const SUP_A = 's_andan', SUP_B = 's_selo';
const J = x => JSON.stringify(x);

function fixture() {
  const tx = (id, date, items, extra = {}) => ({ id, type: 'expense', category: 'Bisnis', subcategory: 'Cobek', accountId: 'acc', date, amount: items.reduce((s, i) => s + i.qty * i.hargaBeli, 0), stockItems: items, ...extra });
  const it = (productId, qty, hargaBeli, produsenId) => ({ productId, name: productId === SRC ? 'Muntu' : productId, qty, hargaBeli, produsenId, kategoriId: 'ck1' });
  return {
    products: [
      { id: SRC, name: 'Muntu', stock: 1, hargaBeli: 3000, hargaJual: 10000, hargaReseller: 5000, kategoriId: 'ck1', produsenId: SUP_A, ownership: 'SELF', hargaByProdusen: { [SUP_B]: 4000, [SUP_A]: 3000 } },
      { id: SMALL, name: 'muntu sedang', stock: 1, hargaBeli: 3000, hargaJual: 8000, kategoriId: 'ck1', produsenId: SUP_B, ownership: 'SELF', hargaByProdusen: { [SUP_A]: 3000, [SUP_B]: 3000 } },
      { id: BIG, name: 'muntu besar', stock: 4, hargaBeli: 3500, hargaJual: 0, kategoriId: 'ck1', produsenId: SUP_A, ownership: 'SELF', hargaByProdusen: { [SUP_A]: 3500 } }
    ],
    produsen: [{ id: SUP_A, name: 'andan' }, { id: SUP_B, name: 'selo merah' }],
    purchaseOrders: [], purchaseQuotes: [],
    transactions: [
      // header lama (stockProductId/stockQty) menunjuk sumber -> harus ikut dipindah
      tx(1, '2026-07-01', [it(SRC, 3, 4000, SUP_B), it(SRC, 3, 4000, SUP_B), it('lain', 1, 13000, SUP_B)], { stockProductId: SRC, stockQty: 3 }),
      tx(2, '2026-07-12', [it(SRC, 5, 3000, SUP_A)]),
      tx(3, '2026-08-10', [it(SRC, 5, 2500, SUP_A)]),
      tx(4, '2026-09-22', [it(SRC, 1, 4000, SUP_A)], { stockProductId: SRC, stockQty: 1 }),
      tx(5, '2026-10-20', [it(SRC, 5, 4000, SUP_B)]),
      tx(6, '2026-11-28', [it(BIG, 4, 3500, SUP_A)])
    ],
    cobek: [{ id: 'n1', items: [{ productId: SRC, qty: 34 }] }], inventoryTransfers: [], shopAuditTrail: []
  };
}
const SPEC = () => ({ sourceProductId: SRC, rules: [{ hargaBeli: 2500, newName: 'muntu kecil' }, { hargaBeli: 3000, targetProductId: SMALL }, { hargaBeli: 4000, targetProductId: BIG }] });
function load(d, extra = {}) {
  let saves = 0;
  const ctx = loadSource(FILES, { D: d, save: () => { saves++; return extra.saveResult === undefined ? true : extra.saveResult; }, ...(extra.globals || {}) }, ['PurchaseReassignEngine', 'ProductRepository', 'FinanceTxSOT']);
  return { E: ctx.PurchaseReassignEngine, ctx, saves: () => saves };
}

test('normalizeSpec menolak aturan tidak valid (harga, target ganda/kosong, target = sumber, duplikat)', () => {
  const { E } = load(fixture());
  const bad = (rules, src = SRC) => E.normalizeSpec({ sourceProductId: src, rules });
  assert.equal(bad([{ hargaBeli: 0, targetProductId: BIG }]).ok, false);
  assert.equal(bad([{ hargaBeli: 3000 }]).ok, false);
  assert.equal(bad([{ hargaBeli: 3000, targetProductId: BIG, newName: 'x' }]).ok, false);
  assert.equal(bad([{ hargaBeli: 3000, targetProductId: SRC }]).ok, false);
  assert.equal(bad([{ hargaBeli: 3000, targetProductId: BIG }, { hargaBeli: 3000, targetProductId: SMALL }]).ok, false);
  assert.equal(bad([], '').ok, false);
  assert.equal(bad([{ hargaBeli: 3000, targetProductId: BIG }]).ok, true);
});

test('plan: memetakan per harga, total pcs benar, stok tidak berubah, header lama ikut, dan MURNI (data tidak berubah)', () => {
  const d = fixture(); const before = J(d); const { E } = load(d);
  const p = E.plan(d, SPEC());
  assert.equal(p.ok, true);
  assert.equal(p.totals.pcs, 3 + 3 + 5 + 5 + 1 + 5);
  assert.equal(p.totals.rows, 6);
  assert.equal(p.totals.transactions, 5);
  assert.equal(p.totals.stockDelta, 0);
  const by = n => p.targets.find(t => t.name === n);
  assert.equal(by('muntu kecil').pcs, 5); assert.equal(by('muntu kecil').willCreate, true);
  assert.equal(by('muntu sedang').pcs, 5);
  assert.equal(by('muntu besar').pcs, 3 + 3 + 1 + 5);
  assert.equal(p.source.remainingPurchases, 0);
  assert.equal(p.headerMoves.map(h => h.txId + '>' + h.targetKey).join('|'), `1>${BIG}|4>${BIG}`);
  assert.equal(J(d), before, 'plan() tidak boleh mengubah data');
});

test('plan: harga terakhir per supplier sesudah dipindah memakai pembelian nyata (andan besar 3500 tetap, selo merah 4000 masuk)', () => {
  const d = fixture(); const { E } = load(d);
  const big = E.plan(d, SPEC()).targets.find(t => t.productId === BIG);
  assert.equal(big.lastBySupplierAfter.map(x => x.supplierName + ':' + x.unitCost).sort().join(','), 'andan:3500,selo merah:4000');
  assert.equal(big.masterAfter[SUP_A], 3500, 'pembelian terakhir andan (28 Nov, 3500) lebih baru dari yang dipindah (22 Sep, 4000)');
  assert.equal(big.masterAfter[SUP_B], 4000);
});

test('plan: baris yang tidak cocok aturan tetap di sumber dan dilaporkan; aturan per-supplier menang atas aturan umum', () => {
  const d = fixture(); d.transactions.push({ id: 9, type: 'expense', date: '2026-11-30', amount: 7000, stockItems: [{ productId: SRC, qty: 2, hargaBeli: 3500, produsenId: SUP_A }] });
  const { E } = load(d);
  const p = E.plan(d, SPEC());
  assert.equal(p.unmapped.length, 1); assert.equal(p.source.remainingPcs, 2);
  assert.match(p.warnings.join('|'), /tidak cocok aturan/);
  const spec = SPEC(); spec.rules.push({ hargaBeli: 3000, supplierId: SUP_B, targetProductId: BIG });
  const q = E.plan(d, spec); // 3000 oleh andan -> sedang (umum); 3000 oleh selo merah -> besar (spesifik); di fixture hanya andan membeli 3000
  assert.equal(q.targets.find(t => t.productId === SMALL).pcs, 5);
});

test('apply: pindah atomik, produk baru ikut kategori/produsen, harga master lewat gerbang, stok & penjualan utuh, 1 audit', () => {
  const d = fixture(); const stock0 = J(d.products.map(p => [p.id, p.stock])); const cobek0 = J(d.cobek);
  const { E, saves } = load(d);
  const r = E.apply(SPEC());
  assert.equal(r.ok, true, r.reason);
  assert.equal(d.transactions.some(t => t.stockItems.some(i => i.productId === SRC)), false);
  assert.equal(d.transactions.some(t => t.stockProductId === SRC), false, 'header lama tidak boleh menunjuk sumber lagi');
  assert.equal(d.transactions[0].stockProductId, BIG);
  const kecil = d.products.find(p => p.name === 'muntu kecil');
  assert.ok(kecil); assert.equal(kecil.stock, 0); assert.equal(kecil.kategoriId, 'ck1'); assert.equal(kecil.produsenId, SUP_A);
  assert.equal(kecil.hargaBeli, 2500); assert.equal(kecil.hargaJual, 0); assert.equal(J(kecil.hargaByProdusen), J({ [SUP_A]: 2500 }));
  assert.equal(d.transactions[2].stockItems[0].productId, kecil.id);
  assert.equal(d.transactions[2].stockItems[0].name, 'muntu kecil', 'nama rincian ikut produk baru');
  assert.equal(J(d.products.filter(p => p.id !== kecil.id).map(p => [p.id, p.stock])), stock0, 'stok semua produk lama identik');
  assert.equal(J(d.cobek), cobek0, 'penjualan lama tidak disentuh');
  assert.equal(d.transactions.find(t => t.id === 1).amount, 3 * 4000 + 3 * 4000 + 13000, 'amount transaksi tidak diubah oleh ralat');
  assert.equal(d.shopAuditTrail.length, 1);
  assert.equal(d.shopAuditTrail[0].action, 'PURCHASE_PRODUCT_REASSIGN'); assert.equal(d.shopAuditTrail[0].after.stockDelta, 0);
  assert.equal((d.shopInventoryLedger || []).length, 0, 'tidak ada ledger stok: ralat ini bukan mutasi stok');
  assert.equal(saves(), 1);
  // harga master sumber dibersihkan hanya untuk harga yang dipindah
  const src = d.products.find(p => p.id === SRC); assert.equal(J(src.hargaByProdusen), J({}));
});

test('apply: idempoten — panggilan kedua no-op, tidak menambah audit/produk', () => {
  const d = fixture(); const { E, saves } = load(d);
  assert.equal(E.apply(SPEC()).ok, true);
  const snap = J(d); const n = saves();
  const r2 = E.apply(SPEC());
  assert.equal(r2.ok, true); assert.equal(r2.noop, true);
  assert.equal(J(d), snap); assert.equal(saves(), n);
});

test('apply: save() gagal -> rollback penuh (produk, transaksi, audit)', () => {
  const d = fixture(); const before = J(d);
  const { E } = load(d, { saveResult: false });
  const r = E.apply(SPEC());
  assert.equal(r.ok, false); assert.match(r.reason, /dibatalkan/);
  assert.equal(J(d), before);
});

test('apply: kegagalan gerbang harga di tengah jalan -> rollback penuh, termasuk produk baru', () => {
  const d = fixture(); const before = J(d);
  const { E, ctx } = load(d);
  ctx.ProductRepository.mutateSetHargaProdusen = () => ({ ok: false, reason: 'gerbang ditolak (uji)' });
  const r = E.apply(SPEC());
  assert.equal(r.ok, false); assert.match(r.reason, /gerbang ditolak/);
  assert.equal(J(d), before); assert.equal(d.products.some(p => p.name === 'muntu kecil'), false);
});

test('apply: keepExistingMaster tidak menimpa harga master yang sudah ada; produk sumber dengan harga manual berbeda tidak dibersihkan', () => {
  const d = fixture(); d.transactions.push({ id: 7, type: 'expense', date: '2026-12-01', amount: 4000, stockItems: [{ productId: BIG, qty: 1, hargaBeli: 3800, produsenId: SUP_B }] });
  d.products[0].hargaByProdusen[SUP_A] = 3100; // manual, tidak sama dengan harga yang dipindah (2500/3000/4000)
  d.products[2].hargaByProdusen[SUP_B] = 3900;
  const { E } = load(d);
  const spec = SPEC(); spec.keepExistingMaster = true;
  const r = E.apply(spec); assert.equal(r.ok, true, r.reason);
  assert.equal(d.products.find(p => p.id === BIG).hargaByProdusen[SUP_B], 3900);
  assert.equal(d.products.find(p => p.id === SRC).hargaByProdusen[SUP_A], 3100, 'harga manual berbeda dipertahankan');
});

test('plan: nama produk baru yang sudah ada dipakai ulang (tidak membuat duplikat)', () => {
  const d = fixture(); d.products.push({ id: 'p_kecil', name: 'Muntu  Kecil', stock: 0, kategoriId: 'ck1', hargaByProdusen: {} });
  const { E } = load(d);
  const p = E.plan(d, SPEC());
  const t = p.targets.find(x => x.pcs === 5 && x.name !== 'muntu sedang');
  assert.equal(t.willCreate, false); assert.equal(t.productId, 'p_kecil');
});

test('apply: gerbang tidak tersedia -> ditolak sebelum data berubah', () => {
  const d = fixture(); const before = J(d);
  const { E, ctx } = load(d);
  ctx.FinanceTxSOT = undefined; // simulasikan modul keuangan belum dimuat
  const r = E.apply(SPEC());
  assert.equal(r.ok, false); assert.equal(J(d), before);
});

test('verifikasi pada backup nyata (dilewati bila file tidak ada): 36 pcs, kecil 5 / sedang 19 / besar 12, tidak ada Muntu tersisa, stok sama', { skip: !fs.existsSync(process.env.S2925_BACKUP || '/nonexistent') }, () => {
  const d = JSON.parse(fs.readFileSync(process.env.S2925_BACKUP, 'utf8'));
  const M = 'prod_1782864742804_1782864742805';
  const spec = { sourceProductId: M, rules: [{ hargaBeli: 2500, newName: 'muntu kecil' }, { hargaBeli: 3000, targetProductId: 'prod_1793425322579_1793425322579' }, { hargaBeli: 4000, targetProductId: 'prod_1793425322578_1793425322578' }] };
  const { E } = load(d);
  const p = E.plan(d, spec);
  assert.equal(p.totals.pcs, 36);
  assert.equal(p.targets.map(t => t.name + ':' + t.pcs).sort().join(','), 'muntu besar:12,muntu kecil:5,muntu sedang:19');
  assert.equal(p.source.remainingPurchases, 0);
});

test('UI & build: tanpa inline handler, window.X terpasang, terdaftar di GROUP_B setelah engine pembanding', () => {
  const root = path.join(__dirname, '..');
  const ui = fs.readFileSync(path.join(root, 'modules/shop/purchase-reassign-ui.js'), 'utf8');
  const eng = fs.readFileSync(path.join(root, 'modules/shop/purchase-reassign-engine.js'), 'utf8');
  assert.doesNotMatch(ui, /\son(click|change|input)=/i);
  assert.match(ui, /window\.ShopPurchaseReassign = ShopPurchaseReassign/);
  assert.match(eng, /window\.PurchaseReassignEngine = PurchaseReassignEngine/);
  const build = fs.readFileSync(path.join(root, 'scripts/build.js'), 'utf8');
  // S3197: Shop lazy -> urutan dibaca dari SHOP_FEATURE_SCRIPTS (feature-lazy-loader.js).
  const lazySrc = fs.readFileSync(path.join(root, 'modules/shared/feature-lazy-loader.js'), 'utf8');
  const g = lazySrc.match(/const SHOP_FEATURE_SCRIPTS = \[(.*?)\n\];/s)[1];
  const files = [...g.matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
  assert.ok(files.indexOf('modules/shop/purchase-reassign-engine.js') > files.indexOf('modules/shop/purchase-compare-engine.js'));
  assert.ok(files.indexOf('modules/shop/purchase-reassign-ui.js') > files.indexOf('modules/shop/purchase-reassign-engine.js'));
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  ['ShopPurchaseReassign.preview', 'ShopPurchaseReassign.addRule'].forEach(a => assert.ok(html.includes('data-action="' + a + '"'), a));
});
