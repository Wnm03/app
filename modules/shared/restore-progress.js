'use strict';
// S3295 — jejak tahap restore yang selamat dari matinya halaman (lihat komentar di bawah).
// Dimuat SEBELUM backup-restore.js (scripts/build.js). backup-restore.js, app-init-runtime.js dan features-helpers-global-security.js
// memanggilnya lewat typeof-guard, jadi sandbox tes yang hanya memuat salah satu file tetap jalan.
// S3295: jejak tahap restore yang SELAMAT dari matinya halaman. Sebelumnya tahap restore hanya hidup di memori
// (__s2013Stage) dan baru ditulis ke localStorage di blok catch -- kalau tab dimatikan browser (memori habis, crash,
// dibunuh OS) catch tidak pernah jalan, sehingga restore berhenti tanpa pesan apa pun. Kini setiap tahap menulis penanda
// kecil (sinkron, di bawah 1 KB); penanda dihapus saat restore selesai atau gagal TERTANGANI. Pembukaan berikutnya yang
// masih menemukan penanda = restore terhenti di tengah jalan -> tampilkan "Restore Terhenti" beserta tahap terakhirnya.
const KW_RESTORE_PROGRESS_KEY='kw_restore_progress_s3295';
const KW_RESTORE_LOCK_NAME='kw-restore-s3295';
const KW_RESTORE_STALE_MS=30000;
const KW_RESTORE_STAGE_LABELS={
  'read-file':'membaca file backup','parse-json':'membaca isi file (JSON)','start':'memulai restore','shape-validation':'memeriksa bentuk file',
  'backup-shape-known-keys':'memeriksa isi backup','partial-renov-check':'memeriksa kelengkapan backup','backup-version':'memeriksa versi backup',
  'snapshot-current-data':'menyalin data saat ini (pengaman)','snapshot-auxiliary-idb':'menyalin database tambahan (pengaman)',
  'prepare-restored-auxiliary-idb':'menyiapkan database tambahan','merge-backup-into-state':'menggabungkan backup ke data',
  'apply-restored-data-migrations':'merapikan data hasil restore','run-data-migrations':'menjalankan migrasi data',
  'normalize-legacy-service-logs':'merapikan riwayat servis','service-history-sot-normalizer':'merapikan riwayat servis',
  'category-component-sot-reconciliation':'mencocokkan kategori servis','remove-temporary-vehicle-catalog':'membersihkan data sementara',
  'reconcile-service-integrity':'memeriksa tautan servis','odometer-validation':'memeriksa odometer servis','ownership-validation':'memeriksa kepemilikan servis',
  'bill-debt-piutang-reconciliation':'memeriksa tagihan, utang, piutang','finance-category-sot-reconciliation':'mencocokkan kategori keuangan',
  'atomic-restore-persist':'menyimpan data hasil restore','atomic-committed':'data hasil restore sudah tersimpan',
  'init-after-restore':'memuat ulang aplikasi','init-load':'memuat ulang aplikasi (membaca data)','init-setup':'memuat ulang aplikasi (menyiapkan fitur)',
  'init-show-main':'memuat ulang aplikasi (menampilkan layar utama)','post-restore-render':'menggambar ulang layar setelah restore'
};
let _kwRestoreLockDepth=0,_kwRestoreLockRel=null;
function _restoreHeapSample(){
  try{const m=typeof performance!=='undefined'&&performance&&performance.memory;if(!m||!m.usedJSHeapSize)return null;return{usedMB:Math.round(m.usedJSHeapSize/1048576),limitMB:Math.round((m.jsHeapSizeLimit||0)/1048576)};}catch(_e){return null;}
}
function restoreProgressRead(){
  try{if(typeof localStorage==='undefined')return null;const r=JSON.parse(localStorage.getItem(KW_RESTORE_PROGRESS_KEY)||'null');return r&&typeof r==='object'?r:null;}catch(_e){return null;}
}
// Tulis penanda tahap. Gagal menulis (kuota penuh dsb.) TIDAK boleh menjatuhkan restore: dikembalikan false saja.
function restoreProgressMark(stage,extra){
  try{
    if(typeof localStorage==='undefined')return false;
    const now=Date.now();
    let rec=restoreProgressRead();
    if(!rec||now-(Number(rec.updatedAt)||0)>300000)rec={startedAt:now};
    rec.stage=String(stage);rec.updatedAt=now;
    const trail=Array.isArray(rec.trail)?rec.trail:[];
    const h=_restoreHeapSample();
    /* S3296: sampel heap ikut di tiap jejak [tahap, ms, usedMB] + puncak sepanjang restore, agar lonjakan per tahap terbaca. */
    trail.push(h?[rec.stage,now-(Number(rec.startedAt)||now),h.usedMB]:[rec.stage,now-(Number(rec.startedAt)||now)]);
    rec.trail=trail.slice(-14);
    if(h){rec.heap=h;if(!rec.peak||!(Number(rec.peak.usedMB)>=h.usedMB))rec.peak={stage:rec.stage,usedMB:h.usedMB};}
    if(extra&&typeof extra==='object')Object.assign(rec,extra);
    localStorage.setItem(KW_RESTORE_PROGRESS_KEY,JSON.stringify(rec));
    return true;
  }catch(_e){return false;}
}
// Mulai catatan baru (menimpa sisa lama). Dipakai importData saat file mulai dibaca.
function restoreProgressBegin(stage,extra){
  try{if(typeof localStorage!=='undefined')localStorage.removeItem(KW_RESTORE_PROGRESS_KEY);}catch(_e){void _e;}
  return restoreProgressMark(stage,extra);
}
// onlyStartedAt: hapus hanya bila catatan masih milik restore yang sama (penghapusan tertunda tidak boleh menghapus restore berikutnya).
function restoreProgressClear(onlyStartedAt){
  try{
    if(typeof localStorage==='undefined')return;
    if(onlyStartedAt!=null){const r=restoreProgressRead();if(r&&r.startedAt!==onlyStartedAt)return;}
    localStorage.removeItem(KW_RESTORE_PROGRESS_KEY);
  }catch(_e){void _e;}
}
// Kunci Web Locks selama restore berjalan: dilepas OTOMATIS oleh browser saat halaman mati, jadi boot berikutnya bisa membedakan
// "restore di tab lain masih jalan" dari "restore terhenti". Tanpa Web Locks dipakai batas umur penanda (KW_RESTORE_STALE_MS).
function _restoreLockAcquire(){
  _kwRestoreLockDepth++;
  if(_kwRestoreLockDepth!==1)return;
  try{
    if(typeof navigator!=='undefined'&&navigator&&navigator.locks&&typeof navigator.locks.request==='function'){
      const p=navigator.locks.request(KW_RESTORE_LOCK_NAME,()=>new Promise(res=>{if(_kwRestoreLockDepth<=0){res();return;}_kwRestoreLockRel=res;}));
      if(p&&typeof p.catch==='function')p.catch(()=>{});
    }
  }catch(_e){void _e;}
}
function _restoreLockRelease(){
  if(_kwRestoreLockDepth>0)_kwRestoreLockDepth--;
  if(_kwRestoreLockDepth!==0)return;
  const rel=_kwRestoreLockRel;_kwRestoreLockRel=null;
  if(rel){try{rel();}catch(_e){void _e;}}
}
// Dipanggil saat boot (setelah load()). Mengembalikan catatan restore yang terhenti, atau null.
async function restoreInterruptedCheck(){
  const rec=restoreProgressRead();
  if(!rec)return null;
  // init() juga dipanggil DARI DALAM restore (tahap memuat ulang); restore di halaman ini jelas belum terhenti.
  try{if(typeof window!=='undefined'&&window&&window.__kwRestoreActive===true)return null;}catch(_e){void _e;}
  let alive=null;
  try{
    if(typeof navigator!=='undefined'&&navigator&&navigator.locks&&typeof navigator.locks.request==='function'){
      const free=await navigator.locks.request(KW_RESTORE_LOCK_NAME,{ifAvailable:true},lock=>!!lock);
      alive=!free;
    }
  }catch(_e){alive=null;}
  if(alive===true)return null;
  if(alive===null&&Date.now()-(Number(rec.updatedAt)||0)<KW_RESTORE_STALE_MS)return null;
  return rec;
}
function restoreInterruptedMessage(rec){
  const r=rec||{};
  const stage=String(r.stage||'');
  const label=KW_RESTORE_STAGE_LABELS[stage]||stage||'tidak diketahui';
  const secs=Math.max(0,Math.round(((Number(r.updatedAt)||0)-(Number(r.startedAt)||0))/1000));
  const lines=['Restore backup tidak selesai: halaman tertutup sendiri saat tahap "'+label+'" (sekitar '+secs+' detik setelah dimulai). Biasanya ini terjadi karena browser menutup tab (mis. memori habis) atau aplikasi ditutup paksa.'];
  if(r.heap&&r.heap.usedMB)lines.push('Pemakaian memori halaman yang terakhir tercatat: '+r.heap.usedMB+' MB'+(r.heap.limitMB?' dari batas '+r.heap.limitMB+' MB':'')+'.');
  if(r.peak&&r.peak.usedMB)lines.push('Puncak memori tercatat: '+r.peak.usedMB+' MB pada tahap "'+(KW_RESTORE_STAGE_LABELS[r.peak.stage]||r.peak.stage)+'".');
  if(r.fileBytes)lines.push('Ukuran file backup: '+(Math.round(Number(r.fileBytes)/1048576*10)/10)+' MB.');
  if(r.committed===true)lines.push('Data hasil restore SUDAH tersimpan; yang terhenti hanya tahap memuat ulang tampilan. Periksa transaksi dan saldo. Bila sudah sesuai, restore tidak perlu diulang.');
  else if(stage==='atomic-restore-persist')lines.push('Tahap penyimpanan terputus. Penyimpanan dirancang atomik, jadi data berada di kondisi SEBELUM atau SESUDAH restore, tidak setengah-setengah. Periksa data dulu sebelum mengulang restore.');
  else lines.push('Data Anda TIDAK diubah: restore belum sampai tahap penyimpanan.');
  lines.push('Bila mengulang: tutup tab dan aplikasi lain dulu agar memori lega. Detail tahap tersimpan dan bisa disalin dari diagnostik restore.');
  return lines.join('\n\n');
}
// Dipanggil dari boot: pindahkan catatan terhenti ke diagnostik S2013 (agar tombol salin/unduh yang ada ikut bekerja),
// hapus penanda, dan siapkan pesan untuk ditampilkan begitu layar utama terlihat.
async function restoreInterruptedBoot(){
  let rec=null;
  try{rec=await restoreInterruptedCheck();}catch(_e){rec=null;}
  if(!rec)return null;
  try{
    const detail={interrupted:true,stage:rec.stage,startedAt:rec.startedAt?new Date(rec.startedAt).toISOString():null,updatedAt:rec.updatedAt?new Date(rec.updatedAt).toISOString():null,
      committed:rec.committed===true,heap:rec.heap||null,fileBytes:rec.fileBytes||null,trail:rec.trail||[],peak:rec.peak||null,detectedAt:new Date().toISOString()};
    window.__S2013_RESTORE_DIAGNOSTIC=detail;
    try{localStorage.setItem('kw_restore_diagnostic_s2013',JSON.stringify(detail));}catch(_e){void _e;}
  }catch(_e){void _e;}
  restoreProgressClear();
  try{window.__kwRestoreInterruptedNotice=rec;}catch(_e){void _e;}
  return rec;
}
function restoreInterruptedShowNotice(){
  let rec=null;
  try{rec=window.__kwRestoreInterruptedNotice;window.__kwRestoreInterruptedNotice=null;}catch(_e){rec=null;}
  if(!rec)return false;
  const msg=restoreInterruptedMessage(rec);
  try{
    if(typeof showAlertModal==='function'){showAlertModal(msg,{icon:'⚠️',title:'Restore Terhenti'});return true;}
    if(typeof toast==='function')toast('⚠️ Restore Terhenti pada tahap: '+(KW_RESTORE_STAGE_LABELS[rec.stage]||rec.stage),8000);
  }catch(_e){void _e;}
  return false;
}
// Dipanggil applyRestoredData() saat masuk: kunci + penanda 'start'. Mengembalikan id restore (startedAt) untuk Leave.
function restoreProgressEnter(){
  _restoreLockAcquire();
  restoreProgressMark('start');
  const rec=restoreProgressRead();
  return rec?rec.startedAt:null;
}
// Dipanggil di finally applyRestoredData(): lepas kunci. Sukses: penanda ditahan 3 dtk supaya matinya halaman saat menggambar ulang
// layar pasca-restore pun terdeteksi. Gagal/dibatalkan (sudah dilaporkan ke pengguna): hapus segera.
function restoreProgressLeave(ok,sid){
  _restoreLockRelease();
  if(ok===true){restoreProgressMark('post-restore-render');setTimeout(()=>restoreProgressClear(sid),3000);}
  else restoreProgressClear(sid);
}
