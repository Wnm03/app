'use strict';
// S18-AI-01 (harness h16): aiEnsureLoaded() men-dedup pemuatan konkuren; aiInvalidateCache() mereset promise.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup() {
  const idb = { data: {}, gets: 0 };
  const sleep = (ms) => new Promise((r) => setImmediate(() => setTimeout(r, ms)));
  const IDBStore = {
    async get(k) { const n = ++idb.gets; const snap = idb.data[k] === undefined ? undefined : JSON.parse(JSON.stringify(idb.data[k])); await sleep(n === 1 ? 20 : 40); return snap; },
    async set(k, v) { idb.data[k] = JSON.parse(JSON.stringify(v)); return true; },
  };
  const c = loadSource(['modules/ai/ai-core.js', 'modules/ai/ai-decision-engine.js'], { IDBStore, console: { log() {}, warn() {}, error() {} }, D: {} },
    ['aiEnsureLoaded', 'aiGetStore', 'aiInvalidateCache', 'aiSave']);
  return { idb, c };
}

test('S18-AI-01: dua aiEnsureLoaded() konkuren -> hanya SATU pembacaan IDB & store yang sama', async () => {
  const { idb, c } = setup();
  const p1 = c.aiEnsureLoaded();
  const p2 = c.aiEnsureLoaded();
  const [s1, s2] = await Promise.all([p1, p2]);
  assert.strictEqual(idb.gets, 1, 'IDB dibaca sekali');
  assert.strictEqual(s1, s2, 'objek store sama');
});

test('S18-AI-01: load kedua tidak membuang perubahan (field skalar) yang ditulis setelah load pertama selesai', async () => {
  const { c } = setup();
  const p1 = c.aiEnsureLoaded();
  await new Promise((r) => setTimeout(r, 5));
  const p2 = c.aiEnsureLoaded(); // saat load #1 masih berjalan
  const st = await p1;
  st.lastRunAt = 12345; // field skalar: tidak bergantung pada referensi array bersama
  await p2;
  assert.strictEqual(c.aiGetStore().lastRunAt, 12345, 'perubahan pemanggil pertama tidak dibuang load kedua');
});

test('S18-AI-01: aiInvalidateCache() mereset sehingga pemuatan berikutnya membaca ulang IDB', async () => {
  const { idb, c } = setup();
  await c.aiEnsureLoaded();
  assert.strictEqual(idb.gets, 1);
  await c.aiEnsureLoaded();
  assert.strictEqual(idb.gets, 1, 'sudah dimuat: tidak baca lagi');
  c.aiInvalidateCache();
  await c.aiEnsureLoaded();
  assert.strictEqual(idb.gets, 2, 'setelah invalidate: baca ulang');
});
