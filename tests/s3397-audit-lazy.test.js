'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const FILES = ['engine', 'annotations', 'presenter'].map((x) => `modules/finance/financial-audit-${x}.js`);

test('audit keuangan: tidak ada di bundel, ada di precache SW', () => {
  for (const f of FILES) {
    assert.ok(!read('scripts/build.js').includes(`'${f}'`), f);
    assert.ok(read('sw.js').includes(`'./${f}'`), f);
    assert.ok(read('modules/shared/feature-lazy-loader.js').includes(`'${f}'`), f);
  }
});

test('tombol audit: memuat 3 file ber-?v lalu memanggil fungsi asli; gagal muat bisa dicoba lagi', async () => {
  const loaded = [];
  let gagal = true;
  let dibuka = 0;
  const ctx = {
    console: { error() {}, log() {}, warn() {} },
    document: { querySelector: () => ({ getAttribute: () => 'app-bundle-b.min.js?v=9' }), getElementById: () => null },
  };
  ctx.window = ctx;
  ctx._loadScriptOnce = async (src) => {
    if (gagal) throw new Error('putus');
    loaded.push(src);
    if (src.includes('presenter')) ctx.openFinancialAudit30Menit = () => { dibuka++; };
  };
  vm.createContext(ctx);
  vm.runInContext(read('modules/shared/feature-lazy-loader.js'), ctx);
  await ctx.openFinancialAudit30Menit();
  assert.strictEqual(dibuka, 0);
  gagal = false;
  await ctx.openFinancialAudit30Menit();
  assert.deepStrictEqual(loaded, FILES.map((f) => f + '?v=9'));
  assert.strictEqual(dibuka, 1);
});
