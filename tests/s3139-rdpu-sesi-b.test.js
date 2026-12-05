'use strict';
// S3139 sesi B (K3 batas basi 7 hari, K4 stempel walau harga sama, K6 konfirmasi kewajaran) — dasar fixture dari sesi A.
// (sesi A: (KEPUTUSAN-RDPU K1/K2/K5): subjenis satu ketuk + 🎯 "belum diklasifikasi", tolak harga kini <= 0,
// titik awal riwayat = harga rata-rata di tanggal perolehan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.join(__dirname, '..');

function load(investments, risk, inputs, confirmAnswer) {
  const els = {};
  const mk = (id) => els[id] || (els[id] = { id, value: (inputs && inputs[id] != null) ? inputs[id] : '', innerHTML: '', textContent: '', classList: { toggle() {} }, insertAdjacentElement() {} });
  const toasts = [];
  const confirms = [];
  const D = { investments, investmentTx: [], debts: [], assetAllocation: risk ? { risk } : {} };
  const ctx = { D, console, document: { getElementById: mk, createElement: () => mk('x' + Math.random()) },
    escapeHtml: (x) => String(x), fmt: (n) => 'Rp' + Math.round(n), sameId: (a, b) => String(a) === String(b), window: {},
    todayStr: () => '2026-12-05', toast: (m) => toasts.push(m), closeModal() {}, save() {}, renderKekayaanBersih() {}, askConfirm: (m) => { confirms.push(m); return Promise.resolve(confirmAnswer !== false); },
    parseDecStr: (v) => { const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return String(v).trim() === '' || !Number.isFinite(n) ? null : n; },
    parseMoneyID: (v) => { const t = String(v).replace(/\./g, ''); return t.trim() === '' || !/^\d+$/.test(t) ? null : Number(t); },
    BillDebtPiutangCanonicalWriter: { updateById() {}, add() {}, removeByPredicate() {} },
    FilterPrefsStore: { loadOnce() {}, save() {}, pruneStale() { return false; } } };
  vm.createContext(ctx);
  ['modules/asset/investasi.js', 'modules/asset/investasi-list-view.js'].forEach((f) => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx));
  vm.runInContext(fs.readFileSync(path.join(root, 'modules/asset/aset-misc.js'), 'utf8').split('\n').slice(5, 27).join('\n') + '\nthis.ALOKASI_PRESETS=ALOKASI_PRESETS;', ctx);
  return { confirms, I: vm.runInContext('Investment', ctx), L: vm.runInContext('InvestmentListUI', ctx), els, toasts, D };
}
const RD = (o) => Object.assign({ id: 1, name: 'Schorder', type: 'Reksa Dana', unit: 1, avgPrice: 10000000, currentPrice: 10100000, fundSource: 'sendiri' }, o);
const NOW = new Date('2026-12-05T12:00:00').getTime();
const DAY = 86400000;
const issuesOf = (I, id) => { const x = I.dataHealth(NOW).find((r) => r.id === id); return x ? JSON.parse(JSON.stringify(x.issues.filter((t) => /^Harga manual/.test(t)))) : []; };

test('K4: harga manual sama tetap distempel & dicatat 1 titik; umur 0 hari', () => {
  const { I } = load([RD({ purchaseDate: '2026-08-13' })]);
  I.updateHolding(1, { currentPrice: 10100000 });
  const h = I.getHolding(1);
  assert.strictEqual(h.priceUpdatedAt, '2026-12-05');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(h.priceHistory)), [{ d: '2026-08-13', p: 10000000 }, { d: '2026-12-05', p: 10100000 }]);
  assert.strictEqual(I.priceAgeDays(h, NOW), 0);
  I.updateHolding(1, { currentPrice: 10100000 });
  assert.strictEqual(I.getHolding(1).priceHistory.length, 2, 'hari yang sama ditimpa');
});

test('K4: update tanpa currentPrice (mis. subjenis) tidak menstempel; holding otomatis tidak distempel manual', () => {
  const { I } = load([RD({}), RD({ id: 2, autoPrice: { provider: 'x' }, priceUpdatedAt: '2026-12-01T00:00:00.000Z' })]);
  I.updateHolding(1, { subType: 'Pasar Uang' });
  assert.strictEqual(I.getHolding(1).priceUpdatedAt, undefined);
  I.updateHolding(2, { currentPrice: 10100000 });
  assert.strictEqual(I.getHolding(2).priceUpdatedAt, '2026-12-01T00:00:00.000Z');
});

test('K3: RD manual tanpa jejak = belum pernah; <=7 hari aman; >7 hari basi; non-RD & auto tidak diperiksa', () => {
  const stamp = (n) => new Date(NOW - n * DAY).toISOString().slice(0, 10);
  const { I } = load([RD({ id: 1 }), RD({ id: 2, priceUpdatedAt: stamp(7) }), RD({ id: 3, priceUpdatedAt: stamp(8) }),
    RD({ id: 4, priceUpdatedAt: '2026-12-05' }), RD({ id: 5, type: 'Saham' }), RD({ id: 6, autoPrice: { provider: 'x' }, priceUpdatedAt: new Date(NOW).toISOString() })]);
  assert.deepStrictEqual(issuesOf(I, 1), ['Harga manual belum pernah diperbarui']);
  assert.deepStrictEqual(issuesOf(I, 2), []);
  assert.deepStrictEqual(issuesOf(I, 3), ['Harga manual sudah 8 hari tidak diperbarui']);
  assert.deepStrictEqual(issuesOf(I, 4), []);
  assert.deepStrictEqual(issuesOf(I, 5), []);
  assert.deepStrictEqual(issuesOf(I, 6), []);
});

test('K3: RD baru ditambah distempel hari ini (tidak langsung "belum pernah")', () => {
  const { I } = load([]);
  const h = I.addHolding({ name: 'Baru', type: 'Reksa Dana', unit: 1, avgPrice: 100, currentPrice: 100 });
  assert.strictEqual(h.priceUpdatedAt, '2026-12-05');
});

test('K3 UI: banyak RD basi diringkas 1 baris "Harga manual belum diperbarui"', () => {
  const { L, els } = load([1, 2, 3, 4].map((i) => RD({ id: i, name: 'RD' + i, purchaseDate: '2026-08-13' })));
  L._renderInsight({ insertAdjacentElement() {} });
  const html = els.investSummaryInsight.innerHTML;
  assert.match(html, /4× Harga manual belum diperbarui/);
  assert.ok(!/RD1 —/.test(html));
});

function editInputs(val) { return { investUnit: '1', investAvgPrice: '10000000', investCurrentPrice: val, investName: 'Schorder', investJenis: 'Reksa Dana' }; }
const tick = () => new Promise((r) => setImmediate(r));

test('K6: pasar uang turun 11% -> konfirmasi; batal = tidak tersimpan; setuju = tersimpan', async () => {
  let c = load([RD({ subType: 'Pasar Uang' })], null, editInputs('8990000'), false);
  c.L.editId = 1; c.L.save(); await tick();
  assert.strictEqual(c.confirms.length, 1);
  assert.match(c.confirms[0], /turun 11,0%/);
  assert.match(c.confirms[0], /10100000 → 8990000|Rp10100000 → Rp8990000/);
  assert.strictEqual(c.I.getHolding(1).currentPrice, 10100000);
  c = load([RD({ subType: 'Pasar Uang' })], null, editInputs('8990000'), true);
  c.L.editId = 1; c.L.save(); await tick(); await tick();
  assert.strictEqual(c.confirms.length, 1, 'tidak ditanya dua kali');
  assert.strictEqual(c.I.getHolding(1).currentPrice, 8990000);
});

test('K6: pasar uang naik / turun <=1% tidak ditanya; jenis lain +-25%', async () => {
  const cases = [
    [{ subType: 'Pasar Uang' }, '10102020', 0], [{ subType: 'Pasar Uang' }, '10099000', 0], [{ subType: 'Pasar Uang' }, '10500000', 0],
    [{ subType: 'Pasar Uang' }, '9999000', 0], [{ subType: 'Pasar Uang' }, '9998000', 1],
    [{ subType: 'Campuran' }, '12000000', 0], [{ subType: 'Campuran' }, '13000000', 1], [{ subType: 'Campuran' }, '7000000', 1],
    [{}, '13000000', 1],
  ];
  for (const [o, val, n] of cases) {
    const c = load([RD(o)], null, editInputs(val), true);
    c.L.editId = 1; c.L.save(); await tick(); await tick();
    assert.strictEqual(c.confirms.length, n, JSON.stringify(o) + ' ' + val);
    assert.strictEqual(c.I.getHolding(1).currentPrice, Number(val));
  }
});

test('K6: bukan Reksa Dana dan harga sama tidak ditanya', async () => {
  const c = load([RD({ type: 'Saham' })], null, Object.assign(editInputs('1000000'), { investJenis: 'Saham' }), true);
  c.L.editId = 1; c.L.save(); await tick();
  assert.strictEqual(c.confirms.length, 0);
});
