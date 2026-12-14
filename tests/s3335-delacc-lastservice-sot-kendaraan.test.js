'use strict';
// S3335: delAcc memindahkan accountId di salinan lastService (proyeksi servis SOT kendaraan), dan me-rollback bila gagal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function mk(D, saveResult) {
  return loadSource(['modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/finance/akun.js'], {
    D, FinanceTxSOT: { replaceSnapshot() {} }, escapeHtml: (s) => s, fmt: (n) => 'Rp' + n, save: () => saveResult !== false, toast() {},
    askConfirm: async () => true, showChoiceModal: async () => 0,
    renderAccGrid() {}, populateKeuFilters() {}, renderDashAccList() {}, renderLapAccList() {}, renderDashboard() {}, renderKeuangan() {}, refreshBillEverywhere() {}, renderCnTab() {},
  });
}
const mkD = () => ({
  accounts: [{ id: 'A', name: 'Lama' }, { id: 'B', name: 'Baru' }],
  transactions: [], bills: [], bbmLogs: [], cobek: [], targets: [], assets: [], investments: [], investmentTx: [], servisLogs: [],
  vehicles: [{ id: 'v1', sot: { maintenanceState: { items: [
    { lastService: { id: 1, accountId: 'A', checklist: [{ accountId: 'A' }, { accountId: 'B' }, { accountId: 'A' }] } },
    { lastService: { id: 2, accountId: 'B', checklist: [] } },
    { lastService: null },
  ] } } }, { id: 'v2' }, null],
});

test('S3335: accountId di lastService & checklist-nya dipindah ke akun tujuan', async () => {
  const D = mkD(); const ctx = mk(D);
  await ctx.delAcc(0);
  assert.equal(D.accounts.length, 1);
  const it = D.vehicles[0].sot.maintenanceState.items;
  assert.equal(it[0].lastService.accountId, 'B');
  assert.deepEqual(it[0].lastService.checklist.map((c) => c.accountId), ['B', 'B', 'B']);
  assert.equal(it[1].lastService.accountId, 'B');
  assert.equal(it[2].lastService, null);
});

test('S3335: kendaraan tanpa sot/maintenanceState dan entri null tidak membuat error', async () => {
  const D = mkD(); D.vehicles.push({ id: 'v3', sot: {} }, { id: 'v4', sot: { maintenanceState: {} } });
  await mk(D).delAcc(0);
  assert.equal(D.accounts.length, 1);
});

test('S3335: save gagal -> akun & proyeksi dikembalikan', async () => {
  const D = mkD(); const ctx = mk(D, false);
  const r = await ctx.delAcc(0);
  assert.equal(r, false);
  assert.equal(D.accounts.length, 2);
  const it = D.vehicles[0].sot.maintenanceState.items;
  assert.equal(it[0].lastService.accountId, 'A');
  assert.equal(JSON.stringify(it[0].lastService.checklist.map((c) => c.accountId)), JSON.stringify(['A', 'B', 'A']));
});
