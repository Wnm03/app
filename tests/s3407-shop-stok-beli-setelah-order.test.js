const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shop/cobek-pricing.js'), 'utf8');
const fnSrc = src.match(/function shopRestockRelevan\(p\) \{[\s\S]*?\n\}/)[0];
const make = (stocks) => {
  const D = { products: stocks.map((stock) => ({ stock })) };
  const fn = new Function('D', `${fnSrc}; return shopRestockRelevan;`)(D);
  return D.products.map(fn);
};

test('beli setelah order: produk stok 0 tidak dianggap perlu restock', () => {
  assert.deepEqual(make([0, 0, 0, 0, 2]), [false, false, false, false, true]);
});
test('toko yang menyetok barang tetap memperingatkan stok 0', () => {
  assert.deepEqual(make([0, 3, 4, 5, 6]), [true, true, true, true, true]);
  assert.deepEqual(make([0, 0]), [true, true]);
});
