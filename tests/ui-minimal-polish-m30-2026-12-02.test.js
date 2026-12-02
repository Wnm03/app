'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'modules/finance/dana-titipan-portfolio-render.js'), 'utf8');

test('M30: skeleton Dana Titipan hanya untuk render pertama (kontainer kosong); render ulang langsung (tanpa layout shift)', () => {
  assert.ok(src.includes("if (typeof requestAnimationFrame === 'function' && !el.firstElementChild) {"));
  assert.ok(src.includes('requestAnimationFrame(() => this._renderNow(el));'));
  assert.ok(/\/\/ M30 \(rollback:/.test(src));
});

test('M30: renderInto tetap sinkron tanpa rAF dan saat kontainer sudah berisi; id/handler tidak berubah', () => {
  assert.ok(src.includes('renderInto(containerId) {'));
  const body = src.slice(src.indexOf('renderInto(containerId) {'));
  const fn = body.slice(0, body.indexOf('\n  },'));
  assert.ok(fn.trim().endsWith('this._renderNow(el);'));
  assert.ok(fn.includes('titipan-skeleton-row'));
});
