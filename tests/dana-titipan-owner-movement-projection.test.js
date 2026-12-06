'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
function makeCtx(D) {
  return loadSource(['modules/shared/ownership-engine.js','modules/shared/multi-owner-engine.js','modules/asset/investasi.js','modules/finance/dana-titipan-aggregation-api.js','modules/finance/dana-titipan-commitment-return-api.js'], { D, uid: () => 'u1', save: () => true, escapeHtml: String, fmt: String, fmtFull: String }, ['Investment','OwnershipEngine','MultiOwnerEngine','DanaTitipanPortfolioAPI']);
}
test('realokasi menggeser basis pokok dari owner sumber ke SELF tanpa mengubah total pokok', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [], accounts: [], transactions: [], titipanCommitments: [{ id:'c1', ownerId:'renov', ownerName:'Renov', principalAmount:11000000 }], titipanOwnerMovements: [{ id:'m1', kind:'REALLOCATION', fromOwnerId:'renov', fromOwnerName:'Renov', toOwnerId:'SELF', toOwnerName:'SELF', amount:154280 }] };
  const p = makeCtx(D).DanaTitipanPortfolioAPI.build();
  const renov = p.owners.find((o) => o.ownerId === 'renov');
  const self = p.owners.find((o) => o.ownerId === 'SELF');
  assert.equal(renov.principalAmount, 10845720);
  assert.equal(self.principalAmount, 154280);
  assert.equal(p.totals.principalAmountTotal, 11000000);
});
test('ledger kosong tidak mengubah projection lama', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [], accounts: [], transactions: [], titipanCommitments: [{ id:'c1', ownerId:'renov', ownerName:'Renov', principalAmount:11000000 }], titipanOwnerMovements: [] };
  const p = makeCtx(D).DanaTitipanPortfolioAPI.build();
  assert.equal(p.owners.find((o) => o.ownerId === 'renov').principalAmount, 11000000);
  assert.equal(p.owners.some((o) => o.ownerId === 'SELF'), false);
});

test('reversal ledger append-only restores original owner principal projection', () => {
  const D = { investments: [], investmentTx: [], investmentWatchlist: [], debts: [], accounts: [], transactions: [], titipanCommitments: [{ id:'c1', ownerId:'renov', ownerName:'Renov', principalAmount:11000000 }], titipanOwnerMovements: [
    { id:'m1', kind:'REALLOCATION', fromOwnerId:'renov', fromOwnerName:'Renov', toOwnerId:'SELF', toOwnerName:'SELF', amount:154280 },
    { id:'m2', kind:'REALLOCATION_REVERSAL', reversalOfId:'m1', fromOwnerId:'renov', fromOwnerName:'Renov', toOwnerId:'SELF', toOwnerName:'SELF', amount:154280 }
  ] };
  const p = makeCtx(D).DanaTitipanPortfolioAPI.build();
  assert.equal(p.owners.find((o) => o.ownerId === 'renov').principalAmount, 11000000);
  assert.equal(p.owners.find((o) => o.ownerId === 'SELF').principalAmount, 0);
  assert.equal(p.totals.principalAmountTotal, 11000000);
});
