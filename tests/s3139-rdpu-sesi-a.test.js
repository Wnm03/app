'use strict';
// S3139 sesi A (KEPUTUSAN-RDPU K1/K2/K5): subjenis satu ketuk + 🎯 "belum diklasifikasi", tolak harga kini <= 0,
// titik awal riwayat = harga rata-rata di tanggal perolehan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');

function load(investments, risk, inputs) {
  const els = {};
  const mk = (id) => els[id] || (els[id] = { id, value: (inputs && inputs[id] != null) ? inputs[id] : '', innerHTML: '', textContent: '', classList: { toggle() {} }, insertAdjacentElement() {} });
  const toasts = [];
  const D = { investments, investmentTx: [], debts: [], assetAllocation: risk ? { risk } : {} };
  const ctx = { D, console, document: { getElementById: mk, createElement: () => mk('x' + Math.random()) },
    escapeHtml: (x) => String(x), fmt: (n) => 'Rp' + Math.round(n), sameId: (a, b) => String(a) === String(b), window: {},
    todayStr: () => '2026-12-05', toast: (m) => toasts.push(m),
    parseDecStr: (v) => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return String(v).trim() === '' || !Number.isFinite(n) ? null : n; },
    parseMoneyID: (v) => { const t = String(v).replace(/\./g, ''); return t.trim() === '' || !/^\d+$/.test(t) ? null : Number(t); },
    BillDebtPiutangCanonicalWriter: { updateById() {}, add() {}, removeByPredicate() {} },
    FilterPrefsStore: { loadOnce() {}, save() {}, pruneStale() { return false; } } };
  vm.createContext(ctx);
  ['modules/asset/investasi.js', 'modules/asset/investasi-list-view.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/aset-misc.js'), 'utf8').split('\n').slice(5, 27).join('\n') + '\nthis.ALOKASI_PRESETS=ALOKASI_PRESETS;', ctx);
  return { I: vm.runInContext('Investment', ctx), L: vm.runInContext('InvestmentListUI', ctx), els, toasts, D };
}
const RD = (o) => Object.assign({ id: 1, name: 'Schorder', type: 'Reksa Dana', unit: 1, avgPrice: 10000000, currentPrice: 10100000, fundSource: 'sendiri' }, o);
const EM = (o) => Object.assign({ id: 9, name: 'Emas', type: 'Emas', unit: 1, avgPrice: 570, currentPrice: 570, fundSource: 'sendiri' }, o);

test('K5: tanpa tanggal perolehan -> tidak ada titik awal, hanya titik hari ini', () => {
  const { I } = load([RD({})]);
  I.updateHolding(1, { currentPrice: 10110000 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(I.getHolding(1).priceHistory)), [{ d: '2026-12-05', p: 10110000 }]);
});

test('K5: dengan tanggal perolehan -> titik awal = harga rata-rata (harga beli), bukan harga saat edit', () => {
  const { I } = load([RD({ purchaseDate: '2026-08-13' })]);
  I.updateHolding(1, { currentPrice: 10110000 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(I.getHolding(1).priceHistory)),
    [{ d: '2026-08-13', p: 10000000 }, { d: '2026-12-05', p: 10110000 }]);
});

test('K5: tanggal perolehan hari ini -> titik awal tertimpa harga baru (1 titik/hari)', () => {
  const { I } = load([RD({ purchaseDate: '2026-12-05' })]);
  I.updateHolding(1, { currentPrice: 10110000 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(I.getHolding(1).priceHistory)), [{ d: '2026-12-05', p: 10110000 }]);
});

test('K5: tanggal perolehan di masa depan / tak valid / avgPrice 0 -> tanpa titik awal', () => {
  [{ purchaseDate: '2027-01-01' }, { purchaseDate: 'abc' }, { purchaseDate: '2026-08-13', avgPrice: 0 }].forEach((o) => {
    const { I } = load([RD(o)]);
    I.updateHolding(1, { currentPrice: 10110000 });
    assert.strictEqual(I.getHolding(1).priceHistory.length, 1, JSON.stringify(o));
    assert.strictEqual(I.getHolding(1).priceHistory[0].d, '2026-12-05');
  });
});

test('K5: tanggal perolehan yang diubah di patch yang sama dipakai untuk titik awal', () => {
  const { I } = load([RD({})]);
  I.updateHolding(1, { currentPrice: 10110000, purchaseDate: '2026-08-13' });
  assert.strictEqual(I.getHolding(1).priceHistory[0].d, '2026-08-13');
  assert.strictEqual(I.getHolding(1).priceHistory[0].p, 10000000);
});

test('K5: riwayat sudah ada -> tidak ada titik awal baru; hari yang sama tetap ditimpa', () => {
  const { I } = load([RD({ purchaseDate: '2026-08-13', priceHistory: [{ d: '2026-12-03', p: 10050000 }] })]);
  I.updateHolding(1, { currentPrice: 10110000 });
  I.updateHolding(1, { currentPrice: 10120000 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(I.getHolding(1).priceHistory)), [{ d: '2026-12-03', p: 10050000 }, { d: '2026-12-05', p: 10120000 }]);
});

test('K1/🎯: RD tanpa subjenis TIDAK dihitung sebagai Saham; dilaporkan terpisah', () => {
  const { I } = load([EM({ currentPrice: 570, avgPrice: 570 }), RD({ id: 2, avgPrice: 430, currentPrice: 430 })], 'agresif');
  const d = I.targetDrift();
  const saham = d.rows.find((r) => r.kelas === 'Reksadana Saham / Saham');
  assert.ok(!saham || saham.aktual < 0.01, 'Saham harus 0%');
  const unc = d.rows.find((r) => r.belumDiklasifikasi);
  assert.ok(unc && Math.abs(unc.aktual - 43) < 0.5 && unc.target === 0);
  assert.strictEqual(d.unclassified.count, 1);
  assert.ok(Math.abs(d.unclassified.pct - 43) < 0.5 && Math.abs(d.unclassified.value - 430) < 0.01);
  assert.ok(Math.abs(d.rows.reduce((s, r) => s + r.aktual, 0) - 100) < 0.01);
});

test('K1/🎯: setelah subjenis dipilih, kelas masuk sesuai pilihan dan "belum diklasifikasi" hilang', () => {
  const { I } = load([EM({}), RD({ id: 2, avgPrice: 430, currentPrice: 430 })], 'agresif');
  I.updateHolding(2, { subType: 'Pasar Uang' });
  const d = I.targetDrift();
  assert.strictEqual(d.unclassified.count, 0);
  assert.ok(!d.rows.some((r) => r.belumDiklasifikasi && r.aktual > 0));
  assert.ok(Math.abs(d.rows.find((r) => r.kelas === 'RDPU / Deposito').aktual - 43) < 0.5);
});

test('K1: dataHealth tetap menandai subjenis kosong dengan teks baru', () => {
  const { I } = load([RD({ purchaseDate: '2026-08-13' })]);
  const t = I.dataHealth().flatMap((x) => x.issues).find((s) => /^Subjenis Reksa Dana belum dipilih/.test(s));
  assert.ok(t && /belum dihitung di selisih target/.test(t) && !/dianggap Saham/.test(t));
});

test('K1 UI: tombol 4 subjenis hanya untuk RD tanpa subjenis; ℹ️ di 🎯; klik menyimpan', () => {
  const { I, L, els } = load([EM({}), RD({ id: 2, name: 'Bni am', avgPrice: 430, currentPrice: 430 }), RD({ id: 3, name: 'Punya Jenis', subType: 'Saham', avgPrice: 10, currentPrice: 10 })], 'agresif');
  L.render = () => {};
  L._renderInsight({ insertAdjacentElement() {} });
  const html = els.investSummaryInsight.innerHTML;
  ['Pasar Uang', 'Pendapatan Tetap', 'Campuran', 'Saham'].forEach((s) => assert.ok(html.includes('InvestmentListUI.onSetSubType') && html.includes('[2,"' + s + '"]'), s));
  assert.ok(!html.includes('[3,"'), 'RD yang sudah bersubjenis tidak diberi tombol');
  assert.ok(html.includes('1 reksa dana') && html.includes('belum dipilih subjenis'));
  L.onSetSubType(2, 'Pasar Uang');
  assert.strictEqual(I.getHolding(2).subType, 'Pasar Uang');
  L._renderInsight({ insertAdjacentElement() {} });
  assert.ok(!els.investSummaryInsight.innerHTML.includes('onSetSubType'));
});

test('K2: edit dengan harga kini kosong / 0 / teks ditolak; nilai holding tidak berubah', () => {
  ['', '0', 'abc'].forEach((val) => {
    const { I, L, toasts } = load([RD({})], null, { investUnit: '1', investAvgPrice: '10000000', investCurrentPrice: val, investName: 'Schorder', investJenis: 'Reksa Dana' });
    L.editId = 1;
    L.save();
    assert.ok(toasts.some((m) => /Harga saat ini harus lebih dari 0/.test(m)), 'val=' + JSON.stringify(val) + ' toasts=' + JSON.stringify(toasts));
    assert.strictEqual(I.getHolding(1).currentPrice, 10100000);
    assert.strictEqual(I.getHolding(1).priceHistory, undefined);
  });
});
