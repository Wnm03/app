'use strict';
// S3362 — satu baris Dana Darurat (terkumpul/target) di tab Ringkasan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

function load(dd, accounts) {
  const set = new Set(['u-dnone']);
  const line = { innerHTML: '', classList: { toggle: (c, on) => (on ? set.add(c) : set.delete(c)) } };
  const ctx = {
    D: { accounts: accounts || [] },
    DanaDaruratAI: { currentDD: () => dd },
    recalcAccBalance: () => 750,
    fmtFull: (n) => 'Rp ' + n,
    escapeHtml: (s) => String(s),
    document: { getElementById: (id) => (id === 'dashHubDanaDaruratLine' ? line : null) },
  };
  vm.createContext(ctx);
  vm.runInContext(read('modules/dashboard-hub/dashboard-hub-overview.js') + '\n;this.O = DashboardHubOverview;', ctx);
  ctx.O.renderTiles();
  return { line, hidden: () => set.has('u-dnone') };
}

test('S3362-1: saldo manual -> terkumpul/target/persen', () => {
  const r = load({ amount: 1000, saved: 250 });
  assert.strictEqual(r.hidden(), false);
  assert.match(r.line.innerHTML, /25%/);
  assert.match(r.line.innerHTML, /Rp 250 \/ Rp 1000/);
});

test('S3362-2: target tertaut akun memakai saldo akun', () => {
  const r = load({ amount: 1000, saved: 1, accountId: 'a' }, [{ id: 'a' }]);
  assert.match(r.line.innerHTML, /Rp 750 \/ Rp 1000/);
});

test('S3362-3: tanpa target / nominal 0 -> baris disembunyikan', () => {
  assert.strictEqual(load(null).hidden(), true);
  assert.strictEqual(load({ amount: 0, saved: 5 }).hidden(), true);
});

test('S3362-4: elemen ada di kedua HTML, di dalam wadah tab Ringkasan', () => {
  for (const f of ['index.html', 'app_production.html']) {
    assert.match(read(f), /id="dashHubOverviewWrap">\s*<div class="dhb-ov-title">[^<]*<\/div>\s*<div [^>]*id="dashHubDanaDaruratLine"/);
  }
});
