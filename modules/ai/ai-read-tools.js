// ai-read-tools.js — S3434 Tahap 1 "agen sungguhan": ALAT BACA (read-only) utk AI chat.
//
// Kenapa ada: dulu chat mengirim SEMUA data keuangan (~30rb karakter) tiap pesan. Sekarang provider
// yang mendukung function-calling (OpenAI) cukup dapat ringkasan kecil + daftar alat ini, lalu
// memanggil alat HANYA kalau perlu data (lihat AIToolLoop + _sendChatInner di ai-chat.js).
//
// ATURAN KERAS (jangan dilonggarkan tanpa keputusan produk baru):
//   1. SEMUA alat di sini READ-ONLY — tidak ada satu pun yang menulis D / memanggil save().
//      Penulisan data TETAP hanya lewat blok [[ACTION]] + tombol konfirmasi manusia.
//   2. Tidak ada alat hapus / pelunasan utang. Prompt injection dari catatan/OCR tidak boleh
//      bisa mengubah data lewat jalur ini.
//   3. Hasil dibatasi (maks baris & karakter) supaya konteks kecil & data yg dikirim ke provider
//      AI seminimal mungkin (privasi).
//   4. Tidak pernah throw: error dikembalikan sebagai {error:'...'}.
//
// Alat didaftarkan ke AICommandCenter (category 'ai-read-tool', field `schema` = JSON Schema
// parameter). AIReadTools.specs() mengubahnya jadi format `tools` OpenAI.

const AIReadTools = (function () {
  const CATEGORY = 'ai-read-tool';
  const EXTRA_CATEGORY = 'ai-read-tool-extra'; // S3440: alat gelombang 1 (ai-read-tools-extra.js), HANYA bila saklar aiExtraTools menyala
  const MAX_ROWS = 50;

  function _D() { return (typeof D !== 'undefined' && D) ? D : null; }
  // S3440: alat read-only yang BOLEH ditawarkan/dieksekusi. Kategori lama selalu; kategori extra hanya bila saklar menyala
  // (saklar mati = daftar alat & body permintaan identik dengan S3439).
  function _extraOn() { return typeof AIExtraTools !== 'undefined' && !!AIExtraTools && typeof AIExtraTools.enabled === 'function' && AIExtraTools.enabled() === true; }
  function _allowed(c) { return !!c && c.readOnly === true && (c.category === CATEGORY || (c.category === EXTRA_CATEGORY && _extraOn())); }
  function _num(v) { const n = Number(v); return isFinite(n) ? n : 0; }
  function _clampLimit(v, def, max) {
    const n = Math.floor(Number(v));
    if (!isFinite(n) || n <= 0) return def;
    return Math.min(n, max || MAX_ROWS);
  }
  function _dateOk(s) { return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s); }
  function _today() {
    if (typeof todayStr === 'function') { try { return todayStr(); } catch (e) { void e; } }
    return new Date().toISOString().slice(0, 10);
  }
  function _accName(d, id) {
    const a = (d.accounts || []).find(x => x && x.id === id);
    return a ? a.name : null;
  }
  function _balance(id) {
    try { if (typeof recalcAccBalance === 'function') return _num(recalcAccBalance(id)); } catch (e) { void e; }
    return null;
  }

  // ---- implementasi alat (semua mengembalikan object JSON-serializable) ----
  const impl = {
    get_account_balances() {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const rows = (d.accounts || []).map(a => ({ nama: a.name, saldo: _balance(a.id) }));
      return { akun: rows, total: rows.reduce((s, r) => s + _num(r.saldo), 0) };
    },

    get_transactions(args) {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const a = args || {};
      const from = _dateOk(a.from) ? a.from : null;
      const to = _dateOk(a.to) ? a.to : null;
      const type = (a.type === 'income' || a.type === 'expense') ? a.type : null;
      const cat = typeof a.category === 'string' ? a.category.trim().toLowerCase() : '';
      const q = typeof a.search === 'string' ? a.search.trim().toLowerCase() : '';
      const limit = _clampLimit(a.limit, 20, MAX_ROWS);
      let list = (d.transactions || []).filter(t => {
        if (!t || !t.date) return false;
        if (from && t.date < from) return false;
        if (to && t.date > to) return false;
        if (type && t.type !== type) return false;
        if (cat && String(t.category || '').toLowerCase() !== cat) return false;
        if (q && !(String(t.note || '') + ' ' + String(t.subcategory || '') + ' ' + String(t.category || '')).toLowerCase().includes(q)) return false;
        return true;
      });
      const totalCocok = list.length;
      const totalMasuk = list.filter(t => t.type === 'income').reduce((s, t) => s + _num(t.amount), 0);
      const totalKeluar = list.filter(t => t.type === 'expense').reduce((s, t) => s + _num(t.amount), 0);
      list = list.slice().sort((x, y) => String(y.date).localeCompare(String(x.date))).slice(0, limit);
      return {
        jumlahCocok: totalCocok, ditampilkan: list.length, totalPemasukan: totalMasuk, totalPengeluaran: totalKeluar,
        transaksi: list.map(t => ({
          tanggal: t.date, tipe: t.type, jumlah: _num(t.amount), kategori: t.category || '',
          sub: t.subcategory || '', catatan: String(t.note || '').slice(0, 80), akun: _accName(d, t.accountId),
        })),
      };
    },

    get_category_spending(args) {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const months = _clampLimit(args && args.months, 3, 12);
      const now = new Date();
      const start = new Date(now.getFullYear(), now.getMonth() - (months - 1), 1);
      const startStr = start.getFullYear() + '-' + String(start.getMonth() + 1).padStart(2, '0') + '-01';
      const map = {};
      (d.transactions || []).forEach(t => {
        if (!t || !t.date || t.date < startStr) return;
        const k = t.category || '(tanpa kategori)';
        if (!map[k]) map[k] = { kategori: k, pemasukan: 0, pengeluaran: 0 };
        if (t.type === 'income') map[k].pemasukan += _num(t.amount);
        else if (t.type === 'expense') map[k].pengeluaran += _num(t.amount);
      });
      const rows = Object.values(map).sort((x, y) => y.pengeluaran - x.pengeluaran).slice(0, MAX_ROWS);
      return { sejak: startStr, bulan: months, kategori: rows };
    },

    get_bills(args) {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const within = args && args.dueWithinDays != null ? Math.floor(Number(args.dueWithinDays)) : null;
      let list = (d.bills || []).filter(b => b && b.nextDue);
      if (within != null && isFinite(within)) {
        const lim = new Date(); lim.setDate(lim.getDate() + within);
        const limStr = lim.getFullYear() + '-' + String(lim.getMonth() + 1).padStart(2, '0') + '-' + String(lim.getDate()).padStart(2, '0');
        list = list.filter(b => b.nextDue <= limStr);
      }
      list = list.slice().sort((x, y) => String(x.nextDue).localeCompare(String(y.nextDue))).slice(0, MAX_ROWS);
      const hari = _today();
      return {
        hariIni: hari,
        tagihan: list.map(b => ({ nama: b.name, jenis: b.kind || '', jumlah: _num(b.amount), jatuhTempo: b.nextDue, terlambat: b.nextDue < hari })),
      };
    },

    get_debts_receivables(args) {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const kind = args && args.kind;
      const map = (x) => ({ nama: x.name, nilai: _num(x.nilai), jatuhTempo: x.jatuhTempo || x.dueDate || null });
      const out = {};
      if (kind !== 'piutang') out.utang = (d.debts || []).filter(x => x && !x.lunas).slice(0, MAX_ROWS).map(map);
      if (kind !== 'utang') out.piutang = (d.piutang || []).filter(x => x && !x.lunas).slice(0, MAX_ROWS).map(map);
      return out;
    },

    get_assets(args) {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const q = args && typeof args.search === 'string' ? args.search.trim().toLowerCase() : '';
      const limit = _clampLimit(args && args.limit, 20, MAX_ROWS);
      let list = (d.assets || []).filter(a => a && (!q || String(a.name || '').toLowerCase().includes(q) || String(a.jenis || '').toLowerCase().includes(q)));
      const total = list.length;
      list = list.slice().sort((x, y) => _num(y.nilai) - _num(x.nilai)).slice(0, limit);
      let totalNilai = null;
      try { if (typeof totalAssetValue === 'function') totalNilai = _num(totalAssetValue()); } catch (e) { void e; }
      return {
        jumlahCocok: total, totalNilaiTercatat: totalNilai,
        aset: list.map(a => ({
          nama: a.name, jenis: a.jenis || '', nilai: _num(a.nilai), zakatable: !!a.zakatable,
          modalInvestasi: a.modalInvestasi != null ? _num(a.modalInvestasi) : undefined,
          untungRugi: a.keuntungan != null ? _num(a.keuntungan) : undefined,
        })),
      };
    },

    get_net_worth() {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      let nw = null;
      try { if (typeof Kekayaan !== 'undefined' && typeof Kekayaan.currentNetWorth === 'function') { const v = Kekayaan.currentNetWorth(); if (typeof v === 'number' && isFinite(v)) nw = v; } } catch (e) { void e; }
      const out = { kekayaanBersih: nw };
      try { if (typeof totalSaldoAkun === 'function') out.totalSaldoAkun = _num(totalSaldoAkun()); } catch (e) { void e; }
      try { if (typeof totalAssetValue === 'function') out.totalAset = _num(totalAssetValue()); } catch (e) { void e; }
      try { if (typeof totalDebtValue === 'function') out.totalUtang = _num(totalDebtValue()); } catch (e) { void e; }
      try { if (typeof totalCicilanOutstanding === 'function') out.sisaCicilan = _num(totalCicilanOutstanding()); } catch (e) { void e; }
      if (nw == null) out.catatan = 'Angka kekayaan bersih resmi belum tersedia; jangan menebak.';
      return out;
    },

    get_targets() {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      return {
        target: (d.targets || []).slice(0, MAX_ROWS).map(t => ({
          nama: t.name, terkumpul: _num(t.saved), target: _num(t.amount),
          persen: _num(t.amount) > 0 ? Math.round(_num(t.saved) / _num(t.amount) * 100) : null,
        })),
      };
    },

    get_shop_summary(args) {
      const d = _D(); if (!d) return { error: 'data belum siap' };
      const all = d.cobek || [];
      const now = new Date();
      const ym = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
      const bulanIni = all.filter(c => c && String(c.date || '').slice(0, 7) === ym);
      const sum = (arr, k) => arr.reduce((s, c) => s + _num(c[k]), 0);
      const out = {
        bulanIni: { transaksi: bulanIni.length, omzet: sum(bulanIni, 'total'), untung: sum(bulanIni, 'profit') },
        semuaWaktu: { transaksi: all.length, omzet: sum(all, 'total'), untung: sum(all, 'profit') },
      };
      const low = _clampLimit(args && args.lowStockAt, 2, 1000);
      const prods = Array.isArray(d.products) ? d.products.filter(p => p && p.name) : [];
      out.jumlahProduk = prods.length;
      out.stokMenipis = prods.filter(p => _num(p.stock) <= low).slice(0, 20).map(p => ({ nama: p.name, stok: _num(p.stock) }));
      // Nama produk PERSIS (dipakai utk add_stok_cobek.productName) + stok & harga jual.
      out.produk = prods.slice(0, MAX_ROWS).map(p => ({ nama: p.name, stok: _num(p.stock), hargaJual: _num(p.hargaJual) }));
      return out;
    },

    get_titipan_owners() {
      let names = [];
      try {
        if (typeof DanaTitipanPortfolioAPI !== 'undefined' && typeof DanaTitipanPortfolioAPI.listExistingOwners === 'function') {
          names = DanaTitipanPortfolioAPI.listExistingOwners().map(o => o && o.ownerName).filter(Boolean);
        }
      } catch (e) { void e; }
      return { pemilik: names.slice(0, MAX_ROWS) };
    },
  };

  // ---- skema (JSON Schema) per alat ----
  const noArgs = { type: 'object', properties: {}, additionalProperties: false };
  const defs = [
    { id: 'get_account_balances', label: 'Saldo semua akun', description: 'Saldo terkini setiap akun/rekening/dompet beserta totalnya.', schema: noArgs },
    {
      id: 'get_transactions', label: 'Cari transaksi', description: 'Daftar transaksi (terbaru dulu) dengan filter opsional. Selalu ikut mengembalikan total pemasukan/pengeluaran SEMUA yang cocok, bukan hanya baris yang ditampilkan.',
      schema: {
        type: 'object', additionalProperties: false, properties: {
          from: { type: 'string', description: 'Tanggal awal YYYY-MM-DD' }, to: { type: 'string', description: 'Tanggal akhir YYYY-MM-DD' },
          type: { type: 'string', enum: ['income', 'expense'] }, category: { type: 'string', description: 'Nama kategori persis' },
          search: { type: 'string', description: 'Kata kunci di catatan/kategori/subkategori' }, limit: { type: 'integer', description: 'Maks baris (default 20, maks 50)' },
        },
      },
    },
    { id: 'get_category_spending', label: 'Pengeluaran per kategori', description: 'Ringkasan pemasukan & pengeluaran per kategori untuk N bulan terakhir (termasuk bulan ini).', schema: { type: 'object', additionalProperties: false, properties: { months: { type: 'integer', description: 'Jumlah bulan (default 3, maks 12)' } } } },
    { id: 'get_bills', label: 'Tagihan & cicilan', description: 'Tagihan/cicilan aktif urut jatuh tempo; bisa dibatasi yang jatuh tempo dalam N hari (yang sudah lewat ikut).', schema: { type: 'object', additionalProperties: false, properties: { dueWithinDays: { type: 'integer', description: 'Hanya yang jatuh tempo <= N hari dari hari ini' } } } },
    { id: 'get_debts_receivables', label: 'Utang & piutang', description: 'Utang dan/atau piutang yang belum lunas.', schema: { type: 'object', additionalProperties: false, properties: { kind: { type: 'string', enum: ['utang', 'piutang'], description: 'Kosong = keduanya' } } } },
    { id: 'get_assets', label: 'Daftar aset', description: 'Aset tercatat (nilai terbesar dulu), bisa dicari dengan kata kunci nama/jenis.', schema: { type: 'object', additionalProperties: false, properties: { search: { type: 'string' }, limit: { type: 'integer', description: 'Default 20, maks 50' } } } },
    { id: 'get_net_worth', label: 'Kekayaan bersih', description: 'Kekayaan bersih resmi aplikasi (sama dengan Dashboard) beserta komponennya.', schema: noArgs },
    { id: 'get_targets', label: 'Target tabungan', description: 'Progres semua target tabungan.', schema: noArgs },
    { id: 'get_shop_summary', label: 'Ringkasan Shop', description: 'Omzet & untung Shop bulan ini dan semua waktu, daftar produk (nama persis, stok, harga jual) dan produk stok menipis.', schema: { type: 'object', additionalProperties: false, properties: { lowStockAt: { type: 'integer', description: 'Batas stok menipis (default 2)' } } } },
    { id: 'get_titipan_owners', label: 'Pemilik Dana Titipan', description: 'Nama pemilik Dana Titipan yang valid (untuk ownerName pada aksi).', schema: noArgs },
  ];

  function register() {
    if (typeof AICommandCenter === 'undefined' || !AICommandCenter || typeof AICommandCenter.registerCommand !== 'function') return 0;
    let n = 0;
    defs.forEach(def => {
      const fn = impl[def.id];
      if (AICommandCenter.registerCommand({
        id: def.id, label: def.label, description: def.description, category: CATEGORY, schema: def.schema, readOnly: true,
        run: (args) => fn(args),
      })) n++;
    });
    return n;
  }

  // Daftar alat format NETRAL {name, description, parameters}. S3436: satu definisi untuk semua provider;
  // konversi ke format OpenAI/Claude/Gemini dikerjakan AIToolAdapters (tidak diduplikasi di sini).
  function neutralSpecs() {
    if (typeof AICommandCenter === 'undefined' || !AICommandCenter) return [];
    return AICommandCenter.getCommands()
      .filter(c => _allowed(c) && c.schema)
      .map(c => ({ name: c.id, description: c.description, parameters: c.schema }));
  }

  // Format `tools` OpenAI chat-completions (function calling). Keluaran IDENTIK dgn sebelum S3436; bila
  // AIToolAdapters belum dimuat (mis. tes yang memuat satu file saja) dipakai pemetaan lama sebagai cadangan.
  function specs() {
    const n = neutralSpecs();
    if (typeof AIToolAdapters !== 'undefined' && AIToolAdapters) return AIToolAdapters.toOpenAI(n);
    return n.map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));
  }

  // Eksekusi aman: HANYA alat read-only terdaftar yang boleh dipanggil (nama dari model = input tak tepercaya).
  function execute(name, args) {
    if (typeof AICommandCenter === 'undefined' || !AICommandCenter) return { error: 'alat tidak tersedia' };
    const cmd = AICommandCenter.getCommand(String(name || ''));
    if (!_allowed(cmd)) return { error: 'alat tidak dikenal: ' + String(name).slice(0, 40) };
    const r = AICommandCenter.execute(cmd.id, (args && typeof args === 'object') ? args : {});
    return r.ok ? r.result : { error: r.error || 'gagal' };
  }

  return { register, specs, neutralSpecs, execute, CATEGORY, MAX_ROWS };
})();

if (typeof window !== 'undefined') {
  window.AIReadTools = AIReadTools;
  try { AIReadTools.register(); } catch (e) { void e; }
}
