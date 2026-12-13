'use strict';
// tests/s3289-kastx-arsip-registri.test.js
// Audit Mendalam Tahap 2 (baseline v3303), temuan T2-01 & T2-02:
//  T2-01 transaksi "Bayar/Terima sebagian" (S3280) disimpan di debts/piutang[].kasTx[] — array id transaksi.
//        Arsip data hanya memindai array 'txIds', jadi transaksi itu bisa ikut diarsipkan keluar dari D.transactions
//        walau masih ditunjuk catatan utang/piutang (tombol "Catat susulan" muncul lagi -> risiko dobel).
//  T2-02 link-registry belum punya aturan utk debt/piutang linkedTxId, debt linkedPayoffTxId, dan kasTx[],
//        jadi tautan yatim ke transaksi tidak terdeteksi audit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const { LinkRegistry } = require('../modules/shared/link-registry.js');

function makeArchive(D) {
  return loadSource(
    ['modules/shared/data-archive.js'],
    {
      D, Blob, SCHEMA_VERSION: 1,
      save() {}, saveFlush() {}, todayStr: () => '2026-12-13', toast() {},
      askConfirm: async () => true, renderStorageUsage() {}, closeModal() {},
    },
    ['ARCHIVE_MODULES'],
  );
}

function baseD(extra) {
  return Object.assign({
    accounts: [{ id: 'acc_cash', name: 'Cash' }],
    transactions: [
      { id: 101, accountId: 'acc_cash', type: 'expense', amount: 50000, date: '2024-03-01', category: 'Utang', note: 'Bayar sebagian utang: Budi' },
      { id: 102, accountId: 'acc_cash', type: 'expense', amount: 7000, date: '2024-03-02', category: 'Makan', note: 'bebas' },
    ],
  }, extra);
}

test('T2-01: transaksi yang ditunjuk debts[].kasTx tidak ikut diarsipkan', () => {
  const D = baseD({ debts: [{ id: 'd1', name: 'Budi', nilai: 100000, tanggal: '2026-01-01', kasTx: [101] }], piutang: [] });
  const ctx = makeArchive(D);
  const r = ctx.archivePrepareDataByYears(new Set([2024]));
  const ids = r.data.transactions.map((t) => t.id);
  assert.ok(!ids.includes(101), 'tx 101 ditunjuk kasTx utang -> harus ditahan');
  assert.ok(ids.includes(102), 'tx 102 tak bertaut -> tetap boleh diarsipkan');
  assert.ok(r.heldLinkedTransactions >= 1);
});

test('T2-01: sama utk piutang[].kasTx', () => {
  const D = baseD({ debts: [], piutang: [{ id: 'p1', name: 'Sari', nilai: 90000, tanggal: '2026-01-01', kasTx: [101] }] });
  const ctx = makeArchive(D);
  const ids = ctx.archivePrepareDataByYears(new Set([2024])).data.transactions.map((t) => t.id);
  assert.ok(!ids.includes(101));
});

test('T2-02: registry mendeteksi kasTx / linkedTxId / linkedPayoffTxId yatim', () => {
  const d = {
    transactions: [{ id: 1 }],
    debts: [{ id: 'd1', kasTx: [1, 999], linkedTxId: 888, linkedPayoffTxId: 777 }],
    piutang: [{ id: 'p1', kasTx: [1, 666], linkedTxId: 555 }],
  };
  const o = LinkRegistry.findOrphans(d);
  const by = (id) => o.filter((x) => x.entry.id === id).map((x) => x.value);
  assert.deepEqual(by('debt.kasTx'), ['999']);
  assert.deepEqual(by('piutang.kasTx'), ['666']);
  assert.deepEqual(by('debt.linkedTxId'), ['888']);
  assert.deepEqual(by('debt.linkedPayoffTxId'), ['777']);
  assert.deepEqual(by('piutang.linkedTxId'), ['555']);
});

test('T2-02: refsTo(transactions) kini menemukan penunjuk dari utang/piutang', () => {
  const d = { transactions: [{ id: 1 }], debts: [{ id: 'd1', kasTx: [1] }], piutang: [{ id: 'p1', linkedTxId: 1 }] };
  const ids = LinkRegistry.refsTo(d, 'transactions', 1).map((x) => x.entry.id).sort();
  assert.deepEqual(ids, ['debt.kasTx', 'piutang.linkedTxId']);
});
