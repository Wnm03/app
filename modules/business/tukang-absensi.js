// tukang-absensi.js — Domain Tukang (absensi/payroll harian & borongan) ONLY.
// Dipindah ke modules/business/tukang-absensi.js (Sesi 15 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// CATATAN [2026-07-12]: File ini dulu bernama features-tukang-kendaraan-storage.js dan asalnya
// campuran 5 domain (lihat riwayat lengkap di docs/CATATAN-CEK-CLAUDE.md). Bagian "Chat Action"
// SUDAH DIPISAH ke chat-action.js, "Storage/Archive" SUDAH DIPISAH ke data-archive.js,
// "Sparepart & Servis" SUDAH DIPISAH ke sparepart-servis.js, dan "Vehicle core" (CRUD kendaraan,
// KM, Pajak Kendaraan, SIM, proactive reminders, Car Notes tab) SUDAH DIPISAH ke vehicle-core.js
// (roadmap split file besar bagian ke-1 s/d ke-4). Bagian ke-5 (TERAKHIR): file ini di-rename
// dari features-tukang-kendaraan-storage.js jadi tukang-absensi.js — roadmap split file besar
// ini SELESAI TOTAL (5 bagian).
// PENTING: file ini HARUS dimuat sesuai urutan build.js (GROUP_A/GROUP_B) karena beberapa modul saling referensi. Urutan grup ini: features-helpers-global-security.js, diagnostik-versi.js, format-tema.js, error-handler.js, helper-teks.js, keamanan-pin.js, modal-navigasi.js, reset-gaji-mingguan.js, debug-console.js, pengaturan-search.js, onboarding.js, kalkulator-input.js, scan-ocr.js, akun.js, gaji-calc.js, transaksi.js, profil-pengaturan.js, kategori.js, tagihan-kalender.js, backup-restore.js, payroll-absensi.js, tukang-absensi.js, vehicle-core.js, chat-action.js, data-archive.js, sparepart-servis.js

/* moved to modules-render.js: renderWorkDays */
const Tukang={
weekStart:getWeekRange(new Date()).start,
_rangeResult:null,
_dayCtx:null,
_pendingPaymentEntryIds:null,
_pendingPaymentRange:null,
_manualAlloc:null,
_payToken:null,
cancelPendingPayment(){Tukang._sumberUpah=null;Tukang._pendingPaymentEntryIds=null;Tukang._pendingPaymentRange=null;Tukang._manualAlloc=null;Tukang._payToken=null;Tukang._hidePayHint();},
// S3341 Tahap 1 — SOT pembayaran upah = tx.tukangPayAlloc [{entryId,amount}] di transaksi pengeluaran (FinanceTxSOT).
// Status absensi (dibayar/sisa) SELALU diturunkan dari sana; tidak ada nominal bayar yang disalin ke absensi.
// Kompat data lama: tx lama ber-tukangPaymentEntryIds tanpa alokasi, atau absensi ber-paidTxId, dianggap lunas penuh.
paidAmount(a){
if(!a)return 0;
const id=String(a.id),upah=Math.max(0,Math.round(Number(a.upah)||0));
let sum=0,covered=false;
(D.transactions||[]).forEach(t=>{
if(!t||t.type!=='expense')return;
if(Array.isArray(t.tukangPayAlloc)){
t.tukangPayAlloc.forEach(r=>{if(r&&String(r.entryId)===id){sum+=Math.max(0,Math.round(Number(r.amount)||0));covered=true;}});
}else if(Array.isArray(t.tukangPaymentEntryIds)&&t.tukangPaymentEntryIds.some(x=>String(x)===id)){
sum+=upah;covered=true;
}
});
if(!covered&&a.paidTxId)return upah;
return sum;
},
remaining(a){return Math.max(0,Math.round(Number(a&&a.upah)||0)-Tukang.paidAmount(a));},
// S3341 Tahap 2 — rekonsiliasi per tukang: total = dibayar + di Renovasi + sisa (semua diturunkan, tidak disimpan).
workerSummary(workerId){
const r={total:0,paid:0,renov:0,renovLunas:0,renovBelum:0,sisa:0};
(D.tukangAbsensi||[]).forEach(a=>{
if(!a||a.workerId!=workerId)return;
const u=Math.max(0,Math.round(Number(a.upah)||0)),p=Math.min(u,Tukang.paidAmount(a));
r.total+=u;r.paid+=p;
if(a.renovItemLinkId&&p===0){r.renov+=u;if(Tukang._renovItemPaid(a.renovItemLinkId))r.renovLunas+=u;else r.renovBelum+=u;}else r.sisa+=u-p;
});
return r;
},
// S3349 — status lunas item Renovasi tempat absensi dipakai (item.paid). Dipakai hanya untuk label; angka Total/Dibayar/Sisa tidak berubah.
_renovItemPaid(itemId){
for(const pr of (D.renovProjects||[])){const it=(pr.items||[]).find(x=>sameId(x.id,itemId));if(it)return !!it.paid;}
return false;
},
summaryLine(workerId){
const m=Tukang.workerSummary(workerId);
if(m.total<=0)return '';
return '<div class="u-fs11 u-t2">Total '+fmtFull(m.total)+' · Dibayar '+fmtFull(m.paid)+(m.renovLunas?' · Di Renovasi (lunas) '+fmtFull(m.renovLunas):'')+(m.renovBelum?' · Di Renovasi (<b>belum dibayar</b>) '+fmtFull(m.renovBelum):'')+' · <b>Sisa '+fmtFull(m.sisa)+'</b></div>';
},
_pendingRemaining(){
const ids=Tukang._pendingPaymentEntryIds||[];
return ids.reduce((sum,id)=>sum+Tukang.remaining((D.tukangAbsensi||[]).find(x=>sameId(x.id,id))),0);
},
// S3349b: pembayaran upah wajib tunai -> grup "Cara Bayar" (Tunai/Cicilan/Rutin) disembunyikan selama form bayar upah aktif.
_togglePayMethod(show){
if(typeof document==='undefined'||!document.getElementById)return;
const pm=document.getElementById('pmTunai');
const g=pm&&pm.closest?pm.closest('.fg'):null;
if(g&&g.style)g.style.display=show?'':'none';
},
_hidePayHint(){
if(typeof document==='undefined'||!document.getElementById)return;
Tukang._togglePayMethod(true);
['txTukangHint','txTukangAllocBtn','txTukangAllocPanel','txTukangWrap'].forEach(id=>{const el=document.getElementById(id);if(el&&el.parentNode)el.parentNode.removeChild(el);});
},
_allocSum(){const m=Tukang._manualAlloc;return m?Object.keys(m).reduce((t,k)=>t+(Math.round(Number(m[k])||0)),0):0;},
_paintAllocPanel(){
if(typeof document==='undefined'||!document.getElementById)return;
const panel=document.getElementById('txTukangAllocPanel');
if(!panel)return;
const esc=v=>typeof escapeHtml==='function'?escapeHtml(String(v)):String(v);
const ids=Tukang._pendingPaymentEntryIds||[];
const rows=ids.map(id=>(D.tukangAbsensi||[]).find(x=>sameId(x.id,id))).filter(Boolean).sort((x,y)=>x.date<y.date?-1:(x.date>y.date?1:0));
panel.innerHTML=rows.map(a=>{
const w=(D.tukangWorkers||[]).find(x=>x.id==a.workerId);
const rem=Tukang.remaining(a),cur=Math.round(Number((Tukang._manualAlloc||{})[String(a.id)])||0);
return '<label class="u-flex u-jcb u-aic u-gap8 u-fs11" style="padding:4px 0"><span class="u-minw0">'+esc(a.date)+' · '+esc(w?w.name:'(pekerja dihapus)')+' · sisa '+esc(fmtFull(rem))+'</span><input type="number" class="fi" inputmode="numeric" min="0" max="'+rem+'" step="1" value="'+cur+'" data-tk-alloc="'+esc(a.id)+'" style="width:110px" aria-label="Alokasi '+esc(a.date)+'"></label>';
}).join('');
},
_showPayHint(){
if(typeof document==='undefined'||!document.getElementById)return;
const amtEl=document.getElementById('txAmt');
if(!amtEl||!amtEl.parentNode)return;
Tukang._manualAlloc=null;
Tukang._togglePayMethod(false);
const rem=Tukang._pendingRemaining();
// S3349: hint/tombol/panel ditaruh di wrapper SESUDAH baris jumlah (baris itu flex horizontal di HP -> tombol dulu terjepit & teksnya pecah vertikal).
let wrap=document.getElementById('txTukangWrap');
if(!wrap){wrap=document.createElement('div');wrap.id='txTukangWrap';wrap.style.cssText='width:100%;margin:6px 0 10px';const _row=amtEl.parentNode;if(_row.insertAdjacentElement)_row.insertAdjacentElement('afterend',wrap);else _row.appendChild(wrap);}
let el=document.getElementById('txTukangHint');
if(!el){el=document.createElement('div');el.id='txTukangHint';el.className='u-fs11 u-t2';el.setAttribute('role','status');wrap.appendChild(el);}
let btn=document.getElementById('txTukangAllocBtn');
if(!btn){btn=document.createElement('button');btn.id='txTukangAllocBtn';btn.type='button';btn.className='btn btn-ghost btn-sm';btn.style.cssText='width:100%;margin-top:8px;white-space:normal';wrap.appendChild(btn);}
let panel=document.getElementById('txTukangAllocPanel');
if(!panel){panel=document.createElement('div');panel.id='txTukangAllocPanel';panel.style.display='none';wrap.appendChild(panel);}
const paint=()=>{
const manual=!!Tukang._manualAlloc;
btn.textContent=manual?'↩ Kembali ke alokasi otomatis (urut tanggal)':'✏️ Atur alokasi per absensi';
panel.style.display=manual?'block':'none';
const v=parseInt(String(amtEl.value||'').replace(/[^\d]/g,''),10);
const catEl=document.getElementById('txCat');
const renovCat=!!(catEl&&typeof isRenovCatName==='function'&&isRenovCatName(catEl.value));
const _pol=Tukang.pendingProjectPolicy();
const _chk=document.getElementById('txAddRenov'),_ps=document.getElementById('txRenovProject');
const _linked=!!(_chk&&_chk.checked&&_ps&&_ps.value);
const _lp=_linked?Tukang.projectPolicy(_ps.value):null;
const tail=_linked?(' Dicatat juga sebagai biaya proyek \"'+(_lp?_lp.name:'Renovasi')+'\"'+(_lp&&_lp.dana==='klien'?' (proyek klien: mengurangi laba).':(_lp&&_lp.dana==='pribadi'?' (proyek pribadi: masuk total biaya, tanpa laba).':'.'))):(renovCat?(_pol&&_pol.dana==='pribadi'?' Proyek pribadi \"'+_pol.name+'\" (tanpa laba/bagi hasil): tautkan lewat panel \"Catat juga ke Proyek Renovasi\" agar masuk total biaya proyek; tanpa tautan hanya mengurangi kas.':' Kategori Renovasi: tanpa tautan proyek (panel \"Catat juga ke Proyek Renovasi\"), pembayaran ini hanya mengurangi kas dan tidak masuk biaya proyek.'):'');
const base='Sisa upah terpilih '+fmtFull(rem)+'. Kurangi nominal untuk bayar sebagian.'+tail;
if(manual){const sum=Tukang._allocSum();el.textContent=(Number.isFinite(v)&&v!==sum?'⚠️ Nominal ('+fmtFull(v)+') tidak sama dengan jumlah alokasi manual ('+fmtFull(sum)+'). ':'Alokasi manual: '+fmtFull(sum)+' dari sisa '+fmtFull(rem)+'. ')+tail;return;}
el.textContent=Number.isFinite(v)&&v>0&&v<=rem?base+' Sisa setelah bayar: '+fmtFull(rem-v)+'.':(Number.isFinite(v)&&v>rem?'⚠️ Nominal melebihi sisa upah ('+fmtFull(rem)+').':base);
};
Tukang._repaintHint=()=>{paint();Tukang._syncSumberDana();};
btn.onclick=()=>{
if(Tukang._manualAlloc){Tukang._manualAlloc=null;paint();return;}
const v=parseInt(String(amtEl.value||'').replace(/[^\d]/g,''),10);
const seed=Tukang.allocate(Tukang._pendingPaymentEntryIds||[],Number.isFinite(v)&&v>0?Math.min(v,rem):rem);
const m={};(seed.ok?seed.alloc:[]).forEach(r=>{m[String(r.entryId)]=r.amount;});
Tukang._manualAlloc=m;Tukang._paintAllocPanel();paint();
};
panel.oninput=(e)=>{
const t=e&&e.target,id=t&&t.getAttribute&&t.getAttribute('data-tk-alloc');
if(!id||!Tukang._manualAlloc)return;
Tukang._manualAlloc[id]=Math.max(0,Math.round(Number(t.value)||0));
amtEl.value=Tukang._allocSum();
paint();
};
if(!amtEl._tkHintBound){amtEl._tkHintBound=true;const _re=()=>{if(Tukang._pendingPaymentEntryIds&&Tukang._pendingPaymentEntryIds.length&&Tukang._repaintHint)Tukang._repaintHint();};amtEl.addEventListener('input',_re);const _c=document.getElementById('txCat');if(_c)_c.addEventListener('change',_re);['txAddRenov','txRenovProject','txAcc'].forEach(i=>{const e=document.getElementById(i);if(e)e.addEventListener('change',_re);});}
paint();Tukang._syncSumberDana();
},
isPaid(a){return Tukang.paidAmount(a)>0;},
payNote(a){
const p=Tukang.paidAmount(a),u=Math.round(Number(a&&a.upah)||0);
return p>=u?'💸 sudah dibayar':'💸 dibayar sebagian ('+fmtFull(p)+' dari '+fmtFull(u)+')';
},
// allocate(ids,amount) — alokasi FIFO (tanggal terlama dulu) ke sisa tiap absensi; jumlah alokasi = nominal; tidak boleh melebihi sisa.
allocate(ids,amount,manual){
const rows=(ids||[]).map(id=>(D.tukangAbsensi||[]).find(x=>sameId(x.id,id)));
if(rows.some(a=>!a||a.renovItemLinkId))return {ok:false,reason:'Daftar absensi berubah atau sudah dipakai Renovasi; buka ulang riwayat sebelum mencatat pembayaran'};
const withRem=rows.map(a=>({a,rem:Tukang.remaining(a)}));
if(withRem.some(r=>r.rem<=0))return {ok:false,reason:'Ada absensi yang sudah lunas; buka ulang riwayat sebelum mencatat pembayaran'};
const expected=withRem.reduce((s,r)=>s+r.rem,0);
const amt=Math.round(Number(amount));
if(!Number.isFinite(amt)||amt<=0)return {ok:false,reason:'Nominal pembayaran upah harus lebih dari 0'};
if(amt>expected)return {ok:false,reason:'Nominal melebihi sisa upah terpilih ('+fmtFull(expected)+')'};
withRem.sort((x,y)=>x.a.date<y.a.date?-1:(x.a.date>y.a.date?1:(String(x.a.id)<String(y.a.id)?-1:1)));
if(manual&&typeof manual==='object'){
// S3341 Tahap 3b — alokasi manual per absensi: tiap baris 0..sisa, jumlah = nominal transaksi, kunci harus termasuk absensi terpilih.
if(Object.keys(manual).some(k=>!(ids||[]).some(id=>String(id)===k)))return {ok:false,reason:'Alokasi manual memuat absensi di luar pilihan; buka ulang riwayat sebelum mencatat pembayaran'};
const out=[];let sum=0;
for(const r of withRem){
const v=Math.round(Number(manual[String(r.a.id)])||0);
if(v<0)return {ok:false,reason:'Alokasi manual tidak boleh negatif'};
if(v>r.rem)return {ok:false,reason:'Alokasi manual melebihi sisa absensi ('+fmtFull(r.rem)+')'};
if(v>0){out.push({entryId:r.a.id,amount:v});sum+=v;}
}
if(sum!==amt)return {ok:false,reason:'Jumlah alokasi manual ('+fmtFull(sum)+') tidak sama dengan nominal transaksi ('+fmtFull(amt)+')'};
return {ok:true,expected,alloc:out,manual:true};
}
let left=amt;const alloc=[];
for(const r of withRem){if(left<=0)break;const v=Math.min(r.rem,left);alloc.push({entryId:r.a.id,amount:v});left-=v;}
return {ok:true,expected,alloc};
},
_histOpen:{},
toggleWorkerHistory(workerId){
Tukang._histOpen[workerId]=!Tukang._histOpen[workerId];
Tukang.renderAll();
},
async delAbsensiEntry(id){
const a=D.tukangAbsensi.find(x=>sameId(x.id,id));
if(!a)return;
if(Tukang.isPaid(a)){toast('⚠️ Absensi ini sudah dibayar (tercatat di Keuangan), tidak bisa dihapus di sini');return;}
if(a.renovItemLinkId){toast('⚠️ Absensi ini sudah dipakai di item Renovasi, tidak bisa dihapus di sini');return;}
if(!await askConfirm('Hapus catatan absensi ini?'))return;
D.tukangAbsensi=D.tukangAbsensi.filter(x=>!sameId(x.id,id));
save();Tukang.renderAll();toast('🗑 Absensi dihapus');
},
renderWorkerHistory(w){
const entries=D.tukangAbsensi.filter(a=>a.workerId==w.id).sort((a,b)=>a.date<b.date?1:(a.date>b.date?-1:0));
const isOpen=!!Tukang._histOpen[w.id];
const listHtml=entries.length?entries.map(a=>{
const locked=!!(a.renovItemLinkId||Tukang.isPaid(a));
const paidLock=Tukang.isPaid(a);
const dateLabel=new Date(a.date+'T00:00:00').toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});
const detail=a.mode==='borongan'?`📦 Borongan ${fmtFull(a.borTotal)}÷${a.borJumlah} tukang`:`⏰ ${a.masuk}–${a.pulang} (${a.jamKerja} jam${a.jamLembur>0?', lembur '+a.jamLembur+' jam':''})`;
const lockNote=paidLock?' · '+Tukang.payNote(a):(locked?' · 🔒 dipakai di Renovasi':'');
return `<div class="wh-day-item${locked?'':' u-pointer'}" ${locked?'':`data-tk-hist-edit="1" data-tk-hist-worker="${escapeHtml(w.id)}" data-tk-hist-date="${escapeHtml(a.date)}"`}>
        <div class="wh-day-info">
          <div class="wh-day-date">${dateLabel}${locked?'':' <span class="u-fs10 u-t2 u-fw400">✏️</span>'}</div>
          <div class="wh-day-time">${detail}${lockNote}</div>
        </div>
        <div class="wh-day-pay">${fmtFull(a.upah)}</div>
        ${locked?'':`<button class="tx-del" data-stop="1" data-tk-hist-del="${escapeHtml(a.id)}" aria-label="Hapus">🗑</button>`}
      </div>`;
}).join(''):'<div class="empty"><div class="empty-text">Belum ada absensi dicatat untuk pekerja ini</div></div>';
return `<div class="u-flex u-jcb u-aic u-pointer" data-tk-hist-toggle="${escapeHtml(w.id)}" style="margin-top:6px;padding-top:6px;border-top:1px solid var(--border)">
        <span class="u-fs11 u-fw700 u-t2" style="text-transform:uppercase;letter-spacing:.5px">📋 Riwayat Absensi (${entries.length})</span>
        <span class="u-fs11 u-t2">${isOpen?'▲ Tutup':'▼ Lihat'}</span>
      </div>
      ${isOpen?`<div class="u-fdcol u-gap6">${listHtml}</div>`:''}`;
},
openModal(){
Tukang.cancelEditWorker();
Tukang.weekStart=getWeekRange(new Date()).start;
const today=todayStr();
const fromEl=document.getElementById('tkRangeFrom'), toEl=document.getElementById('tkRangeTo');
if(fromEl&&!fromEl.value)fromEl.value=today;
if(toEl&&!toEl.value)toEl.value=today;
document.getElementById('tkRangeTotal').textContent='Rp 0';
document.getElementById('tkRangeDetail').textContent='';
Tukang._rangeResult=null;
Tukang.renderAll();
openModal('tukangModal');
Tukang._syncApplyBtn();
},
// S3349: tombol "Pakai Total Ini ke Item Renovasi" hanya relevan bila modal ini dibuka dari form Item Biaya yang sedang terlihat.
_syncApplyBtn(){
if(typeof document==='undefined'||!document.querySelector)return;
const h=document.getElementById('renovItemHarga');
const fromItem=!!(h&&h.offsetParent!==null);
const btn=document.querySelector('#tukangModal [data-action="Tukang.applyToItem"]');
if(btn)btn.style.display=fromItem?'':'none';
},
changeWeek(dir){
const d=new Date(Tukang.weekStart);
d.setDate(d.getDate()+7*dir);
Tukang.weekStart=getWeekRange(d).start;
Tukang.renderAll();
},
suggestLembur(){
const upahEl=document.getElementById('tkUpahJamBaru');
const lemburEl=document.getElementById('tkUpahLemburJamBaru');
if(!upahEl||!lemburEl||lemburEl.value)return;
const upahJam=parseFloat(upahEl.value)||0;
if(upahJam>0)lemburEl.placeholder='otomatis '+fmtFull(Math.round(upahJam*1.5))+' (1.5×)';
},
addWorker(){
const name=document.getElementById('tkNamaBaru').value.trim();
evalAmtExpr('tkUpahJamBaru');
evalAmtExpr('tkUpahLemburJamBaru');
const upahJam=parseFloat(document.getElementById('tkUpahJamBaru').value)||0;
const jamKerjaNormal=parseFloat(document.getElementById('tkJamKerjaBaru').value)||7;
if(!(jamKerjaNormal>0&&jamKerjaNormal<=24)){toast('⚠️ Jam kerja normal harus antara 1 dan 24 jam');return;}
const upahLemburInput=parseFloat(document.getElementById('tkUpahLemburJamBaru').value)||0;
const upahLemburJam=upahLemburInput>0?upahLemburInput:Math.round(upahJam*1.5);
if(!name){toast('⚠️ Isi nama pekerja');return;}
if(!upahJam||upahJam<=0){toast('⚠️ Isi upah pokok/jam yang valid');return;}
if(Tukang._editingWorkerId){
const i=D.tukangWorkers.findIndex(x=>x.id==Tukang._editingWorkerId);
if(i>=0){D.tukangWorkers[i]={...D.tukangWorkers[i],name,upahJam,jamKerjaNormal,upahLemburJam};}
Tukang.cancelEditWorker();
save();Tukang.renderAll();toast('✅ Pekerja "'+name+'" diperbarui');
return;
}
D.tukangWorkers.push({id:uid(),name,upahJam,jamKerjaNormal,upahLemburJam});
document.getElementById('tkNamaBaru').value='';
document.getElementById('tkUpahJamBaru').value='';
document.getElementById('tkJamKerjaBaru').value='7';
document.getElementById('tkUpahLemburJamBaru').value='';
save();Tukang.renderAll();toast('✅ Pekerja "'+name+'" ditambahkan ('+fmtFull(upahJam)+'/jam)');
},
async delWorker(id){
const w=D.tukangWorkers.find(x=>x.id==id);
if(!w)return;
const hasLocked=D.tukangAbsensi.some(a=>a.workerId==id&&a.renovItemLinkId);
if(hasLocked){toast('⚠️ Tidak bisa hapus — "'+w.name+'" masih punya absensi yang sudah dipakai di item Renovasi. Batalkan/hapus dulu item terkait.');return;}
const hasPaid=D.tukangAbsensi.some(a=>a.workerId==id&&Tukang.isPaid(a));
if(hasPaid){toast('⚠️ Tidak bisa hapus — "'+w.name+'" masih punya absensi yang sudah dibayar. Hapus/urungkan dulu transaksi pembayarannya di Keuangan.');return;}
if(!await askConfirm(`Hapus pekerja "${w.name}"? Absensi yang belum dipakai ikut terhapus.`))return;
D.tukangAbsensi=D.tukangAbsensi.filter(a=>a.workerId!=id);
D.tukangWorkers=D.tukangWorkers.filter(x=>x.id!=id);
save();Tukang.renderAll();toast('🗑 Pekerja dihapus');
},
_editingWorkerId:null,
editWorker(id){
const w=D.tukangWorkers.find(x=>x.id==id);
if(!w)return;
Tukang._editingWorkerId=id;
document.getElementById('tkNamaBaru').value=w.name;
document.getElementById('tkUpahJamBaru').value=w.upahJam;
document.getElementById('tkJamKerjaBaru').value=w.jamKerjaNormal;
document.getElementById('tkUpahLemburJamBaru').value=w.upahLemburJam;
const btn=document.getElementById('tkAddWorkerBtn');
if(btn)btn.textContent='💾 Simpan Perubahan Pekerja';
const cancelBtn=document.getElementById('tkCancelEditWorkerBtn');
if(cancelBtn)cancelBtn.classList.remove('u-dnone');
const nameEl=document.getElementById('tkNamaBaru');
if(nameEl)nameEl.scrollIntoView({block:'center',behavior:'smooth'});
},
cancelEditWorker(){
Tukang._editingWorkerId=null;
document.getElementById('tkNamaBaru').value='';
document.getElementById('tkUpahJamBaru').value='';
document.getElementById('tkJamKerjaBaru').value='7';
document.getElementById('tkUpahLemburJamBaru').value='';
const btn=document.getElementById('tkAddWorkerBtn');
if(btn)btn.textContent='+ Tambah Pekerja';
const cancelBtn=document.getElementById('tkCancelEditWorkerBtn');
if(cancelBtn)cancelBtn.classList.add('u-dnone');
},
_computeDay(w,masuk,pulang,istMulai,istSelesai){
let masukMin=timeToMinutes(masuk), pulangMin=timeToMinutes(pulang);
if(pulangMin<masukMin) pulangMin+=24*60;
let totalMinKotor=pulangMin-masukMin;
let istirahatMin=0;
if(istMulai&&istSelesai){
let istMulaiMin=timeToMinutes(istMulai), istSelesaiMin=timeToMinutes(istSelesai);
if(istSelesaiMin<istMulaiMin) istSelesaiMin+=24*60;
const overlapStart=Math.max(masukMin,istMulaiMin);
const overlapEnd=Math.min(pulangMin,istSelesaiMin);
istirahatMin=Math.max(0,overlapEnd-overlapStart);
}
const totalJam=Math.max(0,(totalMinKotor-istirahatMin)/60);
const ambangLembur=(w.jamKerjaNormal>0&&w.jamKerjaNormal<=24)?w.jamKerjaNormal:7;
const jamKerja=Math.min(totalJam,ambangLembur);
const jamLembur=Math.max(0,totalJam-ambangLembur);
const upah=Math.round(jamKerja*w.upahJam+jamLembur*w.upahLemburJam);
return {istirahatMin,totalJam:Math.round(totalJam*100)/100,jamKerja:Math.round(jamKerja*100)/100,jamLembur:Math.round(jamLembur*100)/100,upah};
},
openDayEntry(workerId,dateIso){
const w=D.tukangWorkers.find(x=>x.id==workerId);
if(!w)return;
const entry=D.tukangAbsensi.find(a=>a.workerId==workerId&&a.date==dateIso);
if(entry&&entry.renovItemLinkId){toast('⚠️ Absensi ini sudah dipakai di item Renovasi, tidak bisa diubah di sini');return;}
if(entry&&Tukang.isPaid(entry)){toast('⚠️ Absensi ini sudah dibayar (tercatat di Keuangan), tidak bisa diubah di sini');return;}
Tukang._dayCtx={workerId,date:dateIso};
document.getElementById('tkDayWorkerName').textContent=w.name;
document.getElementById('tkDayBorWorkerNameInline').textContent=w.name;
const d=new Date(dateIso+'T00:00:00');
document.getElementById('tkDayDateLabel').textContent=d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'});
document.getElementById('tkDayMasuk').value=entry&&entry.masuk?entry.masuk:'08:00';
document.getElementById('tkDayPulang').value=entry&&entry.pulang?entry.pulang:'16:00';
document.getElementById('tkDayIstMulai').value=entry&&entry.istMulai?entry.istMulai:'12:00';
document.getElementById('tkDayIstSelesai').value=entry&&entry.istSelesai?entry.istSelesai:'13:00';
document.getElementById('tkDayBorTotal').value=entry&&entry.mode==='borongan'?entry.borTotal:'';
document.getElementById('tkDayBorJumlah').value=entry&&entry.mode==='borongan'&&entry.borJumlah?entry.borJumlah:1;
document.getElementById('tkDayDelBtn').style.display=entry?'':'none';
Tukang._syncProjectPicker(entry&&entry.projectId!=null?entry.projectId:null);
Tukang.setDayMode(entry&&entry.mode==='borongan'?'borongan':'jam');
openModal('tkDayModal');
},
setDayMode(mode){
Tukang._dayMode=mode;
const jamBtn=document.getElementById('tkDayModeJamBtn'), borBtn=document.getElementById('tkDayModeBorBtn');
const jamWrap=document.getElementById('tkDayJamWrap'), borWrap=document.getElementById('tkDayBorWrap');
if(mode==='borongan'){
jamBtn.style.background='transparent';jamBtn.style.color='var(--text2)';
borBtn.style.background='var(--accent)';borBtn.style.color='#fff';
jamWrap.style.display='none';borWrap.style.display='';
} else {
jamBtn.style.background='var(--accent)';jamBtn.style.color='#fff';
borBtn.style.background='transparent';borBtn.style.color='var(--text2)';
jamWrap.style.display='';borWrap.style.display='none';
}
Tukang.calcDayUpah();
},
calcDayUpah(){
const ctx=Tukang._dayCtx; if(!ctx)return 0;
const w=D.tukangWorkers.find(x=>x.id==ctx.workerId); if(!w)return 0;
if(Tukang._dayMode==='borongan'){
const total=parsePzNum(document.getElementById('tkDayBorTotal').value);
const jumlah=Math.max(1,parseInt(document.getElementById('tkDayBorJumlah').value)||1);
const upah=Math.round(total/jumlah);
document.getElementById('tkDayUpah').textContent=fmtFull(upah);
document.getElementById('tkDayBreakdown').textContent=total>0?(fmtFull(total)+' ÷ '+jumlah+' tukang'):'';
return upah;
}
const masuk=document.getElementById('tkDayMasuk').value;
const pulang=document.getElementById('tkDayPulang').value;
const istMulai=document.getElementById('tkDayIstMulai').value;
const istSelesai=document.getElementById('tkDayIstSelesai').value;
if(!masuk||!pulang){document.getElementById('tkDayUpah').textContent='Rp 0';document.getElementById('tkDayBreakdown').textContent='';return 0;}
const r=Tukang._computeDay(w,masuk,pulang,istMulai,istSelesai);
document.getElementById('tkDayUpah').textContent=fmtFull(r.upah);
let bd=r.totalJam+' jam kerja bersih';
if(r.istirahatMin>0)bd+=' (istirahat '+r.istirahatMin+' menit dikurangi)';
bd+=' · Pokok '+r.jamKerja+' jam × '+fmtFull(w.upahJam);
if(r.jamLembur>0)bd+=' + Lembur '+r.jamLembur+' jam × '+fmtFull(w.upahLemburJam);
document.getElementById('tkDayBreakdown').textContent=bd;
return r.upah;
},
saveDayEntry(){
const ctx=Tukang._dayCtx; if(!ctx)return;
const w=D.tukangWorkers.find(x=>x.id==ctx.workerId); if(!w)return;
const idx=D.tukangAbsensi.findIndex(a=>a.workerId==ctx.workerId&&a.date==ctx.date);
let data;
let upahTersimpan;
if(Tukang._dayMode==='borongan'){
const borTotal=parsePzNum(document.getElementById('tkDayBorTotal').value);
const borJumlah=Math.max(1,parseInt(document.getElementById('tkDayBorJumlah').value)||1);
if(borTotal<=0){toast('⚠️ Isi total upah borongan dulu');return;}
const upah=Math.round(borTotal/borJumlah);
data={mode:'borongan',borTotal,borJumlah,masuk:null,pulang:null,istMulai:null,istSelesai:null,istirahatMin:0,totalJam:0,jamKerja:0,jamLembur:0,upah};
upahTersimpan=upah;
} else {
const masuk=document.getElementById('tkDayMasuk').value;
const pulang=document.getElementById('tkDayPulang').value;
const istMulai=document.getElementById('tkDayIstMulai').value;
const istSelesai=document.getElementById('tkDayIstSelesai').value;
if(!masuk||!pulang){toast('⚠️ Isi jam masuk & jam pulang dulu');return;}
const r=Tukang._computeDay(w,masuk,pulang,istMulai,istSelesai);
if(r.totalJam<=0){toast('⚠️ Jam pulang harus setelah jam masuk');return;}
data={mode:'jam',masuk,pulang,istMulai,istSelesai,istirahatMin:r.istirahatMin,totalJam:r.totalJam,jamKerja:r.jamKerja,jamLembur:r.jamLembur,upah:r.upah,borTotal:null,borJumlah:null};
upahTersimpan=r.upah;
}
const _pp=Tukang._readProjectPick();
if(_pp.use)data.projectId=_pp.value;
if(idx===-1){
D.tukangAbsensi.push({id:uid(),workerId:ctx.workerId,date:ctx.date,renovItemLinkId:null,projectId:null,...data});
} else {
Object.assign(D.tukangAbsensi[idx],data);
}
save();closeModal('tkDayModal');Tukang.renderAll();toast('✅ Absen tersimpan: '+fmtFull(upahTersimpan));
},
async deleteDayEntry(){
const ctx=Tukang._dayCtx; if(!ctx)return;
if(!await askConfirm('Hapus catatan absen hari ini?'))return;
D.tukangAbsensi=D.tukangAbsensi.filter(a=>!(a.workerId==ctx.workerId&&a.date==ctx.date));
save();closeModal('tkDayModal');Tukang.renderAll();toast('🗑 Absen dihapus');
},
openSharedBorModal(){
if(!D.tukangWorkers.length){toast('⚠️ Belum ada pekerja. Tambah dulu di atas.');return;}
const dateEl=document.getElementById('tkBorTanggal');
if(!dateEl.value)dateEl.value=dateToISO(new Date());
document.getElementById('tkBorTotalShared').value='';
Tukang.renderSharedBorWorkerList();
Tukang.calcSharedBorongan();
openModal('tkBorSharedModal');
},
renderSharedBorWorkerList(){
const dateIso=document.getElementById('tkBorTanggal').value;
const listEl=document.getElementById('tkBorWorkerList');
listEl.innerHTML=D.tukangWorkers.map(w=>{
const entry=dateIso?D.tukangAbsensi.find(a=>a.workerId==w.id&&a.date==dateIso):null;
const locked=!!(entry&&(entry.renovItemLinkId||Tukang.isPaid(entry)));
const lockNote=locked?(Tukang.isPaid(entry)?' — 🔒 sudah dibayar':' — 🔒 sudah dipakai di item Renovasi'):'';
return `
      <label style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--border);${locked?'opacity:0.5':''}">
        <input type="checkbox" class="tkBorWorkerChk" value="${escapeHtml(w.id)}" data-onchange="Tukang.calcSharedBorongan" ${locked?'disabled':'checked'}>
        <span class="u-fs13 u-fw600">${escapeHtml(w.name)}${lockNote?'<span class="u-fw600 u-t2">'+lockNote+'</span>':''}</span>
      </label>`;
}).join('');
},
calcSharedBorongan(){
const total=parsePzNum(document.getElementById('tkBorTotalShared').value);
const checked=[...document.querySelectorAll('.tkBorWorkerChk:checked')];
const n=checked.length;
const perOrang=n>0?Math.round(total/n):0;
document.getElementById('tkBorSharedPerOrang').textContent=fmtFull(perOrang);
document.getElementById('tkBorSharedPreview').textContent=n>0?(fmtFull(total)+' ÷ '+n+' tukang dicentang'):'⚠️ Pilih minimal 1 tukang';
return {total,n,perOrang};
},
saveSharedBorongan(){
const dateIso=document.getElementById('tkBorTanggal').value;
if(!dateIso){toast('⚠️ Isi tanggal dulu');return;}
const {total,n,perOrang}=Tukang.calcSharedBorongan();
if(total<=0){toast('⚠️ Isi total upah borongan dulu');return;}
if(n<=0){toast('⚠️ Centang minimal 1 tukang yang ikut');return;}
const checkedIds=[...document.querySelectorAll('.tkBorWorkerChk:checked')].map(c=>c.value);
let saved=0,skipped=[];
checkedIds.forEach(workerId=>{
const idx=D.tukangAbsensi.findIndex(a=>a.workerId==workerId&&a.date==dateIso);
const existing=idx!==-1?D.tukangAbsensi[idx]:null;
if(existing&&(existing.renovItemLinkId||Tukang.isPaid(existing))){
const w=D.tukangWorkers.find(x=>x.id==workerId);
skipped.push(w?w.name:'?');
return;
}
const data={mode:'borongan',borTotal:total,borJumlah:n,upah:perOrang,masuk:null,pulang:null,istMulai:null,istSelesai:null,istirahatMin:0,totalJam:0,jamKerja:0,jamLembur:0};
if(idx===-1){
D.tukangAbsensi.push({id:uid(),workerId,date:dateIso,renovItemLinkId:null,paidTxId:null,projectId:null,...data});
} else {
Object.assign(D.tukangAbsensi[idx],data);
}
saved++;
});
save();closeModal('tkBorSharedModal');Tukang.renderAll();
let msg='✅ Borongan tersimpan: '+fmtFull(perOrang)+'/orang × '+saved+' tukang';
if(skipped.length)msg+=' — dilewati: '+skipped.join(', ')+' (absensinya sudah dipakai/dibayar)';
toast(msg);
},
BOR_JENIS_LABEL:{keramik:'Pasang Keramik',plester:'Plester Dinding',acian:'Acian Dinding',cat:'Pengecatan',bata:'Pasang Bata/Batako',bongkar:'Bongkar Bangunan',cor:'Cor Dak/Kolom Beton',listrik:'Instalasi Titik Listrik',kusen:'Pasang Kusen/Pintu/Jendela',pipa:'Pasang Pipa/Saluran'},
BOR_JENIS_UNIT:{keramik:'m2',plester:'m2',acian:'m2',cat:'m2',bata:'m2',bongkar:'m2',cor:'m3',listrik:'buah',kusen:'buah',pipa:'meter'},
BOR_UNIT_LABEL:{m2:'m²',m3:'m³',meter:'meter',buah:'buah/titik'},
_borHargaMemoryKey(){
const jenis=document.getElementById('tkBorCalcJenis').value;
if(jenis!=='custom')return jenis;
const name=(document.getElementById('tkBorCalcCustomName').value||'').trim().toLowerCase();
return name?'custom:'+name:null;
},
openBorCalc(target){
Tukang._borCalcTarget=target;
document.getElementById('tkBorCalcJenis').value='keramik';
document.getElementById('tkBorCalcCustomName').value='';
document.getElementById('tkBorCalcSatuan').value='m2';
document.getElementById('tkBorCalcP').value='';
document.getElementById('tkBorCalcL').value='';
document.getElementById('tkBorCalcT').value='';
document.getElementById('tkBorCalcLuas').value='';
document.getElementById('tkBorCalcHarga').value='';
document.getElementById('tkBorCalcHitungUkuran').checked=false;
Tukang.onBorCalcJenisChange();
Tukang.toggleBorCalcUkuran();
openModal('tkBorCalcModal');
},
_applyBorCalcUnitUI(){
const unit=document.getElementById('tkBorCalcSatuan').value;
const unitLabel=Tukang.BOR_UNIT_LABEL[unit];
document.getElementById('tkBorCalcHargaLbl').textContent='Harga Borongan per '+unitLabel+' (Rp)';
document.getElementById('tkBorCalcLuasLbl').textContent='Jumlah Pekerjaan ('+unitLabel+')';
document.getElementById('tkBorCalcLuasOutLbl').textContent='Jumlah Dipakai';
const isUkuranBisa=unit==='m2'||unit==='m3';
document.getElementById('tkBorCalcUkuranToggleWrap').style.display=isUkuranBisa?'':'none';
document.getElementById('tkBorCalcUkuranSub').textContent=unit==='m3'?'Otomatis hitung volume dari panjang × lebar × tinggi':'Otomatis hitung luas dari panjang × lebar ruangan/bidang';
document.getElementById('tkBorCalcTWrap').style.display=unit==='m3'?'':'none';
if(!isUkuranBisa){
document.getElementById('tkBorCalcHitungUkuran').checked=false;
document.getElementById('tkBorCalcUkuranWrap').style.display='none';
document.getElementById('tkBorCalcLuasWrap').style.display='';
}
const hargaEl=document.getElementById('tkBorCalcHarga');
const memNoteEl=document.getElementById('tkBorCalcHargaMemoryNote');
const key=Tukang._borHargaMemoryKey();
const remembered=key&&D.tukangBorHargaMemory?D.tukangBorHargaMemory[key]:null;
if(remembered&&!parsePzNum(hargaEl.value)){
hargaEl.value=remembered;
memNoteEl.textContent='💡 Otomatis diisi dari harga terakhir dipakai ('+fmtFull(remembered)+'/'+unitLabel+')';
} else {
memNoteEl.textContent='';
}
},
onBorCalcJenisChange(){
const jenis=document.getElementById('tkBorCalcJenis').value;
document.getElementById('tkBorCalcCustomNameWrap').style.display=jenis==='custom'?'':'none';
document.getElementById('tkBorCalcSatuanWrap').style.display=jenis==='custom'?'':'none';
if(jenis!=='custom'){
document.getElementById('tkBorCalcSatuan').value=Tukang.BOR_JENIS_UNIT[jenis]||'m2';
}
document.getElementById('tkBorCalcHarga').value='';
Tukang._applyBorCalcUnitUI();
Tukang.calcBorCalc();
},
onBorCalcSatuanChange(){
document.getElementById('tkBorCalcHarga').value='';
Tukang._applyBorCalcUnitUI();
Tukang.calcBorCalc();
},
onBorCalcCustomNameInput(){
Tukang._applyBorCalcUnitUI();
},
toggleBorCalcUkuran(){
const on=document.getElementById('tkBorCalcHitungUkuran').checked;
document.getElementById('tkBorCalcUkuranWrap').style.display=on?'':'none';
document.getElementById('tkBorCalcLuasWrap').style.display=on?'none':'';
Tukang.calcBorCalc();
},
calcBorCalc(){
const unit=document.getElementById('tkBorCalcSatuan').value;
const hitungUkuran=document.getElementById('tkBorCalcHitungUkuran').checked&&(unit==='m2'||unit==='m3');
let jumlah;
if(hitungUkuran){
const p=parseDecimalID(document.getElementById('tkBorCalcP').value);
const l=parseDecimalID(document.getElementById('tkBorCalcL').value);
if(unit==='m3'){
const t=parseDecimalID(document.getElementById('tkBorCalcT').value);
jumlah=p*l*t;
} else {
jumlah=p*l;
}
document.getElementById('tkBorCalcLuas').value=jumlah?String(Math.round(jumlah*100)/100):'';
} else {
jumlah=parseDecimalID(document.getElementById('tkBorCalcLuas').value);
}
const harga=parsePzNum(document.getElementById('tkBorCalcHarga').value);
const total=Math.round(jumlah*harga);
const unitLabel=Tukang.BOR_UNIT_LABEL[unit];
document.getElementById('tkBorCalcLuasOut').textContent=(Math.round(jumlah*100)/100)+' '+unitLabel;
document.getElementById('tkBorCalcTotal').textContent=fmtFull(total);
Tukang._borCalcResult={luas:jumlah,total,harga,unit};
return Tukang._borCalcResult;
},
useBorCalc(){
const r=Tukang._borCalcResult||Tukang.calcBorCalc();
if(!r.total||r.total<=0){toast('⚠️ Isi luas/ukuran & harga borongan dulu');return;}
const key=Tukang._borHargaMemoryKey();
if(key&&r.harga>0){
if(!D.tukangBorHargaMemory)D.tukangBorHargaMemory={};
D.tukangBorHargaMemory[key]=r.harga;
save();
}
const target=Tukang._borCalcTarget;
if(target==='day'){
document.getElementById('tkDayBorTotal').value=r.total;
Tukang.calcDayUpah();
} else if(target==='shared'){
document.getElementById('tkBorTotalShared').value=r.total;
Tukang.calcSharedBorongan();
}
closeModal('tkBorCalcModal');
toast('✅ Hasil kalkulator dipakai: '+fmtFull(r.total));
},
_borHistMonth:null,
openBorHistory(){
const now=new Date();
Tukang._borHistMonth=new Date(now.getFullYear(),now.getMonth(),1);
Tukang.renderBorHistory();
openModal('tkBorHistModal');
},
changeBorHistMonth(delta){
const m=Tukang._borHistMonth||new Date();
Tukang._borHistMonth=new Date(m.getFullYear(),m.getMonth()+delta,1);
Tukang.renderBorHistory();
},
renderBorHistory(){
const m=Tukang._borHistMonth||new Date(new Date().getFullYear(),new Date().getMonth(),1);
document.getElementById('tkBorHistMonthLabel').textContent=m.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
const from=dateToISO(m);
const to=dateToISO(new Date(m.getFullYear(),m.getMonth()+1,0));
const entries=D.tukangAbsensi.filter(a=>a.mode==='borongan'&&a.date>=from&&a.date<=to).sort((a,b)=>a.date<b.date?1:(a.date>b.date?-1:0));
const total=entries.reduce((s,a)=>s+a.upah,0);
const hariSet=new Set(entries.map(a=>a.date));
document.getElementById('tkBorHistTotal').textContent=fmtFull(total);
document.getElementById('tkBorHistSub').textContent=entries.length+' entri · '+hariSet.size+' hari kerja borongan';
const listEl=document.getElementById('tkBorHistList');
if(!entries.length){
listEl.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-box"/></svg></div><div class="empty-text">Belum ada absensi borongan di bulan ini.</div></div>';
return;
}
listEl.innerHTML=entries.map(a=>{
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
const d=new Date(a.date+'T00:00:00');
const dateLabel=d.toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});
const lockNote=Tukang.isPaid(a)?' · '+Tukang.payNote(a):(a.renovItemLinkId?' · 🔒 dipakai di item Renovasi':'');
return `<div class="tx-item u-pointer" data-action="Tukang.viewBorHistoryDetail" data-args='["${escapeHtml(a.id)}"]'>
        <div class="u-minw0"><div class="tx-name">${escapeHtml(name)}</div><div class="tx-meta">${dateLabel} · ${fmtFull(a.borTotal)} ÷ ${a.borJumlah} tukang${lockNote}</div></div>
        <div class="tx-amount">${fmtFull(a.upah)}</div>
      </div>`;
}).join('');
},
viewBorHistoryDetail(id){
const a=D.tukangAbsensi.find(x=>sameId(x.id,id));
if(!a)return;
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
const d=new Date(a.date+'T00:00:00');
const dateLabel=d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const lockNote=Tukang.isPaid(a)?Tukang.payNote(a):(a.renovItemLinkId?'🔒 Dipakai di item Renovasi':'Belum dipakai/dibayar');
const msg='👷 Tukang: '+name+'\n📅 Tanggal: '+dateLabel+'\n📦 Total Borongan: '+fmtFull(a.borTotal)+' ÷ '+a.borJumlah+' tukang\n💰 Upah Bagian Ini: '+fmtFull(a.upah)+'\n📌 Status: '+lockNote;
if(typeof showAlertModal==='function')showAlertModal(msg,{icon:'📦',title:'Detail Absensi Borongan'});
},
payBorHistoryAsExpense(){
const m=Tukang._borHistMonth||new Date(new Date().getFullYear(),new Date().getMonth(),1);
const from=dateToISO(m);
const to=dateToISO(new Date(m.getFullYear(),m.getMonth()+1,0));
const entries=D.tukangAbsensi.filter(a=>a.mode==='borongan'&&!a.renovItemLinkId&&Tukang.remaining(a)>0&&a.date>=from&&a.date<=to);
if(!entries.length){toast('⚠️ Tidak ada absensi borongan yang bisa dibayar di bulan ini (kosong, atau semua sudah dibayar/dipakai di item Renovasi)');return;}
const total=entries.reduce((s,a)=>s+Tukang.remaining(a),0);
const byWorker={};
entries.forEach(a=>{
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
byWorker[name]=(byWorker[name]||0)+Tukang.remaining(a);
});
const detail=Object.entries(byWorker).map(([name,t])=>name+': '+fmtFull(t)).join(' · ');
const monthLabel=m.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
Tukang._pendingPaymentEntryIds=entries.map(a=>a.id);
Tukang._pendingPaymentRange={from,to};
closeModal('tkBorHistModal');closeModal('tukangModal');
openTxModal('expense');
setTimeout(()=>{
document.getElementById('txAmt').value=Math.round(total);Tukang._showPayHint();
const upahCat=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));
if(upahCat){ document.getElementById('txCat').value=upahCat.name; updateSubCatOptions(); }
else if(typeof toast==='function')toast('ℹ️ Kategori upah tidak ditemukan otomatis — pilih kategori pengeluaran secara manual.');
document.getElementById('txNote').value='Upah borongan '+monthLabel+' — '+detail;
},60);
},
_jamHistMonth:null,
openJamHistory(){
const now=new Date();
Tukang._jamHistMonth=new Date(now.getFullYear(),now.getMonth(),1);
Tukang.renderJamHistory();
openModal('tkJamHistModal');
},
changeJamHistMonth(delta){
const m=Tukang._jamHistMonth||new Date();
Tukang._jamHistMonth=new Date(m.getFullYear(),m.getMonth()+delta,1);
Tukang.renderJamHistory();
},
renderJamHistory(){
const m=Tukang._jamHistMonth||new Date(new Date().getFullYear(),new Date().getMonth(),1);
document.getElementById('tkJamHistMonthLabel').textContent=m.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
const from=dateToISO(m);
const to=dateToISO(new Date(m.getFullYear(),m.getMonth()+1,0));
const entries=D.tukangAbsensi.filter(a=>a.mode!=='borongan'&&a.date>=from&&a.date<=to).sort((a,b)=>a.date<b.date?1:(a.date>b.date?-1:0));
const total=entries.reduce((s,a)=>s+a.upah,0);
const totalJamKerja=entries.reduce((s,a)=>s+(a.jamKerja||0),0);
const totalJamLembur=entries.reduce((s,a)=>s+(a.jamLembur||0),0);
document.getElementById('tkJamHistTotal').textContent=fmtFull(total);
document.getElementById('tkJamHistSub').textContent=entries.length+' hari absen · '+(Math.round(totalJamKerja*100)/100)+' jam kerja + '+(Math.round(totalJamLembur*100)/100)+' jam lembur';
const listEl=document.getElementById('tkJamHistList');
if(!entries.length){
listEl.innerHTML='<div class="empty"><div class="empty-icon">⏱</div><div class="empty-text">Belum ada absen per jam di bulan ini.</div></div>';
return;
}
listEl.innerHTML=entries.map(a=>{
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
const d=new Date(a.date+'T00:00:00');
const dateLabel=d.toLocaleDateString('id-ID',{weekday:'short',day:'numeric',month:'short'});
const jamLabel=a.masuk&&a.pulang?(a.masuk+'–'+a.pulang):'';
let jamDetail=(a.jamKerja||0)+' jam kerja';
if(a.jamLembur>0)jamDetail+=' + '+a.jamLembur+' jam lembur';
const lockNote=Tukang.isPaid(a)?' · '+Tukang.payNote(a):(a.renovItemLinkId?' · 🔒 dipakai di item Renovasi':'');
return `<div class="tx-item u-pointer" data-action="Tukang.viewJamHistoryDetail" data-args='["${escapeHtml(a.id)}"]'>
        <div class="u-minw0"><div class="tx-name">${escapeHtml(name)}</div><div class="tx-meta">${dateLabel} · ${jamLabel} · ${jamDetail}${lockNote}</div></div>
        <div class="tx-amount">${fmtFull(a.upah)}</div>
      </div>`;
}).join('');
},
viewJamHistoryDetail(id){
const a=D.tukangAbsensi.find(x=>sameId(x.id,id));
if(!a)return;
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
const d=new Date(a.date+'T00:00:00');
const dateLabel=d.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
const jamLabel=a.masuk&&a.pulang?(a.masuk+'–'+a.pulang):'(jam tidak tercatat)';
let jamDetail=(a.jamKerja||0)+' jam kerja';
if(a.jamLembur>0)jamDetail+=' + '+a.jamLembur+' jam lembur';
const lockNote=Tukang.isPaid(a)?Tukang.payNote(a):(a.renovItemLinkId?'🔒 Dipakai di item Renovasi':'Belum dipakai/dibayar');
const msg='👷 Tukang: '+name+'\n📅 Tanggal: '+dateLabel+'\n⏱ Jam: '+jamLabel+'\n🕐 '+jamDetail+'\n💰 Upah: '+fmtFull(a.upah)+'\n📌 Status: '+lockNote;
if(typeof showAlertModal==='function')showAlertModal(msg,{icon:'⏱',title:'Detail Absen Per Jam'});
},
payJamHistoryAsExpense(){
const m=Tukang._jamHistMonth||new Date(new Date().getFullYear(),new Date().getMonth(),1);
const from=dateToISO(m);
const to=dateToISO(new Date(m.getFullYear(),m.getMonth()+1,0));
const entries=D.tukangAbsensi.filter(a=>a.mode!=='borongan'&&!a.renovItemLinkId&&Tukang.remaining(a)>0&&a.date>=from&&a.date<=to);
if(!entries.length){toast('⚠️ Tidak ada absen per jam yang bisa dibayar di bulan ini (kosong, atau semua sudah dibayar/dipakai di item Renovasi)');return;}
const total=entries.reduce((s,a)=>s+Tukang.remaining(a),0);
const byWorker={};
entries.forEach(a=>{
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
byWorker[name]=(byWorker[name]||0)+Tukang.remaining(a);
});
const detail=Object.entries(byWorker).map(([name,t])=>name+': '+fmtFull(t)).join(' · ');
const monthLabel=m.toLocaleDateString('id-ID',{month:'long',year:'numeric'});
Tukang._pendingPaymentEntryIds=entries.map(a=>a.id);
Tukang._pendingPaymentRange={from,to};
closeModal('tkJamHistModal');closeModal('tukangModal');
openTxModal('expense');
setTimeout(()=>{
document.getElementById('txAmt').value=Math.round(total);Tukang._showPayHint();
const upahCat=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));
if(upahCat){ document.getElementById('txCat').value=upahCat.name; updateSubCatOptions(); }
else if(typeof toast==='function')toast('ℹ️ Kategori upah tidak ditemukan otomatis — pilih kategori pengeluaran secara manual.');
document.getElementById('txNote').value='Upah jam '+monthLabel+' — '+detail;
},60);
},
renderAll(){
Tukang._syncRangeWorkerSelect();
const start=new Date(Tukang.weekStart);
const end=new Date(start); end.setDate(start.getDate()+6);
const labelEl=document.getElementById('tkWeekLabel');
if(labelEl){
const now=new Date(); const {start:curStart}=getWeekRange(now);
const isCur=start.getTime()===curStart.getTime();
const fmtShort=d=>d.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
labelEl.textContent=fmtShort(start)+' – '+fmtShort(end)+(isCur?' (Ini)':'');
}
const days=[];for(let i=0;i<7;i++){const d=new Date(start);d.setDate(start.getDate()+i);days.push(d);}
const dowShort=['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
const listEl=document.getElementById('tkWorkerList');
if(!listEl)return;
if(!D.tukangWorkers.length){listEl.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-people"/></svg></div><div class="empty-text">Belum ada pekerja. Tambah dulu di atas.</div></div>';return;}
listEl.innerHTML=D.tukangWorkers.map(w=>{
let weekTotal=0;
const chips=days.map(d=>{
const iso=dateToISO(d);
const entry=D.tukangAbsensi.find(a=>a.workerId==w.id&&a.date==iso);
let label='·',bg='var(--surface3)',color='var(--text3)';
if(entry){
weekTotal+=entry.upah;
if(entry.mode==='borongan'){
label='📦';
bg='var(--accent2-soft)';color='var(--accent2)';
} else {
const totalJam=entry.jamKerja+entry.jamLembur;
label=(totalJam%1===0?totalJam:totalJam.toFixed(1))+'j';
bg=entry.jamLembur>0?'var(--accent4-soft)':'var(--accent3-soft)';
color=entry.jamLembur>0?'var(--accent4)':'var(--accent3)';
}
}
const locked=!!(entry&&(entry.renovItemLinkId||Tukang.isPaid(entry)));
const paidLock=!!(entry&&Tukang.isPaid(entry));
const jamLabel=entry&&entry.mode==='borongan'?` borongan ${fmtFull(entry.borTotal)}÷${entry.borJumlah}`:(entry&&entry.masuk&&entry.pulang?` ${entry.masuk}–${entry.pulang}`:'');
const lockNote=paidLock?' ('+Tukang.payNote(entry).replace('💸 ','')+')':(locked?' (sudah dipakai di item Renovasi)':'');
return `<div ${locked?'':`data-tk-day="1" data-tk-worker="${escapeHtml(w.id)}" data-tk-date="${escapeHtml(iso)}"`} class="wh-day-box" style="cursor:${locked?'default':'pointer'}" title="${dowShort[d.getDay()]} ${iso}${jamLabel}${lockNote}">
<div class="wh-day-box-dow">${dowShort[d.getDay()]}</div>
<div class="wh-day-box-date">${d.getDate()}</div>
<div class="wh-day-box-status" style="background:${bg};color:${color}">${label}</div>
${locked?'<span class="u-abs" style="top:2px;right:4px;font-size:8px">'+(paidLock?'💸':'🔒')+'</span>':''}
</div>`;
}).join('');
return `<div class="tx-item u-fdcol u-gap8" style="align-items:stretch">
        <div class="u-flex u-jcb u-aic u-gap8">
          <div class="u-minw0"><div class="tx-name">${escapeHtml(w.name)}</div><div class="tx-meta">${fmtFull(w.upahJam)}/jam · lembur ${fmtFull(w.upahLemburJam)}/jam</div></div>
          <div class="u-tar" style="flex-shrink:0"><div class="tx-amount">${fmtFull(weekTotal)}</div><div class="u-fs11 u-t2">minggu ini</div></div>
          <button class="tx-del" data-tk-edit="${escapeHtml(w.id)}" aria-label="Edit" style="color:var(--accent)">✏️</button>
          <button class="tx-del" data-tk-del="${escapeHtml(w.id)}" aria-label="Hapus">🗑</button>
        </div>
        <div class="u-flex u-gap4">${chips}</div>
        ${Tukang.summaryLine(w.id)}
        ${Tukang.renderWorkerHistory(w)}
      </div>`;
}).join('')+(typeof Tukang.renderReconcileHtml==='function'?Tukang.renderReconcileHtml():'');
if(!listEl._tkDelegated){
listEl._tkDelegated=true;
const handleTap=(e)=>{
const dayEl=e.target.closest('[data-tk-day]');
if(dayEl){Tukang.openDayEntry(dayEl.getAttribute('data-tk-worker'),dayEl.getAttribute('data-tk-date'));return;}
const editEl=e.target.closest('[data-tk-edit]');
if(editEl){Tukang.editWorker(editEl.getAttribute('data-tk-edit'));return;}
const delEl=e.target.closest('[data-tk-del]');
if(delEl){Tukang.delWorker(delEl.getAttribute('data-tk-del'));return;}
const histToggleEl=e.target.closest('[data-tk-hist-toggle]');
if(histToggleEl){Tukang.toggleWorkerHistory(histToggleEl.getAttribute('data-tk-hist-toggle'));return;}
const histDelEl=e.target.closest('[data-tk-hist-del]');
if(histDelEl){Tukang.delAbsensiEntry(histDelEl.getAttribute('data-tk-hist-del'));return;}
const histEditEl=e.target.closest('[data-tk-hist-edit]');
if(histEditEl){Tukang.openDayEntry(histEditEl.getAttribute('data-tk-hist-worker'),histEditEl.getAttribute('data-tk-hist-date'));return;}
};
listEl.addEventListener('click',handleTap);
}
},
_syncRangeWorkerSelect(){
const sel=document.getElementById('tkRangeWorker');if(!sel)return;
const want=['']; (D.tukangWorkers||[]).forEach(w=>want.push(String(w.id)));
const have=[...sel.options].map(o=>o.value);
if(have.length===want.length&&have.every((v,i)=>v===want[i]))return;
const cur=sel.value;
sel.innerHTML='<option value="">Semua tukang</option>'+(D.tukangWorkers||[]).map(w=>'<option value="'+escapeHtml(w.id)+'">'+escapeHtml(w.name)+'</option>').join('');
sel.value=want.indexOf(cur)>=0?cur:'';
},
calcRange(forItem){
forItem=(forItem===true);// handler data-action/onchange bisa mengirim event/elemen sebagai argumen
const from=document.getElementById('tkRangeFrom').value;
const to=document.getElementById('tkRangeTo').value;
if(!from||!to){toast('⚠️ Isi tanggal dari & sampai dulu');Tukang._rangeResult=null;return;}
Tukang._syncRangeWorkerSelect();
const _wSel=document.getElementById('tkRangeWorker');const _wId=_wSel?_wSel.value:'';
const entries=D.tukangAbsensi.filter(a=>!a.renovItemLinkId&&(forItem?Tukang.paidAmount(a)<=0:Tukang.remaining(a)>0)&&a.date>=from&&a.date<=to&&(!_wId||a.workerId==_wId));
const _amt=a=>forItem?Math.round(Number(a.upah)||0):Tukang.remaining(a);
const total=entries.reduce((s,a)=>s+_amt(a),0);
const byWorker={};
entries.forEach(a=>{
const w=D.tukangWorkers.find(x=>x.id==a.workerId);
const name=w?w.name:'(pekerja dihapus)';
if(!byWorker[name])byWorker[name]={jamKerja:0,jamLembur:0,borHari:0,total:0};
byWorker[name].jamKerja+=a.jamKerja||0;
byWorker[name].jamLembur+=a.jamLembur||0;
if(a.mode==='borongan')byWorker[name].borHari+=1;
byWorker[name].total+=_amt(a);
});
const detail=Object.entries(byWorker).map(([name,d])=>{
let parts=[];
if(d.jamKerja||d.jamLembur){
let s=d.jamKerja+' jam kerja';
if(d.jamLembur)s+=' + '+d.jamLembur+' jam lembur';
parts.push(s);
}
if(d.borHari)parts.push(d.borHari+' hari borongan');
return `${name}: ${parts.join(' + ')} = ${fmtFull(d.total)}`;
}).join(' · ');
document.getElementById('tkRangeTotal').textContent=fmtFull(total);
const _partial=!forItem&&entries.some(a=>Tukang.isPaid(a));
document.getElementById('tkRangeDetail').textContent=(detail?detail+(_partial?' — nominal = SISA absensi yang sudah dibayar sebagian; "Pakai ke Item" hanya mengambil yang belum dibayar sama sekali':''):'Belum ada absensi yang bisa dipakai pada periode ini');
Tukang._rangeResult={total,entryIds:entries.map(a=>a.id),from,to,detail};
return Tukang._rangeResult;
},
payAsExpense(){
const r=Tukang.calcRange();
if(!r||r.total<=0){toast('⚠️ Tidak ada absensi yang bisa dibayar pada periode ini');return;}
Tukang._pendingPaymentEntryIds=r.entryIds;
Tukang._pendingPaymentRange={from:r.from,to:r.to};
Tukang._payToken='tkp_'+Date.now().toString(36)+'_'+Math.random().toString(36).slice(2,8);
closeModal('tukangModal');
openTxModal('expense');
setTimeout(()=>{
document.getElementById('txAmt').value=Math.round(r.total);Tukang._showPayHint();
const upahCat=D.categories.expense.find(c=>/tukang|upah|gaji|renov/i.test(c.name));
if(upahCat){ document.getElementById('txCat').value=upahCat.name; updateSubCatOptions(); }
else if(typeof toast==='function')toast('ℹ️ Kategori upah tidak ditemukan otomatis — pilih kategori pengeluaran secara manual.');
document.getElementById('txNote').value='Upah tukang '+r.from+' s/d '+r.to+(r.detail?' — '+r.detail:'');
Tukang._prefillProjectLink();
},60);
},
// S3349 — proyek yang ditandai di absen terbawa ke panel "Catat juga ke Proyek Renovasi" (tanpa tap tambahan).
// pendingProjectInfo(): {projectId} bila SEMUA absensi terpilih satu proyek; {mixed:true} bila campuran/ada yang belum ditandai di antara yang ditandai; null bila tak ada yang ditandai.
pendingProjectInfo(){
const ids=Tukang._pendingPaymentEntryIds||[];
const pids=ids.map(id=>Tukang.projectOf((D.tukangAbsensi||[]).find(x=>sameId(x.id,id))));
const tagged=[...new Set(pids.filter(Boolean))];
if(!tagged.length)return null;
if(tagged.length===1&&pids.every(Boolean))return {projectId:tagged[0]};
return {mixed:true};
},
_prefillProjectLink(){
if(typeof document==='undefined'||!document.getElementById)return;
const info=Tukang.pendingProjectInfo();
if(!info)return;
if(info.mixed){if(typeof toast==='function')toast('ℹ️ Absensi terpilih beda proyek / sebagian belum ditandai — bayar per proyek agar biaya proyek akurat.');return;}
const chk=document.getElementById('txAddRenov'),ps=document.getElementById('txRenovProject');
if(!chk||!ps||!Tukang.projectPolicy(info.projectId))return;
chk.checked=true;
if(typeof toggleTxRenovFields==='function')toggleTxRenovFields();
ps.value=String(info.projectId);
if(String(ps.value)!==String(info.projectId))return;
if(typeof updateTxRenovItemOptions==='function')updateTxRenovItemOptions();
if(Tukang._repaintHint)Tukang._repaintHint();
},
// S3358 — upah ke proyek KLIEN: selector sumber dana (Dana Proyek / talangan ditagih / talangan pribadi) muncul hanya saat panel "Catat juga ke Proyek Renovasi" menautkan proyek klien.
// Default "Dana Proyek" bila akun sumber = akun tempat DP proyek masuk (sama aturan renovClientFundState). Dipakai applyTxRenovFromTx untuk membuat item upah ber-payments[]+sumberDana.
_klienLinkedProject(){
if(typeof document==='undefined'||!document.getElementById)return null;
const chk=document.getElementById('txAddRenov'),ps=document.getElementById('txRenovProject');
if(!chk||!chk.checked||!ps||!ps.value)return null;
const pol=Tukang.projectPolicy(ps.value);
return pol&&pol.dana==='klien'?pol:null;
},
_syncSumberDana(){
if(typeof document==='undefined'||!document.getElementById||!document.createElement)return;
const wrap=document.getElementById('txTukangWrap');
if(!wrap)return;
let box=document.getElementById('txTukangSumberWrap');
const pol=Tukang._klienLinkedProject();
if(!pol){if(box&&box.parentNode)box.parentNode.removeChild(box);return;}
if(!box){
box=document.createElement('div');box.id='txTukangSumberWrap';box.style.cssText='margin-top:8px';
box.innerHTML='<label class="fl" for="txTukangSumber">Sumber dana upah (proyek klien)</label><select class="fi" id="txTukangSumber"><option value="">Konfirmasi sumber dana</option><option value="proyek">Dana Proyek (rekening proyek klien)</option><option value="talangan-tagih">Talangan, ditagih ke klien (jadi piutang)</option><option value="talangan-pribadi">Talangan pribadi (tidak ditagih)</option></select><div class="u-fs11 u-t2">Pilih sesuai sumber uang sebenarnya, bukan hanya nama rekening.</div>';
wrap.appendChild(box);
const sel0=document.getElementById('txTukangSumber');if(sel0)sel0.addEventListener('change',()=>{sel0._tkTouched=true;});
}
const sel=document.getElementById('txTukangSumber');
if(sel&&!sel._tkTouched){
const acc=(document.getElementById('txAcc')||{}).value;
let isProjAcc=false;
try{isProjAcc=!!(acc&&typeof _renovClientProjectAccounts==='function'&&_renovClientProjectAccounts(pol.projectId).has(String(acc)));}catch(_e){void _e;}
sel.value=isProjAcc?'proyek':'';
}
},
// Validasi pra-simpan: upah absensi proyek klien wajib ditautkan ke proyeknya + sumber dana wajib diisi. {ok:true} bila bukan alur upah / bukan proyek klien.
klienLinkCheck(){
const ids=Tukang._pendingPaymentEntryIds;
if(!ids||!ids.length)return {ok:true};
const info=Tukang.pendingProjectInfo();
const linked=Tukang._klienLinkedProject();
const chk=typeof document!=='undefined'&&document.getElementById?document.getElementById('txAddRenov'):null,ps=typeof document!=='undefined'&&document.getElementById?document.getElementById('txRenovProject'):null;
if(info&&info.projectId){
const pol=Tukang.projectPolicy(info.projectId);
if(pol&&pol.dana==='klien'&&!(chk&&chk.checked&&ps&&sameId(ps.value,info.projectId)))return {ok:false,reason:'Upah proyek klien harus ditautkan ke proyeknya (panel "Catat juga ke Proyek Renovasi") agar masuk biaya dan mengurangi laba'};
}
if(!linked)return {ok:true};
const sel=document.getElementById('txTukangSumber'),v=sel?sel.value:'';
if(!['proyek','talangan-tagih','talangan-pribadi'].includes(v))return {ok:false,reason:'Konfirmasi sumber dana upah proyek klien (Dana Proyek / talangan)'};
return {ok:true,klien:true,projectId:linked.projectId,sumber:v};
},
validatePendingPayment(type,amount){
const ids=Tukang._pendingPaymentEntryIds;
if(!ids||!ids.length)return {ok:true};
if(type!=='expense')return {ok:false,reason:'Pembayaran upah tukang harus berupa transaksi pengeluaran'};
// S3345 (backlog 6) — idempotensi: token pembayaran yang sudah tercatat di transaksi tidak boleh dipakai dua kali (double-tap / simpan ulang).
const _tok=Tukang._payToken;
if(_tok&&(D.transactions||[]).some(t=>t&&t.tukangPayToken===_tok))return {ok:false,reason:'Pembayaran upah ini sudah tercatat; buka ulang riwayat bila ingin membayar lagi'};
return Tukang.allocate(ids,amount,Tukang._manualAlloc);
},
// S3355: pecah satu pembayaran upah jadi dua transaksi. Alokasi (manual/otomatis) dipotong urut tanggal: first -> bagian 1, sisanya -> bagian 2.
// {ok,a1,a2} (tiap alokasi [{entryId,amount}]); ok:false bila alokasi/nominal tak valid. Tidak mengubah data.
splitAlloc(total,first){
const v=Tukang.validatePendingPayment('expense',total);if(!v.ok)return v;
const f=Math.floor(Number(first)||0);if(!(f>0)||f>=Math.round(Number(total)))return {ok:false,reason:'Nominal bagian pertama tidak valid'};
const dOf=id=>{const a=(D.tukangAbsensi||[]).find(x=>sameId(x.id,id));return a?String(a.date):'';};
const rows=v.alloc.slice().sort((x,y)=>dOf(x.entryId)<dOf(y.entryId)?-1:(dOf(x.entryId)>dOf(y.entryId)?1:0));
let left=f;const a1=[],a2=[];
rows.forEach(r=>{const t=Math.min(left,r.amount);if(t>0)a1.push({entryId:r.entryId,amount:t});left-=t;const rest=r.amount-t;if(rest>0)a2.push({entryId:r.entryId,amount:rest});});
return {ok:true,a1,a2};
},
applyPendingPayment(txId){
const ids=Tukang._pendingPaymentEntryIds;
if(!ids||!ids.length)return;
const tx=(D.transactions||[]).find(x=>sameId(x.id,txId));
const valid=Tukang.validatePendingPayment(tx&&tx.type,tx&&tx.amount);
if(!valid.ok)throw new Error(valid.reason);
if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT)throw new Error('FINANCE_TX_SOT_REQUIRED');
/* S3358: tangkap sumber dana upah klien SEBELUM hint dibersihkan; dibaca applyTxRenovFromTx (dipanggil sesudah ini). */
try{const _kl=Tukang.klienLinkCheck();Tukang._sumberUpah=_kl&&_kl.klien?_kl.sumber:null;}catch(_e){Tukang._sumberUpah=null;}
const _meta={tukangPayAlloc:valid.alloc,tukangPaymentEntryIds:valid.alloc.map(r=>r.entryId)};
if(Tukang._payToken)_meta.tukangPayToken=Tukang._payToken;
// S3351: akun satu pemilik -> isi penanggung otomatis agar audit proyek ("tanpa-penanggung") tidak memunculkan peringatan palsu tiap bayar upah.
try{if(tx&&!tx.deductionOwnerId&&typeof renovAccountOwners==='function'){const _ow=renovAccountOwners(tx.accountId);if(_ow&&_ow.length===1&&_ow[0].ownerId!=null&&_ow[0].ownerId!=='')_meta.deductionOwnerId=_ow[0].ownerId;}}catch(_e){void _e;}
FinanceTxSOT.patchMetaById(txId,_meta);
Tukang._pendingPaymentEntryIds=null;Tukang._pendingPaymentRange=null;Tukang._manualAlloc=null;Tukang._payToken=null;Tukang._hidePayHint();
},
// S3347 — kebijakan biaya per jenis proyek. dana==='pribadi': upah = pengeluaran pribadi, TANPA laba/bagi hasil/pencairan (hanya total biaya).
// dana==='klien': upah = biaya proyek yang mengurangi laba (alur sumber dana/talangan existing). Tanpa klasifikasi: diperlakukan netral.
projectPolicy(projectId){
const pr=projectId==null?null:(D.renovProjects||[]).find(p=>String(p.id)===String(projectId));
if(!pr)return null;
const dana=pr.dana==='pribadi'||pr.dana==='klien'?pr.dana:'belum';
return {projectId:String(pr.id),name:pr.name||pr.nama||'Proyek',dana,countsAsProfitCost:dana==='klien',hasProfitShare:dana==='klien'};
},
pendingProjectPolicy(){
const ids=Tukang._pendingPaymentEntryIds||[];
const pids=[...new Set(ids.map(id=>Tukang.projectOf((D.tukangAbsensi||[]).find(x=>sameId(x.id,id)))).filter(Boolean))];
return pids.length===1?Tukang.projectPolicy(pids[0]):null;
},
// S3348 (rekomendasi 4) — pemilih proyek opsional di modal absen harian (disuntik via JS; default kosong; tersembunyi bila tidak ada proyek Renovasi).
projectPickerOptions(selectedId){
const sel=selectedId==null?'':String(selectedId);
const out=[{value:'',label:'— Tanpa proyek (default) —',selected:sel===''}];
(D.renovProjects||[]).forEach(pr=>{
const pol=Tukang.projectPolicy(pr.id);
out.push({value:String(pr.id),label:(pr.name||pr.nama||'Proyek')+(pol.dana==='pribadi'?' · pribadi':(pol.dana==='klien'?' · klien':'')),selected:sel===String(pr.id)});
});
return out;
},
normalizeProjectPick(v){
const id=(v==null||v==='')?null:String(v);
return id!==null&&(D.renovProjects||[]).some(p=>String(p.id)===id)?id:null;
},
_syncProjectPicker(selectedId){
if(typeof document==='undefined'||!document.getElementById)return;
const wrap0=document.getElementById('tkDayBorWrap');
let wrap=document.getElementById('tkDayProjWrap');
if(!wrap&&wrap0&&wrap0.parentNode&&document.createElement){
wrap=document.createElement('div');wrap.id='tkDayProjWrap';wrap.className='fg';
wrap.innerHTML='<label class="fl" for="tkDayProject">Proyek Renovasi (opsional)</label><select class="fi" id="tkDayProject"></select><div style="font-size:11px;color:var(--text2);margin-top:4px;line-height:1.4">Proyek pribadi: upah dicatat sebagai biaya (tanpa laba/bagi hasil). Tautkan ke proyek agar masuk total biaya.</div>';
wrap0.parentNode.insertBefore(wrap,wrap0.nextSibling);
}
if(!wrap)return;
const hasProj=(D.renovProjects||[]).length>0;
wrap.style.display=hasProj?'':'none';
const el=document.getElementById('tkDayProject');
if(!el)return;
el.innerHTML=Tukang.projectPickerOptions(selectedId).map(o=>'<option value="'+escapeHtml(o.value)+'"'+(o.selected?' selected':'')+'>'+escapeHtml(o.label)+'</option>').join('');
el.value=selectedId==null?'':String(selectedId);
},
_readProjectPick(){
const wrap=typeof document!=='undefined'&&document.getElementById?document.getElementById('tkDayProjWrap'):null;
const el=wrap&&document.getElementById('tkDayProject');
return el&&wrap.style.display!=='none'?{use:true,value:Tukang.normalizeProjectPick(el.value)}:{use:false,value:null};
},
// S3346 (backlog 3) — projectId opsional pada absensi (default null/undefined = data lama tetap valid). Identitas absensi tetap workerId+date;
// renovItemLinkId TIDAK diganti. projectOf() = projectId eksplisit, atau turunan dari item Renovasi yang dipakai.
projectOf(a){
if(!a)return null;
if(a.projectId!=null&&a.projectId!=='')return String(a.projectId);
if(a.renovItemLinkId){const pr=(D.renovProjects||[]).find(p=>Array.isArray(p.items)&&p.items.some(it=>sameId(it.id,a.renovItemLinkId)));if(pr)return String(pr.id);}
return null;
},
// setProject(ids,projectId) -> {ok,count,reason?}; projectId null/'' = lepas tandai. Tidak mengubah absensi yang sudah dipakai ke item Renovasi (proyeknya sudah ditentukan item).
setProject(ids,projectId){
const pid=(projectId==null||projectId==='')?null:String(projectId);
if(pid!==null&&!(D.renovProjects||[]).some(p=>String(p.id)===pid))return {ok:false,count:0,reason:'Proyek tidak ditemukan'};
const rows=(ids||[]).map(id=>(D.tukangAbsensi||[]).find(x=>sameId(x.id,id)));
if(rows.some(a=>!a))return {ok:false,count:0,reason:'Absensi tidak ditemukan'};
if(rows.some(a=>a.renovItemLinkId))return {ok:false,count:0,reason:'Absensi sudah dipakai di item Renovasi; proyek mengikuti item'};
rows.forEach(a=>{a.projectId=pid;});
return {ok:true,count:rows.length};
},
// S3345 (backlog 5 & 7) — integritas alokasi + laporan rekonsiliasi. Semua diturunkan (read-only), tidak ada data baru disimpan.
// integrityCheck() -> [{kind,txId?,entryId?,detail}]; kind: 'alloc-absensi-hilang','alloc-total-beda','alloc-melebihi-upah','ids-alloc-beda','paidTxId-yatim'.
integrityCheck(){
const out=[],txs=D.transactions||[],abs=D.tukangAbsensi||[];
const byEntry={};
txs.forEach(t=>{
if(!t||t.type!=='expense'||!Array.isArray(t.tukangPayAlloc))return;
let sum=0;
t.tukangPayAlloc.forEach(r=>{
const amt=Math.max(0,Math.round(Number(r&&r.amount)||0));sum+=amt;
const key=String(r&&r.entryId);
if(!abs.some(a=>String(a.id)===key)){out.push({kind:'alloc-absensi-hilang',txId:t.id,entryId:r&&r.entryId,detail:'Alokasi menunjuk absensi yang sudah tidak ada'});return;}
byEntry[key]=(byEntry[key]||0)+amt;
});
if(sum!==Math.round(Number(t.amount)||0))out.push({kind:'alloc-total-beda',txId:t.id,detail:'Jumlah alokasi '+sum+' tidak sama dengan nominal transaksi '+Math.round(Number(t.amount)||0)});
const idsA=t.tukangPayAlloc.filter(r=>(Number(r&&r.amount)||0)>0).map(r=>String(r.entryId)).sort().join('|');
const idsB=(Array.isArray(t.tukangPaymentEntryIds)?t.tukangPaymentEntryIds:[]).map(String).sort().join('|');
if(idsA!==idsB)out.push({kind:'ids-alloc-beda',txId:t.id,detail:'tukangPaymentEntryIds tidak cocok dengan tukangPayAlloc'});
});
abs.forEach(a=>{
const u=Math.max(0,Math.round(Number(a.upah)||0)),p=byEntry[String(a.id)]||0;
if(p>u)out.push({kind:'alloc-melebihi-upah',entryId:a.id,detail:'Total alokasi '+p+' melebihi upah absensi '+u});
if(a.paidTxId&&!txs.some(t=>t&&sameId(t.id,a.paidTxId)))out.push({kind:'paidTxId-yatim',entryId:a.id,detail:'paidTxId menunjuk transaksi yang tidak ada'});
if(a.projectId!=null&&a.projectId!==''&&!(D.renovProjects||[]).some(p=>String(p.id)===String(a.projectId)))out.push({kind:'project-hilang',entryId:a.id,detail:'projectId menunjuk proyek yang tidak ada'});
});
return out;
},
// reconcile() -> {workers,projects,txs,totals,findings}. Per tukang: total = dibayar + di Renovasi + sisa. Per proyek: upah absensi yang dipakai ke item proyek.
reconcile(){
const abs=D.tukangAbsensi||[],txs=D.transactions||[];
const workers=(D.tukangWorkers||[]).map(w=>Object.assign({id:w.id,name:w.name},Tukang.workerSummary(w.id))).filter(r=>r.total>0);
const projMap={};
abs.forEach(a=>{
if(a&&!a.renovItemLinkId&&a.projectId!=null&&a.projectId!==''){
const pr=(D.renovProjects||[]).find(p=>String(p.id)===String(a.projectId)),k=pr?String(pr.id):'_hilang';
if(!projMap[k])projMap[k]={id:k,name:pr?(pr.name||pr.nama||'Proyek'):'(proyek tidak ditemukan)',upah:0,hari:0,ditandai:0,dana:pr?Tukang.projectPolicy(pr.id).dana:'belum'};
projMap[k].ditandai=(projMap[k].ditandai||0)+Math.max(0,Math.round(Number(a.upah)||0));
}
if(!a||!a.renovItemLinkId||Tukang.paidAmount(a)>0)return;
const proj=(D.renovProjects||[]).find(p=>Array.isArray(p.items)&&p.items.some(it=>sameId(it.id,a.renovItemLinkId)));
const key=proj?String(proj.id):'_hilang';
if(!projMap[key])projMap[key]={id:key,name:proj?(proj.name||proj.nama||'Proyek'):'(proyek tidak ditemukan)',upah:0,hari:0,ditandai:0,dana:proj?Tukang.projectPolicy(proj.id).dana:'belum'};
projMap[key].upah+=Math.max(0,Math.round(Number(a.upah)||0));projMap[key].hari+=1;
});
const txRows=txs.filter(t=>t&&t.type==='expense'&&Array.isArray(t.tukangPayAlloc)).map(t=>{
const allocSum=t.tukangPayAlloc.reduce((s,r)=>s+Math.max(0,Math.round(Number(r&&r.amount)||0)),0);
return {txId:t.id,date:t.date,amount:Math.round(Number(t.amount)||0),allocSum,jumlahAbsensi:t.tukangPayAlloc.filter(r=>(Number(r&&r.amount)||0)>0).length,ok:allocSum===Math.round(Number(t.amount)||0)};
}).sort((x,y)=>x.date<y.date?1:(x.date>y.date?-1:0));
const totals=workers.reduce((t,r)=>{t.total+=r.total;t.paid+=r.paid;t.renov+=r.renov;t.sisa+=r.sisa;return t;},{total:0,paid:0,renov:0,sisa:0});
return {workers,projects:Object.keys(projMap).map(k=>projMap[k]),txs:txRows,totals,findings:Tukang.integrityCheck()};
},
renderReconcileHtml(){
if(!(D.tukangAbsensi||[]).length)return '';
const r=Tukang.reconcile();
if(!r.workers.length)return '';
const esc=v=>typeof escapeHtml==='function'?escapeHtml(String(v)):String(v);
const row=(a,b)=>'<div class="u-flex u-jcb u-gap8 u-fs11"><span>'+a+'</span><span>'+b+'</span></div>';
let h='<details class="tx-item u-fdcol u-gap4" id="tkReconcile" style="align-items:stretch"><summary class="u-fs12"><b>📊 Rekonsiliasi upah</b> · Total '+fmtFull(r.totals.total)+' = Dibayar '+fmtFull(r.totals.paid)+(r.totals.renov?' + Renovasi '+fmtFull(r.totals.renov):'')+' + Sisa '+fmtFull(r.totals.sisa)+'</summary>';
h+=r.workers.map(w=>row(esc(w.name),'Dibayar '+fmtFull(w.paid)+(w.renov?' · Renov '+fmtFull(w.renov):'')+' · Sisa '+fmtFull(w.sisa))).join('');
if(r.projects.length)h+='<div class="u-fs11 u-t2">Dipakai ke item proyek (biaya proyek):</div>'+r.projects.map(p=>row(esc(p.name),fmtFull(p.upah)+' ('+p.hari+' absensi)'+(p.ditandai?' · ditandai '+fmtFull(p.ditandai):'')+(p.dana==='pribadi'?' · pribadi, tanpa laba':(p.dana==='klien'?' · klien':'')))).join('');
if(r.txs.length)h+='<div class="u-fs11 u-t2">Transaksi pembayaran:</div>'+r.txs.slice(0,10).map(t=>row(esc(t.date)+' · '+t.jumlahAbsensi+' absensi',fmtFull(t.amount)+(t.ok?'':' ⚠️ alokasi '+fmtFull(t.allocSum)))).join('');
h+=r.findings.length?'<div class="u-fs11" style="color:var(--red,#c0392b)">⚠️ '+r.findings.length+' temuan integritas: '+esc(r.findings.slice(0,3).map(f=>f.detail).join('; '))+'</div>':'<div class="u-fs11 u-t2">✅ Integritas alokasi OK</div>';
return h+'</details>';
},
unmarkPaidEntries(entryIds){
(entryIds||[]).forEach(id=>{
const a=D.tukangAbsensi.find(x=>sameId(x.id,id));
if(a)delete a.paidTxId;
});
},
applyToItem(){
const r=Tukang.calcRange(true);
if(!r||r.total<=0){toast('⚠️ Tidak ada absensi yang bisa dipakai pada periode ini');return;}
const hargaEl=document.getElementById('renovItemHarga');
// S3349: form item bisa ada di DOM tetapi tersembunyi -> dulu nilai ditulis diam-diam ke form yang tak terlihat. Sekarang wajib terlihat.
if(!hargaEl||hargaEl.offsetParent===null){toast('⚠️ Buka dulu Proyek → Tambah Item Biaya → \"Hitung Upah dari Absensi Tukang\", lalu pakai total di sini');return;}
hargaEl.value=Math.round(r.total);
const nameEl=document.getElementById('renovItemName');
if(nameEl&&!nameEl.value.trim()){const _ws=document.getElementById('tkRangeWorker');const _wn=_ws&&_ws.value&&_ws.selectedOptions[0]?_ws.selectedOptions[0].textContent:'';nameEl.value='Upah Tukang'+(_wn?' '+_wn:'')+' (Absensi '+r.from+' s/d '+r.to+')';}
if(typeof RenovCalc!=='undefined'){
RenovCalc._pendingDetail={
type:'absensi',entryIds:r.entryIds,from:r.from,to:r.to,
total:Math.round(r.total),
text:'Absensi tukang '+r.from+' s/d '+r.to+' — '+(r.detail||'-')
};
}
closeModal('tukangModal');
toast('✅ Total absensi dipakai ke form item — jangan lupa tap Simpan Item');
},
markUsed(entryIds,itemId){
(entryIds||[]).forEach(id=>{
const a=D.tukangAbsensi.find(x=>sameId(x.id,id));
if(a)a.renovItemLinkId=itemId;
});
},
releaseEntries(entryIds){
(entryIds||[]).forEach(id=>{
const a=D.tukangAbsensi.find(x=>sameId(x.id,id));
if(a)a.renovItemLinkId=null;
});
}
};
if (typeof Tukang !== 'undefined') window.Tukang = Tukang;
