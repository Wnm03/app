'use strict';
// S18-AI-02 (harness h16b): aiLoad() tidak boleh berbagi referensi objek/array dengan AI_STORE_DEFAULT.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

test('S18-AI-02: mutasi in-place store tidak bocor ke default setelah invalidate + IDB kosong', async () => {
  const idb = {};
  const IDBStore = { async get(k) { return idb[k]; }, async set(k, v) { idb[k] = JSON.parse(JSON.stringify(v)); return true; } };
  const c = loadSource(['modules/ai/ai-core.js', 'modules/ai/ai-decision-engine.js'], { IDBStore, console, D: {} }, ['AIDecision', 'aiEnsureLoaded', 'aiGetStore', 'aiInvalidateCache']);
  await c.aiEnsureLoaded();
  const s1 = c.aiGetStore();
  s1.ruleCooldowns.r1 = Date.now();
  s1.learningData.r1 = { accepted: 3, rejected: 0, ignored: 0 };
  s1.decisionLog.push({ x: 1 });
  c.aiInvalidateCache();
  delete idb['ai:store'];
  await c.aiEnsureLoaded();
  const s2 = c.aiGetStore();
  assert.ok(!s2.ruleCooldowns.r1, 'cooldown r1 tidak bertahan');
  assert.strictEqual(JSON.stringify(s2.learningData), '{}', 'learningData kembali kosong'); // JSON: objek VM beda realm
  assert.strictEqual(JSON.stringify(s2.decisionLog), '[]', 'decisionLog kembali kosong');
});
