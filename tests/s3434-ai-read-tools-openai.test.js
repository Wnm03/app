'use strict';
// S3434 Tahap 1 agen AI: alat baca read-only (AIReadTools), loop function-calling (AIToolLoop),
// provider OpenAI (ChatGPT) + jalur chat hemat konteks.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const ai = read('ai-chat.js');
function slice(from, to) { const a = ai.indexOf(from), b = ai.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return ai.slice(a, b); }
const chatCode = slice('async function callAIProviderRaw', '// authHint') + slice('const GEMINI_MODEL_CHAIN', '// Advisor');

function makeData() {
  const today = new Date();
  const ym = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2, '0');
  return {
    profile: { apiKey: 'sk-test', apiProvider: 'openai' },
    accounts: [{ id: 'a1', name: 'BRI' }, { id: 'a2', name: 'Cash' }],
    transactions: [
      { id: 't1', date: ym + '-02', type: 'income', amount: 5000000, category: 'Gaji', accountId: 'a1' },
      { id: 't2', date: ym + '-03', type: 'expense', amount: 50000, category: 'Transport', note: 'bensin', accountId: 'a2' },
      { id: 't3', date: ym + '-04', type: 'expense', amount: 120000, category: 'Makan', note: 'warung', accountId: 'a2' },
      { id: 't4', date: '2020-01-01', type: 'expense', amount: 9, category: 'Lama' },
    ],
    bills: [{ name: 'Listrik', kind: 'tagihan', amount: 200000, nextDue: '2000-01-01' }, { name: 'Netflix', kind: 'langganan', amount: 50000, nextDue: '2999-01-01' }],
    debts: [{ name: 'Bank X', nilai: 1000, lunas: false }, { name: 'Lunas', nilai: 5, lunas: true }],
    piutang: [{ name: 'Budi', nilai: 300, lunas: false }],
    assets: [{ name: 'Emas', jenis: 'emas', nilai: 7000000, zakatable: true }, { name: 'Motor', jenis: 'kendaraan', nilai: 9000000 }],
    targets: [{ name: 'Liburan', saved: 1, amount: 4 }],
    cobek: [{ date: ym + '-05', total: 1000, profit: 300 }, { date: '2019-01-01', total: 10, profit: 1 }],
    products: [{ name: 'Cobek A', stock: 1, hargaJual: 25000 }, { name: 'Cobek B', stock: 10, hargaJual: 30000 }],
  };
}
function makeCtx(extra) {
  const D = makeData();
  const ctx = Object.assign({
    D, console, window: undefined,
    recalcAccBalance: (id) => (id === 'a1' ? 4000000 : 250000),
    fmtFull: (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID'),
  }, extra || {});
  ctx.window = ctx;
  vm.createContext(ctx);
  ['modules/ai/ai-command-center.js', 'modules/ai/ai-read-tools.js', 'modules/ai/ai-tool-loop.js'].forEach((f) => vm.runInContext(read(f) + '\n;', ctx, { filename: f }));
  vm.runInContext('this.AICommandCenter=AICommandCenter;this.AIReadTools=AIReadTools;this.AIToolLoop=AIToolLoop;', ctx);
  return ctx;
}

// ---------- AIReadTools ----------
test('10 alat baca terdaftar di AICommandCenter, semua readOnly dengan schema', () => {
  const c = makeCtx();
  const cmds = c.AICommandCenter.getCommands().filter((x) => x.category === 'ai-read-tool');
  assert.strictEqual(cmds.length, 10);
  assert.ok(cmds.every((x) => x.readOnly === true && x.schema && x.schema.type === 'object'));
  const specs = c.AIReadTools.specs();
  assert.strictEqual(specs.length, 10);
  assert.ok(specs.every((s) => s.type === 'function' && s.function.name && s.function.description && s.function.parameters));
});
test('SEMUA alat tidak memutasi D dan tidak memanggil save()', () => {
  let saved = 0;
  const c = makeCtx({ save: () => { saved++; } });
  const before = JSON.stringify(c.D);
  c.AIReadTools.specs().forEach((s) => c.AIReadTools.execute(s.function.name, { limit: 5, months: 2, dueWithinDays: 7, search: 'a' }));
  assert.strictEqual(JSON.stringify(c.D), before);
  assert.strictEqual(saved, 0);
});
test('execute menolak alat tak dikenal & command non-read-tool (nama dari model = tak tepercaya)', () => {
  const c = makeCtx();
  c.AICommandCenter.registerCommand({ id: 'hapus_semua', label: 'x', run: () => { c.D.transactions.length = 0; return 'dihapus'; } });
  c.AICommandCenter.registerCommand({ id: 'palsu', label: 'x', category: 'ai-read-tool', run: () => 'x' }); // tanpa readOnly:true & schema
  assert.ok(c.AIReadTools.execute('hapus_semua', {}).error);
  assert.ok(c.AIReadTools.execute('palsu', {}).error);
  assert.ok(c.AIReadTools.execute('tidak_ada', {}).error);
  assert.strictEqual(c.D.transactions.length, 4);
  assert.ok(!c.AIReadTools.specs().some((s) => s.function.name === 'palsu'));
});
test('get_account_balances memakai recalcAccBalance & total', () => {
  const r = makeCtx().AIReadTools.execute('get_account_balances');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.akun)), [{ nama: 'BRI', saldo: 4000000 }, { nama: 'Cash', saldo: 250000 }]);
  assert.strictEqual(r.total, 4250000);
});
test('get_transactions: filter, total semua yang cocok, urut terbaru, limit dibatasi', () => {
  const c = makeCtx();
  const r = c.AIReadTools.execute('get_transactions', { type: 'expense', from: '2021-01-01', limit: 1 });
  assert.strictEqual(r.jumlahCocok, 2);
  assert.strictEqual(r.ditampilkan, 1);
  assert.strictEqual(r.totalPengeluaran, 170000);
  assert.strictEqual(r.transaksi[0].kategori, 'Makan');
  assert.strictEqual(r.transaksi[0].akun, 'Cash');
  const s = c.AIReadTools.execute('get_transactions', { search: 'bensin' });
  assert.strictEqual(s.jumlahCocok, 1);
  const big = c.AIReadTools.execute('get_transactions', { limit: 99999 });
  assert.ok(big.ditampilkan <= 50);
  const bad = c.AIReadTools.execute('get_transactions', { from: 'bukan-tanggal', type: 'hack' });
  assert.strictEqual(bad.jumlahCocok, 4); // filter tak valid diabaikan, tidak error
});
test('get_bills: dueWithinDays menyertakan yang sudah lewat, menandai terlambat', () => {
  const r = makeCtx().AIReadTools.execute('get_bills', { dueWithinDays: 30 });
  assert.strictEqual(r.tagihan.length, 1);
  assert.strictEqual(r.tagihan[0].nama, 'Listrik');
  assert.strictEqual(r.tagihan[0].terlambat, true);
});
test('get_debts_receivables hanya yang belum lunas, kind memfilter', () => {
  const c = makeCtx();
  const all = c.AIReadTools.execute('get_debts_receivables', {});
  assert.strictEqual(all.utang.length, 1); assert.strictEqual(all.piutang.length, 1);
  const u = c.AIReadTools.execute('get_debts_receivables', { kind: 'utang' });
  assert.ok(u.utang && !u.piutang);
});
test('get_assets urut nilai terbesar & search', () => {
  const c = makeCtx();
  assert.strictEqual(c.AIReadTools.execute('get_assets', {}).aset[0].nama, 'Motor');
  assert.strictEqual(c.AIReadTools.execute('get_assets', { search: 'emas' }).jumlahCocok, 1);
});
test('get_net_worth tidak menebak bila Kekayaan tidak ada', () => {
  const r = makeCtx().AIReadTools.execute('get_net_worth');
  assert.strictEqual(r.kekayaanBersih, null);
  assert.ok(/jangan menebak/i.test(r.catatan));
  const ok = makeCtx({ Kekayaan: { currentNetWorth: () => 123 } }).AIReadTools.execute('get_net_worth');
  assert.strictEqual(ok.kekayaanBersih, 123);
});
test('get_shop_summary: bulan ini vs semua waktu, produk & stok menipis', () => {
  const r = makeCtx().AIReadTools.execute('get_shop_summary', {});
  assert.strictEqual(r.bulanIni.omzet, 1000); assert.strictEqual(r.semuaWaktu.omzet, 1010);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r.stokMenipis)), [{ nama: 'Cobek A', stok: 1 }]);
  assert.strictEqual(r.produk.length, 2);
});
test('alat tanpa data (D tidak ada) mengembalikan error, tidak throw', () => {
  const c = makeCtx(); c.D = undefined; vm.runInContext('D=undefined', c);
  assert.ok(c.AIReadTools.execute('get_targets').error);
});

// ---------- AIToolLoop ----------
const toolResultMsg = (call, content) => ({ role: 'tool', tool_call_id: call.id, content });
test('loop: model minta alat -> hasil dikirim balik -> jawaban akhir', async () => {
  const c = makeCtx();
  const seen = [];
  const script = [
    { ok: true, text: '', toolCalls: [{ id: 'c1', name: 'get_targets', args: {} }], assistantMsg: { role: 'assistant', content: null, tool_calls: [{ id: 'c1' }] } },
    { ok: true, text: 'Targetmu 25%', toolCalls: [] },
  ];
  const r = await c.AIToolLoop.run({
    messages: [{ role: 'user', content: 'target?' }], toolResultMsg,
    execute: (n, a) => c.AIReadTools.execute(n, a),
    callModel: async ({ messages, allowTools }) => { seen.push({ n: messages.length, allowTools }); return script.shift(); },
  });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'Targetmu 25%'); assert.strictEqual(r.rounds, 2);
  assert.deepStrictEqual(JSON.parse(JSON.stringify(seen)), [{ n: 1, allowTools: true }, { n: 3, allowTools: true }]);
  assert.strictEqual(r.trace[0].name, 'get_targets');
});
test('loop: putaran terakhir allowTools=false (dipaksa menjawab) & maksimal maxRounds panggilan model', async () => {
  const c = makeCtx(); let calls = 0; const flags = [];
  const r = await c.AIToolLoop.run({
    messages: [], maxRounds: 3, toolResultMsg, execute: () => ({ ok: 1 }),
    callModel: async ({ allowTools }) => { calls++; flags.push(allowTools); return allowTools ? { ok: true, toolCalls: [{ id: 'x' + calls, name: 'get_targets', args: {} }], assistantMsg: { role: 'assistant' } } : { ok: true, text: 'final', toolCalls: [{ id: 'z', name: 'get_targets', args: {} }] }; },
  });
  assert.strictEqual(calls, 3); assert.deepStrictEqual(flags, [true, true, false]);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'final');
});
test('loop: permintaan alat melebihi batas per putaran tetap dibalas (tool_call_id tidak menggantung)', async () => {
  const c = makeCtx(); let captured;
  const calls = [1, 2, 3, 4, 5, 6].map((i) => ({ id: 'c' + i, name: 'get_targets', args: {} }));
  let n = 0;
  await c.AIToolLoop.run({
    messages: [], toolResultMsg, execute: () => ({}),
    callModel: async ({ messages }) => { n++; if (n === 1) return { ok: true, toolCalls: calls, assistantMsg: { role: 'assistant' } }; captured = messages; return { ok: true, text: 'ok', toolCalls: [] }; },
  });
  const toolMsgs = captured.filter((m) => m.role === 'tool');
  assert.strictEqual(toolMsgs.length, 6);
  assert.ok(/melebihi batas/.test(toolMsgs[5].content));
});
test('loop: execute throw ditangkap; hasil besar dipotong; error provider diteruskan', async () => {
  const c = makeCtx(); let captured; let n = 0;
  const r1 = await c.AIToolLoop.run({
    messages: [], toolResultMsg, maxResultChars: 50,
    execute: (name) => { if (name === 'a') throw new Error('boom'); return { big: 'x'.repeat(500) }; },
    callModel: async ({ messages }) => { n++; if (n === 1) return { ok: true, toolCalls: [{ id: '1', name: 'a', args: {} }, { id: '2', name: 'b', args: {} }], assistantMsg: { role: 'assistant' } }; captured = messages; return { ok: true, text: 'k', toolCalls: [] }; },
  });
  assert.strictEqual(r1.ok, true);
  const t = captured.filter((m) => m.role === 'tool');
  assert.ok(/boom/.test(t[0].content)); assert.ok(/dipotong/.test(t[1].content));
  const r2 = await c.AIToolLoop.run({ messages: [], toolResultMsg, execute: () => 1, callModel: async () => ({ ok: false, errMsg: 'quota', status: 429 }) });
  assert.strictEqual(r2.ok, false); assert.strictEqual(r2.status, 429); assert.strictEqual(r2.errMsg, 'quota');
});

// ---------- ai-chat.js: provider OpenAI ----------
function makeChat(responses, profile) {
  const c = makeCtx();
  c.D.profile = Object.assign({ apiKey: 'sk-test', apiProvider: 'openai' }, profile || {});
  const reqs = [];
  c.fetch = async (url, init) => { reqs.push({ url, init, body: JSON.parse(init.body) }); const r = responses.shift(); return { ok: r.status === 200, status: r.status, json: async () => r.body }; };
  c.setTimeout = (f) => { f(); return 0; };
  vm.runInContext(chatCode + ';this.callAIProviderRaw=callAIProviderRaw;this.callOpenAIWithTools=callOpenAIWithTools;this.buildLeanChatPrompt=buildLeanChatPrompt;this.aiErrorHint=aiErrorHint;this.openaiBuildBody=openaiBuildBody;', c);
  c.reqs = reqs; return c;
}
const msgOk = (content) => ({ status: 200, body: { choices: [{ message: { role: 'assistant', content } }] } });
const msgTools = (calls) => ({ status: 200, body: { choices: [{ message: { role: 'assistant', content: null, tool_calls: calls.map((x, i) => ({ id: 'call_' + i, type: 'function', function: { name: x[0], arguments: JSON.stringify(x[1]) } })) } }] } });

test('callAIProviderRaw openai: endpoint, header Bearer, system+messages, max_completion_tokens', async () => {
  const c = makeChat([msgOk('halo')]);
  const r = await c.callAIProviderRaw('SYS', [{ role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }], { maxTokens: 1000 });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'halo');
  const q = c.reqs[0];
  assert.strictEqual(q.url, 'https://api.openai.com/v1/chat/completions');
  assert.strictEqual(q.init.headers.Authorization, 'Bearer sk-test');
  assert.deepStrictEqual(JSON.parse(JSON.stringify(q.body.messages)), [{ role: 'system', content: 'SYS' }, { role: 'user', content: 'hi' }, { role: 'assistant', content: 'yo' }]);
  assert.strictEqual(q.body.model, 'gpt-5-mini'); assert.ok(q.body.max_completion_tokens >= 4096);
  assert.strictEqual(q.body.reasoning_effort, 'low'); assert.strictEqual(q.body.max_tokens, undefined);
});
test('model kustom D.profile.openaiModel dipakai; model non-reasoning tanpa reasoning_effort', async () => {
  const c = makeChat([msgOk('x')], { openaiModel: 'gpt-4o-mini' });
  await c.callAIProviderRaw('S', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(c.reqs[0].body.model, 'gpt-4o-mini'); assert.strictEqual(c.reqs[0].body.reasoning_effort, undefined);
});
test('openai + webSearch ditolak jelas (tidak jawab diam-diam dari pengetahuan lama), tanpa fetch', async () => {
  const c = makeChat([]);
  const r = await c.callAIProviderRaw('S', [{ role: 'user', content: 'a' }], { webSearch: true });
  assert.strictEqual(r.ok, false); assert.ok(/pencarian web/.test(r.errMsg)); assert.strictEqual(c.reqs.length, 0);
});
test('error HTTP openai: errMsg & status + hint 401/429', async () => {
  const c = makeChat([{ status: 401, body: { error: { message: 'Incorrect API key' } } }, { status: 429, body: {} }]);
  const r = await c.callAIProviderRaw('S', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.status, 401); assert.strictEqual(r.errMsg, 'Incorrect API key');
  assert.ok(/API key OpenAI/.test(c.aiErrorHint('openai', 401)));
  assert.ok(/billing/.test(c.aiErrorHint('openai', 429)));
});
test('callOpenAIWithTools: kirim tools, jalankan alat nyata, balas tool_call_id, jawaban akhir', async () => {
  const c = makeChat([msgTools([['get_account_balances', {}]]), msgOk('Saldo BRI Rp 4 jt')]);
  const r = await c.callOpenAIWithTools('LEAN', [{ role: 'user', content: 'saldo?' }]);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'Saldo BRI Rp 4 jt'); assert.strictEqual(r.rounds, 2);
  const first = c.reqs[0].body;
  assert.strictEqual(first.tools.length, 10); assert.strictEqual(first.tool_choice, 'auto');
  const second = c.reqs[1].body;
  const toolMsg = second.messages.find((m) => m.role === 'tool');
  assert.strictEqual(toolMsg.tool_call_id, 'call_0');
  assert.strictEqual(JSON.parse(toolMsg.content).total, 4250000);
  assert.ok(second.messages.some((m) => m.role === 'assistant' && m.tool_calls));
});
test('callOpenAIWithTools: argumen JSON rusak -> {} tanpa crash; alat berbahaya ditolak', async () => {
  const c = makeChat([{ status: 200, body: { choices: [{ message: { content: null, tool_calls: [{ id: 'k', type: 'function', function: { name: 'hapus_data', arguments: '{rusak' } }] } }] } }, msgOk('oke')]);
  const r = await c.callOpenAIWithTools('LEAN', [{ role: 'user', content: 'x' }]);
  assert.strictEqual(r.ok, true);
  assert.ok(/alat tidak dikenal/.test(c.reqs[1].body.messages.find((m) => m.role === 'tool').content));
});
test('callOpenAIWithTools: paling banyak 5 request ke OpenAI, request terakhir tanpa tools', async () => {
  const loop = () => msgTools([['get_targets', {}]]);
  const c = makeChat([loop(), loop(), loop(), loop(), msgOk('akhir')]);
  const r = await c.callOpenAIWithTools('L', [{ role: 'user', content: 'x' }]);
  assert.strictEqual(r.ok, true); assert.strictEqual(c.reqs.length, 5);
  assert.strictEqual(c.reqs[4].body.tools, undefined);
});
test('buildLeanChatPrompt: membuang data penuh, mempertahankan instruksi [[ACTION]] & menambah ringkasan', () => {
  const c = makeChat([]);
  const full = 'INSTRUKSI [[ACTION]] format\n\nDATA KEUANGAN BULAN INI (x):\nSALDO AKUN: RAHASIA-BESAR';
  const lean = c.buildLeanChatPrompt(full, { today: '2026-12-19', bulan: 'Desember 2026', inc: 'Rp 1', exp: 'Rp 2', net: 'Rp -1', nTx: 3, akun: 'BRI, Cash', owners: 'Ani', renov: '-' });
  assert.ok(lean.includes('INSTRUKSI [[ACTION]] format')); assert.ok(!lean.includes('RAHASIA-BESAR'));
  assert.ok(lean.includes('BRI, Cash') && lean.includes('get_transactions') && lean.includes('2026-12-19'));
  assert.ok(lean.length < full.length + 2000);
});

// ---------- wiring ----------
test('wiring: build.js, CSP, dropdown & _sendChatInner memakai jalur alat hanya utk openai', () => {
  const build = read('scripts/build.js');
  assert.ok(build.indexOf('modules/ai/ai-command-center.js') < build.indexOf('modules/ai/ai-read-tools.js'));
  assert.ok(build.includes('modules/ai/ai-tool-loop.js'));
  ['index.html', 'app_production.html'].forEach((f) => {
    const h = read(f);
    assert.ok(/connect-src[^;]*https:\/\/api\.openai\.com/.test(h), f + ' CSP');
    assert.ok(h.includes('<option value="openai">'), f + ' dropdown');
  });
  // S3435: pemilihan jalur alat dipindah ke _chatOne (per-provider, dipakai juga oleh provider cadangan); tetap hanya utk provider berformat OpenAI.
  assert.ok(/_toolsOk=typeof AIToolLoop!=='undefined'&&typeof AIReadTools!=='undefined'/.test(ai));
  assert.ok(/_isCompat\(pv\)&&_toolsOk\)return callOpenAIWithTools/.test(ai));
});
