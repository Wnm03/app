'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.resolve(__dirname, '..');
function makeCtx(D = {}) {
  const ctx = loadSource(['modules/finance/wealth-target-canonical-writer.js'], { D, sameId: (a, b) => String(a) === String(b) }, ['WealthTargetCanonicalWriter']);
  return { D, w: ctx.WealthTargetCanonicalWriter };
}

test('S3416 writer: ensure, add, dan penolakan non-objek', () => {
  const { D, w } = makeCtx({});
  w.ensure();
  assert.ok(Array.isArray(D.wealthSnapshots) && Array.isArray(D.targets));
  const s = { id: 's1', date: '2026-01-01' }, t = { id: 't1' };
  assert.equal(w.addSnapshot(s), s);
  assert.equal(w.addTarget(t), t);
  assert.throws(() => w.addTarget(null), /object/);
});

test('S3416 writer: sortSnapshots mengurutkan menurut tanggal', () => {
  const { D, w } = makeCtx({ wealthSnapshots: [{ id: 2, date: '2026-03-01' }, { id: 1, date: '2026-01-01' }] });
  w.sortSnapshots();
  assert.equal(D.wealthSnapshots.map(x => x.id).join(), '1,2');
});

test('S3416 writer: remove snapshot by id & target at index', () => {
  const { D, w } = makeCtx({ wealthSnapshots: [{ id: 1 }, { id: 2 }], targets: [{ id: 'a' }, { id: 'b' }] });
  assert.equal(w.removeSnapshotById('1'), 1);
  assert.equal(w.removeSnapshotById('zz'), 0);
  assert.equal(D.wealthSnapshots.length, 1);
  assert.equal(w.removeTargetAt(0).id, 'a');
  assert.equal(w.removeTargetAt(5), null);
  assert.equal(D.targets[0].id, 'b');
});

test('S3416 writer: replace* memulihkan array snapshot persis', () => {
  const { D, w } = makeCtx({});
  const snap = [{ id: 1 }];
  assert.equal(w.replaceTargets(snap), snap);
  assert.equal(D.targets, snap);
  w.replaceSnapshots(null);
  assert.ok(Array.isArray(D.wealthSnapshots) && D.wealthSnapshots.length === 0);
});

test('S3416 gate: tidak ada penulisan langsung D.wealthSnapshots/D.targets di luar writer', () => {
  const re = /\bD\.(wealthSnapshots|targets)\s*(\.push\(|\.unshift\(|\.splice\(|\.sort\(|=[^=>])/;
  const offenders = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js') || /self-test/.test(e.name) || e.name === 'wealth-target-canonical-writer.js') continue;
      fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => { if (re.test(line) && !/^\s*\/\//.test(line)) offenders.push(path.relative(ROOT, p) + ':' + (i + 1)); });
    }
  })(path.join(ROOT, 'modules'));
  assert.equal(offenders.length, 0, offenders.join(', '));
});

test('S3416 build: writer terdaftar di GROUP_A', () => {
  const b = fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8');
  const i = b.indexOf('modules/finance/wealth-target-canonical-writer.js');
  assert.ok(i > b.indexOf('const GROUP_A') && i < b.indexOf('const GROUP_B'));
});
