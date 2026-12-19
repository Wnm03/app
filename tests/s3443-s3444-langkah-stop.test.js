'use strict';
// S3443 (baris langkah alat) + S3444 (tombol Stop). Tanpa jaringan; DOM sangat minimal dipalsukan.
// Perilaku fetch/abort sungguhan di HP = [VERIFIKASI] uji HP.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const ROOT = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

function loop() {
  const ctx = { console, JSON, Date, setTimeout, clearTimeout, AbortController };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(read('modules/ai/ai-tool-loop.js') + '\n;this.AIToolLoop=AIToolLoop;', ctx, { filename: 'ai-tool-loop.js' });
  return ctx.AIToolLoop;
}
const tr = (c, s) => ({ role: 'tool', tool_call_id: c.id, content: s });
const model = (calls, seen) => { let n = 0; return async ({ allowTools, signal }) => { n++; if (seen) seen.push({ allowTools, signal }); if (!allowTools || n > 1) return { ok: true, text: 'jawab' }; return { ok: true, toolCalls: calls, assistantMsg: { role: 'assistant' } }; }; };

test('S3443 onStep: tool start/end dengan nama, ms, ok, rows', async () => {
  const L = loop(); const ev = [];
  const r = await L.run({ messages: [], callModel: model([{ id: '1', name: 'get_bills', args: { a: 1 } }]), toolResultMsg: tr, execute: async () => ({ bills: [1, 2, 3] }), onStep: (e) => ev.push(e) });
  assert.strictEqual(r.ok, true);
  const t = ev.filter((e) => e.phase === 'tool');
  assert.strictEqual(t.length, 2);
  assert.strictEqual(t[0].state, 'start'); assert.strictEqual(t[0].name, 'get_bills');
  assert.strictEqual(t[1].state, 'end'); assert.strictEqual(t[1].ok, true); assert.strictEqual(t[1].rows, 3);
  assert.ok(typeof t[1].ms === 'number');
});

test('S3443 galat di callback onStep ditelan; tanpa callback perilaku sama', async () => {
  const L = loop();
  const a = await L.run({ messages: [], callModel: model([{ id: '1', name: 'x', args: {} }]), toolResultMsg: tr, execute: async () => ({ ok: 1 }), onStep: () => { throw new Error('ui rusak'); } });
  const b = await L.run({ messages: [], callModel: model([{ id: '1', name: 'x', args: {} }]), toolResultMsg: tr, execute: async () => ({ ok: 1 }) });
  assert.strictEqual(a.ok, true); assert.strictEqual(b.ok, true); assert.strictEqual(a.text, b.text);
});

test('S3444 Stop sebelum mulai: tidak ada panggilan model/alat, code aborted', async () => {
  const L = loop(); const ac = new AbortController(); ac.abort(); let called = 0;
  const r = await L.run({ messages: [], signal: ac.signal, callModel: async () => { called++; return { ok: true, text: 'x' }; }, toolResultMsg: tr, execute: async () => { called++; return {}; } });
  assert.strictEqual(r.ok, false); assert.strictEqual(r.code, 'aborted'); assert.strictEqual(called, 0);
});

test('S3444 Stop saat alat jalan: alat berikutnya tidak dieksekusi, model tidak dipanggil lagi', async () => {
  const L = loop(); const ac = new AbortController(); const ran = [];
  const calls = [{ id: '1', name: 'a', args: {} }, { id: '2', name: 'b', args: {} }];
  let modelCalls = 0;
  const r = await L.run({ messages: [], signal: ac.signal, callModel: async () => { modelCalls++; return modelCalls === 1 ? { ok: true, toolCalls: calls, assistantMsg: {} } : { ok: true, text: 'x' }; }, toolResultMsg: tr, execute: async (n) => { ran.push(n); ac.abort(); return {}; } });
  assert.strictEqual(r.code, 'aborted'); assert.deepStrictEqual(ran, ['a']); assert.strictEqual(modelCalls, 1);
});

test('S3444 Stop membatalkan fetch berjalan (signal per-panggilan ikut abort)', async () => {
  const L = loop(); const ac = new AbortController(); let inner = null;
  const p = L.run({ messages: [], signal: ac.signal, toolResultMsg: tr, execute: async () => ({}), callModel: ({ signal }) => { inner = signal; return new Promise(() => {}); } });
  setTimeout(() => ac.abort(), 20);
  const r = await p;
  assert.strictEqual(r.code, 'aborted'); assert.ok(inner && inner.aborted === true);
});

// ---- modul UI ----
function dom() {
  const els = {};
  const mk = (tag) => { const e = { tag, children: [], className: '', attrs: {}, _html: '', textContent: '', classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c) { if (this._s.has(c)) { this._s.delete(c); return false; } this._s.add(c); return true; } }, setAttribute(k, v) { this.attrs[k] = v; }, appendChild(c) { c.parentNode = this; this.children.push(c); }, insertBefore(c, ref) { c.parentNode = this; const i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); }, remove() { if (this.parentNode) this.parentNode.children = this.parentNode.children.filter((x) => x !== this); }, querySelector() { return null; }, set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html; } }; return e; };
  return { mk, els, document: { createElement: mk, getElementById: (id) => els[id] || null } };
}
function ui(profile) {
  const d = dom(); const btn = d.mk('button'); btn.textContent = '↑'; d.els.chatSendBtn = btn;
  const ctx = { console, JSON, AbortController, Promise, D: { profile: profile || {} }, document: d.document, escapeHtml: (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;') };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(read('modules/ai/ai-chat-steps-ui.js') + '\n;this.AIChatSteps=AIChatSteps;', ctx, { filename: 'ai-chat-steps-ui.js' });
  return { A: ctx.AIChatSteps, btn, d, ctx };
}

test('S3443 saklar mati (default): begin() null, tombol tidak berubah', () => {
  const { A, btn } = ui({});
  assert.strictEqual(A.enabled(), false);
  assert.strictEqual(A.begin(dom().mk('div'), null), null);
  assert.strictEqual(btn.textContent, '↑');
});

test('S3444 saklar hidup: tombol jadi Stop (aria-label), kembali ke Kirim saat end()', () => {
  const { A, btn, d } = ui({ aiSteps: true });
  const s = A.begin(d.mk('div'), null);
  assert.ok(s && s.signal);
  assert.strictEqual(btn.attrs['aria-label'], 'Hentikan'); assert.strictEqual(btn.textContent, '■');
  A.end();
  assert.strictEqual(btn.attrs['aria-label'], 'Kirim pesan'); assert.strictEqual(btn.textContent, '↑');
});

test('S3444 stop(): guard() langsung selesai aborted walau promise asli menggantung', async () => {
  const { A, d } = ui({ aiSteps: true });
  const s = A.begin(d.mk('div'), null);
  const g = s.guard(new Promise(() => {}));
  assert.strictEqual(A.stop(), true);
  const r = await g;
  assert.strictEqual(r.code, 'aborted'); assert.strictEqual(s.signal.aborted, true);
  A.end(); assert.strictEqual(A.stop(), false);
});

test('S3443 baris langkah: teks model/argumen di-escape, isi hasil tidak ditampilkan', () => {
  const { A, d } = ui({ aiSteps: true });
  const box = d.mk('div'); const s = A.begin(box, null);
  s.onStep({ phase: 'tool', state: 'start', round: 1, name: '<img onerror=x>', args: { q: '<script>' } });
  const row = s._wrap.children[0];
  assert.ok(!/<img/.test(row.innerHTML) && !/<script>/.test(row.innerHTML));
  assert.match(row.innerHTML, /aria-expanded="false"/); assert.match(row.innerHTML, /data-action="toggleAIStep"/);
});

test('S3443/S3444 sumber: wiring ai-chat.js, saklar HTML, build list, sw network-only, CSS tanpa style inline di modul', () => {
  const chat = read('ai-chat.js');
  assert.match(chat, /AIChatSteps\.begin\(box,loading\)/); assert.match(chat, /r\.code==='aborted'/); assert.match(chat, /AIChatSteps\.stop\(\)/);
  assert.match(read('index.html'), /id="sAISteps"/); assert.match(read('app_production.html'), /id="sAISteps"/);
  assert.match(read('scripts/build.js'), /ai-chat-steps-ui\.js/);
  assert.match(read('modules/shared/profil-pengaturan.js'), /aiSteps/);
  assert.match(read('minimal-ui-theme.css'), /\.ai-step-btn\{[^}]*min-height:44px/);
  assert.ok(!/style=/.test(read('modules/ai/ai-chat-steps-ui.js')), 'modul tidak memakai style= inline');
  // POST ke host API AI tidak pernah dicegat service worker (hanya GET same-origin / CDN pin) -> network-only.
  const sw = read('sw.js'); assert.match(sw, /event\.request\.method !== 'GET'\) return/);
});
