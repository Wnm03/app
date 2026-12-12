'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/modules-calc.js'), 'utf8');

test('S3217: fallback _calcTxDateMs mem-parse YYYY-MM-DD sebagai tanggal lokal', () => {
  const m = src.match(/function _calcTxDateMs\(t\)\{[\s\S]*?\n\}\nconst FI=/);
  assert.ok(m, 'fungsi _calcTxDateMs ada');
  assert.ok(/new Date\(Number\(m\[1\]\),Number\(m\[2\]\)-1,Number\(m\[3\]\)\)/.test(m[0]), 'parse lokal');
  const fn = new Function(m[0].replace(/\nconst FI=$/, '') + '; return _calcTxDateMs;')();
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  const today = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  const ms = fn({ date: today });
  assert.strictEqual(new Date(ms).getHours(), 0);
  assert.ok(ms <= Date.now(), 'hari ini tidak dianggap masa depan');
});
