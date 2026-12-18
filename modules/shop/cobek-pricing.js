// cobek-pricing.js — Domain Shop bagian rekomendasi harga & ongkir: PriceReko (kalkulator
// Dipindah ke modules/shop/cobek-pricing.js (Sesi 10 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// harga jual AI), OngkirCalc (kalkulator ongkos kirim), PriceRekoWidget & StockRekoWidget
// (widget dashboard rule-based). Bagian ke-2 dari 5 hasil pemecahan cobek.js — lihat catatan
// urutan load di cobek-etalase.js.

const PriceReko={
_result:0,
_marketMin:null,
_marketMax:null,
reset(){
this._result=0;this._marketMin=null;this._marketMax=null;
const panel=document.getElementById('priceRekoPanel');
if(panel)panel.classList.add('u-dnone');
const t=document.getElementById('prkTransport'); if(t)t.value='';
const m=document.getElementById('prkMargin'); if(m)m.value='';
const r=document.getElementById('prkResult'); if(r)r.textContent='Rp 0';
const b=document.getElementById('prkBreakdown'); if(b)b.textContent='';
const info=document.getElementById('prkMarketInfo'); if(info)info.textContent='';
},
toggle(){
const panel=document.getElementById('priceRekoPanel');
if(!panel)return;
const willOpen=panel.classList.contains('u-dnone');
panel.classList.toggle('u-dnone');
if(willOpen){this.prefill();this.calc();}
},
prefill(){
const marginEl=document.getElementById('prkMargin');
const kategoriName=(document.getElementById('pKategori')?.value||'').trim();
const kat=kategoriName?D.cobekKategori.find(k=>k.name.toLowerCase()===kategoriName.toLowerCase()):null;
const sejenis=kat?D.products.filter(p=>p.kategoriId===kat.id&&p.hargaBeli>0&&p.hargaJual>0):[];
let avgMargin=50;
if(sejenis.length){
const margins=sejenis.map(p=>((p.hargaJual-p.hargaBeli)/p.hargaBeli)*100).filter(m=>isFinite(m)&&m>0);
if(margins.length)avgMargin=Math.round(margins.reduce((a,b)=>a+b,0)/margins.length);
}
if(marginEl&&!marginEl.value)marginEl.value=avgMargin;
const info=document.getElementById('prkMarketInfo');
if(info&&!this._marketMin){
info.textContent=sejenis.length?`📊 ${sejenis.length} produk sejenis (${kategoriName}) dijual ${fmt(Math.min(...sejenis.map(p=>p.hargaJual)))}–${fmt(Math.max(...sejenis.map(p=>p.hargaJual)))}, rata-rata margin ${avgMargin}%.`:'';
}
},
autoFillTransport(){
const recent=(D.bbmLogs||[]).filter(b=>b.liter>0&&b.harga>0).slice(-10);
if(!recent.length){toast('⚠️ Belum ada catatan BBM yang bisa dipakai utk estimasi');return;}
const avgHarga=recent.reduce((s,b)=>s+b.harga,0)/recent.length;
const el=document.getElementById('prkTransport');
if(el)el.value=Math.round(avgHarga);
this.calc();
toast(`✅ Diisi dari rata-rata harga BBM/liter: ${fmtFull(Math.round(avgHarga))} — anggap 1 kali isi ≈ 1 kali angkut stok. Sesuaikan lagi kalau perlu, ini estimasi kasar.`,7000);
},
roundNice(v){
if(v<=0)return 0;
let step=500;
if(v>=1000000)step=50000;
else if(v>=100000)step=5000;
else if(v>=20000)step=1000;
return Math.round(v/step)*step;
},
calc(){
const modal=parseFloat(document.getElementById('pBeli')?.value)||0;
const transport=parseFloat(document.getElementById('prkTransport')?.value)||0;
const marginPct=parseFloat(document.getElementById('prkMargin')?.value)||0;
const base=modal+transport;
const result=this.roundNice(base*(1+marginPct/100));
this._result=result;
const resEl=document.getElementById('prkResult');
if(resEl)resEl.textContent=fmtFull(result);
const bdEl=document.getElementById('prkBreakdown');
if(bdEl)bdEl.textContent=base>0?`Modal ${fmt(modal)} + Transport ${fmt(transport)} = ${fmt(base)} × ${(1+marginPct/100).toFixed(2)} (margin ${marginPct||0}%)`:'Isi Harga Beli dulu di atas';
return result;
},
async checkMarketAI(){
const name=(document.getElementById('pName')?.value||'').trim();
if(!name){toast('⚠️ Isi nama produk dulu di atas');return;}
const apiKey=D.profile.apiKey;
const provider=D.profile.apiProvider||'claude';
if(!apiKey){toast('⚠️ Belum ada API Key. Isi dulu di Pengaturan → AI Asisten.');return;}
const info=document.getElementById('prkMarketInfo');
if(info)info.textContent='🔍 Mencari kisaran harga pasar via web search... (bisa 10-30 detik)';
// lint-ok-no-escape: sysPrompt ini teks prompt yang dikirim ke API AI (bukan di-render ke innerHTML), jadi tidak butuh escapeHtml(); "<angka ...>" di isi prompt cuma notasi placeholder JSON, bukan tag HTML sungguhan
const sysPrompt=`Kamu asisten riset harga pasar Indonesia. Cari kisaran HARGA JUAL ECERAN wajar (bukan harga grosir/pabrik) utk produk berikut lewat web search: "${name}". Balas HANYA JSON valid (tanpa teks lain, tanpa markdown fence):
{"hargaPasar":{"min": <angka Rp, atau null kalau tidak ketemu>, "max": <angka Rp, atau null>, "source":"<sumber & rincian singkat>"}}
Kalau tidak ketemu/tidak yakin, isi min & max dengan null dan jelaskan di source. JANGAN mengarang angka.`;
try{
const r=await callAIProviderRaw(sysPrompt,[{role:'user',content:'Cari kisaran harga jual pasar sesuai format JSON yang diminta.'}],{maxTokens:1024,webSearch:true});
if(!r.ok){
const label=provider==='gemini'?'Gemini':'Claude';
toast('❌ Gagal hubungi '+label+': '+(r.errMsg||'error tidak diketahui'));
if(info)info.textContent='';
return;
}
const textOut=r.text;
const parsed=RefAI._parseJSON(textOut);
const item=parsed&&parsed.hargaPasar;
if(!item||item.min===null||item.min===undefined||!isFinite(Number(item.min))||Number(item.min)<=0){
if(info)info.textContent='⚠️ AI tidak menemukan harga pasar yang cukup yakin utk produk ini'+(item&&item.source?': '+item.source:'')+'.';
return;
}
const min=Math.round(Number(item.min)),max=isFinite(Number(item.max))&&Number(item.max)>0?Math.round(Number(item.max)):min;
this._marketMin=min;this._marketMax=max;
if(info)info.textContent=`📊 Harga pasar sejenis (via AI): ${fmt(min)}–${fmt(max)} · 📌 ${item.source||'sumber tidak disebutkan'}. Cek ulang ke toko/marketplace ya, ini estimasi AI.`;
}catch(e){
if(info)info.textContent='⚠️ Gagal cek: '+(e.message||String(e));
}
},
apply(){
const result=this.calc();
if(!result){toast('⚠️ Isi Harga Beli/Modal dulu sebelum pakai rekomendasi');return;}
document.getElementById('pJual').value=result;
const resellerEl=document.getElementById('pReseller');
if(resellerEl&&!resellerEl.value){
const modal=parseFloat(document.getElementById('pBeli')?.value)||0;
const transport=parseFloat(document.getElementById('prkTransport')?.value)||0;
const marginPct=parseFloat(document.getElementById('prkMargin')?.value)||0;
const resellerMargin=marginPct*0.6;
resellerEl.value=this.roundNice((modal+transport)*(1+resellerMargin/100));
}
toast('✅ Harga Jual (& Reseller kalau kosong) terisi dari rekomendasi');
}
};
if (typeof PriceReko !== 'undefined') window.PriceReko = PriceReko;
// OngkirCalc — kalkulator biaya angkut berdasarkan jarak, dipakai buat isi "Biaya Transport/Unit"
// di panel PriceReko di atas (kw190-ongkir-jarak). Rute bisnis cobek: [Ambil ke Produsen] -> [Pekalongan]
// -> lalu opsional [Pekalongan -> Rumah Konsumen] kalau diantar, atau berhenti di Pekalongan kalau
// konsumen ambil sendiri. Formula per etape: (Ongkos/km × Jarak km PP) ÷ Jumlah pcs yang diangkut
// sekali jalan — makin banyak pcs dibawa dalam 1x jalan, makin murah ongkos per pcs-nya. Total biaya
// transport per pcs = jumlah semua etape yang dipakai (etape 2 di-skip kalau metode "ambil sendiri").
const OngkirCalc={
_metode:'antar',
_result:0,
// kw192-ongkir-produsen-pref: preferensi jarak & ongkos/km Etape 1 (Ambil ke Produsen) disimpan
// per Produsen (D.produsen[].jarakKm/biayaPerKm) supaya user tidak perlu isi ulang jarak yang sama
// tiap kali buka panel ini utk produk dari produsen yg sama — rute ke 1 produsen kan tetap sama.
// Etape 2 (Pekalongan->Rumah Konsumen) SENGAJA tidak disimpan krn beda-beda tiap order/konsumen.
getProdusenId(){
return document.getElementById('pProdusen')?.value||'';
},
prefillFromProdusen(){
const produsenId=this.getProdusenId();
const pr=produsenId?D.produsen.find(x=>x.id===produsenId):null;
const kmEl=document.getElementById('ongkirKmProdusen');
const biayaEl=document.getElementById('ongkirBiayaProdusen');
const hint=document.getElementById('ongkirProdusenPrefHint');
if(pr&&pr.jarakKm>0){
if(kmEl&&!kmEl.value)kmEl.value=pr.jarakKm;
if(biayaEl&&!biayaEl.value&&pr.biayaPerKm>0)biayaEl.value=pr.biayaPerKm;
if(hint)hint.textContent=`📍 Rute tersimpan utk ${pr.name}: ${pr.jarakKm} km${pr.biayaPerKm>0?' × '+fmt(pr.biayaPerKm)+'/km':''} — otomatis terisi, edit bebas kalau beda & simpan ulang kalau perlu.`;
} else if(hint){
hint.textContent=pr?`💡 Belum ada rute tersimpan utk ${pr.name} — isi jarak & ongkos di bawah, lalu "💾 Simpan" biar tidak perlu isi ulang lain kali.`:'';
}
},
saveProdusenPref(){
const produsenId=this.getProdusenId();
if(!produsenId){toast('⚠️ Pilih Produsen dulu di atas (bukan "Tanpa produsen")');return;}
const pr=D.produsen.find(x=>x.id===produsenId);
if(!pr){toast('⚠️ Produsen tidak ditemukan');return;}
const km=parseFloat(document.getElementById('ongkirKmProdusen')?.value)||0;
const biaya=parseFloat(document.getElementById('ongkirBiayaProdusen')?.value)||0;
if(km<=0){toast('⚠️ Isi Jarak (km) Etape 1 dulu sebelum disimpan');return;}
// Modul 7 — mutasi rute tetap produsen dialihkan ke
// SupplierStore.mutateSetRoute() (guard typeof + fallback mentah lama).
if(typeof SupplierStore!=='undefined')SupplierStore.mutateSetRoute(pr,km,biaya);
else{pr.jarakKm=km;pr.biayaPerKm=biaya;}
save();
this.prefillFromProdusen();
toast(`✅ Rute ke ${pr.name} disimpan (${km} km${biaya>0?' × '+fmt(biaya)+'/km':''}) — otomatis terisi lain kali`);
},
leg(biayaPerKm,jarakKm,pcs){
const rp=parseFloat(biayaPerKm)||0;
const km=parseFloat(jarakKm)||0;
const n=parseFloat(pcs)||0;
if(n<=0)return 0;
return(rp*km)/n;
},
toggle(){
const panel=document.getElementById('ongkirCalcPanel');
if(!panel)return;
const willOpen=panel.classList.contains('u-dnone');
panel.classList.toggle('u-dnone');
if(willOpen){this.prefillFromProdusen();this.calc();}
},
setMetode(metode,el){
this._metode=metode;
document.querySelectorAll('#ongkirMetodeToggle .chip-btn').forEach(b=>b.classList.remove('active'));
if(el)el.classList.add('active');
const etape2=document.getElementById('ongkirEtape2Fields');
if(etape2)etape2.style.opacity=metode==='ambil'?'0.4':'1';
const kmEl=document.getElementById('ongkirKmKonsumen'),biayaEl=document.getElementById('ongkirBiayaKonsumen');
if(kmEl)kmEl.disabled=metode==='ambil';
if(biayaEl)biayaEl.disabled=metode==='ambil';
this.calc();
},
calc(){
const pcs=parseFloat(document.getElementById('ongkirPcs')?.value)||0;
const kmProdusen=document.getElementById('ongkirKmProdusen')?.value;
const biayaProdusen=document.getElementById('ongkirBiayaProdusen')?.value;
const kmKonsumen=document.getElementById('ongkirKmKonsumen')?.value;
const biayaKonsumen=document.getElementById('ongkirBiayaKonsumen')?.value;
const legProdusen=this.leg(biayaProdusen,kmProdusen,pcs);
const legKonsumen=this._metode==='antar'?this.leg(biayaKonsumen,kmKonsumen,pcs):0;
const total=legProdusen+legKonsumen;
this._result=total;
const resEl=document.getElementById('ongkirResult');
if(resEl)resEl.textContent=fmtFull(Math.round(total));
const bdEl=document.getElementById('ongkirBreakdown');
if(bdEl){
if(pcs<=0){bdEl.textContent='Isi jumlah pcs yang diangkut dulu';}
else{
const parts=[`Ambil-Produsen ${fmt(Math.round(legProdusen))}/pcs`];
if(this._metode==='antar')parts.push(`Pekalongan-Rumah ${fmt(Math.round(legKonsumen))}/pcs`);
bdEl.textContent=parts.join(' + ')+` (÷ ${pcs} pcs sekali jalan)`;
}
}
return total;
},
applyToTransport(){
const total=this.calc();
if(!total){toast('⚠️ Isi jarak, ongkos/km, & jumlah pcs dulu');return;}
const rounded=Math.round(total/100)*100;
const t=document.getElementById('prkTransport');
if(t)t.value=rounded;
PriceReko.calc();
toast(`✅ Biaya Transport/Unit diisi ${fmtFull(rounded)} dari hitungan jarak`);
},
// autoFillBiaya — "🔄 Isi dari rata-rata BBM" versi OngkirCalc (kw191-ongkir-jarak). Beda dari
// PriceReko.autoFillTransport() (yg cuma pakai harga/liter mentah sbg tebakan kasar): di sini dihitung
// SUNGGUHAN dari konsumsi BBM kendaraan (km/liter, lihat estimateRpPerKm() di
// tukang-absensi.js) supaya Ongkos/km lebih akurat drpd isi manual tebak-tebak.
// Isi KEDUA field Ongkos/km (Etape 1 & 2) sekaligus krn nilainya sama (ongkos per km kendaraan yg
// dipakai, terlepas dari etape mana) -- field jarak & jumlah pcs TETAP harus diisi manual krn beda2
// per order.
async autoFillBiaya(){
const vehicles=D.vehicles||[];
if(!vehicles.length){toast('⚠️ Belum ada data kendaraan di Catatan Mobil');return;}
let vehicleId;
if(vehicles.length===1){
vehicleId=vehicles[0].id;
}else{
const idx=await showChoiceModal({title:'Pakai Kendaraan Mana?',message:'Pilih kendaraan yg dipakai buat angkut barang, biar Ongkos/km dihitung dari konsumsi BBM kendaraan itu.',choices:vehicles.map(v=>({label:`${v.emoji} ${v.name}`}))});
if(idx===null)return;
vehicleId=vehicles[idx].id;
}
const veh=vehicles.find(v=>v.id===vehicleId);
const est=(typeof estimateRpPerKm==='function')?estimateRpPerKm(vehicleId):null;
if(!est){toast(`⚠️ Data BBM ${veh?veh.name:'kendaraan ini'} belum cukup (butuh min. 2 catatan "Isi Full Tank" dgn KM naik) — isi manual dulu ya`,6000);return;}
const rounded=Math.round(est.rpPerKm);
const p=document.getElementById('ongkirBiayaProdusen');
const k=document.getElementById('ongkirBiayaKonsumen');
if(p)p.value=rounded;
if(k)k.value=rounded;
this.calc();
const kmPerLiterStr=est.kmPerLiter.toFixed(1);
toast(`✅ Ongkos/km diisi ${fmtFull(rounded)} dari konsumsi ${veh?veh.name:''} (≈${kmPerLiterStr} km/liter, harga BBM ${fmtFull(Math.round(est.avgHarga))}/liter)`,7000);
}
};
if (typeof OngkirCalc !== 'undefined') window.OngkirCalc = OngkirCalc;
// PriceRekoWidget — widget dashboard "🤖 Rekomendasi Harga Jual AI" di tab Etalase (kartu di atas
// daftar produk). Beda dari PriceReko di atas (yang manual, per-produk, di dalam productModal):
// widget ini SCAN OTOMATIS semua produk yang sudah punya Harga Beli & Harga Jual, bandingkan Harga
// Jual sekarang dengan estimasi rule-based (margin rata-rata produk sejenis sekategori + rata-rata
// biaya transport dari BBM terakhir — formula sama seperti PriceReko.calc), lalu tandai produk yang
// harganya menyimpang >=THRESHOLD_PCT dari estimasi (kemahalan ATAU kemurahan).
// SENGAJA TIDAK memanggil AI/web search (gratis & instan, jalan tiap render tanpa kuota/API key) —
// kalau mau verifikasi ke harga pasar sungguhan, tombol "🔍" di tiap baris membuka productModal
// produk itu & otomatis buka panel PriceReko yang sudah ada, tinggal tap "🔍 Cek Harga Pasar via AI".
const PriceRekoWidget={
THRESHOLD_PCT:15,
// selfProducts() (S260, Business AI Ownership Sync) — SSOT: D.products yang
// sudah difilter isProductOwnershipSelf() (helper SSOT dari cobek-etalase.js,
// dimuat sebelum file ini di build.js — lihat catatan urutan di atas file).
// Dipakai di SEMUA titik widget ini yang men-scan/menghitung dari D.products
// (avgMarginForKategori/scan/render/applyBulk) supaya Rekomendasi Harga Jual
// AI konsisten: HANYA produk ownership SELF yang dianalisa/direkomendasikan,
// sama seperti Etalase.totalModalStok()/totalNilaiJualStok() (S259) & kartu
// Etalase lain. Guard typeof: fallback anggap semua SELF kalau
// isProductOwnershipSelf belum dimuat (pola sama guard lain di file ini).
selfProducts(){
const selfFilter=(typeof isProductOwnershipSelf==='function')?isProductOwnershipSelf:(()=>true);
return(D.products||[]).filter(selfFilter);
},
avgTransport(){
// R7 #107: harga BBM per liter bukan ongkos angkut per unit produk; biaya transport harus diisi manual.
return 0;
},
avgMarginForKategori(kategoriId,excludeId){
const sejenis=this.selfProducts().filter(p=>p.kategoriId===kategoriId&&p.id!==excludeId&&p.hargaBeli>0&&p.hargaJual>0);
if(!sejenis.length)return 50;
const margins=sejenis.map(p=>((p.hargaJual-p.hargaBeli)/p.hargaBeli)*100).filter(m=>isFinite(m)&&m>0);
if(!margins.length)return 50;
return margins.reduce((a,b)=>a+b,0)/margins.length;
},
// avgMarginForPair (kw206-cobek-size-pairing) — versi avgMarginForKategori yg dipersempit ke produk
// PASANGAN UKURAN yg sama (lihat Etalase.pairKey), dipakai lebih dulu di recommend() sebelum fallback
// ke avgMarginForKategori (kategoriId D.cobekKategori itu tier Kecil/Sedang/Besar, kurang relevan
// dibanding produk dgn bentuk & bracket ukuran yg persis sama). Balikin null (bukan fallback 50) kalau
// produk ini tidak punya pairKey (mis. kategori alu/muntu) atau tidak ada pasangan dgn data harga.
// S260: siblings JUGA disaring ke ownership SELF saja (Etalase.pairSiblings sendiri TIDAK diubah —
// dipakai juga oleh fitur merge/pairing manual yang memang perlu lihat semua produk terkait terlepas
// dari ownership — filter SELF ditambahkan di sini saja, titik pemakaian utk baseline margin AI).
avgMarginForPair(product){
const selfFilter=(typeof isProductOwnershipSelf==='function')?isProductOwnershipSelf:(()=>true);
const siblings=Etalase.pairSiblings(product).filter(selfFilter).filter(p=>p.hargaBeli>0&&p.hargaJual>0);
if(!siblings.length)return null;
const margins=siblings.map(p=>((p.hargaJual-p.hargaBeli)/p.hargaBeli)*100).filter(m=>isFinite(m)&&m>0);
if(!margins.length)return null;
return margins.reduce((a,b)=>a+b,0)/margins.length;
},
recommend(p){
const transport=this.avgTransport();
const marginPct=this.avgMarginForPair(p)??this.avgMarginForKategori(p.kategoriId,p.id);
const base=(p.hargaBeli||0)+transport;
return PriceReko.roundNice(base*(1+marginPct/100));
},
// checkOne(p) — versi per-produk dari scan(), dipakai bareng di sini (Etalase) & di titik jual
// (Kasir/Order, lihat kasir.js & Order.renderItems di bawah) supaya SATU rumus rekomendasi yg
// sama dipakai konsisten di semua tempat, bukan reimplementasi terpisah. Balikin null kalau
// produk belum punya Harga Beli/Jual, atau kalau selisihnya masih di bawah THRESHOLD_PCT.
checkOne(p){
if(!p||!(p.hargaBeli>0)||!(p.hargaJual>0))return null;
const reko=this.recommend(p);
if(!(reko>0))return null;
const diffPct=((p.hargaJual-reko)/reko)*100;
if(Math.abs(diffPct)<this.THRESHOLD_PCT)return null;
return{reko,diffPct};
},
// scan() (S260: pakai selfProducts() bukan D.products langsung) — widget "Rekomendasi Harga Jual
// AI" HANYA menandai produk ownership SELF, konsisten dgn Restock/Purchase/Modal Stok.
scan(){
return this.selfProducts().map(p=>{
const chk=this.checkOne(p);
return chk?{product:p,reko:chk.reko,diffPct:chk.diffPct}:null;
}).filter(Boolean)
.sort((a,b)=>Math.abs(b.diffPct)-Math.abs(a.diffPct));
},
render(){
const card=document.getElementById('priceRekoWidgetCard');
const list=document.getElementById('priceRekoWidgetList');
const bulkT=document.getElementById('priceRekoBulkTransport');
const bulkM=document.getElementById('priceRekoBulkMargin');
const countEl=document.getElementById('priceRekoWidgetCount');
if(!card||!list)return;
const flagged=this.scan();
// targets = SEMUA produk ownership SELF dgn Harga Beli terisi (S260: selfProducts(), bukan cuma
// yg ditandai flagged) — dipakai count tombol bulk & syarat tampil kartu (kartu ini juga jadi
// rumah tombol bulk apply, jadi tetap tampil selama ada minimal 1 produk SELF yg bisa dihitung,
// walau kebetulan tidak ada yg lagi menyimpang)
const targets=this.selfProducts().filter(p=>p.hargaBeli>0);
if(!flagged.length&&!targets.length){card.style.display='none';list.innerHTML='';return;}
card.style.display='';
if(bulkT&&!bulkT.value)bulkT.value=Math.round(this.avgTransport());
if(bulkM&&!bulkM.value){
const withMargin=targets.filter(p=>p.hargaJual>0);
const margins=withMargin.map(p=>((p.hargaJual-p.hargaBeli)/p.hargaBeli)*100).filter(m=>isFinite(m)&&m>0);
bulkM.value=margins.length?Math.round(margins.reduce((a,b)=>a+b,0)/margins.length):50;
}
if(countEl)countEl.textContent=targets.length;
list.innerHTML=flagged.length?flagged.map(({product,reko,diffPct})=>{
const under=diffPct<0;
const badgeColor=under?'var(--accent2)':'var(--accent4)';
const badgeText=under?`⬇️ ${Math.abs(Math.round(diffPct))}% di bawah estimasi`:`⬆️ ${Math.round(diffPct)}% di atas estimasi`;
return`<div class="tx-item">
        <div class="tx-icon u-bgaccsoft"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></div>
        <div class="tx-info"><div class="tx-name">${escapeHtml(product.name)}</div>
          <div class="tx-meta">Sekarang ${fmt(product.hargaJual)} → Estimasi ${fmt(reko)}</div>
          <div class="tx-meta u-mt2" style="color:${badgeColor};font-weight:700">${badgeText}</div>
        </div>
        <button class="tx-del u-bgaccsoft u-cacc" style="margin-right:6px" data-action="applyPriceRekoWidgetOne" data-args="${escapeHtml(JSON.stringify([product.id]))}" aria-label="Terapkan">✅</button>
        <button class="tx-del" data-action="openPriceRekoWidgetDetail" data-args="${escapeHtml(JSON.stringify([product.id]))}" aria-label="Detail">🔍</button>
      </div>`;
}).join(''):'<div class="u-fs12 u-t2 u-tac" style="padding:10px 0">✅ Tidak ada produk yang harganya menyimpang dari estimasi rule-based saat ini.</div>';
},
async applyOne(productId){
const idx=(D.products||[]).findIndex(p=>p.id===productId);
if(idx<0)return;
const p=D.products[idx];
const reko=this.recommend(p);
if(!reko){toast('⚠️ Tidak bisa hitung estimasi (isi dulu Harga Beli)');return;}
if(!await askConfirm(`Ubah Harga Jual "${p.name}" dari ${fmt(p.hargaJual)} jadi ${fmt(reko)}?`))return;
if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(p,'hargaJual',reko);else p.hargaJual=reko;
save();this.render();renderProductList();
// Sesi C-lanjutan (5 titik sisa Shop/Cobek, §7 Sesi C): titik #2 "price
// reko apply" — 1 emit per aksi terapkan (satuan), pola sama Etalase.
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"price-reko",action:"apply-one",productId:p.id,name:p.name,hargaJual:reko});
toast(`✅ Harga Jual "${p.name}" diperbarui ke ${fmtFull(reko)}`);
},
// applyBulk() — hitung ulang Harga Jual SEMUA produk ownership SELF (yg Harga Beli-nya terisi)
// sekaligus, pakai rumus PriceReko yg sama (Harga Beli + Transport) × (1 + Target Margin%), tapi
// Transport & Margin-nya SATU angka yg diisi manual di sini (bukan rata-rata per-kategori kayak
// recommend()/scan() di atas) — jadi hasilnya konsisten sesuai kebijakan harga yg mau dipakai,
// bukan cuma produk yg "menyimpang". S260: pakai selfProducts() supaya bulk apply TIDAK menimpa
// Harga Jual produk INVESTOR/CUSTOMER/THIRD_PARTY/FAMILY (bukan milik sendiri, bukan keputusan
// harga AI ini yang mengatur), konsisten dgn targets di render() & scan().
async applyBulk(){
const transportEl=document.getElementById('priceRekoBulkTransport');
const marginEl=document.getElementById('priceRekoBulkMargin');
const transport=Math.max(0,Number(transportEl?.value)||0);
const margin=Number(marginEl?.value);
if(!Number.isFinite(margin)||margin<=0||margin>200){toast('⚠️ Target margin harus lebih dari 0 sampai maksimal 200%');return;}
const targets=this.selfProducts().filter(p=>p.hargaBeli>0);
if(!targets.length){toast('⚠️ Belum ada produk dengan Harga Beli terisi');return;}
const preview=targets.slice(0,5).map(p=>p.name+': '+fmtFull(p.hargaJual||0)+' → '+fmtFull(PriceReko.roundNice((p.hargaBeli+transport)*(1+margin/100)))).join('\n');
if(!await askConfirm(`Pratinjau perubahan (maks. 5 dari ${targets.length} produk):\n${preview}\nRumus: (Harga Beli + Transport ${fmtFull(transport)}) × (1 + Margin ${margin}%). Harga Jual lama akan ditimpa.`,{okText:'Ya, Terapkan ke Semua'}))return;
targets.forEach(p=>{const newHargaJual=PriceReko.roundNice((p.hargaBeli+transport)*(1+margin/100));if(typeof ProductRepository!=='undefined')ProductRepository.mutateSetPrice(p,'hargaJual',newHargaJual);else p.hargaJual=newHargaJual;});
save();this.render();renderProductList();
// Sesi C-lanjutan (§7 Sesi C): titik #2 "price reko apply" — 1 emit
// menutupi seluruh batch (pola sama _saveBillInner()), bukan per-produk.
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"price-reko",action:"apply-bulk",productIds:targets.map(p=>p.id),count:targets.length,transport,margin});
toast(`✅ Harga Jual ${targets.length} produk dihitung ulang sekaligus`);
},
openDetail(productId){
const idx=(D.products||[]).findIndex(p=>p.id===productId);
if(idx<0)return;
Etalase.openModal(idx);
// otomatis buka panel "Rekomendasi Harga Jual" yg sudah ada di productModal, biar tinggal tap
// "🔍 Cek Harga Pasar via AI" tanpa perlu cari-cari tombolnya lagi
setTimeout(()=>{const panel=document.getElementById('priceRekoPanel');if(panel&&panel.classList.contains('u-dnone'))PriceReko.toggle();},50);
}
};
if (typeof PriceRekoWidget !== 'undefined') window.PriceRekoWidget = PriceRekoWidget;
// StockRekoWidget — widget dashboard "📦 Rekomendasi Restock AI" di tab Etalase, di bawah
// PriceRekoWidget. Sama-sama rule-based & gratis (tanpa panggil AI/web search): hitung kecepatan
// jual tiap produk dari histori Penjualan Shop (D.cobek, LOOKBACK_DAYS terakhir), lalu bandingkan
// sisa stok dgn kecepatan itu buat estimasi "berapa hari lagi stok habis" & "berapa unit perlu
// ditambah supaya cukup utk COVER_DAYS ke depan". Produk tanpa histori penjualan tapi stoknya sudah
// ≤2 tetap ditandai (mode "belum cukup data") supaya tidak lolos dari perhatian.
const StockRekoWidget={
LOOKBACK_DAYS:30,
COVER_DAYS:30,
URGENT_DAYS:14,
soldQty(productId,days){
const since=new Date();since.setDate(since.getDate()-days);
let qty=0;
(D.cobek||[]).forEach(c=>{
if(!c.items)return;
const d=new Date(c.date);
if(isNaN(d)||d<since)return;
c.items.forEach(it=>{if(it.productId===productId)qty+=(it.qty||0);});
});
return qty;
},
// groupForScan (kw206-cobek-size-pairing) — kelompokkan D.products jadi unit-unit yg mau dianalisa:
// produk dgn pairKey sama (mis. "Lumpang 20cm" & "lumpang 19cm") digabung jadi SATU unit gabungan
// (stok & histori penjualan dijumlah) supaya estimasi "berapa hari lagi habis"/"saran tambah" tidak
// pecah jadi 2 angka kecil yg saling tidak nyambung padahal sama2 masuk bracket harga yg sama. Produk
// tanpa pairKey (termasuk kategori alu/muntu, sesuai instruksi user) tetap dianalisa satu-satu seperti
// semula.
// S260 (Business AI Ownership Sync): D.products disaring ke ownership SELF SAJA sebelum
// dikelompokkan — reuse isProductOwnershipSelf() (SSOT, cobek-etalase.js, dimuat sebelum file ini),
// guard typeof (fallback anggap semua SELF kalau belum dimuat). Ini titik SATU-SATUNYA yg perlu
// diubah supaya Restock Engine (scan() di bawah) & Purchase Engine (PurchaseEngine.restockPlan()/
// estimatedCost(), modules/shop/purchase-engine.js — konsumen scan() lewat InventoryEngine.
// restockScan()) otomatis ikut ownership-aware tanpa duplikasi filter di tempat lain.
groupForScan(){
const selfFilter=(typeof isProductOwnershipSelf==='function')?isProductOwnershipSelf:(()=>true);
const products=(D.products||[]).filter(selfFilter);
const groups=[];
const seen=new Set();
products.forEach(p=>{
if(seen.has(p.id))return;
const key=Etalase.pairKey(p);
if(!key){groups.push({members:[p],label:p.name,primary:p});seen.add(p.id);return;}
const members=products.filter(x=>Etalase.pairKey(x)===key);
members.forEach(m=>seen.add(m.id));
const primary=members.reduce((a,b)=>(b.stock||0)>(a.stock||0)?b:a,members[0]);
groups.push({members,label:Etalase.pairLabel(primary),primary});
});
return groups;
},
scan(){
return this.groupForScan().map(({members,label,primary})=>{
const stock=members.reduce((s,m)=>s+(m.stock||0),0);
const sold=members.reduce((s,m)=>s+this.soldQty(m.id,this.LOOKBACK_DAYS),0);
const velocity=sold/this.LOOKBACK_DAYS;
const hasHistory=sold>0;
const daysLeft=hasHistory?stock/velocity:(stock<=2?0:Infinity);
const restockQty=hasHistory?Math.max(0,Math.ceil(velocity*this.COVER_DAYS-stock)):(stock<=2?5:0);
const product=members.length>1?{...primary,name:label,stock}:primary;
return{product,members,sold,velocity,hasHistory,daysLeft,restockQty};
}).filter(x=>x.daysLeft<=this.URGENT_DAYS&&(x.hasHistory||x.product.stock<=2)&&shopRestockRelevan(x.product))
.sort((a,b)=>a.daysLeft-b.daysLeft);
},
render(){
const card=document.getElementById('stockRekoWidgetCard');
const list=document.getElementById('stockRekoWidgetList');
const applyAllBtn=document.getElementById('stockRekoWidgetApplyAll');
const countEl=document.getElementById('stockRekoWidgetCount');
if(!card||!list)return;
const flagged=this.scan();
const applicable=flagged.filter(x=>x.restockQty>0);
if(!flagged.length){card.style.display='none';list.innerHTML='';if(applyAllBtn)applyAllBtn.classList.add('u-dnone');return;}
card.style.display='';
if(applyAllBtn)applyAllBtn.classList.toggle('u-dnone',!applicable.length);
if(countEl)countEl.textContent=applicable.length;
list.innerHTML=flagged.map(({product,members,hasHistory,velocity,daysLeft,restockQty})=>{
const badgeText=hasHistory
?`⏳ Estimasi ~${Math.max(0,Math.round(daysLeft))} hari lagi habis (rata-rata jual ${(velocity*7).toFixed(1)}/minggu)`
:'⚠️ Stok menipis, belum cukup data histori penjualan';
const pairNote=members.length>1?` <span class="u-t2">(gabungan: ${members.map(m=>escapeHtml(m.name)).join(', ')})</span>`:'';
return`<div class="tx-item">
        <div class="tx-icon u-bgaccsoft">📦</div>
        <div class="tx-info"><div class="tx-name">${escapeHtml(product.name)}${pairNote}</div>
          <div class="tx-meta">Sisa stok: ${product.stock||0}${restockQty>0?` · Saran tambah ${restockQty} unit`:''}</div>
          <div class="tx-meta u-mt2" style="color:var(--accent2);font-weight:700">${badgeText}</div>
        </div>
        <button class="tx-del" data-action="openStockRekoWidgetDetail" data-args="${escapeHtml(JSON.stringify([product.id,restockQty]))}" aria-label="Detail">🔍</button>
      </div>`;
}).join('');
},
openDetail(productId,restockQty){
const idx=(D.products||[]).findIndex(p=>p.id===productId);
if(idx<0)return;
Etalase.openModal(idx);
// prefill kolom Stok dgn saran stok baru (stok sekarang + restockQty), user tetap pilih akun &
// bisa ubah angkanya sendiri sebelum simpan (sama seperti nambah stok manual biasa)
if(restockQty>0){
setTimeout(()=>{
const stockEl=document.getElementById('pStock');
if(stockEl)stockEl.value=(D.products[idx].stock||0)+restockQty;
},50);
}
},
// applyAll() — versi massal: langsung tambah stok SEMUA produk yang ditandai sesuai saran
// restockQty (bukan cuma prefill 1 produk lewat openDetail). TIDAK lewat productModal/akun
// (beda dari nambah stok manual biasa yang tercatat sbg pengeluaran) — murni update angka stok,
// jadi cocok dipakai pas baru terima barang & belum sempat catat pengeluarannya satu-satu.
async applyAll(){
const flagged=this.scan().filter(x=>x.restockQty>0);
if(!flagged.length){toast('⚠️ Tidak ada saran restock yang bisa diterapkan saat ini');return;}
const totalQty=flagged.reduce((s,x)=>s+x.restockQty,0);
if(!await askConfirm(`Tambah stok ${flagged.length} produk (total +${totalQty} unit) sesuai saran restock? Ini cuma update angka stok, TIDAK otomatis tercatat sbg pengeluaran — catat belanjanya terpisah kalau perlu.`,{okText:'Ya, Tambah Semua'}))return;
let count=0;
const _appliedProdukIdsSesiC=[];
flagged.forEach(({product,restockQty})=>{
const idx=(D.products||[]).findIndex(p=>p.id===product.id);
if(idx<0)return;
if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(D.products[idx],restockQty);else D.products[idx].stock=(D.products[idx].stock||0)+restockQty;
count++;
_appliedProdukIdsSesiC.push(D.products[idx].id);
});
save();this.render();renderProductList();
if(typeof ShopInsight!=='undefined')ShopInsight.render();
if(typeof BusinessFlowPresenter!=='undefined')BusinessFlowPresenter.renderTab();
// Sesi C-lanjutan (§7 Sesi C): titik #2 "stock reko apply" — 1 emit
// menutupi seluruh batch (pola sama PriceRekoWidget.applyBulk() di atas).
if(count&&typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"stock-reko",action:"apply-all",productIds:_appliedProdukIdsSesiC,count,totalQty});
toast(`✅ Stok ${count} produk diperbarui (+${totalQty} unit total)`);
}
};
if (typeof StockRekoWidget !== 'undefined') window.StockRekoWidget = StockRekoWidget;

// WeightBulkWidget — widget dashboard "⚖️ Isi Berat Massal" di tab Etalase, Sesi 344c-lanjutan
// (item 🟡 "Bulk fill berat produk lama" yg dicatat belum digarap di
// CLAUDE-SESSION-NOTE-SESI-344C.md). Beda dari rule AI 'product-weight-missing' di bawah
// (§ registerDeliveryAIRules, cuma menandai produk yg SUDAH dipakai di Inventory
// Transfer/Rencana Pengiriman): widget ini men-scan SEMUA produk ownership SELF yang
// beratPerUnit-nya masih kosong apapun status pemakaiannya — supaya "produk lama" yang
// belum pernah dipakai logistik pun ikut kelihatan & bisa diisi cepat dari 1 tempat, tanpa
// buka productModal satu-satu. Isi per-baris opsional (bukan wajib semua) — applyBulk() cuma
// menyimpan baris yang sudah diisi angkanya, sisanya boleh dilanjutkan lain waktu/sesi.
const WeightBulkWidget={
// missing() — PURE terhadap D (baca saja, 0 DOM), supaya bisa dites lewat loadSource.js &
// dipakai render()/applyBulk() sbg SATU sumber kebenaran daftar target (jumlah produk lama
// yang kena, dicek dulu lewat fungsi ini sebelum tombol "Simpan Semua" ditampilkan).
missing(){
const selfFilter=(typeof isProductOwnershipSelf==='function')?isProductOwnershipSelf:(()=>true);
return(D.products||[]).filter(selfFilter).filter(p=>!p.beratPerUnit);
},
render(){
const card=document.getElementById('weightBulkWidgetCard');
const list=document.getElementById('weightBulkWidgetList');
const countEl=document.getElementById('weightBulkWidgetCount');
if(!card||!list)return;
const targets=this.missing();
if(!targets.length){card.style.display='none';list.innerHTML='';return;}
card.style.display='';
if(countEl)countEl.textContent=targets.length;
list.innerHTML=targets.map(p=>`<div class="tx-item">
        <div class="tx-icon u-bgaccsoft">⚖️</div>
        <div class="tx-info"><div class="tx-name">${escapeHtml(p.name)}</div>
          <div class="tx-meta">Berat per unit belum diisi</div>
        </div>
        <input type="number" class="fi" style="width:76px;margin-right:6px" min="0" step="0.01" inputmode="decimal" placeholder="kg" id="weightBulkInput_${escapeHtml(p.id)}">
        <button class="tx-del u-bgaccsoft u-cacc" data-action="WeightBulkWidget.applyOne" data-args="${escapeHtml(JSON.stringify([p.id]))}" aria-label="Simpan berat produk ini">✅</button>
      </div>`).join('');
},
// applyOne(productId) — simpan 1 baris (dari kolom input di sampingnya), dipakai kalau user
// mau isi satu-satu sambil jalan (bukan nunggu semua kolom terisi baru "Simpan Semua").
applyOne(productId){
const idx=(D.products||[]).findIndex(p=>p.id===productId);
if(idx<0)return;
const inp=document.getElementById('weightBulkInput_'+productId);
const val=Math.max(0,parseFloat(inp&&inp.value)||0);
if(!(val>0)){toast('⚠️ Isi dulu angka berat (kg) yang valid');return;}
// dialihkan lewat ProductRepository.updateProduct() (Modul 9) kalau
// tersedia — beratPerUnit di-route lewat AttributeStore.setAttribute()
// SSOT yang sudah dipakai Etalase.save() (immutable merge, produk lama
// diganti hasilnya), guard + fallback raw PERSIS SAMA pola
// mutateStockDelta() di restock() (baris ~532 file ini).
if(typeof ProductRepository!=='undefined'){
const r=ProductRepository.updateProduct(D.products[idx],{beratPerUnit:val});
if(r.ok){if(typeof ShopCanonicalWriter!=='undefined'){const _wr=ShopCanonicalWriter.upsert(r.product);if(!_wr.ok)throw new Error(_wr.reason||'Gagal memperbarui produk');}else D.products[idx]=r.product;}
}else{
D.products[idx].beratPerUnit=val;
}
save();this.render();renderProductList();
// Sesi C-lanjutan (§7 Sesi C): titik #3 "weight-bulk" — 1 emit per baris.
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"weight-bulk",action:"apply-one",productId:D.products[idx].id,beratPerUnit:val});
toast(`✅ Berat per unit "${D.products[idx].name}" disimpan (${val} kg)`);
},
// applyBulk() — simpan SEMUA baris yang kolomnya sudah diisi angka >0 sekaligus (baris yang
// masih kosong dilewati, TIDAK dianggap error — jumlah produk lama yang kena bisa banyak,
// user boleh cicil per-batch tanpa harus isi semua dulu baru bisa "Simpan Semua" sekali).
async applyBulk(){
const targets=this.missing();
if(!targets.length){toast('⚠️ Tidak ada produk yang perlu diisi beratnya saat ini');return;}
const filled=targets.map(p=>{
const inp=document.getElementById('weightBulkInput_'+p.id);
const val=Math.max(0,parseFloat(inp&&inp.value)||0);
return{p,val};
}).filter(x=>x.val>0);
if(!filled.length){toast('⚠️ Isi dulu minimal 1 kolom berat sebelum Simpan Semua');return;}
if(!await askConfirm(`Simpan berat per unit utk ${filled.length} produk yang sudah diisi angkanya?`,{okText:'Ya, Simpan Semua'}))return;
filled.forEach(({p,val})=>{
const idx=(D.products||[]).findIndex(x=>x.id===p.id);
if(idx<0)return;
// dialihkan lewat ProductRepository.updateProduct() (Modul 9), guard +
// fallback raw PERSIS SAMA pola applyOne() di atas.
if(typeof ProductRepository!=='undefined'){
const r=ProductRepository.updateProduct(D.products[idx],{beratPerUnit:val});
if(r.ok){if(typeof ShopCanonicalWriter!=='undefined'){const _wr=ShopCanonicalWriter.upsert(r.product);if(!_wr.ok)throw new Error(_wr.reason||'Gagal memperbarui produk');}else D.products[idx]=r.product;}
}else{
D.products[idx].beratPerUnit=val;
}
});
save();this.render();renderProductList();
// Sesi C-lanjutan (§7 Sesi C): titik #3 "weight-bulk" — 1 emit menutupi
// seluruh batch (pola sama WeightBulkWidget di atas / PriceRekoWidget).
if(typeof AIBus!=="undefined")AIBus.emit("product.updated",{kind:"weight-bulk",action:"apply-bulk",productIds:filled.map(x=>x.p.id),count:filled.length});
toast(`✅ Berat per unit ${filled.length} produk disimpan sekaligus`);
}
};
if (typeof WeightBulkWidget !== 'undefined') window.WeightBulkWidget = WeightBulkWidget;

// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 4/6: fungsi kalkulasi Shop yang menjembatani
// data produk/kendaraan (D.products/D.vehicles) ke LogisticsEngine (Sesi 3)
// & packingCalculator (cobek-etalase.js, Sesi 4 juga). Lihat
// RENCANA-SESI-RINGKAS.md untuk peta 6 sesi. PURE seperti LogisticsEngine —
// parameter murni (TIDAK baca DOM), boleh baca D read-only, TIDAK PERNAH
// memanggil save()/mengubah D — supaya bisa dipanggil dari UI mana pun
// (Sesi 6) maupun rule AI (Sesi 5-6) tanpa modal tertentu harus terbuka
// dulu. PENTING (masih "senyap"): tidak ada UI/tombol baru di sini, tidak
// ada wiring otomatis.
// ---------------------------------------------------------------------------

// calculateFuel(vehicleId) — bungkus LogisticsEngine.fuel() versi Shop:
// balikin {ok:false, reason} kalau data belum cukup (bukan null polos),
// supaya pemanggil (UI/AI) bisa kasih pesan yang jelas kenapa gagal.
function calculateFuel(vehicleId) {
  if (typeof LogisticsEngine === 'undefined') {
    return { ok: false, reason: 'LogisticsEngine belum dimuat' };
  }
  if (!vehicleId) {
    return { ok: false, reason: 'Kendaraan belum dipilih' };
  }
  const fuel = LogisticsEngine.fuel(vehicleId);
  if (!fuel) {
    return { ok: false, reason: 'Histori BBM kendaraan ini belum cukup (minimal 2 catatan Isi Full Tank)' };
  }
  return Object.assign({ ok: true }, fuel);
}

// calculateProfit({productId, qty, deliveryPlan}) — profit bersih dari
// penjualan qty unit produk (D.products), dikurangi ongkir per pcs (dari
// deliveryPlan.route.totalPerPcs kalau dikasih, lihat LogisticsEngine.route()
// / .plan()) — TIDAK mengurangi biaya BBM lagi terpisah (BBM sudah
// termasuk di dalam ongkos/km yang dipakai hitung ongkir lewat OngkirCalc,
// lihat catatan di atas), supaya tidak dobel hitung. productId yang tidak
// ketemu di D.products -> null (bukan lempar error).
function calculateProfit({ productId, qty, deliveryPlan } = {}) {
  const product = (D.products || []).find((p) => p.id === productId);
  if (!product) return null;
  const q = Math.max(0, parseFloat(qty) || 0);
  const hargaBeli = product.hargaBeli || 0;
  const hargaJual = product.hargaJual || 0;
  const ongkirPerPcs = (deliveryPlan && deliveryPlan.route && isFinite(deliveryPlan.route.totalPerPcs))
    ? deliveryPlan.route.totalPerPcs : 0;
  const revenue = hargaJual * q;
  const modal = hargaBeli * q;
  const ongkir = ongkirPerPcs * q;
  const profit = revenue - modal - ongkir;
  const marginPct = revenue > 0 ? (profit / revenue) * 100 : 0;
  return { productId, qty: q, revenue, modal, ongkir, profit, marginPct };
}

// calculateVehicleCapacity({vehicleId, items, capacityKg, capacityM3}) —
// gabungkan packingCalculator() (cobek-etalase.js) dgn info BBM kendaraan
// (calculateFuel() di atas) jadi satu ringkasan "muat berapa rit, kendaraan
// mana". capacityKg/capacityM3 WAJIB dikasih pemanggil (D.vehicles belum
// punya field kapasitas muat — lihat catatan yang sama di
// LogisticsEngine.load()).
function calculateVehicleCapacity({
  vehicleId, items, capacityKg, capacityM3, kmPerTrip,
} = {}) {
  if (typeof packingCalculator !== 'function') {
    return { ok: false, reason: 'packingCalculator belum dimuat' };
  }
  const packing = packingCalculator({ items, capacityKg, capacityM3 });
  const fuel = vehicleId ? calculateFuel(vehicleId) : { ok: false, reason: 'Kendaraan belum dipilih' };

  // Status per-rit (AMAN/HAMPIR OVERLOAD/OVERLOAD) — dari sisi persen
  // pemakaian kapasitas TERKETAT (berat atau volume, mana yg lebih penuh),
  // beda dari packing.trips (itu hitungan rit multi-trip). capKg/capM3
  // yang tidak dikasih (<=0/undefined) dianggap tidak membatasi (diskip
  // dari perhitungan persen), sama seperti packingCalculator.
  const capKg = parseFloat(capacityKg);
  const capM3 = parseFloat(capacityM3);
  const percentKg = (isFinite(capKg) && capKg > 0) ? (packing.totalKg / capKg) * 100 : null;
  const percentM3 = (isFinite(capM3) && capM3 > 0) ? (packing.totalM3 / capM3) * 100 : null;
  const percents = [percentKg, percentM3].filter((p) => p !== null);
  const percentUsed = percents.length ? Math.max(...percents) : null;
  const status = percentUsed === null ? null
    : percentUsed > 100 ? 'OVERLOAD'
    : percentUsed >= 80 ? 'HAMPIR OVERLOAD'
    : 'AMAN';
  const sisaKapasitasKg = (isFinite(capKg) && capKg > 0) ? capKg - packing.totalKg : null;
  const sisaKapasitasM3 = (isFinite(capM3) && capM3 > 0) ? capM3 - packing.totalM3 : null;

  // Estimasi biaya BBM sekali rit — cuma dihitung kalau vehicleId (utk
  // rpPerKm) & kmPerTrip (jarak sekali jalan) dua-duanya dikasih pemanggil.
  const km = parseFloat(kmPerTrip);
  const biayaBBMPerTrip = (fuel.ok && isFinite(km) && km > 0) ? Math.round(fuel.rpPerKm * km) : null;

  return Object.assign({ ok: true, vehicleId: vehicleId || null }, packing, {
    fuel: fuel.ok ? fuel : null,
    fuelReason: fuel.ok ? null : fuel.reason,
    status,
    percentUsed: percentUsed !== null ? Math.round(percentUsed * 10) / 10 : null,
    sisaKapasitasKg,
    sisaKapasitasM3,
    biayaBBMPerTrip,
  });
}

// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 8: rule domain DELIVERY utk AIDecision
// (lanjutan Sesi 7 — lihat RENCANA-SESI-RINGKAS.md). Rule: "margin transaksi
// Cobek yang baru disimpan (event 'delivery.created') di bawah ambang %".
// BEDA dari rule finance/asset/vehicle di atas: rule ini HANYA relevan pada
// event 'delivery.created' itu sendiri (marginPct dihitung sekali saat order
// disimpan, lihat cobek-order.js _saveInner()) -- condition() mengecek
// ctx.event dulu, supaya decide() yang dipicu event lain (finance.updated
// dkk) tidak ikut nge-trigger rule ini pakai data delivery yang sudah basi.
// Ambang default 10% (Sesi 9: BISA DIATUR user, sama pola dgn
// getAIFinanceOverspendThreshold() di tx-list-cashflow.js) lewat
// D.profile.aiDeliveryThinMarginThresholdPct, field baru di Pengaturan >
// 🤖 AI Asisten. Dijaga di rentang 0-100 (persen margin valid).
// ---------------------------------------------------------------------------
const AI_DELIVERY_THIN_MARGIN_DEFAULT_PCT = 10;

// getAIDeliveryThinMarginThreshold()/setAIDeliveryThinMarginThreshold(pct) —
// getter/setter D.profile.aiDeliveryThinMarginThresholdPct, dipakai field
// Pengaturan (renderSettings()/autoSaveProfile()) & rule di bawah.
function getAIDeliveryThinMarginThreshold() {
  const v = D.profile && D.profile.aiDeliveryThinMarginThresholdPct;
  return (typeof v === 'number' && v >= 0 && v <= 100) ? v : AI_DELIVERY_THIN_MARGIN_DEFAULT_PCT;
}
function setAIDeliveryThinMarginThreshold(pct) {
  const n = parseFloat(pct);
  D.profile.aiDeliveryThinMarginThresholdPct = (Number.isFinite(n) && n >= 0 && n <= 100) ? n : AI_DELIVERY_THIN_MARGIN_DEFAULT_PCT;
  return D.profile.aiDeliveryThinMarginThresholdPct;
}

// _deliveryThinMarginCheck(ctx) — helper dipakai condition()/action().
function _deliveryThinMarginCheck(ctx) {
  if (!ctx || ctx.event !== 'delivery.created' || !ctx.payload) return { trigger: false };
  const marginPct = ctx.payload.marginPct;
  if (typeof marginPct !== 'number' || !isFinite(marginPct)) return { trigger: false };
  const thresholdPct = getAIDeliveryThinMarginThreshold();
  return {
    trigger: marginPct < thresholdPct,
    marginPct,
    total: ctx.payload.total,
    thresholdPct,
  };
}

// ---------------------------------------------------------------------------
// Rule kedua DELIVERY (keputusan produk dikonfirmasi user): 'delivery-low-stock'
// — ada produk Shop/Cobek dgn stok menipis. Ambang default 2 masih SELARAS
// dgn badge "Menipis" yang SUDAH ADA di kartu produk (cobek-etalase.js,
// stockCls/stockLbl: p.stock<=2 -> 'low'/'Menipis'), tapi sekarang BISA
// DIATUR user (Sesi lanjutan, pola sama dgn getAIDeliveryThinMarginThreshold
// Sesi 9) lewat D.profile.aiDeliveryLowStockThreshold, field baru di
// Pengaturan > 🤖 AI Asisten — TIDAK mengubah badge "Menipis" itu sendiri
// (tetap hardcode <=2 di cobek-etalase.js), cuma ambang rule AI ini. Beda
// dari delivery-thin-margin: rule ini baca D.products langsung (state
// terkini, bukan payload 1 event), sama pola dgn vehicle-service-overdue/
// asset-networth-declining yang juga baca D langsung tanpa syarat ctx.event
// tertentu.
// ---------------------------------------------------------------------------
const AI_DELIVERY_LOW_STOCK_DEFAULT_THRESHOLD = 2;

// getAIDeliveryLowStockThreshold()/setAIDeliveryLowStockThreshold(n) —
// getter/setter D.profile.aiDeliveryLowStockThreshold, dipakai field
// Pengaturan (renderSettings()/autoSaveProfile()) & rule di bawah. Dijaga
// >=0 (integer, jumlah stok pcs).
function getAIDeliveryLowStockThreshold() {
  const v = D.profile && D.profile.aiDeliveryLowStockThreshold;
  return (typeof v === 'number' && v >= 0) ? v : AI_DELIVERY_LOW_STOCK_DEFAULT_THRESHOLD;
}
function setAIDeliveryLowStockThreshold(n) {
  const parsed = parseInt(n, 10);
  D.profile.aiDeliveryLowStockThreshold = (Number.isFinite(parsed) && parsed >= 0) ? parsed : AI_DELIVERY_LOW_STOCK_DEFAULT_THRESHOLD;
  return D.profile.aiDeliveryLowStockThreshold;
}

// S3407: toko "beli setelah ada order" (>=5 produk, <25% punya stok) -> stok 0 itu normal,
// jadi tidak dihitung menipis/perlu restock. Toko yang menyetok barang tidak berubah.
function shopRestockRelevan(p) {
  const all = D.products || [];
  const beliSetelahOrder = all.length >= 5 && all.filter((x) => (x.stock || 0) > 0).length < all.length * 0.25;
  return !beliSetelahOrder || (p.stock || 0) > 0;
}

function _deliveryLowStockCheck() {
  const threshold = getAIDeliveryLowStockThreshold();
  const low = (D.products || []).filter((p) => (p.stock || 0) <= threshold && shopRestockRelevan(p));
  return { trigger: low.length > 0, low, threshold };
}

let _deliveryAIRulesRegistered = false;
// registerDeliveryAIRules() — dipanggil sekali saat boot (self-test.js
// init()), idempotent lewat guard, return false kalau AIDecision belum ada.
function registerDeliveryAIRules() {
  if (_deliveryAIRulesRegistered) return false;
  if (typeof AIDecision === 'undefined' || !AIDecision.rules || typeof AIDecision.rules.register !== 'function') return false;
  AIDecision.rules.register({
    id: 'delivery-thin-margin',
    category: 'delivery',
    severity: 'info',
    weight: 3,
    cooldownHours: 6,
    description: 'Margin transaksi Shop yang baru disimpan di bawah ambang % (bisa diatur user).',
    condition: (ctx) => _deliveryThinMarginCheck(ctx).trigger,
    action: (ctx) => {
      const c = _deliveryThinMarginCheck(ctx);
      const fmt = typeof fmtFull === 'function' ? fmtFull : (n => 'Rp ' + Math.round(n || 0).toLocaleString('id-ID'));
      return { message: `Margin transaksi terbaru (${fmt(c.total)}) cuma ${c.marginPct.toFixed(1)}%, di bawah ambang ${c.thresholdPct}%.` };
    },
  });
  AIDecision.rules.register({
    id: 'delivery-low-stock',
    category: 'delivery',
    severity: 'warning',
    weight: 4,
    cooldownHours: 24,
    description: 'Ada produk Shop dengan stok menipis (<=ambang, bisa diatur user, default sama dgn badge "Menipis" di kartu produk).',
    condition: () => _deliveryLowStockCheck().trigger,
    action: () => {
      const c = _deliveryLowStockCheck();
      const first = c.low[0];
      const extra = c.low.length > 1 ? ` (+${c.low.length - 1} produk lain)` : '';
      return { message: `Stok produk "${first.name}" menipis (${first.stock} pcs)${extra}.` };
    },
  });
  // _productWeightMissingCheck() — produk yg SUDAH dipakai di Inventory
  // Transfer (D.inventoryTransfers) atau Rencana Pengiriman (D.deliveryPlans)
  // tapi beratPerUnit (cobek-etalase.js, field yg sudah ada) masih kosong ->
  // packingCalculator()/vehicleCapacity() cuma hitung dari item lain, total
  // berat jadi under-estimate. Murni baca D langsung, 0 field/index baru.
  function _productWeightMissingCheck() {
    if (typeof D === 'undefined' || !D.products) return { trigger: false, missing: [] };
    const usedIds = new Set();
    (D.inventoryTransfers || []).forEach((t) => (t.items || []).forEach((it) => usedIds.add(it.productId)));
    (D.deliveryPlans || []).forEach((p) => (p.items || []).forEach((it) => usedIds.add(it.productId)));
    const missing = D.products.filter((p) => usedIds.has(p.id) && !p.beratPerUnit);
    return { trigger: missing.length > 0, missing };
  }
  AIDecision.rules.register({
    id: 'product-weight-missing',
    category: 'delivery',
    severity: 'info',
    weight: 2,
    cooldownHours: 72,
    description: 'Produk sudah dipakai di Inventory Transfer/Rencana Pengiriman tapi beratPerUnit (Etalase) belum diisi, jadi estimasi total berat muatan meleset.',
    condition: () => _productWeightMissingCheck().trigger,
    action: () => {
      const c = _productWeightMissingCheck();
      const first = c.missing[0];
      const extra = c.missing.length > 1 ? ` (+${c.missing.length - 1} produk lain)` : '';
      // Sesi 344b — actionTargets: dulu 'actions' di bawah cuma teks (recommendationId
      // ADA di engine tapi belum dipakai domain manapun). actionTargets membawa id
      // produk yg missing supaya AIRecommendCard (ai-chat.js) bisa render tombol yg
      // langsung panggil Etalase.openModal(idx) alih-alih user cari sendiri ke Etalase.
      return { message: `Berat per unit "${first.name}" belum diisi, estimasi muatan Rencana Pengiriman jadi kurang akurat${extra}.`, actions: ['Isi Berat per Unit di Etalase produk ini'], actionTargets: [{ type: 'product', id: first.id }] };
    },
  });
  _deliveryAIRulesRegistered = true;
  return true;
}

// S2795 — ShopCartAdvice: validasi harga baris keranjang + saran rekomendasi TANPA AI (murni hitung lokal,
// jalan offline & tanpa API key). Dipakai bersama oleh Kasir AI (kasir.js), Order/Transaksi Manual
// (cobek-order.js) dan keranjang Penjualan di modal Transaksi (cobek-io.js) supaya aturannya SATU.
// Tidak mengubah data apa pun (read-only): hanya memeriksa baris keranjang {product,harga,hargaDefault,qty}.
const ShopCartAdvice={
MAX_PRICE:1e10,
MARGIN_TIPIS_PCT:10,
DISKON_BESAR_PCT:20,
STOK_TIPIS:3,
MAX_ITEMS:5,
// parsePrice(raw) — satu pintu validasi input harga per pcs: kosong/NaN/Infinity/<=0/terlalu besar ditolak
// (parseFloat('1e999') = Infinity dulu lolos 'h>0' dan merusak total); hasil dibulatkan ke rupiah utuh.
parsePrice(raw){
const s=String(raw==null?'':raw).trim().replace(',','.');
if(s==='')return{ok:false,reason:'empty'};
const n=Number(s);
if(!Number.isFinite(n))return{ok:false,reason:'invalid'};
if(n>this.MAX_PRICE)return{ok:false,reason:'toolarge'};
const v=Math.round(n);
if(!(v>0))return{ok:false,reason:'nonpositive'};
return{ok:true,value:v};
},
priceErrorText(reason){
if(reason==='toolarge')return 'Harga terlalu besar (maks Rp 10 miliar per pcs)';
if(reason==='nonpositive')return 'Harga harus lebih dari 0';
return 'Isi harga per pcs dengan angka yang valid';
},
unitCost(l){
const c=Number(l&&l.modalUnit!=null?l.modalUnit:(l&&l.product?l.product.hargaBeli:0));
return Number.isFinite(c)&&c>0?c:0;
},
isBelowCost(l){
const c=this.unitCost(l),h=Number(l&&l.harga);
return c>0&&Number.isFinite(h)&&h<c;
},
analyze(lines,opts){
opts=opts||{};
const f=(typeof fmtFull==='function')?fmtFull:(n=>'Rp '+Math.round(Number(n)||0));
const out=[];
(lines||[]).forEach(l=>{
if(!l||!l.product)return;
const name=l.product.name||'Produk',h=Number(l.harga),def=Number(l.hargaDefault),c=this.unitCost(l),pid=l.productId||l.product.id;
if(!Number.isFinite(h))return;
const edited=l.hargaOverride!=null&&Number(l.hargaOverride)>0&&Number.isFinite(def)&&def>0&&Math.round(h)!==Math.round(def);
if(c>0&&h<c){
out.push({level:'warn',pid,text:name+': harga '+f(h)+'/pcs di bawah modal '+f(c)+' — rugi '+f(c-h)+' per pcs.'});
}else if(c>0&&h>0){
const m=((h-c)/h)*100;
if(m<this.MARGIN_TIPIS_PCT)out.push({level:'info',pid,text:name+': margin tipis ('+Math.round(m*10)/10+'%). Naikkan sedikit harganya atau jangan beri potongan lagi.'});
}
if(edited&&def>0&&h<def){
const pct=((def-h)/def)*100;
if(pct>=this.DISKON_BESAR_PCT&&!(c>0&&h<c))out.push({level:'info',pid,text:name+': harga diturunkan '+Math.round(pct)+'% dari harga normal ('+f(def)+'). Pertimbangkan tawarkan paket/bundling daripada potong harga.'});
}
if(edited&&typeof PriceRekoWidget!=='undefined'&&PriceRekoWidget&&typeof PriceRekoWidget.recommend==='function'&&c>0&&!(h<c)){
let reko=0;try{reko=Number(PriceRekoWidget.recommend(l.product))||0;}catch(e){reko=0;}
if(reko>0&&h<reko*0.9)out.push({level:'info',pid,text:name+': di bawah rekomendasi harga Etalase ('+f(reko)+').'});
}
const stock=Number(l.product.stock);
if(Number.isFinite(stock)&&l.qty>0){
const sisa=stock-Number(l.qty);
if(sisa<=0)out.push({level:'info',pid,text:name+': stok habis setelah transaksi ini — pertimbangkan restok.'});
else if(sisa<=this.STOK_TIPIS)out.push({level:'info',pid,text:name+': stok tinggal '+sisa+' setelah transaksi — pertimbangkan restok.'});
}
});
if(Number.isFinite(opts.profit)&&opts.profit<0)out.unshift({level:'warn',pid:'',text:'Transaksi ini rugi '+f(-opts.profit)+' secara keseluruhan (setelah diskon). Periksa harga dan diskon sebelum menyimpan.'});
return out.sort((a,b)=>(a.level==='warn'?0:1)-(b.level==='warn'?0:1)).slice(0,this.MAX_ITEMS);
},
renderHtml(items){
if(!items||!items.length)return '';
const esc=(typeof escapeHtml==='function')?escapeHtml:(s=>String(s));
return '<div class="u-fs11 u-fw700 u-t2 u-mb4">💡 Saran cepat</div>'+items.map(a=>'<div class="u-mb4" role="status" style="font-size:12px;line-height:1.5;padding:6px 8px;border-radius:8px;background:'+(a.level==='warn'?'var(--accent2-soft)':'var(--accent4-soft)')+';color:var(--text)">'+(a.level==='warn'?'⚠️ ':'• ')+esc(a.text)+'</div>').join('');
}
};
if (typeof window !== 'undefined') window.ShopCartAdvice = ShopCartAdvice;
