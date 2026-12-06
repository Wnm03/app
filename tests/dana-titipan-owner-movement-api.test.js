const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

global.D = {
  titipanCommitments: [
    { ownerId: 'renov', ownerName: 'Renov', principalAmount: 11000000 },
    { ownerId: 'self', ownerName: 'SELF', principalAmount: 0 },
  ],
  titipanOwnerMovements: [],
};
global.DanaTitipanPortfolioAPI = {
  listExistingOwners: () => [
    { ownerId: 'renov', ownerName: 'Renov' },
    { ownerId: 'self', ownerName: 'SELF' },
  ],
  getCommitments: () => D.titipanCommitments,
};
global.uid = (() => { let n = 0; return () => `m${++n}`; })();
global.save = () => true;
// Stub boundary untuk helper transfer kanonis yang diuji terpisah pada browser/build.
global.createFinanceTransferPair = (input) => {
  const from = D.accounts.find((a) => String(a.id) === String(input.fromAccountId));
  const to = D.accounts.find((a) => String(a.id) === String(input.toAccountId));
  const pairId = input.transferPairId || uid();
  const common = { amount: input.amount, category: 'Transfer', date: input.date, transferPairId: pairId, ...(input.metadata || {}) };
  const rows = [
    { id: input.outId || uid(), ...common, type: 'transfer_out', note: `${input.note} → ${to.name}`, accountId: from.id },
    { id: input.inId || uid(), ...common, type: 'transfer_in', note: `${input.note} ← ${from.name}`, accountId: to.id },
  ];
  FinanceTxSOT.createMany(rows);
  return { pairId, rows, fromAcc: from, toAcc: to };
};
global.BillDebtPiutangCanonicalWriter = {
  ensure() { if (!Array.isArray(D.debts)) D.debts = []; },
  add(key, row) { D[key] = Array.isArray(D[key]) ? D[key] : []; D[key].push(row); return row; },
  removeByPredicate(key, predicate) { D[key] = (D[key] || []).filter((row, i) => !predicate(row, i)); },
};
const api = require('../modules/finance/dana-titipan-owner-movement-api.js');

test('reallocation moves owner allocation append-only without changing cash, transactions or debt', () => {
  D.accounts = [{ id: 'cash', balance: 500000, owners: [{ ownerId: 'SELF', isSelf: true, porsi: 100 }] }];
  D.transactions = [{ id: 'existing-expense', type: 'expense', amount: 154280, accountId: 'cash', date: '2026-12-04' }];
  D.debts = [];
  const before = structuredClone({ accounts: D.accounts, transactions: D.transactions, debts: D.debts });
  const result = api.recordReallocation({ sourceTxId: 'existing-expense', fromOwnerId: 'renov', toOwnerId: 'self', amount: 154280, date: '2026-12-04', note: 'Kloset dibayar SELF, koreksi beban titipan' });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.deepEqual(api.getOwnerBalances(), { renov: 10845720, self: 154280 });
  assert.deepEqual({ accounts: D.accounts, transactions: D.transactions, debts: D.debts }, before);
  assert.equal(D.titipanOwnerMovements.length, 1);
  assert.equal(D.titipanOwnerMovements[0].kind, 'REALLOCATION');
});

test('deleting linked SELF expense removes its realocation ledger entry', () => {
  const tx = D.transactions[0];
  const result = api.onTransactionDeleting(tx);
  assert.equal(result.ok, true);
  assert.equal(D.titipanOwnerMovements.length, 2);
  assert.equal(D.titipanOwnerMovements[1].kind, 'REALLOCATION_REVERSAL');
  assert.equal(api.getActiveReallocations().length, 0);
});

test('manual reversal is append-only, idempotent, and restores owner allocation', () => {
  D.transactions.push({ id: 'expense-for-manual-reversal', type: 'expense', amount: 5000, accountId: 'cash', date: '2026-12-04' });
  const created = api.recordReallocation({ sourceTxId: 'expense-for-manual-reversal', fromOwnerId: 'renov', toOwnerId: 'self', amount: 5000, date: '2026-12-04' });
  assert.equal(created.ok, true);
  const reversed = api.reverseReallocation({ movementId: created.record.id, date: '2026-12-05', note: 'Koreksi batal' });
  assert.equal(reversed.ok, true);
  assert.equal(api.getEntries().length, 4);
  assert.equal(api.getActiveReallocations().some((entry) => entry.id === created.record.id), false);
  assert.equal(api.reverseReallocation({ movementId: created.record.id }).code, 'REALLOCATION_NOT_ACTIVE');
});

test('rejects insufficient source allocation and does not append', () => {
  const before = D.titipanOwnerMovements.length;
  const result = api.recordReallocation({ sourceTxId: 'existing-expense', fromOwnerId: 'renov', toOwnerId: 'self', amount: 999999999, date: '2026-12-04' });
  assert.equal(result.code, 'INSUFFICIENT_OWNER_ALLOCATION');
  assert.equal(D.titipanOwnerMovements.length, before);
});

test('reallocation is not incorrectly blocked by estimatedUnallocated when correcting an already-paid SELF expense', () => {
  D.transactions.push({ id: 'expense-already-paid', type: 'expense', amount: 2000, accountId: 'cash', date: '2026-12-04' });
  DanaTitipanPortfolioAPI.build = () => ({ owners: [{ ownerId: 'renov', estimatedUnallocated: 0 }] });
  const result = api.recordReallocation({ sourceTxId: 'expense-already-paid', fromOwnerId: 'renov', toOwnerId: 'self', amount: 1500, date: '2026-12-04' });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(api.getOwnerBalances().renov, 10998500);
  delete DanaTitipanPortfolioAPI.build;
});

test('rejects unknown/same owners and invalid amounts', () => {
  assert.equal(api.recordReallocation({ sourceTxId: 'existing-expense', fromOwnerId: 'ghost', toOwnerId: 'self', amount: 1, date: '2026-12-04' }).code, 'UNKNOWN_OWNER');
  assert.equal(api.recordReallocation({ sourceTxId: 'existing-expense', fromOwnerId: 'self', toOwnerId: 'self', amount: 1, date: '2026-12-04' }).code, 'SAME_OWNER');
  assert.equal(api.recordReallocation({ sourceTxId: 'existing-expense', fromOwnerId: 'renov', toOwnerId: 'self', amount: 0, date: '2026-12-04' }).code, 'INVALID_AMOUNT');
});

test('rolls back append if persistence reports failure', () => {
  const before = D.titipanOwnerMovements.slice();
  global.save = () => false;
  D.transactions.push({ id: 'existing-expense-2', type: 'expense', amount: 100, accountId: 'cash', date: '2026-12-04' });
  const result = api.recordReallocation({ sourceTxId: 'existing-expense-2', fromOwnerId: 'renov', toOwnerId: 'self', amount: 1, date: '2026-12-04' });
  assert.equal(result.code, 'PERSISTENCE_FAILED');
  assert.deepEqual(D.titipanOwnerMovements, before);
  global.save = () => true;
});

test('Scenario B: transfer pairs cash movement and creates linked SELF debt exactly once', () => {
  D.accounts = [
    { id: 'majoris-renov', name: 'Rekening Renov', owners: [{ ownerId: 'renov', isSelf: false, porsi: 100 }] },
    { id: 'self-cash', name: 'Cash SELF', owners: [{ ownerId: 'SELF', isSelf: true, porsi: 100 }] },
  ];
  D.titipanOwnerMovements = [];
  D.transactions = [];
  D.debts = [];
  D.titipanBorrowings = [];
  global.recalcAccBalance = () => 1000000;
  global.FinanceTxSOT = {
    createMany(rows) { D.transactions.push(...rows.map((x) => ({ ...x }))); return rows; },
    create(row) { D.transactions.push({ ...row }); return row; },
  };
  const result = api.recordBorrowingTransfer({ ownerId: 'renov', sourceAccountId: 'majoris-renov', destAccountId: 'self-cash', amount: 250000, date: '2026-12-04', note: 'Transfer renov ke SELF' });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(D.transactions.length, 2);
  assert.equal(D.transactions[0].type, 'transfer_out');
  assert.equal(D.transactions[1].type, 'transfer_in');
  assert.equal(D.transactions[0].transferPairId, D.transactions[1].transferPairId);
  assert.equal(D.debts.length, 1);
  assert.equal(D.debts[0].nilai, 250000);
  assert.equal(D.debts[0].autoTitipanOwnerId, 'renov');
  assert.equal(D.titipanBorrowings.length, 1);
});

test('Scenario B: repayment is a paired transfer back to the recorded source account, not an expense', () => {
  const borrowing = D.titipanBorrowings[0];
  const before = D.transactions.length;
  const result = api.recordBorrowingRepayment({ borrowingId: borrowing.id, accountId: 'self-cash', amount: 75000, date: '2026-12-05', note: 'Cicilan 1' });
  assert.equal(result.ok, true, JSON.stringify(result));
  assert.equal(D.transactions.length, before + 2);
  const [out, inn] = D.transactions.slice(-2);
  assert.equal(out.type, 'transfer_out'); assert.equal(out.accountId, 'self-cash');
  assert.equal(inn.type, 'transfer_in'); assert.equal(inn.accountId, 'majoris-renov');
  assert.equal(out.transferPairId, inn.transferPairId);
  assert.equal(out.titipanBorrowingRepaymentId, result.repayment.id);
  assert.equal(inn.titipanBorrowingRepaymentId, result.repayment.id);
  assert.equal(D.transactions.filter((t) => t.type === 'expense' || t.type === 'income').length, 0);
  assert.equal(result.repayment.destAccountId, 'majoris-renov');
  assert.equal(D.debts[0].nilai, 175000);
  assert.equal(D.debts[0].lunas, false);
});

test('final repayment closes the linked debt and returns the whole remaining principal', () => {
  const borrowing = D.titipanBorrowings[0];
  const result = api.recordBorrowingRepayment({ borrowingId: borrowing.id, accountId: 'self-cash', amount: 175000, date: '2026-12-06', note: 'Pelunasan akhir' });
  assert.equal(result.ok, true);
  assert.equal(result.debt.nilai, 0);
  assert.equal(result.debt.lunas, true);
  const returned = D.transactions.filter((t) => t.type === 'transfer_in' && t.titipanBorrowingRepaymentId).reduce((n, t) => n + t.amount, 0);
  assert.equal(returned, 250000);
  assert.equal(D.transactions.at(-1).type, 'transfer_in');
});

test('repayment is refused (no silent redirect) when the recorded source account is unavailable', () => {
  const borrowing = D.titipanBorrowings[0];
  const debt = D.debts[0];
  debt.nilai = 100000; debt.lunas = false;
  const saved = D.accounts;
  D.accounts = saved.filter((a) => a.id !== 'majoris-renov');
  const before = structuredClone({ tx: D.transactions, debts: D.debts, b: D.titipanBorrowings });
  const r = api.recordBorrowingRepayment({ borrowingId: borrowing.id, accountId: 'self-cash', amount: 1000, date: '2026-12-06' });
  assert.equal(r.code, 'BORROWING_SOURCE_ACCOUNT_UNAVAILABLE');
  assert.deepEqual({ tx: D.transactions, debts: D.debts, b: D.titipanBorrowings }, before);
  D.accounts = saved; debt.nilai = 0; debt.lunas = true;
});

test('deleting a repayment restores linked debt; deleting borrowing with repayments is blocked', () => {
  const blocked = api.onTransactionDeleting(D.transactions[0]);
  assert.equal(blocked.code, 'BORROWING_HAS_REPAYMENTS');
  const [first, last] = D.titipanBorrowings[0].repayments;
  const finalTx = D.transactions.find((t) => t.id === last.txIds[1]);
  const restoredFinal = api.onTransactionDeleting(finalTx);
  assert.equal(restoredFinal.ok, true);
  assert.equal(D.debts[0].nilai, 175000);
  assert.equal(D.debts[0].lunas, false);
  const restoredFirst = api.onTransactionDeleting(D.transactions.find((t) => t.id === first.txIds[0]));
  assert.equal(restoredFirst.ok, true);
  assert.equal(D.debts[0].nilai, 250000);
  assert.equal(D.titipanBorrowings[0].repayments.length, 0);
  const removed = api.onTransactionDeleting(D.transactions[0]);
  assert.equal(removed.ok, true);
  assert.equal(D.debts.length, 0);
});

test('failed transfer persistence rolls back both transfer legs and debt/borrowing rows', () => {
  const before = structuredClone({ transactions: D.transactions, debts: D.debts, borrowings: D.titipanBorrowings });
  global.save = () => false;
  const result = api.recordBorrowingTransfer({ ownerId: 'renov', sourceAccountId: 'majoris-renov', destAccountId: 'self-cash', amount: 1000, date: '2026-12-04' });
  assert.equal(result.code, 'PERSISTENCE_FAILED');
  assert.deepEqual({ transactions: D.transactions, debts: D.debts, borrowings: D.titipanBorrowings }, before);
  global.save = () => true;
});

test('owner movement and borrowing ledgers survive backup JSON round-trip', () => {
  const backup = JSON.stringify({ titipanOwnerMovements: D.titipanOwnerMovements, titipanBorrowings: D.titipanBorrowings, debts: D.debts, transactions: D.transactions });
  const restored = JSON.parse(backup);
  assert.deepEqual(restored.titipanOwnerMovements, D.titipanOwnerMovements);
  assert.deepEqual(restored.titipanBorrowings, D.titipanBorrowings);
  assert.deepEqual(restored.debts, D.debts);
  assert.deepEqual(restored.transactions, D.transactions);
});

test('transfer may use a shared account only within the selected owner share', () => {
  D.accounts = [
    { id: 'majoris-shared', name: 'Majoris bersama', owners: [{ ownerId: 'renov', isSelf: false, porsi: 40 }, { ownerId: 'self', isSelf: true, porsi: 60 }] },
    { id: 'self-cash', name: 'Cash SELF', owners: [{ ownerId: 'SELF', isSelf: true, porsi: 100 }] },
  ];
  global.recalcAccBalance = () => 1000000;
  const result = api.recordBorrowingTransfer({ ownerId: 'renov', sourceAccountId: 'majoris-shared', destAccountId: 'self-cash', amount: 400001, date: '2026-12-04' });
  assert.equal(result.code, 'INSUFFICIENT_SOURCE_CASH');
  assert.equal(D.titipanBorrowings.length, 0); // no partial record created
});


test('canonical transfer helper creates one balanced pair and preserves caller metadata', () => {
  const rows = [];
  const context = {
    D: { accounts: [{ id: 'src', name: 'Majoris' }, { id: 'dst', name: 'SELF' }] },
    uid: (() => { let n = 0; return () => `pair-test-${++n}`; })(),
    FinanceTxSOT: { createMany(items) { rows.push(...items); } },
    isTxDateImplausible: () => false,
  };
  const source = fs.readFileSync(require.resolve('../modules/finance/tx-transfer.js'), 'utf8');
  vm.runInNewContext(`${source}\nthis.__createPair = createFinanceTransferPair;`, context);
  const result = context.__createPair({ fromAccountId: 'src', toAccountId: 'dst', amount: 1200, date: '2026-12-05', note: 'Dana Titipan', transferPairId: 'pair-1', metadata: { titipanBorrowingId: 'borrow-1' } });
  assert.equal(rows.length, 2);
  assert.equal(rows[0].type, 'transfer_out');
  assert.equal(rows[1].type, 'transfer_in');
  assert.equal(rows[0].transferPairId, rows[1].transferPairId);
  assert.equal(rows[0].transferPairId, 'pair-1');
  assert.equal(rows[0].titipanBorrowingId, 'borrow-1');
  assert.equal(rows[1].titipanBorrowingId, 'borrow-1');
  assert.equal(result.rows.length, 2);
  const fractional = context.__createPair({ fromAccountId: 'src', toAccountId: 'dst', amount: 1200.5, date: '2026-12-05', note: 'Transfer pecahan' });
  assert.equal(fractional.rows[0].amount, 1200.5, 'helper mempertahankan nominal transfer umum tanpa pembulatan baru');
});
