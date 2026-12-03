// purchase-reassign-ui.js — S2925: tampilan alat ralat "pindah produk pada catatan pembelian".
// Alur sengaja dua langkah: Dry-run (hanya baca, tampil sebelum/sesudah) lalu Terapkan. Tombol Terapkan hanya muncul
// untuk rencana yang baru saja di-dry-run dan datanya tidak berubah sejak itu (sidik jari sama), supaya yang
// diterapkan persis yang dilihat. Tanpa inline handler: semua aksi lewat data-action/data-args.
const ShopPurchaseReassign = {
  rules: [{ hargaBeli: '', supplierId: '', target: '', newName: '' }],
  lastFingerprint: null,
  _e(v) { return typeof escapeHtml === 'function' ? escapeHtml(String(v == null ? '' : v)) : String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
  _el(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; },
  _money(v) { return 'Rp ' + (Math.round(Number(v)) || 0).toLocaleString('id-ID'); },
  _data() { return typeof D !== 'undefined' && D && Array.isArray(D.products) ? D : null; },
  // Simpan isi form ke state sebelum render ulang agar ketikan pengguna tidak hilang saat tambah/hapus baris.
  _readRules() {
    this.rules = this.rules.map((r, i) => {
      const g = k => { const el = this._el('pr' + k + i); return el ? el.value : null; };
      return { hargaBeli: g('Price') ?? r.hargaBeli, supplierId: g('Sup') ?? r.supplierId, target: g('Target') ?? r.target, newName: g('New') ?? r.newName };
    });
  },
  _spec() {
    this._readRules();
    const keep = this._el('prKeep');
    return {
      sourceProductId: (this._el('prSource') || {}).value || '',
      keepExistingMaster: !!(keep && keep.checked),
      rules: this.rules.map(r => ({ hargaBeli: Number(String(r.hargaBeli).replace(/[^\d.]/g, '')), supplierId: r.supplierId, targetProductId: r.target === '__new__' ? '' : r.target, newName: r.target === '__new__' ? r.newName : '' }))
    };
  },
  render() {
    const d = this._data(); const host = this._el('prRules'); if (!d || !host) return { ok: false };
    const src = this._el('prSource');
    if (src) { const cur = src.value; src.innerHTML = '<option value="">Pilih produk sumber</option>' + d.products.map(p => `<option value="${this._e(p.id)}"${String(p.id) === cur ? ' selected' : ''}>${this._e(p.name)} (stok ${Number(p.stock) || 0})</option>`).join(''); }
    const sups = Array.isArray(d.produsen) ? d.produsen : [];
    host.innerHTML = this.rules.map((r, i) => `<div class="setting-item u-mb8"><div class="u-grid2">
      <label class="fg">Harga beli (tepat)<input class="fi" id="prPrice${i}" inputmode="numeric" value="${this._e(r.hargaBeli)}" placeholder="mis. 3000"></label>
      <label class="fg">Supplier<select class="fi" id="prSup${i}"><option value="">Semua supplier</option>${sups.map(s => `<option value="${this._e(s.id)}"${String(s.id) === String(r.supplierId) ? ' selected' : ''}>${this._e(s.name)}</option>`).join('')}</select></label></div>
      <label class="fg">Pindah ke produk<select class="fi" id="prTarget${i}" data-onchange="ShopPurchaseReassign.onTargetChange"><option value="">Pilih produk tujuan</option>${d.products.filter(p => String(p.id) !== String((this._el('prSource') || {}).value || '')).map(p => `<option value="${this._e(p.id)}"${String(p.id) === String(r.target) ? ' selected' : ''}>${this._e(p.name)}</option>`).join('')}<option value="__new__"${r.target === '__new__' ? ' selected' : ''}>➕ Produk baru…</option></select></label>
      ${r.target === '__new__' ? `<label class="fg">Nama produk baru<input class="fi" id="prNew${i}" value="${this._e(r.newName)}" placeholder="mis. muntu kecil"></label>` : ''}
      ${this.rules.length > 1 ? `<button class="btn btn-ghost btn-sm" data-action="ShopPurchaseReassign.removeRule" data-args='[${i}]'>Hapus aturan</button>` : ''}</div>`).join('');
    // Perubahan target ("Produk baru") memicu render ulang lewat data-onchange untuk memunculkan kolom nama.
    return { ok: true };
  },
  onTargetChange() { this._readRules(); this.lastFingerprint = null; this.render(); },
  onSourceChange() { this.lastFingerprint = null; this._readRules(); this.render(); const r = this._el('prResult'); if (r) r.innerHTML = ''; },
  addRule() { this._readRules(); this.rules.push({ hargaBeli: '', supplierId: '', target: '', newName: '' }); this.render(); },
  removeRule(i) { this._readRules(); if (this.rules.length > 1) this.rules.splice(Number(i), 1); this.lastFingerprint = null; this.render(); },
  _supName(d, id) { return (d.produsen.find(s => String(s.id) === String(id)) || {}).name || 'Supplier'; },
  _priceRows(rows) { return rows.length ? rows.map(x => `${this._e(x.supplierName)} ${this._money(x.unitCost)} (${this._e(x.date)})`).join(' · ') : '—'; },
  preview() {
    const d = this._data(); const out = this._el('prResult'); if (!d || !out) return { ok: false };
    const plan = PurchaseReassignEngine.plan(d, this._spec());
    if (!plan.ok) { this.lastFingerprint = null; out.innerHTML = `<p class="u-t2">⚠️ ${this._e(plan.reason)}</p>`; return plan; }
    if (plan.noop) { this.lastFingerprint = null; out.innerHTML = '<p class="u-t2">Tidak ada catatan pembelian yang cocok aturan (mungkin sudah dipindah). Tidak ada yang perlu diterapkan.</p>'; return plan; }
    this.lastFingerprint = plan.fingerprint;
    const t = plan.totals;
    out.innerHTML = `<div class="card"><b>Dry-run — belum ada data yang diubah</b>
      <div class="setting-sub">${t.pcs} pcs dari ${t.rows} baris pada ${t.transactions} transaksi dipindah. Stok: tidak berubah (selisih ${t.stockDelta}). Penjualan lama: tidak disentuh.</div>
      <div class="u-mt8"><b>${this._e(plan.source.name)}</b> (sumber, stok ${plan.source.stock})<div class="setting-sub">Harga terakhir sebelum: ${this._priceRows(plan.source.lastBySupplierBefore)}</div><div class="setting-sub">Sesudah: ${this._priceRows(plan.source.lastBySupplierAfter)} · sisa pembelian ${plan.source.remainingPurchases} baris (${plan.source.remainingPcs} pcs)</div>${plan.source.removals.length ? `<div class="setting-sub">Harga master dibersihkan: ${plan.source.removals.map(r => this._e(r.supplierName) + ' ' + this._money(r.value)).join(', ')}</div>` : ''}</div>
      ${plan.targets.map(x => `<div class="u-mt8"><b>${this._e(x.name)}</b> ${x.willCreate ? '<span class="u-t2">(produk BARU, stok 0, harga jual belum diisi)</span>' : `(stok ${x.stockNow} → ${x.stockAfter})`}<div class="setting-sub">+${x.pcs} pcs dipindah (${x.purchases} baris)</div><div class="setting-sub">Harga terakhir sebelum: ${this._priceRows(x.lastBySupplierBefore)}</div><div class="setting-sub">Sesudah: ${this._priceRows(x.lastBySupplierAfter)}</div>${x.priceChanges.length ? `<div class="setting-sub">Harga master: ${x.priceChanges.map(c => this._e(c.supplierName) + ' ' + (c.from === null ? 'baru' : this._money(c.from) + ' →') + ' ' + this._money(c.to)).join(', ')}</div>` : '<div class="setting-sub">Harga master: tidak berubah</div>'}</div>`).join('')}
      ${plan.warnings.length ? `<ul class="u-mt8">${plan.warnings.map(w => `<li class="u-fs11">${this._e(w)}</li>`).join('')}</ul>` : ''}
      <button class="btn btn-primary btn-full u-mt8" data-action="ShopPurchaseReassign.apply">Terapkan ralat</button></div>`;
    return plan;
  },
  apply() {
    const d = this._data(); const out = this._el('prResult'); if (!d || !out) return { ok: false };
    const spec = this._spec();
    // Hitung ulang rencana: bila data/aturan berubah sejak dry-run, minta dry-run ulang (jangan menerapkan yang tak terlihat).
    const plan = PurchaseReassignEngine.plan(d, spec);
    if (!plan.ok || plan.noop || plan.fingerprint !== this.lastFingerprint) { out.innerHTML = '<p class="u-t2">Aturan atau data berubah sejak dry-run. Jalankan Dry-run lagi sebelum menerapkan.</p>'; this.lastFingerprint = null; return { ok: false, reason: 'stale-preview' }; }
    const msg = `Pindahkan ${plan.totals.pcs} pcs (${plan.totals.rows} baris pembelian) dari "${plan.source.name}"? Stok dan penjualan tidak berubah.`;
    if (typeof confirm === 'function' && !confirm(msg)) return { ok: false, reason: 'dibatalkan' };
    const run = () => PurchaseReassignEngine.apply(spec);
    const r = typeof withSaveGuard === 'function' ? withSaveGuard('shopPurchaseReassign', null, run) : run();
    this.lastFingerprint = null;
    if (!r || r.ok === false) { out.innerHTML = `<p class="u-t2">❌ ${this._e((r && r.reason) || 'Ralat tidak dijalankan (data lokal perlu dimuat ulang atau proses lain sedang berjalan)')}</p>`; return r || { ok: false }; }
    out.innerHTML = `<p>✅ Ralat diterapkan: ${plan.totals.pcs} pcs dipindah.${(r.created || []).length ? ' Produk baru: ' + r.created.map(c => this._e(c.name)).join(', ') + '.' : ''} Lakukan stok opname untuk tiap ukuran.</p>`;
    if (typeof toast === 'function') toast('✅ Ralat produk pembelian diterapkan (stok tidak berubah)');
    if (typeof ShopPurchaseCompare !== 'undefined' && ShopPurchaseCompare.render) { try { ShopPurchaseCompare.render(); } catch { /* tampilan pembanding best-effort */ } }
    this.render();
    return r;
  }
};
if (typeof window !== 'undefined') window.ShopPurchaseReassign = ShopPurchaseReassign;
