// S3408 (P0 Shop): HPP rata-rata tertimbang + landed cost, dan kanal/biaya/pajak/settlement penjualan.
// Semua aditif: tanpa isian kanal/biaya, record & laba penjualan sama persis seperti sebelumnya.
const ShopHPP = {
  _r(v) { return Math.round(v * 100) / 100; },
  // hppAvg hanya berlaku selama hargaBeli belum diubah manual/impor (hppRef = hargaBeli saat dihitung).
  unit(p) {
    if (!p) return 0;
    const avg = Number(p.hppAvg);
    if (avg > 0 && Number(p.hppRef) === Number(p.hargaBeli || 0)) return avg;
    return Number(p.hargaBeli) || 0;
  },
  before(p) { return { stock: Math.max(0, Number(p && p.stock) || 0), avg: ShopHPP.unit(p) }; },
  // Dipanggil SESUDAH stok & hargaBeli diperbarui; snap diambil sebelum penerimaan.
  after(p, snap, qty, landedUnit) {
    const q = Number(qty), c = Number(landedUnit);
    if (!p || !snap || !(q > 0)) return;
    let avg = snap.avg;
    if (c > 0) avg = (snap.stock > 0 && snap.avg > 0) ? (snap.stock * snap.avg + q * c) / (snap.stock + q) : c;
    if (!(avg > 0)) return;
    p.hppAvg = ShopHPP._r(avg);
    p.hppRef = Number(p.hargaBeli || 0);
  },
  // Kebalikan after(): dipanggil SEBELUM stok dikurangi saat penerimaan dibatalkan/diganti.
  unreceive(p, qty, landedUnit) {
    const q = Number(qty), c = Number(landedUnit), s = Number(p && p.stock) || 0, avg = ShopHPP.unit(p);
    if (!p || !(p.hppAvg > 0) || !(q > 0) || !(c > 0) || !(s - q > 0)) return;
    const next = (avg * s - q * c) / (s - q);
    if (next > 0) { p.hppAvg = ShopHPP._r(next); p.hppRef = Number(p.hargaBeli || 0); }
  },
  // Ongkos angkut total dibagi ke tiap baris sebanding nilai belinya -> biaya per pcs sudah termasuk angkut.
  landedUnits(cart, freight) {
    const f = Math.max(0, Number(freight) || 0);
    const rows = cart || [];
    const value = rows.reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.hargaBeli) || 0), 0);
    return rows.map((it) => {
      const hb = Number(it.hargaBeli) || 0;
      return (hb > 0 && f > 0 && value > 0) ? ShopHPP._r(hb + f * hb / value) : hb;
    });
  },
  // Field ongkos angkut di bawah keranjang Stok Masuk (modal Transaksi).
  mountFreight() {
    try {
      const list = document.getElementById('txShopStockCartList');
      if (!list || !list.after || document.getElementById('txShopStockAngkut')) return;
      const box = document.createElement('div');
      box.className = 'fg';
      box.innerHTML = '<label class="fl" for="txShopStockAngkut">Ongkos angkut total (Rp, masuk HPP)</label><input type="number" min="0" inputmode="numeric" class="fi" id="txShopStockAngkut" placeholder="0">';
      list.after(box);
      box.addEventListener('input', () => { if (typeof syncTxShopStockAmt === 'function') syncTxShopStockAmt(); });
    } catch (e) { void e; }
  },
  freight() {
    const el = typeof document !== 'undefined' ? document.getElementById('txShopStockAngkut') : null;
    return el ? Math.max(0, Number(el.value) || 0) : 0;
  },
  setFreight(items) {
    ShopHPP.mountFreight();
    const el = document.getElementById('txShopStockAngkut');
    if (!el) return;
    const f = Math.round((items || []).reduce((s, i) => s + Math.max(0, (Number(i.landedUnit) || 0) - (Number(i.hargaBeli) || 0)) * (Number(i.qty) || 0), 0));
    el.value = f > 0 ? f : '';
  },
  _missing(it) { return !!it && !!it.productId && !(it.unitCost !== null && it.unitCost !== undefined && Number.isFinite(Number(it.unitCost))); },
  backfillCandidates() {
    const out = [];
    (D.cobek || []).forEach((sale) => (sale.items || []).forEach((it) => {
      if (!ShopHPP._missing(it)) return;
      const cost = ShopHPP.unit((D.products || []).find((p) => p.id === it.productId));
      if (cost > 0) out.push({ sale, it, cost });
    }));
    return out;
  },
  // Isi HPP transaksi lama dengan harga modal SEKARANG (perkiraan, ditandai). Laba tersimpan tidak diubah.
  applyBackfill() {
    const rows = ShopHPP.backfillCandidates();
    const snap = JSON.stringify(D.cobek || []);
    rows.forEach(({ it, cost }) => { it.unitCost = cost; it.cogs = cost * (Number(it.qty) || 0); it.costBasis = 'ESTIMATE_BACKFILL'; });
    rows.forEach(({ sale }) => {
      if (sale.items.every((i) => Number.isFinite(i.cogs))) sale.totalCogs = sale.items.reduce((s, i) => s + i.cogs, 0);
    });
    if (rows.length && typeof save === 'function' && save() === false) { D.cobek = JSON.parse(snap); return -1; }
    return rows.length;
  },
  async confirmBackfill() {
    const n = ShopHPP.backfillCandidates().length;
    if (!n) return;
    const msg = 'Isi HPP ' + n + ' item transaksi lama memakai harga modal SEKARANG (perkiraan)? Laba yang sudah tersimpan tidak diubah.';
    if (typeof askConfirm !== 'function' || !(await askConfirm(msg))) return;
    const r = ShopHPP.applyBackfill();
    if (typeof toast === 'function') toast(r < 0 ? '⚠️ Gagal menyimpan, HPP tidak diubah' : '✅ HPP ' + r + ' item diisi (perkiraan)');
    ShopHPP.mountBackfill();
  },
  mountBackfill() {
    try {
      const card = document.getElementById('kasirDailyRecapCard');
      if (!card || !card.appendChild) return;
      let btn = document.getElementById('shopHppBackfillBtn');
      const n = ShopHPP.backfillCandidates().length;
      if (!n) { if (btn) btn.remove(); return; }
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button'; btn.id = 'shopHppBackfillBtn'; btn.className = 'btn btn-ghost btn-sm u-mt8';
        btn.addEventListener('click', () => ShopHPP.confirmBackfill());
        card.appendChild(btn);
      }
      btn.textContent = 'Isi HPP transaksi lama (' + n + ' item)';
    } catch (e) { void e; }
  },
};

const ShopChannel = {
  CHANNELS: { offline: 'Offline', shopee: 'Shopee', tokopedia: 'Tokopedia', tiktok: 'TikTok Shop', lainnya: 'Lainnya' },
  FIELDS: [
    ['adminPct', 'Admin marketplace (%)'], ['adminFixed', 'Biaya tetap (Rp)'],
    ['paymentPct', 'Biaya pembayaran (%)'], ['shipSubsidy', 'Subsidi ongkir (Rp)'],
    ['packaging', 'Kemasan & lainnya (Rp)'], ['taxExpense', 'Pajak beban (Rp)'],
    ['taxWithheld', 'Pajak dipungut (Rp)'], ['settlement', 'Dana cair / settlement (Rp)'],
  ],
  _num(v) {
    if (v === null || v === undefined || v === '') return null;
    const x = Number(v);
    return Number.isFinite(x) && x >= 0 ? x : null;
  },
  // Kosong = belum diketahui (tidak disimpan sebagai 0).
  normalize(input) {
    const i = input || {};
    const out = { channel: ShopChannel.CHANNELS[i.channel] ? i.channel : 'offline', values: {} };
    ShopChannel.FIELDS.forEach(([k]) => {
      let v = ShopChannel._num(i[k]);
      if (v !== null && /Pct$/.test(k)) v = Math.min(100, v);
      if (v !== null) out.values[k] = v;
    });
    return out;
  },
  isEmpty(n) { return n.channel === 'offline' && !Object.keys(n.values).length; },
  calc(input, { subtotal, diskon, cogs }) {
    const n = ShopChannel.normalize(input), v = n.values;
    const gross = Math.max(0, Number(subtotal) || 0);
    const disc = Math.min(Math.max(0, Number(diskon) || 0), gross);
    const net = gross - disc;
    const has = (k) => (v[k] === undefined ? null : v[k]);
    let marketplaceFee = null, paymentFee = null;
    const a = (typeof ProfitEngine !== 'undefined' && ProfitEngine.analyzeSale) ? ProfitEngine.analyzeSale({
      qty: 1, sellingPrice: gross, unitCost: Math.max(0, Number(cogs) || 0), sellerDiscount: disc,
      marketplaceFeePct: has('adminPct'), marketplaceFixedFee: has('adminFixed'), paymentFeePct: has('paymentPct'),
      sellerShippingSubsidy: has('shipSubsidy'), packagingCost: has('packaging'),
      taxExpense: has('taxExpense'), taxWithheld: has('taxWithheld'),
    }) : null;
    if (a && a.ok) { marketplaceFee = a.marketplaceFee; paymentFee = a.paymentFee; } else {
      if (has('adminPct') !== null) marketplaceFee = net * v.adminPct / 100;
      if (has('paymentPct') !== null) paymentFee = net * v.paymentPct / 100;
    }
    marketplaceFee = marketplaceFee === null ? null : Math.round(marketplaceFee);
    paymentFee = paymentFee === null ? null : Math.round(paymentFee);
    const payout = (marketplaceFee || 0) + (v.adminFixed || 0) + (paymentFee || 0) + (v.shipSubsidy || 0);
    const feeTotal = payout + (v.packaging || 0);
    return {
      channel: n.channel, values: v,
      fees: Object.assign({}, v, { marketplaceFee, paymentFee, total: feeTotal }),
      tax: { expense: has('taxExpense'), withheld: has('taxWithheld') },
      settlement: { amount: has('settlement'), estimate: Math.max(0, net - payout - (v.taxWithheld || 0)) },
      deduction: feeTotal + (v.taxExpense || 0),
    };
  },
  // Satu-satunya penulis field kanal pada record D.cobek. input undefined/null = pakai isian tersimpan (edit dari jalur lain).
  apply(sale, input) {
    if (!sale) return;
    const stored = sale.channel ? Object.assign({ channel: sale.channel }, sale.channelInput) : null;
    const src = input || stored;
    if (!src) return;
    const gross = (Number(sale.subtotal) || 0) - Math.min(Math.max(0, Number(sale.diskon) || 0), Number(sale.subtotal) || 0);
    if (ShopChannel.isEmpty(ShopChannel.normalize(src))) {
      if (!stored) return;
      ['channel', 'channelInput', 'fees', 'tax', 'settlement', 'grossProfit'].forEach((k) => delete sale[k]);
      sale.profit = gross - (Number(sale.totalCogs) || 0);
      return;
    }
    const c = ShopChannel.calc(src, { subtotal: sale.subtotal, diskon: sale.diskon, cogs: sale.totalCogs });
    const paid = sale.settlement && sale.settlement.paidAt ? sale.settlement : null;
    Object.assign(sale, { channel: c.channel, channelInput: c.values, fees: c.fees, tax: c.tax, settlement: c.settlement });
    sale.grossProfit = gross - (Number(sale.totalCogs) || 0);
    sale.profit = sale.grossProfit - c.deduction;
    if (paid && typeof ShopPayout !== 'undefined') { paid.profitBefore = sale.profit; sale.settlement = paid; ShopPayout.applyActual(sale); }
  },
  _el(prefix, key) { return document.getElementById(prefix + 'Ch_' + key); },
  // Panel disisipkan sesudah field DP (prefix 'kasir' atau 'o'); tidak mengubah HTML/modal statis.
  mount(prefix, onChange) {
    try {
      const anchor = document.getElementById(prefix + 'DP');
      const group = anchor && anchor.closest && anchor.closest('.fg');
      if (!group || !group.after || document.getElementById(prefix + 'ChWrap')) return;
      const box = document.createElement('details');
      box.id = prefix + 'ChWrap'; box.className = 'fg';
      box.innerHTML = '<summary class="u-fw700 u-fs12">Kanal & biaya marketplace</summary>'
        + '<div class="fg u-mt8"><label class="fl" for="' + prefix + 'Ch_channel">Kanal</label><select class="fs" id="' + prefix + 'Ch_channel">'
        + Object.entries(ShopChannel.CHANNELS).map(([k, l]) => '<option value="' + k + '">' + l + '</option>').join('')
        + '</select></div><div class="u-grid2">'
        + ShopChannel.FIELDS.map(([k, l]) => '<div class="fg"><label class="fl" for="' + prefix + 'Ch_' + k + '">' + l + '</label><input type="number" min="0" inputmode="decimal" class="fi" id="' + prefix + 'Ch_' + k + '"></div>').join('')
        + '</div><button type="button" class="btn btn-ghost btn-sm" data-preset="1">Simpan sebagai preset kanal ini</button>'
        + '<div class="u-fs11 u-t2 u-mt8">Selain Offline: DP kosong = dana masuk Piutang sampai pencairan dicatat.</div>';
      group.after(box);
      box.addEventListener('change', (e) => { if (e.target && e.target.id === prefix + 'Ch_channel' && typeof ShopPreset !== 'undefined') ShopPreset.applyTo(prefix); });
      const pb = box.querySelector && box.querySelector('[data-preset]');
      if (pb) pb.addEventListener('click', () => { const i = ShopChannel.read(prefix); if (!i || i.channel === 'offline') { toast('⚠️ Pilih kanal dulu'); return; } toast(ShopPreset.set(i) ? '✅ Preset tersimpan' : '⚠️ Preset gagal disimpan'); });
      box.addEventListener('input', onChange);
      box.addEventListener('change', onChange);
    } catch (e) { void e; }
  },
  read(prefix) {
    try {
      const ch = ShopChannel._el(prefix, 'channel');
      if (!ch) return null;
      const out = { channel: ch.value || 'offline' };
      ShopChannel.FIELDS.forEach(([k]) => { const el = ShopChannel._el(prefix, k); out[k] = el ? el.value : ''; });
      return out;
    } catch (e) { return null; }
  },
  fill(prefix, sale) {
    try {
      const ch = ShopChannel._el(prefix, 'channel');
      if (!ch) return;
      ch.value = (sale && sale.channel) || 'offline';
      const v = (sale && sale.channelInput) || {};
      ShopChannel.FIELDS.forEach(([k]) => { const el = ShopChannel._el(prefix, k); if (el) el.value = v[k] === undefined ? '' : v[k]; });
      const box = document.getElementById(prefix + 'ChWrap');
      if (box) box.open = !!(sale && sale.channel);
    } catch (e) { void e; }
  },
  preview(prefix, baseProfit, subtotal, diskon, cogs) {
    const input = ShopChannel.read(prefix);
    if (!input || ShopChannel.isEmpty(ShopChannel.normalize(input))) return baseProfit;
    return baseProfit - ShopChannel.calc(input, { subtotal, diskon, cogs }).deduction;
  },
};
if (typeof window !== 'undefined') { window.ShopHPP = ShopHPP; window.ShopChannel = ShopChannel; }
