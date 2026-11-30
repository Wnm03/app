'use strict';
// Audit Bagian A, batch "sedang" (S19-B): temuan 8, 13, 17, 18, 25, 30, 36, 43.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

// ── 17 & 18: portofolio patungan, biaya dan penyebut ikut porsi SELF ──
function loadInvestment(holdings) {
  const ctx = {
    D: { investments: [], investmentTx: [] }, window: {}, console,
    isHoldingOwnershipSelf: () => true,
    MultiOwnerEngine: { selfOwnedValue: (h, v) => v * (h.selfPct == null ? 100 : h.selfPct) / 100 },
  };
  const Inv = loadSource(['modules/asset/investasi.js'], ctx, ['Investment']).Investment;
  Inv.getHoldings = () => holdings;
  Inv.holdingValue = (h) => h.value;
  Inv.holdingCost = (h) => h.cost;
  Inv.dividendTotal = () => 0;
  Inv.realizedGainLoss = () => 0;
  Inv.holdingYieldPct = () => null;
  return Inv;
}

test('S19-B-17: portfolioSummary menskalakan biaya dengan porsi SELF (ROI patungan)', () => {
  const Inv = loadInvestment([
    { id: 1, type: 'saham', selfPct: 50, value: 100000, cost: 80000 },
    { id: 2, type: 'emas', selfPct: 100, value: 100000, cost: 100000 },
  ]);
  const s = Inv.portfolioSummary();
  assert.strictEqual(s.totalValue, 150000);
  assert.strictEqual(s.totalCost, 140000);
  assert.strictEqual(s.totalGainLoss, 10000);
  assert.ok(Math.abs(s.roiPct - 7.142857) < 0.001);
});

test('S19-B-18: assetAllocation memakai penyebut porsi SELF (total 100%)', () => {
  const Inv = loadInvestment([
    { id: 1, type: 'saham', selfPct: 50, value: 100000, cost: 1 },
    { id: 2, type: 'emas', selfPct: 25, value: 100000, cost: 1 },
  ]);
  const a = Inv.assetAllocation();
  const sum = a.reduce((s, x) => s + x.pct, 0);
  assert.ok(Math.abs(sum - 100) < 1e-9, 'persentase berjumlah 100, dapat ' + sum);
  assert.ok(Math.abs(a[0].pct - 66.6667) < 0.01);
});

// ── 25: pengembalian mode "keluar" tidak dihitung sebagai "dipakai" ──
test('S19-B-25: build() tidak menghitung transaksi titipanReturnId sebagai usedTotal', () => {
  const D = {
    accounts: [], assets: [], investments: [], investmentTx: [], debts: [], ownerRegistry: [],
    titipanCommitments: [{ ownerId: 'o1', ownerName: 'Bidi', principalAmount: 1000000 }],
    titipanReturns: [{ id: 'r1', ownerId: 'o1', amount: 300000, date: '2026-11-21' }],
    transactions: [
      { id: 't1', type: 'expense', amount: 300000, date: '2026-11-21', category: 'Dana Titipan', titipanLinkId: 'o1', titipanReturnId: 'r1', deductionOwnerId: 'o1' },
      { id: 't2', type: 'expense', amount: 50000, date: '2026-11-22', category: 'Belanja', titipanLinkId: 'o1' },
    ],
  };
  const ctx = { D, window: {}, console, uid: () => 'u', save: () => true, escapeHtml: (s) => String(s), fmt: String, fmtFull: String };
  const API = loadSource(['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js', 'modules/finance/dana-titipan-aggregation-api.js'], ctx, ['DanaTitipanPortfolioAPI']).DanaTitipanPortfolioAPI;
  const p = API.build();
  const o = p.owners.find((x) => x.ownerId === 'o1');
  assert.strictEqual(o.usedTotal, 50000, 'hanya pengeluaran nyata yang dipakai');
  assert.strictEqual(o.returnedTotal, 300000);
});

// ── 8: saveTransfer memvalidasi tanggal ──
function transferSetup(date) {
  const els = { trFrom: { value: 'a' }, trTo: { value: 'b' }, trAmt: { value: '1000' }, trDate: { value: date }, trNote: { value: '' } };
  const toasts = []; const created = [];
  const ctx = {
    D: { accounts: [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }] }, window: {}, console,
    document: { getElementById: (i) => els[i] || null }, evalAmtExpr() {}, toast: (m) => toasts.push(m), escapeHtml: String, uid: () => 'u',
    recalcAccBalance: () => 1e9, askConfirm: async () => true, fmtFull: String,
    isTxDateImplausible: (d) => d > '2030-01-01' || d < '2000-01-01',
    FinanceTxSOT: { createMany: (r) => created.push(...r) }, save: () => true, closeModal() {},
  };
  const c = loadSource(['modules/finance/tx-transfer.js'], ctx, ['saveTransfer']);
  return { fn: c.saveTransfer, toasts, created };
}

test('S19-B-8: saveTransfer menolak tanggal tahun salah ketik (2062) dan tanggal kosong', async () => {
  for (const bad of ['2062-01-01', '']) {
    const { fn, toasts, created } = transferSetup(bad);
    await fn();
    assert.strictEqual(created.length, 0, 'tidak ada transaksi untuk tanggal "' + bad + '"');
    assert.ok(toasts.some((t) => /anggal/.test(t)), 'ada pesan tanggal');
  }
});

test('S19-B-8: saveTransfer tetap menyimpan dengan tanggal wajar', async () => {
  const { fn, created } = transferSetup('2026-11-29');
  await fn();
  assert.strictEqual(created.length, 2);
});

// ── 30: form Pengeluaran Titipan membaca nominal berkoma dengan benar ──
test('S19-B-30: _readAmount tidak lagi mengubah 1500,50 menjadi 150050', () => {
  const el = { value: '' };
  const ctx = { D: {}, window: {}, console, document: { getElementById: (i) => (i === 'titipanExpenseAmt' ? el : null) }, parseAmtStrict: null };
  const kal = loadSource(['modules/shared/kalkulator-input.js'], { D: {}, window: {}, console }, ['parseAmtStrict']);
  ctx.parseAmtStrict = kal.parseAmtStrict;
  const UI = loadSource(['modules/finance/titipan-expense-ui.js'], ctx, ['TitipanExpenseUI']).TitipanExpenseUI;
  el.value = '1500,50'; assert.strictEqual(UI._readAmount(), 1500.5);
  el.value = '1,5'; assert.strictEqual(UI._readAmount(), 1.5);
  el.value = '12abc34'; assert.ok(Number.isNaN(UI._readAmount()));
  el.value = '250000'; assert.strictEqual(UI._readAmount(), 250000);
  el.value = ''; assert.ok(Number.isNaN(UI._readAmount()));
});

// ── 13: WorthIt membaca saldo akun untuk Dana Darurat tertaut ──
test('S19-B-13: WorthIt._ddSaved memakai saldo akun bila Dana Darurat tertaut akun', () => {
  const ctx = { D: {}, window: {}, console, recalcAccBalance: (id) => (id === 'acc9' ? 5000000 : 0) };
  const W = loadSource(['modules/finance/worthit.js'], ctx, ['WorthIt']).WorthIt;
  assert.strictEqual(W._ddSaved({ accountId: 'acc9', saved: 100 }), 5000000);
  assert.strictEqual(W._ddSaved({ saved: 100 }), 100);
  assert.strictEqual(W._ddSaved({}), 0, 'saved undefined tidak menjadi NaN');
});

// ── 36: Aset.delete memeriksa save() dan rollback ──
test('S19-B-36: Aset.delete mengembalikan aset dan utang bila save() gagal', async () => {
  const D = { assets: [{ id: 'a1', name: 'X' }, { id: 'a2', name: 'Y' }], debts: [{ id: 'd1', linkedAssetId: 'a1' }, { id: 'd2' }] };
  const toasts = [];
  const writer = {
    removeByPredicate(k, fn) { D[k] = D[k].filter((x) => !fn(x)); },
    replace(k, next) { D[k] = next; },
  };
  const ctx = {
    D, window: {}, console, askConfirm: async () => true, sameId: (a, b) => String(a) === String(b), save: () => false,
    BillDebtPiutangCanonicalWriter: writer, toast: (m) => toasts.push(m), escapeHtml: String, fmtFull: String,
    renderKekayaanBersih() {}, hitungZakatMaal() {}, renderAccGrid() {}, renderDashAccList() {}, renderLapAccList() {},
  };
  const Aset = loadSource(['modules/asset/aset-owners.js', 'modules/asset/aset.js'], ctx, ['Aset']).Aset;
  Aset.renderList = () => {};
  await Aset.delete('a1');
  assert.strictEqual(D.assets.length, 2, 'aset kembali');
  assert.strictEqual(D.debts.length, 2, 'utang tertaut kembali');
  assert.ok(toasts.some((t) => /gagal/.test(t)));
});

test('S19-B-36: Aset.delete tetap menghapus bila save() berhasil', async () => {
  const D = { assets: [{ id: 'a1' }, { id: 'a2' }], debts: [{ id: 'd1', linkedAssetId: 'a1' }] };
  const writer = { removeByPredicate(k, fn) { D[k] = D[k].filter((x) => !fn(x)); }, replace(k, n) { D[k] = n; } };
  const ctx = { D, window: {}, console, askConfirm: async () => true, sameId: (a, b) => String(a) === String(b), save: () => true,
    BillDebtPiutangCanonicalWriter: writer, toast() {}, escapeHtml: String, renderKekayaanBersih() {}, hitungZakatMaal() {}, renderAccGrid() {}, renderDashAccList() {}, renderLapAccList() {} };
  const Aset = loadSource(['modules/asset/aset-owners.js', 'modules/asset/aset.js'], ctx, ['Aset']).Aset;
  Aset.renderList = () => {};
  await Aset.delete('a1');
  assert.strictEqual(D.assets.length, 1);
  assert.strictEqual(D.debts.length, 0);
});

// ── 43: pengingat zakat penghasilan tidak menghitung "Catatan saja" / aliran klien ──
test('S19-B-43: getProactiveReminders tidak memicu zakat WAJIB dari pemasukan non-pribadi', () => {
  const n = new Date();
  const date = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-10';
  const D = {
    transactions: [
      { id: 1, type: 'income', amount: 1000000, date },
      { id: 2, type: 'income', amount: 9000000, date, hitungKas: false },
      { id: 3, type: 'income', amount: 9000000, date, _klien: true },
    ],
    pajakZakat: { nisabPenghasilanBulan: 5000000, hargaEmasPerGram: 1e9 }, assets: [], accounts: [], debts: [], bills: [], targets: [],
  };
  const ctx = { D, window: {}, console, dateToISO: (d) => d.toISOString().slice(0, 10), todayStr: () => new Date().toISOString().slice(0, 10), isAliranKlienSafe: (t) => !!t._klien, fmtFull: String, totalSaldoAkun: () => 0, totalDebtValue: () => 0, totalCicilanOutstanding: () => 0, daysUntilDate: () => 999, sptTahunanDueDate: () => '2099-01-01' };
  let fn;
  try { fn = loadSource(['modules/vehicle/vehicle-core.js'], ctx, ['getProactiveReminders']).getProactiveReminders; } catch (e) { fn = null; }
  assert.ok(fn, 'getProactiveReminders termuat');
  const items = fn();
  assert.ok(!items.some((x) => /Zakat penghasilan/.test(x)), 'hanya 1 jt pribadi, di bawah nisab 5 jt');
});
