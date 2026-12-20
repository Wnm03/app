'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = p => fs.readFileSync(path.join(root, p), 'utf8');

test('S2391 GROUP_B pin is refreshed to the measured source payload', () => {
  const build = read('scripts/build.js');
  const m = build.match(/const GROUP_B = \[(.*?)\n\];/s);
  assert.ok(m);
  const files = [...m[1].matchAll(/'([^']+\.js)'/g)].map(x => x[1]);
  // S2601: the read-only FinanceAllocationAPI is an intentional additional GROUP_B source.
  // S2612: dashboard-hub-overview.js (Pusat Pantau Beranda, read-only presenter) is an intentional additional GROUP_B source.
  // S3007: purchase-compare-engine.js and purchase-compare-ui.js add the isolated quote comparator and Shop presentation layer.
  // S2918: +1 km-lowering-correction.js (BUG-038)
  // S2925: +2 purchase-reassign-engine.js, purchase-reassign-ui.js
  // S3114: +1 polis-proteksi.js (data polis resmi + modal Polis & Proteksi)
  // S3116: +2 investasi-price-feed.js, investasi-price-view.js (harga investasi otomatis)
  // S3135: +1 link-registry.js (registri tautan; sebelumnya tidak ikut bundle)
  // S3136: +2 Dana Titipan owner movement API/UI modules
  // S3180: +3 renov-modal-engine.js, renov-modal-flow.js, renov-modal-ui.js (porsi modal Renovasi)
  // S3197: -22 modules/shop/* dipindah ke SHOP_FEATURE_SCRIPTS (lazy).
  // S3295: +1 modules/shared/restore-progress.js (eager; dibaca saat boot).
  // S3210: +1 saldo-negatif-alert.js (peringatan akun kas bersaldo minus)
  // S3378: -7 modules/vehicle/ride-*.js dipindah ke RIDE_FEATURE_SCRIPTS (lazy); 358 -> 351.
  // S3386: +1 modules/vehicle/servis-c.js (delete + mark-serviced cluster split from servis.js); 351 -> 352.
  // S3397: -3 modules/finance/financial-audit-*.js dipindah ke FINANCIAL_AUDIT_FEATURE_SCRIPTS (lazy); 352 -> 349.
  // S3434: +2 modules/ai/ai-read-tools.js & ai-tool-loop.js; 349 -> 351.
  // S3435: +1 modules/ai/ai-failover.js; 351 -> 352.
  // S3436: +1 modules/ai/ai-tool-adapters.js; 352 -> 353.
  // S3437: +1 modules/ai/ai-agent-providers.js; 353 -> 354.
  // S3438: +1 modules/ai/ai-write-proposals.js; 354 -> 355.
  // S3439: +1 modules/ai/ai-tool-limits.js; 355 -> 356.
  // S3440: +1 modules/ai/ai-read-tools-extra.js; 356 -> 357.
  // S3443/S3444: +1 modules/ai/ai-chat-steps-ui.js; 357 -> 358.
  // S3441: +1 modules/ai/ai-read-tools-extra2.js; 359 -> 360.
  assert.equal(files.length, 360);
  // S3216: +1 a11y-enhancer.js (judul h1, baris klik dapat difokus keyboard, theme-color mengikuti tema)
  assert.equal(new Set(files).size, files.length);
  assert.ok(files.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0) > 0);
});

test('S2391 stock lookup retains single-pass vehicle-scoped matching', () => {
  const s = require('./helpers/carNotesSource').readServisMain();
  assert.match(s, /findMatchingStockByCatalogId\(catalogId,vehicleId\)/);
  assert.match(s, /_scopedCount\+\+;if\(_scopedCount===1\)_singleScoped=p/);
  assert.match(s, /_scopedCount>1\)return _exactScoped\|\|null/);
  assert.match(s, /findMatchingStockByName\(name,vehicleId\)/);
});

test('S2391 idempotency guard uses a Set index before duplicate rejection', () => {
  const s = require('./helpers/carNotesSource').readServisMain();
  assert.match(s, /const _existingIdempotencyKeys=new Set\(\)/);
  assert.match(s, /_existingIdempotencyKeys\.has/);
  assert.match(s, /Pengerjaan servis yang sama sudah tersimpan/);
});

test('S2391 batch rollback scopes removed logs to the current batch and defers save', () => {
  const s = require('./helpers/carNotesSource').readServisMain();
  assert.match(s, /_rollbackLog\.batchId===batchId/);
  assert.match(s, /_batchDeferSave:true/);
  assert.ok(s.indexOf("save({domain:'servis',financeMutation:") < s.indexOf('for(const entry of results){'));
});
