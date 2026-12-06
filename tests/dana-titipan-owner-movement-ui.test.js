'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
test('owner movement UI is bundled and reachable from both portfolio containers', () => {
  const build = fs.readFileSync(path.join(root, 'scripts/build.js'), 'utf8');
  const render = fs.readFileSync(path.join(root, 'modules/finance/dana-titipan-portfolio-render.js'), 'utf8');
  const ui = fs.readFileSync(path.join(root, 'modules/finance/dana-titipan-owner-movement-ui.js'), 'utf8');
  assert.match(build, /modules\/finance\/dana-titipan-owner-movement-ui\.js/);
  assert.match(render, /DanaTitipanOwnerMovementUI\.open/);
  assert.match(ui, /recordReallocation/);
  assert.match(ui, /recordBorrowingTransfer/);
  assert.match(ui, /recordBorrowingRepayment/);
  assert.match(ui, /titipanOwnerMovementSourceTx/);
});
test('deleting a source expense enters atomic cascade and includes owner movement ledger snapshot', () => {
  const del = fs.readFileSync(path.join(root, 'modules/finance/tx-list-cashflow.js'), 'utf8');
  assert.match(del, /titipanOwnerMovements/);
  assert.match(del, /DanaTitipanOwnerMovementAPI\.onTransactionDeleting\(t\)/);
  assert.match(del, /'titipanBorrowings','titipanOwnerMovements'/);
});

test('linked transfer debt is protected from manual edit/delete in Buku Utang', () => {
  const debt = fs.readFileSync(path.join(root, 'modules/finance/piutang-utang.js'), 'utf8');
  assert.match(debt, /autoTitipanBorrowingId/);
  assert.match(debt, /Utang transfer Dana Titipan tidak bisa dihapus terpisah/);
  assert.match(debt, /Cicilan Dana Titipan/);
});
