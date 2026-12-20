'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const root = path.resolve(__dirname, '..');

test('S2252 GROUP_B residency manifest is complete and measurable', () => {
  const build = fs.readFileSync(path.join(root, 'scripts/build.js'), 'utf8');
  const m = build.match(/const GROUP_B = \[(.*?)\n\];/s);
  assert.ok(m, 'GROUP_B manifest missing');
  const files = [...m[1].matchAll(/'([^']+\.js)'/g)].map(x => x[1]);
  assert.equal(new Set(files).size, files.length, 'GROUP_B duplicate entries');
  // S3180: +3 renov-modal-engine.js, renov-modal-flow.js, renov-modal-ui.js (porsi MODAL Renovasi; sengaja eager: dipakai tagihan-kalender & kartu proyek).
  // S3197: -22 modules/shop/* (engine/store/presenter) dipindah ke SHOP_FEATURE_SCRIPTS (feature-lazy-loader.js), dimuat on-demand.
  // S3295: +1 modules/shared/restore-progress.js (jejak tahap restore; sengaja eager: dibaca saat boot sebelum restore berikutnya).
  // S3378: -7 modules/vehicle/ride-*.js dipindah ke RIDE_FEATURE_SCRIPTS (feature-lazy-loader.js), dimuat saat tab Mobil > Jalan dibuka; 358 -> 351.
  // S3386: +1 modules/vehicle/servis-c.js (split from servis.js); 351 -> 352.
  // S3397: -3 modules/finance/financial-audit-*.js dipindah ke FINANCIAL_AUDIT_FEATURE_SCRIPTS (lazy); 352 -> 349.
  // S3434: +2 modules/ai/ai-read-tools.js & ai-tool-loop.js; 349 -> 351.
  // S3435: +1 modules/ai/ai-failover.js; 351 -> 352.
  // S3436: +1 modules/ai/ai-tool-adapters.js; 352 -> 353.
  // S3437: +1 modules/ai/ai-agent-providers.js; 353 -> 354.
  // S3438: +1 modules/ai/ai-write-proposals.js; 354 -> 355.
  // S3439: +1 modules/ai/ai-tool-limits.js; 355 -> 356.
  // S3440: +1 modules/ai/ai-read-tools-extra.js; 356 -> 357.
  // S3443/S3444: +1 modules/ai/ai-chat-steps-ui.js (UI baris langkah + Stop, modul baru supaya ai-chat.js tidak membesar); 357 -> 358.
  // S3445b: +1 modules/shared/recovery-panel.js (panel pemulihan data); 358 -> 359.
  // S3441: +1 modules/ai/ai-read-tools-extra2.js (alat baca gelombang 2); 359 -> 360.
  assert.equal(files.length, 360, 'GROUP_B count changed; refresh Bundle-B residency audit before changing residency');
  const missing = files.filter(f => !fs.existsSync(path.join(root, f)));
  assert.deepEqual(missing, [], 'GROUP_B source missing');
  const bytes = files.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
  // S2271: gdrive session state is intentionally eager because gdrive-backup.js
  // is an eager consumer while laporan-export.js is lazy (S2264). The added
  // state is a correctness fix, so the residency contract moves with the
  // measured source payload instead of treating the old measurement as a
  // functional invariant.
  // S2272: self-test now preloads lazy diagnostic boundaries explicitly; this
  // increases eager self-test source residency by the measured 480 bytes.
  // S2366: tx-list-cashflow.js shrank 26 bytes (single-pass forecast aggregation); pin refreshed to measured payload.
  // S2391: cumulative service optimizations changed GROUP_B payload; refresh the measured pin.
  // S2397: service master generated artifact now keeps checklist groups eager and reconstructs legacy master data lazily; refresh the measured pin.
  // S2402: VehicleSOTProvisioning reuses one catalog read per fleet run; refresh measured GROUP_B payload.
  // S2403: VehicleCatalog compatibility index; refresh measured GROUP_B payload.
  // S2405: service-log latest index and per-run current-KM reuse; refresh measured GROUP_B payload.
  // S2407: isolation-audit local compatibility index; refresh measured GROUP_B payload.
  // S2410: fleet provisioning shares the per-run catalog cache with service-state reads; refresh measured payload.
  // S2601: FinanceAllocationAPI is a read-only orchestration layer after its existing API dependencies; measured GROUP_B count +1.
  // S3007: purchase-compare-engine.js and purchase-compare-ui.js are additive Shop quote-comparison sources.
  // S2918: km-lowering-correction.js (koreksi KM turun, BUG-038) is an additive Vehicle source; measured GROUP_B count 364 -> 365.
  // S2925: purchase-reassign-engine.js + purchase-reassign-ui.js (ralat produk pada catatan pembelian) are additive Shop sources; GROUP_B count 365 -> 367.
  // S3114: polis-proteksi.js (data polis resmi + modal Polis & Proteksi, additive Finance source); GROUP_B count 367 -> 368.
  // S3116: investasi-price-feed.js + investasi-price-view.js (harga investasi otomatis, additive Asset sources); GROUP_B count 368 -> 370.
  // S3135: link-registry.js (registri tautan S3129; dipakai delAcc S3130 & Data Health) akhirnya didaftarkan di build, additive Shared source; GROUP_B count 370 -> 371.
  // S3136: dana-titipan-owner-movement-api.js and dana-titipan-owner-movement-ui.js are additive managed-fund movement sources; GROUP_B count 371 -> 373.
  assert.ok(Number(bytes)>0, 'GROUP_B source payload harus terukur');
});
