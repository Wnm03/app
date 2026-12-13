'use strict';
// S3326: tes karakterisasi saldo/kekayaan bersih. Jaring pengaman SEBELUM predikat tunggal isCashEffective
// menggantikan guard hitungKas yang tersebar. Hanya membaca perilaku bundle produksi; tidak mengubah kode.
// Bagian A: skenario sintetis (selalu jalan). Bagian B: pin angka backup nyata (jalan bila berkas tersedia:
// env KW_BACKUP_JSON atau tests/fixtures/backup-karakterisasi.json; selain itu di-skip).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBundlesVm, evalIn } = require('./helpers/loadBundleVm');

function boot(data) {
  const ctx = loadBundlesVm();
  ctx.__b = JSON.stringify(data);
  evalIn(ctx, 'Object.assign(D, JSON.parse(__b));');
  return ctx;
}
const acc = (id, base) => ({ id, name: id, balance: base, baseBalance: base, includeInBalance: true, jenis: 'kas_bebas', ownership: 'SELF', owners: [{ ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri', isSelf: true }] });
const tx = (id, type, amount, accountId, extra) => Object.assign({ id, date: '2026-01-10', type, amount, category: 'X', accountId, payMethod: 'tunai', note: '' }, extra);
const saldo = (ctx, id) => evalIn(ctx, `recalcAccBalance(${JSON.stringify(id)})`);

test('A1: saldo = baseBalance + pemasukan - pengeluaran', () => {
  const ctx = boot({ accounts: [acc('a', 1000)], transactions: [tx(1, 'income', 500, 'a'), tx(2, 'expense', 200, 'a')] });
  assert.equal(saldo(ctx, 'a'), 1300);
  assert.equal(evalIn(ctx, 'totalSaldoAkun()'), 1300);
});

test('A2: hitungKas:false pada pemasukan TIDAK mengubah saldo', () => {
  const ctx = boot({ accounts: [acc('a', 1000)], transactions: [tx(1, 'income', 800, 'a', { hitungKas: false }), tx(2, 'income', 50, 'a')] });
  assert.equal(saldo(ctx, 'a'), 1050);
});

test('A3: hitungKas:false pada pengeluaran TIDAK mengubah saldo', () => {
  const ctx = boot({ accounts: [acc('a', 1000)], transactions: [tx(1, 'expense', 300, 'a', { hitungKas: false }), tx(2, 'expense', 100, 'a')] });
  assert.equal(saldo(ctx, 'a'), 900);
});

test('A4: hitungKas true/undefined dihitung (hanya false eksplisit yang dikecualikan)', () => {
  const ctx = boot({ accounts: [acc('a', 0)], transactions: [tx(1, 'income', 10, 'a', { hitungKas: true }), tx(2, 'income', 20, 'a'), tx(3, 'income', 40, 'a', { hitungKas: false })] });
  assert.equal(saldo(ctx, 'a'), 30);
});

test('A5: pasangan transfer memindahkan saldo antar akun, total tetap', () => {
  const ctx = boot({ accounts: [acc('a', 1000), acc('b', 0)], transactions: [
    tx(1, 'transfer_out', 400, 'a', { transferPairId: 'p1' }), tx(2, 'transfer_in', 400, 'b', { transferPairId: 'p1' })] });
  assert.equal(saldo(ctx, 'a'), 600);
  assert.equal(saldo(ctx, 'b'), 400);
  assert.equal(evalIn(ctx, 'totalSaldoAkun()'), 1000);
});

test('A6: akun includeInBalance:false dikeluarkan dari total, saldo per-akun tetap', () => {
  const hidden = Object.assign(acc('h', 700), { includeInBalance: false });
  const ctx = boot({ accounts: [acc('a', 100), hidden], transactions: [tx(1, 'income', 50, 'h')] });
  assert.equal(saldo(ctx, 'h'), 750);
  assert.equal(evalIn(ctx, 'totalSaldoAkun()'), 100);
});

// ---- Bagian B: pin backup nyata (backup-keluarga-W-2026-12-13-majoris-1sot-bersih) ----
const REAL = [process.env.KW_BACKUP_JSON, path.join(__dirname, 'fixtures', 'backup-karakterisasi.json')].filter(Boolean).find((p) => fs.existsSync(p));
const GOLDEN = {
  acc_cash: -4914770, acc_bri: 664, acc_gopay: 0, acc_seabank: 0,
  acc_saldo_tagihan_1782816415078: 10845758, acc_cobek_1782816415088: 0, acc_1786780905160: 0, acc_homein_148350: 787
};
test('B1: backup nyata — saldo per akun, total saldo, utang, kekayaan bersih terkunci', { skip: !REAL && 'backup tidak tersedia' }, () => {
  const ctx = boot(JSON.parse(fs.readFileSync(REAL, 'utf8')));
  for (const [id, v] of Object.entries(GOLDEN)) assert.equal(saldo(ctx, id), v, id);
  assert.equal(evalIn(ctx, 'totalSaldoAkun()'), -4914106);
  assert.equal(evalIn(ctx, 'FI.totalDebt()'), 1873955);
  assert.equal(evalIn(ctx, 'Kekayaan.currentNetWorth()'), 332822620);
});

test('B2: backup nyata — saldo per akun = baseBalance + transaksi (oracle independen, guard hitungKas)', { skip: !REAL && 'backup tidak tersedia' }, () => {
  const data = JSON.parse(fs.readFileSync(REAL, 'utf8'));
  const ctx = boot(data);
  for (const a of data.accounts) {
    let s = Number(a.baseBalance) || 0;
    for (const t of data.transactions) {
      if (t.accountId !== a.id || t.hitungKas === false) continue;
      if (t.type === 'income' || t.type === 'transfer_in') s += Number(t.amount) || 0;
      else if (t.type === 'expense' || t.type === 'transfer_out') s -= Number(t.amount) || 0;
    }
    assert.equal(saldo(ctx, a.id), s, a.id);
  }
});
