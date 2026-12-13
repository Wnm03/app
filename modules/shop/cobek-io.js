// cobek-io.js — Domain Shop bagian impor/ekspor: ImportKatalog (impor massal produk+harga
// Dipindah ke modules/shop/cobek-io.js (Sesi 10 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// dari teks), wrapper tab/tombol UI ringan, ShopExport (ekspor XLSX), ImportShopExcel (impor
// dari file Excel). Bagian ke-5 (terakhir) dari 5 hasil pemecahan cobek.js — lihat catatan
// urutan load di cobek-etalase.js.
//
// Sesi ini (Bagian B, DESIGN_torsi-vehicle-selector_shop-import-export-2.md,
// §B.3.2 Import PDF): tambah `ImportKatalog.parseText(text)`, wrapper publik
// TIPIS di atas `_parse()` yang sudah ada (dipakai `preview()`) — supaya
// regex parsing "Nama Rp30.000"/"Nama 60rb"/kategori-tanpa-harga jadi 1
// SUMBER KEBENARAN yang dipakai bareng oleh paste manual & Import PDF Shop
// (modules/business/shop-pdf-import-ui.js, baru) — 0 logic parsing baru.

const ImportKatalog={
parsed:[],
target:'reseller',
open(){
this.parsed=[];
this.target='reseller';
const ta=document.getElementById('importKatalogText');
if(ta)ta.value='';
const box=document.getElementById('importKatalogPreview');
if(box)box.innerHTML='';
document.querySelectorAll('#importKatalogTargetToggle .chip-btn').forEach(b=>b.classList.remove('active'));
const defBtn=document.getElementById('importKatalogTargetReseller');
if(defBtn)defBtn.classList.add('active');
const btn=document.getElementById('importKatalogCommitBtn');
if(btn)btn.disabled=true;
openModal('importKatalogModal');
},
setTarget(target,el){
this.target=target;
document.querySelectorAll('#importKatalogTargetToggle .chip-btn').forEach(b=>b.classList.remove('active'));
if(el)el.classList.add('active');
},
_parsePrice(tok){
// R4 #69: parser angka Indonesia bersama (parseIdNumber). Dulu semua non-digit dibuang lalu rb/k dikali 1000:
// '12.5rb' -> 125000, '1.5k' -> 15000, 'jt' tak dikenal. Sekarang desimal dibaca sebelum pengali (12.5rb = 12.500, 1,5jt = 1.500.000).
if(typeof parseIdNumber==='function'){
const n=parseIdNumber(String(tok).trim(),{money:true,min:0,max:999000000000});
return Number.isFinite(n)?Math.round(n):0;
}
const isRibu=/(rb|ribu|k)\s*$/i.test(tok.trim());
const digits=tok.replace(/[^\d]/g,'');
if(!digits)return 0;
let num=parseInt(digits,10);
if(isRibu)num=num*1000;
return num;
},
_parse(text){
const lines=text.split(/\r?\n/);
let currentCat='';
const items=[];
const priceLineRe=/^(.+?)[ \t]+((?:Rp\.?\s*)?\d[\d.,]*\s*(?:rb|ribu|k|jt|juta)?)\s*$/i;
for(const raw of lines){
const line=raw.trim();
if(!line)continue;
const m=line.match(priceLineRe);
if(m){
const name=m[1].trim();
const price=this._parsePrice(m[2]);
if(name&&price>0)items.push({name,price,kategori:currentCat});
} else {
currentCat=line;
}
}
return items;
},
// parseText(text) — wrapper publik TIPIS di atas _parse() (dipakai internal
// oleh preview() di atas), supaya ATURAN PARSING (format "Nama Rp30.000" /
// "Nama 60rb", baris tanpa harga = kategori) punya 1 SUMBER KEBENARAN yang
// dipakai bareng oleh paste manual (importKatalogModal, lewat preview()) &
// Import PDF Shop (shop-pdf-import-ui.js) sekaligus — TIDAK ada regex/logic
// parsing baru/duplikat di file lain. Return shape SAMA PERSIS _parse():
// {name, price, kategori}[].
parseText(text){
return this._parse(text||'');
},
preview(){
const ta=document.getElementById('importKatalogText');
const text=ta?ta.value:'';
if(!text.trim()){toast('⚠️ Tempel dulu daftar harga di kotak teks');return;}
const items=this._parse(text);
this.parsed=items;
const box=document.getElementById('importKatalogPreview');
const btn=document.getElementById('importKatalogCommitBtn');
if(!box)return;
if(!items.length){
box.innerHTML='<div class="u-fs12 u-t2">Tidak ada baris harga yang kebaca. Format per baris: "Nama Produk[spasi/tab]Rp30.000" atau "Nama Produk 60rb". Baris tanpa harga dianggap nama kategori utk baris2 sesudahnya.</div>';
if(btn)btn.disabled=true;
return;
}
const grouped={};
items.forEach(it=>{
const key=it.kategori||'(Tanpa Kategori)';
if(!grouped[key])grouped[key]=[];
grouped[key].push(it);
});
let html=`<div class="u-fs12 u-t2 u-mb8">${items.length} produk kebaca dari ${Object.keys(grouped).length} kategori.</div>`;
Object.keys(grouped).forEach(kat=>{
html+=`<div class="u-fs11 u-t2" style="font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin:10px 0 4px">${escapeHtml(kat)}</div>`;
grouped[kat].forEach(it=>{
const exists=D.products.find(p=>p.name.toLowerCase()===it.name.toLowerCase());
const statusLabel=exists?'🔄 update':'🆕 baru';
html+=`<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--border);font-size:12px"><span>${escapeHtml(it.name)}</span><span style="white-space:nowrap">${fmtFull(it.price)} <span class="u-t2">(${statusLabel})</span></span></div>`;
});
});
box.innerHTML=html;
if(btn)btn.disabled=false;
},
// commit() — DIREROUTE ke ShopDataIO.commitShopRows() (shop-data-io-api.js,
// §B.4) sbg SATU-SATUNYA sumber logic match-by-name + create/update produk,
// dipakai bareng Scan/PDF/CSV. Perilaku Paste TIDAK berubah: hargaJual
// selalu diisi dari it.price; target 'reseller' TAMBAH mengisi
// hargaReseller, target 'beli' TAMBAH mengisi hargaBeli — dipetakan lewat
// field rows opsional (kategori/hargaJual/hargaReseller/hargaBeli), bukan
// diduplikasi ulang di sini.
commit(){
if(!this.parsed||!this.parsed.length){toast('⚠️ Klik Pratinjau dulu sebelum Import');return;}
const rows=this.parsed.map(it=>{
const row={nama:it.name,kategori:it.kategori,hargaJual:it.price};
if(this.target==='reseller')row.hargaReseller=it.price;
else if(this.target==='beli')row.hargaBeli=it.price;
return row;
});
const res=ShopDataIO.commitShopRows(rows);
closeModal('importKatalogModal');
renderProductList();
toast(`✅ Import selesai: ${res.created} produk baru, ${res.updated} diperbarui`);
this.parsed=[];
}
};
function openImportKatalogModal(){return ImportKatalog.open();}
function previewImportKatalog(){return ImportKatalog.preview();}
function setImportKatalogTarget(target,el){return ImportKatalog.setTarget(target,el);}
function commitImportKatalog(){return ImportKatalog.commit();}
function applyPriceRekoWidgetOne(id){return PriceRekoWidget.applyOne(id);}
function openPriceRekoWidgetDetail(id){return PriceRekoWidget.openDetail(id);}
function openStockRekoWidgetDetail(id,restockQty){return StockRekoWidget.openDetail(id,restockQty);}
/* moved to modules-render.js: renderProductList */
// S679 (rekomendasi #4 audit S677): breadcrumb tab utama, pola sama dgn
// KEU_TAB_LABEL (tx-list-cashflow.js).
const SHOP_TAB_LABEL={kasir:'Kasir AI',jual:'Manual',etalase:'Etalase',kulak:'Pembanding Harga Kulak',produsen:'Produsen',riwayat:'Riwayat',pelanggan:'Pelanggan',laporan:'Laporan',bi:'Business Intelligence'};
function setShopTab(t,el){
const _SHOP_TAB_ORDER=['kasir','jual','etalase','kulak','produsen','riwayat','pelanggan','laporan','bi'];
if(!_SHOP_TAB_ORDER.includes(t))t='kasir';
// S1963 SHOP TAB SOT: `t` adalah satu-satunya sumber kebenaran untuk tab.
// Caller boleh mengirim elemen tombol lama/salah index, tetapi tombol aktif
// WAJIB di-resolve ulang dari `t` supaya highlight tidak pernah berbeda dari
// pane yang ditampilkan. State canonical juga disimpan di #page-shop.dataset
// agar renderPageContent() membaca state yang sama, bukan menebak dari DOM.
const _shopPage=document.getElementById('page-shop');
const _shopTabBtns=document.querySelectorAll('#page-shop .cn-tab');
// S3104: bar Shop kini 5 tombol utama (data-prime); tombol aktif = tab utama
// induk dari `t` (mis. 'pelanggan' -> 'riwayat'), bukan indeks 1:1 lagi.
const _canonicalBtn=shopPrimaryBtnFor(t);
if(_shopPage&&_shopPage.dataset)_shopPage.dataset.activeShopTab=t;
// BUGFIX (audit bug serupa S619 -- lihat dismissAllToasts() di
// modules/shared/format-tema.js): toast basi (mis. dari Kasir AI habis
// simpan transaksi) bisa nyangkut menutupi tombol di sub-tab Shop lain
// begitu user ganti sub-tab. Pola sama persis dgn setAsetTab(), lihat
// CHANGELOG-S620.md.
if(typeof dismissAllToasts==='function')dismissAllToasts();
_shopTabBtns.forEach(b=>b.classList.remove('active'));
const _activeBtn=_canonicalBtn;
if(_activeBtn) _activeBtn.classList.add('active');
shopSyncPrimaryTabs(t);
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
const shopBc=document.getElementById('shopBreadcrumbSub');
if(shopBc)shopBc.textContent=SHOP_TAB_LABEL[t]||t;
['kasir','jual','etalase','kulak','produsen','riwayat','pelanggan','laporan','bi'].forEach(x=>{const elx=document.getElementById('shopTab-'+x);if(elx){elx.classList.toggle('u-dnone', x!==t);elx.style.display='';}});
// Butir 4: hero Shop (3 pintasan) berada di level halaman; hanya relevan di tab Kasir.
// Seluruh hero disembunyikan di tab lain (menyembunyikan tombolnya saja meninggalkan kotak kosong).
const _shopHero=document.getElementById('shopDomainHero');
if(_shopHero){_shopHero.classList.toggle('u-dnone',t!=='kasir');_shopHero.style.display=(t==='kasir')?'':'none';} // inline: layer tema memberi .pwa-domain-hero display:grid yang mengalahkan .u-dnone; styles.css sudah di batas 180000 B
if(t==='kasir')Kasir.render();
if(t==='etalase')renderProductList();
if(t==='kulak'&&typeof ShopPurchaseCompare!=='undefined')ShopPurchaseCompare.render();
if(t==='produsen')renderProdusenList();
if(t==='riwayat'){renderShop();renderShopGrafik();}
if(t==='jual')renderShopRecent();
if(t==='pelanggan')renderCustomerList();
if(t==='laporan')Laporan.renderTab();
if(typeof PWAUX!=='undefined'&&PWAUX.markRendered)PWAUX.markRendered(document.getElementById('shopTab-'+t));
// Sesi 250 (Business Intelligence tab): panggil ulang render() 3 presenter
// yang SUDAH ADA (100% reuse, 0 rumus baru) supaya kartu-nya SELALU
// ter-refresh tiap kali tab ini dibuka — sama seperti sebelumnya sudah
// otomatis ter-refresh lewat _safeRender (modules-render.js) tiap render
// cycle, cuma sekarang container-nya pindah ke tab Shop (bukan lagi di
// Beranda), jadi butuh trigger tambahan saat tab-nya benar2 dibuka.
if(t==='bi'){
if(typeof ShopBusinessEnginePresenter!=='undefined')ShopBusinessEnginePresenter.render();
if(typeof TripPresenter!=='undefined')TripPresenter.render();
if(typeof BusinessFlowPresenter!=='undefined')BusinessFlowPresenter.render();
// Sesi 251 (lanjutan Business Intelligence tab): BusinessIntelligencePresenter
// — Health Score/Decision Panel/Trend Analytics/Executive Summary/AI Insight,
// 100% reuse 3 presenter di atas + engine Shop (0 rumus baru), lihat
// modules/shop/business-intelligence-presenter.js.
if(typeof BusinessIntelligencePresenter!=='undefined'){BusinessIntelligencePresenter.render();}
else if(typeof ensureBusinessIntelligence==='function'){
ensureBusinessIntelligence().then(function(){if(typeof BusinessIntelligencePresenter!=='undefined')BusinessIntelligencePresenter.render();}).catch(function(e){
console.error('[BusinessIntelligencePresenter] Gagal lazy-load modules/shop/business-intelligence-presenter.js:',e);
if(typeof window.__moduleLoadFail==='function')window.__moduleLoadFail('modules/shop/business-intelligence-presenter.js');
});
}
}
}
// BUGFIX (2026-07-11): alias kompatibilitas mundur. `setCobekTab` di-rename jadi `setShopTab`
// saat redesign Etalase (lihat CATATAN-CEK-CLAUDE.md), tapi PWA yang service worker-nya belum
// sempat ganti ke bundle baru (mis. buka app pas offline / cache belum ke-refresh) masih bisa
// menyimpan HTML LAMA dgn `data-action="setCobekTab"` di tombol tab Bisnis Shop, sehingga
// begitu bundle JS baru ini ter-load, tombol lama itu memanggil fungsi yang sudah tidak ada →
// muncul toast "Tombol ini belum berfungsi (setCobekTab)". Alias tipis ini membuat kombinasi
// HTML lama + JS baru tetap berfungsi sampai service worker sempat menyegarkan HTML-nya juga.
function setCobekTab(t,el){return setShopTab(t,el);}

// ---------------------------------------------------------------------------
// S3104 P1 — navigasi Shop ringkas: 9 tab -> 5 tab utama (Kasir | Produk |
// Beli/Kulak | Riwayat | Laporan). MURNI lapisan navigasi: 9 panel #shopTab-*
// & kunci setShopTab tidak berubah. Sub-tab lama dicapai lewat chip pasangan
// di dalam panel (Kasir AI|Manual, Produk|Produsen, Penjualan|Pelanggan,
// Laporan|Intelijen Bisnis).
// ---------------------------------------------------------------------------
const SHOP_PRIME_OF={kasir:'kasir',jual:'kasir',etalase:'produk',produsen:'produk',kulak:'kulak',riwayat:'riwayat',pelanggan:'riwayat',laporan:'laporan',bi:'laporan'};
const SHOP_PRIME_LAST={kasir:'kasir',produk:'etalase',kulak:'kulak',riwayat:'riwayat',laporan:'laporan'};
function shopPrimaryBtnFor(t){
const p=SHOP_PRIME_OF[t]||'kasir';
return document.querySelector('#page-shop .cn-tab[data-prime="'+p+'"]');
}
function shopSyncPrimaryTabs(t){
const p=SHOP_PRIME_OF[t]||'kasir';
SHOP_PRIME_LAST[p]=SHOP_PRIME_OF[t]?t:SHOP_PRIME_LAST[p];
document.querySelectorAll('#page-shop .cn-tab').forEach(function(b){
const on=b.getAttribute('data-prime')===p;
if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
});
}
function shopPrimaryTab(p,el){
void el;
return setShopTab(SHOP_PRIME_LAST[p]||p);
}

function openProdusenActionsMenu(id){return Produsen.openProdusenActionsMenu(id);}
function openProdusenModal(id){return Produsen.openModal(id);}
function saveProdusen(){return Produsen.save();}
function delProdusen(id){return Produsen.delete(id);}
/* moved to modules-render.js: renderProdusenList */
function openProdusenHargaModal(produsenId){return Produsen.openHargaModal(produsenId);}
function saveProdusenHarga(){return Produsen.saveHarga();}
function populateOrderProductSelect(){return Order.populateProductSelect();}
function openOrderModal(){return Order.openModal();}
function addOrderItem(){return Order.addItem();}
function updateOrderItemHarga(idx,val){return Order.updateItemHarga(idx,val);}
function changeOrderQty(idx,delta){return Order.changeQty(idx,delta);}
function removeOrderItem(idx){return Order.removeItem(idx);}
function computeOrderTotals(){return Order.computeTotals();}
/* moved to modules-render.js: renderOrderItems */
function saveOrder(){return Order.save();}
/* moved to modules-render.js: renderShopRecent */
function shopOrderRowHTML(t){return Order.rowHTML(t);}

function customerKey(cust){return Pelanggan.key(cust);}
function getCustomerOrders(cust){return Pelanggan.getOrders(cust);}
function aggregateCustomers(){return Pelanggan.aggregate();}
function onCustomerInputChange(){return Pelanggan.onInputChange();}
/* moved to modules-render.js: renderCustomerList */
function openCustomerDetail(key){return Pelanggan.openDetail(key);}
function toggleOrderDeliveredField(){return SiapPulang.toggleDeliveredField();}
function markShopDelivered(id){return SiapPulang.markDelivered(id);}
/* moved to modules-render.js: renderSiapPulang */

function setShopPeriode(p,el){return Laporan.setPeriode(p,el);}
function getShopRange(){return Laporan.getRange();}
/* moved to modules-render.js: renderShop */
function delShop(id){return Laporan.delete(id);}
/* moved to modules-render.js: renderShopGrafik */
function renderShopLaporan(){return Laporan.renderTab();}
function resetLaporanShopFilter(){return Laporan.resetLapFilters();}

// S2754: tombol ✏️ per baris membuka panel edit (jumlah & harga) -- lihat cobek-tx-cart.js. Tombol hapus
// (data-action remove...) TETAP ada di setiap baris karena dipakai penanda "keranjang berisi" di PWAUX.
function _cartEditField(label,id,value,extra){
return `<div class="fg u-mb0"><label class="fl" for="${id}">${label}</label><input type="number" class="fi" id="${id}" value="${escapeHtml(String(value==null?'':value))}" inputmode="decimal" min="0" step="any"${extra||''}></div>`;
}
function renderShopStockCartList(){
const el=document.getElementById('txShopStockCartList');
if(!el)return;
if(!curShopStockCart.length){el.innerHTML='';return;}
el.innerHTML=curShopStockCart.map((it,i)=>{
const editing=shopCartEdit.stock===i;
const jualTxt=it.hargaJual>0?` · jual ${fmtFull(it.hargaJual)}`:'';
const panel=editing?`
      <div class="u-flex u-gap8 u-mt2" style="flex-wrap:wrap;width:100%">
        <div class="u-flex1" style="min-width:90px">${_cartEditField('Jumlah','txCartEditQty',it.qty)}</div>
        <div class="u-flex1" style="min-width:120px">${_cartEditField('Harga Beli/pcs (Rp)','txCartEditBeli',it.hargaBeli)}</div>
        <div class="u-flex1" style="min-width:120px">${_cartEditField('Harga Jual/pcs (Rp)','txCartEditJual',it.hargaJual>0?it.hargaJual:'')}</div>
      </div>
      <div class="u-fs12t2 u-mt2" style="width:100%">Harga jual hanya mengubah produk bila diisi/diubah di sini.</div>
      <div class="u-flex u-gap8 u-mt2" style="width:100%">
        <button type="button" class="btn btn-primary btn-sm u-flex1" data-action="saveShopStockCartItemEdit" data-args="${escapeHtml(JSON.stringify([i]))}">Simpan</button>
        <button type="button" class="btn btn-ghost btn-sm u-flex1" data-action="cancelShopStockCartEdit">Batal</button>
      </div>`:'';
return `
    <div class="u-r8 u-mb6" style="background:var(--surface3);padding:8px 10px">
      <div class="u-flex u-aic u-gap8">
        <div class="u-flex1 u-minw0">
          <div class="u-fs12 u-fw700" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(it.name)}${it.isNew?' <span class="u-cacc u-fw600">(baru)</span>':''}</div>
          <div class="u-fs12t2">${it.qty} x ${fmtFull(it.hargaBeli)} = ${fmtFull(it.qty*it.hargaBeli)}${jualTxt}</div>
        </div>
        <button type="button" class="tx-del" data-action="editShopStockCartItem" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Edit harga dan jumlah" aria-expanded="${editing?'true':'false'}">✏️</button>
        <button type="button" class="tx-del" data-action="removeShopStockCartItem" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Hapus">🗑</button>
      </div>${panel}
    </div>`;}).join('');
}

function renderTxShopSaleCartList(){
const el=document.getElementById('txShopSaleCartList');
if(!el)return;
if(!curTxShopSaleCart.length){el.innerHTML='';return;}
const{lines,total,profit}=computeTxShopSaleTotals();
el.innerHTML=lines.map((l,i)=>{
const editing=shopCartEdit.sale===i;
const prod=(D.products||[]).find(x=>x.id===l.productId);
const defTxt=prod&&Number(prod.hargaJual)>0?`Harga jual produk saat ini: ${fmtFull(prod.hargaJual)}`:'';
const _belowCost=prod&&typeof ShopCartAdvice!=='undefined'&&ShopCartAdvice.isBelowCost({product:prod,harga:l.harga});
const panel=editing?`
      <div class="u-flex u-gap8 u-mt2" style="flex-wrap:wrap;width:100%">
        <div class="u-flex1" style="min-width:90px">${_cartEditField('Jumlah','txCartEditQty',l.qty)}</div>
        <div class="u-flex1" style="min-width:120px">${_cartEditField('Harga Jual/pcs (Rp)','txCartEditHarga',l.harga)}</div>
      </div>
      <label class="u-fs12 u-flex u-aic u-gap8 u-mt2" style="width:100%"><input type="checkbox" id="txCartEditDefault"${l.saveAsDefault?' checked':''}> Jadikan harga jual produk${defTxt?' ('+escapeHtml(defTxt)+')':''}</label>
      <div class="u-flex u-gap8 u-mt2" style="width:100%">
        <button type="button" class="btn btn-primary btn-sm u-flex1" data-action="saveTxShopSaleCartItemEdit" data-args="${escapeHtml(JSON.stringify([i]))}">Simpan</button>
        <button type="button" class="btn btn-ghost btn-sm u-flex1" data-action="cancelTxShopSaleCartEdit">Batal</button>
      </div>`:'';
return `
    <div class="u-r8 u-mb6" style="background:var(--surface3);padding:8px 10px">
      <div class="u-flex u-aic u-gap8">
        <div class="u-flex1 u-minw0">
          <div class="u-fs12 u-fw700" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${escapeHtml(l.name)}${l.saveAsDefault?' <span class="u-cacc u-fw600">(harga default)</span>':''}</div>
          <div class="u-fs12t2">${l.qty} x ${fmtFull(l.harga)} = ${fmtFull(l.lineTotal)}</div>
          ${_belowCost?`<div style="font-size:10.5px;color:var(--accent2);font-weight:700">⚠️ Di bawah modal (${fmtFull(prod.hargaBeli)})</div>`:''}
        </div>
        <button type="button" class="tx-del" data-action="editTxShopSaleCartItem" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Edit harga dan jumlah" aria-expanded="${editing?'true':'false'}">✏️</button>
        <button type="button" class="tx-del" data-action="removeTxShopSaleCartItem" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Hapus">🗑</button>
      </div>${panel}
    </div>`;}).join('')+`<div class="u-fs12 u-t2 u-mt2 u-tar">Subtotal: ${fmtFull(total)} · Estimasi untung: ${fmtFull(profit)}</div>`+_txShopSaleAdviceHtml(lines,profit);
}
// S2795: saran cepat lokal untuk keranjang Penjualan di modal Transaksi (aturan sama dgn Kasir/Order: ShopCartAdvice).
function _txShopSaleAdviceHtml(lines,profit){
if(typeof ShopCartAdvice==='undefined')return '';
const adv=lines.map(l=>{const prod=(D.products||[]).find(x=>x.id===l.productId);if(!prod)return null;const def=Number(prod.hargaJual)||0;return{...l,product:prod,hargaDefault:def,hargaOverride:(def>0&&Math.round(l.harga)!==Math.round(def))?l.harga:null};}).filter(Boolean);
const html=ShopCartAdvice.renderHtml(ShopCartAdvice.analyze(adv,{profit}));
return html?'<div class="u-mt6">'+html+'</div>':'';
}

function renderProductList(){Etalase.renderList();Etalase.renderKategoriList();Etalase.renderModalStat();PriceRekoWidget.render();StockRekoWidget.render();}

function renderProdusenList(){return Produsen.renderList();}

function renderOrderItems(){return Order.renderItems();}

function renderShopRecent(){return Order.renderRecent();}

function onShopHistorySearchInput(){clearTimeout(window._shopHistorySearchTimer);window._shopHistorySearchTimer=setTimeout(()=>Laporan.render(),180);}
function onShopDirectorySearchInput(which){clearTimeout(window._shopDirectorySearchTimer);window._shopDirectorySearchTimer=setTimeout(()=>{if(which==='produsen')Produsen.renderList();else if(which==='customer')Pelanggan.renderList();},180);}
function renderShop(){return Laporan.render();}

function renderShopGrafik(){return Laporan.renderGrafik();}

function renderCustomerList(){return Pelanggan.renderList();}

function renderSiapPulang(){return SiapPulang.render();}

// ShopExport (kw209-shop-export-xlsx) — export data fitur Shop (Etalase, Produsen, Riwayat
// Transaksi, Pelanggan) ke file .xlsx, pakai pustaka SheetJS yang di-lazy-load dari CDN
// (ensureXLSX() di index.html/app_production.html, sama pola dgn ensureJsPDF/ensureHtml2Canvas).
// Setiap fungsi export*() bikin 1 file .xlsx sendiri (1 sheet), sedangkan exportSemua() gabung
// semua ke 1 file dgn 4 sheet. Data yg dipakai SELALU ambil langsung dari D (live), bukan cache,
// biar selalu sinkron sama kondisi terbaru pas tombol ditekan.
const ShopExport={
async _ensureLib(){
if(typeof XLSX!=='undefined')return true;
try{ await ensureXLSX(); }catch(e){ toast('⚠️ Gagal memuat pustaka Excel, cek koneksi internet'); return false; }
if(typeof XLSX==='undefined'){ toast('⚠️ Pustaka Excel tidak tersedia'); return false; }
return true;
},
_download(sheets,fileBase){
const wb=XLSX.utils.book_new();
sheets.forEach(s=>{
const ws=XLSX.utils.aoa_to_sheet(s.rows);
XLSX.utils.book_append_sheet(wb,ws,s.name.slice(0,31));
});
const dateStr=todayStr();
XLSX.writeFile(wb,`${fileBase}-${dateStr}.xlsx`);
toast('✅ File Excel berhasil diunduh');
},
etalaseRows(){
const rows=[['Nama Produk','Kategori','Produsen','Stok','Harga Beli','Harga Jual','Harga Reseller','Diskon %','Margin (Rp)','Margin (%)']];
(D.products||[]).forEach(p=>{
const kat=shopKategoriName(p.kategoriId);
const prod=p.produsenId?(D.produsen.find(pr=>pr.id===p.produsenId)||{}).name:'';
const margin=(p.hargaJual||0)-(p.hargaBeli||0);
const marginPct=p.hargaBeli>0?Math.round((margin/p.hargaBeli)*100):0;
rows.push([p.name,kat||'',prod||'',p.stock||0,p.hargaBeli||0,p.hargaJual||0,p.hargaReseller||'',p.diskonPersen||0,margin,marginPct]);
});
return rows;
},
produsenRows(){
const rows=[['Nama Produsen','Kontak','Catatan','Jarak (km)','Biaya/km','Jumlah Produk Terhubung']];
(D.produsen||[]).forEach(pr=>{
const jumlah=(D.products||[]).filter(p=>p.hargaByProdusen&&p.hargaByProdusen[pr.id]!==undefined).length;
rows.push([pr.name,pr.contact||'',pr.note||'',pr.jarakKm||'',pr.biayaPerKm||'',jumlah]);
});
return rows;
},
riwayatRows(){
// Ikut periode yang lagi aktif dipilih di tab Riwayat (Laporan.periode), biar hasil export
// konsisten dgn apa yang lagi ditampilkan di layar saat tombol ditekan.
const {from,to}=Laporan.getRange();
const inRange=(D.cobek||[]).filter(t=>{const d=new Date(t.date);return d>=from&&d<=to;}).sort((a,b)=>(b.id||0)-(a.id||0));
const rows=[['Tanggal','Pelanggan','No HP','Alamat','Item','Tipe Harga','Subtotal','Diskon','Ongkir','Total','Untung','Status Serah','Catatan']];
inRange.forEach(t=>{
if(t.items){
rows.push([t.date,t.customer?.name||'',t.customer?.phone||'',t.customer?.address||'',t.items.map(i=>i.name+' x'+i.qty).join('; '),t.priceType||'',t.subtotal||0,t.diskon||0,t.ongkir||0,t.total||0,t.profit||0,t.delivered===false?'Belum':'Sudah',t.note||'']);
}else{
rows.push([t.date,'','','',(t.sets||'')+' set (data lama)','','','','',t.total||0,t.profit||0,'',t.note||'']);
}
});
return rows;
},
pelangganRows(){
const list=Pelanggan.aggregate();
const rows=[['Nama','No HP','Alamat','Jumlah Order','Total Omzet','Total Untung','Langganan']];
list.forEach(c=>rows.push([c.name,c.phone||'',c.address||'',c.orders.length,c.totalOmzet||0,c.totalProfit||0,c.orders.length>=3?'Ya':'Tidak']));
return rows;
},
laporanRows(){
// Ikut periode yang lagi aktif di tab Laporan (Laporan.periodeLap), TERPISAH dari
// Laporan.periode milik tab Riwayat — lihat catatan di Laporan.periodeLap (cobek-order.js).
const {from,to}=Laporan.getRangeLap();
const inRange=(D.cobek||[]).filter(t=>{const d=new Date(t.date);return d>=from&&d<=to;});
const inRangeSelf=inRange.filter(isCobekOwnershipSelf);
const omzet=inRangeSelf.reduce((s,t)=>s+Laporan.revenueAmount(t),0);
const untung=inRangeSelf.reduce((s,t)=>s+(t.profit||0),0);
const ringkasan=[['Ringkasan Periode Ini'],['Mode Omzet',Laporan.omzetMode==='exclude-shipping'?'Tanpa ongkir':'Termasuk ongkir'],['Jumlah Transaksi',inRangeSelf.length],['Total Omzet',omzet],['Total Untung',untung],['Margin Rata-rata (%)',omzet>0?Math.round((untung/omzet)*100):0],[],['🏆 Produk Terlaris'],['Nama Produk','Qty Terjual','Omzet']];
Laporan.topProdukAgg(inRangeSelf).forEach(p=>ringkasan.push([p.name,p.qty,p.omzet]));
return ringkasan;
},
async exportEtalase(){ if(!await this._ensureLib())return; this._download([{name:'Etalase Produk',rows:this.etalaseRows()}],'shop-etalase'); },
async exportProdusen(){ if(!await this._ensureLib())return; this._download([{name:'Produsen',rows:this.produsenRows()}],'shop-produsen'); },
async exportRiwayat(){ if(!await this._ensureLib())return; this._download([{name:'Riwayat Transaksi',rows:this.riwayatRows()}],'shop-riwayat'); },
async exportPelanggan(){ if(!await this._ensureLib())return; this._download([{name:'Pelanggan',rows:this.pelangganRows()}],'shop-pelanggan'); },
async exportLaporan(){ if(!await this._ensureLib())return; this._download([{name:'Laporan Shop',rows:this.laporanRows()}],'shop-laporan'); },
async exportSemua(){
if(!await this._ensureLib())return;
this._download([
{name:'Etalase Produk',rows:this.etalaseRows()},
{name:'Produsen',rows:this.produsenRows()},
{name:'Riwayat Transaksi',rows:this.riwayatRows()},
{name:'Pelanggan',rows:this.pelangganRows()}
],'shop-lengkap');
}
};
function exportShopEtalaseXLSX(){return ShopExport.exportEtalase();}
function exportShopProdusenXLSX(){return ShopExport.exportProdusen();}
function exportShopRiwayatXLSX(){return ShopExport.exportRiwayat();}
function exportShopPelangganXLSX(){return ShopExport.exportPelanggan();}
function exportShopSemuaXLSX(){return ShopExport.exportSemua();}
function exportLaporanShopXLSX(){return ShopExport.exportLaporan();}
function setLaporanPeriode(p,el){return Laporan.setPeriodeLap(p,el);}
function setShopRevenueMode(mode,el){return Laporan.setOmzetMode(mode,el);}

// ImportShopExcel (kw210-shop-import-xlsx) — kebalikan dari ShopExport: baca file .xlsx yang
// diupload user (idealnya hasil "Export Excel" dari tab yang sama, sudah diedit/ditambah baris),
// lalu commit ke Etalase Produk atau Produsen. Alur: pilih target -> pilih file -> preview (baca
// via SheetJS, cocokkan header ke field yg diharapkan) -> commit (match by name: ada -> update,
// belum ada -> buat baru). TIDAK dipakai untuk Riwayat Transaksi/Pelanggan -- keduanya derived data
// (transaksi & agregat), impor transaksi mentah berisiko bikin ganda dgn Keuangan/stok, jadi
// sengaja tidak disediakan; hanya master data (Etalase/Produsen) yang aman diimpor begini.
// HEADER_ALIAS (kw-import-header-alias) — daftar variasi nama kolom yang diterima
// _parse() di bawah, per field logis. Urutan dalam tiap array = prioritas: kalau
// sebuah baris punya lebih dari satu nama kolom yang match (header campuran), yang
// paling kiri (indeks lebih kecil) yang dipakai. Entri pertama tiap array SELALU
// nama kolom lama (format Export Excel bawaan app) supaya format lama tidak pernah
// berubah perilakunya. TIDAK mengubah business logic apa pun di luar resolusi nama
// kolom -- validasi/filter/output _parse() persis sama seperti sebelumnya.
const HEADER_ALIAS={
namaProduk:['Nama Produk','Nama','Produk'],
kategori:['Kategori','Category'],
produsen:['Produsen','Supplier','Vendor','Pemasok'],
stok:['Stok','Stock','Qty'],
hargaBeli:['Harga Beli','Harga_Beli','HPP'],
hargaJual:['Harga Jual','Harga_Jual','Harga'],
hargaReseller:['Harga Reseller'],
diskonPersen:['Diskon %'],
namaProdusen:['Nama Produsen'],
kontak:['Kontak'],
catatan:['Catatan'],
jarakKm:['Jarak (km)'],
biayaPerKm:['Biaya/km']
};
// resolveAliasValue(row, aliasKeys) — cari nilai kolom pertama (menurut urutan
// prioritas aliasKeys) yang BENAR-BENAR ADA sbg key di object row (hasOwnProperty),
// bukan berdasar truthy value -- supaya kolom yg ada tapi isinya sengaja kosong
// (mis. harga belum ditentukan) tetap "match" persis seperti perilaku lama
// (r['Harga Beli'] langsung dipakai apa adanya, termasuk kalau '' -> Number('')=0).
// R4 #70: sel teks ('Rp 12.500', '2,5') dibaca lewat parser angka Indonesia bersama; sel angka asli apa adanya.
// Tak terbaca atau minus -> NaN (pemanggil memakai 0, dan pratinjau menandai harga jual 0).
function _cellNum(v,money){
if(typeof v==='number')return Number.isFinite(v)&&v>=0?v:NaN;
if(v==null||String(v).trim()==='')return NaN;
if(typeof parseIdNumber==='function')return parseIdNumber(String(v),{money:!!money,min:0,max:999000000000});
return Number(v);
}
function resolveAliasValue(row,aliasKeys){
for(const key of aliasKeys){
if(Object.prototype.hasOwnProperty.call(row,key))return row[key];
}
return undefined;
}
// buildHeaderErrorMsg(sampleRow, aliasKeys, label) — dipanggil HANYA kalau hasil
// parse 0 baris valid. Kalau kolom kunci (mis. alias Nama Produk) memang tidak ada
// SAMA SEKALI di header file (bukan cuma isinya kosong), kembalikan pesan spesifik
// yg sebut kolom mana yg didukung vs kolom apa yg kebaca di file -- supaya beda
// jelas dgn kasus "kolom ada tapi kebetulan semua barisnya kosong" (pesan generik
// _renderPreview yg sudah ada, tidak diubah).
function buildHeaderErrorMsg(sampleRow,aliasKeys,label){
const found=Object.keys(sampleRow||{});
const hasAnyAlias=aliasKeys.some(a=>found.includes(a));
if(hasAnyAlias)return'';
return`Kolom "${label}" tidak ditemukan di file. Kolom yang didukung: ${aliasKeys.join(', ')}. Kolom yang terbaca di file: ${found.length?found.join(', '):'(tidak ada)'}.`;
}
const ImportShopExcel={
target:'etalase',
parsedRows:[],
headerError:'',
open(target){
this.target=target||'etalase';
this.parsedRows=[];
this.headerError='';
document.querySelectorAll('#importShopExcelTargetToggle .chip-btn').forEach(b=>b.classList.remove('active'));
const btn=document.getElementById(this.target==='produsen'?'importShopExcelTargetProdusen':'importShopExcelTargetEtalase');
if(btn)btn.classList.add('active');
const fileEl=document.getElementById('importShopExcelFile');
if(fileEl)fileEl.value='';
const box=document.getElementById('importShopExcelPreview');
if(box)box.innerHTML='';
const commitBtn=document.getElementById('importShopExcelCommitBtn');
if(commitBtn)commitBtn.disabled=true;
openModal('importShopExcelModal');
},
setTarget(target,el){
this.target=target;
this.parsedRows=[];
this.headerError='';
document.querySelectorAll('#importShopExcelTargetToggle .chip-btn').forEach(b=>b.classList.remove('active'));
if(el)el.classList.add('active');
const box=document.getElementById('importShopExcelPreview');
if(box)box.innerHTML='';
const commitBtn=document.getElementById('importShopExcelCommitBtn');
if(commitBtn)commitBtn.disabled=true;
const fileEl=document.getElementById('importShopExcelFile');
if(fileEl)fileEl.value='';
},
async onFileSelected(evt){
const file=evt.target.files&&evt.target.files[0];
const box=document.getElementById('importShopExcelPreview');
const commitBtn=document.getElementById('importShopExcelCommitBtn');
if(!file){if(box)box.innerHTML='';if(commitBtn)commitBtn.disabled=true;return;}
if(box)box.innerHTML='<div class="u-fs12 u-t2">Membaca file...</div>';
if(typeof XLSX==='undefined'){
try{ await ensureXLSX(); }catch(e){ toast('⚠️ Gagal memuat pustaka Excel, cek koneksi internet'); if(box)box.innerHTML=''; return; }
}
if(typeof XLSX==='undefined'){ toast('⚠️ Pustaka Excel tidak tersedia'); if(box)box.innerHTML=''; return; }
try{
const buf=await file.arrayBuffer();
const wb=XLSX.read(buf,{type:'array'});
const sheetName=wb.SheetNames[0];
const ws=wb.Sheets[sheetName];
const rows=XLSX.utils.sheet_to_json(ws,{defval:''});
this._parse(rows);
}catch(e){
toast('⚠️ Gagal membaca file Excel: '+(e&&e.message?e.message:'format tidak dikenali'));
if(box)box.innerHTML='';
if(commitBtn)commitBtn.disabled=true;
return;
}
this._renderPreview();
},
_parse(rows){
this.headerError='';
if(this.target==='produsen'){
this.parsedRows=rows.map(r=>({
name:String(resolveAliasValue(r,HEADER_ALIAS.namaProdusen)||'').trim(),
kontak:String(resolveAliasValue(r,HEADER_ALIAS.kontak)||'').trim(),
catatan:String(resolveAliasValue(r,HEADER_ALIAS.catatan)||'').trim(),
jarakKm:Number(resolveAliasValue(r,HEADER_ALIAS.jarakKm))||'',
biayaPerKm:Number(resolveAliasValue(r,HEADER_ALIAS.biayaPerKm))||''
})).filter(r=>r.name);
if(!this.parsedRows.length&&rows.length)this.headerError=buildHeaderErrorMsg(rows[0],HEADER_ALIAS.namaProdusen,'Nama Produsen');
} else {
this.parsedRows=rows.map(r=>{
const hargaResellerRaw=resolveAliasValue(r,HEADER_ALIAS.hargaReseller);
return{
name:String(resolveAliasValue(r,HEADER_ALIAS.namaProduk)||'').trim(),
kategori:String(resolveAliasValue(r,HEADER_ALIAS.kategori)||'').trim(),
produsen:String(resolveAliasValue(r,HEADER_ALIAS.produsen)||'').trim(),
stock:resolveAliasValue(r,HEADER_ALIAS.stok)===undefined?undefined:(_cellNum(resolveAliasValue(r,HEADER_ALIAS.stok),false)||0),
hargaBeli:resolveAliasValue(r,HEADER_ALIAS.hargaBeli)===undefined?undefined:(_cellNum(resolveAliasValue(r,HEADER_ALIAS.hargaBeli),true)||0),
hargaJual:resolveAliasValue(r,HEADER_ALIAS.hargaJual)===undefined?undefined:(_cellNum(resolveAliasValue(r,HEADER_ALIAS.hargaJual),true)||0),
hargaReseller:hargaResellerRaw!==''&&hargaResellerRaw!==undefined?_cellNum(hargaResellerRaw,true):null,
diskonPersen:resolveAliasValue(r,HEADER_ALIAS.diskonPersen)===undefined?undefined:(_cellNum(resolveAliasValue(r,HEADER_ALIAS.diskonPersen),false)||0)
};
}).filter(r=>r.name);
if(!this.parsedRows.length&&rows.length)this.headerError=buildHeaderErrorMsg(rows[0],HEADER_ALIAS.namaProduk,'Nama Produk');
}
},
_renderPreview(){
const box=document.getElementById('importShopExcelPreview');
const commitBtn=document.getElementById('importShopExcelCommitBtn');
if(!box)return;
if(!this.parsedRows.length){
const msg=this.headerError||'Tidak ada baris valid terbaca. Pastikan file punya kolom header sesuai hasil Export Excel (mis. "Nama Produk"/"Nama Produsen").';
box.innerHTML='<div class="u-fs12 u-t2">'+escapeHtml(msg)+'</div>';
if(commitBtn)commitBtn.disabled=true;
return;
}
let created=0,updated=0;
const rowsHtml=this.parsedRows.slice(0,50).map(r=>{
const exists=this.target==='produsen'
?D.produsen.find(p=>p.name.toLowerCase()===r.name.toLowerCase())
:D.products.find(p=>p.name.toLowerCase()===r.name.toLowerCase());
if(exists)updated++;else created++;
const statusLabel=exists?'🔄 update':'🆕 baru';
const sub=this.target==='produsen'
?(r.kontak||'')
:((r.stock===undefined?'stok dipertahankan':r.stock+' pcs')+' · '+(r.hargaJual===undefined?'harga jual dipertahankan':fmtFull(r.hargaJual)+(r.hargaJual>0?'':' ⚠️ harga jual 0 (kosong/tak terbaca)'))+' · '+(['stock','hargaBeli','hargaJual','diskonPersen'].filter(k=>r[k]!==undefined).join(', ')||'tidak ada kolom numerik untuk diperbarui'));
return`<div style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--border);font-size:12px"><span>${escapeHtml(r.name)}</span><span style="white-space:nowrap">${escapeHtml(sub)} <span class="u-t2">(${statusLabel})</span></span></div>`;
}).join('');
const moreNote=this.parsedRows.length>50?`<div class="u-fs11 u-t2" style="margin-top:6px">+${this.parsedRows.length-50} baris lain tidak ditampilkan di pratinjau (tetap ikut diimpor)</div>`:'';
box.innerHTML=`<div class="u-fs12 u-t2 u-mb8">${this.parsedRows.length} baris kebaca — ${created} baru, ${updated} update.</div>${rowsHtml}${moreNote}`;
if(commitBtn)commitBtn.disabled=false;
},
commit(){
if(!this.parsedRows.length){toast('⚠️ Belum ada data yang terbaca dari file');return;}
let created=0,updated=0;
if(this.target==='produsen'){
// Modul 16 (sesi ini): Import Excel Produsen Mutation Gate — reroute
// titik TULIS `pr.contact=...`/`pr.note=...`/`pr.jarakKm=...`/
// `pr.biayaPerKm=...`/`D.produsen.push({...object literal...})` mentah
// (target 'produsen', sebelumnya 0 gate — beda dgn target 'etalase' di
// bawah yang sudah digate Modul 14/15) lewat SupplierStore (SSOT SUDAH
// ADA, Modul 7), pola & fallback PERSIS SAMA dgn cabang 'etalase': guard
// typeof SupplierStore, 0 gate baru, 0 validasi baru.
// CATATAN mutateSetRoute(): gate itu all-or-nothing (jarakKm & biayaPerKm
// divalidasi BERSAMA, sesuai kontrak aslinya utk OngkirCalc.
// saveProdusenPref() yang SELALU kirim keduanya) — beda dari baris impor
// yang bisa punya SALAH SATU kolom kosong (independen). Supaya business
// logic partial-update yang sudah ada tidak berubah (instruksi sesi ini:
// tidak boleh ubah business logic), mutateSetRoute() DIPAKAI hanya saat
// kedua kolom terisi (pasangan lengkap, persis kontrak gate); saat cuma
// salah satu terisi, tetap assignment mentah SAMA PERSIS spt sebelum
// Modul 16 (bukan bypass baru — mengikuti scope gate yang sudah ada, tidak
// melebarkannya di luar kontraknya sendiri).
this.parsedRows.forEach(r=>{
let pr=D.produsen.find(x=>x.name.toLowerCase()===r.name.toLowerCase());
if(pr){
const newContact=r.kontak||pr.contact||'';
const newNote=r.catatan||pr.note||'';
if(typeof SupplierStore!=='undefined')SupplierStore.mutateUpdate(pr,{name:pr.name,contact:newContact,note:newNote});else{pr.contact=newContact;pr.note=newNote;}
if(r.jarakKm!==''&&r.biayaPerKm!==''){
if(typeof SupplierStore!=='undefined')SupplierStore.mutateSetRoute(pr,r.jarakKm,r.biayaPerKm);else{pr.jarakKm=r.jarakKm;pr.biayaPerKm=r.biayaPerKm;}
}else{
if(r.jarakKm!=='')pr.jarakKm=r.jarakKm;
if(r.biayaPerKm!=='')pr.biayaPerKm=r.biayaPerKm;
}
updated++;
} else {
const rawSupplier={id:'prd_'+Date.now()+'_'+uid(),name:r.name,contact:r.kontak||'',note:r.catatan||'',jarakKm:r.jarakKm||'',biayaPerKm:r.biayaPerKm||''};
if(typeof SupplierStore!=='undefined'){
const sr=SupplierStore.mutateCreate({name:r.name,contact:r.kontak||'',note:r.catatan||''});
if(sr.ok)D.produsen.push({...sr.supplier,id:rawSupplier.id,jarakKm:r.jarakKm||'',biayaPerKm:r.biayaPerKm||''});else D.produsen.push(rawSupplier);
}else{
D.produsen.push(rawSupplier);
}
created++;
}
});
save();closeModal('importShopExcelModal');renderProdusenList();
// Sesi C-lanjutan (§7 Sesi C): titik #5 "bulk import Excel" — 1 emit
// menutupi seluruh batch (created+updated), pola sama titik batch lain
// sesi ini (harga produsen, price/stock reko, weight-bulk), bukan
// per-baris (bisa ratusan baris di 1 file Excel).
if((created||updated)&&typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"import-excel",action:"produsen",created,updated});
toast(`✅ Import Produsen selesai: ${created} baru, ${updated} diperbarui`);
} else {
// Excel memakai mekanisme commit kanonis yang sama dengan Paste/CSV/PDF/Scan.
// Adapter ini mempertahankan semantik Excel: stok, harga, diskon, kategori,
// dan produsen dipetakan eksplisit; kolom harga reseller yang kosong tidak
// menimpa nilai lama.
const rows=this.parsedRows.map(r=>{
const produsenMatch=r.produsen?D.produsen.find(x=>String(x.name||'').toLowerCase()===String(r.produsen).toLowerCase()):null;
return {nama:r.name,kategori:r.kategori,stok:r.stock,hargaBeli:r.hargaBeli,hargaJual:r.hargaJual,
  hargaReseller:r.hargaReseller,diskonPersen:r.diskonPersen,produsenId:produsenMatch?produsenMatch.id:undefined};
});
const result=ShopDataIO.commitShopRows(rows);
if(!result||result.ok===false){toast('⚠️ Import Excel tidak disimpan. Periksa data dan coba lagi.');return;}
created=result.created||0;updated=result.updated||0;
save();closeModal('importShopExcelModal');renderProductList();
// Sesi C-lanjutan (§7 Sesi C): titik #5 "bulk import Excel" (cabang
// etalase/produk) — 1 emit menutupi seluruh batch, pola sama cabang
// produsen di atas.
if((created||updated)&&typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"import-excel",action:"etalase",created,updated});
toast(`✅ Import Etalase selesai: ${created} produk baru, ${updated} diperbarui`);
}
this.parsedRows=[];
}
};
function openImportShopExcelModal(target){return ImportShopExcel.open(target);}
function setImportShopExcelTarget(target,el){return ImportShopExcel.setTarget(target,el);}
function onImportShopExcelFileChange(evt){return ImportShopExcel.onFileSelected(evt);}
function commitImportShopExcel(){return ImportShopExcel.commit();}
