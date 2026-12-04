'use strict';
// P3 (S3087): isi LifeOS hanya dirender di tab Insight; visibilitas tetap diterapkan tiap render Hub.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const src = fs.readFileSync(path.resolve(__dirname, '..', 'modules/dashboard-hub/dashboard-hub.js'), 'utf8');

function slice(from, to) { const a = src.indexOf(from); const b = src.indexOf(to, a); assert.ok(a > -1 && b > a, from); return src.slice(a, b); }

test('P3: render() Hub tidak lagi memanggil LifeOSHome.render(), hanya applyVisibility()', () => {
  const body = slice('  render() {\n    // S1920', '    this.renderSection(activeSection);');
  const code = body.replace(/\/\/.*$/gm, '');
  assert.ok(!/LifeOSHome\.render\(/.test(code), 'LifeOSHome.render() masih di render() Hub');
  assert.match(body, /LifeOSHome\.applyVisibility\(\)/);
});

test('P3: renderSection(insight) memanggil LifeOSHome.render() di antrean bertoken', () => {
  const insight = slice("if (tab === 'insight') {", "  render() {");
  assert.match(insight, /LifeOSHome\.render\(\)/);
  assert.ok(insight.indexOf('LifeOSHome.render()') > insight.indexOf('const steps = ['));
});

test('P3: tab ringkasan/fitur/widget tidak menyentuh LifeOS', () => {
  const others = slice("if (tab === 'ringkasan') {", "if (tab === 'insight') {");
  assert.ok(!/LifeOS/.test(others));
});

test('P3: #lifeOSWrap tetap terdaftar sebagai milik tab insight', () => {
  assert.match(src, /insight:\s*\[[^\]]*'lifeOSWrap'/);
});
