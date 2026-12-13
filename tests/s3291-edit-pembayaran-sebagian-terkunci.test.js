'use strict';
// tests/s3291-edit-pembayaran-sebagian-terkunci.test.js
// Audit Tahap 2 (backup nyata 13 Des 2026), akumulasi di atas S3290:
//  T2-06 transaksi kas "Bayar/Terima sebagian" (kasTx[]) tidak boleh diedit dari layar Transaksi:
//        mengubah nominal membuat sisa utang/piutang tidak sinkron (terbukti di browser dengan backup nyata).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');
const CASH = { id: 'acc_cash', name: 'Cash', emoji: '💵', includeInBalance: true };

function mk(D) {
  const txs = D.transactions;
  let seq = 500;
  const g = {
    D, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + Math.round(n || 0), fmtFull: (n) => 'Rp' + Math.round(n || 0),
    todayStr: () => '2026-12-13', uid: () => ++seq, sameId: (a, b) => String(a) === String(b),
    save: () => true, toast() {}, renderKekayaanBersih() {},
    FinanceTxSOT: { findById: (id) => txs.find((t) => String(t.id) === String(id)) || null, removeById: () => true },
    createPiutangUtangAutoTx: (type, amount, accountId, category, note, date) => { const id = ++seq; txs.push({ id, type, amount, accountId, category, note, date }); return id; },
    showPromptModal: async (o) => (o.inputType === 'date' ? null : '100000'),
  };
  const files = ['modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/finance/debt-ledger.js', 'modules/finance/debt-cash-sync.js'];
  return loadSource(files, g, ['DebtCashSync']);
}
const mkD = () => ({ accounts: [CASH], transactions: [{ id: 1, type: 'expense', amount: 5000, accountId: 'acc_cash' }], piutang: [], bills: [], billsArchive: [], debts: [{ id: 5, name: 'istri', jenis: 'lainnya', nilai: 350000, tanggal: '2026-08-29', catatan: 'bel' }] });

test('T2-06: transaksi bayar sebagian terkunci dari edit; transaksi biasa tidak', async () => {
  const D = mkD(); const ctx = mk(D);
  assert.equal(await ctx.DebtCashSync.partial('debt', 5), true);
  const txId = D.debts[0].kasTx[0];
  const msg = ctx.DebtCashSync.editBlockMessage(txId);
  assert.match(msg, /tidak dapat diedit langsung/);
  assert.match(msg, /istri/);
  assert.match(msg, /Hapus transaksi ini/);
  assert.equal(ctx.DebtCashSync.editBlockMessage(1), '', 'transaksi biasa tetap boleh diedit');
  assert.equal(ctx.DebtCashSync.editBlockMessage(null), '');
  assert.equal(ctx.DebtCashSync.editBlockMessage(999999), '');
});

test('T2-06: setelah transaksi dihapus & dipulihkan (T2-03), kunci edit hilang (tidak ada penunjuk basi)', async () => {
  const D = mkD(); const ctx = mk(D);
  await ctx.DebtCashSync.partial('debt', 5);
  const tx = D.transactions.find((t) => t.id === D.debts[0].kasTx[0]);
  ctx.DebtCashSync.restoreForDeletedTx(tx);
  assert.equal(ctx.DebtCashSync.editBlockMessage(tx.id), '');
  assert.equal(D.debts[0].nilai, 350000);
});

test('T2-06: piutang (terima sebagian) juga terkunci', async () => {
  const D = mkD(); D.piutang = [{ id: 9, name: 'budi', nilai: 200000, tanggal: '2026-08-01', catatan: 'x', lunas: false }]; D.debts = [];
  const ctx = mk(D);
  assert.equal(await ctx.DebtCashSync.partial('piutang', 9), true);
  assert.match(ctx.DebtCashSync.editBlockMessage(D.piutang[0].kasTx[0]), /budi/);
});

test('T2-06: editTx dan _saveTxInner memanggil penjaga SEBELUM membuka form / mengubah data (baca source)', () => {
  const a = fs.readFileSync(path.join(ROOT, 'modules/finance/transaksi.js'), 'utf8');
  const i = a.indexOf('function editTx(id){');
  const body = a.slice(i, i + 4000);
  const g = body.indexOf('DebtCashSync.editBlockMessage');
  assert.ok(g > 0, 'editTx memanggil editBlockMessage');
  assert.ok(g < body.indexOf('txEditId=id;'), 'penjaga sebelum txEditId diisi');
  const b = fs.readFileSync(path.join(ROOT, 'modules/finance/transaksi-b.js'), 'utf8');
  const j = b.indexOf('async function _saveTxInner(){');
  const sb = b.slice(j, j + 1200);
  assert.ok(sb.indexOf('DebtCashSync.editBlockMessage') > 0 && sb.indexOf('DebtCashSync.editBlockMessage') < sb.indexOf('evalAmtExpr'), 'saveTx menolak sebelum membaca nominal');
});
