// tx-bbm.js — logika panel "Sinkron ke Catatan Mobil (BBM)" pada txModal
// Dipindah ke modules/finance/tx-bbm.js (Sesi 16 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// (Tambah/Edit Transaksi Keuangan). Dipisah dari transaksi.js (2026-07-11,
// lihat CLAUDE.md catatan kerja "split transaksi.js" bagian ke-6) murni
// sebagai pengelompokan ulang file, BUKAN perubahan perilaku. Semua fungsi di
// sini tetap global (bukan module/namespace) karena dipanggil dari:
//  - transaksi.js sendiri (updateTxVehiclePanels, editTx, openTxModal, _saveTxInner)
//  - HTML lewat atribut oninput/onchange di modals.js (mis. txBbmLiter pakai
//    oninput="syncTxBbmAmt()")
//  - file lain lintas-bundle: recordBbmLog dipanggil dari BBM._saveInner di
//    car-notes.js (GROUP_A) -- ini AMAN
//    walau tx-bbm.js ada di GROUP_B (dimuat setelah GROUP_A), karena
//    pemanggilannya baru terjadi saat user berinteraksi (lazy), bukan saat
//    file GROUP_A pertama kali di-parse/load.
function populateTxBbmVehicleSelect(preferredVehicleId){
const sel=document.getElementById('txBbmVehicle');
if(!sel||!D.vehicles)return;
const cur=sel.value;
sel.innerHTML=D.vehicles.map(v=>`<option value="${escapeHtml(v.id)}">${escapeHtml(v.emoji)} ${escapeHtml(v.name)}</option>`).join('');
const fallback=(typeof VehicleScopedSOT!=='undefined'&&VehicleScopedSOT.ensureActive)?((VehicleScopedSOT.ensureActive()||{}).id||''):(typeof curVehicleId!=='undefined'&&D.vehicles.find(v=>v.id===curVehicleId)?curVehicleId:'');
// S2729: konteks kategori kendaraan eksplisit mengalahkan kendaraan aktif/stale.
sel.value=preferredVehicleId&&D.vehicles.some(v=>v.id===preferredVehicleId)?preferredVehicleId:(cur&&D.vehicles.find(v=>v.id===cur)?cur:fallback);
}
function toggleTxBbmFields(){
const chk=document.getElementById('txSyncBbm');
const fields=document.getElementById('txBbmFields');
if(!chk||!fields)return;
fields.style.display=chk.checked?'block':'none';
if(chk.checked){
populateTxBbmVehicleSelect();
onTxBbmVehicleChange();
}
}
// BUGFIX (lihat catatan diagnosa): kmModal punya onKmVehicleChange() yg
// mengisi ulang field KM tiap ganti kendaraan (vehicle-core.js). Panel BBM
// di txModal ini TIDAK punya ekuivalennya -- txBbmKm dibiarkan diam saat
// txBbmVehicle diganti, sehingga km yg tersimpan lewat recordBbmLog() bisa
// jadi km kendaraan lain (kalau user lupa update manual) atau field kelihatan
// "tidak sync". Fix: reuse getVehicleKm() persis seperti onKmVehicleChange(),
// dipanggil dari onchange="onTxBbmVehicleChange()" di txBbmVehicle (modals.js)
// & dari toggleTxBbmFields() di atas supaya nilai awal saat panel dibuka juga benar.
// Sesi 755: fungsi ini JUGA yang sekarang bertanggung jawab isi ulang dropdown
// "Jenis BBM" (txBbmJenis) tiap kali kendaraan di txBbmVehicle diganti, dgn
// vehicleId dikirim ke FuelPriceRef.populateSelect()/onSelectChange() supaya
// tiap kendaraan pakai default jenis BBM-nya sendiri (D.fuelPriceRef.
// lastTypeByVehicle), bukan 1 lastType global yang saling menimpa antar
// kendaraan beda jenis BBM (mis. motor Pertalite vs mobil Pertamax).
function onTxBbmVehicleChange(){
const sel=document.getElementById('txBbmVehicle');
const kmEl=document.getElementById('txBbmKm');
if(!sel)return;
if(kmEl&&typeof getVehicleKm==='function'){
kmEl.value=getVehicleKm(sel.value)||'';
}
if(typeof FuelPriceRef!=='undefined'){
FuelPriceRef.populateSelect('txBbmJenis',sel.value);
applyDefaultFuelJenisToSelect('txBbmJenis',sel.value);
FuelPriceRef.onSelectChange('txBbmJenis','txBbmHargaL',sel.value);
}
}
// SESI (fix CSP script-src-attr 'none' -- migrasi txBbmJenis dari inline
// onchange= ke data-onchange=): wrapper ini menggantikan inline lama
// onchange="FuelPriceRef.onSelectChange('txBbmJenis','txBbmHargaL',
// document.getElementById('txBbmVehicle').value)" -- dibutuhkan krn
// data-onchange-args di-resolve dari JSON statis (tidak bisa membawa
// pemanggilan document.getElementById(...) secara langsung), jadi nilai
// kendaraan aktif dibaca ulang di sini tiap kali txBbmJenis berubah.
function onTxBbmJenisChange(){
const vehSel=document.getElementById('txBbmVehicle');
const vehicleId=vehSel?vehSel.value:undefined;
if(typeof FuelPriceRef!=='undefined'){
FuelPriceRef.onSelectChange('txBbmJenis','txBbmHargaL',vehicleId);
}
}
// _txBbmSpbuOnBlur() — wrapper utk migrasi atribut inline onblur #txBbmSpbu
// (txModal, Sesi 4, lanjutan PATCH-SESI1-SESI2-SESI3-fix-csp-inline-handlers).
// Inline asli pakai arrow function
// (onblur="setTimeout(()=>hideSuggestBox('txBbmSpbuBox'),150)") -- dispatcher
// data-onblur cuma bisa panggil NAMA FUNGSI, jadi dipakai wrapper kecil sama
// persis pola _txCatOnBlur/_txSubCatOnBlur (transaksi.js), delay 150ms tetap.
function _txBbmSpbuOnBlur(){
setTimeout(()=>hideSuggestBox('txBbmSpbuBox'),150);
}
function syncTxBbmAmt(){
const liter=parseFloat(document.getElementById('txBbmLiter').value);
const harga=parseFloat(document.getElementById('txBbmHargaL').value);
if(liter&&harga){
document.getElementById('txAmt').value=Math.round(liter*harga);
}else{
syncTxAmtToLiterForce();
}
}
function syncTxAmtToLiter(){
const chk=document.getElementById('txSyncBbm');
if(!chk||!chk.checked)return;
syncTxAmtToLiterForce();
}
function syncTxAmtToLiterForce(){
const hargaEl=document.getElementById('txBbmHargaL');
const literEl=document.getElementById('txBbmLiter');
const harga=parseFloat(hargaEl.value);
const amt=parseFloat(document.getElementById('txAmt').value);
if(harga>0&&amt>0){
literEl.value=(amt/harga).toFixed(2);
}
}
// Gerbang validasi bersama untuk kedua jalur simpan BBM (Car Notes dan Transaksi).
// Tidak mengubah data/SOT; duplikat persis tetap boleh disimpan demi kompatibilitas
// historis, tetapi dicatat oleh getFuelDataQuality() sebagai possible-duplicate.
function validateFuelLogInput(opts){
const o=opts||{};
const km=Number(o.km),liter=Number(o.liter);
if(!Number.isFinite(km)||km<=0)return{ok:false,reason:'KM harus berupa angka lebih dari 0'};
if(!Number.isFinite(liter)||liter<=0)return{ok:false,reason:'Liter harus berupa angka lebih dari 0'};
if(liter>200)return{ok:false,reason:'Liter BBM melebihi batas kewajaran 200 L'};
// Kapasitas dapat berasal dari profil tangki khusus atau field kendaraan lama.
// Profil khusus menang bila terisi; field legacy menjadi fallback agar validasi
// tidak melewatkan kendaraan yang diatur lewat formulir kendaraan umum.
if(o.vehicleId){
 const vehicle=(typeof D!=='undefined'&&Array.isArray(D.vehicles)?D.vehicles:[]).find(v=>String(v.id)===String(o.vehicleId));
 const profile=typeof FuelTankProfile!=='undefined'&&FuelTankProfile&&typeof FuelTankProfile.get==='function'?FuelTankProfile.get(o.vehicleId):null;
 const profileCapacity=profile&&Number(profile.tankCapacityLiter)>0?Number(profile.tankCapacityLiter):null;
 const legacyCapacity=vehicle&&Number(vehicle.fuelTankCapacityLiter)>0?Number(vehicle.fuelTankCapacityLiter):null;
 if(profileCapacity&&legacyCapacity&&Math.abs(profileCapacity-legacyCapacity)/Math.max(profileCapacity,legacyCapacity)>0.10)return{ok:false,reason:'Kapasitas tangki pada profil ('+profileCapacity+' L) berbeda dari data kendaraan ('+legacyCapacity+' L). Samakan profil sebelum mencatat BBM.'};
 const capacity=profileCapacity||legacyCapacity;
 if(capacity&&liter>capacity*1.1)return{ok:false,reason:'Isi BBM '+liter.toLocaleString('id-ID')+' L melebihi kapasitas tangki '+capacity.toLocaleString('id-ID')+' L (toleransi 10%). Periksa liter atau profil kendaraan.'};
}
if(o.date&&/^\d{4}-\d{2}-\d{2}$/.test(String(o.date))&&o.vehicleId){
 const _tag=(arr,l)=>(Array.isArray(arr)?arr:[]).map(r=>r?Object.assign({},r,{_srcLabel:l}):r);
 const sourceRows=typeof D!=='undefined'?[..._tag(D.kmLogs,'KM manual'),..._tag(D.bbmLogs,'catatan BBM'),..._tag(D.servisLogs,'catatan servis')]:[];
 const logs=sourceRows.filter(x=>x&&String(x.vehicleId)===String(o.vehicleId)&&(!o.existingBbmId||String(x.id)!==String(o.existingBbmId))&&/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||''))&&Number.isFinite(Number(x.km))&&Number(x.km)>=0);
 // Tanpa timestamp, semua pembacaan pada tanggal sama diperlakukan sebagai
 // batas KM terakhir hari itu; tidak boleh memasukkan nilai yang lebih rendah.
 const prior=logs.filter(x=>String(x.date)<=String(o.date)).sort((a,b)=>String(b.date).localeCompare(String(a.date))||Number(b.km)-Number(a.km))[0];
 const next=logs.filter(x=>String(x.date)>String(o.date)).sort((a,b)=>String(a.date).localeCompare(String(b.date))||Number(a.km)-Number(b.km))[0];
 if(prior&&km<Number(prior.km))return{ok:false,reason:'KM lebih kecil dari '+prior._srcLabel+' sebelumnya ('+Number(prior.km).toLocaleString('id-ID')+' km)'};
 if(next&&km>Number(next.km))return{ok:false,reason:'KM melebihi '+next._srcLabel+' setelah tanggal ini ('+Number(next.km).toLocaleString('id-ID')+' km)'};
}
return{ok:true,km,liter};
}
// ===== S2919: kualitas data BBM — (1) peringatan segmen ganjil, (2) jenis BBM wajib + default dari catatan
// sebelumnya, (3) SPBU bersih/seragam (daftar favorit, bukan nama jenis BBM). Semua fungsi di blok ini
// murni terhadap D (tanpa DOM) kecuali confirmFuelSegmentAnomaly (dialog). Data historis TIDAK diubah
// kecuali lewat applyBbmFieldCleanup() yang selalu minta konfirmasi pengguna.
const FUEL_SEG_DEVIATION=0.30,FUEL_SEG_MIN_SAMPLES=5; // FUEL_SEG_DEVIATION = DEFAULT (30%); nilai aktif lewat getFuelSegDeviation()
// S2923: ambang segmen ganjil (default 30%) BISA DIATUR di Pengaturan > 🤖 AI Asisten. Disimpan di
// D.profile.fuelSegDeviationPct (angka persen, pola sama dgn aiVehicleFuelDropThresholdPct) -> otomatis ikut
// backup/restore. Rentang 5-90 (di bawah 5% hampir semua segmen jadi 'ganjil'; di atas 90% nyaris tak pernah).
// Nilai kosong/di luar rentang = default 30. FUEL_SEG_MIN_SAMPLES (5) TETAP hardcode (syarat data cukup, bukan sensitivitas).
function getFuelSegDeviationPct(){
const v=typeof D!=='undefined'&&D&&D.profile?D.profile.fuelSegDeviationPct:undefined;
return(typeof v==='number'&&Number.isFinite(v)&&v>=5&&v<=90)?v:FUEL_SEG_DEVIATION*100;
}
function setFuelSegDeviationPct(pct){
if(typeof D==='undefined'||!D||!D.profile)return FUEL_SEG_DEVIATION*100;
const n=parseFloat(pct);
D.profile.fuelSegDeviationPct=(Number.isFinite(n)&&n>=5&&n<=90)?n:FUEL_SEG_DEVIATION*100;
return D.profile.fuelSegDeviationPct;
}
function getFuelSegDeviation(){return getFuelSegDeviationPct()/100;}
function _fuelJenisKeys(){return typeof FuelPriceRef!=='undefined'&&FuelPriceRef&&Array.isArray(FuelPriceRef.ITEMS)?FuelPriceRef.ITEMS.map(i=>i.key):['pertalite','pertamax','pertamaxTurbo','pertaminaDex','dexlite','solar'];}
function _fuelTextClean(text){return String(text==null?'':text).toLowerCase().replace(/[^a-z\s]/g,' ').replace(/\s+/g,' ').trim();}
// Teks bebas ("BBM Pertalite", "Import: BBM Pertamax Turbo") -> key jenis FuelPriceRef, atau null.
function fuelJenisFromText(text){
const t=_fuelTextClean(text);
if(!t)return null;
if(/pertamax/.test(t))return /\bturbo\b/.test(t)?'pertamaxTurbo':'pertamax';
if(/pertalite/.test(t))return 'pertalite';
if(/dexlite/.test(t))return 'dexlite';
if(/pertamina dex|\bdex\b/.test(t))return 'pertaminaDex';
if(/solar/.test(t))return 'solar';
return null;
}
// true bila teks SPBU sebenarnya hanya nama jenis BBM ("BBM Pertalite", "Pertamax", "Solar").
function isFuelTypeSpbuName(raw){
const t=_fuelTextClean(raw);
if(!t)return false;
return t.replace(/\b(bbm|bensin|bahan bakar|jenis|pertalite|pertamax|turbo|pertamina dex|dexlite|dex|solar|bio|biosolar|premium|ron)\b/g,'').replace(/\s+/g,' ').trim()==='';
}
function _spbuTitleCase(s){return s===s.toLowerCase()?s.replace(/(^|\s)(\S)/g,(m,a,b)=>a+b.toUpperCase()):s;}
// lower-case -> {name (ejaan kanonis), count, last}. Ejaan terbanyak menang; huruf kapital awal mengalahkan seri.
function _spbuCanonMap(){
const m=new Map();
(typeof D!=='undefined'&&Array.isArray(D.bbmLogs)?D.bbmLogs:[]).forEach(b=>{
if(!b)return;
const raw=String(b.spbu==null?'':b.spbu).replace(/\s+/g,' ').trim();
if(!raw||isFuelTypeSpbuName(raw))return;
const k=raw.toLowerCase();
let e=m.get(k);
if(!e){e={variants:new Map(),count:0,last:'',name:raw};m.set(k,e);}
e.count++;
e.variants.set(raw,(e.variants.get(raw)||0)+1);
const d=String(b.date||'');
if(d>e.last)e.last=d;
});
m.forEach(e=>{let best=e.name,score=-1;e.variants.forEach((c,v)=>{const sc=c*2+(/^[A-Z]/.test(v)?1:0);if(sc>score){score=sc;best=v;}});e.name=_spbuTitleCase(best);});
return m;
}
// Daftar SPBU favorit: paling sering dipakai dulu (lalu terbaru), ejaan seragam, tanpa nama jenis BBM.
function getSpbuFavorites(limit){
return [..._spbuCanonMap().values()].sort((a,b)=>b.count-a.count||b.last.localeCompare(a.last)||a.name.localeCompare(b.name)).slice(0,limit||50).map(e=>e.name);
}
function normalizeSpbuName(raw){
const s=String(raw==null?'':raw).replace(/\s+/g,' ').trim();
if(!s)return{name:'',wasFuelType:false,jenis:null};
if(isFuelTypeSpbuName(s))return{name:'',wasFuelType:true,jenis:fuelJenisFromText(s)};
const e=_spbuCanonMap().get(s.toLowerCase());
return{name:e?e.name:_spbuTitleCase(s),wasFuelType:false,jenis:null};
}
// Default jenis BBM: catatan terakhir kendaraan itu yang punya jenis (opsional: pada/sebelum beforeDate,
// kecuali excludeId) -> pilihan terakhir per kendaraan -> pilihan terakhir global -> null.
function getDefaultFuelJenis(vehicleId,opts){
const o=opts||{},keys=_fuelJenisKeys();
const logs=(typeof D!=='undefined'&&Array.isArray(D.bbmLogs)?D.bbmLogs:[]).filter(b=>b&&String(b.vehicleId)===String(vehicleId)&&keys.indexOf(b.jenis)>=0&&(!o.excludeId||String(b.id)!==String(o.excludeId))&&(!o.beforeDate||String(b.date||'')<=String(o.beforeDate)))
.sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(Number(b.km)||0)-(Number(a.km)||0));
if(logs.length)return logs[0].jenis;
if(o.beforeDate)return null;
const fp=(typeof D!=='undefined'&&D.fuelPriceRef)||{};
const byVeh=fp.lastTypeByVehicle&&fp.lastTypeByVehicle[vehicleId];
if(keys.indexOf(byVeh)>=0)return byVeh;
return keys.indexOf(fp.lastType)>=0?fp.lastType:null;
}
// Pasang default jenis ke <select> (setelah FuelPriceRef.populateSelect). Tidak menulis data.
function applyDefaultFuelJenisToSelect(selectId,vehicleId,opts){
const el=document.getElementById(selectId);
if(!el)return null;
const j=getDefaultFuelJenis(vehicleId,opts);
if(j&&el.querySelector('option[value="'+j+'"]'))el.value=j;
return j;
}
// Rapikan input form sebelum simpan: SPBU diseragamkan (nama jenis BBM dikosongkan, jenis diturunkan dari
// situ bila perlu) dan jenis BBM WAJIB terisi.
function prepareFuelLogFields(o){
const keys=_fuelJenisKeys();
const sp=normalizeSpbuName(o&&o.spbu);
let jenis=String((o&&o.jenis)||'').trim();
if(keys.indexOf(jenis)<0)jenis='';
const notices=[];
if(sp.wasFuelType){notices.push('"'+String(o.spbu).trim()+'" adalah jenis BBM, bukan nama SPBU — kolom SPBU dikosongkan');if(!jenis&&sp.jenis)jenis=sp.jenis;}
if(!jenis)return{ok:false,reason:'Jenis BBM wajib dipilih (Pertalite, Pertamax, dst).'};
return{ok:true,spbu:sp.name,jenis,notices};
}
// Segmen full-to-full yang berakhir di pengisian yang sedang disimpan vs median segmen kendaraan itu.
// Murni baca; butuh >= FUEL_SEG_MIN_SAMPLES segmen historis, hanya utk pengisian full tank.
function analyzeFuelSegmentAnomaly(o){
if(!o||!o.fullTank)return{checked:false,anomaly:false,reason:'bukan-full-tank'};
const km=Number(o.km),liter=Number(o.liter);
if(!(km>0&&liter>0)||typeof D==='undefined'||!Array.isArray(D.bbmLogs))return{checked:false,anomaly:false,reason:'input-tidak-valid'};
const base=D.bbmLogs.filter(b=>b&&String(b.vehicleId)===String(o.vehicleId)&&(!o.existingBbmId||String(b.id)!==String(o.existingBbmId))&&Number(b.km)>0&&Number(b.liter)>0).map(b=>({km:Number(b.km),liter:Number(b.liter),full:!!b.fullTank}));
const segsOf=list=>{
const s=list.slice().sort((a,b)=>a.km-b.km),full=s.filter(x=>x.full),out=[];
for(let i=1;i<full.length;i++){
const a=full[i-1],b=full[i],dk=b.km-a.km;
if(dk<=0)continue;
const l=s.filter(x=>x.km>a.km&&x.km<=b.km).reduce((t,x)=>t+x.liter,0);
if(l>0)out.push({endKm:b.km,dk,l,kmpl:dk/l});
}
return out;
};
const hist=segsOf(base).map(s=>s.kmpl).sort((a,b)=>a-b);
if(hist.length<FUEL_SEG_MIN_SAMPLES)return{checked:false,anomaly:false,reason:'sampel-kurang',samples:hist.length};
const mid=Math.floor(hist.length/2),median=hist.length%2?hist[mid]:(hist[mid-1]+hist[mid])/2;
const seg=segsOf(base.concat([{km,liter,full:true}])).filter(s=>s.endKm===km).pop();
if(!seg||!(median>0))return{checked:true,anomaly:false,reason:'tanpa-segmen'};
const deviation=(seg.kmpl-median)/median;
return{checked:true,anomaly:Math.abs(deviation)>getFuelSegDeviation(),kmpl:seg.kmpl,median,deviation,distance:seg.dk,liters:seg.l,direction:deviation>0?'tinggi':'rendah',samples:hist.length};
}
// Dialog 4 pilihan. proceed=false -> batal (pengguna mau periksa lagi). segmentFlag: 'missed-fill' | null (hapus) |
// undefined (tidak dicek, jangan ubah). Mengembalikan objek biasa (SINKRON) bila tidak perlu dialog dan Promise
// hanya bila segmen ganjil -- supaya jalur simpan normal tidak berubah jadi lebih async.
function confirmFuelSegmentAnomaly(o){
const a=analyzeFuelSegmentAnomaly(o);
if(!a.checked)return{proceed:true,fullTank:!!(o&&o.fullTank),segmentFlag:undefined,analysis:a};
if(!a.anomaly)return{proceed:true,fullTank:!!o.fullTank,segmentFlag:null,analysis:a};
return _askFuelSegmentAnomaly(o,a);
}
async function _askFuelSegmentAnomaly(o,a){
const f1=n=>(Math.round(n*10)/10).toLocaleString('id-ID');
const msg='Segmen ini '+f1(a.kmpl)+' km/L ('+f1(a.distance)+' km, '+f1(a.liters)+' L), '+Math.round(Math.abs(a.deviation)*100)+'% '+(a.direction==='tinggi'?'di atas':'di bawah')+' median kendaraan ('+f1(a.median)+' km/L). '
+(a.direction==='tinggi'?'Biasanya karena pengisian sebelumnya sebenarnya sebagian, atau ada pengisian yang tidak tercatat.':'Biasanya karena pengisian sebelumnya belum benar-benar penuh, atau liter/KM salah ketik.');
let idx;
if(typeof showChoiceModal==='function'){
idx=await showChoiceModal({title:'⚠️ Segmen konsumsi tidak wajar',message:msg,choices:[{label:'✏️ Periksa lagi'},{label:'Simpan apa adanya'},{label:'Tandai ini isi sebagian (bukan full tank)'},{label:'Ada pengisian terlewat sebelum ini'}]});
}else if(typeof askConfirm==='function'){
idx=(await askConfirm(msg+' Simpan tetap?',{okText:'Simpan apa adanya',cancelText:'Periksa lagi',danger:false}))?1:0;
}else idx=1;
if(idx===1)return{proceed:true,fullTank:true,segmentFlag:'confirmed-ok',analysis:a};
if(idx===2)return{proceed:true,fullTank:false,segmentFlag:null,analysis:a};
if(idx===3)return{proceed:true,fullTank:true,segmentFlag:'missed-fill',analysis:a};
return{proceed:false,fullTank:!!o.fullTank,segmentFlag:undefined,analysis:a};
}
// S2920: segmen ganjil pada data LAMA. Segmen full-to-full per kendaraan dibandingkan dengan median segmen
// (segmen berpenanda 'missed-fill' tidak ikut median). Segmen yang log akhirnya sudah 'confirmed-ok' atau
// 'missed-fill' tidak dianggap perlu ditinjau lagi.
function _fuelNormLogs(vehicleId){
if(typeof D==='undefined'||!Array.isArray(D.bbmLogs))return[];
return D.bbmLogs.filter(b=>b&&String(b.vehicleId)===String(vehicleId)&&Number(b.km)>0&&Number(b.liter)>0).map(b=>({id:b.id,date:b.date,km:Number(b.km),liter:Number(b.liter),full:!!b.fullTank,flag:b.segmentFlag})).sort((a,b)=>a.km-b.km);
}
// Murni: daftar log ternormalisasi ({id,date,km,liter,full,flag}) -> segmen ganjil tanpa penanda. Dipakai tinjauan (S2920)
// dan analisis dampak edit/hapus (S2922) supaya satu aturan hitung yang sama.
function _fuelSuspectsFromNorm(logs){
const full=logs.filter(x=>x.full),segs=[];
for(let i=1;i<full.length;i++){
const a=full[i-1],b=full[i],dk=b.km-a.km;
if(dk<=0)continue;
const l=logs.filter(x=>x.km>a.km&&x.km<=b.km).reduce((t,x)=>t+x.liter,0);
if(l>0)segs.push({endId:b.id,date:b.date,endKm:b.km,distance:dk,liters:l,kmpl:dk/l,flag:b.flag});
}
const base=segs.filter(s=>s.flag!=='missed-fill').map(s=>s.kmpl).sort((x,y)=>x-y);
if(base.length<FUEL_SEG_MIN_SAMPLES)return[];
const mid=Math.floor(base.length/2),median=base.length%2?base[mid]:(base[mid-1]+base[mid])/2;
if(!(median>0))return[];
return segs.filter(s=>!s.flag&&Math.abs(s.kmpl-median)/median>getFuelSegDeviation()).map(s=>({...s,median,deviation:(s.kmpl-median)/median}));
}
function listFuelSuspectSegments(vehicleId){return _fuelSuspectsFromNorm(_fuelNormLogs(vehicleId));}
// S2922: dampak EDIT / HAPUS satu catatan terhadap segmen konsumsi. Mengubah atau menghapus satu log mengubah DUA segmen
// sekaligus (sebelum & sesudah log itu). Hitung segmen ganjil sebelum dan sesudah perubahan; yang dilaporkan hanya segmen
// yang BARU jadi ganjil (endId belum ganjil sebelumnya). Murni baca -- D tidak diubah.
// o: {op:'delete'|'edit', logId, vehicleId?, patch?:{km,liter,fullTank,segmentFlag}, ignoreEndId?}
// patch.segmentFlag: undefined = tetap, null = dihapus, string = diisi. ignoreEndId: segmen yang sudah dicek dialog lain (mis. segmen log yang diedit).
function analyzeFuelLogChangeImpact(o){
const none={checked:false,newSuspects:[]};
if(!o||typeof D==='undefined'||!Array.isArray(D.bbmLogs))return none;
const target=D.bbmLogs.find(b=>b&&String(b.id)===String(o.logId));
if(!target)return none;
if(o.vehicleId!==undefined&&o.vehicleId!==null&&o.vehicleId!==''&&String(o.vehicleId)!==String(target.vehicleId))return none;
const before=_fuelNormLogs(target.vehicleId);
let after;
if(o.op==='delete')after=before.filter(x=>String(x.id)!==String(target.id));
else if(o.op==='edit'){
const pt=o.patch||{};
const cur=before.find(x=>String(x.id)===String(target.id))||{id:target.id,date:target.date,km:Number(target.km),liter:Number(target.liter),full:!!target.fullTank,flag:target.segmentFlag};
const nx={id:cur.id,date:cur.date,
km:pt.km!==undefined?Number(pt.km):cur.km,
liter:pt.liter!==undefined?Number(pt.liter):cur.liter,
full:pt.fullTank!==undefined?!!pt.fullTank:cur.full,
flag:pt.segmentFlag===undefined?cur.flag:(pt.segmentFlag||undefined)};
const rest=before.filter(x=>String(x.id)!==String(target.id));
after=(nx.km>0&&nx.liter>0?rest.concat([nx]):rest).sort((a,b)=>a.km-b.km);
}else return none;
const sb=_fuelSuspectsFromNorm(before),sa=_fuelSuspectsFromNorm(after);
const prev=new Set(sb.map(x=>String(x.endId)));
const ign=o.ignoreEndId!==undefined&&o.ignoreEndId!==null?String(o.ignoreEndId):null;
const newSuspects=sa.filter(x=>!prev.has(String(x.endId))&&String(x.endId)!==ign);
return{checked:true,newSuspects,beforeCount:sb.length,afterCount:sa.length,vehicleId:target.vehicleId};
}
// Kalimat ringkas untuk dialog (maks 3 segmen disebut). '' bila tidak ada segmen baru yang ganjil.
function describeFuelImpact(imp,maxItems){
if(!imp||!imp.newSuspects||!imp.newSuspects.length)return'';
const f1=n=>(Math.round(n*10)/10).toLocaleString('id-ID');
const lim=maxItems||3,n=imp.newSuspects.length;
const items=imp.newSuspects.slice(0,lim).map(x=>x.date+' KM '+f1(x.endKm)+' = '+f1(x.kmpl)+' km/L ('+Math.round(Math.abs(x.deviation)*100)+'% '+(x.deviation>0?'di atas':'di bawah')+' median '+f1(x.median)+')');
return n+' segmen konsumsi akan jadi tidak wajar: '+items.join('; ')+(n>items.length?'; +'+(n-items.length)+' lainnya':'')+'. Bisa ditinjau lewat tombol "Tinjau segmen ganjil" di tab BBM.';
}
// Untuk EDIT. Objek biasa (SINKRON) bila tidak ada segmen baru yang ganjil; Promise hanya saat dialog (pola sama dgn
// confirmFuelSegmentAnomaly -- jalur simpan normal tidak jadi lebih async).
function confirmFuelChangeImpact(imp){
if(!imp||!imp.newSuspects||!imp.newSuspects.length)return{proceed:true,impact:imp};
return _askFuelChangeImpact(imp);
}
async function _askFuelChangeImpact(imp){
if(typeof askConfirm!=='function')return{proceed:true,impact:imp};
const ok=await askConfirm('Perubahan ini juga mengubah segmen di sekitarnya. '+describeFuelImpact(imp),{title:'⚠️ Segmen lain jadi ganjil',icon:'⛽',okText:'Simpan tetap',cancelText:'Periksa lagi',danger:false});
return{proceed:!!ok,impact:imp};
}
// Tinjau satu per satu lewat dialog. Hasil: {reviewed, excluded, confirmed, editId}. Edit => berhenti & kembalikan id.
async function reviewFuelSuspectSegments(vehicleId,maxItems){
const out={reviewed:0,excluded:0,confirmed:0,editId:null};
if(typeof showChoiceModal!=='function')return out;
const f1=n=>(Math.round(n*10)/10).toLocaleString('id-ID');
const list=listFuelSuspectSegments(vehicleId).slice(0,maxItems||10);
for(const [_si,s] of list.entries()){
const msg=s.date+' · KM '+f1(s.endKm)+': '+f1(s.distance)+' km dengan '+f1(s.liters)+' L = '+f1(s.kmpl)+' km/L ('+Math.round(Math.abs(s.deviation)*100)+'% '+(s.deviation>0?'di atas':'di bawah')+' median '+f1(s.median)+' km/L).';
const idx=await showChoiceModal({title:'🔎 Tinjau segmen ganjil'+(list.length>1?' ('+(_si+1)+' dari '+list.length+')':''),message:msg,choices:[{label:'Lewati dulu'},{label:'Data sudah benar (jangan tanya lagi)',primary:true},{label:'Ada pengisian terlewat — kecualikan dari hitungan'},{label:'Edit catatan ini'}]});
if(idx===null||idx===undefined)break;
const b=D.bbmLogs.find(x=>x&&x.id===s.endId);
if(!b)continue;
if(idx===1){b.segmentFlag='confirmed-ok';out.confirmed++;out.reviewed++;}
else if(idx===2){b.segmentFlag='missed-fill';out.excluded++;out.reviewed++;}
else if(idx===3){out.editId=b.id;break;}
}
if((out.confirmed||out.excluded)&&typeof save==='function')save();
return out;
}
// S2921 (5): liter vs biaya ÷ harga per liter. Selisih > FUEL_LITER_COST_TOLERANCE = kemungkinan salah ketik
// (mis. 47 vs 4,7 — pergeseran desimal). Murni; tidak mengubah apa pun.
const FUEL_LITER_COST_TOLERANCE=0.10; // DEFAULT (10%); nilai aktif lewat getFuelLiterCostTolerance()
// S2923: toleransi liter-vs-biaya (default 10%) BISA DIATUR di Pengaturan > 🤖 AI Asisten. Disimpan di
// D.profile.fuelLiterCostTolerancePct (angka persen). Rentang 1-50; kosong/di luar rentang = default 10.
function getFuelLiterCostTolerancePct(){
const v=typeof D!=='undefined'&&D&&D.profile?D.profile.fuelLiterCostTolerancePct:undefined;
return(typeof v==='number'&&Number.isFinite(v)&&v>=1&&v<=50)?v:FUEL_LITER_COST_TOLERANCE*100;
}
function setFuelLiterCostTolerancePct(pct){
if(typeof D==='undefined'||!D||!D.profile)return FUEL_LITER_COST_TOLERANCE*100;
const n=parseFloat(pct);
D.profile.fuelLiterCostTolerancePct=(Number.isFinite(n)&&n>=1&&n<=50)?n:FUEL_LITER_COST_TOLERANCE*100;
return D.profile.fuelLiterCostTolerancePct;
}
function getFuelLiterCostTolerance(){return getFuelLiterCostTolerancePct()/100;}
function checkFuelLiterCostMismatch(o){
const liter=Number(o&&o.liter),cost=Number(o&&o.cost),harga=Number(o&&o.harga);
if(!(liter>0&&cost>0&&harga>0))return{checked:false,mismatch:false};
const expected=cost/harga,diff=Math.abs(liter-expected)/expected;
if(!(diff>getFuelLiterCostTolerance()))return{checked:true,mismatch:false,expected,diff};
const shifted=[liter/10,liter*10].find(v=>Math.abs(v-expected)/expected<=0.05);
return{checked:true,mismatch:true,expected,diff,liter,suggestion:shifted!==undefined?Math.round(shifted*100)/100:null};
}
// Objek biasa (SINKRON) bila cocok; Promise hanya bila tidak cocok. proceed=false -> pengguna mau memeriksa lagi.
function confirmFuelLiterCostMismatch(o){
const r=checkFuelLiterCostMismatch(o);
if(!r.mismatch)return{proceed:true,analysis:r};
return _askFuelLiterCostMismatch(r);
}
async function _askFuelLiterCostMismatch(r){
const f2=n=>(Math.round(n*100)/100).toLocaleString('id-ID');
const msg='Liter '+f2(r.liter)+' L tidak cocok dengan biaya ÷ harga per liter ('+f2(r.expected)+' L).'+(r.suggestion!==null?' Mungkin maksud Anda '+f2(r.suggestion)+' L (salah titik desimal)?':' Periksa liter, biaya, atau harga.');
if(typeof askConfirm!=='function')return{proceed:true,analysis:r};
const ok=await askConfirm(msg,{title:'⚠️ Liter tidak cocok dengan biaya',icon:'⛽',okText:'Simpan tetap',cancelText:'Periksa lagi',danger:false});
return{proceed:!!ok,analysis:r};
}
// S2921 (3): isi massal jenis BBM yang kosong dari catatan tetangga (kendaraan sama, urut tanggal+KM). Aman: diisi hanya bila
// jenis sebelumnya dan sesudahnya SAMA, atau hanya satu sisi yang punya jenis (ujung riwayat). Bila keduanya beda -> dilewati.
function planFuelJenisBackfill(){
const keys=_fuelJenisKeys(),byVeh=new Map();
(typeof D!=='undefined'&&Array.isArray(D.bbmLogs)?D.bbmLogs:[]).forEach(b=>{if(b&&b.vehicleId!==undefined){const k=String(b.vehicleId);if(!byVeh.has(k))byVeh.set(k,[]);byVeh.get(k).push(b);}});
const changes=[];let skipped=0;
byVeh.forEach(list=>{
const s=list.slice().sort((a,b)=>String(a.date||'').localeCompare(String(b.date||''))||(Number(a.km)||0)-(Number(b.km)||0));
const known=i=>keys.indexOf(s[i].jenis)>=0?s[i].jenis:null;
s.forEach((b,i)=>{
if(known(i))return;
let prev=null,next=null;
for(let j=i-1;j>=0&&!prev;j--)prev=known(j);
for(let j=i+1;j<s.length&&!next;j++)next=known(j);
const pick=prev&&next?(prev===next?prev:null):(prev||next);
if(pick)changes.push({id:b.id,jenis:pick});else skipped++;
});
});
return{changes,skipped};
}
function applyFuelJenisBackfill(){
const plan=planFuelJenisBackfill();
plan.changes.forEach(ch=>{const b=D.bbmLogs.find(x=>x&&x.id===ch.id);if(b)b.jenis=ch.jenis;});
if(plan.changes.length&&typeof save==='function')save();
return plan;
}
// Rencana pembersihan catatan lama: SPBU diseragamkan/dikosongkan bila isinya nama jenis BBM; jenis kosong diisi
// HANYA bila terbaca jelas dari SPBU/catatan catatan itu sendiri (tidak menebak dari catatan lain).
function planBbmFieldCleanup(){
const keys=_fuelJenisKeys(),changes=[];
let spbuFixed=0,jenisFilled=0,noJenis=0;
(typeof D!=='undefined'&&Array.isArray(D.bbmLogs)?D.bbmLogs:[]).forEach(b=>{
if(!b)return;
const ch={id:b.id},sp=normalizeSpbuName(b.spbu);
if(sp.name!==String(b.spbu==null?'':b.spbu)){ch.spbu=sp.name;spbuFixed++;}
if(keys.indexOf(b.jenis)<0){
const j=sp.jenis||fuelJenisFromText(b.spbu)||fuelJenisFromText(b.note);
if(j){ch.jenis=j;jenisFilled++;}else noJenis++;
}
if('spbu' in ch||'jenis' in ch)changes.push(ch);
});
return{changes,spbuFixed,jenisFilled,noJenis};
}
function applyBbmFieldCleanup(){
const plan=planBbmFieldCleanup();
plan.changes.forEach(ch=>{
const b=D.bbmLogs.find(x=>x&&x.id===ch.id);
if(!b)return;
if('spbu' in ch)b.spbu=ch.spbu;
if('jenis' in ch)b.jenis=ch.jenis;
});
if(plan.changes.length&&typeof save==='function')save();
return plan;
}
// S2922: akses khusus di tab BBM Car Notes (data-action, tanpa inline handler). Tombol: Tinjau segmen ganjil,
// Rapikan data BBM, Isi jenis kosong -- semuanya memakai fungsi S2919-S2921 yang sama dan SELALU lewat konfirmasi.
function getBbmDataToolStatus(vehicleId){
const vid=vehicleId!==undefined?vehicleId:(typeof curVehicleId!=='undefined'?curVehicleId:'');
const cl=planBbmFieldCleanup(),bf=planFuelJenisBackfill();
return{suspect:listFuelSuspectSegments(vid).length,cleanup:cl.changes.length,cleanupJenis:cl.jenisFilled,noJenis:cl.noJenis,jenisFill:bf.changes.length,jenisSkipped:bf.skipped};
}
function renderBbmDataTools(){
if(typeof document==='undefined'||!document.getElementById)return null;
const card=document.getElementById('bbmDataToolsCard');
if(!card)return null;
const st=getBbmDataToolStatus();
const put=(id,n)=>{const el=document.getElementById(id);if(el)el.textContent=n>0?'('+n+')':'';};
put('bbmToolReviewCount',st.suspect);put('bbmToolCleanupCount',st.cleanup);put('bbmToolJenisCount',st.jenisFill);put('bbmToolTotal',(st.suspect>0?1:0)+(st.cleanup>0?1:0)+(st.jenisFill>0?1:0));
return st;
}
function _bbmToolRefresh(){
if(typeof renderCnTab==='function')renderCnTab();
if(typeof renderDashboard==='function')renderDashboard();
}
async function bbmToolReviewSegments(){
const vid=typeof curVehicleId!=='undefined'?curVehicleId:'';
if(!vid){toast('⚠️ Pilih kendaraan dulu');return null;}
const total=listFuelSuspectSegments(vid).length;
if(!total){toast('✅ Tidak ada segmen ganjil (butuh minimal '+FUEL_SEG_MIN_SAMPLES+' segmen full tank untuk dinilai)');return{reviewed:0,excluded:0,confirmed:0,editId:null};}
const r=await reviewFuelSuspectSegments(vid);
if(r.editId!==null&&r.editId!==undefined){if(typeof BBM!=='undefined'&&BBM&&BBM.openModal)BBM.openModal(r.editId);return r;}
if(r.confirmed||r.excluded){_bbmToolRefresh();toast('✅ '+r.reviewed+' segmen ditinjau'+(total>r.reviewed?' · sisa '+(total-r.reviewed)+' bisa ditinjau lagi':''));}
else renderBbmDataTools();
return r;
}
async function bbmToolCleanup(){
const plan=planBbmFieldCleanup();
if(!plan.changes.length){toast('✅ Data BBM sudah rapi');return plan;}
const ok=await askConfirm('Ada '+plan.changes.length+' catatan BBM yang bisa dirapikan: '+plan.spbuFixed+' kolom SPBU (nama jenis BBM dikosongkan, ejaan diseragamkan) dan '+plan.jenisFilled+' jenis BBM yang terbaca jelas dari catatannya. Nominal, KM, dan liter tidak diubah.',{title:'Rapikan data BBM?',icon:'🧹',okText:'Rapikan',cancelText:'Batal',danger:false});
if(!ok)return null;
const r=applyBbmFieldCleanup();
_bbmToolRefresh();
toast('✅ '+r.changes.length+' catatan BBM dirapikan');
return r;
}
async function bbmToolBackfillJenis(){
const cl=planBbmFieldCleanup();
if(cl.jenisFilled>0){toast('ℹ️ '+cl.jenisFilled+' jenis bisa terbaca langsung dari catatannya. Jalankan "Rapikan data BBM" dulu, lalu isi jenis kosong.',5000);return null;}
const plan=planFuelJenisBackfill();
if(!plan.changes.length){toast(plan.skipped?'ℹ️ '+plan.skipped+' catatan tanpa jenis tidak bisa diisi otomatis (tetangganya beda jenis). Isi manual lewat Edit.':'✅ Tidak ada jenis BBM yang kosong',5000);return plan;}
const ok=await askConfirm('Ada '+plan.changes.length+' catatan BBM tanpa jenis yang bisa diisi dari catatan di sekitarnya (jenis sebelum dan sesudahnya sama).'+(plan.skipped?' '+plan.skipped+' lain dilewati karena tetangganya berbeda jenis atau belum ada acuan.':'')+' Nominal, KM, dan liter tidak diubah.',{title:'Isi jenis BBM yang kosong?',icon:'⛽',okText:'Isi',cancelText:'Batal',danger:false});
if(!ok)return null;
const r=applyFuelJenisBackfill();
_bbmToolRefresh();
toast('✅ '+r.changes.length+' jenis BBM diisi');
return r;
}
// Fungsi murni (tidak baca/tulis DOM) -- dipakai baik dari applyTxBbmFromTx di
// bawah (sinkron dari form Transaksi umum) maupun dari BBM._saveInner (modal
// "Catat Isi BBM" khusus Car Notes, di file lain).
function recordBbmLog(opts){
const validation=validateFuelLogInput(opts);
if(!validation.ok)return{ok:false,reason:validation.reason};
let harga=opts.harga;
if(!harga&&opts.liter)harga=Math.round(opts.cost/opts.liter);
if(!D.bbmLogs)D.bbmLogs=[];
// Tx ID adalah kunci idempotensi lintas retry. Jika UI/penyimpanan mengulang
// proses sebelum bbmLinkId sempat ditulis, jangan buat log BBM kedua.
if(!opts.existingBbmId&&opts.txId){
 const linked=D.bbmLogs.filter(x=>x&&String(x.txLinkId||'')===String(opts.txId));
 if(linked.length>1)return{ok:false,reason:'Transaksi ini memiliki lebih dari satu log BBM tertaut; periksa duplikasi sebelum menyimpan ulang'};
 if(linked.length===1)opts={...opts,existingBbmId:linked[0].id};
}
if(opts.existingBbmId){
const b=D.bbmLogs.find(x=>x.id===opts.existingBbmId);
if(b){
const previousFullTank=!!b.fullTank;
const previousVehicleId=b.vehicleId;
// Segmen full-to-full dapat berubah saat log diedit; jangan terus memakai
// kalibrasi yang dibangun dari sampel lama. Data historis tidak diubah.
if(typeof FuelAdaptiveCalibration!=='undefined'&&FuelAdaptiveCalibration&&typeof FuelAdaptiveCalibration.invalidate==='function')FuelAdaptiveCalibration.invalidate(previousVehicleId,'bbm-log-edited');
Object.assign(b,{date:opts.date,km:opts.km,liter:opts.liter,harga,cost:opts.cost,spbu:opts.spbu,fullTank:opts.fullTank,note:opts.note,accountId:opts.accountId,vehicleId:opts.vehicleId||b.vehicleId});
// S2919: penanda segmen ('missed-fill'); null = hapus penanda lama, undefined = jangan ubah.
if(opts.segmentFlag===null)delete b.segmentFlag;else if(opts.segmentFlag)b.segmentFlag=opts.segmentFlag;
if(previousVehicleId&&opts.vehicleId&&String(previousVehicleId)!==String(opts.vehicleId)&&typeof FuelAdaptiveCalibration!=='undefined'&&FuelAdaptiveCalibration&&typeof FuelAdaptiveCalibration.invalidate==='function')FuelAdaptiveCalibration.invalidate(opts.vehicleId,'bbm-log-moved-in');
// TASK-jenis-BBM: simpan jenis kalau caller kirim -- JANGAN timpa dgn
// null/undefined kalau caller tidak kirim (mis. panggilan lama/lain yg
// belum tahu soal field ini), supaya jenis yg sudah tersimpan tidak hilang.
if(opts.jenis!==undefined&&opts.jenis!==null&&opts.jenis!=='')b.jenis=opts.jenis;
if(opts.fullTank){
 syncFuelStateFromFullTankBbm(opts.vehicleId||b.vehicleId,b);
 if(typeof FuelAdaptiveCalibration!=='undefined'&&FuelAdaptiveCalibration&&typeof FuelAdaptiveCalibration.invalidate==='function')FuelAdaptiveCalibration.invalidate(opts.vehicleId||b.vehicleId,'bbm-log-edited');
}else{
 // Log parsial TIDAK menulis fuelState: baseline dibangun ulang dari koreksi manual/full-tank
 // yang tersisa, sedangkan estimator memproyeksikan parsial langsung dari log (S2434 B2-B4).
 reconcileFuelStateFromLogs(opts.vehicleId||b.vehicleId);
}
// Perpindahan kendaraan pada edit BBM memerlukan rekonsiliasi kendaraan asal.
if(previousVehicleId&&opts.vehicleId&&String(previousVehicleId)!==String(opts.vehicleId))reconcileFuelStateFromLogs(previousVehicleId);
return{ok:true,bbmId:b.id,isNew:false,harga};
}
}
const bbmId=uid();
D.bbmLogs.push({id:bbmId,vehicleId:opts.vehicleId,date:opts.date,km:opts.km,liter:opts.liter,harga,cost:opts.cost,spbu:opts.spbu,fullTank:opts.fullTank,note:opts.note,accountId:opts.accountId,jenis:opts.jenis||undefined,segmentFlag:opts.segmentFlag||undefined,txLinkId:opts.txId});
if(opts.fullTank){
 const savedLog=D.bbmLogs[D.bbmLogs.length-1];
 syncFuelStateFromFullTankBbm(opts.vehicleId,savedLog);
 if(typeof FuelAdaptiveCalibration!=='undefined'&&FuelAdaptiveCalibration&&typeof FuelAdaptiveCalibration.calibrate==='function')FuelAdaptiveCalibration.calibrate(opts.vehicleId,savedLog);
}else reconcileFuelStateFromLogs(opts.vehicleId);
return{ok:true,bbmId,isNew:true,harga};
}
// syncFuelStateFromEstimator(vehicleId) — SESI 415b (FUEL-AUTOSYNC-05, Sesi 2
// asli rencana "Fuel Estimation Auto-Update"): SSOT write hook di
// recordBbmLog() -- dipanggil utk log BBM PARSIAL (opts.fullTank=false), yang
// SEBELUM sesi ini TIDAK PERNAH menulis fuelState sama sekali (cuma full tank
// yg ditangani syncFuelStateFromFullTankBbm(), s412). 100% REUSE
// FuelStateEstimator.estimateCurrentLiter() (s415, GROUP_A) -- 0 rumus
// akumulasi/konsumsi baru ditulis di sini, cuma nulis hasilnya ke fuelState.
// PENTING: hasil tulis ini JADI titik acuan baru (referenceKm=km SAAT ini) --
// artinya partial fill yg baru saja disimpan (& partial fill lama yg belum
// "dibaku"kan) langsung "dibekukan" ke baseline baru, supaya estimator TIDAK
// menghitung dobel akumulasi yang sama di panggilan berikutnya.
// confidenceScore 70 (di bawah full-tank/90 & manual/100) -- estimasi dari
// akumulasi partial fill + formula konsumsi km/L rata-rata historis, jadi
// generasi tidak langsung dgn margin error lebih besar drpd ground truth.
// Guard typeof FuelStateEstimator/D (pola sama syncFuelStateFromFullTankBbm):
// diam kalau modul belum dimuat -- TIDAK PERNAH menggagalkan recordBbmLog()
// gara-gara sync opsional ini. Diam juga kalau estimateCurrentLiter() gagal
// (mis. belum ada titik acuan sama sekali -- user belum pernah koreksi
// manual/full-tank fill) atau currentKm tidak diketahui (referenceKm baru
// tidak bisa ditentukan dgn valid).
// Rekonstruksi baseline ketika log BBM yang membentuk fuelState diubah/dihapus.
// Tidak mengubah riwayat BBM; hanya membangun ulang state turunan dari sumber
// tersisa. Koreksi manual yang lebih baru tetap diprioritaskan.
function _fuelSnapshotLegacyManual(veh){
// Koreksi manual lama hanya hidup di fuelState; salin additive ke manualFuelCorrection supaya
// tidak hilang saat baseline full-tank mengambil alih (S2434 B4).
if(veh&&veh.fuelState&&veh.fuelState.estimatedSource==='manual-bar-correction'&&!veh.manualFuelCorrection)veh.manualFuelCorrection={...veh.fuelState};
}
function _fuelAppliedIdsAtBaseline(vehicleId,referenceKm,anchorLog){
// ID log milik kendaraan yang sudah tercakup baseline full-tank: KM < acuan, atau KM sama dan
// tercatat pada/sebelum log acuan (tanggal lebih awal, atau urutan simpan lebih awal pada tanggal sama).
const logs=Array.isArray(D.bbmLogs)?D.bbmLogs:[];
const anchorIdx=anchorLog?logs.indexOf(anchorLog):-1;
const anchorDate=anchorLog&&anchorLog.date?String(anchorLog.date).slice(0,10):'';
const ids=[];
logs.forEach((x,i)=>{
if(!x||String(x.vehicleId)!==String(vehicleId)||x.id===undefined||x.id===null)return;
const km=Number(x.km);
if(!Number.isFinite(km)||!Number.isFinite(Number(referenceKm)))return;
if(km<referenceKm||(km===referenceKm&&(x===anchorLog||String(x.date||'').slice(0,10)<anchorDate||(String(x.date||'').slice(0,10)===anchorDate&&i<=anchorIdx))))ids.push(x.id);
});
return ids;
}
function reconcileFuelStateFromLogs(vehicleId){
if(!vehicleId||typeof D==='undefined'||!Array.isArray(D.vehicles))return{ok:false,reason:'vehicle-missing'};
const veh=D.vehicles.find(v=>String(v.id)===String(vehicleId));
if(!veh)return{ok:false,reason:'vehicle-missing'};
const state=veh.fuelState||null;
// Segmen konsumsi bisa berubah setelah delete/edit; invalidasi parameter turunan
// supaya estimator kembali ke historis sampai ada sampel full-to-full baru.
if(veh.fuelEfficiencyCalibration)delete veh.fuelEfficiencyCalibration;
// Baseline dihitung ulang dari log KANONIS (duplikat/isi melebihi kapasitas dikarantina; data asli tak diubah).
const fullLogs=(typeof getFuelCanonicalLogs==='function'?getFuelCanonicalLogs(vehicleId).canonical:(Array.isArray(D.bbmLogs)?D.bbmLogs:[])).filter(b=>b&&String(b.vehicleId)===String(vehicleId)&&b.fullTank&&/^\d{4}-\d{2}-\d{2}$/.test(String(b.date||''))&&Number.isFinite(Number(b.km))&&Number(b.km)>=0).sort((a,b)=>String(a.date).localeCompare(String(b.date))||Number(a.km)-Number(b.km));
const latestFull=fullLogs.length?fullLogs[fullLogs.length-1]:null;
const manualHistory=typeof FuelStateHistory!=='undefined'&&typeof FuelStateHistory.list==='function'
 ? FuelStateHistory.list(vehicleId).filter(h=>h&&h.estimatedSource==='manual-bar-correction'&&Number.isFinite(Number(h.currentFuelLiter))) : [];
const currentManual=state&&state.estimatedSource==='manual-bar-correction'?{vehicleId,currentFuelBar:state.currentFuelBar,currentFuelLiter:state.currentFuelLiter,estimatedSource:state.estimatedSource,confidenceScore:state.confidenceScore,referenceKm:state.referenceKm,recordedAt:state.correctedAt}:null;
_fuelSnapshotLegacyManual(veh);
const savedManual=veh.manualFuelCorrection&&Number.isFinite(Number(veh.manualFuelCorrection.currentFuelLiter))?{vehicleId,currentFuelBar:veh.manualFuelCorrection.currentFuelBar,currentFuelLiter:veh.manualFuelCorrection.currentFuelLiter,estimatedSource:'manual-bar-correction',confidenceScore:veh.manualFuelCorrection.confidenceScore,referenceKm:veh.manualFuelCorrection.referenceKm,appliedBbmIds:veh.manualFuelCorrection.appliedBbmIds,recordedAt:veh.manualFuelCorrection.correctedAt}:null;
const manualCandidates=manualHistory.concat(savedManual?[savedManual]:[]).concat(currentManual?[currentManual]:[]).sort((a,b)=>String(a.recordedAt||'').localeCompare(String(b.recordedAt||'')));
const latestManual=manualCandidates.length?manualCandidates[manualCandidates.length-1]:null;
const fullDate=latestFull?String(latestFull.date):'';
const manualDate=latestManual?String(latestManual.recordedAt||'').slice(0,10):'';
// Full tank pada hari yang sama tetap ground-truth; koreksi manual hanya
// menang bila benar-benar lebih baru dari tanggal full tank yang tersisa.
if(latestManual&&(!latestFull||manualDate>fullDate)){
 if(currentManual&&String(currentManual.recordedAt||'')===String(latestManual.recordedAt||''))return{ok:true,preserved:'manual'};
 veh.fuelState={currentFuelBar:latestManual.currentFuelBar,currentFuelLiter:latestManual.currentFuelLiter,correctedAt:latestManual.recordedAt||new Date().toISOString(),estimatedSource:'manual-bar-correction',confidenceScore:latestManual.confidenceScore,referenceKm:latestManual.referenceKm,...(Array.isArray(latestManual.appliedBbmIds)?{appliedBbmIds:latestManual.appliedBbmIds.slice()}:{})};
 return{ok:true,restored:'manual-history'};
}
if(latestFull){
 const profile=typeof FuelTankProfile!=='undefined'&&typeof FuelTankProfile.get==='function'?FuelTankProfile.get(vehicleId):null;
 if(!profile||!Number.isFinite(Number(profile.tankCapacityLiter))||Number(profile.tankCapacityLiter)<=0){delete veh.fuelState;return{ok:true,cleared:true,reason:'tank-profile-unavailable'};}
 syncFuelStateFromFullTankBbm(vehicleId,latestFull,true);
 return{ok:true,restored:'full-tank',bbmId:latestFull.id};
}
// fuelState 'auto-bbm-log' lama (parsial yang dulu dibekukan) tidak punya sumber pembanding; biarkan.
if(state&&state.estimatedSource==='auto-bbm-log')return{ok:true,preserved:'legacy-auto'};
// Tidak ada lagi sumber baseline yang dapat dipertanggungjawabkan.
// Hapus state turunan lama agar UI tidak menyajikan fuel bar palsu.
delete veh.fuelState;
return{ok:true,cleared:true};
}
// Alias kompatibilitas nama lama (S2746); satu-satunya implementasi adalah reconcileFuelStateFromLogs().
function reconcileFuelStateAfterBbmMutation(vehicleId){return reconcileFuelStateFromLogs(vehicleId);}

// Wrapper kompatibilitas (S2434): parsial tidak lagi membekukan hasil estimasi ke fuelState.
function syncFuelStateFromEstimator(vehicleId){return reconcileFuelStateFromLogs(vehicleId);}
// syncFuelStateFromFullTankBbm(vehicleId) — SESI FUEL-AUTOSYNC-01 (scoped,
// bagian dari rencana "Fuel Estimation Auto-Update"): kalau BBM log yang
// barusan disimpan/diedit itu FULL TANK, tulis PERMANEN
// D.vehicles[i].fuelState.currentFuelLiter = tankCapacityLiter (ground
// truth -- full tank = 100%, asumsi yang SAMA PERSIS yang sudah dipakai
// FuelBarCorrection._currentEstimate() fallback #2 di fuel-intelligence-
// ui.js, TAPI sebelumnya cuma dibaca on-the-fly saat FuelCard render, TIDAK
// PERNAH benar-benar ditulis ke fuelState). Ini menutup gap: sebelum sesi
// ini, FuelPredictionEngine/FuelInsightEngine.getReserveStatus() baca
// fuelState.currentFuelLiter LANGSUNG (0 fallback ke log BBM) -- field itu
// CUMA ditulis oleh FuelBarCorrection.save() (tombol "⚙️ Koreksi" manual),
// jadi prediksi jarak/status cadangan selalu "Data BBM saat ini belum ada
// (lakukan Koreksi BBM dulu)" walau user rajin catat full-tank fill.
// Sekarang ikut ditulis otomatis, confidence 90 (di bawah manual/100 --
// full tank itu ground truth objektif tapi tetap estimasi tidak langsung
// dibanding pembacaan speedometer fisik lewat "⚙️ Koreksi").
// SENGAJA TIDAK menangani isi BBM PARSIAL (opts.fullTank=false) -- itu
// butuh formula akumulasi/depletion berbasis km terpisah (rencana sesi
// lain, 1 task = 1 sesi) supaya tidak nulis angka yang salah. 100% REUSE
// FuelTankProfile.get()/FuelGaugeEngine.calculateFuelBar() (SUDAH ADA) --
// 0 rumus konversi baru ditulis di sini. Guard typeof FuelTankProfile/
// FuelGaugeEngine (pola sama semua konsumen fuel-* lain): kalau salah satu
// modul belum dimuat (mis. dipanggil dari test yang cuma load tx-bbm.js
// sendirian tanpa fuel-*.js), fungsi diam saja -- TIDAK PERNAH bikin
// recordBbmLog()/BBM._saveInner() gagal cuma gara-gara sync opsional ini.
function syncFuelStateFromFullTankBbm(vehicleId,bbmLog,forceRebuild){
if(typeof FuelTankProfile==='undefined'||typeof FuelGaugeEngine==='undefined')return;
if(typeof D==='undefined'||!D.vehicles)return;
const veh=D.vehicles.find(v=>v.id===vehicleId);
if(!veh)return;
const profile=FuelTankProfile.get(vehicleId);
const capacity=profile&&Number(profile.tankCapacityLiter)>0?Number(profile.tankCapacityLiter):(Number(veh.fuelTankCapacityLiter)>0?Number(veh.fuelTankCapacityLiter):null);
if(!capacity)return;
// Tanggal log adalah waktu kejadian, bukan waktu edit/simpan. Full tank
// pada tanggal yang sama menang atas koreksi manual (tie-break eksplisit),
// tetapi log lama tidak boleh menimpa koreksi yang lebih baru.
const logDate=bbmLog&&bbmLog.date?String(bbmLog.date).slice(0,10):new Date().toISOString().slice(0,10);
const existingDate=veh.fuelState&&veh.fuelState.correctedAt?String(veh.fuelState.correctedAt).slice(0,10):'';
if(!forceRebuild&&existingDate&&existingDate>logDate)return;
_fuelSnapshotLegacyManual(veh);
const liter=capacity;
const barRes=FuelGaugeEngine.calculateFuelBar(vehicleId,liter);
veh.fuelState={
currentFuelBar:barRes.ok?barRes.bar:(profile&&profile.fuelBarCount||8),
currentFuelLiter:liter,
correctedAt:logDate+'T23:59:59',
estimatedSource:'auto-bbm-log-full',
confidenceScore:90,
// referenceKm -- FUEL-AUTOSYNC-04 (Sesi 1 asli rencana "Fuel Estimation
// Auto-Update"): km kendaraan SAAT titik acuan ini ditulis (log BBM full
// tank yg baru disimpan/diedit SUDAH masuk D.bbmLogs sebelum baris ini
// jalan -- lihat recordBbmLog() -- jadi getVehicleKm() ikut membaca km
// log itu), 100% REUSE getVehicleKm() global (vehicle-core.js, SUDAH
// ADA). Dibutuhkan FuelStateEstimator.estimateCurrentLiter() utk hitung
// km yg ditempuh sejak titik acuan. Guard typeof: null kalau
// getVehicleKm() belum dimuat -- estimator sudah menangani
// referenceKm:null, TIDAK PERNAH menggagalkan sync ini gara-gara itu.
referenceKm:(bbmLog&&typeof bbmLog.km==='number'&&isFinite(bbmLog.km))?bbmLog.km:((typeof getVehicleKm==='function')?getVehicleKm(vehicleId):null),
};
if(Number.isFinite(Number(veh.fuelState.referenceKm)))veh.fuelState.appliedBbmIds=_fuelAppliedIdsAtBaseline(vehicleId,Number(veh.fuelState.referenceKm),bbmLog);
// Histori estimasi (opsional, lanjutan rencana Fuel Estimation Auto-
// Update): simpan snapshot fuelState yang barusan ditulis di atas.
// Guard typeof (sama prinsipnya dgn guard FuelTankProfile/FuelGaugeEngine
// di atas) -- diam kalau modul belum dimuat, TIDAK PERNAH menggagalkan
// recordBbmLog() gara-gara histori opsional ini.
if(typeof FuelStateHistory!=='undefined')FuelStateHistory.record(vehicleId,veh.fuelState);
}
// S2779 (Pola A): validasi KM & Liter SEBELUM mutasi apa pun di _saveTxInner. Dulu applyTxBbmFromTx()
// baru menolak SESUDAH transaksi tersimpan, dan toast peringatannya langsung ditimpa toast "Transaksi tersimpan"
// -> pengeluaran tercatat, log BBM tidak ada, tanpa pemberitahuan. null = boleh lanjut.
function validateTxBbmBeforeSave(){
const chk=document.getElementById('txSyncBbm');
if(!chk||!chk.checked)return null;
const panel=document.getElementById('txBbmPanel');
if(!panel||panel.style.display==='none')return null;
const km=parseFloat((document.getElementById('txBbmKm')||{}).value);
const liter=parseFloat((document.getElementById('txBbmLiter')||{}).value);
if(!(km>0)||!(liter>0))return 'Isi KM & Liter BBM dulu, atau hilangkan centang sinkron BBM';
const fields=prepareFuelLogFields({spbu:(document.getElementById('txBbmSpbu')||{}).value,jenis:(document.getElementById('txBbmJenis')||{}).value});
if(!fields.ok)return fields.reason;
return null;
}
// S2779 (Pola B): centang "Sinkron ke Catatan Mobil" dimatikan pada transaksi yang SUDAH tertaut log BBM
// = permintaan melepas log BBM. Form edit mencentang ulang panel tertaut, jadi mematikannya pasti disengaja.
function txBbmUnlinkRequested(existingTx){
if(!existingTx||!existingTx.bbmLinkId)return false;
if(!(D.bbmLogs||[]).some(b=>b&&b.id===existingTx.bbmLinkId))return false;
const chk=document.getElementById('txSyncBbm');
const panel=document.getElementById('txBbmPanel');
return !!(chk&&!chk.checked&&panel&&panel.style.display!=='none');
}
// Pola sama dgn cascade delTx() (runTxDeleteCascades): log dihapus, fuelState kendaraan direkonsiliasi dari log tersisa.
// Transaksi Keuangan TIDAK disentuh (hanya tautannya yang lepas).
function unlinkTxBbmFromTx(existingTx){
const log=(D.bbmLogs||[]).find(b=>b&&b.id===existingTx.bbmLinkId);
if(log){
D.bbmLogs=D.bbmLogs.filter(b=>b.id!==log.id);
if(typeof reconcileFuelStateFromLogs==='function')reconcileFuelStateFromLogs(log.vehicleId);
}
delete existingTx.bbmLinkId;
return log||null;
}
async function applyTxBbmFromTx(txId,amt,date,accId,note,existingTx){
const chk=document.getElementById('txSyncBbm');
if(!chk||!chk.checked)return;
const panel=document.getElementById('txBbmPanel');
if(!panel||panel.style.display==='none')return;
const km=parseFloat(document.getElementById('txBbmKm').value);
const liter=parseFloat(document.getElementById('txBbmLiter').value);
const harga=parseFloat(document.getElementById('txBbmHargaL').value);
if(!km||!liter){toast('⚠️ Isi KM & Liter BBM dulu, atau hilangkan centang sinkron BBM');return;}
const spbuRaw=document.getElementById('txBbmSpbu').value.trim();
let fullTank=document.getElementById('txBbmFull').checked;
const vehSel=document.getElementById('txBbmVehicle');
const vehicleId=vehSel&&vehSel.value?vehSel.value:((typeof VehicleScopedSOT!=='undefined'&&VehicleScopedSOT.ensureActive)?((VehicleScopedSOT.ensureActive()||{}).id||''):(typeof curVehicleId!=='undefined'&&curVehicleId)||'');
const jenisEl=document.getElementById('txBbmJenis');
const fields=prepareFuelLogFields({spbu:spbuRaw,jenis:jenisEl?jenisEl.value:undefined});
if(!fields.ok)throw new Error('TX_BBM_ODOMETER_INVALID:'+fields.reason);
const spbu=fields.spbu,jenis=fields.jenis;
if(fields.notices.length)toast('ℹ️ '+fields.notices[0]);
const lc=await confirmFuelLiterCostMismatch({liter,cost:amt,harga});
if(!lc.proceed)return false;
const validation=validateFuelLogInput({vehicleId,date,km,liter,existingBbmId:(existingTx&&existingTx.bbmLinkId)?existingTx.bbmLinkId:null});
if(!validation.ok)throw new Error('TX_BBM_ODOMETER_INVALID:'+validation.reason);
if(typeof confirmVehicleOdometerAdvance==='function'){const odo=await confirmVehicleOdometerAdvance({vehicleId,km,date,excludeId:(existingTx&&existingTx.bbmLinkId)?existingTx.bbmLinkId:null,source:'transaksi BBM'});if(!odo.ok){if(odo.cancelled)return false;throw new Error('TX_BBM_ODOMETER_INVALID:'+(odo.reason||'KM tidak valid'));}}
const seg=await confirmFuelSegmentAnomaly({vehicleId,date,km,liter,fullTank,existingBbmId:(existingTx&&existingTx.bbmLinkId)?existingTx.bbmLinkId:null});
if(!seg.proceed)return false;
fullTank=seg.fullTank;
// S2922: EDIT log tertaut mengubah dua segmen sekaligus -- peringatkan segmen lain yang jadi ganjil (sinkron bila aman).
if(existingTx&&existingTx.bbmLinkId){
let _ci=confirmFuelChangeImpact(analyzeFuelLogChangeImpact({op:'edit',logId:existingTx.bbmLinkId,vehicleId,patch:{km,liter,fullTank,segmentFlag:seg.segmentFlag},ignoreEndId:existingTx.bbmLinkId}));
if(_ci&&typeof _ci.then==='function')_ci=await _ci;
if(!_ci.proceed)return false;
}
const result=recordBbmLog({
vehicleId,date,km,liter,harga,cost:amt,spbu,fullTank,note,accountId:accId,jenis,segmentFlag:seg.segmentFlag,
txId,existingBbmId:(existingTx&&existingTx.bbmLinkId)?existingTx.bbmLinkId:null
});
if(!result||result.ok===false)throw new Error('TX_BBM_ODOMETER_INVALID:'+((result&&result.reason)||'Catatan BBM tidak valid'));
if(!existingTx||!existingTx.bbmLinkId){
const tx=existingTx||D.transactions.find(t=>t.id===txId);
if(tx)tx.bbmLinkId=result.bbmId;
}
toast('⛽ Catatan BBM tersinkron ke Catatan Mobil');
}
