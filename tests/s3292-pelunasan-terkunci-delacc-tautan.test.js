'use strict';
// tests/s3292-pelunasan-terkunci-delacc-tautan.test.js
// Akumulasi di atas S3291 (backup nyata 13 Des 2026):
//  (1) transaksi pelunasan penuh otomatis (linkedPayoffTxId + payoffAuto) ikut terkunci dari edit;
//  (2) delAcc memindahkan accountId di investmentTx, checklist servis, labaLedger & pencairanFinal renovasi;
//  (3) registri tautan mengenal kelima tautan itu.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const CASH = { id: 'acc_cash', name: 'Cash', emoji: '💵', includeInBalance: true };

function mkDebt(D) {
  const g = {
    D, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + Math.round(n || 0), fmtFull: (n) => 'Rp' + Math.round(n || 0),
    todayStr: () => '2026-12-13', uid: () => 1, sameId: (a, b) => String(a) === String(b), save: () => true, toast() {},
  };
  return loadSource(['modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/finance/debt-ledger.js', 'modules/finance/debt-cash-sync.js'], g, ['DebtCashSync']);
}

test('S3292: transaksi pelunasan penuh otomatis terkunci dari edit', () => {
  const D = { accounts: [CASH], transactions: [{ id: 77, type: 'income', amount: 350000, accountId: 'acc_cash' }, { id: 78, type: 'expense', amount: 1000, accountId: 'acc_cash' }], bills: [], billsArchive: [], debts: [], piutang: [{ id: 9, name: 'istri', nilai: 350000, lunas: true, linkedPayoffTxId: 77, payoffAuto: true }] };
  const ctx = mkDebt(D);
  const msg = ctx.DebtCashSync.editBlockMessage(77);
  assert.match(msg, /pelunasan istri/);
  assert.match(msg, /tidak dapat diedit langsung/);
  assert.equal(ctx.DebtCashSync.editBlockMessage(78), '');
});

test('S3292: pelunasan manual (payoffAuto tidak ada) tidak dikunci; pelunasan dari bayar sebagian tidak ganda', () => {
  const D = { accounts: [CASH], transactions: [{ id: 77, type: 'expense', amount: 5, accountId: 'acc_cash' }], bills: [], billsArchive: [], debts: [{ id: 1, name: 'a', lunas: true, linkedPayoffTxId: 77 }], piutang: [] };
  assert.equal(mkDebt(D).DebtCashSync.editBlockMessage(77), '');
  const D2 = { accounts: [CASH], transactions: [{ id: 77, type: 'expense', amount: 5, accountId: 'acc_cash' }], bills: [], billsArchive: [], debts: [{ id: 1, name: 'a', lunas: true, linkedPayoffTxId: 77, payoffAuto: true, kasTx: [77] }], piutang: [] };
  const m = mkDebt(D2).DebtCashSync.editBlockMessage(77);
  assert.match(m, /pembayaran sebagian a dan/);
  assert.equal((m.match(/\ba\b/g) || []).length, 1, 'catatan yang sama disebut sekali');
});

function mkAcc(D) {
  const calls = {};
  const ctx = loadSource(['modules/finance/akun.js'], {
    D, escapeHtml: (s) => s, fmt: (n) => 'Rp' + n, save: () => true, toast() {},
    askConfirm: async () => true, showChoiceModal: async () => 0,
    renderAccGrid() {}, populateKeuFilters() {}, renderDashAccList() {}, renderLapAccList() {}, renderDashboard() {}, renderKeuangan() {}, refreshBillEverywhere() {}, renderCnTab() {},
  });
  return { ctx, calls };
}
function mkAccD() {
  return {
    accounts: [{ id: 'A', name: 'Lama' }, { id: 'B', name: 'Baru' }],
    transactions: [], bills: [], bbmLogs: [], cobek: [], targets: [], assets: [], investments: [],
    investmentTx: [{ id: 1, accountId: 'A' }, { id: 2, accountId: 'B' }],
    servisLogs: [{ id: 1, checklist: [{ accountId: 'A' }, { accountId: 'B' }] }],
    renovProjects: [{ id: 1, items: [], labaLedger: [{ accountId: 'A' }, { accountId: 'B' }], pencairanFinal: { sumberAkunId: 'A', rows: [{ accountId: 'A' }, { accountId: 'B' }] } }],
  };
}

test('S3292: delAcc memindahkan investmentTx, checklist servis, labaLedger, pencairanFinal (terdeteksi sebagai data terkait)', async () => {
  const D = mkAccD();
  const { ctx } = mkAcc(D);
  let msg = '';
  ctx.askConfirm = async (m) => { msg = m; return true; };
  await ctx.delAcc(0);
  assert.equal(D.accounts.length, 1);
  assert.equal(D.investmentTx[0].accountId, 'B');
  assert.equal(D.servisLogs[0].checklist[0].accountId, 'B');
  const p = D.renovProjects[0];
  assert.equal(p.labaLedger[0].accountId, 'B');
  assert.equal(p.pencairanFinal.sumberAkunId, 'B');
  assert.equal(p.pencairanFinal.rows[0].accountId, 'B');
  assert.equal(D.investmentTx[1].accountId, 'B', 'yang sudah di akun tujuan tidak berubah');
});

test('S3292: akun yang hanya dirujuk investmentTx tidak dianggap "tidak punya data terkait"', async () => {
  const D = { accounts: [{ id: 'A', name: 'Lama' }, { id: 'B', name: 'Baru' }], transactions: [], bills: [], bbmLogs: [], servisLogs: [], cobek: [], targets: [], assets: [], investments: [], investmentTx: [{ id: 1, accountId: 'A' }] };
  const { ctx } = mkAcc(D);
  let msg = '';
  ctx.askConfirm = async (m) => { msg = m; return true; };
  await ctx.delAcc(0);
  assert.equal(msg.includes('tidak punya data transaksi terkait'), false);
  assert.equal(D.investmentTx[0].accountId, 'B');
});

test('S3292: registri tautan mengenal kelima tautan akun baru dan mendeteksi yatim', () => {
  const LR = loadSource(['modules/shared/link-registry.js'], {}, ['LinkRegistry']).LinkRegistry;
  const D = mkAccD();
  D.accounts = [{ id: 'B' }];
  const ids = ['investmentTx.accountId', 'servis.checklist.accountId', 'renov.labaLedger.accountId', 'renov.pencairanFinal.sumberAkunId', 'renov.pencairanFinal.row.accountId'];
  ids.forEach((id) => { assert.ok(LR.find(id), id + ' terdaftar'); });
  const o = LR.findOrphans(D, { ids });
  assert.equal(o.length, 5, 'masing-masing 1 yatim (akun A tidak ada)');
  assert.equal(LR.refsTo(mkAccD(), 'accounts', 'A').filter((r) => ids.includes(r.entry.id)).length, 5);
});
