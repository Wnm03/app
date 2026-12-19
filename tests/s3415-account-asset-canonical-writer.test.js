'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.resolve(__dirname, '..');
function makeCtx(D = {}) {
  const ctx = loadSource(['modules/asset/account-asset-canonical-writer.js'], { D, sameId: (a, b) => String(a) === String(b) }, ['AccountAssetCanonicalWriter']);
  return { D, w: ctx.AccountAssetCanonicalWriter };
}

test('S3415 writer: ensure menyiapkan accounts & assets', () => {
  const { D, w } = makeCtx({});
  w.ensure();
  assert.ok(Array.isArray(D.accounts) && Array.isArray(D.assets));
});

test('S3415 writer: add menjaga identitas baris dan menolak non-objek', () => {
  const { D, w } = makeCtx({});
  const acc = { id: 'a1' }, as = { id: 's1' };
  assert.equal(w.addAccount(acc), acc);
  assert.equal(w.addAsset(as), as);
  assert.equal(D.accounts[0], acc);
  assert.equal(D.assets[0], as);
  assert.throws(() => w.addAsset(null), /object/);
});

test('S3415 writer: removeAccountAt & removeAssetById', () => {
  const { D, w } = makeCtx({ accounts: [{ id: 'a1' }, { id: 'a2' }], assets: [{ id: 1 }, { id: 2 }] });
  assert.equal(w.removeAccountAt(0).id, 'a1');
  assert.equal(w.removeAccountAt(9), null);
  assert.equal(D.accounts.map(x => x.id).join(), 'a2');
  assert.equal(w.removeAssetById('1'), 1);
  assert.equal(w.removeAssetById('x'), 0);
  assert.equal(D.assets.map(x => x.id).join(), '2');
});

test('S3415 writer: replace* memulihkan array snapshot persis & menormalkan non-array', () => {
  const { D, w } = makeCtx({});
  const snap = [{ id: 'a1' }];
  assert.equal(w.replaceAccounts(snap), snap);
  assert.equal(D.accounts, snap);
  w.replaceAssets(null);
  assert.ok(Array.isArray(D.assets) && D.assets.length === 0);
});

// Gate regresi: tidak boleh ada penulisan tingkat-koleksi langsung ke D.accounts / D.assets
// di luar writer kanonik (self-test dikecualikan).
test('S3415 gate: tidak ada penulisan langsung D.accounts/D.assets di luar writer', () => {
  const re = /\bD\.(accounts|assets)\s*(\.push\(|\.unshift\(|\.splice\(|=[^=>])/;
  const offenders = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js') || /self-test/.test(e.name) || e.name === 'account-asset-canonical-writer.js') continue;
      fs.readFileSync(p, 'utf8').split('\n').forEach((line, i) => { if (re.test(line) && !/^\s*\/\//.test(line)) offenders.push(path.relative(ROOT, p) + ':' + (i + 1)); });
    }
  })(path.join(ROOT, 'modules'));
  assert.deepEqual(offenders, []);
});

// Gate regresi: jalur ganda (fallback tulis langsung) untuk transaksi tidak boleh kembali.
// Catatan: fallback pemulihan snapshot (rollback) & stok produk SENGAJA dipertahankan — ProductRepository dimuat lazy (feature-lazy-loader).
test('S3415 gate: tidak ada fallback tulis langsung D.transactions (FinanceTxSOT selalu di bundle A)', () => {
  const fb = [/else\s*\{\s*if\(!Array\.isArray\(D\.transactions\)\)/];
  const offenders = [];
  (function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { walk(p); continue; }
      if (!e.name.endsWith('.js') || /self-test/.test(e.name)) continue;
      const s = fs.readFileSync(p, 'utf8');
      for (const r of fb) if (r.test(s)) offenders.push(path.relative(ROOT, p) + ' ~ ' + r);
    }
  })(path.join(ROOT, 'modules'));
  assert.deepEqual(offenders, []);
});

test('S3415 build: writer terdaftar di GROUP_A sebelum modul pemakai', () => {
  const b = fs.readFileSync(path.join(ROOT, 'scripts/build.js'), 'utf8');
  const a = b.indexOf('const GROUP_A'), g = b.indexOf('const GROUP_B');
  const i = b.indexOf('modules/asset/account-asset-canonical-writer.js');
  assert.ok(i > a && i < g, 'writer harus di GROUP_A');
});
