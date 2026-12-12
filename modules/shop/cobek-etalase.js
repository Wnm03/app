// cobek-etalase.js — Domain Shop bagian Etalase: katalog produk (tambah/edit/hapus,
// Dipindah ke modules/shop/cobek-etalase.js (Sesi 10 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// size-pairing bracket harga, bundle, modal stok tertanam), stok, & produsen terkait produk.
// Dipecah dari cobek.js (2026-07-12, file lama 1966 baris > 500 baris) menjadi 5 file:
// cobek-etalase.js, cobek-pricing.js, cobek-order.js, cobek-tx-cart.js, cobek-io.js —
// MURNI pemotongan baris (tanpa ubah urutan/logic), jadi harus tetap dimuat BERURUTAN
// persis seperti urutan di atas (lihat GROUP_A di build.js) supaya perilaku identik dgn
// cobek.js lama.

// cobek.js — Domain Shop: etalase/stok produk, produsen, order pelanggan, laporan omzet, data pelanggan,
// widget dashboard "🤖 Rekomendasi Harga Jual AI" (PriceRekoWidget, kw73) & "📦 Rekomendasi Restock AI"
// (StockRekoWidget, kw74) — keduanya rule-based, tanpa panggil AI/web search.
// Dipisah dari: features-etalase-piutang-renovai.js, features-renovasi-pajak-aset-order.js,
// features-budget-laporan-carnotes-pelanggan.js, features-gaji-shop-tagihan.js (kini transaksi.js),
// features-aiwidget-reminder-gdrive-search.js, backup-restore.js, modules-render.js
// PENTING: harus dimuat SETELAH features-helpers-global-security.js tidak wajib (D dipakai di dalam method, bukan top-level),
// tapi tetap taruh di GROUP_A dekat modul lain yg saling terkait (lihat build.js).
// CATATAN: dispatcher form transaksi gabungan (updateTxVehiclePanels/saveTx di transaksi.js,
// dulu di features-gaji-shop-tagihan.js) TETAP terpisah karena juga menangani domain
// BBM/Sparepart (Car Notes) — lihat PEMISAHAN-FILE-ROADMAP.md.

// isProductOwnershipSelf(p) — helper REUSE dari OwnershipEngine (Product Ownership
// Foundation, Inventory/Shop), pola PERSIS isCobekOwnershipSelf() (cobek-order.js,
// Sesi 194) / isVehicleOwnershipSelf() (vehicle-core.js, Sesi 196). Balikin true
// kalau kepemilikan EFEKTIF produk ini SELF (termasuk produk lama yg belum punya
// field `ownership` sama sekali — via OwnershipEngine.resolve() otomatis fallback
// ke SELF/DEFAULT, sekaligus jadi "migrasi" data lama: TIDAK perlu menulis ulang
// D.products yang sudah ada, field ownership dianggap SELF sampai produk itu
// diedit & disimpan ulang lewat Product Modal, saat itu field `ownership` baru
// dipatenkan eksplisit — sama persis pola saveVehicle()). Balikin false kalau
// ownership-nya salah satu dari INVESTOR/CUSTOMER/THIRD_PARTY/FAMILY. Guard typeof
// OwnershipEngine: kalau engine belum dimuat, fallback true (anggap SELF/tidak
// exclude apa pun), sama pola guard fungsi lain di atas.
function isProductOwnershipSelf(p){
if(typeof OwnershipEngine==='undefined')return true;
return OwnershipEngine.resolve(p).type==='SELF';
}
// ATTR_FORM_MAP — Tahap 10 (Generic Shop Engine — metadata-driven form wiring,
// OPSI B dikonfirmasi user: HTML form TETAP statis, TIDAK ada metadata UI baru
// ditambah ke AttributeStore.DEFINITIONS). Mapping LOKAL kode atribut generik
// (AttributeStore.DEFINITIONS[].code) -> {id elemen HTML form, nama field fisik
// asli} SEMATA-MATA supaya openModal()/save() bisa loop, BUKAN sumber kebenaran
// baru: `field` di sini harus selalu sama persis dgn `field` di
// AttributeStore.DEFINITIONS (modules/shop/generic/attribute-store.js) utk kode
// yang sama — dipakai sebagai fallback literal kalau AttributeStore belum
// dimuat (guard typeof, pola sama seluruh file ini), persis field yang dipakai
// manual assignment Tahap 9/sebelumnya (0 field baru, 0 kode baru).
const ATTR_FORM_MAP={
diskon_persen:{el:'pDiskon',field:'diskonPersen'},
berat_per_unit:{el:'pBeratPerUnit',field:'beratPerUnit'},
panjang:{el:'pPanjang',field:'panjang'},
lebar:{el:'pLebar',field:'lebar'},
tinggi:{el:'pTinggi',field:'tinggi'},
};
const Etalase={
editIdx:null,
// Filter katalog hanya state UI; tidak pernah ditulis ke D/backup.
filterState:{search:'',category:'*',stock:'*',sort:'saved',weight:'*'},
stockFilterStatus(product){if(typeof InventoryEngine!=='undefined'&&InventoryEngine.stockAvailabilityStatus)return InventoryEngine.stockAvailabilityStatus(product).status==='out'?'out':(typeof InventoryEngine.stockStatus==='function'?(InventoryEngine.stockStatus(product).stock<=2?'low':(InventoryEngine.stockStatus(product).stock<=5?'mid':'ok')):'ok');const n=Number(product&&product.stock);return Number.isFinite(n)?(n<=0?'out':(n<=2?'low':(n<=5?'mid':'ok'))):'out';},
weightMissing(product){const w=(typeof ProductStore!=='undefined')?ProductStore.getWeight(product):product&&product.beratPerUnit;return !w&&(((D.inventoryTransfers||[]).some(t=>(t.items||[]).some(it=>sameId(it.productId,product&&product.id))))||((D.deliveryPlans||[]).some(dp=>(dp.items||[]).some(it=>sameId(it.productId,product&&product.id)))));},
setSearch(value){this.filterState.search=String(value||'');this.renderList();},
setCategory(value){this.filterState.category=value||'*';this.renderList();},
setStock(value){this.filterState.stock=value||'*';this.renderList();},
setWeight(value){this.filterState.weight=value||'*';this.renderList();},
setSort(value){this.filterState.sort=value||'saved';this.renderList();},
resetFilters(){this.filterState={search:'',category:'*',stock:'*',sort:'saved',weight:'*'};const si=document.getElementById('etalaseSearchInput');if(si)si.value='';this.renderList();},
// Toolbar dipecah dua supaya kolom cari TIDAK ikut dibangun ulang:
//  - #etalaseFilterSearch : statis, dibangun sekali (fokus/keyboard HP aman saat mengetik)
//  - #etalaseFilterToolbar: chip/sort/penghitung, boleh dirender ulang tiap perubahan filter
renderFilterSearch(){
const host=document.getElementById('etalaseFilterSearch');
if(!host)return;
const built=host.getAttribute&&host.getAttribute('data-built')==='1'&&host.innerHTML;
if(built)return;
host.innerHTML=`<input class="fi" id="etalaseSearchInput" type="search" aria-label="Cari nama produk" placeholder="Cari nama produk..." value="${escapeHtml(this.filterState.search)}" data-oninput="Etalase.setSearch" data-oninput-args='["$value"]'>`;
if(host.setAttribute)host.setAttribute('data-built','1');
},
renderFilterToolbar(total,shown){
this.renderFilterSearch();
const host=document.getElementById('etalaseFilterToolbar');
if(!host)return;
const products=D.products||[];
const cats=[];
products.forEach(p=>{const id=p&&p.kategoriId;const key=id==null||id===''?'__none':String(id);if(!cats.some(c=>c.id===key))cats.push({id:key,name:key==='__none'?'Tanpa kategori':shopKategoriName(id)||'Tanpa kategori'});});
if(this.filterState.category!=='*'&&!cats.some(c=>c.id===this.filterState.category))this.filterState.category='*';
const chip=(label,action,value,active)=>`<button type="button" class="chip-btn${active?' active':''}" data-filter-action="${action}" data-args="${escapeHtml(JSON.stringify([value]))}">${escapeHtml(label)}</button>`;
const sortOpt=(v,l)=>`<option value="${v}" ${this.filterState.sort===v?'selected':''}>${l}</option>`;
host.innerHTML=`<div class="etalase-chip-rail"><div class="filter-scroll u-mb6">${chip('Semua kategori','Etalase.setCategory','*',this.filterState.category==='*')}${cats.map(c=>chip(c.name,'Etalase.setCategory',c.id,this.filterState.category===c.id)).join('')}</div><div class="filter-scroll u-mb6">${[['*','Semua'],['out','Habis'],['low','Menipis'],['mid','Terbatas'],['ok','Aman']].map(x=>chip(x[1],'Etalase.setStock',x[0],this.filterState.stock===x[0])).join('')}</div><div class="filter-scroll u-mb6">${chip('Semua berat','Etalase.setWeight','*',this.filterState.weight==='*')}${chip('Berat belum diisi','Etalase.setWeight','missing',this.filterState.weight==='missing')}</div></div><div class="u-flex u-gap8 u-mb8"><select class="fs u-flex1" aria-label="Urutkan produk" data-onchange="Etalase.setSort" data-onchange-args='["$value"]'>${sortOpt('saved','Urutan simpan')}${sortOpt('az','Nama A-Z')}${sortOpt('za','Nama Z-A')}${sortOpt('stockAsc','Stok terendah')}${sortOpt('stockDesc','Stok tertinggi')}${sortOpt('priceAsc','Harga jual terendah')}${sortOpt('priceDesc','Harga jual tertinggi')}</select><button type="button" class="btn btn-ghost btn-sm" data-action="Etalase.resetFilters">Reset filter</button></div><div class="u-fs12 u-t2 u-mb8" aria-live="polite">${shown} dari ${total} produk</div>`;
if(host.querySelectorAll)host.querySelectorAll('[data-filter-action]').forEach(b=>b.setAttribute('data-action',b.getAttribute('data-filter-action')));
},
// stockKoreksiState — flag toggle "🔍 Ini Koreksi Stok (Stok Opname)" (checkbox
// #pStockKoreksiBtn, productModal). Pola PERSIS accIncludeState (akun.js) — state
// module-level, bukan dibaca langsung dari DOM checkbox biasa krn UI-nya chip-btn
// toggle (bukan <input type=checkbox>). Direset ke false tiap openModal() dibuka
// (baris reset field lain, ~openModal()), dibaca sekali di _saveInner() saat submit.
// TIDAK disimpan ke D — murni switch UI sesaat, tidak perlu persist antar sesi modal.
stockKoreksiState:false,
toggleStockKoreksi(){this.stockKoreksiState=!this.stockKoreksiState;this.updateStockKoreksiBtn();},
updateStockKoreksiBtn(){
const btn=document.getElementById('pStockKoreksiBtn');
// Guard btn.classList (bukan cuma !btn) — beberapa test harness pakai stub DOM
// minimal yg mengembalikan objek utk id yg tidak dikenal tapi TANPA classList
// asli (pola sama toggleAccInclude() TIDAK punya guard ini krn akun.js tidak
// pernah dites lewat harness minimal itu; di sini kita perlu lebih defensif).
if(!btn||!btn.classList)return;
btn.classList.toggle('active',this.stockKoreksiState);
btn.textContent=this.stockKoreksiState?'✓ Aktif':'Nonaktif';
},
expandedKatId:null,
// pairKey/parseSizeName (kw206-cobek-size-pairing): banyak produk shop dijual "2 ukuran 1 harga"
// (mis. "Lumpang 20cm" & "lumpang 19cm" sama-sama masuk bracket harga "19-20cm"). Nama produk
// ditulis bebas per-unit stok (ukuran presisi tiap batu beda-beda), tapi HARGA & rekomendasi
// margin/kecepatan-jual seharusnya dianggap satu kelompok per bracket ganjil-genap 2cm, supaya tidak
// pecah jadi angka yang saling tidak nyambung (lihat keluhan user: estimasi PriceReko & restock utk
// tiap ukuran individual saling beda2 padahal harusnya sama). Dikecualikan: kategori "alu"/"muntu"
// (harga per-ukuran, TIDAK dipasangkan) — sesuai instruksi user, bukan berdasar kategoriId (D.cobekKategori
// dipakai untuk tier ukuran umum Kecil/Sedang/Besar, BUKAN bentuk barang), tapi berdasar kata pertama
// di NAMA produk itu sendiri ("sync otomatis sesuai nama").
parseSizeName(name){
if(!name)return null;
const m=String(name).trim().match(/^([a-zA-Z]+)\s+(\d+)(?:\s*[-–]\s*(\d+))?\s*cm(.*)$/i);
if(!m)return null;
return{shape:m[1].toLowerCase(),size1:parseInt(m[2],10),size2:m[3]?parseInt(m[3],10):null,suffix:m[4].trim().toLowerCase()};
},
NO_PAIR_SHAPES:['alu','muntu','munthu','munthu/ulekan'],
// bracketRange — shape+bracket TANPA suffix (dipakai buat mencocokkan bundle "+alu/+muntu" ke produk
// dasarnya yg polos, lihat bundleAddonShape/applyBundleLinkedStock kw207-cobek-bundle-addon).
bracketRange(product){
if(!product||!product.name)return null;
const parsed=this.parseSizeName(product.name);
if(!parsed)return null;
if(this.NO_PAIR_SHAPES.includes(parsed.shape))return null;
let start,end;
if(parsed.size2!=null){start=Math.min(parsed.size1,parsed.size2);end=Math.max(parsed.size1,parsed.size2);}
else{start=(parsed.size1%2===0)?parsed.size1-1:parsed.size1;end=start+1;}
return`${parsed.shape}|${start}-${end}`;
},
pairKey(product){
const range=this.bracketRange(product);
if(!range)return null;
const parsed=this.parseSizeName(product.name);
return`${range}|${parsed.suffix}`;
},
// bundleAddonShape (kw207-cobek-bundle-addon) — user jelaskan: produk kayak "Cobek 19-20cm+muntu"
// / "Lumpang 20cm+alu" itu BUKAN cuma nama, tapi bundle sungguhan = 1 cobek/lumpang ukuran itu + 1
// alu/muntu digabung jual 1 harga. Balikin 'alu'/'muntu' kalau nama produk mengandung penanda itu
// di suffix (bagian sesudah "...cm"), else null.
bundleAddonShape(product){
const parsed=this.parseSizeName(product&&product.name);
if(!parsed)return null;
const m=parsed.suffix.match(/\b(alu|muntu)\b/i);
return m?m[1].toLowerCase():null;
},
pairLabel(product){
const parsed=this.parseSizeName(product.name);
if(!parsed)return product.name;
const key=this.pairKey(product);
if(!key)return product.name;
const range=key.split('|')[2];
const shapeCap=parsed.shape.charAt(0).toUpperCase()+parsed.shape.slice(1);
return`${shapeCap} ${range}cm${parsed.suffix?' '+parsed.suffix:''}`;
},
pairSiblings(product){
const key=this.pairKey(product);
if(!key)return[];
return(D.products||[]).filter(p=>p.id!==product.id&&this.pairKey(p)===key);
},
// syncPairedPrice — dipanggil sesudah save() produk. Kalau produk ini punya pasangan ukuran
// (pairKey non-null) & Harga Jual-nya beda dari pasangannya, samakan SEMUA pasangan ke harga yg baru
// disimpan (yang terakhir diedit menang), lalu kasih toast biar user tahu ada produk lain yg ikut
// ke-update otomatis.
syncPairedPrice(product){
const siblings=this.linkedSiblings(product);
if(!siblings.length)return;
const changed=siblings.filter(s=>s.hargaJual!==product.hargaJual);
if(!changed.length)return;
changed.forEach(s=>{if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(s,'hargaJual',product.hargaJual);else s.hargaJual=product.hargaJual;});
save();
this.renderList();
toast(`🔗 Harga Jual ${changed.length} produk pasangan/gabungan (${changed.map(s=>s.name).join(', ')}) ikut disinkron ke ${fmtFull(product.hargaJual)}`,6000);
},
// groupSiblings/linkedSiblings/openMergeModal/confirmMerge/unlinkFromGroup (kw209-cobek-manual-merge):
// user minta cara GABUNGKAN 2+ produk (nama bebas, tidak harus ikut pola ukuran "Bentuk NNcm") jadi
// 1 harga tanpa edit satu-satu, beda dari pairKey (otomatis dari nama) di atas -- ini manual, user pilih
// sendiri produk mana saja lewat modal, ditandai field product.priceGroupId (id grup bebas). Kedua
// mekanisme (pairKey & priceGroupId) digabung lewat linkedSiblings() supaya syncPairedPrice satu pintu.
groupSiblings(product){
if(!product||!product.priceGroupId)return[];
return(D.products||[]).filter(p=>p.id!==product.id&&p.priceGroupId===product.priceGroupId);
},
linkedSiblings(product){
const seen=new Set();
const out=[];
[...this.pairSiblings(product),...this.groupSiblings(product)].forEach(s=>{
if(!seen.has(s.id)){seen.add(s.id);out.push(s);}
});
return out;
},
mergeSelectedIds:new Set(),
openMergeModal(){
this.mergeSelectedIds=new Set();
const search=document.getElementById('mergeProductSearch');
if(search)search.value='';
const priceInput=document.getElementById('mergeProductPrice');
if(priceInput){priceInput.value='';delete priceInput.dataset.userEdited;priceInput.oninput=()=>{priceInput.dataset.userEdited='1';};}
this.renderMergeList();
openModal('mergeProductModal');
},
renderMergeList(){
const el=document.getElementById('mergeProductList');
if(!el)return;
const q=(document.getElementById('mergeProductSearch')?.value||'').toLowerCase().trim();
const list=(D.products||[]).filter(p=>!q||p.name.toLowerCase().includes(q));
if(!list.length){el.innerHTML='<div class="empty"><div class="empty-text">Tidak ada produk cocok</div></div>';this.updateMergeFooter();return;}
el.innerHTML=list.map(p=>{
const checked=this.mergeSelectedIds.has(p.id)?'checked':'';
const groupInfo=p.priceGroupId?` <span style="color:var(--accent);font-size:11px;font-weight:700">🔗 sudah gabung (${this.groupSiblings(p).length+1} produk)</span>`:'';
return`<label style="display:flex;align-items:center;gap:10px;padding:10px 4px;border-bottom:1px solid var(--border);cursor:pointer">
<input type="checkbox" ${checked} data-action="Etalase.toggleMergeSelect" data-args='["${escapeHtml(p.id)}","$el"]' style="width:18px;height:18px;flex-shrink:0">
<div style="flex:1"><div style="font-size:13px;font-weight:600">${escapeHtml(p.name)}${groupInfo}</div><div style="font-size:11px;color:var(--text2)">${fmt(p.hargaJual)}</div></div>
</label>`;
}).join('');
this.updateMergeFooter();
},
toggleMergeSelect(id,el){
const checked=el&&el.checked;
if(checked)this.mergeSelectedIds.add(id);else this.mergeSelectedIds.delete(id);
this.updateMergeFooter();
},
updateMergeFooter(){
const n=this.mergeSelectedIds.size;
const btn=document.getElementById('mergeProductConfirmBtn');
const txt=document.getElementById('mergeProductPreviewText');
const priceWrap=document.getElementById('mergeProductPriceWrap');
const priceInput=document.getElementById('mergeProductPrice');
if(n>=2){
if(btn)btn.disabled=false;
if(txt)txt.textContent=`${n} produk dipilih — akan disamakan ke 1 harga`;
if(priceWrap)priceWrap.style.display='';
if(priceInput&&!priceInput.dataset.userEdited){
const firstId=[...this.mergeSelectedIds][0];
const firstP=(D.products||[]).find(p=>p.id===firstId);
if(firstP)priceInput.value=firstP.hargaJual;
}
}else{
if(btn)btn.disabled=true;
if(txt)txt.textContent='Pilih minimal 2 produk';
if(priceWrap)priceWrap.style.display='none';
}
},
confirmMerge(){
const ids=[...this.mergeSelectedIds];
if(ids.length<2){toast('⚠️ Pilih minimal 2 produk');return;}
const priceInput=document.getElementById('mergeProductPrice');
const rawPrice=priceInput?.value??'';
const parsedPrice=typeof parseIdNumber==='function'?parseIdNumber(rawPrice,{min:1}):Number(rawPrice);
const price=Number.isFinite(parsedPrice)?Math.round(parsedPrice):NaN;
if(!Number.isFinite(price)||price<=0){toast('⚠️ Harga jual gabungan harus berupa angka lebih dari 0');return;}
const selected=ids.map(id=>(D.products||[]).find(p=>p.id===id)).filter(Boolean);
let groupId=null;
for(const p of selected){if(p.priceGroupId){groupId=p.priceGroupId;break;}}
if(!groupId)groupId='pg_'+Date.now();
const allMembers=new Set(selected.map(p=>p.id));
(D.products||[]).forEach(p=>{if(p.priceGroupId===groupId)allMembers.add(p.id);});
const names=[];
(D.products||[]).forEach(p=>{
if(allMembers.has(p.id)){p.priceGroupId=groupId;if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(p,'hargaJual',price);else p.hargaJual=price;names.push(p.name);}
});
save();
this.renderList();
closeModal('mergeProductModal');
toast(`🔗 ${allMembers.size} produk digabung ke 1 harga ${fmtFull(price)}: ${names.join(', ')}`,6000);
},
async unlinkFromGroup(i){
const p=D.products[i];
if(!p||!p.priceGroupId)return;
if(!await askConfirm(`Lepas "${p.name}" dari grup harga gabungan? Harga produk lain di grup tidak berubah, tapi produk ini tidak akan ikut ke-update otomatis lagi.`))return;
delete p.priceGroupId;
save();
this.renderList();
toast('🔓 Produk dilepas dari grup harga');
},
// duplicateProduct(i) — Tahap 5 (Generic Shop Engine, UI Duplicate Product).
// Tombol BARU di kartu katalog yang murni memakai ProductRepository.cloneProduct()
// (Tahap 4, modules/shop/generic/product-repository.js) + ProductRepository.saveProduct()
// (upsert PURE) — TIDAK menyentuh Etalase.save() atau alur create/update existing sama
// sekali. cloneProduct() sendiri sudah final sejak Tahap 4: id baru, deep clone, stock
// dipaksa 0, field lain (harga/kategori/produsen/ownership/atribut fisik/hargaByProdusen/
// priceGroupId) tetap sama persis dgn produk asal — TIDAK diubah di sini.
// Alur: cloneProduct(product) -> {ok,product:clone} -> saveProduct(D.products, clone)
// (PURE upsert, balikin array baru krn clone.id belum ada di D.products jadi selalu
// APPEND) -> D.products diganti dgn array baru itu -> save() (fungsi global existing,
// SAMA persis yang dipanggil di seluruh CRUD produk lain, bukan Etalase.save()) -> renderList().
// Guard `typeof ProductRepository==='undefined'`: kalau modul Tahap 4 belum dimuat (mis.
// urutan build lama/parsial), tombol ini disembunyikan total di renderList() (lihat di bawah)
// supaya tidak ada tombol mati — backward compatible, 0 breaking change kalau file itu
// belum ada di suatu build.
async duplicateProduct(i){
if(typeof ProductRepository==='undefined')return;
const p=D.products[i];
if(!p)return;
if(!await askConfirm(`Duplikat produk "${p.name}"? Salinan baru akan dibuat dgn stok 0, harga & atribut lain sama persis.`))return;
const cloneResult=ProductRepository.cloneProduct(p);
if(!cloneResult.ok){toast('⚠️ Gagal duplikat produk: '+cloneResult.reason);return;}
const saveResult=ProductRepository.saveProduct(D.products,cloneResult.product);
if(!saveResult.ok){toast('⚠️ Gagal menyimpan hasil duplikat: '+saveResult.reason);return;}
if(typeof ShopCanonicalWriter!=='undefined'){const _wr=ShopCanonicalWriter.replaceSnapshot(saveResult.products);if(!_wr.ok)throw new Error(_wr.reason||'Gagal menyimpan produk');}else D.products=saveResult.products;
save();
this.renderList();
toast(`✅ "${p.name}" diduplikat sbg "${cloneResult.product.name}" (stok 0)`);
},

// totalModalStok/totalNilaiJualStok (kw208-cobek-modal-stok) — total uang modal (HPP) yg masih
// "tertanam" di stok gudang (belum jadi uang tunai lagi sampai terjual), & estimasi nilai jualnya
// kalau semua stok itu laku di Harga Jual sekarang. Dipakai di kartu ringkasan tab Shop (cModalStok/
// cNilaiJualStok) & disuntikkan ke konteks chat AI (features-aiwidget-reminder-gdrive-search.js)
// supaya analisa keuangan AI tahu ada uang yg "nyangkut" di bentuk barang, bukan cuma saldo akun.
// Tahap 2 (Generic Shop Engine, Pricing & Inventory Integration): pembacaan
// harga/stok di bawah ini dialihkan lewat InventoryService/PricingService
// (modules/shop/generic/*.js, Tahap 1) kalau sudah dimuat — guard typeof +
// fallback ke rumus asli (baca hargaBeli/hargaJual/stock langsung) kalau
// belum, PERSIS pola guard yang sudah dipakai di seluruh file ini (mis.
// isProductOwnershipSelf). 0 rumus baru, 0 perubahan hasil: InventoryService.
// totalValue()/PricingService.getCost()/getRetail() 100% delegasi balik ke
// field asli yang sama (lihat generic/pricing-service.js §PRICE_TYPES).
totalModalStok(){
const self=(D.products||[]).filter(isProductOwnershipSelf);
if(typeof InventoryService!=='undefined')return InventoryService.totalValue(self,'cost');
return self.reduce((s,p)=>s+((p.stock||0)*(p.hargaBeli||0)),0);
},
totalNilaiJualStok(){
const self=(D.products||[]).filter(isProductOwnershipSelf);
if(typeof InventoryService!=='undefined')return InventoryService.totalValue(self,'retail');
return self.reduce((s,p)=>s+((p.stock||0)*(p.hargaJual||0)),0);
},
renderModalStat(){
const elModal=document.getElementById('cModalStok');
const elJual=document.getElementById('cNilaiJualStok');
if(elModal)elModal.textContent=fmt(this.totalModalStok());
if(elJual)elJual.textContent=fmt(this.totalNilaiJualStok());
},
openModal(idx,callback){
this.editIdx=(typeof idx==='number')?idx:null;
// Sesi lanjutan KasirAcc (item #2 audit dropdown produk/akun Shop) — callback opsional,
// dipanggil di akhir _saveInner() dgn produk yg baru dibuat/diedit, persis pola
// accModalCallback/openAccModal() (modules/finance/akun.js) & catModalCallback/openCatModal()
// (modules/finance/kategori.js). Direset ke null tiap kali openModal() dipanggil ulang.
this.modalCallback=typeof callback==='function'?callback:null;
const isEdit=this.editIdx!==null;
document.getElementById('productModalTitle').textContent=isEdit?'Edit Produk':'Tambah Produk';
const p=isEdit?D.products[this.editIdx]:null;
document.getElementById('pName').value=p?p.name:'';
document.getElementById('pStock').value=p?p.stock:'';
const pKatObj=p?((typeof ProductStore!=='undefined')?ProductStore.getCategory(p):null):null;
document.getElementById('pKategori').value=p?(pKatObj?pKatObj.name:shopKategoriName(p.kategoriId)):'';
document.getElementById('pKategoriList').innerHTML=D.cobekKategori.map(k=>`<option value="${escapeHtml(k.name)}">`).join('');
const pProdusenEl=document.getElementById('pProdusen');
if(pProdusenEl){
pProdusenEl.innerHTML='<option value="">— Tanpa produsen —</option>'+D.produsen.map(pr=>`<option value="${escapeHtml(pr.id)}">${escapeHtml(pr.name)}</option>`).join('')+'<option value="__new__">➕ Produsen Baru</option>';
pProdusenEl.value=p&&p.produsenId?p.produsenId:'';
}
// Tahap 11 (Generic Shop Engine — audit sisa hardcode Product UI): 3 field
// harga di form (Beli/Jual/Reseller) dialihkan lewat PricingService kalau
// sudah dimuat, PERSIS pola yang sudah dipakai renderList() sejak Tahap 7
// (lihat komentar §Tahap 7 di renderList() bawah) — guard typeof + fallback
// baca field asli langsung kalau belum dimuat. 0 rumus baru, 0 perubahan
// nilai: PricingService.getCost/getRetail/getReseller 100% delegasi balik
// ke field yang sama.
const pBeliVal=p?((typeof PricingService!=='undefined')?PricingService.getCost(p):p.hargaBeli):'';
document.getElementById('pBeli').value=pBeliVal;
const pJualVal=p?((typeof PricingService!=='undefined')?PricingService.getRetail(p):p.hargaJual):'';
document.getElementById('pJual').value=pJualVal;
const pResellerRaw=p?((typeof PricingService!=='undefined')?PricingService.getReseller(p):p.hargaReseller):null;
document.getElementById('pReseller').value=pResellerRaw?pResellerRaw:'';
// Tahap 10 (Generic Shop Engine — metadata-driven form wiring, OPSI B):
// 5 assignment manual Tahap 9 di atas diganti loop terhadap ATTR_FORM_MAP
// (mapping lokal, lihat definisinya di atas file ini). Tiap iterasi TETAP
// baca lewat AttributeStore.getAttribute() (guard typeof, pola sama persis
// Tahap 9) dgn fallback literal `p[map.field]` kalau AttributeStore belum
// dimuat — 0 rumus baru, hasil byte-identik dgn 5 baris manual sebelumnya.
// HTML form/modals.js TIDAK disentuh (OPSI B dikonfirmasi user), cuma cara
// BACA nilai atribut yang di-generic-kan di level JS.
Object.keys(ATTR_FORM_MAP).forEach((code)=>{
const map=ATTR_FORM_MAP[code];
const el=document.getElementById(map.el);
const val=(typeof AttributeStore!=='undefined')?AttributeStore.getAttribute(p||{},code):(p&&p[map.field]);
if(el)el.value=val?val:'';
});
const pAccEl=document.getElementById('pAcc');
if(pAccEl) pAccEl.innerHTML=D.accounts.map(a=>`<option value="${escapeHtml(a.id)}">${escapeHtml(a.emoji||'')} ${escapeHtml(a.name)}</option>`).join('');
const hint=document.getElementById('pAccHint');
if(hint) hint.textContent=isEdit?'Hanya dipakai kalau angka Stok di atas kamu naikkan (tambah stok) — selisihnya tercatat otomatis sebagai pengeluaran modal.':'Stok awal akan tercatat otomatis sebagai pengeluaran modal dari akun ini.';
// Ownership (Product Ownership Foundation) — dropdown pakai OwnershipEngine.TYPES,
// pola PERSIS _populateVehOwnershipSelect() (vehicle-core.js, Sesi 231). Produk
// lama tanpa field ownership: resolve() fallback ke SELF/DEFAULT.
const pOwnSel=document.getElementById('pOwnership');
if(pOwnSel){
if(typeof OwnershipEngine!=='undefined'){
pOwnSel.innerHTML=OwnershipEngine.TYPES.map(t=>'<option value="'+escapeHtml(t)+'">'+escapeHtml(OwnershipEngine.label(t))+'</option>').join('');
pOwnSel.value=OwnershipEngine.resolve(p||{}).type;
}else{
pOwnSel.innerHTML='<option value="SELF">Milik Sendiri</option>';
pOwnSel.value='SELF';
}
}
PriceReko.reset();
// Reset toggle "🔍 Ini Koreksi Stok" tiap modal dibuka — checkbox chip-btn ini
// TIDAK ada reset otomatis bawaan (beda dari <input> form biasa yg auto-reset via
// value assignment di atas), jadi wajib direset manual di sini, pola SAMA PERSIS
// titik reset field lain di openModal() ini.
this.stockKoreksiState=false;
this.updateStockKoreksiBtn();
// S238 (Inventory Movement): render rantai lokasi barang ke
// #productMovementList, reuse BusinessFlowPresenter.renderMovement()
// (S237 lifecycle + D.cobek/D.products yg SUDAH ADA) — kosong/diam2 kalau
// produk baru (belum punya id, belum ada di D.products).
if (typeof BusinessFlowPresenter !== 'undefined' && p) {
BusinessFlowPresenter.renderMovement(p.id);
} else {
const elMv = document.getElementById('productMovementList');
if (elMv) elMv.innerHTML = '';
}
// Sesi s478 (Koreksi Stok / Stok Opname): render riwayat log koreksi stok ke
// #productStockCorrectionList (tepat di bawah #productMovementList), reuse
// BusinessFlowPresenter.renderStockCorrections() (pola PERSIS renderMovement()
// di atas) — kosong/diam2 kalau produk baru (belum punya id, belum ada di
// D.products), sama guard p/BusinessFlowPresenter yg sudah ada di atas.
if (typeof BusinessFlowPresenter !== 'undefined' && BusinessFlowPresenter.renderStockCorrections) {
BusinessFlowPresenter.renderStockCorrections(p ? p.id : null);
} else {
const elSc = document.getElementById('productStockCorrectionList');
if (elSc) elSc.innerHTML = '';
}
// S379: entry point UI Purchase Order (lanjutan S378 — createPurchaseOrder()/
// receivePurchaseOrder() sebelumnya cuma bisa dipanggil programatik). Sama
// pola persis renderMovement() di atas — guard BusinessFlowPresenter+p,
// kosongkan kalau produk baru (belum punya id).
if (typeof BusinessFlowPresenter !== 'undefined' && BusinessFlowPresenter.renderPurchaseOrderBox) {
BusinessFlowPresenter.renderPurchaseOrderBox(p ? p.id : null);
} else {
const elPo = document.getElementById('productPurchaseOrderBox');
if (elPo) elPo.innerHTML = '';
}
// Sesi lanjutan S379: riwayat SEMUA Purchase Order per produk (bukan cuma
// yg terbaru) — reuse guard p/BusinessFlowPresenter yg SUDAH ADA di atas,
// sama pola persis renderPurchaseOrderBox().
if (typeof BusinessFlowPresenter !== 'undefined' && BusinessFlowPresenter.renderPurchaseOrderHistory) {
BusinessFlowPresenter.renderPurchaseOrderHistory(p ? p.id : null);
} else {
const elPoHist = document.getElementById('productPurchaseOrderHistory');
if (elPoHist) elPoHist.innerHTML = '';
}
openModal('productModal');
},
async onProdusenChange(){
const sel=document.getElementById('pProdusen');
if(!sel)return;
if(sel.value==='__new__'){
const name=await showPromptModal({title:'Produsen Baru',message:'Nama produsen baru:',icon:'🏭'});
if(name&&name.trim()){
// Modul 10 — inline "Produsen Baru" dialihkan lewat SupplierStore.mutateCreate()
// (SSOT Tahap 7, sudah battle-tested di Produsen.save()), guard typeof + fallback
// raw PERSIS literal lama (id generator SAMA: 'prd_'+Date.now()).
let np;
if(typeof SupplierStore!=='undefined'){
const hasil=SupplierStore.mutateCreate({name:name.trim(),contact:'',note:''});
np=hasil.ok?hasil.supplier:{id:'prd_'+Date.now(),name:name.trim(),contact:'',note:''};
}else{
np={id:'prd_'+Date.now(),name:name.trim(),contact:'',note:''};
}
D.produsen.push(np);
save();
sel.innerHTML='<option value="">— Tanpa produsen —</option>'+D.produsen.map(pr=>`<option value="${escapeHtml(pr.id)}">${escapeHtml(pr.name)}</option>`).join('')+'<option value="__new__">➕ Produsen Baru</option>';
sel.value=np.id;
} else { sel.value=''; }
}
const isEdit=this.editIdx!==null;
if(isEdit&&sel.value){
const p=D.products[this.editIdx];
if(p&&p.hargaByProdusen&&p.hargaByProdusen[sel.value]){
document.getElementById('pBeli').value=p.hargaByProdusen[sel.value];
}
}
// kw192-ongkir-produsen-pref: ganti Produsen -> reset Etape1 (jarak/ongkos Ambil ke Produsen) lalu
// isi ulang dari preferensi produsen yang baru dipilih (kalau ada & panel Ongkir sedang kebuka).
const ongkirKmEl=document.getElementById('ongkirKmProdusen');
const ongkirBiayaEl=document.getElementById('ongkirBiayaProdusen');
if(ongkirKmEl)ongkirKmEl.value='';
if(ongkirBiayaEl)ongkirBiayaEl.value='';
if(typeof OngkirCalc!=='undefined'){
OngkirCalc.prefillFromProdusen();
OngkirCalc.calc();
}
},
save(){return withSaveGuard('etalase','productModal',Etalase._saveInner.bind(Etalase));},
_saveInner(){
const name=document.getElementById('pName').value.trim();
const stock=parseInt(document.getElementById('pStock').value)||0;
const kategoriName=document.getElementById('pKategori').value.trim();
const produsenSel=document.getElementById('pProdusen');
const produsenId=produsenSel&&produsenSel.value!=='__new__'?produsenSel.value:'';
const hargaBeli=parseFloat(document.getElementById('pBeli').value)||0;
const hargaJual=parseFloat(document.getElementById('pJual').value)||0;
const hargaReseller=parseFloat(document.getElementById('pReseller').value)||null;
// Tahap 10 (Generic Shop Engine — metadata-driven form wiring, OPSI B):
// 5 parseFloat() manual di atas diganti loop terhadap ATTR_FORM_MAP (mapping
// lokal, definisi di atas file ini, dipakai jg oleh openModal()). pDiskon
// SENGAJA TIDAK diberi guard elemen (sama seperti baris manual sebelumnya —
// satu-satunya field yang selalu diasumsikan ada di form, 0 perubahan
// perilaku), field lain (beratPerUnit/panjang/lebar/tinggi) tetap guard
// elemen ada/tidak seperti sebelumnya. Hasil: object attrVals dgn key = nama
// field fisik asli (persis nama variabel lama), dipakai ke fieldsBaru via
// spread di bawah — 0 rumus baru, 0 field baru, nilai byte-identik.
const attrVals={};
Object.keys(ATTR_FORM_MAP).forEach((code)=>{
const map=ATTR_FORM_MAP[code];
if(code==='diskon_persen'){
attrVals[map.field]=parseFloat(document.getElementById(map.el).value)||0;
return;
}
const el=document.getElementById(map.el);
attrVals[map.field]=el?(parseFloat(el.value)||0):0;
});
const {diskonPersen,beratPerUnit,panjang,lebar,tinggi}=attrVals;
if(!name||!Number.isFinite(hargaJual)||hargaJual<=0){toast('⚠️ Nama wajib diisi dan harga jual harus lebih dari 0');return;}
// R7 #102: cegah nominal harga negatif dan diskon di luar 0–100 sebelum form menulis produk.
if(!Number.isFinite(hargaBeli)||hargaBeli<0||(hargaReseller!==null&&(!Number.isFinite(hargaReseller)||hargaReseller<0))||!Number.isFinite(diskonPersen)||diskonPersen<0||diskonPersen>100){toast('⚠️ Harga beli/reseller tidak boleh negatif dan diskon harus 0–100%');return;}
const _normProductName=(v)=>String(v||'').normalize('NFKC').trim().replace(/\s+/g,' ').toLocaleLowerCase('id');
const _duplicateProduct=D.products.find((p,i)=>i!==this.editIdx&&_normProductName(p&&p.name)===_normProductName(name));
if(_duplicateProduct){toast('⚠️ Nama produk sudah ada: '+_duplicateProduct.name+' — gunakan Edit/Gabung Harga bila memang produk yang sama.');return;}
if(stock<0&&typeof confirm==='function'&&!confirm('Stok produk negatif ('+stock+'). Lanjutkan sebagai koreksi stok?'))return;
const _stockBeforeWarning=this.editIdx!==null&&D.products[this.editIdx]?(Number(D.products[this.editIdx].stock)||0):0;
if(stock>_stockBeforeWarning&&hargaBeli<=0&&typeof confirm==='function'&&!confirm('Harga beli/modal masih Rp 0. Stok bertambah tanpa biaya pembelian yang tercatat di Keuangan, sehingga laba dapat terlihat terlalu tinggi. Tetap simpan?'))return;
if(hargaBeli>0&&hargaJual<hargaBeli&&typeof confirm==='function'&&!confirm('Harga jual lebih rendah daripada harga beli. Produk akan berpotensi rugi. Tetap simpan?'))return;
if(hargaBeli>0&&hargaJual===hargaBeli&&typeof confirm==='function'&&!confirm('Harga jual sama dengan harga beli (belum menghitung biaya lain). Tetap simpan?'))return;
if(hargaJual>999000000000||hargaBeli>999000000000||(hargaReseller!==null&&hargaReseller>999000000000)){toast('⚠️ Harga maksimal Rp 999.000.000.000');return;}
const accId=document.getElementById('pAcc')?document.getElementById('pAcc').value:D.accounts[0]?.id;
const prevStock=this.editIdx!==null?(D.products[this.editIdx].stock||0):0;
const delta=stock-prevStock;
const kategoriId=resolveShopKategori(kategoriName);
// Ownership (Product Ownership Foundation) — dibaca dari dropdown, divalidasi/
// dinormalisasi via OwnershipEngine, pola PERSIS saveVehicle() (vehicle-core.js).
// Ini juga jadi titik "migrasi": produk lama yang belum punya field ownership
// (dianggap SELF lewat resolve() sampai titik ini) dipatenkan eksplisit begitu
// diedit & disimpan ulang lewat modal ini.
const ownRawP=document.getElementById('pOwnership')?.value;
const ownership=(typeof OwnershipEngine!=='undefined'&&OwnershipEngine.isValidType(ownRawP))?OwnershipEngine.normalize(ownRawP):(typeof OwnershipEngine!=='undefined'?OwnershipEngine.DEFAULT:'SELF');
const _etalaseSnapshot={products:JSON.stringify(D.products||[]),transactions:JSON.stringify(D.transactions||[]),ledger:Object.prototype.hasOwnProperty.call(D,'shopInventoryLedger')?JSON.stringify(D.shopInventoryLedger):null,audit:Object.prototype.hasOwnProperty.call(D,'shopAuditTrail')?JSON.stringify(D.shopAuditTrail):null,corrections:Object.prototype.hasOwnProperty.call(D,'productStockCorrections')?JSON.stringify(D.productStockCorrections):null};
const _restoreEtalase=()=>{
const ps=JSON.parse(_etalaseSnapshot.products),tx=JSON.parse(_etalaseSnapshot.transactions);
if(typeof ShopCanonicalWriter!=='undefined'&&ShopCanonicalWriter&&typeof ShopCanonicalWriter.replaceSnapshot==='function')ShopCanonicalWriter.replaceSnapshot(ps);else D.products=ps;
if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.replaceSnapshot==='function')FinanceTxSOT.replaceSnapshot(tx);else D.transactions=tx;
if(_etalaseSnapshot.ledger===null)delete D.shopInventoryLedger;else D.shopInventoryLedger=JSON.parse(_etalaseSnapshot.ledger);if(_etalaseSnapshot.audit===null)delete D.shopAuditTrail;else D.shopAuditTrail=JSON.parse(_etalaseSnapshot.audit);if(_etalaseSnapshot.corrections===null)delete D.productStockCorrections;else D.productStockCorrections=JSON.parse(_etalaseSnapshot.corrections);
};
const _persistEtalase=()=>{try{return save()!==false;}catch(_e){return false;}};
let product;
// Tahap 6 — wiring ProductRepository (product-repository.js, Tahap 4) ke jalur
// nyata create/edit produk, sesuai keputusan yang dikonfirmasi user (opsi
// konservatif LAPORAN-TAHAP5-GENERIC-SHOP-ENGINE.md §rekomendasi):
//   - Create: createProduct() lalu D.products.push() — mekanisme insert TETAP
//     .push() persis seperti sebelumnya, objeknya memang baru jadi identitas
//     bukan masalah di jalur ini.
//   - Edit: updateProduct() dipakai HANYA utk menghitung hasil merge (PURE,
//     tidak memutasi input), lalu Object.assign(product, hasil.product) —
//     TETAP memutasi objek asli yang sama di D.products[editIdx]. Identitas
//     objek 100% tidak berubah dari perilaku sebelumnya (0 perubahan pada
//     45+ file yang bergantung pada D.products[idx] stabil referensinya).
// Guard typeof ProductRepository (pola SAMA PERSIS OwnershipEngine/AttributeStore
// di seluruh file ini) — kalau modul belum/tidak dimuat, fallback ke literal
// Object.assign/object-literal lama, 0 perubahan perilaku.
const fieldsBaru={name,stock,hargaBeli,hargaJual,hargaReseller,diskonPersen,kategoriId,beratPerUnit,panjang,lebar,tinggi,ownership};
if(this.editIdx!==null){
product=D.products[this.editIdx];
if(typeof ProductRepository!=='undefined'){
const hasil=ProductRepository.updateProduct(product,fieldsBaru);
if(!hasil.ok){toast('⚠️ '+(hasil.reason||'Data produk tidak valid'));return;}
Object.assign(product,hasil.product);
} else {
Object.assign(product,fieldsBaru);
}
} else {
let produkBaru={id:'prod_'+Date.now(),...fieldsBaru,produsenId:'',hargaByProdusen:{}};
if(typeof ProductRepository!=='undefined'){
const hasil=ProductRepository.createProduct(fieldsBaru);
if(!hasil.ok){toast('⚠️ '+(hasil.reason||'Data produk tidak valid'));return;}
produkBaru=hasil.product;
}
if(typeof ShopCanonicalWriter!=='undefined'){const wr=ShopCanonicalWriter.upsert(produkBaru);if(!wr.ok)throw new Error(wr.reason||'Gagal menyimpan produk');product=wr.product;}else{product=produkBaru;D.products.push(product);}
}
if(!product.hargaByProdusen)product.hargaByProdusen={};
if(produsenId){
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetField(product,'produsenId',produsenId);else product.produsenId=produsenId;
// Modul 6 — mutasi nested hargaByProdusen dialihkan ke ProductRepository.
if(hargaBeli>0){
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetHargaProdusen(product,produsenId,hargaBeli);
else product.hargaByProdusen[produsenId]=hargaBeli;
}
}
const produsenName=produsenId?(D.produsen.find(pr=>pr.id===produsenId)||{}).name:'';
const kategoriLabel=kategoriName?` · kategori ${kategoriName}`:'';
const produsenLabel=produsenName?` · dari ${produsenName}`:'';
// Sesi C-lanjutan Shop/Cobek (AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md
// temuan #6): create/edit produk SEBELUMNYA 0% emit AIBus. 1 emit
// menutupi ke-3 jalur save() di bawah (koreksi stok/beli stok/update
// biasa — sama pola "1 emit ke-3 jalur" tagihan-kalender.js), kind BARU
// "produk" konsisten skema kind:"tagihan"/"zakat"/dst yang sudah ada.
const _emitProductUpdated=()=>{if(typeof AIBus!=="undefined"&&AIBus&&typeof AIBus.emit==="function"){try{AIBus.emit("product.updated",{kind:"produk",action:this.editIdx!==null?"edit":"create",productId:product.id,name:product.name});}catch(_eventErr){console.warn('[Etalase] product.updated emit gagal setelah commit',_eventErr);}}};
// Sesi s478 (Koreksi Stok / Stok Opname): kalau toggle "🔍 Ini Koreksi Stok" aktif,
// kenaikan stok BUKAN dianggap beli baru — gate transaksi pengeluaran di bawah
// (`delta>0&&hargaBeli>0`) sengaja di-skip lewat `&&!isKoreksi` supaya TIDAK ada
// transaksi tercatat, digantikan 1 entry log ke D.productStockCorrections (array
// flat baru, pola sama D.purchaseOrders) SELAMA delta!==0 (naik ATAU turun —
// beda dari transaksi beli yg cuma pernah jalan utk delta>0). Toggle di-reset
// tiap buka modal (lihat openModal()), jadi default-nya SELALU nonaktif kecuali
// user sengaja mencentang untuk sesi simpan ini saja.
const isKoreksi=!!this.stockKoreksiState;
// AUDIT-BROWSER B6 (ledger stok Shop): simpan produk dari Etalase (koreksi stok / tambah stok / edit / produk baru dgn stok awal)
// menulis product.stock lewat updateProduct()/createProduct() (PURE) + Object.assign, jadi TIDAK lewat mutateStockDelta -> tidak ada
// entri ShopInventoryLedger dan rekonsiliasi MISMATCH (mis. Lumpang 21-22cm: stok 0, ledger terakhir 1). Catat 1 entri ledger
// dgn selisih stok yang BENAR-BENAR tersimpan (setelah clamp) sbg source 'stock-correction' / 'etalase-restock' / 'etalase-edit'.
{const _after=Number(product.stock)||0,_dl=_after-prevStock;
if(_dl!==0&&typeof ShopInventoryLedger!=='undefined'){const _ledgerResult=ShopInventoryLedger.record({productId:product.id,before:prevStock,after:_after,delta:_dl,source:isKoreksi?'stock-correction':(delta>0&&hargaBeli>0?'etalase-restock':'etalase-edit'),reason:isKoreksi?'koreksi stok manual (Etalase)':'simpan produk dari Etalase',refType:isKoreksi?'productStockCorrection':'product',refId:product.id});if(!_ledgerResult||_ledgerResult.ok!==true){_restoreEtalase();toast('⚠️ Gagal mencatat ledger stok — perubahan produk dipulihkan');return;}}}
if(isKoreksi&&delta!==0){
if(!D.productStockCorrections)D.productStockCorrections=[];
D.productStockCorrections.push({id:uid(),productId:product.id,from:prevStock,to:stock,delta,ts:new Date().toISOString(),note:`Koreksi stok ${name}${kategoriLabel}`});
if(!_persistEtalase()){_restoreEtalase();toast('⚠️ Gagal menyimpan koreksi stok — perubahan dipulihkan');return;}_emitProductUpdated();closeModal('productModal');this.renderList();
toast(`✅ Stok dikoreksi (${delta>0?'+':''}${delta}), tanpa transaksi`);
this.syncPairedPrice(product);
if(this.modalCallback){const cb=this.modalCallback;this.modalCallback=null;cb(product);}
return;
}
if(delta>0&&hargaBeli>0&&!isKoreksi){
const cost=Math.round(delta*hargaBeli);
const txId=uid();
const _stockTx={id:txId,type:'expense',amount:cost,category:'Bisnis',subcategory:'Cobek',accountId:accId,payMethod:'tunai',note:`Beli stok ${name} x${delta}${kategoriLabel}${produsenLabel} (modal shop)`,date:(typeof todayStr==='function'?todayStr():(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');})()),stockProductId:product.id,stockQty:delta,produsenId:produsenId||undefined,kategoriId:kategoriId||undefined};
try{if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT){const _createdTx=FinanceTxSOT.create(_stockTx);if(!_createdTx||_createdTx.ok===false)throw new Error('STOCK_TX_CREATE_FAILED');}else throw new Error('FINANCE_TX_SOT_REQUIRED');}catch(_txErr){_restoreEtalase();toast('⚠️ Gagal membuat transaksi restock — stok dan produk dipulihkan');return;}
if(!_persistEtalase()){_restoreEtalase();toast('⚠️ Gagal menyimpan restock — produk, stok, ledger, dan transaksi dipulihkan');return;}_emitProductUpdated();closeModal('productModal');this.renderList();if(typeof refreshAfterMutation==='function')if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true,finance:true});
toast(`✅ Produk disimpan, +${delta} stok tercatat sbg pengeluaran ${fmtFull(cost)}`);
this.syncPairedPrice(product);
if(this.modalCallback){const cb=this.modalCallback;this.modalCallback=null;cb(product);}
return;
}
if(!_persistEtalase()){_restoreEtalase();toast('⚠️ Gagal menyimpan produk — perubahan dipulihkan');return;}_emitProductUpdated();closeModal('productModal');this.renderList();toast('✅ Produk disimpan (hanya update, tanpa transaksi)');
this.syncPairedPrice(product);
if(this.modalCallback){const cb=this.modalCallback;this.modalCallback=null;cb(product);}
},
async delete(i){
const _productToDelete=D.products[i];
if(!_productToDelete)return;
const _linkedRows=(D.cobek||[]).filter(t=>(t.items||[]).some(it=>it.productId===_productToDelete.id || (it.name||it.productName)===_productToDelete.name));
const _openPreorderQty=(typeof Preorder!=='undefined'&&typeof Preorder.openQty==='function')?Preorder.openQty(_productToDelete.id):0;
// S3130 (B1): hitung rujukan lain lewat LinkRegistry (peringatan saja, bukan blok: hampir semua produk punya transaksi pembelian).
const _refs=(typeof LinkRegistry!=='undefined'&&LinkRegistry&&typeof LinkRegistry.refsTo==='function')?LinkRegistry.refsTo(D,'products',_productToDelete.id):[];
const _refCnt=id=>new Set(_refs.filter(r=>r.entry.id===id).map(r=>String(r.rowId))).size;
const _buyTx=new Set(_refs.filter(r=>r.entry.id==='tx.stockProductId'||r.entry.id==='tx.stockItems.productId').map(r=>String(r.rowId))).size,_ledgerN=_refs.filter(r=>r.entry.id==='ledger.productId').length;
const _refNote=(_buyTx>0||_ledgerN>0)?` Tercatat juga di ${_buyTx} transaksi pembelian stok keuangan dan ${_ledgerN} baris riwayat stok. Transaksi keuangan itu TETAP ada dan akan menunjuk produk yang sudah tidak ada (muncul di Cek Data); menghapus transaksinya nanti tidak lagi mengurangi stok produk ini.`:'';
const _deleteMessage=(_linkedRows.length?`Produk "${escapeHtml(_productToDelete.name)}" tercatat di ${_linkedRows.length} transaksi. Riwayat transaksi dipertahankan sebagai snapshot. `:'')+(_openPreorderQty>0?`Ada ${_openPreorderQty} unit preorder terbuka. Jika dilanjutkan, seluruh preorder terbuka dibatalkan dengan alasan "produk dihapus". `:'')+_refNote+(_refNote?' ':'')+`Hapus produk "${escapeHtml(_productToDelete.name)}" dari etalase?`;
if(!await askConfirm(_deleteMessage,{title:'Hapus Produk',okText:'Hapus produk'}))return;
const p=D.products.find(x=>x&&String(x.id)===String(_productToDelete.id));
if(!p)return;
const _productsBefore=D.products.slice();
const _preordersBefore=Array.isArray(D.preorders)?D.preorders.map(x=>x&&({...x,customer:x.customer&&({...x.customer})})):null;
const _overrideBefore=D.productMovementOverride?{...D.productMovementOverride}:null;
const _hasShopWriter=typeof ShopCanonicalWriter!=='undefined'&&ShopCanonicalWriter&&typeof ShopCanonicalWriter.replaceSnapshot==='function'&&typeof ShopCanonicalWriter.removeById==='function';
const _hasProductRepo=typeof ProductRepository!=='undefined'&&ProductRepository&&typeof ProductRepository.mutateDelete==='function';
const _rollback=()=>{
  if(_hasShopWriter)ShopCanonicalWriter.replaceSnapshot(_productsBefore);
  else D.products=_productsBefore; // compatibility fallback rollback for legacy runtimes without canonical writer
  if(_preordersBefore!==null)D.preorders=_preordersBefore;
  if(_overrideBefore!==null)D.productMovementOverride=_overrideBefore;
};
try{
  let _deleteResult;
  if(_hasShopWriter)_deleteResult=ShopCanonicalWriter.removeById(p.id);
  else if(_hasProductRepo){
    _deleteResult=ProductRepository.mutateDelete(D.products,p.id);
    if(_deleteResult.ok)D.products=_deleteResult.products; // compatibility fallback: ProductRepository pure result before ShopCanonicalWriter exists
  }else{
    D.products.splice(i,1); // compatibility fallback: preserve legacy delete when neither canonical writer is loaded
    _deleteResult={ok:true};
  }
  if(!_deleteResult||!_deleteResult.ok)throw new Error((_deleteResult&&(_deleteResult.reason||_deleteResult.message))||'Gagal menghapus produk');
  if(_openPreorderQty>0&&typeof Preorder!=='undefined'&&typeof Preorder.cancelForProduct==='function'){
    const _cancelled=Preorder.cancelForProduct(p.id,'produk dihapus',{deferPersist:true});
    if(!_cancelled.ok)throw new Error(_cancelled.message||'Gagal membatalkan preorder');
  }
  if(D.productMovementOverride&&D.productMovementOverride[p.id])delete D.productMovementOverride[p.id];
  if(save()===false)throw new Error('Gagal menyimpan penghapusan produk dan pembatalan preorder');
}catch(err){
  _rollback();
  toast('⚠️ '+(err&&err.message||'Penghapusan gagal')+' — produk dan preorder dikembalikan');
  return;
}
this.renderList();toast('🗑 Produk dihapus'+(_openPreorderQty>0?`; ${_openPreorderQty} unit preorder dibatalkan`:''));
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"produk",action:"delete",deletedId:p.id,name:p.name});
},
katEditId:null,
// editKategori(id) — Fitur Edit Kategori Produk (audit sesi 132: kategori
// sebelumnya cuma bisa Hapus, tidak bisa rename tanpa hapus+buat ulang).
// Pola reuse input inline `cobekKategoriNewInput` yang sudah ada (bukan
// modal baru) — isi input dgn nama lama, tombol berubah jadi "Simpan",
// tombol Batal muncul. Additive, tidak mengubah alur tambah kategori biasa.
editKategori(id){
const kat=D.cobekKategori.find(c=>c.id===id);
if(!kat)return;
this.katEditId=id;
const el=document.getElementById('cobekKategoriNewInput');
if(el){el.value=kat.name;el.focus();}
const btn=document.getElementById('cobekKategoriAddBtn');
if(btn)btn.textContent='💾 Simpan';
const cancelBtn=document.getElementById('cobekKategoriCancelBtn');
if(cancelBtn)cancelBtn.style.display='';
},
cancelEditKategori(){
this.katEditId=null;
const el=document.getElementById('cobekKategoriNewInput');
if(el)el.value='';
const btn=document.getElementById('cobekKategoriAddBtn');
if(btn)btn.textContent='+ Tambah';
const cancelBtn=document.getElementById('cobekKategoriCancelBtn');
if(cancelBtn)cancelBtn.style.display='none';
},
addKategoriManual(){
const el=document.getElementById('cobekKategoriNewInput');
if(!el)return;
const name=(el.value||'').trim();
if(!name){toast('⚠️ Nama kategori belum diisi');return;}
if(this.katEditId){
const kat=D.cobekKategori.find(c=>c.id===this.katEditId);
if(!kat){this.cancelEditKategori();return;}
const clash=D.cobekKategori.find(c=>c.id!==this.katEditId&&c.name.toLowerCase()===name.toLowerCase());
if(clash){toast(`⚠️ Kategori "${name}" sudah ada`);return;}
// dialihkan lewat CategoryStore.mutateRename() (Modul 8) kalau tersedia,
// guard + fallback raw PERSIS SAMA pola 3 titik Modul 7.
if(typeof CategoryStore!=='undefined'){
const r=CategoryStore.mutateRename(kat,name);
if(!r.ok){toast('⚠️ Nama kategori tidak valid');return;}
}else{
kat.name=name;
}
this.katEditId=null;
save();el.value='';this.renderKategoriList();this.renderList();
const btn=document.getElementById('cobekKategoriAddBtn');if(btn)btn.textContent='+ Tambah';
const cancelBtn=document.getElementById('cobekKategoriCancelBtn');if(cancelBtn)cancelBtn.style.display='none';
toast('✅ Kategori diperbarui');
// Sesi C-lanjutan Shop/Cobek: rename kategori SEBELUMNYA 0% emit AIBus.
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"kategori",action:"edit",categoryId:kat.id,name:kat.name});
return;
}
const _newKatIdSesiShop=resolveShopKategori(name);
if(!_newKatIdSesiShop){toast('⚠️ Kategori tidak ditambahkan. Periksa nama dan coba lagi.');return;}
const _createdKategori=D.cobekKategori.find(c=>c.id===_newKatIdSesiShop);
const _wasExisting=!!(_createdKategori&&_createdKategori.name.toLocaleLowerCase('id')===name.toLocaleLowerCase('id')&&D.cobekKategori.filter(c=>c.name.toLocaleLowerCase('id')===name.toLocaleLowerCase('id')).length>1);
save();el.value='';this.renderKategoriList();toast('✅ Kategori '+(_wasExisting?'sudah tersedia':'ditambahkan'));
// Sesi C-lanjutan Shop/Cobek: tambah kategori baru SEBELUMNYA 0% emit AIBus.
if(_newKatIdSesiShop&&typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"kategori",action:"create",categoryId:_newKatIdSesiShop,name});
},
async delKategori(id){
const kat=D.cobekKategori.find(c=>c.id===id);
if(!kat)return;
const usedCount=D.products.filter(p=>p.kategoriId===id).length;
// S3130 (C4): transaksi pembelian stok Shop juga menyimpan tx.kategoriId -> ikut dikosongkan (transaksi TIDAK dihapus).
const _katTx=(D.transactions||[]).filter(t=>t&&t.kategoriId!=null&&String(t.kategoriId)===String(id));
const msg=usedCount>0||_katTx.length>0
?`Hapus kategori "${escapeHtml(kat.name)}"? Dipakai di ${usedCount} produk${_katTx.length?` dan ${_katTx.length} transaksi pembelian stok`:''} — tautan kategori pada data itu akan dikosongkan (produk, transaksi & data lain TIDAK ikut terhapus).`
:`Hapus kategori "${escapeHtml(kat.name)}"?`;
if(!await askConfirm(msg,{title:'Hapus Kategori',okText:'Ya, Hapus'}))return;
if(this.katEditId===id)this.cancelEditKategori();
// dialihkan lewat CategoryStore.mutateDelete() (Modul 8) kalau tersedia,
// guard + fallback raw PERSIS SAMA pola Produsen.delete() Modul 7.
// Modul 15 (sesi ini): p.kategoriId='' dialihkan ke ProductRepository.
// mutateSetField() (perluasan gate, lihat komentar mutateSetField() di
// product-repository.js) — guard typeof + fallback raw PERSIS pola
// Modul 3-14. Sebelumnya raw dgn sengaja (lihat catatan mutateDelete()
// CategoryStore) karena gate lama menolak string kosong; sesi ini gate-nya
// diperluas, bukan business logic-nya yang berubah (produk yang kategorinya
// dihapus TETAP dikosongkan, nilai akhir identik).
if(typeof CategoryStore!=='undefined'){
const r=CategoryStore.mutateDelete(D.cobekKategori,id);
if(r.ok)D.cobekKategori=r.categories;
}else{
D.cobekKategori=D.cobekKategori.filter(c=>c.id!==id);
}
D.products.forEach(p=>{if(p.kategoriId===id){if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetField(p,'kategoriId','');else p.kategoriId='';}});
_katTx.forEach(t=>{if(typeof FinanceTxSOT!=='undefined'&&typeof FinanceTxSOT.updateById==='function')FinanceTxSOT.updateById(t.id,{kategoriId:undefined});else delete t.kategoriId;});
save();this.renderKategoriList();this.renderList();toast('🗑 Kategori dihapus');
// Sesi C-lanjutan Shop/Cobek: hapus kategori SEBELUMNYA 0% emit AIBus.
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"kategori",action:"delete",deletedId:id,name:kat.name});
},
renderKategoriList(){
const el=document.getElementById('cobekKategoriList');
if(!el)return;
if(!D.cobekKategori||!D.cobekKategori.length){el.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-tag"/></svg></div><div class="empty-text">Belum ada kategori</div></div>';return;}
el.innerHTML=D.cobekKategori.map(k=>{
const prodInKat=D.products.map((p,i)=>({p,i})).filter(x=>x.p.kategoriId===k.id);
const n=prodInKat.length;
const expanded=this.expandedKatId===k.id;
const detailHtml=expanded?`<div class="tx-item-detail" style="padding:0 0 10px 46px">
        ${n?prodInKat.map(x=>`<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-top:1px solid var(--border)">
              <div style="font-size:12.5px;flex:1;min-width:0"><div style="font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${escapeHtml(x.p.name)}</div><div style="color:var(--text2);font-size:11px">${x.p.stock} pcs</div></div>
              <button class="tx-del u-bgaccsoft u-cacc" data-action="openProductModal" data-args="${escapeHtml(JSON.stringify([x.i]))}" aria-label="Edit produk">✏️ Edit</button>
            </div>`).join(''):'<div style="font-size:12px;color:var(--text2);padding:8px 0;border-top:1px solid var(--border)">Belum ada produk di kategori ini.</div>'}
      </div>`:'';
return`<div>
      <div class="tx-item" data-action="Etalase.toggleKategoriDetail" data-args="${escapeHtml(JSON.stringify([k.id]))}" style="cursor:pointer">
        <div class="tx-icon" style="background:var(--accent2-soft)">🏷️</div>
        <div class="tx-info"><div class="tx-name">${escapeHtml(k.name)}</div><div class="tx-meta">${n} produk</div></div>
        <button class="tx-del u-bgaccsoft u-cacc" style="margin-right:6px" data-action="Etalase.editKategori" data-args="${escapeHtml(JSON.stringify([k.id]))}" aria-label="Edit">✏️</button>
        <button class="tx-del" data-action="Etalase.delKategori" data-args="${escapeHtml(JSON.stringify([k.id]))}" aria-label="Hapus">🗑</button>
      </div>
      ${detailHtml}
      </div>`;
}).join('');
},
toggleKategoriDetail(id){
this.expandedKatId=(this.expandedKatId===id)?null:id;
this.renderKategoriList();
},
// S2774 (Fase 4B lanjutan, Rencana §D Fase 4: "Tabel padat untuk riwayat transaksi/produk di >=1024px") — tabel produk Etalase di layar
// lebar, SEMUA tema. Hanya presentasi: angka diambil dari sumber yang sama dgn kartu (PricingService/InventoryService/ProductStore,
// rumus markup tidak diubah); aksi edit/duplikat/hapus/lepas-grup memakai data-action yang sama. <1024px tetap kartu (renderList).
productTableRowHTML(p,i){
const idx=escapeHtml(JSON.stringify([i]));
try{
const hargaJualDisp=(typeof PricingService!=='undefined')?PricingService.getRetail(p):p.hargaJual;
const hargaBeliDisp=(typeof PricingService!=='undefined')?PricingService.getCost(p):p.hargaBeli;
const hargaResellerDisp=(typeof PricingService!=='undefined')?PricingService.getReseller(p):p.hargaReseller;
const margin=p.hargaJual-p.hargaBeli;
const marginPct=p.hargaBeli>0?Math.round((margin/p.hargaBeli)*100):0;
const stockStatus=(typeof InventoryService!=='undefined')?InventoryService.stockStatus(p):null;
const stockCls=stockStatus?stockStatus.cls:(p.stock<=2?'low':(p.stock<=5?'mid':'ok'));
const stockAvailability=(typeof InventoryEngine!=='undefined'&&InventoryEngine.stockAvailabilityStatus)?InventoryEngine.stockAvailabilityStatus(p):({status:(Number.isFinite(Number(p&&p.stock))&&Number(p.stock)>0)?'available':'out',label:'Habis'});
const stockOut=stockAvailability.status==='out';
const stockLbl=stockOut?'Habis':(stockStatus?stockStatus.label:(p.stock<=2?'Menipis':(p.stock<=5?'Terbatas':'Aman')));
const katObj=(typeof ProductStore!=='undefined')?ProductStore.getCategory(p):null;
const kat=katObj?katObj.name:shopKategoriName(p.kategoriId);
const prodObj=(typeof ProductStore!=='undefined')?ProductStore.getSupplier(p):null;
const prod=prodObj?prodObj.name:(p.produsenId?(D.produsen.find(pr=>pr.id===p.produsenId)||{}).name:'');
const hasDiskon=p.diskonPersen>0;
const finalHarga=hasDiskon?Math.round(p.hargaJual*(1-p.diskonPersen/100)):p.hargaJual;
const priceBlock=hasDiskon
?`<div class="shop-price-strike">${fmt(hargaJualDisp)}</div><div class="shop-price-final discounted">${fmt(finalHarga)}<span class="shop-diskon-badge">-${p.diskonPersen}%</span></div>`
:`<div class="shop-price-final">${fmt(hargaJualDisp)}</div>`;
const groupCount=p.priceGroupId?this.groupSiblings(p).length+1:0;
const groupTag=groupCount?`<span class="shop-tag" style="color:var(--accent);font-weight:700">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🔗',{size:14}):'🔗'} Gabungan (${groupCount} produk)</span>`:'';
const ownershipTag=!isProductOwnershipSelf(p)?`<span class="shop-tag" title="Produk bukan milik sendiri">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('👥',{size:14}):'👥'} Non-SELF</span>`:'';
const beratPU=(typeof ProductStore!=='undefined')?ProductStore.getWeight(p):p.beratPerUnit;
const usedInLogistics=!beratPU&&(
(D.inventoryTransfers||[]).some(t=>(t.items||[]).some(it=>it.productId===p.id))
||(D.deliveryPlans||[]).some(dp=>(dp.items||[]).some(it=>it.productId===p.id))
);
const weightMissingTag=usedInLogistics?`<span class="shop-tag" style="color:var(--warning,#c77700);font-weight:700">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('⚠️',{size:14}):'⚠️'} Berat belum diisi</span>`:'';
const tags=`${kat?`<span class="shop-tag cat">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🏷️',{size:14}):'🏷️'} ${escapeHtml(kat)}</span>`:''}${prod?`<span class="shop-tag">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🏭',{size:14}):'🏭'} ${escapeHtml(prod)}</span>`:''}${groupTag}${weightMissingTag}${ownershipTag}`;
return`<tr class="tx-tbl-row u-pointer shop-ptbl-row stock-${stockCls}" data-action="openProductModal" data-args="${idx}">
<td class="tx-tbl-desc"><div class="tx-name">${escapeHtml(p.name)}</div><div class="tx-meta shop-product-tags">${tags}</div></td>
<td class="num"><span class="shop-stock-pill ${stockCls}">${stockOut?'Habis':`${p.stock} pcs · ${stockLbl}`}</span></td>
<td class="num">${priceBlock}<div class="shop-price-sub">Modal ${fmt(hargaBeliDisp)}${p.hargaReseller?' · Reseller '+fmt(hargaResellerDisp):''}</div></td>
<td class="num"><span class="shop-margin-badge" title="Markup terhadap harga beli">+${fmt(margin)} · ${marginPct}%</span></td>
<td class="tx-tbl-del"><div class="shop-product-actions shop-ptbl-actions">
${p.priceGroupId?`<button data-stop="1" data-action="Etalase.unlinkFromGroup" data-args="${idx}" aria-label="Lepas dari grup harga" title="Lepas dari grup harga gabungan">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🔓',{size:16}):'🔓'}</button>`:''}
<button data-stop="1" data-action="openProductModal" data-args="${idx}" aria-label="Edit/Buka">✏️</button>
${(typeof ProductRepository!=='undefined')?`<button data-stop="1" data-action="Etalase.duplicateProduct" data-args="${idx}" aria-label="Duplikat produk" title="Duplikat produk (stok 0)">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('📋',{size:16}):'📋'}</button>`:''}
<button data-stop="1" data-action="delProduct" data-args="${idx}" aria-label="Hapus">🗑</button>
</div></td></tr>`;
}catch(err){
if(typeof console!=='undefined'&&console.error)console.error('[Etalase.productTableRowHTML] gagal render produk',p&&p.id,err);
return`<tr class="tx-tbl-row shop-ptbl-row"><td class="tx-tbl-desc" colspan="4"><div class="tx-name">${escapeHtml(p&&p.name||'(tanpa nama)')} <span class="u-fs10 u-r6 u-ml4" style="border:1px solid var(--accent4);color:var(--accent4);padding:1px 5px" title="Gagal menampilkan produk ini — tap Edit untuk cek datanya">⚠️</span></div></td><td class="tx-tbl-del"><div class="shop-product-actions shop-ptbl-actions"><button data-stop="1" data-action="openProductModal" data-args="${idx}" aria-label="Edit/Buka">✏️</button><button data-stop="1" data-action="delProduct" data-args="${idx}" aria-label="Hapus">🗑</button></div></td></tr>`;
}
},
productTableHTML(entries){
return`<div class="tx-tbl-wrap shop-ptbl-wrap"><table class="tx-tbl shop-ptbl"><thead><tr><th>Produk</th><th class="num">Stok</th><th class="num">Harga Jual</th><th class="num">Markup</th><th aria-label="Aksi"></th></tr></thead><tbody>${entries.map(({p,i})=>this.productTableRowHTML(p,i)).join('')}</tbody></table></div>`;
},
renderList(){
if(typeof ShopInsight!=='undefined')ShopInsight.render();
const el=document.getElementById('productList');
if(!el)return;
if(!D.products.length){this.renderFilterToolbar(0,0);if(typeof Preorder!=='undefined'&&Preorder.render)Preorder.render();el.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></div><div class="empty-text">Belum ada produk</div></div>';return;}
let entries=D.products.map((p,i)=>({p,i}));
const f=this.filterState||{};const q=String(f.search||'').trim().toLocaleLowerCase('id');
entries=entries.filter(({p})=>{const cat=p&&p.kategoriId!=null&&p.kategoriId!==''?String(p.kategoriId):'__none';if(f.category&&f.category!=='*'&&cat!==f.category)return false;if(f.stock&&f.stock!=='*'&&this.stockFilterStatus(p)!==f.stock)return false;if(f.weight==='missing'&&!this.weightMissing(p))return false;if(q&&!String(p&&p.name||'').toLocaleLowerCase('id').includes(q))return false;return true;});
const num=(v)=>{const n=Number(v);return Number.isFinite(n)?n:0;};
if(f.sort&&f.sort!=='saved'){const cmpName=(a,b)=>String(a.p&&a.p.name||'').trim().localeCompare(String(b.p&&b.p.name||'').trim(),'id',{sensitivity:'base'});entries=entries.map((x,j)=>({...x,_j:j})).sort((a,b)=>{let c=0;switch(f.sort){case 'az':c=cmpName(a,b);break;case 'za':c=-cmpName(a,b);break;case 'stockAsc':c=num(a.p&&a.p.stock)-num(b.p&&b.p.stock);break;case 'stockDesc':c=num(b.p&&b.p.stock)-num(a.p&&a.p.stock);break;case 'priceAsc':c=num(a.p&&a.p.hargaJual)-num(b.p&&b.p.hargaJual);break;case 'priceDesc':c=num(b.p&&b.p.hargaJual)-num(a.p&&a.p.hargaJual);break;}return c||a._j-b._j;});}
this.renderFilterToolbar(D.products.length,entries.length);
if(typeof Preorder!=='undefined'&&Preorder.render)Preorder.render();
if(!entries.length){el.innerHTML='<div class="empty"><div class="empty-icon"></div><div class="empty-text">Tidak ada produk yang cocok dengan filter.</div></div>';return;}
// S2774: >=1024px semua tema = tabel padat; jalur kartu di bawah tidak diubah.
if(typeof kwWideTxTable==='function'&&kwWideTxTable()){el.innerHTML=this.productTableHTML(entries);return;}
el.innerHTML=entries.map(({p,i})=>{
// BUGFIX (audit pola sama S601 "0 reaksi"): baris ini panggil beberapa service
// eksternal (PricingService/InventoryService/ProductStore) per-produk TANPA
// try/catch -- 1 produk error bikin SELURUH .map() throw sebelum el.innerHTML
// ke-assign, daftar produk Etalase tetap nampilin render sukses SEBELUMNYA.
try{
// Tahap 7 (Generic Shop Engine, Pricing & Inventory Integration): harga
// jual/beli/reseller yang DITAMPILKAN dialihkan lewat PricingService kalau
// sudah dimuat — guard typeof + fallback field asli langsung, 0 perubahan
// angka (PricingService.getRetail/getCost/getReseller 100% passthrough ke
// field yg sama, lihat generic/pricing-service.js). Rumus margin/marginPct
// di bawah ini SENGAJA TIDAK dialihkan — basisnya markup-thd-hargaBeli,
// beda dgn PricingService.margin()/ProfitEngine.margin() yg revenue-based
// thd hargaJual; migrasi akan mengubah angka yang tampil, lihat
// LAPORAN-TAHAP7-GENERIC-SHOP-ENGINE.md §temuan.
const hargaJualDisp=(typeof PricingService!=='undefined')?PricingService.getRetail(p):p.hargaJual;
const hargaBeliDisp=(typeof PricingService!=='undefined')?PricingService.getCost(p):p.hargaBeli;
const hargaResellerDisp=(typeof PricingService!=='undefined')?PricingService.getReseller(p):p.hargaReseller;
const margin=p.hargaJual-p.hargaBeli;
const marginPct=p.hargaBeli>0?Math.round((margin/p.hargaBeli)*100):0;
// stockCls/stockLbl — delegasi InventoryService.stockStatus() (Tahap 1,
// PERSIS ambang yg sama, lihat InventoryEngine.stockStatus()) kalau sudah
// dimuat, fallback rumus asli. 0 perubahan hasil.
const stockStatus=(typeof InventoryService!=='undefined')?InventoryService.stockStatus(p):null;
const stockCls=stockStatus?stockStatus.cls:(p.stock<=2?'low':(p.stock<=5?'mid':'ok'));
const stockAvailability=(typeof InventoryEngine!=='undefined'&&InventoryEngine.stockAvailabilityStatus)?InventoryEngine.stockAvailabilityStatus(p):({status:(Number.isFinite(Number(p&&p.stock))&&Number(p.stock)>0)?'available':'out',label:'Habis'});
const stockOut=stockAvailability.status==='out';
const stockLbl=stockOut?'Habis':(stockStatus?stockStatus.label:(p.stock<=2?'Menipis':(p.stock<=5?'Terbatas':'Aman')));
const stockAvailabilityTag=''; // Status "Habis" cukup ditampilkan sekali di pill; stockStatus engine tetap tidak disentuh.
// Tahap 3 (Generic Shop Engine wiring): ProductStore.getCategory/getSupplier
// kalau dimuat, fallback ke shopKategoriName()/D.produsen.find() langsung
// (compat layer) — HASIL SAMA di kedua jalur, murni titik baca dipindah.
const katObj=(typeof ProductStore!=='undefined')?ProductStore.getCategory(p):null;
const kat=katObj?katObj.name:shopKategoriName(p.kategoriId);
const prodObj=(typeof ProductStore!=='undefined')?ProductStore.getSupplier(p):null;
const prod=prodObj?prodObj.name:(p.produsenId?(D.produsen.find(pr=>pr.id===p.produsenId)||{}).name:'');
const hasDiskon=p.diskonPersen>0;
// finalHarga — rumus diskon SENGAJA TIDAK diubah (tetap baca p.hargaJual
// mentah), sesuai instruksi. priceBlock di bawah dipakai utk DISPLAY strike/
// harga jual polos, jadi aman pakai hargaJualDisp.
const finalHarga=hasDiskon?Math.round(p.hargaJual*(1-p.diskonPersen/100)):p.hargaJual;
const priceBlock=hasDiskon
?`<div class="shop-price-strike">${fmt(hargaJualDisp)}</div><div class="shop-price-final discounted">${fmt(finalHarga)}<span class="shop-diskon-badge">-${p.diskonPersen}%</span></div>`
:`<div class="shop-price-final">${fmt(hargaJualDisp)}</div>`;
const groupCount=p.priceGroupId?this.groupSiblings(p).length+1:0;
const groupTag=groupCount?`<span class="shop-tag" style="color:var(--accent);font-weight:700">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🔗',{size:14}):'🔗'} Gabungan (${groupCount} produk)</span>`:'';
const ownershipTag=!isProductOwnershipSelf(p)?`<span class="shop-tag" title="Produk bukan milik sendiri">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('👥',{size:14}):'👥'} Non-SELF</span>`:'';
// weightMissingTag — reuse persis kondisi rule AI 'product-weight-missing'
// (cobek-pricing.js): produk dipakai di Transfer/Rencana Pengiriman tapi
// beratPerUnit kosong. Badge di kartu supaya kelihatan tanpa nunggu AI
// Briefing (cooldown 72 jam bisa kelewat).
const beratPU=(typeof ProductStore!=='undefined')?ProductStore.getWeight(p):p.beratPerUnit;
const usedInLogistics=!beratPU&&(
(D.inventoryTransfers||[]).some(t=>(t.items||[]).some(it=>it.productId===p.id))
||(D.deliveryPlans||[]).some(dp=>(dp.items||[]).some(it=>it.productId===p.id))
);
const weightMissingTag=usedInLogistics?`<span class="shop-tag" style="color:var(--warning,#c77700);font-weight:700">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('⚠️',{size:14}):'⚠️'} Berat belum diisi</span>`:'';
return`<div class="shop-product-card stock-${stockCls}">
        <div class="shop-product-head">
          <div>
            <div class="shop-product-name">${escapeHtml(p.name)}</div>
            <div class="shop-product-tags">
              ${kat?`<span class="shop-tag cat">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🏷️',{size:14}):'🏷️'} ${escapeHtml(kat)}</span>`:''}
              ${prod?`<span class="shop-tag">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🏭',{size:14}):'🏭'} ${escapeHtml(prod)}</span>`:''}
              ${groupTag}
              ${weightMissingTag}${ownershipTag}${stockAvailabilityTag}
            </div>
          </div>
          <div class="shop-stock-pill ${stockCls}">${stockOut?'Habis':`${p.stock} pcs · ${stockLbl}`}</div>
        </div>
        <div class="shop-product-prices">
          <div>
            <div class="shop-price-label">Harga Jual</div>
            ${priceBlock}
            <div class="shop-price-sub">Modal ${fmt(hargaBeliDisp)}${p.hargaReseller?' · Reseller '+fmt(hargaResellerDisp):''}</div>
          </div>
          <div class="shop-product-right">
            <div class="shop-margin-badge" title="Markup terhadap harga beli">+${fmt(margin)} · markup ${marginPct}%</div>
            <div class="shop-product-actions">
              ${p.priceGroupId?`<button data-action="Etalase.unlinkFromGroup" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Lepas dari grup harga" title="Lepas dari grup harga gabungan">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🔓',{size:16}):'🔓'}</button>`:''}
              <button data-action="openProductModal" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Edit/Buka">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('✏️',{size:16}):'✏️'}</button>
              ${(typeof ProductRepository!=='undefined')?`<button data-action="Etalase.duplicateProduct" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Duplikat produk" title="Duplikat produk (stok 0)">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('📋',{size:16}):'📋'}</button>`:''}
              <button data-action="delProduct" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Hapus">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('🗑',{size:16}):'🗑'}</button>
            </div>
          </div>
        </div>
      </div>`;
}catch(err){
if(typeof console!=='undefined'&&console.error)console.error('[Etalase.renderList] gagal render produk',p&&p.id,err);
return `<div class="shop-product-card"><div class="shop-product-head"><div><div class="shop-product-name">${escapeHtml(p&&p.name||'(tanpa nama)')} <span class="u-fs10 u-r6 u-ml4" style="border:1px solid var(--accent4);color:var(--accent4);padding:1px 5px" title="Gagal menampilkan produk ini — tap Edit untuk cek datanya">⚠️</span></div></div></div><div class="shop-product-actions"><button data-action="openProductModal" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Edit/Buka">${(typeof FeatureIcons!=='undefined')?FeatureIcons.render('✏️',{size:16}):'✏️'}</button></div></div>`;
}
}).join('');
}
};
// Ekspos ke window — WAJIB supaya delegasi klik global (data-action, di
// features-helpers-global-security.js) bisa menemukan modul ini lewat
// window['Etalase'][method]. `const Etalase = {...}` di atas HANYA membuat
// binding lexical-scope (bukan properti window), pola fix sama persis
// window.FuelModal di modules/vehicle/fuel-modal.js / window.BBM,Servis,Torsi
// di car-notes.js (Sesi 345) — bug yang sama pernah terjadi & diperbaiki di
// sana. Tanpa baris ini, semua tombol data-action="Etalase.xxx" gagal diam-diam.
if (typeof Etalase !== 'undefined') window.Etalase = Etalase;
// PriceReko — widget "Rekomendasi Harga Jual" di dalam productModal.
// Formula: (Harga Beli + Biaya Transport/unit) × (1 + Target Margin%), lalu dibulatkan ke kelipatan rapi.
// Sumber angka bantu: rata-rata margin produk lain di kategori sama (D.products), rata-rata harga/liter BBM
// terakhir (D.bbmLogs) sbg estimasi kasar biaya transport, & opsional cek kisaran harga pasar lewat AI+web search
// (pola sama seperti RefAI/EduFund.checkAI yg sudah ada — pakai D.profile.apiKey/apiProvider).

// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 4/6: kalkulator berat/volume/packing utk
// pengiriman produk Shop. Lihat RENCANA-SESI-RINGKAS.md untuk peta 6 sesi.
// Semua fungsi di bawah PURE (parameter murni, TIDAK baca DOM/D) — sama
// prinsipnya dgn LogisticsEngine (modules/logistics/logistics-engine.js,
// Sesi 3), supaya bisa dipanggil dari UI Shop mana pun & rule AI (Sesi 5-6)
// serta dites tanpa DOM. D.products BELUM punya field berat/volume/dimensi
// sama sekali, jadi fungsi ini TIDAK membaca D.products — pemanggil yang
// kasih angkanya lewat parameter, sama seperti LogisticsEngine.load()
// menerima capacityPerTrip sbg parameter (bukan baca D.vehicles).
// PENTING (masih "senyap" seperti Sesi 1-3): tidak ada UI/tombol baru,
// tidak ada wiring otomatis — baru "hidup" kalau dipanggil eksplisit oleh
// calculateVehicleCapacity() (cobek-pricing.js) atau kode Sesi 5-6.
// ---------------------------------------------------------------------------

// weightCalculator({beratPerUnit, qty}) — total berat (kg) dari qty unit @
// beratPerUnit kg. Input negatif/NaN dipaksa jadi 0, tidak throw.
function weightCalculator({ beratPerUnit, qty } = {}) {
  const berat = Math.max(0, parseFloat(beratPerUnit) || 0);
  const q = Math.max(0, parseFloat(qty) || 0);
  return { beratPerUnit: berat, qty: q, totalKg: berat * q };
}

// volumeCalculator({panjang, lebar, tinggi, qty}) — dimensi dalam cm,
// balikin volume per unit (cm3 & m3) & total (dikali qty). Dimensi
// negatif/NaN dipaksa jadi 0 (bukan NaN merambat ke hasil).
function volumeCalculator({ panjang, lebar, tinggi, qty } = {}) {
  const p = Math.max(0, parseFloat(panjang) || 0);
  const l = Math.max(0, parseFloat(lebar) || 0);
  const t = Math.max(0, parseFloat(tinggi) || 0);
  const q = Math.max(0, parseFloat(qty) || 0);
  const cm3PerUnit = p * l * t;
  const m3PerUnit = cm3PerUnit / 1000000;
  return { panjang: p, lebar: l, tinggi: t, qty: q, cm3PerUnit, m3PerUnit, totalM3: m3PerUnit * q };
}

// packingCalculator({items, capacityKg, capacityM3}) — dari daftar item
// (masing-masing boleh punya {beratPerUnit, qty} dan/atau
// {panjang, lebar, tinggi, qty}), hitung total berat & volume gabungan,
// lalu berapa kali rit (trip) dibutuhkan berdasar batas TERKETAT (berat
// ATAU volume, mana yg butuh rit lebih banyak). capacityKg/capacityM3 yg
// tidak dikasih (undefined/<=0) dianggap TIDAK membatasi (trips dari sisi
// itu = 0), bukan bikin fungsi gagal — supaya tetap bisa dipakai walau
// baru salah satu kapasitas yang diketahui. Item tanpa beratPerUnit atau
// tanpa dimensi diabaikan dari sisi itu (dianggap 0), tidak bikin error.
function packingCalculator({ items = [], capacityKg, capacityM3 } = {}) {
  let totalKg = 0;
  let totalM3 = 0;
  let totalQty = 0;
  (items || []).forEach((it) => {
    if (!it) return;
    const qty = Math.max(0, parseFloat(it.qty) || 0);
    totalQty += qty;
    if (it.beratPerUnit !== undefined) {
      totalKg += weightCalculator({ beratPerUnit: it.beratPerUnit, qty }).totalKg;
    }
    if (it.panjang !== undefined || it.lebar !== undefined || it.tinggi !== undefined) {
      totalM3 += volumeCalculator({ panjang: it.panjang, lebar: it.lebar, tinggi: it.tinggi, qty }).totalM3;
    }
  });
  const capKg = parseFloat(capacityKg);
  const capM3 = parseFloat(capacityM3);
  const tripsByWeight = (isFinite(capKg) && capKg > 0 && totalKg > 0) ? Math.ceil(totalKg / capKg) : 0;
  const tripsByVolume = (isFinite(capM3) && capM3 > 0 && totalM3 > 0) ? Math.ceil(totalM3 / capM3) : 0;
  const trips = Math.max(tripsByWeight, tripsByVolume);
  const limitingFactor = tripsByWeight === tripsByVolume
    ? (tripsByWeight > 0 ? 'berat/volume (sama)' : null)
    : (tripsByWeight > tripsByVolume ? 'berat' : 'volume');
  return { totalQty, totalKg, totalM3, tripsByWeight, tripsByVolume, trips, limitingFactor };
}
