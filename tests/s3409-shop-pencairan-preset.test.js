const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const vm = require('vm');
const path = require('path');

function load(D) {
  const ctx = { D };
  vm.createContext(ctx);
  const src = (f) => fs.readFileSync(path.join(__dirname, '..', 'modules/shop', f), 'utf8');
  vm.runInContext(src('shop-p0.js') + '\n' + src('shop-p1.js') + '\nthis.ShopChannel=ShopChannel;this.ShopPreset=ShopPreset;this.ShopPayout=ShopPayout;', ctx);
  return ctx;
}

test('preset disimpan per kanal tanpa settlement/pajak; offline ditolak', () => {
  const D = { profile: {} };
  const { ShopPreset } = load(D);
  assert.ok(ShopPreset.set({ channel: 'shopee', adminPct: '8', settlement: '900', taxExpense: '5' }));
  assert.deepStrictEqual(Object.assign({}, ShopPreset.get('shopee')), { adminPct: 8 });
  assert.strictEqual(ShopPreset.set({ channel: 'offline', adminPct: '8' }), false);
});

test('edit sesudah pencairan tetap memakai potongan nyata', () => {
  const { ShopChannel } = load({});
  const sale = { subtotal: 100000, diskon: 0, ongkir: 0, totalCogs: 60000, channel: 'shopee', channelInput: { adminPct: 8 }, settlement: { paidAt: '2026-12-17', amount: 90000, actualCut: 10000 } };
  ShopChannel.apply(sale, undefined);
  assert.strictEqual(sale.profit, 30000);
  assert.strictEqual(sale.settlement.amount, 90000);
});

test('antrean pencairan hanya penjualan non-offline dengan piutang belum dicatat', () => {
  const D = { transactions: [], piutang: [{ id: 'p', nilai: 1, lunas: false }], cobek: [{ id: 'a', channel: 'shopee', piutangLinkId: 'p' }, { id: 'b', piutangLinkId: 'p' }, { id: 'c', channel: 'shopee', piutangLinkId: 'p', settlement: { paidAt: 'x' } }] };
  const { ShopPayout } = load(D);
  assert.deepStrictEqual(Array.from(ShopPayout.pending(), (s) => s.id), ['a']);
});
