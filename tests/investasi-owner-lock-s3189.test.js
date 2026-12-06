'use strict';
// S3189 — kunci nominal pokok owner pada holding (h.ownerLock): pokok mas sihab tetap Rp1.700.000
// walau biaya holding berubah; laba hanya catatan per porsi; renov = sisa.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource.js');

function boot(cost, current) {
  let n = 0;
  const D = {
    debts: [], transactions: [], accounts: [], investmentTx: [],
    investments: [{ id: 1, name: 'Majoris', type: 'Reksa Dana', unit: 1, avgPrice: cost, currentPrice: current, fundSource: 'titipan',
      owners: [{ ownerId: 'R', porsi: 83.4, ownerName: 'renov', isSelf: false }, { ownerId: 'S', porsi: 16.6, ownerName: 'sihab', isSelf: false }],
      ownerLock: { S: 1700000 } }],
  };
  const ctx = loadSource(['modules/shared/multi-owner-engine.js', 'modules/shared/ownership-engine.js', 'modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/asset/investasi.js'],
    { D, save: () => true, uid: () => ++n }, ['Investment']);
  return { D, Inv: ctx.Investment };
}

test('pokok sihab tetap 1.700.000 saat biaya holding berubah', () => {
  for (const cost of [10235910, 9000000, 12000000]) {
    const { D, Inv } = boot(cost, cost * 1.03);
    const h = Inv.getHolding(1);
    const o = Inv.getOwners(h);
    const sihab = o.find((x) => x.ownerId === 'S'), renov = o.find((x) => x.ownerId === 'R');
    assert.ok(Math.abs(sihab.porsi + renov.porsi - 100) < 1e-6);
    assert.equal(Math.round(cost * sihab.porsi / 100), 1700000);
    Inv._syncTitipanDebt(h);
    assert.equal(D.debts.find((d) => d.linkedOwnerId === 'S').nilai, 1700000);
    assert.equal(D.debts.find((d) => d.linkedOwnerId === 'R').nilai, cost - 1700000);
    assert.equal(Math.round(Inv.getHolding(1).owners.find((x) => x.ownerId === 'S').porsi * cost / 100), 1700000); // porsi tersimpan ikut
  }
});

test('tanpa ownerLock perilaku lama (porsi persen tetap)', () => {
  const { Inv } = boot(10000000, 10300000);
  const h = Inv.getHolding(1); delete h.ownerLock;
  assert.equal(Inv.getOwners(h).find((x) => x.ownerId === 'S').porsi, 16.6);
});

test('kunci > biaya: tidak melewati 100% dan tidak crash', () => {
  const { Inv } = boot(1000000, 1000000);
  const o = Inv.getOwners(Inv.getHolding(1));
  assert.ok(o.every((x) => x.porsi >= 0 && x.porsi <= 100));
});

test('setOwnerLock menyimpan kunci, membuang owner SELF/tak dikenal, dan kosong = hapus', () => {
  const { D, Inv } = boot(10235910, 10550692);
  const h = Inv.getHolding(1); delete h.ownerLock;
  Inv.setOwnerLock(1, { S: 1700000, R: 0, X: 5 });
  assert.equal(JSON.stringify(h.ownerLock), JSON.stringify({ S: 1700000 }));
  assert.equal(D.debts.find((d) => d.linkedOwnerId === 'S').nilai, 1700000);
  Inv.setOwnerLock(1, {});
  assert.equal(h.ownerLock, undefined);
});

test('UI: modal punya checkbox kunci & saveOwners memanggil setOwnerLock', () => {
  const src = require('node:fs').readFileSync('modules/asset/investasi-view.js', 'utf8');
  assert.match(src, /onOwnerLockToggle/);
  assert.match(src, /Investment\.setOwnerLock\(h\.id, lock\)/);
  assert.match(src, /_ownerLockFieldHtml\(o, i\)/);
});
