// S3418: regresi ShopUI tidak terdaftar di build -> tab Shop crash ("ShopUI is not defined") saat ada produk.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const ROOT = path.join(__dirname, '..');

test('shop-ui.js terdaftar di GROUP_A sebelum cobek-etalase.js', () => {
  const b = fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8');
  const i = b.indexOf("'modules/shop/shop-ui.js'");
  assert.ok(i > 0, 'shop-ui.js harus ada di build.js');
  assert.ok(i < b.indexOf("'modules/shop/cobek-etalase.js'"), 'harus dimuat sebelum etalase');
});

test('bundle A mendefinisikan ShopUI (bukan sekadar memakainya)', () => {
  const a = fs.readFileSync(path.join(ROOT, 'app-bundle-a.min.js'), 'utf8');
  assert.match(a, /ShopUI\s*=\s*\{/, 'definisi ShopUI harus ada di bundle');
});

test('Escape menutup menu Tambah (FAB)', () => {
  const s = fs.readFileSync(path.join(ROOT, 'modules/shared/action-wrappers.js'), 'utf8');
  assert.match(s, /key!=='Escape'[\s\S]{0,200}closeAllKeuFabs/);
});
