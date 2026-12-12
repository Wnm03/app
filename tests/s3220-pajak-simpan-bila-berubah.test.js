'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const s = rd('modules/finance/pajak-pbb-zakat.js');

test('S3220: kalkulator Pajak hanya save() bila input berubah', () => {
  assert.match(s, /if\(_pphUbah\)save\(\)/);
  assert.match(s, /if\(_utangUbah\)save\(\)/);
  assert.match(s, /if\(_pbbUbah\)save\(\)/);
});

test('S3220: sebelum save, nilai tetap ditulis ke D (perilaku data tidak berubah)', () => {
  assert.ok(s.indexOf('D.pajakZakat.pphBrutoBulan=brutoBulan;') < s.indexOf('if(_pphUbah)save()'));
  assert.ok(s.indexOf('pz.utangJT=utangManual;') < s.indexOf('if(_utangUbah)save()'));
});
