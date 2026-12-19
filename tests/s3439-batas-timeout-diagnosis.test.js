'use strict';
// S3439 (Fase A agen AI): batas total hasil alat, cache alat, tenggat lunak/keras, timeout jaringan, galat ramah, diagnosis lokal.
// fetch dimock; tidak ada jaringan. Butir yang bergantung API sungguhan (perilaku abort di Safari/Chrome HP) = [VERIFIKASI] uji HP.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const J = (x) => JSON.parse(JSON.stringify(x)); // hindari deepStrictEqual lintas realm VM

function makeCtx(opts) {
  opts = opts || {};
  const ctx = Object.assign({
    console, JSON, Date, setTimeout, clearTimeout, AbortController,
    D: { profile: { aiAgentV2: true } },
    escapeHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'),
  }, opts.globals || {});
  ctx.window = ctx;
  vm.createContext(ctx);
  const files = ['modules/ai/ai-tool-loop.js'].concat(opts.noLimits ? [] : ['modules/ai/ai-tool-limits.js']);
  files.forEach((f) => vm.runInContext(read(f) + '\n;', ctx, { filename: f }));
  vm.runInContext('this.AIToolLoop=AIToolLoop;' + (opts.noLimits ? '' : 'this.AIToolLimits=AIToolLimits;'), ctx);
  return ctx;
}
const tr = (call, s) => ({ role: 'tool', tool_call_id: call.id, content: s });
// Model palsu: tiap putaran meminta `calls` (selama alat diizinkan), lalu menjawab teks. Mencatat allowTools tiap putaran.
function scriptedModel(callsPerRound, seen) {
  let n = 0;
  return async ({ messages, allowTools, signal }) => {
    seen.push({ allowTools, msgs: messages.length, signal });
    n++;
    if (!allowTools) return { ok: true, text: 'jawaban' };
    return { ok: true, toolCalls: callsPerRound(n), assistantMsg: { role: 'assistant', n } };
  };
}

// ---------- anggaran total ----------
test('S3439 anggaran total: hasil alat melewati 20.000 karakter -> alat dimatikan, model dipaksa menjawab', async () => {
  const c = makeCtx();
  const seen = []; const sent = [];
  const big = 'x'.repeat(5000);
  const r = await c.AIToolLoop.run({
    messages: [], toolResultMsg: (call, s) => { sent.push(s); return tr(call, s); },
    execute: (name, args) => ({ rows: big + (args.i || '') }),
    // 4 alat berbeda/putaran (argumen beda -> tidak kena cache), ukuran ±5.000 -> 20.000 tercapai di akhir putaran 1
    callModel: scriptedModel((n) => [1, 2, 3, 4].map((i) => ({ id: 'c' + n + i, name: 'get_x', args: { i: n * 10 + i } })), seen),
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.text, 'jawaban');
  assert.strictEqual(r.forcedBy, 'anggaran');
  assert.strictEqual(seen[seen.length - 1].allowTools, false);
  const total = sent.reduce((n, s) => n + s.length, 0);
  assert.ok(total <= 20000 + 200, 'total hasil alat harus dibatasi (+ penanda potong), dapat ' + total);
  assert.ok(seen.length < 5, 'tidak boleh memakai semua 5 putaran setelah anggaran habis');
});

test('S3439 anggaran total: hasil yang melewati sisa dipotong dan tetap dibalas (tool_call_id tidak boleh menggantung)', async () => {
  const c = makeCtx();
  const sent = [];
  const r = await c.AIToolLoop.run({
    messages: [], maxTotalResultChars: 1000, maxResultChars: 600,
    toolResultMsg: (call, s) => { sent.push({ id: call.id, s }); return tr(call, s); },
    execute: (name, args) => ({ v: 'y'.repeat(550), i: args.i }),
    callModel: scriptedModel(() => [1, 2, 3, 4].map((i) => ({ id: 'k' + i, name: 'get_x', args: { i } })), []),
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(sent.length >= 4, true);
  const ids = sent.slice(0, 4).map((x) => x.id);
  assert.strictEqual(JSON.stringify(ids), JSON.stringify(['k1', 'k2', 'k3', 'k4']), 'semua panggilan dibalas');
  assert.ok(sent.some((x) => /batas total hasil alat/.test(x.s) || /anggaran data alat habis/.test(x.s)));
});

// ---------- cache ----------
test('S3439 cache: alat + argumen identik (urutan properti beda) dieksekusi sekali per pesan', async () => {
  const c = makeCtx();
  let n = 0; const seen = [];
  const r = await c.AIToolLoop.run({
    messages: [], toolResultMsg: tr,
    execute: () => { n++; return { saldo: 5 }; },
    callModel: scriptedModel((k) => (k === 1
      ? [{ id: 'a', name: 'get_tx', args: { from: '2026-01-01', to: '2026-01-31' } }, { id: 'b', name: 'get_tx', args: { to: '2026-01-31', from: '2026-01-01' } }]
      : [{ id: 'c', name: 'get_tx', args: { to: '2026-01-31', from: '2026-01-01' } }]), seen),
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(n, 1, 'tiga panggilan identik -> satu eksekusi');
  assert.strictEqual(J(r.trace).filter((t) => t.cached).length >= 1, true);
});

test('S3439 cache: argumen beda tidak dicampur; galat tidak di-cache; alat noCache (propose_action) selalu dieksekusi', async () => {
  const c = makeCtx();
  const log = [];
  const r = await c.AIToolLoop.run({
    messages: [], toolResultMsg: tr, noCache: ['propose_action'],
    execute: (name, args) => { log.push(name + JSON.stringify(args)); return name === 'flaky' ? { error: 'sementara' } : { ok: 1 }; },
    callModel: scriptedModel((k) => (k === 1
      ? [{ id: '1', name: 'get_a', args: { x: 1 } }, { id: '2', name: 'get_a', args: { x: 2 } }, { id: '3', name: 'flaky', args: {} }, { id: '4', name: 'propose_action', args: { t: 1 } }]
      : [{ id: '5', name: 'flaky', args: {} }, { id: '6', name: 'propose_action', args: { t: 1 } }]), []),
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(log.filter((l) => l.startsWith('get_a')).length, 2);
  // Model palsu meminta alat yang sama di setiap putaran (1 + 3 putaran beralat) -> tanpa cache tiap permintaan dieksekusi.
  const rounds = r.rounds - 1; // putaran terakhir memaksa jawaban
  assert.strictEqual(log.filter((l) => l.startsWith('flaky')).length, rounds, 'galat tidak boleh di-cache');
  assert.strictEqual(log.filter((l) => l.startsWith('propose_action')).length, rounds, 'usulan aksi tidak boleh di-cache');
  assert.ok(rounds >= 2);
});

// ---------- tenggat ----------
test('S3439 batas lunak: lewat 90 dtk tidak ada putaran alat baru', async () => {
  const c = makeCtx();
  let t = 0; const seen = [];
  const r = await c.AIToolLoop.run({
    messages: [], toolResultMsg: tr, now: () => t,
    execute: () => { t += 91000; return { ok: 1 }; }, // alat "lambat": setelah putaran 1 waktu sudah > 90 dtk
    callModel: scriptedModel(() => [{ id: 'z', name: 'get_x', args: {} }], seen),
  });
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.forcedBy, 'waktu');
  assert.strictEqual(seen.length, 2);
  assert.strictEqual(seen[1].allowTools, false);
});

test('S3439 batas keras: panggilan model yang menggantung dibatalkan -> galat timeout, sinyal abort terkirim', async () => {
  const c = makeCtx();
  let sig = null;
  const r = await c.AIToolLoop.run({
    messages: [], toolResultMsg: tr, execute: () => 1, hardMs: 40,
    callModel: ({ signal }) => { sig = signal; return new Promise(() => {}); }, // tak pernah selesai
  });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'timeout');
  assert.ok(sig && sig.aborted === true, 'AbortSignal harus di-abort agar fetch ikut berhenti');
});

test('S3439 batas keras: sudah lewat sebelum putaran berikutnya -> berhenti tanpa memanggil model lagi', async () => {
  const c = makeCtx();
  let t = 0; let calls = 0;
  const r = await c.AIToolLoop.run({
    messages: [], toolResultMsg: tr, now: () => t,
    execute: () => { t += 151000; return { ok: 1 }; },
    callModel: async () => { calls++; return { ok: true, toolCalls: [{ id: 'q', name: 'get_x', args: {} }], assistantMsg: {} }; },
  });
  assert.strictEqual(r.ok, false);
  assert.strictEqual(r.code, 'timeout');
  assert.strictEqual(calls, 1);
});

// ---------- kompatibilitas S3434 ----------
test('S3439 DEFAULTS: angka keputusan 4 ada di satu tempat dan putaran/panggilan/hasil lama tidak berubah', () => {
  const d = J(makeCtx().AIToolLoop.DEFAULTS);
  assert.strictEqual(d.maxRounds, 5); assert.strictEqual(d.maxCallsPerRound, 4); assert.strictEqual(d.maxResultChars, 6000);
  assert.strictEqual(d.maxTotalResultChars, 20000); assert.strictEqual(d.callTimeoutMs, 45000); assert.strictEqual(d.idleTimeoutMs, 20000);
  assert.strictEqual(d.softMs, 90000); assert.strictEqual(d.hardMs, 150000); assert.strictEqual(d.diagMax, 50);
});

// ---------- diagnosis ----------
test('S3439 diagnosis: entri tanpa isi percakapan/angka; ring buffer maks 50; tanpa AIToolLimits loop tetap jalan', async () => {
  const c = makeCtx();
  await c.AIToolLoop.run({
    messages: [{ role: 'user', content: 'saldo BRI Rp 99.999.999 rahasia' }], toolResultMsg: tr, provider: 'claude',
    execute: () => ({ saldo: 123456789 }),
    callModel: scriptedModel(() => [{ id: 'd', name: 'get_account_balances', args: { q: 'rahasia' } }], []),
  });
  const list = J(c.AIToolLimits.list());
  const dump = JSON.stringify(list);
  assert.ok(list.length >= 3, 'ada entri model, alat, dan permintaan');
  assert.ok(!/rahasia|99\.999|123456789/.test(dump), 'tidak boleh memuat isi percakapan atau angka');
  assert.ok(list.every((e) => e.provider === 'claude'));
  assert.ok(list.some((e) => e.kind === 'tool' && e.name === 'get_account_balances'));
  for (let i = 0; i < 80; i++) c.AIToolLimits.record({ kind: 'tool', name: 't' + i, ms: 1, ok: true });
  assert.strictEqual(c.AIToolLimits.list().length, 50);
  assert.strictEqual(c.AIToolLimits.list()[49].name, 't79');
  c.AIToolLimits.clear();
  assert.strictEqual(c.AIToolLimits.list().length, 0);
  // tanpa modul diagnosis
  const c2 = makeCtx({ noLimits: true });
  const r = await c2.AIToolLoop.run({ messages: [], toolResultMsg: tr, execute: () => 1, callModel: async () => ({ ok: true, text: 'ok' }) });
  assert.strictEqual(r.ok, true);
});

test('S3439 diagnosis: ringkasan menghitung galat beruntun; panel di-escape (nama provider berisi HTML)', () => {
  const els = {};
  const c = makeCtx({ globals: { document: { getElementById: (id) => (els[id] = els[id] || { innerHTML: '' }) } } });
  const L = c.AIToolLimits;
  L.record({ kind: 'run', provider: 'a', ok: true, ms: 10 });
  L.record({ kind: 'run', provider: 'a', ok: false, status: 429, ms: 10 });
  L.record({ kind: 'run', provider: '<img src=x onerror=alert(1)>', ok: false, code: 'timeout', ms: 45000 });
  const s = J(L.summary());
  assert.strictEqual(s.runs, 3); assert.strictEqual(s.failed, 2); assert.strictEqual(s.failStreak, 2);
  L.render();
  assert.ok(els.aiDiagBody.innerHTML.indexOf('<img') < 0, 'HTML tidak boleh lolos');
  assert.ok(els.aiDiagBody.innerHTML.indexOf('&lt;img') >= 0);
});

// ---------- penyamaran & pesan ramah ----------
test('S3439 redact: pola API key disamarkan, teks lain utuh', () => {
  const L = makeCtx().AIToolLimits;
  const keys = ['sk-abcdefghijklmnop1234', 'sk-ant-api03-AbCdEf123456', 'gsk_AbCdEfGh123456', 'AIzaSyA1b2C3d4E5f6', 'sk-or-v1-abcdef123456'];
  keys.forEach((k) => {
    const out = L.redact('Incorrect API key provided: ' + k + ' ok');
    assert.ok(out.indexOf(k) < 0, k);
    assert.ok(/\*\*\*/.test(out));
  });
  assert.strictEqual(L.redact('Bearer abcdef123456789').indexOf('abcdef123456789'), -1);
  assert.ok(L.redact('https://x/v1?key=SECRET123&a=1').indexOf('SECRET123') < 0);
  assert.strictEqual(L.redact('kuota habis'), 'kuota habis');
  assert.strictEqual(L.redact(null), '');
});

test('S3439 friendly: timeout/offline/jaringan/dihentikan berbahasa Indonesia; galat HTTP disamarkan', () => {
  const L = makeCtx().AIToolLimits;
  assert.match(L.friendly({ code: 'timeout' }), /terlalu lama.*45 detik/);
  assert.match(L.friendly({ code: 'offline' }), /Tidak ada koneksi internet/);
  assert.match(L.friendly({ code: 'network' }), /terputus/);
  assert.strictEqual(L.friendly({ code: 'aborted' }), 'Dihentikan.');
  assert.ok(L.friendly({ status: 401, errMsg: 'bad key sk-abcdefghijklmnop' }).indexOf('sk-abcdefghijklmnop') < 0);
});

// ---------- fetchJson ----------
const mockFetch = (impl) => async (url, init) => impl(url, init);
test('S3439 fetchJson: sukses, galat HTTP (key disamarkan), tidak pernah melempar', async () => {
  const c = makeCtx({ globals: { fetch: mockFetch(async (u) => (/bad/.test(u)
    ? { ok: false, status: 401, json: async () => ({ error: { message: 'Incorrect API key sk-abcdefghijklmnop' } }) }
    : { ok: true, status: 200, json: async () => ({ a: 1 }) })) } });
  const ok = await c.AIToolLimits.fetchJson('https://x/ok', {});
  assert.strictEqual(ok.ok, true); assert.strictEqual(ok.data.a, 1);
  const bad = await c.AIToolLimits.fetchJson('https://x/bad', {});
  assert.strictEqual(bad.ok, false); assert.strictEqual(bad.status, 401);
  assert.ok(bad.errMsg.indexOf('sk-abcdefghijklmnop') < 0);
  const thrown = await makeCtx({ globals: { fetch: async () => { throw new Error('boom sk-abcdefghijklmnop'); } } }).AIToolLimits.fetchJson('https://x', {});
  assert.strictEqual(thrown.ok, false); assert.strictEqual(thrown.code, 'network');
  assert.ok(thrown.errMsg.indexOf('boom') < 0, 'pesan mentah tidak diteruskan');
});

test('S3439 fetchJson: tanpa respons -> timeout (abort dikirim ke fetch); body yang menggantung juga kena timeout', async () => {
  let aborted = false;
  const hang = (u, init) => new Promise((_, rej) => { init.signal.addEventListener('abort', () => { aborted = true; const e = new Error('abort'); e.name = 'AbortError'; rej(e); }); });
  const c = makeCtx({ globals: { fetch: mockFetch(hang) } });
  const t0 = Date.now();
  const r = await c.AIToolLimits.fetchJson('https://x', {}, 40);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.code, 'timeout'); assert.strictEqual(aborted, true);
  assert.ok(Date.now() - t0 < 1500);
  // header cepat, body menggantung
  const c2 = makeCtx({ globals: { fetch: mockFetch((u, init) => Promise.resolve({ ok: true, status: 200, json: () => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort')))) })) } });
  const r2 = await c2.AIToolLimits.fetchJson('https://x', {}, 40);
  assert.strictEqual(r2.code, 'timeout');
});

test('S3439 fetchJson: offline -> code offline; abort dari luar -> aborted', async () => {
  const c = makeCtx({ globals: { navigator: { onLine: false }, fetch: async () => { throw new TypeError('Failed to fetch'); } } });
  assert.strictEqual((await c.AIToolLimits.fetchJson('https://x', {})).code, 'offline');
  const ac = new AbortController();
  const c2 = makeCtx({ globals: { fetch: mockFetch((u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort'))))) } });
  const p = c2.AIToolLimits.fetchJson('https://x', {}, 5000, ac.signal);
  ac.abort();
  assert.strictEqual((await p).code, 'aborted');
});

// ---------- provider Claude/Gemini/OpenAI-compat ----------
function providerCtx(fetchImpl) {
  const ai = read('ai-chat.js');
  const a = ai.indexOf('async function openaiRequest'), b = ai.indexOf('// Chat dgn alat baca', a);
  const ctx = {
    console, JSON, Date, setTimeout, clearTimeout, AbortController, fetch: mockFetch(fetchImpl),
    D: { profile: { apiKey: 'K', aiAgentV2: true } }, compatEndpoint: () => 'https://compat/x',
    recalcAccBalance: () => 1, fmtFull: (n) => String(n),
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  ['modules/ai/ai-command-center.js', 'modules/ai/ai-tool-adapters.js', 'modules/ai/ai-failover.js', 'modules/ai/ai-read-tools.js', 'modules/ai/ai-tool-loop.js', 'modules/ai/ai-tool-limits.js', 'modules/ai/ai-agent-providers.js']
    .forEach((f) => vm.runInContext(read(f) + '\n;', ctx, { filename: f }));
  vm.runInContext(ai.slice(a, b) + ';this.openaiRequest=openaiRequest;this.AIToolLoop=AIToolLoop;this.AIToolLimits=AIToolLimits;this.AIAgentProviders=AIAgentProviders;', ctx, { filename: 'ai-chat.js' });
  return ctx;
}
const hangUntilAbort = (u, init) => new Promise((_, rej) => init.signal.addEventListener('abort', () => rej(new Error('abort'))));

test('S3439 Claude: tanpa respons -> galat ramah timeout (bukan "abort"), tanpa status sehingga failover S3435 jalan', async () => {
  const c = providerCtx(hangUntilAbort);
  c.AIToolLoop.DEFAULTS.callTimeoutMs = 40;
  const r = await c.AIAgentProviders.callWithTools('claude', 'K', 'sys', [{ role: 'user', content: 'halo' }], {});
  assert.strictEqual(r.ok, false);
  assert.match(r.errMsg, /terlalu lama/);
  assert.strictEqual(r.status, undefined);
  assert.strictEqual(c.AIAgentProviders.shouldFallback(r), false, 'timeout bukan 400 -> tidak turun ke prompt penuh di provider yang sama');
  const diag = J(c.AIToolLimits.list());
  assert.ok(diag.some((e) => e.kind === 'run' && e.ok === false && e.code === 'timeout' && e.provider === 'claude'));
});

test('S3439 Gemini: timeout pada model pertama tidak mencoba model kedua', async () => {
  let n = 0;
  const c = providerCtx((u, init) => { n++; return hangUntilAbort(u, init); });
  c.AIToolLoop.DEFAULTS.callTimeoutMs = 30;
  const r = await c.AIAgentProviders.callWithTools('gemini', 'K', 'sys', [{ role: 'user', content: 'halo' }], {});
  assert.strictEqual(r.ok, false); assert.match(r.errMsg, /terlalu lama/);
  assert.strictEqual(n, 1);
});

test('S3439 OpenAI-compat: openaiRequest memakai batas waktu & penyamaran key; 429 tetap membawa status', async () => {
  const c = providerCtx((u) => ({ ok: false, status: 429, json: async () => ({ error: { message: 'limit for key sk-abcdefghijklmnop' } }) }));
  const r = await c.openaiRequest('K', { a: 1 }, 'openai');
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 429);
  assert.ok(r.errMsg.indexOf('sk-abcdefghijklmnop') < 0);
  const c2 = providerCtx(hangUntilAbort);
  c2.AIToolLoop.DEFAULTS.callTimeoutMs = 30;
  const r2 = await c2.openaiRequest('K', { a: 1 }, 'groq');
  assert.match(r2.errMsg, /terlalu lama/); assert.strictEqual(r2.status, undefined);
});

test('S3439 openaiRequest tanpa AIToolLimits: perilaku S3435 (fetch biasa, body & header sama)', async () => {
  const seen = [];
  const ai = read('ai-chat.js');
  const a = ai.indexOf('async function openaiRequest'), b = ai.indexOf('// Chat dgn alat baca', a);
  const ctx = { console, JSON, fetch: async (u, init) => { seen.push({ u, init }); return { ok: true, status: 200, json: async () => ({ choices: [] }) }; }, compatEndpoint: () => 'https://compat/x' };
  vm.createContext(ctx);
  vm.runInContext(ai.slice(a, b) + ';this.openaiRequest=openaiRequest;', ctx);
  const r = await ctx.openaiRequest('KEY', { m: 1 }, 'openai');
  assert.strictEqual(r.ok, true);
  assert.strictEqual(seen[0].init.headers.Authorization, 'Bearer KEY');
  assert.strictEqual(seen[0].init.body, '{"m":1}');
  assert.strictEqual(seen[0].init.signal, undefined, 'jalur lama tidak menambah signal');
});

// ---------- kontrak sumber ----------
test('S3439 kontrak: modul masuk GROUP_B setelah ai-tool-loop & sebelum penyedia; panel diagnosis di index; ai-chat tidak membesar berlebihan', () => {
  const build = read('scripts/build.js');
  const i = (f) => build.indexOf(f);
  assert.ok(i('modules/ai/ai-tool-loop.js') < i('modules/ai/ai-tool-limits.js'));
  assert.ok(i('modules/ai/ai-tool-limits.js') < i('modules/ai/ai-agent-providers.js'));
  const idx = read('index.html');
  assert.ok(/id="aiDiagBody"/.test(idx) && /data-action="aiDiagClear"/.test(idx) && /data-action="aiDiagRefresh"/.test(idx));
  assert.ok(!/<details[^>]*\sstyle=/.test(idx.slice(idx.indexOf('Diagnosis AI') - 200, idx.indexOf('Diagnosis AI'))), 'tanpa style inline di panel baru');
  assert.ok(read('ai-chat.js').split('\n').length <= 1520);
  const lim = read('modules/ai/ai-tool-limits.js');
  assert.ok(/window\.AIToolLimits\s*=\s*AIToolLimits/.test(lim) && /window\.aiDiagClear/.test(lim) && /window\.aiDiagRefresh/.test(lim));
  // alat tulis tidak boleh ikut cache: kedua jalur memberi noCache
  assert.ok(/noCache:\s*_wp \? \[_wp\.NAME\]/.test(read('modules/ai/ai-agent-providers.js')));
  assert.ok(/noCache:_wp\?\[_wp\.NAME\]/.test(read('ai-chat.js')));
});

// ---------- tambahan akumulasi ----------
test('S3439+ failover: aborted (Stop/batal sengaja) tidak pindah provider; timeout & koneksi tetap pindah', () => {
  const ctx = makeCtx();
  vm.runInContext(read('modules/ai/ai-failover.js') + '\n;this.AIFailover=AIFailover;', ctx);
  const F = ctx.AIFailover;
  assert.strictEqual(F.isFailoverError({ ok: false, code: 'aborted' }), false);
  assert.strictEqual(F.isFailoverError({ ok: false, code: 'timeout' }), true);
  assert.strictEqual(F.isFailoverError({ ok: false, code: 'network' }), true);
  assert.strictEqual(F.isFailoverError({ ok: false, status: 429 }), true);
});

test('S3439+ catatan batas: pesan hanya bila anggaran/waktu membatasi; fallback prompt penuh tercatat di diagnosis', async () => {
  const c = providerCtx((u, init) => ({ ok: false, status: 400, json: async () => ({ error: { message: 'schema' } }) }));
  const L = c.AIToolLimits;
  assert.match(L.limitNote('anggaran'), /sebagian data/);
  assert.match(L.limitNote('waktu'), /waktu lama/);
  assert.strictEqual(L.limitNote(null), '');
  const r = await c.AIAgentProviders.run('claude', 'K', 'sys', [{ role: 'user', content: 'x' }], { fallback: async () => ({ ok: true, text: 'penuh' }) });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.agentFallback, true);
  assert.ok(J(L.list()).some((e) => e.kind === 'fallback' && e.provider === 'claude' && e.status === 400));
  assert.ok(/forcedBy&&typeof AIToolLimits/.test(read('ai-chat.js')), 'ai-chat menambahkan catatan');
});
