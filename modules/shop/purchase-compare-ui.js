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
  // S3095: satu daftar harga kulak per supplier. Sumber harga: pembelian nyata terakhir (bila ada), kalau belum ada
  // dipakai harga master per supplier (product.hargaByProdusen, "Atur Harga"). Keduanya ditampilkan sebagai rincian.
  _realCompareHtml(d, product, need) {
    const hasReal = typeof PurchaseCompareEngine.realPurchases === 'function';
    const real = hasReal ? this._real(d, product) : { observations: [], excluded: [] };
    const cmp = hasReal ? PurchaseCompareEngine.compareReal(real.observations, product, { requiredQty: need, today: this._today(), supplierIds: d.produsen.map(s => s.id) }) : { ranked: [], excluded: [] };
    const unit = this._e(product.satuan || 'unit');
    const master = (product.hargaByProdusen && typeof product.hargaByProdusen === 'object') ? product.hargaByProdusen : {};
    const list = [];
    d.produsen.forEach(s => {
      const r = cmp.ranked.find(x => String(x.supplierId) === String(s.id));
      const m = Number(master[s.id]);
      const mOk = Number.isFinite(m) && m > 0;
      if (r) list.push({ id: s.id, price: r.lastUnitCost, source: 'real', r, master: mOk ? m : null });
      else if (mOk) list.push({ id: s.id, price: m, source: 'master', master: m });
    });
    list.sort((x, y) => x.price - y.price);
    const rows = list.map((x, i) => {
      const diff = x.price - list[0].price;
      const r = x.r;
      const sub = x.source === 'real'
        ? `Pembelian terakhir ${this._e(r.lastDate)} · ${this._e(r.purchaseCount)}x beli${r.lastSource === 'po' ? ' · dari PO' : ''}`
        : 'Harga master supplier (belum pernah dibeli)';
      const notes = [];
      if (x.source === 'real' && x.master != null && Math.round(x.master) !== Math.round(x.price)) notes.push(`Harga master ${this._money(x.master)} berbeda dari pembelian terakhir`);
      if (r && r.warnings.length) r.warnings.forEach(w => notes.push(this._e(w)));
      return this._row({
        best: i === 0, rank: i + 1, name: this._supplierName(d, x.id), sub,
        price: this._money(x.price), unit: '/' + unit,
        meta: `Untuk ${this._e(need)} ${unit}: <b>${this._money(x.price * need)}</b>${i > 0 ? ` · <span class="pc-diff">+${this._money(diff * need)}</span> (${this._money(diff)}/${unit}) dari termurah` : ' · termurah'}${r && r.changePct != null ? ` · ${r.changePct > 0 ? '▲ +' : (r.changePct < 0 ? '▼ ' : '')}${this._e(r.changePct)}% dari pembelian sebelumnya` : ''}`,
        warn: notes.join(' · '),
        detail: r ? `<div class="u-fs12 u-t2">Rata-rata ${this._money(r.weightedAvg)} · terendah ${this._money(r.minUnitCost)} · tertinggi ${this._money(r.maxUnitCost)}${x.master != null ? ` · harga master ${this._money(x.master)}` : ''}</div>` : '',
      });
    }).join('');
    const skipped = real.excluded.concat(cmp.excluded);
    return `<div class="pc-block"><div class="pc-block-title">Harga kulak per supplier</div>
      <p class="u-fs11 u-t2">Diurutkan dari termurah per ${unit}. Memakai harga pembelian terakhir; bila belum pernah dibeli, memakai harga master supplier. Belum termasuk ongkir kecuali tercatat di total pembelian.</p>
      ${list.length ? `<div class="pc-win"><b>Termurah:</b> ${this._e(this._supplierName(d, list[0].id))} ${this._money(list[0].price)}/${unit}</div>${list.length < 2 ? '<p class="u-fs12 u-t2">Baru 1 supplier yang punya harga untuk barang ini, belum ada pembanding. Isi harga supplier lain lewat "Atur Harga" di tab Produsen.</p>' : ''}${rows}` : '<p class="u-t2">Belum ada harga supplier untuk barang ini. Isi lewat "Atur Harga" di tab Produsen atau catat pembelian stok bersupplier.</p>'}
      ${skipped.length ? this._fold(`${skipped.length} catatan pembelian tidak dipakai`, `<ul>${skipped.map(x => `<li>${this._e(x.date || '')} ${this._e(x.supplierId ? this._supplierName(d, x.supplierId) : '')}: ${this._e(x.reason)}</li>`).join('')}</ul>`) : ''}</div>`;
  },
  render() {
    const d = this._data(); if (!d) return { ok: false, reason: 'Data Shop belum tersedia' };
    const el = this._el('pcCompareProduct');
    if (el) { const val = el.value; el.innerHTML = this._options(d.products, val, 'Pilih barang'); if (!el.value && d.products.length) el.value = d.products[0].id; }
    this.compare();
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
