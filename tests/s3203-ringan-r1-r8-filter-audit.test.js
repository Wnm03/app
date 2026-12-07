'use strict';
// tests/s3203-ringan-r1-r8-filter-audit.test.js — S3203. Temuan RINGAN audit filter (R1..R8).
// R1 Penanggung SELF eksplisit = Milik Sendiri; R2 entri Hub Investasi; R3 label pemilik dropdown Aset;
// R4 empty state filter Aset; R5 label ramah filter Servis; R6 placeholder cari; R7 kategori Transfer di dropdown;
// R8 "Tanpa kategori" di filter Tagihan. Verifikasi browser (backup asli) ada di e2e/s3203-filter-ringan-backup-asli.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const idx = read('index.html');

// ---------- helper elemen palsu (select) ----------
function fakeSelect(init) {
  const el = { value: (init && init.value) || '', innerHTML: '', options: [], __optHtml: undefined };
  Object.defineProperty(el, 'innerHTML', {
    get() { return this._h || ''; },
    set(h) { this._h = h; this.options = [...String(h).matchAll(/<option value="([^"]*)"[^>]*>([^<]*)<\/option>/g)].map((m) => ({ value: m[1], text: m[2], textContent: m[2] })); },
    configurable: true,
  });
  return el;
}
function docWith(map) { return { getElementById: (id) => map[id] || null, querySelector: () => null, querySelectorAll: () => [] }; }

// ---------- R1 ----------
function makeFilterCtx(D, owners) {
  return loadSource(
    ['modules/finance/filter-laporan.js'],
    {
      D, MultiOwnerEngine: {}, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + n, sameId: (a, b) => String(a) === String(b),
      // Bentuk NYATA getAccOwnersEffective(): {ownerId,porsi,ownerName} TANPA isSelf.
      getAccOwnersEffective: (accId) => ({ ok: true, owners: accId === 'accBersama' ? owners : [], needsConfirm: false }),
    },
    ['txPenanggungKind', 'txPenanggungOwnerId', 'txMatchesFilters'],
  );
}
const OWNERS = [
  { ownerId: 'SELF', porsi: 20, ownerName: 'Milik Sendiri' },
  { ownerId: 'adik1', porsi: 80, ownerName: 'Adik' },
];
const exp = (x) => Object.assign({ type: 'expense', category: 'Renov', accountId: 'accBersama' }, x || {});

test('R1: penanggung eksplisit SELF (owners tanpa isSelf) = Milik Sendiri, bukan Dana Titipan', () => {
  const ctx = makeFilterCtx({ accounts: [], assets: [], transactions: [], servisLogs: [] }, OWNERS);
  assert.equal(ctx.txPenanggungKind(exp({ deductionOwnerId: 'SELF' })), 'self');
  assert.equal(ctx.txPenanggungKind(exp({ deductionOwnerId: 'adik1' })), 'titipan');
  assert.equal(ctx.txPenanggungKind(exp()), 'self');
  assert.equal(ctx.txPenanggungKind({ type: 'income', accountId: 'accBersama' }), null);
  assert.equal(ctx.txPenanggungOwnerId(exp({ deductionOwnerId: 'SELF' })), 'SELF');
});

test('R1: akun yang pemiliknya hanya SELF -> semua pengeluaran Milik Sendiri', () => {
  const ctx = makeFilterCtx({ accounts: [], assets: [], transactions: [], servisLogs: [] }, [{ ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri' }]);
  assert.equal(ctx.txPenanggungKind(exp({ deductionOwnerId: 'SELF' })), 'self');
  assert.equal(ctx.txPenanggungKind(exp()), 'self');
});

test('R1: hitungan filter Milik Sendiri / Titipan pada kumpulan transaksi campuran', () => {
  const ctx = makeFilterCtx({ accounts: [], assets: [], transactions: [], servisLogs: [] }, OWNERS);
  const txs = [
    ...Array.from({ length: 18 }, () => exp({ deductionOwnerId: 'SELF' })),
    ...Array.from({ length: 5 }, () => exp({ deductionOwnerId: 'adik1' })),
    ...Array.from({ length: 7 }, () => exp()),
    ...Array.from({ length: 4 }, () => exp({ accountId: 'accPribadi' })),
  ];
  const n = (p) => txs.filter((t) => ctx.txMatchesFilters(t, { penanggung: p })).length;
  assert.equal(n('self'), 18 + 7 + 4);
  assert.equal(n('titipan'), 5);
  assert.equal(n('o:SELF'), 18 + 7 + 4);
  assert.equal(n('o:adik1'), 5);
});

test('R1: hanya ownerId SELF yang dianggap milik sendiri; flag isSelf lama tetap dihormati', () => {
  const ctx = makeFilterCtx({ accounts: [], assets: [], transactions: [], servisLogs: [] },
    [{ ownerId: 'aku', porsi: 50, ownerName: 'Aku', isSelf: true }, { ownerId: 'adik1', porsi: 50, ownerName: 'Adik' }]);
  assert.equal(ctx.txPenanggungKind(exp({ deductionOwnerId: 'aku' })), 'self');
  assert.equal(ctx.txPenanggungKind(exp({ deductionOwnerId: 'adik1' })), 'titipan');
});

// ---------- R2 ----------
test('R2: Hub punya entri aset-investasi (page aset, tab investasi, goTo investmentHoldingList) dan bisa dicari', () => {
  const regSrc = read('modules/dashboard-hub/dashboard-hub-registry.js');
  const ctx = loadSource(['modules/dashboard-hub/dashboard-hub-registry.js', 'modules/dashboard-hub/dashboard-hub-search.js'], {}, ['FEATURE_REGISTRY', 'dashHubSearchFeatures']);
  const all = ctx.FEATURE_REGISTRY.flatMap((c) => c.features || []);
  const e = all.find((f) => f.key === 'aset-investasi');
  assert.ok(e, 'entri aset-investasi hilang');
  assert.equal(e.target.page, 'aset');
  assert.equal(e.target.tab, 'investasi');
  assert.equal(e.target.goTo, 'investmentHoldingList');
  assert.ok(ctx.dashHubSearchFeatures('investasi', ctx.FEATURE_REGISTRY).some((r) => r.key === 'aset-investasi'));
  assert.ok(regSrc.includes("key: 'aset-investasi'"));
  const keys = all.map((f) => f.key);
  assert.equal(new Set(keys).size, keys.length, 'key registry harus unik');
});

// ---------- R3 ----------
test('R3: dropdown assetOwnFilter memakai label ramah yang sama dengan accOwnFilter (nilai tidak berubah)', () => {
  const i = idx.indexOf('id="assetOwnFilter"'); const j = idx.indexOf('</select>', i);
  const block = idx.slice(i, j);
  const want = { ALL: 'Semua', SELF: 'Milik sendiri', INVESTOR: 'Investor', CUSTOMER: 'Pelanggan', FAMILY: 'Keluarga', THIRD_PARTY: 'Pihak ketiga' };
  for (const [v, label] of Object.entries(want)) assert.ok(block.includes(`<option value="${v}">${label}</option>`), `${v} -> ${label}`);
  assert.ok(!/>(SELF|INVESTOR|CUSTOMER|FAMILY|THIRD_PARTY)</.test(block), 'tidak boleh ada kode mentah sbg teks');
  const prod = read('app_production.html');
  assert.ok(prod.includes('<option value="THIRD_PARTY">Pihak ketiga</option>'), 'app_production.html harus sinkron (jalankan node scripts/build.js)');
});

// ---------- R4 ----------
test('R4: Aset.renderList membedakan "belum ada aset" vs "filter kepemilikan tidak cocok" (ikon 🔍)', () => {
  const src = read('modules/asset/aset.js');
  assert.ok(src.includes('_assetCountBeforeOwnFilter'));
  assert.ok(src.includes('Tidak ada aset dengan kepemilikan ini'));
  assert.ok(src.includes('Belum ada aset tercatat'), 'pesan lama untuk daftar benar-benar kosong tetap ada');
  const a = src.indexOf('_assetCountBeforeOwnFilter=');
  const b = src.indexOf('OwnershipEngine.filterByType(list,assetOwnFilterVal)');
  assert.ok(a > 0 && b > a, 'hitungan harus diambil SEBELUM filter tipe kepemilikan');
});

// ---------- R5 ----------
test('R5: filter Servis Keuangan menampilkan nama grup/komponen, bukan ID mentah', () => {
  const groups = [{ group: 'Servis Mesin', masterCategoryId: 'servis-mesin', items: [{ id: 'oli-mesin', name: 'Oli Mesin' }, { id: 'busi', name: 'Busi' }] }];
  const cat = fakeSelect({ value: 'semua' }); const comp = fakeSelect({ value: 'semua' });
  const ctx = loadSource(['modules/finance/filter-laporan.js'], {
    D: {}, escapeHtml: (s) => String(s),
    ServiceInputCatalog: { groups: () => groups, groupById: (id) => groups.find((g) => g.masterCategoryId === id) || null },
    document: docWith({ kfServiceCategory: cat, kfServiceComponent: comp }),
  }, ['populateServiceFilterSelects']);
  ctx.populateServiceFilterSelects();
  assert.deepEqual(cat.options.map((o) => o.text), ['Semua Kategori Servis', 'Servis Mesin']);
  assert.equal(cat.options[1].value, 'servis-mesin');
  cat.value = 'servis-mesin';
  ctx.populateServiceFilterSelects();
  assert.deepEqual(comp.options.map((o) => [o.value, o.text]), [['semua', 'Semua Komponen Servis'], ['oli-mesin', 'Oli Mesin'], ['busi', 'Busi']]);
});

// ---------- R6 ----------
test('R6: placeholder kfSearch menyebut semua yang dicari (catatan, kategori/sub, akun, nominal)', () => {
  const m = idx.match(/id="kfSearch"[^>]*placeholder="([^"]+)"|placeholder="([^"]+)"[^>]*id="kfSearch"/);
  const ph = (m && (m[1] || m[2])) || '';
  for (const w of ['catatan', 'kategori', 'akun', 'nominal']) assert.ok(ph.toLowerCase().includes(w), `placeholder tanpa "${w}": ${ph}`);
  assert.ok(!ph.includes('catatan/keterangan transaksi'));
});

// ---------- R7 ----------
test('R7: kategori yang dipakai transaksi tapi tidak ada di D.categories (Transfer) muncul di dropdown filter', () => {
  const D = {
    categories: { income: [{ name: 'Gaji', emoji: '💰', subs: [] }], expense: [{ name: 'Makan', emoji: '🍜', subs: [] }] },
    transactions: [
      { category: 'Transfer', type: 'transfer_out' }, { category: 'Transfer', type: 'transfer_in' },
      { category: 'Makan', type: 'expense' }, { category: 'KategoriDihapus', type: 'expense' }, { type: 'expense' },
    ],
  };
  const sel = fakeSelect({ value: 'semua' });
  const ctx = loadSource(['modules/finance/kategori.js'], { D, escapeHtml: (s) => String(s), document: docWith({ kfKat: sel }) }, ['populateCatSelect']);
  ctx.populateCatSelect('kfKat');
  const vals = sel.options.map((o) => o.value);
  assert.deepEqual(vals, ['semua', 'Gaji', 'Makan', 'KategoriDihapus', 'Transfer']);
  assert.equal(vals.filter((v) => v === 'Transfer').length, 1, 'tidak boleh dobel');
  assert.ok(sel.options.find((o) => o.value === 'Transfer').text.includes('🔁'));
});

// ---------- R8 ----------
test('R8: filter kategori Tagihan punya "Tanpa kategori" (__none) hanya bila ada tagihan tanpa kategori', () => {
  const run = (bills, archive, prev) => {
    const k = fakeSelect({ value: prev || 'all' }); const t = fakeSelect({ value: 'all' });
    const ctx = loadSource(['modules/finance/tagihan-kalender.js'], {
      D: { bills, billsArchive: archive }, escapeHtml: (s) => String(s), document: docWith({ billFilterKategori: k, billFilterTahun: t }),
    }, ['populateBillFilterOptions']);
    ctx.populateBillFilterOptions();
    return k;
  };
  const withNone = run([{ category: 'Renov', nextDue: '2026-12-01' }], [{ category: '', nextDue: '2026-08-04', kind: 'tagihan' }]);
  assert.deepEqual(withNone.options.map((o) => o.value), ['all', 'Renov', '__none']);
  assert.equal(withNone.options[2].text, 'Tanpa kategori');
  const without = run([{ category: 'Renov', nextDue: '2026-12-01' }], []);
  assert.deepEqual(without.options.map((o) => o.value), ['all', 'Renov']);
});

test('R8: renderBillList menyaring "__none" ke tagihan tanpa kategori; kategori biasa tidak berubah', () => {
  const src = read('modules/shared/modules-render.js');
  assert.ok(src.includes("billFilterKategori==='__none'?!!b.category:b.category!==billFilterKategori"));
});
