'use strict';
// S18-DASH-01 (harness h12/h12b): wrapper Insight yang disembunyikan 'empty' harus dibuka lagi saat body terisi.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const SRC = fs.readFileSync(path.join(__dirname, '..', 'modules/dashboard-hub/dashboard-insight-dedup.js'), 'utf8');

function mkWrap(id, text) {
  const body = { textContent: text };
  const attrs = {};
  return {
    id, hidden: false, dataset: {}, _body: body, _attrs: attrs,
    querySelector: (sel) => (sel === '.card-collapse-body' ? body : null),
    setAttribute: (k, v) => { attrs[k] = v; }, removeAttribute: (k) => { delete attrs[k]; },
  };
}
function setup(texts) {
  const els = {};
  Object.entries(texts).forEach(([id, t]) => { els[id] = mkWrap(id, t); });
  const document = {
    getElementById: (i) => els[i] || null, querySelector: () => null, querySelectorAll: () => [], documentElement: { dataset: {} },
    addEventListener() {}, readyState: 'complete',
  };
  const sandbox = { console: { warn() {}, error() {} }, setTimeout(fn) { fn(); return 1; }, clearTimeout() {}, requestAnimationFrame(fn) { fn(); }, window: {}, document };
  vm.runInNewContext(SRC, sandbox);
  return { D: sandbox.window.DashboardInsightDedup, els };
}

test('S18-DASH-01: kosong dulu, terisi kemudian -> wrapper dibuka lagi & flag dibersihkan', () => {
  const { D, els } = setup({ crossInsightWrap: '' });
  D.run();
  assert.strictEqual(els.crossInsightWrap.hidden, true, 'awal: kosong -> disembunyikan');
  assert.strictEqual(els.crossInsightWrap.dataset.dashboardDedupReason, 'empty');
  els.crossInsightWrap._body.textContent = 'Insight baru: pengeluaran makan naik minggu ini';
  D.run();
  assert.strictEqual(els.crossInsightWrap.hidden, false, 'terisi -> tampil lagi');
  assert.strictEqual(els.crossInsightWrap.dataset.dashboardDedupHidden, undefined);
  assert.strictEqual(els.crossInsightWrap.dataset.dashboardDedupReason, undefined);
  assert.strictEqual(els.crossInsightWrap._attrs['aria-hidden'], undefined);
});

test('S18-DASH-01: wrapper yang masih kosong tetap tersembunyi setelah run ulang', () => {
  const { D, els } = setup({ crossInsightWrap: '' });
  D.run(); D.run();
  assert.strictEqual(els.crossInsightWrap.hidden, true);
  assert.strictEqual(els.crossInsightWrap.dataset.dashboardDedupReason, 'empty');
});

test('S18-DASH-01: wrapper tersembunyi karena duplikat/role TIDAK dibuka oleh restoreFilled()', () => {
  const same = 'Budget makan naik dua puluh persen bulan ini perlu dievaluasi';
  const { D, els } = setup({ crossBriefWrap: same, crossInsightWrap: same });
  D.run();
  assert.strictEqual(els.crossInsightWrap.hidden, true, 'duplikat disembunyikan');
  assert.ok(/^duplicate-of:/.test(els.crossInsightWrap.dataset.dashboardDedupReason));
  D.run(); // run ulang: duplikat tetap tersembunyi (bukan dibuka karena "terisi")
  assert.strictEqual(els.crossInsightWrap.hidden, true);
  els.crossBriefWrap.dataset.dashboardRoleHidden = '1'; els.crossBriefWrap.dataset.dashboardDedupHidden = '1'; els.crossBriefWrap.dataset.dashboardDedupReason = 'out-of-scope:keuangan'; els.crossBriefWrap.hidden = true;
  assert.deepStrictEqual(Array.from(D.restoreFilled()), []);
  assert.strictEqual(els.crossBriefWrap.hidden, true, 'role-hidden tidak disentuh');
});
