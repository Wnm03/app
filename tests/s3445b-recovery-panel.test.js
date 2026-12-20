'use strict';
// S3445b: panel pemulihan data — jalan keluar dari mode pemulihan (sebelumnya pengguna terkunci tanpa jalan keluar).
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
function makeStore(init) { const m = Object.assign({}, init || {}); return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m }; }
function ctxWith(opts) {
  opts = opts || {};
  const ls = makeStore(opts.ls); const idb = Object.assign({}, opts.idb || {});
  const ctx = {
    console, JSON, Date, setTimeout, localStorage: ls, SCHEMA_VERSION: 11, APP_BUILD_VERSION: 'bNEW',
    IDBStore: { get: async (k) => (k in idb ? idb[k] : null), set: async (k, v) => { if (opts.idbFail) return false; idb[k] = v; return true; } },
  };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(read('modules/shared/recovery-panel.js') + '\n;this.P=KWRecoveryPanel;', ctx);
  ctx._idb = idb; return ctx;
}
const blank = { schemaVersion: 11, transactions: [], accounts: [], vehicles: [] };
const full = (tx) => ({ schemaVersion: 11, transactions: Array.from({ length: tx }, (_, i) => ({ id: i })), accounts: [{ id: 'a' }], vehicles: [{ id: 'v' }], servisLogs: [{ id: 1 }, { id: 2 }] });

test('parseCandidate: objek langsung, checkpoint {raw}, bungkus {data}; sampah ditolak', () => {
  const P = ctxWith().P;
  assert.strictEqual(P.parseCandidate(JSON.stringify(full(3))).transactions.length, 3);
  assert.strictEqual(P.parseCandidate(JSON.stringify({ createdAt: 'x', raw: JSON.stringify(full(4)) })).transactions.length, 4);
  assert.strictEqual(P.parseCandidate(JSON.stringify({ data: full(5) })).transactions.length, 5);
  assert.strictEqual(P.parseCandidate('{rusak'), null);
  assert.strictEqual(P.parseCandidate('{"foo":1}'), null);
});
test('validate: kosong, bukan backup, schema lebih baru ditolak; berisi diterima', () => {
  const P = ctxWith().P;
  assert.strictEqual(P.validate(full(2)).ok, true);
  assert.strictEqual(P.validate({ transactions: [], accounts: [], vehicles: [] }).ok, false);
  assert.strictEqual(P.validate({ transactions: [], accounts: [{ id: 'default' }], vehicles: [{ id: 'veh_1' }] }).ok, false, 'akun/kendaraan bawaan saja = kosong');
  assert.strictEqual(P.validate({ foo: 1 }).ok, false);
  assert.match(P.validate(Object.assign(full(2), { schemaVersion: 99 })).msg, /lebih baru/);
});
test('scan: mengumpulkan semua sumber, urut paling kaya dulu, meta tanggal salinan lokal terbaca', async () => {
  const c = ctxWith({
    ls: { kw_v4: JSON.stringify(blank), kw_v4_pre_migration_backup: JSON.stringify({ raw: JSON.stringify(full(7)) }) },
    idb: { kw_v4_mirror: JSON.stringify(blank), kw_v4_autosnap_1: JSON.stringify(full(9)), kw_v4_autosnap_meta: JSON.stringify([{ slot: 1, t: 1765000000000, tx: 9 }]) },
  });
  const r = await c.P.scan();
  assert.deepStrictEqual(Array.from(r.map((x) => x.id)).slice(0, 2), ['snap-1', 'ls-premig']);
  assert.strictEqual(r[0].counts.transactions, 9); assert.strictEqual(r[0].when, 1765000000000);
  assert.ok(r.some((x) => x.id === 'ls-main' && !c.P.hasData(x.data)));
});
test('restoreCandidate: tulis storage utama + mirror, amankan isi lama, reset high-water & meta build', async () => {
  const c = ctxWith({ ls: { kw_v4: JSON.stringify(full(0)), kw_v4_persist_meta: '{"localTs":9,"idbTs":1}', kw_v4_runtime_meta: JSON.stringify({ build: 'bOLD' }), kw_v4_continuity_highwater_v1: '{"transactions":999,"archiveHistory":5}' }, idb: { kw_v4_autosnap_0: JSON.stringify(full(6)), kw_v4_autosnap_meta: JSON.stringify([{ slot: 0, t: 1 }]) } });
  await c.P.scan();
  const r = await c.P.restoreCandidate('snap-0');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(JSON.parse(c.localStorage.getItem('kw_v4')).transactions.length, 6);
  assert.strictEqual(JSON.parse(c._idb.kw_v4_mirror).transactions.length, 6);
  assert.ok(Object.keys(c._idb).some((k) => k.startsWith('kw_recovery_prev_')), 'isi lama diamankan');
  assert.strictEqual(c.localStorage.getItem('kw_v4_persist_meta'), null);
  const hw = JSON.parse(c.localStorage.getItem('kw_v4_continuity_highwater_v1'));
  assert.strictEqual(hw.transactions, 6); assert.strictEqual(hw.archiveHistory, 0, 'high-water lama (999/5) tidak boleh tersisa');
  assert.strictEqual(JSON.parse(c.localStorage.getItem('kw_v4_runtime_meta')).build, 'bNEW');
});
test('restoreFromText: file backup valid dipulihkan; file salah/kosong ditolak dan storage TIDAK berubah', async () => {
  const c = ctxWith({ ls: { kw_v4: 'ASLI' } });
  assert.strictEqual((await c.P.restoreFromText(JSON.stringify(full(3)))).ok, true);
  const c2 = ctxWith({ ls: { kw_v4: 'ASLI' } });
  assert.strictEqual((await c2.P.restoreFromText('{rusak')).ok, false);
  assert.strictEqual((await c2.P.restoreFromText(JSON.stringify({ transactions: [], accounts: [] }))).ok, false);
  assert.strictEqual(c2.localStorage.getItem('kw_v4'), 'ASLI');
});
test('gagal tulis di kedua storage -> galat jelas, tidak mengaku berhasil', async () => {
  const c = ctxWith({ idbFail: true });
  c.localStorage.setItem = () => { throw new Error('quota'); };
  const r = await c.P.restoreFromText(JSON.stringify(full(3)));
  assert.strictEqual(r.ok, false); assert.match(r.msg, /Gagal menulis/);
});
test('wiring: build.js (sebelum features-helpers), hook di _setPersistenceRecoveryRequired, panel tidak memakai handler inline', () => {
  const b = read('scripts/build.js');
  assert.ok(b.indexOf('modules/shared/recovery-panel.js') > 0 && b.indexOf('modules/shared/recovery-panel.js') < b.indexOf('modules/shared/features-helpers-global-security.js'));
  const g = read('modules/shared/features-helpers-global-security.js');
  const i = g.indexOf('function _setPersistenceRecoveryRequired'); const j = g.indexOf('// S1765', i);
  assert.ok(/KWRecoveryPanel\.show\(message\)/.test(g.slice(i, j)));
  assert.ok(!/\son(click|change)=/.test(read('modules/shared/recovery-panel.js')), 'CSP: tanpa inline handler');
});
