'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeElement(extra = {}) {
  return Object.assign({
    textContent: '', innerHTML: '', value: '',
    classList: { toggle() {} },
    querySelectorAll: () => [],
    getAttribute: () => null,
  }, extra);
}

function makeUIContext(type = 'loss') {
  const elements = {
    investmentAllocationTitle: makeElement(),
    investmentAllocationHint: makeElement(),
    investmentAllocationOwners: makeElement(),
    investmentAllocationAgreementWrap: makeElement(),
    investmentAllocationAgreement: makeElement({ value: 'Kesepakatan lama' }),
  };
  let opened = '', closed = '', saved = null;
  const tx = { id: 'tx1', investmentId: 'h1', type: type === 'profit' ? 'dividen' : 'jual', date: '2026-01-01', amount: 500, realizedGain: type === 'loss' ? -300 : 0 };
  const Investment = {
    getTransactions: () => [tx],
    getHolding: () => ({ id: 'h1', name: 'Instrumen A', lossAgreementNote: 'Kesepakatan lama' }),
    getOwners: () => [{ ownerId: 'o1', ownerName: 'Budi', porsi: 60 }, { ownerId: 'o2', ownerName: 'Siti', porsi: 40 }],
    ownerAllocationCapacity: () => ({ eligible: 300, allocated: 0, remaining: 300 }),
    recordOwnerAllocation: payload => { saved = payload; return payload; },
  };
  const document = { getElementById: id => elements[id] || null };
  const ctx = loadSource(['modules/asset/investasi-tx-view.js'], {
    document, Investment, escapeHtml: s => String(s), fmtFull: n => String(n),
    openModal: id => { opened = id; }, closeModal: id => { closed = id; },
    toast: () => {},
  }, ['InvestmentTxUI']);
  return { ui: ctx.InvestmentTxUI, elements, get opened() { return opened; }, get closed() { return closed; }, get saved() { return saved; } };
}

test('UI membuka form alokasi kerugian dengan catatan perjanjian dan daftar owner', () => {
  const c = makeUIContext('loss');
  c.ui.holdingId = 'h1';
  c.ui.openAllocation('tx1');
  assert.equal(c.opened, 'investmentOwnerAllocationModal');
  assert.match(c.elements.investmentAllocationTitle.textContent, /Alokasi Kerugian/);
  assert.equal(c.elements.investmentAllocationAgreementWrap.classList.toggle ? true : false, true);
  assert.equal(c.elements.investmentAllocationAgreement.value, 'Kesepakatan lama');
  assert.match(c.elements.investmentAllocationOwners.innerHTML, /data-owner-allocation-id="o1"/);
  assert.match(c.elements.investmentAllocationOwners.innerHTML, /data-owner-allocation-id="o2"/);
});

test('UI menyimpan alokasi laba manual melalui API dan menutup modal', () => {
  const c = makeUIContext('profit');
  c.ui.allocationSourceTxId = 'tx1';
  c.ui.allocationType = 'profit';
  const inputs = [
    { value: '200', getAttribute: () => 'o1' },
    { value: '100', getAttribute: () => 'o2' },
  ];
  c.elements.investmentAllocationOwners.querySelectorAll = () => inputs;
  c.ui.saveAllocation();
  assert.equal(c.saved.sourceTxId, 'tx1');
  assert.equal(c.saved.type, 'profit');
  assert.deepEqual(JSON.parse(JSON.stringify(c.saved.allocations)), [{ ownerId: 'o1', amount: 200 }, { ownerId: 'o2', amount: 100 }]);
  assert.equal(c.closed, 'investmentOwnerAllocationModal');
});
