'use strict';
// S3318 — tiga perapian ringan hasil uji Chromium dengan backup nyata:
//   butir 2: kartu "Perlu Perhatian" hanya di tab Ringkasan Beranda,
//   butir 4: hero Shop (3 pintasan) hanya di tab Kasir,
//   butir 6b: "Pengaturan Referensi" sekali saja, di dalam tab Zakat (isinya harga emas, nisab, zakat fitrah; sebelumnya di luar semua tab).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

test('S3318 butir 2: applySectionTab mengikat #dashHubAttentionWrap ke tab ringkasan tanpa menyentuh style.display', () => {
  const src = read('modules/dashboard-hub/dashboard-hub.js');
  const i = src.indexOf("getElementById('dashHubAttentionWrap')", src.indexOf('applySectionTab(tab)'));
  assert.ok(i > 0, 'blok Perlu Perhatian di applySectionTab hilang');
  const blk = src.slice(i - 80, i + 200);
  assert.match(blk, /classList\.toggle\('u-dnone', tab !== 'ringkasan'\)/);
  assert.doesNotMatch(blk, /style\.display/);
});

test('S3318 butir 4: hero Shop punya id dan disembunyikan di tab selain kasir (class + inline)', () => {
  const html = read('index.html');
  assert.equal((html.match(/id="shopDomainHero"/g) || []).length, 1);
  const js = read('modules/shop/cobek-io.js');
  assert.match(js, /getElementById\('shopDomainHero'\)/);
  assert.match(js, /classList\.toggle\('u-dnone',t!=='kasir'\)/);
  assert.match(js, /style\.display=\(t==='kasir'\)\?'':'none'/);
});

test('S3318 butir 6b: Pengaturan Referensi tepat satu kartu dan berada di dalam #pajakTab-zakat', () => {
  const html = read('index.html');
  const cards = html.match(/<span class="card-title u-mb0">[^<]*<svg[^>]*><use href="#i-settings"\/><\/svg> Pengaturan Referensi<\/span>/g) || [];
  assert.equal(cards.length, 1);
  const a = html.indexOf('id="pajakTab-zakat"');
  const b = html.indexOf('id="pajakTab-pajak"');
  const c = html.indexOf('> Pengaturan Referensi</span>');
  assert.ok(a > 0 && b > a && c > a && c < b, 'kartu harus di antara awal pajakTab-zakat dan awal pajakTab-pajak');
  for (const id of ['pzHargaEmas', 'pzNisabBulan', 'pzFitrahJiwa', 'refAiCheckBtn', 'refCheckedNote', 'refCheckReminder']) {
    assert.equal((html.match(new RegExp('id="' + id + '"', 'g')) || []).length, 1, id);
  }
});
