'use strict';
// S3278 — menu ➕: Pengeluaran (paling sering) di atas Pemasukan.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
test('S3278: Pengeluaran sebelum Pemasukan di navFabFallbackMenu', () => {
  const m = html.match(/id="navFabFallbackMenu"[\s\S]*?<\/div>/)[0];
  assert.ok(m.indexOf('navQuickOpenExpense') < m.indexOf('navQuickOpenIncome'));
  assert.ok(m.indexOf('navQuickOpenIncome') < m.indexOf('navQuickOpenBbm'));
});
