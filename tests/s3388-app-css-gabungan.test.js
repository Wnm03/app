'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { CSS_SOURCES, composeAppCss } = require('../scripts/build-css');

const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('app.css = gabungan 6 CSS sumber dengan urutan kaskade tetap', () => {
  assert.deepStrictEqual(CSS_SOURCES, ['styles.css', 'modern-ui-layer.css', 'minimal-ui-theme.css', 'pwa-ui-layer.css', 'tokens.css', 'text-polish.css']);
  assert.ok(read('app.css') === composeAppCss(), 'app.css basi: jalankan node scripts/build-css.js');
});

test('HTML hanya memuat app.css dan sw.js mem-precache-nya', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const links = [...read(f).matchAll(/<link rel="stylesheet" href="([^"?]+)\?v=\d+">/g)].map((m) => m[1]);
    assert.deepStrictEqual(links, ['app.css'], f);
  }
  const sw = read('sw.js');
  assert.match(sw, /'\.\/app\.css'/);
  for (const f of CSS_SOURCES) assert.ok(!sw.includes(`'./${f}'`), f);
});
