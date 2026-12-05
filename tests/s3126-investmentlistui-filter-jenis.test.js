'use strict';
// S3126: filter jenis holding + opsi "Milik Sendiri" (S3125) -- Emas/Kripto tetap tampil.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
function load() {
  const els = {};
  const mk = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', classList: { toggle() {} }, insertAdjacentElement() {} });
  const D = { investments: [
    { id: 1, name: 'RD', type: 'Reksa Dana', unit: 1, avgPrice: 100, currentPrice: 110, fundSource: 'titipan', titipanOwner: 'Budi' },
    { id: 2, name: 'Kalung', type: 'Emas', unit: 1, avgPrice: 100, currentPrice: 100 },
    { id: 3, name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 100, currentPrice: 100 } ] };
  const ctx = { D, console, document: { getElementById: mk, createElement: () => mk('x' + Math.random()) },
    escapeHtml: (x) => String(x), fmt: (n) => 'Rp' + Math.round(n), sameId: (a, b) => String(a) === String(b), window: {},
    FilterPrefsStore: { loadOnce() {}, save() {}, pruneStale() { return false; } } };
  vm.createContext(ctx);
  ['modules/asset/investasi.js', 'modules/asset/investasi-list-view.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));
  return { L: vm.runInContext('InvestmentListUI', ctx), els };
}
const rows = (els) => (els.investmentHoldingList.innerHTML.match(/class="tx-item/g) || []).length;
test('tanpa filter: semua tampil + chip jenis', () => {
  const { L, els } = load(); L._renderList();
  assert.strictEqual(rows(els), 3);
  assert.ok(els.investmentHoldingList.innerHTML.includes('onFilterTypeChange'));
});
test('filter jenis Emas / Kripto, toggle balik ke semua', () => {
  const { L, els } = load();
  L.onFilterTypeChange('Emas'); assert.strictEqual(rows(els), 1);
  L.onFilterTypeChange('Kripto'); assert.strictEqual(rows(els), 1);
  L.onFilterTypeChange('Kripto'); assert.strictEqual(rows(els), 3);
});
test('filter "Milik Sendiri" menampilkan Emas & Kripto, menyembunyikan titipan', () => {
  const { L, els } = load();
  L.filterOwnerIds = [L.SELF_KEY]; L._renderList();
  assert.strictEqual(rows(els), 2);
  assert.ok(!els.investmentHoldingList.innerHTML.includes('>RD<'));
});
test('jenis usang direset otomatis', () => {
  const { L, els } = load(); L.filterType = 'Saham'; L._renderList();
  assert.strictEqual(L.filterType, ''); assert.strictEqual(rows(els), 3);
});
test('S3127: keadaan kosong punya tombol reset; reset memulihkan semua holding', () => {
  const { L, els } = load();
  L.filterType = 'Emas'; L.filterOwnerIds = [L.SELF_KEY, 'zzz']; L.filterSettlement = 'titipan'; L._renderList();
  assert.strictEqual(rows(els), 0);
  assert.ok(els.investmentHoldingList.innerHTML.includes('onFilterResetAll'));
  L.onFilterResetAll();
  assert.strictEqual(rows(els), 3);
  assert.deepStrictEqual(Array.from(L.filterOwnerIds), []);
});
