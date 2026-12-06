'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeDanaCtx(D) {
  return loadSource(
    ['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/finance/akun.js', 'modules/asset/aset-owners.js', 'modules/asset/aset.js', 'modules/asset/aset-reports.js', 'modules/asset/aset-misc.js', 'modules/asset/investasi.js', 'modules/shop/cobek-order.js', 'modules/finance/dana-kelolaan.js'],
    { D, uid: () => 'test-id', escapeHtml: String, fmt: String, fmtFull: String, MONTHS: [] },
    ['DanaKelolaan', 'Investment', 'MultiOwnerEngine', 'Aset'],
  );
}

test('DanaKelolaan: aset titipan tertaut atau migrated tidak ikut dihitung sebagai kanal aset', () => {
  const D = {
    accounts: [], transactions: [], investmentTx: [], investmentWatchlist: [], cobek: [],
    investments: [
      { id: 'h1', fundSource: 'titipan', unit: 1, avgPrice: 1000000, owners: [{ ownerId: 'SELF', porsi: 50, isSelf: true }, { ownerId: 'o1', porsi: 50 }] },
      { id: 'h2', fundSource: 'titipan', unit: 1, avgPrice: 2000000, owners: [{ ownerId: 'SELF', porsi: 50, isSelf: true }, { ownerId: 'o1', porsi: 50 }] },
    ],
    assets: [
      { id: 'a-link', nilai: 1000000, investmentId: 'h1', owners: [{ ownerId: 'SELF', porsi: 50, isSelf: true }, { ownerId: 'o1', porsi: 50 }] },
      { id: 'a-migrated', nilai: 2000000, _migratedToInvestmentId: 'h2', owners: [{ ownerId: 'SELF', porsi: 50, isSelf: true }, { ownerId: 'o1', porsi: 50 }] },
      { id: 'a-normal', nilai: 400000, owners: [{ ownerId: 'SELF', porsi: 50, isSelf: true }, { ownerId: 'o1', porsi: 50 }] },
    ],
  };
  const { DanaKelolaan } = makeDanaCtx(D);
  assert.equal(DanaKelolaan.sumTitipanAset(), 200000);
  assert.equal(DanaKelolaan.listTitipan().filter(x => x.source === 'aset').map(x => x.refId).join(','), 'a-normal');
});

test('DanaKelolaan: porsi aset owner berstatus milik tidak dimasukkan sebagai dana titipan', () => {
  const D = {
    accounts: [], transactions: [], investments: [], investmentTx: [], investmentWatchlist: [], cobek: [],
    assets: [{
      id: 'a1', nilai: 1000000,
      owners: [
        { ownerId: 'SELF', porsi: 40, ownerName: 'SELF', isSelf: true },
        { ownerId: 'o-titipan', porsi: 30, ownerName: 'Titipan' },
        { ownerId: 'o-milik', porsi: 30, ownerName: 'Milik' },
      ],
      ownerSettlement: { 'o-milik': 'milik' },
    }],
  };
  const { DanaKelolaan } = makeDanaCtx(D);
  assert.equal(DanaKelolaan.sumTitipanAset(), 300000);
  assert.equal(DanaKelolaan.listTitipan().length, 1);
  assert.equal(DanaKelolaan.listTitipan()[0].owner, 'Titipan');
});

test('DanaKelolaan: pokok investasi titipan hanya menghitung porsi owner non-SELF berstatus titipan', () => {
  const D = {
    accounts: [], assets: [], transactions: [], investmentTx: [], investmentWatchlist: [], cobek: [],
    investments: [{
      id: 'h1', name: 'Holding Multi Owner', unit: 10, avgPrice: 100000, currentPrice: 120000,
      fundSource: 'titipan', owners: [
        { ownerId: 'SELF', porsi: 20, ownerName: 'SELF', isSelf: true },
        { ownerId: 'o1', porsi: 50, ownerName: 'Owner Titipan' },
        { ownerId: 'o2', porsi: 30, ownerName: 'Owner Milik' },
      ],
      ownerSettlement: { o2: 'milik' },
    }],
  };
  const { DanaKelolaan } = makeDanaCtx(D);
  assert.equal(DanaKelolaan.sumTitipanInvestasi(), 500000);
  const rows = DanaKelolaan.listTitipan().filter(x => x.source === 'investasi');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].owner, 'Owner Titipan');
  assert.equal(rows[0].nominal, 500000);
});

test('Aset._syncOwnerDebts: linked/migrated asset tidak membuat atau menghapus utang legacy', () => {
  const D = { debts: [{ id: 'legacy', linkedAssetId: 'a1', linkedOwnerId: 'o1', nilai: 250000, lunas: false }] };
  const { Aset } = makeDanaCtx({ ...D, assets: [], accounts: [], investments: [], investmentTx: [], investmentWatchlist: [], transactions: [], cobek: [] });
  for (const linked of [
    { id: 'a1', investmentId: 'h1', titipanDebtLinkId: 'legacy' },
    { id: 'a1', _migratedToInvestmentId: 'h1', titipanDebtLinkId: 'legacy' },
  ]) {
    assert.doesNotThrow(() => Aset._syncOwnerDebts(linked));
    assert.equal(D.debts[0].nilai, 250000);
    assert.equal(D.debts[0].linkedAssetId, 'a1');
    assert.equal(linked.titipanDebtLinkId, 'legacy');
  }
});
