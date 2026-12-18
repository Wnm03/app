// S3411: helper tampilan Shop (satuan barang + menu aksi "⋯"). Murni UI, tidak menyentuh data.
const ShopUI = {
  unit(p) { return String((p && p.satuan) || '').trim() || 'pcs'; },
  // Akhiran hanya bila satuan diisi, supaya ubin Kasir lama tetap ringkas.
  unitSuffix(p) { const u = String((p && p.satuan) || '').trim(); return u ? ' ' + escapeHtml(u) : ''; },
  // items: [{label, action, args:[...], danger}]
  // Sengaja BUKAN <details>: klik <summary> akan diteruskan ke data-action baris induk.
  rowMenuHTML(items, label) {
    const list = (items || []).filter(Boolean).map((it) => '<button type="button" role="menuitem" class="row-menu-item' + (it.danger ? ' danger' : '') +
      '" data-stop="1" data-action="' + it.action + '" data-args="' + escapeHtml(JSON.stringify(it.args || [])) + '">' + escapeHtml(it.label) + '</button>').join('');
    // Pembungkus punya data-action sendiri agar ketukan di sela item tidak jatuh ke baris induk.
    return '<span class="row-menu" data-stop="1" data-action="ShopUI.noop"><button type="button" class="row-menu-btn" data-stop="1" data-action="ShopUI.menu" data-args=\'["$el"]\' aria-haspopup="menu" aria-expanded="false" aria-label="' +
      escapeHtml(label || 'Aksi lainnya') + '"><svg class="ico" aria-hidden="true"><use href="#i-more"/></svg></button><span class="row-menu-panel" role="menu" hidden>' + list + '</span></span>';
  },
  // S3412: nama subkategori keuangan 'Cobek' ditampilkan sebagai 'Shop' (stok & penjualan kini untuk semua barang).
  // HANYA tampilan: nilai tersimpan (transaction.subcategory, nama sub di FinanceCategorySOT, cobekLinkId) tetap 'Cobek'
  // karena itu kunci pencocokan stok/sinkron. Jangan dipakai untuk nilai input atau perbandingan.
  subLabel(name) { return name === 'Cobek' ? 'Shop' : name; },
  noop() {},
  menu(btn) {
    const panel = btn && btn.parentNode && btn.parentNode.querySelector('.row-menu-panel');
    if (!panel) return;
    const open = panel.hidden;
    ShopUI.closeMenus();
    panel.hidden = !open;
    btn.setAttribute('aria-expanded', String(open));
  },
  closeMenus() {
    document.querySelectorAll('.row-menu-panel:not([hidden])').forEach((p) => {
      p.hidden = true;
      const b = p.parentNode && p.parentNode.querySelector('.row-menu-btn');
      if (b) b.setAttribute('aria-expanded', 'false');
    });
  },
  fillUnitList() {
    const dl = document.getElementById('pSatuanList');
    if (!dl) return;
    const used = ((typeof D !== 'undefined' && D.products) || []).map((p) => String((p && p.satuan) || '').trim()).filter(Boolean);
    dl.innerHTML = Array.from(new Set(['pcs', 'set', 'kg', 'pak', 'lusin', 'meter', 'liter'].concat(used))).map((u) => '<option value="' + escapeHtml(u) + '">').join('');
  }
};
if (typeof window !== 'undefined') window.ShopUI = ShopUI;
if (typeof document !== 'undefined' && document.addEventListener) {
  // Fase capture: dispatcher data-action juga capture + stopPropagation.
  document.addEventListener('click', (e) => {
    const t = e.target;
    if (t && t.closest && t.closest('.row-menu-btn')) return;
    ShopUI.closeMenus();
  }, true);
}
