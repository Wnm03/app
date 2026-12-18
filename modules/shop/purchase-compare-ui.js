// purchase-compare-ui.js — Shop Banding Kulak: perbandingan harga beli NYATA per supplier (read-only).
// S3094: fitur penawaran, ringkasan, detail supplier, riwayat harga, ralat dan buat-PO dihapus dari tampilan.
// Modul ini hanya membaca D; tidak menulis stok, kas, harga beli, transaksi, atau laba.
const ShopPurchaseCompare = {
  _e(value) { return typeof escapeHtml === 'function' ? escapeHtml(String(value == null ? '' : value)) : String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  _money(value) { const rounded = typeof PurchaseCompareEngine !== 'undefined' ? PurchaseCompareEngine.roundRupiah(value) : Math.round(Number(value) || 0); return 'Rp ' + rounded.toLocaleString('id-ID'); },
  _el(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; },
  _value(id, fallback) { const el = this._el(id); return el ? el.value : fallback; },
  _today() { return typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10); },
  _data() {
    if (typeof D === 'undefined' || !D) return null;
    if (!Array.isArray(D.purchaseOrders) || !Array.isArray(D.products) || !Array.isArray(D.produsen)) return null;
    return D;
  },
  _options(rows, selected, emptyLabel) {
    return `<option value="">${this._e(emptyLabel)}</option>` + rows.map(r => `<option value="${this._e(r.id)}"${String(r.id) === String(selected || '') ? ' selected' : ''}>${this._e(r.name)}</option>`).join('');
  },
  _supplierName(d, id) { return (d.produsen.find(s => String(s.id) === String(id)) || {}).name || 'Supplier dihapus'; },
  _real(d, product) { return PurchaseCompareEngine.realPurchases(Array.isArray(d.transactions) ? d.transactions : [], d.purchaseOrders, product); },
  // Kartu peringkat seragam; semua argumen HTML sudah di-escape pemanggil.
  _row(o) {
    return `<div class="pc-row${o.best ? ' pc-row-best' : ''}"><div class="pc-row-top"><span class="pc-rank">${o.best ? '⭐' : this._e(o.rank)}</span><div class="pc-row-name"><b>${this._e(o.name)}</b>${o.sub ? `<small>${o.sub}</small>` : ''}</div><div class="pc-row-price"><b>${o.price}</b>${o.unit ? `<small>${o.unit}</small>` : ''}</div></div>${o.meta ? `<div class="pc-row-meta">${o.meta}</div>` : ''}${o.warn ? `<div class="pc-warn">⚠️ ${o.warn}</div>` : ''}${o.detail ? `<details class="pc-fold"><summary><span>Rincian</span></summary>${o.detail}</details>` : ''}</div>`;
  },
  _fold(title, body) {
    return `<details class="pc-fold"><summary><span>${title}</span></summary>${body}</details>`;
  },
  // S3095/S3102: satu daftar harga kulak per supplier untuk SATU barang. Angka dari PurchaseCompareEngine.priceTable
  // (SSOT yang sama dengan Papan Harga). Sumber: pembelian nyata terakhir > harga master supplier > harga beli produk
  // (supplier utama). Supplier tanpa harga tidak dibuang: ditampilkan di lipatan "belum ada harga".
  _sourceLabel(x) {
    if (x.source === 'real') return `Pembelian terakhir ${this._e(x.r.lastDate)} · ${this._e(x.r.purchaseCount)}x beli${x.r.lastSource === 'po' ? ' · dari PO' : ''}`;
    if (x.source === 'master') return 'Harga master supplier (belum pernah dibeli)';
    return 'Harga beli produk (supplier utama, belum pernah dibeli)';
  },
  _table(d, product) { return PurchaseCompareEngine.priceTable(product, d.produsen, Array.isArray(d.transactions) ? d.transactions : [], d.purchaseOrders, { today: this._today() }); },
  _noPriceFold(d, ids) {
    if (!ids.length) return '';
    return this._fold(`${ids.length} supplier belum ada harga`, `<ul>${ids.map(id => `<li>${this._e(this._supplierName(d, id))}</li>`).join('')}</ul><p class="u-fs12 u-t2">Isi lewat "Atur Harga" di tab Produsen atau catat pembelian stok bersupplier.</p>`);
  },
  _realCompareHtml(d, product, need) {
    const t = this._table(d, product);
    const unit = this._e(product.satuan || 'unit');
    const list = t.rows;
    const rows = list.map(x => {
      const r = x.r;
      const notes = [];
      if (x.source === 'real' && x.master != null && Math.round(x.master) !== Math.round(x.price)) notes.push(`Harga master ${this._money(x.master)} berbeda dari pembelian terakhir`);
      if (r && r.warnings.length) r.warnings.forEach(w => notes.push(this._e(w)));
      return this._row({
        best: x.best, rank: x.rank, name: this._supplierName(d, x.supplierId), sub: this._sourceLabel(x),
        price: this._money(x.price), unit: '/' + unit,
        meta: `Untuk ${this._e(need)} ${unit}: <b>${this._money(x.price * need)}</b>${!x.best ? ` · <span class="pc-diff">+${this._money(x.diff * need)}</span> (${this._money(x.diff)}/${unit}) dari termurah` : ' · termurah'}${r && r.changePct != null ? ` · ${r.changePct > 0 ? '▲ +' : (r.changePct < 0 ? '▼ ' : '')}${this._e(r.changePct)}% dari pembelian sebelumnya` : ''}`,
        warn: notes.join(' · '),
        detail: r ? `<div class="u-fs12 u-t2">Rata-rata ${this._money(r.weightedAvg)} · terendah ${this._money(r.minUnitCost)} · tertinggi ${this._money(r.maxUnitCost)}${x.master != null ? ` · harga master ${this._money(x.master)}` : ''}</div>` : '',
      });
    }).join('');
    const skipped = t.skipped;
    return `<div class="pc-block"><div class="pc-block-title">Harga kulak per supplier</div>
      <p class="u-fs11 u-t2">Diurutkan dari termurah per ${unit}. Memakai harga pembelian terakhir; bila belum pernah dibeli, memakai harga master supplier. Belum termasuk ongkir kecuali tercatat di total pembelian.</p>
      ${list.length ? `<div class="pc-win"><b>Termurah:</b> ${this._e(this._supplierName(d, list[0].supplierId))} ${this._money(list[0].price)}/${unit}</div>${list.length < 2 ? '<p class="u-fs12 u-t2">Baru 1 supplier yang punya harga untuk barang ini, belum ada pembanding.</p>' : ''}${rows}` : '<p class="u-t2">Belum ada harga supplier untuk barang ini. Isi lewat "Atur Harga" di tab Produsen atau catat pembelian stok bersupplier.</p>'}
      ${this._noPriceFold(d, t.noPrice)}
      ${skipped.length ? this._fold(`${skipped.length} catatan pembelian tidak dipakai`, `<ul>${skipped.map(x => `<li>${this._e(x.date || '')} ${this._e(x.supplierId ? this._supplierName(d, x.supplierId) : '')}: ${this._e(x.reason)}</li>`).join('')}</ul>`) : ''}</div>`;
  },
  // ===== S3102: Papan Harga Kulak — SEMUA supplier x SEMUA barang, dengan pencarian & dua cara lihat =====
  _board: { q: '', mode: 'barang', limit: 20 },
  _norm(v) { return String(v == null ? '' : v).normalize('NFKC').toLocaleLowerCase('id').trim(); },
  _miniRow(name, sub, price, unit, best, diffText) {
    return `<div class="pc-mini${best ? ' pc-mini-best' : ''}"><div class="pc-mini-name"><b>${this._e(name)}</b>${sub ? `<small>${sub}</small>` : ''}</div><div class="pc-mini-price"><b>${this._money(price)}</b><small>/${unit}${best ? ' · ⭐ termurah' : (diffText ? ' · ' + diffText : '')}</small></div></div>`;
  },
  _boardMore(shown, total) {
    return total > shown ? `<button class="btn btn-ghost btn-full btn-sm u-mt8" data-action="ShopPurchaseCompare.showMoreBoard">Tampilkan ${Math.min(20, total - shown)} lagi (${shown} dari ${total})</button>` : '';
  },
  boardHtml(d) {
    const q = this._norm(this._board.q), mode = this._board.mode, limit = this._board.limit;
    const products = d.products.filter(p => p && p.id !== undefined);
    const sups = d.produsen.filter(s => s && s.id !== undefined);
    const supMatch = s => q && this._norm(s.name).includes(q);
    if (!products.length) return '<p class="u-t2">Belum ada barang di Shop.</p>';
    if (!sups.length) return '<p class="u-t2">Belum ada supplier. Tambahkan lewat tab Produsen.</p>';
    if (mode === 'supplier') {
      const tables = products.map(p => ({ p, t: this._table(d, p) }));
      const groups = sups.map(s => {
        const id = String(s.id);
        const items = [];
        tables.forEach(({ p, t }) => { const row = t.rows.find(r => r.supplierId === id); if (row) items.push({ p, row, multi: t.rows.length > 1 }); });
        return { s, items };
      }).filter(g => !q || supMatch(g.s) || g.items.some(i => this._norm(i.p.name).includes(q)));
      const shown = groups.slice(0, limit);
      const html = shown.map(g => {
        const items = (q && !supMatch(g.s)) ? g.items.filter(i => this._norm(i.p.name).includes(q)) : g.items;
        const body = items.length ? items.sort((a, b) => String(a.p.name).localeCompare(String(b.p.name), 'id')).map(i => this._miniRow(i.p.name, this._sourceShort(i.row), i.row.price, this._e(i.p.satuan || 'unit'), i.row.best && i.multi, i.row.best ? '' : `+${this._money(i.row.diff)}`)).join('') : '<p class="u-fs12 u-t2">Belum ada harga barang dari supplier ini.</p>';
        return this._fold(`${this._e(g.s.name)} <small class="u-t2">· ${items.length} barang berharga</small>`, body).replace('<details', shown.length <= 2 ? '<details open' : '<details');
      }).join('');
      return (html || '<p class="u-t2">Tidak ada supplier yang cocok.</p>') + this._boardMore(shown.length, groups.length) + `<p class="u-fs11 u-t2 u-mt8">${groups.length} dari ${sups.length} supplier.</p>`;
    }
    const matched = products.filter(p => !q || this._norm(p.name).includes(q) || sups.some(s => supMatch(s) && this._hasPrice(d, p, s.id)));
    const shown = matched.slice(0, limit);
    const html = shown.map(p => {
      const t = this._table(d, p), unit = this._e(p.satuan || 'unit');
      const body = (t.rows.length ? t.rows.map(x => this._miniRow(this._supplierName(d, x.supplierId), this._sourceShort(x), x.price, unit, x.best && t.rows.length > 1, x.best ? '' : `+${this._money(x.diff)}`)).join('') : '<p class="u-fs12 u-t2">Belum ada harga supplier untuk barang ini.</p>') + this._noPriceFold(d, t.noPrice);
      // S3411: ringkasan tampil di baris sendiri tanpa titik pembuka (sebelumnya baris diawali " · " yang tampak seperti data kosong).
      const head = t.best ? `${t.rows.length} supplier · termurah ${this._money(t.best.price)} (${this._e(this._supplierName(d, t.best.supplierId))})` : 'belum ada harga';
      return this._fold(`${this._e(p.name)} <small class="u-t2">${head}</small>`, body).replace('<details', matched.length <= 3 ? '<details open' : '<details');
    }).join('');
    return (html || '<p class="u-t2">Tidak ada barang atau supplier yang cocok.</p>') + this._boardMore(shown.length, matched.length) + `<p class="u-fs11 u-t2 u-mt8">${matched.length} dari ${products.length} barang.</p>`;
  },
  _sourceShort(x) { return x.source === 'real' ? `Beli terakhir ${this._e(x.r.lastDate)}${x.r.stale ? ' ⚠️ lama' : ''}` : (x.source === 'master' ? 'Harga master' : 'Harga beli produk'); },
  _hasPrice(d, p, supplierId) { return this._table(d, p).rows.some(r => r.supplierId === String(supplierId)); },
  renderBoard() {
    const d = this._data(); const out = this._el('pcBoardResult'); if (!d || !out) return;
    out.innerHTML = this.boardHtml(d);
    ['barang', 'supplier'].forEach(m => { const b = this._el('pcBoardMode-' + m); if (b) b.classList.toggle('active', this._board.mode === m); });
  },
  onBoardSearch(value) { this._board.q = String(value == null ? this._value('pcBoardSearch', '') : value); this._board.limit = 20; this.renderBoard(); },
  setBoardMode(mode) { this._board.mode = mode === 'supplier' ? 'supplier' : 'barang'; this._board.limit = 20; this.renderBoard(); },
  showMoreBoard() { this._board.limit += 20; this.renderBoard(); },
  render() {
    const d = this._data(); if (!d) return { ok: false, reason: 'Data Shop belum tersedia' };
    const el = this._el('pcCompareProduct');
    if (el) { const val = el.value; el.innerHTML = this._options(d.products, val, 'Pilih barang'); if (!el.value && d.products.length) el.value = d.products[0].id; }
    this.compare();
    this.renderBoard();
    if (typeof ShopPurchaseReassign !== 'undefined' && ShopPurchaseReassign.render) { try { ShopPurchaseReassign.render(); } catch { /* kartu ralat best-effort */ } }
    return { ok: true };
  },
  onCompareProductChange() { this.compare(); },
  compare() {
    const d = this._data(); if (!d) return;
    const out = this._el('pcCompareResult'); if (!out) return;
    const product = d.products.find(p => String(p.id) === String(this._value('pcCompareProduct', '')));
    const need = Number(this._value('pcNeedQty', '1'));
    if (!product) { out.innerHTML = '<p class="u-t2">Pilih barang untuk membandingkan harga kulak.</p>'; return; }
    if (!(need > 0)) { out.innerHTML = '<p class="u-t2">Masukkan jumlah kebutuhan lebih dari 0.</p>'; return; }
    out.innerHTML = this._realCompareHtml(d, product, need);
  },
};
if (typeof window !== 'undefined') window.ShopPurchaseCompare = ShopPurchaseCompare;
