'use strict';
// S3089 PERF: _a11yEnhanceStructure tidak boleh lagi memindai dokumen per kontrol ber-id (O(kontrol x DOM)); satu Set label[for] per pass.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shared/a11y-action-controls.js'), 'utf8');
const start = src.indexOf('function _a11yEnhanceStructure');
const end = src.indexOf('function _installActionControlA11y');
const body = src.slice(start, end);
test('S3089: tidak ada document.querySelector label[for] di dalam loop kontrol', () => {
  assert.ok(start > 0 && end > start);
  assert.ok(!/document\.querySelector\(\s*'label\[for="'/.test(body));
});
test('S3089: label[for] dikumpulkan sekali (malas) ke Set lalu dicek lewat has(el.id)', () => {
  assert.ok(/_lblFor\s*=\s*new Set\(\)/.test(body));
  assert.ok((body.match(/lbs=document\.querySelectorAll\('label\[for\]'\)/g) || []).length === 1);
  assert.ok(/_lblFor\.has\(el\.id\)/.test(body));
});
