'use strict';
// tests/s3294-sheets-ringkasan-locale.test.js
// Tab Ringkasan di Google Sheets berlokal Indonesia menampilkan #ERROR! ("Error mengurai formula"): rumus berkoma ditolak, locale koma-desimal butuh ";".
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');
const ctx = loadSource(['sheets-schema.js'], {}, ['sheetsLocalizeFormula', 'sheetsFormulaSepForLocale', 'sheetsBuildSummaryValues', 'SHEETS_MODULES']);

test('S3294: pemisah rumus mengikuti locale', () => {
  assert.equal(ctx.sheetsFormulaSepForLocale('id_ID'), ';');
  assert.equal(ctx.sheetsFormulaSepForLocale('de_DE'), ';');
  assert.equal(ctx.sheetsFormulaSepForLocale('en_US'), ',');
  assert.equal(ctx.sheetsFormulaSepForLocale(''), ',');
  assert.equal(ctx.sheetsFormulaSepForLocale(undefined), ',');
});

test('S3294: koma di luar tanda kutip diganti, isi teks dan non-rumus tidak', () => {
  assert.equal(ctx.sheetsLocalizeFormula('=IFERROR(SUMIF(t!C2:C,"expense, x",t!D2:D),0)', ';'), '=IFERROR(SUMIF(t!C2:C;"expense, x";t!D2:D);0)');
  assert.equal(ctx.sheetsLocalizeFormula('=HYPERLINK("#gid=5","transactions")', ';'), '=HYPERLINK("#gid=5";"transactions")');
  assert.equal(ctx.sheetsLocalizeFormula('Total, pengeluaran', ';'), 'Total, pengeluaran');
  assert.equal(ctx.sheetsLocalizeFormula('=SUM(a,b)', ','), '=SUM(a,b)');
});

test('S3294: ringkasan locale id tidak punya koma pemisah di rumus mana pun; locale en tetap seperti semula', () => {
  const tabIds = {}; ctx.SHEETS_MODULES.forEach((m, i) => { tabIds[m] = 100 + i; });
  const id = ctx.sheetsBuildSummaryValues(tabIds, 'X', '-', ';');
  const en = ctx.sheetsBuildSummaryValues(tabIds, 'X', '-', ',');
  const noQuote = (f) => f.replace(/"[^"]*"/g, '');
  let n = 0;
  id.forEach((r) => r.forEach((c) => { if (typeof c === 'string' && c.startsWith('=')) { n++; assert.equal(noQuote(c).includes(','), false, c); } }));
  assert.ok(n >= 40);
  assert.deepEqual(ctx.sheetsBuildSummaryValues(tabIds, 'X', '-'), en, 'tanpa sep = perilaku lama (koma)');
  assert.ok(en.some((r) => r.some((c) => typeof c === 'string' && /^=IFERROR\(SUMIF\(.*,"expense",/.test(c))));
});

test('S3294: sheetsWriteSummary membaca locale spreadsheet sebelum membangun nilai', () => {
  const s = fs.readFileSync(path.join(__dirname, '..', 'sheets-sync.js'), 'utf8');
  const i = s.indexOf('async function sheetsWriteSummary');
  const b = s.slice(i, i + 2200);
  assert.ok(b.indexOf('properties.locale') > 0 && b.indexOf('properties.locale') < b.indexOf('sheetsBuildSummaryValues('));
  assert.match(b, /sheetsBuildSummaryValues\(tabIds,[^)]*,sep\)/);
});
