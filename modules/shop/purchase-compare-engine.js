// purchase-compare-engine.js — pure quote normalization and kulak comparison.
// Offers are immutable observations; this module never reads D or writes data.
const PurchaseCompareEngine = {
  MIN_SUPPLIER_REVIEWS: 5,
  roundRupiah(value) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.round(n) : 0;
  },
  _num(value, fallback) {
    if (value === '' || value === null || value === undefined) return fallback;
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  },
  _unit(value) { return String(value || '').trim().normalize('NFKC').toLocaleLowerCase('id'); },
  _sameId(a, b) { return String(a) === String(b); },
  validateQuote(quote, product) {
    if (!quote || typeof quote !== 'object' || Array.isArray(quote)) return { ok: false, reason: 'Data penawaran tidak valid' };
    if (!quote.productId || !product || !this._sameId(product.id, quote.productId)) return { ok: false, reason: 'Produk tidak ditemukan' };
    if (!quote.supplierId) return { ok: false, reason: 'Supplier wajib dipilih' };
    const baseUnit = String(quote.baseUnit || '').trim();
    const purchaseUnit = String(quote.purchaseUnit || '').trim();
    if (!baseUnit || !purchaseUnit) return { ok: false, reason: 'Satuan dasar dan satuan beli wajib diisi' };
    const productUnit = String(product.satuan || '').trim();
    if (productUnit && this._unit(productUnit) !== this._unit(baseUnit)) return { ok: false, reason: `Satuan dasar harus sama dengan satuan produk (${productUnit})` };
    const factor = this._num(quote.conversionFactor, NaN);
    if (!(factor > 0) || !Number.isFinite(factor)) return { ok: false, reason: 'Faktor konversi satuan beli ke satuan dasar harus lebih dari 0' };
    const unitPrice = this._num(quote.unitPrice, NaN);
    if (!(unitPrice > 0) || !Number.isFinite(unitPrice) || !Number.isInteger(unitPrice)) return { ok: false, reason: 'Harga per paket harus Rupiah bulat dan lebih dari Rp0' };
    const feeType = quote.feeType || 'PER_ORDER';
    if (!['PER_UNIT', 'PER_ORDER', 'PERCENT'].includes(feeType)) return { ok: false, reason: 'Tipe biaya tambahan tidak dikenal' };
    const feeAmount = this._num(quote.feeAmount, 0);
    const feePercent = this._num(quote.feePercent, 0);
    const shipping = this._num(quote.shippingCost, 0), discount = this._num(quote.discountAmount, 0), lead = this._num(quote.leadTimeDays, null);
    const optionalNumeric=['feeAmount','feePercent','shippingCost','discountAmount','bonusBaseQtyPerPackage','moq','multiple','leadTimeDays'];
    for(const field of optionalNumeric){const raw=quote[field];if(raw!==undefined&&raw!==null&&raw!==''&&!Number.isFinite(Number(raw)))return{ok:false,reason:`Nilai ${field} bukan angka valid`};}
    if (feeAmount < 0 || !Number.isInteger(feeAmount) || feePercent < 0 || feePercent > 100 || shipping < 0 || !Number.isInteger(shipping) || discount < 0 || !Number.isInteger(discount) || (lead !== null && (lead < 0 || !Number.isInteger(lead)))) return { ok: false, reason: 'Ongkir, diskon, lead time, atau biaya tambahan tidak valid (nominal Rupiah harus bulat)' };
    const moq = this._num(quote.moq, 1), multiple = this._num(quote.multiple, 1);
    if (!Number.isInteger(moq) || moq < 1 || !Number.isInteger(multiple) || multiple < 1) return { ok: false, reason: 'MOQ dan kelipatan harus bilangan bulat positif' };
    const bonus = this._num(quote.bonusBaseQtyPerPackage, 0);
    if (bonus < 0) return { ok: false, reason: 'Bonus barang tidak boleh negatif' };
    if (quote.validUntil && (!/^\d{4}-\d{2}-\d{2}$/.test(String(quote.validUntil)) || !Number.isFinite(Date.parse(String(quote.validUntil)+'T00:00:00')))) return { ok: false, reason: 'Tanggal berlaku penawaran tidak valid' };
    if (quote.tiers !== undefined && !Array.isArray(quote.tiers)) return { ok: false, reason: 'Harga bertingkat harus berupa daftar' };
    for (const tier of quote.tiers || []) {
      if (!Number.isInteger(Number(tier.minPackages)) || Number(tier.minPackages) < 1 || !(Number(tier.unitPrice) > 0) || !Number.isInteger(Number(tier.unitPrice))) return { ok: false, reason: 'Harga bertingkat tidak valid' };
    }
    return { ok: true, quote, factor, unitPrice, feeType, feeAmount, feePercent, moq, multiple, bonus, baseUnit, purchaseUnit };
  },
  _tierPrice(quote, packageCount) {
    const tiers = (quote.tiers || []).filter(t => Number(t.minPackages) <= packageCount).sort((a, b) => Number(b.minPackages) - Number(a.minPackages));
    return tiers.length ? { price: this.roundRupiah(tiers[0].unitPrice), tier: tiers[0] } : { price: this.roundRupiah(quote.unitPrice), tier: null };
  },
  simulateQuote(quote, product, requiredBaseQty, options = {}) {
    const valid = this.validateQuote(quote, product);
    if (!valid.ok) return { eligible: false, quoteId: quote && quote.id || null, reason: valid.reason };
    const need = this._num(requiredBaseQty, NaN);
    if (!(need > 0) || !Number.isFinite(need)) return { eligible: false, quoteId: quote.id, reason: 'Kebutuhan satuan dasar harus lebih dari 0' };
    const targetUnit = String(options.baseUnit || product.satuan || valid.baseUnit).trim();
    if (this._unit(targetUnit) !== this._unit(valid.baseUnit)) return { eligible: false, quoteId: quote.id, reason: `Satuan tidak sebanding: ${valid.baseUnit} ≠ ${targetUnit}` };
    const today = String(options.today || new Date().toISOString().slice(0, 10));
    if (quote.validUntil && quote.validUntil < today) return { eligible: false, quoteId: quote.id, reason: `Penawaran kedaluwarsa ${quote.validUntil}` };
    const unitsPerPackage = valid.factor + valid.bonus;
    const minimumPackages = Math.ceil(Math.max(valid.moq, Math.ceil(need / unitsPerPackage)) / valid.multiple) * valid.multiple;
    const candidates = new Set([minimumPackages]);
    (quote.tiers || []).forEach(t => { const minTier=Math.ceil(Number(t.minPackages)/valid.multiple)*valid.multiple; if(minTier>minimumPackages)candidates.add(minTier); });
    const shipping = this.roundRupiah(this._num(quote.shippingCost, 0));
    const discount = this.roundRupiah(this._num(quote.discountAmount, 0));
    const evaluate = packageCount => {
      const tier = this._tierPrice(quote, packageCount);
      const goodsSubtotal = tier.price * packageCount;
      const baseUnits = unitsPerPackage * packageCount;
      let extra = 0;
      if (valid.feeType === 'PER_UNIT') extra = this.roundRupiah(valid.feeAmount * baseUnits);
      else if (valid.feeType === 'PER_ORDER') extra = this.roundRupiah(valid.feeAmount);
      else extra = this.roundRupiah(goodsSubtotal * valid.feePercent / 100);
      return {packageCount,tier,goodsSubtotal,baseUnits,extra,totalCost:this.roundRupiah(Math.max(0,goodsSubtotal+shipping+extra-discount))};
    };
    const chosen = [...candidates].map(evaluate).sort((a,b)=>a.totalCost-b.totalCost||a.packageCount-b.packageCount)[0];
    const packageCount=chosen.packageCount, tier=chosen.tier, goodsSubtotal=chosen.goodsSubtotal, baseUnits=chosen.baseUnits, extra=chosen.extra, totalCost=chosen.totalCost;
    const warnings = [];
    if (packageCount * unitsPerPackage > need) warnings.push(`Sisa ${Number((baseUnits - need).toFixed(6))} ${targetUnit}`);
    if (packageCount > minimumPackages && tier.tier) warnings.push('Jumlah paket ditambah untuk mencapai harga grosir yang lebih hemat');
    else if (packageCount > minimumPackages || packageCount > need / unitsPerPackage) warnings.push('Jumlah paket dibulatkan ke atas karena MOQ/kelipatan');
    if (shipping > 0 && goodsSubtotal > 0 && shipping / goodsSubtotal >= 0.2) warnings.push('Ongkir ≥20% dari subtotal barang');
    const leadTimeDays = this._num(quote.leadTimeDays, null);
    if (leadTimeDays !== null && leadTimeDays >= 7) warnings.push(`Lead time ${leadTimeDays} hari`);
    if (quote.validUntil && quote.validUntil === today) warnings.push('Penawaran berakhir hari ini');
    if (discount > goodsSubtotal + shipping + extra) warnings.push('Diskon melebihi biaya subtotal; total dibatasi Rp0');
    return {
      eligible: true, quoteId: quote.id, supplierId: quote.supplierId, productId: quote.productId,
      baseUnit: targetUnit, purchaseUnit: valid.purchaseUnit, packageCount,
      unitsPerPackage, totalBaseUnits: baseUnits, requestedBaseUnits: need,
      leftoverBaseUnits: Math.max(0, baseUnits - need), unitPrice: tier.price, tierApplied: !!tier.tier,
      goodsSubtotal, shippingCost: shipping, extraCost: extra, discountAmount: discount, tierMinPackages:tier.tier?Number(tier.tier.minPackages):null,
      totalCost, effectiveUnitCost: baseUnits > 0 ? totalCost / baseUnits : null,
      warnings,
    };
  },
  compare(quotes, product, requiredBaseQty, options = {}) {
    const rows = (Array.isArray(quotes) ? quotes : []).filter(q => q && this._sameId(q.productId, product && product.id));
    const superseded = new Set(rows.filter(q => q.supersedesQuoteId).map(q => String(q.supersedesQuoteId)));
    const active = rows.filter(q => !superseded.has(String(q.id)));
    const targetBaseUnit=String(options.baseUnit||product&&product.satuan||'').trim();
    const excluded = [];
    const ranked = [];
    active.forEach(q => {
      if(Array.isArray(options.supplierIds)&&!options.supplierIds.some(id=>this._sameId(id,q.supplierId))){excluded.push({quoteId:q.id,supplierId:q.supplierId,reason:'Supplier tidak ditemukan di master'});return;}
      if(!targetBaseUnit){excluded.push({quoteId:q.id,supplierId:q.supplierId,reason:'Satuan dasar pembanding belum ditetapkan'});return;}
      const r = this.simulateQuote(q, product, requiredBaseQty, {...options,baseUnit:targetBaseUnit});
      if (r.eligible) ranked.push(r); else excluded.push({ quoteId: q.id, supplierId: q.supplierId, reason: r.reason });
    });
    rows.filter(q => superseded.has(String(q.id))).forEach(q => excluded.push({ quoteId: q.id, supplierId: q.supplierId, reason: 'Digantikan oleh penawaran koreksi baru' }));
    ranked.sort((a, b) => a.totalCost - b.totalCost || a.packageCount - b.packageCount);
    const cheapest = ranked.length ? ranked[0].totalCost : null;
    ranked.forEach(r => { r.differenceFromCheapest = r.totalCost - cheapest; });
    return { productId: product && product.id || null, requiredBaseQty, baseUnit: targetBaseUnit || null, ranked, excluded, winner: ranked[0] || null };
  },
  supplierMetrics(supplierId, purchaseOrders) {
    const orders = (Array.isArray(purchaseOrders) ? purchaseOrders : []).filter(p => p && this._sameId(p.supplierId, supplierId));
    const completed = orders.filter(p => p.status === 'RECEIVED' || Number(p.receivedQty) >= Number(p.qty));
    const reviews = completed.map(p => p.supplierReview).filter(r => r && Number.isFinite(Number(r.qualityRating)) && Number(r.qualityRating) >= 1 && Number(r.qualityRating) <= 5 && Number.isFinite(Number(r.deliveryRating)) && Number(r.deliveryRating) >= 1 && Number(r.deliveryRating) <= 5 && Number.isFinite(Number(r.returnRatePct)) && Number(r.returnRatePct) >= 0 && Number(r.returnRatePct) <= 100);
    if (reviews.length < this.MIN_SUPPLIER_REVIEWS) return { sufficient: false, reviewCount: reviews.length, completedOrders: completed.length, score: null, reason: `Data belum cukup (${reviews.length}/${this.MIN_SUPPLIER_REVIEWS} evaluasi lengkap)` };
    const score = reviews.reduce((sum, r) => sum + Number(r.qualityRating) + Number(r.deliveryRating) + Math.max(0, 5 - Number(r.returnRatePct) / 20), 0) / (reviews.length * 3);
    return { sufficient: true, reviewCount: reviews.length, completedOrders: completed.length, score: Math.round(score * 100) / 100, reason: 'Skor dari kualitas, ketepatan kirim, dan tingkat retur' };
  },
  trend(quotes, baseUnit) {
    const source=Array.isArray(quotes)?quotes:[], superseded=new Set(source.filter(q=>q&&q.supersedesQuoteId).map(q=>String(q.supersedesQuoteId)));
    const rows = source.filter(q => q && !superseded.has(String(q.id)) && (!baseUnit || this._unit(q.baseUnit) === this._unit(baseUnit))).slice().sort((a, b) => String(a.createdAt || '').localeCompare(String(b.createdAt || '')));
    const values = rows.map(q => {
      const price=this._num(q.unitPrice,null), factor=this._num(q.conversionFactor,null), bonus=this._num(q.bonusBaseQtyPerPackage,0);
      return price!==null&&price>0&&factor!==null&&factor>0 ? price/(factor+bonus) : null;
    }).filter(v => v !== null);
    if (!values.length) return { count: 0, min: null, average: null, latest: null, changePct: null };
    const min = values.reduce((a,b)=>Math.min(a,b),Infinity), average = this.roundRupiah(values.reduce((a, b) => a + b, 0) / values.length), latest = values[values.length - 1];
    const previous = values.length > 1 ? values[values.length - 2] : null;
    return { count: values.length, min:this.roundRupiah(min), average, latest:this.roundRupiah(latest), changePct: previous > 0 ? Math.round((latest - previous) / previous * 10000) / 100 : null };
  },
  priceIncreases(quotes, thresholdPct = 10) {
    const rows=Array.isArray(quotes)?quotes:[], superseded=new Set(rows.filter(q=>q&&q.supersedesQuoteId).map(q=>String(q.supersedesQuoteId)));
    const groups=new Map();
    rows.forEach(q=>{if(!q||superseded.has(String(q.id))||!q.productId||!q.supplierId||!(this._num(q.conversionFactor,null)>0)||!(this._num(q.unitPrice,null)>0))return;const key=[q.productId,q.supplierId,this._unit(q.baseUnit),this._unit(q.purchaseUnit),this._num(q.conversionFactor,null),this._num(q.bonusBaseQtyPerPackage,0)].join('|');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);});
    const out=[];groups.forEach(group=>{group.sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));if(group.length<2)return;const prev=group[group.length-2],latest=group[group.length-1],a=this._num(prev.unitPrice,null),b=this._num(latest.unitPrice,null);if(!(a>0)||!(b>a))return;const pct=(b-a)/a*100;if(pct>=thresholdPct)out.push({quoteId:latest.id,productId:latest.productId,supplierId:latest.supplierId,previousPrice:a,currentPrice:b,increasePct:Math.round(pct*100)/100});});
    return out;
  },
  priceAnomalies(quotes, thresholdPct = 30, minHistory = 3) {
    const source=Array.isArray(quotes)?quotes:[], superseded=new Set(source.filter(q=>q&&q.supersedesQuoteId).map(q=>String(q.supersedesQuoteId)));
    const rows = source.filter(q=>q&&!superseded.has(String(q.id)));
    const groups = new Map();
    rows.forEach(q => {
      if(!q||!q.productId||!q.supplierId)return;
      const factor=this._num(q.conversionFactor,null),price=this._num(q.unitPrice,null);
      if(!(factor>0)||!(price>0))return;
      const key=[q.productId,q.supplierId,this._unit(q.baseUnit),this._unit(q.purchaseUnit),factor,this._num(q.bonusBaseQtyPerPackage,0)].join('|');
      if(!groups.has(key))groups.set(key,[]);groups.get(key).push(q);
    });
    const out=[];
    groups.forEach(group=>{
      group.sort((a,b)=>String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
      if(group.length<=minHistory)return;
      const current=group[group.length-1], prior=group.slice(0,-1).map(q=>Number(q.unitPrice)/(Number(q.conversionFactor)+Number(q.bonusBaseQtyPerPackage||0))).filter(Number.isFinite).sort((a,b)=>a-b); // S2924: penyebut sama dgn nilai terkini (faktor+bonus); dulu bonus>0 membuat deviasi palsu
      if(prior.length<minHistory)return;
      const mid=Math.floor(prior.length/2),median=prior.length%2?prior[mid]:(prior[mid-1]+prior[mid])/2;
      const value=Number(current.unitPrice)/(Number(current.conversionFactor)+Number(current.bonusBaseQtyPerPackage||0)),deviation=median>0?(value-median)/median*100:0;
      if(Math.abs(deviation)>=thresholdPct)out.push({quoteId:current.id,productId:current.productId,supplierId:current.supplierId,normalizedPrice:this.roundRupiah(value),historicalMedian:this.roundRupiah(median),deviationPct:Math.round(deviation*100)/100,thresholdPct});
    });
    return out;
  },
  // ===== S2924: harga REAL dari pembelian stok per supplier =====
  // Dulu compare() hanya membaca D.purchaseQuotes (penawaran manual). Pembelian yang benar-benar terjadi
  // (transaksi "Tambah ke Stok Shop" -> tx.stockItems[{productId,qty,hargaBeli,produsenId}] dan penerimaan PO
  // -> po.receipts[]) tidak ikut, jadi pembanding kosong walau riwayat belanja ada; product.hargaByProdusen
  // hanya menyimpan harga TERAKHIR tanpa tanggal/riwayat. Fungsi di bawah murni (tidak membaca D, tidak menulis
  // data) dan tidak menebak: catatan tanpa supplier/harga/tanggal valid dikeluarkan dengan alasan eksplisit.
  _day(value) { return String(value || '').slice(0, 10); },
  _daysBetween(from, to) {
    const a = Date.parse(this._day(from) + 'T00:00:00'), b = Date.parse(this._day(to) + 'T00:00:00');
    return Number.isFinite(a) && Number.isFinite(b) ? Math.floor((b - a) / 86400000) : null;
  },
  realPurchases(transactions, purchaseOrders, product) {
    const observations = [], excluded = [];
    if (!product || product.id === undefined || product.id === null) return { observations, excluded };
    const pid = String(product.id);
    const dateOk = d => /^\d{4}-\d{2}-\d{2}$/.test(d) && Number.isFinite(Date.parse(d + 'T00:00:00'));
    const merged = new Map();
    (Array.isArray(transactions) ? transactions : []).forEach((tx, txIndex) => {
      // tx penerimaan PO (shopPurchaseId) tidak dihitung dari sini: harganya diambil dari po.receipts agar tidak dobel.
      if (!tx || tx.type !== 'expense' || tx.shopPurchaseId) return;
      const all = Array.isArray(tx.stockItems) ? tx.stockItems.filter(Boolean) : [];
      const mine = all.filter(si => si.productId !== undefined && si.productId !== null && String(si.productId) === pid);
      const date = this._day(tx.date);
      if (!mine.length) {
        if (!all.length && tx.stockProductId !== undefined && String(tx.stockProductId) === pid && Number(tx.stockQty) > 0) {
          excluded.push({ source: 'stok', refId: tx.id, date, supplierId: tx.produsenId ? String(tx.produsenId) : '', reason: 'Transaksi format lama: tidak ada rincian harga per barang (harga tidak ditebak dari total)' });
        }
        return;
      }
      const detailTotal = all.reduce((sum, si) => sum + (Number(si.qty) || 0) * (Number(si.hargaBeli) || 0), 0);
      const gap = Number.isFinite(Number(tx.amount)) ? Math.round(Number(tx.amount) - detailTotal) : 0;
      mine.forEach(si => {
        const qty = Number(si.qty), price = Number(si.hargaBeli), supplierId = si.produsenId ? String(si.produsenId) : '';
        const ref = { source: 'stok', refId: tx.id, date, supplierId };
        if (!dateOk(date)) { excluded.push({ ...ref, reason: 'Tanggal pembelian tidak valid' }); return; }
        if (!(qty > 0) || !(price > 0)) { excluded.push({ ...ref, reason: 'Jumlah atau harga beli tidak valid' }); return; }
        if (!supplierId) { excluded.push({ ...ref, reason: 'Supplier tidak tercatat pada pembelian ini' }); return; }
        // Baris ganda produk+supplier dalam satu transaksi digabung (rata-rata tertimbang) supaya jadi 1 pembelian.
        const key = String(tx.id !== undefined ? tx.id : 'i' + txIndex) + '|' + supplierId;
        const cur = merged.get(key) || { ...ref, qty: 0, cost: 0, order: txIndex, gap };
        cur.qty += qty; cur.cost += qty * price; merged.set(key, cur);
      });
    });
    merged.forEach(m => {
      const warnings = [];
      if (m.gap !== 0) warnings.push(`Total transaksi berbeda Rp${Math.abs(m.gap).toLocaleString('id-ID')} ${m.gap > 0 ? 'lebih besar' : 'lebih kecil'} dari jumlah rincian barang`);
      observations.push({ source: 'stok', refId: m.refId, date: m.date, supplierId: m.supplierId, qty: m.qty, unitCost: this.roundRupiah(m.cost / m.qty), warnings, order: m.order });
    });
    (Array.isArray(purchaseOrders) ? purchaseOrders : []).forEach((po, poIndex) => {
      if (!po || po.productId === undefined || po.productId === null || String(po.productId) !== pid) return;
      (Array.isArray(po.receipts) ? po.receipts : []).filter(r => r && Number(r.qty) > 0).forEach(r => {
        const supplierId = po.supplierId ? String(po.supplierId) : '';
        const date = this._day(r.date || po.receivedDate || po.createdDate);
        const amount = Number(r.amount), unit = amount > 0 ? amount / Number(r.qty) : Number(r.unitCost);
        const ref = { source: 'po', refId: po.id, date, supplierId };
        if (!dateOk(date)) { excluded.push({ ...ref, reason: 'Tanggal penerimaan PO tidak valid' }); return; }
        if (!supplierId) { excluded.push({ ...ref, reason: 'Supplier tidak tercatat pada PO ini' }); return; }
        if (!(unit > 0) || !Number.isFinite(unit)) { excluded.push({ ...ref, reason: 'Biaya penerimaan PO tidak valid' }); return; }
        observations.push({ ...ref, qty: Number(r.qty), unitCost: this.roundRupiah(unit), warnings: [], order: 1000000 + poIndex });
      });
    });
    observations.sort((a, b) => String(a.date).localeCompare(String(b.date)) || a.order - b.order);
    return { observations, excluded };
  },
  compareReal(observations, product, options = {}) {
    const need = this._num(options.requiredQty, 1);
    const today = this._day(options.today) || new Date().toISOString().slice(0, 10);
    const staleDays = this._num(options.staleDays, 90);
    const masterPrices = options.masterPrices || (product && product.hargaByProdusen) || {};
    const bySupplier = new Map();
    (Array.isArray(observations) ? observations : []).forEach(o => {
      if (!o || !o.supplierId || !(Number(o.unitCost) > 0) || !(Number(o.qty) > 0)) return;
      const k = String(o.supplierId); if (!bySupplier.has(k)) bySupplier.set(k, []); bySupplier.get(k).push(o);
    });
    const ranked = [], excluded = [];
    bySupplier.forEach((list, supplierId) => {
      if (Array.isArray(options.supplierIds) && !options.supplierIds.some(id => this._sameId(id, supplierId))) { excluded.push({ supplierId, reason: 'Supplier tidak ditemukan di master' }); return; }
      const last = list[list.length - 1], prev = list.length > 1 ? list[list.length - 2] : null;
      const totalQty = list.reduce((s, o) => s + Number(o.qty), 0);
      const weightedAvg = this.roundRupiah(list.reduce((s, o) => s + Number(o.qty) * Number(o.unitCost), 0) / totalQty);
      const ageDays = this._daysBetween(last.date, today);
      const stale = ageDays !== null && ageDays >= staleDays;
      const warnings = [];
      if (stale) warnings.push(`Pembelian terakhir ${ageDays} hari lalu; harga mungkin sudah berubah`);
      (last.warnings || []).forEach(w => warnings.push(w));
      const master = masterPrices[supplierId];
      if (master !== undefined && master !== null && master !== '' && Number.isFinite(Number(master)) && Number(master) !== Number(last.unitCost)) warnings.push(`Harga master supplier Rp${Number(master).toLocaleString('id-ID')} berbeda dari pembelian terakhir`);
      ranked.push({
        supplierId, purchaseCount: list.length, totalQty, weightedAvg,
        minUnitCost: Math.min(...list.map(o => Number(o.unitCost))), maxUnitCost: Math.max(...list.map(o => Number(o.unitCost))),
        lastDate: last.date, lastUnitCost: Number(last.unitCost), lastQty: Number(last.qty), lastSource: last.source, lastRefId: last.refId,
        previousUnitCost: prev ? Number(prev.unitCost) : null,
        changePct: prev && Number(prev.unitCost) > 0 ? Math.round((Number(last.unitCost) - Number(prev.unitCost)) / Number(prev.unitCost) * 10000) / 100 : null,
        ageDays, stale, totalCost: this.roundRupiah(Number(last.unitCost) * (need > 0 ? need : 1)), warnings,
      });
    });
    // Urut: harga pembelian terakhir termurah (harga yang paling mungkin berlaku sekarang), lalu rata-rata, lalu yang terbaru.
    ranked.sort((a, b) => a.lastUnitCost - b.lastUnitCost || a.weightedAvg - b.weightedAvg || String(b.lastDate).localeCompare(String(a.lastDate)));
    const cheapest = ranked.length ? ranked[0].totalCost : null;
    ranked.forEach(r => { r.differenceFromCheapest = r.totalCost - cheapest; });
    return { productId: product && product.id !== undefined ? product.id : null, requiredQty: need > 0 ? need : 1, ranked, excluded, winner: ranked[0] || null };
  },
  // ===== S3102: tabel harga kulak SEMUA supplier untuk satu barang (SSOT untuk Banding Kulak + Papan Harga) =====
  // Murni: tidak membaca D, tidak menulis data. Sumber harga per supplier, prioritas turun:
  //  1) pembelian nyata terakhir (stok/PO), 2) harga master supplier (product.hargaByProdusen / "Atur Harga"),
  //  3) harga beli produk bila supplier itu adalah supplier utama produk (product.produsenId + hargaBeli).
  // Supplier tanpa harga dari ketiganya TIDAK dibuang: dikembalikan di noPrice agar tampil sebagai "belum ada harga".
  priceTable(product, suppliers, transactions, purchaseOrders, options = {}) {
    const sup = (Array.isArray(suppliers) ? suppliers : []).filter(s => s && s.id !== undefined && s.id !== null);
    const empty = { productId: product && product.id !== undefined ? product.id : null, rows: [], noPrice: sup.map(s => String(s.id)), skipped: [], best: null };
    if (!product || product.id === undefined || product.id === null) return empty;
    const today = this._day(options.today) || new Date().toISOString().slice(0, 10);
    const real = this.realPurchases(transactions, purchaseOrders, product);
    const cmp = this.compareReal(real.observations, product, { requiredQty: 1, today, supplierIds: sup.map(s => s.id) });
    const master = (product.hargaByProdusen && typeof product.hargaByProdusen === 'object') ? product.hargaByProdusen : {};
    const defaultSup = product.produsenId !== undefined && product.produsenId !== null && product.produsenId !== '' ? String(product.produsenId) : '';
    const defaultPrice = Number(product.hargaBeli);
    const rows = [], noPrice = [];
    sup.forEach(s => {
      const id = String(s.id);
      const r = cmp.ranked.find(x => String(x.supplierId) === id);
      const m = Number(master[id]);
      const mOk = master[id] !== undefined && master[id] !== null && master[id] !== '' && Number.isFinite(m) && m > 0;
      if (r) rows.push({ supplierId: id, price: r.lastUnitCost, source: 'real', master: mOk ? m : null, r });
      else if (mOk) rows.push({ supplierId: id, price: m, source: 'master', master: m, r: null });
      else if (defaultSup && defaultSup === id && Number.isFinite(defaultPrice) && defaultPrice > 0) rows.push({ supplierId: id, price: defaultPrice, source: 'produk', master: null, r: null });
      else noPrice.push(id);
    });
    rows.sort((a, b) => a.price - b.price);
    const lowest = rows.length ? rows[0].price : null;
    rows.forEach((row, i) => { row.rank = i + 1; row.best = row.price === lowest; row.diff = row.price - lowest; });
    return { productId: product.id, rows, noPrice, skipped: real.excluded.concat(cmp.excluded), best: rows[0] || null };
  },
  realPriceIncreases(transactions, purchaseOrders, products, thresholdPct = 10, options = {}) {
    const out = [];
    (Array.isArray(products) ? products : []).forEach(product => {
      const bySupplier = new Map();
      this.realPurchases(transactions, purchaseOrders, product).observations.forEach(o => { if (!bySupplier.has(o.supplierId)) bySupplier.set(o.supplierId, []); bySupplier.get(o.supplierId).push(o); });
      bySupplier.forEach((list, supplierId) => {
        if (Array.isArray(options.supplierIds) && !options.supplierIds.some(id => this._sameId(id, supplierId))) return;
        if (list.length < 2) return;
        const prev = list[list.length - 2], last = list[list.length - 1];
        if (!(prev.unitCost > 0) || !(last.unitCost > prev.unitCost)) return;
        const pct = (last.unitCost - prev.unitCost) / prev.unitCost * 100;
        if (pct >= thresholdPct) out.push({ productId: product.id, supplierId, previousPrice: prev.unitCost, currentPrice: last.unitCost, previousDate: prev.date, currentDate: last.date, increasePct: Math.round(pct * 100) / 100, source: 'real' });
      });
    });
    return out;
  },
};
