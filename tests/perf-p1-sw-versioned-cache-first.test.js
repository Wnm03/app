'use strict';
// P1 (S3086): aset JS/CSS ber-?v=<build aktif> cache-first; selain itu tetap network-first (S1930).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const swSource = fs.readFileSync(path.resolve(__dirname, '..', 'sw.js'), 'utf8');
const VER = swSource.match(/CACHE_NAME\s*=\s*'kw-cache-v(\d+)'/)[1];

function harness(cached, fetchImpl) {
  const listeners = {}; const calls = { fetch: 0, put: 0 };
  const ctx = {
    console, URL, Response,
    self: { location: { origin: 'https://x.test' }, addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } },
    caches: {
      open: async () => ({ put: async () => { calls.put++; }, addAll: async () => {} }),
      keys: async () => [], delete: async () => true,
      match: async (req, o) => { const u = typeof req === 'string' ? req : req.url; return cached[o && o.ignoreSearch ? u.replace(/\?.*$/, '') : u]; },
    },
    fetch: async (...a) => { calls.fetch++; return fetchImpl(...a); },
  };
  vm.runInNewContext(swSource, ctx);
  return { listeners, calls };
}
async function run(h, url) {
  let p;
  h.listeners.fetch({ request: { method: 'GET', url, mode: 'no-cors', headers: { get: () => '' } }, respondWith: (x) => { p = x; } });
  return p;
}
const ok = async () => new Response('net', { status: 200 });

test('P1: JS ber-?v= build aktif dengan cache hit -> tanpa fetch jaringan', async () => {
  const u = `https://x.test/app-bundle-a.min.js?v=${VER}`;
  const h = harness({ [u]: new Response('cached', { status: 200 }) }, ok);
  const r = await run(h, u);
  assert.equal(await r.text(), 'cached');
  assert.equal(h.calls.fetch, 0);
});
test('P1: ?v= build aktif tetapi cache miss -> network-first no-cache lalu simpan', async () => {
  const u = `https://x.test/app-bundle-a.min.js?v=${VER}`;
  const h = harness({}, async (req, o) => { assert.equal(o.cache, 'no-cache'); return new Response('net', { status: 200 }); });
  assert.equal(await (await run(h, u)).text(), 'net');
  assert.equal(h.calls.fetch, 1);
  await new Promise((r) => setImmediate(r));
  assert.equal(h.calls.put, 1);
});
test('P1: ?v= versi lain atau tanpa ?v= tetap network-first walau ada cache', async () => {
  for (const u of ['https://x.test/app-bundle-a.min.js?v=1', 'https://x.test/app-bundle-a.min.js']) {
    const h = harness({ [u]: new Response('cached', { status: 200 }) }, ok);
    assert.equal(await (await run(h, u)).text(), 'net', u);
    assert.equal(h.calls.fetch, 1);
  }
});
test('P1: aset non-JS/CSS ber-?v= (json/svg) tidak ikut cache-first', async () => {
  const u = `https://x.test/manifest.json?v=${VER}`;
  const h = harness({ [u]: new Response('cached', { status: 200 }) }, ok);
  assert.equal(await (await run(h, u)).text(), 'net');
});
test('P1: offline + cache miss tetap 503; offline + hit ignoreSearch tetap terlayani', async () => {
  const off = async () => { throw new Error('offline'); };
  const u = `https://x.test/styles.css?v=${VER}`;
  assert.equal((await run(harness({}, off), u)).status, 503);
  assert.equal(await (await run(harness({ 'https://x.test/styles.css': new Response('pre', { status: 200 }) }, off), u)).text(), 'pre');
});
