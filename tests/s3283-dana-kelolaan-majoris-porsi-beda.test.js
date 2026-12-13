'use strict';
// S3283: porsi aset legacy (83,86/15,67/0,46) beda dari holding (83,39/16,61) tapi tiap owner titipan sudah
// punya baris utang aktif di kanal holding -> holding kanonis, porsi aset TIDAK dihitung ulang di titipanAset.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeCtx(D) {
  return loadSource(
    ['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js',
      'modules/finance/akun.js', 'modules/finance/dana-kelolaan.js'],
    { D },
    ['OwnershipEngine', 'MultiOwnerEngine', 'Investment', 'recalcAccBalance', 'linkedAssetAccountIds', 'DanaKelolaan']);
}
const REN = '1786280552108', SIH = '1786237630950';
function base(debts) {
  return {
    accounts: [], cobek: [], piutang: [], transactions: [], debts,
    assets: [{ id: 1, name: 'Majoris', jenis: 'Reksadana', nilai: 10845758, investmentId: 77, _migratedToInvestmentId: 77, ownership: 'SELF',
      owners: [{ ownerId: REN, porsi: 83.86465934, ownerName: 'renov', isSelf: false }, { ownerId: SIH, porsi: 15.67433092, ownerName: 'mas sihab', isSelf: false },
        { ownerId: 'SELF', porsi: 0.46100973, ownerName: 'Milik Sendiri', isSelf: true }] }],
    investments: [{ id: 77, name: 'Majoris', type: 'Reksa Dana', unit: 1, avgPrice: 10235910, currentPrice: 10550692, fundSource: 'titipan',
      owners: [{ ownerId: REN, porsi: 83.3918039529, ownerName: 'renov', isSelf: false }, { ownerId: SIH, porsi: 16.6081960471, ownerName: 'mas sihab', isSelf: false }] }]
  };
}
const debtRows = [
  { id: 11, name: 'renov', nilai: 8535910, linkedInvestmentId: 77, linkedOwnerId: REN, lunas: false },
  { id: 12, name: 'mas sihab', nilai: 1700000, linkedInvestmentId: 77, linkedOwnerId: SIH, lunas: false }
];

test('porsi beda + semua owner punya utang di kanal holding -> aset tidak dihitung dobel', () => {
  const { DanaKelolaan: K } = makeCtx(base(debtRows));
  assert.equal(K.sumTitipanAset(), 0);
  assert.equal(K.sumTitipanInvestasi(), 10235910);
  assert.equal(K.summary().titipanAset, 0);
});

test('fail-closed: satu owner tanpa utang holding -> porsi aset dipertahankan', () => {
  const { DanaKelolaan: K } = makeCtx(base([debtRows[0]]));
  assert.ok(K.sumTitipanAset() > 0);
});

test('utang holding sudah lunas -> tidak dianggap kanal kanonis', () => {
  const { DanaKelolaan: K } = makeCtx(base([debtRows[0], Object.assign({}, debtRows[1], { lunas: true })]));
  assert.ok(K.sumTitipanAset() > 0);
});
