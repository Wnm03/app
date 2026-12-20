'use strict';
// S3446: chain model Gemini diperbarui (2.5-flash-lite ditutup utk pengguna baru) + tes diagnostik banner tak bergantung data pengguna.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
test('GEMINI_MODEL_CHAIN: 3.6-flash dulu, 3.5-flash-lite, 2.5-flash terakhir; 2.5-flash-lite dibuang; sama dgn chain agen', () => {
  const ai = read('ai-chat.js');
  const m = /const GEMINI_MODEL_CHAIN=\[([^\]]*)\]/.exec(ai);
  assert.ok(m);
  const chain = m[1].split(',').map((x) => x.replace(/['\s]/g, ''));
  assert.deepStrictEqual(chain, ['gemini-3.6-flash', 'gemini-3.5-flash-lite', 'gemini-2.5-flash']);
  const ag = read('modules/ai/ai-agent-providers.js');
  const m2 = /_GEMINI_FALLBACK_CHAIN: \[([^\]]*)\]/.exec(ag);
  assert.deepStrictEqual(m2[1].split(',').map((x) => x.replace(/['\s]/g, '')), chain);
});
test('Body Gemini tidak mengirim temperature/top_p/top_k (ditolak model 3.x)', () => {
  const ai = read('ai-chat.js'); const ag = read('modules/ai/ai-agent-providers.js');
  [ai, ag].forEach((s) => assert.ok(!/temperature|topP|top_p|topK|top_k/.test(s.replace(/\/\/.*$/gm, ''))));
});
test('self-test banner referensi: sumber harga emas milik pengguna disingkirkan sementara & dipulihkan', () => {
  const s = read('modules/shared/self-test-cases-a.js');
  const i = s.indexOf("{name:'renderRefCheckReminder()"); const j = s.indexOf("{name:'extractChatAction(): auto-repair", i);
  const blk = s.slice(i, j);
  assert.ok(/D\.pajakZakat\.refSources=\{\}/.test(blk) && /D\.pajakZakat\.refSources=beforeSrc/.test(blk));
  assert.ok(/≥14 hari/.test(blk));
});
