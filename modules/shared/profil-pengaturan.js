// profil-pengaturan.js — Profil pengguna di Pengaturan: auto-save profil, status
// Dipindah ke modules/shared/profil-pengaturan.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// PTKP (kawin/tanggungan/pekerjaan) utk estimasi PPh21, preview usia, hint API key AI
// PENTING: file ini HARUS dimuat sesuai urutan build.js (GROUP_A/GROUP_B) karena beberapa modul saling referensi. Urutan grup ini: data-default.js, features-helpers-global-security.js, diagnostik-versi.js, format-tema.js, error-handler.js, helper-teks.js, keamanan-pin.js, modal-navigasi.js, reset-gaji-mingguan.js, debug-console.js, pengaturan-search.js, onboarding.js, kalkulator-input.js, scan-ocr.js, akun.js, gaji-calc.js, transaksi.js, profil-pengaturan.js, kategori.js, tagihan-kalender.js, backup-restore.js, payroll-absensi.js, tukang-absensi.js

// onTipeGajiChange — Sesi "Mingguan Tetap"/"Bulanan Tetap": tampilkan field
// yang relevan sesuai D.profile.tipeGaji dipilih di dropdown #sTipeGaji.
// #sGajiHarianWrap (Gaji Pokok Harian) SENGAJA selalu terlihat apa pun
// tipeGaji-nya -- masih dipakai sbg default upah/jam di Kalkulator Gaji &
// input Absensi harian, tidak berubah dari perilaku lama.
function onTipeGajiChange(){
const tipe=document.getElementById('sTipeGaji').value;
const mgWrap=document.getElementById('sGajiMingguanWrap');
const mbWrap=document.getElementById('sGajiBulananWrap');
if(mgWrap) mgWrap.classList.toggle('u-dnone',tipe!=='mingguanTetap');
if(mbWrap) mbWrap.classList.toggle('u-dnone',tipe!=='bulananTetap');
}
// Field nominal rupiah Pengaturan tampil dgn pemisah ribuan (65.000) saat tidak fokus; nilai tersimpan tetap angka murni.
// Titik 3-digit = ribuan (kontrak sama dgn parseIdNumber). Bukan angka -> NaN.
function _angkaNominal(v){
const s=String(v==null?'':v).trim();
if(!/^\d+(?:\.\d{3})*$/.test(s)&&!/^\d+$/.test(s))return NaN;
return parseInt(s.replace(/\./g,''),10);
}
// S19-D #85: bedakan "kosong/tidak valid" (pertahankan nilai lama; default hanya bila belum pernah diatur) dari angka sah.
// bolehNol=true hanya utk Kiriman Mingguan (0 = tidak kirim uang, sah); kolom lain 0 tidak bermakna (sama dgn pembaca di payroll-absensi.js).
function _profilAngka(el,lama,bolehNol,desimal,bawaan){
const raw=el?String(el.value==null?'':el.value).trim():'';
const n=desimal?parseFloat(raw):_angkaNominal(raw);
if(raw!==''&&Number.isFinite(n)&&(bolehNol?n>=0:n>0))return n;
if(typeof lama==='number'&&Number.isFinite(lama)&&(bolehNol?lama>=0:lama>0))return lama;
return bawaan;
}
function autoSaveProfile(){
D.profile.nama=document.getElementById('sNama').value||'W';
D.profile.gajiPokok=_profilAngka(document.getElementById('sGaji'),D.profile.gajiPokok,false,false,65000);
D.profile.kiriman=_profilAngka(document.getElementById('sKirim'),D.profile.kiriman,true,false,500000);
const sTipeGajiEl=document.getElementById('sTipeGaji'); if(sTipeGajiEl) D.profile.tipeGaji=sTipeGajiEl.value;
const sGajiPokokMingguanEl=document.getElementById('sGajiPokokMingguan'); if(sGajiPokokMingguanEl) D.profile.gajiPokokMingguan=_angkaNominal(sGajiPokokMingguanEl.value)||0;
const sGajiBulananTetapEl=document.getElementById('sGajiBulananTetap'); if(sGajiBulananTetapEl) D.profile.gajiBulananTetap=_angkaNominal(sGajiBulananTetapEl.value)||0;
const sGajiBulananTanggalEl=document.getElementById('sGajiBulananTanggal'); if(sGajiBulananTanggalEl) D.profile.gajiBulananTanggal=Math.max(1,Math.min(31,parseInt(sGajiBulananTanggalEl.value)||1));
const sLemburMxEl2=document.getElementById('sLemburMx'); if(sLemburMxEl2) D.profile.lemburMultiplier=_profilAngka(sLemburMxEl2,D.profile.lemburMultiplier,false,true,1.5);
const sTarifMingguEl2=document.getElementById('sTarifMinggu'); if(sTarifMingguEl2) D.profile.tarifMinggu=_profilAngka(sTarifMingguEl2,D.profile.tarifMinggu,false,false,139000);
const sTglLahirEl=document.getElementById('sTanggalLahir'); if(sTglLahirEl) D.profile.tanggalLahir=sTglLahirEl.value||null;
const sInsightMingguanEl=document.getElementById('sInsightMingguanAktif'); if(sInsightMingguanEl){ D.profile.insightMingguanAktif=sInsightMingguanEl.checked; if(typeof InsightTargetMingguan!=='undefined')InsightTargetMingguan.render(); }
const apiKeyEl=document.getElementById('sApiKey');
if(apiKeyEl){ D.profile.apiKey=apiKeyEl.value.trim(); persistApiKeyEncrypted(); }
const providerEl=document.getElementById('sApiProvider');
if(providerEl) D.profile.apiProvider=providerEl.value;
const aiThEl=document.getElementById('sAIFinanceThreshold');
if(aiThEl&&typeof setAIFinanceOverspendThreshold==='function') setAIFinanceOverspendThreshold(aiThEl.value);
const aiDelThEl=document.getElementById('sAIDeliveryThreshold');
if(aiDelThEl&&typeof setAIDeliveryThinMarginThreshold==='function') setAIDeliveryThinMarginThreshold(aiDelThEl.value);
const aiFinLowBalEl=document.getElementById('sAIFinanceLowBalance');
if(aiFinLowBalEl&&typeof setAIFinanceLowBalanceMultiplier==='function') setAIFinanceLowBalanceMultiplier(aiFinLowBalEl.value);
const aiVehFuelDropEl=document.getElementById('sAIVehicleFuelDrop');
if(aiVehFuelDropEl&&typeof setAIVehicleFuelDropThreshold==='function') setAIVehicleFuelDropThreshold(aiVehFuelDropEl.value);
const fuelSegDevEl=document.getElementById('sFuelSegDeviation');
if(fuelSegDevEl&&typeof setFuelSegDeviationPct==='function') setFuelSegDeviationPct(fuelSegDevEl.value);
const fuelLcTolEl=document.getElementById('sFuelLiterCostTol');
if(fuelLcTolEl&&typeof setFuelLiterCostTolerancePct==='function') setFuelLiterCostTolerancePct(fuelLcTolEl.value);
const aiDelLowStockEl=document.getElementById('sAIDeliveryLowStock');
if(aiDelLowStockEl&&typeof setAIDeliveryLowStockThreshold==='function') setAIDeliveryLowStockThreshold(aiDelLowStockEl.value);
const aiAssetZakatMinEl=document.getElementById('sAIAssetZakatMin');
if(aiAssetZakatMinEl&&typeof setAIAssetZakatMinThreshold==='function') setAIAssetZakatMinThreshold(aiAssetZakatMinEl.value);
const ocrMinConfEl=document.getElementById('sOcrMinConfidence');
if(ocrMinConfEl&&typeof setOcrMinConfidence==='function') setOcrMinConfidence(ocrMinConfEl.value);
document.getElementById('hNama').textContent=D.profile.nama;
updateProfilPTKPPreview();
updateUsiaPreview();
save();
}
// renderSalaryAllocationSuggestion — UI wrapper utk SalaryAllocation.suggest()
// (modules-calc.js). Cuma nampilin saran angka ke hint box, TIDAK nulis ke
// D.targets / manapun — user isi manual sendiri kalau setuju (persis pola
// hint 6× di onTargetDanaDaruratToggle, tx-target.js).
function renderSalaryAllocationSuggestion(){
const hint=document.getElementById('salaryAllocHint');
if(!hint)return;
const s=(typeof SalaryAllocation!=='undefined')?SalaryAllocation.suggest():null;
if(!s||!s.bulanan){
hint.innerHTML='⚠️ Belum ada transaksi bertipe "Pemasukan" (+ Masuk) yang tercatat, jadi rata-rata bulanan belum bisa dihitung. Kalau gaji/pendapatanmu selama ini dicatat sbg "Transfer" atau langsung diedit saldo akun, coba catat ulang minimal 1 transaksi lewat tombol "+ Masuk" di Keuangan supaya kehitung di sini.';
hint.classList.remove('u-dnone');
return;
}
hint.innerHTML=`📊 Rata-rata Pemasukan: <b>${fmtFull(s.bulanan)}</b>/bulan (dari histori transaksi asli kamu)<br><br>`
+`💡 Saran umum alokasi (bukan aturan baku, sesuaikan kondisi kamu — tidak otomatis tersimpan):<br>`
+`🚨 Target Dana Darurat: <b>${fmtFull(s.danaDaruratTarget)}</b> (6× bulanan)<br>`
+`🏖️ Target Pensiun/FI: <b>${fmtFull(s.pensiunFiTarget)}</b> (${s.fiMultiplier.toFixed(1)}× bulanan, ikut asumsi SWR di Kebebasan Finansial)<br>`
+`🍽️ Biaya Hidup (kebutuhan sehari-hari, bukan "uang jajan"): <b>${fmtFull(s.biayaHarian)}</b>/bulan (50% dari total pemasukan)<br>`
+`📈 Investasi: <b>${fmtFull(s.investasi)}</b>/bulan (30%)<br>`
+`🎁 Self-Reward: <b>${fmtFull(s.selfReward)}</b>/bulan (20%)`;
hint.classList.remove('u-dnone');
}
function profilePTKPStatus(){
const kawin=!!(D.profile&&D.profile.statusKawin);
let tanggungan=(D.profile&&D.profile.tanggungan)||0;
tanggungan=Math.max(0,Math.min(3,parseInt(tanggungan)||0));
return (kawin?'K':'TK')+tanggungan;
}
function profileJiwaKeluarga(){
const kawin=!!(D.profile&&D.profile.statusKawin);
let tanggungan=(D.profile&&D.profile.tanggungan)||0;
tanggungan=Math.max(0,parseInt(tanggungan)||0);
return 1+(kawin?1:0)+tanggungan;
}
function updateProfilPTKPPreview(){
const el=document.getElementById('sPTKPPreview');
if(!el)return;
const status=profilePTKPStatus();
el.textContent=status.replace('TK','TK/').replace(/^K(\d)/,'K/$1');
}
function updateUsiaPreview(){
const wrap=document.getElementById('sUsiaPreview'),val=document.getElementById('sUsiaVal');
if(!wrap||!val)return;
const tgl=D.profile&&D.profile.tanggalLahir;
if(!tgl){wrap.style.display='none';return;}
wrap.classList.remove('u-dnone');wrap.style.display='block';
val.textContent=fiCalcAge(tgl)+' tahun';
}
function selectStatusKawin(val,el){
D.profile.statusKawin=!!val;
document.querySelectorAll('#sStatusKawinPicker .chip-btn').forEach(b=>b.classList.remove('active'));
el.classList.add('active');
updateProfilPTKPPreview();
save();
}
function selectTanggungan(val,el){
if(el&&el.classList.contains('active')&&Number(D.profile.tanggungan)===(parseInt(val)||0))return; // sudah terpilih: tidak perlu simpan ulang
D.profile.tanggungan=Math.max(0,Math.min(3,parseInt(val)||0));
document.querySelectorAll('#sTanggunganPicker .chip-btn').forEach(b=>b.classList.remove('active'));
el.classList.add('active');
updateProfilPTKPPreview();
save();
}
function selectStatusPekerjaan(val,el){
if(el&&el.classList.contains('active')&&D.profile.statusPekerjaan===val)return; // sudah terpilih
D.profile.statusPekerjaan=val;
document.querySelectorAll('#sPekerjaanPicker .chip-btn').forEach(b=>b.classList.remove('active'));
el.classList.add('active');
save();
renderPajakRekomendasi(true);
}
/* moved to modules-render.js: renderPajakRekomendasi */
function toggleApiKeyHint(){
const provider=document.getElementById('sApiProvider').value;
const hint=document.getElementById('apiKeyHint');
const keyEl=document.getElementById('sApiKey');
if(!hint||!keyEl)return;
if(provider==='gemini'){
keyEl.placeholder='AIza...';
hint.innerHTML='Buat API key gratis di <a class="u-cacc hint-ext-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">aistudio.google.com/apikey</a>. Key disimpan di HP ini (terenkripsi kalau PIN aktif; tanpa PIN disimpan tanpa enkripsi), tidak dikirim ke mana pun selain ke Google, & tidak ikut ke file backup.';
} else {
keyEl.placeholder='sk-ant-...';
hint.innerHTML='Buat API key di <a class="u-cacc hint-ext-link" href="https://console.anthropic.com" target="_blank" rel="noopener noreferrer">console.anthropic.com</a>. Key disimpan di HP ini (terenkripsi kalau PIN aktif; tanpa PIN disimpan tanpa enkripsi), tidak dikirim ke mana pun selain ke Anthropic, & tidak ikut ke file backup.';
}
}

// Petunjuk ribuan untuk input nominal Pengaturan. Field bertipe number tidak bisa menampilkan "65.000",
// jadi label kecil "= Rp 65.000" ditaruh di bawah field. Nilai input TIDAK diubah (parseInt(el.value) tetap aman).
const _MONEY_HINT_IDS=['sGaji','sGajiPokokMingguan','sGajiBulananTetap','sKirim','sTarifMinggu'];
function _hintRibuan(v){
const n=_angkaNominal(v);
return Number.isFinite(n)&&n>0?'= Rp '+n.toLocaleString('id-ID'):'';
}
// Tampilan field: ribuan saat tidak fokus, angka murni saat fokus (supaya mengetik tidak loncat kursor).
function _formatFieldNominal(el){
if(!el||el===document.activeElement)return;
const n=_angkaNominal(el.value);
if(Number.isFinite(n))el.value=n>0?n.toLocaleString('id-ID'):String(n);
}
function updateMoneyHints(){
if(typeof document==='undefined')return;
_MONEY_HINT_IDS.forEach(function(id){
const el=document.getElementById(id); if(!el)return;
let h=document.getElementById(id+'Hint');
if(!h){h=document.createElement('div');h.id=id+'Hint';h.className='form-hint money-hint';h.setAttribute('aria-live','polite');h.style.cssText='font-size:12px;color:var(--text2);margin-top:4px';el.insertAdjacentElement('afterend',h);}
h.textContent=el===document.activeElement?_hintRibuan(el.value):'';
_formatFieldNominal(el);
});
}
if(typeof document!=='undefined'&&document.addEventListener){
document.addEventListener('input',function(e){const t=e.target; if(t&&t.id&&_MONEY_HINT_IDS.indexOf(t.id)>=0)updateMoneyHints();});
document.addEventListener('focusin',function(e){const t=e.target; if(t&&t.id&&_MONEY_HINT_IDS.indexOf(t.id)>=0){const n=_angkaNominal(t.value); if(Number.isFinite(n))t.value=String(n); updateMoneyHints();}});
document.addEventListener('focusout',function(e){const t=e.target; if(t&&t.id&&_MONEY_HINT_IDS.indexOf(t.id)>=0)setTimeout(updateMoneyHints,0);});
}
