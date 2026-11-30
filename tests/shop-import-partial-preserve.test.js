'use strict';
// #68: PDF/Scan adapters must omit an unrecognized price instead of sending 0.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeCtx(file, commitName, rowsName, targetName) {
  let committed;
  const ctx = loadSource([file], {
    ShopDataIO: { commitShopRows(rows) { committed = rows; return { ok: true, created: 0, updated: rows.length }; } },
    closeModal: () => {}, renderProductList: () => {}, toast: () => {},
  }, [commitName, rowsName, targetName]);
  return { ctx, getCommitted: () => committed };
}

test('PDF import: harga hasil ekstraksi kosong tidak mengirim hargaBeli/hargaJual=0', () => {
  const { ctx, getCommitted } = makeCtx('modules/business/shop-pdf-import-ui.js', 'shopPdfImportUiCommit', '_shopPdfImportRows', '_shopPdfImportTarget');
  ctx._shopPdfImportRows.push({ nama: 'Batu Merapi', kategori: '', harga: '', included: true });
  ctx.shopPdfImportUiCommit();
  assert.equal(Object.hasOwn(getCommitted()[0], 'hargaBeli'), false);
  assert.equal(Object.hasOwn(getCommitted()[0], 'hargaJual'), false);
});

test('Scan import: harga OCR kosong tidak mengirim hargaBeli/hargaJual=0', () => {
  const { ctx, getCommitted } = makeCtx('modules/business/shop-scan-ui.js', 'shopScanUiCommit', '_shopScanRows', '_shopScanTarget');
  ctx._shopScanRows.push({ nama: 'Batu Merapi', kategori: '', harga: '', included: true });
  ctx.shopScanUiCommit();
  assert.equal(Object.hasOwn(getCommitted()[0], 'hargaBeli'), false);
  assert.equal(Object.hasOwn(getCommitted()[0], 'hargaJual'), false);
});
