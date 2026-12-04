'use strict';
// S3088: gate audit-version-reuse — versi sama + isi aset runtime berbeda harus GAGAL.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { compare, main } = require('../scripts/audit-version-reuse.js');

function mk(ver, files) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'kwvr-'));
  fs.writeFileSync(path.join(d, 'sw.js'), `const CACHE_NAME = 'kw-cache-v${ver}';\n`);
  for (const [f, c] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(d, f)), { recursive: true }); fs.writeFileSync(path.join(d, f), c); }
  return d;
}
const quiet = (fn) => { const l = console.log, e = console.error; console.log = console.error = () => {}; try { return fn(); } finally { console.log = l; console.error = e; } };

test('versi sama + JS berubah -> terdeteksi', () => {
  const r = compare(mk(3000, { 'app.min.js': 'a' }), mk(3000, { 'app.min.js': 'b' }));
  assert.equal(r.sameVersion, true);
  assert.deepEqual(r.changed, ['~ app.min.js']);
});
test('versi sama + file ditambah/dihapus -> terdeteksi', () => {
  const r = compare(mk(3000, { 'a.js': '1', 'modules/x.css': '1' }), mk(3000, { 'a.js': '1', 'modules/y.css': '1' }));
  assert.deepEqual(r.changed, ['+ modules/y.css', '- modules/x.css']);
});
test('versi naik + isi berubah -> sah', () => {
  const r = compare(mk(3000, { 'a.js': '1' }), mk(3001, { 'a.js': '2' }));
  assert.equal(r.sameVersion, false);
});
test('tests/, docs/, scripts/ dan non-JS/CSS diabaikan', () => {
  const r = compare(mk(3000, { 'a.js': '1', 'tests/t.js': '1', 'docs/d.js': '1', 'x.md': '1' }), mk(3000, { 'a.js': '1', 'tests/t.js': '2', 'docs/d.js': '2', 'x.md': '2' }));
  assert.deepEqual(r.changed, []);
});
test('main: tanpa baseline = SKIP exit 0; baseline identik exit 0', () => {
  assert.equal(quiet(() => main([], {})), 0);
  const root = path.resolve(__dirname, '..');
  assert.equal(quiet(() => main(['--baseline', root], {})), 0);
});
