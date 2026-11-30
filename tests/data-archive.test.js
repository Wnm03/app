'use strict';
// tests/data-archive.test.js — cakupan pertama untuk modules/shared/data-archive.js
// (Storage usage estimate & Archive: export lalu hapus data lama per tahun).
// Sebelumnya NOL test sama sekali walau archiveDeleteStep() menghapus data
// user secara PERMANEN dari D + localStorage (lihat CHECKPOINT/analisa gap
// test sesi ini) -- fungsi paling berisiko di file ini kalau ada bug filter
// tahun yang salah (bisa menghapus data tahun yang TIDAK dipilih user).
//
// byteSize()/archiveExportStep() butuh Blob/URL.createObjectURL/document
// (browser API) -- di luar cakupan harness loadSource ini (lihat catatan di
// helpers/loadSource.js: "Jangan pakai harness ini buat nge-test fungsi yang
// baca/tulis DOM"). byteSize diuji lewat extraGlobals.Blob (tersedia native
// di Node >=18) supaya tidak jatuh ke fallback catch(e){return 0}.
// openArchiveModal/toggleArchiveYear/updateArchivePreview/archiveExportStep
// (DOM-heavy, getElementById/Blob/URL/anchor.click) SENGAJA belum dites di
// sini -- kandidat lanjutan pakai pola fakeDom seperti tests/tx-transfer.test.js
// kalau dibutuhkan.

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const { loadSource } = require('./helpers/loadSource');

// archiveExportedYears dideklarasikan sbg `let` di top-level data-archive.js
// (state normal-nya diisi lewat archiveExportStep(), fungsi DOM-heavy yang di
// luar cakupan test ini -- lihat catatan header). Node vm TIDAK menempelkan
// binding let/const ke objek context, jadi `ctx.archiveExportedYears = X` dari
// host TIDAK terlihat oleh archiveDeleteStep() di dalam sandbox (assignment itu
// cuma bikin property baru di objek context, terpisah dari lexical binding
// let-nya). Utk simulasi "sudah export tahun X" sebelum test archiveDeleteStep,
// suntikkan lewat vm.Script yang dijalankan DI DALAM context yang sama (jadi
// assignment `archiveExportedYears = ...` di dalamnya menulis ke binding let
// yang benar), sama prinsipnya dgn mekanisme `expose` di loadSource.js.
function setArchiveExportedYears(ctx, yearsArray) {
  ctx.__injectYears = yearsArray;
  new vm.Script('archiveExportedYears = new Set(this.__injectYears); archiveExportSnapshot = archiveCollectByYears(archiveExportedYears); delete this.__injectYears;', {
    filename: 'inject-archiveExportedYears',
  }).runInContext(ctx);
}

function makeArchive(D, stubs = {}) {
  const calls = { save: 0, saveFlush: 0, renderStorageUsage: 0, closeModal: [] };
  const toasts = [];
  const ctx = loadSource(
    ['modules/shared/data-archive.js'],
    {
      D,
      Blob,
      SCHEMA_VERSION: D.schemaVersion || 1,
      save: stubs.save || (() => { calls.save++; }),
      saveFlush: stubs.saveFlush || (() => { calls.saveFlush++; }),
      todayStr: stubs.todayStr || (() => '2026-11-29'),
      toast: stubs.toast || ((msg) => toasts.push(msg)),
      askConfirm: stubs.askConfirm || (async () => true),
      renderStorageUsage: stubs.renderStorageUsage || (() => { calls.renderStorageUsage++; }),
      closeModal: stubs.closeModal || ((id) => { calls.closeModal.push(id); }),
    },
    ['STORAGE_QUOTA_ESTIMATE', 'STORAGE_BIG_MODULES', 'ARCHIVE_MODULES'],
  );
  return { ctx, calls, toasts };
}

function baseD(overrides = {}) {
  return {
    transactions: [],
    cobek: [],
    bbmLogs: [],
    servisLogs: [],
    kmLogs: [],
    jalanLogs: [],
    ...overrides,
  };
}

// ================= byteSize() =================

test('byteSize() menghitung ukuran byte JSON dari sebuah value (pakai Blob native Node)', () => {
  const { ctx } = makeArchive(baseD());
  const size = ctx.byteSize({ a: 1, b: 'halo' });
  assert.ok(size > 0, 'byteSize harus > 0 untuk object non-kosong');
  assert.equal(size, Buffer.byteLength(JSON.stringify({ a: 1, b: 'halo' })));
});

test('byteSize() tidak error & fallback ke 0 kalau value tidak bisa di-JSON.stringify (circular)', () => {
  const { ctx } = makeArchive(baseD());
  const circular = {};
  circular.self = circular;
  assert.equal(ctx.byteSize(circular), 0);
});

// ================= fmtBytes() =================

test('fmtBytes() < 1024 -> format "B"', () => {
  const { ctx } = makeArchive(baseD());
  assert.equal(ctx.fmtBytes(500), '500 B');
});

test('fmtBytes() >= 1024 dan < 1MB -> format "KB" 1 desimal', () => {
  const { ctx } = makeArchive(baseD());
  assert.equal(ctx.fmtBytes(2048), '2.0 KB');
});

test('fmtBytes() >= 1MB -> format "MB" 2 desimal', () => {
  const { ctx } = makeArchive(baseD());
  assert.equal(ctx.fmtBytes(1024 * 1024 * 3.5), '3.50 MB');
});

// ================= archiveGetYear() =================

test('archiveGetYear() mengembalikan tahun dari string tanggal valid', () => {
  const { ctx } = makeArchive(baseD());
  assert.equal(ctx.archiveGetYear('2023-05-10'), 2023);
});

test('archiveGetYear() mengembalikan null untuk tanggal invalid/kosong (bukan NaN/error)', () => {
  const { ctx } = makeArchive(baseD());
  assert.equal(ctx.archiveGetYear('bukan-tanggal'), null);
  assert.equal(ctx.archiveGetYear(undefined), null);
  assert.equal(ctx.archiveGetYear(''), null);
});

// ================= archiveAvailableYears() =================

test('archiveAvailableYears() mengumpulkan tahun unik dari SEMUA modul ARCHIVE_MODULES, terurut DESC', () => {
  const D = baseD({
    transactions: [{ id: 't1', date: '2022-01-01' }, { id: 't2', date: '2024-06-01' }],
    bbmLogs: [{ id: 'b1', date: '2023-03-01' }],
  });
  const { ctx } = makeArchive(D);
  assert.deepEqual(Array.from(ctx.archiveAvailableYears()), [2024, 2023, 2022]);
});

test('archiveAvailableYears() tidak dobel-hitung tahun yang sama dari modul berbeda', () => {
  const D = baseD({
    transactions: [{ id: 't1', date: '2023-01-01' }],
    cobek: [{ id: 'c1', date: '2023-05-05' }],
  });
  const { ctx } = makeArchive(D);
  assert.deepEqual(Array.from(ctx.archiveAvailableYears()), [2023]);
});

test('archiveAvailableYears() array kosong kalau tidak ada data riwayat sama sekali', () => {
  const { ctx } = makeArchive(baseD());
  assert.equal(ctx.archiveAvailableYears().length, 0);
});

test('archiveAvailableYears() mengabaikan item dengan tanggal invalid (tidak masuk daftar tahun)', () => {
  const D = baseD({ transactions: [{ id: 't1', date: 'invalid' }, { id: 't2', date: '2021-01-01' }] });
  const { ctx } = makeArchive(D);
  assert.deepEqual(Array.from(ctx.archiveAvailableYears()), [2021]);
});

// ================= archiveCollectByYears() =================

test('archiveCollectByYears() cuma mengambil item dari tahun yang diminta, per modul', () => {
  const D = baseD({
    transactions: [
      { id: 't1', date: '2022-01-01' },
      { id: 't2', date: '2023-01-01' },
      { id: 't3', date: '2023-06-01' },
    ],
  });
  const { ctx } = makeArchive(D);
  const result = ctx.archiveCollectByYears(new Set([2023]));
  assert.equal(result.transactions.length, 2);
  assert.deepEqual(Array.from(result.transactions).map((it) => it.id), ['t2', 't3']);
});

test('archiveCollectByYears() TIDAK mengambil item dari tahun yang tidak diminta (cegah over-collect)', () => {
  const D = baseD({ transactions: [{ id: 't1', date: '2022-01-01' }] });
  const { ctx } = makeArchive(D);
  const result = ctx.archiveCollectByYears(new Set([2023]));
  assert.equal(result.transactions.length, 0);
});

test('archiveCollectByYears() mengembalikan array kosong (bukan undefined) untuk modul yang datanya kosong/tidak ada di D', () => {
  const D = baseD();
  delete D.jalanLogs;
  const { ctx } = makeArchive(D);
  const result = ctx.archiveCollectByYears(new Set([2023]));
  assert.deepEqual(Array.from(result.jalanLogs), []);
});

// ================= archiveDeleteStep() — PALING BERISIKO (hapus permanen) =================

test('archiveDeleteStep() — batal (askConfirm false) -> TIDAK ada data terhapus & save() TIDAK dipanggil', async () => {
  const D = baseD({ transactions: [{ id: 't1', date: '2022-01-01' }] });
  const { ctx, calls } = makeArchive(D, { askConfirm: async () => false });
  setArchiveExportedYears(ctx, [2022]);
  await ctx.archiveDeleteStep();
  assert.equal(D.transactions.length, 1, 'data tahun 2022 harus TETAP ada kalau user batal konfirmasi');
  assert.equal(calls.saveFlush, 0);
});

test('archiveDeleteStep() — belum export dulu (archiveExportedYears kosong) -> tidak menghapus apa pun', async () => {
  const D = baseD({ transactions: [{ id: 't1', date: '2022-01-01' }] });
  const { ctx, calls, toasts } = makeArchive(D, { askConfirm: async () => true });
  // archiveExportedYears default-nya sudah null (belum pernah export) -- tidak perlu di-set apa pun.
  await ctx.archiveDeleteStep();
  assert.equal(D.transactions.length, 1);
  assert.equal(calls.saveFlush, 0);
  assert.match(toasts[0], /Export dulu/);
});

test('archiveDeleteStep() — konfirmasi -> HANYA menghapus data tahun yang di-export, tahun lain TETAP ada', async () => {
  const D = baseD({
    transactions: [
      { id: 't1', date: '2022-01-01' },
      { id: 't2', date: '2023-01-01' },
    ],
    bbmLogs: [{ id: 'b1', date: '2022-05-01' }],
  });
  const { ctx, calls } = makeArchive(D, { askConfirm: async () => true });
  setArchiveExportedYears(ctx, [2022]);
  await ctx.archiveDeleteStep();
  assert.deepEqual(Array.from(D.transactions).map((it) => it.id), ['t2'], 'transaksi 2023 harus TETAP ada');
  assert.equal(D.bbmLogs.length, 0, 'log BBM 2022 harus terhapus');
  assert.equal(calls.saveFlush, 1);
  assert.equal(calls.renderStorageUsage, 1);
  assert.deepEqual(calls.closeModal, ['archiveModal']);
});

test('archiveDeleteStep() — mencatat riwayat ke D.archiveHistory (tanggal, tahun, total item)', async () => {
  const D = baseD({ transactions: [{ id: 't1', date: '2022-01-01' }, { id: 't2', date: '2022-06-01' }] });
  const { ctx } = makeArchive(D, { askConfirm: async () => true });
  setArchiveExportedYears(ctx, [2022]);
  await ctx.archiveDeleteStep();
  assert.equal(D.archiveHistory.length, 1);
  assert.deepEqual(Array.from(D.archiveHistory[0].years), [2022]);
  assert.equal(D.archiveHistory[0].totalItems, 2);
});

test('archiveDeleteStep() — modul yang tidak ada di D (undefined) tidak menyebabkan error saat filter', async () => {
  const D = baseD({ transactions: [{ id: 't1', date: '2022-01-01' }] });
  delete D.kmLogs;
  const { ctx } = makeArchive(D, { askConfirm: async () => true });
  setArchiveExportedYears(ctx, [2022]);
  await assert.doesNotReject(ctx.archiveDeleteStep());
  assert.equal(D.transactions.length, 0);
});


// ================= S19 R12 — saldo tetap, transfer atomik, snapshot export =================
function accountBalance(D, accountId, today = '2026-11-29') {
  const account = D.accounts.find((item) => item.id === accountId);
  let balance = account.baseBalance !== undefined ? account.baseBalance : (account.balance || 0);
  (D.transactions || []).forEach((tx) => {
    if (tx.accountId !== accountId || tx.hitungKas === false) return;
    if (/^\d{4}-\d{2}-\d{2}/.test(String(tx.date || '')) && tx.date.slice(0, 10) > today) return;
    const amount = Number(tx.amount) || 0;
    if (tx.type === 'income' || tx.type === 'transfer_in') balance += amount;
    else if (tx.type === 'expense' || tx.type === 'transfer_out') balance -= amount;
  });
  return balance;
}

function injectExportSnapshot(ctx, years, data) {
  ctx.__years = years;
  ctx.__snapshot = data;
  new vm.Script('archiveExportedYears = new Set(this.__years); archiveExportSnapshot = this.__snapshot; delete this.__years; delete this.__snapshot;').runInContext(ctx);
}

test('R12 #81: mengarsipkan transaksi 2024 mengapitalisasi efek bersih ke baseBalance; saldo semua akun tetap', async () => {
  const D = baseD({
    accounts: [{ id: 'A', baseBalance: 1000000 }, { id: 'B', baseBalance: 200000 }],
    transactions: [
      { id: 'i24', type: 'income', amount: 5000000, accountId: 'A', date: '2024-01-01' },
      { id: 'e24', type: 'expense', amount: 2000000, accountId: 'A', date: '2024-06-01' },
      { id: 't24o', type: 'transfer_out', amount: 300000, accountId: 'A', date: '2024-12-31', transferPairId: 'pair24' },
      { id: 't25i', type: 'transfer_in', amount: 300000, accountId: 'B', date: '2025-01-01', transferPairId: 'pair24' },
      { id: 'e26', type: 'expense', amount: 500000, accountId: 'A', date: '2026-01-01' },
    ],
  });
  const before = ['A', 'B'].map((id) => accountBalance(D, id));
  const { ctx, calls } = makeArchive(D);
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  assert.deepEqual(Array.from(snapshot.transactions).map((tx) => tx.id), ['i24', 'e24', 't24o', 't25i']);
  injectExportSnapshot(ctx, [2024], snapshot);
  await ctx.archiveDeleteStep();
  assert.deepEqual(['A', 'B'].map((id) => accountBalance(D, id)), before);
  assert.equal(D.accounts.find((a) => a.id === 'A').baseBalance, 3700000);
  assert.equal(D.accounts.find((a) => a.id === 'B').baseBalance, 500000);
  assert.deepEqual(Array.from(D.transactions).map((tx) => tx.id), ['e26']);
  assert.equal(calls.saveFlush, 1);
});

test('R12 #81: transaksi masa depan tidak masuk arsip atau baseBalance', async () => {
  const D = baseD({ accounts: [{ id: 'A', baseBalance: 1000 }], transactions: [
    { id: 'past', type: 'income', amount: 500, accountId: 'A', date: '2024-01-01' },
    { id: 'future', type: 'expense', amount: 200, accountId: 'A', date: '2027-01-01' },
  ] });
  const { ctx } = makeArchive(D);
  const snapshot = ctx.archiveCollectByYears(new Set([2024, 2027]));
  assert.deepEqual(Array.from(snapshot.transactions).map((tx) => tx.id), ['past']);
  injectExportSnapshot(ctx, [2024, 2027], snapshot);
  await ctx.archiveDeleteStep();
  assert.equal(D.accounts[0].baseBalance, 1500);
  assert.deepEqual(Array.from(D.transactions).map((tx) => tx.id), ['future']);
});

test('R12 #81: hitungKas:false tidak mengubah baseBalance saat transaksi diarsip', async () => {
  const D = baseD({ accounts: [{ id: 'A', baseBalance: 1000 }], transactions: [
    { id: 'note', type: 'income', amount: 900, accountId: 'A', date: '2024-01-01', hitungKas: false },
  ] });
  const { ctx } = makeArchive(D);
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  injectExportSnapshot(ctx, [2024], snapshot);
  await ctx.archiveDeleteStep();
  assert.equal(D.accounts[0].baseBalance, 1000);
  assert.equal(D.transactions.length, 0);
});

test('R12 #81: transfer tanpa pasangan valid ditahan, tidak membuat kaki yatim', async () => {
  const D = baseD({ accounts: [{ id: 'A', baseBalance: 1000 }, { id: 'B', baseBalance: 1000 }], transactions: [
    { id: 'out', type: 'transfer_out', amount: 500, accountId: 'A', date: '2024-12-31', transferPairId: 'p' },
    { id: 'in', type: 'transfer_in', amount: 500, accountId: 'B', date: '2025-01-01', transferPairId: 'p' },
  ] });
  const { ctx } = makeArchive(D);
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  assert.equal(snapshot.transactions.length, 2);
  // Mutasi setelah ekspor: jika salah satu kaki berubah, kedua kaki harus ditahan.
  injectExportSnapshot(ctx, [2024], snapshot);
  D.transactions[1].amount = 600;
  await ctx.archiveDeleteStep();
  assert.equal(D.transactions.length, 2);
  assert.equal(D.accounts[0].baseBalance, 1000);
  assert.equal(D.accounts[1].baseBalance, 1000);
});

test('R12 #81: jika saveFlush gagal, data dan saldo di-rollback', async () => {
  const D = baseD({ accounts: [{ id: 'A', baseBalance: 1000 }], transactions: [
    { id: 'i', type: 'income', amount: 500, accountId: 'A', date: '2024-01-01' },
  ] });
  const { ctx, toasts } = makeArchive(D, { saveFlush: () => false });
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  injectExportSnapshot(ctx, [2024], snapshot);
  await ctx.archiveDeleteStep();
  assert.equal(D.accounts[0].baseBalance, 1000);
  assert.equal(D.transactions.length, 1);
  assert.match(toasts[toasts.length - 1], /dibatalkan/);
});


test('R12 #81: verifikasi menggunakan recalcAccBalance() asli sebelum dan sesudah arsip', async () => {
  const D = baseD({
    accounts: [{ id: 'A', baseBalance: 1000000 }, { id: 'B', baseBalance: 200000 }],
    transactions: [
      { id: 'i', type: 'income', amount: 5000000, accountId: 'A', date: '2024-01-01' },
      { id: 'e', type: 'expense', amount: 2000000, accountId: 'A', date: '2024-06-01' },
      { id: 'out', type: 'transfer_out', amount: 300000, accountId: 'A', date: '2024-12-31', transferPairId: 'pair' },
      { id: 'in', type: 'transfer_in', amount: 300000, accountId: 'B', date: '2025-01-01', transferPairId: 'pair' },
      { id: 'later', type: 'expense', amount: 500000, accountId: 'A', date: '2026-01-01' },
    ],
  });
  const ctx = loadSource(['modules/finance/akun.js', 'modules/shared/data-archive.js'], {
    D, todayStr: () => '2026-11-29', SCHEMA_VERSION: 1,
    askConfirm: async () => true, save: () => true, saveFlush: () => true, toast: () => {},
    renderStorageUsage: () => {}, closeModal: () => {},
  }, ['recalcAccBalance', 'invalidateAccBalCache']);
  const before = ['A', 'B'].map((id) => ctx.recalcAccBalance(id));
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  ctx.__years = [2024]; ctx.__snapshot = snapshot;
  new vm.Script('archiveExportedYears = new Set(this.__years); archiveExportSnapshot = this.__snapshot; delete this.__years; delete this.__snapshot;').runInContext(ctx);
  await ctx.archiveDeleteStep();
  ctx.invalidateAccBalCache();
  const after = ['A', 'B'].map((id) => ctx.recalcAccBalance(id));
  assert.deepEqual(after, before);
  assert.equal(D.accounts[0].baseBalance, 3700000);
  assert.equal(D.accounts[1].baseBalance, 500000);
});

test('R12 #81: tahun berjalan memerlukan konfirmasi kedua yang eksplisit', async () => {
  const D = baseD({ transactions: [{ id: 't', date: '2026-01-01' }] });
  let confirmations = 0;
  const { ctx } = makeArchive(D, { askConfirm: async () => (++confirmations === 1) });
  injectExportSnapshot(ctx, [2026], ctx.archiveCollectByYears(new Set([2026])));
  await ctx.archiveDeleteStep();
  assert.equal(confirmations, 2);
  assert.equal(D.transactions.length, 1, 'penolakan konfirmasi khusus tahun berjalan harus membatalkan penghapusan');
});

test('R12 #81: transfer legacy tanpa transferPairId tidak ikut diekspor atau dihapus', async () => {
  const D = baseD({ accounts: [{ id: 'A', baseBalance: 1000 }], transactions: [
    { id: 'legacy-out', type: 'transfer_out', amount: 200, accountId: 'A', date: '2024-01-01' },
  ] });
  const { ctx } = makeArchive(D);
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  assert.equal(snapshot.transactions.length, 0);
  injectExportSnapshot(ctx, [2024], snapshot);
  await ctx.archiveDeleteStep();
  assert.equal(D.transactions.length, 1);
  assert.equal(D.accounts[0].baseBalance, 1000);
});


test('R12 #81: transaksi dengan tautan lintas-domain tetap disimpan agar referensi tidak yatim', async () => {
  const D = baseD({
    transactions: [
      { id: 'bill-tx', type: 'expense', amount: 100, accountId: 'A', date: '2024-01-01', billLinkId: 'bill-1' },
      { id: 'titipan-tx', type: 'expense', amount: 200, accountId: 'A', date: '2024-02-01', titipanLinkId: 'owner-1' },
      { id: 'payoff-tx', type: 'income', amount: 300, accountId: 'A', date: '2024-03-01' },
      { id: 'service-tx', type: 'expense', amount: 400, accountId: 'A', date: '2024-04-01', servisLinkId: 'service-1' },
    ],
    piutang: [{ id: 'p1', linkedPayoffTxId: 'payoff-tx' }],
    servisLogs: [{ id: 'service-1', date: '2025-01-01', txLinkId: 'service-tx' }],
  });
  const { ctx } = makeArchive(D);
  const snapshot = ctx.archiveCollectByYears(new Set([2024]));
  assert.equal(snapshot.transactions.length, 0);
  injectExportSnapshot(ctx, [2024], snapshot);
  await ctx.archiveDeleteStep();
  assert.equal(D.transactions.length, 4);
  assert.equal(D.piutang[0].linkedPayoffTxId, 'payoff-tx');
  assert.equal(D.servisLogs[0].txLinkId, 'service-tx');
});


test('R12 #81: JSON arsip diberi backupScope parsial agar restore penuh menolaknya', () => {
  const D = baseD();
  const ctx = loadSource(['modules/shared/pwa-production-hardening.js', 'modules/shared/data-archive.js'], {
    D, SCHEMA_VERSION: 7, todayStr: () => '2026-11-29',
  });
  const payload = ctx.archiveBuildJSONPayload(new Set([2024]), { transactions: [{ id: 't1', date: '2024-01-01' }] });
  assert.equal(payload.backupScope.kind, 'archive-export');
  assert.equal(payload.backupScope.partial, true);
  assert.deepEqual(Array.from(payload.backupScope.years), [2024]);
  assert.equal(ctx.PWAProductionHardening.isPartialBackupPayload(payload), true);
});

// ================= Zona waktu & konsistensi hitungan (S2930 audit) =================
test('archiveGetYear() memakai prefix YYYY-MM-DD, bukan parsing UTC (tidak geser tahun di zona negatif)', () => {
  const { ctx } = makeArchive({ transactions: [], cobek: [], bbmLogs: [], servisLogs: [], kmLogs: [], jalanLogs: [] });
  assert.equal(ctx.archiveGetYear('2024-01-01'), 2024);
  assert.equal(ctx.archiveGetYear('2024-12-31'), 2024);
  assert.equal(ctx.archiveGetYear('2024-01-01T00:00:00Z'), 2024);
  assert.equal(ctx.archiveGetYear('bukan-tanggal'), null);
});

test('archiveCollectByYears() modul non-transaksi sama persis dengan hitungan manual per tahun', () => {
  const D = { transactions: [], cobek: [{ id: 'c1', date: '2024-01-01' }, { id: 'c2', date: '2023-12-31' }],
    bbmLogs: [{ id: 'b1', date: '2024-01-01' }], servisLogs: [], kmLogs: [], jalanLogs: [] };
  const { ctx } = makeArchive(D);
  const out = ctx.archiveCollectByYears(new Set([2024]));
  for (const k of ['cobek', 'bbmLogs', 'servisLogs', 'kmLogs', 'jalanLogs']) {
    assert.equal(out[k].length, D[k].filter(x => String(x.date).slice(0, 4) === '2024').length, k);
  }
});
