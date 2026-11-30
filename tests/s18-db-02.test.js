'use strict';
// S18-DB-02 (harness h15): snapshot Vehicle DB di IndexedDB tidak lagi mengalahkan seed baru selamanya.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const mkIdb = (store) => ({ store, async get(k) { return store[k]; }, async set(k, v) { store[k] = v; } });
const rec = (id, nm, extra = {}) => Object.assign({ id, displayName: id, torsi: { matchNames: [id], cats: [{ cat: 'X', items: [{ name: 'Busi', nm }] }] } }, extra);
const load = (store) => loadSource(['modules/engine/database-api.js'], { IDBStore: mkIdb(store), console }, ['DatabaseAPI']).DatabaseAPI;

test('S18-DB-02: seed baru (torsi 99) mengalahkan snapshot lama (16) untuk id yang sama', async () => {
  const store = { 'vehicledb:active': [rec('vario-125', 16)] };
  const api = load(store);
  api.vehicle.registerSource([rec('vario-125', 99)]);
  await api.vehicle.ensureLoaded();
  assert.strictEqual(api.vehicle.findTorsiByName('vario-125').cats[0].items[0].nm, 99);
  assert.strictEqual(store['vehicledb:active'][0].torsi.cats[0].items[0].nm, 99);
});

test('S18-DB-02: id baru di seed ditambahkan; id yang hanya ada di snapshot dipertahankan', async () => {
  const store = { 'vehicledb:active': [rec('lama', 1), rec('buatan-user', 5)] };
  const api = load(store);
  api.vehicle.registerSource([rec('lama', 2), rec('baru', 3)]);
  await api.vehicle.ensureLoaded();
  assert.deepStrictEqual(api.vehicle.getAll().map((r) => r.id).sort(), ['baru', 'buatan-user', 'lama']);
});

test('S18-DB-02: seed tidak berubah (hash sama) -> tidak menimpa snapshot lagi', async () => {
  const store = { 'vehicledb:active': [rec('a', 1)] };
  const seed = [rec('a', 2)];
  let api = load(store);
  api.vehicle.registerSource(seed);
  await api.vehicle.ensureLoaded();
  store['vehicledb:active'][0].torsi.cats[0].items[0].nm = 77; // perubahan lokal setelah merge
  api = load(store);
  api.vehicle.registerSource(seed);
  await api.vehicle.ensureLoaded();
  assert.strictEqual(api.vehicle.getAll()[0].torsi.cats[0].items[0].nm, 77);
});

test('S18-DB-02: kontrol — tanpa registerSource(), snapshot tetap menang (perilaku lama)', async () => {
  const store = { 'vehicledb:active': [rec('a', 16)] };
  const api = load(store);
  await api.vehicle.ensureLoaded();
  assert.strictEqual(api.vehicle.getAll()[0].torsi.cats[0].items[0].nm, 16);
});
