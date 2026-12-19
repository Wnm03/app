'use strict';
// S3436 (Fase A agen AI): adaptor alat lintas provider (AIToolAdapters). Murni logic, fetch dimock di sesi berikutnya.
// Fixture respons ditulis tangan mengikuti dokumentasi; butir [VERIFIKASI] belum dibuktikan ke API sungguhan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function makeCtx(withAdapters = true) {
  const ctx = { console, D: { accounts: [], transactions: [], bills: [] }, window: undefined, recalcAccBalance: () => 0, fmtFull: (n) => String(n) };
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ['modules/ai/ai-command-center.js'];
  if (withAdapters) files.push('modules/ai/ai-tool-adapters.js');
  files.push('modules/ai/ai-failover.js', 'modules/ai/ai-read-tools.js', 'modules/ai/ai-tool-loop.js');
  files.forEach((f) => vm.runInContext(read(f) + '\n;', ctx, { filename: f }));
  vm.runInContext('this.AICommandCenter=AICommandCenter;this.AIReadTools=AIReadTools;this.AIToolLoop=AIToolLoop;this.AIFailover=AIFailover;' + (withAdapters ? 'this.AIToolAdapters=AIToolAdapters;' : ''), ctx);
  return ctx;
}
const J = (x) => JSON.parse(JSON.stringify(x)); // hindari deepStrictEqual lintas realm VM
const NEUTRAL = [
  { name: 'get_x', description: 'ambil x', parameters: { type: 'object', properties: { from: { type: 'string', description: 'tgl' }, limit: { type: 'integer' }, type: { type: 'string', enum: ['income', 'expense'] } }, required: ['type'], additionalProperties: false } },
  { name: 'get_y', description: 'tanpa argumen', parameters: { type: 'object', properties: {} } },
];

// ---------- family ----------
test('family: gemini, claude, dan provider berformat OpenAI dipetakan benar; tak dikenal -> claude (mirror callAIProviderOnce)', () => {
  const A = makeCtx().AIToolAdapters;
  assert.strictEqual(A.family('gemini'), 'gemini');
  ['openai', 'groq', 'openrouter'].forEach((p) => assert.strictEqual(A.family(p), 'openai', p));
  assert.strictEqual(A.family('claude'), 'claude');
  assert.strictEqual(A.family(undefined), 'claude');
});

// ---------- konversi alat ----------
test('toOpenAI: bentuk function + parameters diteruskan apa adanya', () => {
  const A = makeCtx().AIToolAdapters;
  const o = A.toOpenAI(NEUTRAL);
  assert.strictEqual(o.length, 2);
  assert.strictEqual(o[0].type, 'function');
  assert.strictEqual(o[0].function.name, 'get_x');
  assert.strictEqual(o[0].function.parameters, NEUTRAL[0].parameters); // referensi sama = tidak diubah
});
test('toOpenAI menerima format OpenAI sebagai masukan (idempoten)', () => {
  const A = makeCtx().AIToolAdapters;
  const once = A.toOpenAI(NEUTRAL);
  assert.strictEqual(JSON.stringify(A.toOpenAI(once)), JSON.stringify(once));
});
test('toClaude: input_schema bertipe object, nama/deskripsi benar', () => {
  const A = makeCtx().AIToolAdapters;
  const c = A.toClaude(NEUTRAL);
  assert.strictEqual(c[0].name, 'get_x');
  assert.strictEqual(c[0].input_schema.type, 'object');
  assert.deepStrictEqual(J(c[0].input_schema.required), ['type']);
  assert.strictEqual(c[1].input_schema.type, 'object');
  assert.ok(c[1].input_schema.properties && typeof c[1].input_schema.properties === 'object');
  assert.strictEqual(c[0].function, undefined);
});
test('toClaude tidak memutasi masukan', () => {
  const A = makeCtx().AIToolAdapters;
  const before = JSON.stringify(NEUTRAL);
  A.toClaude(NEUTRAL); A.toGemini(NEUTRAL); A.toOpenAI(NEUTRAL);
  assert.strictEqual(JSON.stringify(NEUTRAL), before);
});
test('toGemini: functionDeclarations, additionalProperties dibuang, alat tanpa argumen tanpa parameters', () => {
  const A = makeCtx().AIToolAdapters;
  const g = A.toGemini(NEUTRAL);
  assert.strictEqual(g.length, 1);
  const d = g[0].functionDeclarations;
  assert.strictEqual(d.length, 2);
  assert.strictEqual(d[0].parameters.additionalProperties, undefined);
  assert.deepStrictEqual(J(d[0].parameters.required), ['type']);
  assert.deepStrictEqual(J(d[0].parameters.properties.type.enum), ['income', 'expense']);
  assert.strictEqual(d[1].parameters, undefined);
});
test('toGemini: enum non-string dibuang & dipindah ke deskripsi; tipe larik jadi nullable; required dibersihkan', () => {
  const A = makeCtx().AIToolAdapters;
  const g = A.toGemini([{ name: 'z', description: 'd', parameters: { type: 'object', properties: {
    n: { type: 'integer', enum: [1, 2, 3], description: 'pilihan', default: 1, format: 'int32' },
    s: { type: ['string', 'null'] },
    arr: { type: 'array', items: { type: 'string', pattern: '^a' } },
  }, required: ['n', 'hantu'], $schema: 'x' } }]);
  const p = g[0].functionDeclarations[0].parameters;
  assert.strictEqual(p.properties.n.enum, undefined);
  assert.match(p.properties.n.description, /1, 2, 3/);
  assert.strictEqual(p.properties.n.default, undefined);
  assert.strictEqual(p.properties.n.format, undefined);
  assert.strictEqual(p.properties.s.type, 'string');
  assert.strictEqual(p.properties.s.nullable, true);
  assert.strictEqual(p.properties.arr.items.pattern, undefined);
  assert.deepStrictEqual(J(p.required), ['n']);
  assert.strictEqual(p.$schema, undefined);
});
test('alat tanpa nama dibuang; daftar kosong -> []', () => {
  const A = makeCtx().AIToolAdapters;
  assert.deepStrictEqual(J(A.toOpenAI([{ description: 'x' }, null])), []);
  assert.deepStrictEqual(J(A.toGemini([])), []);
  assert.deepStrictEqual(J(A.toClaude(undefined)), []);
});

// ---------- validasi ----------
test('validate: nama buruk, ganda, deskripsi kosong, parameters bukan object', () => {
  const A = makeCtx().AIToolAdapters;
  const p = A.validate([
    { name: 'ok_1', description: 'd', parameters: { type: 'object' } },
    { name: 'ok_1', description: 'd', parameters: { type: 'object' } },
    { name: 'nama buruk!', description: 'd', parameters: { type: 'object' } },
    { name: 'tanpa_desk', description: '', parameters: { type: 'object' } },
    { name: 'array_params', description: 'd', parameters: { type: 'array' } },
  ]);
  assert.strictEqual(p.length, 4);
  assert.deepStrictEqual(J(A.validate(NEUTRAL)), []);
});
test('10 alat baca AIReadTools valid untuk ketiga format', () => {
  const c = makeCtx();
  const A = c.AIToolAdapters;
  const neutral = c.AIReadTools.neutralSpecs();
  assert.strictEqual(neutral.length, 10);
  assert.deepStrictEqual(J(A.validate(neutral)), []);
  assert.strictEqual(A.toOpenAI(neutral).length, 10);
  const cl = A.toClaude(neutral);
  assert.strictEqual(cl.length, 10);
  assert.ok(cl.every((t) => t.input_schema.type === 'object'));
  const g = A.toGemini(neutral)[0].functionDeclarations;
  assert.strictEqual(g.length, 10);
  const walk = (n) => { if (n && typeof n === 'object') { assert.strictEqual(n.additionalProperties, undefined); assert.strictEqual(n.default, undefined); Object.values(n).forEach(walk); } };
  g.forEach((d) => walk(d.parameters));
});
test('AIReadTools.specs() IDENTIK dengan pemetaan lama, dengan maupun tanpa AIToolAdapters', () => {
  const a = makeCtx(true).AIReadTools;
  const b = makeCtx(false).AIReadTools;
  assert.strictEqual(JSON.stringify(a.specs()), JSON.stringify(b.specs()));
  assert.ok(a.specs().every((s) => s.type === 'function' && s.function.name && s.function.parameters));
});

// ---------- toolControl ----------
test('toolControl: OpenAI hilangkan tools di putaran akhir; Claude tool_choice none; Gemini mode NONE', () => {
  const A = makeCtx().AIToolAdapters;
  assert.strictEqual(A.toolControl('openai', NEUTRAL, true).tools.length, 2);
  assert.deepStrictEqual(J(A.toolControl('groq', NEUTRAL, false)), {});
  const cOn = A.toolControl('claude', NEUTRAL, true);
  assert.deepStrictEqual(J(cOn.tool_choice), { type: 'auto' });
  const cOff = A.toolControl('claude', NEUTRAL, false);
  assert.strictEqual(cOff.tools.length, 2, 'Claude wajib tetap menerima tools bila riwayat memuat tool_use');
  assert.deepStrictEqual(J(cOff.tool_choice), { type: 'none' });
  assert.strictEqual(A.toolControl('gemini', NEUTRAL, true).toolConfig.functionCallingConfig.mode, 'AUTO');
  assert.strictEqual(A.toolControl('gemini', NEUTRAL, false).toolConfig.functionCallingConfig.mode, 'NONE');
  assert.deepStrictEqual(J(A.toolControl('claude', [], true)), {});
});

// ---------- parseResponse ----------
test('OpenAI: teks biasa tanpa alat', () => {
  const A = makeCtx().AIToolAdapters;
  const r = A.parseResponse('openai', { choices: [{ message: { content: ' Halo ' }, finish_reason: 'stop' }] });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'Halo'); assert.strictEqual(r.toolCalls.length, 0);
});
test('OpenAI: tool_calls di-parse; argumen rusak -> {} + badArgs; panggilan tanpa nama diabaikan DAN tidak dikirim balik', () => {
  const A = makeCtx().AIToolAdapters;
  const r = A.parseResponse('groq', { choices: [{ message: { content: null, tool_calls: [
    { id: 'c1', type: 'function', function: { name: 'get_x', arguments: '{"limit":3}' } },
    { id: 'c2', type: 'function', function: { name: 'get_y', arguments: '{rusak' } },
    { id: 'c3', type: 'function', function: { arguments: '{}' } },
  ] } }] });
  assert.strictEqual(r.toolCalls.length, 2);
  assert.deepStrictEqual(J(r.toolCalls[0].args), { limit: 3 });
  assert.deepStrictEqual(J(r.toolCalls[1].args), {});
  assert.strictEqual(r.toolCalls[1].badArgs, true);
  assert.strictEqual(r.assistantMsg.tool_calls.length, 2);
  assert.ok(r.assistantMsg.tool_calls.every((c) => c.id));
});
test('OpenAI: argumen bukan objek (larik/angka) -> {}', () => {
  const A = makeCtx().AIToolAdapters;
  const r = A.parseResponse('openai', { choices: [{ message: { tool_calls: [{ id: 'a', function: { name: 'get_x', arguments: '[1,2]' } }, { id: 'b', function: { name: 'get_y', arguments: '5' } }] } }] });
  assert.deepStrictEqual(J(r.toolCalls.map((c) => c.args)), [{}, {}]);
});
test('Claude: teks + tool_use; giliran model disimpan UTUH', () => {
  const A = makeCtx().AIToolAdapters;
  const content = [{ type: 'text', text: 'Saya cek.' }, { type: 'tool_use', id: 'toolu_1', name: 'get_x', input: { limit: 2 } }];
  const r = A.parseResponse('claude', { content, stop_reason: 'tool_use' });
  assert.strictEqual(r.text, 'Saya cek.');
  assert.deepStrictEqual(J(r.toolCalls), [{ id: 'toolu_1', name: 'get_x', args: { limit: 2 } }]);
  assert.deepStrictEqual(J(r.assistantMsg), { role: 'assistant', content });
});
test('Claude: stop_reason max_tokens -> panggilan alat terpotong TIDAK dieksekusi', () => {
  const A = makeCtx().AIToolAdapters;
  const r = A.parseResponse('claude', { content: [{ type: 'tool_use', id: 't', name: 'get_x', input: { lim: 1 } }], stop_reason: 'max_tokens' });
  assert.strictEqual(r.toolCalls.length, 0); assert.strictEqual(r.truncated, true);
});
test('Claude: input bukan objek -> {}; blok tanpa nama diabaikan', () => {
  const A = makeCtx().AIToolAdapters;
  const r = A.parseResponse('claude', { content: [{ type: 'tool_use', id: 't1', name: 'get_x', input: 'x' }, { type: 'tool_use', id: 't2', input: {} }], stop_reason: 'tool_use' });
  assert.strictEqual(r.toolCalls.length, 1); assert.deepStrictEqual(J(r.toolCalls[0].args), {});
});
test('Gemini: functionCall, id sintetis unik, parts disimpan UTUH (termasuk thoughtSignature), thought tidak masuk teks', () => {
  const A = makeCtx().AIToolAdapters;
  const parts = [{ text: 'pikir', thought: true }, { text: 'Cek dulu.' }, { functionCall: { name: 'get_x', args: { limit: 1 } }, thoughtSignature: 'SIG' }, { functionCall: { name: 'get_x', args: {} } }];
  const r = A.parseResponse('gemini', { candidates: [{ content: { role: 'model', parts }, finishReason: 'STOP' }] });
  assert.strictEqual(r.text, 'Cek dulu.');
  assert.strictEqual(r.toolCalls.length, 2);
  assert.notStrictEqual(r.toolCalls[0].id, r.toolCalls[1].id);
  assert.deepStrictEqual(J(r.assistantMsg), { role: 'model', parts });
  assert.strictEqual(r.assistantMsg.parts[2].thoughtSignature, 'SIG');
});
test('Gemini: id asli dipakai bila ada; diblokir / MALFORMED_FUNCTION_CALL / tanpa kandidat -> ok:false', () => {
  const A = makeCtx().AIToolAdapters;
  const ok = A.parseResponse('gemini', { candidates: [{ content: { parts: [{ functionCall: { id: 'real1', name: 'get_y', args: {} } }] } }] });
  assert.strictEqual(ok.toolCalls[0].id, 'real1'); assert.strictEqual(ok.toolCalls[0].nativeId, 'real1');
  assert.strictEqual(A.parseResponse('gemini', { candidates: [{ finishReason: 'MALFORMED_FUNCTION_CALL' }] }).ok, false);
  const blk = A.parseResponse('gemini', { promptFeedback: { blockReason: 'SAFETY' } });
  assert.strictEqual(blk.ok, false); assert.match(blk.errMsg, /SAFETY/);
  assert.strictEqual(A.parseResponse('gemini', {}).ok, false);
});
test('parseResponse: masukan bukan objek -> ok:false (tidak melempar)', () => {
  const A = makeCtx().AIToolAdapters;
  ['openai', 'claude', 'gemini'].forEach((p) => { assert.strictEqual(A.parseResponse(p, null).ok, false); assert.strictEqual(A.parseResponse(p, 'x').ok, false); });
  assert.deepStrictEqual(J(A.parseCalls('claude', null)), []);
});

// ---------- hasil alat ----------
test('toolResultMsg: tiga format', () => {
  const A = makeCtx().AIToolAdapters;
  assert.deepStrictEqual(J(A.toolResultMsg('openai', { id: 'c1', name: 'n' }, '{"a":1}')), { role: 'tool', tool_call_id: 'c1', content: '{"a":1}' });
  assert.deepStrictEqual(J(A.toolResultMsg('claude', { id: 't1', name: 'n' }, '{"a":1}')), { role: 'user', content: [{ type: 'tool_result', tool_use_id: 't1', content: '{"a":1}' }] });
  const g = A.toolResultMsg('gemini', { id: 'g1', name: 'get_x' }, '{"a":1}');
  assert.deepStrictEqual(J(g), { role: 'user', parts: [{ functionResponse: { name: 'get_x', response: { a: 1 } } }] });
});
test('toolResultMsg Gemini: larik/teks terpotong dibungkus {result}; id asli ikut bila ada', () => {
  const A = makeCtx().AIToolAdapters;
  assert.deepStrictEqual(J(A.toolResultMsg('gemini', { id: 'x', name: 'n' }, '[1,2]').parts[0].functionResponse.response), { result: [1, 2] });
  assert.deepStrictEqual(J(A.toolResultMsg('gemini', { id: 'x', name: 'n' }, '{"a":…[dipotong]').parts[0].functionResponse.response), { result: '{"a":…[dipotong]' });
  assert.strictEqual(A.toolResultMsg('gemini', { id: 'real', nativeId: 'real', name: 'n' }, '{}').parts[0].functionResponse.id, 'real');
  assert.strictEqual(A.toolResultMsg('gemini', { id: 'gcall_0_n', name: 'n' }, '{}').parts[0].functionResponse.id, undefined);
});
test('mergeToolResults: Claude & Gemini menggabungkan hasil berurutan jadi satu giliran; OpenAI tetap; input tidak dimutasi', () => {
  const A = makeCtx().AIToolAdapters;
  const calls = [{ id: 'a', name: 'n1' }, { id: 'b', name: 'n2' }];
  const cl = [{ role: 'user', content: 'tanya' }, { role: 'assistant', content: [] }].concat(calls.map((c) => A.toolResultMsg('claude', c, '1')));
  const beforeCl = JSON.stringify(cl);
  const mc = A.mergeToolResults('claude', cl);
  assert.strictEqual(mc.length, 3); assert.strictEqual(mc[2].content.length, 2);
  assert.strictEqual(JSON.stringify(cl), beforeCl);
  const ge = [{ role: 'user', parts: [{ text: 'q' }] }, { role: 'model', parts: [] }].concat(calls.map((c) => A.toolResultMsg('gemini', c, '{}')));
  const mg = A.mergeToolResults('gemini', ge);
  assert.strictEqual(mg.length, 3); assert.strictEqual(mg[2].parts.length, 2);
  const op = [{ role: 'tool', tool_call_id: 'a', content: '1' }, { role: 'tool', tool_call_id: 'b', content: '1' }];
  assert.strictEqual(A.mergeToolResults('openai', op).length, 2);
});
test('mergeToolResults: pesan user biasa yang berurutan TIDAK digabung', () => {
  const A = makeCtx().AIToolAdapters;
  const m = A.mergeToolResults('claude', [{ role: 'user', content: 'a' }, { role: 'user', content: 'b' }]);
  assert.strictEqual(m.length, 2);
});

// ---------- integrasi dengan AIToolLoop (dua putaran, tiap provider) ----------
async function runLoop(provider, replies) {
  const c = makeCtx();
  const A = c.AIToolAdapters;
  const sent = [];
  let i = 0;
  const r = await c.AIToolLoop.run({
    messages: [provider === 'gemini' ? { role: 'user', parts: [{ text: 'saldo?' }] } : { role: 'user', content: 'saldo?' }],
    execute: (name) => ({ ok: true, name }),
    toolResultMsg: (call, content) => A.toolResultMsg(provider, call, content),
    callModel: async ({ messages, allowTools }) => { sent.push({ messages: A.mergeToolResults(provider, messages), allowTools }); return A.parseResponse(provider, replies[i++]); },
  });
  return { r, sent };
}
test('AIToolLoop + adaptor: Claude dua alat satu putaran -> hasil digabung satu giliran lalu jawaban teks', async () => {
  const { r, sent } = await runLoop('claude', [
    { content: [{ type: 'tool_use', id: 't1', name: 'get_x', input: {} }, { type: 'tool_use', id: 't2', name: 'get_y', input: {} }], stop_reason: 'tool_use' },
    { content: [{ type: 'text', text: 'Saldo 5 juta.' }], stop_reason: 'end_turn' },
  ]);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'Saldo 5 juta.'); assert.strictEqual(r.rounds, 2);
  const last = sent[1].messages;
  assert.strictEqual(last.length, 3);
  assert.deepStrictEqual(J(last[2].content.map((b) => b.tool_use_id)), ['t1', 't2']);
});
test('AIToolLoop + adaptor: Gemini functionCall -> functionResponse digabung -> jawaban', async () => {
  const { r, sent } = await runLoop('gemini', [
    { candidates: [{ content: { parts: [{ functionCall: { name: 'get_x', args: {} } }, { functionCall: { name: 'get_y', args: {} } }] } }] },
    { candidates: [{ content: { parts: [{ text: 'Selesai.' }] } }] },
  ]);
  assert.strictEqual(r.text, 'Selesai.');
  const last = sent[1].messages;
  assert.strictEqual(last[last.length - 1].parts.length, 2);
  assert.strictEqual(last[last.length - 2].role, 'model');
});
test('AIToolLoop + adaptor: OpenAI/Groq tool_calls -> pesan role tool per panggilan -> jawaban', async () => {
  const { r, sent } = await runLoop('groq', [
    { choices: [{ message: { content: null, tool_calls: [{ id: 'c1', function: { name: 'get_x', arguments: '{}' } }] } }] },
    { choices: [{ message: { content: 'Ok.' } }] },
  ]);
  assert.strictEqual(r.text, 'Ok.');
  assert.strictEqual(sent[1].messages[sent[1].messages.length - 1].role, 'tool');
});

// ---------- keamanan: tidak ada perubahan perilaku produksi ----------
test('tidak ada pemanggil produksi selain AIReadTools.specs(): ai-chat.js belum memakai AIToolAdapters', () => {
  assert.ok(!/AIToolAdapters/.test(read('ai-chat.js')), 'S3437 yang akan memasang jalur Claude/Gemini (di balik saklar aiAgentV2)');
});
test('wiring: GROUP_B memuat ai-tool-adapters.js SEBELUM ai-read-tools.js; modul diekspos ke window', () => {
  const b = read('scripts/build.js');
  const iA = b.indexOf("'modules/ai/ai-tool-adapters.js'"); const iR = b.indexOf("'modules/ai/ai-read-tools.js'");
  assert.ok(iA > 0 && iR > iA);
  assert.match(read('modules/ai/ai-tool-adapters.js'), /window\.AIToolAdapters\s*=\s*AIToolAdapters/);
});
test('modul murni: tanpa fetch/D/document/localStorage', () => {
  const s = read('modules/ai/ai-tool-adapters.js').replace(/\/\/.*$/gm, '');
  assert.ok(!/\bfetch\s*\(|\bdocument\b|localStorage|\bD\./.test(s));
});
