// payroll-absensi.js — Payroll: Absensi Harian & Kalkulator Gaji Mingguan (const Payroll={...})
// Dipindah ke modules/business/payroll-absensi.js (Sesi 15 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// (v93): dipindah dari backup-restore.js — domain ini sudah rapi
// sbg 1 objek modul (mirip LinkTx/Renov/Aset), jadi dipisah jadi file domain sendiri, bukan digabung
// ke file lain. Lihat PEMISAHAN-FILE-ROADMAP.md.
// PENTING: file ini HARUS dimuat sesuai urutan build.js (GROUP_A/GROUP_B) karena beberapa modul saling referensi. Urutan grup ini: data-default.js, features-helpers-global-security.js, diagnostik-versi.js, format-tema.js, error-handler.js, helper-teks.js, keamanan-pin.js, modal-navigasi.js, reset-gaji-mingguan.js, debug-console.js, pengaturan-search.js, onboarding.js, kalkulator-input.js, scan-ocr.js, filter-laporan.js, akun.js, gaji-calc.js, transaksi.js, profil-pengaturan.js, kategori.js, tagihan-kalender.js, backup-restore.js, payroll-absensi.js, tukang-absensi.js

const Payroll={
weekStart:getWeekRange(new Date()).start,
editId:null,
selectedGridDate:null,
timeToMinutes(t){if(!t)return 0;const[h,m]=t.split(':').map(Number);return h*60+m;},
// v1685: cek user (Riwayat Absensi) -- dulu cuma "(lembur N jam)" ditampilkan kalau totalJam>7,
// tapi kalau totalJam<7 (mis. hari Selasa/Rabu di screenshot) tidak ada info APAPUN soal
// kekurangan jam, padahal sejak fix pokok-prorata (v1684) nominalnya sekarang beda-beda sesuai
// jam kerja -- user jadi bingung kenapa nominal beda tanpa keterangan. jenis 'minggu' (tarifMinggu
// flat) & 'borongan' (upah manual) tidak relevan dgn "kurang jam", selalu return 0.
jamKurang(w){
if(!w||w.jenis==='minggu'||w.jenis==='borongan')return 0;
const totalJam=w.totalJam||0;
return totalJam>0&&totalJam<7?Math.round((7-totalJam)*100)/100:0;
},
// ===== S-ABS1: Minggu otomatis + template jam dari rutinitas + simpan cepat + anti-timpa =====
// Semua DERIVED dari D.workDays (tanpa field/migrasi baru, SSOT tetap D.workDays).
_jamManual:false,
_autoMinggu:false,
isoDow(iso){const d=new Date(String(iso||'')+'T00:00:00');return isNaN(d.getTime())?-1:d.getDay();},
autoJenisForDate(iso){return Payroll.isoDow(iso)===0?'minggu':'biasa';},
// Kalkulasi murni (dipakai addWorkDay & pratinjau Simpan Cepat -> satu rumus, tidak bisa beda).
hitungHari(jenis,masuk,pulang,istMulaiStr,istSelesaiStr,gajiHari){
let totalMinKotor=Payroll.timeToMinutes(pulang)-Payroll.timeToMinutes(masuk);
if(totalMinKotor<0)totalMinKotor+=24*60;
const istMulai=Payroll.timeToMinutes(istMulaiStr);
let istSelesai=Payroll.timeToMinutes(istSelesaiStr);
if(istSelesai<istMulai)istSelesai+=24*60;
const masukMin=Payroll.timeToMinutes(masuk);
let pulangMin=Payroll.timeToMinutes(pulang);
if(pulangMin<masukMin) pulangMin+=24*60;
const overlapStart=Math.max(masukMin,istMulai);
const overlapEnd=Math.min(pulangMin,istSelesai);
const istirahatMin=Math.max(0,overlapEnd-overlapStart);
const totalJam=(totalMinKotor-istirahatMin)/60;
const lemburMx=D.profile.lemburMultiplier||1.5;
const tarifMinggu=D.profile.tarifMinggu||139000;
const jamLembur=jenis==='minggu'?0:Math.max(0,totalJam-7);
// FIX (audit gaji Selasa/Rabu — jam kerja <7 jam sebelumnya tetap dibayar
// gajiHari PENUH, sama seperti kerja 7 jam genap. Sekarang pokok diprorata
// turun kalau totalJam<7, sejalan dgn lembur yg sudah diprorata naik kalau
// totalJam>7. jenis 'minggu' tetap pakai tarifMinggu flat, tidak diprorata.
const pokok=jenis==='minggu'?tarifMinggu:Math.round(gajiHari/7*Math.min(totalJam,7));
const lembur=jenis==='minggu'?0:jamLembur*(gajiHari/7*lemburMx);
return {istirahatMin,totalJam,jamLembur,pokok,lembur};
},
// Template jam: modus (jam yg paling sering) dari entri 'biasa' terbaru. Kalau hari yg sama (mis.
// Sabtu) punya >=2 sampel terakhir -> pakai pola hari itu; selain itu pola umum 5 entri terakhir.
// Entri Minggu/borongan TIDAK ikut (jamnya bukan rutinitas kerja). Seri -> yg paling baru menang.
jamTemplate(iso){
const DEF={masuk:'07:00',pulang:'15:00',istMulai:'12:00',istSelesai:'13:00',source:'default',n:0};
const rows=(D.workDays||[]).filter(w=>w&&(w.jenis==='biasa'||!w.jenis)&&w.masuk&&w.pulang&&w.date!==iso)
.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
if(!rows.length)return DEF;
const dow=iso?Payroll.isoDow(iso):-1;
const sameDow=dow>=0?rows.filter(w=>Payroll.isoDow(w.date)===dow).slice(0,3):[];
const useDow=sameDow.length>=2;
const pool=useDow?sameDow:rows.slice(0,5);
const cnt={};
pool.forEach((w,i)=>{
const k=[w.masuk,w.pulang,w.istMulai||DEF.istMulai,w.istSelesai||DEF.istSelesai].join('|');
if(!cnt[k])cnt[k]={n:0,first:i,w};
cnt[k].n++;
});
const best=Object.values(cnt).sort((a,b)=>b.n-a.n||a.first-b.first)[0].w;
return {masuk:best.masuk,pulang:best.pulang,istMulai:best.istMulai||DEF.istMulai,istSelesai:best.istSelesai||DEF.istSelesai,source:useDow?'hari':'umum',n:pool.length};
},
// Isi jenis (Minggu otomatis) + jam (template) utk tanggal baru. Semua field tetap bisa diedit.
applyDateDefaults(iso){
const jenis=Payroll.autoJenisForDate(iso);
const t=Payroll.jamTemplate(iso);
const set=(id,v)=>{const e=document.getElementById(id);if(e)e.value=v;};
set('whJenisHari',jenis);
set('whMasuk',t.masuk);set('whPulang',t.pulang);set('whIstMulai',t.istMulai);set('whIstSelesai',t.istSelesai);
Payroll._jamManual=false;
Payroll._autoMinggu=(jenis==='minggu');
Payroll._tplSource=t.source;
Payroll.onJenisHariChange();
return {jenis,template:t};
},
toggleJamManual(){Payroll._jamManual=!Payroll._jamManual;Payroll.onJenisHariChange();},
_ensureHost(id,afterEl){
let host=document.getElementById(id);
if(host&&host.parentNode)return host;
if(!afterEl||!afterEl.parentNode||typeof document.createElement!=='function')return host||null;
host=document.createElement('div');host.id=id;
afterEl.parentNode.insertBefore(host,afterEl.nextSibling);
return host;
},
// Hint Minggu/template + tombol Simpan Cepat (dibuat dinamis, tanpa ubah HTML modal 5 grup).
renderAutoHint(){
const g=id=>document.getElementById(id);
const jenisEl=g('whJenisHari'),dateEl=g('whDate');
if(!jenisEl)return;
const jenis=jenisEl.value;
const masuk=(g('whMasuk')||{}).value||'',pulang=(g('whPulang')||{}).value||'';
const hint=Payroll._ensureHost('whAutoHint',jenisEl.parentNode);
if(hint){
hint.style.cssText='margin:-6px 0 10px;font-size:11px;color:var(--text2);line-height:1.5';
if(jenis==='minggu'){
const hidden=Payroll._autoMinggu===true&&!Payroll._jamManual;
const tarifTxt='🔴 Tarif Minggu <b>'+fmtFull(D.profile.tarifMinggu||139000)+'</b> (flat, tanpa lembur) — ganti jenis di atas kalau borongan/biasa.';
hint.innerHTML=Payroll._autoMinggu===true
?tarifTxt+' Jam '+escapeHtml(masuk)+'–'+escapeHtml(pulang)+' dicatat otomatis · <span class="u-pointer" style="color:var(--accent);font-weight:600" data-action="Payroll.toggleJamManual">'+(hidden?'✏️ ubah jam':'🙈 sembunyikan jam')+'</span>'
:tarifTxt;
} else if(jenis==='biasa'&&Payroll._tplSource&&Payroll._tplSource!=='default'){
hint.innerHTML='⏰ Jam diisi otomatis dari kebiasaanmu ('+(Payroll._tplSource==='hari'?'pola hari yang sama':'5 absensi terakhir')+') — bisa diubah.';
} else hint.innerHTML='';
}
const rowEl=dateEl&&dateEl.parentNode&&dateEl.parentNode.parentNode;
const quick=Payroll._ensureHost('whQuickBox',rowEl);
if(quick){
const iso=dateEl.value;
const exist=iso&&(D.workDays||[]).find(w=>w.date===iso);
if(Payroll.editId!==null||jenis==='borongan'||!iso){quick.innerHTML='';return;}
const gajiHari=parseInt((g('whGaji')||{}).value)||D.profile.gajiPokok||65000;
let label;
if(exist){label='✏️ Sudah ada ('+fmtFull(exist.total)+') — ketuk untuk edit';}
else{
const t=Payroll.jamTemplate(iso);
const jn=Payroll.autoJenisForDate(iso);
const h=Payroll.hitungHari(jn,t.masuk,t.pulang,t.istMulai,t.istSelesai,gajiHari);
label='⚡ Simpan cepat · '+(jn==='minggu'?'Minggu':t.masuk+'–'+t.pulang)+' · '+fmtFull(Math.round(h.pokok+h.lembur));
}
quick.innerHTML='<button type="button" class="btn btn-income btn-full btn-sm" style="margin:10px 0" data-action="Payroll.quickSave">'+label+'</button>';
}
},
// Simpan 1 ketukan: jenis (Minggu otomatis) + jam template untuk tanggal terpilih.
quickSave(){
const dateEl=document.getElementById('whDate');
const iso=dateEl&&dateEl.value;
if(!iso){toast('⚠️ Pilih tanggal dulu');return;}
const exist=(D.workDays||[]).find(w=>w.date===iso);
if(exist&&Payroll.editId===null){Payroll.editWorkDay(exist.id);toast('📅 Sudah ada absensi tanggal ini — dibuka mode edit');return;}
if(Payroll.editId===null){Payroll.showFormFields();Payroll.applyDateDefaults(iso);}
Payroll.addWorkDay();
},
// Tanggal diganti manual di form: Minggu otomatis + template baru; tanggal terisi -> mode edit.
onDateChange(){
const dateEl=document.getElementById('whDate');
const iso=dateEl&&dateEl.value;
if(!iso)return;
if(Payroll.editId!==null){
const clash=(D.workDays||[]).find(w=>w.date===iso&&w.id!==Payroll.editId);
if(clash)toast('⚠️ Tanggal itu sudah punya absensi lain — tidak bisa dipindah ke sana');
return;
}
const exist=(D.workDays||[]).find(w=>w.date===iso);
if(exist){Payroll.editWorkDay(exist.id);toast('📅 Tanggal ini sudah ada absensi — dibuka mode edit');return;}
Payroll.selectedGridDate=iso;
const ws=getWeekRange(new Date(iso+'T00:00:00')).start;
if(ws.getTime()!==Payroll.weekStart.getTime()){Payroll.weekStart=ws;Payroll.renderWorkDays();}
Payroll.applyDateDefaults(iso);
Payroll.renderWeekGrid();
},
_enterOverwriteMode(entry){
Payroll.editId=entry.id;
const hintEl=document.getElementById('whEditHint');
if(hintEl)hintEl.style.display='block';
const lbl=document.getElementById('whEditDateLabel');
if(lbl)lbl.textContent=new Date(entry.date).toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});
const btn=document.getElementById('whSaveBtn');
if(btn)btn.textContent='💾 Timpa Absensi';
toast('⚠️ Tanggal ini sudah ada absensi ('+fmtFull(entry.total)+'). Ketuk "Timpa Absensi" sekali lagi untuk menggantinya.');
},
// v1685: audit + koreksi data D.workDays LAMA yang tersimpan SEBELUM fix pokok-prorata (v1684).
// Ciri entri lama yang masih flat: jenis biasa, totalJam<7, gajiHariInput tercatat, TAPI
// pokok tersimpan == gajiHariInput penuh (bukan hasil prorata gajiHariInput/7*totalJam).
// Entri yang sudah dibuat/diedit setelah fix otomatis punya pokok hasil prorata (kalau memang
// totalJam<7), jadi tidak akan lolos filter ini -- migrasi ini aman dijalankan berulang kali.
auditPokokProrataLama(){
return (D.workDays||[]).filter(w=>{
if(!w||w.jenis==='minggu'||w.jenis==='borongan')return false;
if(w.gajiHariInput==null||!w.gajiHariInput)return false;
const totalJam=w.totalJam||0;
if(!(totalJam>0&&totalJam<7))return false;
const expected=Math.round(w.gajiHariInput/7*totalJam);
return w.pokok===w.gajiHariInput&&w.pokok!==expected;
});
},
fixPokokProrataLama(){
const affected=Payroll.auditPokokProrataLama();
affected.forEach(w=>{
const pokokBaru=Math.round(w.gajiHariInput/7*w.totalJam);
const selisih=pokokBaru-w.pokok;
w.pokok=pokokBaru;
w.total=Math.max(0,Math.round(w.total+selisih));
});
if(affected.length){save();Payroll.renderWorkDays();Payroll.renderDashMini();}
return affected.length;
},
async runPokokProrataLamaMigration(){
const affected=Payroll.auditPokokProrataLama();
if(!affected.length){toast('✅ Tidak ada data absensi lama yang perlu dikoreksi');return;}
const totalSelisih=affected.reduce((s,w)=>s+(Math.round(w.gajiHariInput/7*w.totalJam)-w.pokok),0);
const ok=await askConfirm(`Ditemukan ${affected.length} entri absensi lama (sebelum fix prorata pokok v1684) yang masih pakai gaji pokok flat, bukan diprorata sesuai jam kerja.\n\nKoreksi sekarang? Total penyesuaian: ${totalSelisih>=0?'+':'−'}${fmtFull(Math.abs(totalSelisih))}.`);
if(!ok)return;
const n=Payroll.fixPokokProrataLama();
toast(`✅ ${n} entri absensi lama dikoreksi`);
},
renderPokokProrataLamaBox(){
const box=document.getElementById('whPokokProrataLamaBox');
if(!box)return;
const affected=Payroll.auditPokokProrataLama();
if(!affected.length){box.innerHTML='';return;}
box.innerHTML=`<div style="background:var(--accent4-soft);border:1px solid var(--accent4);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:12px;line-height:1.5">⚠️ Ditemukan <b>${affected.length} entri absensi lama</b> yang masih pakai gaji pokok flat (sebelum fix prorata jam kerja) — nominalnya belum sesuai jam kerja asli. <button type="button" class="btn btn-primary btn-full btn-sm u-mt8" data-action="Payroll.runPokokProrataLamaMigration">🔧 Koreksi Data Lama Sekarang</button></div>`;
},
setWhTab(tab){
const isAbsensi=tab==='absensi';
const aBtn=document.getElementById('whTabAbsensiBtn'), kBtn=document.getElementById('whTabKalkulatorBtn');
const aWrap=document.getElementById('whTabAbsensiWrap'), kWrap=document.getElementById('whTabKalkulatorWrap');
if(aBtn){aBtn.style.background=isAbsensi?'var(--accent)':'transparent';aBtn.style.color=isAbsensi?'#fff':'var(--text2)';}
if(kBtn){kBtn.style.background=!isAbsensi?'var(--accent)':'transparent';kBtn.style.color=!isAbsensi?'#fff':'var(--text2)';}
if(aWrap)aWrap.classList.toggle('u-dnone',!isAbsensi);
if(kWrap)kWrap.classList.toggle('u-dnone',isAbsensi);
},
showFormFields(){
const wrapEl=document.getElementById('whFormFieldsWrap');
if(wrapEl)wrapEl.classList.remove('u-dnone');
},
hideFormFields(){
const wrapEl=document.getElementById('whFormFieldsWrap');
if(wrapEl)wrapEl.classList.add('u-dnone');
},
openAbsensiModal(){
Payroll.editId=null;
Payroll.setWhTab('absensi');
Payroll.hideFormFields();
const hintEl=document.getElementById('whEditHint');
if(hintEl)hintEl.style.display='none';
const saveBtnEl=document.getElementById('whSaveBtn');
if(saveBtnEl)saveBtnEl.textContent='+ Tambah ke Absensi Minggu Ini';
document.getElementById('whDate').value=typeof todayStr==='function'?todayStr():'';
document.getElementById('whGaji').value=D.profile.gajiPokok||'';
const whBorTotalEl=document.getElementById('whBorTotal'); if(whBorTotalEl)whBorTotalEl.value='';
const whBorNoteEl=document.getElementById('whBorNote'); if(whBorNoteEl)whBorNoteEl.value='';
const whPotonganEl=document.getElementById('whPotongan'); if(whPotonganEl)whPotonganEl.value='';
const whTambahanEl=document.getElementById('whTambahan'); if(whTambahanEl)whTambahanEl.value='';
{
const whDateEl=document.getElementById('whDate');
if(whDateEl&&typeof whDateEl.addEventListener==='function'&&!whDateEl._whDateBound){
whDateEl._whDateBound=true;
whDateEl.addEventListener('change',()=>Payroll.onDateChange());
}
Payroll.applyDateDefaults(whDateEl?whDateEl.value:'');
}
const targetEl=document.getElementById('pyTargetBulanan');
if(targetEl)targetEl.value=D.profile.targetGajiBulanan||'';
const rekoBoxEl=document.getElementById('pyRateRekoBox');
if(rekoBoxEl){rekoBoxEl.style.display='none';rekoBoxEl.innerHTML='';}
if(D.profile.targetGajiBulanan)Payroll.renderRateRecommendation();
Payroll.weekStart=getWeekRange(new Date()).start;
const mingguOptEl=document.getElementById('whJenisMingguOpt');
if(mingguOptEl)mingguOptEl.textContent='Hari Minggu ('+fmt(D.profile.tarifMinggu||139000)+')';
Payroll.renderWorkDays();
openModal('absensiModal');
},
onJenisHariChange(){
const jenis=document.getElementById('whJenisHari').value;
const isBorongan=jenis==='borongan';
const jamWrap=document.getElementById('whJamFieldsWrap');
const borWrap=document.getElementById('whBorFieldsWrap');
const gajiWrap=document.getElementById('whGajiWrap');
// Jam disembunyikan HANYA utk Minggu yang terisi otomatis (applyDateDefaults). Minggu dipilih manual
// dari dropdown / edit entri Minggu lama -> field jam tetap tampil persis seperti alur sebelumnya.
if(jenis!=='minggu')Payroll._autoMinggu=false;
const hideJam=isBorongan||(jenis==='minggu'&&Payroll._autoMinggu===true&&!Payroll._jamManual);
if(jamWrap)jamWrap.classList.toggle('u-dnone',hideJam);
if(borWrap)borWrap.classList.toggle('u-dnone',!isBorongan);
if(gajiWrap)gajiWrap.classList.toggle('u-dnone',isBorongan);
Payroll.renderAutoHint();
},
changeAbsensiWeek(dir){
const d=new Date(Payroll.weekStart);
d.setDate(d.getDate()+7*dir);
Payroll.weekStart=getWeekRange(d).start;
const now=new Date();
const {start:curStart}=getWeekRange(now);
const isCurrentWeek=(Payroll.weekStart.getTime()===curStart.getTime());
const whDateEl=document.getElementById('whDate');
if(whDateEl)whDateEl.value=isCurrentWeek?dateToISO(now):dateToISO(Payroll.weekStart);
Payroll.renderWorkDays();
},
addWorkDay(){
const date=document.getElementById('whDate').value;
const jenis=document.getElementById('whJenisHari').value;
if(!date){toast('⚠️ Lengkapi tanggal');return;}
// S-ABS1 (anti-timpa): dulu entri di tanggal yang sama ditimpa diam-diam (mode tambah) atau malah
// MENGHAPUS entri lain (mode edit + ganti tanggal ke tanggal yg sudah terisi). Sekarang dicegat.
const clash=D.workDays.find(w=>w.date===date&&w.id!==Payroll.editId);
if(clash){
if(Payroll.editId!==null){toast('⚠️ Tanggal itu sudah punya absensi lain — pilih tanggal lain atau hapus dulu');return;}
Payroll._enterOverwriteMode(clash);return;
}
if(jenis==='borongan'){
const borNoteEl=document.getElementById('whBorNote');
const borNote=borNoteEl?borNoteEl.value.trim():'';
const borTotal=parsePzNum(document.getElementById('whBorTotal').value);
if(!borTotal||borTotal<=0){toast('⚠️ Isi total upah borongan/trip');return;}
const potonganEl=document.getElementById('whPotongan');
const potongan=potonganEl?(parsePzNum(potonganEl.value)||0):0;
const tambahanEl=document.getElementById('whTambahan');
const tambahan=tambahanEl?(parsePzNum(tambahanEl.value)||0):0;
if(potongan<0||tambahan<0){toast('⚠️ Potongan dan tambahan tidak boleh negatif');return;}
const total=Math.max(0,Math.round(borTotal)+tambahan-potongan);
if(Payroll.editId!==null){
D.workDays=D.workDays.filter(w=>w.id!==Payroll.editId&&w.date!==date);
} else {
D.workDays=D.workDays.filter(w=>w.date!==date);
}
D.workDays.push({id:Payroll.editId!==null?Payroll.editId:uid(),date,masuk:'',pulang:'',istMulai:'',istSelesai:'',istirahatMin:0,totalJam:0,jamLembur:0,jenis,pokok:Math.round(borTotal),lembur:0,potongan,tambahan,total,borNote,gajiHariInput:null});
const wasEdit=Payroll.editId!==null;
Payroll.cancelEditWorkDay();
save();Payroll.renderWorkDays();Payroll.renderDashMini();toast(wasEdit?'✅ Absensi diperbarui: '+fmtFull(total):'✅ Absensi borongan tersimpan: '+fmtFull(total));
return;
}
const masuk=document.getElementById('whMasuk').value;
const pulang=document.getElementById('whPulang').value;
const istMulaiStr=document.getElementById('whIstMulai').value||'12:00';
const istSelesaiStr=document.getElementById('whIstSelesai').value||'13:00';
const gajiHari=parseInt(document.getElementById('whGaji').value)||D.profile.gajiPokok||65000;
if(!masuk||!pulang){toast('⚠️ Lengkapi tanggal & jam kerja');return;}
const {istirahatMin,totalJam,jamLembur,pokok,lembur}=Payroll.hitungHari(jenis,masuk,pulang,istMulaiStr,istSelesaiStr,gajiHari);
const potonganEl=document.getElementById('whPotongan');
const potongan=potonganEl?(parsePzNum(potonganEl.value)||0):0;
const tambahanEl=document.getElementById('whTambahan');
const tambahan=tambahanEl?(parsePzNum(tambahanEl.value)||0):0;
if(potongan<0||tambahan<0){toast('⚠️ Potongan dan tambahan tidak boleh negatif');return;}
const total=Math.max(0,pokok+lembur+tambahan-potongan);
if(Payroll.editId!==null){
D.workDays=D.workDays.filter(w=>w.id!==Payroll.editId&&w.date!==date);
} else {
D.workDays=D.workDays.filter(w=>w.date!==date);
}
D.workDays.push({id:Payroll.editId!==null?Payroll.editId:uid(),date,masuk,pulang,istMulai:istMulaiStr,istSelesai:istSelesaiStr,istirahatMin,totalJam:Math.round(totalJam*100)/100,jamLembur:Math.round(jamLembur*100)/100,jenis,pokok,lembur:Math.round(lembur),potongan,tambahan,total:Math.round(total),gajiHariInput:gajiHari,borNote:''});
const wasEdit=Payroll.editId!==null;
Payroll.cancelEditWorkDay();
save();Payroll.renderWorkDays();Payroll.renderDashMini();toast(wasEdit?'✅ Absensi diperbarui: '+fmtFull(total):'✅ Absensi tersimpan: '+fmtFull(total));
},
editWorkDay(id){
const w=D.workDays.find(x=>x.id===id);
if(!w)return;
Payroll.editId=id;
Payroll.selectedGridDate=w.date;
Payroll.renderWeekGrid();
Payroll.setWhTab('absensi');
Payroll.showFormFields();
document.getElementById('whDate').value=w.date;
document.getElementById('whMasuk').value=w.masuk||'07:00';
document.getElementById('whPulang').value=w.pulang||'15:00';
document.getElementById('whIstMulai').value=w.istMulai||'12:00';
document.getElementById('whIstSelesai').value=w.istSelesai||'13:00';
document.getElementById('whJenisHari').value=w.jenis||'biasa';
Payroll._autoMinggu=false;
document.getElementById('whGaji').value=(w.gajiHariInput!=null?w.gajiHariInput:w.pokok)||D.profile.gajiPokok||'';
const whBorTotalEl=document.getElementById('whBorTotal'); if(whBorTotalEl)whBorTotalEl.value=w.jenis==='borongan'?w.pokok:'';
const whBorNoteEl=document.getElementById('whBorNote'); if(whBorNoteEl)whBorNoteEl.value=w.borNote||'';
const whPotonganEl=document.getElementById('whPotongan'); if(whPotonganEl)whPotonganEl.value=w.potongan||'';
const whTambahanEl=document.getElementById('whTambahan'); if(whTambahanEl)whTambahanEl.value=w.tambahan||'';
Payroll.onJenisHariChange();
document.getElementById('whEditHint').style.display='block';
document.getElementById('whEditDateLabel').textContent=new Date(w.date).toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});
document.getElementById('whSaveBtn').textContent='💾 Update Absensi';
document.getElementById('whDate').scrollIntoView({behavior:'smooth',block:'center'});
},
cancelEditWorkDay(dateOverride){
Payroll.editId=null;
document.getElementById('whEditHint').style.display='none';
document.getElementById('whSaveBtn').textContent='+ Tambah ke Absensi Minggu Ini';
document.getElementById('whGaji').value=D.profile.gajiPokok||'';
const whBorTotalEl2=document.getElementById('whBorTotal'); if(whBorTotalEl2)whBorTotalEl2.value='';
const whBorNoteEl2=document.getElementById('whBorNote'); if(whBorNoteEl2)whBorNoteEl2.value='';
const whPotonganEl2=document.getElementById('whPotongan'); if(whPotonganEl2)whPotonganEl2.value='';
const whTambahanEl2=document.getElementById('whTambahan'); if(whTambahanEl2)whTambahanEl2.value='';
if(dateOverride){
document.getElementById('whDate').value=dateOverride;
Payroll.selectedGridDate=dateOverride;
Payroll.applyDateDefaults(dateOverride);
Payroll.renderWeekGrid();
return;
}
const now=new Date();
const {start:curStart}=getWeekRange(now);
const isCurrentWeek=(Payroll.weekStart.getTime()===curStart.getTime());
const newDate=isCurrentWeek?dateToISO(now):dateToISO(Payroll.weekStart);
document.getElementById('whDate').value=newDate;
Payroll.selectedGridDate=newDate;
Payroll.applyDateDefaults(newDate);
Payroll.renderWeekGrid();
},
async delWorkDay(id){
if(!await askConfirm('Hapus catatan absensi ini?'))return;
D.workDays=D.workDays.filter(w=>w.id!==id);
if(Payroll.editId===id)Payroll.cancelEditWorkDay();
save();Payroll.renderWorkDays();Payroll.renderDashMini();toast('🗑 Absensi dihapus');
},
renderWorkDays(){
const start=new Date(Payroll.weekStart);
const end=new Date(start); end.setDate(start.getDate()+6); end.setHours(23,59,59,999);
const now=new Date();
const {start:curStart}=getWeekRange(now);
const isCurrentWeek=(start.getTime()===curStart.getTime());
const labelEl=document.getElementById('absensiWeekLabel');
if(labelEl){
const fmtShort=d=>d.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
labelEl.textContent=fmtShort(start)+' – '+fmtShort(end)+(isCurrentWeek?' (Ini)':'');
}
const thisWeek=D.workDays.filter(w=>{const d=new Date(w.date);return d>=start&&d<=end;}).sort((a,b)=>new Date(b.date)-new Date(a.date));
const total=thisWeek.reduce((s,w)=>s+w.total,0);
const totalPokok=thisWeek.reduce((s,w)=>s+w.pokok,0);
const totalLembur=thisWeek.reduce((s,w)=>s+w.lembur,0);
const totalPotongan=thisWeek.reduce((s,w)=>s+(w.potongan||0),0);
const totalTambahan=thisWeek.reduce((s,w)=>s+(w.tambahan||0),0);
const resEl=document.getElementById('gajiResult');
if(thisWeek.length){
resEl.style.display='block';
document.getElementById('whCount').textContent=thisWeek.length;
document.getElementById('gajiTotal').textContent=fmtFull(total);
document.getElementById('gajiDetail').innerHTML=`<div class="gaji-row"><span>Total gaji pokok</span><span>${fmtFull(totalPokok)}</span></div><div class="gaji-row"><span>Total lembur</span><span>${fmtFull(totalLembur)}</span></div>`+(totalTambahan>0?`<div class="gaji-row"><span>Total tambahan lain-lain</span><span>+${fmtFull(totalTambahan)}</span></div>`:'')+(totalPotongan>0?`<div class="gaji-row"><span>Total potongan lain-lain</span><span>−${fmtFull(totalPotongan)}</span></div>`:'');
const syncBoxEl=document.getElementById('gajiSyncBox');
if(syncBoxEl){
// BUGFIX: dulu tombol ini cuma tampil kalau isCurrentWeek true, jadi kalau
// habis pilih "Belum, Tunda" (confirmWeeklyReset(false)) lalu buka lagi
// modal Absensi di lain waktu, atau lagi browsing minggu selain minggu asli
// sekarang, tombol ini hilang padahal absensi minggu ini masih ada &
// belum dicatat sbg pemasukan. openWeeklyResetManual() sendiri SELALU
// menghitung ulang berdasarkan minggu berjalan asli (new Date()), jadi
// aman ditampilkan terus selama ada absensi minggu ini — tidak tergantung
// minggu mana yang lagi ditampilkan di grid/riwayat.
syncBoxEl.innerHTML=`<button class="btn btn-income btn-full btn-sm" data-action="openWeeklyResetManual">💰 Sudah Gajian? Catat & Reset Minggu Ini</button>`;
}
} else resEl.style.display='none';
Payroll.renderPendingOldWeeksBox();
Payroll.renderPokokProrataLamaBox();
const listEl=document.getElementById('whList');
if(!listEl)return;
listEl.innerHTML=thisWeek.length?thisWeek.map(w=>`
      <div class="wh-day-item u-pointer" data-action="editWorkDay" data-args="${escapeHtml(JSON.stringify([w.id]))}">
        <div class="wh-day-info">
          <div class="wh-day-date">${new Date(w.date).toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'})} ${w.jenis==='minggu'?'🔴':''}${w.jenis==='borongan'?'📦':''} <span class="u-fs10 u-t2 u-fw400">✏️</span></div>
          <div class="wh-day-time">${w.jenis==='borongan'?'Borongan/Per-Trip'+(w.borNote?' · '+escapeHtml(w.borNote):''):w.masuk+'–'+w.pulang+' ('+w.totalJam+' jam'+(w.jamLembur>0?', lembur '+w.jamLembur+' jam':'')+(Payroll.jamKurang(w)>0?', kurang '+Payroll.jamKurang(w)+' jam':'')+')'}${w.tambahan>0?' · tambahan +'+fmtFull(w.tambahan):''}${w.potongan>0?' · potongan −'+fmtFull(w.potongan):''}</div>
        </div>
        <div class="wh-day-pay">${fmtFull(w.total)}</div>
        <button class="tx-del" data-stop="1" data-action="delWorkDay" data-args="${escapeHtml(JSON.stringify([w.id]))}" aria-label="Hapus">🗑</button>
      </div>`).join(''):'<div class="empty"><div class="empty-text">Belum ada absensi dicatat di minggu ini</div></div>';
Payroll.renderWeekGrid();
},
renderWeekGrid(){
const start=new Date(Payroll.weekStart);
const days=[];for(let i=0;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+i);days.push(d);}
const dowShort=['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const gridEl=document.getElementById('whWeekGrid');
if(!gridEl)return;
const today=todayStr();
if(!Payroll.selectedGridDate){
const {start:curStart2}=getWeekRange(new Date());
if(Payroll.weekStart.getTime()===curStart2.getTime())Payroll.selectedGridDate=today;
}
gridEl.innerHTML=days.map(d=>{
const iso=dateToISO(d);
const entry=D.workDays.find(w=>w.date===iso);
let label='·',bg='var(--surface3)',color='var(--text3)';
if(entry){
if(entry.jenis==='borongan'){
label='📦';bg='var(--accent2-soft)';color='var(--accent2)';
} else {
const totalJam=entry.totalJam||0;
label=(totalJam%1===0?totalJam:totalJam.toFixed(1))+'j';
bg=entry.jamLembur>0?'var(--accent4-soft)':'var(--accent3-soft)';
color=entry.jamLembur>0?'var(--accent4)':'var(--accent3)';
}
}
const isToday=iso===today;
const isSelected=iso===Payroll.selectedGridDate;
const jamLabel=entry&&entry.jenis==='borongan'?` borongan ${fmtFull(entry.total)}`:(entry&&entry.masuk&&entry.pulang?` ${entry.masuk}–${entry.pulang}`:'');
return `<div data-wh-day="1" data-wh-date="${iso}" class="wh-day-box${isToday?' is-today':''}${isSelected?' selected':''}" title="${dowShort[d.getDay()]} ${iso}${jamLabel}">
<div class="wh-day-box-dow">${dowShort[d.getDay()]}</div>
<div class="wh-day-box-date">${d.getDate()}</div>
<div class="wh-day-box-status" style="background:${bg};color:${color}">${label}</div>
</div>`;
}).join('');
if(!gridEl._whDelegated){
gridEl._whDelegated=true;
gridEl.addEventListener('click',(e)=>{
const dayEl=e.target.closest('[data-wh-day]');
if(!dayEl)return;
Payroll.selectGridDay(dayEl.getAttribute('data-wh-date'));
});
}
},
selectGridDay(iso){
Payroll.selectedGridDate=iso;
Payroll.renderWeekGrid();
Payroll.showFormFields();
const d=new Date(iso+'T00:00:00');
const dLabel=d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'});
const entry=D.workDays.find(w=>w.date===iso);
if(entry){
const ringkas=entry.jenis==='borongan'?`📦 Borongan${entry.borNote?' · '+entry.borNote:''} · ${fmtFull(entry.total)}`:`⏰ ${entry.masuk}–${entry.pulang} (${entry.totalJam} jam${entry.jamLembur>0?', lembur '+entry.jamLembur+' jam':''}) · ${fmtFull(entry.total)}`;
toast(`📅 ${dLabel}: ${ringkas}`);
Payroll.editWorkDay(entry.id);
return;
}
toast(`📅 ${dLabel}: belum ada absensi. Isi form di bawah untuk menambahkan.`);
Payroll.cancelEditWorkDay(iso);
const dateEl=document.getElementById('whDate');
if(dateEl)dateEl.scrollIntoView({behavior:'smooth',block:'center'});
},
recommendRate(targetBulanan){
const recent=(D.workDays||[]).filter(w=>w.jenis!=='borongan').slice(-30);
const avgJam=recent.length?recent.reduce((s,w)=>s+(w.totalJam||0),0)/recent.length:7;
const currentGajiHari=D.profile.gajiPokok||0;
const idealWorkDaysPerWeek=5;
const idealWorkDaysPerMonth=Math.round(idealWorkDaysPerWeek*(30/7));
const requiredPerDay=targetBulanan/idealWorkDaysPerMonth;
const requiredPerJam=requiredPerDay/(avgJam||7);
const daysNeededAtCurrentRate=currentGajiHari>0?Math.ceil(targetBulanan/currentGajiHari):null;
const overworkRisk=daysNeededAtCurrentRate!=null&&daysNeededAtCurrentRate>idealWorkDaysPerMonth;
return{avgJam,currentGajiHari,idealWorkDaysPerMonth,requiredPerDay,requiredPerJam,daysNeededAtCurrentRate,overworkRisk,targetBulanan};
},
saveTargetBulanan(){
const el=document.getElementById('pyTargetBulanan');
if(!el)return;
const val=parsePzNum(el.value);
D.profile.targetGajiBulanan=val>0?val:null;
save();
},
renderRateRecommendation(){
const box=document.getElementById('pyRateRekoBox');
if(!box)return;
Payroll.saveTargetBulanan();
const target=D.profile.targetGajiBulanan;
if(!target||target<=0){
box.style.display='none';box.innerHTML='';
toast('⚠️ Isi target pemasukan bulanan dulu');
return;
}
const r=Payroll.recommendRate(target);
box.style.display='block';
let html=`<div class="u-fs12 u-lh16">`;
html+=`💡 Supaya tetap ada <b>≥2 hari libur/minggu</b> (maks <b>${r.idealWorkDaysPerMonth} hari kerja/bulan</b>), dengan rata-rata <b>${r.avgJam.toFixed(1)} jam kerja/hari</b> dari histori Absensimu, kamu perlu <b>${fmtFull(r.requiredPerDay)}/hari</b> (≈${fmtFull(r.requiredPerJam)}/jam) untuk capai target ${fmtFull(target)}/bulan.`;
if(r.currentGajiHari>0){
const diff=r.requiredPerDay-r.currentGajiHari;
html+=`<br>Gaji pokok/hari kamu sekarang ${fmtFull(r.currentGajiHari)} — `;
html+=diff>0?`perlu naik ≈${fmtFull(diff)}/hari (${Math.round(diff/r.currentGajiHari*100)}%) supaya capai target tanpa nambah hari kerja.`:`sudah cukup buat capai target di atas ✅.`;
} else {
html+=`<br>ℹ️ Isi dulu "Gaji Pokok/Hari" di atas biar bisa dibandingkan sama tarif kamu sekarang.`;
}
if(r.overworkRisk){
html+=`<br>⚠️ Kalau tarifnya tetap seperti sekarang, kamu perlu kerja ≈<b>${r.daysNeededAtCurrentRate} hari/bulan</b> buat capai target itu — lebih dari batas aman di atas & berisiko bikin skor ⏰ Kerja vs Istirahat turun (kurang hari libur). Lebih baik naikkan tarif/jam daripada terus nambah hari kerja.`;
}
html+='</div>';
if(r.requiredPerDay>0){
html+=`<button type="button" class="btn btn-primary btn-full btn-sm u-mt10" data-action="Payroll.applyRecommendedRate" data-args="${escapeHtml(JSON.stringify([Math.round(r.requiredPerDay)]))}">✅ Pakai Tarif Ini (${fmtFull(Math.round(r.requiredPerDay))}/hari)</button>`;
}
box.innerHTML=html;
},
applyRecommendedRate(amount){
const el=document.getElementById('whGaji');
if(el)el.value=amount;
D.profile.gajiPokok=amount;
save();
toast('✅ Gaji Pokok/Hari diisi '+fmtFull(amount)+' (jadi default absensi baru juga)');
},
// v179: cek absensi minggu² SEBELUM minggu berjalan yang masih tersimpan (artinya belum pernah
// direset/"digajikan" lewat confirmWeeklyReset) — biasanya krn user berulang kali pilih "Belum,
// Tunda" di modal Sabtu atau lupa buka app pas weekend. Dikelompokkan per minggu (pakai
// getWeekRange) supaya bisa dikasih tahu ada berapa minggu yang menumpuk & totalnya berapa.
pendingOldWeeksInfo(){
const {start:curStart}=getWeekRange(new Date());
const old=(D.workDays||[]).filter(w=>new Date(w.date)<curStart);
if(!old.length)return null;
const byWeek={};
old.forEach(w=>{
const {start}=getWeekRange(new Date(w.date));
const key=dateToISO(start);
if(!byWeek[key])byWeek[key]={weekStart:key,total:0,count:0};
byWeek[key].total+=w.total;byWeek[key].count++;
});
const weeks=Object.values(byWeek).sort((a,b)=>a.weekStart.localeCompare(b.weekStart));
const total=weeks.reduce((s,w)=>s+w.total,0);
return {weeks,total,weekCount:weeks.length};
},
// v180: notif ini dulu cuma teks (innerHTML) tanpa cara ditutup/dikonfirm sama sekali — user
// terpaksa lihat warning yang sama terus tiap buka Absensi walau sudah paham & belum sempat
// menindaklanjuti. Sekarang dipisah jadi "raw info" (pendingOldWeeksInfo, dipakai badge dashboard
// — TIDAK ikut kefilter dismiss, supaya status asli tetap akurat) vs "visible info" (dipakai box
// notif ini saja, ikut kefilter minggu yang sudah di-dismiss user lewat tombol ✕ di bawah).
// Minggu yang di-dismiss disimpan per weekStart (D.payrollDismissedWeeks) supaya kalau nanti ada
// minggu pending BARU yang menumpuk lagi, notif otomatis muncul lagi (bukan dismiss selamanya).
pendingOldWeeksInfoVisible(){
const info=Payroll.pendingOldWeeksInfo();
if(!info)return null;
const dismissed=new Set(D.payrollDismissedWeeks||[]);
const weeks=info.weeks.filter(w=>!dismissed.has(w.weekStart));
if(!weeks.length)return null;
const total=weeks.reduce((s,w)=>s+w.total,0);
return {weeks,total,weekCount:weeks.length};
},
dismissPendingOldWeeksBox(){
const info=Payroll.pendingOldWeeksInfo();
if(!info)return;
const keys=info.weeks.map(w=>w.weekStart);
D.payrollDismissedWeeks=Array.from(new Set([...(D.payrollDismissedWeeks||[]),...keys]));
save();
Payroll.renderPendingOldWeeksBox();
toast('✅ Notif disembunyikan — tetap bisa dicek & digajikan lewat Riwayat Absensi kapan saja');
},
renderPendingOldWeeksBox(){
const box=document.getElementById('whPendingOldWeeksBox');
if(!box)return;
const info=Payroll.pendingOldWeeksInfoVisible();
if(!info){box.innerHTML='';return;}
box.innerHTML=`<div style="background:var(--accent4-soft);border:1px solid var(--accent4);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:12px;line-height:1.5;position:relative">
<button type="button" data-action="Payroll.dismissPendingOldWeeksBox" aria-label="Tutup notif" style="position:absolute;top:8px;right:8px;background:none;border:none;color:var(--text2);font-size:14px;cursor:pointer;padding:2px 6px;line-height:1">✕</button>
<div style="padding-right:22px">⚠️ Ada absensi dari <b>${info.weekCount} minggu sebelumnya</b> yang belum di-reset/dicatat gajian (total ${fmtFull(info.total)}) — mungkin kelewat pas weekend. Cek Riwayat Absensi di bawah, lalu tap "💰 Sudah Gajian?" di Kalkulator Gaji buat tiap minggu yang belum.</div>
</div>`;
},
renderDashMini(){
const labelEl=document.getElementById('dashAbsensiStatusLabel');
const subEl=document.getElementById('dashAbsensiStatusSub');
const hariEl=document.getElementById('dashAbsensiHariCount');
const gajiEl=document.getElementById('dashAbsensiGajiTotal');
if(!labelEl||!hariEl||!gajiEl)return;
const todayIso=dateToISO(new Date());
const todayEntry=(D.workDays||[]).find(w=>w.date===todayIso);
if(todayEntry){
labelEl.textContent='✅ Sudah absen hari ini';
labelEl.style.color='var(--accent3)';
subEl.textContent=(todayEntry.jenis==='borongan'?'📦 Borongan/Per-Trip':todayEntry.masuk+'–'+todayEntry.pulang)+' · '+fmtFull(todayEntry.total);
} else {
labelEl.textContent='⏰ Belum absen hari ini';
labelEl.style.color='var(--accent4)';
subEl.textContent='Ketuk "+ Isi" untuk catat absensi hari ini';
}
const {start,end}=getWeekRange(new Date());
end.setHours(23,59,59,999);
const thisWeek=(D.workDays||[]).filter(w=>{const d=new Date(w.date);return d>=start&&d<=end;});
const totalGaji=thisWeek.reduce((s,w)=>s+w.total,0);
hariEl.textContent=thisWeek.length;
gajiEl.textContent=fmtFull(totalGaji);
const pendingBadgeEl=document.getElementById('dashAbsensiPendingBadge');
if(pendingBadgeEl){
const info=Payroll.pendingOldWeeksInfo();
pendingBadgeEl.innerHTML=info?`<div class="u-fs11" style="margin-top:8px;color:var(--accent4);font-weight:600">⚠️ ${info.weekCount} minggu lalu belum di-reset (${fmtFull(info.total)})</div>`:'';
}
// Sync Budget Mingguan <-> Gaji Absensi (kartu sync sederhana). Murni baca budget yang
// sudah dibuat user sendiri lewat modul Budget (period==='mingguan') — TIDAK membuat/
// mengasumsikan budget tertentu (mis. nama "Belanja"), TIDAK ada rumus baru: limit &
// used 100% dari Budget.getEffectiveLimit()/getUsed() apa adanya. CATATAN: definisi
// "minggu" di sini beda dgn Budget.matchesPeriod() (Payroll: Minggu–Sabtu via
// getWeekRange, Budget mingguan: Senin–Minggu) — masing-masing pakai definisi
// minggunya sendiri, tidak dipaksa disamakan (di luar scope kartu sync ini).
const budgetSyncEl=document.getElementById('dashAbsensiBudgetSync');
if(budgetSyncEl){
const mingguanBudgets=(D.budgets||[]).filter(b=>b.period==='mingguan');
if(!mingguanBudgets.length||typeof Budget==='undefined'){
budgetSyncEl.innerHTML='';
} else {
const totalLimit=mingguanBudgets.reduce((s,b)=>s+Budget.getEffectiveLimit(b),0);
const totalUsed=mingguanBudgets.reduce((s,b)=>s+Budget.getUsed(b),0);
const sisaBudget=totalLimit-totalUsed;
const cukup=totalGaji>=totalLimit;
const statusLine=cukup?`<div class="u-fs11" style="color:var(--accent3);font-weight:600">✅ Gaji minggu ini cukup nutup budget belanja</div>`:`<div class="u-fs11" style="color:var(--accent4);font-weight:600">⚠️ Gaji minggu ini kurang ${fmtFull(totalLimit-totalGaji)} dari budget belanja</div>`;
budgetSyncEl.innerHTML=`<div class="u-fs11 u-t2" style="margin-top:8px">🛒 Budget Mingguan: ${fmtFull(totalUsed)} / ${fmtFull(totalLimit)} (sisa ${fmtFull(sisaBudget)})</div>${statusLine}`;
}
}
// S132: kartu Insight Target Mingguan (kirim uang ke istri) — murni BACA data
// yang sudah dihitung di atas (D.workDays minggu ini), tidak mengubah apa pun
// di renderDashMini() ini. Guard typeof supaya aman kalau file belum dimuat.
if(typeof InsightTargetMingguan!=='undefined')InsightTargetMingguan.render();
}
};
// Ekspos ke window — WAJIB supaya delegasi klik global (data-action, di
// features-helpers-global-security.js) bisa menemukan modul ini lewat
// window['Payroll'][method]. `const Payroll = {...}` di atas HANYA membuat
// binding lexical-scope (bukan properti window), pola fix sama persis
// window.FuelModal di modules/vehicle/fuel-modal.js / window.BBM,Servis,Torsi
// di car-notes.js (Sesi 345) — bug yang sama pernah terjadi & diperbaiki di
// sana. Tanpa baris ini, semua tombol data-action="Payroll.xxx" gagal diam-diam.
if (typeof Payroll !== 'undefined') window.Payroll = Payroll;
function timeToMinutes(t){return Payroll.timeToMinutes(t);}
function addWorkDay(){return Payroll.addWorkDay();}
function editWorkDay(id){return Payroll.editWorkDay(id);}
function cancelEditWorkDay(){return Payroll.cancelEditWorkDay();}
function delWorkDay(id){return Payroll.delWorkDay(id);}
