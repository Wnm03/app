const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function load(D) {
  const ctx = { D };
  vm.createContext(ctx);
  const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'modules/shop', f), 'utf8');
  vm.runInContext(src('profit-engine.js') + '\n' + src('shop-p0.js') + '\nthis.ShopHPP=ShopHPP;this.ShopChannel=ShopChannel;', ctx);
  return ctx;
}

test('HPP rata-rata tertimbang dan pembatalan penerimaan', () => {
  const { ShopHPP } = load({});
  const p = { stock: 10, hargaBeli: 1000 };
  const snap = ShopHPP.before(p);
  p.stock = 20; p.hargaBeli = 2000;
  ShopHPP.after(p, snap, 10, 2000);
  assert.strictEqual(ShopHPP.unit(p), 1500);
  ShopHPP.unreceive(p, 10, 2000);
  p.stock = 10;
  assert.strictEqual(ShopHPP.unit(p), 1000);
});

test('harga beli diubah manual: rata-rata lama diabaikan', () => {
  const { ShopHPP } = load({});
  assert.strictEqual(ShopHPP.unit({ hargaBeli: 3000, hppAvg: 1500, hppRef: 2000 }), 3000);
});

test('ongkos angkut dibagi sebanding nilai beli', () => {
  const { ShopHPP } = load({});
  const out = ShopHPP.landedUnits([{ qty: 1, hargaBeli: 1000 }, { qty: 1, hargaBeli: 3000 }], 400);
  assert.deepStrictEqual(Array.from(out), [1100, 3300]);
});

test('tanpa isian kanal record tidak berubah', () => {
  const { ShopChannel } = load({});
  const sale = { subtotal: 100000, diskon: 0, totalCogs: 60000, profit: 40000 };
  ShopChannel.apply(sale, { channel: 'offline', adminPct: '' });
  assert.deepStrictEqual(Object.keys(sale), ['subtotal', 'diskon', 'totalCogs', 'profit']);
});

test('biaya kanal mengurangi laba; edit memakai tarif tersimpan; kembali offline memulihkan', () => {
  const { ShopChannel } = load({});
  const sale = { subtotal: 100000, diskon: 0, totalCogs: 60000, profit: 40000 };
  ShopChannel.apply(sale, { channel: 'shopee', adminPct: '8', adminFixed: '1250', taxWithheld: '500' });
  assert.strictEqual(sale.profit, 40000 - 8000 - 1250);
  assert.strictEqual(sale.settlement.estimate, 100000 - 9250 - 500);
  assert.strictEqual(sale.settlement.amount, null);
  sale.subtotal = 200000; sale.totalCogs = 120000;
  ShopChannel.apply(sale, undefined);
  assert.strictEqual(sale.profit, 80000 - 16000 - 1250);
  ShopChannel.apply(sale, { channel: 'offline' });
  assert.strictEqual(sale.profit, 80000);
  assert.strictEqual(sale.channel, undefined);
});

test('backfill hanya item tanpa HPP, ditandai perkiraan, laba tetap', () => {
  const D = { products: [{ id: 'a', hargaBeli: 500 }], cobek: [{ profit: 7, items: [{ productId: 'a', qty: 2 }, { productId: 'a', qty: 1, unitCost: 0 }] }] };
  const { ShopHPP } = load(D);
  assert.strictEqual(ShopHPP.applyBackfill(), 1);
  assert.strictEqual(D.cobek[0].items[0].cogs, 1000);
  assert.strictEqual(D.cobek[0].items[0].costBasis, 'ESTIMATE_BACKFILL');
  assert.strictEqual(D.cobek[0].items[1].unitCost, 0);
  assert.strictEqual(D.cobek[0].profit, 7);
});
