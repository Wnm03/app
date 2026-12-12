'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/error-handler.js'), 'utf8');

function makeCtx() {
  const store = {}; const listeners = {}; const toasts = [];
  const ctx = {
    console: { error() {}, warn() {} },
    localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
    document: { querySelector: () => ({ getAttribute: () => 'app-bundle-a.min.js?v=3250' }) },
    navigator: {}, toast: m => toasts.push(m), Date, JSON, Math, String, Array,
  };
  ctx.window = ctx;
  ctx.window.addEventListener = (t, f) => { listeners[t] = f; };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { ctx, store, listeners, toasts };
}

test('S3221: error dicatat persisten, dedup dan tanpa URL/path', () => {
  const { ctx, listeners } = makeCtx();
  const e = { message: 'Boom di https://x.test/a.js dan C:\\dir\\f.js', filename: 'https://x.test/app.js', lineno: 7 };
  listeners.error(e); listeners.error(e);
  listeners.unhandledrejection({ reason: new Error('janji gagal') });
  const l = ctx.KWErrorLog.list();
  assert.strictEqual(l.length, 2);
  assert.strictEqual(l[0].n, 2);
  assert.ok(!/https?:|C:\\/.test(l[0].m), 'URL/path disamarkan');
  assert.match(ctx.KWErrorLog.report(), /build 3250.*2 entri/s);
});

test('S3221: ring buffer maksimal 40 entri dan clear menghapus', () => {
  const { ctx, listeners } = makeCtx();
  for (let i = 0; i < 60; i++) listeners.error({ message: 'err ' + i, filename: 'a.js', lineno: i });
  assert.strictEqual(ctx.KWErrorLog.list().length, 40);
  assert.strictEqual(ctx.KWErrorLog.list()[39].m, 'err 59');
  ctx.KWErrorLog.clear();
  assert.strictEqual(ctx.KWErrorLog.list().length, 0);
});

test('S3221: kartu Log Error ada di Pengaturan dan tombol memakai data-action', () => {
  const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
  assert.match(html, /id="cardStgErrorLog"/);
  assert.match(html, /data-action="kwCopyErrorLog"/);
  assert.match(html, /data-action="kwClearErrorLog"/);
});
