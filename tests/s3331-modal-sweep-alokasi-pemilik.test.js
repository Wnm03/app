'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const src = fs.readFileSync(path.join(__dirname, '..', 'self-test.js'), 'utf8');
const registered = (code, id) => new RegExp(`id:'${id}'`).test(code);

test('investmentOwnerAllocationModal terdaftar di sweep modal', () => {
  assert.ok(registered(src, 'investmentOwnerAllocationModal'));
});

test('kontrol negatif: tanpa entrinya, pemeriksaan gagal', () => {
  assert.ok(!registered(src.split("id:'investmentOwnerAllocationModal'").join(''), 'investmentOwnerAllocationModal'));
});
