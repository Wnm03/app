'use strict';
// S3185 — tombol "Pindah porsi": pengeluaran renovasi yang ditalangi SELF dipindah porsinya senilai nominal pengeluaran.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');

global.D = {
  titipanCommitments: [{ ownerId: 'renov', ownerName: 'Renov', principalAmount: 11000000 }, { ownerId: 'SELF', ownerName: 'SELF', principalAmount: 0 }],
  titipanOwnerMovements: [],
  accounts: [
    { id: 'cash', owners: [{ ownerId: 'SELF', isSelf: true, porsi: 100 }] },
    { id: 'shared', owners: [{ ownerId: 'SELF', isSelf: true, porsi: 50 }, { ownerId: 'renov', isSelf: false, porsi: 50 }] },
  ],
  transactions: [],
};
global.DanaTitipanPortfolioAPI = {
  listExistingOwners: () => [{ ownerId: 'renov', ownerName: 'Renov' }, { ownerId: 'SELF', ownerName: 'SELF' }],
  getCommitments: () => D.titipanCommitments,
};
global.uid = (() => { let n = 0; return () => `p${++n}`; })();
global.save = () => true;
global.escapeHtml = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
global.fmtFull = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
const api = require('../modules/finance/dana-titipan-owner-movement-api.js');
global.DanaTitipanOwnerMovementAPI = api;
const ui = require('../modules/finance/dana-titipan-owner-movement-ui.js');

function reset() {
  D.titipanOwnerMovements = [];
  D.transactions = [
    { id: 'tx-closet', type: 'expense', amount: 154280, accountId: 'cash', date: '2026-12-04', note: 'Bayar: closet' },
    { id: 'tx-shared', type: 'expense', amount: 1000, accountId: 'shared', date: '2026-12-04' },
    { id: 'tx-piutang', type: 'expense', amount: 5000, accountId: 'cash', date: '2026-12-04', titipanTalangan: true, titipanLinkId: 'renov' },
    { id: 'tx-invest', type: 'expense', amount: 6000, accountId: 'cash', date: '2026-12-04', renovModalContribution: true },
    { id: 'tx-income', type: 'income', amount: 7000, accountId: 'cash', date: '2026-12-04' },
  ];
}

test('state eligible: pengeluaran SELF biasa bisa dipindah senilai nominal pengeluaran', () => {
  reset();
  const st = api.getExpensePortionState('tx-closet');
  assert.equal(st.state, 'eligible');
  assert.equal(st.amount, 154280);
});

test('state none: akun bersama, sudah talangan/investasi proyek, bukan expense, tidak ada', () => {
  reset();
  assert.equal(api.getExpensePortionState('tx-shared').code, 'SOURCE_EXPENSE_NOT_SELF_PAID');
  assert.equal(api.getExpensePortionState('tx-piutang').code, 'SOURCE_EXPENSE_ALREADY_TRACKED');
  assert.equal(api.getExpensePortionState('tx-invest').code, 'SOURCE_EXPENSE_ALREADY_TRACKED');
  assert.equal(api.getExpensePortionState('tx-income').state, 'none');
  assert.equal(api.getExpensePortionState('nope').state, 'none');
});

test('recordReallocation menolak pengeluaran yang sudah jadi piutang talangan atau investasi proyek (anti hitung ganda)', () => {
  reset();
  for (const id of ['tx-piutang', 'tx-invest']) {
    const r = api.recordReallocation({ sourceTxId: id, fromOwnerId: 'renov', toOwnerId: 'SELF', amount: 1000, date: '2026-12-04' });
    assert.equal(r.ok, false);
    assert.equal(r.code, 'SOURCE_EXPENSE_ALREADY_TRACKED');
  }
  assert.equal(D.titipanOwnerMovements.length, 0);
});

test('pindah porsi senilai pengeluaran: kas, transaksi dan utang tidak berubah; lalu state moved dan bisa dibatalkan', () => {
  reset();
  const before = JSON.stringify(D.transactions) + JSON.stringify(D.accounts);
  const st = api.getExpensePortionState('tx-closet');
  const r = api.recordReallocation({ sourceTxId: 'tx-closet', fromOwnerId: 'renov', toOwnerId: 'SELF', amount: st.amount, date: '2026-12-04', note: 'Pindah porsi' });
  assert.equal(r.ok, true, JSON.stringify(r));
  assert.equal(JSON.stringify(D.transactions) + JSON.stringify(D.accounts), before);
  assert.equal(api.getOwnerBalances().renov, 11000000 - 154280);
  assert.equal(api.getOwnerBalances().SELF, 154280);
  const moved = api.getExpensePortionState('tx-closet');
  assert.equal(moved.state, 'moved');
  assert.equal(moved.amount, 154280);
  const again = api.recordReallocation({ sourceTxId: 'tx-closet', fromOwnerId: 'renov', toOwnerId: 'SELF', amount: 1000, date: '2026-12-04' });
  assert.equal(again.code, 'SOURCE_EXPENSE_ALREADY_REALLOCATED');
  const rev = api.reverseReallocation({ movementId: moved.movementId, date: '2026-12-05', note: 'batal' });
  assert.equal(rev.ok, true);
  assert.equal(api.getExpensePortionState('tx-closet').state, 'eligible');
  assert.equal(api.getOwnerBalances().renov, 11000000);
});

test('portionButtonHtml: tombol pindah porsi bernominal, tombol batal, dan kosong bila tidak berlaku', () => {
  reset();
  const html = ui.portionButtonHtml('tx-closet');
  assert.match(html, /DanaTitipanOwnerMovementUI\.openForExpense/);
  assert.match(html, /Pindah porsi dana investasi senilai Rp\s?154\.280/);
  assert.equal(ui.portionButtonHtml('tx-piutang'), '');
  assert.equal(ui.portionButtonHtml('tx-shared'), '');
  api.recordReallocation({ sourceTxId: 'tx-closet', fromOwnerId: 'renov', toOwnerId: 'SELF', amount: 154280, date: '2026-12-04' });
  const moved = ui.portionButtonHtml('tx-closet');
  assert.match(moved, /reverseForExpense/);
  assert.doesNotMatch(moved, /openForExpense/);
});

test('detail pembayaran renovasi memasang tombol pindah porsi untuk talangan dan pembayaran biasa', () => {
  const reno = fs.readFileSync(path.join(root, 'modules/home/renovasi.js'), 'utf8');
  assert.match(reno, /RenovModalUI\.movePortionToInvestment/);
  assert.match(reno, /DanaTitipanOwnerMovementUI\.portionButtonHtml/);
  const modalUi = fs.readFileSync(path.join(root, 'modules/finance/renov-modal-ui.js'), 'utf8');
  assert.match(modalUi, /async movePortionToInvestment/);
  assert.match(modalUi, /precheckConvertTalanganToInvestment/);
});

function makeFakeDom() {
  const reg = {};
  const mk = (id) => {
    const el = { id, value: '', options: [], style: {}, textContent: '', listeners: {}, attrs: {}, classList: { add() {}, remove() {} },
      setAttribute(k, v) { this.attrs[k] = v; }, addEventListener(t, f) { this.listeners[t] = f; },
      querySelector(sel) { return reg[sel.slice(1)] || null; }, appendChild() {} };
    let html = '';
    Object.defineProperty(el, 'innerHTML', { get() { return html; }, set(v) {
      html = v;
      if (id === 'titipanPortionOwner') { el.options = [...v.matchAll(/<option value="([^"]*)">([^<]*)<\/option>/g)].map((m) => ({ value: m[1], textContent: m[2] })); return; }
      for (const m of v.matchAll(/id="(titipanPortion[A-Za-z]+)"/g)) if (!reg[m[1]]) reg[m[1]] = mk(m[1]);
    } });
    return el;
  };
  return {
    getElementById: (id) => reg[id] || null,
    createElement: () => { const el = mk('__root'); return el; },
    body: { appendChild(el) { reg[el.id] = el; } },
  };
}
test('lembar Pindah Porsi: dropdown pemilik dari Dana Titipan, nominal terisi, simpan memindahkan porsi', () => {
  const fake = makeFakeDom();
  global.document = fake;
  const origCreate = fake.createElement;
  fake.createElement = () => { const el = origCreate(); Object.defineProperty(el, 'id', { writable: true, value: '' }); return el; };
  global.openModal = () => {}; global.closeModal = () => {}; global.toast = () => {};
  global.DanaTitipanPortfolioAPI.listExistingOwners = () => [
    { ownerId: 'renov', ownerName: 'Renov' }, { ownerId: 'bu-ani', ownerName: 'Bu Ani' }, { ownerId: 'SELF', ownerName: 'SELF' }];
  D.titipanCommitments = [{ ownerId: 'renov', ownerName: 'Renov', principalAmount: 11000000 }, { ownerId: 'bu-ani', ownerName: 'Bu Ani', principalAmount: 100 }];
  reset();
  assert.equal(ui.openForExpense('tx-closet'), true);
  const g = (id) => fake.getElementById(id);
  const names = g('titipanPortionOwner').options.map((o) => o.textContent);
  assert.ok(names.some((n) => n.startsWith('Renov')) && names.some((n) => n.startsWith('Bu Ani')));
  assert.equal(g('titipanPortionOwner').value, 'renov');
  assert.equal(g('titipanPortionAmount').value, '154280');
  assert.equal(g('titipanPortionDate').value, '2026-12-04');
  g('titipanPortionOwner').value = 'bu-ani';
  assert.equal(ui._portionSave(), false);
  assert.match(g('titipanPortionError').textContent, /Tidak tersimpan/);
  g('titipanPortionOwner').value = 'renov';
  assert.equal(ui._portionSave(), true);
  assert.equal(api.getExpensePortionState('tx-closet').state, 'moved');
  assert.equal(api.getOwnerBalances().renov, 11000000 - 154280);
});

test('daftar Dana Titipan: hanya pembayaran renovasi yang eligible dan belum dipindah', () => {
  reset();
  D.transactions.push({ id: 'tx-renov', type: 'expense', amount: 90000, accountId: 'cash', date: '2026-12-05', note: 'Cat', renovProjectLinkId: 'p1' });
  D.transactions.push({ id: 'tx-renov-piutang', type: 'expense', amount: 1000, accountId: 'cash', date: '2026-12-05', renovProjectLinkId: 'p1', titipanTalangan: true, titipanLinkId: 'renov' });
  const html = ui.pendingListHtml();
  assert.match(html, /1 pembayaran renovasi belum dipindah porsinya/);
  assert.match(html, /openForExpense/);
  assert.ok(!html.includes('tx-closet'));
  assert.ok(!html.includes('tx-renov-piutang'));
  api.recordReallocation({ sourceTxId: 'tx-renov', fromOwnerId: 'renov', toOwnerId: 'SELF', amount: 90000, date: '2026-12-05' });
  assert.equal(ui.pendingListHtml(), '');
});

test('modal Edit Transaksi: tombol pindah porsi hanya pembuka lembar terpisah, tanpa jalur simpan/investasi baru', () => {
  const tx = fs.readFileSync(path.join(root, 'modules/finance/transaksi.js'), 'utf8');
  assert.match(tx, /function _txPortionSync/);
  assert.match(tx, /_txPortionSync\(t\);/);
  assert.match(tx, /_txPortionSync\(null\);/);
  const fn = tx.slice(tx.indexOf('function _txPortionSync'), tx.indexOf('function openTxModal'));
  assert.ok(!/saveTx|FinanceTxSOT|D\.transactions|renovModal/.test(fn));
  reset();
  const html = ui.portionButtonHtml('tx-closet', 'tx');
  assert.match(html, /openForExpenseFromTx/);
  assert.match(ui.portionButtonHtml('tx-closet'), /openForExpense"/);
  assert.equal(ui.portionButtonHtml('tx-income', 'tx'), '');
});
