// purchase-compare-ui.js — Shop quote capture, comparison, history and PO handoff.
// Quote entry is isolated from stock, cash, product purchase cost and profit.
const ShopPurchaseCompare = {
  correctionOf: null,
  currentComparison: null,
  _e(value) { return typeof escapeHtml === 'function' ? escapeHtml(String(value == null ? '' : value)) : String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); },
  _money(value) { const rounded=typeof PurchaseCompareEngine!=='undefined'?PurchaseCompareEngine.roundRupiah(value):Math.round(Number(value)||0); return 'Rp ' + rounded.toLocaleString('id-ID'); },
  _ownershipType(product) { try { return typeof OwnershipEngine!=='undefined' ? OwnershipEngine.resolve(product).type : (product&&product.ownership||'SELF'); } catch(_e) { return product&&product.ownership||'UNKNOWN'; } },
  _el(id) { return typeof document !== 'undefined' ? document.getElementById(id) : null; },
  _value(id, fallback) { const el = this._el(id); return el ? el.value : fallback; },
  _today() { return typeof todayStr === 'function' ? todayStr() : new Date().toISOString().slice(0, 10); },
  _id(prefix) { return prefix + '_' + (typeof uid === 'function' ? uid() : Date.now() + '_' + Math.random().toString(36).slice(2, 8)); },
  _data() {
    if (typeof D === 'undefined' || !D) return null;
    if (!Array.isArray(D.purchaseQuotes) || !Array.isArray(D.purchaseOrders) || !Array.isArray(D.products) || !Array.isArray(D.produsen)) return null;
    return D;
  },
  _options(rows, selected, emptyLabel) {
    return `<option value="">${this._e(emptyLabel)}</option>` + rows.map(r => `<option value="${this._e(r.id)}"${String(r.id) === String(selected || '') ? ' selected' : ''}>${this._e(r.name)}</option>`).join('');
  },
  // S2924: harga REAL dari pembelian stok (transaksi Tambah ke Stok Shop + penerimaan PO) per supplier.
  _supplierName(d, id) { return (d.produsen.find(s => String(s.id) === String(id)) || {}).name || 'Supplier dihapus'; },
  _real(d, product) { return PurchaseCompareEngine.realPurchases(Array.isArray(d.transactions) ? d.transactions : [], d.purchaseOrders, product); },
  _realCompareHtml(d, product, need) {
    if (typeof PurchaseCompareEngine.realPurchases !== 'function') return '';
    const real = this._real(d, product);
    const cmp = PurchaseCompareEngine.compareReal(real.observations, product, { requiredQty: need, today: this._today(), supplierIds: d.produsen.map(s => s.id) });
    const unit = this._e(product.satuan || 'unit');
    const skipped = real.excluded.concat(cmp.excluded);
    const cards = cmp.ranked.map((r, i) => `<div class="setting-item u-mb8"><div class="setting-label"><b>${i === 0 ? '⭐ ' : ''}${this._e(this._supplierName(d, r.supplierId))}</b>
      <div class="setting-sub">Terakhir ${this._money(r.lastUnitCost)}/${unit} · ${this._e(r.lastDate)} · ${this._e(r.lastQty)} ${unit}${r.lastSource === 'po' ? ' · dari PO' : ''}${r.changePct == null ? '' : ` · ${r.changePct > 0 ? '+' : ''}${this._e(r.changePct)}% dari pembelian sebelumnya`}</div>
      <div class="setting-sub">${this._e(r.purchaseCount)}x beli · rata-rata ${this._money(r.weightedAvg)} · terendah ${this._money(r.minUnitCost)} · tertinggi ${this._money(r.maxUnitCost)}</div>
      <div class="setting-sub">Untuk ${this._e(need)} ${unit}: ${this._money(r.totalCost)}${i > 0 ? ` · selisih ${this._money(r.differenceFromCheapest)}` : ''}</div>
      ${r.warnings.length ? `<div class="setting-sub">⚠️ ${r.warnings.map(w => this._e(w)).join(' · ')}</div>` : ''}</div></div>`).join('');
    return `<div class="u-mt8"><b>Harga beli nyata dari pembelian stok</b>
      <p class="u-fs11 u-t2">Diambil dari transaksi Tambah ke Stok Shop dan penerimaan PO, per supplier. Urutan memakai harga pembelian terakhir per ${unit}; belum termasuk ongkir kecuali tercatat di total pembelian (PO dari penawaran sudah termasuk).</p>
      ${cmp.ranked.length ? `<p class="u-fs12"><b>Termurah:</b> ${this._e(this._supplierName(d, cmp.winner.supplierId))} ${this._money(cmp.winner.lastUnitCost)}/${unit} (pembelian ${this._e(cmp.winner.lastDate)})${cmp.ranked.length < 2 ? ' — baru 1 supplier yang pernah dibeli, belum ada pembanding.' : ''}</p>${cards}` : '<p class="u-t2">Belum ada pembelian stok bersupplier untuk barang ini.</p>'}
      ${skipped.length ? `<details class="u-mt8"><summary>${skipped.length} catatan pembelian tidak dipakai</summary><ul>${skipped.map(x => `<li>${this._e(x.date || '')} ${this._e(x.supplierId ? this._supplierName(d, x.supplierId) : '')}: ${this._e(x.reason)}</li>`).join('')}</ul></details>` : ''}</div>`;
  },
  _realSupplierHtml(d, supplierId) {
    if (typeof PurchaseCompareEngine.realPurchases !== 'function') return '<p class="u-t2">Fitur harga nyata belum tersedia.</p>';
    const rows = [];
    d.products.forEach(p => {
      const mine = this._real(d, p).observations.filter(o => String(o.supplierId) === String(supplierId));
      if (mine.length) rows.push({ p, last: mine[mine.length - 1], count: mine.length });
    });
    rows.sort((a, b) => String(b.last.date).localeCompare(String(a.last.date)));
    return rows.length ? `<ul>${rows.slice(0, 20).map(r => `<li>${this._e(r.p.name)}: ${this._money(r.last.unitCost)} / ${this._e(r.p.satuan || 'unit')} · ${this._e(r.last.date)} · ${this._e(r.count)}x beli</li>`).join('')}</ul>` : '<p class="u-t2">Belum ada pembelian stok dari supplier ini.</p>';
  },
  _realHistoryHtml(d, product) {
    if (typeof PurchaseCompareEngine.realPurchases !== 'function') return '';
    const obs = this._real(d, product).observations.slice().reverse();
    const unit = this._e(product.satuan || 'unit');
    return `<h4 class="u-mt12">Riwayat pembelian nyata</h4>${obs.length ? `<div>${obs.slice(0, 30).map(o => `<div class="setting-item u-mb8"><div class="setting-label"><b>${this._e(this._supplierName(d, o.supplierId))}</b><div class="setting-sub">${this._e(o.date)} · ${this._money(o.unitCost)}/${unit} · ${this._e(o.qty)} ${unit}${o.source === 'po' ? ' · PO' : ''}</div>${o.warnings.length ? `<div class="setting-sub">⚠️ ${o.warnings.map(w => this._e(w)).join(' · ')}</div>` : ''}</div></div>`).join('')}</div>` : '<p class="u-t2">Belum ada pembelian stok bersupplier untuk barang ini.</p>'}`;
  },
  render() {
    const d = this._data(); if (!d) return { ok: false, reason: 'Data Shop belum tersedia' };
    const productOpts = this._options(d.products, this._value('pcProduct', ''), 'Pilih barang');
    const supplierOpts = this._options(d.produsen, this._value('pcSupplier', ''), 'Pilih supplier');
    ['pcProduct','pcCompareProduct','pcHistoryProduct'].forEach(id => { const el = this._el(id); if (el) { const val = el.value; el.innerHTML = this._options(d.products, val, 'Pilih barang'); if (!el.value && d.products.length) el.value = d.products[0].id; } });
    ['pcSupplier','pcSupplierDetail'].forEach(id => { const el = this._el(id); if (el) { const val = el.value; el.innerHTML = this._options(d.produsen, val, 'Pilih supplier'); if (!el.value && d.produsen.length) el.value = d.produsen[0].id; } });
    const base = this._el('pcBaseUnit');
    const product = d.products.find(p => String(p.id) === String(this._value('pcProduct','')));
    if (base && product && !base.value && product.satuan) base.value = product.satuan;
    const compareProduct = d.products.find(p => String(p.id) === String(this._value('pcCompareProduct','')));
    const compareBase = this._el('pcCompareBaseUnit');
    if (compareBase && compareProduct && !compareBase.value) compareBase.value = compareProduct.satuan || this._value('pcBaseUnit','');
    const productOptsEl = this._el('pcProduct'); if (productOptsEl && !productOptsEl.innerHTML) productOptsEl.innerHTML = productOpts;
    const supplierEl = this._el('pcSupplier'); if (supplierEl && !supplierEl.innerHTML) supplierEl.innerHTML = supplierOpts;
    this.renderDashboard(); this.compare(); this.renderSupplier(); this.renderHistory();
    // S2925: kartu ralat produk pembelian ikut dimuat ulang (daftar produk/supplier bisa berubah).
    if (typeof ShopPurchaseReassign !== 'undefined' && typeof ShopPurchaseReassign.render === 'function') ShopPurchaseReassign.render();
    return { ok: true };
  },
  _supersededIds(quotes) { return new Set(quotes.filter(q => q && q.supersedesQuoteId).map(q => String(q.supersedesQuoteId))); },
  renderDashboard() {
    const d = this._data(); if (!d) return;
    const body = this._el('pcDashboard'); if (!body) return;
    const quotes = d.purchaseQuotes, validQuotes=quotes.filter(q=>d.produsen.some(s=>String(s.id)===String(q.supplierId))), superseded = this._supersededIds(quotes), today = this._today();
    const expiring = quotes.filter(q => q && !superseded.has(String(q.id)) && q.validUntil && q.validUntil >= today && q.validUntil <= new Date(new Date(today + 'T00:00:00').getTime() + 7 * 86400000).toISOString().slice(0,10));
    const rising = PurchaseCompareEngine.priceIncreases(validQuotes).map(a => {
      const p=d.products.find(x=>String(x.id)===String(a.productId));
      const su=d.produsen.find(x=>String(x.id)===String(a.supplierId));
      return `${this._e(p&&p.name||'Barang')} — ${this._e(su&&su.name||'Supplier')} naik ${a.increasePct}%`;
    });
    // S2924: kenaikan harga juga dideteksi dari pembelian stok nyata (bukan hanya dari penawaran manual).
    if (typeof PurchaseCompareEngine.realPriceIncreases === 'function') {
      PurchaseCompareEngine.realPriceIncreases(Array.isArray(d.transactions) ? d.transactions : [], d.purchaseOrders, d.products, 10, { supplierIds: d.produsen.map(s => s.id) }).forEach(a => {
        const p = d.products.find(x => String(x.id) === String(a.productId));
        rising.push(`${this._e(p && p.name || 'Barang')} — ${this._e(this._supplierName(d, a.supplierId))} naik ${a.increasePct}% (pembelian nyata ${this._money(a.previousPrice)} → ${this._money(a.currentPrice)}, ${this._e(a.currentDate)})`);
      });
    }
    const anomalies = PurchaseCompareEngine.priceAnomalies(validQuotes);
    const savings = [];
    d.products.forEach(p => { const cmp = PurchaseCompareEngine.compare(validQuotes, p, 1, { today, supplierIds:d.produsen.map(s=>s.id) }); if (cmp.ranked.length >= 2 && cmp.ranked[1].totalCost > cmp.ranked[0].totalCost) savings.push(`${this._e(p.name)} — selisih ${this._money(cmp.ranked[1].totalCost - cmp.ranked[0].totalCost)} per ${this._e(cmp.baseUnit || 'unit')}`); });
    // S2924: peluang hemat juga dari harga beli nyata terakhir antar-supplier; barang dianggap punya pembanding
    // bila ada penawaran valid ATAU pernah dibeli dari supplier terdaftar. noCompare dulu memakai `quotes` mentah
    // (termasuk supplier yang sudah dihapus) sementara `savings` memakai validQuotes -> disamakan.
    const realRank = new Map();
    d.products.forEach(p => { const real = this._real(d, p); realRank.set(String(p.id), PurchaseCompareEngine.compareReal(real.observations, p, { requiredQty: 1, today, supplierIds: d.produsen.map(s => s.id) })); });
    d.products.forEach(p => { const r = realRank.get(String(p.id)); if (r && r.ranked.length >= 2 && r.ranked[1].lastUnitCost > r.ranked[0].lastUnitCost) savings.push(`${this._e(p.name)} — ${this._e(this._supplierName(d, r.ranked[0].supplierId))} lebih murah ${this._money(r.ranked[1].lastUnitCost - r.ranked[0].lastUnitCost)} per ${this._e(p.satuan || 'unit')} dari ${this._e(this._supplierName(d, r.ranked[1].supplierId))} (pembelian terakhir)`); });
    const noCompare = d.products.filter(p => !PurchaseCompareEngine.compare(validQuotes, p, 1, { today, supplierIds: d.produsen.map(s => s.id) }).ranked.length && !(realRank.get(String(p.id)) || { ranked: [] }).ranked.length);
    body.innerHTML = `<div class="shop-grid"><div class="shop-stat"><div class="shop-val">${rising.length}</div><div class="shop-lbl">Harga naik &gt;10%</div></div><div class="shop-stat"><div class="shop-val">${savings.length}</div><div class="shop-lbl">Peluang hemat</div></div><div class="shop-stat"><div class="shop-val">${expiring.length}</div><div class="shop-lbl">Hampir kedaluwarsa</div></div></div>
      <div class="u-mt8"><b>Harga kulak naik</b>${rising.length ? `<ul>${rising.slice(0,8).map(x=>`<li>${x}</li>`).join('')}</ul>` : '<p class="u-t2">Belum ada kenaikan &gt;10% yang terdeteksi.</p>'}</div>
      <div class="u-mt8"><b>Peluang hemat</b>${savings.length ? `<ul>${savings.slice(0,8).map(x=>`<li>${x}</li>`).join('')}</ul>` : '<p class="u-t2">Belum ada perbandingan yang cukup.</p>'}</div>
      <div class="u-mt8"><b>Harga tidak wajar (deviasi ≥30%)</b>${anomalies.length ? `<ul>${anomalies.slice(0,8).map(a=>{const p=d.products.find(x=>String(x.id)===String(a.productId));const su=d.produsen.find(x=>String(x.id)===String(a.supplierId));return `<li>${this._e(p&&p.name||'Barang')} — ${this._e(su&&su.name||'Supplier')}: ${a.deviationPct>0?'+':''}${a.deviationPct}% dari median historis</li>`;}).join('')}</ul>` : '<p class="u-t2">Belum cukup histori sebanding untuk mendeteksi anomali.</p>'}</div>
      <div class="u-mt8"><b>Penawaran hampir kedaluwarsa</b>${expiring.length ? `<ul>${expiring.slice(0,8).map(q=>`<li>${this._e((d.products.find(p=>String(p.id)===String(q.productId))||{}).name||'Barang')} — ${this._e((d.produsen.find(s=>String(s.id)===String(q.supplierId))||{}).name||'Supplier')} · ${this._e(q.validUntil)}</li>`).join('')}</ul>` : '<p class="u-t2">Tidak ada penawaran yang berakhir dalam 7 hari.</p>'}</div>
      <div class="u-mt8"><b>Barang tanpa pembanding</b>${noCompare.length ? `<p>${noCompare.slice(0,12).map(p=>this._e(p.name)).join(', ')}</p>` : '<p class="u-t2">Semua barang memiliki penawaran atau riwayat pembelian yang dapat dibandingkan.</p>'}</div>`;
  },
  setProductBaseUnit() {
    const d=this._data();if(!d)return{ok:false};
    return withSaveGuard('shopPurchaseBaseUnit',null,()=>{
      const product=d.products.find(p=>String(p.id)===String(this._value('pcProduct','')));
      const unit=String(this._value('pcBaseUnit','')||'').trim();
      if(!product)return{ok:false,reason:'Pilih barang terlebih dahulu'};
      if(!unit)return{ok:false,reason:'Isi satuan dasar produk terlebih dahulu'};
      if(product.satuan){if(PurchaseCompareEngine._unit(product.satuan)===PurchaseCompareEngine._unit(unit))return{ok:true,unchanged:true};return{ok:false,reason:`Satuan master sudah ${product.satuan}; perubahan satuan master harus dilakukan melalui proses pengubahan produk tersendiri`} ;}
      if(typeof ProductRepository==='undefined'||typeof ProductRepository.mutateSetField!=='function')return{ok:false,reason:'Gerbang ProductRepository.mutateSetField belum tersedia'};
      const r=ProductRepository.mutateSetField(product,'satuan',unit);if(!r.ok)return r;
      if(typeof save==='function')save();if(typeof toast==='function')toast(`Satuan dasar ${product.name} diset menjadi ${unit}. Harga, stok, kas, dan laba tidak diubah.`);
      this.render();return{ok:true,product};
    });
  },
  onProductChange(productId) {
    const d=this._data(); if(!d)return;
    const p=d.products.find(x=>String(x.id)===String(productId));
    const base=this._el('pcBaseUnit'); if(base)base.value=p&&p.satuan||'';
  },
  onCompareProductChange(productId) {
    const d=this._data(); if(!d)return;
    const p=d.products.find(x=>String(x.id)===String(productId));
    const base=this._el('pcCompareBaseUnit'); if(base)base.value=p&&p.satuan||this._value('pcBaseUnit','');
    this.compare();
  },
  onSupplierChange() { this.renderSupplier(); },
  onHistoryProductChange() { this.renderHistory(); },
  _readQuoteForm() {
    const val = id => this._value(id, '');
    const tiers = [];
    const tierText=val('pcTiers').trim();
    if(tierText){
      const parts=tierText.split(/[;,\n]+/).map(x=>x.trim()).filter(Boolean);
      for(const part of parts){const m=part.match(/^(\d+)\s*=\s*(\d+(?:\.\d+)?)$/);if(!m)return{ok:false,reason:`Format tingkat harga tidak valid: ${part}. Gunakan minPaket=harga, mis. 3=85000`};tiers.push({minPackages:Number(m[1]),unitPrice:Number(m[2])});}
      tiers.sort((a,b)=>a.minPackages-b.minPackages);
      if(new Set(tiers.map(t=>t.minPackages)).size!==tiers.length)return{ok:false,reason:'Ambang harga bertingkat tidak boleh duplikat'};
    }
    const quote = {
      id: this._id('quote'), productId: val('pcProduct'), supplierId: val('pcSupplier'),
      baseUnit: val('pcBaseUnit').trim(), purchaseUnit: val('pcPurchaseUnit').trim(),
      conversionFactor: Number(val('pcFactor')), unitPrice: Number(val('pcUnitPrice')),
      shippingCost: Number(val('pcShipping') || 0), feeType: val('pcFeeType'),
      feeAmount: Number(val('pcFeeAmount') || 0), feePercent: Number(val('pcFeePercent') || 0),
      discountAmount: Number(val('pcDiscount') || 0), moq: Number(val('pcMoq') || 1), multiple: Number(val('pcMultiple') || 1),
      bonusBaseQtyPerPackage: Number(val('pcBonus') || 0), tiers,
      validUntil: val('pcValidUntil') || '', leadTimeDays: val('pcLeadTime') === '' ? null : Number(val('pcLeadTime')),
      paymentTerms: val('pcPaymentTerms').trim(), note: val('pcNote').trim(),
      createdAt: new Date().toISOString(), ownershipSnapshot: '', supersedesQuoteId: this.correctionOf || null,
    };
    return { ok: true, quote };
  },
  saveQuote() {
    const d = this._data(); if (!d) return { ok: false };
    return withSaveGuard('shopPurchaseQuote', null, () => {
      const parsed = this._readQuoteForm(); if (!parsed.ok) { if (typeof toast === 'function') toast('⚠️ ' + parsed.reason); return parsed; }
      const q = parsed.quote, product = d.products.find(p => String(p.id) === String(q.productId));
      const supplier = d.produsen.find(s => String(s.id) === String(q.supplierId));
      if (!supplier) { const r = { ok: false, reason: 'Supplier tidak ditemukan' }; if (typeof toast === 'function') toast('⚠️ ' + r.reason); return r; }
      q.ownershipSnapshot = this._ownershipType(product);
      const validation = PurchaseCompareEngine.validateQuote(q, product);
      if (!validation.ok) { if (typeof toast === 'function') toast('⚠️ ' + validation.reason); return validation; }
      if(q.supersedesQuoteId){
        const old=d.purchaseQuotes.find(x=>String(x.id)===String(q.supersedesQuoteId));
        if(!old||String(old.productId)!==String(q.productId)||String(old.supplierId)!==String(q.supplierId))return{ok:false,reason:'Penawaran yang dikoreksi harus berasal dari produk dan supplier yang sama'};
        if(d.purchaseQuotes.some(x=>String(x.supersedesQuoteId)===String(old.id)))return{ok:false,reason:'Penawaran tersebut sudah memiliki koreksi; koreksi entri terbaru'};
      }
      d.purchaseQuotes.push(q);
      this.correctionOf = null;
      if (typeof save === 'function') save();
      if (typeof toast === 'function') toast('✅ Penawaran disimpan. Harga beli, stok, kas, dan laba tidak diubah.');
      this.render();
      return { ok: true, quote: q };
    });
  },
  prepareCorrection(quoteId) {
    const d = this._data(); if (!d) return;
    const q = d.purchaseQuotes.find(x => String(x.id) === String(quoteId)); if (!q) return;
    if(d.purchaseQuotes.some(x=>String(x.supersedesQuoteId)===String(q.id))){if(typeof toast==='function')toast('Penawaran ini sudah dikoreksi. Pilih penawaran koreksi terbaru.');return;}
    this.correctionOf = q.id;
    const map = { pcProduct:q.productId, pcSupplier:q.supplierId, pcBaseUnit:q.baseUnit, pcPurchaseUnit:q.purchaseUnit, pcFactor:q.conversionFactor, pcUnitPrice:q.unitPrice, pcShipping:q.shippingCost, pcFeeType:q.feeType, pcFeeAmount:q.feeAmount, pcFeePercent:q.feePercent, pcDiscount:q.discountAmount, pcMoq:q.moq, pcMultiple:q.multiple, pcBonus:q.bonusBaseQtyPerPackage, pcValidUntil:q.validUntil, pcLeadTime:q.leadTimeDays, pcPaymentTerms:q.paymentTerms, pcNote:q.note, pcTiers:(q.tiers||[]).map(t=>`${t.minPackages}=${t.unitPrice}`).join(', ') };
    Object.entries(map).forEach(([id,value]) => { const el=this._el(id); if(el)el.value=value==null?'':value; });
    const status=this._el('pcCorrectionNote'); if(status)status.textContent=`Koreksi untuk ${q.id}: data lama tetap tersimpan; simpan sebagai penawaran baru.`;
    if (typeof toast === 'function') toast('Isi penawaran koreksi lalu simpan sebagai entri baru.');
    const form=this._el('pcQuoteForm'); if(form)form.scrollIntoView({behavior:'smooth',block:'start'});
  },
  compare() {
    const d=this._data(); if(!d)return;
    const product=d.products.find(p=>String(p.id)===String(this._value('pcCompareProduct','')));
    const need=Number(this._value('pcNeedQty','1'));
    const baseUnit=this._value('pcCompareBaseUnit','') || (product && product.satuan) || this._value('pcBaseUnit','');
    const out=this._el('pcCompareResult'); if(!out)return;
    if(!product){out.innerHTML='<p class="u-t2">Pilih barang untuk membandingkan penawaran.</p>';return;}
    if(!(need>0)){out.innerHTML='<p class="u-t2">Masukkan kebutuhan satuan dasar lebih dari 0.</p>';return;}
    const realHtml=this._realCompareHtml(d,product,need);
    if(!String(baseUnit||'').trim()){out.innerHTML=realHtml+'<p class="u-t2">Satuan dasar pembanding belum ditetapkan. Isi satuan dasar pada form penawaran atau kolom satuan pembanding sebelum membandingkan.</p>';return;}
    const result=PurchaseCompareEngine.compare(d.purchaseQuotes,product,need,{today:this._today(),baseUnit,supplierIds:d.produsen.map(s=>s.id)});
    this.currentComparison=result;
    const supplierName=id=>(d.produsen.find(s=>String(s.id)===String(id))||{}).name||'Supplier dihapus';
    out.innerHTML=realHtml+'<div class="u-mt12"><b>Penawaran supplier (simulasi)</b></div>'+`<p class="u-fs12 u-t2">Rumus: (harga barang + ongkir + biaya tambahan − diskon) / jumlah satuan dasar yang diterima. Pemenang berdasarkan total biaya untuk kebutuhan ${this._e(need)} ${this._e(baseUnit)}.</p>
      ${result.ranked.length?`<p class="u-fs12"><b>Pemenang:</b> ${this._e(supplierName(result.winner.supplierId))} dengan total ${this._money(result.winner.totalCost)} untuk ${this._e(need)} ${this._e(baseUnit)}. Alasan: total biaya terendah setelah MOQ, kelipatan, ongkir, biaya tambahan, diskon, dan bonus diperhitungkan.</p><div>${result.ranked.map((r,i)=>{const q=d.purchaseQuotes.find(x=>String(x.id)===String(r.quoteId));const self=(q.ownershipSnapshot||'SELF')==='SELF'&&this._ownershipType(product)==='SELF';const unitReady=!!product.satuan&&PurchaseCompareEngine._unit(product.satuan)===PurchaseCompareEngine._unit(r.baseUnit);const quoteCount=d.purchaseQuotes.filter(x=>String(x.productId)===String(product.id)&&String(x.supplierId)===String(r.supplierId)).length;const poCount=d.purchaseOrders.filter(x=>String(x.productId)===String(product.id)&&String(x.supplierId)===String(r.supplierId)).length;return `<div class="setting-item u-mb8"><div class="setting-label"><b>${i===0?'⭐ ':''}${this._e(supplierName(r.supplierId))}</b><div class="setting-sub">${r.packageCount} ${this._e(r.purchaseUnit)} → ${this._e(r.totalBaseUnits)} ${this._e(baseUnit)} · ${quoteCount} penawaran · ${poCount} PO historis</div><div class="setting-sub">Total ${this._money(r.totalCost)} · Efektif ${this._money(r.effectiveUnitCost)}/${this._e(baseUnit)} · Selisih ${this._money(r.differenceFromCheapest)}</div><div class="setting-sub">${this._e(r.warnings.join(' · ')||'Tidak ada peringatan simulasi')}</div></div><div class="u-mt6">${self&&unitReady?`<button class="btn btn-primary btn-sm" data-action="ShopPurchaseCompare.createPOFromQuote" data-args='["${this._e(r.quoteId)}"]'>Buat PO</button>`:!self?'<small>Non-SELF: penawaran saja; PO perlu jalur ownership khusus</small>':'<small>PO terkunci: satuan dasar master produk belum diset atau tidak cocok</small>'}</div></div>`;}).join('')}</div>`:'<p class="u-t2">Belum ada penawaran aktif yang dapat dibandingkan untuk satuan ini.</p>'}
      ${result.excluded.length?`<details class="u-mt8"><summary>${result.excluded.length} penawaran tidak masuk peringkat</summary><ul>${result.excluded.map(x=>`<li>${this._e(supplierName(x.supplierId))}: ${this._e(x.reason)}</li>`).join('')}</ul></details>`:''}`;
  },
  createPOFromQuote(quoteId) {
    const d=this._data(); if(!d)return {ok:false};
    return withSaveGuard('shopPurchaseQuotePO',null,()=>{
      const product=d.products.find(p=>String(p.id)===String(this._value('pcCompareProduct','')));
      const quote=d.purchaseQuotes.find(q=>String(q.id)===String(quoteId));
      if(!product||!quote)return {ok:false,reason:'Produk atau penawaran tidak ditemukan'};
      if(!product.satuan||PurchaseCompareEngine._unit(product.satuan)!==PurchaseCompareEngine._unit(quote.baseUnit))return{ok:false,reason:'Satuan dasar master produk harus ditetapkan dan cocok dengan penawaran sebelum PO dibuat'};
      if(d.purchaseQuotes.some(q=>String(q.supersedesQuoteId)===String(quote.id)))return{ok:false,reason:'Penawaran ini sudah dikoreksi; PO hanya boleh dibuat dari penawaran terbaru'};
      const ownership=this._ownershipType(product);
      if(ownership!=='SELF'||(quote.ownershipSnapshot&&quote.ownershipSnapshot!=='SELF')){const r={ok:false,reason:'Produk/penawaran non-SELF tidak dapat dibuatkan PO dari fitur ini karena jalur pencatatan belanja belum memiliki pemisahan ownership yang terverifikasi'};if(typeof toast==='function')toast('⚠️ '+r.reason);return r;}
      const need=Number(this._value('pcNeedQty','1'));
      const baseUnit=this._value('pcCompareBaseUnit','') || product.satuan || this._value('pcBaseUnit','');
      const sim=PurchaseCompareEngine.simulateQuote(quote,product,need,{today:this._today(),baseUnit});
      if(!sim.eligible)return {ok:false,reason:sim.reason};
      const supplier=d.produsen.find(s=>String(s.id)===String(quote.supplierId));
      if(!supplier)return {ok:false,reason:'Supplier sudah tidak tersedia'};
      if(typeof BusinessFlowPresenter==='undefined'||typeof BusinessFlowPresenter.createPurchaseOrder!=='function')return {ok:false,reason:'Jalur Purchase Order belum tersedia'};
      const r=BusinessFlowPresenter.createPurchaseOrder({productId:product.id,qty:sim.totalBaseUnits,unitCost:sim.totalCost/sim.totalBaseUnits,supplierId:supplier.id,supplier:supplier.name,quoteId:quote.id,orderedTotalCost:sim.totalCost,quoteSnapshot:JSON.parse(JSON.stringify(quote)),quotePackageCount:sim.packageCount,quotePurchaseUnit:sim.purchaseUnit,quoteBaseUnit:sim.baseUnit});
      if(r&&r.ok&&typeof toast==='function')toast(`🧾 PO dibuat dari penawaran ${quote.id}. Stok dan transaksi baru dicatat saat penerimaan PO.`);
      this.render(); return r;
    });
  },
  renderSupplier() {
    const d=this._data(); if(!d)return;
    const body=this._el('pcSupplierResult'); if(!body)return;
    const id=this._value('pcSupplierDetail', d.produsen[0]&&d.produsen[0].id);
    const supplier=d.produsen.find(s=>String(s.id)===String(id));
    if(!supplier){body.innerHTML='<p class="u-t2">Pilih supplier. Belum ada master supplier.</p>';return;}
    const quotes=d.purchaseQuotes.filter(q=>String(q.supplierId)===String(id)).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const orders=d.purchaseOrders.filter(p=>String(p.supplierId)===String(id)).sort((a,b)=>String(b.createdDate||'').localeCompare(String(a.createdDate||'')));
    const metrics=PurchaseCompareEngine.supplierMetrics(id,d.purchaseOrders);
    const latest=quotes[0];
    const realSupplierHtml=this._realSupplierHtml(d,id);
    body.innerHTML=`<div><b>${this._e(supplier.name)}</b><p class="u-t2">${this._e(supplier.contact||'Kontak belum diisi')} · ${this._e(supplier.note||'')}</p><p>Syarat bayar terakhir: ${this._e(latest&&latest.paymentTerms||'belum ada data')} · Lead time: ${latest&&latest.leadTimeDays!=null?this._e(latest.leadTimeDays)+' hari':'belum ada data'}</p><p><b>Skor supplier:</b> ${metrics.sufficient?`${metrics.score}/5`:`Data belum cukup (${metrics.reviewCount}/${PurchaseCompareEngine.MIN_SUPPLIER_REVIEWS} evaluasi lengkap)`}</p><small>${metrics.completedOrders} PO selesai · ${metrics.reviewCount} evaluasi lengkap</small></div>
      <h4 class="u-mt12">Katalog dan harga terakhir</h4>${quotes.length?`<ul>${quotes.slice(0,15).map(q=>`<li>${this._e((d.products.find(p=>String(p.id)===String(q.productId))||{}).name||'Barang dihapus')}: ${this._money(q.unitPrice)} / ${this._e(q.purchaseUnit)} · ${this._e(q.createdAt||'')}</li>`).join('')}</ul>`:'<p class="u-t2">Belum ada penawaran dari supplier ini.</p>'}
      <h4 class="u-mt12">Harga beli nyata terakhir (pembelian stok)</h4>${realSupplierHtml}
      <h4 class="u-mt12">Riwayat PO dan evaluasi</h4>${orders.length?orders.slice(0,12).map(p=>{const rev=p.supplierReview||{};return `<div class="card u-mb8"><b>${this._e((d.products.find(x=>String(x.id)===String(p.productId))||{}).name||p.productId)}</b><small>${this._e(p.status)} · ${this._e(p.createdDate||'')} · ${this._e(p.quoteId?'Quote '+p.quoteId:'PO tanpa quote')}</small>${p.status==='RECEIVED'||Number(p.receivedQty)>=Number(p.qty)?`<div class="u-grid2 u-mt8"><label>Kualitas (1–5)<input class="fi" type="number" min="1" max="5" step="1" id="pcRevQ-${this._e(p.id)}" value="${this._e(rev.qualityRating??'')}" /></label><label>Ketepatan kirim (1–5)<input class="fi" type="number" min="1" max="5" step="1" id="pcRevD-${this._e(p.id)}" value="${this._e(rev.deliveryRating??'')}" /></label><label>Retur (%)<input class="fi" type="number" min="0" max="100" step="0.1" id="pcRevR-${this._e(p.id)}" value="${this._e(rev.returnRatePct??'')}" /></label><button class="btn btn-ghost btn-sm" data-action="ShopPurchaseCompare.saveSupplierReview" data-args='["${this._e(p.id)}"]'>Simpan evaluasi</button></div>`:'<small>Evaluasi tersedia setelah PO diterima penuh.</small>'}</div>`;}).join(''):'<p class="u-t2">Belum ada riwayat PO.</p>'}`;
  },
  saveSupplierReview(poId) {
    const d=this._data(); if(!d)return {ok:false};
    return withSaveGuard('shopSupplierReview',null,()=>{
      const po=d.purchaseOrders.find(p=>String(p.id)===String(poId)); if(!po)return {ok:false,reason:'PO tidak ditemukan'};
      if(!(po.status==='RECEIVED'||Number(po.receivedQty)>=Number(po.qty)))return {ok:false,reason:'PO belum diterima penuh'};
      const q=Number(this._value('pcRevQ-'+poId,'')), delivery=Number(this._value('pcRevD-'+poId,'')), returns=Number(this._value('pcRevR-'+poId,''));
      if(!Number.isInteger(q)||q<1||q>5||!Number.isInteger(delivery)||delivery<1||delivery>5||!Number.isFinite(returns)||returns<0||returns>100)return {ok:false,reason:'Isi kualitas dan ketepatan 1–5 serta retur 0–100%'};
      po.supplierReview={qualityRating:q,deliveryRating:delivery,returnRatePct:returns,updatedAt:new Date().toISOString()};
      if(typeof save==='function')save(); this.renderSupplier();
      return {ok:true,review:po.supplierReview};
    });
  },
  renderHistory() {
    const d=this._data(); if(!d)return;
    const body=this._el('pcHistoryResult'); if(!body)return;
    const id=this._value('pcHistoryProduct',d.products[0]&&d.products[0].id);
    const product=d.products.find(p=>String(p.id)===String(id));
    if(!product){body.innerHTML='<p class="u-t2">Pilih barang.</p>';return;}
    const rows=d.purchaseQuotes.filter(q=>String(q.productId)===String(id)).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
    const trendUnit=String(product.satuan||((rows[0]||{}).baseUnit)||'');
    const trend=PurchaseCompareEngine.trend(rows,trendUnit);
    body.innerHTML=`<p class="u-fs11 u-t2">Tren ini menormalkan harga barang per satuan dasar dan tidak memasukkan ongkir, biaya tambahan, atau diskon. Total biaya untuk kebutuhan aktual dihitung pada bagian pembanding.</p><div class="shop-grid"><div class="shop-stat"><div class="shop-val">${trend.min==null?'—':this._money(trend.min)}</div><div class="shop-lbl">Harga barang terendah/satuan dasar</div></div><div class="shop-stat"><div class="shop-val">${trend.average==null?'—':this._money(trend.average)}</div><div class="shop-lbl">Rata-rata harga barang/satuan dasar</div></div><div class="shop-stat"><div class="shop-val">${trend.changePct==null?'—':(trend.changePct>0?'+':'')+trend.changePct+'%'}</div><div class="shop-lbl">Perubahan harga terakhir</div></div></div>
      ${rows.length?`<div>${rows.map(q=>{const linked=d.purchaseOrders.filter(po=>String(po.quoteId)===String(q.id));const normalized=Number(q.conversionFactor)>0?Number(q.unitPrice)/(Number(q.conversionFactor)+Number(q.bonusBaseQtyPerPackage||0)):null;return `<div class="setting-item u-mb8"><div class="setting-label"><b>${this._e((d.produsen.find(s=>String(s.id)===String(q.supplierId))||{}).name||'Supplier dihapus')}</b><div class="setting-sub">${this._e(String(q.createdAt||'').slice(0,10))} · ${this._money(q.unitPrice)}/${this._e(q.purchaseUnit)} · ${normalized===null?'satuan belum dapat dinormalisasi':this._money(normalized)+'/'+this._e(q.baseUnit)}</div><div class="setting-sub">Berlaku: ${this._e(q.validUntil||'Tanpa batas')} · ${linked.length} PO tertaut${linked.length?': '+linked.map(po=>this._e(po.id)).join(', '):''}</div></div><button class="btn btn-ghost btn-sm u-mt6" data-action="ShopPurchaseCompare.prepareCorrection" data-args='["${this._e(q.id)}"]'>Buat koreksi baru</button></div>`;}).join('')}</div>`:'<p class="u-t2">Belum ada riwayat harga. Tambahkan penawaran pertama.</p>'}`;
    body.innerHTML+=this._realHistoryHtml(d,product);
  },
};
if (typeof window !== 'undefined') window.ShopPurchaseCompare = ShopPurchaseCompare;
