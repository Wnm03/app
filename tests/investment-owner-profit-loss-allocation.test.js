'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function setup() {
  const D = {
    investments: [{ id: 'h1', name: 'Instrumen A', unit: 10, avgPrice: 100, currentPrice: 110,
      owners: [
        { ownerId: 'SELF', ownerName: 'Aku', porsi: 50, isSelf: true },
        { ownerId: 'o1', ownerName: 'Budi', porsi: 30, isSelf: false },
        { ownerId: 'o2', ownerName: 'Siti', porsi: 20, isSelf: false },
      ] }],
    investmentTx: [
      { id: 'div1', investmentId: 'h1', type: 'dividen', date: '2026-01-01', amount: 1000 },
      { id: 'sell-profit', investmentId: 'h1', type: 'jual', date: '2026-02-01', realizedGain: 500 },
      { id: 'sell-loss', investmentId: 'h1', type: 'jual', date: '2026-03-01', realizedGain: -300 },
      { id: 'buy1', investmentId: 'h1', type: 'beli', date: '2026-04-01', realizedGain: 0 },
    ],
    debts: [], transactions: [],
  };
  let saves = 0;
  const ctx = loadSource(['modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js'], {
    D, uid: (() => { let i = 0; return () => 'new-' + (++i); })(),
    save: () => { saves++; return true; },
  }, ['Investment', 'MultiOwnerEngine']);
  return { D, Investment: ctx.Investment, get saves() { return saves; } };
}

test('kapasitas profit hanya berasal dari dividen dan capital gain jual terealisasi', () => {
  const { Investment } = setup();
  assert.equal(Investment.ownerAllocationCapacity('div1', 'profit').remaining, 1000);
  assert.equal(Investment.ownerAllocationCapacity('sell-profit', 'profit').remaining, 500);
  assert.equal(Investment.ownerAllocationCapacity('sell-loss', 'profit').remaining, 0);
  assert.equal(Investment.ownerAllocationCapacity('buy1', 'profit').remaining, 0);
});

test('kapasitas loss hanya berasal dari capital loss jual terealisasi', () => {
  const { Investment } = setup();
  assert.equal(Investment.ownerAllocationCapacity('sell-loss', 'loss').remaining, 300);
  assert.equal(Investment.ownerAllocationCapacity('sell-profit', 'loss').remaining, 0);
});

test('alokasi laba manual disimpan per owner tanpa membuat transaksi kas', () => {
  const { D, Investment } = setup();
  const record = Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [
    { ownerId: 'o1', amount: 250 }, { ownerId: 'o2', amount: 150 },
  ] });
  assert.equal(record.totalAmount, 400);
  assert.equal(record.allocations[0].ownerName, 'Budi');
  assert.equal(record.allocations[1].porsiSnapshot, 20);
  assert.equal(D.transactions.length, 0, 'ledger alokasi bukan pembayaran kas');
  assert.equal(Investment.ownerAllocationCapacity('div1', 'profit').remaining, 600);
});

test('alokasi profit bertahap tidak boleh melebihi sumber profit terealisasi', () => {
  const { Investment } = setup();
  Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [{ ownerId: 'o1', amount: 700 }] });
  assert.throws(() => Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [{ ownerId: 'o2', amount: 301 }] }), /melebihi/);
});

test('profit tidak boleh dialokasikan dari unrealized gain atau pokok beli', () => {
  const { Investment } = setup();
  assert.throws(() => Investment.recordOwnerAllocation({ sourceTxId: 'buy1', type: 'profit', allocations: [{ ownerId: 'o1', amount: 1 }] }), /Tidak ada laba/);
});

test('alokasi loss wajib menyertakan catatan perjanjian instrumen', () => {
  const { Investment } = setup();
  assert.throws(() => Investment.recordOwnerAllocation({ sourceTxId: 'sell-loss', type: 'loss', allocations: [{ ownerId: 'o1', amount: 100 }] }), /perjanjian/);
});

test('alokasi loss mengikuti nominal manual dan menyimpan snapshot catatan perjanjian', () => {
  const { D, Investment } = setup();
  const record = Investment.recordOwnerAllocation({ sourceTxId: 'sell-loss', type: 'loss', agreementNote: 'Kerugian dibebankan sesuai kesepakatan tertulis 60:40', allocations: [
    { ownerId: 'o1', amount: 180 }, { ownerId: 'o2', amount: 120 },
  ] });
  assert.equal(record.totalAmount, 300);
  assert.equal(record.agreementNote, 'Kerugian dibebankan sesuai kesepakatan tertulis 60:40');
  assert.equal(D.investments[0].lossAgreementNote, record.agreementNote);
});

test('owner alokasi harus benar-benar terdaftar pada holding dan tidak boleh duplikat', () => {
  const { Investment } = setup();
  assert.throws(() => Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [{ ownerId: 'unknown', amount: 1 }] }), /tidak terdaftar/);
  assert.throws(() => Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [{ ownerId: 'o1', amount: 1 }, { ownerId: 'o1', amount: 2 }] }), /duplikat/);
});

test('transaksi sumber dan holding tidak boleh dihapus setelah memiliki catatan alokasi', () => {
  const { Investment } = setup();
  Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [{ ownerId: 'o1', amount: 100 }] });
  assert.throws(() => Investment.deleteTransaction('div1'), /riwayat alokasi/);
  assert.throws(() => Investment.deleteHolding('h1'), /riwayat alokasi/);
});

test('alokasi historis tetap tersimpan sebagai snapshot walau owner holding berubah', () => {
  const { D, Investment } = setup();
  const record = Investment.recordOwnerAllocation({ sourceTxId: 'div1', type: 'profit', allocations: [{ ownerId: 'o1', amount: 100 }] });
  D.investments[0].owners = [{ ownerId: 'SELF', ownerName: 'Aku', porsi: 100, isSelf: true }];
  assert.equal(Investment.getOwnerAllocations({ sourceTxId: 'div1' })[0].allocations[0].ownerName, 'Budi');
  assert.equal(record.allocations[0].porsiSnapshot, 30);
});

test('perubahan transaksi yang menurunkan laba sumber ditolak bila membuat alokasi lama berlebih', () => {
  const D = {
    investments: [{ id: 'h1', name: 'Instrumen A', unit: 5, avgPrice: 100, currentPrice: 150,
      owners: [{ ownerId: 'o1', ownerName: 'Budi', porsi: 100, isSelf: false }] }],
    investmentTx: [
      { id: 'buy0', investmentId: 'h1', type: 'beli', date: '2026-01-01', qty: 10, price: 100, fee: 0, createdAt: 1 },
      { id: 'sell1', investmentId: 'h1', type: 'jual', date: '2026-02-01', qty: 5, price: 150, fee: 0, realizedGain: 250, createdAt: 2 },
    ],
    debts: [], transactions: [],
  };
  const ctx = loadSource(['modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js'], {
    D, uid: () => 'new-id', save: () => true,
  }, ['Investment']);
  ctx.Investment.recordOwnerAllocation({ sourceTxId: 'sell1', type: 'profit', allocations: [{ ownerId: 'o1', amount: 250 }] });
  assert.throws(() => ctx.Investment.addTransaction({ investmentId: 'h1', type: 'beli', date: '2026-01-15', qty: 5, price: 200 }), /alokasi laba\/rugi historis/);
  assert.equal(D.investmentTx.length, 2, 'transaksi baru di-rollback');
  assert.equal(D.investmentTx.find(t => t.id === 'sell1').realizedGain, 250, 'realizedGain sumber dipulihkan');
});
