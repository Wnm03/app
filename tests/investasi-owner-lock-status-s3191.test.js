'use strict';
// S3191 — status kunci pokok (S3189) yang jujur: ownerLockStatus() + label UI (basis biaya) + peringatan saat kunci tidak berlaku.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource.js');

function boot(cost, lock) {
  let n = 0;
  const D = {
    debts: [], transactions: [], accounts: [], investmentTx: [],
    investments: [{ id: 1, name: 'Majoris', type: 'Reksa Dana', unit: 1, avgPrice: cost, currentPrice: cost, fundSource: 'titipan',
      owners: [{ ownerId: 'R', porsi: 83.4, ownerName: 'renov', isSelf: false }, { ownerId: 'S', porsi: 16.6, ownerName: 'sihab', isSelf: false }],
      ownerLock: lock }],
  };
  const ctx = loadSource(['modules/shared/multi-owner-engine.js', 'modules/shared/ownership-engine.js', 'modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/asset/investasi.js'],
    { D, save: () => true, uid: () => ++n }, ['Investment']);
  return { D, Inv: ctx.Investment };
}

test('ownerLockStatus: aktif bila biaya > total kunci dan ada owner bebas', () => {
  const { Inv } = boot(10000000, { S: 1700000 });
  const st = Inv.ownerLockStatus(Inv.getHolding(1));
  assert.equal(st.hasLock, true); assert.equal(st.active, true); assert.equal(st.reason, ''); assert.equal(st.lockedTotal, 1700000);
});

test('ownerLockStatus: biaya turun di bawah kunci -> tidak berlaku (melebihi-biaya), porsi tersimpan tidak berubah', () => {
  const { Inv } = boot(1000000, { S: 1700000 });
  const h = Inv.getHolding(1);
  const st = Inv.ownerLockStatus(h);
  assert.equal(st.active, false); assert.equal(st.reason, 'melebihi-biaya');
  assert.equal(Inv.getOwners(h).find((x) => x.ownerId === 'S').porsi, 16.6);
});

test('ownerLockStatus: semua owner terkunci -> tanpa-owner-bebas; tanpa kunci -> hasLock false', () => {
  const a = boot(10000000, { S: 1700000, R: 8300000 });
  assert.equal(a.Inv.ownerLockStatus(a.Inv.getHolding(1)).reason, 'tanpa-owner-bebas');
  const b = boot(10000000, undefined);
  const st = b.Inv.ownerLockStatus(b.Inv.getHolding(1));
  assert.equal(st.hasLock, false); assert.equal(st.active, false);
});

test('ownerLockStatus tidak menulis apa pun ke holding (pure)', () => {
  const { Inv } = boot(1000000, { S: 1700000 });
  const h = Inv.getHolding(1); const snap = JSON.stringify(h);
  Inv.ownerLockStatus(h); assert.equal(JSON.stringify(h), snap);
});

test('UI: label memakai basis biaya, memberi penjelasan basis nilai, dan peringatan merah saat kunci tak berlaku', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/asset/investasi-view.js'), 'utf8');
  assert.match(src, /Kunci pokok \(biaya\) tetap/);
  assert.match(src, /Basis biaya \(kolom Nominal di atas memakai basis nilai/);
  assert.match(src, /Kunci tersimpan TIDAK berlaku/);
  assert.match(src, /Kunci pokok tersimpan tapi belum berlaku/);
  assert.doesNotMatch(src, /Kunci pokok tetap Rp/);
});

test('UI Simpan: nominal kunci tersimpan dipertahankan bila porsi tidak diubah (bukan dihitung ulang dari biaya terkini)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/asset/investasi-view.js'), 'utf8');
  assert.match(src, /lockNominal0/);
  assert.match(src, /const keep = dr\.lockNominal0 > 0 && Math\.abs\(Number\(dr\.porsi\) - Number\(dr\.porsi0\)\) < 1e-6;/);
  assert.match(src, /lock\[o\.ownerId\] = keep \? dr\.lockNominal0 : Math\.round\(cost/);
  assert.equal((src.match(/porsi0: o\.porsi/g) || []).length, 2); // buka modal + rebuild draft setelah simpan
});

test('S3192 daftar holding: lencana kunci pokok memakai ownerLockStatus (aktif vs tidak berlaku)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/asset/investasi-list-view.js'), 'utf8');
  assert.match(src, /Investment\.ownerLockStatus\(h\)/);
  assert.match(src, /🔒 Pokok terkunci Rp/);
  assert.match(src, /Kunci pokok tidak berlaku \(buka Atur Porsi\)/);
});
