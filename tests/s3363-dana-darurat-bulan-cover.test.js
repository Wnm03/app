'use strict';
// S3363 — baris Dana Darurat: bulan ter-cover + kekurangan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/dashboard-hub/dashboard-hub-overview.js'), 'utf8');

function render(dd, annual) {
  const line = { innerHTML: '', classList: { toggle() {} } };
  const ctx = {
    D: { accounts: [] },
    DanaDaruratAI: { currentDD: () => dd },
    fmtFull: (n) => 'Rp ' + n,
    escapeHtml: (s) => String(s),
    document: { getElementById: () => line },
  };
  if (annual !== undefined) ctx.FI = { annualExpense: () => annual };
  vm.createContext(ctx);
  vm.runInContext(src + '\n;this.O = DashboardHubOverview;', ctx);
  ctx.O.renderDanaDarurat();
  return line.innerHTML;
}

test('S3363-1: bulan ter-cover dan kekurangan', () => {
  const h = render({ amount: 1000, saved: 250 }, 1200);
  assert.match(h, /≈ 2\.5 bulan pengeluaran · kurang Rp 750/);
});

test('S3363-2: target tercapai; tanpa data pengeluaran bulan tidak ditampilkan', () => {
  const h = render({ amount: 1000, saved: 1500 }, 0);
  assert.match(h, /tercapai/);
  assert.doesNotMatch(h, /bulan pengeluaran/);
  assert.doesNotThrow(() => render({ amount: 1000, saved: 1 }));
});
