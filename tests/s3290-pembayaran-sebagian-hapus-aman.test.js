'use strict';
// tests/s3290-pembayaran-sebagian-hapus-aman.test.js
// Audit Mendalam Tahap 2 (baseline v3303), akumulasi di atas S3289:
//  T2-03 hapus transaksi "Bayar/Terima sebagian" dari Transaksi -> peringatan + sisa catatan dikembalikan.
//  T2-04 akun default hanya akun milik sendiri yang dihitung di saldo (tanpa jatuh ke accs[0]).
//  T2-05 partial() memeriksa writer SEBELUM membuat transaksi (tidak ada transaksi yatim).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');
const CASH = { id: 'acc_cash', name: 'Cash', emoji: '💵', includeInBalance: true };

function mk(D, over, withWriter = true) {
  const txs = D.transactions = D.transactions || [];
  let seq = 500;
  const g = Object.assign({
    D, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + Math.round(n || 0), fmtFull: (n) => 'Rp' + Math.round(n || 0),
    todayStr: () => '2026-12-13', uid: () => ++seq, sameId: (a, b) => String(a) === String(b),
    save: () => true, toast() {}, renderKekayaanBersih() {},
    FinanceTxSOT: {
      findById: (id) => txs.find((t) => String(t.id) === String(id)) || null,
      removeById: (id) => { const i = txs.findIndex((t) => String(t.id) === String(id)); if (i >= 0) txs.splice(i, 1); return i >= 0; },
    },
    createPiutangUtangAutoTx: (type, amount, accountId, category, note, date) => { const id = ++seq; txs.push({ id, type, amount, accountId, category, note, date }); return id; },
    showPromptModal: async (o) => (o.inputType === 'date' ? null : String(g.__answer)),
    __answer: '100000',
  }, over || {});
  const files = (withWriter ? ['modules/finance/bill-debt-piutang-canonical-writer.js'] : []).concat(['modules/finance/debt-ledger.js', 'modules/finance/debt-cash-sync.js']);
  const ctx = loadSource(files, g, ['DebtCashSync']);
  return { ctx, g, txs };
}
const mkD = () => ({ accounts: [CASH], transactions: [], piutang: [], bills: [], billsArchive: [], debts: [{ id: 5, name: 'istri', jenis: 'lainnya', nilai: 350000, tanggal: '2026-08-29', catatan: 'beli tas', lunas: false }] });

test('T2-03: hapus transaksi bayar sebagian -> sisa utang kembali, kasTx dibersihkan', async () => {
  const D = mkD(); const { ctx, g, txs } = mk(D);
  g.__answer = '100000';
  assert.equal(await ctx.DebtCashSync.partial('debt', 5), true);
  assert.equal(D.debts[0].nilai, 250000);
  const tx = txs[0];
  const refs = ctx.DebtCashSync.partialRefsForTx(tx.id);
  assert.equal(refs.length, 1);
  assert.match(ctx.DebtCashSync.deleteWarning(tx, refs), /bertambah Rp100000/);
  assert.deepEqual(JSON.parse(JSON.stringify(ctx.DebtCashSync.restoreForDeletedTx(tx))), { restored: 1 });
  assert.equal(D.debts[0].nilai, 350000, 'nilai kembali ke sebelum pembayaran');
  assert.equal(D.debts[0].kasTx.length, 0);
  assert.equal(ctx.DebtCashSync.partialRefsForTx(tx.id).length, 0, 'idempoten: tak ada lagi penunjuk');
});

test('T2-03: hapus transaksi yang melunasi -> catatan dibuka kembali, nilai tetap sisa terakhir', async () => {
  const D = mkD(); const { ctx, g, txs } = mk(D);
  g.__answer = '100000'; await ctx.DebtCashSync.partial('debt', 5);
  g.__answer = '250000'; await ctx.DebtCashSync.partial('debt', 5);
  const d = D.debts[0], last = txs[1];
  assert.equal(d.lunas, true); assert.equal(d.linkedPayoffTxId, last.id);
  ctx.DebtCashSync.restoreForDeletedTx(last);
  assert.equal(d.lunas, false); assert.equal(d.linkedPayoffTxId, null); assert.equal(d.payoffAuto, false);
  assert.equal(d.nilai, 250000, 'sisa = jumlah yang tadinya dilunasi');
  assert.equal(d.kasTx.length, 1);
});

test('T2-03: hapus pembayaran lama saat catatan sudah lunas -> tetap lunas, nilai tidak diubah', async () => {
  const D = mkD(); const { ctx, g, txs } = mk(D);
  g.__answer = '100000'; await ctx.DebtCashSync.partial('debt', 5);
  g.__answer = '250000'; await ctx.DebtCashSync.partial('debt', 5);
  const d = D.debts[0], first = txs[0];
  assert.match(ctx.DebtCashSync.deleteWarning(first, ctx.DebtCashSync.partialRefsForTx(first.id)), /tetap lunas/);
  ctx.DebtCashSync.restoreForDeletedTx(first);
  assert.equal(d.lunas, true); assert.equal(d.nilai, 250000); assert.equal(d.kasTx.length, 1);
});

test('T2-03: piutang (penerimaan sebagian) diperlakukan sama', async () => {
  const D = mkD(); D.debts = []; D.piutang = [{ id: 7, name: 'Sari', nilai: 90000, tanggal: '2026-10-01', lunas: false }];
  const { ctx, g, txs } = mk(D);
  g.__answer = '40000'; await ctx.DebtCashSync.partial('piutang', 7);
  assert.equal(D.piutang[0].nilai, 50000);
  const w = ctx.DebtCashSync.deleteWarning(txs[0], ctx.DebtCashSync.partialRefsForTx(txs[0].id));
  assert.match(w, /penerimaan sebagian piutang/);
  ctx.DebtCashSync.restoreForDeletedTx(txs[0]);
  assert.equal(D.piutang[0].nilai, 90000);
});

test('T2-03: transaksi biasa (tanpa kasTx) tidak disentuh', () => {
  const D = mkD(); const { ctx } = mk(D);
  assert.equal(ctx.DebtCashSync.partialRefsForTx(12345).length, 0);
  assert.equal(ctx.DebtCashSync.restoreForDeletedTx({ id: 12345, amount: 1 }).restored, 0);
  assert.equal(D.debts[0].nilai, 350000);
});

test('T2-04: akun default tidak jatuh ke akun bukan milik sendiri / di luar saldo', () => {
  const only = (accounts) => mk({ accounts, debts: [], piutang: [] }).ctx.DebtCashSync.defaultAccountId();
  assert.equal(only([{ id: 'x', name: 'Dompet', includeInBalance: false }]), '', 'tak ada kandidat -> kosong');
  assert.equal(only([{ id: 'acc_cash', name: 'Cash', includeInBalance: false }, { id: 'y', name: 'BCA', includeInBalance: true }]), 'y', 'acc_cash di luar saldo dilewati');
  assert.equal(only([CASH, { id: 'y', name: 'BCA', includeInBalance: true }]), 'acc_cash', 'perilaku normal tidak berubah');
});

test('T2-05: tanpa writer, bayar sebagian tidak membuat transaksi yatim', async () => {
  const D = mkD(); const { ctx, g, txs } = mk(D, { BillDebtPiutangCanonicalWriter: undefined }, false);
  g.__answer = '100000';
  assert.equal(await ctx.DebtCashSync.partial('debt', 5), false);
  assert.equal(txs.length, 0, 'tidak ada transaksi tertulis');
  assert.equal(D.debts[0].nilai, 350000);
});

test('T2-03: delTx memanggil peringatan sebelum konfirmasi cascade dan pemulihan di dalam boundary atomic', () => {
  const src = fs.readFileSync(path.join(ROOT, 'modules/finance/tx-list-cashflow.js'), 'utf8');
  const iWarn = src.indexOf('DebtCashSync.partialRefsForTx');
  const iAtomic = src.indexOf('FinanceCrossEntityAtomic.begin');
  const iRestore = src.indexOf('DebtCashSync.restoreForDeletedTx');
  const iLinked = src.indexOf('removeLinkedPiutangUtangForTx(t.id)');
  assert.ok(iWarn > 0 && iAtomic > 0 && iRestore > 0 && iLinked > 0);
  assert.ok(iWarn < iAtomic, 'peringatan sebelum boundary atomic (batal = tidak ada mutasi)');
  assert.ok(iRestore > iAtomic && iRestore < iLinked, 'pemulihan di dalam boundary, sebelum pembersihan linkedTxId');
});
