'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { selectOwnerWithAccount } = require('../e2e/dana-proyek-browser/backup-owner-selector');

test('R20c S2917: owner tanpa rekening tidak dipilih (mencegah undefined.id)', () => {
  const selected = selectOwnerWithAccount(
    [{ ownerId: 'o-stale', ownerName: 'Owner lama', akunTitipanTotal: 100 }, { ownerId: 'o-live', ownerName: 'Owner aktif', akunTitipanTotal: 250 }],
    [{ id: 'acc-live', owners: [{ ownerId: 'o-live' }] }],
  );
  assert.deepEqual(selected, { id: 'o-live', name: 'Owner aktif', accountId: 'acc-live' });
});

test('R20c S2917: owner SELF dan saldo hak nol tidak menjadi rekening sumber', () => {
  assert.equal(selectOwnerWithAccount(
    [{ ownerId: 'SELF', ownerName: 'Saya', akunTitipanTotal: 500 }, { ownerId: 'o-zero', akunTitipanTotal: 0 }],
    [{ id: 'acc-self', owners: [{ ownerId: 'SELF' }] }, { id: 'acc-zero', owners: [{ ownerId: 'o-zero' }] }],
  ), null);
});

test('R20c S2917: data owner/account kosong menghasilkan null, bukan exception', () => {
  assert.equal(selectOwnerWithAccount(null, null), null);
  assert.equal(selectOwnerWithAccount([{ ownerId: 'o1', akunTitipanTotal: 1 }], []), null);
});

test('R20c fixture: seleksi owner tetap memakai porsi akun aktif dan tidak menebak nama/ID', () => {
  const selected = selectOwnerWithAccount(
    [{ ownerId: 123, ownerName: '', akunTitipanTotal: 1 }],
    [{ id: 'acc1', owners: [{ ownerId: '123' }] }],
  );
  assert.deepEqual(selected, { id: '123', name: '123', accountId: 'acc1' });
});
