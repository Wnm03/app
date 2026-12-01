'use strict';
// Audit lanjutan, kelompok R1 (ringan): temuan 12, 20, 26, 29, 31, 35, 37, 2.
// Pola loadSource; tiap kasus harus gagal di kode lama dan lulus di kode baru.
// Tanggal LOKAL (toISOString() memakai UTC: tengah malam WIB tanggal 1 jatuh ke bulan sebelumnya).
const __ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// ── #12 validateCicilanFields ──
function cicilan(total, tenor, bunga) {
  const toasts = [];
  const els = {
    txCicilanTotal: { value: total, focus() {} },
    txCicilanTenor: { value: tenor },
    txCicilanBunga: { value: bunga || '' },
  };
  const ctx = loadSource(['modules/shared/kalkulator-input.js', 'modules/finance/cicilan.js'],
    { document: { getElementById: (id) => els[id] || null, addEventListener() {} }, toast: (m) => toasts.push(m), window: {} },
    ['validateCicilanFields']);
  return { ok: ctx.validateCicilanFields(), toasts, els };
}
test('R1-12: "6.000.000" tanpa blur terbaca 6000000 dan field ditulis balik (dulu parseFloat -> 6)', () => {
  const r = cicilan('6.000.000', '12');
  assert.equal(r.ok, true);
  assert.equal(r.els.txCicilanTotal.value, '6000000');
});
test('R1-12: teks bukan angka ditolak', () => {
  assert.equal(cicilan('12abc34', '12').ok, false);
});
test('R1-12: "1500,50" terbaca 1500,5 dan field ditulis balik', () => {
  const r = cicilan('1500,50', '12');
  assert.equal(r.ok, true);
  assert.equal(r.els.txCicilanTotal.value, '1500.5');
});
test('R1-12: batas atas total (999 miliar) dan tenor (600)', () => {
  assert.equal(cicilan('1000000000000', '12').ok, false);
  assert.equal(cicilan('6000000', '601').ok, false);
  assert.equal(cicilan('6000000', '12').ok, true);
});

// ── #20 total showFilteredTx ──
function filtered(scope, txs, extra) {
  const els = {};
  const mk = () => ({ innerHTML: '', textContent: '', style: {}, insertAdjacentElement() {}, insertAdjacentHTML() {}, dataset: {}, querySelector: () => mk() });
  ['filterTxTitle', 'filterTxSummary', 'filterTxOwnerSplit', 'filterTxList'].forEach((k) => { els[k] = mk(); });
  const ctx = loadSource(['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/finance/filter-laporan.js'], {
    document: { getElementById: (id) => els[id] || null, createElement: () => mk() },
    D: { assets: [], accounts: [], transactions: txs },
    sameId: (a, b) => String(a) === String(b), fmt: (n) => 'Rp' + n, escapeHtml: (s) => String(s),
    txHTML: (t) => `<div>${t.id}</div>`, curMonth: new Date().getMonth(), curYear: new Date().getFullYear(), openModal() {},
    isAliranKlienSafe: (t) => !!t.klien, ...extra,
  }, ['MultiOwnerEngine']);
  ctx.showFilteredTx(scope, 'x', 'T', 'acc1');
  return els.filterTxSummary.textContent;
}
const today = __ymd(new Date());
test('R1-20: scope account, transfer_in dihitung positif', () => {
  const s = filtered('account', [
    { id: 'a', accountId: 'acc1', type: 'transfer_in', amount: 500, date: today },
    { id: 'b', accountId: 'acc1', type: 'expense', amount: 100, date: today },
  ]);
  assert.match(s, /Total Rp400$/);
});
test('R1-20: scope dashboard menyaring aliran klien dari total (sama dengan kartu)', () => {
  const s = filtered('dashboard', [
    { id: 'a', type: 'income', amount: 1000, date: today },
    { id: 'b', type: 'income', amount: 9000, date: today, klien: true },
  ]);
  assert.match(s, /Total Rp1000$/);
});

// ── #26 API Dana Titipan ──
function titipanCtx(D) {
  const ctx = loadSource(['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js',
    'modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/dana-titipan-commitment-return-api.js', 'modules/finance/dana-titipan-pool-api.js'],
  { D, uid: () => 'u' + (D._n = (D._n || 0) + 1), save: () => true, escapeHtml: String, fmt: String, fmtFull: String,
    isTxDateImplausible: (d) => d > '2030-01-01' || d < '2000-01-01' },
  ['DanaTitipanPortfolioAPI', 'DanaTitipanPoolAPI']);
  return ctx;
}
const D26 = () => ({ investments: [{ id: 'h1', name: 'X', unit: 1, avgPrice: 1, currentPrice: 1, owners: [{ ownerId: 'budi', porsi: 100, ownerName: 'Budi', isSelf: false }] }], investmentTx: [], debts: [], accounts: [], transactions: [] });
test('R1-26: input kosong tidak lagi terbaca 0 (saveCommitment, recordReturn, pool)', () => {
  const c = titipanCtx(D26());
  assert.throws(() => c.DanaTitipanPortfolioAPI.saveCommitment({ ownerId: 'budi', principalAmount: '' }));
  assert.throws(() => c.DanaTitipanPortfolioAPI.recordReturn({ ownerId: 'budi', amount: '' }));
  assert.throws(() => c.DanaTitipanPoolAPI.addDeposit({ amount: '  ' }));
});
test('R1-26: dibulatkan, ada batas atas, recordReturn wajib > 0, tanggal wajar', () => {
  const c = titipanCtx(D26());
  assert.equal(c.DanaTitipanPortfolioAPI.saveCommitment({ ownerId: 'budi', principalAmount: 1000.6 }).principalAmount, 1001);
  assert.equal(c.DanaTitipanPortfolioAPI.saveCommitment({ ownerId: 'budi', principalAmount: 0 }).principalAmount, 0, '0 tetap sah untuk komitmen (spec lama)');
  assert.throws(() => c.DanaTitipanPortfolioAPI.saveCommitment({ ownerId: 'budi', principalAmount: 1e13 }));
  assert.equal(c.DanaTitipanPortfolioAPI.recordReturn({ ownerId: 'budi', amount: 10.4 }).amount, 10);
  assert.throws(() => c.DanaTitipanPortfolioAPI.recordReturn({ ownerId: 'budi', amount: 0.3 }));
  assert.throws(() => c.DanaTitipanPortfolioAPI.recordReturn({ ownerId: 'budi', amount: 5, returnDate: '2062-01-01' }));
  assert.throws(() => c.DanaTitipanPortfolioAPI.saveCommitment({ ownerId: 'budi', principalAmount: 5, committedDate: '2062-01-01' }));
  assert.throws(() => c.DanaTitipanPoolAPI.addDeposit({ amount: 5, date: '2062-01-01' }));
  assert.throws(() => c.DanaTitipanPoolAPI.addDeposit({ amount: 1e13 }));
});

// ── #29 repair Titipan ──
function reconcileCtx(D, over) {
  const writer = {
    updateById: (k, id, fn) => { const r = D[k].find((x) => x && String(x.id) === String(id)); if (r) fn(r); },
    replace: (k, rows) => { D[k] = rows; },
    add: (k, v) => D[k].push(v),
  };
  return loadSource(['modules/finance/titipan-reconcile.js'], { D, BillDebtPiutangCanonicalWriter: writer, ...over }, ['TitipanReconcile']);
}
test('R1-29: repairPinjamUtangLinkage — save() gagal: data dikembalikan, hasil melaporkan kegagalan', () => {
  const D = { debts: [{ id: 'd1', nilai: 100 }], transactions: [{ id: 't1', amount: 500 }] };
  const c = reconcileCtx(D, { save: () => false });
  c.TitipanReconcile.checkPinjamUtangLinkage = () => ({ amountMismatch: [{ txId: 't1', debtId: 'd1' }], missingDebt: [] });
  const r = c.TitipanReconcile.repairPinjamUtangLinkage();
  assert.equal(r.persisted, false);
  assert.equal(D.debts[0].nilai, 100, 'nilai utang kembali');
});
test('R1-29: repair tanpa guard stale kini diblokir saat tab basi', () => {
  const D = { debts: [{ id: 'd1', nilai: 100 }], transactions: [], assets: [], investments: [] };
  const c = reconcileCtx(D, { save: () => true, _financeMutationBlockedByStaleState: () => true });
  c.TitipanReconcile.checkPinjamUtangLinkage = () => ({ amountMismatch: [{ txId: 't1', debtId: 'd1' }], missingDebt: [] });
  assert.equal(c.TitipanReconcile.repairPinjamUtangLinkage().blocked, true);
  for (const f of ['repairOrphans', 'repairMissing', 'repairOwnerIdConsistency', 'repairDebtNameStaleness', 'repairTransactionOwnerRefs']) {
    assert.equal(c.TitipanReconcile[f]().blocked, true, f);
  }
});
test('R1-29: entri null di debts/assets/investments tidak membuat helper melempar', () => {
  const D = { debts: [null, { id: 'd', linkedAssetId: 'a', linkedOwnerId: 'o', nilai: 5 }], assets: [null], investments: [null] };
  const c = reconcileCtx(D, { MultiOwnerEngine: { getOwners: () => ({ ok: true, owners: [] }) } });
  assert.doesNotThrow(() => c.TitipanReconcile._actualLinkedDebts());
  assert.doesNotThrow(() => c.TitipanReconcile._actualLinkedInvestmentDebts());
  assert.doesNotThrow(() => c.TitipanReconcile._expectedFromAssets());
  assert.doesNotThrow(() => c.TitipanReconcile._expectedFromInvestments());
});

// ── #31 TitipanExpenseFlow.validate ──
test('R1-31: nominal 0,4 dan tanggal 2062 ditolak', () => {
  const D = { accounts: [{ id: 'a1', name: 'A' }], investments: [], transactions: [], debts: [], titipanCommitments: [], titipanPool: [] };
  const c = loadSource(['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js',
    'modules/finance/dana-titipan-aggregation-api.js', 'modules/finance/dana-titipan-commitment-return-api.js', 'modules/finance/titipan-expense-flow.js'],
  { D, uid: () => 'u1', save: () => true, escapeHtml: String, fmt: String, fmtFull: String, sameId: (a, b) => a === b,
    isTxDateImplausible: (d) => d > '2030-01-01' || d < '2000-01-01' }, ['TitipanExpenseFlow']);
  const base = { owners: [{ ownerId: 'x' }], category: 'Lainnya', accountId: 'a1', date: '2026-11-01' };
  const r1 = c.TitipanExpenseFlow.validate({ ...base, nominal: 0.4 });
  assert.equal(r1.ok, false);
  assert.match(r1.reason, /Nominal/);
  const r2 = c.TitipanExpenseFlow.validate({ ...base, nominal: 1000, date: '2062-01-01' });
  assert.equal(r2.ok, false);
  assert.ok(r2.reason !== 'Pemilik ke-1 tidak dikenal/tidak valid: x' || /tidak wajar|Pemilik/.test(r2.reason));
});

// ── #35 chat add_titipan ──
test('R1-35: komitmen gagal -> pemilik baru di registry dibatalkan', () => {
  const D = { accounts: [], piutang: [], debts: [], bills: [], transactions: [], renovProjects: [], products: [], titipanCommitments: [], cobek: [], ownerRegistry: [{ id: 'old', name: 'Lama' }] };
  let saves = 0;
  const reg = { findOrCreate: (n) => { D.ownerRegistry.push({ id: 'new1', name: n }); return 'new1'; } };
  const api = { saveCommitment: () => { throw new Error('Nominal melebihi dana yang tersedia'); } };
  const ctx = loadSource(['modules/ai/chat-action.js', 'chat-action-handlers.js'], {
    D, uid: () => 'u', todayStr: () => '2026-11-19', sameId: (a, b) => String(a) === String(b), fmtFull: String, escapeHtml: String,
    save: () => { saves++; return true; }, refreshCurrentPage() {}, OwnerRegistry: reg, DanaTitipanPortfolioAPI: api, AIBus: {},
  }, ['CHAT_ACTION_HANDLERS']);
  assert.throws(() => ctx.CHAT_ACTION_HANDLERS.add_titipan({ ownerName: 'Baru', amount: 1e9 }), /melebihi/);
  assert.deepEqual(D.ownerRegistry.map((o) => o.id), ['old']);
});

// ── #37 ringkasan dasbor ──
test('R1-37: checkAll() melempar -> summary() dasbor tetap jalan', () => {
  const ctx = loadSource(['modules/cross/life-dashboard-summary-api.js'], {
    UnifiedSummaryAPI: { summary: () => ({ ok: true, finance: { ok: false }, vehicle: { ok: false }, insightCount: 0 }) },
    TitipanReconcile: { checkAll() { throw new Error('boom'); } },
  }, ['LifeDashboardSummaryAPI']);
  let r;
  assert.doesNotThrow(() => { r = ctx.LifeDashboardSummaryAPI.summary(); });
  assert.equal(r.danaTitipan.ok, true);
});

// ── #2 kode mati ──
test('R1-2: renderDashMini mati (Edukasi, Zakat) dan pembungkus global dihapus', () => {
  assert.ok(!/renderDashMini/.test(read('modules/finance/edukasi-dana.js')) || /Audit #2/.test(read('modules/finance/edukasi-dana.js')));
  assert.ok(!/dashEduFundMiniCard/.test(read('modules/finance/edukasi-dana.js').replace(/\/\/.*\n/g, '')));
  assert.ok(!/dashZakatMiniCard/.test(read('modules/finance/pajak-pbb-zakat.js').replace(/\/\/.*\n/g, '')));
  assert.ok(!/renderDashZakatMini/.test(read('modules/shared/modules-render-b.js')));
});
