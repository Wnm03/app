'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = rd('modules/shared/local-snapshots.js');

function makeCtx(txCount, over) {
  const kv = {}; const toasts = []; const applied = [];
  const ctx = {
    console: { error() {}, log() {} }, setTimeout: () => 0, Date, JSON, Math, String, Number, Array, Set, Blob: function () {},
    IDBStore: { get: async (k) => (k in kv ? kv[k] : null), set: async (k, v) => { kv[k] = v; return true; } },
    D: { transactions: Array.from({ length: txCount }, (_, i) => ({ id: i })), accounts: [{ id: 1 }] },
    buildBackupPayload: async () => ({ transactions: ctx.D.transactions, _integrity: 'x' }),
    toast: (m) => toasts.push(m), askConfirm: async () => true,
    applyRestoredData: async (imp) => { applied.push(imp); return true; },
    _downloadBackupBlob: () => true, document: undefined, window: {},
  };
  Object.assign(ctx, over || {});
  ctx.window = ctx.window || {};
  vm.createContext(ctx);
  vm.runInContext(src + '\nthis.LS = LocalSnapshots;', ctx);
  return { ctx, kv, toasts, applied };
}

test('S3224: take menyimpan 3 slot bergulir dan menimpa yang tertua', async () => {
  const { ctx, kv } = makeCtx(50);
  for (let i = 0; i < 5; i++) { const r = await ctx.LS.take('t' + i, true); assert.ok(r.ok); await new Promise(r => setTimeout(r, 3)); }
  const l = await ctx.LS.list();
  assert.strictEqual(l.length, 3);
  assert.deepStrictEqual(l.map(x => x.slot).sort(), [0, 1, 2]);
  assert.deepStrictEqual(l.map(x => x.reason), ['t4', 't3', 't2']);
  assert.ok(kv.kw_v4_autosnap_0 && kv.kw_v4_autosnap_1 && kv.kw_v4_autosnap_2);
});

test('S3224: tidak membuat salinan <20 jam sejak yang terakhir, kecuali dipaksa', async () => {
  const { ctx } = makeCtx(50);
  assert.ok((await ctx.LS.take('a', false)).ok);
  assert.strictEqual((await ctx.LS.take('b', false)).skipped, 'recent');
  assert.ok((await ctx.LS.take('c', true)).ok);
});

test('S3224: data kosong tidak disalin; data menyusut drastis tidak menggulirkan salinan baik', async () => {
  const empty = makeCtx(0, { D: { transactions: [], accounts: [] } });
  assert.strictEqual((await empty.ctx.LS.take('x', true)).skipped, 'empty');
  const { ctx, kv } = makeCtx(100);
  await ctx.LS.take('baik', true);
  // paksa meta lama supaya gap lewat, lalu kecilkan data
  const meta = JSON.parse(kv.kw_v4_autosnap_meta); meta[0].t -= 25 * 3600 * 1000; kv.kw_v4_autosnap_meta = JSON.stringify(meta);
  ctx.D.transactions = ctx.D.transactions.slice(0, 10);
  assert.strictEqual((await ctx.LS.take('x', false)).skipped, 'shrunk');
  assert.strictEqual((await ctx.LS.list()).length, 1);
});

test('S3224: restore memakai applyRestoredData dan menolak bila ditolak pengguna', async () => {
  const a = makeCtx(40);
  await a.ctx.LS.take('s', true);
  assert.strictEqual(await a.ctx.LS.restore(0), true);
  assert.strictEqual(a.applied.length, 1);
  assert.strictEqual(a.applied[0].transactions.length, 40);
  const b = makeCtx(40, { askConfirm: async () => false });
  await b.ctx.LS.take('s', true);
  assert.strictEqual(await b.ctx.LS.restore(0), false);
  assert.strictEqual(b.applied.length, 0);
});

test('S3224: modul terdaftar di build, UI di Pengaturan, dan render dipanggil', () => {
  assert.match(rd('scripts/build.js'), /'modules\/shared\/local-snapshots\.js'/);
  const html = rd('index.html');
  assert.match(html, /id="localSnapList"/);
  assert.match(html, /data-action="LocalSnapshots\.makeNow"/);
  assert.match(rd('modules/shared/modules-render-b.js'), /LocalSnapshots\.render\(\)/);
});
