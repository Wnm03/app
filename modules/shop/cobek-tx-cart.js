// cobek-tx-cart.js — Domain Shop bagian integrasi form Transaksi: cart Stok Masuk & Penjualan
// Dipindah ke modules/shop/cobek-tx-cart.js (Sesi 10 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// Shop pada form Transaksi gabungan (populate/onChange/toggle/add/remove/sync/apply), termasuk
// applyBundleLinkedStock & recordShopSale. Bagian ke-4 dari 5 hasil pemecahan cobek.js — lihat
// catatan urutan load di cobek-etalase.js. (Beda dari tx-cobek.js yg cuma berisi
// isShopStockCatName() — lihat catatan di file itu.)

function acShopCustomers(){return Pelanggan._acList();}
function onShopCustFieldInput(field){return Pelanggan.onFieldInput(field);}
function selectShopCustomer(name,phone,address){return Pelanggan.select(name,phone,address);}

// _txShopSaleCust{Name,Phone,Addr}OnBlur() — wrapper utk migrasi atribut inline
// onblur txModal Penjualan Shop (Sesi 4, lanjutan
// PATCH-SESI1-SESI2-SESI3-fix-csp-inline-handlers). Inline asli pakai arrow function
// (mis. onblur="setTimeout(()=>hideSuggestBox('txShopSaleCustNameBox'),150)") --
// dispatcher data-onblur cuma bisa panggil NAMA FUNGSI, tidak bisa eval ekspresi
// arrow inline, jadi dibuat 3 fungsi named kecil (pola sama persis _txCatOnBlur/
// _txSubCatOnBlur, transaksi.js), 1:1 per field, delay 150ms tetap dipertahankan.
function _txShopSaleCustNameOnBlur(){
setTimeout(()=>hideSuggestBox('txShopSaleCustNameBox'),150);
}
function _txShopSaleCustPhoneOnBlur(){
setTimeout(()=>hideSuggestBox('txShopSaleCustPhoneBox'),150);
}
function _txShopSaleCustAddrOnBlur(){
setTimeout(()=>hideSuggestBox('txShopSaleCustAddrBox'),150);
}

// resolveShopKategori(name) — dialihkan lewat CategoryStore.mutateResolve()
// (Modul 8, kw modules/shop/generic/category-store.js) kalau tersedia, guard
// `typeof CategoryStore!=='undefined'` + fallback logic lama PERSIS (SAMA
// pola guard 3 titik yang di-wire Modul 7 di cobek-order.js/cobek-pricing.js)
// supaya urutan load script yang belum memuat CategoryStore tidak meledak.
function resolveShopKategori(name){
name=(name||'').trim();
if(!name)return '';
if(typeof CategoryStore!=='undefined'){
const r=CategoryStore.mutateResolve(D.cobekKategori,name);
if(!r.ok)return '';
D.cobekKategori=r.categories;
return r.id;
}
let cat=D.cobekKategori.find(c=>c.name.toLowerCase()===name.toLowerCase());
if(!cat){cat={id:'ck_'+Date.now()+'_'+uid(),name};D.cobekKategori.push(cat);}
return cat.id;
}
function shopKategoriName(id){const c=D.cobekKategori.find(x=>x.id===id);return c?c.name:'';}
let curShopStockCart=[];
// S2754: indeks baris keranjang yang sedang diedit (-1 = tidak ada). Hanya state tampilan; tidak ikut disimpan.
const shopCartEdit={stock:-1,sale:-1};
function resetShopStockCart(){
curShopStockCart=[];
shopCartEdit.stock=-1;
if(typeof ShopHPP!=='undefined')ShopHPP.setFreight([]);
renderShopStockCartList();
}
// BUGFIX (audit lanjutan "input Nama Produk Baru di transaksi tidak respon", pola SAMA
// PERSIS audit tombol tab Investasi/InvestmentWatchUI.render() sesi sebelumnya): kedua
// fungsi ini (populateTxShopStockSelect/onTxShopStockItemChange) dipanggil LANGSUNG dari
// attribute onchange="..." inline di modals.js — BUKAN lewat dispatcher data-action yang
// sudah dilindungi try/catch (lihat _dataActionClickHandler di
// features-helpers-global-security.js). Kalau 1 baris di sini throw (mis. txNote belum
// ada di DOM saat dipanggil, atau D.produsen sempat undefined), exception jadi
// UNCAUGHT: alur berhenti total, panel/field jadi "diam" tanpa toast maupun error yang
// kelihatan user — persis gejala yang dilaporkan. Fix: bungkus try/catch, konsisten
// dengan pola audit render() lain di codebase ini — 1 kegagalan tidak lagi membisukan
// seluruh alur, dan errornya sekarang ke-log + toast (kalau Debug Console aktif) supaya
// akar masalah sebenarnya (kalau ada) ketahuan di sesi berikutnya.
function populateTxShopStockSelect(){
try{ _populateTxShopStockSelectInner(); }
catch(err){
console.error('[populateTxShopStockSelect] error:', err);
if(typeof toast==='function'){
const debugOn=(typeof localStorage!=='undefined'&&localStorage.getItem('kw_debug_console')==='1');
toast(debugOn?('⚠️ DEBUG populateTxShopStockSelect: '+(err&&err.message?err.message:err)):'⚠️ Gagal memuat daftar produk. Coba tutup & buka lagi transaksinya.',5000);
}
}
}
function _populateTxShopStockSelectInner(){
const sel=document.getElementById('txShopStockItem');
const prodSel=document.getElementById('txShopStockProdusen');
const katList=document.getElementById('txShopKategoriList');
if(!sel)return;
const cur=sel.value;
sel.innerHTML='<option value="__new__">➕ Produk Baru</option>'+D.products.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (stok ${p.stock})</option>`).join('');
sel.value=cur&&D.products.find(p=>p.id===cur)?cur:'__new__';
if(prodSel) prodSel.innerHTML='<option value="">— Tanpa produsen —</option>'+D.produsen.map(pr=>`<option value="${escapeHtml(pr.id)}">${escapeHtml(pr.name)}</option>`).join('')+'<option value="__new__">➕ Produsen Baru</option>';
if(katList) katList.innerHTML=D.cobekKategori.map(k=>`<option value="${escapeHtml(k.name)}">`).join('');
onTxShopStockItemChange();
renderShopStockCartList();
}
function onTxShopStockItemChange(){
try{ _onTxShopStockItemChangeInner(); }
catch(err){
console.error('[onTxShopStockItemChange] error:', err);
if(typeof toast==='function'){
const debugOn=(typeof localStorage!=='undefined'&&localStorage.getItem('kw_debug_console')==='1');
toast(debugOn?('⚠️ DEBUG onTxShopStockItemChange: '+(err&&err.message?err.message:err)):'⚠️ Gagal memproses pilihan produk.',5000);
}
}
}
function _onTxShopStockItemChangeInner(){
const sel=document.getElementById('txShopStockItem');
const wrap=document.getElementById('txShopStockNewWrap');
const jualWrap=document.getElementById('txShopStockJualWrap');
if(!sel||!wrap)return;
const isNew=sel.value==='__new__';
wrap.style.display=isNew?'block':'none';
if(jualWrap) jualWrap.style.display=isNew?'block':'none';
if(isNew){
const noteEl=document.getElementById('txNote');
const noteVal=noteEl?noteEl.value.trim():'';
const nameEl=document.getElementById('txShopStockNewName');
if(nameEl&&!nameEl.value) nameEl.value=noteVal;
document.getElementById('txShopStockKategori').value='';
document.getElementById('txShopStockHarga').value='';
} else {
const p=D.products.find(x=>x.id===sel.value);
if(p){
document.getElementById('txShopStockKategori').value=shopKategoriName(p.kategoriId);
const prodSel=document.getElementById('txShopStockProdusen');
const curProdusen=prodSel?prodSel.value:'';
if(curProdusen&&p.hargaByProdusen&&p.hargaByProdusen[curProdusen]){
document.getElementById('txShopStockHarga').value=p.hargaByProdusen[curProdusen];
} else {
document.getElementById('txShopStockHarga').value=p.hargaBeli||'';
}
}
}
}
async function onTxShopStockProdusenChange(){
const prodSel=document.getElementById('txShopStockProdusen');
if(!prodSel)return;
if(prodSel.value==='__new__'){
const name=await showPromptModal({title:'Produsen Baru',message:'Nama produsen baru:',icon:'🏭'});
if(name&&name.trim()){
// Modul 10 — inline "Produsen Baru" dialihkan lewat SupplierStore.mutateCreate()
// (SSOT Tahap 7), guard typeof + fallback raw PERSIS literal lama, pola SAMA
// PERSIS Etalase.onProdusenChange() (cobek-etalase.js).
let np;
if(typeof SupplierStore!=='undefined'){
const hasil=SupplierStore.mutateCreate({name:name.trim(),contact:'',note:''});
np=hasil.ok?hasil.supplier:{id:'prd_'+Date.now(),name:name.trim(),contact:'',note:''};
}else{
np={id:'prd_'+Date.now(),name:name.trim(),contact:'',note:''};
}
D.produsen.push(np);
populateTxShopStockSelect();
prodSel.value=np.id;
save();
// Sesi C-lanjutan (§7 Sesi C): titik #4 "inline-produsen-di-cart" — 1
// emit saat produsen baru dibuat lewat opsi "➕ Produsen Baru" di dropdown
// keranjang transaksi, pola sama Etalase.onProdusenChange() (yg belum
// disentuh sesi ini, di luar 5 titik yang disepakati).
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"produsen",action:"create",produsenId:np.id,name:np.name});
} else {
prodSel.value='';
}
}
const itemSel=document.getElementById('txShopStockItem');
if(itemSel&&itemSel.value!=='__new__'){
const p=D.products.find(x=>x.id===itemSel.value);
if(p&&prodSel.value&&p.hargaByProdusen&&p.hargaByProdusen[prodSel.value]){
document.getElementById('txShopStockHarga').value=p.hargaByProdusen[prodSel.value];
}
}
}
function toggleTxShopStockFields(){
const chk=document.getElementById('txAddShopStock');
const fields=document.getElementById('txShopStockFields');
if(!chk||!fields)return;
fields.style.display=chk.checked?'block':'none';
if(chk.checked&&typeof ensureShopFeatureScripts==='function'&&typeof isShopFeatureLoaded==='function'&&!isShopFeatureLoaded())ensureShopFeatureScripts().catch(function(e){console.error('[Shop] muat modul gagal:',e);});
if(chk.checked) populateTxShopStockSelect();
}
function addShopStockCartItem(){
const itemSel=document.getElementById('txShopStockItem');
const qty=parseFloat(document.getElementById('txShopStockQty').value)||0;
const hargaBeli=parseFloat(document.getElementById('txShopStockHarga').value)||0;
const produsenId=document.getElementById('txShopStockProdusen').value||'';
const kategoriInput=document.getElementById('txShopStockKategori').value.trim();
if(!itemSel||!itemSel.value){toast('⚠️ Pilih produk dulu');return;}
if(qty<=0){toast('⚠️ Jumlah harus lebih dari 0');return;}
const isNew=itemSel.value==='__new__';
let name,productId=null;
if(isNew){
name=(document.getElementById('txShopStockNewName').value.trim())||document.getElementById('txNote').value.trim()||'Produk Shop Baru';
} else {
const p=D.products.find(x=>x.id===itemSel.value);
if(!p){toast('⚠️ Produk tidak ditemukan');return;}
name=p.name;productId=p.id;
}
const hargaJual=parseFloat(document.getElementById('txShopStockJual').value)||0;
curShopStockCart.push({productId,isNew,name,qty,hargaBeli,produsenId:(produsenId&&produsenId!=='__new__')?produsenId:'',kategoriInput,hargaJual});
renderShopStockCartList();
syncTxShopStockAmt();
document.getElementById('txShopStockQty').value='1';
document.getElementById('txShopStockHarga').value='';
if(document.getElementById('txShopStockJual'))document.getElementById('txShopStockJual').value='';
if(document.getElementById('txShopStockNewName'))document.getElementById('txShopStockNewName').value='';
toast(`➕ "${name}" ditambahkan ke daftar (${qty}x)`);
}
// S2754: edit baris keranjang Stok Masuk (pembelian) tanpa hapus-lalu-tambah ulang. Baris yang diedit
// menampilkan panel kecil (jumlah, harga beli/pcs, harga jual/pcs). Harga beli mengikuti jalur lama saat
// simpan (mutateSetPrice hargaBeli + hargaByProdusen). Harga jual HANYA menimpa harga jual produk bila
// pengguna benar-benar mengubahnya di panel ini (hargaJualEdited) -- produk lama tidak disentuh diam-diam.
function _shopCartNum(id){const el=document.getElementById(id);if(!el)return NaN;const raw=String(el.value==null?'':el.value).trim();return raw===''?NaN:parseFloat(raw.replace(',','.'));}
function editShopStockCartItem(idx){
if(!curShopStockCart[idx])return;
shopCartEdit.stock=(shopCartEdit.stock===idx)?-1:idx;
renderShopStockCartList();
}
function cancelShopStockCartEdit(){shopCartEdit.stock=-1;renderShopStockCartList();}
function saveShopStockCartItemEdit(idx){
const it=curShopStockCart[idx];
if(!it)return;
const qty=_shopCartNum('txCartEditQty'),hb=_shopCartNum('txCartEditBeli'),hjRaw=_shopCartNum('txCartEditJual');
if(!(qty>0)){toast('⚠️ Jumlah harus lebih dari 0');return;}
if(!Number.isFinite(hb)||hb<0){toast('⚠️ Harga beli tidak valid');return;}
if(Number.isFinite(hjRaw)&&hjRaw<0){toast('⚠️ Harga jual tidak valid');return;}
const hj=Number.isFinite(hjRaw)?hjRaw:0;
it.qty=qty;
it.hargaBeli=hb;
if(hj!==(Number(it.hargaJual)||0)){it.hargaJual=hj;it.hargaJualEdited=hj>0;}
shopCartEdit.stock=-1;
renderShopStockCartList();
syncTxShopStockAmt();
toast('✏️ "'+it.name+'" diperbarui');
}
function removeShopStockCartItem(idx){
curShopStockCart.splice(idx,1);
shopCartEdit.stock=-1;
renderShopStockCartList();
syncTxShopStockAmt();
}
/* moved to modules-render.js: renderShopStockCartList */
function syncTxShopStockAmt(){
const chk=document.getElementById('txAddShopStock');
if(!chk||!chk.checked)return;
const cartTotal=curShopStockCart.reduce((s,it)=>s+(it.qty*it.hargaBeli),0);
if(cartTotal>0)document.getElementById('txAmt').value=Math.round(cartTotal+(typeof ShopHPP!=='undefined'?ShopHPP.freight():0));
}
// S2433-A: tolak SEBELUM transaksi dipersist bila centang "Tambah ke Stok Shop" aktif tapi
// daftar produk kosong. Dulu applyTxShopStockFromTx() baru menolak SESUDAH transaksi tersimpan
// dan toast peringatannya langsung ditimpa toast "Transaksi tersimpan" -> uang keluar, stok tidak naik.
function txShopStockPrecheck(existingTx){
const chk=document.getElementById('txAddShopStock');
if(!chk||!chk.checked)return {ok:true};
const panel=document.getElementById('txShopStockPanel');
if(!panel||panel.style.display==='none')return {ok:true};
if(typeof isShopFeatureLoaded==='function'&&!isShopFeatureLoaded()){if(typeof ensureShopFeatureScripts==='function')ensureShopFeatureScripts().catch(function(e){console.error('[Shop] muat modul gagal:',e);});return {ok:false,message:'Modul Shop sedang dimuat — coba simpan lagi sebentar lagi.'};}
if(!(Array.isArray(curShopStockCart)&&curShopStockCart.length))return {ok:false,message:'Belum ada produk di daftar stok. Isi produk lalu klik "Tambahkan Produk ke Daftar" sebelum simpan, atau matikan centang Tambah ke Stok Shop'};
// AUDIT-BROWSER B4 (sinkron stok Shop<->Keuangan): EDIT pembelian stok yang sebagian barangnya sudah
// terjual. applyTxShopStockFromTx() membatalkan qty lama (-qtyLama) lalu menambah qty baru; mutateStockDelta()
// meng-clamp stok ke >=0, jadi bila stok < qtyLama selisih yang hilang tidak bisa dipulihkan -> stok
// MENGGELEMBUNG (mis. beli 10, jual 15 -> stok 5; edit beli jadi 12 -> stok 12, seharusnya 7). Jalur hapus
// (stockPurchaseDeleteBlockers) & lepas-centang (validateTxShopStockUnlink) sudah menolak kasus yang sama;
// jalur edit belum. Tolak SEBELUM persist bila stok akhir (stok - qtyLama + qtyBaru) < 0, per produk.
if(existingTx){
const old=new Map(),nw=new Map();
_txShopStockLinkedItems(existingTx).forEach(it=>old.set(it.productId,(old.get(it.productId)||0)+it.qty));
curShopStockCart.forEach(it=>{if(it&&it.productId&&!it.isNew){const q=Number(it.qty)||0;nw.set(it.productId,(nw.get(it.productId)||0)+q);}});
for(const[pid,oldQty]of old){
const p=(D.products||[]).find(x=>x&&x.id===pid);
if(!p)continue;
const stock=Number(p.stock)||0;
const newQty=nw.get(pid)||0;
if(stock-oldQty+newQty<0){
return {ok:false,message:'Stok "'+p.name+'" tinggal '+stock+' (pembelian lama +'+oldQty+', sebagian sudah terjual), jadi perubahan ini membuat stok negatif. Jumlah baru minimal '+(oldQty-stock)+'. Untuk koreksi lebih besar gunakan retur/penyesuaian stok'};
}
}
}
return {ok:true};
}
// S2780 (Pola B): centang "Tambah ke Stok Shop" dimatikan pada transaksi yang SUDAH menambah stok produk
// = permintaan membatalkan belanja (form edit mencentang ulang panel tertaut, jadi mematikannya disengaja).
function _txShopStockLinkedItems(tx){
if(!tx)return[];
if(Array.isArray(tx.stockItems)&&tx.stockItems.length)return tx.stockItems.filter(si=>si&&si.productId&&Number(si.qty)>0).map(si=>({productId:si.productId,qty:Number(si.qty)}));
if(tx.stockProductId&&Number(tx.stockQty)>0)return[{productId:tx.stockProductId,qty:Number(tx.stockQty)}];
return[];
}
function txShopStockUnlinkRequested(existingTx){
if(!_txShopStockLinkedItems(existingTx).length)return false;
const chk=document.getElementById('txAddShopStock');
const panel=document.getElementById('txShopStockPanel');
return !!(chk&&!chk.checked&&panel&&panel.style.display!=='none');
}
// null = boleh lanjut | string = pesan (simpan dibatalkan SEBELUM mutasi). Stok tidak boleh dipotong sampai
// negatif/di-clamp diam-diam: bila sebagian sudah terjual, pembatalan ditolak.
function validateTxShopStockUnlink(existingTx){
if(!txShopStockUnlinkRequested(existingTx))return null;
const want=new Map();
_txShopStockLinkedItems(existingTx).forEach(it=>want.set(it.productId,(want.get(it.productId)||0)+it.qty));
for(const[pid,qty]of want){
const p=(D.products||[]).find(x=>x&&x.id===pid);
if(!p)continue;
const stock=Number(p.stock)||0;
if(stock<qty)return'Stok "'+p.name+'" tinggal '+stock+', tidak cukup untuk membatalkan penambahan +'+qty+' (sebagian sudah terjual). Biarkan centang Tambah ke Stok Shop menyala';
}
return null;
}
function unlinkTxShopStockFromTx(existingTx){
const rev=Number(existingTx.stockRev)||0;
const want=new Map();
_txShopStockLinkedItems(existingTx).forEach(it=>want.set(it.productId,(want.get(it.productId)||0)+it.qty));
if(typeof ShopHPP!=='undefined')(existingTx.stockItems||[]).forEach(si=>ShopHPP.unreceive((D.products||[]).find(x=>x&&x.id===si.productId),si.qty,si.landedUnit||si.hargaBeli));
want.forEach((qty,pid)=>{
const p=(D.products||[]).find(x=>x&&x.id===pid);
if(!p)return;
if(typeof ProductRepository!=='undefined'){
const r=ProductRepository.mutateStockDelta(p,-qty,{source:'stock-receipt-unlink',reason:'stock addition cancelled from transaction edit',refType:'transaction',refId:existingTx.id,idempotencyKey:'tx-stock-unlink:'+existingTx.id+':'+pid+':r'+rev});
if(r&&r.ok===false)throw new Error('SHOP_STOCK_UNLINK_FAILED');
}else p.stock=Math.max(0,(Number(p.stock)||0)-qty);
});
// stockRev sengaja dipertahankan: key idempotensi penambahan berikutnya memakai stockRev+1.
delete existingTx.stockItems;delete existingTx.stockProductId;delete existingTx.stockQty;delete existingTx.produsenId;delete existingTx.kategoriId;
if(typeof renderProductList==='function')renderProductList();
}
// S2433-B: revisi stok per transaksi. Key idempotensi ledger dulu sama di tiap simpan, sehingga saat
// EDIT rollback jalan tapi penambahan ulang dilewati (duplicate) -> stok hilang. Kini key memuat revisi.
function _txShopStockRev(tx){return (tx&&Number(tx.stockRev)>0?Number(tx.stockRev):0)+1;}
// S2433-C: `prevTx` (opsional) = transaksi LAMA yang digantikan transaksi baru (jalur edit cicilan/
// langganan menghapus tx lama & membuat id baru). Dipakai HANYA utk rollback stok tx lama; tx hasil
// tetap `existingTx||find(txId)`. Tanpa prevTx perilaku identik sebelumnya.
function applyTxShopStockFromTx(txId,note,existingTx,prevTx){
const chk=document.getElementById('txAddShopStock');
if(txShopStockUnlinkRequested(existingTx)){unlinkTxShopStockFromTx(existingTx);toast('📦 Penambahan stok Shop dibatalkan');return;}
if(!chk||!chk.checked)return;
const panel=document.getElementById('txShopStockPanel');
if(!panel||panel.style.display==='none')return;
const _rb=existingTx||prevTx||null;
const _rev=_txShopStockRev(_rb||(typeof D!=='undefined'&&Array.isArray(D.transactions)?D.transactions.find(t=>t.id===txId):null));
if(!curShopStockCart.length){toast('⚠️ Belum ada produk di daftar. Isi produk, lalu klik "Tambahkan Produk ke Daftar" dulu sebelum simpan');return;}
const resultItems=[];
let totalBelanja=0;
const landed=typeof ShopHPP!=='undefined'?ShopHPP.landedUnits(curShopStockCart,document.getElementById('txShopStockAngkut')?.value):[];
curShopStockCart.forEach((it,i)=>{
let product;
if(it.isNew){
const kategoriId=resolveShopKategori(it.kategoriInput);
product=D.products.find(p=>p.name.toLowerCase()===it.name.toLowerCase());
if(!product){
// Modul 11 — inline create produk baru saat isi keranjang stok form Transaksi
// (isNew, prompt "Produk Baru" tidak ada di UI ini — nama datang dari input
// txShopStockNewName/note) dialihkan lewat ProductRepository.createProduct()
// (SSOT Tahap 4, sudah battle-tested di Etalase.save() Tahap 6 & 3 gate lain
// di fungsi ini — mutateStockDelta/mutateSetPrice/mutateSetField/
// mutateSetHargaProdusen di baris bawah, SEMUA sudah lewat gate sejak Modul
// 5/6 — HANYA titik create ini yang masih object literal mentah). Field yang
// dikirim SAMA PERSIS object literal lama (stock dipaksa 0 lalu ditambah via
// mutateStockDelta di bawah, hargaReseller null, diskonPersen 0,
// hargaByProdusen {}). id TETAP pakai generator lokal
// ('prod_'+Date.now()+'_'+uid(), BUKAN dari ProductRepository._genId() yang
// cuma 'prod_'+Date.now() tanpa suffix uid()) — di-timpa SETELAH
// createProduct() (bukan lewat fields, createProduct() sengaja menolak
// override id lewat fields "jaga keunikan generatornya sendiri", lihat
// komentarnya) supaya 0 perubahan perilaku id. Alasan TIDAK pakai id gate
// apa adanya: forEach() ini bisa membuat >1 produk baru pada milidetik yang
// sama (>1 item baru di 1 keranjang) — 'prod_'+Date.now() polos TABRAKAN id
// kalau dipanggil >1x pada ms yang sama (batasan yang didokumentasikan
// eksplisit sendiri di createProduct()), sedangkan suffix uid() lokal
// (dipakai kode ini sejak awal) mencegahnya. Guard typeof + fallback raw
// PERSIS literal lama.
if(typeof ProductRepository!=='undefined'){
const hasil=ProductRepository.createProduct({name:it.name,stock:0,hargaBeli:it.hargaBeli,hargaJual:it.hargaJual,hargaReseller:null,diskonPersen:0,kategoriId,produsenId:it.produsenId,hargaByProdusen:{}});
if(hasil.ok){product=hasil.product;product.id='prod_'+Date.now()+'_'+uid();}
else product={id:'prod_'+Date.now()+'_'+uid(),name:it.name,stock:0,hargaBeli:it.hargaBeli,hargaJual:it.hargaJual,hargaReseller:null,diskonPersen:0,kategoriId,produsenId:it.produsenId,hargaByProdusen:{}};
}else{
product={id:'prod_'+Date.now()+'_'+uid(),name:it.name,stock:0,hargaBeli:it.hargaBeli,hargaJual:it.hargaJual,hargaReseller:null,diskonPersen:0,kategoriId,produsenId:it.produsenId,hargaByProdusen:{}};
}
if(typeof ShopCanonicalWriter!=='undefined'){const wr=ShopCanonicalWriter.upsert(product);if(!wr.ok)throw new Error(wr.reason||'Gagal menyimpan produk');product=wr.product;}else D.products.push(product);
} else if(kategoriId){
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetField(product,'kategoriId',kategoriId);else product.kategoriId=kategoriId;
}
} else {
product=D.products.find(p=>p.id===it.productId);
if(product&&it.kategoriInput){
const kat=resolveShopKategori(it.kategoriInput);
// kat bisa '' kalau kategoriInput whitespace-only (resolveShopKategori() balikin
// '' — lihat definisinya) — perilaku LAMA tetap menimpa kategoriId jadi '' di
// kasus itu (bukan biarkan value lama). Modul 15 (sesi ini): gate
// mutateSetField() diperluas menerima string kosong utk kategoriId/
// produsenId (lihat komentarnya di product-repository.js), jadi edge-case
// kat==='' ini sekarang IKUT lewat gate juga (sebelumnya assignment mentah
// sengaja krn gate lama menolak string kosong) — 0 perubahan nilai akhir,
// cuma dipindah+guard typeof, fallback raw PERSIS sebelumnya.
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetField(product,'kategoriId',kat);else product.kategoriId=kat;
}
}
if(!product)return;
const hppSnap=typeof ShopHPP!=='undefined'?ShopHPP.before(product):null;
if(it.hargaJualEdited&&it.hargaJual>0){if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(product,'hargaJual',it.hargaJual);else product.hargaJual=it.hargaJual;}
if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(product,it.qty,{source:'stock-receipt',reason:'new stock entered from transaction input',refType:'transaction',refId:txId,idempotencyKey:'tx-stock-receipt:'+txId+':'+product.id+':r'+_rev});else product.stock=(product.stock||0)+it.qty;
if(it.hargaBeli>0){if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(product,'hargaBeli',it.hargaBeli);else product.hargaBeli=it.hargaBeli;}
if(it.produsenId){
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetField(product,'produsenId',it.produsenId);else product.produsenId=it.produsenId;
if(it.hargaBeli>0){
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetHargaProdusen(product,it.produsenId,it.hargaBeli);
else{if(!product.hargaByProdusen)product.hargaByProdusen={};product.hargaByProdusen[it.produsenId]=it.hargaBeli;}
}
}
if(typeof ShopHPP!=='undefined')ShopHPP.after(product,hppSnap,it.qty,landed[i]);
resultItems.push({productId:product.id,name:product.name,qty:it.qty,landedUnit:landed[i]||it.hargaBeli,hargaBeli:it.hargaBeli,produsenId:it.produsenId||'',kategoriId:product.kategoriId||''});
totalBelanja+=it.qty*it.hargaBeli;
});
// AUDIT-BROWSER B4: rollback qty LAMA sengaja dijalankan SESUDAH qty baru ditambah (dulu sebelum). Urutan lama
// men-clamp stok ke 0 saat stok < qty lama (sebagian sudah terjual) lalu menambah qty baru penuh -> stok
// menggelembung (beli 10, jual 15 => stok 5; edit jadi 12 => 12, seharusnya 7). Tambah-dulu-baru-kurangi
// menghasilkan selisih bersih yang benar; hasil akhir negatif sudah ditolak lebih awal oleh txShopStockPrecheck().
if(_rb){
if(_rb.stockItems&&_rb.stockItems.length){
_rb.stockItems.forEach(si=>{
const prevP=D.products.find(p=>p.id===si.productId);
if(prevP){if(typeof ShopHPP!=='undefined')ShopHPP.unreceive(prevP,si.qty,si.landedUnit||si.hargaBeli);if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(prevP,-(si.qty||0),{source:'sale-edit-rollback',reason:'restore previous sale before edit',refType:'shopSale',refId:_rb.id,idempotencyKey:'sale-edit-restore:'+_rb.id+':'+prevP.id+':r'+_rev});else prevP.stock=Math.max(0,(prevP.stock||0)-(si.qty||0));}
});
} else if(_rb.stockProductId){
const prevP=D.products.find(p=>p.id===_rb.stockProductId);
if(prevP){if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(prevP,-(_rb.stockQty||0),{source:'sale-edit-rollback',reason:'restore previous transaction stock',refType:'transaction',refId:_rb.id,idempotencyKey:'tx-edit-restore:'+_rb.id+':'+prevP.id+':r'+_rev});else prevP.stock=Math.max(0,(prevP.stock||0)-(_rb.stockQty||0));}
}
}
const tx=existingTx||D.transactions.find(t=>t.id===txId);
if(tx){
tx.stockRev=_rev;
tx.stockItems=resultItems;
if(resultItems[0]){
tx.stockProductId=resultItems[0].productId;
tx.stockQty=resultItems[0].qty;
if(resultItems[0].produsenId)tx.produsenId=resultItems[0].produsenId;
tx.kategoriId=resultItems[0].kategoriId||'';
}
}
renderProductList();
const ringkasan=resultItems.map(it=>`${it.name} +${it.qty}`).join(', ');
toast(`📦 Stok bertambah: ${ringkasan} (total ${fmtFull(totalBelanja)})`);
}
// S2433-D: panel Stok Shop hanya muncul utk kategori/sub Shop. Kalau user mengetik nama produk Shop di
// catatan tapi kategorinya bukan Shop, tampilkan petunjuk (tanpa mengubah aturan tampil panel).
function txShopCatHintShouldShow(note,isExpense,otherPanelShown,showShop,products){
if(!isExpense||otherPanelShown||showShop)return false;
const n=String(note||'').trim().toLowerCase();
if(n.length<3||!Array.isArray(products))return false;
return products.some(p=>{const pn=String((p&&p.name)||'').trim().toLowerCase();return pn.length>=3&&(n===pn||n.indexOf(pn)!==-1);});
}
function syncTxShopCatHint(isExpense,otherPanelShown,showShop){
const panel=document.getElementById('txShopStockPanel');
if(!panel||!panel.insertAdjacentElement)return;
let el=document.getElementById('txShopCatHint');
const noteEl=document.getElementById('txNote');
const show=txShopCatHintShouldShow(noteEl?noteEl.value:'',isExpense,otherPanelShown,showShop,typeof D!=='undefined'?D.products:null);
if(!el){
if(!show)return;
el=document.createElement('div');
el.id='txShopCatHint';
el.className='note-hint';
el.style.cssText='display:none;font-size:12px;color:var(--text-muted,#888);margin:6px 0';
el.textContent='💡 Nama ini cocok dengan produk Shop. Untuk menambah stok etalase, pilih kategori/sub Shop agar panel Stok Shop muncul.';
panel.insertAdjacentElement('beforebegin',el);
if(noteEl&&noteEl.addEventListener&&!noteEl.__shopCatHintBound){noteEl.__shopCatHintBound=true;noteEl.addEventListener('input',function(){if(typeof updateTxVehiclePanels==='function')updateTxVehiclePanels();});}
}
el.style.display=show?'block':'none';
}
let curTxShopSaleCart=[];
function resetTxShopSaleCart(){
curTxShopSaleCart=[];
shopCartEdit.sale=-1;
renderTxShopSaleCartList();
}
// BUGFIX (audit "input Nama Produk Baru di transaksi Pemasukan Shop tidak respon"):
// populateTxShopSaleSelect/onTxShopSaleItemChange dipanggil LANGSUNG dari attribute
// onchange="..." inline di modals.js (txShopSaleItem) — BUKAN lewat dispatcher
// data-action yang sudah dilindungi try/catch (lihat _dataActionClickHandler,
// features-helpers-global-security.js). onTxShopSaleItemChange() jugalah yang
// memanggil Etalase.openModal() utk buka productModal (opsi "➕ Produk Baru") tempat
// field "Nama Produk" (pName) diisi -- kalau 1 baris DI SINI throw sebelum openModal()
// sempat jalan, modal tidak pernah benar-benar terbuka/terisi dgn bersih & field
// terasa "diam" tanpa toast maupun error yg kelihatan user. Fix: bungkus try/catch,
// pola SAMA PERSIS audit tombol tab Investasi (InvestmentWatchUI.render()) & audit
// txShopStockItem (fungsi kembarannya di atas) -- 1 kegagalan tidak lagi membisukan
// alur, errornya sekarang ke-log + toast (Debug Console) utk diagnosis lanjut.
function populateTxShopSaleSelect(){
try{ _populateTxShopSaleSelectInner(); }
catch(err){
console.error('[populateTxShopSaleSelect] error:', err);
if(typeof toast==='function'){
const debugOn=(typeof localStorage!=='undefined'&&localStorage.getItem('kw_debug_console')==='1');
toast(debugOn?('⚠️ DEBUG populateTxShopSaleSelect: '+(err&&err.message?err.message:err)):'⚠️ Gagal memuat daftar produk. Coba tutup & buka lagi transaksinya.',5000);
}
}
}
function _populateTxShopSaleSelectInner(){
const sel=document.getElementById('txShopSaleItem');
if(!sel)return;
const cur=sel.value;
// Sesi lanjutan KasirAcc (item #2 audit dropdown produk/akun Shop): opsi "➕ Produk Baru"
// (value __new__) sekarang selalu disisipkan di akhir list, termasuk saat D.products masih
// kosong -- pola PERSIS Kasir.populateAccSelect() (modules/business/kasir.js). Sebelumnya kalau
// kosong cuma tampil "— Belum ada produk di Etalase —" tanpa jalan pintas tambah produk.
if(!D.products.length){
sel.innerHTML='<option value="">— Belum ada produk di Etalase —</option><option value="__new__">➕ Produk Baru</option>';
sel.value=cur==='__new__'?'__new__':'';
if(sel.value!=='__new__')sel.dataset.prevValue=sel.value;
onTxShopSaleItemChange();
renderTxShopSaleCartList();
return;
}
sel.innerHTML=D.products.map(p=>`<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (stok ${p.stock})</option>`).join('')+'<option value="__new__">➕ Produk Baru</option>';
sel.value=cur&&D.products.find(p=>p.id===cur)?cur:(cur==='__new__'?'__new__':D.products[0].id);
if(sel.value!=='__new__')sel.dataset.prevValue=sel.value;
onTxShopSaleItemChange();
renderTxShopSaleCartList();
}
// onTxShopSaleItemChange() — dipanggil dari onchange <select id="txShopSaleItem"> (index.html,
// sudah ada sejak awal). Kalau user pilih "➕ Produk Baru" (__new__), buka productModal
// (Etalase.openModal(), modules/shop/cobek-etalase.js) lewat callback, pola PERSIS
// Kasir.onAccSelectChange() (modules/business/kasir.js, sesi KasirAcc) -- select dikembalikan
// ke pilihan sebelumnya SELAMA modal masih terbuka (bukan nyangkut di __new__), lalu auto
// re-populate & auto-select produk baru begitu tersimpan.
function onTxShopSaleItemChange(){
try{ _onTxShopSaleItemChangeInner(); }
catch(err){
console.error('[onTxShopSaleItemChange] error:', err);
if(typeof toast==='function'){
const debugOn=(typeof localStorage!=='undefined'&&localStorage.getItem('kw_debug_console')==='1');
toast(debugOn?('⚠️ DEBUG onTxShopSaleItemChange: '+(err&&err.message?err.message:err)):'⚠️ Gagal membuka form produk baru. Coba lagi, atau tutup & buka ulang transaksinya.',5000);
}
}
}
function _onTxShopSaleItemChangeInner(){
const sel=document.getElementById('txShopSaleItem');
if(!sel||!sel.value)return;
if(sel.value==='__new__'){
Etalase.openModal(null,(newProduct)=>{
try{
populateTxShopSaleSelect();
const sel2=document.getElementById('txShopSaleItem');
if(sel2&&newProduct&&newProduct.id){sel2.value=newProduct.id;sel2.dataset.prevValue=newProduct.id;onTxShopSaleItemChange();}
}catch(err){
console.error('[onTxShopSaleItemChange->callback] error:', err);
if(typeof toast==='function')toast('⚠️ Produk baru tersimpan, tapi gagal auto-pilih di daftar. Pilih manual dari dropdown.',5000);
}
});
if(sel.value==='__new__'&&sel.dataset.prevValue)sel.value=sel.dataset.prevValue;
return;
}
sel.dataset.prevValue=sel.value;
const p=D.products.find(x=>x.id===sel.value);
if(p) document.getElementById('txShopSaleHarga').value=p.hargaJual||'';
}
function computeTxShopSaleTotals(){
let subtotal=0,modal=0;
const lines=curTxShopSaleCart.map(it=>{
const p=D.products.find(x=>x.id===it.productId);
const lineTotal=it.harga*it.qty;
subtotal+=lineTotal;modal+=(p?(typeof ShopHPP!=='undefined'?ShopHPP.unit(p):(p.hargaBeli||0)):0)*it.qty;
return{...it,lineTotal};
});
const _diskonN=parseFloat(document.getElementById('txShopSaleDiskon')?.value);
// S2307 (B9): diskon dijepit ke [0, subtotal] -- sebelumnya diskon>subtotal membuat profit lebih rugi dari modal & diskon negatif menaikkan total
const diskon=Number.isFinite(_diskonN)?Math.min(Math.max(0,_diskonN),Math.max(0,subtotal)):0;
const _ongkirN=parseFloat(document.getElementById('txShopSaleOngkir')?.value);const ongkir=Number.isFinite(_ongkirN)?Math.max(0,_ongkirN):0; // S2307 (B9)
const total=Math.max(0,subtotal-diskon)+ongkir;
const profit=subtotal-modal-diskon;
return{lines,subtotal,modal,diskon,ongkir,total,profit};
}
function addTxShopSaleCartItem(){
const sel=document.getElementById('txShopSaleItem');
const product=sel?D.products.find(p=>p.id===sel.value):null;
if(!product){toast('⚠️ Belum ada produk di Etalase — tambah produk dulu di tab Bisnis Shop');return;}
const qty=parseFloat(document.getElementById('txShopSaleQty').value)||0;
const harga=parseFloat(document.getElementById('txShopSaleHarga').value)||0;
if(qty<=0){toast('⚠️ Jumlah terjual harus lebih dari 0');return;}
if(harga<=0){toast('⚠️ Harga jual harus lebih dari 0');return;}
if(typeof ShopCartAdvice!=='undefined'&&!ShopCartAdvice.parsePrice(harga).ok){toast('⚠️ '+ShopCartAdvice.priceErrorText(ShopCartAdvice.parsePrice(harga).reason));return;}
// kw-sales-mutation-fix: samakan perilaku dgn Order.addItem() (cobek-order.js)
// -- produk yg sama ditambah lagi ke cart harus DIGABUNG (qty ditambahkan ke
// baris yg sudah ada), bukan bikin baris duplikat baru. Sebelumnya cart ini
// (beda dari Order.items) selalu push baris baru walau productId sudah ada,
// jadi 1 produk bisa muncul >1 baris & rawan lolos dari validasi stok
// per-baris (walau sekarang recordShopSale() juga sudah divalidasi
// teragregasi sbg lapisan pertahanan kedua, cart tetap digabung dari sumbernya
// spy tampilan & UX konsisten dgn Order). Harga dipakai yg PALING BARU
// diisi user (asumsi: re-add = user mau update harga baris itu).
const existing=curTxShopSaleCart.find(it=>it.productId===product.id);
if(existing){existing.qty+=qty;existing.harga=harga;}
else curTxShopSaleCart.push({productId:product.id,name:product.name,qty,harga});
renderTxShopSaleCartList();
syncTxShopSaleAmt();
document.getElementById('txShopSaleQty').value='1';
toast(`➕ "${escapeHtml(product.name)}" ditambahkan ke daftar (${qty}x)`);
}
// S2754: edit baris keranjang Penjualan: jumlah & harga jual/pcs (khusus transaksi ini). Centang opsional
// "Jadikan harga jual produk" baru menimpa harga jual produk saat transaksi disimpan (lewat gate
// ProductRepository.mutateSetPrice); tanpa centang, harga produk di Etalase tidak berubah.
function editTxShopSaleCartItem(idx){
if(!curTxShopSaleCart[idx])return;
shopCartEdit.sale=(shopCartEdit.sale===idx)?-1:idx;
renderTxShopSaleCartList();
}
function cancelTxShopSaleCartEdit(){shopCartEdit.sale=-1;renderTxShopSaleCartList();}
function saveTxShopSaleCartItemEdit(idx){
const it=curTxShopSaleCart[idx];
if(!it)return;
const qty=_shopCartNum('txCartEditQty'),harga=_shopCartNum('txCartEditHarga');
if(!(qty>0)){toast('⚠️ Jumlah terjual harus lebih dari 0');return;}
if(!(harga>0)){toast('⚠️ Harga jual harus lebih dari 0');return;}
// S2795: Infinity/angka raksasa ('1e999') lolos `harga>0` dan merusak total -> tolak lewat ShopCartAdvice.parsePrice bila dimuat.
if(typeof ShopCartAdvice!=='undefined'&&!ShopCartAdvice.parsePrice(harga).ok){toast('⚠️ '+ShopCartAdvice.priceErrorText(ShopCartAdvice.parsePrice(harga).reason));return;}
const chk=document.getElementById('txCartEditDefault');
it.qty=qty;
it.harga=harga;
it.saveAsDefault=!!(chk&&chk.checked);
shopCartEdit.sale=-1;
renderTxShopSaleCartList();
syncTxShopSaleAmt();
toast('✏️ "'+it.name+'" diperbarui');
}
function removeTxShopSaleCartItem(idx){
curTxShopSaleCart.splice(idx,1);
shopCartEdit.sale=-1;
renderTxShopSaleCartList();
syncTxShopSaleAmt();
}
/* moved to modules-render.js: renderTxShopSaleCartList */
function syncTxShopSaleAmt(){
const chk=document.getElementById('txAddShopSale');
if(!chk||!chk.checked)return;
const{total}=computeTxShopSaleTotals();
if(total>0)document.getElementById('txAmt').value=Math.round(total);
}
function toggleTxShopSaleFields(){
const chk=document.getElementById('txAddShopSale');
const fields=document.getElementById('txShopSaleFields');
if(!chk||!fields)return;
fields.style.display=chk.checked?'block':'none';
if(chk.checked&&typeof ensureShopFeatureScripts==='function'&&typeof isShopFeatureLoaded==='function'&&!isShopFeatureLoaded())ensureShopFeatureScripts().catch(function(e){console.error('[Shop] muat modul gagal:',e);});
if(chk.checked) populateTxShopSaleSelect();
}
// applyBundleLinkedStock (kw207-cobek-bundle-addon) — dipanggil dari recordShopSale tiap kali stok
// SATU item baris penjualan disesuaikan (sign=-1 saat jual/kurangi, sign=+1 saat undo/edit ulang &
// stok dikembalikan). Kalau produk itu bundle (nama ada "+alu"/"+muntu"), ikut sesuaikan stok:
//  1. produk dasar polos di bracket ukuran yg sama (mis. "Lumpang 20cm" utk bundle "Lumpang 20cm+alu")
//  2. SATU produk alu/muntu mana pun yg ada stoknya (aplikasi tidak tahu alu/muntu ukuran persis mana
//     yg dipasangkan fisik ke lumpang/cobek itu — jadi dipilih otomatis: saat menjual/mengurangi,
//     pilih yg stoknya masih cukup (biar tidak minus duluan); saat mengembalikan/menambah, kembalikan
//     ke kandidat pertama yg cocok). Kalau tidak ada produk dasar/alu-muntu yg cocok, dilewati saja
//     (TIDAK membatalkan penjualan utama — stok bundle itu sendiri tetap prioritas).
// S2726: refId diteruskan eksplisit (dulu merujuk `opts` di luar scope -> refId riwayat stok selalu kosong).
// AUDIT-BROWSER B5 (sinkron stok bundle): consume komponen (produk dasar + alu/muntu) di-clamp ke >=0 oleh
// mutateStockDelta, sedangkan restore dulu menambah qty PENUH -> stok komponen MENGGELEMBUNG bila stoknya < qty
// saat dijual (bundle 3, stok dasar 1 -> 0; hapus/edit penjualan -> dasar 3, seharusnya 1). Perbaikan tanpa
// memblokir penjualan (kebijakan lama dipertahankan): consume mencatat jumlah yang BENAR-BENAR terpotong per
// komponen (return array {productId,qty}, disimpan di item penjualan sbg `linked`), restore mengembalikan persis
// jumlah itu ke produk yang sama (sekaligus memperbaiki add-on yg dulu dipotong dari kandidat A tapi dikembalikan
// ke kandidat pertama). Data lama tanpa `linked` memakai perilaku lama (fallback).
function _bundleMutate(p,delta,sign,refId){
if(!p||!delta)return 0;
const before=Number(p.stock)||0;
if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(p,delta,{source:sign<0?'sale-bundle-consume':'sale-bundle-restore',reason:'linked bundle component',refType:'shopSale',refId:refId||'',idempotencyKey:''});else p.stock=Math.max(0,before+delta);
return Math.abs((Number(p.stock)||0)-before);
}
function applyBundleLinkedStock(product,qty,sign,refId,linked){
// Return partial hanya mengembalikan SKU utama; komponen bundle tetap harus
// dipulihkan saat sale dihapus, termasuk ketika qty utama sudah diretur penuh.
if(sign>0&&Array.isArray(linked)){
linked.forEach(l=>{const p=l&&(D.products||[]).find(x=>x.id===l.productId);const q=Number(l&&l.qty);if(p&&Number.isFinite(q)&&q>0)_bundleMutate(p,q,1,refId);});
return linked;
}
if(!product)return[];
const out=[];
const addon=Etalase.bundleAddonShape(product);
if(!addon)return out;
const bracket=Etalase.bracketRange(product);
const base=(D.products||[]).find(q=>q.id!==product.id&&Etalase.bracketRange(q)===bracket&&!Etalase.bundleAddonShape(q));
if(base){const ap=_bundleMutate(base,sign*qty,sign,refId);if(sign<0)out.push({productId:base.id,qty:ap});}
const addonCandidates=(D.products||[]).filter(q=>{
const parsed=Etalase.parseSizeName(q.name);
if(addon==='alu')return parsed&&parsed.shape==='alu';
return(parsed&&(parsed.shape==='muntu'||parsed.shape==='munthu'))||/^muntu/i.test((q.name||'').trim());
});
const addonProduct=sign<0?(addonCandidates.find(q=>(q.stock||0)>=qty)||addonCandidates[0]):addonCandidates[0];
if(addonProduct){const ap=_bundleMutate(addonProduct,sign*qty,sign,refId);if(sign<0)out.push({productId:addonProduct.id,qty:ap});}
return out;
}
// rollbackShopItems (kw-sales-mutation-fix, Modul 2) — SATU-SATUNYA implementasi
// yang boleh mengubah stok produk (+base+addon alu/muntu) utk jalur Sales
// (recordShopSale & Laporan.delete/retur). sign=+1 = kembalikan stok (restore,
// dipakai saat rollback existingShopId lama / hapus transaksi / retur), sign=-1
// = kurangi stok (consume, dipakai saat apply penjualan baru). Reuse
// PERSIS applyBundleLinkedStock() (kw207-cobek-bundle-addon) yang sudah ada utk
// bagian base product + addon-nya, jadi 1 pemanggilan helper ini SELALU
// mencakup: produk utama, base product (bundle), & addon (alu/muntu) —
// sebelumnya logic ini di-copy-paste 3x (existingShopId restore, 2x jalur
// rollback-on-failure) + 1x lagi TANPA bundle sama sekali di Laporan.delete()
// (bug: bundle addon tidak ikut balik saat hapus/retur transaksi). Sekarang
// SEMUA titik itu manggil fungsi yang sama ini — 0 duplikasi, 0 rumus baru.
function rollbackShopItems(items,sign,refId){
(items||[]).forEach(it=>{
if(!it||!it.productId)return;
const q=Number(it.qty),hasQty=Number.isFinite(q)&&q>0;
const p=(D.products||[]).find(x=>x.id===it.productId);
if(sign<0){if(!hasQty||!p)return;
if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(p,-q,{source:'sale',reason:'sale stock consumption',refType:'shopSale',refId:refId||'',idempotencyKey:''});else p.stock=Math.max(0,(p.stock||0)-q);
it.linked=applyBundleLinkedStock(p,q,-1,refId);
return;
}
// Restore main SKU only for the unreturned quantity. Linked bundle components
// are restored at their original consumed quantity because returnSale() only
// returns the main SKU, not its base/addon components.
if(hasQty&&p){if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(p,q,{source:'sale-rollback',reason:'sale stock restore',refType:'shopSale',refId:refId||'',idempotencyKey:''});else p.stock=Math.max(0,(p.stock||0)+q);}
if(Array.isArray(it.linked)){
if(it.linked.length)applyBundleLinkedStock(p,hasQty?q:0,1,refId,it.linked);
}else{
// Legacy sale rows have no linked component snapshot. Re-run the historical
// bundle fallback with original sold qty, even if the main SKU was returned.
const bundleRestoreQty=Number(it.bundleRestoreQty)>0?Number(it.bundleRestoreQty):(hasQty?q:0);
if(bundleRestoreQty>0)applyBundleLinkedStock(p,bundleRestoreQty,1,refId,undefined);
}
});
}
// R7 #106: bundel tidak boleh terjual bila komponen dasar/alu-muntu yang tersedia tidak cukup.
function bundleStockIssue(product,qty){
const addon=Etalase.bundleAddonShape(product);if(!addon)return'';
const bracket=Etalase.bracketRange(product);
const base=(D.products||[]).find(q=>String(q.id)!==String(product.id)&&Etalase.bracketRange(q)===bracket&&!Etalase.bundleAddonShape(q));
if(base&&Number(base.stock||0)<qty)return'Stok komponen dasar '+base.name+' tidak cukup (sisa '+(Number(base.stock)||0)+')';
const candidates=(D.products||[]).filter(q=>{const parsed=Etalase.parseSizeName(q.name);return addon==='alu'?(parsed&&parsed.shape==='alu'):((parsed&&(parsed.shape==='muntu'||parsed.shape==='munthu'))||/^muntu/i.test((q.name||'').trim()));});
if(candidates.length&&!candidates.some(q=>Number(q.stock||0)>=qty)){const c=candidates[0];return'Stok komponen '+(c&&c.name||addon)+' tidak cukup (sisa '+Math.max(0,...candidates.map(q=>Number(q.stock)||0))+')';}
return'';
}
function recordShopSale(opts){
const rawItems=opts.items||[];
// Validasi backend (kw-sales-mutation-fix) — TIDAK boleh cuma mengandalkan
// validasi UI (qty<=0 dicegah di form, tapi recordShopSale() bisa dipanggil
// dari mana saja/data korup/import, jadi divalidasi ULANG di sini). Baris
// dgn productId kosong/qty bukan angka positif ditolak SELURUH transaksi
// (bukan di-skip diam2), supaya caller tahu ada data invalid, bukan
// kehilangan item secara senyap.
for(const it of rawItems){
if(!it||!it.productId)return{ok:false,message:'Produk tidak valid'};
const q=Number(it.qty);
if(!Number.isFinite(q)||q<=0)return{ok:false,message:'Jumlah tidak valid'};
}
const items=rawItems.filter(it=>it&&it.productId&&Number(it.qty)>0).map(it=>{
const p=D.products.find(x=>x.id===it.productId);
const previous=D.cobek&&opts.existingShopId?D.cobek.find(x=>x.id===opts.existingShopId):null;
const previousItem=previous&&previous.items?previous.items.find(x=>x&&x.productId===it.productId):null;
const historicalCost=Number.isFinite(Number(it.unitCost))?Number(it.unitCost):(previousItem&&Number.isFinite(Number(previousItem.unitCost))?Number(previousItem.unitCost):(typeof ShopHPP!=='undefined'?ShopHPP.unit(p):Number(p&&p.hargaBeli)||0));
return Object.assign({},it,{unitCost:historicalCost,cogs:historicalCost*Number(it.qty)});
});
if(!items.length)return{ok:false,message:'Keranjang masih kosong'};
let prevShop=null;
if(opts.existingShopId){
prevShop=D.cobek.find(c=>c.id===opts.existingShopId);
// kw-sales-mutation-fix: edit transaksi SELALU restore stok lama (items
// tersimpan di prevShop) dulu, baru validasi+apply stok baru di bawah —
// urutan ini TIDAK berubah dari sebelumnya, cuma implementasinya sekarang
// lewat rollbackShopItems() (SSOT) supaya base+addon bundle ikut kebawa.
if(prevShop&&prevShop.items)rollbackShopItems(prevShop.items,1,opts.txId);
}
// kw-sales-mutation-fix: akumulasikan qty per productId SEBELUM validasi
// stok, supaya cart dgn 2+ baris produk yg sama (duplicate cart item) tidak
// lolos validasi cuma karena tiap baris dicek terpisah terhadap p.stock yg
// sama (bug lama: 2 baris @3 dgn stok 5 lolos krn 3<=5 dicek 2x, padahal
// totalnya 6 > 5 -> stok jadi minus). Sekarang divalidasi terhadap TOTAL
// qty per produk dulu, baru diterapkan.
const qtyByProduct=new Map();
for(const it of items)qtyByProduct.set(it.productId,(qtyByProduct.get(it.productId)||0)+Number(it.qty));
for(const[productId,qty] of qtyByProduct){
const p=D.products.find(x=>x.id===productId);
if(!p){
if(prevShop&&prevShop.items)rollbackShopItems(prevShop.items,-1,opts.txId);
return{ok:false,message:'Produk tidak ditemukan'};
}
if(qty>p.stock){
if(prevShop&&prevShop.items)rollbackShopItems(prevShop.items,-1,opts.txId);
return{ok:false,message:'Stok '+p.name+' tidak cukup (sisa '+p.stock+')'};
}
const bundleIssue=bundleStockIssue(p,qty);if(bundleIssue){if(prevShop&&prevShop.items)rollbackShopItems(prevShop.items,-1,opts.txId);return{ok:false,message:bundleIssue};}
}
// Total per produk sudah divalidasi <= stok tersedia di atas, jadi aman
// diterapkan per baris (rollbackShopItems sign=-1 = consume), termasuk
// base+addon bundle-nya — SSOT yang sama dgn restore di atas.
rollbackShopItems(items,-1,opts.txId);
// B5: salin catatan komponen terpotong ke item input caller supaya rollback-on-failure (kasir/order) simetris.
if(rawItems.length===items.length)items.forEach((it,i)=>{if(rawItems[i]&&Array.isArray(it.linked))rawItems[i].linked=it.linked;});
const customer=opts.customer||{name:'',phone:'',address:''};
if(prevShop){
Object.assign(prevShop,{
date:opts.date,items,priceType:opts.priceType||prevShop.priceType||'normal',
customer,subtotal:opts.subtotal,diskon:opts.diskon||0,ongkir:opts.ongkir||0,
total:opts.total,profit:opts.profit,totalCogs:items.reduce((s,it)=>s+(Number(it.cogs)||0),0),accountId:opts.accountId,
delivered:opts.delivered!==undefined?opts.delivered:prevShop.delivered,
note:opts.note!==undefined?(opts.note||prevShop.note):prevShop.note
});
if(typeof ShopChannel!=='undefined')ShopChannel.apply(prevShop,opts.marketplace);
return{ok:true,shopId:prevShop.id,isNew:false};
}
const shopId=uid();
D.cobek.push({
id:shopId,date:opts.date,items,priceType:opts.priceType||'normal',customer,
subtotal:opts.subtotal,diskon:opts.diskon||0,ongkir:opts.ongkir||0,total:opts.total,profit:opts.profit,
accountId:opts.accountId,txLinkId:opts.txId,delivered:opts.delivered!==undefined?opts.delivered:true,
// R7 #100: HPP total disimpan sejak transaksi baru agar laporan dan edit memakai angka snapshot yang sama.
totalCogs:items.reduce((s,it)=>s+(Number(it.cogs)||0),0),
note:opts.note||''
});
if(typeof ShopChannel!=='undefined')ShopChannel.apply(D.cobek[D.cobek.length-1],opts.marketplace);
return{ok:true,shopId,isNew:true};
}
// S2732: pra-validasi stok Penjualan Shop dari modal Transaksi, dipanggil _saveTxInner()
// SEBELUM transaksi dipersist. Dulu recordShopSale() baru gagal SETELAH transaksi tersimpan
// (applyTxShopSaleFromTx hanya toast), sehingga pemasukan yatim tanpa cobekLinkId ikut tersimpan.
// Aturan stok identik recordShopSale(): qty total per produk <= stok (+ qty lama saat edit).
function txShopSalePrecheck(existingTx){
const chk=document.getElementById('txAddShopSale');
if(!chk||!chk.checked)return{ok:true};
const panel=document.getElementById('txShopSalePanel');
if(!panel||panel.style.display==='none')return{ok:true};
if(typeof isShopFeatureLoaded==='function'&&!isShopFeatureLoaded()){if(typeof ensureShopFeatureScripts==='function')ensureShopFeatureScripts().catch(function(e){console.error('[Shop] muat modul gagal:',e);});return {ok:false,message:'Modul Shop sedang dimuat — coba simpan lagi sebentar lagi.'};}
// S2779 (Pola A): daftar kosong dulu dianggap lolos -> applyTxShopSaleFromTx() baru menolak SESUDAH transaksi tersimpan
// (toast tertimpa, pemasukan tercatat tanpa penjualan Shop). Sekarang ditolak di awal, setara precheck Stok Shop.
if(!Array.isArray(curTxShopSaleCart)||!curTxShopSaleCart.length)return{ok:false,message:'Belum ada produk di daftar penjualan shop. Tambahkan produk dulu, atau matikan centang Penjualan Shop'};
const prev=(existingTx&&existingTx.cobekLinkId)?(D.cobek||[]).find(c=>c.id===existingTx.cobekLinkId):null;
const want=new Map();
for(const it of curTxShopSaleCart){const q=Number(it.qty);if(!it||!it.productId||!Number.isFinite(q)||q<=0)return{ok:false,message:'Jumlah tidak valid'};want.set(it.productId,(want.get(it.productId)||0)+q);}
for(const[pid,qty]of want){
const p=(D.products||[]).find(x=>x.id===pid);
if(!p)return{ok:false,message:'Produk tidak ditemukan'};
const back=prev&&Array.isArray(prev.items)?prev.items.filter(x=>x&&x.productId===pid).reduce((s,x)=>s+(Number(x.qty)||0),0):0;
const avail=(Number(p.stock)||0)+back;
if(qty>avail)return{ok:false,message:'Stok '+p.name+' tidak cukup (sisa '+avail+')'};
}
return{ok:true};
}
// S2780 (Pola B): centang "Penjualan Shop" dimatikan pada transaksi yang SUDAH tertaut penjualan = permintaan melepas.
function _txShopSaleLinked(existingTx){return existingTx&&existingTx.cobekLinkId?(D.cobek||[]).find(c=>c&&c.id===existingTx.cobekLinkId)||null:null;}
function txShopSaleUnlinkRequested(existingTx){
if(!_txShopSaleLinked(existingTx))return false;
const chk=document.getElementById('txAddShopSale');
const panel=document.getElementById('txShopSalePanel');
return !!(chk&&!chk.checked&&panel&&panel.style.display!=='none');
}
// S19 #99/#101: transaksi keuangan yang menjadi DP penjualan dengan piutang
// lunas tidak boleh mengubah nominal/akun/tanggal. Validasi dipanggil sebelum
// transaksi Finance dimutasi di _saveTxInner(); perubahan catatan tetap boleh.
function validateTxShopSalePaidEdit(existingTx,next){
const shop=_txShopSaleLinked(existingTx);
if(!shop)return null;
const pi=(D.piutang||[]).find(p=>p&&p.id===shop.piutangLinkId);
if(!pi||!pi.lunas)return null;
if(!pi.linkedPayoffTxId||(D.transactions||[]).every(t=>!t||t.id!==pi.linkedPayoffTxId))return 'Piutang Shop ditandai lunas tetapi transaksi pelunasannya tidak ditemukan. Rekonsiliasi dulu sebelum mengedit.';
const chk=document.getElementById('txAddShopSale');
const panel=document.getElementById('txShopSalePanel');
if(!chk||!chk.checked||!panel||panel.style.display==='none')return null; // unlink punya guard tersendiri
const totals=computeTxShopSaleTotals();
const raw=String(document.getElementById('txShopSaleDP')?.value||'').trim();
const dp=raw===''?totals.total:Math.max(0,Math.min(Number.parseFloat(raw)||0,totals.total));
const amount=Number(next&&next.amount);
const oldAmount=Number(existingTx.amount);
const sameOutstanding=totals.total-dp>0&&Math.round(totals.total-dp)===Math.round(Number(pi.nilai));
const sameDp=Math.round(dp)===Math.round(oldAmount)&&Math.round(amount)===Math.round(oldAmount);
const sameType=String(next&&next.type||existingTx.type||'')==='income'&&String(existingTx.type||'')==='income';
const samePayMethod=String(next&&next.payMethod||existingTx.payMethod||'tunai')==='tunai'&&String(existingTx.payMethod||'tunai')==='tunai';
const sameAccount=String(next&&next.accountId||'')===String(existingTx.accountId||'')&&String(shop.accountId||'')===String(existingTx.accountId||'');
const sameDate=String(next&&next.date||'')===String(existingTx.date||'')&&String(shop.date||'')===String(existingTx.date||'');
if(!sameOutstanding||!sameDp||!sameType||!samePayMethod||!sameAccount||!sameDate)return 'Piutang Shop sudah lunas. Jenis, nominal, total penjualan, akun, dan tanggal pembayaran tidak dapat diubah dari transaksi ini; ubah catatan saja.';
return null;
}
// Ditolak bila piutang penjualan sudah lunas (uang pelunasan sudah tercatat sebagai pemasukan terpisah).
function validateTxShopSaleUnlink(existingTx){
if(!txShopSaleUnlinkRequested(existingTx))return null;
const shop=_txShopSaleLinked(existingTx);
const pi=shop.piutangLinkId?(D.piutang||[]).find(p=>p&&p.id===shop.piutangLinkId):null;
if(pi&&pi.lunas)return'Piutang penjualan ini sudah lunas, jadi penjualan Shop tidak bisa dilepas dari sini. Batalkan pelunasannya di Piutang dulu, atau biarkan centang Penjualan Shop menyala';
return null;
}
// Pola sama dgn cascade delTx(): stok dikembalikan, piutang tertaut dihapus, catatan penjualan dihapus. Transaksi tetap.
function unlinkTxShopSaleFromTx(existingTx){
const shop=_txShopSaleLinked(existingTx);
if(shop){
if(shop.items)rollbackShopItems(shop.items,1,existingTx.id);
if(shop.piutangLinkId&&typeof BillDebtPiutangCanonicalWriter!=='undefined'&&BillDebtPiutangCanonicalWriter.removeById)BillDebtPiutangCanonicalWriter.removeById('piutang',shop.piutangLinkId);
D.cobek=D.cobek.filter(c=>c.id!==shop.id);
if(typeof Preorder!=='undefined'&&typeof Preorder.onSaleRemoved==='function')Preorder.onSaleRemoved(shop.id);
}
delete existingTx.cobekLinkId;
if(typeof Piutang!=='undefined'&&Piutang.renderList)Piutang.renderList();
if(typeof renderProductList==='function')renderProductList();
if(typeof renderShop==='function')renderShop();
if(typeof renderShopRecent==='function')renderShopRecent();
}
// S19 R15: snapshot/restore irisan data yang disentuh recordShopSale() + syncShopSalePayment().
// Dipakai agar kegagalan sinkron pembayaran tidak meninggalkan penjualan/stok/piutang setengah berubah.
function captureShopSaleSnapshot(){
// Snapshot mencakup seluruh side-effect yang dapat disentuh ProductRepository,
// ledger Shop, pembayaran, dan status preorder — bukan hanya empat koleksi lama.
const keys=['cobek','piutang','products','transactions','shopInventoryLedger','shopAuditTrail','shopReturns','shopStockAdjustments','preorders'];
const data={};keys.forEach(k=>{data[k]=Object.prototype.hasOwnProperty.call(D,k)?JSON.stringify(D[k]):null;if(data[k]===undefined)data[k]=null;});
return data;
}
function restoreShopSaleSnapshot(snap){
if(!snap)return false;
try{
const parsed={};Object.keys(snap).forEach(k=>{parsed[k]=snap[k]===null?null:JSON.parse(snap[k]);});
if(typeof ShopCanonicalWriter!=='undefined'&&ShopCanonicalWriter&&typeof ShopCanonicalWriter.replaceSnapshot==='function')ShopCanonicalWriter.replaceSnapshot(parsed.products||[]);else D.products=parsed.products||[];
if(typeof BillDebtPiutangCanonicalWriter==='undefined'||!BillDebtPiutangCanonicalWriter||typeof BillDebtPiutangCanonicalWriter.replace!=='function')throw new Error('BILL_DEBT_PIUTANG_WRITER_REQUIRED');
BillDebtPiutangCanonicalWriter.replace('piutang',parsed.piutang||[]);
if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.replaceSnapshot==='function')FinanceTxSOT.replaceSnapshot(parsed.transactions||[]);else D.transactions=parsed.transactions||[];
Object.keys(parsed).filter(k=>!['products','piutang','transactions'].includes(k)).forEach(k=>{if(parsed[k]===null)delete D[k];else D[k]=parsed[k];});
return true;
}catch(err){console.error('S19 R19: restore snapshot penjualan Shop gagal',err);return false;}
}
// Kuantitas tersisa setelah seluruh return POSTED; item linked komponen tetap
// dipertahankan utuh karena returnSale hanya mengembalikan produk yang dijual.
function shopSaleItemsRemaining(sale){
const returns=(D.shopReturns||[]).filter(r=>r&&r.saleId===sale.id&&r.status==='POSTED');
const returned={};returns.forEach(r=>(r.items||[]).forEach(it=>{const k=String(it.productId);returned[k]=(returned[k]||0)+(Number(it.qty)||0);}));
return (sale.items||[]).map(it=>{const key=String(it.productId),sold=Math.max(0,Number(it.qty)||0),take=Math.min(sold,returned[key]||0);returned[key]=Math.max(0,(returned[key]||0)-take);return Object.assign({},it,{qty:sold-take,bundleRestoreQty:sold});}).filter(it=>it.qty>0||(Array.isArray(it.linked)&&it.linked.length>0)||it.bundleRestoreQty>0);
}
function applyTxShopSaleFromTx(txId,date,accId,note,existingTx){
const chk=document.getElementById('txAddShopSale');
if(txShopSaleUnlinkRequested(existingTx)){unlinkTxShopSaleFromTx(existingTx);toast('Penjualan Shop dilepas, stok dikembalikan');return;}
if(!chk||!chk.checked)return;
const panel=document.getElementById('txShopSalePanel');
if(!panel||panel.style.display==='none')return;
if(!curTxShopSaleCart.length){toast('⚠️ Belum ada produk di daftar penjualan shop — tambahkan dulu');return;}
const{lines,subtotal,diskon,ongkir,total,profit}=computeTxShopSaleTotals();
const items=lines.map(l=>({productId:l.productId,name:l.name,qty:l.qty,harga:l.harga,lineTotal:l.lineTotal}));
const customer={
name:(document.getElementById('txShopSaleCustName')?.value||'').trim(),
phone:(document.getElementById('txShopSaleCustPhone')?.value||'').trim(),
address:(document.getElementById('txShopSaleCustAddr')?.value||'').trim()
};
// kw-shop-dp (reuse persis logic Order._saveInner()): "Uang Diterima/DP" boleh
// < Total kalau belum lunas walau barang sudah keluar stok (recordShopSale
// tetap mengurangi stok penuh, TIDAK terkait status bayar). Kosong = dianggap
// lunas penuh (perilaku lama, tidak berubah). Sisa (Total-DP) dicatat sbg
// Piutang (reuse modul Piutang yg sudah ada, D.piutang — bukan ledger/rumus
// baru), linked via piutangLinkId di D.cobek spy bisa disinkron ulang kalau
// transaksi ini diedit lagi nanti — field & alur SAMA PERSIS dgn kw-shop-dp
// milik Order._saveInner() (cobek-order.js), cuma sumber form-nya beda
// (#txShopSaleDP, bukan #oDP).
const dpRaw=document.getElementById('txShopSaleDP')?document.getElementById('txShopSaleDP').value.trim():'';
const sisa=Math.max(0,total-(dpRaw===''?total:Math.max(0,Math.min(parseFloat(dpRaw)||0,total))));
const existingPiutangId=(existingTx&&existingTx.cobekLinkId)?(()=>{const p=D.cobek.find(c=>c.id===existingTx.cobekLinkId);return p?p.piutangLinkId:null;})():null;
const _shopSnap=captureShopSaleSnapshot();
const result=recordShopSale({
items,subtotal,diskon,ongkir,total,profit,date,note,customer,
priceType:'normal',delivered:true,accountId:accId,txId,
existingShopId:(existingTx&&existingTx.cobekLinkId)?existingTx.cobekLinkId:null
});
if(!result.ok){toast('⚠️ '+result.message);return;}
// S2754: harga jual default produk hanya diperbarui bila pengguna mencentangnya di panel edit baris.
curTxShopSaleCart.forEach(it=>{if(!it.saveAsDefault||!(it.harga>0))return;const prod=D.products.find(x=>x.id===it.productId);if(!prod)return;if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(prod,'hargaJual',it.harga);else prod.hargaJual=it.harga;});
// S19 #101: satu-satunya jalur sinkron DP/piutang untuk Order dan edit
// transaksi Keuangan. Ini membatalkan/mengganti payoff secara konsisten saat
// piutang masih terbuka, dan mempertahankan payoff jika sudah lunas & identik.
const itemSummary=items.map(it=>it.name+' x'+it.qty).join(', ');
let payment;
try{
  payment=syncShopSalePayment({shopId:result.shopId,txId,existingTxId:txId,existingPiutangId,dpRaw,total,accountId:accId,customerName:customer.name,date,itemSummary});
}catch(err){payment={ok:false,reason:err&&err.message||'PAYMENT_SYNC_FAILED'};}
if(!payment||!payment.ok){
  // S19 R15: batalkan penjualan yang sudah terlanjur diubah, lalu lempar agar _saveTxInner() membatalkan seluruh simpan.
  restoreShopSaleSnapshot(_shopSnap);
  throw new Error('SHOP_PAYMENT_SYNC_FAILED:'+(payment&&payment.message||payment&&payment.reason||'respons tidak valid'));
}
if(typeof Piutang!=='undefined'&&Piutang.renderList)Piutang.renderList();
renderProductList();renderShop();renderShopRecent();
toast(`Penjualan tercatat: ${itemSummary}`+(sisa>0?' (DP '+fmt(payment.dp)+', sisa piutang '+fmt(sisa)+')':''));
}

function openProductModal(idx){return Etalase.openModal(idx);}
function onPProdusenChange(){return Etalase.onProdusenChange();}
function saveProduct(){return Etalase.save();}
function delProduct(i){return Etalase.delete(i);}

// ImportKatalog (kw200-import-katalog-harga): import massal produk+harga dari teks yang ditempel
// (mis. daftar harga reseller dari WA/supplier). Baris tanpa harga di akhir dianggap header
// kategori (berlaku utk baris2 sesudahnya sampai ketemu header baru). Baris dgn harga di akhir
// (format "Rp30.000", "30.000", atau "60rb") jadi 1 produk. Produk yg namanya sudah ada (cocok
// case-insensitive) di-UPDATE harganya, bukan bikin duplikat. Tidak membuat transaksi pengeluaran
// apapun (beda dari Etalase.save) — stok produk baru = 0, isi manual lewat Kasir Isi Stok kalau perlu.
