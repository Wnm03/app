'use strict';
// S3435 Tahap 1b: failover antar provider AI (Claude, Gemini, ChatGPT, Groq, OpenRouter) + key cadangan.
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

function makeLS(init) {
  const m = Object.assign({}, init || {});
  return { getItem: (k) => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: (k) => { delete m[k]; }, _m: m };
}
// responses: fungsi (url, init) => {status, body}
function makeCtx(opts) {
  opts = opts || {};
  const calls = [];
  const ls = makeLS(opts.ls);
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Date,
    D: { profile: Object.assign({ apiKey: 'K-primary', apiProvider: 'claude', aiFailover: true }, opts.profile || {}) },
    localStorage: ls,
    safeSetItem: (k, v) => { ls.setItem(k, v); return true; },
    encryptApiKeyWithPin: async (pin, plain) => ({ salt: 's', iv: 'i', ct: Buffer.from(pin + '|' + plain).toString('base64') }),
    decryptApiKeyWithPin: async (pin, enc) => { const t = Buffer.from(enc.ct, 'base64').toString(); return t.startsWith(pin + '|') ? t.slice(pin.length + 1) : null; },
    getSessionRawPinForAI: () => (opts.pin || null),
    fetch: async (url, init) => {
      calls.push({ url, init, body: init && init.body ? JSON.parse(init.body) : null });
      const r = (opts.respond || (() => ({ status: 200, body: {} })))(url, init, calls.length);
      return { ok: r.status >= 200 && r.status < 300, status: r.status, json: async () => r.body };
    },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read('modules/ai/ai-failover.js') + '\n;this.AIFailover=AIFailover;', ctx, { filename: 'ai-failover.js' });
  vm.runInContext(chatCode + ';this.callAIProviderRaw=callAIProviderRaw;this.callAIProviderOnce=callAIProviderOnce;this.openaiBuildBody=openaiBuildBody;this.openaiModel=openaiModel;this.aiErrorHint=aiErrorHint;', ctx, { filename: 'ai-chat.js' });
  ctx._calls = calls;
  return ctx;
}
const okAnthropic = { status: 200, body: { content: [{ type: 'text', text: 'halo-claude' }] } };
const okCompat = (t) => ({ status: 200, body: { choices: [{ message: { content: t } }] } });
const okGemini = { status: 200, body: { candidates: [{ content: { parts: [{ text: 'halo-gemini' }] } }] } };
const err = (status, msg) => ({ status, body: { error: { message: msg || ('err ' + status) } } });

// ---------- logika murni ----------
test('isFailoverError: 429/402/401/403/404/5xx/529/koneksi = ya; 400 & no_api_key & sukses = tidak', () => {
  const F = makeCtx().AIFailover;
  [429, 402, 401, 403, 404, 500, 502, 503, 504, 529].forEach((s) => assert.strictEqual(F.isFailoverError({ ok: false, status: s }), true, String(s)));
  assert.strictEqual(F.isFailoverError({ ok: false, errMsg: 'Failed to fetch' }), true);
  assert.strictEqual(F.isFailoverError({ ok: false, status: 400 }), false);
  assert.strictEqual(F.isFailoverError({ ok: false, status: 422 }), false);
  assert.strictEqual(F.isFailoverError({ ok: false, errMsg: 'no_api_key' }), false);
  assert.strictEqual(F.isFailoverError({ ok: true }), false);
});
test('order(): hormati pilihan user, tanpa duplikat, buang id tak dikenal, tambah sisa default; moveInOrder menukar posisi', () => {
  const c = makeCtx({ profile: { aiFailoverOrder: ['openai', 'xxx', 'openai', 'groq'] } });
  const F = c.AIFailover;
  assert.deepStrictEqual(Array.from(F.order()), ['openai', 'groq', 'gemini', 'openrouter', 'claude']);
  F.moveInOrder('groq', -1);
  assert.deepStrictEqual(Array.from(F.order()).slice(0, 2), ['groq', 'openai']);
  assert.deepStrictEqual(Array.from(F.moveInOrder('groq', -1)).slice(0, 1), ['groq']); // sudah paling atas: tidak berubah
});
test('registry: hanya Claude & Gemini yang mendukung pencarian web; ChatGPT/Groq/OpenRouter berformat OpenAI', () => {
  const F = makeCtx().AIFailover;
  assert.deepStrictEqual(Object.keys(F.PROVIDERS).filter((p) => F.supportsWeb(p)).sort(), ['claude', 'gemini']);
  assert.deepStrictEqual(Object.keys(F.PROVIDERS).filter((p) => F.isCompat(p)).sort(), ['groq', 'openai', 'openrouter']);
});
test('swapPrimary: key lama diamankan, key provider baru dimuat & dikeluarkan dari daftar cadangan', () => {
  const F = makeCtx().AIFailover;
  F._keys = { groq: 'gsk-1' };
  const r = F.swapPrimary('claude', 'groq', 'sk-ant-9');
  assert.strictEqual(r.newKey, 'gsk-1');
  assert.strictEqual(F.backupKey('claude'), 'sk-ant-9');
  assert.strictEqual(F.backupKey('groq'), '');
  assert.strictEqual(F.swapPrimary('groq', 'openrouter', '').newKey, ''); // key kosong tidak menimpa apa pun
});

// ---------- run(): alur failover ----------
test('failover MATI: hanya provider utama dipanggil, error dikembalikan apa adanya', async () => {
  const c = makeCtx({ profile: { aiFailover: false }, respond: () => err(429) });
  c.AIFailover._keys = { groq: 'g' };
  const r = await c.callAIProviderRaw('sys', [{ role: 'user', content: 'hai' }]);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 429);
  assert.strictEqual(c._calls.length, 1);
});
test('429 di utama -> pindah ke cadangan pertama yang punya key; hasil ditandai fellBack/via', async () => {
  const c = makeCtx({ respond: (u) => (u.includes('anthropic') ? err(429) : okCompat('halo-groq')) });
  c.AIFailover._keys = { groq: 'gsk-1', openrouter: 'or-1' };
  c.D.profile.aiFailoverOrder = ['groq', 'openrouter'];
  const r = await c.callAIProviderRaw('sys', [{ role: 'user', content: 'hai' }]);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.text, 'halo-groq');
  assert.strictEqual(r.fellBack, true); assert.strictEqual(r.via, 'groq'); assert.strictEqual(r.primary, 'claude');
  assert.ok(c._calls[1].url.startsWith('https://api.groq.com/'));
  assert.strictEqual(c._calls[1].init.headers.Authorization, 'Bearer gsk-1');
  assert.match(c.AIFailover.fallbackNote(r), /Dijawab oleh Groq \(Claude sedang tidak bisa dipakai\)/);
});
test('cooldown 5 menit: provider yang baru kena limit dilewati pada panggilan berikutnya', async () => {
  const c = makeCtx({ respond: (u) => (u.includes('anthropic') ? err(429) : okCompat('x')) });
  c.AIFailover._keys = { groq: 'g' };
  c.D.profile.aiFailoverOrder = ['groq'];
  await c.callAIProviderRaw('s', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(c._calls.length, 2);
  const before = c._calls.length;
  const r2 = await c.callAIProviderRaw('s', [{ role: 'user', content: 'b' }]);
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(c._calls.length - before, 1, 'utama dilewati');
  assert.ok(c._calls[c._calls.length - 1].url.includes('groq'));
  // cooldown habis -> utama dicoba lagi
  c.AIFailover._cool.claude = Date.now() - 1;
  const n = c._calls.length;
  await c.callAIProviderRaw('s', [{ role: 'user', content: 'c' }]);
  assert.ok(c._calls[n].url.includes('anthropic'));
});
test('error 400 biasa TIDAK pindah provider (data tidak dikirim sia-sia)', async () => {
  const c = makeCtx({ respond: () => err(400, 'bad request') });
  c.AIFailover._keys = { groq: 'g', gemini: 'k' };
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 400);
  assert.strictEqual(c._calls.length, 1);
});
test('provider cadangan tanpa key dilewati; tanpa satu pun cadangan -> error utama apa adanya', async () => {
  const c = makeCtx({ respond: () => err(503) });
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.status, 503); assert.strictEqual(c._calls.length, 1);
});
test('semua provider gagal -> error utama + ringkasan cadangan yang juga gagal', async () => {
  const c = makeCtx({ respond: (u) => (u.includes('groq') ? err(429) : err(503, 'sibuk')) });
  c.AIFailover._keys = { groq: 'g' };
  c.D.profile.aiFailoverOrder = ['groq'];
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.ok, false); assert.strictEqual(r.status, 503);
  assert.match(r.errMsg, /sibuk/); assert.match(r.errMsg, /Groq \(429\)/);
});
test('fitur pencarian web: provider berformat OpenAI dilewati, hanya Claude/Gemini yang melayani', async () => {
  const c = makeCtx({ profile: { apiProvider: 'gemini', apiKey: 'AIza' }, respond: (u) => (u.includes('generativelanguage') ? err(503) : okAnthropic) });
  c.AIFailover._keys = { groq: 'g', claude: 'sk-ant' };
  c.D.profile.aiFailoverOrder = ['groq', 'claude'];
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'harga emas' }], { webSearch: true });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.via, 'claude');
  assert.ok(!c._calls.some((x) => x.url.includes('groq')), 'Groq tidak boleh dipanggil utk fitur web');
});
test('fitur web dengan utama ChatGPT: utama dilewati langsung (tanpa panggilan sia-sia) lalu dilayani Gemini', async () => {
  const c = makeCtx({ profile: { apiProvider: 'openai', apiKey: 'sk' }, respond: () => okGemini });
  c.AIFailover._keys = { gemini: 'AIza' };
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'harga bbm' }], { webSearch: true });
  assert.strictEqual(r.ok, true); assert.strictEqual(r.via, 'gemini');
  assert.ok(!c._calls.some((x) => x.url.includes('openai.com')));
});
test('fitur web tanpa cadangan web: utama menjawab dengan pesan jelas (tidak diam-diam dari pengetahuan lama)', async () => {
  const c = makeCtx({ profile: { apiProvider: 'openai', apiKey: 'sk' } });
  c.AIFailover._keys = { groq: 'g' };
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'x' }], { webSearch: true });
  assert.strictEqual(r.ok, false); assert.match(r.errMsg, /pencarian web/); assert.strictEqual(c._calls.length, 0);
});
test('exception jaringan di utama dianggap bisa-failover', async () => {
  let n = 0;
  const c = makeCtx({ respond: () => { n++; if (n === 1) throw new Error('Failed to fetch'); return okCompat('ok-cadangan'); } });
  c.AIFailover._keys = { groq: 'g' };
  c.D.profile.aiFailoverOrder = ['groq'];
  const r = await c.callAIProviderRaw('s', [{ role: 'user', content: 'a' }]);
  assert.strictEqual(r.ok, true); assert.strictEqual(r.via, 'groq');
});

// ---------- provider baru ----------
test('Groq & OpenRouter: endpoint, model default, max_tokens (bukan max_completion_tokens), tanpa reasoning_effort', async () => {
  const c = makeCtx({ respond: () => okCompat('ok') });
  await c.callAIProviderOnce('groq', 'gk', 'sys', [{ role: 'user', content: 'a' }], { maxTokens: 1000 });
  await c.callAIProviderOnce('openrouter', 'ok', 'sys', [{ role: 'user', content: 'a' }], { maxTokens: 1000 });
  const [g, o] = c._calls;
  assert.strictEqual(g.url, 'https://api.groq.com/openai/v1/chat/completions');
  assert.strictEqual(g.body.model, 'llama-3.3-70b-versatile');
  assert.strictEqual(o.url, 'https://openrouter.ai/api/v1/chat/completions');
  assert.strictEqual(o.body.model, 'meta-llama/llama-3.3-70b-instruct:free');
  [g, o].forEach((x) => { assert.strictEqual(x.body.max_tokens, 1000); assert.ok(!('max_completion_tokens' in x.body)); assert.ok(!('reasoning_effort' in x.body)); });
});
test('OpenAI tetap: max_completion_tokens (floor 4096) + reasoning_effort utk gpt-5; model bisa dioverride per provider', () => {
  const c = makeCtx({ profile: { groqModel: 'llama-3.1-8b-instant' } });
  const b = c.openaiBuildBody([], 1000, null, 'openai');
  assert.strictEqual(b.max_completion_tokens, 4096); assert.strictEqual(b.reasoning_effort, 'low'); assert.ok(!('max_tokens' in b));
  assert.strictEqual(c.openaiModel('groq'), 'llama-3.1-8b-instant');
  assert.strictEqual(c.openaiModel('openai'), 'gpt-5-mini');
});
test('hint error: Groq/OpenRouter punya pesan sendiri', () => {
  const c = makeCtx();
  assert.match(c.aiErrorHint('groq', 429), /limit gratis Groq/);
  assert.match(c.aiErrorHint('openrouter', 401), /key OpenRouter/);
  assert.strictEqual(c.aiErrorHint('groq', 400), '');
});

// ---------- penyimpanan key cadangan ----------
test('tanpa PIN: key cadangan disimpan di salinan tanpa-PIN, TIDAK pernah di D.profile / data utama', async () => {
  const c = makeCtx();
  c.AIFailover.setBackupKey('groq', '  gsk-xyz ');
  await c.AIFailover._persistNow();
  assert.strictEqual(JSON.parse(c.localStorage.getItem('kw_aibk_nopin')).groq, 'gsk-xyz');
  assert.strictEqual(c.localStorage.getItem('kw_aibk_enc'), null);
  assert.ok(!JSON.stringify(c.D).includes('gsk-xyz'));
  // boot berikutnya memuat kembali
  const c2 = makeCtx({ ls: c.localStorage._m });
  assert.strictEqual(c2.AIFailover.loadKeysNoPin(), true);
  assert.strictEqual(c2.AIFailover.backupKey('groq'), 'gsk-xyz');
});
test('PIN aktif: key cadangan terenkripsi (tidak ada plaintext di storage) & terbuka lagi dengan PIN yang benar', async () => {
  const c = makeCtx({ ls: { kw_pin: 'hash' }, pin: '1234' });
  c.AIFailover.setBackupKey('openrouter', 'or-rahasia');
  await c.AIFailover._persistNow();
  const raw = c.localStorage.getItem('kw_aibk_enc');
  assert.ok(raw && !raw.includes('or-rahasia'));
  assert.strictEqual(c.localStorage.getItem('kw_aibk_nopin'), null);
  const c2 = makeCtx({ ls: c.localStorage._m, pin: '1234' });
  assert.strictEqual(c2.AIFailover.loadKeysNoPin(), false); // PIN aktif: jalur boot tanpa-PIN tidak membuka apa pun
  assert.strictEqual(await c2.AIFailover.loadKeysOnUnlock('9999'), false); // PIN salah
  assert.strictEqual(c2.AIFailover.backupKey('openrouter'), '');
  assert.strictEqual(await c2.AIFailover.loadKeysOnUnlock('1234'), true);
  assert.strictEqual(c2.AIFailover.backupKey('openrouter'), 'or-rahasia');
});
test('PIN aktif tapi terkunci: salinan terenkripsi tidak disentuh', async () => {
  const c = makeCtx({ ls: { kw_pin: 'hash', kw_aibk_enc: '{"keep":1}' }, pin: null });
  c.AIFailover.setBackupKey('groq', 'x');
  await c.AIFailover._persistNow();
  assert.strictEqual(c.localStorage.getItem('kw_aibk_enc'), '{"keep":1}');
  assert.strictEqual(c.localStorage.getItem('kw_aibk_nopin'), null);
});
test('PIN baru diaktifkan: salinan tanpa-PIN dipindah ke bentuk terenkripsi saat buka kunci', async () => {
  const c = makeCtx({ ls: { kw_pin: 'hash', kw_aibk_nopin: '{"groq":"g1"}' }, pin: '4321' });
  assert.strictEqual(await c.AIFailover.loadKeysOnUnlock('4321'), true);
  assert.strictEqual(c.AIFailover.backupKey('groq'), 'g1');
  assert.ok(c.localStorage.getItem('kw_aibk_enc'));
  assert.strictEqual(c.localStorage.getItem('kw_aibk_nopin'), null);
});
test('menghapus semua key cadangan membersihkan penyimpanan', async () => {
  const c = makeCtx({ ls: { kw_aibk_nopin: '{"groq":"g1"}' } });
  c.AIFailover.loadKeysNoPin();
  c.AIFailover.setBackupKey('groq', '');
  await c.AIFailover._persistNow();
  assert.strictEqual(c.localStorage.getItem('kw_aibk_nopin'), null);
});
test('data korup / id tak dikenal di penyimpanan diabaikan', () => {
  const c = makeCtx({ ls: { kw_aibk_nopin: '{"groq":"g","hacker":"z","claude":123}' } });
  c.AIFailover.loadKeysNoPin();
  assert.deepStrictEqual(Object.keys(c.AIFailover._keys), ['groq']);
  const c2 = makeCtx({ ls: { kw_aibk_nopin: '{rusak' } });
  assert.strictEqual(c2.AIFailover.loadKeysNoPin(), true);
  assert.deepStrictEqual(Object.keys(c2.AIFailover._keys), []);
});

// ---------- wiring ----------
test('wiring: build.js, CSP, dropdown, panel Pengaturan, hook PIN & boot, catatan chat', () => {
  const build = read('scripts/build.js');
  assert.ok(build.indexOf('modules/ai/ai-tool-loop.js') < build.indexOf('modules/ai/ai-failover.js'));
  ['index.html', 'app_production.html'].forEach((f) => {
    const h = read(f);
    assert.ok(/connect-src[^;]*https:\/\/api\.groq\.com/.test(h), f + ' CSP groq');
    assert.ok(/connect-src[^;]*https:\/\/openrouter\.ai/.test(h), f + ' CSP openrouter');
    assert.ok(h.includes('<option value="groq">') && h.includes('<option value="openrouter">'), f + ' dropdown');
    ['sAIFailover', 'aiFailoverPanel', 'aiFailoverList'].forEach((id) => assert.ok(h.includes('id="' + id + '"'), f + ' #' + id));
  });
  const pin = read('modules/shared/keamanan-pin.js');
  assert.ok(pin.includes('function getSessionRawPinForAI'));
  assert.ok(/AIFailover\.loadKeysOnUnlock\(_sessionRawPin\)/.test(pin));
  assert.ok(read('modules/shared/app-init-runtime.js').includes('AIFailover.loadKeysNoPin()'));
  const pg = read('modules/shared/profil-pengaturan.js');
  ['function renderAIFailoverSettings', 'function saveAIBackupKey', 'function moveAIFailoverProvider', 'AIFailover.swapPrimary'].forEach((x) => assert.ok(pg.includes(x), x));
  assert.ok(ai.includes('AIFailover.fallbackNote(r)'));
  // key cadangan tidak boleh ikut ke backup: ai-failover tidak menyentuh D.profile utk key
  assert.ok(!/D\.profile\.[a-zA-Z]*[kK]ey\s*=/.test(read('modules/ai/ai-failover.js')));
});
