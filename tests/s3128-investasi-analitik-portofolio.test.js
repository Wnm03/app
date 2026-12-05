'use strict';
// S3128: bobot per holding, peringatan konsentrasi, XIRR, selisih vs target alokasi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');
function load(investments, risk) {
  const els = {};
  const mk = (id) => els[id] || (els[id] = { id, innerHTML: '', textContent: '', classList: { toggle() {} }, insertAdjacentElement() {} });
  const D = { investments, investmentTx: [], assetAllocation: risk ? { risk } : {} };
  const ctx = { D, console, document: { getElementById: mk, createElement: () => mk('x' + Math.random()) },
    escapeHtml: (x) => String(x), fmt: (n) => 'Rp' + Math.round(n), sameId: (a, b) => String(a) === String(b), window: {},
    todayStr: () => '2026-12-05', FilterPrefsStore: { loadOnce() {}, save() {}, pruneStale() { return false; } } };
  vm.createContext(ctx);
  ['modules/asset/investasi.js', 'modules/asset/investasi-list-view.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/aset-misc.js'), 'utf8').split('\n').slice(5, 27).join('\n') + '\nthis.ALOKASI_PRESETS=ALOKASI_PRESETS;', ctx);
  return { I: vm.runInContext('Investment', ctx), L: vm.runInContext('InvestmentListUI', ctx), els };
}
const H = (id, name, type, v, date) => ({ id, name, type, unit: 1, avgPrice: v, currentPrice: v, purchaseDate: date || null, fundSource: 'sendiri' });
test('bobot & konsentrasi', () => {
  const { I } = load([H(1, 'Emas A', 'Emas', 600), H(2, 'RD', 'Reksa Dana', 400)]);
  assert.strictEqual(Math.round(I.holdingWeightPct(I.getHolding(1))), 60);
  const w = I.concentrationWarnings();
  assert.ok(w.some((x) => x.startsWith('Emas')));
  assert.ok(w.some((x) => x.startsWith('Emas A')));
});
test('satu jenis saja tidak memicu peringatan', () => {
  const { I } = load([H(1, 'RD', 'Reksa Dana', 1000)]);
  assert.strictEqual(I.concentrationWarnings().length, 0);
});
test('xirr: 100 -> 121 dalam 2 tahun = 10%', () => {
  const { I } = load([]);
  const r = I.xirr([{ date: '2024-01-01', amount: -100 }, { date: '2026-01-01', amount: 121 }]);
  assert.ok(Math.abs(r - 10) < 0.2, r);
});
test('xirr: rentang < 1 tahun / tanpa tanda berlawanan -> null', () => {
  const { I } = load([]);
  assert.strictEqual(I.xirr([{ date: '2026-06-01', amount: -100 }, { date: '2026-12-01', amount: 110 }]), null);
  assert.strictEqual(I.xirr([{ date: '2020-01-01', amount: -100 }, { date: '2026-12-01', amount: -110 }]), null);
});
test('portfolioXirr: holding tanpa tanggal dikecualikan, coverage dihitung', () => {
  const { I } = load([H(1, 'Emas', 'Emas', 100, '2020-12-05'), H(2, 'BTC', 'Kripto', 100, null)]);
  const x = I.portfolioXirr();
  assert.strictEqual(Math.round(x.coveragePct), 50);
  assert.ok(x.ratePct == null || Math.abs(x.ratePct) < 0.1);
});
test('targetDrift: butuh profil risiko; Kas dikeluarkan', () => {
  assert.strictEqual(load([H(1, 'Emas', 'Emas', 100)]).I.targetDrift(), null);
  const d = load([H(1, 'Emas', 'Emas', 570), H(2, 'RD', 'Reksa Dana', 430)], 'agresif').I.targetDrift();
  const emas = d.rows.find((r) => r.kelas === 'Emas');
  assert.ok(Math.abs(emas.aktual - 57) < 0.5);
  assert.ok(Math.abs(d.rows.reduce((s, r) => s + r.target, 0) - 100) < 0.01);
});
test('UI: bobot tampil di baris & kotak insight terisi', () => {
  const { L, els } = load([H(1, 'Emas A', 'Emas', 600, '2020-01-01'), H(2, 'RD', 'Reksa Dana', 400, '2021-01-01')], 'agresif');
  L._renderList();
  assert.ok(els.investmentHoldingList.innerHTML.includes('60.0% porto'));
  L._renderInsight({ insertAdjacentElement() {} });
  assert.ok(els.investSummaryInsight.innerHTML.includes('XIRR'));
  assert.ok(els.investSummaryInsight.innerHTML.includes('Konsentrasi'));
});
test('S3129: urutan daftar & total biaya', () => {
  const { L, I, els } = load([H(1, 'B', 'Emas', 100), H(2, 'A', 'Reksa Dana', 300), H(3, 'C', 'Kripto', 200)]);
  const names = () => (els.investmentHoldingList.innerHTML.match(/class="tx-name">([A-Z])/g) || []).map((x) => x.slice(-1)).join('');
  L._renderList(); assert.strictEqual(names(), 'BAC');
  L.onSortChange('nilai'); assert.strictEqual(names(), 'ACB');
  L.onSortChange('nama'); assert.strictEqual(names(), 'ABC');
  L.onSortChange(''); assert.strictEqual(names(), 'BAC');
  assert.strictEqual(I.totalFees(), 0);
});
test('S3130: pencarian nama/jenis, reset, dan bar pencarian dirender', () => {
  const { L, els } = load([H(1, 'Kalung emas', 'Emas', 100), H(2, 'Majoris', 'Reksa Dana', 300), H(3, 'BTC', 'Kripto', 200)]);
  const n = () => (els.investmentHoldingList.innerHTML.match(/class="tx-item/g) || []).length;
  L._renderList(); assert.strictEqual(n(), 3);
  assert.ok(els.investmentHoldingList.innerHTML.includes('investSearchInput'));
  L.onSearchInput('maj'); assert.strictEqual(n(), 1);
  L.onSearchInput('KRIPTO'); assert.strictEqual(n(), 1);
  L.onSearchInput('zzz'); assert.strictEqual(n(), 0);
  L.onFilterResetAll(); assert.strictEqual(n(), 3); assert.strictEqual(L.searchQuery, '');
});
test('S3131: riwayat harga tercatat, sparkline tampil, emas likuidasi', () => {
  const { I, L, els } = load([H(1, 'Emas', 'Emas', 1000), H(2, 'BTC', 'Kripto', 100, '2026-01-01')]);
  I.updateHolding(2, { currentPrice: 110 }); I.updateHolding(2, { currentPrice: 120 });
  const h = I.getHolding(2);
  assert.strictEqual(h.priceHistory.length, 2); // titik awal + hari ini (ditimpa)
  assert.strictEqual(h.priceHistory[1].p, 120);
  h.priceHistory.unshift({ d: '2026-02-01', p: 90 });
  L._renderList(); assert.ok(els.investmentHoldingList.innerHTML.includes('<polyline'));
  const e = I.emasLikuidasi(); assert.strictEqual(e.net, 900);
  assert.strictEqual(I.emasLikuidasi(20).net, 800);
});
