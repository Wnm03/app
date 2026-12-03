'use strict';
// S2920 — (1) mesin km/L mengecualikan segmen berpenanda missed-fill, (2) tinjauan segmen ganjil pada data lama.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const ITEMS = ['pertalite', 'pertamax'].map((key) => ({ key }));
function load(D, extra) {
  return loadSource(['modules/finance/tx-bbm.js'], Object.assign({ D, uid: () => 'x', FuelPriceRef: { ITEMS }, save() { D._saved = (D._saved || 0) + 1; } }, extra || {}));
}
// km 1000..2320, 55 km/L konsisten, lalu satu segmen ganjil (km 2320 -> 3000 dengan 4,7 L = 144 km/L).
function logs(flag) {
  const out = [];
  let km = 1000;
  for (let i = 0; i < 7; i++) { out.push({ id: 'h' + i, vehicleId: 'v1', date: '2026-0' + (i + 1) + '-10', km, liter: 4, fullTank: true }); km += 220; }
  out.push({ id: 'odd', vehicleId: 'v1', date: '2026-08-10', km: 3000, liter: 4.7, fullTank: true, segmentFlag: flag });
  return out;
}

test('s2920 mesin: segmen berakhir di log missed-fill dikecualikan dari hitungan km/L', () => {
  const core = (l) => loadSource(['modules/vehicle/vehicle-core.js'], { D: { bbmLogs: l } }, ['getFuelFullTankSegments', 'getFuelConsumptionSummary']);
  const plain = core(logs(undefined));
  assert.equal(plain.getFuelFullTankSegments('v1').length, 7);
  const flagged = core(logs('missed-fill'));
  assert.equal(flagged.getFuelFullTankSegments('v1').length, 6);
  assert.equal(Math.round(flagged.getFuelConsumptionSummary('v1').kmPerLiter), 55);
  // confirmed-ok tetap dihitung
  assert.equal(core(logs('confirmed-ok')).getFuelFullTankSegments('v1').length, 7);
});

test('s2920 listFuelSuspectSegments: hanya segmen ganjil tanpa penanda', () => {
  const c = load({ bbmLogs: logs(undefined) });
  const r = c.listFuelSuspectSegments('v1');
  assert.equal(r.length, 1);
  assert.equal(r[0].endId, 'odd');
  assert.ok(r[0].deviation > 0);
  assert.equal(load({ bbmLogs: logs('confirmed-ok') }).listFuelSuspectSegments('v1').length, 0);
  assert.equal(load({ bbmLogs: logs('missed-fill') }).listFuelSuspectSegments('v1').length, 0);
  assert.equal(load({ bbmLogs: logs(undefined).slice(0, 4) }).listFuelSuspectSegments('v1').length, 0, 'sampel kurang');
});

test('s2920 reviewFuelSuspectSegments: 4 pilihan dialog', async () => {
  const run = async (idx) => { const D = { bbmLogs: logs(undefined) }; const c = load(D, { showChoiceModal: async () => idx }); const r = await c.reviewFuelSuspectSegments('v1'); return { r, flag: D.bbmLogs.find((b) => b.id === 'odd').segmentFlag, D }; };
  assert.deepEqual((await run(0)).flag, undefined);
  const ok = await run(1);
  assert.equal(ok.flag, 'confirmed-ok'); assert.equal(ok.r.confirmed, 1); assert.equal(ok.D._saved, 1);
  const ex = await run(2);
  assert.equal(ex.flag, 'missed-fill'); assert.equal(ex.r.excluded, 1);
  const ed = await run(3);
  assert.equal(ed.r.editId, 'odd'); assert.equal(ed.flag, undefined);
  assert.equal((await run(null)).flag, undefined);
});
