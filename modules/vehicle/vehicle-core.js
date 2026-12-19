// vehicle-core.js — Domain Vehicle core: CRUD kendaraan, KM (log & estimasi konsumsi/rp-per-km),
// Pajak Kendaraan (STNK tahunan/5-tahunan + SPT Tahunan pribadi), SIM, proactive reminders
// (dashboard), dan Car Notes tab (filter periode, edit KM cepat, wrapper BBM).
// Dipindah ke modules/vehicle/vehicle-core.js (Sesi 8 restrukturisasi folder — lihat
// docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// Dipisah dari tukang-absensi.js (2026-07-12, split file besar bagian ke-4,
// lanjutan langsung dari bagian ke-1 Chat Action, ke-2 Storage/Archive & ke-3 Sparepart/Servis di
// sesi yang sama). Sisa file asal (tukang-absensi.js) sekarang murni domain
// Tukang (absensi/payroll) — akan di-rename/dipindah jadi tukang-absensi.js di bagian ke-5 (terakhir).
// PENTING: file ini HARUS dimuat sesuai urutan build.js (GROUP_A/GROUP_B) — lihat urutan grup di
// header tukang-absensi.js. Ditempatkan tepat setelah features-tukang-kendaraan-
// storage.js, sebelum chat-action.js/data-archive.js/sparepart-servis.js (yang tidak butuh apa pun
// dari file ini) & features-aiwidget-reminder-gdrive-search.js (yang memanggil getVehicleKm() dst
// dari file ini).
/* moved to modules-render.js: renderVehicleSelect */
function selectVehicle(id){const r=(typeof VehicleScopedSOT!=='undefined'&&VehicleScopedSOT.setActive)?VehicleScopedSOT.setActive(id):{ok:!!id};if(!r.ok)return;curVehicleId=r.vehicleId;/* S2433: siapkan kategori kendaraan baru walau bukan tab Servis (idempoten, memo per kendaraan) */try{if(typeof Sparepart!=='undefined'&&typeof Sparepart.repairCategoryProjection==='function')Sparepart.repairCategoryProjection();}catch(_e){void _e;}renderVehicleSelect();renderCnTab();}
// isVehicleOwnershipSelf(vehicleId) — helper REUSE dari OwnershipEngine (Sesi 196,
// Ownership Sync Vehicle/Car Notes/Fuel/Servis/Reminder/Dashboard/Report/AI).
// Balikin true kalau kepemilikan EFEKTIF kendaraan ini SELF (termasuk kendaraan
// lama yg belum punya field `ownership` sama sekali — via OwnershipEngine.resolve()
// otomatis fallback ke SELF/DEFAULT, jadi 100% backward compatible, TIDAK ada
// kendaraan existing yang tiba-tiba ke-exclude). Balikin false kalau ownership-nya
// salah satu dari INVESTOR/CUSTOMER/THIRD_PARTY/FAMILY — dikecualikan dari agregat
// LINTAS-KENDARAAN (fleetSummary/reminder fleet-wide/cost trend fleet-wide/
// Dashboard/AI briefing) — TAPI TIDAK dari tampilan per-kendaraan (Car Notes tab
// kendaraan terpilih, vehicleOverview(vehicleId)/fuel-dashboard dst tetap normal
// kalau diakses langsung by id), sama persis pola isAccOwnershipSelf/
// isAssetOwnershipSelf/isHoldingOwnershipSelf/isCobekOwnershipSelf (Sesi 192-194).
// Guard typeof OwnershipEngine/D: kalau engine/data belum dimuat, fallback true
// (anggap SELF/tidak exclude apa pun) — pola sama persis guard fungsi lain di file
// ini.
function isVehicleOwnershipSelf(vehicleId){
if(typeof OwnershipEngine==='undefined')return true;
if(typeof D==='undefined'||!D.vehicles)return true;
const v=D.vehicles.find(x=>x.id===vehicleId);
if(!v)return true;
return OwnershipEngine.resolve(v).type==='SELF';
}
// resolveVehicleAssetLink(assetId) — S506 Vehicle ↔ Asset Identity Link (lihat
// PROMPT IMPLEMENTASI S506, Option A: D.vehicles.assetId → D.assets.id). Validasi
// SEBELUM disimpan sbg vehicle.assetId (dipanggil dari saveVehicle() di bawah):
// assetId harus merujuk ke entry D.assets yang BENAR-BENAR ADA DAN
// asset.jenis==='Kendaraan' -- selain itu (tidak ada / jenis lain / assetId
// kosong) dianggap TIDAK valid, balikin null (bukan bikin link asal-asalan,
// bukan bikin asset baru otomatis, sesuai guardrail §3/§20 prompt). PURE
// function (tidak sentuh DOM), hanya baca D.assets + sameId() (pola sama
// persis validasi assetId lain di project, mis. resolveTxAssetSplit()).
function resolveVehicleAssetLink(assetId){
if(!assetId)return null;
const a=(D.assets||[]).find(x=>x&&sameId(x.id,assetId));
if(!a||a.jenis!=='Kendaraan')return null;
return a;
}
// resolveLinkedVehicleAsset(vehicle) — S507 Vehicle ↔ Asset Read-Only Bridge (lihat
// PROMPT IMPLEMENTASI S507). Cukup delegasi ke resolveVehicleAssetLink() (S506) yang
// sudah tepat: validasi assetId ADA di D.assets DAN jenis==='Kendaraan', balikin null
// kalau orphan/tidak valid. PURE function, TIDAK sentuh DOM/D, TIDAK ada SSOT baru —
// vehicle.assetId tetap satu-satunya pointer, D.assets tetap sumber data finansial.
function resolveLinkedVehicleAsset(vehicle){
if(!vehicle)return null;
return resolveVehicleAssetLink(vehicle.assetId);
}
// resolveVehicleByAssetId(assetId) — S509c Asset -> Vehicle Reverse Navigation
// (lihat PROMPT IMPLEMENTASI S509c). Arah BALIK dari resolveVehicleAssetLink()
// (S506): dari sebuah assetId, cari D.vehicles[] mana (kalau ada) yang
// v.assetId-nya menunjuk ke assetId itu. PURE function (tidak sentuh DOM),
// hanya baca D.vehicles + sameId() -- pola & guard sama persis
// resolveVehicleAssetLink(). Tidak ada index/cache baru, cukup .find() linear
// (jumlah kendaraan kecil, sama seperti pola lain di file ini). Kalau ada
// lebih dari 1 vehicle yang assetId-nya sama (data kotor/edge case, seharusnya
// tidak terjadi lewat alur UI normal karena tiap vehicle hanya boleh pilih 1
// asset), balikin MATCH PERTAMA yang ditemukan (urutan D.vehicles) -- tidak
// dianggap error, cuma diambil salah satu secara deterministik.
function resolveVehicleByAssetId(assetId){
if(!assetId)return null;
return (D.vehicles||[]).find(v=>v&&sameId(v.assetId,assetId))||null;
}
// vehAssetBridgeHtml(v) — S507: bangun potongan HTML read-only utk kartu Kelola
// Kendaraan (dipanggil dari vehMetaText() di bawah). TIDAK copy nilai/owners ke
// vehicle, cuma BACA live dari D.assets tiap render lewat resolveLinkedVehicleAsset().
// 3 kondisi (sesuai §UI REQUIREMENT prompt S507):
//   1) v.assetId kosong -> "Belum terhubung ke Buku Aset"
//   2) v.assetId ada TAPI resolve gagal (asset dihapus/jenis berubah) -> warning orphan,
//      assetId TIDAK dihapus di sini (itu tanggung jawab saveVehicle() saja, S506 §2C).
//   3) resolve sukses -> tampilkan nilai (fmtFull, reuse format-tema.js) & kalau
//      multi-owner (MultiOwnerEngine.getOwners(), reuse S390/406b, 0 rumus baru)
//      tampilkan ringkasan porsi "70% Budi · 30% Ayah". Aset single-owner (porsi 100%
//      1 baris) sengaja TIDAK menampilkan baris Kepemilikan (tidak menambah info).
// resolveVehicleAssetTitipan(a) — S508 Vehicle ↔ Asset Dana Titipan Bridge
// (lihat PROMPT IMPLEMENTASI S508). PURE, READ-ONLY, 0 rumus baru: hanya
// memanggil `DanaTitipanPortfolioAPI.build()` (SUDAH ADA, S485c/S499 — lihat
// dana-titipan-portfolio-presenter.js) lalu FILTER+JUMLAH baris `holdings[]`
// (lintas semua owner projection) yang `linkedAssetId===a.id` — angka
// `allocatedPrincipal` per baris itu sendiri SUDAH dihitung sepenuhnya oleh
// `build()` (via `_assetSplits()`/`MultiOwnerEngine.splitByPorsi()`, tidak
// diulang di sini); menjumlah baris yang sudah match assetId BUKAN rumus
// baru (pola sama persis `totals` reduce di dalam `build()` sendiri).
// Guard typeof DanaTitipanPortfolioAPI (module titipan opsional, sama pola
// guard MultiOwnerEngine di atas) & typeof build!=='function' -> null (TIDAK
// crash, TIDAK fallback ke estimasi apa pun -- sesuai guardrail §2 "kalau
// API tidak menyediakan data -> STOP" diterapkan di level tampilan: line
// Dana Titipan disembunyikan, bukan diisi 0/asumsi).
// Return: total Rp (number) kalau ADA minimal 1 holding titipan ber-
// `linkedAssetId===a.id` (termasuk 0 kalau totalnya kebetulan 0), atau
// `null` kalau aset ini TIDAK muncul di projection titipan sama sekali
// (aset belum pernah diatur porsi kepemilikan titipan eksplisit, ATAU
// hanya dimiliki SELF, ATAU module belum dimuat) -> caller (vehAssetBridgeHtml)
// menyembunyikan baris "Dana Titipan" sepenuhnya kalau null.
function resolveVehicleAssetTitipan(a){
if(!a||typeof DanaTitipanPortfolioAPI==='undefined'||typeof DanaTitipanPortfolioAPI.build!=='function')return null;
const projection=DanaTitipanPortfolioAPI.build();
if(!projection||!Array.isArray(projection.owners))return null;
let total=0,found=false;
projection.owners.forEach(o=>{
(o&&Array.isArray(o.holdings)?o.holdings:[]).forEach(h=>{
if(h&&h.linkedAssetId!=null&&sameId(h.linkedAssetId,a.id)){
found=true;
total+=h.allocatedPrincipal||0;
}
});
});
return found?total:null;
}
// vehAssetViewActionHtml(a) — S509b (PROMPT IMPLEMENTASI S509b, hasil audit
// S509): potongan HTML tombol/link navigasi "🔍 Lihat di Buku Aset", HANYA
// dipanggil dari vehAssetBridgeHtml() di bawah pada kondisi (3) resolve
// sukses (asset ADA & jenis==='Kendaraan' — sudah divalidasi
// resolveLinkedVehicleAsset() oleh caller, tidak diulang di sini). Reuse
// murni: data-action existing "Aset.openModal" (lihat modules/asset/aset.js)
// + dispatcher data-action/data-args generik yang sudah ada
// (features-helpers-global-security.js) — TIDAK ada modal baru, TIDAK ada
// router baru, TIDAK ada side effect apa pun sebelum Aset.openModal()
// dipanggil (read/navigation only, sesuai §6 prompt S509b). escapeHtml()
// dipakai utk asset.id di data-args (JSON string) — pola sama persis
// escapeHtml(a.name) di vehicleAssetLinkOptionsHtml() di atas.
function vehAssetViewActionHtml(a){
return '<button type="button" class="btn btn-ghost btn-sm u-fs10" data-action="Aset.openModal" data-args="'+escapeHtml(JSON.stringify([a.id]))+'">🔍 Lihat di Buku Aset</button>';
}
function vehAssetBridgeHtml(v){
if(!v.assetId)return '<div class="u-fs10 u-t2">Belum terhubung ke Buku Aset</div>';
const a=resolveLinkedVehicleAsset(v);
if(!a)return '<div class="u-fs10" style="color:var(--warning,#c77700)">⚠️ Link Buku Aset tidak ditemukan</div>';
let ownersLine='';
if(typeof MultiOwnerEngine!=='undefined'){
const res=MultiOwnerEngine.getOwners(a);
if(res&&res.ok&&res.isMultiOwner){
ownersLine=(typeof ownerShareLine==='function')?ownerShareLine(res.owners,a.nilai):res.owners.filter(o=>o.porsi>0).map(o=>Math.round(o.porsi)+'% '+escapeHtml(o.ownerName||'?')).join(' · ');
}
}
const nilaiText=typeof fmtFull==='function'?fmtFull(a.nilai||0):('Rp '+(a.nilai||0));
// titipanTotal — S508: baris "Dana Titipan" HANYA tampil kalau
// resolveVehicleAssetTitipan() balikin data (bukan null) — lihat komentar
// helper di atas utk kondisi persisnya.
const titipanTotal=resolveVehicleAssetTitipan(a);
const titipanLine=(titipanTotal!=null)?('<br>Dana Titipan: '+(typeof fmtFull==='function'?fmtFull(titipanTotal):('Rp '+titipanTotal))):'';
// viewActionLine — S509b: tombol navigasi ke Aset.openModal(), HANYA di
// kondisi ini (resolve sukses) — lihat vehAssetViewActionHtml() di atas.
const viewActionLine='<br>'+vehAssetViewActionHtml(a);
return '<div class="u-fs10 u-t2">🔗 Terhubung ke Buku Aset<br>Nilai: '+nilaiText+(ownersLine?('<br>Kepemilikan: '+ownersLine):'')+titipanLine+viewActionLine+'</div>';
}
// vehicleAssetLinkOptionsHtml(currentAssetId) — bangun <option> list utk dropdown
// "🔗 Hubungkan ke Buku Aset" (modal Kelola Kendaraan, S506 §2B): opsi pertama
// selalu "— Tidak terhubung —" (biar user bisa lepas link secara eksplisit,
// guardrail §2B), sisanya HANYA D.assets yang jenis==='Kendaraan' (Tanah/Rumah/
// Emas/Investasi/dst sengaja TIDAK ditampilkan, sesuai scope §2B). PURE function,
// hanya baca D.assets.
function vehicleAssetLinkOptionsHtml(currentAssetId){
const opts=['<option value="">— Tidak terhubung —</option>'];
(D.assets||[]).filter(a=>a&&a.jenis==='Kendaraan').forEach(a=>{
opts.push('<option value="'+a.id+'"'+(sameId(a.id,currentAssetId)?' selected':'')+'>'+escapeHtml(a.name||'?')+'</option>');
});
return opts.join('');
}
// _populateVehAssetLinkSelect(v) — helper DOM (S506, reuse pola persis
// _populateVehOwnershipSelect() di atas) dipakai openVehicleModal (tambah baru,
// v=null) & editVehicle (v=kendaraan existing, assetId-nya kalau ada otomatis
// ke-select).
function _populateVehAssetLinkSelect(v){
const sel=document.getElementById('vehAssetId');
if(!sel)return;
sel.innerHTML=vehicleAssetLinkOptionsHtml(v&&v.assetId);
}
/* moved to modules-render.js: renderCarImportVehicleSelect */
let vehEditIdx=null;
// Field per Jenis Kendaraan (KW-165, lanjutan sesi KW-164 — sebelumnya cuma 1 field generik
// "Interval Servis (KM)" buat semua jenis kendaraan). Motor: 1 interval (oli mesin). Mobil: oli
// mesin & oli transmisi punya interval beda jauh (mesin ~5rb km, transmisi puluhan ribu km) jadi
// dipisah 2 field. Listrik: tidak ada oli mesin sama sekali, field interval KM diganti Kapasitas
// Baterai (kWh) — dipakai kartu Vehicle Intelligence/estimasi jarak tempuh, bukan reminder ganti oli.
const VEH_JENIS_DEFAULT_INTERVAL={motor:3000,mobil:5000};
function vehIntervalSotValue(v,componentId,name){
  try{
    if(typeof ServiceIntervalSOT!=='undefined'&&ServiceIntervalSOT&&typeof ServiceIntervalSOT.active==='function'){
      const r=ServiceIntervalSOT.active({serviceComponentId:componentId||null,name:name||''},v&&v.id);
      if(r&&Number(r.intervalKm)>0)return Number(r.intervalKm);
    }
  }catch(_e){/* interval UI remains usable if SOT is unavailable during bootstrap */}
  // No legacy vehicle-level interval fallback: the active interval belongs
  // exclusively to the new ServiceIntervalSOT -> VehicleCarNotesSOT chain.
  return null;
}

// _vehCapacityFieldsHtml(v) — 2 field opsional "Kapasitas Angkut Maksimal (kg)"
// & "Kapasitas Volume Box/Bagasi (m³)", khusus kendaraan operasional Shop
// (jenis motor/mobil, TIDAK wajib diisi). Dipakai TripEngine.vehicleCapacity()
// (cobek-pricing.js) via DeliveryPlanUI.calc() (delivery-plan-ui.js) — lihat
// AUDIT-DESAIN-inventory-transfer-pengiriman-kategori.md #3. Disimpan sbg
// v.capacityKg/v.capacityM3, TIDAK menyentuh field BBM (fuel-tank-profile.js,
// kapasitas liter) yang sudah ada — 2 hal yang beda.
function _vehCapacityFieldsHtml(v){
v=v||{};
return '<div class="u-grid2"><div class="fg u-mb0"><label class="fl">Kapasitas Angkut Maks (kg, opsional)</label><input type="number" step="0.1" class="fi" id="vehCapacityKg" placeholder="cth. 100" inputmode="decimal" value="'+(v.capacityKg||'')+'"></div>'
+'<div class="fg u-mb0"><label class="fl">Kapasitas Volume Box (m³, opsional)</label><input type="number" step="0.001" class="fi" id="vehCapacityM3" placeholder="cth. 0.05" inputmode="decimal" value="'+(v.capacityM3||'')+'"></div></div>'
+'<div class="fg u-mb0"><label class="fl">Kapasitas Tangki BBM (liter, opsional)</label><input type="number" step="0.1" min="0" class="fi" id="vehFuelTankCapacity" placeholder="cth. 5.5" inputmode="decimal" value="'+(v.fuelTankCapacityLiter||'')+'"><div style="font-size:11px;color:var(--text2);margin-top:4px;line-height:1.5">Isi sesuai spesifikasi pabrikan. Dipakai hanya untuk mendeteksi pengisian BBM yang tidak wajar; tidak mengubah rumus konsumsi.</div></div>'
+'<div style="font-size:11px;color:var(--text2);margin:-6px 0 12px;line-height:1.5">Dipakai fitur 🚚 Rencana Pengiriman utk cek muatan (AMAN/HAMPIR OVERLOAD/OVERLOAD) — kosongkan kalau kendaraan ini bukan utk operasional Shop.</div>';
}
function vehJenisFieldsHtml(jenis,v){
v=v||{};
if(jenis==='mobil'){
return '<div class="fg"><label class="fl">Interval Servis Oli Mesin (KM)</label><input type="number" class="fi" id="vehInterval" placeholder="5000" inputmode="numeric" value="'+(vehIntervalSotValue(v,'oli-mesin','Oli Mesin')||'')+'"></div>'
+'<div class="fg"><label class="fl">Interval Servis Oli Transmisi (KM)</label><input type="number" class="fi" id="vehOliTransInterval" placeholder="20000" inputmode="numeric" value="'+(vehIntervalSotValue(v,null,'Oli Transmisi')||'')+'"></div>'
+_vehCapacityFieldsHtml(v);
}
if(jenis==='listrik'){
return '<div class="fg"><label class="fl">Kapasitas Baterai (kWh)</label><input type="number" step="0.1" class="fi" id="vehBatteryCapacity" placeholder="5.5" inputmode="decimal" value="'+(v.batteryCapacityKwh||'')+'"><div style="font-size:11px;color:var(--text2);margin-top:4px">Kendaraan listrik tidak ganti oli, jadi tidak ada interval servis KM — kapasitas baterai dipakai buat estimasi jarak tempuh & pengingat servis berkala lain (rem/ban/aki).</div></div>';
}
const legacyChecked=v&&v.serviceMaintenanceProfile&&v.serviceMaintenanceProfile.mode==='legacy'?' checked':'';
return '<div class="fg"><label class="fl">Interval Servis (KM)</label><input type="number" class="fi" id="vehInterval" placeholder="3000" inputmode="numeric" value="'+(vehIntervalSotValue(v,'oli-mesin','Oli Mesin')||'')+'"></div>'
+'<label style="display:flex;align-items:flex-start;gap:8px;margin:-2px 0 12px;cursor:pointer"><input type="checkbox" id="vehLegacyServiceMode"'+legacyChecked+'><span><b>🛠️ Motor lama — mode maintenance Car Notes</b><span style="display:block;font-size:10px;color:var(--text2);margin-top:2px;line-height:1.45">Pakai riwayat servis + KM aktual sebagai baseline. Tidak membuat jadwal KPB motor baru.</span></span></label>'
+_vehCapacityFieldsHtml(v);
}
let _vehMaintenanceTemplateRenderToken=0;
async function renderVehMaintenanceTemplatePreview(vehicle){
const wrap=document.getElementById('vehMaintenanceTemplateWrap');
if(!wrap)return;
const token=++_vehMaintenanceTemplateRenderToken;
const v=vehicle||((vehEditIdx!==null&&vehEditIdx!==undefined)?D.vehicles[vehEditIdx]:null)||{};
const jenis=(document.getElementById('vehJenis')&&document.getElementById('vehJenis').value)||v.jenis||'motor';
const name=(document.getElementById('vehName')&&document.getElementById('vehName').value.trim())||v.name||'';
if(typeof VehicleMaintenanceTemplateEngine==='undefined'){
 wrap.innerHTML='<div class="u-hint10">Template perawatan dinamis belum tersedia pada build ini.</div>';return;
}
wrap.innerHTML='<div style="padding:10px 12px;border:1px solid var(--border2);border-radius:12px;background:var(--surface2);font-size:11px;color:var(--text2)">⏳ Menyiapkan template kategori &amp; komponen perawatan...</div>';
let template=null;
try{
 if(v&&v.maintenanceTemplate&&v.maintenanceTemplate.vehicleType===jenis&&Array.isArray(v.maintenanceTemplate.components))template=JSON.parse(JSON.stringify(v.maintenanceTemplate));
 else template=await VehicleMaintenanceTemplateEngine.build({vehicleType:jenis,name,modelId:v.modelId,modelName:v.modelDisplayName||v.name,year:v.modelYear,variant:v.modelVariant,engineCc:v.modelEngineCc,catalogId:v.catalogId||null,vehicleId:v.id});
}catch(e){console.warn('[S1868] template preview failed',e);wrap.innerHTML='<div class="u-hint10">⚠️ Template belum dapat dibuat. Kendaraan tetap bisa disimpan.</div>';return;}
if(token!==_vehMaintenanceTemplateRenderToken)return;
const cats=(template.categories||[]).map(cat=>{
 const comps=(cat.components||[]).map(c=>'<label style="display:flex;align-items:flex-start;gap:8px;padding:5px 0;cursor:pointer"><input type="checkbox" class="veh-maint-component" value="'+escapeHtml(String(c.componentId))+'" '+(c.selected!==false?'checked':'')+'><span><b>'+escapeHtml(c.componentName||'')+'</b><span style="display:block;font-size:10px;color:var(--text3)">'+escapeHtml(c.source||'service-master')+(c.intervalLabel?' · '+escapeHtml(c.intervalLabel):'')+(c.needsReview?' · ⚠ review':'')+'</span></span></label>').join('');
 return '<div style="margin-top:8px"><div style="font-size:11px;font-weight:700">'+escapeHtml(cat.icon||'🧰')+' '+escapeHtml(cat.masterCategory||'Lainnya')+'</div>'+comps+'</div>';
}).join('');
const status=template.identificationStatus==='resolved'?'Model teridentifikasi':template.modelId?'Model terpilih':'Template generik berdasarkan jenis kendaraan';
wrap.dataset.templateJson=JSON.stringify(template);
wrap.innerHTML='<div style="border:1px solid var(--border2);border-radius:12px;padding:10px 12px;background:var(--surface2)"><div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div style="font-size:12px;font-weight:700">🛠️ Template Perawatan Berkala</div><span class="acc-chip">'+escapeHtml(status)+'</span></div><div style="font-size:10px;color:var(--text2);margin:4px 0 8px;line-height:1.5">Centang komponen yang ingin dipakai. Interval hanya memakai data Service Master/evidence katalog; sistem tidak mengarang interval baru.</div>'+ (cats||'<div class="u-hint10">Belum ada komponen yang dapat dipetakan.</div>') +'</div>';
}
function _readVehMaintenanceTemplateSelection(){
const wrap=document.getElementById('vehMaintenanceTemplateWrap');
if(!wrap||!wrap.dataset.templateJson)return null;
try{const t=JSON.parse(wrap.dataset.templateJson);const ids=Array.from(wrap.querySelectorAll('.veh-maint-component:checked')).map(x=>x.value);return typeof VehicleMaintenanceTemplateEngine!=='undefined'&&VehicleMaintenanceTemplateEngine.applySelection?VehicleMaintenanceTemplateEngine.applySelection(t,ids):t;}catch(e){return null;}
}
function onVehJenisChange(){
const jenisEl=document.getElementById('vehJenis');
const wrap=document.getElementById('vehJenisFieldsWrap');
if(!jenisEl||!wrap)return;
const jenis=jenisEl.value||'motor';
const editing=(vehEditIdx!==null&&vehEditIdx!==undefined)?D.vehicles[vehEditIdx]:null;
wrap.innerHTML=vehJenisFieldsHtml(jenis,editing);
if(!editing){
const def=VEH_JENIS_DEFAULT_INTERVAL[jenis];
const intervalEl=document.getElementById('vehInterval');
if(def&&intervalEl&&!intervalEl.value)intervalEl.value=def;
}
renderVehMaintenanceTemplatePreview(editing||null);
}
function openVehicleModal(){
vehEditIdx=null;
renderVehicleManageList();
document.getElementById('vehFormLabel').textContent='Nama Kendaraan Baru';
document.getElementById('vehName').value='';
document.getElementById('vehEmoji').value='🏍️';
const jenisEl=document.getElementById('vehJenis');
if(jenisEl)jenisEl.value='motor';
onVehJenisChange();
const kmWrap=document.getElementById('vehKmAwalWrap');if(kmWrap)kmWrap.style.display='';
document.getElementById('vehSaveBtn').textContent='+ Tambah Kendaraan';
_populateVehOwnershipSelect(null);
_populateVehAssetLinkSelect(null);
// vehNilaiWrap (Opsi A — auto-create Asset, lihat AUDIT-SYNC-ASET-KEPEMILIKAN-
// SENDIRI-KE-BUKU-ASET.md): kendaraan baru belum punya tautan Aset apa pun,
// jadi field nilai selalu ditampilkan di sini (dipakai saveVehicle() kalau
// user tidak memilih link manual & ownership SELF -- lihat _syncVehNilaiWrap()).
_syncVehNilaiWrap(null);
openModal('vehicleModal');
}
// _syncVehNilaiWrap(v) — Opsi A (AUDIT-SYNC-ASET-KEPEMILIKAN-SENDIRI-KE-BUKU-
// ASET.md): tampil/sembunyikan field "Nilai/Harga Kendaraan" & reset isinya.
// Field ini HANYA relevan kalau kendaraan ini belum tertaut valid ke 1 entry
// Buku Aset (v=null saat tambah baru, ATAU v ada tapi resolveLinkedVehicleAsset(v)
// gagal/kosong) -- begitu sudah tertaut, nilai "tinggal" di Buku Aset (S506
// tetap SSOT finansial), field ini disembunyikan supaya tidak menyiratkan ada
// 2 tempat isi nilai. Dipanggil dari openVehicleModal (v=null) & editVehicle
// (v=existing).
function _syncVehNilaiWrap(v){
const wrap=document.getElementById('vehNilaiWrap');
if(!wrap)return;
const alreadyLinked=!!(v&&resolveLinkedVehicleAsset(v));
wrap.style.display=alreadyLinked?'none':'';
const nilaiEl=document.getElementById('vehNilai');
if(nilaiEl)nilaiEl.value='';
}
// _populateVehOwnershipSelect(v) — helper (S231, reuse OwnershipEngine) dipakai openVehicleModal
// (tambah baru, v=null) & editVehicle (v=kendaraan existing). Kendaraan lama tanpa field
// ownership: resolve() fallback ke SELF/DEFAULT, sama pola dgn Akun/Aset.
function _populateVehOwnershipSelect(v){
const ownSel=document.getElementById('vehOwnership');
if(!ownSel)return;
if(typeof OwnershipEngine!=='undefined'){
ownSel.innerHTML=OwnershipEngine.TYPES.map(t=>'<option value="'+t+'">'+escapeHtml(OwnershipEngine.label(t))+'</option>').join('');
ownSel.value=OwnershipEngine.resolve(v||{}).type;
}else{
ownSel.innerHTML='<option value="SELF">Milik Sendiri</option>';
ownSel.value='SELF';
}
}
function editVehicle(i){
vehEditIdx=i;
const v=D.vehicles[i];
renderVehicleManageList();
document.getElementById('vehFormLabel').textContent='Edit Kendaraan';
document.getElementById('vehName').value=v.name;
document.getElementById('vehEmoji').value=v.emoji||'🏍️';
const jenisEl=document.getElementById('vehJenis');
if(jenisEl)jenisEl.value=v.jenis||'motor';
onVehJenisChange();
const kmWrap=document.getElementById('vehKmAwalWrap');if(kmWrap)kmWrap.style.display='none';
document.getElementById('vehSaveBtn').textContent='Simpan Perubahan';
_populateVehOwnershipSelect(v);
_populateVehAssetLinkSelect(v);
_syncVehNilaiWrap(v);
openModal('vehicleModal');
}
// _autoCreateVehicleAsset(v,ownership) — Opsi A (AUDIT-SYNC-ASET-KEPEMILIKAN-
// SENDIRI-KE-BUKU-ASET.md, keputusan produk): dipanggil dari saveVehicle()
// SETELAH v.assetId final (baik dari link manual dropdown ATAU masih kosong).
// 2 cabang:
//  1) v.assetId SUDAH terisi (manual link ATAU aset auto-created sesi lalu):
//     kalau resolve ke aset yang `autoCreatedFromVehicleId===v.id` (aset itu
//     lifecycle-nya "milik" fitur ini, BUKAN link manual user ke aset lain),
//     sinkron `ownership` aset itu SATU ARAH ke ownership kendaraan (sama
//     pola Aset->Akun sync existing di aset.js) -- supaya kalau kendaraan
//     diubah dari SELF ke non-SELF, `isAssetOwnershipSelf()` otomatis
//     mengecualikannya dari Total Aset/Net Worth (jawaban Q2 audit) TANPA
//     cascade-delete aset (tetap ada, cuma tidak lagi dihitung SELF).
//     `name` aset itu JUGA disinkron satu arah (gap ditemukan di audit
//     lanjutan: sebelum ini kalau kendaraan di-rename, nama di Buku Aset
//     tetap yang lama) -- pola sama persis ownership, HANYA berlaku utk
//     aset auto-created (autoCreatedFromVehicleId cocok), BUKAN aset hasil
//     link manual. Aset hasil LINK MANUAL ke entry lain (tanpa tag ini)
//     TIDAK disentuh sama sekali -- tetap murni referensi read-only sesuai
//     S506.
//  2) v.assetId KOSONG & ownership==='SELF': otomatis buat 1 entry Buku Aset
//     baru jenis Kendaraan (nilai awal dari field opsional #vehNilai di modal
//     -- kosong dianggap 0, Net Worth tetap 0 sampai user lengkapi manual di
//     Buku Aset, TIDAK memaksa isi angka), lalu v.assetId diarahkan ke situ.
//     ownership!=='SELF' & assetId kosong -> TIDAK ngapa-ngapain (kendaraan
//     bukan milik sendiri memang tidak seharusnya otomatis masuk Buku Aset
//     pribadi).
function _autoCreateVehicleAsset(v,ownership){
if(v.assetId){
const a=resolveVehicleAssetLink(v.assetId);
if(a&&a.autoCreatedFromVehicleId===v.id){a.ownership=ownership;a.name=v.name;}
return;
}
if(ownership!=='SELF')return;
// R5 #48: pulihkan tautan aset otomatis yang sama agar pilihan "Tidak terhubung" tidak menggandakan kendaraan di Buku Aset.
const prior=(D.assets||[]).find(a=>a&&String(a.autoCreatedFromVehicleId)===String(v.id));
if(prior){v.assetId=prior.id;prior.ownership='SELF';prior.name=v.name;return'relinked';}
const nilaiEl=document.getElementById('vehNilai');
const nilai=nilaiEl&&nilaiEl.value!==''?(typeof calcPreviewValue==='function'?calcPreviewValue(nilaiEl.value):(parseFloat(nilaiEl.value)||0)):0;
if(!Number.isFinite(nilai)||nilai<=0||nilai>999000000000)return'invalid';
// zakatable:false -- keputusan eksplisit (bukan lupa isi), bukan default netral:
// kendaraan pakai-pribadi (bukan barang dagangan/investasi) bukan objek zakat
// maal secara fiqih, sama seperti default toggle "Kena Zakat" saat user
// bikin entry Aset manual (off by default). Tetap bisa diubah manual oleh
// user lewat modal Aset kalau kendaraan ybs memang diniatkan utk zakat.
const autoAsset={id:uid(),name:v.name,jenis:'Kendaraan',lokasi:'',nilai:nilai||0,tanggal:typeof todayStr==='function'?todayStr():'',zakatable:false,accountId:'',ownership:'SELF',vehTahun:null,vehCc:null,vehBbm:null,autoCreatedFromVehicleId:v.id};
AccountAssetCanonicalWriter.addAsset(autoAsset);
v.assetId=autoAsset.id;
return'created';
}
async function saveVehicle(){
const name=document.getElementById('vehName').value.trim();
const emoji=document.getElementById('vehEmoji').value||'🏍️';
const jenisEl=document.getElementById('vehJenis');
const jenis=jenisEl?(jenisEl.value||'motor'):'motor';
if(!name){toast('⚠️ Isi nama kendaraan');return;}
// Ownership (S231) — dibaca dari dropdown, divalidasi/dinormalisasi via OwnershipEngine.
const ownRawV=document.getElementById('vehOwnership')?.value;
const ownership=(typeof OwnershipEngine!=='undefined'&&OwnershipEngine.isValidType(ownRawV))?OwnershipEngine.normalize(ownRawV):(typeof OwnershipEngine!=='undefined'?OwnershipEngine.DEFAULT:'SELF');
const legacyServiceMode=jenis==='motor'&&!!document.getElementById('vehLegacyServiceMode')?.checked;
let interval,oliTrans=null,batteryCapacity=null;
// Kapasitas angkut (kg/m3) — cuma ada di DOM utk jenis motor/mobil (lihat
// _vehCapacityFieldsHtml() di atas), TIDAK ADA utk listrik. Opsional: kosong
// -> null (dihapus dari record), diisi -> disimpan v.capacityKg/v.capacityM3
// dipakai TripEngine.vehicleCapacity() (audit #3).
const capKgEl=document.getElementById('vehCapacityKg');
const capM3El=document.getElementById('vehCapacityM3');
const capacityKg=capKgEl?(parseFloat(capKgEl.value)||null):null;
const capacityM3=capM3El?(parseFloat(capM3El.value)||null):null;
const fuelTankCapEl=document.getElementById('vehFuelTankCapacity');
const fuelTankCapacityLiter=fuelTankCapEl?(parseFloat(fuelTankCapEl.value)||null):null;
if(jenis==='listrik'){
const batEl=document.getElementById('vehBatteryCapacity');
batteryCapacity=batEl?(parseFloat(batEl.value)||null):null;
interval=0;
} else {
const intervalEl=document.getElementById('vehInterval');
interval=intervalEl?(parseFloat(intervalEl.value)||VEH_JENIS_DEFAULT_INTERVAL[jenis]||3000):(VEH_JENIS_DEFAULT_INTERVAL[jenis]||3000);
if(jenis==='mobil'){
const transEl=document.getElementById('vehOliTransInterval');
oliTrans=transEl?(parseFloat(transEl.value)||null):null;
}
}
// Link Buku Aset (S506) — dibaca dari dropdown "🔗 Hubungkan ke Buku Aset",
// divalidasi via resolveVehicleAssetLink() (asset harus ada DAN jenis===
// 'Kendaraan'). Pilihan "— Tidak terhubung —" (value kosong) atau asset yang
// sudah tidak valid -> assetId DIHAPUS dari record (guardrail §2C: "field
// harus dihapus/di-set undefined sesuai konvensi schema existing", bukan
// disimpan sbg link yang tidak valid).
const vehAssetLinkEl=document.getElementById('vehAssetId');
const linkedAsset=vehAssetLinkEl?resolveVehicleAssetLink(vehAssetLinkEl.value):null;
if(vehEditIdx!==null&&vehEditIdx!==undefined){
if(typeof VehicleCanonicalWriter==='undefined')throw new Error('VehicleCanonicalWriter unavailable');
const editIdx=vehEditIdx;
const v=VehicleCanonicalWriter.updateByIndex(editIdx,current=>{
if(!current)throw new Error('vehicle not found');
current.name=name;current.emoji=emoji;current.jenis=jenis;current.ownership=ownership;
if(jenis==='listrik'&&batteryCapacity)current.batteryCapacityKwh=batteryCapacity;else delete current.batteryCapacityKwh;
if(capacityKg)current.capacityKg=capacityKg;else delete current.capacityKg;
if(capacityM3)current.capacityM3=capacityM3;else delete current.capacityM3;
if(fuelTankCapacityLiter)current.fuelTankCapacityLiter=fuelTankCapacityLiter;else delete current.fuelTankCapacityLiter;
if(linkedAsset)current.assetId=linkedAsset.id;else delete current.assetId;
return current;
});
if(jenis==='motor'&&legacyServiceMode&&typeof ServiceLegacyMaintenance!=='undefined')ServiceLegacyMaintenance.activate(v.id,{source:'vehicle-edit'});
if((jenis!=='motor'||!legacyServiceMode)&&v.serviceMaintenanceProfile&&v.serviceMaintenanceProfile.mode==='legacy')delete v.serviceMaintenanceProfile;
// Opsi A — auto-create Asset (lihat AUDIT-SYNC-ASET-KEPEMILIKAN-SENDIRI-KE-BUKU-ASET.md, keputusan produk "Opsi A"): kendaraan LAMA yang diedit & ownership-nya SELF tapi belum tertaut ke Buku Aset sama sekali otomatis dapat 1 entry Buku Aset baru juga, sama seperti kendaraan baru. Ini sekaligus jadi jalur backfill kendaraan lama tanpa migrasi massal. TIDAK auto-create kalau user barusan pilih link manual — itu tetap prioritas eksplisit user.
const existingTemplate=v.maintenanceTemplate&&v.maintenanceTemplate.vehicleType===jenis?v.maintenanceTemplate:null;
const selectedTemplate=_readVehMaintenanceTemplateSelection();
if(selectedTemplate)v.maintenanceTemplate=selectedTemplate;else if(!existingTemplate&&typeof VehicleMaintenanceTemplateEngine!=='undefined')v.maintenanceTemplate=await VehicleMaintenanceTemplateEngine.build({vehicleType:jenis,name,modelId:v.modelId,modelName:v.modelDisplayName||v.name,year:v.modelYear,variant:v.modelVariant,engineCc:v.modelEngineCc,catalogId:v.catalogId||null,vehicleId:v.id});
// Opsi A — auto-create Asset / provisioning tetap memakai vehicle object yang sudah canonicalized.
if(typeof VehicleSOTProvisioning!=='undefined')await VehicleSOTProvisioning.provisionVehicle(v);
if(typeof VehicleServiceReminderSOT!=='undefined')await VehicleServiceReminderSOT.provision(v.id,{vehicle:v});
if(typeof ServiceIntervalSOT!=='undefined'&&ServiceIntervalSOT&&typeof ServiceIntervalSOT.setManual==='function'&&jenis!=='listrik'){
  const oilCat=(typeof ServiceInputCatalog!=='undefined'&&ServiceInputCatalog&&typeof ServiceInputCatalog.itemById==='function'&&ServiceInputCatalog.itemById('oli-mesin'));
  if(oilCat&&oilCat.item&&interval>0)ServiceIntervalSOT.setManual({serviceComponentId:'oli-mesin',masterCategoryId:oilCat.item.masterCategoryId,name:oilCat.item.name},v.id,interval,null);
  if(jenis==='mobil'&&oliTrans>0){const tx=(typeof ServiceInputCatalog!=='undefined'&&ServiceInputCatalog&&typeof ServiceInputCatalog.infer==='function'&&ServiceInputCatalog.infer('Oli Transmisi'));ServiceIntervalSOT.setManual(tx&&tx.item?tx.item:{name:'Oli Transmisi'},v.id,oliTrans,null);}
}
const _autoAssetAction=_autoCreateVehicleAsset(v,ownership);
vehEditIdx=null;
save();
// S2471: post-commit vehicle event must survive consumer failure.
const _vehicleEditEvent={kind:"vehicle",action:"edit",vehicleId:v.id};
try{if(typeof AIBus!=="undefined"&&AIBus&&typeof AIBus.emit==='function')AIBus.emit("vehicle.updated",_vehicleEditEvent);}
catch(_vehicleEditEventErr){if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'vehicle.updated',payload:_vehicleEditEvent});}
renderVehicleManageList();renderVehicleSelect();renderCarImportVehicleSelect();renderServisList();toast(_autoAssetAction==='relinked'?'ℹ️ Aset otomatis kendaraan tetap tertaut ke Buku Aset agar tidak dibuat duplikat.':_autoAssetAction==='invalid'?'⚠️ Kendaraan tersimpan, tetapi aset otomatis tidak dibuat karena nilai awal harus lebih dari Rp 0 dan maksimal Rp 999 miliar.':'✅ Kendaraan diperbarui');
return;
}
const kmAwalEl=document.getElementById('vehKmAwal');
const kmAwal=kmAwalEl?parseFloat(kmAwalEl.value):NaN;
const newId='veh_'+Date.now();
const newVeh={id:newId,name,emoji,jenis,ownership};

if(jenis==='listrik'&&batteryCapacity)newVeh.batteryCapacityKwh=batteryCapacity;
if(capacityKg)newVeh.capacityKg=capacityKg;
if(capacityM3)newVeh.capacityM3=capacityM3;
if(fuelTankCapacityLiter)newVeh.fuelTankCapacityLiter=fuelTankCapacityLiter;
const selectedTemplateNew=_readVehMaintenanceTemplateSelection();
if(selectedTemplateNew)newVeh.maintenanceTemplate=selectedTemplateNew;
else if(typeof VehicleMaintenanceTemplateEngine!=='undefined')newVeh.maintenanceTemplate=await VehicleMaintenanceTemplateEngine.build({vehicleType:jenis,name,modelId:newVeh.modelId,modelName:newVeh.modelDisplayName||name,year:newVeh.modelYear,variant:newVeh.modelVariant,engineCc:newVeh.modelEngineCc,catalogId:newVeh.catalogId||null,vehicleId:newVeh.id});
if(linkedAsset)newVeh.assetId=linkedAsset.id;
if(typeof VehicleCanonicalWriter==='undefined')throw new Error('VehicleCanonicalWriter unavailable');
VehicleCanonicalWriter.create(newVeh);
if(jenis==='motor'&&legacyServiceMode&&typeof ServiceLegacyMaintenance!=='undefined')ServiceLegacyMaintenance.activate(newId,{source:'vehicle-create'});
if(typeof VehicleSOTProvisioning!=='undefined')await VehicleSOTProvisioning.provisionVehicle(newVeh);
if(typeof VehicleServiceReminderSOT!=='undefined')await VehicleServiceReminderSOT.provision(newVeh.id,{vehicle:newVeh});
if(typeof ServiceIntervalSOT!=='undefined'&&ServiceIntervalSOT&&typeof ServiceIntervalSOT.setManual==='function'&&jenis!=='listrik'){
  const oilCat=(typeof ServiceInputCatalog!=='undefined'&&ServiceInputCatalog&&typeof ServiceInputCatalog.itemById==='function'&&ServiceInputCatalog.itemById('oli-mesin'));
  if(oilCat&&oilCat.item&&interval>0)ServiceIntervalSOT.setManual({serviceComponentId:'oli-mesin',masterCategoryId:oilCat.item.masterCategoryId,name:oilCat.item.name},newVeh.id,interval,null);
  if(jenis==='mobil'&&oliTrans>0){const tx=(typeof ServiceInputCatalog!=='undefined'&&ServiceInputCatalog&&typeof ServiceInputCatalog.infer==='function'&&ServiceInputCatalog.infer('Oli Transmisi'));ServiceIntervalSOT.setManual(tx&&tx.item?tx.item:{name:'Oli Transmisi'},newVeh.id,oliTrans,null);}
}
// Opsi A — auto-create Asset (lihat komentar lengkap di _autoCreateVehicleAsset()
// & AUDIT-SYNC-ASET-KEPEMILIKAN-SENDIRI-KE-BUKU-ASET.md): kendaraan BARU dgn
// ownership SELF & TANPA link manual (linkedAsset kosong) otomatis dapat 1
// entry Buku Aset baru, jadi langsung ikut Total Aset/Net Worth sejak awal.
_autoCreateVehicleAsset(newVeh,ownership);
if(!isNaN(kmAwal)&&kmAwal>0){
D.kmLogs.push({id:uid(),vehicleId:newId,date:todayStr(),km:kmAwal,note:'KM awal saat kendaraan ditambahkan'});
}
save();
// S2471: durable reconciliation for post-commit vehicle create event.
const _vehicleCreateEvent={kind:"vehicle",action:"create",vehicleId:newId};
try{if(typeof AIBus!=="undefined"&&AIBus&&typeof AIBus.emit==='function')AIBus.emit("vehicle.updated",_vehicleCreateEvent);}
catch(_vehicleCreateEventErr){if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'vehicle.updated',payload:_vehicleCreateEvent});}
renderVehicleManageList();renderVehicleSelect();renderCarImportVehicleSelect();document.getElementById('vehName').value='';if(kmAwalEl)kmAwalEl.value='';const vehNilaiEl2=document.getElementById('vehNilai');if(vehNilaiEl2)vehNilaiEl2.value='';const vehTplWrap=document.getElementById('vehMaintenanceTemplateWrap');if(vehTplWrap){vehTplWrap.innerHTML='';vehTplWrap.dataset.templateJson='';}toast('✅ Kendaraan ditambahkan'+(!isNaN(kmAwal)&&kmAwal>0?' (KM awal: '+kmAwal.toLocaleString('id-ID')+' km)':'')+(newVeh.assetId&&!linkedAsset?' — otomatis tercatat di Buku Aset':''));
}
// Teks ringkasan servis per kendaraan di daftar Kelola Kendaraan — beda per jenis (KW-165).
// PURE function (tidak sentuh DOM/D), dipanggil dari renderVehicleManageList() di modules-render.js.
function vehMetaText(v){
const jenis=v.jenis||'motor';
// Ownership Badge (S233) — upgrade dari teks sederhana (S232) jadi badge, reuse class
// "acc-chip" yang SUDAH ADA (dipakai badge/chip lain di project ini, mis. akun.js/aset.js/
// bill render — lihat styles.css) — TIDAK ada style baru. Data diambil HANYA dari
// OwnershipEngine.resolve()/label() (0 rumus baru). Data lama tanpa field ownership:
// resolve() fallback ke SELF/DEFAULT (backward compatible, sama seperti S232).
// Ownership Detail View (S234) — SATU pemanggilan OwnershipEngine.resolve(v) dipakai
// bareng utk badge (S233, label Bahasa Indonesia) DAN detail view di bawahnya (kode tipe
// mentah, mis. "SELF") — supaya TIDAK ada logic resolve/hitung ulang yang duplikat.
const ownResolved=(typeof OwnershipEngine!=='undefined')?OwnershipEngine.resolve(v):null;
const ownText=ownResolved?(' <span class="acc-chip">'+escapeHtml(OwnershipEngine.label(ownResolved.type))+'</span>'):'';
const ownDetail=ownResolved?('<div class="u-fs10 u-t2">Ownership<br>'+escapeHtml(ownResolved.type)+'</div>'):'';
// capTag — reuse persis kondisi rule AI 'vehicle-capacity-missing'
// (sparepart-servis.js): kendaraan dipakai di Rencana Pengiriman tapi
// capacityKg/capacityM3 kosong. Tampil di kartu Kelola Kendaraan supaya
// kelihatan tanpa nunggu AI Briefing (cooldown 72 jam bisa kelewat).
const usedInDelivery=typeof D!=='undefined'&&(D.deliveryPlans||[]).some(p=>p.vehicleId===v.id);
const capTag=(usedInDelivery&&!v.capacityKg&&!v.capacityM3)?' <span class="acc-chip" style="color:var(--warning,#c77700)">⚠️ Kapasitas belum diisi</span>':'';
// assetBridge — S507 Vehicle ↔ Asset Read-Only Bridge, lihat vehAssetBridgeHtml() di
// atas. Ditambahkan ke SEMUA jenis kendaraan (motor/mobil/listrik), posisi terakhir
// (setelah ownDetail) supaya urutan info yg sudah ada di S506 (ownText/capTag/
// ownDetail) TIDAK berubah — murni tambahan additive.
const assetBridge=vehAssetBridgeHtml(v);
if(jenis==='mobil'){
const mesin=(vehIntervalSotValue(v,'oli-mesin','Oli Mesin')||5000).toLocaleString('id-ID');
const transVal=vehIntervalSotValue(v,null,'Oli Transmisi');
const trans=transVal?(transVal.toLocaleString('id-ID')+' km'):'belum diisi';
return 'Oli mesin: '+mesin+' km · Oli transmisi: '+trans+ownText+capTag+ownDetail+assetBridge;
}
if(jenis==='listrik'){
return (v.batteryCapacityKwh?('Kapasitas baterai: '+v.batteryCapacityKwh+' kWh'):'Kapasitas baterai belum diisi')+ownText+capTag+ownDetail+assetBridge;
}
return 'Interval servis: '+(vehIntervalSotValue(v,'oli-mesin','Oli Mesin')||3000).toLocaleString('id-ID')+' km'+ownText+capTag+ownDetail+assetBridge;
}
function populateKmVehicleSelect(){
const sel=document.getElementById('kmVehicle');
if(!sel||!D.vehicles)return;
sel.innerHTML=D.vehicles.map(v=>`<option value="${escapeHtml(v.id)}">${escapeHtml(v.emoji)} ${escapeHtml(v.name)}</option>`).join('');
if(typeof VehicleScopedSOT!=='undefined'&&VehicleScopedSOT.ensureActive)VehicleScopedSOT.ensureActive();sel.value=(D.vehicles.find(v=>v.id===curVehicleId))?curVehicleId:'';
}
function onKmVehicleChange(){
const sel=document.getElementById('kmVehicle');
if(!sel)return;
document.getElementById('kmVal').value=getVehicleKm(sel.value)||'';
_kmEditId=null;renderKmHistory();
}
function openKmModal(){
document.getElementById('kmDate').value=typeof todayStr==='function'?todayStr():(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');})();
document.getElementById('kmNote').value='';
_kmEditId=null;
populateKmVehicleSelect();
document.getElementById('kmVal').value=getVehicleKm(curVehicleId)||'';
renderKmHistory();
openModal('kmModal');
}
// B11: KM manual (D.kmLogs) bisa diedit/dihapus. Sebelumnya typo (mis. 999.999) mengunci input BBM/servis berikutnya
// dan membuat pengingat "terlewat" palsu karena getVehicleKm memakai KM tertinggi dari semua sumber.
let _kmEditId=null;
function renderKmHistory(){
const box=document.getElementById('kmHistoryList');if(!box)return;
const sel=document.getElementById('kmVehicle');
const vid=(sel&&sel.value)||curVehicleId;
const rows=(Array.isArray(D.kmLogs)?D.kmLogs:[]).filter(k=>k&&String(k.vehicleId)===String(vid)).slice().sort((a,b)=>String(b.date||'').localeCompare(String(a.date||''))||(Number(b.km)||0)-(Number(a.km)||0)).slice(0,8);
if(!rows.length){box.innerHTML='<div class="fl">Belum ada KM manual.</div>';return;}
box.innerHTML=rows.map(k=>{const id=escapeHtml(String(k.id));return '<div class="u-flex-between" style="display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid var(--border,#eee)">'
+'<div style="flex:1;min-width:0"><b>'+(Number(k.km)||0).toLocaleString('id-ID')+' km</b> <span class="fl">'+escapeHtml(String(k.date||''))+(k.note?' · '+escapeHtml(String(k.note)):'')+'</span></div>'
+'<button type="button" class="btn btn-ghost btn-sm" data-action="editKmLog" data-args=\'["'+id+'"]\' aria-label="Edit KM">✏️</button>'
+'<button type="button" class="btn btn-ghost btn-sm" data-action="delKmLog" data-args=\'["'+id+'"]\' aria-label="Hapus KM">🗑</button></div>';}).join('');
}
function editKmLog(id){
const k=(D.kmLogs||[]).find(x=>String(x.id)===String(id));if(!k)return;
_kmEditId=k.id;
const set=(i,v)=>{const el=document.getElementById(i);if(el)el.value=v;};
set('kmDate',k.date||'');set('kmVal',k.km);set('kmNote',k.note||'');
const b=document.getElementById('kmSaveBtn');if(b)b.textContent='Simpan Perubahan';
}
async function delKmLog(id){
const idx=(D.kmLogs||[]).findIndex(x=>String(x.id)===String(id));if(idx<0)return;
const k=D.kmLogs[idx];
if(!await askConfirm('Hapus catatan KM manual '+(Number(k.km)||0).toLocaleString('id-ID')+' km ('+(k.date||'-')+')? KM kendaraan dan pengingat akan dihitung ulang dari catatan lain.',{danger:true,okText:'Ya, Hapus'}))return;
const vehicleId=k.vehicleId;
D.kmLogs.splice(idx,1);
if(String(_kmEditId)===String(id))_kmEditId=null;
save();
const ev={kind:"km",vehicleId};
try{if(typeof AIBus!=="undefined"&&AIBus&&typeof AIBus.emit==='function')AIBus.emit("vehicle.updated",ev);}
catch(_e){if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'vehicle.updated',payload:ev});}
renderKmHistory();
const vk=document.getElementById('kmVal');if(vk&&_kmEditId===null)vk.value=getVehicleKm(vehicleId)||'';
renderCnTab();toast('🗑 KM manual dihapus');
}
// S2918 (BUG-038): koreksi KM turun, floor, konfirmasi lonjakan — moved to km-lowering-correction.js
async function saveKm(){
const vehSel=document.getElementById('kmVehicle');
const vehicleId=(vehSel&&vehSel.value&&D.vehicles.find(v=>v.id===vehSel.value))?vehSel.value:curVehicleId;
const km=normalizeOdometerReadingInput(document.getElementById('kmVal').value);
if(!km||km<0){toast('⚠️ Isi nilai KM');return;}
const curKm=getVehicleKm(vehicleId);
const _editing=_kmEditId!==null?D.kmLogs.find(x=>String(x.id)===String(_kmEditId)):null;
const _kmDate=document.getElementById('kmDate').value;
const _kmIsCurrent=isCurrentOdometerReading(vehicleId,_kmDate,_editing);
const _baseKm=_editing?getVehicleKmExcluding(vehicleId,_editing):curKm;
if(_baseKm>0&&km-_baseKm>500){if(!await askConfirm('Lonjakan KM lebih dari 500 km dari catatan terakhir ('+_baseKm.toLocaleString('id-ID')+' km). Pastikan angka odometer benar. Tetap simpan?',{danger:false,okText:'Ya, Simpan'}))return;}
let _kmFix={ok:true,corrected:[]};
if(km<_baseKm){
if(_kmIsCurrent){_kmFix=await resolveKmLowering({vehicleId,km,excludeRow:_editing,date:_kmDate});if(!_kmFix.ok)return;}
else if(!_editing){if(!await askConfirm('KM yang diisi lebih kecil dari catatan terakhir ('+curKm.toLocaleString('id-ID')+' km). Tetap simpan?',{danger:false,okText:'Ya, Simpan'}))return;}
}
if(_editing){_editing.km=km;_editing.date=_kmDate;_editing.note=document.getElementById('kmNote').value;_kmEditId=null;}
else D.kmLogs.push({id:uid(),vehicleId,date:_kmDate,km,note:document.getElementById('kmNote').value});
if(vehicleId!==curVehicleId){curVehicleId=vehicleId;renderVehicleSelect();}
save();
commitKmCorrectionSideEffects(_kmFix.corrected);
// S2471: KM update is post-commit; retain event if a consumer throws.
const _vehicleKmEvent={kind:"km",vehicleId};
try{if(typeof AIBus!=="undefined"&&AIBus&&typeof AIBus.emit==='function')AIBus.emit("vehicle.updated",_vehicleKmEvent);}
catch(_vehicleKmEventErr){if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'vehicle.updated',payload:_vehicleKmEvent});}
{const b=document.getElementById('kmSaveBtn');if(b)b.textContent='Simpan';}
closeModal('kmModal');renderCnTab();toast(kmSavedToastText(vehicleId,km,_kmFix.corrected,_kmIsCurrent),_kmFix.corrected.length?5000:undefined);
}
async function delVehicle(i){
if(D.vehicles.length<=1){toast('⚠️ Minimal 1 kendaraan');return;}
const deletedId=D.vehicles[i]&&D.vehicles[i].id;
// S3130 (B6): konfirmasi rinci lewat LinkRegistry. Perilaku hapus TIDAK berubah (catatan tetap ada, tanpa kendaraan); pilihan alihkan menunggu keputusan K5.
const _vRefs=(deletedId!=null&&typeof LinkRegistry!=='undefined'&&LinkRegistry&&typeof LinkRegistry.refsTo==='function')?LinkRegistry.refsTo(D,'vehicles',deletedId):[];
const _vCnt=(ids)=>_vRefs.filter(r=>ids.includes(r.entry.id)).length;
const _vParts=[[_vCnt(['bbm.vehicleId']),'catatan BBM'],[_vCnt(['servis.vehicleId']),'catatan servis'],[_vCnt(['km.vehicleId']),'catatan KM'],[_vCnt(['part.vehicleId']),'stok sparepart'],[_vCnt(['fuelState.vehicleId']),'riwayat BBM terakhir'],[_vCnt(['sparepartCat.vehicleId']),'kategori sparepart khusus kendaraan'],[_vCnt(['asset.autoCreatedFromVehicleId']),'aset otomatis']].filter(x=>x[0]>0).map(x=>x[0]+' '+x[1]);
const _vMsg='Hapus kendaraan ini? '+(_vParts.length?'Data terkait ('+_vParts.join(', ')+') TETAP ada tetapi tidak lagi punya kendaraan (yatim) dan muncul di Cek Data. Transaksi keuangan yang memakai nama kendaraan sebagai kategori tidak berubah.':'Tidak ada catatan yang tertaut ke kendaraan ini.');
if(!await askConfirm(_vMsg))return;
if(typeof VehicleCanonicalWriter==='undefined')throw new Error('VehicleCanonicalWriter unavailable');
VehicleCanonicalWriter.removeAt(i);save();
// S2471: durable reconciliation for post-commit vehicle delete event.
const _vehicleDeleteEvent={kind:"vehicle",action:"delete",deletedId};
try{if(typeof AIBus!=="undefined"&&AIBus&&typeof AIBus.emit==='function')AIBus.emit("vehicle.updated",_vehicleDeleteEvent);}
catch(_vehicleDeleteEventErr){if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'vehicle.updated',payload:_vehicleDeleteEvent});}
renderVehicleManageList();renderVehicleSelect();renderCnTab();toast('🗑 Dihapus');
}
function daysUntilDate(dateStr){
if(!dateStr)return null;
const now=new Date(); now.setHours(0,0,0,0);
const target=new Date(dateStr); target.setHours(0,0,0,0);
return Math.round((target-now)/86400000);
}
function dateStatusBadge(dateStr){
const d=daysUntilDate(dateStr);
if(d===null)return{col:'',label:'Belum diisi'};
if(d<0)return{col:'red',label:`⚠️ Lewat ${Math.abs(d)} hari`};
if(d<=30)return{col:'orange',label:d===0?'🔔 Jatuh tempo hari ini':`🔔 H-${d} hari`};
return{col:'green',label:`✅ Aktif s.d ${fmtDateID(dateStr)}`};
}
function fmtDateID(dateStr){
return new Date(dateStr).toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
}
function sptTahunanDueDate(){
const now=new Date(); now.setHours(0,0,0,0);
const y=now.getFullYear();
let due=new Date(y,2,31); due.setHours(0,0,0,0);
const diffDays=Math.round((now-due)/86400000);
if(diffDays>30) due=new Date(y+1,2,31);
return dateToISO(due);
}
function sptStatusBadge(){
const dateStr=sptTahunanDueDate();
const d=daysUntilDate(dateStr);
if(d<0)return{col:'red',label:`⚠️ Lewat ${Math.abs(d)} hari, segera lapor!`};
if(d<=30)return{col:'orange',label:d===0?'🔔 Batas lapor HARI INI':`🔔 H-${d} hari (${fmtDateID(dateStr)})`};
return{col:'green',label:`Batas lapor ${fmtDateID(dateStr)}`};
}
function ikatSptTagihan(){
const due=sptTahunanDueDate();
const key='spt';
let bill=D.bills.find(b=>b.taxLink&&b.taxLink.key===key);
if(bill){
bill.nextDue=due;
save();refreshBillEverywhere();renderSptLinkStatus();
toast('✅ Reminder Tagihan SPT Tahunan diperbarui: batas lapor '+fmtDateID(due));
} else {
BillDebtPiutangCanonicalWriter.add('bills',{id:uid(),name:'Lapor SPT Tahunan Orang Pribadi',amount:0,nextDue:due,freq:'sekali',category:'Tagihan',subcategory:'',accountId:D.accounts[0]?.id||null,note:'Otomatis dari Estimasi PPh 21 — batas lapor, bukan pembayaran',kind:'tagihan',taxLink:{key}});
save();refreshBillEverywhere();renderSptLinkStatus();
toast('✅ Reminder Tagihan SPT Tahunan dibuat, batas lapor '+fmtDateID(due));
}
}
/* moved to modules-render.js: renderSptLinkStatus */
/* moved to modules-render.js: renderVehTaxSim */
// Shared pre-commit odometer guard for BBM, service and transaction-linked BBM.
// Compare with the latest dated reading before the entry date; backdated edits
// are not compared with a newer reading. Existing row is excluded on edit.
function getLatestVehicleOdometerBefore(vehicleId,date,exclude={}){
const rows=[];
const add=(arr,kind,idField)=>{(Array.isArray(arr)?arr:[]).forEach(r=>{
 if(!r||String(r.vehicleId)!==String(vehicleId)||String(r.id||'')===String(exclude.id||''))return;
 const d=String(r.date||'');const km=Number(r.km);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(km)||km<0||d>String(date||'9999-12-31'))return;
 rows.push({date:d,km,kind,id:r.id||null});
});};
add(D&&D.kmLogs,'manual');add(D&&D.bbmLogs,'bbm');add(D&&D.servisLogs,'servis');
rows.sort((a,b)=>a.date.localeCompare(b.date)||a.km-b.km);
return rows.length?rows[rows.length-1]:null;
}
function getEarliestVehicleOdometerAfter(vehicleId,date,exclude={}){
const rows=[];
[D&&D.kmLogs,D&&D.bbmLogs,D&&D.servisLogs].forEach(arr=>(Array.isArray(arr)?arr:[]).forEach(r=>{
 if(!r||String(r.vehicleId)!==String(vehicleId)||String(r.id||'')===String(exclude.id||''))return;
 const d=String(r.date||'');const km=Number(r.km);
 if(!/^\d{4}-\d{2}-\d{2}$/.test(d)||!Number.isFinite(km)||km<0||d<=String(date||''))return;
 rows.push({date:d,km,id:r.id||null});
}));
rows.sort((a,b)=>a.date.localeCompare(b.date)||a.km-b.km);
return rows.length?rows[0]:null;
}
async function confirmVehicleOdometerAdvance({vehicleId,km,date,excludeId,source='catatan kendaraan'}={}){
const n=Number(km);if(!Number.isFinite(n)||n<0)return{ok:false,reason:'KM tidak valid'};
const prior=getLatestVehicleOdometerBefore(vehicleId,date,{id:excludeId});
const next=getEarliestVehicleOdometerAfter(vehicleId,date,{id:excludeId});
if(prior&&n<prior.km)return{ok:false,reason:'KM '+n.toLocaleString('id-ID')+' lebih rendah dari catatan sebelumnya ('+prior.km.toLocaleString('id-ID')+' km pada '+prior.date+').'};
if(next&&n>next.km)return{ok:false,reason:'KM '+n.toLocaleString('id-ID')+' melebihi catatan sesudahnya ('+next.km.toLocaleString('id-ID')+' km pada '+next.date+').'};
if(!prior||n-prior.km<=500)return{ok:true,previousKm:prior?prior.km:null,jump:prior?n-prior.km:0};
const accepted=await askConfirm('Lonjakan KM '+(n-prior.km).toLocaleString('id-ID')+' km pada '+source+' dibanding catatan terakhir ('+prior.km.toLocaleString('id-ID')+' km, '+prior.date+'). Pastikan angka odometer benar. Tetap simpan?',{danger:false,okText:'Ya, Simpan'});
return{ok:!!accepted,cancelled:!accepted,previousKm:prior.km,jump:n-prior.km};
}
function getProactiveReminders(){
const items=[];
const now=new Date();
(D.bills||[]).forEach(b=>{
const d=daysUntilDate(b.nextDue);
if(d===null)return;
if(d<0)items.push(`⚠️ ${b.name} (${b.kind||'tagihan'}) sudah LEWAT jatuh tempo ${Math.abs(d)} hari — ${fmtFull(b.amount)}`);
else if(d<=7)items.push(`🔔 ${b.name} (${b.kind||'tagihan'}) jatuh tempo ${d===0?'HARI INI':'H-'+d}, siapin dana ${fmtFull(b.amount)} ya`);
});
(D.vehicles||[]).forEach(v=>{
const odoRows=[];
[D.kmLogs,D.bbmLogs,D.servisLogs].forEach(arr=>(Array.isArray(arr)?arr:[]).forEach(r=>{if(r&&String(r.vehicleId)===String(v.id)&&/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||''))&&Number.isFinite(Number(r.km))&&Number(r.km)>=0)odoRows.push(r);}));
if(odoRows.length){odoRows.sort((a,b)=>String(b.date).localeCompare(String(a.date))||Number(b.km)-Number(a.km));const last=odoRows[0];const age=Math.max(0,Math.floor((new Date(now.getFullYear(),now.getMonth(),now.getDate())-new Date(String(last.date)+'T00:00:00'))/86400000));if(age>=7)items.push(`⏱️ Perbarui KM ${v.name}: catatan terakhir ${age} hari lalu (${Number(last.km).toLocaleString('id-ID')} km). Pengingat ini muncul sampai odometer diperbarui.`);}
Object.entries(VEHTAX_ITEMS).forEach(([,cfg])=>{
const d=daysUntilDate(v[cfg.tglKey]);
if(d===null)return;
const label=cfg.label.replace(/^\S+\s/,'');
if(d<0)items.push(`⚠️ ${label} ${v.name} sudah LEWAT ${Math.abs(d)} hari`);
else if(d<=7)items.push(`🔔 ${label} ${v.name} jatuh tempo ${d===0?'HARI INI':'H-'+d}${v[cfg.biayaKey]?', estimasi '+fmtFull(v[cfg.biayaKey]):''}`);
});
});
(D.simList||[]).forEach(s=>{
const d=daysUntilDate(s.tglAkhir);
if(d===null)return;
if(d<0)items.push(`⚠️ SIM ${s.jenis} (${s.nama}) sudah LEWAT masa berlaku ${Math.abs(d)} hari`);
else if(d<=7)items.push(`🔔 SIM ${s.jenis} (${s.nama}) mau habis masa berlaku, ${d===0?'HARI INI':'H-'+d}`);
});
(D.eduFunds||[]).forEach(f=>{
const c=EduFund.calc(f);
if(c.kekurangan<=0)return;
const d=daysUntilDate(f.tahunTarget+'-01-01');
if(d===null)return;
if(d<0)items.push(`⚠️ Dana Pendidikan "${f.name}" sudah masuk tahun target (${f.tahunTarget}) & masih kurang ${fmtFull(c.kekurangan)} — cek progress nabungnya`);
else if(d<=90)items.push(`🔔 Dana Pendidikan "${f.name}" H-${d} hari menuju tahun target ${f.tahunTarget}, masih kurang ${fmtFull(c.kekurangan)} (≈${fmtFull(c.pmtBulanan)}/bulan)`);
});
{
const dSpt=daysUntilDate(sptTahunanDueDate());
if(dSpt<0)items.push(`⚠️ Lapor SPT Tahunan sudah LEWAT batas waktu ${Math.abs(dSpt)} hari`);
else if(dSpt<=7)items.push(`🔔 Batas lapor SPT Tahunan ${dSpt===0?'HARI INI':'H-'+dSpt} (31 Maret)`);
}
const m=now.getMonth(),y=now.getFullYear();
const pz=D.pajakZakat;
if(pz){
// S19-B-43: pemasukan zakat = pemasukan pribadi saja (tanpa "Catatan saja" dan aliran klien), sama seperti pajak-pbb-zakat.js.
const incM=(D.transactions||[]).filter(t=>{const dd=new Date(t.date);return dd.getMonth()===m&&dd.getFullYear()===y&&t.type==='income'&&isCashEffective(t)&&!(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t));}).reduce((s,t)=>s+(Number(t.amount)||0),0);
if(incM>=pz.nisabPenghasilanBulan){
items.push(`💰 Zakat penghasilan bulan ini sudah WAJIB (≈${fmtFull(Math.round(incM*0.025))}), pemasukan udah lewat nisab`);
}
const asetZakatable=(D.assets||[]).filter(a=>a.zakatable).reduce((s,a)=>s+(typeof MultiOwnerEngine!=='undefined'?MultiOwnerEngine.selfOwnedValue(a,a.nilai||0):(a.nilai||0)),0);
const totalHartaZakat=Math.max(0,(typeof saldoPribadiSafe==='function'?saldoPribadiSafe():totalSaldoAkun())+asetZakatable-(pz.utangJT||0)-totalDebtValue()-totalCicilanOutstanding());
const nisabMaal=85*pz.hargaEmasPerGram;
if(totalHartaZakat>=nisabMaal&&pz.haulMaalMulai){
const hari=Math.floor((now-new Date(pz.haulMaalMulai))/86400000);
if(hari>=354)items.push(`💰 Zakat maal sudah WAJIB (haul genap), ≈${fmtFull(Math.round(totalHartaZakat*0.025))}`);
else if(hari>=354-7)items.push(`🔔 Zakat maal mau haul ${354-hari} hari lagi, siap-siap dananya ya`);
}
}
return items;
}
/* moved to modules-render.js: renderVehTaxList */
function openVehTaxModal(vehicleId){
const v=D.vehicles.find(x=>x.id===vehicleId);
if(!v)return;
document.getElementById('vehTaxVehName').textContent=v.name;
document.getElementById('vehTaxModal').dataset.vehicleId=vehicleId;
document.getElementById('vehTaxTahunan').value=v.pajakTahunanTgl||'';
document.getElementById('vehBiayaTahunan').value=v.biayaTahunan||'';
document.getElementById('vehTaxLimaTahun').value=v.pajakLimaTahunTgl||'';
document.getElementById('vehBiayaLimaTahun').value=v.biayaLimaTahun||'';
document.getElementById('vehTaxUji').value=v.ujiKelayakanTgl||'';
document.getElementById('vehBiayaUji').value=v.biayaUji||'';
renderVehTaxLinkStatus();
openModal('vehTaxModal');
}
function ikatVehTaxTagihan(jenis){
const modalEl=document.getElementById('vehTaxModal');
const vehicleId=modalEl.dataset.vehicleId;
const v=D.vehicles.find(x=>x.id===vehicleId);
const cfg=VEHTAX_ITEMS[jenis],ids=VEHTAX_INPUT_IDS[jenis];
if(!v||!cfg||!ids)return;
const due=document.getElementById(ids.date).value;
const biaya=parsePzNum(document.getElementById(ids.biaya).value);
if(!due){toast('⚠️ Isi dulu tanggal jatuh tempo');return;}
if(biaya<=0){toast('⚠️ Isi dulu estimasi biaya lewat kolom di atas');return;}
const label=cfg.label.replace(/^\S+\s/,'');
const key='vehtax:'+vehicleId+':'+jenis;
let bill=D.bills.find(b=>b.taxLink&&b.taxLink.key===key);
if(bill){
bill.amount=biaya;bill.nextDue=due;bill.name=label+' - '+v.name;
save();refreshBillEverywhere();renderVehTaxLinkStatus();
toast('✅ Reminder Tagihan '+label+' diperbarui: '+fmtFull(biaya)+' jatuh tempo '+due);
} else {
BillDebtPiutangCanonicalWriter.add('bills',{id:uid(),name:label+' - '+v.name,amount:biaya,nextDue:due,freq:'sekali',category:'Tagihan',subcategory:'',accountId:D.accounts[0]?.id||null,note:'Otomatis dari Pajak Kendaraan',kind:'tagihan',taxLink:{key}});
save();refreshBillEverywhere();renderVehTaxLinkStatus();
toast('✅ Reminder Tagihan '+label+' dibuat, aktif di menu Tagihan');
}
}
/* moved to modules-render.js: renderVehTaxLinkStatus */
function saveVehTax(){
const vehicleId=document.getElementById('vehTaxModal').dataset.vehicleId;
const v=D.vehicles.find(x=>x.id===vehicleId);
if(!v)return;
v.pajakTahunanTgl=document.getElementById('vehTaxTahunan').value||null;
v.biayaTahunan=parsePzNum(document.getElementById('vehBiayaTahunan').value);
v.pajakLimaTahunTgl=document.getElementById('vehTaxLimaTahun').value||null;
v.biayaLimaTahun=parsePzNum(document.getElementById('vehBiayaLimaTahun').value);
v.ujiKelayakanTgl=document.getElementById('vehTaxUji').value||null;
v.biayaUji=parsePzNum(document.getElementById('vehBiayaUji').value);
save();
closeModal('vehTaxModal');
renderVehTaxList();
toast('✅ Pajak & Uji Kelayakan diperbarui');
}
async function bayarPajakKendaraan(vehicleId,jenis){
const v=D.vehicles.find(x=>sameId(x.id,vehicleId));
const cfg=VEHTAX_ITEMS[jenis];
if(!v||!cfg)return;
const biaya=Number(v[cfg.biayaKey]||0);
if(!Number.isFinite(biaya)||biaya<=0){toast('⚠️ Isi dulu estimasi biaya '+cfg.label+' lewat ✏️');return;}
if(!await askConfirm('Bayar '+cfg.label+' untuk '+v.name+' sebesar '+fmtFull(biaya)+'? Otomatis tercatat sebagai pengeluaran di Keuangan & jadwal diperbarui.',{danger:false,okText:'Ya, Bayar',icon:'🚦'}))return;
// R8 #47: pilih rekening yang benar-benar dipakai; akun non-SELF tidak boleh menjadi sumber pengeluaran pribadi.
const eligible=(D.accounts||[]).filter(a=>a&& (typeof isAccOwnershipSelf!=='function'||isAccOwnershipSelf(a)));
if(!eligible.length){toast('⚠️ Tidak ada akun milik sendiri yang bisa dipakai untuk pembayaran pajak kendaraan');return;}
const last=(D.lastAccByCategory||{}).Tagihan;
const ordered=eligible.slice().sort((a,b)=>String(b.id)===String(last)?1:(String(a.id)===String(last)?-1:0));
const picked=await showChoiceModal({title:'Bayar dari Akun Mana?',message:'Pilih akun yang benar-benar digunakan untuk membayar '+cfg.label+'.',choices:ordered.map(a=>({label:(String(a.id)===String(last)?'⭐ Terakhir dipakai · ':'')+(a.emoji||'💳')+' '+a.name}))});
if(picked===null||picked===undefined)return;
const account=ordered[picked];
if(!account||!eligible.some(a=>sameId(a.id,account.id)))return;
const base=v[cfg.tglKey]?new Date(v[cfg.tglKey]+'T00:00:00'):new Date();
if(!Number.isFinite(base.getTime())){toast('⚠️ Tanggal pajak kendaraan tidak valid; perbaiki jadwal terlebih dahulu');return;}
cfg.advance(base);
const nextDue=typeof localISO==='function'?localISO(base):(base.getFullYear()+'-'+String(base.getMonth()+1).padStart(2,'0')+'-'+String(base.getDate()).padStart(2,'0'));
const key='vehtax:'+vehicleId+':'+jenis;
const linkedBill=(D.bills||[]).find(b=>b&&b.taxLink&&b.taxLink.key===key);
const snapshot={transactions:JSON.parse(JSON.stringify(D.transactions||[])),bills:JSON.parse(JSON.stringify(D.bills||[])),billsArchive:JSON.parse(JSON.stringify(D.billsArchive||[])),lastAccByCategory:JSON.parse(JSON.stringify(D.lastAccByCategory||{})),date:v[cfg.tglKey]};
try{
const tx={id:uid(),type:'expense',amount:Math.round(biaya),category:'Tagihan',subcategory:'',accountId:account.id,payMethod:'tunai',note:cfg.label.replace(/^\S+\s/,'')+' - '+v.name,date:typeof todayStr==='function'?todayStr():(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');})()};
if(typeof FinanceTxSOT!=='undefined')FinanceTxSOT.create(tx);else throw new Error('FINANCE_TX_SOT_REQUIRED');
v[cfg.tglKey]=nextDue;
// Reminder aktif dipindahkan ke periode berikutnya, sehingga tidak tetap menunggak dan tidak mendorong pembayaran ganda.
if(linkedBill){if(typeof BillDebtPiutangCanonicalWriter==='undefined'||!BillDebtPiutangCanonicalWriter)throw new Error('BILL_DEBT_PIUTANG_WRITER_REQUIRED');const updated=BillDebtPiutangCanonicalWriter.updateById('bills',linkedBill.id,b=>{b.amount=Math.round(biaya);b.nextDue=nextDue;b.accountId=account.id;});if(!updated)throw new Error('Tagihan pajak kendaraan tertaut tidak ditemukan saat sinkronisasi');}
if(!D.lastAccByCategory)D.lastAccByCategory={};D.lastAccByCategory.Tagihan=account.id;
const saved=save();if(saved===false)throw new Error('Penyimpanan pembayaran pajak kendaraan gagal');
}catch(err){D.transactions=snapshot.transactions;D.bills=snapshot.bills;D.billsArchive=snapshot.billsArchive;D.lastAccByCategory=snapshot.lastAccByCategory;v[cfg.tglKey]=snapshot.date;try{save();}catch{/* best-effort persist rollback; in-memory snapshot sudah dipulihkan */}toast('⚠️ Pembayaran dibatalkan: '+(err&&err.message||'gagal menyimpan'));return;}
renderVehTaxList();
if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true,finance:true});
toast('✅ Tercatat di akun '+account.name+' & jadwal diperpanjang ke '+fmtDateID(v[cfg.tglKey]));
}

let editSimId=null;
// Perkiraan biaya perpanjangan per jenis SIM (KW-164/165) — angka umum PNBP SIM di Indonesia
// (per 5 tahun, di luar biaya tes/asuransi opsional), murni titik awal buat diisi otomatis di
// field Estimasi Biaya; user tetap bebas edit sendiri.
// Sesi 319 (KW-165): nilainya TIDAK lagi hardcode di sini — dipindah jadi field di D.pajakZakat
// (simTarifA/B1/B2/C/C1/C2/D), sama seperti hargaEmasPerGram/nisab, supaya bisa diupdate lewat
// tombol "🔍 Cek Update via AI" di tab Pajak & Zakat (RefAI) tanpa perlu edit source code.
function simTarifKey(jenis){ return 'simTarif'+String(jenis||'').replace('SIM ','').replace(/\s+/g,''); }
const SIM_MASA_BERLAKU_TAHUN=5; // semua jenis SIM di Indonesia berlaku 5 tahun
// Field tambahan per Jenis SIM (lanjutan pola KW-164/165 — vehJenisFieldsHtml() di file ini &
// WorthIt.catFieldsHtml() di modules/finance/worthit.js). SIM B1/B2 (mobil besar/kendaraan berat)
// wajib Uji KIR berkala, jadi dikasih pengingat tanggal. SIM C/C1/C2 dibedakan dari kapasitas CC
// motor, jadi dikasih field CC kendaraan buat bantu validasi kesesuaian kelas SIM. SIM A/D tidak
// butuh field tambahan apa-apa (sama pola dgn Kas Bebas di akun.js / Motor di vehicle-core.js).
// PURE (tidak sentuh DOM) — gampang dites, sama pola vehJenisFieldsHtml().
function simJenisFieldsHtml(jenis,s){
s=s||{};
if(jenis==='SIM B1'||jenis==='SIM B2'){
return '<div class="fg"><label class="fl">Tanggal Uji KIR Berikutnya (opsional)</label><input type="date" class="fi" id="simKirTgl" value="'+(s.kirTanggal||'')+'"><div style="font-size:11px;color:var(--text2);margin-top:4px">Kendaraan angkutan barang/penumpang (truk/bus) wajib Uji KIR berkala — dicatat di sini biar kelihatan bareng masa berlaku SIM.</div></div>';
}
if(jenis==='SIM C'||jenis==='SIM C1'||jenis==='SIM C2'){
return '<div class="fg"><label class="fl">Kapasitas CC Motor (opsional)</label><input type="number" class="fi" id="simMotorCc" placeholder="150" inputmode="numeric" value="'+(s.motorCc||'')+'"><div style="font-size:11px;color:var(--text2);margin-top:4px">Buat bantu cek kesesuaian kelas SIM: C (≤250cc), C1 (250–500cc), C2 (&gt;500cc).</div></div>';
}
return '';
}
function onSimJenisChange(){
const jenisEl=document.getElementById('simJenis');
const biayaEl=document.getElementById('simBiaya');
const tglEl=document.getElementById('simTglAkhir');
const wrap=document.getElementById('simJenisFieldsWrap');
if(!jenisEl)return;
const jenis=jenisEl.value;
const def=D.pajakZakat&&D.pajakZakat[simTarifKey(jenis)];
// Jangan timpa kalau field sudah diisi manual (baik pas edit maupun user sudah ngetik) — autofill cuma buat bantu titik awal.
if(def&&biayaEl&&!biayaEl.value.trim())biayaEl.value=def;
if(tglEl&&!tglEl.value){
const d=new Date();d.setFullYear(d.getFullYear()+SIM_MASA_BERLAKU_TAHUN);
tglEl.value=(typeof localISO==='function'?localISO(d):(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')));
}
if(wrap){
const editing=(typeof editSimId!=='undefined'&&editSimId)?D.simList.find(x=>sameId(x.id,editSimId)):null;
wrap.innerHTML=simJenisFieldsHtml(jenis,editing);
}
}
function openSimModal(id){
editSimId=id||null;
const s=id?D.simList.find(x=>sameId(x.id,id)):null;
document.getElementById('simModalTitle').textContent=s?'Edit SIM':'Tambah SIM';
document.getElementById('simNama').value=s?s.nama:'';
document.getElementById('simJenis').value=s?s.jenis:'SIM C';
document.getElementById('simTglAkhir').value=s?(s.tglAkhir||''):'';
document.getElementById('simBiaya').value=s?(s.biaya||''):'';
const simWrap=document.getElementById('simJenisFieldsWrap');
if(simWrap)simWrap.innerHTML=simJenisFieldsHtml(s?s.jenis:'SIM C',s);
if(!s)onSimJenisChange(); // SIM baru: bantu isi default masa berlaku (+5 tahun) & estimasi biaya
renderSimLinkStatus();
openModal('simModal');
}
function ikatSimTagihan(){
if(!editSimId){toast('⚠️ Simpan data SIM ini dulu (tombol Simpan), baru bisa diikat ke Tagihan');return;}
const s=D.simList.find(x=>sameId(x.id,editSimId));
if(!s){toast('⚠️ Data SIM tidak ditemukan');return;}
if(!s.tglAkhir){toast('⚠️ Isi & simpan dulu tanggal Berlaku Sampai');return;}
const biaya=parsePzNum(document.getElementById('simBiaya').value);
s.biaya=biaya;save();
const key='sim:'+s.id;
const name='Perpanjang SIM '+s.jenis+' - '+s.nama;
let bill=D.bills.find(b=>b.taxLink&&b.taxLink.key===key);
if(bill){
bill.amount=biaya;bill.nextDue=s.tglAkhir;bill.name=name;
save();refreshBillEverywhere();renderSimLinkStatus();
toast('✅ Reminder Tagihan SIM diperbarui, jatuh tempo '+s.tglAkhir);
} else {
BillDebtPiutangCanonicalWriter.add('bills',{id:uid(),name,amount:biaya,nextDue:s.tglAkhir,freq:'sekali',category:'Tagihan',subcategory:'',accountId:D.accounts[0]?.id||null,note:'Otomatis dari data SIM',kind:'tagihan',taxLink:{key}});
save();refreshBillEverywhere();renderSimLinkStatus();
toast('✅ Reminder Tagihan SIM dibuat, aktif di menu Tagihan');
}
}
/* moved to modules-render.js: renderSimLinkStatus */
function saveSim(){
const nama=document.getElementById('simNama').value.trim();
const jenis=document.getElementById('simJenis').value;
const tglAkhir=document.getElementById('simTglAkhir').value;
const biaya=parsePzNum(document.getElementById('simBiaya').value);
if(!nama){toast('⚠️ Nama pemilik wajib diisi');return;}
if(!tglAkhir){toast('⚠️ Tanggal berlaku sampai wajib diisi');return;}
// Field per-jenis (KIR utk B1/B2, CC motor utk C/C1/C2) — id-nya cuma ada di DOM kalau jenisnya
// cocok (lihat simJenisFieldsHtml()), jadi dibaca via getElementById guard, bukan required.
const kirEl=document.getElementById('simKirTgl');
const ccEl=document.getElementById('simMotorCc');
const kirTanggal=kirEl?kirEl.value:'';
const motorCc=ccEl?(parseFloat(ccEl.value)||null):null;
if(editSimId){
const s=D.simList.find(x=>sameId(x.id,editSimId));
Object.assign(s,{nama,jenis,tglAkhir,biaya,kirTanggal,motorCc});
} else {
D.simList.push({id:uid(),nama,jenis,tglAkhir,biaya,kirTanggal,motorCc});
}
save();
closeModal('simModal');
renderSimList();
toast('✅ Data SIM tersimpan');
}
async function delSim(id){
if(!await askConfirm('Hapus data SIM ini?',{okText:'Ya, Hapus'}))return;
D.simList=D.simList.filter(s=>!sameId(s.id,id));
save();
renderSimList();
}
/* moved to modules-render.js: renderSimList */
// S679 (rekomendasi #4 audit S677): breadcrumb tab utama, pola sama dgn
// KEU_TAB_LABEL (tx-list-cashflow.js).
const CN_TAB_LABEL={beranda:'Beranda',insight:'Insight AI',bbm:'BBM',servis:'Servis',pajak:'Pajak & SIM',jalan:'Jalan'};
// S1747: keep a tiny, non-blocking offline indicator visible while Car Notes is active.
// The app remains local/PWA-first; this is only a trust/status cue, not a network dependency.
function _cnUpdateOfflineStatus(){
  const el=document.getElementById('cnOfflineStatus');
  if(!el)return;
  const offline=typeof navigator!=='undefined'&&navigator.onLine===false;
  el.textContent=offline?'● Offline • data lokal':'● Online';
  el.classList.toggle('is-offline',offline);
  el.title=offline?'Car Notes tetap dapat digunakan dengan data lokal.':'Koneksi tersedia; data Car Notes tetap disimpan secara lokal.';
}
function _cnInstallOfflineStatus(){
  if(typeof window==='undefined'||typeof window.addEventListener!=='function'||window.__cnOfflineStatus1747)return;
  window.__cnOfflineStatus1747=true;
  window.addEventListener('online',_cnUpdateOfflineStatus);
  window.addEventListener('offline',_cnUpdateOfflineStatus);
  _cnUpdateOfflineStatus();
}
_cnInstallOfflineStatus();

function setCnTab(t,el){
if(!['beranda','insight','bbm','servis','pajak','jalan'].includes(t))t='bbm';
// BUGFIX (audit bug serupa S619 -- lihat dismissAllToasts() di
// modules/shared/format-tema.js): toast basi bisa nyangkut menutupi tombol
// di tab Car Notes lain begitu user ganti tab. Pola sama persis dgn
// setAsetTab(), lihat CHANGELOG-S620.md.
if(typeof dismissAllToasts==='function')dismissAllToasts();
// Sesi 157+ (audit S1922): page-carnotes sekarang 5 tab top-level
// (insight/bbm/servis/pajak/jalan). Semua pane memiliki wiring runtime;
// jangan menganggap 'jalan' sebagai dead id karena pane #cnTab-jalan + RideUI
// sudah menjadi bagian dari kontrak Car Notes.
curCnTab=t;
document.querySelectorAll('#page-carnotes .cn-tab').forEach(b=>b.classList.remove('active'));
if(el) el.classList.add('active');
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(el);
const cnBc=document.getElementById('cnBreadcrumbSub');
if(cnBc)cnBc.textContent=CN_TAB_LABEL[t]||t;
if(typeof _cnUpdateOfflineStatus==='function')_cnUpdateOfflineStatus();
if(typeof PWAUX!=='undefined'&&PWAUX.markRendered)PWAUX.markRendered(document.getElementById('cnTab-'+t));
['beranda','insight','bbm','servis','pajak','jalan'].forEach(x=>{
const elx=document.getElementById('cnTab-'+x);
if(elx){ elx.classList.toggle('u-dnone', x!==t); elx.style.display=''; }
});
// FAB (+Isi BBM/+Servis) & periode chips cuma relevan di tab bbm/servis —
// disembunyikan di tab insight/pajak (bukan aksi/filter yang relevan di sana).
const relevan=(t==='bbm'||t==='servis');
const fabEl=document.getElementById('carNotesFab');
if(fabEl) fabEl.classList.toggle('u-dnone',!relevan);
const periodeEl=document.getElementById('cnPeriodeWrap');
if(periodeEl) periodeEl.classList.toggle('u-dnone',!relevan);
// saran #1 (audit rekomendasi N-lanjutan, Sep 2026): sinkronkan cnPeriode
// (variabel yang benar-benar dibaca getCnRange()/renderList()) dari
// cnPeriodeByTab[tab yang baru aktif] tiap pindah sub-tab BBM<->Servis --
// supaya filter periode masing-masing sub-tab independen (lihat komentar
// lengkap di cnPeriodeByTab, features-helpers-global-security.js, & di
// setCnPeriode() atas). Chip #cnPeriodeChips ikut disinkronkan biar tidak
// nampak "nyangkut" di periode tab sebelumnya. Cuma jalan utk tab bbm/
// servis (satu-satunya pemilik cnPeriodeByTab) -- tab lain (insight/pajak/
// jalan) tidak punya periode chip, 0 perubahan perilaku di sana.
if(relevan){
cnPeriode=(typeof cnPeriodeByTab==='object'&&cnPeriodeByTab&&cnPeriodeByTab[t])?cnPeriodeByTab[t]:'selamanya';
const periodeChips=document.getElementById('cnPeriodeChips');
if(periodeChips){
periodeChips.querySelectorAll('.chip-btn').forEach(b=>b.classList.remove('active'));
const activeChip=periodeChips.querySelector('[data-args*="'+cnPeriode+'"]');
if(activeChip)activeChip.classList.add('active');
}
const customRangeEl=document.getElementById('cnCustomRange');
if(customRangeEl)customRangeEl.classList.toggle('u-dnone', cnPeriode!=='custom');
}
renderCnTab();
}
const CNI_SUBTAB_ORDER=['ringkasan','rekomendasi'];
const CNI_SUBTAB_LABEL={ringkasan:'Ringkasan',rekomendasi:'Rekomendasi & Tren'};
const CNB_SUBTAB_ORDER=['ringkasan','analisis'];
const CNB_SUBTAB_LABEL={ringkasan:'Ringkasan',analisis:'Analisis Lanjutan'};
function setCnInsightTab(t,el){
if(!CNI_SUBTAB_ORDER.includes(t))t='ringkasan';
// BUGFIX (audit bug serupa S619): lihat komentar dismissAllToasts() di
// setCnTab() di atas / modules/shared/format-tema.js.
if(typeof dismissAllToasts==='function')dismissAllToasts();
const cniSubtabBtns=document.querySelectorAll('#cnTab-insight .cni-subtab');
cniSubtabBtns.forEach(b=>b.classList.remove('active'));
let _activeBtn=el;
if(el) el.classList.add('active');
else { const idx=CNI_SUBTAB_ORDER.indexOf(t); const btn=cniSubtabBtns[idx>=0?idx:0]; if(btn){btn.classList.add('active');_activeBtn=btn;} }
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
const cniRingkasanEl=document.getElementById('cniTab-ringkasan');
if(cniRingkasanEl){cniRingkasanEl.classList.toggle('u-dnone',t!=='ringkasan');cniRingkasanEl.style.display='';}
const cniRekomendasiEl=document.getElementById('cniTab-rekomendasi');
if(cniRekomendasiEl){cniRekomendasiEl.classList.toggle('u-dnone',t!=='rekomendasi');cniRekomendasiEl.style.display='';}
// AUDIT UI/UX 2026-08 (breadcrumb): pola SAMA PERSIS setKelolaTab/setLaporanTab
// (tx-list-cashflow.js) — murni label teks, tidak ada navigasi/logic baru.
const cniBc=document.getElementById('cniBreadcrumbSub');
if(cniBc)cniBc.textContent=CNI_SUBTAB_LABEL[t]||t;
// S2263 membuat render per-sub-tab malas (renderCnTab cabang by pane terlihat);
// ganti sub-tab HARUS memicu render supaya pane yang baru tampil terisi.
if(typeof renderCnTab==='function')renderCnTab();
}
function setCnBbmTab(t,el){
if(!CNB_SUBTAB_ORDER.includes(t))t='ringkasan';
// BUGFIX (audit bug serupa S619): lihat komentar dismissAllToasts() di
// setCnTab() di atas / modules/shared/format-tema.js.
if(typeof dismissAllToasts==='function')dismissAllToasts();
const cnbSubtabBtns=document.querySelectorAll('#cnTab-bbm .cnb-subtab');
cnbSubtabBtns.forEach(b=>b.classList.remove('active'));
let _activeBtn=el;
if(el) el.classList.add('active');
else { const idx=CNB_SUBTAB_ORDER.indexOf(t); const btn=cnbSubtabBtns[idx>=0?idx:0]; if(btn){btn.classList.add('active');_activeBtn=btn;} }
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
const cnbRingkasanEl=document.getElementById('cnbTab-ringkasan');
if(cnbRingkasanEl){cnbRingkasanEl.classList.toggle('u-dnone',t!=='ringkasan');cnbRingkasanEl.style.display='';}
const cnbAnalisisEl=document.getElementById('cnbTab-analisis');
if(cnbAnalisisEl){cnbAnalisisEl.classList.toggle('u-dnone',t!=='analisis');cnbAnalisisEl.style.display='';}
const cnbBc=document.getElementById('cnbBreadcrumbSub');
if(cnbBc)cnbBc.textContent=CNB_SUBTAB_LABEL[t]||t;
// Lihat catatan S2263 di setCnInsightTab: Fuel Intelligence (Ringkasan) &
// Fuel Dashboard/Compare/Trend (Analisis Lanjutan) dirender malas.
if(typeof renderCnTab==='function')renderCnTab();
}
function normalizeVehicleOdometerKm(value){
// Empty/null/boolean/non-finite/negative values are not odometer readings.
// Numeric strings remain supported for legacy data; explicit zero is valid.
if(value===null||value===undefined||value===''||typeof value==='boolean')return null;
const n=Number(value);
return Number.isFinite(n)&&n>=0?n:null;
}
function getVehicleKm(vehicleId){
// Normalize each source independently so one malformed legacy value cannot
// poison Math.max() with NaN. Preserve the public legacy fallback of 0 when
// no valid reading exists; callers needing unknown-vs-zero must use evidence.
const kms=[
...D.bbmLogs.filter(b=>b.vehicleId===vehicleId).map(b=>normalizeVehicleOdometerKm(b.km)),
...D.servisLogs.filter(s=>s.vehicleId===vehicleId).map(s=>normalizeVehicleOdometerKm(s.km)),
...D.kmLogs.filter(k=>k.vehicleId===vehicleId).map(k=>normalizeVehicleOdometerKm(k.km))
].filter(n=>n!==null);
return kms.length?Math.max(...kms):0;
}
// getVehicleKmSource() — rekomendasi tambahan audit S444 (belum dikerjakan
// sesi lalu, lihat FIX doc s444): getVehicleKm() balikin Math.max() dari 3
// sumber log (bbmLogs/servisLogs/kmLogs) TANPA expose log mana yang menang
// — user bisa salah kira odometer di Car Notes datang dari input manual
// terakhir, padahal km tertinggi itu bisa saja tercatat lebih dulu di log
// BBM/servis (baca: bukan Math.max([...].slice(-1)), tapi Math.max
// murni). Fungsi ini 100% REUSE 3 array yang sama persis dgn getVehicleKm()
// (0 query baru), cuma dipisah per-sumber dulu supaya bisa tahu source dari
// nilai max-nya. Tie-break (kalau 2 sumber sama2 punya nilai max): bbm >
// servis > manual — urutan sama dengan urutan array getVehicleKm(), jadi
// hasil km-nya identik/konsisten dengan getVehicleKm(), cuma nambah label
// source di sampingnya. 0 field baru ditulis ke D, murni read-only.
function getVehicleKmSource(vehicleId){
const bbmKms=D.bbmLogs.filter(b=>b.vehicleId===vehicleId).map(b=>normalizeVehicleOdometerKm(b.km)).filter(n=>n!==null);
const servisKms=D.servisLogs.filter(s=>s.vehicleId===vehicleId).map(s=>normalizeVehicleOdometerKm(s.km)).filter(n=>n!==null);
const manualKms=D.kmLogs.filter(k=>k.vehicleId===vehicleId).map(k=>normalizeVehicleOdometerKm(k.km)).filter(n=>n!==null);
const all=[...bbmKms,...servisKms,...manualKms];
if(!all.length)return{km:0,source:null};
const max=Math.max(...all);
const source=bbmKms.includes(max)?'bbm':servisKms.includes(max)?'servis':'manual';
return{km:max,source};
}
// kmSourceLabel() — label kecil buat #cnCurKmSrc (Car Notes odometer),
// dipasangkan dgn getVehicleKmSource() di atas.
function kmSourceLabel(source){
if(source==='bbm')return'dari log BBM';
if(source==='servis')return'dari log Servis';
if(source==='manual')return'dari input manual';
return'';
}
// healFuelStateReferenceKm() — SELF-HEAL (audit S444+, temuan "fuel bar
// statis walau KM di-update"): fuelState YANG DITULIS SEBELUM Sesi 415
// (FUEL-AUTOSYNC-04) tidak punya field `referenceKm` sama sekali (field
// itu baru ada mulai sesi itu, TIDAK ADA migrasi otomatis by design saat
// itu — lihat FIX-v1121-to-v1122-s415-fuel-state-estimator.md). Akibatnya
// FuelStateEstimator.estimateCurrentLiter() PERMANEN balikin
// estimationLimited:true utk kendaraan itu (liter beku di angka lama,
// TIDAK PERNAH dikurangi walau KM terus bertambah) — SATU-SATUNYA cara
// keluar sebelumnya adalah user tap manual "⚙️ Koreksi" ulang, yang
// mudah tidak disadari perlu dilakukan (silent gap, 0 indikator di UI).
// FUNGSI INI: sekali jalan per kendaraan yang kena gap ini — isi
// `referenceKm` pakai getVehicleKm() SAAT INI (titik acuan baru mulai
// SEKARANG; KM yang sudah ditempuh SEBELUM heal ini TIDAK direkonstruksi
// mundur — sama persis prinsip yang sudah dipakai FuelStateEstimator:
// "lebih baik angka lama yang benar drpd angka baru yang salah krn
// extrapolasi dari baseline yang tidak diketahui km-nya", lihat catatan
// header fuel-state-estimator.js). Idempotent & murah (early-return diam2
// kalau tidak ada yang perlu di-heal) — AMAN dipanggil berkali-kali,
// dipanggil dari renderCnTab() (modules-render.js) pola sama self-heal
// lain di project ini (mis. openModal ScannerSession self-heal, s360).
// 0 field lain diubah, 0 rumus konsumsi baru — murni backfill 1 field
// yang sudah ADA di skema fuelState, cuma belum pernah ditulis di data
// lama.
function healFuelStateReferenceKm(){
if(typeof D==='undefined'||!D.vehicles)return;
let healed=false;
D.vehicles.forEach(v=>{
const fs=v.fuelState;
if(fs&&typeof fs.currentFuelLiter==='number'&&isFinite(fs.currentFuelLiter)&&(fs.referenceKm===undefined||fs.referenceKm===null)){
fs.referenceKm=getVehicleKm(v.id);
healed=true;
}
});
if(healed&&typeof save==='function')save();
}
// estimateKmPerDay/estimateServiceDateISO — dipakai Servis.renderReminder() &
// renderDashboardServisReminder() utk "Rekomendasi Servis AI": selain "sisa X km" (yang sudah ada),
// tambahkan ESTIMASI TANGGAL servis berikutnya dari rata-rata pemakaian km/hari kendaraan itu
// (dihitung dari histori D.kmLogs + D.bbmLogs — keduanya sudah punya {date,km} per kendaraan).
// Rule-based & gratis (bukan panggilan AI/web search) — kalau histori kurang (data <2 titik, atau
// rentang tanggalnya <3 hari, atau km tidak pernah naik), balikin null & UI cukup tampilkan "sisa km"
// spt biasa tanpa estimasi tanggal.
// S2703 PERF: dipanggil 18x per render Insight (fuelEfficiency, computeServiceUrgency, ...) dan
// komparator sort membuat 2 objek Date per perbandingan. (1) waktu dihitung SEKALI per titik
// (komparator & hasil identik: selisih angka yang sama, sort stabil), (2) hasil di-memo per render-scope
// (kwScopeMemo: dibuang saat scope selesai / save() dipanggil; di luar scope langsung hitung).
function estimateKmPerDay(vehicleId){
if(typeof kwScopeMemo==='function')return kwScopeMemo('kmPerDay:'+typeof vehicleId+':'+vehicleId,()=>_estimateKmPerDayRaw(vehicleId));
return _estimateKmPerDayRaw(vehicleId);
}
function _estimateKmPerDayRaw(vehicleId){
const points=[
...D.kmLogs.filter(k=>k.vehicleId===vehicleId&&k.date&&isFinite(k.km)).map(k=>({date:k.date,km:k.km})),
...D.bbmLogs.filter(b=>b.vehicleId===vehicleId&&b.date&&isFinite(b.km)&&b.km>0).map(b=>({date:b.date,km:b.km}))
].map(pt=>({date:pt.date,km:pt.km,_t:new Date(pt.date)})).sort((a,b)=>a._t-b._t);
if(points.length<2)return null;
const first=points[0],last=points[points.length-1];
const days=(new Date(last.date)-new Date(first.date))/86400000;
const kmDiff=last.km-first.km;
if(days<3||kmDiff<=0)return null;
return kmDiff/days;
}
function estimateServiceDateISO(sisaKm,kmPerDay){
if(!kmPerDay||kmPerDay<=0||sisaKm===null||sisaKm===undefined||sisaKm<=0)return null;
const d=new Date();d.setHours(0,0,0,0);d.setDate(d.getDate()+Math.ceil(sisaKm/kmPerDay));
return dateToISO(d);
}
// getFuelCanonicalLogs(vehicleId) — SSOT "log kanonis" untuk ESTIMATOR & kalibrasi (S2750).
// D.bbmLogs TIDAK PERNAH diubah: log asli (dan transaksi keuangan tertaut) tetap utuh. Fungsi ini
// hanya memisahkan log yang aman dipakai estimator (canonical) dari log karantina (quarantined):
//  - 'duplicate': fingerprint (kendaraan|tanggal|km|liter|biaya|fullTank) sama dgn log lain, mis. hasil
//    impor ganda dari batch berbeda (ID berbeda, isi sama). Yang dipertahankan: log bertaut transaksi
//    (txLinkId), lalu ID terkecil. Fingerprint sengaja TIDAK memakai spbu/note/id agar lintas batch cocok.
//  - 'over-capacity': liter > kapasitas tangki x 1.10 (mis. salah ketik 40 L utk tangki 5,5 L).
// Log karantina bisa kembali otomatis setelah pengguna mengoreksi datanya (fungsi ini murni/read-only).
const FUEL_OVER_CAPACITY_TOLERANCE=1.10;
function getFuelCanonicalLogs(vehicleId){
if(typeof kwScopeMemo==='function'){
const memo=kwScopeMemo('fuelCanon:'+typeof vehicleId+':'+vehicleId,()=>_getFuelCanonicalLogsRaw(vehicleId));
return{canonical:memo.canonical.slice(),quarantined:memo.quarantined.slice(),capacityLiter:memo.capacityLiter};
}
return _getFuelCanonicalLogsRaw(vehicleId);
}
function _getFuelCanonicalLogsRaw(vehicleId){
const logs=(D.bbmLogs||[]).filter(b=>b&&b.vehicleId===vehicleId);
let capacity=null;
try{const prof=typeof FuelTankProfile!=='undefined'&&FuelTankProfile&&typeof FuelTankProfile.get==='function'?FuelTankProfile.get(vehicleId):null;
if(prof&&Number(prof.tankCapacityLiter)>0)capacity=Number(prof.tankCapacityLiter);}catch(_e){capacity=null;}
const quarantined=[],reasonOf=new Map();
if(capacity){
for(const b of logs){const lit=Number(b.liter);if(Number.isFinite(lit)&&lit>capacity*FUEL_OVER_CAPACITY_TOLERANCE){
// Saran baca-saja utk salah ketik pergeseran desimal (40 -> 4,0): hanya bila liter/10 masuk akal utk tangki.
const shifted=lit/10;const cost=Number(b.cost);
const suggestion=(shifted>0&&shifted<=capacity*FUEL_OVER_CAPACITY_TOLERANCE)?{liter:Math.round(shifted*100)/100,cost:Number.isFinite(cost)&&cost>0?Math.round(cost/10):null}:null;
reasonOf.set(b,{reason:'over-capacity',liter:lit,capacityLiter:capacity,suggestion});}}
}
const order=logs.filter(b=>!reasonOf.has(b)).slice().sort((a,b)=>((b.txLinkId?1:0)-(a.txLinkId?1:0))||((Number(a.id)||0)-(Number(b.id)||0)));
const kept=new Map();
for(const b of order){
const km=Number(b.km),lit=Number(b.liter);
if(!b.date||!Number.isFinite(km)||km<=0||!Number.isFinite(lit)||lit<=0)continue;
const key=[b.date,km,lit,Number(b.cost)||0,!!b.fullTank].join('|');
if(kept.has(key))reasonOf.set(b,{reason:'duplicate',duplicateOf:kept.get(key).id});
else kept.set(key,b);
}
const canonical=[];
for(const b of logs){const r=reasonOf.get(b);if(r)quarantined.push({log:b,...r});else canonical.push(b);}
return{canonical,quarantined,capacityLiter:capacity};
}

// getFuelFullTankSegments(vehicleId) — SSOT segmen konsumsi BBM metode FULL-TO-FULL.
// Standar pengukuran: titik A harus FULL TANK, titik B harus FULL TANK berikutnya; semua
// pengisian PARSIAL di antara A dan B ikut dihitung karena total bahan bakar yang ditambahkan
// untuk mengembalikan tangki ke penuh = bahan bakar yang terpakai sepanjang interval A→B.
// Tidak ada tebakan dari nama/urutan transaksi: hanya log valid dengan vehicleId, km>0, liter>0.
// Partial fill tanpa km valid tidak dapat dialokasikan ke segmen dan sengaja diabaikan.
// Return [] bila belum ada minimal 2 full-tank anchor yang km-nya naik.
// S2703 PERF: dipanggil 33x per render Insight; tiap panggilan = filter+map seluruh bbmLogs + filter
// bersarang O(n^2). Memo per render-scope (kwScopeMemo, dibuang saat scope selesai / save()); pemanggil
// selalu menerima SALINAN segmen (mutasi pemanggil tidak mencemari panggilan lain dalam scope).
function getFuelFullTankSegments(vehicleId){
if(typeof kwScopeMemo==='function'){
const memo=kwScopeMemo('fuelSeg:'+typeof vehicleId+':'+vehicleId,()=>_getFuelFullTankSegmentsRaw(vehicleId));
return memo.map(seg=>({...seg}));
}
return _getFuelFullTankSegmentsRaw(vehicleId);
}
function _getFuelFullTankSegmentsRaw(vehicleId){
const all=(typeof getFuelCanonicalLogs==='function'?getFuelCanonicalLogs(vehicleId).canonical:(D.bbmLogs||[])).filter(b=>b.vehicleId===vehicleId&&Number.isFinite(Number(b.km))&&Number(b.km)>0&&Number.isFinite(Number(b.liter))&&Number(b.liter)>0).map(b=>({...b,km:Number(b.km),liter:Number(b.liter),cost:Number(b.cost),harga:Number(b.harga)}));
const full=all.filter(b=>b.fullTank).sort((a,b)=>a.km-b.km);
if(full.length<2)return[];
const segments=[];
for(let i=1;i<full.length;i++){
const start=full[i-1],end=full[i];
const km=end.km-start.km;
if(km<=0)continue;
// S2920: segmen yang berakhir di log bertanda 'missed-fill' (ada pengisian tak tercatat) liternya kurang -> km/L palsu; dikecualikan.
if(end.segmentFlag==='missed-fill')continue;
const fills=all.filter(b=>b.km>start.km&&b.km<=end.km);
const liters=fills.reduce((sum,b)=>sum+b.liter,0);
if(liters<=0)continue;
let cost=0,costedLiter=0;
for(const b of fills){
 if(Number.isFinite(b.cost)&&b.cost>0){cost+=b.cost;costedLiter+=b.liter;}
 else if(Number.isFinite(b.harga)&&b.harga>0){cost+=b.harga*b.liter;costedLiter+=b.liter;}
}
segments.push({startKm:start.km,endKm:end.km,km,liter:liters,cost,costedLiter,kmPerLiter:km/liters,fillCount:fills.length});
}
return segments;
}
// Segmen mencurigakan (mis. 94-100 km/L akibat 'full tank' yg sebenarnya belum penuh). Dikembalikan sebagai
// Set INDEKS terpisah, bukan field pada segmen, agar bentuk keluaran getFuelFullTankSegments() tidak berubah.
// Total km/total liter TIDAK berubah (galat dua segmen bertetangga saling meniadakan); hasil ini hanya
// dipakai utk mengarantina segmen dari sampel KALIBRASI. Butuh >=4 segmen utk median yg berarti.
const FUEL_SEGMENT_SUSPECT_HIGH=1.6,FUEL_SEGMENT_SUSPECT_LOW=0.5;
function getFuelSuspectSegmentIndexes(segments){
const out=new Set();
if(!Array.isArray(segments)||segments.length<4)return out;
const sortedKpl=segments.map(x=>x&&x.kmPerLiter).filter(Number.isFinite).sort((x,y)=>x-y);
if(sortedKpl.length<4)return out;
const mid=Math.floor(sortedKpl.length/2);
const med=sortedKpl.length%2?sortedKpl[mid]:(sortedKpl[mid-1]+sortedKpl[mid])/2;
if(!(med>0))return out;
segments.forEach((seg,i)=>{const r=seg.kmPerLiter/med;if(r>FUEL_SEGMENT_SUSPECT_HIGH||r<FUEL_SEGMENT_SUSPECT_LOW)out.add(i);});
return out;
}

// getFuelConsumptionSummary — SSOT untuk semua tampilan konsumsi BBM.
// Filter periode berdasarkan titik akhir segmen; anchor awal tetap berasal dari histori penuh.
function getFuelConsumptionSummary(vehicleId, options){
const opts=options||{};
const from=opts.from?new Date(opts.from).getTime():-Infinity;
const to=opts.to?new Date(opts.to).getTime():Infinity;
const segments=getFuelFullTankSegments(vehicleId).filter(seg=>{
const end=(D.bbmLogs||[]).find(b=>b.vehicleId===vehicleId&&Number(b.km)===seg.endKm&&b.fullTank);
const t=end&&end.date?new Date(end.date).getTime():NaN;
return !Number.isFinite(t)||(t>=from&&t<=to);
});
if(!segments.length)return null;
const totalKm=segments.reduce((sum,x)=>sum+Number(x.km||0),0);
const totalLiter=segments.reduce((sum,x)=>sum+Number(x.liter||0),0);
if(!(totalKm>0&&totalLiter>0))return null;
const totalCost=segments.reduce((sum,x)=>sum+(Number.isFinite(x.cost)&&x.cost>0?x.cost:0),0);
const totalCostedLiter=segments.reduce((sum,x)=>sum+Number(x.costedLiter||0),0);
return {kmPerLiter:totalKm/totalLiter,totalKm,totalLiter,totalCost,totalCostedLiter,segmentCount:segments.length,segments,method:'full-to-full-total-km-total-liter'};
}

// estimateRpPerKm — dipakai OngkirCalc.autoFillBiaya() utk isi otomatis "Ongkos/km".
// Konsumsi memakai SSOT getFuelFullTankSegments(): TOTAL km / TOTAL liter dari seluruh segmen
// full-to-full yang valid, termasuk partial fill di antara dua full tank. Harga/liter juga
// ditimbang berdasarkan volume (TOTAL biaya / TOTAL liter), bukan rata-rata harga per transaksi.
// Butuh minimal 2 full-tank anchor dengan km naik dan minimal 1 liter terukur di tiap agregat.
function _fuelMedian(values){
const a=values.filter(Number.isFinite).slice().sort((x,y)=>x-y);
if(!a.length)return null;
const m=Math.floor(a.length/2);
return a.length%2?a[m]:(a[m-1]+a[m])/2;
}
function _fuelQuantile(sorted,p){
if(!sorted.length)return null;
const pos=(sorted.length-1)*p, lo=Math.floor(pos), hi=Math.ceil(pos);
return lo===hi?sorted[lo]:sorted[lo]+(sorted[hi]-sorted[lo])*(pos-lo);
}
// getFuelDataQuality — audit kualitas data tanpa mengubah/membuang log pengguna.
// Semua masalah dikembalikan sebagai flags agar UI/AI dapat memberi konteks, bukan
// diam-diam mengubah angka konsumsi. Outlier segmen tetap DIHITUNG ke SSOT.
function getFuelDataQuality(vehicleId){
const logs=(D.bbmLogs||[]).filter(b=>b.vehicleId===vehicleId);
const valid=logs.filter(b=>Number.isFinite(Number(b.km))&&Number(b.km)>0&&Number.isFinite(Number(b.liter))&&Number(b.liter)>0);
const invalidCount=logs.length-valid.length;
const ids=new Set(),duplicateIdCount=logs.reduce((n,b)=>{if(!b.id)return n; if(ids.has(b.id))return n+1; ids.add(b.id); return n;},0);
const duplicateKeys=new Set();
let possibleDuplicateCount=0;
for(const b of logs){const km=Number(b.km),liter=Number(b.liter);if(!b.vehicleId||!b.date||!Number.isFinite(km)||km<=0||!Number.isFinite(liter)||liter<=0)continue;const key=[b.vehicleId,b.date,km,liter,Number(b.cost)||0,!!b.fullTank,String(b.spbu||'').trim().toLowerCase()].join('|');if(duplicateKeys.has(key))possibleDuplicateCount++;else duplicateKeys.add(key);}
const chronological=valid.map(b=>({...b,km:Number(b.km)})).sort((a,b)=>{const da=a.date?new Date(a.date).getTime():0,db=b.date?new Date(b.date).getTime():0;return da-db||a.km-b.km;});
let odometerBackstepCount=0;
for(let i=1;i<chronological.length;i++)if(chronological[i].km<chronological[i-1].km)odometerBackstepCount++;
const partialMissingKmCount=logs.filter(b=>!b.fullTank&&(!Number.isFinite(Number(b.km))||Number(b.km)<=0)&&Number.isFinite(Number(b.liter))&&Number(b.liter)>0).length;
const segments=getFuelFullTankSegments(vehicleId);
const eff=segments.map(s=>s.kmPerLiter).filter(Number.isFinite);
let outlierSegmentIndexes=[];
if(eff.length>=4){
 const sorted=eff.slice().sort((a,b)=>a-b),q1=_fuelQuantile(sorted,.25),q3=_fuelQuantile(sorted,.75),iqr=q3-q1,lo=q1-1.5*iqr,hi=q3+1.5*iqr;
 outlierSegmentIndexes=eff.map((v,i)=>(v<lo||v>hi)?i:-1).filter(i=>i>=0);
}
const vehicle=(D.vehicles||[]).find(v=>v.id===vehicleId);
const profileCapacity=typeof FuelTankProfile!=='undefined'&&FuelTankProfile&&typeof FuelTankProfile.get==='function'?FuelTankProfile.get(vehicleId):null;
const nestedCapacity=vehicle&&vehicle.fuelTankProfile&&Number(vehicle.fuelTankProfile.tankCapacityLiter)>0?Number(vehicle.fuelTankProfile.tankCapacityLiter):null;
const legacyCapacity=vehicle&&Number.isFinite(Number(vehicle.fuelTankCapacityLiter))&&Number(vehicle.fuelTankCapacityLiter)>0?Number(vehicle.fuelTankCapacityLiter):null;
const capacity=profileCapacity&&Number(profileCapacity.tankCapacityLiter)>0?Number(profileCapacity.tankCapacityLiter):(legacyCapacity||null);
const capacityConflict=!!(nestedCapacity&&legacyCapacity&&Math.abs(nestedCapacity-legacyCapacity)/Math.max(nestedCapacity,legacyCapacity)>0.10);
const overCapacityFillCount=capacity?logs.filter(b=>b.fullTank&&Number.isFinite(Number(b.liter))&&Number(b.liter)>capacity*1.1).length:0;
const canon=getFuelCanonicalLogs(vehicleId);
const quarantinedDuplicateCount=canon.quarantined.filter(q=>q.reason==='duplicate').length;
const quarantinedOverCapacityCount=canon.quarantined.filter(q=>q.reason==='over-capacity').length;
const suspectSegmentCount=getFuelSuspectSegmentIndexes(segments).size;
let canonBackstep=0;
{const ch=canon.canonical.filter(b=>Number.isFinite(Number(b.km))&&Number(b.km)>0&&Number.isFinite(Number(b.liter))&&Number(b.liter)>0).map(b=>({date:b.date,km:Number(b.km)})).sort((a,b)=>{const da=a.date?new Date(a.date).getTime():0,db=b.date?new Date(b.date).getTime():0;return da-db||a.km-b.km;});for(let i=1;i<ch.length;i++)if(ch[i].km<ch[i-1].km)canonBackstep++;}
// Pemblokir kalibrasi dihitung dari data KANONIS: duplikat & isi melebihi kapasitas sudah dikarantina
// sehingga tidak lagi memblokir; yang tersisa hanya masalah yang tak bisa disaring otomatis.
const calibrationBlockers=[];
if(invalidCount)calibrationBlockers.push('invalid-log');
if(duplicateIdCount)calibrationBlockers.push('duplicate-id');
if(canonBackstep)calibrationBlockers.push('odometer-backstep');
if(capacityConflict)calibrationBlockers.push('tank-capacity-profile-conflict');
const flags=[];
if(invalidCount)flags.push('invalid-log');
if(duplicateIdCount)flags.push('duplicate-id');
if(possibleDuplicateCount)flags.push('possible-duplicate');
if(odometerBackstepCount)flags.push('odometer-backstep');
if(partialMissingKmCount)flags.push('partial-fill-missing-km');
if(outlierSegmentIndexes.length)flags.push('segment-outlier');
if(overCapacityFillCount)flags.push('full-fill-over-capacity');
if(capacityConflict)flags.push('tank-capacity-profile-conflict');
return{status:flags.length?'warning':'ok',flags,logCount:logs.length,validLogCount:valid.length,invalidCount,duplicateIdCount,possibleDuplicateCount,odometerBackstepCount,partialMissingKmCount,segmentCount:segments.length,outlierSegmentIndexes,capacityLiter:capacity,capacityConflict,overCapacityFillCount,canonicalLogCount:canon.canonical.length,quarantinedCount:canon.quarantined.length,quarantinedDuplicateCount,quarantinedOverCapacityCount,suspectSegmentCount,calibrationBlockers,method:segments.length?'full-to-full-total-km-total-liter':null};
}
function estimateRpPerKm(vehicleId){
const segments=getFuelFullTankSegments(vehicleId);
if(!segments.length)return null;
const totalKm=segments.reduce((s,x)=>s+x.km,0);
const totalLiter=segments.reduce((s,x)=>s+x.liter,0);
if(totalKm<=0||totalLiter<=0)return null;
const totalCost=segments.reduce((s,x)=>s+x.cost,0);
const totalCostedLiter=segments.reduce((s,x)=>s+Number(x.costedLiter||0),0);
const kmPerLiter=totalKm/totalLiter;
// Harga per liter dihitung hanya dari volume yang memiliki biaya/harga valid;
// estimasi Rp/km kemudian menggunakan harga terukur x konsumsi SSOT, bukan
// membagi biaya parsial dengan seluruh liter (yang bias terlalu rendah).
const avgHarga=totalCost>0&&totalCostedLiter>0?totalCost/totalCostedLiter:null;
if(avgHarga===null)return null;
const rpPerKm=totalCostedLiter===totalLiter?totalCost/totalKm:avgHarga/kmPerLiter;
return{rpPerKm,kmPerLiter,avgHarga,totalKm,totalLiter,totalCost,totalCostedLiter,segmentCount:segments.length,method:'full-to-full-total-km-total-liter',dataQuality:getFuelDataQuality(vehicleId)};
}
// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 5/6: fuelEfficiency() — fungsi prediktif
// domain VEHICLE (bagian BBM). Lihat RENCANA-SESI-RINGKAS.md untuk peta 6
// sesi. SENGAJA tidak menduplikasi estimateRpPerKm()/estimateKmPerDay() di
// atas — cuma MEMBUNGKUS keduanya jadi proyeksi biaya BBM bulanan. Rule-
// based & gratis (rata-rata historis), PURE/read-only. predictService() &
// maintenanceForecast() (fungsi prediktif VEHICLE lainnya, bagian servis)
// ada di modules/vehicle/sparepart-servis.js — file itu di-load SETELAH
// file ini, lihat urutan di scripts/build.js.
// ---------------------------------------------------------------------------

// fuelEfficiency(vehicleId) — konsumsi BBM (km/liter, Rp/km) dari
// estimateRpPerKm(), digabung dgn estimateKmPerDay() buat proyeksi
// pemakaian & biaya BBM SEBULAN ke depan (asumsi 30 hari, pemakaian flat
// sesuai rata-rata histori). Balikin {ok:false} kalau data BBM (min. 2 log
// "Isi Full Tank") atau histori km (min. 2 titik, rentang ≥3 hari) kurang —
// sama seperti alasan null di estimateRpPerKm()/estimateKmPerDay() sendiri.
function fuelEfficiency(vehicleId){
const est=estimateRpPerKm(vehicleId);
if(!est)return{ok:false,reason:'Data BBM kurang (butuh min. 2 log "Isi Full Tank" dgn km naik)'};
const kmPerDay=estimateKmPerDay(vehicleId);
const estMonthlyKm=kmPerDay?kmPerDay*30:null;
const estMonthlyLiter=estMonthlyKm?estMonthlyKm/est.kmPerLiter:null;
const estMonthlyCost=estMonthlyLiter?estMonthlyLiter*est.avgHarga:null;
return{ok:true,vehicleId,kmPerLiter:est.kmPerLiter,rpPerKm:est.rpPerKm,avgHarga:est.avgHarga,kmPerDay,estMonthlyKm,estMonthlyLiter,estMonthlyCost,method:est.method,segmentCount:est.segmentCount,dataQuality:est.dataQuality};
}

/* moved to sparepart-servis.js (2026-07-12, split file besar bagian ke-3): servisLogMatchesCat,
   getEffectiveIntervalKm, hasIntervalOverride, editVehicleIntervalOverride, getLastServiceKm —
   interval servis per-kategori & override per-kendaraan. */
function setCnPeriode(p,el){
cnPeriode=p;
// saran #1 (audit rekomendasi N-lanjutan, Sep 2026): simpan periode ke
// sub-tab yang SEDANG aktif (cnPeriodeByTab, features-helpers-global-
// security.js) supaya BBM & Servis tidak lagi berbagi 1 state periode --
// lihat sinkronisasi baliknya di setCnTab() di bawah.
if(typeof cnPeriodeByTab==='object'&&cnPeriodeByTab&&(curCnTab==='bbm'||curCnTab==='servis'))cnPeriodeByTab[curCnTab]=p;
document.querySelectorAll('#cnPeriodeChips .chip-btn').forEach(b=>b.classList.remove('active'));if(el)el.classList.add('active');
const customRange=document.getElementById('cnCustomRange');if(customRange){customRange.classList.toggle('u-dnone', p!=='custom');customRange.style.display='';}
renderCnTab();
}
function getCnRange(){
if(cnPeriode==='selamanya')return{from:new Date(0),to:new Date(8640000000000000)};
const now=new Date();now.setHours(23,59,59,999);let from;
if(cnPeriode==='hari'){from=new Date();from.setHours(0,0,0,0);}
else if(cnPeriode==='minggu'){from=new Date();from.setDate(from.getDate()-from.getDay());from.setHours(0,0,0,0);}
else if(cnPeriode==='bulan'){from=new Date(now.getFullYear(),now.getMonth(),1);}
else if(cnPeriode==='tahun'){from=new Date(now.getFullYear(),0,1);}
else{const f=document.getElementById('cnFrom').value,t2=document.getElementById('cnTo').value;return{from:f?new Date(f):new Date(0),to:t2?new Date(t2+'T23:59:59'):now};}
return{from,to:now};
}
/* moved to modules-render.js: renderCnTab */
function startEditCurKm(){
const el=document.getElementById('cnCurKm');
if(!el||document.getElementById('cnCurKmInput'))return;
const curKm=getVehicleKm(curVehicleId);
el.innerHTML='<input class="u-fw800 u-ctext u-r8" type="number" inputmode="numeric" id="cnCurKmInput" value="'+curKm+'" aria-label="Edit KM saat ini" style="width:120px;font-size:20px;background:var(--surface3);border:1px solid var(--accent);padding:2px 8px" data-stop="1" data-action="vehCnCurKmInputStop" data-onkeydown="_vehCnCurKmKeydown" data-onkeydown-args=\'["$event"]\'>';
const inp=document.getElementById('cnCurKmInput');
inp.focus();inp.select();
inp.onblur=()=>commitCurKmEdit(inp);
}
// s1607: wrapper utk #cnCurKmInput onkeydown -- inline lama BUKAN pemanggilan
// fungsi bernama, melainkan ekspresi kondisional Enter/Escape yg pakai `this`
// (elemen input). Dispatcher generik data-onkeydown cuma bisa resolve
// `data-onkeydown="namaFungsi"` (path lookup ke window[...]), jadi logic di
// atas dipindah apa adanya ke fungsi named ini -- `this` diganti `e.target`
// (elemen yg sama, didapat dari event yg dikirim dispatcher lewat
// data-onkeydown-args='["$event"]'), pola sama seperti `chatInputEnterSend(e)`
// utk #chatInput yang sudah ada di ai-chat.js. Perilaku Enter/Escape TIDAK
// berubah sama sekali.
function _vehCnCurKmKeydown(e){
if(e.key==='Enter'){e.target.blur();}
else if(e.key==='Escape'){e.target.dataset.cancel='1';e.target.blur();}
}
async function commitCurKmEdit(inp){
const cancelled=inp.dataset.cancel==='1';
const raw=inp.value;
// Fix (audit): lepas id sebelum renderCnTab() supaya guard
// `!document.getElementById('cnCurKmInput')` di modules-render.js lolos --
// elemen <input> ini masih ada di DOM saat blur baru terjadi, jadi kalau
// id-nya tidak dilepas renderCnTab() akan terus skip update teks odometer
// dan startEditCurKm() berikutnya akan selalu return karena mengira
// sedang diedit. Efeknya field KM berhenti update permanen setelah edit pertama.
inp.removeAttribute('id');
renderCnTab();
if(cancelled)return;
const km=normalizeOdometerReadingInput(raw);
const curKm=getVehicleKm(curVehicleId);
if(!km||km<=0){ if(raw.trim()!=='')toast('⚠️ Nilai KM tidak valid'); return; }
if(km===curKm)return;
let _kmFix={ok:true,corrected:[]};
if(km<curKm){_kmFix=await resolveKmLowering({vehicleId:curVehicleId,km,date:todayStr()});if(!_kmFix.ok)return;}
if(km-curKm>500){ if(!await askConfirm('Lonjakan KM lebih dari 500 km dari catatan terakhir ('+curKm.toLocaleString('id-ID')+' km). Pastikan angka odometer benar. Tetap simpan?',{danger:false,okText:'Ya, Simpan'}))return; }
D.kmLogs.push({id:uid(),vehicleId:curVehicleId,date:todayStr(),km,note:''});
save();commitKmCorrectionSideEffects(_kmFix.corrected);renderCnTab();
toast(kmSavedToastText(curVehicleId,km,_kmFix.corrected,true),_kmFix.corrected.length?5000:undefined);
}
function openBbmModal(editId){return BBM.openModal(editId);}
function syncBbmCost(){return BBM.syncCost();}
function syncBbmLiterFromCost(){return BBM.syncLiterFromCost();}
function syncBbmHargaChanged(){return BBM.syncHargaChanged();}
// _bbmCostOnInput() — wrapper utk migrasi atribut inline oninput #bbmCost
// (bbmModal, Sesi 5, PATCH-SESI1-SESI2-SESI3-SESI4-fix-csp-inline-handlers).
// Inline asli 2 panggilan argumen berbeda-jumlah (syncBbmLiterFromCost() +
// updateAmtPreview('bbmCost','bbmCostPreview')) -- dispatcher data-oninput
// cuma bisa panggil 1 NAMA FUNGSI, jadi dipakai wrapper kecil sama persis
// pola _txAmtOnInput/_txNoteOnInput (transaksi.js/modals.js Sesi 1-4).
function _bbmCostOnInput(){
syncBbmLiterFromCost();
updateAmtPreview('bbmCost','bbmCostPreview');
}
// _bbmSpbuOnBlur() — wrapper utk migrasi atribut inline onblur #bbmSpbu
// (bbmModal, Sesi 5). Inline asli pakai arrow function
// (onblur="setTimeout(()=>hideSuggestBox('bbmSpbuBox'),150)") -- dispatcher
// data-onblur cuma bisa panggil NAMA FUNGSI, jadi dipakai wrapper kecil sama
// persis pola _txBbmSpbuOnBlur (tx-bbm.js Sesi 4), delay 150ms tetap.
function _bbmSpbuOnBlur(){
setTimeout(()=>hideSuggestBox('bbmSpbuBox'),150);
}
function saveBbm(){return BBM.save();}
function deleteBbmFromModal(){return BBM.deleteFromModal();}
function delBbm(id){return BBM.del(id);}
/* moved to modules-render.js: renderBbmList */
function loadMoreBbmList(){return BBM.loadMore();}
/* moved to sparepart-servis.js (2026-07-12, split file besar bagian ke-3): matchingVehicleName,
   codeFromName, Sparepart, autoFillSparepartCode, populateSparepartDatalist, openSparepartModal,
   saveSparepart, delSparepart, populateStockCatSelect, autoFillStockCode, openStockModal,
   saveStock, delStock, populateServisPartSelect, onServisPartChange, onServisItemAutofillInterval,
   openServisModal, TORSI_DB, findTorsiDb, TORSI_NM_PER_KGF/LBFT/LBIN, VEHICLE_SPEC_DB,
   findVehicleSpec, MY_WRENCH_SCALE, revertStockUsage, applyStockUsage, saveServis,
   deleteServisFromModal, delServis, markSparepartServiced, getLastServiceKmForCat,
   editSparepartFromReminder, loadMoreServisList — kategori/stok sparepart, katalog torsi &
   spesifikasi kendaraan referensi, wrapper Servis. */
/* moved to modules-render.js: renderServisList */
// Filter kendaraan untuk kartu Pengingat Servis di Dashboard (dipindah dari
// features-kategori-modal-tagihan-kalender.js v80 (dipecah jadi kategori.js/
// tagihan-kalender.js), lihat PEMISAHAN-FILE-ROADMAP.md)
/* moved to sparepart-servis.js (2026-07-12, split file besar bagian ke-3): dashServisVehFilter,
   setDashServisVehFilter, goToServisFromDash — filter kartu Pengingat Servis di Dashboard. */
/* moved to data-archive.js (2026-07-12, split file besar bagian ke-2): STORAGE_QUOTA_ESTIMATE,
   STORAGE_BIG_MODULES, byteSize, fmtBytes, ARCHIVE_MODULES, archiveSelectedYears, archiveExportedYears,
   archiveGetYear, archiveAvailableYears, openArchiveModal, toggleArchiveYear, archiveCollectByYears,
   updateArchivePreview, archiveExportStep, archiveDeleteStep — estimasi kuota & arsip/hapus data lama. */
/* moved to modules-render.js: renderSettings */
/* moved to chat-action.js (2026-07-12, split file besar bagian ke-1): chatInited, _pendingChatActions,
   chatActionSummary, _repairLooseJson, extractChatAction, chatActionInnerHTML — parsing/format blok
   [[ACTION]] dari balasan AI Chat, tidak terkait domain kendaraan/sparepart/storage di file ini. */
