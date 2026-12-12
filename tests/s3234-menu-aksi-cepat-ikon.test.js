'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const read = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const EMO = /[\u{1F300}-\u{1FAFF}☀-➿⭐✅❌⇄➕]/u;

test('S3234: ikon menu aksi cepat berupa SVG sprite yang valid, tanpa emoji', () => {
  const html = read('index.html');
  const ids = new Set([...html.matchAll(/<symbol id="(i-[a-z-]+)"/g)].map((m) => m[1]));
  const icons = [...html.matchAll(/class="qs-action-icon">([\s\S]*?)<\/div>/g)].map((m) => m[1]);
  assert.ok(icons.length >= 30);
  let svg = 0;
  for (const i of icons) {
    assert.ok(!EMO.test(i), i);
    const m = i.match(/<use href="#(i-[a-z-]+)"/);
    if (m) { svg++; assert.ok(ids.has(m[1]), m[1]); }
  }
  assert.ok(svg >= 30);
  assert.match(read('modern-ui-layer.css'), /\.qs-action-icon > svg \{ width: 24px; height: 24px; fill: none; stroke: currentColor;/);
});

test('S3234: judul seksi menu aksi cepat tanpa emoji', () => {
  const html = read('index.html');
  const re = /class="qs-section-title">([\s\S]*?)<\/div>/g;
  let m, n = 0;
  while ((m = re.exec(html))) { n++; assert.ok(!EMO.test(m[1]), m[1]); }
  assert.ok(n >= 12);
});
