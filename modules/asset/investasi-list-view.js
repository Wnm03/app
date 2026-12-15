// investasi-list-view.js — InvestmentListUI: halaman/tab "💹 Investasi" di bawah #page-aset
// (Fase 1, implementasi BUG-INV-001 Opsi 3 — lihat AUDIT-BUILD-UI-INVESTASI-OPSI3.md &
// docs/BUG_REGISTRY.md §0a-8). File BARU, terpisah dari investasi.js (logika murni, 0 DOM)
// & investasi-view.js (InvestmentUI, modal "⚖️ Atur Porsi Kepemilikan") — pola sama persis
// dashboard-hub-favorit.js vs dashboard-hub-favorit-view.js, supaya investasi.js sendiri
// tetap gampang dites lewat loadSource() tanpa DOM.
//
// Scope Fase 1 (sesuai §5 audit "Estimasi & Breakdown Sesi"): halaman list holding + kartu
// ringkasan portofolio (100% reuse Investment.portfolioSummary(), 0 rumus baru) + modal
// tambah/edit holding + wiring CRUD dasar (Investment.addHolding()/updateHolding()/
// deleteHolding(), SUDAH ADA sejak awal, 0 perubahan) + tombol pemicu "⚖️ Atur Porsi
// Kepemilikan" (InvestmentUI.openOwnersModal(), SUDAH ADA sejak S464, cuma 0 caller sampai
// sesi ini). UI Transaksi Beli/Jual/Dividen (§3.3 audit) & UI Watchlist (§3.5 audit) SENGAJA
// di luar scope sesi ini — menyusul di sesi terpisah sesuai breakdown fase di audit.
//
// Keputusan desain (mengikuti rekomendasi §3.2 audit): modal utama (investmentModal) TIDAK
// punya field titipan manual (fundSource/titipanOwner) — delegasi penuh ke owners modal yang
// sudah ada, pola SAMA PERSIS assetModal (yang sejak Sesi C juga membuang input titipan
// manual demi 1 sumber kebenaran a.owners[]/h.owners[]). Field Unit/Harga Rata-rata di modal
// ini SENGAJA tetap bisa diisi manual (beda dari komentar "SELALU diturunkan ulang dari
// riwayat transaksi" di investasi.js) — Fase 1 belum punya UI transaksi (§3.3), jadi input
// manual di sini adalah SATU-SATUNYA cara mengisi data holding sampai Fase 2 selesai; begitu
// UI transaksi ada, recomputeHolding() akan mengambil alih & menimpa nilai manual ini lewat
// jalur normal (0 konflik — recomputeHolding() memang didesain menimpa unit/avgPrice).

const InvestmentListUI = {
  // editId — id holding yang sedang dibuka di investmentModal, null kalau lagi mode Tambah.
  // Dipakai openOwnersModalForEdit()/deleteFromModal() supaya tombol di dalam modal tahu
  // holding mana yang sedang diedit tanpa perlu data-args statis (pola sama persis
  // Aset.editId -> Aset.openOwnersModal()/Aset.save()).
  editId: null,

  // filterOwnerIds / filterSettlement — S662 (fondasi single-select), diubah jadi
  // MULTI-select owner di S669 (lanjutan eksplisit dari catatan "Belum dikerjakan"
  // SESSION-NOTE-S668.md: "S669: multi-select owner di daftar Investasi"). State UI
  // MURNI (bukan ditulis ke D), direset tiap reload halaman -- pola sama editId di
  // atas. filterOwnerIds: array ownerId non-SELF (dari Investment.getOwners(h),
  // sudah kanonik lewat OwnerRegistry sejak S491) yang SEDANG dicentang; array
  // kosong = Semua Pemilik (filter nonaktif). filterSettlement: '' = Semua Status,
  // atau 'titipan'/'milik' (Investment.getOwnerSettlement(), S660) -- HANYA relevan
  // kalau filterOwnerIds terisi (owner SELF tidak punya konsep settlement, lihat
  // _syncTitipanDebt() di investasi.js yg selalu skip owner isSelf). Semantik OR:
  // holding lolos kalau punya SALAH SATU owner dari filterOwnerIds (bukan harus
  // semua) -- keputusan user "checkbox list, tap tiap nama, ada centang" (S669).
  filterOwnerIds: [],
  // S3125: kunci khusus di filterOwnerIds utk opsi "Milik Sendiri" (Emas/Kripto/dll tanpa pemilik lain).
  SELF_KEY: '__SELF__',
  // S3126: filter jenis (Emas/Kripto/Reksa Dana/...). SENGAJA hanya state sesi (tidak
  // dipersist ke localStorage) supaya filter lama tidak bisa diam-diam menyembunyikan daftar.
  filterType: '',
  // S3129: urutan daftar (state sesi): '' = urutan simpan, 'nilai' | 'roi' | 'nama'.
  sortKey: '',
  // S3130: kata kunci pencarian nama/jenis (state sesi, tidak dipersist).
  searchQuery: '',
  filterSettlement: '',

  // _filterPrefsLoaded/_filterStorageKey — S672, penyimpanan filter Pemilik+Status ke
  // localStorage (item backlog dari SESSION-NOTE-S670.md/S671.md: "Persist pilihan
  // filter owner (filterOwnerIds dkk) ke localStorage, pola sama cardCollapsePrefs").
  // _filterPrefsLoaded murni flag runtime (bukan dipersist) supaya _loadFilterPrefsOnce()
  // di render() cuma baca localStorage SEKALI per lifetime halaman -- baca ulang tiap
  // render() akan menimpa balik perubahan live user dgn nilai lama di storage.
  _filterPrefsLoaded: false,
  _filterStorageKey: 'investmentListFilterPrefs',

  // render() — dipanggil dari setAsetTab('investasi') & renderPageContent('aset') (SSOT,
  // sama pola AlokasiAset.init()/renderWealthSnapshots() yang dipanggil di 2 titik yang
  // sama). Aman dipanggil berkali-kali, murni re-render dari D.investments apa adanya.
  render() {
    // _loadFilterPrefsOnce() — S672 (item backlog "persist filter ke localStorage" dari
    // SESSION-NOTE-S670.md/S671.md, pola sama cardCollapsePrefs di modal-navigasi.js).
    // Dipanggil di render() (satu-satunya SSOT entry point tab Investasi dibuka/dibuka
    // ulang) supaya filter tersimpan diterapkan begitu tab dibuka, TANPA menimpa
    // perubahan live user tiap kali render() dipanggil ulang -- guard _filterPrefsLoaded
    // di dalamnya bikin baca localStorage cuma terjadi SEKALI per lifetime halaman.
    InvestmentListUI._loadFilterPrefsOnce();
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
    // Fase 3 (BUG-INV-001 Opsi 3, §3.5 audit): render Watchlist bareng di titik SSOT yang
    // sama, pola sama persis kartu ringkasan & daftar holding di atas -- InvestmentWatchUI
    // hidup di file terpisah (investasi-watch-view.js) tapi tetap 1 entry point render()
    // supaya kedua tab call-site yang sudah ada (modules-render.js & aset.js setAsetTab)
    // otomatis ikut me-refresh watchlist tanpa perlu disentuh.
    if (typeof InvestmentWatchUI !== 'undefined') InvestmentWatchUI.render();
    // Harga otomatis (investasi-price-view.js): bar "Perbarui Harga" + auto-refresh bila basi.
    // Guard typeof & try/catch di dalamnya: fitur opsional tidak boleh menjatuhkan render tab.
    if (typeof InvestmentPriceUI !== 'undefined') InvestmentPriceUI.onListRender();
  },

  // _renderSummary() — kartu ringkasan portofolio, 100% reuse Investment.portfolioSummary()
  // (SUDAH ADA & sudah difilter ownership-self sejak S193, 0 rumus baru ditulis di sini).
  _renderSummary() {
    const valBox = document.getElementById('investSummaryValue');
    if (!valBox) return; // halaman ini belum ada di DOM (mis. dites via loadSource() tanpa DOM)
    if (typeof Investment === 'undefined') return;
    // BUGFIX (audit user "tab Investasi tidak respon sama sekali, tap = 0 reaksi"):
    // Investment.portfolioSummary() (investasi.js) me-reduce SEMUA holding sekaligus
    // TANPA try/catch per-holding (beda dari _renderList() di bawah yang sudah dilindungi
    // sejak fix sebelumnya) -- kalau SATU holding punya data yang bikin salah satu
    // hitungan (holdingValue/holdingCost/dividendTotal/realizedGainLoss/holdingYieldPct)
    // throw, exception itu merambat keluar SEBELUM render() sempat lanjut ke
    // _renderList() sama sekali (lihat render() di atas: _renderSummary() dipanggil
    // LEBIH DULU). Efeknya: seluruh tab Investasi gagal render dari titik ini, tapi
    // karena render() dipanggil langsung dari setAsetTab()/renderPageContent('aset')
    // (bukan lewat dispatcher data-action yang punya try/catch+toast), tidak ada toast
    // error sama sekali -- gejalanya persis "tidak respon", tap apa pun 0 reaksi (karena
    // _renderList() yang seharusnya mem-bind ulang data-action pada baris holding tidak
    // pernah sempat jalan). Fix: bungkus dgn try/catch -- 1 holding bermasalah fallback
    // ke kartu ringkasan kosong/aman (bukan skip total), TIDAK menjatuhkan render()
    // secara keseluruhan, supaya _renderList() di bawah tetap sempat jalan & tab tetap
    // bisa dipakai.
    let s;
    let summaryFailed = false;
    try {
      s = Investment.portfolioSummary();
    } catch (err) {
      summaryFailed = true;
      if (typeof console !== 'undefined' && console.error) console.error('[InvestmentListUI._renderSummary] gagal hitung portfolioSummary', err);
      s = { holdingsCount: 0, totalValue: 0, totalCost: 0, totalGainLoss: 0, roiPct: 0, yieldPct: null, totalDividend: 0, totalRealizedGain: 0 };
    }
    if (summaryFailed) {
      valBox.innerHTML = '<span class="u-t2" style="font-size:13px">⚠️ Gagal menghitung — cek daftar holding di bawah</span>';
    } else {
      valBox.textContent = fmt(s.totalValue);
    }
    const costBox = document.getElementById('investSummaryCost');
    if (costBox) costBox.textContent = fmt(s.totalCost);
    const gainBox = document.getElementById('investSummaryGain');
    if (gainBox) {
      const cls = s.totalGainLoss >= 0 ? 'green' : 'red';
      gainBox.innerHTML = 'Untung/Rugi belum direalisasi: <b class="' + cls + '">'
        + (s.totalGainLoss >= 0 ? '+' : '') + (typeof fmtFullSigned === 'function' ? fmtFullSigned : fmt)(s.totalGainLoss)
        + ' (' + (s.roiPct >= 0 ? '+' : '') + s.roiPct.toFixed(2) + '%)</b>';
    }
    const metaBox = document.getElementById('investSummaryMeta');
    if (metaBox) {
      metaBox.textContent = s.holdingsCount + ' holding · Dividen: ' + fmt(s.totalDividend)
        + ' · Realized Gain: ' + (typeof fmtFullSigned === 'function' ? fmtFullSigned : fmt)(s.totalRealizedGain);
    }
    // investSummaryYield (s476a2) — CAGR tahunan tertimbang, setara "assetInvestasiYield"
    // yang dulu ada di dashboard Buku Aset lama (aset.js renderInvestasi()) supaya paritas
    // fitur terjaga begitu Buku Aset lama disembunyikan (lihat AUDIT ROI/CAGR di
    // docs/s476-PLAN-migrate-investasi-to-holdings.md). Elemen ini opsional di DOM -- kalau
    // belum ditambahkan ke markup, baris ini aman di-skip (guard sama pola box lain di atas).
    const yieldBox = document.getElementById('investSummaryYield');
    if (yieldBox) {
      yieldBox.innerHTML = (s.yieldPct != null && Math.abs(s.yieldPct) < 0.005)
        ? '<span class="u-t2">CAGR belum bermakna — harga kini sama dengan modal (belum ada perubahan harga)</span>'
        : (s.yieldPct == null)
        ? '<span class="u-t2">Yield/CAGR belum bisa dihitung (isi Tanggal Perolehan di holding masing-masing; CAGR baru tampil setelah umur holding minimal 1 tahun)</span>'
        : 'Setara ~<b class="' + (s.yieldPct >= 0 ? 'green' : 'red') + '">' + (s.yieldPct >= 0 ? '+' : '') + s.yieldPct.toFixed(2) + '%/tahun</b> (CAGR)';
    }
    // investSummaryFilterNote (S663, lanjutan S662) — baris kecil "Menampilkan: X
    // dari Y holding (Rp Z)" saat filter Pemilik (InvestmentListUI.filterOwnerId)
    // sedang aktif. Kartu ringkasan di ATAS (totalValue/totalCost/gain, dari
    // Investment.portfolioSummary()) SENGAJA TETAP dihitung dari SEMUA holding
    // (0 diubah) -- baris ini cuma info tambahan supaya user sadar itu ≠ hasil
    // filter yang lagi ditampilkan _renderList() di bawah, bukan pengganti kartu
    // ringkasan. Dipasang sbg elemen sibling TEPAT SETELAH #investSummaryMeta
    // lewat insertAdjacentElement (pola SAMA PERSIS
    // InvestmentUI._renderRebalancePanel(), investasi-view.js) -- dibuat sekali,
    // dipakai ulang di render berikutnya, TIDAK perlu ubah markup index.html sama
    // sekali, supaya sesi ini tetap 1 file source yang disentuh (pola "1 sesi 1
    // file" di docs/ZIP_RULES.md § Mode PATCH ZIP).
    InvestmentListUI._renderInsight(metaBox);
    if (metaBox) {
      let filterNoteBox = document.getElementById('investSummaryFilterNote');
      if (!filterNoteBox) {
        filterNoteBox = document.createElement('div');
        filterNoteBox.id = 'investSummaryFilterNote';
        filterNoteBox.className = 'u-fs11 u-t2 u-mt4';
        metaBox.insertAdjacentElement('afterend', filterNoteBox);
      }
      if (InvestmentListUI.filterOwnerIds.length) {
        // S3119: buang ID pemilik usang SEBELUM dipakai menghitung baris info ini.
        try { InvestmentListUI._pruneStaleFilter(Investment.getHoldings() || []); } catch (err) { /* abaikan, filter tetap seperti semula */ }
      }
      if (InvestmentListUI.filterOwnerIds.length || InvestmentListUI.filterType || String(InvestmentListUI.searchQuery || '').trim()) {
        // Reuse Investment.getHoldings()/_holdingMatchesFilter() (S662) + Investment.
        // holdingValue() (SUDAH ADA, dipakai _renderList() juga) -- 0 rumus baru.
        // Dibungkus try/catch PER HOLDING (pola sama _renderList()): 1 holding korup
        // tidak menjatuhkan baris info ini, cuma dilewati dari total nilai terfilter.
        let allHoldings = [];
        try { allHoldings = Investment.getHoldings() || []; } catch (err) { allHoldings = []; }
        const filtered = allHoldings.filter(InvestmentListUI._holdingMatchesFilter);
        let filteredValue = 0;
        filtered.forEach((h) => {
          try { filteredValue += Investment.holdingValue(h); } catch (err) { /* skip holding korup dari total, konsisten guard _renderList() */ }
        });
        filterNoteBox.textContent = 'Menampilkan: ' + filtered.length + ' dari ' + allHoldings.length + ' holding (' + fmt(filteredValue) + ')';
      } else {
        filterNoteBox.textContent = '';
      }
    }
  },

  // _sparkline(hist) — S3131: grafik mini riwayat harga (>=3 titik), SVG inline tanpa library.
  _sparkline(hist) {
    if (!Array.isArray(hist) || hist.length < 3) return '';
    const ps = hist.map((x) => Number(x && x.p)).filter((v) => Number.isFinite(v));
    if (ps.length < 3) return '';
    const min = Math.min.apply(null, ps); const max = Math.max.apply(null, ps);
    const w = 64; const hgt = 16; const rng = max - min || 1;
    const pts = ps.map((v, i) => ((i / (ps.length - 1)) * w).toFixed(1) + ',' + (hgt - 1 - ((v - min) / rng) * (hgt - 2)).toFixed(1)).join(' ');
    const up = ps[ps.length - 1] >= ps[0]; const flat = ps[ps.length - 1] === ps[0] && max === min;
    return '<div class="u-fs10 u-t2" title="Riwayat harga ' + ps.length + ' titik"><svg width="' + w + '" height="' + hgt + '" viewBox="0 0 ' + w + ' ' + hgt + '" aria-hidden="true">'
      + '<polyline fill="none" stroke="' + (flat ? 'currentColor' : up ? 'var(--accent3)' : 'var(--accent2)') + '" stroke-width="1.5" points="' + pts + '"/></svg></div>';
  },

  // _renderInsight(anchor) — S3128: XIRR, peringatan konsentrasi, selisih vs target alokasi.
  // Murni baca; semua dibungkus try/catch supaya kartu ringkasan tidak pernah jatuh.
  _renderInsight(anchor) {
    if (!anchor || typeof document === 'undefined' || typeof Investment === 'undefined') return;
    let box = document.getElementById('investSummaryInsight');
    if (!box) {
      box = document.createElement('div');
      box.id = 'investSummaryInsight';
      box.className = 'u-fs11 u-t2 u-mt4';
      anchor.insertAdjacentElement('afterend', box);
    }
    // S3136 (#10): daftar kosong -> kartu insight dikosongkan (tanpa XIRR/🎯/tombol).
    if (!(Investment.getHoldings && Investment.getHoldings().length)) { box.innerHTML = ''; return; }
    const lines = [];
    try {
      const x = Investment.portfolioXirr();
      if (x.ratePct != null && x.flat) lines.push('📈 XIRR belum bermakna — harga kini sama dengan modal (belum ada perubahan harga)');
      else if (x.ratePct != null) lines.push('📈 XIRR ' + (x.ratePct >= 0 ? '+' : '') + x.ratePct.toFixed(2) + '%/tahun (mencakup ' + x.coveragePct.toFixed(0) + '% nilai; holding tanpa tanggal perolehan tidak ikut)');
      else lines.push('📈 XIRR belum bisa dihitung — isi tanggal perolehan (minimal 1 tahun lalu) atau catat transaksi');
    } catch (err) { /* abaikan */ }
    try {
      const e = Investment.emasLikuidasi();
      if (e.gross > 0) lines.push('🥇 Emas jika dijual kembali (perkiraan, potongan ' + e.haircutPct + '%): ' + fmt(e.net) + ' dari ' + fmt(e.gross));
    } catch (err) { /* abaikan */ }
    try {
      // S3138 (#17, keputusan): selisih Zakat/FI vs Beranda memang disengaja (scope "Hanya Zakatable"); tampilkan penjelasannya.
      const selfH = Investment.getHoldings().filter((h) => h && (typeof isHoldingOwnershipSelf === 'function' ? isHoldingOwnershipSelf(h) : true));
      const excl = selfH.filter((h) => !h.zakatable);
      if (excl.length && excl.length < selfH.length + 1) {
        const exclVal = excl.reduce((a, h) => a + Investment._selfVal(h, Investment.holdingValue(h)), 0);
        if (exclVal > 0) lines.push('ℹ️ ' + excl.length + ' holding (' + fmt(exclVal) + ') tidak ditandai zakatable — tidak ikut hitungan Zakat Maal & FI "Hanya Zakatable", tetapi tetap ikut total Beranda');
      }
    } catch (err) { /* abaikan */ }
    try {
      const fees = Investment.totalFees();
      if (fees > 0) lines.push('🧾 Total biaya transaksi: ' + fmt(fees));
    } catch (err) { /* abaikan */ }
    try {
      Investment.concentrationWarnings().forEach((w) => lines.push('⚠️ Konsentrasi: ' + w));
    } catch (err) { /* abaikan */ }
    try {
      const d = Investment.targetDrift();
      if (d) {
        const big = d.rows.filter((r) => !r.belumDiklasifikasi && Math.abs(r.selisih) >= 10).slice(0, 3);
        if (big.length) lines.push('🎯 Vs profil ' + d.risk + ' (perkiraan): ' + big.map((r) => r.kelas + ' ' + r.aktual.toFixed(0) + '% (target ' + r.target.toFixed(0) + '%)').join(' · '));
        if (d.unclassified && d.unclassified.count > 0) lines.push('ℹ️ ' + d.unclassified.count + ' reksa dana (' + fmt(d.unclassified.value) + ', ' + d.unclassified.pct.toFixed(1) + '% porto) belum dipilih subjenis — belum dihitung di selisih target');
      } else lines.push('🎯 Pilih profil risiko di Rekomendasi Alokasi Aset untuk melihat selisih target');
    } catch (err) { /* abaikan */ }
    try {
      Investment.upcomingEvents(30).slice(0, 5).forEach((e) => {
        const when = e.daysLeft < 0 ? 'terlewat ' + (-e.daysLeft) + ' hari' : e.daysLeft === 0 ? 'hari ini' : e.daysLeft + ' hari lagi';
        lines.push('🔔 ' + e.label + ' ' + e.name + ': ' + e.date + ' (' + when + ')');
      });
    } catch (err) { /* abaikan */ }
    let healthN = 0;
    try {
      const hl = Investment.dataHealth();
      healthN = hl.length;
      if (hl.length) {
        if (hl.length <= 3) {
          lines.push('🩺 ' + hl.length + ' holding perlu dirapikan datanya:');
          hl.forEach((x) => lines.push('   • ' + x.name + ' — ' + x.issues.join('; ')));
        } else {
          // S3137 (#2): banyak holding -> 1 baris ringkas per jenis masalah (bukan dinding teks).
          const cnt = {};
          hl.forEach((x) => x.issues.forEach((t) => { const k = String(t).replace(/\s*[(:].*$/, '').replace(/^Harga otomatis (gagal|sudah \d+ hari).*$/, 'Harga otomatis bermasalah').replace(/^Harga manual (belum pernah|sudah \d+ hari).*$/, 'Harga manual belum diperbarui'); cnt[k] = (cnt[k] || 0) + 1; }));
          const top = Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a]);
          lines.push('🩺 ' + hl.length + ' holding perlu dirapikan datanya: ' + top.slice(0, 3).map((k) => cnt[k] + '× ' + k).join(' · ') + (top.length > 3 ? ' · +' + (top.length - 3) + ' jenis lain' : '') + ' — buka holding untuk melengkapi');
        }
      }
    } catch (err) { /* abaikan */ }
    // S3139 (K1): tombol subjenis satu ketuk untuk Reksa Dana yang subjenisnya belum diketahui (tanpa menebak nama).
    let subHtml = '';
    try {
      const noSub = Investment.getHoldings().filter((h) => h && h.type === 'Reksa Dana' && !Investment.reksaSubType(h));
      if (noSub.length) {
        const SUBS = ['Pasar Uang', 'Pendapatan Tetap', 'Campuran', 'Saham'];
        subHtml = '<div class="u-mt4">🏷️ Pilih subjenis reksa dana (lihat prospektus/aplikasi reksa dana):'
          + noSub.map((h) => '<div class="u-mt4"><div>' + escapeHtml(h.name || '(tanpa nama)') + '</div>'
            + '<div style="display:flex;flex-wrap:wrap;gap:6px" class="u-mt4">'
            + SUBS.map((s) => '<button type="button" class="btn btn-ghost btn-sm" data-action="InvestmentListUI.onSetSubType" data-args="' + escapeHtml(JSON.stringify([h.id, s])) + '">' + escapeHtml(s) + '</button>').join('')
            + '</div></div>').join('') + '</div>';
      }
    } catch (err) { subHtml = ''; }
    let histHtml = '';
    try {
      const ph = Investment.portfolioHistory();
      if (ph.length >= 3) {
        const chg = ph[0].p > 0 ? ((ph[ph.length - 1].p - ph[0].p) / ph[0].p) * 100 : 0;
        histHtml = '<div class="u-mt4">📉 Nilai portofolio sejak ' + escapeHtml(ph[0].d) + ' (' + (chg >= 0 ? '+' : '') + chg.toFixed(1) + '%, perkiraan dari riwayat harga & unit sekarang'
          + (function () { const n = Investment.getHoldings().filter((h) => (typeof isHoldingOwnershipSelf !== 'function' || isHoldingOwnershipSelf(h)) && !(Array.isArray(h.priceHistory) && h.priceHistory.length >= 3)).length; return n ? '; ' + n + ' holding tanpa riwayat harga cukup dihitung datar' : ''; })()
          + ')</div>' + InvestmentListUI._sparkline(ph);
      }
    } catch (err) { histHtml = ''; }
    const btn = 'class="btn btn-ghost btn-sm u-mt4" ';
    box.innerHTML = lines.map((l) => '<div>' + escapeHtml(l) + '</div>').join('') + subHtml + histHtml
      + '<div class="u-mt4" style="display:flex;flex-wrap:wrap;gap:6px"><button type="button" ' + btn + 'data-action="InvestmentListUI.onEditEmasHaircut">⚙️ Potongan emas</button>'
      + '<button type="button" ' + btn + 'data-action="InvestmentListUI.onNewMoneyAdvice">💡 Arah dana baru</button>'
      + '<button type="button" ' + btn + 'data-action="InvestmentListUI.onExportCsv"><svg class="ico" aria-hidden="true"><use href="#i-download"/></svg> Ekspor CSV</button></div>';
    void healthN;
    if (InvestmentListUI._lastAdviceAmt > 0) { try { InvestmentListUI._showAdvice(Investment.newMoneyAdvice(InvestmentListUI._lastAdviceAmt)); } catch (err) { /* abaikan */ } }
  },

  // _priceSanityMessage(h, next) — S3139 (K6): teks konfirmasi bila harga manual Reksa Dana tampak janggal, else null.
  _priceSanityMessage(h, next) {
    const prev = Number(h.currentPrice);
    if (!(prev > 0) || !(next > 0) || next === prev) return null;
    const ratio = next / prev;
    const pu = typeof Investment.reksaSubType === 'function' && Investment.reksaSubType(h) === 'Pasar Uang';
    const pct = (Math.abs(ratio - 1) * 100).toFixed(1).replace('.', ',');
    const sama = fmt(prev) + ' → ' + fmt(next) + '). Tetap simpan?';
    if (pu && ratio < 0.99) return 'Reksa dana pasar uang jarang turun. Harga turun ' + pct + '% (' + sama;
    if (!pu && Math.abs(ratio - 1) > 0.25) return 'Harga ' + (ratio < 1 ? 'turun ' : 'naik ') + pct + '% dalam satu update (' + sama;
    return null;
  },

  // onSetSubType(id, subType) — S3139 (K1): simpan subjenis Reksa Dana lewat Investment.updateHolding (1 sumber kebenaran).
  onSetSubType(id, subType) {
    if (typeof Investment === 'undefined') return;
    try { Investment.updateHolding(id, { subType }); } catch (err) { toast('⚠️ ' + ((err && err.message) ? err.message : 'Gagal menyimpan subjenis')); return; }
    InvestmentListUI.render();
    toast('✅ Subjenis disimpan: ' + subType);
  },

  // onEditEmasHaircut() — S3133: ubah potongan jual-kembali emas lewat dialog input.
  async onEditEmasHaircut() {
    const cur = Investment.emasLikuidasi().haircutPct;
    let val = null;
    if (typeof showPromptModal === 'function') {
      val = await showPromptModal({ title: 'Potongan jual-kembali emas', message: 'Persen potongan dari nilai emas saat dijual kembali (0–99). Perkiraan; beda toko beda angka.', defaultValue: cur, inputType: 'number', icon: '🥇' });
    } else if (typeof prompt === 'function') {
      val = prompt('Potongan jual-kembali emas (%)', cur);
    }
    if (val == null) return;
    const saved = Investment.setEmasHaircut(val);
    if (saved == null) { if (typeof toast === 'function') toast('⚠️ Isi angka 0–99'); return; }
    if (typeof toast === 'function') toast('✅ Potongan emas diatur ke ' + saved + '%');
    InvestmentListUI._renderSummary();
  },

  // onNewMoneyAdvice() — S3134: tanya nominal dana baru -> tampilkan pembagian ke kelas yang kurang (tanpa jual).
  async onNewMoneyAdvice() {
    let val = null;
    if (typeof showPromptModal === 'function') {
      val = await showPromptModal({ title: 'Arah dana baru', message: 'Nominal dana baru (Rp) yang mau diinvestasikan, mis. 1.500.000. Dibagi ke kelas yang masih kurang dari target profil risiko, tanpa menjual yang berlebih.', inputType: 'text', inputMode: 'numeric', icon: '💡' });
    } else if (typeof prompt === 'function') {
      val = prompt('Nominal dana baru (Rp)');
    }
    if (val == null) return;
    const say = (m) => { if (typeof toast === 'function') toast(m); };
    // S3137 (#5): parse format Indonesia ("1.500.000", "1,5") + pesan galat yang tepat per sebab.
    let raw = String(val).replace(/[^0-9.,-]/g, '');
    if (raw === '') { say('⚠️ Isi nominal dana baru, mis. 1.500.000'); return; }
    raw = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(raw) ? raw.replace(/\./g, '').replace(',', '.') : raw.replace(',', '.');
    const amt = Number(raw);
    if (!Number.isFinite(amt)) { say('⚠️ Nominal tidak terbaca, tulis angka saja, mis. 1500000'); return; }
    if (!(amt > 0)) { say('⚠️ Nominal harus lebih dari 0'); return; }
    const r = Investment.newMoneyAdvice(amt);
    if (!r) { say('⚠️ Pilih profil risiko di Rekomendasi Alokasi Aset dulu'); return; }
    InvestmentListUI._lastAdviceAmt = amt;
    InvestmentListUI._showAdvice(r);
  },
  // _showAdvice(r) — S3137 (#5c): tampilkan hasil arah dana; dipanggil lagi setelah kartu dirender ulang.
  _showAdvice(r) {
    const box = document.getElementById('investSummaryInsight');
    if (!box || !r) return;
    let out = document.getElementById('investNewMoneyAdvice');
    if (!out) { out = document.createElement('div'); out.id = 'investNewMoneyAdvice'; out.className = 'u-mt4'; box.appendChild(out); }
    out.innerHTML = r.rows.length
      ? '<div>💡 Dana baru ' + escapeHtml(fmt(r.amount)) + ' (profil ' + escapeHtml(r.risk) + ', perkiraan):</div>' + r.rows.map((x) => '<div>   • ' + escapeHtml(x.kelas) + ': ' + escapeHtml(fmt(x.amount)) + '</div>').join('')
      : '<div>💡 Semua kelas sudah mencapai/melebihi target; bebas pilih sesuai kebutuhan.</div>';
  },

  // onExportCsv() — S3133: unduh CSV portofolio.
  onExportCsv() {
    try {
      // S3138 (#6, keputusan): awali BOM UTF-8 agar Excel membaca "—"/"·"/huruf non-ASCII benar. Pemisah koma & desimal titik
      // sengaja dipertahankan (universal; Sheets/Excel en-US) — titik-koma/desimal koma ditunda sampai diuji di Excel lokal Indonesia.
      const csv = '\uFEFF' + Investment.portfolioCsv();
      const name = 'portofolio-investasi-' + (typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10)) + '.csv';
      if (typeof _downloadBackupBlob === 'function') _downloadBackupBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), name);
      else {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
        a.download = name; document.body.appendChild(a); a.click(); a.remove();
      }
      if (typeof toast === 'function') toast('✅ CSV portofolio diunduh');
    } catch (err) {
      if (typeof toast === 'function') toast('⚠️ Gagal ekspor CSV');
    }
  },

  // _renderList() — daftar holding, 1 baris per holding (pola tx-item SAMA PERSIS
  // Aset.renderList()) -- tap baris = buka investmentModal dalam mode Edit (bukan sub-menu
  // "⋮" spt Buku Aset, biar Fase 1 tetap sederhana; delete dilakukan dari DALAM modal lewat
  // deleteFromModal(), sesuai scope yang diminta).
  _renderList() {
    const el = document.getElementById('investmentHoldingList');
    if (!el) return;
    // BUGFIX (audit user, konfirmasi ke data backup: Vario 125 nyangkut jadi Holding):
    // banner peringatan utk holding "hantu" hasil bug lama migrateAssetInvestmentsToHoldings()
    // (aset-misc.js) sebelum gate `!!ASSET_JENIS_TO_INVESTMENT_TYPE[a.jenis]` ada -- aset
    // non-investasi (mis. Kendaraan) bisa kadung ikut termigrasi jadi Holding. Fix sumbernya
    // TIDAK retroaktif, jadi holding yg sudah kadung ke-migrasi sebelumnya tetap nyangkut di
    // sini. findGhostMigratedAssets() (aset-misc.js, SUDAH ADA) mendeteksi kandidatnya (read
    // only, 0 auto-fix); tombol di banner panggil InvestmentListUI.unmigrateGhost() ->
    // unmigrateAssetFromInvestment() (SUDAH ADA) supaya keputusan pulihkan tetap di tangan
    // user. Dirender di ATAS daftar holding biasa & TETAP tampil walau holdings kosong,
    // supaya tidak ketinggalan kalau semua holding user memang cuma holding hantu ini.
    let ghostBanner = '';
    if (typeof findGhostMigratedAssets === 'function') {
      const ghosts = findGhostMigratedAssets();
      if (ghosts.length) {
        ghostBanner = ghosts.map((a) => (
          '<div class="card" style="border:1px solid var(--accent4);background:var(--accent4-soft);margin-bottom:10px;padding:12px 14px">'
          + '<div style="font-size:12.5px;line-height:1.6;margin-bottom:8px">⚠️ "' + escapeHtml(a.name || '(tanpa nama)') + '" kemungkinan salah ke-migrasi ke sini dari Buku Aset (bukan aset investasi, mis. Kendaraan) akibat bug lama. Pulihkan ke Buku Aset?</div>'
          + '<button type="button" class="btn btn-ghost btn-sm" data-action="InvestmentListUI.unmigrateGhost" data-args="' + escapeHtml(JSON.stringify([a.id])) + '">↩️ Pulihkan ke Buku Aset</button>'
          + '</div>'
        )).join('');
      }
    }
    if (typeof Investment === 'undefined') { el.innerHTML = ghostBanner; return; }
    const allHoldings = Investment.getHoldings();
    // S3119: filter tersimpan (localStorage) bisa memuat ID pemilik yang sudah tidak ada
    // -> tanpa checkbox tapi tetap menyaring ("0 dari 13 holding"). Bersihkan dulu.
    InvestmentListUI._pruneStaleFilter(allHoldings);
    if (!allHoldings.length) {
      el.innerHTML = ghostBanner + '<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-trend"/></svg></div><div class="empty-text">Belum ada holding investasi tercatat</div></div>';
      return;
    }
    // filterBar (S662) — dibangun dari allHoldings (SEBELUM difilter) supaya opsi
    // dropdown Pemilik tetap lengkap walau filter Status sedang aktif menyembunyikan
    // sebagian holding. _renderFilterBar() sendiri yang balikin '' kalau 0 holding
    // punya owner non-SELF (0 yg bisa difilter -> filter bar disembunyikan, bukan
    // dirender kosong/nganggur).
    // S3126: jenis yang dipilih tapi sudah tidak ada di data -> reset supaya daftar tidak kosong.
    if (InvestmentListUI.filterType && !allHoldings.some((h) => h && h.type === InvestmentListUI.filterType)) InvestmentListUI.filterType = '';
    const filterBar = InvestmentListUI._renderTypeBar(allHoldings) + InvestmentListUI._renderSortBar(allHoldings) + InvestmentListUI._renderFilterBar(allHoldings);
    const holdings = InvestmentListUI._sortHoldings(allHoldings.filter(InvestmentListUI._holdingMatchesFilter));
    if (!holdings.length) {
      el.innerHTML = filterBar + ghostBanner + '<div class="empty"><div class="empty-icon"></div><div class="empty-text">Tidak ada holding yang cocok dengan filter ini</div>'
        + '<button type="button" class="btn btn-primary btn-sm u-mt8" data-action="InvestmentListUI.onFilterResetAll">✖ Hapus Semua Filter</button></div>';
      return;
    }
    // BUGFIX (audit user "tap holding hasil migrasi = 0 reaksi, 0 toast"): sebelumnya
    // `.map()` di sini TANPA try/catch per-baris -- kalau SATU holding punya data yang
    // bikin salah satu hitungan (holdingValue/holdingGainLoss/holdingROI/
    // investmentCrossCheckWarning) throw, exception itu merambat keluar dari `.map()`
    // SEBELUM `el.innerHTml=...` sempat jalan sama sekali. Efeknya: render_List() ini
    // sendiri throw tanpa pernah ditangkap (dipanggil langsung dari render()/setAsetTab(),
    // bukan lewat dispatcher data-action yang punya try/catch+toast), `console.error` yang
    // muncul gampang tenggelam di HP, dan `#investmentHoldingList` tetap berisi HTML dari
    // render SUKSES sebelumnya -- termasuk data-action yang tampak normal & bisa
    // "diklik", tapi bindingnya sudah basi terhadap data holding yang sekarang (mis. row
    // untuk holding yang sudah dihapus/berubah id). Gejalanya persis: kelihatan normal,
    // tap = 0 reaksi, 0 toast (karena dispatcher pun tidak pernah kebagian action yang
    // valid). Fix: bungkus hitungan PER HOLDING dgn try/catch -- 1 holding bermasalah
    // fallback ke nilai aman (0/null) dan tetap dirender sbg row yang BISA di-tap (badge
    // ⚠️ muncul di baris itu sbg penanda), tidak menjatuhkan seluruh render list.
    let totalSelf = null;
    try { totalSelf = Investment._selfTotalValue(); } catch (err) { totalSelf = null; }
    // S3138 (#9): tombol "Hapus Semua Filter" juga tampil saat ada filter/urutan aktif (bukan hanya saat hasil kosong).
    const resetBar = InvestmentListUI._anyFilterActive()
      ? '<div class="u-mb8"><button type="button" class="btn btn-ghost btn-sm" data-action="InvestmentListUI.onFilterResetAll">✖ Hapus Semua Filter</button></div>'
      : '';
    el.innerHTML = filterBar + resetBar + ghostBanner + holdings.map((h) => {
      let value = 0, gain = 0, roi = 0, warn = null, renderError = false;
      try {
        value = Investment.holdingValue(h);
        gain = Investment.holdingGainLoss(h);
        roi = Investment.holdingROI(h);
        // S552 (diaktifkan) — badge cross-check kepemilikan Aset<->Investasi, reuse
        // investmentCrossCheckWarning() (investasi.js) apa adanya, 0 rumus baru di sini.
        warn = (typeof investmentCrossCheckWarning === 'function') ? investmentCrossCheckWarning(h) : null;
      } catch (err) {
        renderError = true;
        if (typeof console !== 'undefined' && console.error) console.error('[InvestmentListUI._renderList] gagal hitung holding', h && h.id, err);
      }
      const cls = gain >= 0 ? 'green' : 'red';
      // S2860: baris pemilik "60% Nama (Rp ...)" HANYA utk holding multi-pemilik (>1 baris porsi>0); dasar nominal = nilai holding.
      let ownersLine = '';
      try {
        const ow = Investment.getOwners(h);
        if (Array.isArray(ow) && ow.filter((o) => o && Number(o.porsi) > 0).length > 1 && typeof ownerShareLine === 'function') {
          ownersLine = '<div class="u-fs10 u-t2">👥 ' + ownerShareLine(ow, value) + '</div>';
        }
      } catch (err) { ownersLine = ''; }
      // S3192: lencana kunci pokok (S3189) — "🔒 pokok terkunci" bila berlaku; peringatan merah bila tersimpan tapi tidak berlaku.
      try {
        if (ownersLine && typeof Investment.ownerLockStatus === 'function') {
          const lk = Investment.ownerLockStatus(h);
          if (lk.hasLock) {
            ownersLine += lk.active
              ? '<div class="u-fs10 u-t2">🔒 Pokok terkunci Rp ' + Math.round(lk.lockedTotal).toLocaleString('id-ID') + '</div>'
              : '<div class="u-fs10 red">⚠️ Kunci pokok tidak berlaku (buka Atur Porsi)</div>';
          }
        }
      } catch (err) { void err; }
      let weightTxt = '';
      try {
        const w = Investment.holdingWeightPct(h, totalSelf);
        if (w != null) {
          // S3138 (#3, keputusan): bobot dihitung atas porsi MILIK SENDIRI (risiko konsentrasi = uang sendiri),
          // sedangkan nilai di kanan = nilai penuh. Beri label jelas bila porsi sendiri < 100% agar tidak membingungkan.
          let ownShare = 1;
          try { ownShare = value > 0 ? Investment._selfVal(h, value) / value : 1; } catch (e2) { ownShare = 1; }
          if (w < 0.05 && value > 0) weightTxt = ' · di luar porto Anda';
          else weightTxt = ' · ' + w.toFixed(1) + '% porto' + (ownShare < 0.999 ? ' (porsi Anda)' : '');
        }
      } catch (err) { weightTxt = ''; }
      let sparkTxt = '';
      try { sparkTxt = InvestmentListUI._sparkline(h.priceHistory); } catch (err) { sparkTxt = ''; }
      const warnText = renderError ? 'Gagal menghitung nilai holding ini — tap untuk buka & cek datanya' : warn;
      const warnChip = warnText ? ' <span class="u-fs10 u-r6 u-ml4" style="border:1px solid var(--accent4);color:var(--accent4);padding:1px 5px" title="' + escapeHtml(warnText) + '">⚠️</span>' : '';
      return '<div class="tx-item u-pointer" data-action="InvestmentListUI.openModal" data-args="' + escapeHtml(JSON.stringify([h.id])) + '">'
        + '<div class="tx-icon u-bgaccsoft">💹</div>'
        + '<div class="tx-info">'
        + '<div class="tx-name">' + escapeHtml(h.name || '(tanpa nama)') + warnChip + '</div>'
        + '<div class="tx-meta"><span class="acc-chip">' + escapeHtml(h.type || '-') + '</span> ' + (h.unit || 0) + ' unit · ROI ' + (roi >= 0 ? '+' : '') + roi.toFixed(1) + '%' + weightTxt + '</div>' + sparkTxt
        + ownersLine
        + '</div>'
        + '<div class="tx-amount"><div>' + fmt(value) + '</div><div class="u-fs11 ' + cls + '">' + (gain >= 0 ? '+' : '') + (typeof fmtFullSigned === 'function' ? fmtFullSigned : fmt)(gain) + '</div></div>'
        + '</div>';
    }).join('');
  },

  // _renderFilterBar(allHoldings) — S662 (fondasi), badge jumlah holding per owner
  // S664, diubah jadi CHECKBOX LIST multi-select S669 (dari dropdown <select> single
  // sebelumnya — keputusan user "checkbox list, tap tiap nama, ada centang", native
  // <select multiple> ditolak krn tidak nyaman di HP). Bangun daftar checkbox
  // "Pemilik" + dropdown "Status" di atas daftar holding, dari Investment.getOwners(h)
  // (S491, owner non-SELF sudah kanonik lewat OwnerRegistry) + Investment.
  // getOwnerSettlement() (S660). Opsi owner dikumpulkan dari holding YANG ADA SEKARANG
  // (bukan OwnerRegistry.listAll() penuh, yg juga mencakup owner Aset/Akun yg tidak
  // relevan di sini — 0 opsi mubazir yg pas dipilih hasilnya selalu kosong). 0 owner
  // non-SELF sama sekali (mis. semua holding masih milik sendiri) -> balikin ''
  // (filter bar disembunyikan total, bukan dirender kosong/nganggur -- pola sama
  // _renderAssetLinkAction() yg juga toggle kosong/isi tergantung ada-tidaknya data
  // relevan).
  // _renderTypeBar(allHoldings) — S3126. Chip filter jenis (Semua + tiap jenis yang ADA).
  // Murni state UI (InvestmentListUI.filterType), 0 mutasi data. Disembunyikan kalau <2 jenis.
  _renderTypeBar(allHoldings) {
    const counts = new Map();
    (allHoldings || []).forEach((h) => {
      const t = h && h.type ? String(h.type) : '';
      if (t) counts.set(t, (counts.get(t) || 0) + 1);
    });
    if (counts.size < 2) return '';
    const cur = InvestmentListUI.filterType;
    const chip = (label, val, n) => '<button type="button" class="btn btn-sm ' + (cur === val ? 'btn-primary' : 'btn-ghost') + '"'
      + ' data-action="InvestmentListUI.onFilterTypeChange" data-args="' + escapeHtml(JSON.stringify([val])) + '">'
      + escapeHtml(label) + ' (' + n + ')</button>';
    const total = (allHoldings || []).length;
    return '<div class="u-flex u-mb10" style="gap:6px;flex-wrap:wrap">'
      + chip('Semua', '', total)
      + Array.from(counts.entries()).map(([t, n]) => chip(t, t, n)).join('')
      + '</div>';
  },
  // S3127: reset SEMUA filter (pemilik, status, jenis) -- tombol di keadaan "tidak ada yang cocok".
  // _anyFilterActive() — S3138 (#9): true bila pemilik/status/jenis/pencarian/urutan sedang bukan default.
  _anyFilterActive() {
    const u = InvestmentListUI;
    return !!((u.filterOwnerIds && u.filterOwnerIds.length) || u.filterSettlement || u.filterType
      || String(u.searchQuery || '').trim() || u.sortKey);
  },
  onFilterResetAll() {
    InvestmentListUI.sortKey = '';
    InvestmentListUI.filterOwnerIds = [];
    InvestmentListUI.filterSettlement = '';
    InvestmentListUI.filterType = '';
    InvestmentListUI.searchQuery = '';
    InvestmentListUI._saveFilterPrefs();
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
  },
  // _sortHoldings(list) — S3129. Salinan terurut (tidak memutasi D.investments).
  _sortHoldings(list) {
    const k = InvestmentListUI.sortKey;
    const arr = (list || []).slice();
    if (!k) return arr;
    const num = (fn, h) => { try { const v = fn(h); return Number.isFinite(v) ? v : 0; } catch (err) { return 0; } };
    if (k === 'nilai') arr.sort((a, b) => num(Investment.holdingValue, b) - num(Investment.holdingValue, a));
    else if (k === 'roi') arr.sort((a, b) => num(Investment.holdingROI, b) - num(Investment.holdingROI, a));
    else if (k === 'nama') arr.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), 'id'));
    return arr;
  },
  _renderSortBar(allHoldings) {
    if (!allHoldings || allHoldings.length < 3) return '';
    const cur = InvestmentListUI.sortKey;
    const chip = (label, val) => '<button type="button" class="btn btn-sm ' + (cur === val ? 'btn-primary' : 'btn-ghost') + '"'
      + ' data-action="InvestmentListUI.onSortChange" data-args="' + escapeHtml(JSON.stringify([val])) + '">' + escapeHtml(label) + '</button>';
    return '<input type="text" class="fi u-mb8" id="investSearchInput" placeholder="🔍 Cari nama / jenis holding" autocomplete="off" value="' + escapeHtml(InvestmentListUI.searchQuery || '') + '"'
      + ' data-oninput="InvestmentListUI.onSearchInput" data-oninput-args=\'["$value"]\'>'
      + '<div class="u-flex u-mb10" style="gap:6px;flex-wrap:wrap;align-items:center"><span class="u-fs11 u-t2">Urutkan:</span>'
      + chip('Terbaru', '') + chip('Nilai ↓', 'nilai') + chip('ROI ↓', 'roi') + chip('Nama', 'nama') + '</div>';
  },
  // onSearchInput(v) — S3130: filter teks; render ulang daftar lalu kembalikan fokus & posisi kursor
  // (bar pencarian ikut dirender ulang di dalam #investmentHoldingList).
  onSearchInput(v) {
    InvestmentListUI.searchQuery = String(v || '');
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
    try {
      const inp = document.getElementById('investSearchInput');
      if (inp && typeof inp.focus === 'function') {
        inp.focus();
        const n = InvestmentListUI.searchQuery.length;
        if (typeof inp.setSelectionRange === 'function') inp.setSelectionRange(n, n);
      }
    } catch (err) { /* fokus gagal tidak boleh menjatuhkan render */ }
  },
  onSortChange(k) {
    const v = String(k || '');
    InvestmentListUI.sortKey = ['nilai', 'roi', 'nama'].indexOf(v) !== -1 ? v : '';
    InvestmentListUI._renderList();
  },
  onFilterTypeChange(t) {
    const v = String(t || '');
    InvestmentListUI.filterType = (v && InvestmentListUI.filterType !== v) ? v : '';
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
  },

  _renderFilterBar(allHoldings) {
    // ownerMap: id -> {name, count}. count = JUMLAH HOLDING (bukan jumlah baris
    // owner) di mana owner ini muncul sbg salah satu pemilik non-SELF -- dipakai
    // sbg badge "(N holding)" di tiap baris checkbox (S664), supaya user tahu
    // seberapa banyak SEBELUM tap salah satu opsi (ide user: "biar user tahu
    // seberapa banyak sebelum klik"). 1 holding dgn owner yg sama muncul >1x di
    // getOwners() (data lama/duplikat) SENGAJA cuma dihitung SEKALI per holding
    // (pakai Set per-holding di bawah) -- badge ini soal "berapa holding", bukan
    // "berapa baris kepemilikan".
    const ownerMap = new Map();
    (allHoldings || []).forEach((h) => {
      let owners;
      try { owners = Investment.getOwners(h); } catch (err) { owners = []; }
      const seenInThisHolding = new Set();
      owners.forEach((o) => {
        if (!o || o.isSelf || !o.ownerId) return;
        const id = String(o.ownerId);
        if (!ownerMap.has(id)) ownerMap.set(id, { name: o.ownerName || 'Pemilik', count: 0 });
        if (!seenInThisHolding.has(id)) {
          ownerMap.get(id).count += 1;
          seenInThisHolding.add(id);
        }
      });
    });
    if (!ownerMap.size) return '';
    const selectedIds = InvestmentListUI.filterOwnerIds;
    const ownerIdsAll = Array.from(ownerMap.keys());
    // Tombol cepat "Pilih Semua"/"Bersihkan" — S671 (item backlog dari catatan "Belum
    // dikerjakan" SESSION-NOTE-S669.md/S670.md: "kalau owner-nya banyak (>5)"). HANYA
    // dirender kalau owner non-SELF > 5 -- di bawah itu tap manual per-checkbox masih
    // cepat, tombol cuma nambah noise visual (keputusan ambang sama seperti disebut
    // eksplisit di catatan backlog). 0 perubahan pada checkbox list/predicate yang
    // sudah ada dari S669, tombol ini murni bulk-set filterOwnerIds lewat handler baru
    // di bawah (onFilterOwnerSelectAll()/onFilterOwnerClearAll()).
    const quickActionsHtml = ownerIdsAll.length > 5
      ? '<div class="btn-row u-mb4">'
        + '<button type="button" class="btn btn-ghost btn-sm u-flex1" data-action="InvestmentListUI.onFilterOwnerSelectAll">Pilih Semua</button>'
        + '<button type="button" class="btn btn-ghost btn-sm u-flex1" data-action="InvestmentListUI.onFilterOwnerClearAll">Bersihkan</button>'
        + '</div>'
      : '';
    let selfCount = 0;
    (allHoldings || []).forEach((h) => {
      let ow;
      try { ow = Investment.getOwners(h); } catch (err) { ow = []; }
      if ((ow || []).some((o) => o && o.isSelf)) selfCount += 1;
    });
    if (selfCount) ownerMap.set(InvestmentListUI.SELF_KEY, { name: 'Milik Sendiri', count: selfCount });
    const ownerChecks = Array.from(ownerMap.entries()).map(([id, info]) => {
      const checked = selectedIds.indexOf(id) !== -1;
      return '<label class="u-flex u-gap6" style="align-items:center;padding:4px 0">'
        + '<input type="checkbox" data-onchange="InvestmentListUI.onFilterOwnerToggle" data-onchange-args=\'' + escapeHtml(JSON.stringify([id])) + '\'' + (checked ? ' checked' : '') + '>'
        + '<span class="u-fs13">' + escapeHtml(info.name) + ' <span class="u-t2 u-fs11">(' + info.count + ' holding)</span></span>'
        + '</label>';
    }).join('');
    // Dropdown Status HANYA masuk akal kalau minimal 1 owner sudah dicentang
    // (settlement adalah properti PER owner-holding, bukan global) -- disabled +
    // balik ke '' otomatis lewat onFilterOwnerToggle() saat filterOwnerIds jadi
    // kosong lagi.
    const statusDisabled = selectedIds.length ? '' : ' disabled';
    const statusOpts = '<option value="">Semua Status</option>'
      + '<option value="titipan"' + (InvestmentListUI.filterSettlement === 'titipan' ? ' selected' : '') + '>🔒 Dana Titipan</option>'
      + '<option value="milik"' + (InvestmentListUI.filterSettlement === 'milik' ? ' selected' : '') + '>✅ Milik Sendiri</option>';
    return '<div class="card u-mb10" style="padding:8px 10px">'
      + '<div class="u-fs11 u-t2 u-mb4">👥 Filter Pemilik (bisa pilih lebih dari satu)</div>'
      + quickActionsHtml
      + ownerChecks
      + '<select class="fs u-mt6" aria-label="Filter status" style="width:100%"' + statusDisabled + ' data-onchange="InvestmentListUI.onFilterSettlementChange" data-onchange-args=\'["$value"]\'>' + statusOpts + '</select>'
      + '</div>';
  },

  // _holdingMatchesFilter(h) — S662 (fondasi single-owner), diubah jadi OR multi-owner
  // S669. Query murni (0 mutasi), dipanggil per-holding dari _renderList().
  // filterOwnerIds kosong -> semua holding lolos (filter nonaktif). Holding lolos
  // kalau punya SALAH SATU owner dari filterOwnerIds (non-SELF) -- semantik OR,
  // keputusan checkbox-list S669 (bukan AND, karena "punya semua owner yang
  // dicentang sekaligus" jarang relevan & tidak diminta user). Kalau
  // filterSettlement juga diisi, status settlement (getOwnerSettlement, S660) baris
  // owner yang cocok itu harus sesuai -- pola query turunan dari
  // Investment.holdingsByOwnerSettlement() (investasi.js), cuma dipecah jadi
  // predicate per-holding supaya bisa dipakai Array.prototype.filter() langsung di
  // _renderList().
  _holdingMatchesFilter(h) {
    if (InvestmentListUI.filterType && (!h || h.type !== InvestmentListUI.filterType)) return false;
    const q = String(InvestmentListUI.searchQuery || '').trim().toLowerCase();
    if (q && String((h && h.name) || '').toLowerCase().indexOf(q) === -1 && String((h && h.type) || '').toLowerCase().indexOf(q) === -1) return false;
    if (!InvestmentListUI.filterOwnerIds.length) return true;
    let owners;
    try { owners = Investment.getOwners(h); } catch (err) { return false; }
    // S3125: opsi "Milik Sendiri" (kunci SELF_KEY) = holding yang punya baris pemilik isSelf.
    const wantSelf = InvestmentListUI.filterOwnerIds.indexOf(InvestmentListUI.SELF_KEY) !== -1;
    const row = owners.find((o) => o && (o.isSelf ? wantSelf : InvestmentListUI.filterOwnerIds.indexOf(String(o.ownerId)) !== -1));
    if (!row) return false;
    if (!InvestmentListUI.filterSettlement) return true;
    // Pemilik SELF tidak punya konsep settlement: selalu dianggap milik sendiri.
    if (row.isSelf) return InvestmentListUI.filterSettlement === 'milik';
    try {
      return Investment.getOwnerSettlement(h, row.ownerId) === InvestmentListUI.filterSettlement;
    } catch (err) {
      return false;
    }
  },

  // onFilterOwnerToggle(id) — S669 (ganti onFilterOwnerChange S662, checkbox
  // toggle bukan dropdown select). Tambah/hapus id dari filterOwnerIds, murni
  // state UI + render ulang list. Panggil ulang _renderSummary() (sejak S663) --
  // BUKAN supaya kartu ringkasan (totalValue/totalCost/gain) ikut terfilter (itu
  // SENGAJA tetap dari SEMUA holding, 0 diubah), tapi supaya baris info
  // #investSummaryFilterNote di bawah kartu ("Menampilkan: X dari Y holding") ikut
  // update live begitu filter diganti. Array jadi kosong (owner terakhir
  // dilepas-centang) otomatis mengosongkan filterSettlement juga (status tanpa
  // owner terpilih tidak bermakna apa-apa, lihat komentar _renderFilterBar() di
  // atas).
  onFilterOwnerToggle(id) {
    const key = String(id || '');
    if (!key) return;
    const idx = InvestmentListUI.filterOwnerIds.indexOf(key);
    if (idx === -1) InvestmentListUI.filterOwnerIds.push(key);
    else InvestmentListUI.filterOwnerIds.splice(idx, 1);
    if (!InvestmentListUI.filterOwnerIds.length) InvestmentListUI.filterSettlement = '';
    InvestmentListUI._saveFilterPrefs();
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
  },
  onFilterSettlementChange(val) {
    InvestmentListUI.filterSettlement = (val === 'milik' || val === 'titipan') ? val : '';
    InvestmentListUI._saveFilterPrefs();
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
  },

  // onFilterOwnerSelectAll()/onFilterOwnerClearAll() — S671 (item backlog "Tombol
  // cepat Pilih Semua/Bersihkan" dari SESSION-NOTE-S669.md/S670.md, dipicu tombol
  // quick-action di _renderFilterBar() yang HANYA muncul kalau owner non-SELF > 5).
  // Pola sama onFilterOwnerToggle(): murni state UI (filterOwnerIds/filterSettlement),
  // 0 mutasi ke D.investments, lalu re-render summary+list seperti toggle manual.
  // Select All mengumpulkan SEMUA ownerId non-SELF dari Investment.getHoldings()
  // saat ini (bukan cuma yang lagi kecentang) -- owner baru yang belum pernah
  // dicentang tetap ikut ter-include, konsisten sama daftar checkbox yang dirender
  // _renderFilterBar() dari sumber yang sama. Clear All juga mengosongkan
  // filterSettlement (status tanpa owner terpilih tidak bermakna, sama seperti
  // saat owner terakhir dilepas-centang manual di onFilterOwnerToggle()).
  onFilterOwnerSelectAll() {
    if (typeof Investment === 'undefined') return;
    let allHoldings;
    try { allHoldings = Investment.getHoldings(); } catch (err) { allHoldings = []; }
    const ids = new Set();
    (allHoldings || []).forEach((h) => {
      let owners;
      try { owners = Investment.getOwners(h); } catch (err) { owners = []; }
      owners.forEach((o) => { if (o && !o.isSelf && o.ownerId) ids.add(String(o.ownerId)); });
    });
    InvestmentListUI.filterOwnerIds = Array.from(ids);
    InvestmentListUI._saveFilterPrefs();
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
  },
  onFilterOwnerClearAll() {
    InvestmentListUI.filterOwnerIds = [];
    InvestmentListUI.filterSettlement = '';
    InvestmentListUI._saveFilterPrefs();
    InvestmentListUI._renderSummary();
    InvestmentListUI._renderList();
  },

  // _loadFilterPrefsOnce()/_saveFilterPrefs() — S672 (item backlog "Persist pilihan
  // filter owner (filterOwnerIds dkk) ke localStorage, pola sama cardCollapsePrefs" —
  // dari SESSION-NOTE-S670.md/S671.md). S716: thin delegating wrapper ke
  // FilterPrefsStore.loadOnce()/save() (modules/shared/filter-prefs-store.js) --
  // logika try/catch permisif & validasi bentuk data DIPINDAH ke situ (dedup dari 3
  // salinan identik: InvestmentListUI/Aset/DanaTitipanPortfolioPresenter). Nama method
  // & perilaku dari luar 0 berubah, cuma body-nya sekarang delegasi 1 baris.
  _loadFilterPrefsOnce() {
    FilterPrefsStore.loadOnce(InvestmentListUI);
  },
  // _pruneStaleFilter(allHoldings) — S3119. Daftar ID valid = pemilik non-SELF yang muncul
  // di holding sekarang (sumber SAMA dgn checkbox di _renderFilterBar()). Dilewati kalau
  // holding kosong (data belum termuat / memang kosong) supaya filter sah tidak hilang.
  _pruneStaleFilter(allHoldings) {
    if (!allHoldings || !allHoldings.length || typeof FilterPrefsStore === 'undefined' || typeof FilterPrefsStore.pruneStale !== 'function') return false;
    const valid = new Set();
    allHoldings.forEach((h) => {
      let owners;
      try { owners = Investment.getOwners(h); } catch (err) { owners = []; }
      (owners || []).forEach((o) => { if (o && o.isSelf) valid.add(InvestmentListUI.SELF_KEY); else if (o && o.ownerId) valid.add(String(o.ownerId)); });
    });
    return FilterPrefsStore.pruneStale(InvestmentListUI, valid);
  },
  _saveFilterPrefs() {
    FilterPrefsStore.save(InvestmentListUI);
  },

  // _resolveLinkedAsset(h) — B10: Investasi -> Aset Reverse Navigation (simetris dgn
  // B3 Aset -> Investasi). Cari SATU entry D.assets yang investmentId-nya menunjuk ke
  // holding ini (link dibuat dari sisi Aset lewat dropdown B1, "🔗 Hubungkan ke Holding
  // Investasi"). PURE/READ-ONLY, baca LIVE dari D.assets tiap panggilan (0 snapshot/cache
  // di h) — pola sama persis Aset._resolveLinkedInvestment() (kebalikannya, aset.js).
  // Balikin objek aset (a) kalau ketemu, null kalau tidak ada aset manapun yang tertaut
  // ke holding ini (normal, bukan data rusak — tidak semua holding harus punya aset
  // tertaut baliknya).
  _resolveLinkedAsset(h) {
    if (!h) return null;
    return (D.assets || []).find((a) => a.investmentId && sameId(a.investmentId, h.id)) || null;
  },

  // _renderAssetLinkAction(h) — B10: bangun tombol navigasi "🔗 Lihat di Aset" di
  // investmentModal, HANYA tampil kalau holding ini SUDAH ditautkan balik oleh SATU
  // entry Buku Aset (via _resolveLinkedAsset() di atas). Pola PERSIS
  // Aset._renderVehicleLinkAction() (S509c, aset.js) — container div disembunyikan
  // (u-dnone) kalau tidak ada match, ditampilkan (innerHTML tombol) kalau ada. 100%
  // reuse Aset.openModal() (sudah ada sejak awal) lewat dispatcher data-action generik
  // yang sudah ada — TIDAK ada modal baru, TIDAK ada router baru.
  _renderAssetLinkAction(h) {
    const box = document.getElementById('investmentAssetLinkAction');
    if (!box) return;
    const a = InvestmentListUI._resolveLinkedAsset(h);
    if (!a) { box.innerHTML = ''; box.classList.toggle('u-dnone', true); return; }
    box.innerHTML = '<button type="button" class="btn btn-ghost btn-full btn-sm" data-action="Aset.openModal" data-args="' + escapeHtml(JSON.stringify([a.id])) + '">🔗 Lihat di Aset</button>';
    box.classList.toggle('u-dnone', false);
  },

  // _renderAssetLinkWarning(h) — S552 (diaktifkan). Isi/kosongkan
  // #investAssetLinkWarning di investmentModal, reuse investmentCrossCheckWarning(h)
  // (investasi.js) apa adanya — 0 rumus baru. h=null (mode Tambah) atau tidak ada
  // mismatch -> kosong & disembunyikan, pola sama persis _renderAssetLinkAction() di
  // atas (toggle u-dnone, tidak pernah dihapus dari DOM).
  _renderAssetLinkWarning(h) {
    const box = document.getElementById('investAssetLinkWarning');
    if (!box) return;
    const warn = (h && typeof investmentCrossCheckWarning === 'function') ? investmentCrossCheckWarning(h) : null;
    box.textContent = warn || '';
    box.classList.toggle('u-dnone', !warn);
  },

  // onAssetLinkChange() — onchange handler dropdown #investAssetId. Live-preview badge
  // mismatch SEBELUM disimpan (dgn cara sementara "meminjam" h.assetId draft dari nilai
  // dropdown, TANPA menulis ke D.investments — mutasi sesungguhnya baru terjadi saat
  // save()). Pola sama persis Aset.onInvestmentLinkChange() (aset.js, B1) tapi arah
  // kebalikannya. Mode Tambah (editId kosong) -> tidak ada holding utk dibandingkan,
  // badge tetap kosong (guard di _renderAssetLinkWarning via h=null).
  onAssetLinkChange() {
    const assetIdEl = document.getElementById('investAssetId');
    const draftAssetId = assetIdEl ? assetIdEl.value : '';
    const h = InvestmentListUI.editId && typeof Investment !== 'undefined' ? Investment.getHolding(InvestmentListUI.editId) : null;
    if (!h) { InvestmentListUI._renderAssetLinkWarning(null); return; }
    // Bandingkan pakai draft assetId (bukan h.assetId tersimpan) supaya badge langsung
    // update begitu user ganti pilihan, tanpa perlu save dulu — 0 mutasi h di sini.
    const linked = draftAssetId ? (typeof resolveInvestmentAssetLink === 'function' ? resolveInvestmentAssetLink(draftAssetId) : null) : null;
    const warn = linked && typeof assetInvestmentMismatch === 'function' && assetInvestmentMismatch(linked, h)
      ? '⚠️ Kepemilikan beda dgn Buku Aset yang ditautkan' : null;
    const box = document.getElementById('investAssetLinkWarning');
    if (box) { box.textContent = warn || ''; box.classList.toggle('u-dnone', !warn); }
  },

  // openModal(id) — buka investmentModal, mode Tambah kalau id kosong, mode Edit (prefill
  // dari holding yang sudah ada) kalau id diisi. Pola SAMA PERSIS Aset.openModal().
  // _mountExtraFields(h) — S3134: kolom opsional disisipkan lewat JS (markup modal statis tidak diubah):
  // Subjenis (khusus Reksa Dana) + Jatuh tempo & Kupon/bunga berikutnya (Obligasi/Deposito/Saham/Reksa Dana).
  _mountExtraFields(h) {
    const jenisEl = document.getElementById('investJenis');
    if (!jenisEl || !jenisEl.parentNode || typeof document.createElement !== 'function') return;
    let box = document.getElementById('investExtraFields');
    if (!box || !document.getElementById('investSubType')) {
      box = document.createElement('div');
      box.id = 'investExtraFields';
      box.innerHTML = '<div class="fg" id="investSubTypeFg"><label class="fl" for="investSubType">Subjenis Reksa Dana</label><select class="fs" id="investSubType"></select></div>'
        + '<div class="grid2" id="investDatesFg" style="align-items:end"><div class="fg"><label class="fl" for="investMaturityDate">Jatuh tempo</label><input type="date" class="fi" id="investMaturityDate"></div>'
        + '<div class="fg"><label class="fl" for="investNextPayout" title="Kupon/bunga/dividen berikutnya">Kupon/dividen berikut</label><input type="date" class="fi" id="investNextPayout"></div></div>';
      if (typeof jenisEl.parentNode.insertAdjacentElement !== 'function') return;
      jenisEl.parentNode.insertAdjacentElement('afterend', box);
      if (typeof jenisEl.addEventListener === 'function') jenisEl.addEventListener('change', () => InvestmentListUI._toggleExtraFields());
    }
    const sub = document.getElementById('investSubType');
    if (sub && typeof RD_SUBTYPES !== 'undefined') {
      sub.innerHTML = '<option value="">— Belum dipilih —</option>' + RD_SUBTYPES.map((t) => '<option value="' + escapeHtml(t) + '">' + escapeHtml(t) + '</option>').join('');
      sub.value = (h && h.subType) || '';
    }
    const mat = document.getElementById('investMaturityDate');
    if (mat) mat.value = (h && h.maturityDate) || '';
    const nxt = document.getElementById('investNextPayout');
    if (nxt) nxt.value = (h && h.nextPayoutDate) || '';
    InvestmentListUI._toggleExtraFields();
  },
  _toggleExtraFields() {
    const jenisEl = document.getElementById('investJenis');
    const t = jenisEl ? jenisEl.value : '';
    const subFg = document.getElementById('investSubTypeFg');
    if (subFg && subFg.style) subFg.style.display = t === 'Reksa Dana' ? '' : 'none';
    const dFg = document.getElementById('investDatesFg');
    if (dFg && dFg.style) dFg.style.display = ['Obligasi', 'Deposito', 'Saham', 'Reksa Dana'].includes(t) ? '' : 'none';
  },
  // _readExtraFields() — S3134: patch untuk updateHolding(); null bila kolom tidak ada di DOM.
  _readExtraFields() {
    if (!document.getElementById('investExtraFields') || !document.getElementById('investSubType')) return null;
    const jenisEl = document.getElementById('investJenis');
    const type = jenisEl ? jenisEl.value : '';
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    const dated = ['Obligasi', 'Deposito', 'Saham', 'Reksa Dana'].includes(type);
    return {
      subType: type === 'Reksa Dana' ? val('investSubType') : '',
      maturityDate: dated ? val('investMaturityDate') : '',
      nextPayoutDate: dated ? val('investNextPayout') : '',
    };
  },

  openModal(id) {
    InvestmentListUI.editId = id || null;
    const h = (id && typeof Investment !== 'undefined') ? Investment.getHolding(id) : null;
    const titleEl = document.getElementById('investmentModalTitle');
    if (titleEl) titleEl.textContent = h ? 'Edit Holding' : 'Tambah Holding';
    const nameEl = document.getElementById('investName');
    if (nameEl) nameEl.value = h ? h.name : '';
    const jenisEl = document.getElementById('investJenis');
    if (jenisEl) {
      if (typeof INVESTMENT_TYPES !== 'undefined') {
        jenisEl.innerHTML = INVESTMENT_TYPES.map((t) => '<option value="' + escapeHtml(t) + '">' + escapeHtml(t) + '</option>').join('');
      }
      jenisEl.value = h ? h.type : 'Saham';
    }
    try { InvestmentListUI._mountExtraFields(h); } catch (err) { /* kolom tambahan opsional */ }
    const unitEl = document.getElementById('investUnit');
    if (unitEl) unitEl.value = (h && h.unit != null) ? h.unit : '';
    const avgEl = document.getElementById('investAvgPrice');
    if (avgEl) avgEl.value = (h && h.avgPrice != null) ? h.avgPrice : '';
    const curEl = document.getElementById('investCurrentPrice');
    if (curEl) curEl.value = (h && h.currentPrice != null) ? h.currentPrice : '';
    const notesEl = document.getElementById('investNotes');
    if (notesEl) notesEl.value = h ? (h.notes || '') : '';
    // Harga otomatis (opt-in): kotak dinamis di bawah "Harga Saat Ini".
    if (typeof InvestmentPriceUI !== 'undefined') InvestmentPriceUI.mountInModal(h);
    // investPurchaseDate (s476a2) — opsional, dipakai Investment.holdingYieldPct() utk
    // hitung CAGR holding ini (lihat docs/s476-PLAN-migrate-investasi-to-holdings.md, bagian
    // AUDIT ROI/CAGR). Kosong = CAGR holding ini tidak bisa dihitung (sama pola a.tanggal
    // opsional di Buku Aset lama).
    const dateEl = document.getElementById('investPurchaseDate');
    if (dateEl) dateEl.value = h ? (h.purchaseDate || '') : '';
    // investCustodian (S540-C, Tahap 3/4 DESIGN-S540-CUSTODIAN-GROUPING.md):
    // dropdown "Pilih/Buat Kustodian", pola dropdown SAMA PERSIS
    // InvestmentUI._ownerNameFieldHtml() (S491) tapi disederhanakan jadi
    // <select> statis (elemen ini sudah ada di modals.js, bukan
    // di-render ulang per baris spt owners list) -- opsi diisi ulang tiap
    // openModal() dari CustodianRegistry.listAll() (S540-A). Holding tanpa
    // custodianId (h.custodianId null/undefined, termasuk SEMUA data lama)
    // -> value kosong terpilih ("— Tidak ada —"), 0 dipaksa assign apa pun.
    InvestmentListUI._renderCustodianOptions(h ? h.custodianId : null);
    // investmentAssetLinkAction (B10) — tombol "🔗 Lihat di Aset", lihat
    // _renderAssetLinkAction() di atas. Dipanggil di sini (bukan cuma di mode Edit)
    // supaya mode Tambah (h=null) otomatis ikut menyembunyikan kontainer lewat guard
    // di _resolveLinkedAsset(null)->null, pola sama persis _renderCustodianOptions()
    // di atas yang juga dipanggil tanpa cabang if/else terpisah.
    InvestmentListUI._renderAssetLinkAction(h);
    // investAssetId (S552, diaktifkan) — dropdown "🔗 Hubungkan ke Buku Aset", arah
    // Investment -> Asset (h.assetId), kebalikan dari assetInvestmentId (arah Asset ->
    // Investment, a.investmentId, sudah live sejak B1). Opsi dibangun dari
    // investmentAssetLinkOptionsHtml() (investasi.js, S552, sudah ada & tidak diubah).
    const assetIdEl = document.getElementById('investAssetId');
    if (assetIdEl) {
      assetIdEl.innerHTML = (typeof investmentAssetLinkOptionsHtml === 'function')
        ? investmentAssetLinkOptionsHtml(h ? h.assetId : null)
        : '<option value="">— Tidak terhubung —</option>';
      assetIdEl.value = (h && h.assetId) ? h.assetId : '';
    }
    InvestmentListUI._renderAssetLinkWarning(h);
    // investAccId (S601-3, DL-S601-3) — dropdown "🔗 Hubungkan ke Akun", pola
    // TULIS/BACA sama persis investAssetId di atas (populate via
    // populateAccFilters(), yang juga mengisi opsi ini -- lihat
    // modules/finance/akun.js). Holding tanpa accountId (h.accountId
    // null/undefined, termasuk SEMUA holding lama) -> value kosong terpilih.
    const accIdEl = document.getElementById('investAccId');
    if (accIdEl) accIdEl.value = (h && h.accountId) ? h.accountId : '';
    // Tombol "⚖️ Atur Porsi Kepemilikan" & "🗑️ Hapus Holding" cuma masuk akal utk holding
    // yang SUDAH tersimpan (butuh id) — disembunyikan di mode Tambah, pola sama persis
    // assetModal (openOwnersModal cuma jalan kalau Aset.editId terisi).
    const ownersBtn = document.getElementById('investmentOwnersBtn');
    if (ownersBtn) ownersBtn.classList.toggle('u-dnone', !h);
    // investmentTxBtn (Fase 2, BUG-INV-001 Opsi 3 §3.3) -- tombol pemicu "💱 Riwayat
    // Transaksi" ke InvestmentTxUI.openFromEdit(), sama pola persis ownersBtn di atas:
    // cuma masuk akal utk holding yang SUDAH tersimpan (butuh id), disembunyikan di mode
    // Tambah.
    const txBtn = document.getElementById('investmentTxBtn');
    if (txBtn) txBtn.classList.toggle('u-dnone', !h);
    const delBtn = document.getElementById('investmentDeleteBtn');
    if (delBtn) delBtn.classList.toggle('u-dnone', !h);
    openModal('investmentModal');
  },

  // _renderCustodianOptions(selectedId) — S540-C. Isi ulang <select id="investCustodian">
  // dari CustodianRegistry.listAll() (S540-A) + 1 opsi kosong ("— Tidak ada —", default,
  // dipilih otomatis utk holding tanpa custodianId -- termasuk SEMUA holding lama, S540-B)
  // + 1 opsi "➕ Buat kustodian baru..." (value "__new__", ditangani onCustodianSelectChange()
  // di bawah). Kalau holding SUDAH punya custodianId yang custodian-nya sudah dihapus dari
  // registry (kasus tepi, belum ada fitur hapus kustodian sesi ini tapi dijaga defensif) --
  // tetap disertakan sbg opsi tersendiri (pola sama persis InvestmentUI._ownerNameFieldHtml()
  // utk ownerId legacy yang tidak ketemu di registry) supaya buka modal tidak diam-diam
  // "melepas" kustodian yang sudah tersimpan.
  _renderCustodianOptions(selectedId) {
    const sel = document.getElementById('investCustodian');
    if (!sel) return;
    const list = (typeof CustodianRegistry !== 'undefined') ? CustodianRegistry.listAll() : [];
    let matched = false;
    let opts = '<option value="">— Tidak ada / belum dikelompokkan —</option>';
    list.forEach((c) => {
      const sel2 = (selectedId && String(selectedId) === String(c.id)) ? ' selected' : '';
      if (sel2) matched = true;
      opts += '<option value="' + escapeHtml(c.id) + '"' + sel2 + '>' + escapeHtml(c.name) + '</option>';
    });
    if (selectedId && !matched) {
      opts += '<option value="' + escapeHtml(selectedId) + '" selected>(kustodian tidak ditemukan)</option>';
    }
    opts += '<option value="__new__">➕ Buat kustodian baru…</option>';
    sel.innerHTML = opts;
    if (!selectedId) sel.value = '';
    InvestmentListUI._syncCustodianActionButtons();
  },

  // _syncCustodianActionButtons() — S542 (follow-up ringan #2 pasca-S541,
  // lihat s541-SESSION-NOTE.md §Non-goals: rename/hapus kustodian dari
  // registry). Tampilkan link "✏️ Ubah Nama Kustodian" / "🗑️ Hapus
  // Kustodian" (#investCustodianActions di modals.js) HANYA kalau dropdown
  // #investCustodian sedang terpilih ke entri kustodian yang NYATA ADA di
  // registry -- bukan opsi kosong ("— Tidak ada —"), bukan "__new__" yang
  // belum ke-resolve, dan bukan id legacy yang custodian-nya sudah pernah
  // dihapus (opsi "(kustodian tidak ditemukan)" di _renderCustodianOptions()
  // di atas -- 0 tombol aksi utk entri yang memang sudah tidak ada).
  // Dipanggil dari _renderCustodianOptions() (tiap kali dropdown di-render
  // ulang: buka modal & sesudah pilih/buat kustodian baru).
  _syncCustodianActionButtons() {
    const sel = document.getElementById('investCustodian');
    const wrap = document.getElementById('investCustodianActions');
    if (!sel || !wrap) return;
    const val = sel.value;
    const list = (typeof CustodianRegistry !== 'undefined') ? CustodianRegistry.listAll() : [];
    const isReal = !!val && val !== '__new__' && list.some((c) => c && String(c.id) === String(val));
    wrap.classList.toggle('u-dnone', !isReal);
  },

  // renameCustodian() — S542. Prompt nama baru (prefill nama lama lewat
  // showPromptModal defaultValue) utk entri kustodian yang SEDANG terpilih
  // di dropdown, delegasi ke CustodianRegistry.rename() (S542, id TIDAK
  // berubah -- 0 holding lain perlu di-update krn semua baca nama lewat
  // lookup id, bukan salinan string). Setelah sukses, render ulang dropdown
  // supaya label baru langsung kelihatan di opsi yang sedang terpilih.
  async renameCustodian() {
    const sel = document.getElementById('investCustodian');
    if (!sel || !sel.value || sel.value === '__new__') return;
    if (typeof CustodianRegistry === 'undefined' || typeof CustodianRegistry.rename !== 'function') {
      if (typeof toast === 'function') toast('⚠️ Fitur kustodian belum siap dimuat');
      return;
    }
    const current = (CustodianRegistry.listAll().find((c) => c && String(c.id) === String(sel.value)) || {}).name || '';
    const name = typeof showPromptModal === 'function'
      ? await showPromptModal({ title: 'Ubah Nama Kustodian', message: 'Nama baru utk platform/institusi kustodian ini', defaultValue: current, placeholder: 'Majoris, Bibit, IPOT, dll' })
      : (typeof prompt === 'function' ? prompt('Nama baru kustodian', current) : null);
    const trimmed = (name || '').trim();
    if (!trimmed) return;
    const ok = CustodianRegistry.rename(sel.value, trimmed);
    if (!ok) { if (typeof toast === 'function') toast('⚠️ Kustodian tidak ditemukan'); return; }
    InvestmentListUI._renderCustodianOptions(sel.value);
    // FIX sD (laporan user: nama kustodian lama "menempel" di tab Dana
    // Titipan setelah di-rename di sini) — rename hanya mengubah
    // D.investmentCustodians & re-render dropdown DI DALAM modal ini;
    // DanaTitipanPortfolioPresenter (tab terpisah, sudah ter-render
    // duluan dgn nama LAMA) tidak pernah diberi tahu ada perubahan.
    // Semua mutasi lain yang mempengaruhi kartu Dana Titipan (commitment,
    // return, expense) SELALU diikuti panggilan render() ini juga (lihat
    // dana-titipan-portfolio-render.js/titipan-expense-ui.js) — custodian
    // rename/delete ketinggalan pola yang sama. Guarded typeof, pola sama
    // persis semua caller lain, 0 perubahan pada CustodianRegistry itu
    // sendiri.
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined') DanaTitipanPortfolioPresenter.render();
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined' && typeof DanaTitipanPortfolioPresenter.renderInto === 'function') DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList');
    if (typeof toast === 'function') toast('✅ Nama kustodian diubah ke "' + trimmed + '"');
  },

  // deleteCustodian() — S542. Hapus entri kustodian yang SEDANG terpilih di
  // dropdown dari registry (CustodianRegistry.remove(), S542) SETELAH
  // konfirmasi eksplisit yang menjelaskan holding terkait TIDAK ikut
  // terhapus (cuma "lepas" dari grup & fallback label "Kustodian" -- pola
  // aman yang sudah ada sejak S540-D, lihat catatan di
  // custodian-registry.js). Setelah sukses, render ulang dropdown
  // (kustodian yang baru dihapus otomatis hilang dari daftar opsi, holding
  // yang tadinya terpilih ke situ balik ke opsi kosong).
  async deleteCustodian() {
    const sel = document.getElementById('investCustodian');
    if (!sel || !sel.value || sel.value === '__new__') return;
    if (typeof CustodianRegistry === 'undefined' || typeof CustodianRegistry.remove !== 'function') {
      if (typeof toast === 'function') toast('⚠️ Fitur kustodian belum siap dimuat');
      return;
    }
    const current = (CustodianRegistry.listAll().find((c) => c && String(c.id) === String(sel.value)) || {}).name || 'kustodian ini';
    const confirmed = typeof askConfirm === 'function'
      ? await askConfirm('Hapus "' + current + '" dari daftar kustodian? Holding investasi yang masih terkait TIDAK ikut terhapus & tetap tersimpan normal -- hanya labelnya berubah jadi "Kustodian" (generik) & tidak lagi terkelompok di grup ini.', { title: 'Hapus Kustodian', okText: 'Ya, Hapus' })
      : (typeof confirm === 'function' ? confirm('Hapus kustodian "' + current + '"?') : true);
    if (!confirmed) return;
    const removedId = sel.value;
    const ok = CustodianRegistry.remove(removedId);
    if (!ok) { if (typeof toast === 'function') toast('⚠️ Kustodian tidak ditemukan'); return; }
    InvestmentListUI._renderCustodianOptions(null);
    // FIX sD — sama seperti renameCustodian() di atas: hapus kustodian
    // TIDAK pernah memberi tahu DanaTitipanPortfolioPresenter, jadi grup
    // "🏦 <nama kustodian>" di tab Dana Titipan tetap tampak (DOM lama)
    // walau CustodianRegistry.remove() sudah sukses & holding-nya sudah
    // fallback ke label generik "Kustodian" secara data (bug laporan
    // user: "Majoris masih render padahal sudah dihapus"). Render ulang
    // di sini supaya tab Dana Titipan langsung konsisten dgn data
    // terbaru begitu modal ditutup, tanpa perlu ganti tab manual dulu.
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined') DanaTitipanPortfolioPresenter.render();
    if (typeof DanaTitipanPortfolioPresenter !== 'undefined' && typeof DanaTitipanPortfolioPresenter.renderInto === 'function') DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList');
    if (typeof toast === 'function') toast('🗑️ Kustodian "' + current + '" dihapus');
  },

  // onCustodianSelectChange(val) — S540-C. Dipanggil dari onchange dropdown
  // #investCustodian. val==="__new__" -> prompt nama kustodian baru (pola sama persis
  // DanaTitipanCommitmentUI.addNewOwner(), S523-B), CustodianRegistry.findOrCreate()
  // (S540-A, dedup by nama), lalu render ulang dropdown dgn entri baru itu terpilih.
  // Batal/nama kosong -> dropdown dikembalikan ke opsi kosong (tidak nyangkut di
  // "__new__"). Murni UI state -- 0 tulis ke holding di sini, penulisan sesungguhnya
  // terjadi saat InvestmentListUI.save() (custodianId dibaca dari value select ini).
  async onCustodianSelectChange(val) {
    if (val !== '__new__') { InvestmentListUI._syncCustodianActionButtons(); return; }
    if (typeof CustodianRegistry === 'undefined' || typeof CustodianRegistry.findOrCreate !== 'function') {
      if (typeof toast === 'function') toast('⚠️ Fitur kustodian belum siap dimuat');
      InvestmentListUI._renderCustodianOptions(null);
      return;
    }
    const name = typeof showPromptModal === 'function'
      ? await showPromptModal({ title: 'Tambah Kustodian Baru', message: 'Nama platform/institusi kustodian', placeholder: 'Majoris, Bibit, IPOT, dll' })
      : (typeof prompt === 'function' ? prompt('Nama platform/institusi kustodian') : null);
    const trimmed = (name || '').trim();
    if (!trimmed) { InvestmentListUI._renderCustodianOptions(null); return; }
    const id = CustodianRegistry.findOrCreate(trimmed);
    InvestmentListUI._renderCustodianOptions(id);
    if (typeof toast === 'function') toast('✅ Kustodian "' + trimmed + '" ditambahkan');
  },

  // openOwnersModalForEdit() — wrapper tipis yang membaca InvestmentListUI.editId lalu
  // delegasi PENUH ke InvestmentUI.openOwnersModal(id) (SUDAH ADA sejak S464, 0 logic baru
  // ditulis di sini) — dibutuhkan krn tombol di dalam modal ini dipasang statis lewat
  // modals.js (bukan di-render ulang tiap buka), jadi tidak bisa langsung
  // data-args='["<id-dinamis>"]' seperti caller yang tahu id-nya dari closure render.
  openOwnersModalForEdit() {
    if (!InvestmentListUI.editId) { toast('⚠️ Simpan holding ini dulu sebelum atur porsi kepemilikan'); return; }
    if (typeof InvestmentUI === 'undefined') { toast('⚠️ Fitur porsi kepemilikan investasi belum siap dimuat'); return; }
    InvestmentUI.openOwnersModal(InvestmentListUI.editId);
  },

  // save() — baca form investmentModal, wire ke Investment.addHolding()/updateHolding()
  // (SUDAH ADA, 0 validasi/rumus baru ditulis di sini — addHolding() sendiri yang melempar
  // Error kalau nama kosong). unit/avgPrice ditulis manual (lihat catatan scope di kepala
  // file) langsung ke object holding setelah updateHolding()/addHolding() (keduanya TIDAK
  // menerima patch unit/avgPrice lewat argumen resmi — field itu didesain diturunkan dari
  // recomputeHolding(), belum ada di Fase 1 ini), lalu save() dipanggil eksplisit supaya
  // perubahan manual ini tetap tersimpan bareng.
  save() {
    if (typeof Investment === 'undefined') { toast('⚠️ Fitur investasi belum siap dimuat'); return; }
    const nameEl = document.getElementById('investName');
    const name = nameEl ? nameEl.value.trim() : '';
    const jenisEl = document.getElementById('investJenis');
    const type = jenisEl ? jenisEl.value : 'Lainnya';
    const unitEl = document.getElementById('investUnit');
    const unit = (unitEl && unitEl.value !== '') ? parseDecStr(unitEl.value) : 0;
    const avgEl = document.getElementById('investAvgPrice');
    const avgPrice = (avgEl && avgEl.value !== '') ? (typeof parseMoneyID === 'function' ? parseMoneyID(avgEl.value) : parseDecStr(avgEl.value)) : 0;
    const curEl = document.getElementById('investCurrentPrice');
    const currentPrice = (curEl && curEl.value !== '') ? (typeof parseMoneyID === 'function' ? parseMoneyID(curEl.value) : parseDecStr(curEl.value)) : 0;
    const notesEl = document.getElementById('investNotes');
    const notes = notesEl ? notesEl.value : '';
    const dateEl = document.getElementById('investPurchaseDate');
    const purchaseDate = dateEl ? (dateEl.value || null) : null;
    // custodianId (S540-C) -- dibaca dari dropdown #investCustodian. "" (opsi kosong)
    // atau "__new__" yang kebetulan belum ke-resolve (mis. user submit form tanpa
    // menunggu prompt "Buat kustodian baru" selesai) DIPERLAKUKAN sbg "tidak ada
    // kustodian" (updateHolding() sendiri sudah menormalkan falsy -> null, lihat
    // investasi.js) -- 0 kemungkinan literal string "__new__" tersimpan sbg id.
    const custodianEl = document.getElementById('investCustodian');
    const custodianId = (custodianEl && custodianEl.value !== '__new__') ? custodianEl.value : '';
    // assetId (S552, diaktifkan) -- dibaca dari dropdown #investAssetId, "" (opsi
    // "— Tidak terhubung —") dinormalisasi jadi null lewat updateHolding() sendiri
    // (patch.assetId !== undefined -> h.assetId = patch.assetId || null, investasi.js),
    // pola SAMA PERSIS custodianId di atas.
    const assetIdEl = document.getElementById('investAssetId');
    const assetId = assetIdEl ? assetIdEl.value : '';
    // accountId (S601-3) -- dibaca dari dropdown #investAccId, pola SAMA PERSIS
    // assetId/custodianId di atas (falsy dinormalisasi jadi null lewat
    // updateHolding()/patch di bawah).
    const accIdEl = document.getElementById('investAccId');
    const accountId = accIdEl ? accIdEl.value : '';
    // Langkah 5 (U-10): akun yang memuat dana proyek klien tidak boleh ditautkan ke holding; tautan lama yang tidak diubah tetap boleh disimpan.
    if (accountId && typeof akunPunyaAliranKlienSafe === 'function') {
      const _cur = InvestmentListUI.editId ? Investment.getHolding(InvestmentListUI.editId) : null;
      if (!(_cur && _cur.accountId && String(_cur.accountId) === String(accountId)) && akunPunyaAliranKlienSafe(accountId)) {
        toast('⚠️ Akun ini memuat dana proyek klien (DP/termin/belanja). Pilih akun lain supaya dana klien tidak tercampur dengan investasi.');
        return;
      }
    }
    // Harga otomatis: validasi konfigurasi SEBELUM menyimpan apa pun (config undefined = kotak tak ada).
    const autoForm = (typeof InvestmentPriceUI !== 'undefined') ? InvestmentPriceUI.readForm() : { ok: true, config: undefined };
    if (!autoForm.ok) { toast('⚠️ ' + autoForm.error); return; }
    // Audit #58: mode edit menulis unit/avgPrice manual -> wajib angka finite > 0 (batas atas 999 miliar).
    if (InvestmentListUI.editId) {
      if (!Number.isFinite(unit) || unit <= 0 || unit > 999000000000) { toast('⚠️ Jumlah unit harus lebih dari 0'); return; }
      if (!Number.isFinite(avgPrice) || avgPrice <= 0 || avgPrice > 999000000000) { toast('⚠️ Harga rata-rata harus lebih dari 0'); return; }
      // S3139 (K2): harga kini kosong / 0 / tak terbaca (parseMoneyID -> null) DITOLAK — dulu tersimpan Rp 0 (ROI -100%).
      if (curEl && (!Number.isFinite(currentPrice) || currentPrice <= 0 || currentPrice > 999000000000)) { toast('⚠️ Harga saat ini harus lebih dari 0'); return; }
      // S3139 (K6): pagar kewajaran harga MANUAL Reksa Dana (hanya UI) — konfirmasi, bukan blokir.
      // Pasar Uang turun > 1% atau jenis lain berubah > ±25% dalam satu update. Konfirmasi yang sudah disetujui tidak ditanya ulang.
      const _confirmed = InvestmentListUI._priceConfirmed === true;
      InvestmentListUI._priceConfirmed = false;
      if (!_confirmed && curEl && type === 'Reksa Dana' && typeof askConfirm === 'function') {
        const _prevH = Investment.getHolding(InvestmentListUI.editId);
        const warn = _prevH && !_prevH.autoPrice ? InvestmentListUI._priceSanityMessage(_prevH, currentPrice) : null;
        if (warn) {
          askConfirm(warn, { icon: '⚠️', title: 'Harga tampak tidak wajar', okText: 'Ya, simpan', cancelText: 'Periksa lagi' }).then((ok) => {
            if (ok) { InvestmentListUI._priceConfirmed = true; InvestmentListUI.save(); }
          });
          return;
        }
      }
    }
    let h;
    try {
      if (InvestmentListUI.editId) {
        h = Investment.updateHolding(InvestmentListUI.editId, { name, type, currentPrice, notes, purchaseDate, custodianId, assetId, accountId });
      } else {
        h = Investment.addHolding({ name, type, unit, avgPrice, currentPrice: currentPrice || avgPrice, notes, purchaseDate });
      }
    } catch (e) {
      toast('⚠️ ' + ((e && e.message) ? e.message : 'Gagal menyimpan holding'));
      return;
    }
    if (InvestmentListUI.editId && h) {
      h.unit = unit;
      h.avgPrice = avgPrice;
      if (typeof Investment._syncTitipanDebt === 'function') Investment._syncTitipanDebt(h);
      if (typeof save === 'function') save();
    } else if (h) {
      // addHolding() (investasi.js) belum menerima custodianId/assetId lewat argumen
      // resmi (holding baru selalu mulai custodianId:null & assetId:null, sesuai
      // default S540-B/S552) -- kustodian & tautan Buku Aset yang dipilih di form
      // Tambah Holding ditulis lewat updateHolding() TERPISAH langsung setelah
      // addHolding() sukses, supaya jalur normalisasi falsy->null (investasi.js) tetap
      // 1 sumber kebenaran, bukan assignment manual field mentah spt unit/avgPrice di
      // atas (yang memang belum ada jalur updateHolding()-nya).
      const patch = {};
      if (custodianId) patch.custodianId = custodianId;
      if (assetId) patch.assetId = assetId;
      if (accountId) patch.accountId = accountId;
      if (Object.keys(patch).length) Investment.updateHolding(h.id, patch);
    }
    try {
      const ex = InvestmentListUI._readExtraFields();
      if (h && ex) Investment.updateHolding(h.id, ex);
    } catch (err) { /* abaikan */ }
    closeModal('investmentModal');
    InvestmentListUI.render();
    if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    if (typeof hitungZakatMaal === 'function') hitungZakatMaal();
    if (typeof AIBus !== 'undefined') AIBus.emit('investment.updated', { holdingId: h && h.id });
    toast('✅ Holding tersimpan');
    // Harga otomatis: tulis konfigurasi lalu ambil harga langsung (async, tidak memblokir; gagal = harga manual tetap).
    if (h && typeof InvestmentPriceUI !== 'undefined') {
      InvestmentPriceUI.applyAfterSave(h.id, autoForm.config).catch(() => {});
    }
  },

  // deleteFromModal() — hapus holding yang SEDANG dibuka di investmentModal (baca
  // InvestmentListUI.editId, bukan argumen — tombolnya statis di modals.js, pola sama
  // openOwnersModalForEdit() di atas). 100% reuse Investment.deleteHolding() (SUDAH ADA,
  // sudah membersihkan D.investmentTx & entry Buku Utang tertaut, 0 logic baru).
  async deleteFromModal() {
    const targetId = InvestmentListUI.editId;
    if (!targetId || typeof Investment === 'undefined') return;
    if (!await askConfirm('Hapus holding investasi ini? Riwayat transaksi & entry Buku Utang titipan yang tertaut ikut terhapus.', { okText: 'Ya, Hapus' })) return;
    Investment.deleteHolding(targetId);
    InvestmentListUI.editId = null;
    closeModal('investmentModal');
    InvestmentListUI.render();
    if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    if (typeof hitungZakatMaal === 'function') hitungZakatMaal();
    if (typeof renderDebtList === 'function') renderDebtList();
    if (typeof AIBus !== 'undefined') AIBus.emit('investment.updated', { deletedId: targetId });
    toast('🗑️ Holding dihapus');
  },

  // unmigrateGhost(assetId) — pasangan banner "holding hantu" di _renderList() di atas:
  // konfirmasi dulu (data user, keputusan bukan otomatis), lalu panggil
  // unmigrateAssetFromInvestment() (aset-misc.js, SUDAH ADA, 0 logic baru di sini) yang
  // menghapus holding tujuan & membersihkan `_migratedToInvestmentId` di asetnya. Refresh
  // KEDUA sisi (Investasi & Buku Aset) + agregat turunan supaya konsisten sesegera
  // mungkin, pola sama deleteFromModal()/saveFromModal() di atas.
  async unmigrateGhost(assetId) {
    if (typeof unmigrateAssetFromInvestment !== 'function') return;
    if (!await askConfirm('Pulihkan aset ini ke Buku Aset? Holding investasinya akan dihapus (riwayat transaksi holding & entry Buku Utang titipan yang tertaut ikut terhapus), datanya kembali normal sbg entry Buku Aset biasa.', { okText: 'Ya, Pulihkan' })) return;
    const ok = unmigrateAssetFromInvestment(assetId);
    if (!ok) { toast('⚠️ Gagal memulihkan — aset tidak ditemukan'); return; }
    InvestmentListUI.render();
    if (typeof Aset !== 'undefined' && typeof Aset.renderList === 'function') Aset.renderList();
    if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    if (typeof hitungZakatMaal === 'function') hitungZakatMaal();
    toast('✅ Aset dipulihkan ke Buku Aset');
  },
};

if (typeof window !== 'undefined') {
  window.InvestmentListUI = InvestmentListUI;
}
