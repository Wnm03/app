// modules/shop/delivery-plan-ui.js — Delivery Plan UI (Sesi 203, Continue).
//
// Menutup gap yang dicatat di trip-engine.js ("Belum digunakan UI. Belum
// dihubungkan ke Shop.") & shop-business-engine-presenter.js ("TripEngine
// tidak dipakai di sini ... dipakai langsung di form Order/Kasir sesuai
// desain aslinya"). File ini murni presenter: 100% REUSE TripEngine (S198,
// modules/shop/trip-engine.js) yang sendiri delegasi PERSIS ke
// calculateSmartDelivery()/weightCalculator()/volumeCalculator() (sudah ada
// sejak Sesi 3-6). TIDAK ADA rumus baru, TIDAK menulis ke D, TIDAK memanggil
// save() — murni baca D.products/D.produsen/D.vehicles (read-only, sama
// kontrak fungsi yang di-reuse) & render ke #deliveryPlanModal (modals.js).
//
// Dipanggil dari tombol "🚚 Rencana Pengiriman" di orderModal
// (modules/shared/modals.js) lewat data-action="DeliveryPlanUI.open".
const DeliveryPlanUI = {
  metode: 'antar',

  _money(n) {
    return (typeof fmt === 'function') ? fmt(n) : ('Rp ' + Math.round(n || 0));
  },

  // open(prefill) — isi semua <select> dari D (produk/produsen/kendaraan),
  // reset form ke default, lalu buka modal & hitung sekali. `prefill`
  // opsional {productId,qty} (S206, Business Flow Purchase->Trip wiring)
  // — kalau dikasih & productId ada di daftar produk, dropdown produk &
  // qty langsung diisi dari situ (dipakai APA ADANYA, 0 recompute) —
  // TIDAK memanggil open() tanpa argumen, dipakai APA ADANYA, TIDAK ada
  // perubahan perilaku kalau dipanggil tanpa argumen (semua pemanggil
  // lama tetap sama persis).
  open(prefill) {
    const prodSel = document.getElementById('dpProduct');
    if (prodSel) {
      prodSel.innerHTML = (D.products || [])
        .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)}</option>`)
        .join('');
    }
    const produsenSel = document.getElementById('dpProdusen');
    if (produsenSel) {
      produsenSel.innerHTML = '<option value="">— Tanpa produsen —</option>'
        + (D.produsen || []).map((pr) => `<option value="${escapeHtml(pr.id)}">${escapeHtml(pr.name)}</option>`).join('');
    }
    const vehSel = document.getElementById('dpVehicle');
    if (vehSel) {
      vehSel.innerHTML = '<option value="">— Tanpa kendaraan —</option>'
        + (D.vehicles || []).map((v) => `<option value="${escapeHtml(v.id)}">${v.emoji || ''} ${escapeHtml(v.name)}</option>`).join('');
    }
    const qtyEl = document.getElementById('dpQty');
    if (qtyEl) qtyEl.value = 1;
    ['dpUnitCost', 'dpSellingPrice', 'dpDeliveryCost', 'dpSellerDiscount', 'dpMarketplaceFeePct', 'dpMarketplaceFixedFee', 'dpPaymentFeePct',
      'dpSellerShippingSubsidy', 'dpOtherSellingCost', 'dpTaxExpense', 'dpTaxWithheld'].forEach((id) => {
      const el = document.getElementById(id); if (el) el.value = '';
    });
    const taxStatus = document.getElementById('dpTaxStatus'); if (taxStatus) taxStatus.value = 'UNKNOWN';
    this.metode = 'antar';
    const aiBox = document.getElementById('dpAiBox');
    if (aiBox) { aiBox.classList.add('u-dnone'); aiBox.innerHTML = ''; }
    if (prefill && prefill.productId && prodSel) {
      const exists = (D.products || []).some((p) => p.id === prefill.productId);
      if (exists) {
        prodSel.value = prefill.productId;
        if (qtyEl && prefill.qty > 0) qtyEl.value = prefill.qty;
      }
    }
    this.onProductChange();
    openModal('deliveryPlanModal');
  },

  // onProductChange() — kalau produk pilihan punya produsenId bawaan
  // (D.products[].produsenId, sama field yg dipakai productModal), auto-
  // pilih produsen itu di dropdown supaya km/biaya bisa terisi dari
  // preferensi produsen (S6, OngkirCalc.prefillFromProdusen pola serupa).
  onProductChange() {
    const prodSel = document.getElementById('dpProduct');
    const produsenSel = document.getElementById('dpProdusen');
    if (prodSel && produsenSel) {
      const product = (D.products || []).find((p) => p.id === prodSel.value);
      // S18-SHOP-07: produk tanpa produsen harus mengosongkan dropdown, bukan mewarisi produsen produk sebelumnya.
      produsenSel.value = (product && product.produsenId) || '';
    }
    this.calc();
  },

  // setMetode(v, el) — toggle chip aktif + tampilkan/sembunyikan Etape 2
  // (Pekalongan -> Rumah Konsumen), pola SAMA PERSIS OngkirCalc.setMetode
  // (productModal, cobek-etalase.js/modals.js) supaya konsisten UX.
  setMetode(v, el) {
    this.metode = v;
    const wrap = document.getElementById('dpMetodeToggle');
    if (wrap) Array.from(wrap.children).forEach((b) => b.classList.remove('active'));
    if (el) el.classList.add('active');
    const etape2 = document.getElementById('dpEtape2Fields');
    if (etape2) etape2.style.display = (v === 'ambil') ? 'none' : '';
    this.calc();
  },

  // _money / _val — nilai null = "belum diisi" (bukan Rp0); 0 eksplisit tetap Rp0.
  _val(v) {
    return (v === null || v === undefined) ? '<i>belum diisi</i>' : this._money(v);
  },

  // _renderNetProfit(productId, qty, deliveryPlan) — simulasi biaya/laba
  // bersih lewat engine tunggal ProfitEngine.analyzeSale(). Semua kolom
  // opsional: kosong dikirim sebagai undefined (tidak pernah jadi 0).
  _renderNetProfit(productId, qty, deliveryPlan) {
    const netBox = document.getElementById('dpNetProfitBox');
    if (!netBox) return;
    if (typeof ProfitEngine === 'undefined' || typeof ProfitEngine.analyzeSale !== 'function') {
      netBox.innerHTML = 'Analisis laba bersih belum tersedia.';
      return;
    }
    const read = (id) => {
      const el = document.getElementById(id);
      if (!el || el.value === '') return undefined;
      const n = Number(el.value);
      return Number.isFinite(n) ? n : undefined;
    };
    const analysis = ProfitEngine.analyzeSale({
      productId, qty, unitCost: read('dpUnitCost'), deliveryPlan,
      sellingPrice: read('dpSellingPrice'), deliveryCost: read('dpDeliveryCost'),
      sellerDiscount: read('dpSellerDiscount'),
      marketplaceFeePct: read('dpMarketplaceFeePct'),
      marketplaceFixedFee: read('dpMarketplaceFixedFee'),
      paymentFeePct: read('dpPaymentFeePct'),
      sellerShippingSubsidy: read('dpSellerShippingSubsidy'),
      otherSellingCost: read('dpOtherSellingCost'),
      taxExpense: read('dpTaxExpense'),
      taxWithheld: read('dpTaxWithheld'),
      taxStatus: document.getElementById('dpTaxStatus')?.value || 'UNKNOWN',
    });
    if (!analysis || !analysis.ok) {
      netBox.innerHTML = escapeHtml((analysis && analysis.reason) || 'Analisis belum bisa dihitung.');
      return;
    }
    const costLabel = analysis.costBasis === 'HISTORICAL_UNIT_COST' ? 'HPP historis' : analysis.costBasis === 'ESTIMATED_MASTER_COST' ? 'HPP estimasi (harga master)' : 'HPP';
    const margin = analysis.marginPct === null ? '' : ` (${analysis.marginPct.toFixed(1)}%)`;
    const labels = {
      HARGA_JUAL: 'harga jual', KUANTITAS: 'kuantitas', HPP: 'HPP', DISKON: 'diskon', ONGKIR: 'ongkir',
      BIAYA_MARKETPLACE: 'admin marketplace (%)', BIAYA_TETAP: 'biaya tetap', BIAYA_PEMBAYARAN: 'biaya pembayaran (%)',
      SUBSIDI_ONGKIR: 'subsidi ongkir', BIAYA_LAIN: 'kemasan & biaya lain', PAJAK_BEBAN: 'pajak beban',
      PAJAK_DIPUNGUT: 'pajak dipungut', STATUS_PAJAK: 'status pajak',
    };
    const missingText = analysis.missingInputs.map((k) => labels[k] || k).join(', ');
    netBox.innerHTML = `<div><b>Estimasi laba bersih:</b> ${this._val(analysis.estimatedNetProfit)}${margin}</div>`
      + `<div>Penjualan neto: ${this._val(analysis.netSales)} · ${escapeHtml(costLabel)}: ${this._val(analysis.cogs)}</div>`
      + `<div>Biaya penjualan: ${analysis.sellingCosts === null ? (analysis.knownSellingCosts === null ? '<i>belum diisi</i>' : `<i>belum lengkap</i> (terisi sejauh ini ${this._money(analysis.knownSellingCosts)})`) : this._money(analysis.sellingCosts)} · Pajak beban: ${this._val(analysis.taxExpense)} · Pajak dipungut: ${this._val(analysis.taxWithheld)}</div>`
      + `<div>Estimasi settlement: ${this._val(analysis.estimatedSettlement)}</div>`
      + (analysis.missingInputs.length
        ? `<div style="color:var(--warning,#b7791f);margin-top:6px"><b>Belum diisi:</b> ${escapeHtml(missingText)}. Kolom kosong tidak dihitung sebagai Rp0; isi 0 jika memang tidak ada biaya.</div>`
        : '<div style="color:var(--success,#27804a);margin-top:6px">Input simulasi lengkap.</div>')
      + (analysis.warnings.length ? `<ul style="padding-left:18px;margin:6px 0">${analysis.warnings.map((w) => `<li>${escapeHtml(w)}</li>`).join('')}</ul>` : '');
  },

  // calc() — orkestrator murni presenter: kumpulkan input form, panggil
  // TripEngine.plan() (delegasi PERSIS calculateSmartDelivery(), S198) utk
  // ongkir+harga+profit, & TripEngine.weight()/volume() (delegasi PERSIS
  // weightCalculator()/volumeCalculator(), S198) utk info berat/volume
  // muatan kalau produk sudah punya data dimensi (S203, productModal).
  // TIDAK ADA hitungan baru di sini — cuma merangkai hasil 3 method
  // TripEngine yang sudah ada jadi satu ringkasan HTML.
  calc() {
    const box = document.getElementById('dpSummaryBox');
    if (!box) return;
    if (typeof TripEngine === 'undefined') {
      box.innerHTML = 'TripEngine belum dimuat.';
      return;
    }
    const productId = document.getElementById('dpProduct')?.value;
    const product = (D.products || []).find((p) => p.id === productId);
    // Kuantitas kosong = belum diisi (BUKAN 0). Hanya angka > 0 yang dipakai
    // untuk rencana pengiriman; analisis laba tetap dirender sebagai "belum
    // diisi" supaya kolom opsional tidak memblokir formulir.
    const qtyRaw = document.getElementById('dpQty')?.value;
    const qtyNum = (qtyRaw === undefined || qtyRaw === '') ? NaN : Number(qtyRaw);
    const qtyKnown = Number.isFinite(qtyNum) && qtyNum > 0;
    const qty = qtyKnown ? qtyNum : undefined;
    const produsenId = document.getElementById('dpProdusen')?.value || null;
    const kmKonsumen = document.getElementById('dpKmKonsumen')?.value;
    const biayaPerKmKonsumen = document.getElementById('dpBiayaKmKonsumen')?.value;
    const vehicleId = document.getElementById('dpVehicle')?.value || null;
    const marginPct = document.getElementById('dpMarginPct')?.value;

    let plan = { ok: false };
    let html = '';
    if (!product) {
      html = 'Pilih produk untuk mulai.';
    } else if (!qtyKnown) {
      html = 'Kuantitas belum diisi — rencana pengiriman belum dihitung.';
    } else {
      plan = TripEngine.plan({
        productId, qty, produsenId,
        kmKonsumen: this.metode === 'antar' ? kmKonsumen : undefined,
        biayaPerKmKonsumen: this.metode === 'antar' ? biayaPerKmKonsumen : undefined,
        metode: this.metode, vehicleId,
        marginPct: marginPct !== '' ? marginPct : undefined,
      });
      if (!plan.ok) {
        html = escapeHtml(plan.reason || 'Belum bisa dihitung.');
      } else {
        html += `<div><b>${escapeHtml(plan.productName)}</b> · ${qty} pcs</div>`;
        if (plan.plan && plan.plan.route && plan.plan.route.totalPerPcs !== undefined) {
          html += `<div>Ongkir: ${this._money(plan.plan.route.totalPerPcs)} / pcs</div>`;
        }
        if (plan.plan && plan.plan.price && plan.plan.price.hargaJual !== undefined) {
          html += `<div>Rekomendasi harga jual: ${this._money(plan.plan.price.hargaJual)}</div>`;
        }
        if (plan.plan && plan.plan.fuel && plan.plan.fuel.rpPerKm !== undefined) {
          html += `<div>Estimasi BBM: ${this._money(plan.plan.fuel.rpPerKm)} / km</div>`;
        }
        if (plan.profit && plan.profit.ok !== false && plan.profit.untung !== undefined) {
          html += `<div>Estimasi untung dasar: ${this._money(plan.profit.untung)}</div>`;
        }
      }
    }

    this._renderNetProfit(productId, qty, plan && plan.ok ? plan.plan : undefined);
    if (!product || !qtyKnown || !plan.ok) { box.innerHTML = html; return; }

    // Berat/volume muatan — hanya ditampilkan kalau produk sudah punya
    // data berat/dimensi (S203, field baru productModal). Reuse
    // TripEngine.weight()/volume() (S198), tidak ada rumus baru.
    // Tahap 11 (Generic Shop Engine — audit sisa hardcode): baca berat/dimensi
    // dialihkan lewat ProductStore.getWeight()/getDimensions() kalau sudah
    // dimuat, fallback field asli langsung kalau belum (guard typeof, pola
    // sama seluruh Shop Engine) — nilai yang diserahkan ke TripEngine.weight()/
    // volume() 100% sama (ProductStore delegasi ke AttributeStore yang sendiri
    // cuma baca field fisik yang sama, lihat generic/product-store.js), jadi
    // hasil TripEngine TIDAK berubah.
    const beratPU=(typeof ProductStore!=='undefined')?ProductStore.getWeight(product):product.beratPerUnit;
    const dims=(typeof ProductStore!=='undefined')?ProductStore.getDimensions(product):{ panjang: product.panjang, lebar: product.lebar, tinggi: product.tinggi };
    if (beratPU > 0) {
      const w = TripEngine.weight({ beratPerUnit: beratPU, qty });
      if (w.ok) html += `<div>Total berat: ${w.totalKg.toFixed(2)} kg</div>`;
    }
    if (dims.panjang > 0 && dims.lebar > 0 && dims.tinggi > 0) {
      const vol = TripEngine.volume({
        panjang: dims.panjang, lebar: dims.lebar, tinggi: dims.tinggi, qty,
      });
      if (vol.ok) html += `<div>Total volume: ${vol.totalM3.toFixed(3)} m³</div>`;
    }

    box.innerHTML = html || 'Isi data pengiriman untuk melihat ringkasan.';
  },

  // askAI() — 100% reuse requestAIRecommendation() (cobek-order.js, S6),
  // TIDAK ada prompt/logic AI baru di sini — murni oper parameter form yang
  // sama dgn calc() lalu tampilkan aiText hasilnya.
  async askAI() {
    if (typeof requestAIRecommendation !== 'function') return;
    const box = document.getElementById('dpAiBox');
    if (!box) return;
    box.classList.remove('u-dnone');
    box.innerHTML = 'Meminta rekomendasi AI...';
    const productId = document.getElementById('dpProduct')?.value;
    const qty = document.getElementById('dpQty')?.value;
    const produsenId = document.getElementById('dpProdusen')?.value || null;
    const kmKonsumen = document.getElementById('dpKmKonsumen')?.value;
    const biayaPerKmKonsumen = document.getElementById('dpBiayaKmKonsumen')?.value;
    const vehicleId = document.getElementById('dpVehicle')?.value || null;
    const marginPct = document.getElementById('dpMarginPct')?.value;
    try {
      const result = await requestAIRecommendation({
        productId, qty, produsenId, kmKonsumen, biayaPerKmKonsumen,
        metode: this.metode, vehicleId, marginPct: marginPct !== '' ? marginPct : undefined,
      });
      if (result && result.aiText) {
        box.innerHTML = escapeHtml(result.aiText).replace(/\n/g, '<br>');
      } else if (result && result.prompt) {
        box.innerHTML = escapeHtml(result.aiReason || 'Belum ada API Key AI — isi dulu di Pengaturan.');
      } else {
        box.innerHTML = escapeHtml((result && result.reason) || 'Gagal mendapat rekomendasi.');
      }
    } catch (e) {
      box.innerHTML = 'Gagal meminta rekomendasi AI.';
    }
  },
};

if (typeof window !== 'undefined') {
  window.DeliveryPlanUI = DeliveryPlanUI;
}
