'use strict';
// S3284: tampilan Google Sheets rapi & profesional (header, lebar, format angka, filter, warna tab, tab Ringkasan).
// Hanya format; isi sel/urutan kolom tidak berubah.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const root = path.resolve(__dirname, '..');

function load(over) {
  const calls = [];
  const toasts = [];
  const ctx = Object.assign({
    console, Promise, setTimeout, JSON, Date,
    D: { profile: { nama: 'W' }, googleSheets: { spreadsheetId: 'ss1', lastSync: '2026-11-20T00:00:00Z' }, transactions: [{ id: 'a1', type: 'expense', amount: 1000, date: '2026-12-01' }], bbmLogs: [], servisLogs: [], kmLogs: [], partsStock: [], products: [], cobek: [], bills: [], targets: [], eduFunds: [], workDays: [], simList: [], tukangWorkers: [], tukangAbsensi: [], gajiMingguanHistory: [] },
    _saveGuards: {}, gdriveAccessToken: 'tok', toast: (m) => toasts.push(m), save() {}, renderSheetsSettings() {}, askConfirm: async () => true,
    _gdriveLocalDataLooksEmpty: () => false, gdriveResetTokenState() {},
  }, over || {});
  vm.createContext(ctx);
  const mod = { tabs: null, failBatch: false };
  ctx.fetch = async (url, opts) => {
    const body = opts && opts.body ? JSON.parse(opts.body) : null;
    calls.push({ url, body, method: (opts && opts.method) || 'GET' });
    const ok = (j) => ({ ok: true, status: 200, json: async () => j, text: async () => '' });
    if (/values:batchGet/.test(url)) return ok({ valueRanges: [] });
    if (/values:batchUpdate/.test(url)) return ok({});
    if (/:batchUpdate$/.test(url)) {
      if (mod.failBatch && body.requests.some((r) => r.repeatCell || r.addBanding)) return { ok: false, status: 400, json: async () => ({}), text: async () => 'boom' };
      const replies = body.requests.map((r) => r.addSheet ? { addSheet: { properties: { title: r.addSheet.properties.title, sheetId: 100 + calls.length, gridProperties: { rowCount: 1000 } } } } : {});
      return ok({ replies });
    }
    if (/fields=sheets\(properties\.sheetId,bandedRanges/.test(url)) return ok({ sheets: (mod.tabs || []).map((t) => ({ properties: { sheetId: t.sheetId }, bandedRanges: t.bands ? t.bands.map((b) => ({ bandedRangeId: b })) : undefined })) });
    if (/spreadsheets\/ss1\?fields=sheets\.properties/.test(url)) return ok({ sheets: (mod.tabs || []).map((t) => ({ properties: { title: t.title, sheetId: t.sheetId, gridProperties: { rowCount: 1000 } } })) });
    return ok({});
  };
  vm.runInContext(fs.readFileSync(path.join(root, 'sheets-schema.js'), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(root, 'sheets-sync.js'), 'utf8'), ctx);
  return { ctx, calls, toasts, mod };
}
const run = (ctx, code) => vm.runInContext(code, ctx);
const jj = (x) => JSON.parse(JSON.stringify(x));

test('S3284: format tab modul — header, freeze, filter, banding, lebar & format angka', () => {
  const { ctx } = load();
  const mods = jj(run(ctx, 'SHEETS_MODULES'));
  assert.equal(mods.length, 15);
  mods.forEach((m) => {
    const header = jj(run(ctx, `sheetsHeaderFor(${JSON.stringify(m)})`));
    const reqs = jj(run(ctx, `sheetsBuildFormatRequests(${JSON.stringify(m)},7,[])`));
    const up = reqs.find((r) => r.updateSheetProperties).updateSheetProperties;
    assert.equal(up.properties.gridProperties.frozenRowCount, 1, m);
    assert.equal(up.properties.gridProperties.frozenColumnCount, 1, m);
    assert.ok(up.properties.tabColorStyle, m);
    const f = reqs.find((r) => r.setBasicFilter).setBasicFilter.filter.range;
    assert.equal(f.endColumnIndex, header.length, m + ' filter mencakup semua kolom');
    assert.ok(reqs.some((r) => r.addBanding), m);
    const widths = reqs.filter((r) => r.updateDimensionProperties && r.updateDimensionProperties.range.dimension === 'COLUMNS');
    assert.equal(widths.length, header.length, m + ' lebar tiap kolom');
    const note = reqs.find((r) => r.updateCells).updateCells.rows[0].values;
    assert.equal(note.length, header.length, m + ' catatan header');
    reqs.forEach((r) => { if (r.repeatCell) assert.ok(r.repeatCell.range.endColumnIndex <= header.length, m); });
  });
});

test('S3284: kolom nominal berformat #,##0, tanggal terpusat, id abu-abu; banding lama dihapus lebih dulu', () => {
  const { ctx } = load();
  const reqs = jj(run(ctx, `sheetsBuildFormatRequests('transactions',3,[11,12])`));
  assert.deepEqual(reqs.slice(0, 2).map((r) => r.deleteBanding.bandedRangeId), [11, 12]);
  const cols = jj(run(ctx, `sheetsColumnsFor('transactions')`));
  const iAmt = cols.findIndex((c) => c.key === 'amount');
  const iDate = cols.findIndex((c) => c.key === 'date');
  const cell = (i) => reqs.find((r) => r.repeatCell && r.repeatCell.range.startColumnIndex === i && r.repeatCell.range.startRowIndex === 1 && r.repeatCell.range.endColumnIndex === i + 1).repeatCell.cell.userEnteredFormat;
  assert.equal(cell(iAmt).numberFormat.pattern, '#,##0');
  assert.equal(cell(iAmt).horizontalAlignment, 'RIGHT');
  assert.equal(cell(iDate).horizontalAlignment, 'CENTER');
  assert.equal(cols[0].kind, 'id');
  assert.ok(cell(0).textFormat);
  assert.equal(cols[iAmt].kind, 'money');
  assert.equal(jj(run(ctx, `sheetsColumnsFor('bbmLogs')`)).find((c) => c.key === 'liter').kind, 'decimal');
  assert.equal(jj(run(ctx, `sheetsColumnsFor('tukangAbsensi')`))[2].kind, 'json');
});

test('S3284: ringkasan — rumus merujuk kolom yang benar, tautan tab, selisih', () => {
  const { ctx } = load();
  const ids = {}; jj(run(ctx, 'SHEETS_MODULES')).forEach((m, i) => { ids[m] = 10 + i; });
  const rows = jj(run(ctx, `sheetsBuildSummaryValues(${JSON.stringify(ids)},'W','13 Des 2026')`));
  assert.ok(rows.every((r) => r.length === 5));
  assert.equal(rows[0][0], 'Ringkasan Data Keluarga W');
  const hdr = rows[4]; assert.equal(hdr[0], 'Modul');
  const tr = rows[5];
  assert.equal(tr[0], '=HYPERLINK("#gid=10","transactions")');
  assert.equal(tr[2], '=COUNTA(transactions!A2:A)');
  assert.equal(tr[3], '=IFERROR(SUMIF(transactions!C2:C,"expense",transactions!D2:D),0)');
  const flat = JSON.stringify(rows);
  assert.ok(flat.includes('SUMPRODUCT(partsStock!F2:F,partsStock!I2:I)'));
  assert.ok(flat.includes('SUM(bbmLogs!H2:H)'));
  assert.ok(!flat.includes(';'), 'pemisah argumen harus koma (API selalu en-US)');
  const sel = rows[rows.length - 1];
  assert.equal(sel[3], '=D23-D24');
  assert.equal(rows[22][0], 'Total pemasukan'); assert.equal(rows[23][0], 'Total pengeluaran');
  assert.equal(rows.length, 25);
  const fmt = jj(run(ctx, 'sheetsBuildSummaryFormatRequests(9,[5])'));
  assert.equal(fmt[0].deleteBanding.bandedRangeId, 5);
  assert.ok(fmt.some((r) => r.updateSheetProperties && r.updateSheetProperties.properties.gridProperties.hideGridlines));
});

test('S3284: sync pertama — buat tab Ringkasan di depan, format sekali, tulis ringkasan USER_ENTERED, fmtVersion tersimpan', async () => {
  const { ctx, calls } = load();
  const tabs = jj(run(ctx, 'SHEETS_MODULES')).map((m, i) => ({ title: m, sheetId: 1 + i }));
  const t = load(); // tabs lama sudah ada
  t.mod.tabs = tabs;
  await vm.runInContext('_sheetsSyncInner(true)', t.ctx);
  const add = t.calls.filter((c) => c.body && c.body.requests && c.body.requests.some((r) => r.addSheet));
  assert.equal(add.length, 1);
  assert.equal(add[0].body.requests.length, 1);
  assert.equal(add[0].body.requests[0].addSheet.properties.title, 'Ringkasan');
  assert.equal(add[0].body.requests[0].addSheet.properties.index, 0);
  const fmtCalls = t.calls.filter((c) => c.body && c.body.requests && c.body.requests.some((r) => r.setBasicFilter));
  assert.ok(fmtCalls.length >= 1);
  assert.ok(fmtCalls.every((c) => c.body.requests.length <= 100));
  const ring = t.calls.find((c) => c.body && c.body.valueInputOption === 'USER_ENTERED');
  assert.ok(ring && ring.body.data[0].range.startsWith('Ringkasan!A1:E'));
  assert.equal(t.ctx.D.googleSheets.fmtVersion, 2);
  void calls;
});

test('S3284: sync berikutnya tidak memformat ulang, hanya memperbarui ringkasan', async () => {
  const t = load();
  t.ctx.D.googleSheets.fmtVersion = 2;
  t.mod.tabs = jj(run(t.ctx, 'SHEETS_MODULES')).concat(['Ringkasan']).map((m, i) => ({ title: m, sheetId: 1 + i }));
  await vm.runInContext('_sheetsSyncInner(true)', t.ctx);
  assert.equal(t.calls.filter((c) => c.body && c.body.requests && c.body.requests.some((r) => r.setBasicFilter)).length, 0);
  assert.ok(t.calls.some((c) => c.body && c.body.valueInputOption === 'USER_ENTERED'));
});

test('S3284: format gagal TIDAK menggagalkan sync data; fmtVersion tidak naik supaya dicoba lagi', async () => {
  const t = load();
  t.mod.tabs = jj(run(t.ctx, 'SHEETS_MODULES')).concat(['Ringkasan']).map((m, i) => ({ title: m, sheetId: 1 + i }));
  t.mod.failBatch = true;
  const ok = await vm.runInContext('_sheetsSyncInner(false)', t.ctx);
  assert.equal(ok, true);
  assert.ok(!t.ctx.D.googleSheets.fmtVersion);
  assert.ok(t.ctx.D.googleSheets.lastSync && t.ctx.D.googleSheets.lastSync !== '2026-11-20T00:00:00Z');
  assert.ok(t.toasts.some((m) => /merapikan tampilan gagal/.test(m)));
});

test('S3284: isi sel & header tidak berubah (kompatibel dgn Sheets lama)', () => {
  const { ctx } = load();
  assert.deepEqual(jj(run(ctx, `sheetsHeaderFor('bbmLogs')`)).slice(0, 4), ['id', 'updatedAt', 'vehicleId', 'date']);
  assert.equal(run(ctx, `sheetsLastColFor('transactions')`), 'T');
  assert.equal(run(ctx, `SHEETS_MODULES.includes('Ringkasan')`), false);
});
