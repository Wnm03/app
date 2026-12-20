'use strict';
// S3413: Gemini retry/fallback model, hint error limit, RefAI refCheckedAt hanya saat sukses, mode utang zakat maal.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const ai = fs.readFileSync(path.join(ROOT, 'ai-chat.js'), 'utf8');
function slice(from, to) { const a = ai.indexOf(from), b = ai.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return ai.slice(a, b); }
const code = slice('async function callAIProviderRaw', '// authHint') + slice('const GEMINI_MODEL_CHAIN', '// Advisor');
function makeCtx(responses, profile) {
  const calls = [];
  const ctx = { D: { profile: Object.assign({ apiKey: 'k', apiProvider: 'gemini' }, profile || {}) }, console,
    setTimeout: (f) => { f(); return 0; },
    fetch: async (url) => { calls.push(url); const r = responses.shift(); return { ok: r.status === 200, status: r.status, json: async () => r.body }; } };
  vm.createContext(ctx); vm.runInContext(code + ';this.callAIProviderRaw=callAIProviderRaw;this.aiErrorHint=aiErrorHint;this.geminiRetryDelayMs=geminiRetryDelayMs;', ctx);
  ctx.calls = calls; return ctx;
}
const ok = { status: 200, body: { candidates: [{ content: { parts: [{ text: 'hai' }] } }] } };
const e429 = (delay) => ({ status: 429, body: { error: { message: 'quota', details: delay ? [{ retryDelay: delay }] : [] } } });

test('429 dengan retryDelay pendek di-retry di model yang sama', async () => {
  const c = makeCtx([e429('3s'), ok]);
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'x' }], { webSearch: true });
  assert.strictEqual(r.ok, true); assert.strictEqual(c.calls.length, 2);
  assert.strictEqual(c.calls[0], c.calls[1]);
});
test('429 tanpa delay pendek pindah ke model berikutnya', async () => {
  const c = makeCtx([e429(), ok]);
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'x' }]);
  assert.strictEqual(r.ok, true); assert.ok(/3\.5-flash-lite/.test(c.calls[1]) && /3\.6-flash:/.test(c.calls[0])); // S3446: chain baru
});
test('404 model tidak tersedia pindah model; semua gagal -> status terakhir', async () => {
  const c = makeCtx([{ status: 404, body: { error: { message: 'no' } } }, e429(), e429()]); // S3446: 3 model di chain
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'x' }]);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 429);
});
test('error 400 tidak dicoba ulang', async () => {
  const c = makeCtx([{ status: 400, body: { error: { message: 'bad' } } }]);
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'x' }]);
  assert.strictEqual(r.status, 400); assert.strictEqual(c.calls.length, 1);
});
test('D.profile.geminiModel dipakai lebih dulu', async () => {
  const c = makeCtx([ok], { geminiModel: 'gemini-x' });
  await c.callAIProviderRaw('s', [{ role: 'user', content: 'x' }]);
  assert.ok(/models\/gemini-x:/.test(c.calls[0]));
});
test('hint error 429/404/503 Gemini', () => {
  const c = makeCtx([]);
  assert.match(c.aiErrorHint('gemini', 429), /kuota|limit/i);
  assert.match(c.aiErrorHint('gemini', 404), /model/i);
  assert.match(c.aiErrorHint('gemini', 503), /sibuk/i);
});
const zk = fs.readFileSync(path.join(ROOT, 'modules/finance/pajak-pbb-zakat.js'), 'utf8');
test('RefAI.check: refCheckedAt hanya diset di jalur sukses (bukan finally)', () => {
  const fin = zk.slice(zk.indexOf('}finally{', zk.indexOf('async check()')), zk.indexOf('_parseJSON'));
  assert.ok(!/refCheckedAt/.test(fin));
  assert.ok(/RefAI\.renderDraft\(\);\s*\/\/[^\n]*\nD\.pajakZakat\.refCheckedAt=todayStr\(\);/.test(zk));
});
test('Zakat.utangJatuhTempo12: cicilan dibatasi 12 bulan', () => {
  const m = /utangJatuhTempo12\(utangManual\)\{[\s\S]*?\n\},/.exec(zk); assert.ok(m);
  const ctx = { D: { bills: [{ kind: 'cicilan', amount: 100, sisaTenor: 4 }, { kind: 'cicilan', amount: 10, sisaTenor: 200 }, { kind: 'tagihan', amount: 999, sisaTenor: 3 }] }, totalDebtValue: () => 1000 };
  vm.createContext(ctx); vm.runInContext('this.o={' + m[0].replace(/,\s*$/, '') + '}', ctx);
  assert.strictEqual(ctx.o.utangJatuhTempo12(500), 500 + 1000 + 400 + 120);
});
test('dropdown mode utang ada di index.html', () => {
  assert.match(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8'), /id="zmUtangMode"/);
});
