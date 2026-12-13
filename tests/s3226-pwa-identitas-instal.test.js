'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const rd = (f) => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('S3226: manifest punya id yang sama dengan start_url (identitas instal tidak berubah) dan kategori', () => {
  const m = JSON.parse(rd('manifest.json'));
  assert.strictEqual(m.id, m.start_url);
  assert.ok(Array.isArray(m.categories) && m.categories.includes('finance'));
  assert.strictEqual(m.display, 'standalone');
  // S3288: ikon beranda transparan (permintaan pengguna) -> hanya purpose "any"; maskable wajib berlatar penuh.
  assert.ok(m.icons.some((i) => i.purpose === 'any' && i.type === 'image/png' && i.sizes === '512x512'));
  assert.ok(!m.icons.some((i) => i.purpose === 'maskable'));
});

test('S3226: status bar iOS standalone hitam (cocok tema gelap) di index.html dan app_production.html', () => {
  for (const f of ['index.html', 'app_production.html']) {
    assert.match(rd(f), /<meta name="apple-mobile-web-app-status-bar-style" content="black">/, f);
  }
});
