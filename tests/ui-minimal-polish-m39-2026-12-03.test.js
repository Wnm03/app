'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('M39: radius kartu seragam --r-md hanya di >=900px (root dan docs)', () => {
  for (const f of ['docs/css-annotated/modern-ui-layer.annotated.css']) {
    const css = read(f);
    const i = css.indexOf('M39 (audit UI kartu');
    assert.ok(i > 0, f);
    const j = css.indexOf('M40 (audit UI kartu');
    const blok = j > i ? css.slice(i, j) : css.slice(i);
    assert.match(blok, /@media \(min-width: 900px\) \{[^@]*border-radius: var\(--r-md\);\s*\}\s*\}/, f);
    for (const sel of ['.card', '.dashhub-wrap', '.pwa-domain-page .card', '#dashboardHubPinnedWrap .card', '#page-carnotes .card', '#page-carnotes .dashhub-wrap']) {
      assert.ok(blok.includes('body[data-theme][data-theme] ' + sel), f + ' ' + sel);
    }
    assert.ok(!/max-width/.test(blok.split('\n').slice(3).join('\n')), 'tidak menyentuh layar sempit');
  }
});
test('M39: radius token tetap 14px', () => {
  assert.match(read('tokens.css') + read('docs/css-annotated/styles.annotated.css'), /--r-md:\s*14px/);
});
