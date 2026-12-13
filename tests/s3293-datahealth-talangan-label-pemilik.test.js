'use strict';
// tests/s3293-datahealth-talangan-label-pemilik.test.js
// Akumulasi di atas S3292 (backup nyata 13 Des 2026): peringatan palsu "Pemilik Sumber Potongan" pada talangan Dana Titipan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function run(overrides) {
  const D = Object.assign({
    accounts: [], vehicles: [], transactions: [], bills: [], assets: [], bbmLogs: [], piutang: [], partsStock: [], debts: [], budgets: [],
    categories: { income: [], expense: [] }, cobek: [], lifeBalanceSnapshots: [], products: [], servisLogs: [], wealthSnapshots: [], wishlist: [], workDays: [],
    investments: [], targets: [], eduFunds: [], renovProjects: [], sewaKios: [],
  }, overrides);
  const ctx = loadSource(['modules/shared/helper-teks.js', 'data-health-check.js'], { D, openModal: () => {}, sameId: (a, b) => String(a) === String(b) });
  return ctx.runDataHealthCheck().filter((i) => i.title.startsWith('Pemilik Sumber Potongan'));
}
const BRI = { id: 'acc_bri', name: 'BRI', ownership: 'SELF', owners: [{ ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri', isSelf: true }] };
const tx = (x) => Object.assign({ id: 't1', type: 'expense', amount: 212000, date: '2026-12-03', accountId: 'acc_bri', note: 'Bayar: RAB' }, x);

test('S3293: talangan titipan (deductionOwnerId = titipanLinkId, akun sendiri) -> TIDAK warn', () => {
  assert.equal(run({ accounts: [BRI], transactions: [tx({ deductionOwnerId: '1794734731912', titipanLinkId: '1794734731912', titipanTalangan: true })] }).length, 0);
});

test('S3293: bukan talangan -> tetap warn; talangan dengan pemilik potongan beda dari titipanLinkId -> tetap warn', () => {
  assert.equal(run({ accounts: [BRI], transactions: [tx({ deductionOwnerId: 'o-x' })] }).length, 1);
  assert.equal(run({ accounts: [BRI], transactions: [tx({ deductionOwnerId: 'o-x', titipanLinkId: 'o-y', titipanTalangan: true })] }).length, 1);
});
