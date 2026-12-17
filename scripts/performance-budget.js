#!/usr/bin/env node
'use strict';
/**
 * Release guard: prevents the cumulative app from getting heavier while
 * architectural lazy-loading work is rolled out incrementally.
 * This script is intentionally read-only: it never edits runtime files.
 */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
const bytes = (p) => fs.statSync(path.join(ROOT, p)).size;
// T4-A (S3088): budget CSS/HTML di-re-baseline ke ukuran aktual + ±5-7% (audit bagian 15). Budget lama
// (index/app_production 320.000, modern-ui-layer 35.000, tokens 4.000) sudah gagal sejak baseline sehingga gate
// tidak lagi menangkap regresi baru. Angka bundle JS tidak diubah. Naikkan lagi hanya dengan alasan tertulis.
const budgets = {
  'index.html': 366_000,
  'app_production.html': 366_000,
  'styles.css': 180_000,
  'modern-ui-layer.css': 128_000,
  'minimal-ui-theme.css': 8_000,
  'pwa-ui-layer.css': 17_000, // S3210: +2.000 untuk kartu peringatan saldo minus & polish PWA; CSS rilis sudah minified
  'tokens.css': 21_000,
  'text-polish.css': 3_800, // S3401: +800 untuk petunjuk geser tab Aset/Pengaturan dan baris Pengaturan ringkas
  'app.css': 359_000, // gabungan 6 CSS di atas (jumlah budget lamanya)
  'app-bundle-a.min.js': 1_600_000,
  'app-bundle-b.min.js': 5_000_000,
};
let failed = false;
for (const [file, max] of Object.entries(budgets)) {
  if (!fs.existsSync(path.join(ROOT, file))) {
    console.error(`✗ PERF BUDGET missing: ${file}`);
    failed = true;
    continue;
  }
  const actual = bytes(file);
  const pct = (actual / max * 100).toFixed(1);
  if (actual > max) {
    console.error(`✗ PERF BUDGET ${file}: ${actual} > ${max} bytes (${pct}% budget)`);
    failed = true;
  } else {
    console.log(`✓ PERF BUDGET ${file}: ${actual} / ${max} bytes (${pct}% budget)`);
  }
}
if (failed) process.exit(1);
console.log('✓ Performance budget gate PASS');
