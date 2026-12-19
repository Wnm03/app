'use strict';
// S3438 — Atomisitas handler aksi chat: bila save() mengembalikan false atau melempar, state HARUS kembali
// seperti semula dan handler HARUS melempar (bukan melapor "tersimpan"). Memakai harness yang sama dengan S2854.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function mk(saveImpl) {
  const txs = [];
  const D = { accounts: [{ id: 'acc_cash', name: 'Cash' }], piutang: [], debts: [], bills: [], transactions: txs,
    renovProjects: [], targets: [], wishlist: [], catatan: { anak: [] }, ownerRegistry: [] };
  let n = 0;
  const writer = { ensure() {}, add(k, r) { D[k].push(r); }, updateById() {}, removeByPredicate() {}, replace(k, r) { D[k] = r; } };
  const ctx = loadSource(['modules/ai/chat-action.js', 'chat-action-handlers.js'], {
    D, uid: () => 'u' + (++n), todayStr: () => '2026-12-19', sameId: (a, b) => String(a) === String(b),
    fmtFull: (v) => 'Rp' + Math.round(v), escapeHtml: (s) => String(s), save: saveImpl, refreshCurrentPage: () => {},
    BillDebtPiutangCanonicalWriter: writer,
    FinanceTxSOT: { findById: (id) => txs.find((t) => String(t.id) === String(id)) || null, create: (t) => { txs.push(t); return t; },
      replaceSnapshot: (a) => { txs.length = 0; a.forEach((t) => txs.push(t)); } },
    AIBus: {},
  }, ['CHAT_ACTION_HANDLERS']);
  return { H: ctx.CHAT_ACTION_HANDLERS, D };
}
const CASES = {
  add_transaksi: { type: 'expense', amount: 5000, category: 'Makan' },
  add_tagihan: { name: 'Listrik', amount: 100000, nextDue: '2026-12-25' },
  add_piutang: { name: 'Budi', amount: 50000 },
  add_utang: { name: 'Koperasi', amount: 200000 },
  add_target: { name: 'Liburan', amount: 1000000 },
  add_wishlist: { name: 'Sepatu', price: 300000 },
  add_catatan_anak: { text: 'Hari ini belajar sepeda' },
};
const snap = (D) => JSON.stringify(D);
for (const [type, data] of Object.entries(CASES)) {
  for (const mode of ['false', 'throw']) {
    test(`S3438: ${type} — save() ${mode} → state kembali & handler melempar`, () => {
      const { H, D } = mk(mode === 'false' ? () => false : () => { throw new Error('quota'); });
      const before = snap(D);
      assert.throws(() => H[type](data));
      assert.equal(snap(D), before);
    });
  }
  test(`S3438: ${type} — save() true tetap berhasil`, () => {
    const { H, D } = mk(() => true);
    const before = snap(D);
    assert.equal(typeof H[type](data), 'string');
    assert.notEqual(snap(D), before);
  });
}
