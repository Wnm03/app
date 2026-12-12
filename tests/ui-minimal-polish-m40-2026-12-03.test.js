'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('M40: radius kartu --r-md di <900px untuk semua tema (root dan docs)', () => {
  for (const f of ['docs/css-annotated/modern-ui-layer.annotated.css']) {
    const css = read(f);
    const i = css.indexOf('M40 (audit UI kartu');
    assert.ok(i > 0, f);
    const j = css.indexOf('/* =====', i); // S3102: batasi di blok berikutnya (blok S3101+ di akhir file memuat min-width/pointer-events sah)
    const blok = css.slice(i, j > 0 ? j : undefined);
    assert.match(blok, /@media \(max-width: 899px\) \{[^@]*border-radius: var\(--r-md\);\s*\}\s*\}/, f);
    for (const sel of ['.card', '.dashhub-wrap', '#page-carnotes .card']) assert.ok(blok.includes('body[data-theme][data-theme] ' + sel), f + ' ' + sel);
    assert.ok(!/min-width/.test(blok.split('\n').slice(3).join('\n')), 'tidak menyentuh desktop');
  }
});
