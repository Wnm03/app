// investasi-price-view.js — InvestmentPriceUI: lapisan UI harga investasi otomatis.
// Logika murni ada di investasi-price-feed.js (InvestmentPriceFeed). File ini hanya:
//   1) bar "🔄 Perbarui Harga" di atas daftar holding (#investPriceBar, dibuat dinamis),
//   2) kotak "Harga otomatis" di modal Edit/Tambah Holding (#investAutoPriceBox, dibuat dinamis
//      supaya MODAL_HTML tidak berubah),
//   3) jembatan ke InvestmentListUI.save() (readForm/validate/apply).
// Semua handler lewat data-action/data-onchange (CSP script-src-attr 'none').

function _ipuEsc(s) { return typeof escapeHtml === 'function' ? escapeHtml(String(s == null ? '' : s)) : String(s == null ? '' : s); }
function _ipuAgo(iso) {
  const t = iso ? Date.parse(iso) : NaN;
  if (!(t > 0)) return 'belum pernah';
  const m = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (m < 1) return 'baru saja';
  if (m < 60) return m + ' menit lalu';
  const h = Math.round(m / 60);
  if (h < 48) return h + ' jam lalu';
  return Math.round(h / 24) + ' hari lalu';
}

function _ipuRp(n) {
  if (!(n > 0)) return '—';
  const t = typeof fmt === 'function' ? String(fmt(n)) : Math.round(n).toLocaleString('id-ID');
  return /^\s*Rp/i.test(t) ? t : 'Rp ' + t; // fmt() di app sudah memberi awalan "Rp"

}
function _ipuSameCfg(a, b) {
  return !!a && !!b && a.provider === b.provider && a.factor === b.factor
    && (a.symbol || '') === (b.symbol || '') && (a.purity || 1) === (b.purity || 1);
}

const InvestmentPriceUI = {
  // ---------- bar di atas daftar ----------
  renderBar() {
    if (typeof document === 'undefined' || typeof InvestmentPriceFeed === 'undefined') return;
    const list = document.getElementById('investmentHoldingList');
    if (!list || !list.parentNode) return;
    let bar = document.getElementById('investPriceBar');
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'investPriceBar';
      bar.className = 'u-fs11 u-t2';
      bar.style.cssText = 'display:flex;align-items:center;gap:10px;justify-content:space-between;margin:0 0 10px;flex-wrap:wrap';
      list.parentNode.insertBefore(bar, list);
    }
    const on = InvestmentPriceFeed.listEnabled();
    if (!on.length) {
      bar.innerHTML = '<span>💡 Harga Kripto &amp; Emas bisa diperbarui otomatis — buka holding lalu atur “Harga otomatis”.</span>';
      return;
    }
    const times = on.map((h) => Date.parse(h.priceUpdatedAt || '')).filter((t) => t > 0);
    const oldest = times.length ? new Date(Math.min.apply(null, times)).toISOString() : null;
    const never = on.length - times.length;
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const errs = on.filter((h) => h.priceError).length;
    bar.innerHTML = '<span>🔄 ' + on.length + ' holding harga otomatis · terlama diperbarui ' + _ipuEsc(_ipuAgo(oldest)) + (never && times.length ? ' · ' + never + ' belum pernah' : '') + (offline ? ' · 📴 offline' : '')
      + (errs ? ' · <span style="color:var(--accent4)">⚠️ ' + errs + ' gagal</span>' : '') + '</span>'
      + '<button type="button" class="btn btn-ghost btn-sm" id="investPriceRefreshBtn" data-action="InvestmentPriceUI.refreshAll">🔄 Perbarui Harga</button>';
  },

  async refreshAll() {
    if (typeof InvestmentPriceFeed === 'undefined') return;
    const btn = document.getElementById('investPriceRefreshBtn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Memperbarui…'; }
    const r = await InvestmentPriceFeed.refresh({ force: true });
    InvestmentPriceUI._afterRefresh();
    InvestmentPriceUI._toastResult(r);
  },

  // dipanggil dari InvestmentListUI.render(): tampilkan bar & auto-refresh bila basi (tanpa memblokir render)
  onListRender() {
    try {
      InvestmentPriceUI.renderBar();
      if (typeof InvestmentPriceFeed === 'undefined') return;
      InvestmentPriceFeed.autoRefreshIfStale().then((r) => {
        if (r && (r.updated.length || r.failed.length)) InvestmentPriceUI._afterRefresh();
      });
    } catch (e) { /* UI tambahan tidak boleh menjatuhkan render tab */ }
  },

  _afterRefresh() {
    if (typeof InvestmentListUI !== 'undefined') {
      InvestmentListUI._renderSummary();
      InvestmentListUI._renderList();
    }
    InvestmentPriceUI.renderBar();
    if (typeof renderKekayaanBersih === 'function') renderKekayaanBersih();
    if (typeof hitungZakatMaal === 'function') hitungZakatMaal();
  },

  _toastResult(r) {
    if (typeof toast !== 'function' || !r) return;
    if (r.updated.length && !r.failed.length) toast('✅ ' + r.updated.length + ' harga diperbarui');
    else if (r.updated.length) toast('⚠️ ' + r.updated.length + ' diperbarui, ' + r.failed.length + ' gagal: ' + r.failed[0].reason);
    else if (r.failed.length) toast('⚠️ Gagal memperbarui: ' + r.failed[0].reason);
    else toast('ℹ️ Tidak ada holding harga otomatis');
  },

  // ---------- kotak di modal ----------
  mountInModal(h) {
    if (typeof document === 'undefined' || typeof InvestmentPriceFeed === 'undefined') return;
    const cur = document.getElementById('investCurrentPrice');
    const anchorFg = cur && cur.closest ? cur.closest('.fg') : null;
    if (!anchorFg || !anchorFg.parentNode) return;
    let box = document.getElementById('investAutoPriceBox');
    if (!box) {
      box = document.createElement('div');
      box.id = 'investAutoPriceBox';
      box.className = 'fg';
      // sisip setelah catatan kecil (elemen sesudah .fg Harga Saat Ini) bila ada
      const hint = anchorFg.nextElementSibling;
      const ref = (hint && !hint.classList.contains('fg') && !hint.classList.contains('grid2')) ? hint.nextSibling : anchorFg.nextSibling;
      anchorFg.parentNode.insertBefore(box, ref);
    }
    const c = (h && h.autoPrice) || null;
    const opts = ['<option value="">Manual (isi sendiri)</option>'].concat(
      Object.keys(InvestmentPriceFeed.PROVIDERS).map((k) => '<option value="' + k + '"' + (c && c.provider === k ? ' selected' : '') + '>' + _ipuEsc(InvestmentPriceFeed.PROVIDERS[k].label) + '</option>'));
    box.innerHTML =
      '<label class="fl">Harga otomatis</label>'
      + '<select class="fs" id="investAutoProvider" data-onchange="InvestmentPriceUI.onProviderChange" data-onchange-args=\'["$value"]\'>' + opts.join('') + '</select>'
      + '<div id="investAutoFields" class="u-dnone" style="margin-top:8px">'
      + '<div class="fg" id="investAutoSymbolFg"><label class="fl">ID koin (CoinGecko / ticker)</label><input type="text" class="fi" id="investAutoSymbol" placeholder="bitcoin atau BTC" value="' + _ipuEsc(c && c.symbol || '') + '"></div>'
      + '<div class="grid2"><div class="fg"><label class="fl" id="investAutoFactorLbl">Jumlah aset per unit</label><input type="text" inputmode="decimal" class="fi" id="investAutoFactor" placeholder="0" value="' + _ipuEsc(c ? c.factor : '') + '"></div>'
      + '<div class="fg" id="investAutoPurityFg"><label class="fl">Kadar emas (0–1)</label><input type="text" inputmode="decimal" class="fi" id="investAutoPurity" placeholder="0.75 = 750" value="' + _ipuEsc(c && c.purity != null ? c.purity : '') + '"></div></div>'
      + '<div id="investAutoHelp" class="u-fs11 u-t2" style="line-height:1.5"></div>'
      + '<button type="button" class="btn btn-ghost btn-sm" id="investAutoPreviewBtn" style="margin-top:8px" data-action="InvestmentPriceUI.previewFromForm">🔍 Cek nilai sebelum simpan</button>'
      + '<div id="investAutoPreview" class="u-fs12" style="margin-top:6px;line-height:1.5" aria-live="polite"></div>'
      + '</div>'
      + '<div id="investAutoStatus" class="u-fs11 u-t2" style="margin-top:4px;line-height:1.5">' + InvestmentPriceUI._statusText(h) + '</div>';
    InvestmentPriceUI.onProviderChange(c ? c.provider : '');
  },

  _statusText(h) {
    if (!h || !h.autoPrice) return '';
    if (h.priceError) return '⚠️ ' + _ipuEsc(h.priceError) + ' (harga lama dipertahankan)';
    if (h.priceUpdatedAt) return '✅ Diperbarui ' + _ipuEsc(_ipuAgo(h.priceUpdatedAt)) + ' · ' + _ipuEsc(h.priceSourceLabel || '');
    return '';
  },

  onProviderChange(value) {
    const fields = document.getElementById('investAutoFields');
    if (!fields) return;
    const P = (typeof InvestmentPriceFeed !== 'undefined') ? InvestmentPriceFeed.PROVIDERS[value] : null;
    fields.classList.toggle('u-dnone', !P);
    const sym = document.getElementById('investAutoSymbolFg');
    if (sym) sym.classList.toggle('u-dnone', !(P && P.needsSymbol));
    const pur = document.getElementById('investAutoPurityFg');
    if (pur) pur.classList.toggle('u-dnone', value !== 'gold');
    const lbl = document.getElementById('investAutoFactorLbl');
    if (lbl) lbl.textContent = value === 'gold' ? 'Berat emas per unit (gram)' : 'Jumlah koin per unit';
    const pv = document.getElementById('investAutoPreview');
    if (pv) pv.innerHTML = '';
    const help = document.getElementById('investAutoHelp');
    if (help) {
      help.textContent = value === 'gold'
        ? 'Memakai harga spot emas dunia × kurs USD/IDR, BUKAN harga toko/Antam. Nilai = harga per gram × berat × kadar. Selisih dengan harga jual perhiasan bisa besar.'
        : (value === 'crypto' ? 'Harga IDR dari CoinGecko. Nilai = harga per koin × jumlah koin. Jika Unit = 1 dan harga di atas adalah nilai total, isi jumlah koin yang kamu pegang.' : '');
    }
  },

  // baca isi form -> {ok, config|null, error?}. provider kosong = manual (config null)
  readForm() {
    const sel = document.getElementById('investAutoProvider');
    if (!sel || typeof InvestmentPriceFeed === 'undefined') return { ok: true, config: undefined }; // box tak ada: jangan ubah apa pun
    if (!sel.value) return { ok: true, config: null };
    const val = (id) => { const el = document.getElementById(id); return el ? el.value : ''; };
    const num = (s) => (typeof parseDecStr === 'function' ? parseDecStr(s) : Number(String(s).replace(',', '.')));
    const r = InvestmentPriceFeed.buildConfig({
      provider: sel.value, symbol: val('investAutoSymbol'),
      factor: val('investAutoFactor') === '' ? NaN : num(val('investAutoFactor')),
      purity: val('investAutoPurity') === '' ? '' : num(val('investAutoPurity')),
    });
    return r.ok ? { ok: true, config: r.config } : { ok: false, error: r.error };
  },

  // S3117 — teks pratinjau sebelum → sesudah. Warna: hijau normal, oranye 'warn', merah 'danger'.
  _previewHtml(r, name) {
    if (!r || !r.ok) return '<span style="color:var(--accent4)">⚠️ Pratinjau gagal: ' + _ipuEsc((r && r.reason) || 'tidak diketahui') + '</span>';
    const color = r.level === 'danger' ? 'var(--accent4)' : (r.level === 'warn' ? 'var(--accent3, var(--accent4))' : 'var(--accent)');
    const ratioTxt = r.ratio > 0 ? ' (' + (Math.round(r.ratio * 100) / 100) + '×)' : '';
    let msg = (name ? '<b>' + _ipuEsc(name) + '</b>: ' : '') + 'harga per unit sekarang ' + _ipuEsc(_ipuRp(r.from)) + ' → ' + '<b>' + _ipuEsc(_ipuRp(r.to)) + '</b>' + ratioTxt;
    if (r.from == null) msg = (name ? '<b>' + _ipuEsc(name) + '</b>: ' : '') + 'harga per unit akan menjadi <b>' + _ipuEsc(_ipuRp(r.to)) + '</b>';
    if (r.level === 'danger') msg += '<br>⚠️ Perubahan sangat besar — hampir pasti salah isi jumlah koin/gram atau kadar. Periksa lagi.';
    else if (r.level === 'warn') msg += '<br>⚠️ Perubahan cukup besar — pastikan jumlah koin/gram dan kadar sudah benar.';
    return '<span style="color:' + color + '">' + msg + '</span>';
  },

  // tombol "Cek nilai": baca form, ambil harga pasar, tampilkan sebelum → sesudah. TIDAK menyimpan apa pun.
  async previewFromForm() {
    const out = document.getElementById('investAutoPreview');
    const btn = document.getElementById('investAutoPreviewBtn');
    if (!out || typeof InvestmentPriceFeed === 'undefined') return;
    const f = InvestmentPriceUI.readForm();
    if (!f.ok) { out.innerHTML = '<span style="color:var(--accent4)">⚠️ ' + _ipuEsc(f.error) + '</span>'; return; }
    if (!f.config) { out.innerHTML = ''; return; }
    const h = (typeof InvestmentListUI !== 'undefined' && InvestmentListUI.editId && typeof Investment !== 'undefined') ? Investment.getHolding(InvestmentListUI.editId) : null;
    if (btn) { btn.disabled = true; btn.textContent = '⏳ Mengambil harga…'; }
    out.textContent = '';
    try {
      const r = await InvestmentPriceFeed.preview(f.config, h ? h.currentPrice : NaN);
      out.innerHTML = InvestmentPriceUI._previewHtml(r, '');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = '🔍 Cek nilai sebelum simpan'; }
    }
  },

  // dipanggil setelah holding tersimpan: tulis config, lalu ambil harga langsung bila diaktifkan
  async applyAfterSave(holdingId, config) {
    if (config === undefined || typeof InvestmentPriceFeed === 'undefined') return;
    const h = Investment.getHolding(holdingId);
    if (!h) return;
    const had = !!h.autoPrice;
    if (!config && !had) return;
    // S3117: aktivasi pertama / konfigurasi berubah -> pratinjau dulu; bila nilai melonjak, minta konfirmasi.
    // Pratinjau gagal (offline dsb) tidak memblokir: refresh() tetap aman karena gagal = harga lama dipertahankan.
    if (config && (!had || !h.priceUpdatedAt || !_ipuSameCfg(config, h.autoPrice))) {
      const pv = await InvestmentPriceFeed.preview(config, h.currentPrice);
      if (pv.ok && pv.level !== 'ok' && typeof askConfirm === 'function') {
        const okGo = await askConfirm(
          h.name + ': harga per unit ' + _ipuRp(pv.from) + ' → ' + _ipuRp(pv.to) + (pv.ratio > 0 ? ' (' + (Math.round(pv.ratio * 100) / 100) + '×)' : '')
          + '. Perubahan sebesar ini biasanya karena jumlah koin/gram atau kadar salah. Terapkan harga otomatis?',
          { icon: '⚠️', title: 'Nilai berubah besar', okText: 'Ya, terapkan', cancelText: 'Batal (tetap seperti semula)', danger: false });
        if (!okGo) { if (typeof toast === 'function') toast('ℹ️ Harga otomatis tidak diterapkan; harga lama dipertahankan'); return; }
      }
    }
    InvestmentPriceFeed.configure(holdingId, config);
    if (!config) return;
    const r = await InvestmentPriceFeed.refresh({ ids: [holdingId], force: true });
    InvestmentPriceUI._afterRefresh();
    InvestmentPriceUI._toastResult(r);
  },
};

if (typeof window !== 'undefined') {
  window.InvestmentPriceUI = InvestmentPriceUI;
}
