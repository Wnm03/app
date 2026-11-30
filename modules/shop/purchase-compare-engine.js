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
      const current=group[group.length-1], prior=group.slice(0,-1).map(q=>Number(q.unitPrice)/Number(q.conversionFactor)).filter(Number.isFinite).sort((a,b)=>a-b);
      if(prior.length<minHistory)return;
      const mid=Math.floor(prior.length/2),median=prior.length%2?prior[mid]:(prior[mid-1]+prior[mid])/2;
      const value=Number(current.unitPrice)/(Number(current.conversionFactor)+Number(current.bonusBaseQtyPerPackage||0)),deviation=median>0?(value-median)/median*100:0;
      if(Math.abs(deviation)>=thresholdPct)out.push({quoteId:current.id,productId:current.productId,supplierId:current.supplierId,normalizedPrice:this.roundRupiah(value),historicalMedian:this.roundRupiah(median),deviationPct:Math.round(deviation*100)/100,thresholdPct});
    });
    return out;
  },
};
