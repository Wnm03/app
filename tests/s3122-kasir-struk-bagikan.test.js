'use strict';
// S3122 — Audit struk Shop: A1 (AbortError), A2 (Kosongkan buang struk lama), A3 (metode bayar), A7 (WhatsApp).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

function makeCtx(over) {
  const nodes = (over && over.nodes) || {};
  const D = { profile: { namaBisnis: 'Toko Uji', namaKasir: 'Rina' }, accounts: [{ id: 'a1', name: 'Kas Utama' }] };
  const toasts = [];
  const wa = [];
  const ctx = loadSource(['modules/business/kasir.js'], Object.assign({
    D, document: { getElementById: (id) => nodes[id] || null, querySelectorAll: () => [] }, window: {},
    fmt: (n) => 'Rp' + n, fmtFull: (n) => 'Rp' + n, escapeHtml: (s) => String(s ?? ''),
    toast: (m) => toasts.push(m), openWaShare: (t, p) => wa.push({ t, p }),
  }, over && over.g), ['Kasir']);
  return { ctx, toasts, wa };
}
const receipt = (x) => Object.assign({ txId: 'tx-1', shopId: 's1', date: '2026-12-04', customerName: 'Budi', customerPhone: '0812-111', accountId: 'a1', lines: [{ name: 'Barang', qty: 2, lineTotal: 200 }], diskon: 0, ongkir: 0, total: 200, dp: 200, sisa: 0, cashReceived: 200, change: 0 }, x || {});

test('A3: metode bayar = Tunai bila lunas; "DP (sisa piutang)" bila ada sisa', () => {
  const { ctx } = makeCtx();
  ctx.Kasir.lastReceipt = receipt();
  assert.ok(ctx.Kasir.buildReceiptText().includes('Metode bayar: Tunai'));
  ctx.Kasir.lastReceipt = receipt({ dp: 50, sisa: 150, cashReceived: 50 });
  assert.ok(ctx.Kasir.buildReceiptText().includes('Metode bayar: DP (sisa piutang)'));
});

test('A1: AbortError di share sheet -> tidak menyalin ke clipboard & tanpa toast; error lain tetap fallback clipboard', async () => {
  let copied = 0;
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  const a = makeCtx({ g: { navigator: { share: async () => { throw abort; }, clipboard: { writeText: async () => { copied++; } } } } });
  a.ctx.Kasir.lastReceipt = receipt();
  await a.ctx.Kasir.shareReceipt();
  assert.equal(copied, 0);
  assert.equal(a.toasts.length, 0);
  const b = makeCtx({ g: { navigator: { share: async () => { throw new Error('boom'); }, clipboard: { writeText: async () => { copied++; } } } } });
  b.ctx.Kasir.lastReceipt = receipt();
  await b.ctx.Kasir.shareReceipt();
  assert.equal(copied, 1);
  assert.ok(b.toasts.some((m) => m.includes('disalin')));
});

test('A2: resetManual membuang lastReceipt; reset() (dipakai checkout) tidak', () => {
  const { ctx, toasts } = makeCtx();
  ctx.Kasir.lastReceipt = receipt();
  ctx.Kasir.reset();
  assert.ok(ctx.Kasir.lastReceipt, 'reset() jangan buang struk (dipanggil checkout sesudah sukses)');
  ctx.Kasir.resetManual();
  assert.equal(ctx.Kasir.lastReceipt, null);
  return ctx.Kasir.shareReceipt().then(() => assert.ok(toasts.some((m) => m.includes('masih kosong'))));
});

test('A7: shareReceiptWa memakai nomor di struk tersimpan; tanpa nomor -> toast; keranjang kosong -> toast', () => {
  const { ctx, toasts, wa } = makeCtx();
  ctx.Kasir.shareReceiptWa();
  assert.ok(toasts.some((m) => m.includes('masih kosong')));
  ctx.Kasir.lastReceipt = receipt();
  ctx.Kasir.shareReceiptWa();
  assert.equal(wa.length, 1);
  assert.equal(wa[0].p, '0812-111');
  assert.ok(wa[0].t.includes('tx-1'));
  ctx.Kasir.lastReceipt = receipt({ customerPhone: '' });
  ctx.Kasir.shareReceiptWa();
  assert.equal(wa.length, 1);
  assert.ok(toasts.some((m) => m.includes('nomor HP')));
});

test('wiring: tombol WhatsApp & Kosongkan(resetManual) ada di index.html dan app_production.html', () => {
  for (const h of ['index.html', 'app_production.html']) {
    const t = fs.readFileSync(path.join(__dirname, '..', h), 'utf8');
    assert.equal((t.match(/data-action="Kasir\.shareReceiptWa"/g) || []).length, 1, h);
    assert.equal((t.match(/data-action="Kasir\.resetManual"/g) || []).length, 1, h);
    assert.equal((t.match(/data-action="Kasir\.reset"/g) || []).length, 0, h);
  }
});

// S3123 — struk sebagai gambar JPG (A5).
function canvasStub(log) {
  const ctx2d = { font: '', fillStyle: '', textBaseline: '', measureText: (t) => ({ width: String(t).length * 12 }), fillRect() {}, save() {}, restore() {}, translate() {}, rotate() {}, fillText(t, x, y) { log.texts.push(t); (log.calls = log.calls || []).push({ t, x, y, font: this.font, align: this.textAlign, fill: this.fillStyle }); } };
  return { width: 0, height: 0, getContext: () => ctx2d, toBlob(cb, type, q) { log.type = type; log.q = q; log.size = [this.width, this.height]; cb({ size: 1, type }); } };
}
test('S3123: buildReceiptJpgBlob membuat JPG (image/jpeg), memuat teks struk, tinggi mengikuti jumlah baris', async () => {
  const log = { texts: [] };
  const { ctx } = makeCtx({ g: { document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => canvasStub(log) } } });
  ctx.Kasir.lastReceipt = receipt();
  const blob = await ctx.Kasir.buildReceiptJpgBlob();
  assert.equal(log.type, 'image/jpeg');
  assert.ok(log.q > 0 && log.q <= 1);
  assert.equal(log.size[0], 576);
  assert.ok(log.size[1] > 48);
  assert.ok(log.texts.join('\n').includes('tx-1') && log.texts.join('\n').includes('TOTAL'));
  assert.equal(blob.type, 'image/jpeg');
});

test('S3123: shareReceiptImage -> navigator.share({files}) bila didukung; AbortError diam; tanpa dukungan -> unduh .jpg', async () => {
  const mk = (nav) => {
    const log = { texts: [], dl: [] };
    const doc = { getElementById: () => null, querySelectorAll: () => [], body: { appendChild() {} },
      createElement: (tag) => (tag === 'canvas' ? canvasStub(log) : { click() { log.dl.push(this.download); }, remove() {} }) };
    const o = makeCtx({ g: { document: doc, navigator: nav, File: class { constructor(p, n, o2) { this.name = n; this.type = o2.type; } }, URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} }, setTimeout: () => 0 } });
    o.ctx.Kasir.lastReceipt = receipt();
    return Object.assign(o, { log });
  };
  const shared = [];
  const a = mk({ canShare: () => true, share: async (d) => { shared.push(d); } });
  await a.ctx.Kasir.shareReceiptImage();
  assert.equal(shared.length, 1);
  assert.equal(shared[0].files[0].type, 'image/jpeg');
  assert.match(shared[0].files[0].name, /^struk-tx-1\.jpg$/);
  const b = mk({ canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }); } });
  await b.ctx.Kasir.shareReceiptImage();
  assert.equal(b.log.dl.length, 0);
  assert.equal(b.toasts.length, 0);
  const c = mk({});
  await c.ctx.Kasir.shareReceiptImage();
  assert.deepEqual(c.log.dl, ['struk-tx-1.jpg']);
  assert.ok(c.toasts.some((m) => m.includes('JPG')));
  const e = makeCtx();
  await e.ctx.Kasir.shareReceiptImage();
  assert.ok(e.toasts.some((m) => m.includes('masih kosong')));
});

test('S3123: tombol Struk JPG ada di index.html & app_production.html', () => {
  for (const h of ['index.html', 'app_production.html']) {
    const t = fs.readFileSync(path.join(__dirname, '..', h), 'utf8');
    assert.equal((t.match(/data-action="Kasir\.shareReceiptImage"/g) || []).length, 1, h);
  }
});

// S3124 — A6 (struk dari Riwayat), tata letak baru, A4 (konfirmasi + watermark draft).
const sale = (x) => Object.assign({ id: 'sh1', txLinkId: 'tx-9', date: '2026-12-01', items: [{ name: 'Cobek 20', qty: 2, harga: 50, lineTotal: 100 }], diskon: 10, ongkir: 5, total: 95, accountId: 'a1', customer: { name: 'Sari', phone: '0813-222' } }, x || {});

test('A6: receiptFromSale menyusun struk dari D.cobek; piutang terbuka -> DP & sisa; tanpa piutang -> lunas', () => {
  const { ctx } = makeCtx();
  const lunas = ctx.Kasir.receiptFromSale(sale());
  assert.equal(lunas.txId, 'tx-9');
  assert.equal(lunas.sisa, 0);
  assert.equal(lunas.dp, 95);
  assert.equal(lunas.customerPhone, '0813-222');
  const t = ctx.Kasir.buildReceiptText(lunas);
  for (const x of ['tx-9', 'Sari', 'Cobek 20 x2', 'Diskon: -Rp10', 'Ongkir: +Rp5', 'TOTAL: Rp95', 'Metode bayar: Tunai']) assert.ok(t.includes(x), x);
  const g = makeCtx();
  g.ctx.D.piutang = [{ id: 'pi1', nilai: 40, lunas: false }];
  const dp = g.ctx.Kasir.receiptFromSale(sale({ piutangLinkId: 'pi1' }));
  assert.equal(dp.sisa, 40);
  assert.equal(dp.dp, 55);
  assert.ok(g.ctx.Kasir.buildReceiptText(dp).includes('Metode bayar: DP (sisa piutang)'));
});

test('A6: shareSaleReceiptImage membagikan JPG struk tersimpan; id tak dikenal / tanpa item -> toast', async () => {
  const shared = [];
  const log = { texts: [] };
  const doc = { getElementById: () => null, querySelectorAll: () => [], createElement: () => canvasStub(log) };
  const o = makeCtx({ g: { document: doc, navigator: { canShare: () => true, share: async (d) => { shared.push(d); } }, File: class { constructor(p, n, o2) { this.name = n; this.type = o2.type; } } } });
  o.ctx.D.cobek = [sale(), sale({ id: 'kosong', items: [] })];
  await o.ctx.Kasir.shareSaleReceiptImage('sh1');
  assert.equal(shared.length, 1);
  assert.equal(shared[0].files[0].name, 'struk-tx-9.jpg');
  assert.ok(log.texts.join('\n').includes('Salinan struk'));
  await o.ctx.Kasir.shareSaleReceiptImage('nope');
  await o.ctx.Kasir.shareSaleReceiptImage('kosong');
  assert.equal(o.toasts.filter((m) => m.includes('tidak tersedia')).length, 2);
});

test('JPG: tata letak — nama toko tebal di tengah, harga rata kanan, TOTAL tebal; tanpa watermark bila sudah tersimpan', async () => {
  const log = { texts: [] };
  const { ctx } = makeCtx({ g: { document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => canvasStub(log) } } });
  ctx.Kasir.lastReceipt = receipt();
  await ctx.Kasir.buildReceiptJpgBlob();
  const toko = log.calls.find((c) => c.t === 'Toko Uji');
  assert.ok(toko && /bold/.test(toko.font) && toko.align === 'center');
  const total = log.calls.find((c) => c.t === 'Rp200' && /bold/.test(c.font));
  assert.ok(total && total.align === 'right' && total.x === 552);
  assert.ok(!log.texts.includes('DRAFT'));
});

test('A4: struk draft -> watermark DRAFT di JPG + konfirmasi; batal = tidak dibagikan; struk tersimpan tanpa konfirmasi', async () => {
  const log = { texts: [] };
  const shared = [];
  let asked = 0, answer = false;
  const g = { document: { getElementById: () => null, querySelectorAll: () => [], createElement: () => canvasStub(log) },
    navigator: { canShare: () => true, share: async (d) => { shared.push(d); } }, File: class { constructor(p, n, o2) { this.name = n; this.type = o2.type; } },
    askConfirm: async () => { asked++; return answer; } };
  const { ctx } = makeCtx({ g });
  ctx.Kasir.computeTotals = () => ({ lines: [{ name: 'Barang', qty: 1, lineTotal: 50, harga: 50 }], diskonEfektif: 0, ongkir: 0, total: 50 });
  ctx.Kasir.cart = [{ productId: 'p1' }];
  await ctx.Kasir.shareReceiptImage();
  assert.equal(asked, 1);
  assert.equal(shared.length, 0, 'batal konfirmasi -> tidak dibagikan');
  answer = true;
  await ctx.Kasir.shareReceiptImage();
  assert.equal(shared.length, 1);
  assert.ok(log.texts.includes('DRAFT'), 'watermark');
  assert.ok(log.texts.includes('DRAFT — belum disimpan'));
  ctx.Kasir.cart = [];
  ctx.Kasir.lastReceipt = receipt();
  await ctx.Kasir.shareReceiptImage();
  assert.equal(asked, 2, 'struk tersimpan tidak minta konfirmasi');
});

test('wiring A6: tombol 🧾 struk ada di baris Riwayat (Order.rowHTML)', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/shop/cobek-order.js'), 'utf8');
  assert.equal((src.match(/data-action="Kasir\.shareSaleReceiptImage"/g) || []).length, 1);
});
