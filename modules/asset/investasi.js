// investasi.js — Domain Investment: Portfolio, Dividend, Capital Gain/Loss, ROI, Asset Allocation, Watchlist, Riwayat
// Transaksi (modules/asset/, Sesi 9; lihat docs/FILE-MAP.md). MODUL ADITIF: hanya membaca/menulis D.investments/
// D.investmentTx/D.investmentWatchlist (fallback array kosong, pola sama dgn D.selfReward), tanpa menyentuh literal
// default D={...}. Dependency opsional (uid()/save()) dibaca lewat guard `typeof x!=='undefined'`.
// Tidak ada DOM/render di sini (UI di file terpisah) supaya logika murni mudah dites lewat loadSource().
//
// DATA MODEL
// ----------
// Holding (D.investments[]): satu baris = satu posisi/instrumen yang dipegang.
//   { id, name, type, unit, avgPrice, currentPrice, notes, createdAt }
//     - unit        : jumlah unit/lembar/gram yang dipegang saat ini
//     - avgPrice    : harga rata-rata perolehan per unit (cost basis / unit)
//     - currentPrice: harga pasar terkini per unit (dipakai hitung nilai & ROI)
// Transaksi (D.investmentTx[]): riwayat beli/jual/dividen per holding.
//   { id, investmentId, type:'beli'|'jual'|'dividen', date, qty, price, fee,
//     amount, notes, realizedGain, createdAt }
//     - 'beli'   : qty & price wajib; fee opsional. Menambah unit & cost basis.
//     - 'jual'   : qty & price wajib; fee opsional. Mengurangi unit; realizedGain
//                  dihitung metode average cost: (price-avgPriceSaatItu)*qty-fee.
//     - 'dividen': amount wajib (nominal dividen diterima); tidak mengubah unit.
// Watchlist (D.investmentWatchlist[]): instrumen yang dipantau, BELUM dibeli.
//   { id, name, type, lastPrice, targetPrice, notes, createdAt }
//
// unit/avgPrice pada Holding SELALU diturunkan ulang (recompute) dari riwayat
// transaksi 'beli'/'jual' via recomputeHolding() setiap kali ada
// tambah/ubah/hapus transaksi — bukan ditulis manual — supaya konsisten &
// tidak pernah "nyasar" walau transaksi diedit/dihapus belakangan.
//
// AUD-008 (Sesi 462) — MULTI-OWNER TITIPAN: `fundSource`/`titipanOwner` hanya "1 flag + 1 nama". Ditambah opsional `h.owners`
// (array `{ownerId,porsi,ownerName,isSelf}`, format sama dgn `a.owners` di aset.js) lewat MultiOwnerEngine; murni ADITIF,
// diisi hanya lewat Investment.setOwners(). Investment.getOwners(h) = SATU titik baca: h.owners valid > sintesis dari
// fundSource/titipanOwner (legacy) > default 100% SELF. _syncTitipanDebt() membuat 1 entri Buku Utang per owner non-SELF
// (`linkedInvestmentId`+`linkedOwnerId`, pola sama Aset._syncOwnerDebts()); holding single-owner tetap 1 entri (0 regresi).

const INVESTMENT_TYPES = ['Saham', 'Reksa Dana', 'Obligasi', 'Deposito', 'Kripto', 'Emas', 'Lainnya'];
// S3134: subjenis Reksa Dana (menentukan kelas aset di selisih target alokasi).
const RD_SUBTYPES = ['Pasar Uang', 'Pendapatan Tetap', 'Campuran', 'Saham'];
// S3139 (K1): Reksa Dana tanpa subjenis TIDAK lagi dihitung sebagai Saham di selisih target (🎯) — kelas sendiri.
const RD_UNCLASSIFIED = 'Belum diklasifikasi (Reksa Dana)';

// isHoldingOwnershipSelf(h) — helper REUSE dari OwnershipEngine (Sesi 193,
// Ownership Sync Asset & Investasi). Balikin true kalau kepemilikan EFEKTIF
// holding investasi ini SELF (termasuk holding lama yg belum punya field
// `ownership` sama sekali — via OwnershipEngine.resolve() otomatis fallback
// ke SELF/DEFAULT, 100% backward compatible). Balikin false utk INVESTOR/
// CUSTOMER/THIRD_PARTY/FAMILY — holding2 tipe ini WAJIB dikecualikan dari
// agregat Investment.portfolioSummary()/assetAllocation() (dipakai jg oleh
// AssetPortfolioAPI "Portfolio") sesuai spesifikasi sesi ini, TAPI TIDAK
// dari Investment.getHoldings() — holding & riwayat transaksinya tetap ada
// & tetap bisa diakses/diedit apa adanya, cuma tidak ikut dijumlah ke total.
// Guard typeof OwnershipEngine: kalau engine belum dimuat, fallback true
// (anggap SELF/tidak exclude apa pun) — pola sama persis
// isAccOwnershipSelf()/isAssetOwnershipSelf() (Sesi 192/193).
function isHoldingOwnershipSelf(h) {
  if (typeof OwnershipEngine === 'undefined') return true;
  return OwnershipEngine.resolve(h).type === 'SELF';
}
function _invUid() {
  return typeof uid === 'function' ? uid() : Date.now() + Math.random();
}
function _invSave() {
  if (typeof save === 'function') return save();
  return undefined;
}

// R8 #56: replay kronologi transaksi agar jual bertanggal mundur tidak memakai unit masa kini.
function _invChronologyCheck(rows) {
  let unit = 0;
  const sorted = (rows || []).filter(t => t && (t.type === 'beli' || t.type === 'jual')).slice()
    .sort((a,b) => String(a.date||'').localeCompare(String(b.date||'')) || (Number(a.createdAt)||0)-(Number(b.createdAt)||0));
  for (const t of sorted) {
    const qty = Number(t.qty);
    if (!Number.isFinite(qty) || qty <= 0) return {ok:false,reason:'Jumlah unit transaksi tidak valid'};
    if (t.type === 'beli') unit += qty;
    else {
      if (qty > unit + 1e-8) return {ok:false,reason:'Jual bertanggal '+t.date+' melebihi unit yang tersedia pada tanggal tersebut'};
      unit = Math.max(0, unit - qty);
    }
  }
  return {ok:true,unit};
}
function _invValidTxDate(value) {
  const v=String(value||'');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
  const d=new Date(v+'T00:00:00');
  if(!Number.isFinite(d.getTime())||[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')!==v)return false;
  const today=typeof _invToday==='function'?_invToday():[new Date().getFullYear(),String(new Date().getMonth()+1).padStart(2,'0'),String(new Date().getDate()).padStart(2,'0')].join('-');
  const max=new Date(today+'T00:00:00');max.setFullYear(max.getFullYear()+1);
  const maxStr=[max.getFullYear(),String(max.getMonth()+1).padStart(2,'0'),String(max.getDate()).padStart(2,'0')].join('-');
  return v>='1900-01-01' && v<=maxStr;
}
function _invRestoreDebts(rows) {
  if(typeof BillDebtPiutangCanonicalWriter!=='undefined'&&BillDebtPiutangCanonicalWriter&&typeof BillDebtPiutangCanonicalWriter.replace==='function'){
    BillDebtPiutangCanonicalWriter.replace('debts',rows);return;
  }
  const target=D.debts;
  if(Array.isArray(target)){target.length=0;(rows||[]).forEach((row,i)=>{target[i]=row;});return;}
  if(rows&&rows.length)throw new Error('BILL_DEBT_PIUTANG_WRITER_REQUIRED');
}
function _invToday() {
  return typeof todayStr==='function'?todayStr():(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');})();
}
function _invOwnerAllocationLedgerValid(investmentId) {
  if (typeof D === 'undefined' || !Array.isArray(D.investmentOwnerAllocations)) return true;
  const rows = D.investmentOwnerAllocations.filter(r => r && String(r.investmentId) === String(investmentId));
  const groups = new Map();
  rows.forEach(r => {
    const key = String(r.sourceTxId) + '|' + String(r.type);
    groups.set(key, (groups.get(key) || 0) + Math.max(0, Number(r.totalAmount) || 0));
  });
  for (const [key, allocated] of groups) {
    const split = key.lastIndexOf('|');
    const sourceTxId = key.slice(0, split), type = key.slice(split + 1);
    const tx = (D.investmentTx || []).find(t => String(t.id) === sourceTxId);
    if (!tx) return false;
    let eligible = 0;
    if (type === 'profit') eligible = tx.type === 'dividen' ? Math.max(0, Number(tx.amount) || 0) : (tx.type === 'jual' ? Math.max(0, Number(tx.realizedGain) || 0) : 0);
    else if (type === 'loss' && tx.type === 'jual') eligible = Math.max(0, -(Number(tx.realizedGain) || 0));
    if (allocated > eligible + 0.000001) return false;
  }
  return true;
}

const Investment = {
  TYPES: INVESTMENT_TYPES,

  // ---------- Holding (Portfolio) ----------

  getHoldings() {
    return D.investments || [];
  },

  getHolding(id) {
    return Investment.getHoldings().find((h) => String(h.id) === String(id)) || null;
  },

  addHolding({ name, type, unit, avgPrice, currentPrice, notes, fundSource, titipanOwner, zakatable, purchaseDate } = {}) {
    if (!name || !String(name).trim()) throw new Error('Nama instrumen wajib diisi');
    D.investments = D.investments || [];
    const holding = {
      id: _invUid(),
      name: String(name).trim(),
      type: INVESTMENT_TYPES.includes(type) ? type : 'Lainnya',
      unit: isFinite(unit) && unit > 0 ? unit : 0,
      avgPrice: isFinite(avgPrice) && avgPrice > 0 ? avgPrice : 0,
      currentPrice: isFinite(currentPrice) && currentPrice > 0 ? currentPrice : (isFinite(avgPrice) ? avgPrice : 0),
      notes: notes || '',
      // purchaseDate (s476a2 — lihat docs/s476-PLAN-migrate-investasi-to-holdings.md, bagian
      // "AUDIT ROI/CAGR lama vs baru"): field ADITIF opsional, dibawa dari a.tanggal saat
      // migrasi dari Buku Aset. Dipakai holdingYieldPct()/portfolioSummary().yieldPct utk
      // replikasi PERSIS formula CAGR lama (Aset.investmentPerformance(), aset.js) yang
      // sebelumnya HILANG total di sisi Investment.* karena skema Holding tidak pernah
      // punya field tanggal. null kalau tidak diisi (CAGR holding itu tidak bisa dihitung,
      // konsisten dgn perilaku lama yang skip aset tanpa a.tanggal).
      purchaseDate: purchaseDate || null,
      // zakatable (s476a, Blocker B — lihat docs/s476-PLAN-migrate-investasi-to-holdings.md):
      // field ADITIF, default false sama seperti aset baru di Buku Aset (a.zakatable).
      // Dibawa saat migrasi dari D.assets & diikutsertakan hitungan Zakat Maal
      // (pajak-pbb-zakat.js Zakat.hitungMaal()) & toggle FI "Hanya Zakatable"
      // (modules-calc.js FI.investmentAssetValue()) — lihat wiring di kedua file itu.
      zakatable: !!zakatable,
      // kw-invest-titipan: sumber dana holding ini. 'sendiri' (default) = modal sendiri, tidak
      // ada efek tambahan. 'titipan' = sebagian/seluruh dana ini bukan milik sendiri (dititipkan
      // orang lain buat diinvestasikan) — porsi titipan otomatis disinkronkan sbg 1 entry Buku
      // Utang (D.debts, modul yang SUDAH ADA, lihat piutang-utang.js) via _syncTitipanDebt() di
      // bawah, supaya Kekayaan Bersih = Nilai Investasi − Utang Titipan (tidak overstated), TANPA
      // rumus/ledger baru — nilai investasi sendiri tetap dicatat penuh & transparan.
      fundSource: fundSource === 'titipan' ? 'titipan' : 'sendiri',
      titipanOwner: titipanOwner || '',
      // custodianId (S540-B, Tahap 2/4 DESIGN-S540-CUSTODIAN-GROUPING.md):
      // referensi opsional ke `D.investmentCustodians[].id`
      // (CustodianRegistry, S540-A) — platform/kustodian tempat instrumen
      // ini dibeli (mis. semua reksadana yang dibeli lewat 🏦 Majoris).
      // Default `null` (belum ada kustodian) — TAHAP INI READ-ONLY, 0 UI
      // untuk mengisinya (itu S540-C). Holding lama otomatis tidak punya
      // field ini sama sekali (bukan cuma null — field-nya literally tidak
      // ada di object lama), `getHoldings()` tetap balikin apa adanya
      // (pass-through, 0 transformasi) — consumer lain yang belum tahu
      // soal field ini (investasi-list-view.js, invest-ai-widget.js, dana-
      // titipan-portfolio-presenter.js, dst) TIDAK terpengaruh sama sekali.
      custodianId: null,
      // assetId (S552, generalisasi rekomendasi B.2 dari audit S551 -- lihat
      // FIX-s551-asset-investasi-duplicate-name-owner-mismatch-audit.md &
      // FIX-s552-asset-investasi-link-badge.md): referensi opsional satu arah ke
      // D.assets[].id, mirror PERSIS pola D.vehicles[].assetId (S506
      // resolveVehicleAssetLink). TIDAK ada snapshot nilai/owners dari aset ke holding
      // ini -- murni pointer, supaya kedua sisi (Aset & Investasi) bisa saling
      // resolveInvestmentByAssetId()/resolveLinkedInvestmentAsset() (di bawah) & saling
      // tampilkan warning kepemilikan beda otomatis, tanpa harus buka 2 modal manual.
      assetId: null,
      // accountId (S601-3, DL-S601-3 — lihat AUDIT-S600-HOLDING-GAP-OWNER-DROPDOWNS.md
      // Temuan #1): referensi opsional satu arah ke D.accounts[].id, pola TULIS
      // PERSIS SAMA dengan assetId/custodianId di atas (falsy→null, 0 validasi id
      // valid, murni pointer). Dipakai findLinkedHoldingForAccount()/
      // resolveOwnerDefaultForAccount() (transaksi.js) supaya Holding yang
      // langsung tertaut akun (mis. akun brokerage "Majoris") bisa jadi sumber
      // resolusi Owner tanpa harus lewat Aset perantara. Default `null` (belum
      // ditautkan) — holding lama otomatis tidak berubah perilaku (pass-through).
      accountId: null,
      debtLinkId: null,
      createdAt: Date.now(),
    };
    if (holding.type === 'Reksa Dana') holding.priceUpdatedAt = _invToday(); // S3139 (K3): harga awal = diperbarui hari ini
    D.investments.push(holding);
    Investment._syncTitipanDebt(holding);
    _invSave();
    return holding;
  },

  updateHolding(id, patch = {}) {
    const h = Investment.getHolding(id);
    if (!h) throw new Error('Holding tidak ditemukan');
    Investment._stampTitipanTargets(h); // S19-E #66c: sebelum fundSource/titipanOwner berubah
    if (patch.name !== undefined) h.name = String(patch.name).trim() || h.name;
    if (patch.type !== undefined) h.type = INVESTMENT_TYPES.includes(patch.type) ? patch.type : h.type;
    // S3139 (K5): purchaseDate diterapkan SEBELUM harga supaya titik awal riwayat memakai tanggal perolehan terbaru.
    if (patch.purchaseDate !== undefined) h.purchaseDate = patch.purchaseDate || null;
    if (patch.currentPrice !== undefined && isFinite(patch.currentPrice) && patch.currentPrice >= 0) {
      // S3139 (K4): holding MANUAL (tanpa harga otomatis) — harga yang disimpan lewat UI selalu distempel & dicatat 1 titik/hari,
      // walau nilainya sama (bukti "sudah dicek hari ini"). Harga otomatis memakai jalurnya sendiri (priceUpdatedAt ISO dari feed).
      if (!h.autoPrice) {
        Investment._recordPrice(h, patch.currentPrice);
        h.priceUpdatedAt = _invToday();
      } else if (patch.currentPrice !== h.currentPrice) Investment._recordPrice(h, patch.currentPrice);
      h.currentPrice = patch.currentPrice;
    }
    if (patch.notes !== undefined) h.notes = patch.notes;
    // S3134: subjenis Reksa Dana + tanggal jatuh tempo / kupon-bunga berikutnya (opsional, kosong = dihapus).
    if (patch.subType !== undefined) {
      if (h.type === 'Reksa Dana' && RD_SUBTYPES.includes(patch.subType)) h.subType = patch.subType; else delete h.subType;
    }
    if (h.type !== 'Reksa Dana' && h.subType) delete h.subType;
    const _okDate = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : null);
    if (patch.maturityDate !== undefined) { const v = _okDate(patch.maturityDate); if (v) h.maturityDate = v; else delete h.maturityDate; }
    if (patch.nextPayoutDate !== undefined) { const v = _okDate(patch.nextPayoutDate); if (v) h.nextPayoutDate = v; else delete h.nextPayoutDate; }
    if (patch.zakatable !== undefined) h.zakatable = !!patch.zakatable;
    if (patch.fundSource !== undefined) h.fundSource = patch.fundSource === 'titipan' ? 'titipan' : 'sendiri';
    if (patch.titipanOwner !== undefined) h.titipanOwner = patch.titipanOwner || '';
    // custodianId (S540-C, Tahap 3/4 DESIGN-S540-CUSTODIAN-GROUPING.md):
    // jalur tulis BARU yang sengaja belum ada di S540-B (dicatat eksplisit
    // di komentar sesi itu sbg scope S540-C). Referensi opsional ke
    // `D.investmentCustodians[].id` (CustodianRegistry, S540-A) — diisi
    // lewat dropdown "Pilih/Buat Kustodian" di investmentModal
    // (InvestmentListUI, investasi-list-view.js). Nilai falsy (''/null)
    // ditulis sbg `null` (lepas kustodian) — pola sama persis
    // `patch.titipanOwner`/field opsional lain di atas. 0 validasi bahwa
    // id-nya benar-benar ada di registry (sama seperti `ownerId` di
    // getOwners() — caller/UI yang menjaga id valid, murni referensi).
    if (patch.custodianId !== undefined) h.custodianId = patch.custodianId || null;
    // assetId (S552) -- falsy ('' / null / '__unlinked__') dinormalisasi jadi null (lepas
    // tautan), pola sama persis custodianId di atas & saveVehicle() (S506).
    if (patch.assetId !== undefined) h.assetId = patch.assetId || null;
    // accountId (S601-3) -- falsy ('' / null / '__unlinked__') dinormalisasi jadi null
    // (lepas tautan), pola sama persis assetId/custodianId di atas.
    if (patch.accountId !== undefined) h.accountId = patch.accountId || null;
    Investment._syncTitipanDebt(h);
    _invSave();
    return h;
  },

  // _recordPrice(h, price) — S3131: riwayat harga ringan per holding (h.priceHistory = [{d,p}],
  // 1 titik/hari — hari yang sama ditimpa, maks 120 titik terakhir).
  // S3139 (K5): titik awal = HARGA RATA-RATA di TANGGAL PEROLEHAN (harga beli), bukan harga saat edit pertama.
  // Tanpa tanggal perolehan valid (atau harga rata-rata <= 0, atau tanggal di masa depan) -> TIDAK ada titik awal;
  // langsung catat titik hari ini.
  _recordPrice(h, price) {
    const today = _invToday();
    const hist = Array.isArray(h.priceHistory) ? h.priceHistory : [];
    const pd = String(h.purchaseDate || '').slice(0, 10);
    if (!hist.length && /^\d{4}-\d{2}-\d{2}$/.test(pd) && pd <= today && Number(h.avgPrice) > 0) hist.push({ d: pd, p: Number(h.avgPrice) });
    const last = hist[hist.length - 1];
    if (last && last.d === today) last.p = Number(price);
    else hist.push({ d: today, p: Number(price) });
    h.priceHistory = hist.slice(-120);
  },
  // sanitizePriceHistory() — S3132: bersihkan h.priceHistory (backup lama/edit manual/sinkron):
  // buang titik rusak (tanggal bukan YYYY-MM-DD, harga bukan angka > 0), 1 titik/hari (terakhir menang),
  // urut tanggal, maks 120 titik terakhir; riwayat kosong dihapus agar backup tidak membengkak.
  sanitizePriceHistory() {
    let changed = 0;
    (Array.isArray(D.investments) ? D.investments : []).forEach((h) => {
      if (!h || h.priceHistory === undefined) return;
      const before = Array.isArray(h.priceHistory) ? h.priceHistory.length : -1;
      const byDay = {};
      (Array.isArray(h.priceHistory) ? h.priceHistory : []).forEach((x) => {
        const d = x && String(x.d == null ? '' : x.d).slice(0, 10);
        const p = x && Number(x.p);
        if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(p) && p > 0) byDay[d] = p;
      });
      const clean = Object.keys(byDay).sort().slice(-120).map((d) => ({ d, p: byDay[d] }));
      if (clean.length) h.priceHistory = clean; else delete h.priceHistory;
      if (clean.length !== before) changed++;
    });
    return changed;
  },
  // emasLikuidasi(haircutPct) — S3131: PERKIRAAN nilai jual-kembali holding Emas SELF = nilai x (1 - potongan).
  // Potongan default 10% (D.investSettings.emasHaircutPct bila diisi); beda toko beda angka.
  emasLikuidasi(haircutPct) {
    const hc = haircutPct != null ? Number(haircutPct) : Number(D.investSettings && D.investSettings.emasHaircutPct);
    const pct = Number.isFinite(hc) && hc >= 0 && hc < 100 ? hc : 10;
    const gross = Investment.getHoldings().filter((h) => isHoldingOwnershipSelf(h) && h.type === 'Emas')
      .reduce((sum, h) => sum + Investment._selfVal(h, Investment.holdingValue(h)), 0);
    return { haircutPct: pct, gross, net: gross * (1 - pct / 100) };
  },

  // setEmasHaircut(pct) — S3133: simpan potongan jual-kembali emas (0 <= pct < 100) ke D.investSettings.
  // Mengembalikan angka tersimpan, atau null bila input tidak valid (tidak ada yang diubah).
  setEmasHaircut(pct) {
    const n = Number(String(pct == null ? '' : pct).replace(',', '.'));
    if (String(pct == null ? '' : pct).trim() === '' || !Number.isFinite(n) || n < 0 || n >= 100) return null;
    if (!D.investSettings || typeof D.investSettings !== 'object') D.investSettings = {};
    D.investSettings.emasHaircutPct = Math.round(n * 10) / 10;
    _invSave();
    return D.investSettings.emasHaircutPct;
  },
  // priceAgeDays(h) — S3133: umur harga (hari) dari h.priceUpdatedAt (harga otomatis) atau
  // titik terakhir h.priceHistory; null bila tidak ada jejak sama sekali.
  priceAgeDays(h, nowMs) {
    if (!h) return null;
    const hist = Array.isArray(h.priceHistory) && h.priceHistory.length ? h.priceHistory[h.priceHistory.length - 1].d : null;
    const ref = h.priceUpdatedAt || hist;
    const t = ref ? new Date(String(ref).length <= 10 ? String(ref) + 'T00:00:00' : ref).getTime() : NaN;
    if (!Number.isFinite(t)) return null;
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    return Math.max(0, Math.floor((now - t) / 86400000));
  },
  // dataHealth(nowMs) — S3133: cek kesehatan data holding (murni baca). Kembalikan
  // [{ id, name, issues:[teks] }] hanya untuk holding bermasalah.
  dataHealth(nowMs) {
    const out = [];
    Investment.getHoldings().forEach((h) => {
      const issues = [];
      const crypto = h.type === 'Kripto';
      const gold = h.type === 'Emas';
      if ((crypto || gold) && Number(h.unit) === 1 && Number(h.avgPrice) > 0 && Number(h.avgPrice) === Number(h.currentPrice)) {
        issues.push(crypto ? 'Unit=1 dan harga rata-rata = harga kini (isi jumlah koin & harga beli)' : 'Unit=1 dan harga rata-rata = harga kini (isi berat gram & harga beli per gram)');
      }
      if (!h.purchaseDate) issues.push('Tanggal perolehan kosong (XIRR/CAGR tidak mencakup holding ini)');
      if (h.type === 'Reksa Dana' && !Investment.reksaSubType(h)) issues.push('Subjenis Reksa Dana belum dipilih (belum dihitung di selisih target)');
      if (crypto && !h.autoPrice) issues.push('Harga otomatis belum diaktifkan');
      // S3139 (K3): harga manual Reksa Dana basi > 7 hari (NAB bergerak tiap hari kerja); tanpa jejak sama sekali = belum pernah diperbarui.
      if (h.type === 'Reksa Dana' && !h.autoPrice) {
        const ageM = Investment.priceAgeDays(h, nowMs);
        if (ageM == null) issues.push('Harga manual belum pernah diperbarui');
        else if (ageM > 7) issues.push('Harga manual sudah ' + ageM + ' hari tidak diperbarui');
      }
      if (h.autoPrice) {
        if (h.priceError) issues.push('Harga otomatis gagal: ' + h.priceError);
        // S3136 (#21): umur basi tetap dilaporkan walau pembaruan terakhir gagal.
        const age = Investment.priceAgeDays(h, nowMs);
        if (age != null && age > 7) issues.push('Harga otomatis sudah ' + age + ' hari tidak diperbarui');
      }
      if (issues.length) out.push({ id: h.id, name: h.name || '(tanpa nama)', issues });
    });
    return out;
  },
  // portfolioCsv(nowMs) — S3133: ekspor CSV portofolio (holding, bobot, ROI, umur harga) + baris XIRR.
  portfolioCsv(nowMs) {
    const cell = (v, isText) => {
      let t = v == null ? '' : String(v);
      // S3136 (#19): netralkan sel TEKS yang diawali karakter rumus (=,+,-,@) agar tidak dijalankan Excel.
      if (isText && /^[=+\-@\t\r]/.test(t)) t = "'" + t;
      return /[",\n\r]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t;
    };
    const rows = [['Nama', 'Jenis', 'Unit', 'Harga Rata-rata', 'Harga Kini', 'Nilai', 'Modal', 'Untung/Rugi', 'ROI %', 'Bobot % (milik sendiri)', 'Tanggal Perolehan', 'Umur Harga (hari)']];
    Investment.getHoldings().forEach((h) => {
      let w = '';
      try { w = isHoldingOwnershipSelf(h) ? Investment.holdingWeightPct(h).toFixed(2) : ''; } catch (e) { w = ''; }
      const age = Investment.priceAgeDays(h, nowMs);
      rows.push([h.name, h.type, h.unit, h.avgPrice, h.currentPrice, Math.round(Investment.holdingValue(h)), Math.round(Investment.holdingCost(h)),
        Math.round(Investment.holdingGainLoss(h)), Investment.holdingROI(h).toFixed(2), w, h.purchaseDate || '', age == null ? '' : age]);
    });
    let x = null;
    try { x = Investment.portfolioXirr(); } catch (e) { x = null; }
    rows.push([]);
    rows.push(['XIRR % per tahun', x && x.ratePct != null ? x.ratePct.toFixed(2) : '', 'Cakupan nilai %', x && x.coveragePct != null ? x.coveragePct.toFixed(0) : '']);
    return rows.map((r) => r.map((v, i) => cell(v, i < 2 && r !== rows[0])).join(',')).join('\n');
  },

  deleteHolding(id) {
    const h = Investment.getHolding(id);
    if ((D.investmentOwnerAllocations || []).some((row) => row && String(row.investmentId) === String(id))) {
      throw new Error('Holding tidak dapat dihapus karena memiliki riwayat alokasi laba/rugi pemilik');
    }
    if (h && typeof D !== 'undefined' && D.debts) {
      // Hapus SEMUA entry utang tertaut, bukan cuma h.debtLinkId (yang cuma kepakai
      // di kasus single-owner) — multi-owner (AUD-008) bisa punya >1 entry per
      // holding, ditandai `linkedInvestmentId` di tiap object utangnya sendiri.
      BillDebtPiutangCanonicalWriter.removeByPredicate('debts',(d)=>d.linkedInvestmentId === h.id || String(d.id) === String(h.debtLinkId));
    }
    const before = (D.investments || []).length;
    D.investments = (D.investments || []).filter((h) => String(h.id) !== String(id));
    D.investmentTx = (D.investmentTx || []).filter((t) => String(t.investmentId) !== String(id));
    const deleted = (D.investments || []).length < before;
    if (deleted) _invSave();
    return deleted;
  },

  // S3189 — KUNCI NOMINAL POKOK: h.ownerLock = { [ownerId]: Rp } mengunci pokok owner pada nominal tetap (biaya berubah
  // pun tidak bergeser); porsi terkunci = nominal / biaya x 100, sisanya dibagi ke owner bebas sesuai rasio porsi tersimpan.
  // PURE (tidak menulis h). Tanpa ownerLock / kunci tak berlaku => porsi tersimpan apa adanya.
  _applyOwnerLock(h, owners) {
    const lock = h && h.ownerLock && typeof h.ownerLock === 'object' ? h.ownerLock : null;
    if (!lock || !Array.isArray(owners) || owners.length < 2) return owners;
    const cost = Investment.holdingCost(h);
    if (!(cost > 0)) return owners;
    const locked = owners.filter((o) => Number(lock[o.ownerId]) > 0);
    const free = owners.filter((o) => !(Number(lock[o.ownerId]) > 0));
    if (!locked.length || !free.length) return owners;
    const porsiOf = new Map();
    let lockedSum = 0;
    locked.forEach((o) => { const p = Math.min(100, (Number(lock[o.ownerId]) / cost) * 100); porsiOf.set(o, p); lockedSum += p; });
    if (lockedSum >= 100) return owners;
    const freeOld = free.reduce((a, o) => a + (Number(o.porsi) || 0), 0);
    free.forEach((o) => {
      porsiOf.set(o, freeOld > 0 ? ((100 - lockedSum) * (Number(o.porsi) || 0)) / freeOld : (100 - lockedSum) / free.length);
    });
    return owners.map((o) => ({ ...o, porsi: Number(porsiOf.get(o).toFixed(10)) }));
  },

  // ownerLockStatus(h) — S3191, PURE: apakah kunci berlaku? {hasLock, active, reason, cost, lockedTotal}; reason: ''
  // | 'melebihi-biaya' | 'tanpa-owner-bebas' | 'owner-kurang' | 'biaya-nol'. Hanya agar UI jujur; porsi tidak diubah.
  ownerLockStatus(h) {
    const lock = h && h.ownerLock && typeof h.ownerLock === 'object' ? h.ownerLock : null;
    const out = { hasLock: !!lock && Object.keys(lock).some((k) => Number(lock[k]) > 0), active: false, reason: '', cost: 0, lockedTotal: 0 };
    if (!out.hasLock) return out;
    const owners = Investment.getOwners(h);
    const locked = owners.filter((o) => Number(lock[o.ownerId]) > 0);
    out.cost = Number(Investment.holdingCost(h)) || 0;
    out.lockedTotal = locked.reduce((a, o) => a + Number(lock[o.ownerId]), 0);
    if (owners.length < 2 || !locked.length) out.reason = 'owner-kurang';
    else if (!(out.cost > 0)) out.reason = 'biaya-nol';
    else if (locked.length === owners.length) out.reason = 'tanpa-owner-bebas';
    else if (out.lockedTotal >= out.cost) out.reason = 'melebihi-biaya';
    else out.active = true;
    return out;
  },

  // setOwnerLock(id, lock) — S3189: simpan kunci nominal pokok per owner non-SELF ({ownerId: Rp}); kosong = hapus kunci.
  setOwnerLock(id, lock) {
    const h = Investment.getHolding(id);
    if (!h) throw new Error('Holding tidak ditemukan');
    Investment._stampTitipanTargets(h);
    const owners = Investment.getOwners(h);
    const clean = {};
    Object.keys(lock || {}).forEach((k) => {
      const n = Math.round(Number(lock[k]));
      if (n > 0 && owners.some((o) => String(o.ownerId) === String(k) && !o.isSelf)) clean[k] = n;
    });
    if (Object.keys(clean).length) h.ownerLock = clean; else delete h.ownerLock;
    Investment._syncTitipanDebt(h);
    _invSave();
    return h;
  },

  // getOwners(h) — AUD-008 (Sesi 462): SATU titik baca pemilik EFEKTIF holding, prioritas = MultiOwnerEngine.getOwners():
  //   1. h.owners valid (MultiOwnerEngine.validateOwners) dipakai apa adanya; 2. fundSource==='titipan' (legacy) disintesis
  //   1 baris non-SELF 100% dari h.titipanOwner (dibuat manual: nama field beda dgn aset.js); 3. selain itu default 100% SELF.
  // Cabang 1 & 3 delegasi penuh ke MultiOwnerEngine (0 duplikasi validasi/porsi).
  getOwners(h) {
    if (!h) return [];
    if (Array.isArray(h.owners) && typeof MultiOwnerEngine !== 'undefined') {
      const res = MultiOwnerEngine.getOwners(h);
      if (res && res.ok && !res.isSynthesized) return Investment._applyOwnerLock(h, res.owners);
    }
    if (h.fundSource === 'titipan') {
      const ownerName = (h.titipanOwner && String(h.titipanOwner).trim()) || 'Pemilik dana titipan';
      return [{ ownerId: 'titipan_investor', porsi: 100, ownerName, isSelf: false }];
    }
    return [{ ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri', isSelf: true }];
  },

  // setOwners(id, owners) — AUD-008 (Sesi 462): tulis daftar pemilik MULTI-OWNER
  // (>=1 baris, total porsi 100%, divalidasi MultiOwnerEngine.validateOwners() —
  // 0 validasi baru) ke holding. Kasus balik ke 1 owner SELF 100%: `h.owners`
  // dihapus & fundSource direset ke 'sendiri' supaya cuma ADA SATU sumber
  // kebenaran aktif per holding (h.owners ATAU fundSource/titipanOwner, tidak
  // dua-duanya sekaligus) — getOwners() di atas sudah toleran baca kondisi ini.
  setOwners(id, owners) {
    const h = Investment.getHolding(id);
    if (!h) throw new Error('Holding tidak ditemukan');
    if (typeof MultiOwnerEngine === 'undefined') throw new Error('MultiOwnerEngine belum dimuat');
    Investment._stampTitipanTargets(h); // S19-E #66c: sebelum porsi/pemilik berubah
    const writer = typeof OwnershipCanonicalWriter !== 'undefined' ? OwnershipCanonicalWriter : null;
    const res = writer ? writer.set(h, owners) : MultiOwnerEngine.setOwners(h, owners);
    if (!res.ok) throw new Error(res.reason);
    const nextOwners = res.entity.owners;
    if (res.remaps && res.remaps.length && h.ownerSettlement && typeof h.ownerSettlement === 'object') {
      res.remaps.forEach((m) => {
        if (Object.prototype.hasOwnProperty.call(h.ownerSettlement, m.oldId)) {
          h.ownerSettlement[m.newId] = h.ownerSettlement[m.oldId];
          delete h.ownerSettlement[m.oldId];
        }
      });
    }
    if (nextOwners.length === 1 && nextOwners[0].isSelf) {
      delete h.owners;
      h.fundSource = 'sendiri';
      h.titipanOwner = '';
    } else {
      h.owners = nextOwners;
      h.fundSource = nextOwners.some((o) => !o.isSelf) ? 'titipan' : 'sendiri';
    }
    Investment._syncTitipanDebt(h);
    _invSave();
    return h;
  },

  // getOwnerSettlement(h, ownerId) / setOwnerSettlement(id, ownerId, settlement) —
  // S660 (audit "kepemilikan bukan titipan", laporan user Agustus 2026): sebelum
  // sesi ini, SETIAP owner non-SELF (mis. istri pemilik emas asli, bukan dana
  // yang dititipkan buat dikelola) otomatis diperlakukan _syncTitipanDebt() sbg
  // "titipan" -> muncul entry Buku Utang seolah-olah ada kewajiban dikembalikan,
  // padahal tidak ada. `settlement` MEMISAHKAN 2 konsep yang sebelumnya digabung:
  //   - "siapa pemiliknya"      -> tetap h.owners/getOwners() (0 diubah)
  //   - "apakah ada kewajiban"  -> BARU, h.ownerSettlement (map ownerId->'titipan'|
  //     'milik'), TIDAK menyentuh skema h.owners/MultiOwnerEngine sama sekali.
  // Default TOLERAN ke 'titipan' kalau belum diisi/map belum ada -- 0 REGRESI utk
  // seluruh data existing (perilaku _syncTitipanDebt() persis sama sebelum sesi
  // ini kalau ownerSettlement tidak pernah dipanggil, sesuai target eksplisit
  // user "1 sesi 1 file, tanpa kehilangan perbaikan sebelumnya").
  // 'milik' = owner itu pemilik sungguhan (mis. emas istri sendiri) -> TIDAK
  // menghasilkan/mempertahankan entry Buku Utang utk owner ybs, TAPI tetap
  // muncul di getOwners() (porsi kepemilikan tidak berubah) sehingga tetap bisa
  // difilter per-owner (mis. "semua milik Istri") terpisah dari status titipan.
  //
  // BELUM ADA UI/filter sesi ini (fondasi + wiring _syncTitipanDebt saja) --
  // sesuai pola "1 task = 1 sesi" project ini; dropdown "Titipan / Milik
  // Sendiri" di investmentOwnersModal & filter list jadi sesi lanjutan.
  getOwnerSettlement(h, ownerId) {
    const map = h && typeof h === 'object' && h.ownerSettlement && typeof h.ownerSettlement === 'object' ? h.ownerSettlement : null;
    const v = map ? map[ownerId] : undefined;
    return v === 'milik' ? 'milik' : 'titipan';
  },
  setOwnerSettlement(id, ownerId, settlement) {
    const h = Investment.getHolding(id);
    if (!h) throw new Error('Holding tidak ditemukan');
    if (typeof ownerId !== 'string' || !ownerId.trim()) throw new Error('ownerId wajib diisi');
    const norm = settlement === 'milik' ? 'milik' : 'titipan';
    Investment._stampTitipanTargets(h); // S19-E #66c: sebelum status titipan/milik berubah
    h.ownerSettlement = (h.ownerSettlement && typeof h.ownerSettlement === 'object') ? h.ownerSettlement : {};
    if (norm === 'titipan') {
      delete h.ownerSettlement[ownerId];
    } else {
      h.ownerSettlement[ownerId] = 'milik';
    }
    Investment._syncTitipanDebt(h);
    _invSave();
    return h;
  },

  // holdingsByOwnerSettlement(ownerId, settlement) — query murni (0 mutasi):
  // semua holding di mana `ownerId` adalah salah satu owner EFEKTIF (lewat
  // getOwners(), toleran data lama) DAN status settlement-nya (getOwnerSettlement)
  // cocok `settlement` ('titipan'|'milik'). Ini titik jawab konkret kebutuhan
  // "filter kepemilikan Istri yang BUKAN titipan": panggil dgn
  // (ownerIdIstri, 'milik').
  holdingsByOwnerSettlement(ownerId, settlement) {
    if (typeof D === 'undefined' || !Array.isArray(D.investments)) return [];
    const norm = settlement === 'milik' ? 'milik' : 'titipan';
    return D.investments.filter((h) => {
      const owners = Investment.getOwners(h);
      const row = owners.find((o) => !o.isSelf && String(o.ownerId) === String(ownerId));
      return !!row && Investment.getOwnerSettlement(h, row.ownerId) === norm;
    });
  },

  // _syncTitipanDebt() — satu titik akses yang menjaga entry Buku Utang (D.debts) tetap sinkron
  // dgn holding 'titipan': nilai utang = holdingCost(h) (cost basis holding ini, angka yang SUDAH
  // ADA lewat holdingCost() di bawah — 0 rumus baru). Dipanggil tiap kali holding dibuat/diedit
  // ATAU cost basis-nya berubah lewat recomputeHolding() (buy/sell tx baru). fundSource='sendiri'
  // (atau balik dari 'titipan') otomatis menghapus entry utang yang tertaut, tidak menyisakan sampah.
  // `linkedInvestmentId` (Sesi 460): TAG di object utang itu sendiri (bukan cuma h.debtLinkId yang
  // nunjuk SATU ARAH dari holding ke utang) — pola SAMA PERSIS `linkedAssetId` di aset.js
  // (Aset._syncOwnerDebts()). Sebelum sesi ini, utang hasil titipan investasi TIDAK PUNYA penanda
  // apa pun di object-nya sendiri, jadi piutang-utang.js (badge "🔒 Titipan" & exclude dari
  // DebtStrategy) TIDAK BISA mengenalinya — cuma entri titipan ASET yang dikenali (S455).
  //
  // AUD-008 (Sesi 462): direvisi jadi 1 entry utang PER OWNER non-SELF dari
  // Investment.getOwners(h) — bukan cuma 1 entry per holding — pola SAMA PERSIS
  // Aset._syncOwnerDebts() (`linkedOwnerId` per baris). Holding single-owner lama
  // (fundSource='titipan', belum pernah pakai setOwners()) TETAP menghasilkan
  // TEPAT 1 entry (getOwners() sintesis 1 baris porsi 100%) dgn nilai yang SAMA
  // PERSIS seperti sebelumnya (holdingCost(h) * 100/100 = holdingCost(h)) — 0
  // regresi. h.debtLinkId (pointer lama, dipakai deleteHolding()/kode lama) tetap
  // diisi id-nya KALAU cuma ada 1 entry, supaya 100% backward compatible dgn
  // pemanggil yang masih baca field itu.
  // _titipanDebtPlan(debt, amount) — S19-E #66c. PURE: hitung {nilai, lunas} utang titipan yang
  // SUDAH ada untuk `amount` (= biaya x porsi) baru tanpa membuang pembayaran.
  //   target lama  = debt.titipanTargetNilai (kalau ada) | amount (utang lama tanpa penanda)
  //   lunas        : pengguna sudah menandai lunas. Selama amount <= target lama, nilai & lunas
  //                  dibiarkan. Kalau biaya naik (amount > target lama), selisihnya jadi utang baru
  //                  (lunas=false, nilai=selisih).
  //   belum lunas  : terbayar = max(0, target lama - nilai); nilai baru = max(0, amount - terbayar);
  //                  lunas = nilai baru <= 0. Nilai di ATAS target (naik manual) dianggap tanpa
  //                  pembayaran, jadi kembali ke amount seperti perilaku lama.
  _titipanDebtPlan(debt, amount) {
    const cur = Number(debt && debt.nilai) || 0;
    const rawTarget = debt ? Number(debt.titipanTargetNilai) : NaN;
    const hasMarker = !!(debt && debt.titipanTargetNilai != null && Number.isFinite(rawTarget));
    // Utang TANPA penanda (data lama, belum sempat dipasangi _stampTitipanTargets()) tidak bisa
    // dibedakan antara "biaya naik" dan "sudah dicicil" dari angka nilai saja, jadi dipakai perilaku
    // lama: nilai = amount. Pengecualian lunas: lunas & nilai > 0 = ditandai lunas oleh pengguna
    // (target lama = nilai itu); lunas & nilai 0 = lunas otomatis karena biaya 0 (target 0, jadi
    // beli lagi membuka utang baru seperti perilaku sebelum patch).
    const target = hasMarker ? rawTarget : (cur > 0 ? cur : 0);
    if (debt && debt.lunas && amount > 0) {
      if (amount <= target) return { nilai: debt.nilai, lunas: true };
      const sisa = Math.round(amount - target);
      return { nilai: sisa, lunas: sisa <= 0 };
    }
    const terbayar = hasMarker ? Math.max(0, target - cur) : 0;
    const nilai = Math.max(0, Math.round(amount - terbayar));
    return { nilai, lunas: nilai <= 0 };
  },

  // _stampTitipanTargets(h) — S19-E #66c. Pasang `titipanTargetNilai` pada utang titipan lama yang
  // belum punya penanda, memakai biaya x porsi pada kondisi SEKARANG. WAJIB dipanggil SEBELUM
  // biaya/porsi/pemilik holding diubah (updateHolding, setOwners, setOwnerSettlement,
  // recomputeHolding, migrasi owner), karena sync selalu berjalan di tiap perubahan itu: pada saat
  // sebelum perubahan, nilai utang lama == target kecuali ada pembayaran, jadi selisihnya BUKAN
  // akibat kenaikan biaya. Idempoten; utang yang sudah punya penanda tidak disentuh.
  _stampTitipanTargets(h) {
    if (!h || typeof D === 'undefined' || !Array.isArray(D.debts)) return;
    const pending = D.debts.filter((d) => d && d.linkedInvestmentId === h.id && (d.titipanTargetNilai == null || !Number.isFinite(Number(d.titipanTargetNilai))));
    if (!pending.length) return;
    const cost = Investment.holdingCost(h);
    const owners = Investment.getOwners(h).filter((o) => !o.isSelf && o.porsi > 0 && Investment.getOwnerSettlement(h, o.ownerId) !== 'milik');
    pending.forEach((d) => {
      const o = owners.find((x) => (x.ownerId || 'titipan_investor') === (d.linkedOwnerId || 'titipan_investor'));
      if (!o) return;
      const target = Math.round(cost * (o.porsi / 100));
      BillDebtPiutangCanonicalWriter.updateById('debts', d.id, (d0) => { d0.titipanTargetNilai = target; });
    });
  },

  _syncTitipanDebt(h) {
    if (!h || typeof D === 'undefined' || !D.debts) return;
    if (h.ownerLock && Array.isArray(h.owners)) h.owners = Investment._applyOwnerLock(h, h.owners); // S3189: porsi tersimpan ikut kunci nominal
    // S660: owner non-SELF dgn settlement==='milik' (pemilik sungguhan, mis.
    // emas istri sendiri -- BUKAN dana dititipkan) sengaja DIKECUALIKAN dari
    // sinkronisasi Buku Utang di bawah -- lihat komentar getOwnerSettlement()
    // di atas. Default 'titipan' (owner tanpa entry di h.ownerSettlement) tetap
    // ikut disinkron persis seperti sebelum sesi ini, 0 regresi.
    const owners = Investment.getOwners(h).filter((o) => !o.isSelf && o.porsi > 0 && Investment.getOwnerSettlement(h, o.ownerId) !== 'milik');
    const cost = Investment.holdingCost(h);
    const catatan = `Dana titipan investasi: ${h.name}`;
    const existingLinked = D.debts.filter((d) => d.linkedInvestmentId === h.id);
    const keepIds = new Set();
    owners.forEach((o) => {
      const ownerId = o.ownerId || 'titipan_investor';
      const amount = Math.round(cost * (o.porsi / 100)); // S2819: rupiah utuh
      let debt = existingLinked.find((d) => (d.linkedOwnerId || 'titipan_investor') === ownerId);
      if (debt) {
        // S19-E #66c: JANGAN menimpa pembayaran. Pembayaran utang tidak punya field sendiri: ia
        // langsung mengurangi `nilai` (lihat syncDebtBalanceOnPaymentEdit) atau menandai `lunas`.
        // Tanpa guard ini tiap sync (tiap transaksi beli/jual, tiap Simpan Porsi) memulihkan
        // nilai = biaya x porsi dan membuang cicilan yang sudah dibayar.
        // `titipanTargetNilai` = nilai yang ditulis sync TERAKHIR (angka "belum dibayar sama sekali").
        // Terbayar = target lama - nilai sekarang. Utang lama tanpa penanda memakai `amount` sekarang
        // sebagai target lama (asumsi: selisih = pembayaran; sync lama selalu menulis nilai = amount).
        const plan = Investment._titipanDebtPlan(debt, amount);
        BillDebtPiutangCanonicalWriter.updateById('debts',debt.id,d0=>Object.assign(d0,{name:o.ownerName,nilai:plan.nilai,catatan,lunas:plan.lunas,titipanTargetNilai:amount,linkedInvestmentId:h.id,linkedOwnerId:ownerId}));
      } else {
        debt = { id: _invUid(), name: o.ownerName, nilai: amount, bunga: 0, cicilanBulanan: 0, tanggal: _invToday(), jatuhTempo: '', catatan, lunas: amount <= 0, titipanTargetNilai: amount, linkedInvestmentId: h.id, linkedOwnerId: ownerId };
        BillDebtPiutangCanonicalWriter.add('debts',debt);
      }
      keepIds.add(ownerId);
    });
    BillDebtPiutangCanonicalWriter.removeByPredicate('debts',(d)=>d.linkedInvestmentId === h.id && !keepIds.has(d.linkedOwnerId || 'titipan_investor'));
    const linkedNow = D.debts.filter((d) => d.linkedInvestmentId === h.id);
    h.debtLinkId = linkedNow.length === 1 ? linkedNow[0].id : null;
  },

  // migrateLegacyTitipanOwners() — Sesi 545 (GAP3-AUD-001, docs/BUG_REGISTRY.md,
  // ditutup via audit dokumentasi s485f/PATCH-README-s485f-gap3-audit-closeout.md).
  // Migrasi SEKALI JALAN: holding legacy fundSource==='titipan' yang BELUM PERNAH
  // lewat setOwners() (h.owners belum array) selalu balik ownerId LITERAL
  // 'titipan_investor' dari getOwners() (branch sintesis di atas) — SEMUA holding
  // titipan legacy beda orang collapse jadi 1 identitas yang sama kalau
  // dibandingkan lintas holding/lintas domain (Aset pakai OwnerRegistry sejak
  // S490, baris baru Investasi pakai OwnerRegistry sejak S491 — HANYA jalur
  // sintesis legacy ini yang belum). Fungsi ini menulis h.owners eksplisit
  // (derive ownerId per NAMA via OwnerRegistry.findOrCreate(), API resmi S489,
  // 0 fungsi match baru) supaya holding lama masuk ke jalur MultiOwnerEngine
  // (cabang 1 getOwners(), bukan sintesis 'titipan_investor' lagi) — pola SAMA
  // PERSIS Investment.setOwners() yang sudah dipakai user lewat UI "⚖️ Atur
  // Porsi Kepemilikan", cuma dipanggil otomatis untuk data lama.
  //
  // KENAPA TIDAK lazy di DALAM getOwners() itu sendiri (opsi yang ditolak):
  // getOwners() dipanggil berkali-kali per render (getter murni, 0 side-effect
  // sejak awal file ini) — OwnerRegistry.findOrCreate() PUNYA side-effect (push
  // ke D.ownerRegistry + save()), itu pelanggaran kontrak getter kalau ditaruh
  // di sana. Lebih parah lagi: ownerId hasil sintesis lazy akan BEDA dari
  // 'titipan_investor' literal yang SUDAH tersimpan di D.debts[].linkedOwnerId
  // entri lama → _syncTitipanDebt() (dipanggil dari banyak titik) jadi salah
  // cocok, entri utang lama KEBUANG & dibuat ulang dgn `id` baru tiap kali beda
  // sesi render. Migrasi eksplisit sekali-jalan (fungsi ini) menghindari itu.
  //
  // KONTINUITAS UTANG: entri D.debts hasil _syncTitipanDebt() versi LAMA
  // tersimpan dgn `linkedOwnerId:'titipan_investor'` literal. Kalau field itu
  // tidak disesuaikan LEBIH DULU, _syncTitipanDebt() yang dipanggil dari
  // setOwners() di bawah TIDAK akan menemukan entri lama itu (karena mencari
  // `linkedOwnerId===ownerId baru dari registry`) → entri lama KEBUANG, entri
  // baru dibuat dgn `id` baru (histori/status `lunas` hilang). Makanya baris
  // `linkedOwnerId` di-relabel MANUAL di sini dulu (SEBELUM setOwners()
  // dipanggil) supaya _syncTitipanDebt() mencocokkan & meng-UPDATE entri
  // existing, bukan hapus+buat baru — 0 perubahan `id`/histori `lunas` pada
  // entri utang yang sudah ada.
  //
  // IDEMPOTENT: holding yang SUDAH punya `h.owners` (array) di-skip
  // (`Array.isArray(h.owners)` check) — jalan ulang fungsi ini aman, 0 efek
  // kalau dipanggil lagi setelah migrasi pertama.
  //
  // TIDAK di-wire ke boot/auto-run sesi ini (disiplin "1 task = 1 sesi" sama
  // persis S489: fondasi dulu, TANPA wiring) — keputusan KAPAN/DI MANA
  // dipanggil (mis. sekali saat boot, atau tombol manual) sengaja ditunda ke
  // sesi terpisah yang eksplisit memutuskan itu.
  //
  // Return: {migrated, skipped} — jumlah holding yang dimigrasi vs dilewati
  // (bukan 'titipan' atau sudah punya owners[]).
  migrateLegacyTitipanOwners() {
    if (typeof D === 'undefined' || !Array.isArray(D.investments)) return { migrated: 0, skipped: 0 };
    if (typeof OwnerRegistry === 'undefined' || typeof OwnerRegistry.findOrCreate !== 'function') {
      throw new Error('OwnerRegistry belum dimuat');
    }
    let migrated = 0;
    let skipped = 0;
    D.investments.forEach((h) => {
      if (!h || h.fundSource !== 'titipan' || Array.isArray(h.owners)) { skipped++; return; }
      const ownerName = (h.titipanOwner && String(h.titipanOwner).trim()) || 'Pemilik dana titipan';
      Investment._stampTitipanTargets(h); // S19-E #66c: sebelum linkedOwnerId di-relabel
      const ownerId = OwnerRegistry.findOrCreate(ownerName);
      if (Array.isArray(D.debts)) {
        D.debts.forEach((d) => {
          if (d && d.linkedInvestmentId === h.id && (d.linkedOwnerId || 'titipan_investor') === 'titipan_investor') {
            BillDebtPiutangCanonicalWriter.updateById('debts',d.id,d0=>{d0.linkedOwnerId=ownerId;});
          }
        });
      }
      Investment.setOwners(h.id, [{ ownerId, porsi: 100, ownerName, isSelf: false }]);
      migrated++;
    });
    return { migrated, skipped };
  },

  // migrateOwnersToRegistry() — R2 (audit ownership/titipan, lanjutan GAP3-AUD-001
  // S545/546): pola SAMA PERSIS Aset.migrateOwnersToRegistry() — baris h.owners[]
  // non-SELF yang dibuat SEBELUM investmentOwnersModal disambungkan ke
  // OwnerRegistry (S491) masih pakai ownerId lama (uid() ad-hoc); ini beda kasus
  // dari migrateLegacyTitipanOwners() di atas (yang menyasar fundSource==='titipan'
  // single-owner legacy, BELUM PERNAH punya h.owners[] array sama sekali).
  // Relabel D.debts[].linkedOwnerId LEBIH DULU (kontinuitas histori/lunas), baru
  // ganti ownerId baris. IDEMPOTENT. GUARD tabrakan sama persis versi Aset (skip
  // utuh 1 holding kalau konsolidasi bikin 2 baris ownerId sama).
  migrateOwnersToRegistry() {
    if (typeof D === 'undefined' || !Array.isArray(D.investments)) return { migrated: 0, skipped: 0, conflicts: 0 };
    if (typeof OwnerRegistry === 'undefined' || typeof OwnerRegistry.findOrCreate !== 'function') {
      throw new Error('OwnerRegistry belum dimuat');
    }
    let migrated = 0, skipped = 0, conflicts = 0;
    D.investments.forEach((h) => {
      if (!h || !Array.isArray(h.owners) || !h.owners.length) { skipped++; return; }
      const plan = [];
      let touched = false;
      h.owners.forEach((o) => {
        if (!o || o.isSelf || !o.ownerName) return;
        const canonical = OwnerRegistry.findOrCreate(String(o.ownerName).trim());
        if (canonical !== o.ownerId) { plan.push({ row: o, oldId: o.ownerId, newId: canonical }); touched = true; }
      });
      if (!touched) { skipped++; return; }
      const resultIds = h.owners.map((o) => (o && !o.isSelf && plan.some((p) => p.row === o)) ? plan.find((p) => p.row === o).newId : (o ? o.ownerId : null));
      const nonSelfResultIds = h.owners.map((o, i) => ({ o, id: resultIds[i] })).filter((x) => x.o && !x.o.isSelf).map((x) => x.id);
      if (new Set(nonSelfResultIds).size !== nonSelfResultIds.length) { conflicts++; return; }
      Investment._stampTitipanTargets(h); // S19-E #66c: sebelum linkedOwnerId di-relabel
      plan.forEach(({ row, oldId, newId }) => {
        if (Array.isArray(D.debts)) {
          D.debts.forEach((d) => { if (d && d.linkedInvestmentId === h.id && (d.linkedOwnerId || 'titipan_investor') === oldId) BillDebtPiutangCanonicalWriter.updateById('debts',d.id,d0=>{d0.linkedOwnerId=newId;}); });
        }
        row.ownerId = newId;
      });
      Investment._syncTitipanDebt(h);
      migrated += plan.length;
    });
    return { migrated, skipped, conflicts };
  },

  // Hitung ulang unit & avgPrice sebuah holding murni dari riwayat transaksi
  // 'beli'/'jual' (metode average cost), diurutkan berdasarkan tanggal lalu
  // createdAt sebagai tie-breaker supaya urutan input yang tanggalnya sama
  // tetap deterministik.
  recomputeHolding(investmentId, options = {}) {
    const h = Investment.getHolding(investmentId);
    if (!h) return null;
    // S19-E #66c: pasang penanda target utang titipan lama pada biaya SEBELUM dihitung ulang di bawah
    // (supaya kenaikan biaya dari transaksi beli tidak terbaca sebagai "pembayaran").
    Investment._stampTitipanTargets(h);
    const txs = Investment.getTransactions({ investmentId })
      .filter((t) => t.type === 'beli' || t.type === 'jual')
      .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : (a.createdAt || 0) - (b.createdAt || 0)));
    let unit = 0;
    let totalCost = 0;
    let avgPrice = 0;
    for (const t of txs) {
      const qty = Math.max(0, t.qty || 0);
      const fee = t.fee || 0;
      if (t.type === 'beli') {
        totalCost += qty * (t.price || 0) + fee;
        unit += qty;
        avgPrice = unit > 0 ? totalCost / unit : 0;
      } else {
        const sellQty = Math.min(qty, unit);
        t.realizedGain = (t.price || 0) * sellQty - avgPrice * sellQty - fee;
        totalCost -= avgPrice * sellQty;
        unit -= sellQty;
        if (unit <= 0) { unit = 0; totalCost = 0; avgPrice = 0; }
      }
    }
    h.unit = unit;
    h.avgPrice = avgPrice;
    Investment._syncTitipanDebt(h);
    if (options.persist !== false) _invSave();
    return h;
  },

  // ---------- Transaksi (Beli / Jual / Dividen) ----------

  getTransactions({ investmentId, type, from, to } = {}) {
    let list = D.investmentTx || [];
    if (investmentId !== undefined) list = list.filter((t) => String(t.investmentId) === String(investmentId));
    if (type) list = list.filter((t) => t.type === type);
    if (from) list = list.filter((t) => t.date >= from);
    if (to) list = list.filter((t) => t.date <= to);
    return list.slice().sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : (b.createdAt || 0) - (a.createdAt || 0)));
  },

  // ---------- Alokasi laba/rugi pemilik (manual per instrumen) ----------
  // Ledger ini hanya mencatat pembagian hasil secara internal; TIDAK membuat
  // transaksi kas/pembayaran. Profit hanya boleh dialokasikan dari dividen
  // atau capital gain jual yang SUDAH direalisasikan. Kerugian jual dicatat
  // manual dengan catatan perjanjian instrumen yang diwajibkan.
  getOwnerAllocations({ investmentId, sourceTxId, type } = {}) {
    let rows = (typeof D !== 'undefined' && Array.isArray(D.investmentOwnerAllocations)) ? D.investmentOwnerAllocations : [];
    if (investmentId !== undefined) rows = rows.filter(r => String(r.investmentId) === String(investmentId));
    if (sourceTxId !== undefined) rows = rows.filter(r => String(r.sourceTxId) === String(sourceTxId));
    if (type) rows = rows.filter(r => r.type === type);
    return rows.slice().sort((a,b) => (Number(a.createdAt)||0) - (Number(b.createdAt)||0));
  },

  ownerAllocationCapacity(sourceTxId, type) {
    const tx = (D.investmentTx || []).find(t => String(t.id) === String(sourceTxId));
    if (!tx) return { eligible: 0, allocated: 0, remaining: 0, source: null };
    let eligible = 0;
    if (type === 'profit') {
      if (tx.type === 'dividen') eligible = Math.max(0, Number(tx.amount) || 0);
      else if (tx.type === 'jual') eligible = Math.max(0, Number(tx.realizedGain) || 0);
    } else if (type === 'loss' && tx.type === 'jual') {
      eligible = Math.max(0, -(Number(tx.realizedGain) || 0));
    }
    const allocated = Investment.getOwnerAllocations({ sourceTxId, type })
      .reduce((sum, row) => sum + Math.max(0, Number(row.totalAmount) || 0), 0);
    const remaining = Math.max(0, eligible - allocated);
    return { eligible, allocated, remaining, source: tx };
  },

  recordOwnerAllocation({ sourceTxId, type, allocations, agreementNote, notes } = {}) {
    if (type !== 'profit' && type !== 'loss') throw new Error('Jenis alokasi tidak valid');
    const tx = (D.investmentTx || []).find(t => String(t.id) === String(sourceTxId));
    if (!tx) throw new Error('Transaksi sumber tidak ditemukan');
    const h = Investment.getHolding(tx.investmentId);
    if (!h) throw new Error('Holding sumber tidak ditemukan');
    const capacity = Investment.ownerAllocationCapacity(sourceTxId, type);
    if (!(capacity.remaining > 0)) throw new Error('Tidak ada laba/rugi terealisasi yang masih dapat dialokasikan');
    if (type === 'loss' && !String(agreementNote || '').trim()) {
      throw new Error('Catatan perjanjian pembebanan kerugian wajib diisi');
    }
    if (!Array.isArray(allocations) || !allocations.length) throw new Error('Alokasi pemilik wajib diisi');
    const owners = Investment.getOwners(h);
    const seen = new Set();
    const normalized = allocations.map((row) => {
      const ownerId = String(row && row.ownerId || '').trim();
      const amount = Number(row && row.amount);
      if (!ownerId || seen.has(ownerId)) throw new Error('Pemilik alokasi kosong atau duplikat');
      seen.add(ownerId);
      if (!Number.isFinite(amount) || amount <= 0) throw new Error('Nominal alokasi harus lebih dari 0');
      const owner = owners.find(o => String(o.ownerId) === ownerId);
      if (!owner) throw new Error('Pemilik alokasi tidak terdaftar pada holding ini: ' + ownerId);
      return { ownerId, ownerName: String(owner.ownerName || ownerId), porsiSnapshot: Number(owner.porsi) || 0, amount };
    });
    const totalAmount = normalized.reduce((sum, row) => sum + row.amount, 0);
    if (totalAmount > capacity.remaining + 0.000001) throw new Error('Total alokasi melebihi laba/rugi terealisasi yang masih tersedia');
    const beforeRows = Array.isArray(D.investmentOwnerAllocations) ? D.investmentOwnerAllocations.slice() : null;
    const beforeAgreement = h.lossAgreementNote;
    const record = {
      id: _invUid(), investmentId: h.id, sourceTxId: tx.id, type,
      date: tx.date || _invToday(), totalAmount, allocations: normalized,
      agreementNote: type === 'loss' ? String(agreementNote).trim() : '',
      notes: String(notes || '').trim(), createdAt: Date.now(),
    };
    try {
      D.investmentOwnerAllocations = Array.isArray(D.investmentOwnerAllocations) ? D.investmentOwnerAllocations : [];
      D.investmentOwnerAllocations.push(record);
      if (type === 'loss') h.lossAgreementNote = record.agreementNote;
      if (_invSave() === false) throw new Error('Penyimpanan alokasi laba/rugi gagal');
      return record;
    } catch (err) {
      D.investmentOwnerAllocations = beforeRows || [];
      if (beforeAgreement === undefined) delete h.lossAgreementNote; else h.lossAgreementNote = beforeAgreement;
      try { _invSave(); } catch { /* rollback in-memory tetap dilakukan */ }
      throw err;
    }
  },

  // AUD-INV-SRC (sesi ini) — parameter baru `accountId` (OPSIONAL, backward compatible:
  // pemanggil lama yang tidak mengirim field ini tetap jalan persis seperti sebelumnya, 0
  // regresi). Kalau diisi, tx Beli/Jual holding ini otomatis bikin 1 transaksi tertaut di
  // D.transactions (expense utk Beli, income utk Jual) -- pola SAMA PERSIS
  // Renov.saveItem()/togglePaid() (modules/home/renovasi.js, `accountId` -> D.transactions.push
  // dgn category/note/date, TANPA update saldo manual krn saldo akun selalu DITURUNKAN dari
  // D.transactions, bukan field tersendiri). `tx.linkedTxId` menyimpan id transaksi Keuangan
  // itu (dibaca UI utk refresh renderKeuangan()/renderDashboard() & pesan konfirmasi hapus,
  // dihapus otomatis oleh deleteTransaction() di bawah). Dividen SENGAJA tidak disinkron di
  // sesi ini (di luar scope "Beli/Jual" yang diminta) -- accountId utk tipe itu diabaikan.
  addTransaction({ investmentId, type, date, qty, price, fee, amount, notes, accountId } = {}) {
    const h = Investment.getHolding(investmentId);
    if (!h) throw new Error('Holding tidak ditemukan');
    if (!['beli', 'jual', 'dividen'].includes(type)) throw new Error('Jenis transaksi tidak valid');
    const txDate = date || _invToday();
    if (!_invValidTxDate(txDate)) throw new Error('Tanggal transaksi tidak valid atau terlalu jauh di masa depan');
    const txQty = (type === 'beli' || type === 'jual') ? Number(qty) : 0;
    const txPrice = (type === 'beli' || type === 'jual') ? Number(price) : 0;
    const txFee = fee === undefined || fee === null || fee === '' ? 0 : Number(fee);
    const txAmount = type === 'dividen' ? Number(amount) : 0;
    if (!Number.isFinite(txFee) || txFee < 0) throw new Error('Biaya transaksi tidak boleh negatif atau tidak valid');
    if ((type === 'beli' || type === 'jual') && (!Number.isFinite(txQty) || txQty <= 0)) throw new Error('Jumlah unit wajib diisi & lebih dari 0');
    if ((type === 'beli' || type === 'jual') && (!Number.isFinite(txPrice) || txPrice <= 0)) throw new Error('Harga per unit wajib lebih dari 0');
    if (type === 'dividen' && (!Number.isFinite(txAmount) || txAmount <= 0)) throw new Error('Nominal dividen wajib diisi & lebih dari 0');

    D.investmentTx = D.investmentTx || [];
    const tx = {
      id: _invUid(), investmentId: h.id, type, date: txDate,
      qty: txQty, price: txPrice, fee: txFee, amount: txAmount,
      notes: notes || '', realizedGain: 0, createdAt: Date.now(),
      accountId: accountId || '', linkedTxId: null,
    };
    // R8 #56: snapshot menjaga posisi, riwayat, utang titipan, dan kas tetap satu kesatuan bila salah satu tahap gagal.
    const snapshot = {
      investmentTx: JSON.parse(JSON.stringify(D.investmentTx)),
      transactions: JSON.parse(JSON.stringify(D.transactions || [])),
      debts: JSON.parse(JSON.stringify(D.debts || [])),
      categories: D.categories===undefined?null:JSON.parse(JSON.stringify(D.categories)),
      holding: JSON.parse(JSON.stringify(h)),
    };
    try {
      const prior = D.investmentTx.filter(t => t && String(t.investmentId) === String(h.id) && (t.type === 'beli' || t.type === 'jual'));
      if ((type === 'beli' || type === 'jual') && prior.length === 0 && Number(h.unit) > 0) {
        D.investmentTx.push({id:_invUid(),investmentId:h.id,type:'beli',date:_invValidTxDate(h.purchaseDate)?h.purchaseDate:txDate,qty:Number(h.unit),price:Number(h.avgPrice)||0,fee:0,amount:0,notes:'Saldo awal (otomatis)',realizedGain:0,createdAt:Math.max(0,Number(tx.createdAt)-1),accountId:'',linkedTxId:null});
      }
      if (type === 'beli' || type === 'jual') {
        const check = _invChronologyCheck(D.investmentTx.concat([tx]));
        if (!check.ok) throw new Error(check.reason);
      }
      D.investmentTx.push(tx);
      if (type === 'beli' || type === 'jual') Investment.recomputeHolding(h.id, {persist:false});
      if (!_invOwnerAllocationLedgerValid(h.id)) throw new Error('Transaksi akan membuat alokasi laba/rugi historis melebihi hasil terealisasi; koreksi alokasi terlebih dahulu');
      if (accountId && (type === 'beli' || type === 'jual') && typeof D !== 'undefined' && D.accounts && D.accounts.some(a => String(a.id) === String(accountId))) {
        if (typeof FinanceCategorySOT !== 'undefined' && typeof FinanceCategorySOT.ensureCategory === 'function') FinanceCategorySOT.ensureCategory(type === 'beli' ? 'expense' : 'income', {name:'Investasi',emoji:'📈'});
        const linkedAmount = (txQty * txPrice) + (type === 'beli' ? txFee : -txFee);
        if (!Number.isFinite(linkedAmount) || linkedAmount <= 0 || linkedAmount > 999000000000) throw new Error('Nilai transaksi setelah biaya harus lebih dari 0 dan maksimal Rp999 miliar');
        const linked = {id:_invUid(),type:type==='beli'?'expense':'income',amount:linkedAmount,category:'Investasi',subcategory:'',accountId,payMethod:'tunai',note:(type==='beli'?'Beli Investasi: ':'Jual Investasi: ')+h.name+(notes?' ('+notes+')':''),date:txDate,investmentTxLinkId:tx.id};
        if(typeof FinanceTxSOT!=='undefined') FinanceTxSOT.create(linked); else throw new Error('FINANCE_TX_SOT_REQUIRED');
        tx.linkedTxId=linked.id;
      }
      const saved = _invSave();
      if (saved === false) throw new Error('Penyimpanan transaksi investasi gagal');
      return tx;
    } catch (err) {
      D.investmentTx = snapshot.investmentTx;
      D.transactions = snapshot.transactions;
      _invRestoreDebts(snapshot.debts);
      if(snapshot.categories===null)delete D.categories;else D.categories=snapshot.categories;
      Object.keys(h).forEach(k=>delete h[k]);Object.assign(h,snapshot.holding);
      try { _invSave(); } catch { /* snapshot in-memory tetap dipulihkan */ }
      throw err;
    }
  },

  deleteTransaction(id) {
    const tx = (D.investmentTx || []).find(t => String(t.id) === String(id));
    if (!tx) return false;
    if ((D.investmentOwnerAllocations || []).some((row) => row && String(row.sourceTxId) === String(id))) {
      throw new Error('Transaksi tidak dapat dihapus karena sudah memiliki riwayat alokasi laba/rugi pemilik');
    }
    const h = Investment.getHolding(tx.investmentId);
    const remaining = (D.investmentTx || []).filter(t => String(t.id) !== String(id));
    // R8 #56: jangan hapus pembelian bila transaksi jual sesudahnya jadi kekurangan unit.
    if ((tx.type === 'beli' || tx.type === 'jual') && !_invChronologyCheck(remaining).ok) throw new Error('Transaksi tidak dapat dihapus karena riwayat jual setelahnya membutuhkan unit dari transaksi ini');
    const snapshot = {investmentTx:JSON.parse(JSON.stringify(D.investmentTx||[])),transactions:JSON.parse(JSON.stringify(D.transactions||[])),debts:JSON.parse(JSON.stringify(D.debts||[])),categories:D.categories===undefined?null:JSON.parse(JSON.stringify(D.categories)),holding:h?JSON.parse(JSON.stringify(h)):null};
    try {
      D.investmentTx = remaining;
      if (tx.type === 'beli' || tx.type === 'jual') Investment.recomputeHolding(tx.investmentId,{persist:false});
      if (!_invOwnerAllocationLedgerValid(tx.investmentId)) throw new Error('Penghapusan akan membuat alokasi laba/rugi historis tidak valid; transaksi dipertahankan');
      if (tx.linkedTxId) {
        if (typeof FinanceTxSOT === 'undefined' || !FinanceTxSOT) throw new Error('FINANCE_TX_SOT_REQUIRED');
        FinanceTxSOT.removeWhere(t => t && String(t.id) === String(tx.linkedTxId));
      }
      const saved=_invSave();
      if(saved===false)throw new Error('Penyimpanan penghapusan transaksi investasi gagal');
      return true;
    } catch(err) {
      D.investmentTx=snapshot.investmentTx;D.transactions=snapshot.transactions;_invRestoreDebts(snapshot.debts);
      if(snapshot.categories===null)delete D.categories;else D.categories=snapshot.categories;
      if(h&&snapshot.holding){Object.keys(h).forEach(k=>delete h[k]);Object.assign(h,snapshot.holding);}
      try{_invSave();}catch{/* best-effort persist rollback; snapshot in-memory sudah dipulihkan */}
      throw err;
    }
  },

  // ---------- Nilai / Capital Gain-Loss / ROI ----------

  holdingValue(h) {
    return (h.unit || 0) * (h.currentPrice || h.avgPrice || 0);
  },
  holdingCost(h) {
    return (h.unit || 0) * (h.avgPrice || 0);
  },
  holdingGainLoss(h) {
    return Investment.holdingValue(h) - Investment.holdingCost(h);
  },
  holdingROI(h) {
    const cost = Investment.holdingCost(h);
    return cost > 0 ? (Investment.holdingGainLoss(h) / cost) * 100 : 0;
  },

  // holdingYieldPct(h) — s476a2: CAGR tahunan per-holding, REPLIKASI PERSIS formula lama
  // (Aset.investmentPerformance(), aset.js: ((nilai/buku)^(365/hari)-1)*100), cuma ganti
  // sumber nilai/buku ke holdingValue()/holdingCost() (SUDAH ADA, 0 rumus baru) & sumber
  // tanggal ke h.purchaseDate. null kalau purchaseDate belum diisi / cost<=0 / durasi <1
  // hari / hasil non-finite (pola guard SAMA PERSIS versi lama).
  holdingYieldPct(h) {
    if (!h || !h.purchaseDate) return null;
    const cost = Investment.holdingCost(h);
    if (!(cost > 0)) return null;
    const value = Investment.holdingValue(h);
    const days = (new Date(todayStr()).getTime() - new Date(h.purchaseDate).getTime()) / 86400000;
    // S19-C #65: CAGR hanya bermakna untuk umur >= 1 tahun (1% dalam 1 hari tampil 3678%/tahun).
    // Umur < 365 hari -> null (UI: "belum cukup data"); ROI total tetap tampil lewat roiPct.
    if (!(days >= 365)) return null;
    const years = days / 365;
    const cagr = (Math.pow(value / cost, 1 / years) - 1) * 100;
    return isFinite(cagr) ? cagr : null;
  },

  // Total capital gain/loss yang SUDAH direalisasikan lewat transaksi 'jual'
  // (opsional difilter per holding).
  realizedGainLoss(investmentId) {
    return Investment.getTransactions({ investmentId, type: 'jual' })
      .reduce((s, t) => s + (t.realizedGain || 0), 0);
  },

  dividendTotal(investmentId, year) {
    let list = Investment.getTransactions({ investmentId, type: 'dividen' });
    if (year) list = list.filter((t) => String(t.date).slice(0, 4) === String(year));
    return list.reduce((s, t) => s + (t.amount || 0), 0);
  },

  // ---------- Ringkasan Portofolio & Alokasi Aset ----------

  // portfolioSummary() — Sesi 193 (Ownership Sync): holdings difilter
  // isHoldingOwnershipSelf() dulu (0 rumus baru, cuma nambah 1 filter di
  // awal). totalDividend/totalRealizedGain SEBELUMNYA dihitung lewat
  // dividendTotal()/realizedGainLoss() TANPA investmentId (agregat semua
  // holding sekaligus) — sekarang dijumlah PER holding SELF yang lolos
  // filter (Investment.dividendTotal(h.id)/realizedGainLoss(h.id), fungsi
  // yang SUDAH ADA, 0 logic baru), supaya holding non-SELF ikut
  // dikecualikan dari kedua total itu juga.
  portfolioSummary() {
    const holdings = Investment.getHoldings().filter(isHoldingOwnershipSelf);
    const totalValue = holdings.reduce((s, h) => s + (typeof MultiOwnerEngine !== 'undefined' ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingValue(h)) : Investment.holdingValue(h)), 0);
    // S19-B-17: biaya diskalakan dengan porsi SELF yang sama seperti nilai (sebelumnya biaya penuh -> untung/ROI patungan salah).
    const totalCost = holdings.reduce((s, h) => s + (typeof MultiOwnerEngine !== 'undefined' ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingCost(h)) : Investment.holdingCost(h)), 0);
    const totalGainLoss = totalValue - totalCost;
    const roiPct = totalCost > 0 ? (totalGainLoss / totalCost) * 100 : 0;
    const totalDividend = holdings.reduce((s, h) => s + Investment.dividendTotal(h.id), 0);
    const totalRealizedGain = holdings.reduce((s, h) => s + Investment.realizedGainLoss(h.id), 0);
    // yieldPct (s476a2) — rata-rata tertimbang (bobot=holdingCost) dari holdingYieldPct()
    // tiap holding, REPLIKASI PERSIS pola agregasi lama (aset.js investmentPerformance():
    // cagrSum+=cagr*buku; cagrWeight+=buku; yieldPct=cagrSum/cagrWeight). null kalau tidak
    // ada holding dgn purchaseDate valid (sama seperti lama: yieldPct null kalau
    // cagrWeight=0).
    let cagrSum = 0;
    let cagrWeight = 0;
    holdings.forEach((h) => {
      const y = Investment.holdingYieldPct(h);
      if (y != null) {
        const cost = Investment.holdingCost(h);
        cagrSum += y * cost;
        cagrWeight += cost;
      }
    });
    const yieldPct = cagrWeight ? (cagrSum / cagrWeight) : null;
    return {
      holdingsCount: holdings.length,
      totalValue,
      totalCost,
      totalGainLoss,
      roiPct,
      yieldPct,
      totalDividend,
      totalRealizedGain,
    };
  },

  // assetAllocation() — Sesi 193 (Ownership Sync): holdings difilter
  // isHoldingOwnershipSelf() dulu (0 rumus baru, cuma nambah 1 filter).
  assetAllocation() {
    const holdings = Investment.getHoldings().filter(isHoldingOwnershipSelf);
    // S19-B-18: penyebut = nilai porsi SELF (sama dengan pembilang byType), bukan nilai penuh.
    const totalValue = holdings.reduce((s, h) => s + (typeof MultiOwnerEngine !== 'undefined' ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingValue(h)) : Investment.holdingValue(h)), 0);
    const byType = new Map();
    for (const h of holdings) {
      const v = typeof MultiOwnerEngine !== 'undefined' ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingValue(h)) : Investment.holdingValue(h);
      byType.set(h.type, (byType.get(h.type) || 0) + v);
    }
    return Array.from(byType.entries())
      .map(([type, value]) => ({ type, value, pct: totalValue > 0 ? (value / totalValue) * 100 : 0 }))
      .sort((a, b) => b.value - a.value);
  },

  // ---------- Analitik Portofolio (S3128) ----------
  // Semua fungsi di bawah MURNI BACA (0 mutasi D). Nilai selalu porsi SELF (pola sama
  // portfolioSummary()/assetAllocation()).
  _selfVal(h, raw) {
    return typeof MultiOwnerEngine !== 'undefined' ? MultiOwnerEngine.selfOwnedValue(h, raw) : raw;
  },
  _selfTotalValue() {
    return Investment.getHoldings().filter(isHoldingOwnershipSelf)
      .reduce((s, h) => s + Investment._selfVal(h, Investment.holdingValue(h)), 0);
  },
  // holdingWeightPct(h) — bobot holding (porsi SELF) terhadap total portofolio SELF, 0..100.
  // null kalau holding bukan milik sendiri / total 0.
  holdingWeightPct(h, totalSelf) {
    if (!h || !isHoldingOwnershipSelf(h)) return null;
    const total = totalSelf != null ? totalSelf : Investment._selfTotalValue();
    if (!(total > 0)) return null;
    return (Investment._selfVal(h, Investment.holdingValue(h)) / total) * 100;
  },
  // concentrationWarnings() — peringatan konsentrasi: satu jenis > maxTypePct atau satu
  // holding > maxHoldingPct dari portofolio. Balikin array string (kosong = aman).
  concentrationWarnings(maxTypePct = 50, maxHoldingPct = 30) {
    const out = [];
    const alloc = Investment.assetAllocation();
    alloc.forEach((a) => {
      if (a.pct > maxTypePct && alloc.length > 1) out.push(a.type + ' ' + a.pct.toFixed(0) + '% dari portofolio (batas wajar ' + maxTypePct + '%)');
    });
    const total = Investment._selfTotalValue();
    Investment.getHoldings().filter(isHoldingOwnershipSelf).forEach((h) => {
      const w = Investment.holdingWeightPct(h, total);
      if (w != null && w > maxHoldingPct && alloc.length > 1) out.push((h.name || 'Holding') + ' ' + w.toFixed(0) + '% dari portofolio (batas wajar ' + maxHoldingPct + '%)');
    });
    return out;
  },
  // xirr(flows) — flows: [{date:'YYYY-MM-DD', amount:number}] (keluar negatif, masuk positif).
  // Balikin persen/tahun, atau null kalau tidak bisa (tanpa tanda berlawanan / rentang < 365 hari).
  xirr(flows) {
    const f = (flows || []).filter((x) => x && Number.isFinite(x.amount) && x.amount !== 0 && !Number.isNaN(new Date(x.date).getTime()))
      .map((x) => ({ t: new Date(x.date).getTime(), a: x.amount }));
    if (f.length < 2 || !f.some((x) => x.a < 0) || !f.some((x) => x.a > 0)) return null;
    const t0 = Math.min.apply(null, f.map((x) => x.t));
    const span = (Math.max.apply(null, f.map((x) => x.t)) - t0) / 86400000;
    if (!(span >= 365)) return null;
    const npv = (r) => f.reduce((s, x) => s + x.a / Math.pow(1 + r, (x.t - t0) / 31557600000), 0);
    let lo = -0.99; let hi = 100;
    if (npv(lo) * npv(hi) > 0) return null;
    for (let i = 0; i < 200; i += 1) {
      const mid = (lo + hi) / 2;
      if (npv(lo) * npv(mid) <= 0) hi = mid; else lo = mid;
    }
    const r = (lo + hi) / 2;
    return Number.isFinite(r) ? r * 100 : null;
  },
  // portfolioXirr() — XIRR gabungan holding SELF. Arus kas: transaksi (beli/jual/dividen) kalau
  // ada, kalau tidak: 1 arus keluar sebesar biaya di purchaseDate. Nilai kini jadi arus masuk
  // terakhir. Holding tanpa tanggal dikecualikan; coveragePct = porsi nilai yang tercakup.
  portfolioXirr() {
    const holdings = Investment.getHoldings().filter(isHoldingOwnershipSelf);
    const total = Investment._selfTotalValue();
    const flows = [];
    let covered = 0;
    holdings.forEach((h) => {
      const share = Investment._selfVal(h, 1);
      const txs = Investment.getTransactions({ investmentId: h.id });
      const hf = [];
      if (txs.length) {
        txs.forEach((t) => {
          const qp = (t.qty || 0) * (t.price || 0);
          if (t.type === 'beli') hf.push({ date: t.date, amount: -(qp + (t.fee || 0)) * share });
          else if (t.type === 'jual') hf.push({ date: t.date, amount: (qp - (t.fee || 0)) * share });
          else if (t.type === 'dividen') hf.push({ date: t.date, amount: (t.amount || 0) * share });
        });
      } else if (h.purchaseDate && Investment.holdingCost(h) > 0) {
        hf.push({ date: h.purchaseDate, amount: -Investment._selfVal(h, Investment.holdingCost(h)) });
      }
      if (!hf.length) return;
      covered += Investment._selfVal(h, Investment.holdingValue(h));
      hf.forEach((x) => flows.push(x));
      flows.push({ date: _invToday(), amount: Investment._selfVal(h, Investment.holdingValue(h)) });
    });
    const rate = Investment.xirr(flows);
    // S3138 (#4): flat = jumlah arus kas ~0 (harga kini = modal) -> 0,00% tidak bermakna, jangan tampil seolah hasil.
    const flat = rate != null && Math.abs(flows.reduce((a, x) => a + x.amount, 0)) < 1;
    return { ratePct: rate, coveragePct: total > 0 ? (covered / total) * 100 : 0, flat };
  },
  // totalFees() — S3129: total biaya transaksi (beli/jual) holding SELF, dikali porsi SELF.
  totalFees() {
    return Investment.getHoldings().filter(isHoldingOwnershipSelf).reduce((sum, h) => {
      const share = Investment._selfVal(h, 1);
      return sum + Investment.getTransactions({ investmentId: h.id }).reduce((x, t) => x + (Number(t.fee) || 0), 0) * share;
    }, 0);
  },
  // targetDrift() — bandingkan alokasi AKTUAL (jenis investasi) vs preset profil risiko
  // (ALOKASI_PRESETS di aset-misc.js, SSOT), kelas Kas dikeluarkan lalu target dinormalisasi
  // ke 100%. Pemetaan jenis->kelas bersifat perkiraan (S3139: Reksa Dana tanpa subjenis = kelas "Belum diklasifikasi", bukan Saham).
  // null kalau profil risiko belum dipilih / preset tidak tersedia.
  // reksaSubType(h) — S3134: subjenis Reksa Dana: h.subType bila valid, else tebakan dari nama
  // (pasar uang / pendapatan tetap / campuran / saham), else null (S3139: belum diklasifikasi, tidak lagi dianggap Saham).
  reksaSubType(h) {
    if (!h || h.type !== 'Reksa Dana') return null;
    if (RD_SUBTYPES.includes(h.subType)) return h.subType;
    const n = String(h.name || '').toLowerCase();
    if (/pasar uang|money market|\bpu\b/.test(n)) return 'Pasar Uang';
    if (/pendapatan tetap|fixed income|obligasi|\bpt\b/.test(n)) return 'Pendapatan Tetap';
    if (/campuran|balanced|mixed/.test(n)) return 'Campuran';
    if (/saham|equity|index|indeks/.test(n)) return 'Saham';
    return null;
  },
  // _driftClasses(h) — S3134: kelas preset alokasi untuk holding -> [{ kelas, share }] (share jumlah = 1).
  _driftClasses(h) {
    const SAHAM = 'Reksadana Saham / Saham', OBL = 'Obligasi / Sukuk Ritel', DEP = 'RDPU / Deposito';
    if (h.type === 'Reksa Dana') {
      const st = Investment.reksaSubType(h);
      if (st === 'Pasar Uang') return [{ kelas: DEP, share: 1 }];
      if (st === 'Pendapatan Tetap') return [{ kelas: OBL, share: 1 }];
      if (st === 'Campuran') return [{ kelas: SAHAM, share: 0.5 }, { kelas: OBL, share: 0.5 }];
      if (st === 'Saham') return [{ kelas: SAHAM, share: 1 }];
      return [{ kelas: RD_UNCLASSIFIED, share: 1 }]; // S3139 (K1): subjenis belum diketahui -> bukan Saham
    }
    const MAP = { Saham: SAHAM, Obligasi: OBL, Deposito: DEP, Emas: 'Emas', Kripto: 'Kripto / Alternatif' };
    return [{ kelas: MAP[h.type] || 'Lainnya', share: 1 }];
  },
  // _classValues() — S3134: nilai Rp (porsi SELF) per kelas preset + total.
  _classValues() {
    const values = new Map();
    let total = 0;
    Investment.getHoldings().filter(isHoldingOwnershipSelf).forEach((h) => {
      const v = Investment._selfVal(h, Investment.holdingValue(h));
      total += v;
      Investment._driftClasses(h).forEach((c) => values.set(c.kelas, (values.get(c.kelas) || 0) + v * c.share));
    });
    return { values, total };
  },
  targetDrift() {
    const risk = D.assetAllocation && D.assetAllocation.risk;
    const presets = typeof ALOKASI_PRESETS !== 'undefined' ? ALOKASI_PRESETS : null;
    if (!risk || !presets || !presets[risk]) return null;
    const items = presets[risk].items.filter((i) => !/^Kas/.test(i.name));
    const sumT = items.reduce((s, i) => s + i.pct, 0);
    if (!(sumT > 0)) return null;
    const cv = Investment._classValues();
    const actual = new Map();
    cv.values.forEach((v, k) => actual.set(k, cv.total > 0 ? (v / cv.total) * 100 : 0));
    const names = new Set(items.map((i) => i.name));
    actual.forEach((_, k) => names.add(k));
    // S3139 (K1): ringkasan Reksa Dana (porsi SELF) yang subjenisnya belum diketahui — dilaporkan terpisah, bukan sebagai selisih.
    const unc = Investment.getHoldings().filter((h) => isHoldingOwnershipSelf(h) && h.type === 'Reksa Dana' && !Investment.reksaSubType(h));
    const uncValue = unc.reduce((s, h) => s + Investment._selfVal(h, Investment.holdingValue(h)), 0);
    return {
      risk,
      unclassified: { count: unc.length, value: uncValue, pct: cv.total > 0 ? (uncValue / cv.total) * 100 : 0 },
      rows: Array.from(names).map((k) => {
        const it = items.find((i) => i.name === k);
        const target = it ? (it.pct / sumT) * 100 : 0;
        const act = actual.get(k) || 0;
        const row = { kelas: k, aktual: act, target, selisih: act - target };
        if (k === RD_UNCLASSIFIED) row.belumDiklasifikasi = true;
        return row;
      }).sort((a, b) => Math.abs(b.selisih) - Math.abs(a.selisih)),
    };
  },
  // newMoneyAdvice(amount) — S3134: arah dana baru TANPA menjual. Nilai target tiap kelas dihitung dari
  // total sesudah tambahan; hanya kelas yang kurang yang diberi dana (dibagi sebanding kekurangan).
  // null bila profil risiko belum dipilih / amount tidak valid.
  newMoneyAdvice(amount) {
    const amt = Number(amount);
    if (!(amt > 0) || !Number.isFinite(amt)) return null;
    const d = Investment.targetDrift();
    if (!d) return null;
    const cv = Investment._classValues();
    const newTotal = cv.total + amt;
    const need = d.rows.filter((r) => r.target > 0).map((r) => ({ kelas: r.kelas, need: Math.max(0, (r.target / 100) * newTotal - (cv.values.get(r.kelas) || 0)) }));
    const sumNeed = need.reduce((s, r) => s + r.need, 0);
    if (!(sumNeed > 0)) return { risk: d.risk, amount: amt, rows: [] };
    const rows = need.filter((r) => r.need > 0).map((r) => ({ kelas: r.kelas, amount: Math.round((r.need / sumNeed) * amt) }))
      .sort((a, b) => b.amount - a.amount);
    // S3137 (#5d): sisa pembulatan (±Rp 1–2) dibebankan ke kelas terbesar supaya jumlah = nominal persis.
    if (rows.length && Number.isInteger(amt)) rows[0].amount += amt - rows.reduce((s, r) => s + r.amount, 0);
    return { risk: d.risk, amount: amt, rows };
  },
  // upcomingEvents(days, nowMs) — S3134: jatuh tempo (maturityDate) & kupon/bunga/dividen berikutnya
  // (nextPayoutDate) dalam <= days hari ke depan, plus yang sudah lewat (daysLeft < 0). Terurut terdekat.
  upcomingEvents(days = 30, nowMs) {
    const now = Number.isFinite(nowMs) ? nowMs : Date.now();
    const today0 = new Date(new Date(now).getFullYear(), new Date(now).getMonth(), new Date(now).getDate()).getTime();
    const out = [];
    Investment.getHoldings().forEach((h) => {
      [['maturityDate', 'Jatuh tempo'], ['nextPayoutDate', 'Kupon/bunga/dividen']].forEach(([f, label]) => {
        if (!h[f]) return;
        const t = new Date(h[f] + 'T00:00:00').getTime();
        if (!Number.isFinite(t)) return;
        const daysLeft = Math.round((t - today0) / 86400000);
        if (daysLeft <= days) out.push({ id: h.id, name: h.name, label, date: h[f], daysLeft });
      });
    });
    return out.sort((a, b) => a.daysLeft - b.daysLeft);
  },
  // portfolioHistory() — S3134: perkiraan nilai portofolio SELF per hari dari priceHistory per holding
  // (unit SEKARANG dianggap tetap; holding tanpa riwayat = nilai kini datar). Mulai dari tanggal saat
  // SEMUA holding berriwayat (>=3 titik) sudah punya titik pertama; holding <3 titik dihitung datar. [] bila < 3 titik.
  portfolioHistory() {
    const hs = Investment.getHoldings().filter(isHoldingOwnershipSelf);
    // S3138 (#18, keputusan): holding berriwayat <3 titik TIDAK menentukan jendela grafik (dihitung datar di harga kini),
    // supaya menambah 1 holding baru tidak menghilangkan/menyempitkan grafik portofolio.
    const withHist = hs.filter((h) => Array.isArray(h.priceHistory) && h.priceHistory.length >= 3);
    if (!withHist.length) return [];
    const start = withHist.reduce((m, h) => (h.priceHistory[0].d > m ? h.priceHistory[0].d : m), '');
    const dates = new Set();
    withHist.forEach((h) => h.priceHistory.forEach((x) => { if (x.d >= start) dates.add(x.d); }));
    const days = Array.from(dates).sort();
    if (days.length < 3) return [];
    return days.map((d) => {
      let v = 0;
      hs.forEach((h) => {
        let px = Number(h.currentPrice) || Number(h.avgPrice) || 0;
        if (Array.isArray(h.priceHistory) && h.priceHistory.length) {
          let last = null;
          for (const x of h.priceHistory) { if (x.d <= d) last = x.p; else break; }
          if (last != null) px = last;
        }
        v += Investment._selfVal(h, (h.unit || 0) * px);
      });
      return { d, p: v };
    });
  },

  // zakatableValue() — s476a (Blocker B): total nilai holding investasi yang
  // `zakatable===true`, difilter isHoldingOwnershipSelf() dulu (pola sama
  // portfolioSummary()) & diskalakan per porsi SELF lewat
  // MultiOwnerEngine.selfOwnedValue() (pola SAMA PERSIS
  // Aset.totalValue()/Zakat.hitungMaal() di aset.js/pajak-pbb-zakat.js —
  // 0 rumus baru, cuma reuse). Dipakai Zakat.hitungMaal() &
  // FI.investmentAssetValue() (scope 'zakatable') supaya holding hasil
  // migrasi tetap ikut dihitung persis seperti waktu masih di Buku Aset.
  zakatableValue() {
    return Investment.getHoldings()
      .filter(isHoldingOwnershipSelf)
      .filter((h) => h.zakatable)
      .reduce((s, h) => s + (typeof MultiOwnerEngine !== 'undefined'
        ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingValue(h))
        : Investment.holdingValue(h)), 0);
  },

  // selfOwnedTotalValue() — s476a (Blocker A): total nilai SEMUA holding
  // (bukan cuma zakatable) yang ownership efektifnya SELF, diskalakan per
  // porsi SELF (pola sama zakatableValue() di atas). Dipakai
  // Aset.totalValue() supaya Kekayaan Bersih ikut menjumlah holding hasil
  // migrasi (sebelumnya Investment.portfolioSummary() tidak pernah masuk
  // formula Net Worth manapun — lihat Blocker A di
  // docs/s476-PLAN-migrate-investasi-to-holdings.md).
  selfOwnedTotalValue() {
    return Investment.getHoldings()
      .filter(isHoldingOwnershipSelf)
      .reduce((s, h) => s + (typeof MultiOwnerEngine !== 'undefined'
        ? MultiOwnerEngine.selfOwnedValue(h, Investment.holdingValue(h))
        : Investment.holdingValue(h)), 0);
  },

  // ---------- Watchlist ----------

  getWatchlist() {
    return D.investmentWatchlist || [];
  },

  addWatch({ name, type, lastPrice, targetPrice, notes } = {}) {
    if (!name || !String(name).trim()) throw new Error('Nama instrumen wajib diisi');
    D.investmentWatchlist = D.investmentWatchlist || [];
    const item = {
      id: _invUid(),
      name: String(name).trim(),
      type: INVESTMENT_TYPES.includes(type) ? type : 'Lainnya',
      lastPrice: isFinite(lastPrice) && lastPrice >= 0 ? lastPrice : 0,
      targetPrice: isFinite(targetPrice) && targetPrice >= 0 ? targetPrice : 0,
      notes: notes || '',
      createdAt: Date.now(),
    };
    D.investmentWatchlist.push(item);
    _invSave();
    return item;
  },

  updateWatch(id, patch = {}) {
    const item = Investment.getWatchlist().find((w) => String(w.id) === String(id));
    if (!item) throw new Error('Item watchlist tidak ditemukan');
    if (patch.name !== undefined) item.name = String(patch.name).trim() || item.name;
    if (patch.type !== undefined) item.type = INVESTMENT_TYPES.includes(patch.type) ? patch.type : item.type;
    if (patch.lastPrice !== undefined && isFinite(patch.lastPrice) && patch.lastPrice >= 0) item.lastPrice = patch.lastPrice;
    if (patch.targetPrice !== undefined && isFinite(patch.targetPrice) && patch.targetPrice >= 0) item.targetPrice = patch.targetPrice;
    if (patch.notes !== undefined) item.notes = patch.notes;
    _invSave();
    return item;
  },

  removeWatch(id) {
    const before = Investment.getWatchlist().length;
    D.investmentWatchlist = Investment.getWatchlist().filter((w) => String(w.id) !== String(id));
    const deleted = D.investmentWatchlist.length < before;
    if (deleted) _invSave();
    return deleted;
  },

  // Watchlist yang harga terakhirnya sudah menyentuh/lewat harga target beli
  // (lastPrice <= targetPrice, asumsi targetPrice = harga incaran utk beli).
  watchlistAlerts() {
    return Investment.getWatchlist().filter((w) => w.targetPrice > 0 && w.lastPrice > 0 && w.lastPrice <= w.targetPrice);
  },
};

// ============================================================================
// S552 -- Aset ↔ Investasi Link Resmi + Cross-Check Badge (generalisasi
// rekomendasi B hasil audit S551, lihat
// FIX-s551-asset-investasi-duplicate-name-owner-mismatch-audit.md &
// FIX-s552-asset-investasi-link-badge.md). Pola SAMA PERSIS S506 Vehicle<->Asset
// Identity Link (vehicle-core.js: resolveVehicleAssetLink/resolveVehicleByAssetId/
// vehicleAssetLinkOptionsHtml) -- 1 field referensi opsional satu arah
// (D.investments[].assetId -> D.assets[].id), TIDAK ada snapshot nilai/owners, TIDAK
// ada SSOT baru. Beda dari S506: assetId investasi TIDAK dibatasi
// jenis==='Kendaraan' (investasi bisa link ke aset jenis apa pun -- Saham/Reksadana/
// Deposito/Tanah/dll, sesuai kasus laporan user "Schorder").
// ============================================================================

// resolveInvestmentAssetLink(assetId) -- validasi PURE: assetId harus merujuk entry
// D.assets yang benar-benar ada, selain itu (kosong/tidak ditemukan) -> null.
// Dipanggil SEBELUM disimpan sbg h.assetId (InvestmentListUI.save()).
// FIX (laporan user Agustus 2026 -- "holding ditautkan ke Buku Aset, tapi di
// Buku Aset tidak tampil, malah dobel data di dropdown & toast 'Kepemilikan
// beda' muncul"): sebelum fix ini, fungsi ini balikin Aset apa pun asal
// id-nya ketemu -- termasuk Aset yang sudah dimigrasi otomatis ke Holding
// LAIN (`a._migratedToInvestmentId`, s476a) atau ditautkan manual dari sisi
// Aset ke Holding LAIN (`a.investmentId`, B1). Aset semacam ini SENGAJA
// disembunyikan dari Buku Aset & representasinya sudah pindah penuh ke
// holding lain itu (pola SAMA PERSIS guard yang sudah dipakai
// `Aset.totalValue()`/`_assetSplits()` dana-titipan/dst -- lihat daftar
// lengkap di komentar `investmentAssetLinkOptionsHtml()` di bawah) --
// meresolve-nya di sini bikin BADGE (`investmentCrossCheckWarning()`)
// membandingkan kepemilikan holding INI ke kepemilikan Aset ghost yang
// SUDAH TIDAK RELEVAN (kepemilikan sesungguhnya sekarang hidup di holding
// lain), jadi memicu "⚠️ Kepemilikan beda" palsu. Return null (dianggap
// TIDAK tertaut secara efektif) kalau Aset yang ditemukan adalah ghost
// semacam ini -- h.assetId sendiri TIDAK diubah/dibersihkan di sini (murni
// baca, 0 mutasi data existing), cuma tidak lagi dianggap tautan aktif.
function resolveInvestmentAssetLink(assetId) {
  if (!assetId || typeof D === 'undefined') return null;
  const a = (D.assets || []).find((x) => x && sameId(x.id, assetId)) || null;
  if (a && (a._migratedToInvestmentId || a.investmentId)) return null;
  return a;
}
// resolveLinkedInvestmentAsset(h) -- delegasi tipis, pola sama persis
// resolveLinkedVehicleAsset() (vehicle-core.js, S507).
function resolveLinkedInvestmentAsset(h) {
  if (!h) return null;
  return resolveInvestmentAssetLink(h.assetId);
}
// resolveInvestmentByAssetId(assetId) -- arah BALIK (Asset -> Investment), pola sama
// persis resolveVehicleByAssetId() (S509c). Dipakai badge/cross-check dari sisi Buku
// Aset. Match pertama yang ditemukan kalau ada >1 (edge case, tidak seharusnya
// terjadi lewat alur UI normal -- lihat komentar pola sama di vehicle-core.js).
function resolveInvestmentByAssetId(assetId) {
  if (!assetId || typeof D === 'undefined') return null;
  return (D.investments || []).find((h) => h && sameId(h.assetId, assetId)) || null;
}
// investmentAssetLinkOptionsHtml(currentAssetId) -- bangun <option> list utk dropdown
// "🔗 Hubungkan ke Buku Aset" di investmentModal. BEDA dari
// vehicleAssetLinkOptionsHtml(): TIDAK difilter jenis (investasi bisa link ke aset
// jenis apa pun), tapi entry yang SUDAH ditautkan ke holding LAIN disembunyikan (1
// aset cuma boleh 1 holding tertaut resmi -- guard sisi UI, data lama yang kebetulan
// sudah dobel tetap kebaca apa adanya lewat resolveInvestmentByAssetId(), tidak
// dipaksa).
// FIX (laporan user Agustus 2026 -- "dobel data di dropdown & toast 'Kepemilikan
// beda'"): tambah guard `_migratedToInvestmentId`/`investmentId`, pola SAMA PERSIS
// yang SUDAH dipakai belasan titik baca "aset ini masih dihitung/tampil di mana"
// lain di seluruh app (`Aset.renderList()`/`Aset.totalValue()` di aset.js,
// `_assetOptionsHtml()`/`_assetSplits()` dana-titipan (s594/s599), `FI.
// zakatableAssetValue()`, dst -- cari `_migratedToInvestmentId` di codebase utk
// daftar lengkap). Aset yang sudah dimigrasi otomatis ATAU ditautkan manual ke
// Holding LAIN representasinya SUDAH PINDAH ke holding itu & SENGAJA disembunyikan
// dari Buku Aset -- menawarkannya di sini sebagai target link BARU bikin 1
// instrumen fisik (mis. "Majoris") berakhir "dipegang" oleh 2 holding sekaligus:
// holding lama (lewat migrasi/tautan asal) DAN holding baru ini (lewat `h.assetId`)
// -- itulah sumber "Majoris tampil 2x di daftar Investasi" & kepemilikan holding
// baru dibandingkan ke kepemilikan Aset ghost yang sudah basi (toast mismatch
// palsu). Pengecualian TETAP berlaku (bukan currentAssetId) supaya data LAMA yang
// kebetulan sudah tertaut ke ghost seperti ini tetap kebaca/kepilih apa adanya di
// dropdown (0 hilang mendadak) -- resolveInvestmentAssetLink() di atas yang
// menangani sisi "dianggap tertaut efektif atau tidak"-nya, bukan di sini.
function investmentAssetLinkOptionsHtml(currentAssetId) {
  const opts = ['<option value="">— Tidak terhubung —</option>'];
  (D.assets || []).forEach((a) => {
    if (!a) return;
    if (!sameId(a.id, currentAssetId)) {
      if (resolveInvestmentByAssetId(a.id)) return;
      if (a._migratedToInvestmentId || a.investmentId) return;
    }
    opts.push('<option value="' + a.id + '"' + (sameId(a.id, currentAssetId) ? ' selected' : '') + '>' + escapeHtml(a.name || '?') + ' (' + escapeHtml(a.jenis || '?') + ')</option>');
  });
  return opts.join('');
}
// _aiOwnerSig(entity) / assetInvestmentMismatch(a, h) -- §D.2 AUDIT-UNIFIED-
// ASSET-INVESTMENT-FORM.md konsolidasi: formula owner-signature-comparison
// TIDAK lagi ditulis ulang di sini -- keduanya sekarang thin-wrapper ke
// ownerSignature()/ownerMismatch() di modules/shared/multi-owner-engine.js
// (layer shared yang SUDAH jadi dependency file ini lewat MultiOwnerEngine,
// jadi 0 dependency baru ditambahkan). Ini menggantikan implementasi lokal
// lama yang paralel & beda formula dari data-health-check.js punya sendiri
// (risiko drift kalau salah satu diperbaiki, yang lain diam-diam
// tertinggal -- lihat §D.2). Nama fungsi & window-export di bawah TETAP
// dipertahankan apa adanya supaya investasi-list-view.js, aset.js, & test
// yang sudah ada (investasi-asset-link-badge-s552.test.js) tidak perlu
// berubah sama sekali -- murni pemindahan lokasi implementasi, bukan
// perubahan API publik.
function _aiOwnerSig(entity) {
  return (typeof ownerSignature === 'function') ? ownerSignature(entity) : '';
}
// assetInvestmentMismatch(a, h) -- true kalau owner signature aset & holding BEDA
// (a/h null atau signature tidak terhitung -> false, tidak dianggap mismatch).
// Dipakai baik oleh link resmi (assetId) maupun fallback name-match (badge list &
// data-health-check rule S551) -- 1 titik baca yang sama utk kedua jalur.
function assetInvestmentMismatch(a, h) {
  return (typeof ownerMismatch === 'function') ? ownerMismatch(a, h) : false;
}
// investmentCrossCheckWarning(h) -- dipakai badge list Investasi
// (InvestmentListUI._renderList()) & bridge di investmentModal. Prioritas: (1) link
// resmi h.assetId -- kalau ada & resolve sukses, bandingkan langsung; (2) fallback
// name-match (SAMA PERSIS rule S551 data-health-check, exact match trim+lowercase)
// -- kalau holding belum ditautkan resmi tapi ada aset nama sama dgn owner beda.
// Return: null (aman) atau string pesan singkat siap tampil di badge.
function investmentCrossCheckWarning(h) {
  if (!h) return null;
  const linked = resolveLinkedInvestmentAsset(h);
  if (linked) {
    return assetInvestmentMismatch(linked, h) ? '⚠️ Kepemilikan beda dgn Buku Aset yang ditautkan' : null;
  }
  // assetId ada tapi orphan (aset sudah dihapus) -- itu tanggung jawab
  // data-health-check (cek orphan terpisah), badge kepemilikan tidak relevan di sini.
  if (h.assetId) return null;
  const key = (h.name || '').trim().toLowerCase();
  if (!key || typeof D === 'undefined') return null;
  const match = (D.assets || []).find((a) => a && (a.name || '').trim().toLowerCase() === key);
  if (!match) return null;
  return assetInvestmentMismatch(match, h) ? '⚠️ Nama sama dgn 1 entri Buku Aset, kepemilikan beda' : null;
}
// assetCrossCheckWarning(a) -- arah BALIK, dipakai badge list Buku Aset
// (Aset.renderList()). Pola sama persis investmentCrossCheckWarning() di atas.
function assetCrossCheckWarning(a) {
  if (!a) return null;
  const linked = resolveInvestmentByAssetId(a.id);
  if (linked) {
    return assetInvestmentMismatch(a, linked) ? '⚠️ Kepemilikan beda dgn holding Investasi yang ditautkan' : null;
  }
  const key = (a.name || '').trim().toLowerCase();
  if (!key || typeof D === 'undefined') return null;
  const match = (D.investments || []).find((h) => h && (h.name || '').trim().toLowerCase() === key);
  if (!match) return null;
  return assetInvestmentMismatch(a, match) ? '⚠️ Nama sama dgn 1 holding Investasi, kepemilikan beda' : null;
}

if (typeof window !== 'undefined') {
  window.Investment = Investment;
  window.INVESTMENT_TYPES = INVESTMENT_TYPES;
  window.resolveInvestmentAssetLink = resolveInvestmentAssetLink;
  window.resolveLinkedInvestmentAsset = resolveLinkedInvestmentAsset;
  window.resolveInvestmentByAssetId = resolveInvestmentByAssetId;
  window.investmentAssetLinkOptionsHtml = investmentAssetLinkOptionsHtml;
  window.assetInvestmentMismatch = assetInvestmentMismatch;
  window.investmentCrossCheckWarning = investmentCrossCheckWarning;
  window.assetCrossCheckWarning = assetCrossCheckWarning;
}
