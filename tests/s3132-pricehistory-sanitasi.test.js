'use strict';
// S3132: sanitizePriceHistory — batas 120 titik, buang titik rusak, 1 titik/hari.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
function load(investments) {
  const D = { investments, investmentTx: [] };
  const ctx = { D, console, document: { getElementById: () => ({}) }, escapeHtml: (x) => String(x), fmt: (n) => String(n),
    sameId: (a, b) => String(a) === String(b), window: {}, todayStr: () => '2026-12-05' };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/investasi.js'), 'utf8'), ctx);
  return { I: vm.runInContext('Investment', ctx), D };
}
test('batasi 120 titik terakhir, urut tanggal', () => {
  const hist = [];
  for (let i = 0; i < 200; i++) hist.push({ d: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), p: 100 + i });
  const { I, D } = load([{ id: 1, priceHistory: hist.slice().reverse() }]);
  assert.strictEqual(I.sanitizePriceHistory(), 1);
  const out = D.investments[0].priceHistory;
  assert.strictEqual(out.length, 120);
  assert.strictEqual(out[119].p, 299);
  assert.ok(out[0].d < out[119].d);
});
test('buang titik rusak & duplikat hari; riwayat kosong dihapus', () => {
  const { I, D } = load([
    { id: 1, priceHistory: [{ d: '2026-12-01', p: 10 }, { d: '2026-12-01', p: 12 }, { d: 'x', p: 5 }, { d: '2026-12-02', p: 0 }, null, { d: '2026-12-03', p: 'abc' }] },
    { id: 2, priceHistory: 'rusak' }, { id: 3 }]);
  I.sanitizePriceHistory();
  assert.strictEqual(JSON.stringify(D.investments[0].priceHistory), JSON.stringify([{ d: '2026-12-01', p: 12 }]));
  assert.strictEqual(D.investments[1].priceHistory, undefined);
  assert.strictEqual(D.investments[2].priceHistory, undefined);
});
test('data sehat tidak berubah', () => {
  const { I, D } = load([{ id: 1, priceHistory: [{ d: '2026-12-01', p: 10 }, { d: '2026-12-02', p: 11 }] }]);
  assert.strictEqual(I.sanitizePriceHistory(), 0);
  assert.strictEqual(D.investments[0].priceHistory.length, 2);
});
