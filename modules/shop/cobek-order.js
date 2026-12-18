// cobek-order.js — Domain Shop bagian order & pelanggan: Produsen (supplier), SiapPulang
// Dipindah ke modules/shop/cobek-order.js (Sesi 10 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// (status siap diambil/dikirim), Order (order pelanggan), Laporan (omzet), Pelanggan
// (data & riwayat pelanggan). Bagian ke-3 dari 5 hasil pemecahan cobek.js — lihat catatan
// urutan load di cobek-etalase.js.

// syncPiutangFinanceViews() — Sesi 225-226 (dedup side-effect payment): satu
// helper bersama utk fan-out render/refresh finance yang SAMA PERSIS dipicu
// tiap status piutang berubah (lunas/refund) — sebelumnya dituliskan ulang
// di 2 tempat terpisah dgn urutan+guard typeof yang identik: Laporan.delete()
// (di file ini) & BusinessFlowPresenter.markPaymentReceived()
// (business-flow-presenter.js, S209-210/S213-214). TIDAK ADA guard/fungsi
// yang dihapus atau ditambah, 0 logic baru — murni dipindah ke 1 tempat
// supaya tidak dobel-tulis 2x di 2 file.
function syncPiutangFinanceViews(){
if(typeof renderKeuangan==='function')renderKeuangan();
if(typeof PiutangUtangInsight!=='undefined'&&PiutangUtangInsight.render)PiutangUtangInsight.render();
if(typeof renderDashboard==='function')renderDashboard();
if(typeof renderKekayaanBersih==='function')renderKekayaanBersih();
if(typeof hitungZakatMaal==='function')hitungZakatMaal();
if(typeof Piutang!=='undefined'&&Piutang.renderList)Piutang.renderList();
}

const Produsen={
editId:null,
hargaEditId:null,
openModal(id){
this.editId=id||null;
const isEdit=!!this.editId;
const pr=isEdit?D.produsen.find(x=>x.id===this.editId):null;
document.getElementById('produsenModalTitle').textContent=isEdit?'Edit Produsen':'Tambah Produsen';
document.getElementById('prName').value=pr?pr.name:'';
document.getElementById('prContact').value=pr?(pr.contact||''):'';
document.getElementById('prNote').value=pr?(pr.note||''):'';
openModal('produsenModal');
},
save(){return withSaveGuard('produsen','produsenModal',Produsen._saveInner.bind(Produsen));},
_saveInner(){
const name=document.getElementById('prName').value.trim();
const contact=document.getElementById('prContact').value.trim();
const note=document.getElementById('prNote').value.trim();
if(!name){toast('⚠️ Nama produsen wajib diisi');return;}
// Modul 7 — mutasi Produsen (create & update) dialihkan ke SupplierStore
// Supplier Mutation Gate (guard typeof + fallback mentah lama, pola sama
// persis Modul 3-6 ProductRepository).
if(this.editId){
const pr=D.produsen.find(x=>x.id===this.editId);
if(pr){
if(typeof SupplierStore!=='undefined'){const r=SupplierStore.mutateUpdate(pr,{name,contact,note});if(!r.ok){toast('⚠️ '+r.reason);return;}}
else Object.assign(pr,{name,contact,note});
}
} else {
if(typeof SupplierStore!=='undefined'){
const r=SupplierStore.mutateCreate({name,contact,note});
if(!r.ok){toast('⚠️ '+r.reason);return;}
D.produsen.push(r.supplier);
} else {
D.produsen.push({id:'prd_'+Date.now(),name,contact,note});
}
}
this.editId=null;
save();closeModal('produsenModal');this.renderList();toast('✅ Produsen disimpan');
},
async delete(id){
if(!await askConfirm('Hapus produsen ini? Harga yang sudah tercatat di produk tidak akan terhapus otomatis.'))return;
// Modul 7 — hapus Produsen dialihkan ke SupplierStore.mutateDelete()
// (guard typeof + fallback mentah lama). Modul 15 (sesi ini): sisi-efek
// pembersihan p.produsenId='' di SEMUA produk terkait dialihkan ke
// ProductRepository.mutateSetField() (gate diperluas menerima string
// kosong khusus kategoriId/produsenId — lihat komentar mutateSetField() di
// product-repository.js). Sebelumnya SENGAJA TETAP mentah karena gate lama
// menolak string kosong; guard typeof + fallback raw PERSIS pola Modul
// 3-14, business logic 0 berubah (nilai akhir identik).
if(typeof SupplierStore!=='undefined'){
const r=SupplierStore.mutateDelete(D.produsen,id);
if(r.ok)D.produsen=r.suppliers;
} else {
D.produsen=D.produsen.filter(x=>x.id!==id);
}
D.products.forEach(p=>{if(p.produsenId===id){if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetField(p,'produsenId','');else p.produsenId='';}});
save();this.renderList();toast('🗑 Produsen dihapus');
},
renderList(){
const el=document.getElementById('produsenList');
if(!el)return;
if(!D.produsen.length){el.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></div><div class="empty-text">Belum ada produsen</div></div>';return;}
el.innerHTML=D.produsen.map(pr=>{
const products=D.products.filter(p=>p.hargaByProdusen&&p.hargaByProdusen[pr.id]!==undefined);
const _q=(document.getElementById('produsenSearch')?.value||'').trim().toLowerCase();if(_q&&![pr.name,pr.contact,pr.note,...products.map(p=>p.name)].filter(Boolean).join(' ').toLowerCase().includes(_q))return ''; 
// AUDIT-UIUX-VISUAL-2026-08 TEMUAN 2: dulu SEMUA harga produk digabung 1
// string panjang (join(', ')) lalu dirender sbg .tx-meta (teks 1
// paragraf) — utk produsen dgn 9+ item hasilnya blok teks 6-7 baris tanpa
// anchor visual. Fix: tampilkan maks 3 item sbg span terpisah (pemisah
// visual " · ", bukan koma polos di tengah kalimat), sisanya diringkas
// "+N produk lain" — tap kartu produsen (✏️) sudah membuka
// produsenModal->openHargaModal() yg PERSIS menampilkan daftar lengkap
// terstruktur (.fg per baris, pola sudah ada di openHargaModal() di file
// ini), jadi 0 fungsi baru dibutuhkan utk akses detail penuh.
const HARGA_PREVIEW_MAX=3;
const hargaItems=products.map(p=>`<span class="cobek-produsen-harga-item">${escapeHtml(p.name)}: ${fmt(p.hargaByProdusen[pr.id])}</span>`);
const hargaSisa=hargaItems.length-HARGA_PREVIEW_MAX;
const hargaInfo=hargaItems.length?hargaItems.slice(0,HARGA_PREVIEW_MAX).join('<span class="u-t2"> · </span>')+(hargaSisa>0?`<span class="u-t2 cobek-produsen-harga-more"> · +${hargaSisa} produk lain</span>`:''):'Belum ada harga produk';
// kw192-ongkir-produsen-pref: tampilkan rute Etape1 tersimpan (kalau ada) sbg info tambahan
const ruteInfo=pr.jarakKm>0?`Jarak ${pr.jarakKm} km${pr.biayaPerKm>0?' × '+fmt(pr.biayaPerKm)+'/km':''} · `:'';
// S3414: ikon baris supplier jadi svg #i-box dan awalan emoji 📍/📞 dibuang (emoji berwarna tidak ikut tema; teks "Jarak"/nomor sudah jelas).
// S3411: tombol ✏️ diganti teks "Ubah" (sama dengan kartu produk); aria-label lama "Edit/Buka" salah karena tombol hanya membuka form ubah.
return`<div class="tx-item">
        <div class="tx-icon" style="background:var(--accent2-soft)"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></div>
        <div class="tx-info"><div class="tx-name">${escapeHtml(pr.name)}</div><div class="tx-meta">${pr.contact?escapeHtml(pr.contact)+' · ':''}${ruteInfo}${hargaInfo}</div></div>
        <button class="shop-edit-btn" style="margin-right:6px" data-action="openProdusenModal" data-args="${escapeHtml(JSON.stringify([pr.id]))}" aria-label="Ubah supplier ${escapeHtml(pr.name)}">Ubah</button>
        <button class="tx-del" data-action="openProdusenActionsMenu" data-args="${escapeHtml(JSON.stringify([pr.id]))}" aria-label="Aksi lainnya">⋮</button>
      </div>`;
}).join('');
},
// openProdusenActionsMenu(id) — menu overflow "⋮" utk aksi sekunder kartu produsen
// (audit tab lain, lanjutan S304: pola SAMA PERSIS openBillActionsMenu() di
// tagihan-kalender.js — Edit tetap tampil langsung di kartu krn paling sering
// dipakai, 💰 Atur Harga & 🗑 Hapus dipindah ke sini). Modal qsProdusenActions
// baru (HTML), reuse penuh class .bill-action-row/.qs-modal-overlay yg sudah ada.
openProdusenActionsMenu(id){
const pr=D.produsen.find(x=>x.id===id);
if(!pr)return;
document.getElementById('produsenActionsTitle').textContent=`🏭 ${pr.name}`;
document.getElementById('produsenActionsList').innerHTML=`
    <div class="bill-action-row" data-action="produsenActionHarga" data-args="${escapeHtml(JSON.stringify([id]))}"><span class="bar-icon u-cacc3">💰</span> Atur Harga</div>
    <div class="bill-action-row danger" data-action="produsenActionDelete" data-args="${escapeHtml(JSON.stringify([id]))}"><span class="bar-icon">🗑</span> Hapus</div>`;
openQS('qsProdusenActions');
},
openHargaModal(produsenId){
this.hargaEditId=produsenId;
const pr=D.produsen.find(x=>x.id===produsenId);
if(!pr)return;
document.getElementById('produsenHargaTitle').textContent='Atur Harga — '+pr.name;
const el=document.getElementById('produsenHargaList');
if(!D.products.length){
el.innerHTML='<div class="empty"><div class="empty-text">Belum ada produk di Etalase</div></div>';
} else {
el.innerHTML=D.products.map(p=>{
const harga=(p.hargaByProdusen&&p.hargaByProdusen[produsenId]!==undefined)?p.hargaByProdusen[produsenId]:'';
// Tahap 7 (Generic Shop Engine, Pricing & Inventory Integration): label
// "harga jual" di editor harga per-produsen ini murni display, dialihkan
// lewat PricingService.getRetail() kalau dimuat — hargaByProdusen sendiri
// TIDAK disentuh (tetap manual, itu input harga beli dari produsen ybs).
const hargaJualDisp=(typeof PricingService!=='undefined')?PricingService.getRetail(p):p.hargaJual;
return`<div class="fg"><label class="fl">${escapeHtml(p.name)} <span class="u-t2">(harga jual ${fmt(hargaJualDisp)})</span></label><input type="number" class="fi" data-prod-id="${escapeHtml(p.id)}" placeholder="Harga beli dari ${escapeHtml(pr.name)}" value="${harga}"></div>`;
}).join('');
}
openModal('produsenHargaModal');
},
saveHarga(){
if(!this.hargaEditId)return;
const inputs=document.querySelectorAll('#produsenHargaList input[data-prod-id]');
// Sesi C-lanjutan (5 titik sisa Shop/Cobek, ROADMAP-KONSOLIDASI-DATABASE-
// SERVIS-v2.md §7 Sesi C): titik #1 "harga produsen batch" — 1 emit
// SETELAH loop menutupi seluruh baris yang disentuh sekali jalan (pola
// sama _saveBillInner()/_saveInner() sesi-sesi Sesi C sebelumnya: 1 aksi
// user = 1 emit, bukan per-baris).
const _changedProdukIdsSesiC=[];
inputs.forEach(inp=>{
const p=D.products.find(x=>x.id===inp.getAttribute('data-prod-id'));
if(!p)return;
const val=parseFloat(inp.value);
// Modul 6 — mutasi nested hargaByProdusen dialihkan ke ProductRepository
// (guard typeof + fallback mentah lama, pola sama persis Modul 3/4/5).
if(val>0){
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetHargaProdusen(p,this.hargaEditId,val);
else{if(!p.hargaByProdusen)p.hargaByProdusen={};p.hargaByProdusen[this.hargaEditId]=val;}
} else {
if(typeof ProductRepository!=='undefined')ProductRepository.mutateDeleteHargaProdusen(p,this.hargaEditId);
else{if(!p.hargaByProdusen)p.hargaByProdusen={};delete p.hargaByProdusen[this.hargaEditId];}
}
_changedProdukIdsSesiC.push(p.id);
});
save();closeModal('produsenHargaModal');this.renderList();renderProductList();toast('✅ Harga produsen disimpan');
if(_changedProdukIdsSesiC.length&&typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"harga-produsen",action:"batch",produsenId:this.hargaEditId,productIds:_changedProdukIdsSesiC,count:_changedProdukIdsSesiC.length});
}
};

const SiapPulang={
toggleDeliveredField(){
const cb=document.getElementById('oDelivered');
const lbl=document.getElementById('oDeliveredLbl');
if(!cb||!lbl)return;
lbl.textContent=cb.checked?'✅ Sudah diserahkan ke pelanggan':'Belum diserahkan (akan dibawa pulang)';
},
markDelivered(id){
const t=D.cobek.find(x=>x.id===id);
if(!t)return;
t.delivered=true;
save();this.render();renderShop();renderShopRecent();
if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true});
if(typeof BusinessFlowPresenter!=='undefined'){BusinessFlowPresenter.renderTab();BusinessFlowPresenter.markRealized(id);}
if(typeof ShopInsight!=='undefined')ShopInsight.render();
toast('✅ Ditandai sudah diserahkan');
},
render(){
const wrap=document.getElementById('siapPulangCard');
if(!wrap)return;
const pending=D.cobek.filter(c=>c.items && c.delivered===false);
if(!pending.length){wrap.style.display='none';wrap.innerHTML='';return;}
wrap.classList.remove('u-dnone');wrap.style.display='block';
const totalItems={};
pending.forEach(c=>c.items.forEach(i=>{totalItems[i.name]=(totalItems[i.name]||0)+i.qty;}));
const checklistHTML=Object.entries(totalItems).map(([name,qty])=>`<div class="siap-pulang-item"><span class="u-fs18"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></span><div class="u-flex1 u-fs13 u-fw600">${escapeHtml(name)}</div><span class="acc-chip">${qty}x</span></div>`).join('');
const ordersHTML=pending.map(c=>`
      <div class="siap-pulang-item u-pointer" data-action="Order.openEditModal" data-args="${escapeHtml(JSON.stringify([c.id]))}">
        <div class="u-flex1">
          <div class="u-fs13 u-fw600">${c.customer&&c.customer.name?escapeHtml(c.customer.name):'Pelanggan'} · ${escapeHtml(c.items.map(i=>i.name+' x'+i.qty).join(', '))}</div>
          <div class="u-fs12t2">${c.date}${c.customer&&c.customer.phone?' · '+escapeHtml(c.customer.phone):''}</div>
        </div>
        <button class="btn btn-sm btn-primary" data-stop="1" data-action="markShopDelivered" data-args="${escapeHtml(JSON.stringify([c.id]))}" aria-label="Hapus">✅ Sudah</button>
      </div>`).join('');
wrap.innerHTML=`
      <div class="card-title"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg> Siap Pulang — Barang Dibawa <span class="card-collapse-toggle" id="siapPulangCard-chev" data-action="toggleCardCollapse" data-args='["siapPulangCard","$event"]' aria-label="Buka/tutup bagian">▾</span></div>
      <div class="card-collapse-body" id="siapPulangCard-cbody">
      <div class="u-fs12 u-t2 u-mb8">Pre-order pelanggan yang belum diserahkan. Pastikan dibawa pas pulang ke Pekalongan ya!</div>
      ${checklistHTML}
      <div class="div"></div>
      ${ordersHTML}
      </div>
    `;
applyOneCardCollapsePref('siapPulangCard');
}
};

// S2726: pelunasan piutang Shop HARUS mencatat pemasukan kas (sebelumnya hanya flag lunas=true -> saldo akun tidak bertambah).
// recordShopReceivablePayoff: buat 1 transaksi income sebesar sisa piutang ke akun order, idempoten via piutang.linkedPayoffTxId
// (pola sama Piutang.save()). TIDAK memakai cobekLinkId supaya menghapus transaksi pelunasan tidak ikut menghapus penjualan.
function _shopReceivableOwner(piutang){return piutang&&piutang.id?(D.cobek||[]).find(c=>c&&c.piutangLinkId===piutang.id)||null:null;}
function recordShopReceivablePayoff(piutang,opts){
const o=opts||{};
if(!piutang||!piutang.id)return {ok:false,reason:'PIUTANG_MISSING'};
const shop=_shopReceivableOwner(piutang);
if(!shop)return {ok:true,skipped:true,reason:'NOT_SHOP_RECEIVABLE'};
if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT)throw new Error('FINANCE_TX_SOT_REQUIRED');
if(piutang.linkedPayoffTxId){
  const ex=FinanceTxSOT.findById?FinanceTxSOT.findById(piutang.linkedPayoffTxId):(D.transactions||[]).find(t=>t&&t.id===piutang.linkedPayoffTxId);
  if(ex)return {ok:true,skipped:true,txId:piutang.linkedPayoffTxId,reason:'ALREADY_RECORDED'};
}
const amount=Number(o.amount!=null?o.amount:piutang.nilai);
if(!Number.isFinite(amount)||amount<=0)return {ok:true,skipped:true,reason:'NO_AMOUNT'};
const dpTx=shop.txLinkId?(D.transactions||[]).find(t=>t&&t.id===shop.txLinkId):null;
const accOk=id=>id&&(D.accounts||[]).some(a=>a&&a.id===id);
const accountId=[shop.accountId,dpTx&&dpTx.accountId].find(accOk);
if(!accountId)return {ok:false,reason:'ACCOUNT_MISSING'};
const txId=uid();
const who=(shop.customer&&shop.customer.name)||piutang.name||'Pembeli Shop';
FinanceTxSOT.create({id:txId,type:'income',amount,category:'Bisnis',subcategory:'Cobek',accountId,payMethod:'tunai',note:'Pelunasan piutang - '+who,date:o.date||(typeof todayStr==='function'?todayStr():new Date().toISOString().slice(0,10)),cobekPayoffId:shop.id});
return {ok:true,txId,amount,accountId};
}
// reverseShopReceivablePayoff: batalkan pemasukan pelunasan (piutang dibuka lagi / order diedit / order dihapus) supaya kas tidak dobel.
function reverseShopReceivablePayoff(piutang){
if(!piutang||!piutang.linkedPayoffTxId)return false;
if(!_shopReceivableOwner(piutang))return false;
const id=piutang.linkedPayoffTxId;
if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT||!FinanceTxSOT.removeById)throw new Error('FINANCE_TX_SOT_REQUIRED');
if((D.transactions||[]).some(t=>t&&t.id===id))FinanceTxSOT.removeById(id);
if(typeof ShopPayout!=='undefined')ShopPayout.undo(_shopReceivableOwner(piutang));
piutang.linkedPayoffTxId=null;
return true;
}
// markShopReceivablePaid: orkestrasi atomik pelunasan piutang Shop (catat pemasukan + flag lunas + simpan; batal total bila gagal).
function markShopReceivablePaid(piutang){
if(!piutang)return {ok:false,reason:'PIUTANG_MISSING'};
if(piutang.lunas)return {ok:false,reason:'ALREADY_PAID',message:'Piutang sudah lunas'};
let payoff;
try{payoff=recordShopReceivablePayoff(piutang);}catch(err){return {ok:false,reason:'PAYOFF_FAILED',message:err&&err.message};}
if(!payoff.ok)return Object.assign({message:payoff.reason==='ACCOUNT_MISSING'?'Akun penerimaan order tidak ditemukan':payoff.reason},payoff);
piutang.lunas=true;
if(payoff.txId)piutang.linkedPayoffTxId=payoff.txId;
if(typeof save==='function'&&save()===false){
  piutang.lunas=false;
  if(payoff.txId){piutang.linkedPayoffTxId=null;try{FinanceTxSOT.removeById(payoff.txId);}catch(e){void e;}}
  return {ok:false,reason:'SAVE_FAILED',message:'State sudah berubah, muat ulang lalu coba lagi'};
}
return payoff;
}
// Shared DP/piutang reconciliation for Kasir and Order. The helper keeps the
// existing data contract (D.cobek.piutangLinkId, D.piutang.nilai/lunas and
// FinanceTxSOT) while removing duplicated payment orchestration. It does not
// calculate profit or mutate source order totals.
function syncShopSalePayment(options){
const o=options||{};
const total=Number(o.total);
if(!Number.isFinite(total)||total<0||!o.shopId||!o.txId) return {ok:false,reason:'PAYMENT_INPUT_INVALID'};
const raw=String(o.dpRaw==null?'':o.dpRaw).trim();
const dp=raw===''?total:Math.max(0,Math.min(Number.parseFloat(raw)||0,total));
const sisa=Math.max(0,total-dp);
const txNote=(o.customerName?o.customerName+' - ':'')+(o.itemSummary||'Penjualan Shop');
const shopRecord=(D.cobek||[]).find(c=>c&&c.id===o.shopId);
const existingPiutangId=o.existingPiutangId||null;
const existingPiutang=existingPiutangId?(D.piutang||[]).find(p=>p&&p.id===existingPiutangId):null;
const existingTxId=o.existingTxId||null;
// S19 #99/#101: piutang yang sudah lunas mengunci dimensi pembayaran.
// Edit catatan boleh, tetapi total/DP/akun/tanggal tidak boleh mengubah kas
// atau membuka kembali piutang yang sudah ditutup.
if(existingPiutang&&existingPiutang.lunas){
  const payoffTx=existingPiutang.linkedPayoffTxId?(D.transactions||[]).find(t=>t&&t.id===existingPiutang.linkedPayoffTxId):null;
  if(!payoffTx)return {ok:false,reason:'PAID_RECEIVABLE_LEDGER_MISSING',message:'Piutang ditandai lunas tetapi transaksi pelunasannya tidak ditemukan. Rekonsiliasi dulu sebelum mengedit.'};
  const dpTx=existingTxId?(D.transactions||[]).find(t=>t&&t.id===existingTxId):null;
  if(existingTxId&&!dpTx)return {ok:false,reason:'PAID_DP_LEDGER_MISSING',message:'Transaksi DP Shop tidak ditemukan. Rekonsiliasi dulu sebelum mengedit.'};
  const sameOutstanding=sisa>0&&Math.round(Number(existingPiutang.nilai))===Math.round(sisa);
  const sameDp=!dpTx||Math.round(Number(dpTx.amount))===Math.round(dp);
  const sameAccount=!dpTx||String(dpTx.accountId||'')===String(o.accountId||'');
  const sameDate=!dpTx||String(dpTx.date||'')===String(o.date||'');
  const sameShopAccount=!shopRecord||String(shopRecord.accountId||'')===String(o.accountId||'');
  const sameShopDate=!shopRecord||String(shopRecord.date||'')===String(o.date||'');
  if(!sameOutstanding||!sameDp||!sameAccount||!sameDate||!sameShopAccount||!sameShopDate)
    return {ok:false,reason:'PAID_RECEIVABLE_AMOUNT_LOCKED',message:'Piutang Shop sudah lunas. Total, DP, akun, dan tanggal pembayaran tidak dapat diubah; ubah catatan saja.'};
  if(shopRecord&&shopRecord.dpAmount==null)shopRecord.dpAmount=dp;
  return {ok:true,dp,sisa,txNote,piutangId:existingPiutang.id,preservedPaid:true};
}
// Jangan membuat piutang pengganti otomatis jika Order membawa tautan lama
// tetapi record piutangnya hilang; kondisi ini ambigu dan perlu rekonsiliasi.
if(sisa>0&&existingPiutangId&&!existingPiutang)return {ok:false,reason:'LINKED_RECEIVABLE_MISSING'};
if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT)throw new Error('FINANCE_TX_SOT_REQUIRED');
if(existingTxId){
  const tx=FinanceTxSOT.findById?FinanceTxSOT.findById(existingTxId):(D.transactions||[]).find(t=>t&&t.id===existingTxId);
  if(tx){if(!FinanceTxSOT.updateById)throw new Error('FINANCE_TX_SOT_REQUIRED');FinanceTxSOT.updateById(existingTxId,{amount:dp,accountId:o.accountId,note:txNote,date:o.date,cobekLinkId:o.shopId});}
  else FinanceTxSOT.create({id:o.txId,type:'income',amount:dp,category:'Bisnis',subcategory:'Cobek',accountId:o.accountId,payMethod:'tunai',note:txNote,date:o.date,cobekLinkId:o.shopId});
}else{
  FinanceTxSOT.create({id:o.txId,type:'income',amount:dp,category:'Bisnis',subcategory:'Cobek',accountId:o.accountId,payMethod:'tunai',note:txNote,date:o.date,cobekLinkId:o.shopId});
}
if(sisa>0){
  const piutangName=o.customerName||'Pembeli Shop';
  const piutangCatatan='Sisa pembayaran shop: '+(o.itemSummary||'Penjualan Shop');
  if(existingPiutang){
    if(typeof BillDebtPiutangCanonicalWriter==='undefined'||!BillDebtPiutangCanonicalWriter.updateById)throw new Error('BILL_DEBT_PIUTANG_WRITER_REQUIRED');
    reverseShopReceivablePayoff(existingPiutang);// S2726: piutang dibuka lagi (lunas:false) -> pemasukan pelunasan lama dibatalkan
    BillDebtPiutangCanonicalWriter.updateById('piutang',existingPiutang.id,p=>Object.assign(p,{name:piutangName,nilai:sisa,tanggal:o.date,catatan:piutangCatatan,lunas:false,linkedPayoffTxId:null}));
    if(shopRecord)shopRecord.piutangLinkId=existingPiutang.id;
  }else{
    const pid=uid();
    if(typeof BillDebtPiutangCanonicalWriter==='undefined'||!BillDebtPiutangCanonicalWriter.add)throw new Error('BILL_DEBT_PIUTANG_WRITER_REQUIRED');
    BillDebtPiutangCanonicalWriter.add('piutang',{id:pid,name:piutangName,nilai:sisa,tanggal:o.date,jatuhTempo:'',catatan:piutangCatatan,lunas:false});
    if(shopRecord)shopRecord.piutangLinkId=pid;
  }
}else if(existingPiutangId){
  if(typeof BillDebtPiutangCanonicalWriter==='undefined'||!BillDebtPiutangCanonicalWriter.removeById)throw new Error('BILL_DEBT_PIUTANG_WRITER_REQUIRED');
  reverseShopReceivablePayoff(existingPiutang);// S2726
  BillDebtPiutangCanonicalWriter.removeById('piutang',existingPiutangId);
  if(shopRecord)shopRecord.piutangLinkId=null;
}
if(shopRecord)shopRecord.dpAmount=dp;
return {ok:true,dp,sisa,txNote,piutangId:shopRecord&&shopRecord.piutangLinkId||null};
}

const Order={
items:[],
editId:null,
preorderId:null,
_preorderSubmitted:false,
populateProductSelect(){
const sel=document.getElementById('oProductSelect');
if(!sel)return;
sel.innerHTML=D.products.map(p=>{const stock=Number(p&&p.stock);const habis=!Number.isFinite(stock)||stock<=0;const preorder=!!(p&&p.preorder&&p.preorder.aktif);return `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (stok ${escapeHtml(p.stock)})${habis?' (habis)':''}${preorder?' (preorder)':''}</option>`;}).join('')||'<option value="">Belum ada produk di etalase</option>';
},
openModal(){
if(!D.products.length){toast('⚠️ Tambah produk di Etalase dulu');return;}
Order.editId=null;
Order.preorderId=null;
Order._preorderSubmitted=false;
Order.items=[];
if(typeof ShopChannel!=='undefined'){ShopChannel.mount('o',()=>Order.renderItems());ShopChannel.fill('o',null);}
document.getElementById('oDate').value=typeof todayStr==='function'?todayStr():'';
['oCustName','oCustPhone','oCustAddr','oNote'].forEach(id=>document.getElementById(id).value='');
document.getElementById('oDiskon').value='';
document.getElementById('oOngkir').value='';
if(document.getElementById('oDP'))document.getElementById('oDP').value='';
document.getElementById('oPriceType').value='jual';
const oCustHintEl=document.getElementById('oCustHint'); if(oCustHintEl){oCustHintEl.style.display='none';oCustHintEl.innerHTML='';}
const oDeliveredEl=document.getElementById('oDelivered'); if(oDeliveredEl){oDeliveredEl.checked=true;toggleOrderDeliveredField();}
const oAccEl=document.getElementById('oAcc');
if(oAccEl) oAccEl.innerHTML=D.accounts.map(a=>`<option value="${escapeHtml(a.id)}">${a.emoji} ${escapeHtml(a.name)}</option>`).join('');
Order.populateProductSelect();
Order.renderItems();
const titleEl=document.getElementById('orderModalTitle');if(titleEl)titleEl.textContent='Transaksi Baru';
const delBtn=document.getElementById('orderDelBtn');if(delBtn)delBtn.style.display='none';
// S237: transaksi baru belum punya cobekId -> tampilkan chain kosong (tidak ada status
// aktif yang di-highlight), reuse BusinessFlowPresenter.renderLifecycle() apa adanya.
if(typeof BusinessFlowPresenter!=='undefined'){BusinessFlowPresenter.renderLifecycle(null);BusinessFlowPresenter.renderProfitSummary(null);}
openModal('orderModal');
},
// kw-shop-edit: buka modal orderModal dalam mode edit (isi ulang form dari data D.cobek yang
// sudah ada, lalu saat Simpan _saveInner memanggil recordShopSale() dengan existingShopId ->
// engine yang sama persis dipakai applyTxShopSaleFromTx() utk update in-place, TIDAK ada
// formula/kalkulasi baru). Transaksi Shop lama tanpa field items[] (format "data lama") belum
// bisa diedit di sini -- hapus & catat ulang.
openEditModal(id){
Order._preorderSubmitted=false;
if(!D.products.length){toast('⚠️ Tambah produk di Etalase dulu');return;}
Order.preorderId=null;
const t=D.cobek.find(x=>x.id===id);
if(t&&typeof ShopReturn!=='undefined'&&ShopReturn.hasReturns(t)){toast('⚠️ Transaksi sudah punya retur, tidak bisa diedit. Batalkan transaksi bila perlu');return;}
if(!t){toast('⚠️ Transaksi tidak ditemukan');return;}
if(!t.items||!t.items.length){toast('⚠️ Transaksi lama (format lama) belum bisa diedit di sini — hapus & catat ulang kalau perlu koreksi.');return;}
const _missingHistoricalProducts=t.items.filter(it=>!D.products.some(p=>p.id===it.productId));
if(_missingHistoricalProducts.length){const _snapshotNames=[...new Set(_missingHistoricalProducts.map(it=>it.name||it.productName||'Produk terhapus'))].join(', ');toast('⚠️ Riwayat tetap tersimpan: '+_snapshotNames+'. Pulihkan/tambahkan produk terkait sebelum mengedit transaksi ini.');return;}
Order.editId=id;
if(typeof ShopChannel!=='undefined'){ShopChannel.mount('o',()=>Order.renderItems());ShopChannel.fill('o',t);}
Order.items=t.items.map(it=>({productId:it.productId,qty:it.qty,hargaOverride:(it.harga!=null?it.harga:null),unitCost:it.unitCost!=null?it.unitCost:(Number(it.qty)>0&&Number.isFinite(Number(it.cogs))?Number(it.cogs)/Number(it.qty):undefined)}));
document.getElementById('oDate').value=t.date||(typeof todayStr==='function'?todayStr():'');
document.getElementById('oCustName').value=(t.customer&&t.customer.name)||'';
document.getElementById('oCustPhone').value=(t.customer&&t.customer.phone)||'';
document.getElementById('oCustAddr').value=(t.customer&&t.customer.address)||'';
document.getElementById('oNote').value=t.note||'';
document.getElementById('oDiskon').value=t.diskon||'';
document.getElementById('oOngkir').value=t.ongkir||'';
if(document.getElementById('oDP')){
// kw-shop-dp: kalau ada Piutang terhubung, DP yg sudah masuk = Total tercatat - sisa Piutang.
// Tidak ada Piutang terhubung = dianggap lunas penuh dulu, field dikosongkan (biar default = Total).
const linkedPiutang=t.piutangLinkId?D.piutang.find(p=>p.id===t.piutangLinkId):null;
document.getElementById('oDP').value=t.dpAmount!=null?Math.max(0,Number(t.dpAmount)||0):(linkedPiutang?Math.max(0,(t.total||0)-linkedPiutang.nilai):'');
}
document.getElementById('oPriceType').value=t.priceType==='reseller'?'reseller':'jual';
const oCustHintEl=document.getElementById('oCustHint'); if(oCustHintEl){oCustHintEl.style.display='none';oCustHintEl.innerHTML='';}
const oDeliveredEl=document.getElementById('oDelivered'); if(oDeliveredEl){oDeliveredEl.checked=t.delivered!==false;toggleOrderDeliveredField();}
const oAccEl=document.getElementById('oAcc');
if(oAccEl){oAccEl.innerHTML=D.accounts.map(a=>`<option value="${escapeHtml(a.id)}">${a.emoji} ${escapeHtml(a.name)}</option>`).join('');if(t.accountId)oAccEl.value=t.accountId;}
Order.populateProductSelect();
Order.renderItems();
const titleEl=document.getElementById('orderModalTitle');if(titleEl)titleEl.textContent='Edit Transaksi';
const delBtn=document.getElementById('orderDelBtn');if(delBtn)delBtn.style.display='flex';
// S237: reuse BusinessFlowPresenter.renderLifecycle() apa adanya — status aktif
// diturunkan dari orderStatus(id) (delivered/paid, S209-210), 0 field D baru.
if(typeof BusinessFlowPresenter!=='undefined'){BusinessFlowPresenter.renderLifecycle(id);BusinessFlowPresenter.renderProfitSummary(id);}
openModal('orderModal');
},
async deleteFromModal(){
if(!Order.editId)return;
const before=D.cobek.length;
await Laporan.delete(Order.editId);
if(D.cobek.length<before){Order.editId=null;closeModal('orderModal');}
},
addItem(){
const pid=document.getElementById('oProductSelect').value;
const product=D.products.find(p=>p.id===pid);
if(!product){toast('⚠️ Pilih produk');return;}
const existing=Order.items.find(i=>i.productId===pid);
if(existing)existing.qty+=1;
else Order.items.push({productId:pid,qty:1,hargaOverride:null});
Order.renderItems();
},
// S2795: validasi input harga lewat ShopCartAdvice.parsePrice — dulu parseFloat('1e999')=Infinity lolos `h>0` dan merusak
// total; kini kosong = kembali ke harga default, angka tidak valid/<=0/terlalu besar DIABAIKAN (harga lama dipertahankan)
// dengan pesan di baris, bukan diam-diam kembali ke default.
_lineTagHtml(l){
const edited=l.hargaOverride!=null&&l.hargaOverride>0&&l.hargaOverride!==l.hargaDefault;
return edited?' <span class="u-cacc4">(diedit, default '+fmt(l.hargaDefault)+')</span>':'';
},
renderAdvice(lines,profit){
const list=document.getElementById('orderItemList');
let advEl=document.getElementById('orderCartAdvice');
if(!advEl&&list&&list.parentNode&&typeof document.createElement==='function'){advEl=document.createElement('div');advEl.id='orderCartAdvice';advEl.className='u-mb8';advEl.setAttribute('aria-live','polite');list.parentNode.insertBefore(advEl,list.nextSibling);}
if(advEl)advEl.innerHTML=(typeof ShopCartAdvice!=='undefined')?ShopCartAdvice.renderHtml(ShopCartAdvice.analyze(lines,{profit})):'';
},
updateItemHarga(idx,val){
if(!Order.items[idx])return;
const raw=String(val==null?'':val).trim();
let errMsg='';
if(raw==='')Order.items[idx].hargaOverride=null;
else if(typeof ShopCartAdvice!=='undefined'){
const r=ShopCartAdvice.parsePrice(raw);
if(r.ok)Order.items[idx].hargaOverride=r.value;else errMsg=ShopCartAdvice.priceErrorText(r.reason);
}else{const h=parseFloat(raw);Order.items[idx].hargaOverride=(h>0&&isFinite(h))?h:null;}
const{lines,total,profit}=Order.computeTotals();
const _tag=document.getElementById('orderLineTag'+idx),_ln=lines[idx];
if(_tag&&_ln)_tag.innerHTML=Order._lineTagHtml(_ln);
const _hint=document.getElementById('orderLineHint'+idx);
if(_hint)_hint.textContent=errMsg?('⚠️ '+errMsg+' — dipakai '+fmt(_ln?_ln.harga:0)):((_ln&&typeof ShopCartAdvice!=='undefined'&&ShopCartAdvice.isBelowCost(_ln))?('⚠️ Di bawah modal ('+fmt(ShopCartAdvice.unitCost(_ln))+')'):'');
Order.renderAdvice(lines,profit);
document.getElementById('oTotalDisplay').textContent=fmtFull(total);
document.getElementById('oProfitDisplay').textContent=(profit<0?'Estimasi rugi: ':'Estimasi untung: ')+(typeof fmtFullSigned==='function'?fmtFullSigned(profit):(profit<0?'-':'')+fmtFull(Math.abs(profit)));
},
changeQty(idx,delta){
Order.items[idx].qty+=delta;
if(Order.items[idx].qty<=0)Order.items.splice(idx,1);
Order.renderItems();
},
removeItem(idx){Order.items.splice(idx,1);Order.renderItems();},
computeTotals(){
const priceType=document.getElementById('oPriceType').value;
let subtotal=0,modal=0;
const lines=Order.items.map(it=>{
const p=D.products.find(x=>x.id===it.productId);
if(!p)return null;
// Tahap 7 (Generic Shop Engine, Pricing & Inventory Integration): field
// harga mentah (hargaReseller/hargaJual/hargaBeli) dialihkan lewat
// PricingService kalau dimuat — guard typeof + fallback field asli.
// Rumus diskon (baris di bawah) TIDAK diubah, cuma sumber field-nya.
const hargaResellerP=(typeof PricingService!=='undefined')?PricingService.getReseller(p):p.hargaReseller;
const hargaJualP=(typeof PricingService!=='undefined')?PricingService.getRetail(p):p.hargaJual;
const hargaBeliCurrent=typeof ShopHPP!=='undefined'?ShopHPP.unit(p):((typeof PricingService!=='undefined')?PricingService.getCost(p):p.hargaBeli);
// R7 #100: edit order memakai HPP snapshot per baris. Baris lama tanpa snapshot
// hanya dapat memakai HPP katalog saat ini; baris baru menyimpan unitCost saat checkout.
const _costSnapshot=it.unitCost!=null?Number(it.unitCost):(Number(hargaBeliCurrent)||0);
const hargaBeliP=Number.isFinite(_costSnapshot)&&_costSnapshot>=0?_costSnapshot:0;
// R17 #102: data katalog lama/impor yang korup tidak boleh membuat harga atau
// lineTotal negatif; diskon produk dinormalisasi ke rentang 0..100 sebelum dihitung.
const _basePrice=Number(priceType==='reseller'&&hargaResellerP!=null&&hargaResellerP!==0?hargaResellerP:hargaJualP);
const _safeBasePrice=Number.isFinite(_basePrice)?Math.max(0,_basePrice):0;
const _rawProductDiscount=Number(p.diskonPersen);
const _productDiscount=Number.isFinite(_rawProductDiscount)?Math.max(0,Math.min(100,_rawProductDiscount)):0;
const hargaDefault=Math.max(0,_safeBasePrice*(1-_productDiscount/100));
const _override=Number(it.hargaOverride);
const harga=it.hargaOverride!=null&&Number.isFinite(_override)&&_override>0?Math.max(0,_override):hargaDefault;
const lineTotal=harga*it.qty;
subtotal+=lineTotal;modal+=hargaBeliP*it.qty;
return{...it,product:p,harga,hargaDefault,lineTotal,modalUnit:hargaBeliP};
}).filter(Boolean);
const diskon=parseFloat(document.getElementById('oDiskon').value)||0;
const _ongkirN=parseFloat(document.getElementById('oOngkir').value);const ongkir=Number.isFinite(_ongkirN)?Math.max(0,_ongkirN):0; // S2307 (B9): ongkir negatif/Infinity tidak boleh memotong total
const effectiveDiskon=Math.min(Math.max(0,diskon),Math.max(0,subtotal));
const total=Math.max(0,subtotal-effectiveDiskon)+ongkir;
let profit=typeof calculateNetProfit==='function'?calculateNetProfit(subtotal,modal,diskon):Math.max(0,subtotal)-Math.min(Math.max(0,diskon),Math.max(0,subtotal))-modal;
if(typeof ShopChannel!=='undefined')profit=ShopChannel.preview('o',profit,subtotal,diskon,modal);
// S2726: `diskon` tetap nilai mentah (kontrak B9, utk audit/UI); `diskonEfektif` (0..subtotal) dipakai saat MENYIMPAN & di struk, supaya record tidak berisi diskon negatif/berlebih.
return{lines,subtotal,modal,diskon,diskonEfektif:effectiveDiskon,ongkir,total,profit};
},
renderItems(){
// S2732: lipatan opsional (info konsumen, diskon/ongkir/catatan) ikut terbuka bila terisi — jalur preorder mengisi field SESUDAH openModal().
if(typeof _syncFoldAutoOpen==='function')_syncFoldAutoOpen(document.getElementById('orderModal'),false);
const{lines,total,profit}=Order.computeTotals();
const el=document.getElementById('orderItemList');
const _po=Order.preorderId&&typeof Preorder!=='undefined'?(Preorder._list().find(x=>x&&x.id===Order.preorderId)||null):null;
const _poQty=_po?Order.items.filter(x=>String(x.productId)===String(_po.productId)).reduce((n,x)=>n+(Number(x.qty)||0),0):0;
const _poMismatch=_po&&_poQty!==Number(_po.qty);
const _poWarning=_poMismatch?`<div class="u-mb8" role="status" style="padding:10px;border:1px solid var(--accent4);border-radius:10px;background:var(--accent4-soft);font-size:12px;line-height:1.5">⚠️ Qty keranjang (${_poQty}) berbeda dari qty preorder (${_po.qty}). Jika disimpan, pesanan ini tetap ditandai <b>dipenuhi penuh</b>; jumlah yang tercatat pada penjualan mengikuti keranjang. Sesuaikan qty sebelum menyimpan jika tidak disengaja.</div>`:'';
el.innerHTML=_poWarning+(lines.length?lines.map((l,i)=>{
// Reko harga (kw194-kasir-order-pricereko): pakai rumus PriceRekoWidget yg sama dgn widget
// "🤖 Rekomendasi Harga Jual AI" di Etalase, biar kelihatan di titik jual (bukan cuma pas
// buka Etalase) kalau Harga Jual produk ini sudah menyimpang jauh dari estimasi.
const priceChk=(typeof PriceRekoWidget!=='undefined')?PriceRekoWidget.checkOne(l.product):null;
const priceHint=priceChk?`<div class="u-mt2" style="font-size:11px;color:${priceChk.diffPct<0?'var(--accent2)':'var(--accent4)'};font-weight:600">${priceChk.diffPct<0?'▼':'▲'} Reko Etalase: ${fmt(priceChk.reko)} <span class="u-t2" style="font-weight:400;cursor:pointer;text-decoration:underline" data-action="openPriceRekoWidgetDetail" data-args="${escapeHtml(JSON.stringify([l.productId]))}">detail →</span></div>`:'';
return`
      <div class="tx-item">
        <div class="tx-icon u-bgaccsoft"><svg class="ico" aria-hidden="true"><use href="#i-cart"/></svg></div>
        <div class="tx-info">
          <div class="tx-name">${escapeHtml(l.product.name)}</div>
          <div class="tx-meta u-flex u-aic u-gap4" style="margin-top:3px">
            <input type="number" class="fi u-fs12" value="${l.harga}" data-oninput="updateOrderItemHarga" data-oninput-args='[${i},"$value"]' placeholder="${l.hargaDefault}" inputmode="numeric" style="width:90px;padding:5px 7px" title="Harga bisa diedit manual per transaksi (mis. nego/diskon)">
            <span>x ${l.qty}<span id="orderLineTag${i}">${Order._lineTagHtml(l)}</span></span>
          </div>
          <div id="orderLineHint${i}" class="u-mt2" style="font-size:10.5px;color:var(--accent2);font-weight:700">${(typeof ShopCartAdvice!=='undefined'&&ShopCartAdvice.isBelowCost(l))?'⚠️ Di bawah modal ('+fmt(ShopCartAdvice.unitCost(l))+')':''}</div>
          ${priceHint}
        </div>
        <div class="u-flex u-aic u-gap6">
          <button class="btn btn-ghost btn-sm" style="padding:4px 10px" data-action="changeOrderQty" data-args="${escapeHtml(JSON.stringify([i, -1]))}" aria-label="Kurangi jumlah">−</button>
          <span class="u-fw700">${l.qty}</span>
          <button class="btn btn-ghost btn-sm" style="padding:4px 10px" data-action="changeOrderQty" data-args="${escapeHtml(JSON.stringify([i, 1]))}" aria-label="Tambah jumlah">+</button>
        </div>
        <button class="tx-del" data-action="removeOrderItem" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Hapus">🗑</button>
      </div>`;
}).join(''):'<div class="empty"><div class="empty-text">Keranjang masih kosong</div></div>');
document.getElementById('oTotalDisplay').textContent=fmtFull(total);
document.getElementById('oProfitDisplay').textContent=(profit<0?'Estimasi rugi: ':'Estimasi untung: ')+(typeof fmtFullSigned==='function'?fmtFullSigned(profit):(profit<0?'-':'')+fmtFull(Math.abs(profit)));
Order.renderAdvice(lines,profit);
},
save(){return withSaveGuard('order','orderModal',Order._saveInner);},
_saveInner(){
if(Order._preorderSubmitted){toast('ℹ️ Preorder ini sudah diproses; tidak dibuat penjualan kedua.');return;}
if(!Order.items.length){toast('⚠️ Keranjang masih kosong');return;}
const{lines,subtotal,diskonEfektif:diskon,ongkir,total,profit}=Order.computeTotals();
const items=lines.map(l=>({productId:l.productId,name:l.product.name,qty:l.qty,harga:l.harga,lineTotal:l.lineTotal,unitCost:l.modalUnit}));
const customer={name:document.getElementById('oCustName').value.trim(),phone:document.getElementById('oCustPhone').value.trim(),address:document.getElementById('oCustAddr').value.trim()};
const accId=document.getElementById('oAcc')?document.getElementById('oAcc').value:D.accounts[0]?.id;
const date=document.getElementById('oDate').value;
const priceType=document.getElementById('oPriceType').value;
const delivered=document.getElementById('oDelivered')?document.getElementById('oDelivered').checked:true;
const note=document.getElementById('oNote').value;
const isEdit=!!Order.editId;
const existing=isEdit?D.cobek.find(c=>c.id===Order.editId):null;
const txId=(existing&&existing.txLinkId)?existing.txLinkId:uid();
// kw-shop-dp: "Uang Diterima" boleh < Total kalau ada DP/belum lunas walau barang sudah keluar
// stok (recordShopSale tetap mengurangi stok penuh, TIDAK terkait status bayar). Kosong = dianggap
// lunas penuh (perilaku lama, tidak berubah). Sisa (Total-DP) dicatat sbg Piutang (reuse modul
// Piutang yg sudah ada, D.piutang — bukan ledger/rumus baru), linked via piutangLinkId spy bisa
// disinkron ulang kalau transaksi ini diedit lagi nanti.
// Preorder (tahap 1): validasi SEBELUM ada mutasi apa pun.
const poId=(!isEdit&&Order.preorderId&&typeof Preorder!=='undefined')?Order.preorderId:null;
if(poId){const chk=Preorder.canFulfil(poId,Order.items);if(!chk.ok){toast('⚠️ '+chk.message);return;}}
let dpRaw=document.getElementById('oDP')?document.getElementById('oDP').value.trim():'';
if(!isEdit&&typeof ShopPayout!=='undefined')dpRaw=ShopPayout.dpRaw('o',dpRaw);
const dpPreflight=dpRaw===''?total:Math.max(0,Math.min(parseFloat(dpRaw)||0,total));
const existingPiutangIdPreflight=existing&&existing.piutangLinkId;
if(existingPiutangIdPreflight&&total-dpPreflight>0&&!(D.piutang||[]).some(p=>p&&p.id===existingPiutangIdPreflight)){
  toast('⚠️ Piutang terkait Order tidak ditemukan. Transaksi tidak diubah; rekonsiliasi piutang terlebih dahulu.');return;
}
const _paidPiutangPreflight=existingPiutangIdPreflight?(D.piutang||[]).find(p=>p&&p.id===existingPiutangIdPreflight):null;
if(_paidPiutangPreflight&&_paidPiutangPreflight.lunas){
  if(!_paidPiutangPreflight.linkedPayoffTxId||!(D.transactions||[]).some(t=>t&&t.id===_paidPiutangPreflight.linkedPayoffTxId)){toast('⚠️ Piutang ditandai lunas tetapi transaksi pelunasannya tidak ditemukan. Rekonsiliasi dulu sebelum mengedit.');return;}
  const _paidTx=existing&&existing.txLinkId?(D.transactions||[]).find(t=>t&&t.id===existing.txLinkId):null;
  if(existing&&existing.txLinkId&&!_paidTx){toast('⚠️ Transaksi DP Shop tidak ditemukan. Rekonsiliasi dulu sebelum mengedit.');return;}
  const _samePaid=total-dpPreflight>0&&Math.round(total-dpPreflight)===Math.round(Number(_paidPiutangPreflight.nilai))&&(!_paidTx||Math.round(Number(_paidTx.amount))===Math.round(dpPreflight))&&String(existing.accountId||'')===String(accId||'')&&String(existing.date||'')===String(date||'');
  if(!_samePaid){toast('⚠️ Piutang Shop sudah lunas. Total, DP, akun, dan tanggal tidak dapat diubah; ubah catatan saja.');return;}
}
// Nilai DP dan sisa dihitung ulang oleh syncShopSalePayment() bersama Kasir.
// kw-shop-edit: existingShopId->recordShopSale() (di cobek-tx-cart.js) yg kembalikan stok lama
// & apply stok baru, engine sama persis dgn yg sudah dipakai applyTxShopSaleFromTx().
const _shopSnapEdit=isEdit&&typeof captureShopSaleSnapshot==='function'?captureShopSaleSnapshot():null;
const result=recordShopSale({
items,subtotal,diskon,ongkir,total,profit,date,note,customer,priceType,delivered,
accountId:accId,txId,existingShopId:isEdit?Order.editId:null,marketplace:typeof ShopChannel!=='undefined'?ShopChannel.read('o'):null
});
if(!result.ok){toast('⚠️ '+result.message);return;}
const itemSummary=items.map(it=>it.name+' x'+it.qty).join(', ');
let payment;
try{
payment=syncShopSalePayment({shopId:result.shopId,txId,existingTxId:existing&&existing.txLinkId,existingPiutangId:existing&&existing.piutangLinkId,dpRaw,total,accountId:accId,customerName:customer.name,date,itemSummary});
}catch(err){
if(isEdit){if(_shopSnapEdit)restoreShopSaleSnapshot(_shopSnapEdit);throw err;}
if(!isEdit){
try{if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.removeById==='function')FinanceTxSOT.removeById(txId);}catch(_e){void _e;}
const failedRow=(D.cobek||[]).find(c=>c&&c.id===result.shopId);
if(failedRow&&failedRow.piutangLinkId&&typeof BillDebtPiutangCanonicalWriter!=='undefined'&&BillDebtPiutangCanonicalWriter&&typeof BillDebtPiutangCanonicalWriter.removeById==='function'){try{BillDebtPiutangCanonicalWriter.removeById('piutang',failedRow.piutangLinkId);}catch(_e){void _e;}}
if(typeof rollbackShopItems==='function')rollbackShopItems(items,1,txId);
D.cobek=(D.cobek||[]).filter(c=>c&&c.id!==result.shopId);
}
toast('⚠️ Pembayaran gagal'+(!isEdit?', penjualan baru dibatalkan':'')+': '+(err&&err.message||err));return;
}
if(!payment||!payment.ok){
if(isEdit&&_shopSnapEdit)restoreShopSaleSnapshot(_shopSnapEdit);
if(!isEdit){
try{if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.removeById==='function')FinanceTxSOT.removeById(txId);}catch(_e){void _e;}
const failedRow=(D.cobek||[]).find(c=>c&&c.id===result.shopId);
if(failedRow&&failedRow.piutangLinkId&&typeof BillDebtPiutangCanonicalWriter!=='undefined'&&BillDebtPiutangCanonicalWriter&&typeof BillDebtPiutangCanonicalWriter.removeById==='function'){try{BillDebtPiutangCanonicalWriter.removeById('piutang',failedRow.piutangLinkId);}catch(_e){void _e;}}
if(typeof rollbackShopItems==='function')rollbackShopItems(items,1,txId);
D.cobek=(D.cobek||[]).filter(c=>c&&c.id!==result.shopId);
}
toast('⚠️ Pembayaran tidak tersinkron: '+(payment&&payment.reason||'respons tidak valid')+(!isEdit?' — penjualan baru dibatalkan':''));
return;
}
const dp=payment.dp,sisa=payment.sisa;
if(poId){const fulfilled=Preorder.markFulfilled(poId,result.shopId);if(!fulfilled||!fulfilled.ok)toast('⚠️ Status preorder gagal diperbarui; transaksi tersimpan sebagai penjualan biasa.');}
save();
if(poId)Order._preorderSubmitted=true;
const marginPct=total>0?(profit/total)*100:0;
if(typeof AIBus!=="undefined")AIBus.emit("delivery.created",{orderId:txId,total,ongkir,delivered,date,marginPct});
Order.editId=null;Order.preorderId=null;
closeModal('orderModal');renderProductList();renderShop();Order.renderRecent();if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true,finance:true});renderSiapPulang();if(typeof renderKekayaanBersih==='function')renderKekayaanBersih();
if(typeof hitungZakatMaal==='function')hitungZakatMaal();
if(typeof Piutang!=='undefined'&&Piutang.renderList)Piutang.renderList();
if(typeof ShopInsight!=='undefined')ShopInsight.render();
if(typeof PiutangUtangInsight!=='undefined')PiutangUtangInsight.render();
if(typeof BusinessFlowPresenter!=='undefined')BusinessFlowPresenter.renderTab();
toast(isEdit?'✅ Transaksi diperbarui':(sisa>0?`✅ Tersimpan — DP ${fmtFull(dp)}, sisa ${fmtFull(sisa)} otomatis masuk Piutang`:'✅ Transaksi tersimpan & tersinkron ke Keuangan'));
},
renderRecent(){
const el=document.getElementById('shopRecentList');
if(!el)return;
const sorted=[...D.cobek].sort((a,b)=>(b.id||0)-(a.id||0)).slice(0,5);
el.innerHTML=sorted.length?sorted.map(t=>Order.rowHTML(t)).join(''):'<div class="empty"><div class="empty-icon"></div><div class="empty-text">Belum ada transaksi</div></div>';
},
rowHTML(t){
if(t.items){
const itemSummary=t.items.map(i=>i.name+' x'+i.qty).join(', ');
const pendingBadge=t.delivered===false?' <span class="acc-chip u-cacc4" style="background:var(--accent4-soft)">Belum diserahkan</span>':'';
const _fromPreorder=typeof Preorder!=='undefined'&&Array.isArray(D.preorders)&&(D.preorders||[]).some(po=>po&&po.status==='fulfilled'&&String(po.shopId)===String(t.id));
const _preorderBadge=_fromPreorder?' <span class="acc-chip u-cacc" style="background:var(--accent-soft)">dari preorder</span>':'';
const _linkedReceivable=t.piutangLinkId?(D.piutang||[]).find(p=>p.id===t.piutangLinkId&&!p.lunas):null;
const _paymentBadge=_linkedReceivable?' <span class="acc-chip u-cacc4" style="background:var(--accent4-soft)">DP / belum lunas</span>':'';
return`<div class="tx-item u-pointer" data-action="Order.openEditModal" data-args="${escapeHtml(JSON.stringify([t.id]))}">
        <div class="tx-icon u-bgaccsoft"><svg class="ico" aria-hidden="true"><use href="#i-cart"/></svg></div>
        <div class="tx-info"><div class="tx-name">${t.customer&&t.customer.name?escapeHtml(t.customer.name):'Transaksi'} · ${escapeHtml(itemSummary)}${pendingBadge}${_paymentBadge}${_preorderBadge}${typeof ShopReturn!=='undefined'?ShopReturn.badge(t):''}</div><div class="tx-meta">${t.date}${t.customer&&t.customer.phone?' · '+escapeHtml(t.customer.phone):''} ${t.note?'· '+escapeHtml(t.note):''}</div></div>
        <div class="tx-amount green">${fmt(t.total)}</div>
        ${ShopUI.rowMenuHTML([{label:'Bagikan struk (JPG)',action:'Kasir.shareSaleReceiptImage',args:[t.id]},
          typeof ShopReturn!=='undefined'&&ShopReturn.canReturn(t)&&{label:'Retur sebagian',action:'ShopReturn.open',args:[t.id]},
          {label:'Batalkan transaksi',action:'delShop',args:[t.id],danger:true}],'Aksi transaksi')}
      </div>`;
}
return`<div class="tx-item">
      <div class="tx-icon u-bgaccsoft"><svg class="ico" aria-hidden="true"><use href="#i-cart"/></svg></div>
      <div class="tx-info"><div class="tx-name">${t.date} · ${t.sets} terjual (data lama)</div><div class="tx-meta">${escapeHtml(t.note||'Trip Shop')}</div></div>
      <div class="tx-amount ${(typeof moneyTone==='function'?moneyTone(Number(t.profit)):(Number(t.profit)<0?'red':(Number(t.profit)>0?'green':'')))}">${Number(t.profit)<0?'':'+'}${fmtFullSigned(t.profit)}</div>
      <button class="tx-del" data-action="delShop" data-args="${escapeHtml(JSON.stringify([t.id]))}" aria-label="Retur/Batalkan transaksi" title="Retur/Batalkan transaksi">↩️</button>
    </div>`;
}
};
// Ekspos ke window — WAJIB supaya delegasi klik global (data-action, di
// features-helpers-global-security.js) bisa menemukan modul ini lewat
// window['Order'][method]. `const Order = {...}` di atas HANYA membuat
// binding lexical-scope (bukan properti window), pola fix sama persis
// window.FuelModal di modules/vehicle/fuel-modal.js / window.BBM,Servis,Torsi
// di car-notes.js (Sesi 345) — bug yang sama pernah terjadi & diperbaiki di
// sana. Tanpa baris ini, semua tombol data-action="Order.xxx" gagal diam-diam.
if (typeof Order !== 'undefined') window.Order = Order;

// isCobekOwnershipSelf(t) — helper REUSE dari OwnershipEngine (Sesi 194,
// Ownership Sync Shop). Balikin true kalau kepemilikan EFEKTIF transaksi
// Shop ini SELF (termasuk transaksi lama yg belum punya field `ownership`
// sama sekali — via OwnershipEngine.resolve() otomatis fallback ke SELF/
// DEFAULT, 100% backward compatible, TIDAK ada transaksi existing yang
// tiba-tiba ke-exclude). Balikin false kalau ownership-nya salah satu dari
// INVESTOR/CUSTOMER/THIRD_PARTY/FAMILY (transaksi2 tipe ini WAJIB
// dikecualikan dari agregat Shop/Laporan/Grafik/Dashboard/AI Insight/
// Statistik — tapi TIDAK dari D.cobek/daftar riwayat, transaksi tersebut
// tetap tampil & tersimpan apa adanya di daftar, cuma tidak ikut dijumlah).
// Guard typeof OwnershipEngine: kalau engine belum dimuat, fallback true
// (anggap SELF/tidak exclude apa pun) — pola sama persis
// isAssetOwnershipSelf() (modules/asset/aset.js, Sesi 193).
function isCobekOwnershipSelf(t){
if(typeof OwnershipEngine==='undefined')return true;
return OwnershipEngine.resolve(t).type==='SELF';
}

const Laporan={
periode:'selamanya',
// Default kompatibel dengan laporan lama. Pilihan hanya proyeksi runtime;
// tidak disimpan ke transaksi dan tidak memutasi data sumber.
omzetMode:'include-shipping',
revenueAmount(t,mode){
if(!t||typeof t!=='object')return 0;
const total=Number(t.total)-(Number(t.returnRefund)||0);if(!Number.isFinite(total))return 0;
const selected=mode||this.omzetMode;
if(selected!=='exclude-shipping')return total;
// Transaksi lama tanpa ongkir tidak dapat direkonstruksi secara aman; jangan
// menebak. Pertahankan total lama sebagai fallback untuk record tersebut.
if(t.ongkir===undefined||t.ongkir===null||t.ongkir==='')return total;
const ongkir=Number(t.ongkir);return Number.isFinite(ongkir)?total-Math.max(0,ongkir):total;
},
setOmzetMode(mode,el){
if(mode!=='include-shipping'&&mode!=='exclude-shipping')return;
this.omzetMode=mode;
document.querySelectorAll('[data-shop-revenue-mode]').forEach(b=>{const active=b.getAttribute('data-shop-revenue-mode')===mode;b.classList.toggle('active',active);b.setAttribute('aria-pressed',active?'true':'false');});
this.render();this.renderTab();
},
setPeriode(p,el){
this.periode=p;
document.querySelectorAll('#shopPeriodeChips .chip-btn').forEach(b=>b.classList.remove('active'));el.classList.add('active');
document.getElementById('shopCustomRange').classList.toggle('u-dnone', p!=='custom');
document.getElementById('shopCustomRange').style.display='';
this.render();
},
getRange(){
if(this.periode==='selamanya')return{from:new Date(0),to:new Date(8640000000000000)};
const now=new Date();now.setHours(23,59,59,999);let from;
if(this.periode==='hari'){from=new Date();from.setHours(0,0,0,0);}
else if(this.periode==='minggu'){from=new Date();from.setDate(from.getDate()-from.getDay());from.setHours(0,0,0,0);}
else if(this.periode==='bulan'){from=new Date(now.getFullYear(),now.getMonth(),1);}
else if(this.periode==='tahun'){from=new Date(now.getFullYear(),0,1);}
else{const f=document.getElementById('shopFrom').value,t2=document.getElementById('shopTo').value;return{from:f?new Date(f):new Date(0),to:t2?new Date(t2+'T23:59:59'):now};}
return{from,to:now};
},
// renderKpi: kartu ringkasan Shop (Transaksi/Omzet/Untung + Modal Stok). Dipisah dari render() karena kartu ini
// tampil di atas SEMUA sub-tab, sedangkan render() (daftar riwayat) hanya dipanggil di sub-tab Riwayat.
// Dipanggil dari showPage('shop') supaya angkanya tidak tertahan di placeholder 0 pada sub-tab lain.
renderKpi(inRangeArg){
let inRange=inRangeArg;
if(!inRange){const {from,to}=this.getRange();inRange=D.cobek.filter(t=>{const d=new Date(t.date);return d>=from&&d<=to;});}
const inRangeSelf=inRange.filter(isCobekOwnershipSelf);
const cTripEl=document.getElementById('cTrip');if(cTripEl)cTripEl.textContent=inRangeSelf.length;
const omzet=inRangeSelf.reduce((s,t)=>s+this.revenueAmount(t),0);
const cSetEl=document.getElementById('cSet');if(cSetEl)cSetEl.textContent=fmt(omzet);
const cUntungEl=document.getElementById('cUntung');if(cUntungEl)cUntungEl.textContent=fmt(inRangeSelf.reduce((s,t)=>s+(t.profit||0),0));
// Periode dipilih di chip tab Riwayat tapi kartu ini tampil di semua sub-tab: sebutkan periodenya di label
// (hanya tampilan). S3412: 'selamanya' (bawaan) kini tampil "Semua waktu"; label polos terbaca seperti angka bulan berjalan.
const perLbl={hari:'Hari ini',minggu:'Minggu ini',bulan:'Bulan ini',tahun:'Tahun ini',custom:'Rentang kustom',selamanya:'Semua waktu'}[this.periode]||'';
// S3411: label disamakan dengan HTML ("Untung"); renderKpi menimpa teks label tiap render, jadi kalau tidak diubah di sini "Total Untung" muncul lagi.
// S3412: periode hanya disebut di label Omzet (angka utama); tiga kolom di 390px terlalu sempit, "Transaksi · Semua waktu" pecah jadi 3 baris.
[['cTrip','Transaksi'],['cSet','Omzet'],['cUntung','Untung']].forEach(([id,base])=>{const v=document.getElementById(id);const l=v&&v.nextElementSibling;if(l)l.textContent=(perLbl&&id==='cSet')?base+' · '+perLbl:base;});
Etalase.renderModalStat();
},
render(){
const {from,to}=this.getRange();
const _q=(document.getElementById('shopHistorySearch')?.value||'').trim().toLowerCase();const inRange=D.cobek.filter(t=>{const d=new Date(t.date);if(!(d>=from&&d<=to))return false;if(!_q)return true;const acc=(D.accounts||[]).find(a=>String(a.id)===String(t.accountId));const customer=t.customer||{};const items=Array.isArray(t.items)?t.items.map(i=>i&&i.name).filter(Boolean).join(' '):'';const method=t.payMethod||t.paymentMethod||t.method||'';return [t.date,customer.name,customer.phone,customer.address,acc&&acc.name,method,items,t.note].filter(Boolean).join(' ').toLowerCase().includes(_q);});
// Sesi 194 (Ownership Sync Shop): kartu ringkasan (cTrip/cSet/cUntung) HANYA
// hitung transaksi ownership SELF — shopList di bawah TETAP tampilkan semua
// transaksi di periode ini apa adanya (pola sama Aset.renderList()/Buku Aset).
this.renderKpi(inRange);
const sorted=[...inRange].sort((a,b)=>(b.id||0)-(a.id||0));
const el=document.getElementById('shopList');
if(el)el.innerHTML=sorted.length?sorted.map(t=>shopOrderRowHTML(t)).join(''):'<div class="empty"><div class="empty-icon"></div><div class="empty-text">Belum ada transaksi di periode ini</div></div>';
},
async delete(id){
if(!await askConfirm('Retur/Batalkan transaksi ini? Stok produk akan dikembalikan, uang masuk/piutang terkait dihapus, dan preorder yang terkait akan kembali berstatus terbuka. Tindakan ini tidak dapat dibatalkan.'))return;
const t=D.cobek.find(x=>x.id===id);
// kw-sales-mutation-fix: hapus/retur transaksi (di app ini "retur" = jalur
// yg sama persis dgn hapus transaksi Shop, lihat catatan "Wire Return->Refund"
// di bawah -- 0 jalur retur terpisah) HARUS mengembalikan stok lewat SSOT
// rollbackShopItems() (cobek-tx-cart.js, dipanggil di sini krn Laporan berada
// di GROUP_A SETELAH cobek-tx-cart -- pola forward-reference yg sama persis
// dgn recordShopSale() yg sudah dipanggil dari _saveInner() di file ini).
// SEBELUMNYA baris ini cuma p.stock+=it.qty TANPA applyBundleLinkedStock ->
// bundle addon (alu/muntu) & base product produk bundle TIDAK ikut balik
// saat transaksi bundle dihapus/diretur (bug). Guard `t` di awal (baru) juga
// bikin delete() aman dipanggil ulang utk id yg sudah tidak ada (idempotent
// no-op, tidak mengembalikan stok 2x / tidak crash).
if(!t){toast('⚠️ Transaksi tidak ditemukan');return;}
const _deleteSnap=typeof captureShopSaleSnapshot==='function'?captureShopSaleSnapshot():null;
try{
const _remaining=typeof shopSaleItemsRemaining==='function'?shopSaleItemsRemaining(t):(t.items||[]);
if(_remaining.length)rollbackShopItems(_remaining,1,t.txLinkId||t.id);
if(typeof ShopReturn!=='undefined')ShopReturn.onSaleDeleted(t);
if(t.txLinkId){if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT)FinanceTxSOT.removeById(t.txLinkId);else throw new Error('FINANCE_TX_SOT_REQUIRED');}
// Piutang tertaut dan pembayaran pelunasan dibatalkan dalam transaksi yang sama.
if(t.piutangLinkId){reverseShopReceivablePayoff((D.piutang||[]).find(p=>p&&p.id===t.piutangLinkId));const _removed=BillDebtPiutangCanonicalWriter.removeById('piutang',t.piutangLinkId);if(_removed===false)throw new Error('PIUTANG_REMOVE_FAILED');}
D.cobek=D.cobek.filter(x=>x.id!==id);
if(typeof Preorder!=='undefined'&&typeof Preorder.onSaleRemoved==='function')Preorder.onSaleRemoved(id);
if(save()===false)throw new Error('PERSISTENCE_FAILED');
}catch(_deleteErr){if(_deleteSnap&&typeof restoreShopSaleSnapshot==='function')restoreShopSaleSnapshot(_deleteSnap);toast('⚠️ Gagal membatalkan transaksi Shop — semua perubahan dipulihkan');return;}
this.render();renderShopRecent();renderProductList();
if(typeof ShopInsight!=='undefined')ShopInsight.render();
if(typeof BusinessFlowPresenter!=='undefined')BusinessFlowPresenter.renderTab();
// S213-214 (Audit fix): stok dikembalikan & piutang bisa terhapus di atas —
// kekayaan bersih & zakat maal harus ikut disinkron, sama persis pola yg
// sudah dipakai Aset.delete()/Piutang.save() (aset.js/piutang-utang.js) tiap
// piutang/stok berubah. Sebelumnya TIDAK dipanggil di sini (gap S209-210).
// S225-226 (dedup side-effect payment): fan-out renderDashboard/
// renderKeuangan/PiutangUtangInsight.render/renderKekayaanBersih/
// hitungZakatMaal/Piutang.renderList SEKARANG lewat syncPiutangFinanceViews()
// (1 helper bersama, didefinisikan di atas file ini) — dipakai sama persis
// oleh BusinessFlowPresenter.markPaymentReceived(). 0 fungsi dihapus/
// ditambah, cuma dipindah ke 1 tempat.
syncPiutangFinanceViews();
toast('↩️ Retur/Batalkan transaksi selesai — stok kembali, catatan keuangan/piutang dibersihkan, preorder terkait dibuka kembali');
},
// ------ Tab "📊 Laporan" (kw-shop-laporan-tab) ------
// Analisa terpisah dari tab Riwayat: filter periode SENDIRI (periodeLap, tidak
// berbagi state dgn `periode` milik tab Riwayat di atas) supaya user bisa lihat
// riwayat transaksi "selamanya" sambil laporan tetap difilter bulan ini, atau
// sebaliknya, tanpa saling menimpa.
periodeLap:'selamanya',
setPeriodeLap(p,el){
this.periodeLap=p;
document.querySelectorAll('#lapPeriodeChips .chip-btn').forEach(b=>b.classList.remove('active'));el.classList.add('active');
const elLapCustomRange=document.getElementById('lapCustomRange');if(elLapCustomRange)elLapCustomRange.classList.toggle('u-dnone', p!=='custom');
this.renderTab();
},
getRangeLap(){
if(this.periodeLap==='selamanya')return{from:new Date(0),to:new Date(8640000000000000)};
const now=new Date();now.setHours(23,59,59,999);let from;
if(this.periodeLap==='hari'){from=new Date();from.setHours(0,0,0,0);}
else if(this.periodeLap==='minggu'){from=new Date();from.setDate(from.getDate()-from.getDay());from.setHours(0,0,0,0);}
else if(this.periodeLap==='bulan'){from=new Date(now.getFullYear(),now.getMonth(),1);}
else if(this.periodeLap==='tahun'){from=new Date(now.getFullYear(),0,1);}
else{const elFrom=document.getElementById('lapFrom'),elTo=document.getElementById('lapTo');const f=elFrom?elFrom.value:'',t2=elTo?elTo.value:'';return{from:f?new Date(f):new Date(0),to:t2?new Date(t2+'T23:59:59'):now};}
return{from,to:now};
},
// S3208 (B2): filter Pelanggan / Produk / Kategori produk untuk tab Laporan Shop (state runtime saja, tidak disimpan).
// Pelanggan = filter tingkat transaksi (angka tetap persis). Produk/Kategori = tingkat ITEM: transaksi yang memuat item
// cocok dipakai sbg salinan "view" (items=hanya item cocok, ongkir=0, total=Σ lineTotal item, profit=Σ(lineTotal-cogs);
// item lama tanpa cogs memakai alokasi proporsional profit transaksi). Data sumber tidak diubah; seluruh hitungan
// Transaksi/Omzet/Untung/Margin/Top Produk/Top Pelanggan/grafik otomatis memakai view ini.
lapFilter:{customer:'',produk:'',kategori:''},
lapFilterActive(){const f=this.lapFilter;return !!(f.customer||f.produk||f.kategori);},
_lapProdKey(it){return it&&it.productId?String(it.productId):(it&&it.name?'n:'+String(it.name).trim().toLowerCase():'');},
_lapItemMatches(it){
const f=this.lapFilter;
if(f.produk&&this._lapProdKey(it)!==f.produk)return false;
if(f.kategori){const p=(D.products||[]).find(x=>x&&it&&String(x.id)===String(it.productId));if(!p||String(p.kategoriId||'')!==f.kategori)return false;}
return true;
},
lapView(list){
const f=this.lapFilter;
if(!this.lapFilterActive())return{txs:list,estimated:0};
let estimated=0;
const out=[];
for(const t of list){
if(f.customer&&Pelanggan.key(t.customer)!==f.customer)continue;
if(!f.produk&&!f.kategori){out.push(t);continue;}
const matched=(Array.isArray(t.items)?t.items:[]).filter(it=>this._lapItemMatches(it));
if(!matched.length)continue;
const sub=(Array.isArray(t.items)?t.items:[]).reduce((s,it)=>s+(Number(it.lineTotal)||((Number(it.harga)||0)*(Number(it.qty)||0))),0);
let omzet=0,profit=0;
for(const it of matched){
const lt=Number(it.lineTotal)||((Number(it.harga)||0)*(Number(it.qty)||0));
omzet+=lt;
if(it.cogs!==undefined&&it.cogs!==null&&it.cogs!==''&&Number.isFinite(Number(it.cogs)))profit+=lt-Number(it.cogs);
else{estimated++;profit+=sub>0?(Number(t.profit)||0)*(lt/sub):0;}
}
out.push(Object.assign({},t,{items:matched,total:omzet,ongkir:0,profit}));
}
return{txs:out,estimated};
},
populateLapFilters(){
const mk=(id,placeholder,opts,cur)=>{
const el=document.getElementById(id);if(!el)return;
const html='<option value="">'+placeholder+'</option>'+opts.map(o=>'<option value="'+escapeHtml(o[0])+'">'+escapeHtml(o[1])+'</option>').join('');
if(el.__lapSig!==html){el.innerHTML=html;el.__lapSig=html;}
el.value=opts.some(o=>o[0]===cur)?cur:'';
};
const cobek=(D.cobek||[]).filter(isCobekOwnershipSelf);
const cust=new Map();
cobek.forEach(t=>{const k=Pelanggan.key(t.customer);if(k&&!cust.has(k))cust.set(k,(t.customer&&t.customer.name)||'(Tanpa nama)');});
const prod=new Map();
(D.products||[]).forEach(p=>{if(p&&p.id!=null)prod.set(String(p.id),p.name||'(Tanpa nama)');});
cobek.forEach(t=>(t.items||[]).forEach(it=>{const k=this._lapProdKey(it);if(k&&!prod.has(k))prod.set(k,it.name||'(Tanpa nama)');}));
const byName=(a,b)=>String(a[1]).localeCompare(String(b[1]),'id');
mk('lapFilterCustomer','Semua pelanggan',[...cust].sort(byName),this.lapFilter.customer);
mk('lapFilterProduk','Semua produk',[...prod].sort(byName),this.lapFilter.produk);
mk('lapFilterKategori','Semua kategori produk',(D.cobekKategori||[]).filter(k=>k&&k.id!=null).map(k=>[String(k.id),k.name||'(Tanpa nama)']).sort(byName),this.lapFilter.kategori);
},
readLapFilters(){
const v=id=>{const e=document.getElementById(id);return e?e.value||'':'';};
this.lapFilter={customer:v('lapFilterCustomer'),produk:v('lapFilterProduk'),kategori:v('lapFilterKategori')};
},
resetLapFilters(){this.lapFilter={customer:'',produk:'',kategori:''};['lapFilterCustomer','lapFilterProduk','lapFilterKategori'].forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});this.renderTab();},
renderTab(){
const {from,to}=this.getRangeLap();
const inRange=(D.cobek||[]).filter(t=>{const d=new Date(t.date);return d>=from&&d<=to;});
// Sesi 194 (Ownership Sync Shop): tab Laporan (ringkasan lapTrip/lapOmzet/
// lapUntung/lapMargin) & Statistik (Top Produk/Top Pelanggan) HANYA hitung
// transaksi ownership SELF.
this.readLapFilters();this.populateLapFilters();
const _lapV=this.lapView(inRange.filter(isCobekOwnershipSelf));
const inRangeSelf=_lapV.txs;
const _lapNote=document.getElementById('lapFilterNote');
if(_lapNote){
const f=this.lapFilter;
_lapNote.style.display=this.lapFilterActive()?'block':'none';
_lapNote.textContent=this.lapFilterActive()?(((f.produk||f.kategori)?'Filter produk/kategori: angka dihitung per item terjual (tanpa ongkir/diskon)'+(_lapV.estimated?'; '+_lapV.estimated+' item lama tanpa modal memakai alokasi proporsional (estimasi)':'')+'. ':'')+'Berlaku untuk ringkasan, Top Produk, Top Pelanggan & grafik; kartu Business Engine/Pengiriman/Alur tidak ikut difilter.'):'';
}
const _lapState=document.getElementById('lapFilterState');
if(_lapState){_lapState.textContent=this.lapFilterActive()?'aktif':'';
}
const missingOngkir=inRangeSelf.filter(t=>t.ongkir===undefined||t.ongkir===null||t.ongkir==='').length;
const revenueNote=document.getElementById('shopRevenueModeNote');
if(revenueNote){
  revenueNote.textContent=this.omzetMode==='exclude-shipping'&&missingOngkir
    ?`Peringatan: ${missingOngkir} transaksi tidak memiliki rincian ongkir; total tersimpan dipakai apa adanya. Omzet tanpa ongkir untuk periode ini belum sepenuhnya dapat direkonstruksi.`
    :'Pilihan ini hanya mengubah laporan; transaksi tersimpan tidak diubah.';
}
const omzet=inRangeSelf.reduce((s,t)=>s+this.revenueAmount(t),0);
// R5 #103: ongkir tetap tercermin pada omzet yang ditampilkan, tetapi bukan dasar margin atau modal barang.
const omzetTanpaOngkir=inRangeSelf.reduce((s,t)=>s+this.revenueAmount(t,'exclude-shipping'),0);
const untung=inRangeSelf.reduce((s,t)=>s+(t.profit||0),0);
const elTrip=document.getElementById('lapTrip');if(elTrip)elTrip.textContent=inRangeSelf.length;
const elOmzet=document.getElementById('lapOmzet');if(elOmzet)elOmzet.textContent=fmt(omzet);
const elUntung=document.getElementById('lapUntung');if(elUntung)elUntung.textContent=fmt(untung);
const elMargin=document.getElementById('lapMargin');if(elMargin)elMargin.textContent=(omzetTanpaOngkir>0?Math.round((untung/omzetTanpaOngkir)*100):0)+'%';
// S337 (konsistensi pola badge/progress-bar Dashboard Hub & Laporan
// Keuangan): 0 kalkulasi baru — reuse omzet/untung yang sudah dihitung di
// atas. Modal = omzet-untung (identitas yang sudah berlaku dari cara
// `untung`/`t.profit` dihitung, bukan rumus baru).
const elUntungBox=document.getElementById('lapUntungBox');
const elUntungBadge=document.getElementById('lapUntungBadge');
if(elUntungBox)elUntungBox.classList.toggle('stat-box--warn',untung<0);
if(elUntungBadge)elUntungBadge.classList.toggle('u-dnone',untung>=0);
const elOmzetBar=document.getElementById('lapOmzetBar');
if(elOmzetBar){
const modal=omzetTanpaOngkir-untung;
const showBar=omzetTanpaOngkir>0&&untung>=0;
elOmzetBar.classList.toggle('u-dnone',!showBar);
if(showBar){
document.getElementById('lapOmzetBarUntung').style.width=Math.round((untung/omzetTanpaOngkir)*100)+'%';
document.getElementById('lapOmzetBarModal').style.width=Math.round((modal/omzetTanpaOngkir)*100)+'%';
}
}
this.renderGrafik('lapGrafikBars');
this.renderTopProduk(inRangeSelf);
this.renderTopPelanggan(inRangeSelf);
// S195 (Dana Kelolaan / Managed Funds): tambahan murni, pola sama
// pemanggilan renderTopPelanggan() di atas — 100% reuse
// DanaKelolaan.summary().dpCustomer, tidak mengubah baris manapun sebelum
// ini (Top Produk/Top Pelanggan tetap SELF-only, tidak disentuh).
if(typeof DanaKelolaanPresenter!=='undefined')DanaKelolaanPresenter.renderStatistik();
// S199 (Finalisasi Integrasi Shop): ringkasan Business Engine (Purchase/
// Inventory/Profit, S198) di tab Laporan/Statistik Shop — tambahan murni,
// pola sama pemanggilan DanaKelolaanPresenter.renderStatistik() di atas.
// 100% reuse ShopBusinessEnginePresenter.renderTab(), tidak mengubah baris
// manapun sebelum ini (Top Produk/Top Pelanggan/Dana Kelolaan tetap sama).
if(typeof ShopBusinessEnginePresenter!=='undefined')ShopBusinessEnginePresenter.renderTab();
// S204-A (Trip Presenter): ringkasan pengiriman bulan berjalan (trips/
// ongkir/margin) di tab Laporan/Statistik Shop — tambahan murni, pola
// sama pemanggilan ShopBusinessEnginePresenter.renderTab() di atas. 100%
// reuse field D.cobek yang sudah tersimpan, tidak mengubah baris manapun
// sebelum ini.
if(typeof TripPresenter!=='undefined')TripPresenter.renderTab();
// S205 (Business Flow Presenter): ringkasan alur Purchase->Trip->Stock->
// Sale di tab Laporan/Statistik Shop — WIRE ONLY, 100% reuse
// ShopBusinessEnginePresenter.summary()+TripPresenter.summary() yang
// sudah ada. Tambahan murni, tidak mengubah baris manapun sebelum ini.
if(typeof BusinessFlowPresenter!=='undefined')BusinessFlowPresenter.renderTab();
if(typeof ShopP2!=='undefined')ShopP2.mountLaporan();
},
topProdukAgg(inRange){
const map={};
inRange.forEach(t=>{
if(!t.items)return;
t.items.forEach(it=>{
const key=it.productId||it.name;
if(!map[key])map[key]={name:it.name,qty:0,omzet:0};
map[key].qty+=it.qty||0;
map[key].omzet+=(it.harga||0)*(it.qty||0);
});
});
return Object.values(map).sort((a,b)=>b.qty-a.qty);
},
renderTopProduk(inRange){
const el=document.getElementById('lapTopProduk');
if(!el)return;
const list=this.topProdukAgg(inRange).slice(0,5);
if(!list.length){el.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></div><div class="empty-text">Belum ada data di periode ini</div></div>';return;}
const maxQty=Math.max(...list.map(p=>p.qty),1);
el.innerHTML=list.map((p,i)=>`
      <div class="u-mb8">
        <div class="u-flex u-jcb u-fs13"><span>${i+1}. ${escapeHtml(p.name)}</span><span class="u-fw700">${p.qty} terjual</span></div>
        <div style="background:var(--surface3);border-radius:6px;height:6px;margin-top:4px;overflow:hidden"><div style="background:var(--accent4);height:100%;width:${Math.max(4,(p.qty/maxQty)*100)}%"></div></div>
        <div class="u-fs12 u-t2 u-mt2">Omzet ${fmt(p.omzet)}</div>
      </div>`).join('');
},
renderTopPelanggan(inRange){
const el=document.getElementById('lapTopPelanggan');
if(!el)return;
const map={};
inRange.forEach(t=>{
if(!t.items)return;
const key=Pelanggan.key(t.customer);
if(!key)return;
if(!map[key])map[key]={name:(t.customer&&t.customer.name)||'(Tanpa nama)',orders:0,omzet:0};
map[key].orders++;
map[key].omzet+=this.revenueAmount(t);
});
const list=Object.values(map).sort((a,b)=>b.omzet-a.omzet).slice(0,5);
if(!list.length){el.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-people"/></svg></div><div class="empty-text">Belum ada data di periode ini</div></div>';return;}
el.innerHTML=list.map((c,i)=>`
      <div class="u-flex u-jcb u-fs13 u-mb6">
// S3414: lencana "Langganan" tanpa 🌟 (status tetap sama: >=3 order); emoji di judul/ranking/petunjuk dibuang agar seragam.
        <span>${i+1}. ${escapeHtml(c.name)}${c.orders>=3?' <span class="langganan-badge">Langganan</span>':''}</span>
        <span class="u-fw700">${fmt(c.omzet)} <span class="u-fs12 u-t2 u-fw400">(${c.orders}x)</span></span>
      </div>`).join('');
},
renderGrafik(elId){
const el=document.getElementById(elId||'shopGrafikBars');
if(!el)return;
const now=new Date();const bars=[];
for(let i=5;i>=0;i--){
const m=(now.getMonth()-i+12)%12,y=now.getFullYear()+(now.getMonth()-i<0?-1:0);
// Sesi 194 (Ownership Sync Shop): Grafik (bar bulanan) HANYA hitung transaksi ownership SELF.
let cobM=D.cobek.filter(c=>{const d=new Date(c.date);return d.getMonth()===m&&d.getFullYear()===y;}).filter(isCobekOwnershipSelf);
if(elId==='lapGrafikBars')cobM=this.lapView(cobM).txs;
const setQty=cobM.reduce((s,c)=>s+(c.items?c.items.reduce((s2,i)=>s2+i.qty,0):(c.sets||0)),0);
const omzet=cobM.reduce((s,c)=>s+(c.total||0),0);
const profit=cobM.reduce((s,c)=>s+(c.profit||0),0);
const margin=omzet>0?Math.round((profit/omzet)*100):0;
bars.push({label:MONTHS[m],setQty,margin});
}
const maxV=Math.max(...bars.map(b=>b.setQty),1);
el.innerHTML=bars.map(b=>`<div class="grafik-col"><div class="grafik-bar-group"><div class="grafik-bar" style="background:var(--accent4);opacity:0.9;height:${Math.max(4,(b.setQty/maxV)*100)}%" title="${b.setQty} barang"></div></div><div class="grafik-lbl">${b.label}</div><div class="u-fs12 u-t2 u-tac u-mt2">${b.setQty} · ${b.margin}%</div></div>`).join('');
}
};

const Pelanggan={
key(cust){
let phone='',name='';
if(cust && typeof cust==='object'){phone=cust.phone||'';name=cust.name||'';}
phone=String(phone).replace(/[^0-9]/g,'');
if(phone.length>=8) return 'p_'+phone.replace(/^0/,'62');
name=String(name).trim().toLowerCase();
return name? 'n_'+name : '';
},
getOrders(cust){
const key=this.key(cust);
if(!key) return [];
return D.cobek.filter(c=>c.items && this.key(c.customer)===key).sort((a,b)=>(b.id||0)-(a.id||0));
},
aggregate(){
const map={};
D.cobek.forEach(c=>{
if(!c.items) return;
const key=this.key(c.customer);
if(!key) return;
if(!map[key]) map[key]={key,name:(c.customer&&c.customer.name)||'(Tanpa nama)',phone:(c.customer&&c.customer.phone)||'',address:(c.customer&&c.customer.address)||'',orders:[],totalOmzet:0,totalProfit:0,totalPiutang:0};
map[key].orders.push(c);
map[key].totalOmzet+=c.total||0;
map[key].totalProfit+=c.profit||0;
const _outstanding=c.piutangLinkId?(D.piutang||[]).find(p=>p.id===c.piutangLinkId&&!p.lunas):null;
if(_outstanding)map[key].totalPiutang+=Math.max(0,Number(_outstanding.nilai)||0);
if(c.customer&&c.customer.name) map[key].name=c.customer.name;
if(c.customer&&c.customer.phone) map[key].phone=c.customer.phone;
});
return Object.values(map).sort((a,b)=>b.orders.length-a.orders.length || b.totalOmzet-a.totalOmzet);
},
onInputChange(){
const name=document.getElementById('oCustName').value.trim();
const phone=document.getElementById('oCustPhone').value.trim();
const hintEl=document.getElementById('oCustHint');
if(!hintEl) return;
if(!name && !phone){hintEl.style.display='none';hintEl.innerHTML='';return;}
const orders=this.getOrders({name,phone});
if(!orders.length){hintEl.style.display='none';hintEl.innerHTML='';return;}
const isLangganan=orders.length>=3;
const lastOrder=orders[0];
const lastItemsTxt=lastOrder.items.map(i=>i.name+' @'+fmtFull(i.harga)).join(', ');
hintEl.style.display='block';
hintEl.innerHTML=`Pelanggan lama${isLangganan?' <span class="langganan-badge">Langganan</span>':''} — sudah order ${orders.length}x.<br>Terakhir (${lastOrder.date}): ${escapeHtml(lastItemsTxt)} · total ${fmtFull(lastOrder.total)}`;
},
renderList(){
const el=document.getElementById('customerList');
if(!el) return;
const _q=(document.getElementById('customerSearch')?.value||'').trim().toLowerCase();const list=this.aggregate().filter(c=>!_q||[c.name,c.phone,c.address].filter(Boolean).join(' ').toLowerCase().includes(_q));
if(!list.length){el.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-people"/></svg></div><div class="empty-text">Belum ada data pelanggan</div></div>';return;}
const CUSTOMER_SHOW_LIMIT=40;
const visible=list.slice(0,CUSTOMER_SHOW_LIMIT);
el.innerHTML=visible.map(c=>`
      <div class="customer-card" data-action="openCustomerDetail" data-args="${escapeHtml(JSON.stringify([c.key]))}">
        <div class="u-flex u-jcb u-aifs">
          <div>
            <div class="u-fw700 u-fs14">${escapeHtml(c.name)}${c.orders.length>=3?'<span class="langganan-badge">Langganan</span>':''}</div>
            <div class="u-fs12 u-t2 u-mt2">${c.phone?escapeHtml(c.phone)+' · ':''}${c.orders.length}x order</div>
          </div>
          <div class="u-tar">
            <div class="tx-amount green u-fs13">${fmt(c.totalOmzet)}</div>
            <div class="u-fs12 u-t2">untung ${fmt(c.totalProfit)}</div>${c.totalPiutang>0?`<div class="u-fs12 red">Sisa piutang ${fmt(c.totalPiutang)}</div>`:`<div class="u-fs12 u-t2">Piutang: lunas</div>`}
          </div>
        </div>
      </div>`).join('')+(list.length>CUSTOMER_SHOW_LIMIT?`<div class="u-tac u-fs12 u-t2" style="padding:8px 0">+${list.length-CUSTOMER_SHOW_LIMIT} pelanggan lain (urutan terbawah, order lebih jarang) tidak ditampilkan</div>`:'');
},
openDetail(key){
const list=this.aggregate();
const c=list.find(x=>x.key===key);
if(!c)return;
const orders=c.orders.sort((a,b)=>(b.id||0)-(a.id||0));
const itemPriceMap={};
orders.forEach(o=>{o.items.forEach(i=>{if(!itemPriceMap[i.name])itemPriceMap[i.name]=[];itemPriceMap[i.name].push({date:o.date,harga:i.harga});});});
const priceHistHTML=Object.entries(itemPriceMap).map(([name,prices])=>{
const rows=prices.slice(0,5).map(p=>`<span class="u-fs12 u-r8" style="display:inline-block;margin:2px 6px 2px 0;background:var(--surface3);padding:3px 8px">${p.date}: ${fmtFull(p.harga)}</span>`).join('');
const consistent=new Set(prices.map(p=>p.harga)).size===1;
return `<div class="u-mb8"><div class="u-fs12 u-fw700 u-mb4">${escapeHtml(name)} ${consistent?'<span class="u-cacc3 u-fs12">✓ harga konsisten</span>':'<span class="u-cacc4 u-fs12">⚠ harga berubah</span>'}</div>${rows}</div>`;
}).join('');
const orderListHTML=orders.map(o=>shopOrderRowHTML(o)).join('');
const waMsg=`Halo ${c.name}, terima kasih sudah jadi pelanggan Shop kami ya! 🙏`;
const waBtn=c.phone?`<button class="wa-btn" data-action="openWaShare" data-args="${escapeHtml(JSON.stringify([waMsg, c.phone]))}">💬 Chat WhatsApp</button>`:'';
const body=document.getElementById('customerDetailBody');
document.getElementById('customerDetailTitle').textContent=c.name+(c.orders.length>=3?' · Langganan':'');
body.innerHTML=`
      <div class="u-fs12 u-t2 u-mb10">${c.phone?escapeHtml(c.phone):'Tanpa no. HP'}${c.address?' · '+escapeHtml(c.address):''}</div>
      <div class="u-flex u-gap8" style="margin-bottom:14px">${waBtn}</div>
      <div class="card-title u-p0 u-mb8">Riwayat Harga per Produk <span class="card-collapse-toggle" id="custPriceHistCard-chev" data-action="toggleCardCollapse" data-args='["custPriceHistCard","$event"]' aria-label="Buka/tutup bagian">▾</span></div>
      <div class="card-collapse-body" id="custPriceHistCard-cbody">${priceHistHTML||'<div class="u-fs12t2">Belum ada data</div>'}</div>
      <div class="div"></div>
      <div class="card-title u-p0 u-mb8"><svg class="ico" aria-hidden="true"><use href="#i-list"/></svg> Semua Transaksi (${orders.length}x) <span class="card-collapse-toggle" id="custAllTxCard-chev" data-action="toggleCardCollapse" data-args='["custAllTxCard","$event"]' aria-label="Buka/tutup bagian">▾</span></div>
      <div class="card-collapse-body" id="custAllTxCard-cbody">${orderListHTML}</div>
    `;
applyOneCardCollapsePref('custPriceHistCard');
applyOneCardCollapsePref('custAllTxCard');
openModal('customerDetailModal');
},
_acList(){
const seen=new Set();const out=[];
for(let i=(D.cobek||[]).length-1;i>=0;i--){
const c=D.cobek[i].customer||{};
const name=(c.name||'').trim();
if(!name||seen.has(name.toLowerCase()))continue;
seen.add(name.toLowerCase());
out.push({name,phone:(c.phone||'').trim(),address:(c.address||'').trim()});
if(out.length>=50)break;
}
return out;
},
onFieldInput(field){
const idMap={name:'txShopSaleCustName',phone:'txShopSaleCustPhone',address:'txShopSaleCustAddr'};
const boxMap={name:'txShopSaleCustNameBox',phone:'txShopSaleCustPhoneBox',address:'txShopSaleCustAddrBox'};
const el=document.getElementById(idMap[field]);
const box=document.getElementById(boxMap[field]);
if(!el||!box)return;
const q=el.value.trim().toLowerCase();
const customers=this._acList();
const matches=(q?customers.filter(c=>(c[field]||'').toLowerCase().includes(q)):customers).slice(0,8);
if(!matches.length){box.style.display='none';box.innerHTML='';return;}
// FIX (audit autocomplete pelanggan Shop "tap 0 reaksi", CSP script-src-attr 'none'):
// onclick=/ontouchstart= inline diganti data-action/data-args supaya lolos CSP (lihat
// komentar lengkap di onTxCatInput(), modules/finance/transaksi.js).
box.innerHTML=matches.map(c=>{
const label=field==='name'?c.name:(field==='phone'?(c.phone||'(tanpa HP)')+' — '+c.name:(c.address||'(tanpa alamat)')+' — '+c.name);
return `<div class="suggest-item" data-action="selectShopCustomer" data-args="${escapeHtml(JSON.stringify([c.name,c.phone,c.address]))}">${escapeHtml(label)}</div>`;
}).join('');
box.style.display='block';
},
select(name,phone,address){
const nameEl=document.getElementById('txShopSaleCustName');
const phoneEl=document.getElementById('txShopSaleCustPhone');
const addrEl=document.getElementById('txShopSaleCustAddr');
if(nameEl)nameEl.value=name;
if(phoneEl)phoneEl.value=phone;
if(addrEl)addrEl.value=address;
['txShopSaleCustNameBox','txShopSaleCustPhoneBox','txShopSaleCustAddrBox'].forEach(hideSuggestBox);
}
};

// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 4/6: orkestrator "rencana pengiriman pintar"
// utk order Shop — menjembatani data Produsen (D.produsen, rute Etape 1
// tersimpan, lihat OngkirCalc.prefillFromProdusen() di cobek-pricing.js) &
// produk (D.products) ke LogisticsService (Sesi 3) & AIService (Sesi 2).
// Lihat RENCANA-SESI-RINGKAS.md untuk peta 6 sesi. PURE/read-only seperti
// fungsi Sesi 4 lain di cobek-pricing.js — TIDAK PERNAH memanggil save()
// atau menulis ke D/AIStore. PENTING (masih "senyap"): tidak ada UI/tombol
// baru, tidak ada wiring otomatis — baru "hidup" kalau dipanggil eksplisit
// (Sesi 6).
// ---------------------------------------------------------------------------

// calculateSmartDelivery({productId, qty, produsenId, kmKonsumen,
// biayaPerKmKonsumen, metode, vehicleId, marginPct}) — satu panggilan buat
// dapat rencana pengiriman lengkap (rute+BBM+harga+profit) utk 1 produk,
// dgn km/biaya Etape 1 diambil OTOMATIS dari preferensi Produsen kalau ada
// (D.produsen[].jarakKm/biayaPerKm) — pemanggil cuma wajib kasih Etape 2
// (kmKonsumen/biayaPerKmKonsumen) kalau metode "antar". modal utk rekomendasi
// harga diambil dari product.hargaBeli, transport otomatis dari hasil
// route (lihat LogisticsEngine.plan()).
function calculateSmartDelivery({
  productId, qty, produsenId, kmKonsumen, biayaPerKmKonsumen,
  metode, vehicleId, marginPct,
} = {}) {
  if (typeof LogisticsService === 'undefined' || typeof LogisticsEngine === 'undefined') {
    return { ok: false, reason: 'LogisticsService/LogisticsEngine belum dimuat' };
  }
  const product = (D.products || []).find((p) => p.id === productId);
  if (!product) return { ok: false, reason: 'Produk tidak ditemukan' };
  const produsen = produsenId ? (D.produsen || []).find((pr) => pr.id === produsenId) : null;
  const kmProdusen = produsen && produsen.jarakKm > 0 ? produsen.jarakKm : 0;
  const biayaPerKmProdusen = produsen && produsen.biayaPerKm > 0 ? produsen.biayaPerKm : 0;
  const pcs = Math.max(0, parseFloat(qty) || 0);
  // capacityPerTrip SENGAJA tidak dikasih ke plan() (kapasitas kendaraan
  // belum ada datanya di sini) -> LogisticsEngine.plan() otomatis skip
  // bagian `load` (lihat catatan di plan()); pakai calculateVehicleCapacity()
  // di cobek-pricing.js terpisah kalau butuh hitung rit.
  // Tahap 7 (Generic Shop Engine, Pricing & Inventory Integration): modal
  // dibaca lewat PricingService.getCost() kalau dimuat — guard typeof +
  // fallback product.hargaBeli langsung (perilaku asli).
  const modalCost = (typeof PricingService !== 'undefined') ? PricingService.getCost(product) : product.hargaBeli;
  const plan = LogisticsEngine.plan({
    kmProdusen, biayaPerKmProdusen, kmKonsumen, biayaPerKmKonsumen,
    metode, pcs, vehicleId, modal: modalCost, marginPct,
  });
  const profit = (typeof calculateProfit === 'function')
    ? calculateProfit({ productId, qty: pcs, deliveryPlan: plan })
    : null;
  return {
    ok: true,
    productId,
    productName: product.name,
    produsenId: produsenId || null,
    plan,
    profit,
    summary: LogisticsService.formatSummary(plan),
  };
}

// requestAIRecommendation({productId, qty, produsenId, kmKonsumen,
// biayaPerKmKonsumen, metode, vehicleId, marginPct}) — bangun rencana lewat
// calculateSmartDelivery() di atas, lalu rangkai jadi prompt siap-pakai
// lewat AIService.buildPrompt() (Sesi 2). Kalau D.profile.apiKey sudah
// diisi, prompt itu langsung dikirim ke AI (pola sama dgn
// PriceReko.checkMarketAI() di cobek-pricing.js) supaya user dapat
// rekomendasi bahasa natural; kalau belum, function ini tetap balikin
// prompt-nya (aiText:null) supaya tetap berguna tanpa memaksa isi API Key
// dulu. TIDAK PERNAH menulis ke D/AIStore (wiring beneran baru Sesi 6) —
// murni baca + maksimal 1x panggilan API kalau API Key ada.
async function requestAIRecommendation({
  productId, qty, produsenId, kmKonsumen, biayaPerKmKonsumen,
  metode, vehicleId, marginPct,
} = {}) {
  const delivery = calculateSmartDelivery({
    productId, qty, produsenId, kmKonsumen, biayaPerKmKonsumen, metode, vehicleId, marginPct,
  });
  if (!delivery.ok) return delivery;
  const prompt = (typeof AIService !== 'undefined')
    ? await AIService.buildPrompt('rekomendasi-pengiriman', {
      produk: delivery.productName,
      qty,
      ringkasan: delivery.summary,
    })
    : null;
  const apiKey = D.profile && D.profile.apiKey;
  if (!apiKey || typeof callAIProviderRaw !== 'function' || !prompt) {
    return Object.assign({}, delivery, {
      prompt, aiText: null, aiOk: false, aiReason: !apiKey ? 'Belum ada API Key' : 'Prompt/AI belum siap',
    });
  }
  try {
    const r = await callAIProviderRaw(
      'Kamu asisten logistik & harga utk toko ritel kecil. Jawab ringkas & actionable dalam Bahasa Indonesia berdasarkan data yang diberikan.',
      [{ role: 'user', content: prompt }],
      { maxTokens: 512 },
    );
    if (!r.ok) {
      return Object.assign({}, delivery, { prompt, aiText: null, aiOk: false, aiReason: r.errMsg || 'Gagal hubungi AI' });
    }
    return Object.assign({}, delivery, { prompt, aiText: r.text, aiOk: true, aiReason: null });
  } catch (e) {
    return Object.assign({}, delivery, { prompt, aiText: null, aiOk: false, aiReason: String((e && e.message) || e) });
  }
}

