'use strict';
/**
 * Keputusan pemilik (s3175): cicilan pinjaman Dana Titipan = pengembalian pokok lewat transfer berpasangan
 * (engine kanonis createFinanceTransferPair) dari rekening SELF ke rekening titipan ASAL (sourceAccountId tercatat),
 * BUKAN pengeluaran kategori Utang. Sebelumnya (s3173) cicilan = expense 'Utang'/'Cicilan Dana Titipan' dan gagal
 * FINANCE_CATEGORY_UNRESOLVED pada backup yang kategori 'Utang'-nya tanpa subkategori itu.
 * Tes ini memakai FinanceCategorySOT + FinanceTxSOT + createFinanceTransferPair ASLI dan taksonomi bentuk backup.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const R = (...p) => path.join(__dirname, '..', ...p);
const read = (...p) => fs.readFileSync(R(...p), 'utf8');

function extractFn(src, name) {
  const m = src.indexOf(`function ${name}(`);
  const b = src.indexOf('{', m); let d = 1, i = b + 1;
  while (i < src.length && d) { if (src[i] === '{') d++; else if (src[i] === '}') d--; i++; }
  return src.slice(m, i);
}
function makeCtx(categories, opts = {}) {
  const D = {
    categories, transactions: [], budgets: [],
    accounts: [
      { id: 'src-titipan', name: 'Rekening home in', owners: [{ ownerId: 'renov', isSelf: false, porsi: 100 }] },
      { id: 'decoy', name: 'Rekening home in', owners: [{ ownerId: 'renov', isSelf: false, porsi: 100 }] },
      { id: 'self-cash', name: 'Cash SELF', owners: [{ ownerId: 'SELF', isSelf: true, porsi: 100 }] },
    ],
    debts: [{ id: 'debt1', name: 'Utang Dana Titipan: Renov', nilai: 500000, lunas: false, autoTitipanBorrowingId: 'tb1', autoTitipanOwnerId: 'renov' }],
    titipanBorrowings: [{ id: 'tb1', ownerId: 'renov', ownerName: 'Renov', amount: 500000, debtId: 'debt1', sourceAccountId: 'src-titipan', destAccountId: 'self-cash', repayments: [] }],
    titipanOwnerMovements: [],
  };
  const open = { 'src-titipan': 500000, decoy: 0, 'self-cash': 1000000 };
  const ctx = {
    console, Math, Date, D, window: {}, isTxDateImplausible: () => false,
    sameId: (a, b) => String(a) === String(b),
    uid: (() => { let n = 100; return () => `u${++n}`; })(),
    todayStr: () => '2026-12-05', save: () => true, invalidateAccBalCache: () => {},
  };
  ctx.recalcAccBalance = (id) => open[id] + D.transactions.reduce((n, t) => (String(t.accountId) !== String(id) ? n : t.type === 'transfer_in' || t.type === 'income' ? n + t.amount : t.type === 'transfer_out' || t.type === 'expense' ? n - t.amount : n), 0);
  vm.createContext(ctx);
  for (const f of ['finance-cross-entity-atomic.js', 'finance-category-sot.js', 'finance-tx-sot.js'])
    vm.runInContext(read('modules', 'finance', f), ctx, { filename: f });
  vm.runInContext(extractFn(read('modules', 'finance', 'tx-transfer.js'), 'createFinanceTransferPair') + '\nthis.createFinanceTransferPair = createFinanceTransferPair;', ctx);
  vm.runInContext(read('modules', 'finance', 'dana-titipan-owner-movement-api.js') + '\nthis.__api = DanaTitipanOwnerMovementAPI;', ctx);
  return ctx;
}
const repay = (ctx, amount = 200000, accountId = 'self-cash') => ctx.__api.recordBorrowingRepayment({ borrowingId: 'tb1', accountId, amount, date: '2026-12-05', note: 'Cicilan' });
const total = (ctx) => ['src-titipan', 'decoy', 'self-cash'].reduce((n, id) => n + ctx.recalcAccBalance(id), 0);

// Bentuk backup: expense 'Utang' ada, tanpa subkategori 'Cicilan Dana Titipan'.
const backupCats = () => ({
  income: [{ id: 'cat_gi', name: 'Gaji', subs: [] }],
  expense: [{ id: 'cat_utang_out', name: 'Utang', emoji: '🤝', classification: 'NON_BELANJA', subs: [{ id: 'sub_lain', name: 'Lainnya' }] }, { id: 'cat_lx', name: 'Lainnya', subs: [] }],
});

test('cicilan = transfer berpasangan ke rekening titipan ASAL (by ID), tanpa pengeluaran dan tanpa menyentuh taksonomi', () => {
  const ctx = makeCtx(backupCats()); const cats = JSON.stringify(ctx.D.categories);
  const total0 = total(ctx), self0 = ctx.recalcAccBalance('self-cash'), src0 = ctx.recalcAccBalance('src-titipan');
  const r = repay(ctx);
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(ctx.D.debts[0].nilai, 300000);
  assert.equal(ctx.D.transactions.length, 2);
  const [out, inn] = ctx.D.transactions;
  assert.equal(out.type, 'transfer_out'); assert.equal(out.accountId, 'self-cash');
  assert.equal(inn.type, 'transfer_in'); assert.equal(inn.accountId, 'src-titipan', 'tujuan = ID rekening asal, bukan akun bernama sama');
  assert.equal(out.transferPairId, inn.transferPairId);
  assert.equal(out.titipanBorrowingRepaymentId, r.repayment.id); assert.equal(inn.titipanBorrowingRepaymentId, r.repayment.id);
  assert.equal(out.category, 'Transfer');
  assert.equal(ctx.D.transactions.filter((t) => t.type === 'expense' || t.type === 'income').length, 0, 'tidak ada pengeluaran semu');
  assert.equal(ctx.recalcAccBalance('self-cash'), self0 - 200000);
  assert.equal(ctx.recalcAccBalance('src-titipan'), src0 + 200000);
  assert.equal(ctx.recalcAccBalance('decoy'), 0);
  assert.equal(total(ctx), total0, 'total kas gabungan tidak berkurang');
  assert.equal(JSON.stringify(ctx.D.categories), cats, 'kategori/subkategori tidak diubah');
  assert.equal(JSON.stringify(r.repayment.txIds), JSON.stringify([out.id, inn.id]));
});

test('cicilan sebagian lalu pelunasan penuh mengembalikan seluruh pokok; utang nol dan lunas', () => {
  const ctx = makeCtx(backupCats());
  assert.equal(repay(ctx, 200000).ok, true);
  const rest = repay(ctx, 300000);
  assert.equal(rest.ok, true, JSON.stringify(rest));
  assert.equal(ctx.D.debts[0].nilai, 0); assert.equal(ctx.D.debts[0].lunas, true);
  assert.equal(ctx.recalcAccBalance('src-titipan'), 500000 + 500000);
  assert.equal(ctx.recalcAccBalance('self-cash'), 1000000 - 500000);
  assert.equal(repay(ctx, 1).code, 'BORROWING_NOT_ACTIVE');
});

test('rekening asal hilang / bukan lagi rekening khusus pemilik: ditolak, tidak dialihkan, tidak ada perubahan', () => {
  for (const mutate of [(D) => { D.accounts = D.accounts.filter((a) => a.id !== 'src-titipan'); }, (D) => { D.accounts.find((a) => a.id === 'src-titipan').owners = [{ ownerId: 'SELF', isSelf: true, porsi: 100 }]; }]) {
    const ctx = makeCtx(backupCats()); mutate(ctx.D);
    const before = JSON.stringify({ t: ctx.D.transactions, d: ctx.D.debts, b: ctx.D.titipanBorrowings });
    const r = repay(ctx);
    assert.equal(r.code, 'BORROWING_SOURCE_ACCOUNT_UNAVAILABLE');
    assert.equal(JSON.stringify({ t: ctx.D.transactions, d: ctx.D.debts, b: ctx.D.titipanBorrowings }), before);
  }
});

test('guard: saldo SELF kurang, rekening bukan SELF, akun bayar = akun asal, nominal melebihi sisa', () => {
  const ctx = makeCtx(backupCats());
  assert.equal(repay(ctx, 600000).code, 'INVALID_AMOUNT');
  ctx.D.accounts.find((a) => a.id === 'self-cash').owners = [{ ownerId: 'SELF', isSelf: true, porsi: 100 }];
  assert.equal(repay(ctx, 200000, 'src-titipan').code, 'REPAYMENT_ACCOUNT_NOT_SELF');
  const poor = makeCtx(backupCats()); poor.D.transactions.push({ id: 'x', type: 'expense', amount: 900000, accountId: 'self-cash', date: '2026-12-01' });
  assert.equal(repay(poor, 200000).code, 'INSUFFICIENT_SELF_CASH');
  assert.equal(poor.D.debts[0].nilai, 500000);
});

test('hapus salah satu sisi transfer cicilan membatalkan cicilan (utang kembali); cicilan LAMA (expense) tidak diubah', () => {
  const ctx = makeCtx(backupCats());
  // cicilan lama s3173: expense Utang, tercatat di repayments tanpa transferPairId
  ctx.D.debts[0].nilai = 400000;
  ctx.D.transactions.push({ id: 'old-tx', type: 'expense', amount: 100000, category: 'Utang', subcategory: 'Cicilan Dana Titipan', accountId: 'self-cash', date: '2026-12-01', titipanBorrowingId: 'tb1', titipanBorrowingRepaymentId: 'old-r' });
  ctx.D.titipanBorrowings[0].repayments.push({ id: 'old-r', amount: 100000, date: '2026-12-01', accountId: 'self-cash', txId: 'old-tx' });
  const snapshotOld = JSON.stringify([ctx.D.transactions[0], ctx.D.titipanBorrowings[0].repayments[0]]);
  const r = repay(ctx, 150000);
  assert.equal(r.ok, true); assert.equal(ctx.D.debts[0].nilai, 250000);
  assert.equal(JSON.stringify([ctx.D.transactions[0], ctx.D.titipanBorrowings[0].repayments[0]]), snapshotOld, 'cicilan lama tidak diubah');
  const res = ctx.__api.onTransactionDeleting(ctx.D.transactions.find((t) => t.id === r.repayment.txIds[1]));
  assert.equal(res.ok, true);
  assert.equal(ctx.D.debts[0].nilai, 400000);
  assert.equal(ctx.D.titipanBorrowings[0].repayments.length, 1);
  assert.equal(ctx.__api.onTransactionDeleting(ctx.D.transactions[0]).ok, true, 'cicilan lama tetap bisa dibatalkan');
  assert.equal(ctx.D.debts[0].nilai, 500000);
});

test('edit: transfer cicilan tidak bisa diedit (guard transfer + guard cicilan titipan di editTx)', () => {
  const src = read('modules', 'finance', 'transaksi.js');
  const i = src.indexOf('function editTx(id)');
  const body = src.slice(i, i + 1500);
  assert.ok(body.indexOf("t.type==='transfer_in'||t.type==='transfer_out'") > 0 && body.indexOf('titipanBorrowingRepaymentId') > body.indexOf("t.type==='transfer_in'"));
});

test('UI: toast memakai kalimat Indonesia dan default akun cicilan = saldo terbesar (B/C)', () => {
  const src = read('modules', 'finance', 'dana-titipan-owner-movement-ui.js');
  const ctx = { console, window: {}, document: {} };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.__ui = DanaTitipanOwnerMovementUI;', ctx);
  const ui = ctx.__ui;
  for (const code of ['SOURCE_EXPENSE_REQUIRED', 'INSUFFICIENT_SOURCE_CASH', 'INSUFFICIENT_SELF_CASH']) {
    const t = ui._errorText(code);
    assert.notEqual(t, code); assert.ok(!/^[A-Z_]+$/.test(t), t);
  }
  assert.equal(ui._errorText('KODE_BARU_TAK_DIKENAL'), 'KODE_BARU_TAK_DIKENAL');
  assert.equal(ui._errorText(undefined), 'periksa data dan rekening');
  assert.match(src, /saldo terbesar/);
});

test('UI D: transaksi sumber dapat dicari, urut terbaru, dan dibatasi 200 baris', () => {
  const src = read('modules', 'finance', 'dana-titipan-owner-movement-ui.js');
  assert.match(src, /titipanOwnerMovementSourceTxSearch/);
  const sel = { innerHTML: '' }; const search = { value: '' };
  const doc = { getElementById: () => ({ querySelector: (q) => (q.includes('Search') ? search : sel) }) };
  const ctx = { console, window: {}, document: doc, escapeHtml: (x) => x, fmtFull: (n) => 'Rp' + n };
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.__ui = DanaTitipanOwnerMovementUI;', ctx);
  const ui = ctx.__ui;
  ui._eligibleExpenses = Array.from({ length: 500 }, (_, i) => ({ id: 't' + i, date: '2026-01-01', note: i === 321 ? 'Keramik Borobudur' : 'Belanja ' + i, amount: 1000 + i }));
  ui._renderSourceTx();
  assert.equal((sel.innerHTML.match(/<option/g) || []).length, 201);
  search.value = 'borobudur'; ui._renderSourceTx();
  assert.equal((sel.innerHTML.match(/<option/g) || []).length, 1);
  assert.match(sel.innerHTML, /value="t321"/);
  search.value = 'zzz'; ui._renderSourceTx();
  assert.match(sel.innerHTML, /Tidak ada transaksi yang cocok/);
});
