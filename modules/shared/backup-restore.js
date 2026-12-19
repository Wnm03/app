// backup-restore.js — Export/import/backup data (satu domain penuh: CSV/JSON export laporan, backup
// Dipindah ke modules/shared/backup-restore.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// terjadwal & manual per-modul, restore dari file backup, import dari Cashew/CSV lain, import Car Notes)
// (v89): blok "deteksi item checkout dari screenshot belanja" sudah dipindah ke scan-ocr.js — domainnya OCR.
// (v90): blok wrapper FI (kebebasan finansial) sudah digabung ke modules-calc.js, persis di sebelah objek FI
// yang dibungkusnya.
// (v91): blok wrapper Budget sudah digabung ke features-budget-laporan-carnotes-pelanggan.js, persis di
// sebelah objek Budget yang dibungkusnya. Lihat PEMISAHAN-FILE-ROADMAP.md.
// (v92): blok "list transaksi & cashflow forecast" (txHTML/delTx/computeCashflowForecast/dll) sudah
// dipindah ke transaksi.js — domainnya sama-sama seputar data transaksi.
// (v93): blok Payroll (const Payroll={...}, Absensi & Kalkulator Gaji Mingguan) sudah dipindah ke file
// baru payroll-absensi.js — sudah rapi sbg 1 objek modul, jadi dapat file domain sendiri.
// (v94): file di-rename dari features-fi-checkoutscan-importexport-payroll.js jadi backup-restore.js —
// langkah TERAKHIR dari pembedahan file lama ini. 2 sisa deklarasi nyasar juga dituntaskan lebih dulu:
// _lapLastFilterSig dipindah ke filter-laporan.js (gabung bareng lapTxPage yg memakainya bareng), dan
// toggleMs/showTargetAccountTx/addTarget/delTarget/delReminder dipindah ke transaksi.js (gabung bareng
// saveTarget/saveCatatan/saveReminder/saveLDR yang sudah ada di sana sejak v83). Setelah itu, tidak ada
// lagi kode yang perlu DIPINDAHKAN dari file ini — isinya sudah murni 1 domain (export/import/backup),
// jadi cukup rename + update semua referensi nama file. Lihat PEMISAHAN-FILE-ROADMAP.md.
// PENTING: file ini HARUS dimuat sesuai urutan build.js (GROUP_A/GROUP_B) karena beberapa modul saling referensi. Urutan grup ini: data-default.js, features-helpers-global-security.js, diagnostik-versi.js, format-tema.js, error-handler.js, helper-teks.js, keamanan-pin.js, modal-navigasi.js, reset-gaji-mingguan.js, debug-console.js, pengaturan-search.js, onboarding.js, kalkulator-input.js, scan-ocr.js, filter-laporan.js, akun.js, gaji-calc.js, transaksi.js, profil-pengaturan.js, kategori.js, tagihan-kalender.js, backup-restore.js, payroll-absensi.js, tukang-absensi.js
/* moved to modules-render.js: renderLaporan */
/* moved to modules-render.js: renderGrafik */
function _reportCsvCell(v){
const s=(v===null||v===undefined)?'':String(v);
return /[\",\n\r]/.test(s)?'\"'+s.replace(/\"/g,'\"\"')+'\"':s;
}
function _downloadBackupBlob(blob,name){
if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.downloadBlob==='function')return PWAProductionHardening.downloadBlob(blob,name);
if(!blob||typeof document==='undefined')return false;
const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=name||'download';a.rel='noopener';document.body&&document.body.appendChild(a);a.click();if(typeof a.remove==='function')a.remove();else if(a.parentNode&&typeof a.parentNode.removeChild==='function')a.parentNode.removeChild(a);setTimeout(()=>URL.revokeObjectURL(url),0);return true;
}
function _sanitizeBackupError(err){
if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.sanitizeErrorMessage==='function')return PWAProductionHardening.sanitizeErrorMessage(err);
return String(err&&err.message!=null?err.message:err==null?'':err).slice(0,120);
}
function exportCSV(){
const {from,to}=getRange();
const f=getLaporanFilters();
const txs=D.transactions.filter(t=>{const d=new Date(typeof getCachedTxDateMs==='function'?getCachedTxDateMs(t):new Date(String(t.date||'')+'T00:00:00').getTime());return d>=from&&d<=to&&t.type!=='transfer_in'&&t.type!=='transfer_out'&&txMatchesFilters(t,f);});
const rows=[['Tanggal','Tipe','Kategori','Subkategori','Akun','Metode','Jumlah','Keterangan','Category ID','Subcategory ID','Transaction ID','Import Idempotency Key','Hitung Kas','Aliran Klien'],...txs.map(t=>{
const accName=D.accounts.find(a=>a.id===t.accountId)?.name||'';
return[t.date,t.type==='income'?'Pemasukan':'Pengeluaran',t.category,t.subcategory||'',accName,t.payMethod||'tunai',t.amount,t.note||'',t.categoryId||'',t.subcategoryId||'',t.id||'',t.importIdempotencyKey||'',!isCashEffective(t)?'Tidak':'Ya',(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))?'Ya':'Tidak'];
})];
const blob=new Blob([rows.map(r=>r.map(_reportCsvCell).join(',')).join('\n')],{type:'text/csv'});
_downloadBackupBlob(blob,'laporan-W-'+_backupTodayStr()+'.csv');
}
function exportJSON(){
const {from,to}=getRange();
const f=getLaporanFilters();
const txs=D.transactions.filter(t=>{const d=new Date(typeof getCachedTxDateMs==='function'?getCachedTxDateMs(t):new Date(String(t.date||'')+'T00:00:00').getTime());return d>=from&&d<=to&&t.type!=='transfer_in'&&t.type!=='transfer_out'&&txMatchesFilters(t,f);});
const blob=new Blob([JSON.stringify(txs,null,2)],{type:'application/json'});
_downloadBackupBlob(blob,'laporan-W-'+_backupTodayStr()+'.json');
}
async function buildBackupPayload(){
// S2475: wait for any in-flight AI recovery journal write before snapshotting.
if(typeof aiEventOutboxFlush==='function'){try{await aiEventOutboxFlush();}catch(_aiFlushErr){throw new Error('Backup dibatalkan: penulisan AI recovery journal belum stabil.');}}try{if(typeof Investment!=='undefined'&&Investment&&typeof Investment.sanitizePriceHistory==='function')Investment.sanitizePriceHistory();}catch(_phExpErr){void _phExpErr;}/* S3136 #15 */
// S2476: all durable cross-domain recovery journals must reach a stable
// persistence point before the readonly auxiliary snapshot. Finance's
// prepare step also merges legacy localStorage events into its durable view.
if(typeof ServiceEventOutbox!=='undefined'&&ServiceEventOutbox&&typeof ServiceEventOutbox.prepareAtomicPersistence==='function'){
  try{await ServiceEventOutbox.prepareAtomicPersistence();}catch(_servicePrepareErr){throw new Error('Backup dibatalkan: service recovery journal belum stabil.');}
}
if(typeof FinanceEventOutbox!=='undefined'&&FinanceEventOutbox&&typeof FinanceEventOutbox.prepareAtomicPersistence==='function'){
  try{const _financePrepare=await FinanceEventOutbox.prepareAtomicPersistence();if(_financePrepare&&Number(_financePrepare.stagedCount||0)>0)throw new Error('Finance event masih staged dan belum committed');}catch(_financePrepareErr){throw new Error('Backup dibatalkan: Finance recovery journal belum committed.');}
}
// S2216: backup must capture D + auxiliary IndexedDB domains from a stable
// persistence point. D is cloned synchronously, while all auxiliary stores are
// read in ONE readonly transaction. If D mutates or the cross-tab writer token
// changes during the async read, retry so the backup never mixes generations.
const _backupAuxKeys=['lifeos:store','eie:store','vehicle-catalog:store','honda-pdf-import:store','ai:event-outbox:v1','service-event-outbox:v1','kw_finance_event_outbox_v1'];
const _maxBackupSnapshotAttempts=3;
let _lastBackupErr=null;
for(let _attempt=0;_attempt<_maxBackupSnapshotAttempts;_attempt++){
  const _stateVersionBefore=(typeof _saveStateVersion==='number')?_saveStateVersion:null;
  let backupD;
  try{
    backupD={...D,chatHistory:[]};
    // R20 T10: archive-only markers must not enter full exports.
    delete backupD.backupCreatedAt;delete backupD.backupScope;delete backupD._backupScope;
    if(backupD.profile){backupD.profile={...backupD.profile};delete backupD.profile.apiKey;}
    // S2819 (F10): `balance` di file backup bisa basi (restore memakai baseBalance + transaksi). Hitung ulang di SALINAN backup saja,
    // jadi D asli dan baseBalance tidak berubah; file yang dibaca manual menampilkan saldo yang benar.
    if(Array.isArray(backupD.accounts)&&typeof recalcAccBalance==='function'){
      try{backupD.accounts=backupD.accounts.map(a=>(a&&a.id!=null&&a.baseBalance!==undefined)?{...a,balance:recalcAccBalance(a.id)}:a);}catch(_balErr){/* saldo basi tetap aman: restore memakai baseBalance */}
    }
  }catch(e){throw new Error('Backup gagal menyiapkan snapshot state: '+(e&&e.message?e.message:String(e)));
  }
  let _aux;
  let _backupAiEventOutbox=null;
  let _aiOutboxRevisionBefore=null;
  try{
    // S2494: the AI recovery journal has a separate fallback store and therefore
    // cannot be made consistent by getMany() alone. Capture its revision before
    // and after the auxiliary read; retry if a producer/replay changed the journal
    // during the snapshot window so a backup never silently loses a recovery event.
    if(typeof aiEventOutboxFlush==='function')await aiEventOutboxFlush();
    if(typeof aiEventOutboxRevision==='function')_aiOutboxRevisionBefore=aiEventOutboxRevision();
    if(typeof IDBStore==='undefined'||typeof IDBStore.getMany!=='function')throw new Error('IDBStore.getMany diperlukan untuk backup snapshot atomic');
    _aux=await IDBStore.getMany(_backupAuxKeys.concat(['kw_v4_writer_guard_v1']));
    if(typeof aiEventOutboxSnapshot==='function')_backupAiEventOutbox=await aiEventOutboxSnapshot();
    if(typeof aiEventOutboxFlush==='function')await aiEventOutboxFlush();
    const _aiOutboxRevisionAfter=typeof aiEventOutboxRevision==='function'?aiEventOutboxRevision():_aiOutboxRevisionBefore;
    if(_aiOutboxRevisionBefore!==null&&_aiOutboxRevisionAfter!==_aiOutboxRevisionBefore){
      _lastBackupErr=new Error('AI recovery journal changed during backup snapshot');
      if(_attempt===_maxBackupSnapshotAttempts-1)throw _lastBackupErr;
      continue;
    }
  }catch(e){
    _lastBackupErr=e;
    console.error('Backup: gagal membaca snapshot auxiliary IndexedDB secara batch:',e);
    if(_attempt===_maxBackupSnapshotAttempts-1)throw new Error('Backup dibatalkan: snapshot IndexedDB tambahan tidak dapat dibaca secara konsisten.');
    continue;
  }
  const _stateChanged=(typeof _saveStateVersion==='number'&&_stateVersionBefore!==null&&_saveStateVersion!==_stateVersionBefore);
  if(_stateChanged){_lastBackupErr=new Error('State berubah selama backup snapshot');continue;}
  let _guardNow;
  try{
    _guardNow=typeof IDBStore.get==='function'?await IDBStore.get('kw_v4_writer_guard_v1'):undefined;
  }catch(e){
    _lastBackupErr=e;
    if(_attempt===_maxBackupSnapshotAttempts-1)throw new Error('Backup dibatalkan: writer guard tidak dapat diverifikasi.');
    continue;
  }
  const _guardAtSnapshot=_aux['kw_v4_writer_guard_v1'];
  if(String(_guardNow??'')!==String(_guardAtSnapshot??'')){_lastBackupErr=new Error('Writer berubah selama backup snapshot');continue;}
  if(_aux['lifeos:store']!==undefined)backupD._lifeosStore=_aux['lifeos:store'];
  if(_aux['eie:store']!==undefined)backupD._eieStore=_aux['eie:store'];
  if(_aux['vehicle-catalog:store']!==undefined)backupD._vehicleCatalogStore=_aux['vehicle-catalog:store'];
  if(_aux['honda-pdf-import:store']!==undefined)backupD._hondaPdfImportStore=_aux['honda-pdf-import:store'];
  if(_backupAiEventOutbox!==null)backupD._aiEventOutbox=_backupAiEventOutbox; else if(_aux['ai:event-outbox:v1']!==undefined)backupD._aiEventOutbox=_aux['ai:event-outbox:v1'];
  if(_aux['service-event-outbox:v1']!==undefined)backupD._serviceEventOutbox=_aux['service-event-outbox:v1'];
  if(_aux['kw_finance_event_outbox_v1']!==undefined)backupD._financeEventOutbox=_aux['kw_finance_event_outbox_v1'];
  if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.sealBackupPayload==='function')return await PWAProductionHardening.sealBackupPayload(backupD);
  return backupD;
}
throw _lastBackupErr||new Error('Backup snapshot tidak stabil setelah beberapa percobaan.');
}
async function exportData(){
const backupD=await buildBackupPayload();
const blob=new Blob([JSON.stringify(backupD,null,2)],{type:'application/json'});
if(!_downloadBackupBlob(blob,'backup-keluarga-W-'+_backupTodayStr()+'.json')){
toast('❌ Browser tidak dapat memulai unduhan backup lokal.');
return false;
}
D.lastBackup=new Date().toISOString();
const _lastBackupEl=document.getElementById('lastBackup');if(_lastBackupEl)_lastBackupEl.textContent=new Date().toLocaleDateString('id-ID');
const _backupBadgeEl=document.getElementById('backupBadge');if(_backupBadgeEl)_backupBadgeEl.innerHTML='<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-backup"/></svg> Backup';
document.getElementById('backupBanner')?.classList.add('hidden');
if(typeof BackupHistoryAPI!=='undefined')BackupHistoryAPI.recordEntry({type:'local',status:'success',done:['File lokal (JSON)']});
save();
toast('✅ Backup berhasil!');
return true;
}
async function runFullBackup(){
if(_saveGuards['fullBackup']){toast('⏳ Backup sebelumnya masih berjalan...');return;}
_saveGuards['fullBackup']=true;
const btn=document.getElementById('backupBadge');
const btnOriginal=btn?btn.innerHTML:null;
// FIX (audit UI/UX 2026-08, Ronde 7): dulu cuma ganti textContent jadi '⏳
// Backup...' TANPA disable -- tombol masih bisa di-tap ulang (double-tap
// ditangkap _saveGuards['fullBackup'] di atas, tapi user tidak dapat
// sinyal visual jelas kalau tombolnya sedang nonaktif). Reuse helper
// _scanBtnBusy/_scanBtnIdle (scan-ocr.js, load lebih dulu) supaya
// perilakunya konsisten dgn tombol scan: disabled + spinner PERSISTEN
// selama proses (bukan cuma teks), balik ke normal di finally apa pun
// hasilnya.
if(btn)_scanBtnBusy(btn,'Backup...');
const done=[];
const skipped=[];
const errors=[];
try{
try{
const backupD=await buildBackupPayload();
const blob=new Blob([JSON.stringify(backupD,null,2)],{type:'application/json'});
if(!_downloadBackupBlob(blob,'backup-keluarga-W-'+_backupTodayStr()+'.json'))throw new Error('Browser tidak dapat memulai unduhan backup lokal.');
D.lastBackup=new Date().toISOString();
const lb=document.getElementById('lastBackup'); if(lb)lb.textContent=new Date().toLocaleDateString('id-ID');
const bn=document.getElementById('backupBanner'); if(bn)bn.classList.add('hidden');
done.push('File lokal (JSON)');
}catch(e){
console.error('Backup file lokal gagal:',e);
errors.push('File lokal: '+_sanitizeBackupError(e));
}
if(gdriveAccessToken){
try{
const ok=await _uploadBackupToDriveInner(true);
if(ok)done.push('Google Drive'); else skipped.push('Google Drive (dilewati, lihat notifikasi)');
}catch(e){
console.error('Backup Drive gagal:',e);
errors.push('Google Drive: '+_sanitizeBackupError(e));
}
} else {
skipped.push('Google Drive (belum terhubung)');
}
if(gdriveAccessToken && D.googleSheets){
try{
const ok=await _sheetsSyncInner(true);
if(ok)done.push('Google Sheets'); else skipped.push('Google Sheets (dilewati, lihat notifikasi)');
}catch(e){
console.error('Sync Sheets gagal:',e);
errors.push('Google Sheets: '+_sanitizeBackupError(e));
}
} else {
skipped.push('Google Sheets (belum terhubung)');
}
// S18-Obs4: backup Google Drive yang berhasil tanpa file lokal juga mereset penanda lastBackup (sebelumnya kartu tetap "terlambat"); sumber dicatat di riwayat.
const _backupSource=done.includes('File lokal (JSON)')?'lokal':(done.includes('Google Drive')?'drive':'');
if(_backupSource==='drive'){
D.lastBackup=new Date().toISOString();
const _lbDrive=document.getElementById('lastBackup'); if(_lbDrive)_lbDrive.textContent=new Date().toLocaleDateString('id-ID');
const _bnDrive=document.getElementById('backupBanner'); if(_bnDrive)_bnDrive.classList.add('hidden');
}
if(!errors.length){
// S2313 U-12: pesan ringkas (maks. 1-2 baris) agar tidak menimpa form; detail lengkap tetap ada di riwayat backup.
let msg='✅ Backup berhasil: '+done.join(', ')+'.';
if(skipped.length){
const _belum=skipped.filter(x=>/belum terhubung/.test(x)).map(x=>x.replace(/\s*\(.*\)$/,''));
const _lain=skipped.filter(x=>!/belum terhubung/.test(x));
if(_belum.length)msg+=' '+_belum.join('/')+' belum terhubung.';
if(_lain.length)msg+=' Dilewati: '+_lain.join(', ')+'.';
}
toast(msg,3200);
}else{
let msg='❌ Backup SEBAGIAN gagal. ';
if(done.length)msg+='Berhasil: '+done.join(', ')+'. ';
msg+='Gagal: '+errors.join(' | ');
toast(msg,6000);
}
if(typeof BackupHistoryAPI!=='undefined'){
const status=errors.length?(done.length?'partial':'failed'):'success';
BackupHistoryAPI.recordEntry({type:'full',status,done,skipped,errors,source:_backupSource});
}
// Persist D.lastBackup AND the just-recorded history atomically through the
// existing queued save path. History must be recorded BEFORE save(); otherwise
// the new entry remains only in memory until some later unrelated mutation.
save();
} finally {
_saveGuards['fullBackup']=false;
if(btn){
_scanBtnIdle(btn);
btn.innerHTML=done.includes('File lokal (JSON)')?'<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-backup"/></svg> Backup':(btnOriginal||'<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-alert"/></svg> Backup');
}
}
}
let backupModules={keuangan:true,carnotes:true,shop:true,aset:true,renov:true,pensiunZakat:true,habit:true,lain:true};
function openBackupModal(){
document.getElementById('bPeriode').value='selamanya';
const customRange=document.getElementById('bCustomRange'); if(customRange) customRange.style.display='none';
document.getElementById('bTipe').value='semua';
document.getElementById('bFormat').value='json';
backupModules={keuangan:true,carnotes:true,shop:true,aset:true,renov:true,pensiunZakat:true,habit:true,lain:true};
['bModKeuangan','bModCarnotes','bModShop','bModAset','bModRenov','bModPensiunZakat','bModHabit','bModLain'].forEach(id=>{const el=document.getElementById(id);if(el)el.classList.add('active');});
openModal('backupModal');
}
function toggleBackupModule(mod,el){
backupModules[mod]=!backupModules[mod];
el.classList.toggle('active',backupModules[mod]);
}
function onBackupPeriodeChange(){
const customRange=document.getElementById('bCustomRange'); const periode=document.getElementById('bPeriode'); if(customRange&&periode) customRange.style.display=periode.value==='custom'?'block':'none';
}
function getBackupRange(){
const p=document.getElementById('bPeriode').value;
const now=new Date();
if(p==='hari')return{from:new Date(now.getFullYear(),now.getMonth(),now.getDate()),to:now};
if(p==='bulan')return{from:new Date(now.getFullYear(),now.getMonth(),1),to:now};
if(p==='tahun')return{from:new Date(now.getFullYear(),0,1),to:now};
if(p==='custom'){
const f=document.getElementById('bFrom').value,t=document.getElementById('bTo').value;
return{from:f?new Date(f+'T00:00:00'):new Date(0),to:t?new Date(t+'T23:59:59'):now};
}
return{from:new Date(0),to:now};
}
function _backupLocalISO(date){const n=date instanceof Date?date:new Date(date);return Number.isFinite(n.getTime())?n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0'):'';}
function _backupTodayStr(){return typeof todayStr==='function'?todayStr():_backupLocalISO(new Date());}
function inRange(dateStr,from,to){const d=String(dateStr==null?'':dateStr).slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(d))return false;const f=from instanceof Date?_backupLocalISO(from):String(from||'').slice(0,10);const t=to instanceof Date?_backupLocalISO(to):String(to||'').slice(0,10);return !!f&&!!t&&d>=f&&d<=t;}
function runBackup(){
// S18-BACKUP-03: penjaga lama `!Object.keys(out).length` tidak pernah benar (out selalu berisi schemaVersion/backupCreatedAt),
// sehingga tanpa modul terpilih tetap "berhasil", lastBackup terisi dan riwayat sukses. Periksa backupModules DULU:
// keluar tanpa unduh, tanpa ubah lastBackup, tanpa catat riwayat.
if(!Object.values(backupModules).some(Boolean)){toast('⚠️ Pilih minimal 1 modul');return;}
const{from,to}=getBackupRange();
const tipe=document.getElementById('bTipe').value;
const format=document.getElementById('bFormat').value;
const out={schemaVersion:SCHEMA_VERSION,backupCreatedAt:new Date().toISOString()};
if(backupModules.keuangan){
out.transactions=D.transactions.filter(t=>inRange(t.date,from,to)&&(tipe==='semua'||t.type===tipe));
out.accounts=D.accounts;out.categories=D.categories;out.bills=D.bills;out.targets=D.targets;out.eduFunds=D.eduFunds||[];
out.billsArchive=(D.billsArchive||[]).filter(b=>inRange(b.tanggal||b.nextDue||b.createdAt||new Date().toISOString(),from,to)||true);
// cashProjSnapshots (Sesi kalibrasi-proyeksi-vs-realisasi) — snapshot proyeksi kas
// awal bulan, dipakai getCashProjectionCalibration()/getCashProjectionCalibrationSummary()
// (cash-projection.js). Filter by month/year (bukan field `date` tunggal spt array lain
// di sini) -- snapshot yang bulan/tahunnya jatuh di rentang from..to (dicek via tanggal
// 1 bulan itu) ikut ter-backup, sisanya tidak (custom backup ini scoped by tanggal).
out.cashProjSnapshots=(D.cashProjSnapshots||[]).filter(s=>inRange(_backupLocalISO(new Date(s.year,s.month,1)),from,to));
}
if(backupModules.carnotes){
out.vehicles=D.vehicles;out.sparepartCats=D.sparepartCats;out.partsStock=D.partsStock;
out.bbmLogs=D.bbmLogs.filter(b=>inRange(b.date,from,to));
out.servisLogs=D.servisLogs.filter(s=>inRange(s.date,from,to));
out.jalanLogs=D.jalanLogs.filter(j=>inRange(j.date,from,to));
out.kmLogs=D.kmLogs.filter(k=>inRange(k.date,from,to));
out.simList=D.simList||[];
}
if(backupModules.shop){
out.products=D.products;
out.preorders=Array.isArray(D.preorders)?D.preorders:[];
out.produsen=D.produsen;out.purchaseOrders=Array.isArray(D.purchaseOrders)?D.purchaseOrders:[];out.purchaseQuotes=Array.isArray(D.purchaseQuotes)?D.purchaseQuotes:[];
out.cobekKategori=D.cobekKategori;
out.cobek=D.cobek.filter(c=>inRange(c.date,from,to));
}
if(backupModules.aset){
out.assets=D.assets||[];
out.debts=D.debts||[];
out.piutang=D.piutang||[];
out.wealthSnapshots=(D.wealthSnapshots||[]).filter(s=>inRange(s.date,from,to));
}
if(backupModules.renov){
out.renovProjects=D.renovProjects||[];
out.sewaKios=D.sewaKios||{units:[]};
}
if(backupModules.pensiunZakat){
out.pensiun=D.pensiun||null;
out.finansialFreedom=D.finansialFreedom||null;
out.pajakZakat=D.pajakZakat?{...D.pajakZakat,zakatLog:(D.pajakZakat.zakatLog||[]).filter(z=>inRange(z.tanggal,from,to))}:null;
out.assetAllocation=D.assetAllocation||null;
out.budgetReko=D.budgetReko||null;
}
if(backupModules.habit){
out.wishlist=D.wishlist||[];
out.lifeBalanceSnapshots=(D.lifeBalanceSnapshots||[]).filter(s=>inRange(s.date,from,to));
}
if(backupModules.lain){
// FIX (lihat CHANGELOG): apiKey WAJIB dihapus sebelum diekspor -- dulu D.profile
// ditaruh langsung tanpa disaring, beda sendiri dari buildBackupPayload() yang
// sudah benar menghapusnya. Kalau tidak, API key AI ikut nyangkut di file JSON.
if(D.profile && Object.prototype.hasOwnProperty.call(D.profile,'apiKey')){
out.profile={...D.profile}; delete out.profile.apiKey;
} else {
out.profile=D.profile;
}
out.workDays=D.workDays.filter(w=>inRange(w.date,from,to));
out.catatan={
anak:(D.catatan.anak||[]).filter(c=>inRange(c.date,from,to))
};
out.milestones=D.milestones;
out.nextPulang=D.nextPulang;
out.reminders=D.reminders;
out.budgets=D.budgets;
out.notifSettings=D.notifSettings;
out.archiveHistory=D.archiveHistory||[];
out.lastBackup=D.lastBackup||null;
out.backupHistory=D.backupHistory||[];
// FIX: field berikut sebelumnya TIDAK ikut modul manapun sehingga selalu
// hilang dari backup custom ini (beda dari tombol Backup utama yang pakai
// buildBackupPayload() / {...D} sehingga otomatis lengkap). Ditambahkan di
// sini (modul "lain") supaya kedua jalur backup konsisten cakupannya.
out.refleksi=D.refleksi||{gratitude:[],selfCareLog:{},privateNotes:[]};
out.gajiMingguanHistory=D.gajiMingguanHistory||[];
out.tukangBorHargaMemory=D.tukangBorHargaMemory||{};
out.tukangWorkers=D.tukangWorkers||[];
out.tukangAbsensi=D.tukangAbsensi||[];
out.torsiChecklist=D.torsiChecklist||{};
out.debtStrategy=D.debtStrategy||{method:'avalanche',extra:0};
out.favoritKeys=(typeof getFavoritKeys==='function'?getFavoritKeys():[])||[];
out.dashCardPrefs=D.dashCardPrefs||{};
}
if(!Object.keys(out).length){toast('⚠️ Pilih minimal 1 modul');return;}
out.backupScope=typeof PWAProductionHardening!=='undefined'&&typeof PWAProductionHardening.buildCustomBackupScope==='function'?PWAProductionHardening.buildCustomBackupScope(_backupLocalISO(from),_backupLocalISO(to),tipe,backupModules,document.getElementById('bPeriode').value):{kind:'custom',partial:true,modules:Object.keys(backupModules).filter(k=>backupModules[k]).sort(),periode:document.getElementById('bPeriode').value,transactionType:tipe,range:{from:_backupLocalISO(from),to:_backupLocalISO(to)}};
const dateTag=_backupTodayStr();
if(format==='json'){
const blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});
if(!_downloadBackupBlob(blob,'backup-W-'+dateTag+'.json')){toast('❌ Browser tidak dapat memulai unduhan backup.');return false;}
} else {
const csvParts=[];
// R6 #72: baris baru dan carriage return wajib di-quote agar satu catatan tetap satu record CSV.
const toCSVRow=arr=>arr.map(v=>{v=(v===null||v===undefined)?'':String(v);return /[,"\r\n]/.test(v)?'"'+v.replace(/"/g,'""')+'"':v;}).join(',');
if(out.transactions){
csvParts.push('=== KEUANGAN: TRANSAKSI ===');
csvParts.push(toCSVRow(['Tanggal','Tipe','Kategori','Subkategori','Akun','Jumlah','Keterangan']));
out.transactions.forEach(t=>{
const accName=D.accounts.find(a=>a.id===t.accountId)?.name||'';
csvParts.push(toCSVRow([t.date,t.type==='income'?'Pemasukan':t.type==='transfer_in'?'Transfer Masuk':t.type==='transfer_out'?'Transfer Keluar':'Pengeluaran',t.category,t.subcategory||'',accName,t.amount,t.note||'']));
});
csvParts.push('');
}
if(out.bbmLogs){
csvParts.push('=== CAR NOTES: ISI BBM ===');
csvParts.push(toCSVRow(['Tanggal','Kendaraan','KM','Liter','Harga/Liter','Total Biaya','SPBU','Full Tank','Catatan']));
out.bbmLogs.forEach(b=>{
const vehName=D.vehicles.find(v=>v.id===b.vehicleId)?.name||'';
csvParts.push(toCSVRow([b.date,vehName,b.km,b.liter,b.harga||'',b.cost,b.spbu||'',b.fullTank?'Ya':'Tidak',b.note||'']));
});
csvParts.push('');
csvParts.push('=== CAR NOTES: SERVIS ===');
csvParts.push(toCSVRow(['Tanggal','Kendaraan','Item','KM','Biaya','Catatan','Service ID','Category ID','Master Category ID','Component ID','Action Type','Interval KM','Interval Bulan','Next Due KM','Next Due Date','Next Due Axis','TX Link ID','Idempotency Key']));
out.servisLogs.forEach(s=>{
const vehName=D.vehicles.find(v=>v.id===s.vehicleId)?.name||'';
csvParts.push(toCSVRow([s.date,vehName,s.item,s.km??'',s.cost??0,s.note||'',s.id||'',s.categoryId||'',s.masterCategoryId||'',s.serviceComponentId||'',s.actionType||'',s.intervalKmAtService??'',s.intervalBulanAtService??'',s.nextDueKm??'',s.nextDueDate||'',s.nextDueAxis||'',s.txLinkId||'',s.idempotencyKey||'']));
});
csvParts.push('');
csvParts.push('=== CAR NOTES: PERJALANAN ===');
csvParts.push(toCSVRow(['Tanggal','Kendaraan','Rute','Jarak (KM)','Catatan']));
out.jalanLogs.forEach(j=>{
const vehName=D.vehicles.find(v=>v.id===j.vehicleId)?.name||'';
csvParts.push(toCSVRow([j.date,vehName,j.rute,j.jarak||'',j.note||'']));
});
csvParts.push('');
}
if(out.cobek){
csvParts.push('=== SHOP: TRANSAKSI ===');
csvParts.push(toCSVRow(['Tanggal','Konsumen','No HP','Alamat','Item','Tipe Harga','Subtotal','Diskon','Ongkir','Total','Untung','Catatan']));
out.cobek.forEach(c=>{
if(c.items){
csvParts.push(toCSVRow([c.date,c.customer?.name||'',c.customer?.phone||'',c.customer?.address||'',c.items.map(i=>i.name+' x'+i.qty).join('; '),c.priceType||'',c.subtotal,c.diskon||0,c.ongkir||0,c.total,c.profit,c.note||'']));
} else {
csvParts.push(toCSVRow([c.date,'','','',(c.sets||'')+' set (data lama)','','','','',c.profit,c.profit,c.note||'']));
}
});
csvParts.push('');
csvParts.push('=== SHOP: ETALASE PRODUK ===');
csvParts.push(toCSVRow(['Nama Produk','Stok','Harga Beli','Harga Jual','Harga Reseller','Diskon %']));
(out.products||[]).forEach(p=>csvParts.push(toCSVRow([p.name,p.stock,p.hargaBeli,p.hargaJual,p.hargaReseller||'',p.diskonPersen||0])));
}
if(out.assets){
csvParts.push('=== ASET (BUKU ASET) ===');
csvParts.push(toCSVRow(['Nama','Jenis','Lokasi','Nilai Saat Ini','Modal Investasi','Tanggal Perolehan','Hitung ke Zakat Maal','Kadar Emas (per mil)','Berat Emas (gram)','Harga Emas/gram (Rp)','Jenis Perhiasan','Toko Emas']));
out.assets.forEach(a=>csvParts.push(toCSVRow([a.name,a.jenis||'',a.lokasi||'',a.nilai||0,a.modalInvestasi||'',a.tanggal||'',a.zakatable?'Ya':'Tidak',a.goldKadar||'',a.goldBeratGram||'',a.goldHargaPerGram||'',a.goldJenis||'',a.goldToko||''])));
csvParts.push('');
csvParts.push('=== BUKU UTANG ===');
csvParts.push(toCSVRow(['Pemberi Pinjaman','Sisa Pokok','Bunga %/thn','Cicilan/Bulan','Jatuh Tempo','Lunas','Catatan']));
(out.debts||[]).forEach(d=>csvParts.push(toCSVRow([d.name,d.nilai||0,d.bunga||0,d.cicilanBulanan||'',d.jatuhTempo||'',d.lunas?'Ya':'Tidak',d.catatan||''])));
csvParts.push('');
csvParts.push('=== PIUTANG ===');
csvParts.push(toCSVRow(['Nama Peminjam','Jumlah','Tanggal Pinjam','Jatuh Tempo','Lunas','Catatan']));
(out.piutang||[]).forEach(p=>csvParts.push(toCSVRow([p.name,p.nilai||0,p.tanggal||'',p.jatuhTempo||'',p.lunas?'Ya':'Tidak',p.catatan||''])));
csvParts.push('');
}
if(out.renovProjects){
csvParts.push('=== PROYEK RENOVASI ===');
csvParts.push(toCSVRow(['Nama Proyek','Item','Ukuran/Kebutuhan','Harga','Sudah Dibeli','Tanggal Bayar','Catatan']));
out.renovProjects.forEach(p=>(p.items||[]).forEach(it=>csvParts.push(toCSVRow([p.name,it.name,it.ukuran||'',it.harga||0,it.paid?'Ya':'Belum',it.paidDate||'',it.note||'']))));
csvParts.push('');
}
if(out.pensiun||out.pajakZakat){
csvParts.push('=== DANA PENSIUN & ZAKAT/PAJAK (RINGKASAN) ===');
csvParts.push(toCSVRow(['Target Dana Pensiun','Usia Pensiun','Kontribusi Bulanan','Harga Emas/gram (Zakat)']));
csvParts.push(toCSVRow([out.pensiun?.targetDana||'',out.pensiun?.usiaPensiun||'',out.pensiun?.kontribusiBulanan||'',out.pajakZakat?.hargaEmasPerGram||'']));
csvParts.push('');
if(out.pajakZakat?.zakatLog?.length){
csvParts.push('=== RIWAYAT ZAKAT ===');
csvParts.push(toCSVRow(['Tanggal','Jenis','Jumlah']));
out.pajakZakat.zakatLog.forEach(z=>csvParts.push(toCSVRow([z.tanggal,z.jenis,z.jumlah])));
csvParts.push('');
}
}
if(out.wishlist){
csvParts.push('=== PRIORITAS BELANJA (WISHLIST) ===');
csvParts.push(toCSVRow(['Nama Barang','Harga','Kategori','Urgensi','Sudah Dibeli']));
(out.wishlist||[]).forEach(w=>csvParts.push(toCSVRow([w.name,w.price||0,w.cat||'',w.urgensi||'',w.bought?'Ya':'Belum'])));
csvParts.push('');
}
if(out.workDays){
csvParts.push('');
csvParts.push('=== GAJI / ABSENSI HARIAN ===');
csvParts.push(toCSVRow(['Tanggal','Jenis','Masuk','Pulang','Istirahat(menit)','Total Jam','Jam Lembur','Gaji Pokok/Borongan','Lembur','Total','Catatan Borongan']));
out.workDays.forEach(w=>csvParts.push(toCSVRow([w.date,w.jenis||'',w.masuk||'',w.pulang||'',w.istirahatMin??'',w.totalJam??'',w.jamLembur??'',w.pokok??'',w.lembur??'',w.total??'',w.borNote||''])));
csvParts.push('');
csvParts.push('=== PROFIL & GAJI POKOK ===');
csvParts.push(toCSVRow(['Nama','Gaji Pokok/Hari','Kiriman']));
if(out.profile)csvParts.push(toCSVRow([out.profile.nama||'',out.profile.gajiPokok||'',out.profile.kiriman||'']));
}
if(out.catatan){
csvParts.push('');
csvParts.push('=== CATATAN ANAK ===');
csvParts.push(toCSVRow(['Tanggal','Catatan']));
(out.catatan.anak||[]).forEach(c=>csvParts.push(toCSVRow([c.date,c.text||''])));
}
const blob=new Blob([csvParts.join('\n')],{type:'text/csv'});
if(!_downloadBackupBlob(blob,'backup-W-'+dateTag+'.csv')){toast('❌ Browser tidak dapat memulai unduhan backup.');return false;}
}
// A scoped export is not a full recovery point: keep lastBackup and its warning intact.
if(typeof BackupHistoryAPI!=='undefined')BackupHistoryAPI.recordEntry({type:'custom',status:'success',done:['Backup custom parsial ('+format+')']});
save();
closeModal('backupModal');
toast('✅ Backup parsial berhasil di-download. Backup penuh tetap perlu dibuat untuk pemulihan seluruh data.');
}
// P23 — Service import/restore odometer integrity.
// S1875: content-based dedupe for JSON Car Notes service imports.
// Identity fields are intentionally excluded because repeated exports/imports
// may regenerate id/idempotencyKey while preserving the same service event.
function _serviceImportFingerprint(s){
  if(!s||typeof s!=='object')return null;
  const omit=new Set(['id','idempotencyKey','createdAt','updatedAt']);
  const normalize=v=>{
    if(Array.isArray(v))return v.map(normalize);
    if(v&&typeof v==='object'){
      const out={};
      Object.keys(v).sort().forEach(k=>{if(!omit.has(k))out[k]=normalize(v[k]);});
      return out;
    }
    return v;
  };
  return JSON.stringify(normalize(s));
}
// Kunci identitas BBM untuk dedupe import: kendaraan+tanggal+KM+liter+biaya. Sengaja TIDAK memuat
// id/accountId/note/spbu supaya import ulang file yang sama tetap terdeteksi walau urutan akun berubah.
function _bbmImportKey(b){
  if(!b||typeof b!=='object')return null;
  const km=Number(b.km),liter=Number(b.liter),cost=Number(b.cost);
  const date=String(b.date||'').slice(0,10);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(km)||km<=0||!Number.isFinite(liter)||liter<=0)return null;
  return [String(b.vehicleId||''),date,km,Math.round(liter*100)/100,Math.round(Number.isFinite(cost)?cost:0)].join('|');
}
function _contentImportFingerprint(value, omitKeys){
  if(!value||typeof value!=='object')return null;
  const omit=new Set(omitKeys||['id','createdAt','updatedAt','importedAt']);
  const normalize=v=>{
    if(Array.isArray(v))return v.map(normalize);
    if(v&&typeof v==='object'){
      const out={};Object.keys(v).sort().forEach(k=>{if(!omit.has(k))out[k]=normalize(v[k]);});return out;
    }
    return v;
  };
  return JSON.stringify(normalize(value));
}

function validateServiceOdometerImportIntegrity(candidateLogs){
const logs=Array.isArray(candidateLogs)?candidateLogs:[];
if(!logs.length)return{ok:true,checked:0,invalid:[]};
if(typeof Servis==='undefined'||!Servis||typeof Servis.validateServiceOdometer!=='function')return{ok:true,checked:0,invalid:[],skipped:true};
const original=Array.isArray(D.servisLogs)?D.servisLogs:[];D.servisLogs=original.concat(logs);const invalid=[];
try{logs.forEach(s=>{if(!s||s.km==null||s.km==='')return;const r=Servis.validateServiceOdometer({vehicleId:s.vehicleId||null,km:s.km,date:s.date,excludeId:s.id});if(!r.ok)invalid.push({id:s.id||null,vehicleId:s.vehicleId||null,code:r.code,message:r.message});});}finally{D.servisLogs=original;}
return{ok:invalid.length===0,checked:logs.filter(s=>s&&s.km!=null&&s.km!=='').length,invalid};
}

// P11 — Restore/Backup service integrity reconciliation.
// Full restore mengganti D.servisLogs + D.transactions sekaligus. Backup lama /
// partial data dapat membawa linkage satu arah (txLinkId tanpa servisLinkId, atau
// sebaliknya). Rekonsiliasi ini TIDAK membuat transaksi baru, TIDAK menghapus
// histori, dan TIDAK memutar ulang pemakaian stok — restore harus idempotent.
// Ia hanya memperbaiki referensi dua arah yang bisa dibuktikan dari data yang ada
// dan melengkapi snapshot next-due yang memang belum pernah tersimpan.
function reconcileRestoredServiceIntegrity(){
const logs=Array.isArray(D.servisLogs)?D.servisLogs:[];
const txs=Array.isArray(D.transactions)?D.transactions:[];
const txById=new Map(txs.filter(t=>t&&t.id).map(t=>[t.id,t]));
const logById=new Map(logs.filter(s=>s&&s.id).map(s=>[s.id,s]));
const txsByServis=new Map();
txs.forEach(t=>{
  if(!t||!t.servisLinkId)return;
  if(!txsByServis.has(t.servisLinkId))txsByServis.set(t.servisLinkId,[]);
  txsByServis.get(t.servisLinkId).push(t);
});
const stats={linked:0,backlinked:0,clearedServiceLinks:0,clearedTxLinks:0,snapshots:0,conflicts:0};
logs.forEach(s=>{
  if(!s||!s.id)return;
  let linkedTx=s.txLinkId?txById.get(s.txLinkId):null;
  if(linkedTx&&s.vehicleId&&linkedTx.vehicleId&&s.vehicleId!==linkedTx.vehicleId){s.txLinkId=null;linkedTx=null;stats.clearedServiceLinks++;stats.conflicts++;}
  const reverse=(txsByServis.get(s.id)||[]).filter(t=>!s.vehicleId||!t.vehicleId||t.vehicleId===s.vehicleId);
  if(linkedTx){
    if(!linkedTx.servisLinkId){linkedTx.servisLinkId=s.id;stats.backlinked++;}
    else if(linkedTx.servisLinkId!==s.id){
      // Jangan rebut transaksi yang sudah menunjuk servis valid lain.
      s.txLinkId=null; linkedTx=null; stats.clearedServiceLinks++; stats.conflicts++;
    }
  }else if(s.txLinkId){
    if(reverse.length===1){s.txLinkId=reverse[0].id;linkedTx=reverse[0];stats.linked++;}
    else {s.txLinkId=null;stats.clearedServiceLinks++;if(reverse.length>1)stats.conflicts++;}
  }else if(reverse.length===1){
    s.txLinkId=reverse[0].id;linkedTx=reverse[0];stats.linked++;
  }else if(reverse.length>1){stats.conflicts++;}

  // Snapshot historis hanya dibackfill bila field canonical belum ada sama sekali.
  // Snapshot lama yang sudah tersimpan tidak pernah ditimpa oleh interval master baru.
  const missingSnapshot=s.nextDueAxis==null;
  if(missingSnapshot&&typeof buildServiceNextDueSnapshot==='function'){
    const vehicleId=s.vehicleId||null;
    const catId=typeof canonicalServisCategoryId==='function'
      ?canonicalServisCategoryId(s.item||'Servis',vehicleId,s.categoryId||null)
      :(s.categoryId||null);
    const cat=(D.sparepartCats||[]).find(c=>c&&c.id===catId);
    if(cat){
      const snap=buildServiceNextDueSnapshot({vehicleId,cat,serviceKm:s.km,serviceDate:s.date,actionType:s.actionType||null});
      if(snap){
        if(s.categoryId==null)s.categoryId=catId;
        s.intervalKmAtService=s.intervalKmAtService??snap.intervalKmAtService??null;
        s.intervalBulanAtService=s.intervalBulanAtService??snap.intervalBulanAtService??null;
        s.nextDueKm=s.nextDueKm??snap.nextDueKm??null;
        s.nextDueDate=s.nextDueDate||snap.nextDueDate||null;
        s.nextDueAxis=snap.nextDueAxis||'none';
        stats.snapshots++;
      }
    }
  }
});

// Bersihkan linkage Finance yang menunjuk servis yang memang tidak ada.
// Bila service ada, service.txLinkId adalah authority; transaksi duplikat tidak
// boleh ikut mengklaim service yang sama.
txs.forEach(t=>{
  if(!t||!t.servisLinkId)return;
  const s=logById.get(t.servisLinkId);
  if(!s){t.servisLinkId=null;stats.clearedTxLinks++;return;}
  if(s.vehicleId&&t.vehicleId&&s.vehicleId!==t.vehicleId){t.servisLinkId=null;stats.clearedTxLinks++;stats.conflicts++;return;}
  if(!s.txLinkId){s.txLinkId=t.id;stats.linked++;return;}
  if(s.txLinkId!==t.id){t.servisLinkId=null;stats.clearedTxLinks++;stats.conflicts++;}
});
return stats;
}

function clearS2013RestoreDiagnostic(){
  try{localStorage.removeItem('kw_restore_diagnostic_s2013');}catch(_e){void _e;}
  try{if(typeof window!=='undefined')delete window.__S2013_RESTORE_DIAGNOSTIC;}catch(_e){void _e;}
}
function copyS2013RestoreDiagnostic(){
  let detail=null;
  try{detail=window.__S2013_RESTORE_DIAGNOSTIC||JSON.parse(localStorage.getItem('kw_restore_diagnostic_s2013')||'null');}catch(_e){void _e;}
  if(!detail)return Promise.resolve(false);
  const text=JSON.stringify(detail,null,2);
  try{if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function')return navigator.clipboard.writeText(text).then(()=>true).catch(()=>false);}catch(_e){void _e;}
  return Promise.resolve(false);
}
function downloadS2013RestoreDiagnostic(){
  let detail=null;
  try{detail=window.__S2013_RESTORE_DIAGNOSTIC||JSON.parse(localStorage.getItem('kw_restore_diagnostic_s2013')||'null');}catch(_e){void _e;}
  if(!detail)return false;
  const blob=new Blob([JSON.stringify(detail,null,2)],{type:'application/json'});
  if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.downloadBlob==='function')return PWAProductionHardening.downloadBlob(blob,'restore-diagnostic.json');
  try{const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='restore-diagnostic.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),0);return true;}catch(_e){return false;}
}
// S2816 (B5): perapian ID kategori saat restore tidak boleh senyap. Hanya ID/referensi yang berubah, nominal tidak.
function _restoreIdTidyNote(){
let cats=0,txs=0,svc=0,ledgerNote='';try{const lg=window.__kwRestoreLedgerReset;window.__kwRestoreLedgerReset=[];if(Array.isArray(lg)&&lg.length)ledgerNote=' ℹ️ Ledger yang tidak ada di backup dikosongkan (tidak menunjuk transaksi lama): '+lg.join(', ')+'.';}catch(_e){void _e;}
try{if(typeof FinanceCategorySOT!=='undefined'&&FinanceCategorySOT&&typeof FinanceCategorySOT.takeMergeStats==='function'){const st=FinanceCategorySOT.takeMergeStats();cats=st.categories||0;txs=st.transactions||0;}}catch(_e){void _e;}
try{svc=Number(window.__kwRestoreSvcRefRemap)||0;window.__kwRestoreSvcRefRemap=0;}catch(_e){void _e;}
if(!cats&&!txs&&!svc)return ledgerNote;
const parts=[cats?cats+' kategori ganda':'',txs?txs+' transaksi':'',svc?svc+' referensi servis':''].filter(Boolean).join(', ');
return ' ℹ️ ID kategori dirapikan ('+parts+'); nominal tidak berubah.'+ledgerNote;
}
// S2832 (audit R-05): backup PARSIAL (hanya transaksi ATAU hanya Renovasi) di-merge dangkal -> sisi yang tidak ada di backup memakai data SAAT INI,
// tautan Renovasi<->transaksi bisa tidak cocok. True = restore perlu konfirmasi pengguna dulu.
function _restoreRenovPartialRisk(imp,cur){
if(!imp||!cur)return false;
const impTx=Array.isArray(imp.transactions),impRenov=Array.isArray(imp.renovProjects);
if(impTx===impRenov)return false;
if(impTx&&!impRenov)return Array.isArray(cur.renovProjects)&&cur.renovProjects.length>0;
return Array.isArray(cur.transactions)&&cur.transactions.length>0;
}
// S2832 (audit R-06): relasi Renovasi<->transaksi pasca-restore (pembayaran tanpa transaksi / proyek hilang). Hanya LAPOR, tidak mengubah data
// (backup lama bisa sudah memuat yatim; menolak restore justru mengunci pemulihan).
function _restoreRenovRelationIssues(){
if(typeof renovMarkerAudit!=='function')return[];
try{return renovMarkerAudit().filter(x=>x&&(x.kind==='payment-yatim'||x.kind==='proyek-hilang'));}catch(_e){return[];}
}
// Fase 5: pemeriksaan ledger laba proyek klien pasca-restore (hanya melapor, tidak menolak/mengubah).
function _restoreRenovLedgerIssues(){
if(typeof renovLedgerIssues!=='function')return[];
try{return (D.renovProjects||[]).filter(p=>p&&Array.isArray(p.labaLedger)&&p.labaLedger.length).map(p=>({id:p.id,nama:p.name,masalah:renovLedgerIssues(p)})).filter(x=>x.masalah.length);}catch(_e){return[];}
}
// S2833 (audit R-04): tandai restore aktif (dibaca pembaruan harian akun) dan SELALU dilepas, apa pun jalur keluarnya.
async function applyRestoredData(imp){
const _prevActive=(typeof window!=='undefined'&&window)?window.__kwRestoreActive:undefined;
try{if(typeof window!=='undefined'&&window)window.__kwRestoreActive=true;}catch(_e){void _e;}let _restoreOk=false;const _rpSid=typeof restoreProgressEnter==='function'?restoreProgressEnter():null;/* S3295: penanda tahap + kunci (restore-progress.js) */
try{const _r=await _applyRestoredDataCore(imp);_restoreOk=_r===true;if(typeof scheduleShopDemandLoad==='function'){try{scheduleShopDemandLoad();}catch(e){void e;}}return _r;}
finally{try{if(typeof window!=='undefined'&&window)window.__kwRestoreActive=_prevActive===true;}catch(_e){void _e;}if(typeof restoreProgressLeave==='function')restoreProgressLeave(_restoreOk,_rpSid);}
}
async function _applyRestoredDataCore(imp){
// init() belongs to the lazily-loaded diagnostic harness; load it explicitly before use.
async function _restoreEnsureInit(){
  if(typeof init==='function')return init();
  if(typeof ensureSelfTest==='function')await ensureSelfTest();
  if(typeof init!=='function')throw new Error('RESTORE_INIT_UNAVAILABLE');
  return init();
}
// S2013 DIAGNOSTIC: preserve the exact restore stage/error before rollback
// converts the native Error into the generic UI "Error {}" representation.
try{localStorage.removeItem('kw_restore_diagnostic_s2013');}catch(_e){void _e;}
let __s2013Stage='start';
clearS2013RestoreDiagnostic();
try{if(typeof FinanceCategorySOT!=='undefined'&&FinanceCategorySOT&&typeof FinanceCategorySOT.takeMergeStats==='function')FinanceCategorySOT.takeMergeStats();window.__kwRestoreSvcRefRemap=0;}catch(_e){void _e;}
const __s2013Diag={startedAt:new Date().toISOString(),stage:__s2013Stage};
const __s2013SetStage=(stage)=>{__s2013Stage=stage;__s2013Diag.stage=stage;__s2013Diag.updatedAt=new Date().toISOString();if(typeof restoreProgressMark==='function')restoreProgressMark(stage);/* S3295 */};
const __s2013SerializeError=(e)=>({
  name:e&&e.name||'Error',
  message:e&&e.message?String(e.message):String(e??''),
  code:e&&e.code!=null?String(e.code):null,
  stack:e&&e.stack?String(e.stack):null,
  string:String(e??'')
});
const __s2013Fail=(e)=>{
  const detail={...__s2013Diag,stage:__s2013Stage,error:__s2013SerializeError(e),
    hasImp:!!imp,servisLogs:imp&&Array.isArray(imp.servisLogs)?imp.servisLogs.length:null};
  try{window.__S2013_RESTORE_DIAGNOSTIC=detail;}catch(_){void _;}
  try{safeSetItem('kw_restore_diagnostic_s2013',JSON.stringify(detail));}catch(_){void _;}
  console.error('S2013 RESTORE DIAGNOSTIC',detail,e);
  return detail;
};
__s2013SetStage('shape-validation');
const _shape=_validateRestoreShape(imp);
if(!_shape.ok){await showAlertModal('File backup ditolak: '+_shape.msg,{icon:'❌',title:'Backup Tidak Valid'});return false;}
if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.verifyBackupPayload==='function'){const _integrity=await PWAProductionHardening.verifyBackupPayload(imp);if(!_integrity.ok){await showAlertModal('File backup ditolak: '+_integrity.msg,{icon:'❌',title:'Integritas Backup Gagal'});return false;}}
const _partialMeta=imp.backupScope||imp._backupScope;const _legacyCreated=typeof imp.backupCreatedAt==='string'&&Number.isFinite(Date.parse(imp.backupCreatedAt));const _legacyCore=['transactions','accounts','products','vehicles'].every(k=>Array.isArray(imp[k]));const _isPartial=typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.isPartialBackupPayload==='function'?PWAProductionHardening.isPartialBackupPayload(imp):!!(_partialMeta&&_partialMeta.partial===true)||(_legacyCreated&&!_legacyCore);
if(_isPartial){
await showAlertModal('File ini adalah backup parsial/kustom. Restore dibatalkan agar data yang tidak tercakup (terutama transaksi dan saldo) tidak terhapus. Gunakan Backup Penuh untuk pemulihan seluruh data.',{icon:'⚠️',title:'Backup Parsial Tidak Dapat Direstore'});
return false;
}
// R20 T10: checksum/partial checks use original bytes; clean markers before merge.
imp={...imp};delete imp.backupCreatedAt;delete imp.backupScope;delete imp._backupScope;
__s2013SetStage('backup-shape-known-keys');
const knownKeys=['transactions','accounts','categories','bills','vehicles','products','cobek','catatan','workDays','profile','targets','eduFunds','sewaKios','preorders'];
if(!knownKeys.some(k=>imp[k]!==undefined)){await showAlertModal('File ini sepertinya bukan file backup aplikasi ini. Restore dibatalkan.',{icon:'❌',title:'Backup Tidak Valid'});return false;}
__s2013SetStage('partial-renov-check');
if(_restoreRenovPartialRisk(imp,D)){
const _lanjutParsial=await askConfirm('⚠️ Backup ini hanya memuat salah satu dari Transaksi atau Proyek Renovasi. Bagian yang tidak ada di backup dipertahankan dari data SAAT INI, sehingga tautan Renovasi ke transaksi bisa tidak cocok.\n\nTetap lanjutkan restore?',{title:'Backup Tidak Lengkap',okText:'Ya, Tetap Restore'});
if(!_lanjutParsial)return false;
}
__s2013SetStage('backup-version');
const backupVersion=imp.schemaVersion||0;
if(backupVersion>SCHEMA_VERSION){
const lanjut=await askConfirm('⚠️ File backup ini dibuat dari versi aplikasi yang LEBIH BARU dari yang sedang dipakai sekarang. Me-restore-nya mungkin membuat sebagian data tidak terbaca dengan benar.\n\nTetap lanjutkan restore?',{title:'Versi Backup Lebih Baru',okText:'Ya, Tetap Restore'});
if(!lanjut)return false;
}
let snapJson;
try{
if(D.profile && Object.prototype.hasOwnProperty.call(D.profile,'apiKey')){
const profileNoKey={...D.profile}; delete profileNoKey.apiKey;
snapJson=JSON.stringify({...D,profile:profileNoKey});
} else {
snapJson=JSON.stringify(D);
}
safeSetItem('kw_v4_prerestore',snapJson);
}catch(e){console.error('Gagal simpan snapshot pengaman:',e);}
__s2013SetStage('snapshot-current-data');
const prevD=JSON.parse(JSON.stringify(D));
// V24 G10: snapshot every external IndexedDB domain before restore. D itself
// can be rolled back synchronously, but the auxiliary stores need their own
// compensating rollback if a later store write fails.
let _prevLifeosStore,_prevEieStore,_prevVehicleCatalogStore,_prevHondaPdfImportStore,_prevAiEventOutbox,_prevServiceEventOutbox,_prevFinanceEventOutbox;
__s2013SetStage('snapshot-auxiliary-idb');
if(typeof ServiceEventOutbox!=='undefined'&&ServiceEventOutbox&&typeof ServiceEventOutbox.flushPersistence==='function'){
  try{await ServiceEventOutbox.flushPersistence();}catch(_serviceRestoreFlushErr){await showAlertModal('Snapshot service recovery journal gagal stabil. Restore dibatalkan agar tidak terjadi restore parsial.',{icon:'❌',title:'Restore Dibatalkan'});return false;}
}
if(typeof aiEventOutboxFlush==='function'){try{await aiEventOutboxFlush();}catch(_aiRestoreFlushErr){await showAlertModal('Snapshot AI recovery journal gagal stabil. Restore dibatalkan agar tidak terjadi restore parsial.',{icon:'❌',title:'Restore Dibatalkan'});return false;}}
try{
  _prevLifeosStore=await IDBStore.get('lifeos:store');
  _prevEieStore=await IDBStore.get('eie:store');
  _prevVehicleCatalogStore=await IDBStore.get('vehicle-catalog:store');
  _prevHondaPdfImportStore=await IDBStore.get('honda-pdf-import:store');
  _prevAiEventOutbox=typeof aiEventOutboxSnapshot==='function'?await aiEventOutboxSnapshot():await IDBStore.get('ai:event-outbox:v1');
  _prevServiceEventOutbox=await IDBStore.get('service-event-outbox:v1');
  _prevFinanceEventOutbox=await IDBStore.get('kw_finance_event_outbox_v1');
}catch(_idbSnapshotErr){
  console.error('V24: gagal mengambil snapshot auxiliary IndexedDB sebelum restore',_idbSnapshotErr);
  await showAlertModal('Snapshot keamanan database tambahan gagal dibuat. Restore dibatalkan agar tidak terjadi restore parsial.',{icon:'❌',title:'Restore Dibatalkan'});
  return false;
}
// BUGFIX-INTEGRASI: `_lifeosStore`/`_eieStore` (lihat buildBackupPayload())
// adalah titipan data IndexedDB, BUKAN properti D — disimpan dulu sebelum
// merge, lalu dihapus dari D supaya tidak nyangkut sbg field liar di D.
__s2013SetStage('prepare-restored-auxiliary-idb');
const _restoredLifeosStore=imp._lifeosStore;
const _restoredEieStore=imp._eieStore;
// Vehicle Catalog (Milestone 0 Phase 1) — titipan sama seperti
// _lifeosStore/_eieStore di atas, BUKAN properti D.
const _restoredVehicleCatalogStore=imp._vehicleCatalogStore;
// Honda PDF Import (Tahap 7D-1) — titipan sama seperti
// _lifeosStore/_eieStore/_vehicleCatalogStore di atas, BUKAN properti D.
const _restoredHondaPdfImportStore=imp._hondaPdfImportStore;
const _restoredAiEventOutbox=imp._aiEventOutbox;
const _restoredServiceEventOutbox=imp._serviceEventOutbox;
const _restoredFinanceEventOutbox=imp._financeEventOutbox;
__s2013SetStage('merge-backup-into-state');try{const _stale=typeof restoreStaleLedgerKeys==='function'?restoreStaleLedgerKeys(imp,D):[];_stale.forEach(k=>{imp[k]=[];});window.__kwRestoreLedgerReset=_stale;}catch(_e){void _e;}/* S3186 (T5): ledger tanpa padanan di backup dikosongkan sebelum merge dangkal */
try{
const _kwApiKeyKeep=(D&&D.profile&&D.profile.apiKey)||'';D={...D,...imp};if(_kwApiKeyKeep&&D.profile&&!D.profile.apiKey)D.profile={...D.profile,apiKey:_kwApiKeyKeep};/* S3196: backup/Sheets tanpa apiKey menghapus key AI dari memori; key aktif dibawa lagi (tetap tidak ikut tersimpan: semua jalur tulis membuang apiKey) */
delete D._integrity;
delete D._lifeosStore;
delete D._eieStore;
delete D._hondaPdfImportStore;
delete D._aiEventOutbox;
delete D._serviceEventOutbox;
delete D._financeEventOutbox;
__s2013SetStage('apply-restored-data-migrations');
applyRestoredDataMigrations();
// BUGFIX (audit backup, lanjutan toVersion:8 dedupe): D._vehicleCatalogStore
// SENGAJA belum dihapus di sini (beda dari _lifeosStore/_eieStore/
// _hondaPdfImportStore di atas) -- DATA_MIGRATIONS[toVersion:9] butuh baca
// d._vehicleCatalogStore.items utk backfill D.partsStock[].vehicleId yang
// kosong (part hasil scan katalog dari SEBELUM fix SOT vehicleId). Dihapus
// SETELAH migrasi selesai di bawah, supaya tidak nyangkut sbg field liar di
// D permanen (pola sama persis 3 store lain, cuma titik hapusnya digeser).
__s2013SetStage('run-data-migrations');
runDataMigrations(backupVersion);
// P13: normalize legacy service logs after all schema migrations so old
// records receive canonical category/component + next-due/idempotency fields
// without overwriting existing snapshots or replaying Finance/stock effects.
__s2013SetStage('normalize-legacy-service-logs');
if(typeof normalizeLegacyServiceLogs==='function')normalizeLegacyServiceLogs();
__s2013SetStage('service-history-sot-normalizer');
if(typeof ServiceHistorySOTNormalizer!=='undefined'&&ServiceHistorySOTNormalizer&&typeof ServiceHistorySOTNormalizer.apply==='function')ServiceHistorySOTNormalizer.apply();
// S2451: restore/import is a hard SOT boundary. Reconcile Car Notes category/component
// identity and vehicle-scoped category references before any durable write.
__s2013SetStage('category-component-sot-reconciliation');
if(typeof ServiceCategoryRestoreReconcilerS2451!=='undefined'&&ServiceCategoryRestoreReconcilerS2451&&typeof ServiceCategoryRestoreReconcilerS2451.reconcile==='function'){
  const _catRestore=ServiceCategoryRestoreReconcilerS2451.reconcile(D);
  __s2013Diag.categoryComponentReconciliation=_catRestore;
  try{window.__kwRestoreSvcRefRemap=(_catRestore.changed||[]).length;}catch(_e){void _e;}
  if(!_catRestore.ok){
    const _catCodes=[...new Set((_catRestore.issues||[]).map(x=>x&&x.code).filter(Boolean))].slice(0,8).join(', ');
    throw new Error('Restore dibatalkan: integritas kategori/komponen Car Notes tidak konsisten ('+(_catRestore.issues||[]).length+' issue'+(_catCodes?'; '+_catCodes:'')+').');
  }
}
__s2013SetStage('remove-temporary-vehicle-catalog');
delete D._vehicleCatalogStore;
// P11: setelah seluruh migration selesai, rapikan linkage servis↔Finance dan
// backfill snapshot lama sebelum data persisten disimpan / UI di-init.
__s2013SetStage('reconcile-service-integrity');
const _serviceRestoreIntegrity=reconcileRestoredServiceIntegrity();
if(_serviceRestoreIntegrity.conflicts||_serviceRestoreIntegrity.clearedServiceLinks||_serviceRestoreIntegrity.clearedTxLinks){
console.warn('Restore service integrity reconciled:',_serviceRestoreIntegrity);
}
__s2013SetStage('odometer-validation');
const _p23RestoreValidation=validateServiceOdometerImportIntegrity(D.servisLogs||[]);
try{window.__S2014_ODOMETER_DIAGNOSTIC={checked:_p23RestoreValidation.checked||0,invalidCount:Array.isArray(_p23RestoreValidation.invalid)?_p23RestoreValidation.invalid.length:0,invalid:Array.isArray(_p23RestoreValidation.invalid)?_p23RestoreValidation.invalid.slice(0,100):[],skipped:!!_p23RestoreValidation.skipped,at:new Date().toISOString()};}catch(_s2014diag){ /* diagnostic storage may be unavailable */ }
if(!_p23RestoreValidation.ok)throw new Error('Restore dibatalkan: integritas odometer servis tidak valid ('+_p23RestoreValidation.invalid.length+' record).');
// V37: ownership conflicts are a restore-invalid state; never guess an owner.
__s2013SetStage('ownership-validation');
if(typeof getServiceFinanceOwnershipIntegrity==='function'){const _own=getServiceFinanceOwnershipIntegrity();if(_own&&_own.issues&&_own.issues.length)throw new Error('Restore dibatalkan: konflik ownership servis↔Finance ('+_own.issues.length+' issue).');}
// S2191: restore boundary wajib menolak state Bill/Debt/Piutang yang sudah
// diketahui orphan/reciprocal-mismatch setelah seluruh migration selesai.
// Reconciler bersifat read-only; rollback outer restore akan mengembalikan D
// dan auxiliary stores bila validasi ini gagal.
__s2013SetStage('bill-debt-piutang-reconciliation');
if(typeof BillDebtPiutangReconciler!=='undefined'&&BillDebtPiutangReconciler&&typeof BillDebtPiutangReconciler.reconcile==='function'){
  const _bdpRestoreCheck=BillDebtPiutangReconciler.reconcile(D);
  if(_bdpRestoreCheck&&!_bdpRestoreCheck.ok){
    const _codes=[...new Set((_bdpRestoreCheck.issues||[]).map(x=>x&&x.code).filter(Boolean))].slice(0,8).join(', ');
    throw new Error('Restore dibatalkan: integritas Bill/Debt/Piutang tidak konsisten ('+(_bdpRestoreCheck.issues||[]).length+' issue'+(_codes?'; '+_codes:'')+').');
  }
}
if(typeof _saveStateVersion!=='undefined'){_saveStateVersion++;_saveSnapshotVersion=-1;_saveSnapshotJson=null;}
__s2013SetStage('finance-category-sot-reconciliation');
// S2509: reconcile only deterministic historical Finance taxonomy aliases before
// crossing the fail-closed FinanceTxSOT restore boundary. Unknown categories
// remain unresolved and abort the restore rather than being guessed.
if(typeof FinanceCategorySOT!=='undefined'&&FinanceCategorySOT&&typeof FinanceCategorySOT.reconcileLegacyTransactionTaxonomy==='function'&&Array.isArray(D.transactions)){
  const _legacyFinanceTax=FinanceCategorySOT.reconcileLegacyTransactionTaxonomy(D.transactions);
  if(!_legacyFinanceTax.ok){
    const _legacyCodes=[...new Set((_legacyFinanceTax.issues||[]).map(x=>x&&x.code).filter(Boolean))].slice(0,8).join(', ');
    throw new Error('Restore dibatalkan: taxonomy Finance legacy tidak dapat direkonsiliasi ('+(_legacyFinanceTax.issues||[]).length+' issue'+(_legacyCodes?'; '+_legacyCodes:'')+').');
  }
}
// S2487: restore is a canonical Finance transaction boundary. A backup may
// contain legacy category/subcategory names, while a newer backup may already
// contain canonical IDs. Re-run the transaction snapshot through FinanceTxSOT
// only after the restored taxonomy has been loaded, so IDs resolve against the
// restored FinanceCategorySOT and no second taxonomy is created.
if(Array.isArray(D.transactions)){
  if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT||typeof FinanceTxSOT.replaceSnapshot!=='function'){
    throw new Error('FINANCE_TX_SOT_REQUIRED');
  }
  FinanceTxSOT.replaceSnapshot(D.transactions);
}
// S2816 (B8): cache saldo akun/total saldo tidak ikut diinvalidasi saat restore -> header Proyeksi Kas sempat "Rp 0" dan saldo mesin != kartu.
if(typeof invalidateAccBalCache==='function')invalidateAccBalCache();
// Rekonsiliasi taksonomi di atas memutasi D setelah invalidasi pertama -> invalidasi lagi sebelum persist atomik.
if(typeof _saveStateVersion!=='undefined'){_saveStateVersion++;_saveSnapshotVersion=-1;_saveSnapshotJson=null;}
__s2013SetStage('atomic-restore-persist');
let _restorePersistJson;
if(D.profile&&Object.prototype.hasOwnProperty.call(D.profile,'apiKey')){const _profileNoKey={...D.profile};delete _profileNoKey.apiKey;_restorePersistJson=JSON.stringify({...D,profile:_profileNoKey});}
else _restorePersistJson=JSON.stringify(D);
const _restoreAuxEntries=[];
if(_restoredLifeosStore!==undefined)_restoreAuxEntries.push(['lifeos:store',_restoredLifeosStore]);
if(_restoredEieStore!==undefined)_restoreAuxEntries.push(['eie:store',_restoredEieStore]);
if(_restoredVehicleCatalogStore!==undefined)_restoreAuxEntries.push(['vehicle-catalog:store',_restoredVehicleCatalogStore]);
if(_restoredHondaPdfImportStore!==undefined)_restoreAuxEntries.push(['honda-pdf-import:store',_restoredHondaPdfImportStore]);
if(_restoredAiEventOutbox!==undefined)_restoreAuxEntries.push(['ai:event-outbox:v1',_restoredAiEventOutbox]);
if(_restoredServiceEventOutbox!==undefined)_restoreAuxEntries.push(['service-event-outbox:v1',_restoredServiceEventOutbox]);
if(_restoredFinanceEventOutbox!==undefined)_restoreAuxEntries.push(['kw_finance_event_outbox_v1',_restoredFinanceEventOutbox]);
if(typeof _persistAtomicSnapshotWithAux!=='function')throw new Error('Restore atomic persistence helper tidak tersedia; restore dibatalkan untuk mencegah partial write');
await _persistAtomicSnapshotWithAux(_restorePersistJson,_restoreAuxEntries);
// S2494: the restored AI journal is now durable in IndexedDB. Remove only the
// pre-restore local fallback after the atomic commit succeeds; otherwise the
// next AI read would merge stale pre-restore events back into the restored queue.
if(typeof aiEventOutboxClearFallback==='function')aiEventOutboxClearFallback();
var _restoreAtomicCommitted=true;if(typeof restoreProgressMark==='function')restoreProgressMark('atomic-committed',{committed:true});/* S3295: data sudah durable */
try{if(typeof localStorage!=='undefined')localStorage.setItem('kw_v4',_restorePersistJson);}catch(_lsErr){console.warn('Restore: localStorage fallback gagal',_lsErr);}
if(typeof lifeOSInvalidateCache==='function'&&_restoredLifeosStore!==undefined)lifeOSInvalidateCache();
if(typeof eieInvalidateCache==='function'&&_restoredEieStore!==undefined)eieInvalidateCache();
if(typeof vehicleCatalogInvalidateCache==='function'&&_restoredVehicleCatalogStore!==undefined)vehicleCatalogInvalidateCache();
if(typeof hondaPdfImportInvalidateCache==='function'&&_restoredHondaPdfImportStore!==undefined)hondaPdfImportInvalidateCache();
if(typeof invalidateAccBalCache==='function')invalidateAccBalCache();
__s2013SetStage('init-after-restore');await _restoreEnsureInit();
try{
const _renovIssues=_restoreRenovRelationIssues();
if(_renovIssues.length&&typeof showAlertModal==='function')await showAlertModal('Restore selesai, tetapi '+_renovIssues.length+' relasi Renovasi↔transaksi tidak cocok (pembayaran tanpa transaksi atau proyek hilang). Data TIDAK diubah. Buka proyek terkait di Renovasi untuk memeriksanya.',{icon:'⚠️',title:'Periksa Relasi Renovasi'});
const _ledgerIssues=_restoreRenovLedgerIssues();
if(_ledgerIssues.length&&typeof showAlertModal==='function')await showAlertModal('Restore selesai, tetapi ledger laba '+_ledgerIssues.length+' proyek perlu diperiksa ('+_ledgerIssues.map(x=>String(x.nama||x.id)).join(', ')+'). Data TIDAK diubah; pengakuan/pencairan baru diblokir bila status dana tidak HIJAU.',{icon:'⚠️',title:'Periksa Ledger Laba Proyek'});
}catch(_renovReportErr){console.warn('Restore: laporan relasi Renovasi gagal',_renovReportErr);}
return true;
}catch(e){
const __s2013Detail=__s2013Fail(e);
console.error('Restore gagal, mengembalikan data sebelumnya:',__s2013Detail,e);
if(e&&e.code==='CROSS_TAB_RESTORE_CONFLICT'){
  try{await load();}catch(_reloadErr){console.error('Restore conflict: gagal memuat ulang state durable terbaru',_reloadErr);}
  await showAlertModal('Restore dibatalkan karena data di tab lain berubah lebih dahulu. Data terbaru dipertahankan; silakan ulangi restore setelah memuat ulang.',{icon:'⚠️',title:'Restore Berkonflik'});
  return false;
}
D=prevD;
if(typeof _saveStateVersion!=='undefined'){_saveStateVersion++;_saveSnapshotVersion=-1;_saveSnapshotJson=null;}
try{
  if(typeof _restoreAtomicCommitted!=='undefined'&&_restoreAtomicCommitted&&typeof _persistAtomicSnapshotWithAux==='function'){
    const _rollbackAuxEntries=[];
    if(_restoredLifeosStore!==undefined)_rollbackAuxEntries.push(['lifeos:store',_prevLifeosStore]);
    if(_restoredEieStore!==undefined)_rollbackAuxEntries.push(['eie:store',_prevEieStore]);
    if(_restoredVehicleCatalogStore!==undefined)_rollbackAuxEntries.push(['vehicle-catalog:store',_prevVehicleCatalogStore]);
    if(_restoredHondaPdfImportStore!==undefined)_rollbackAuxEntries.push(['honda-pdf-import:store',_prevHondaPdfImportStore]);
    if(_restoredAiEventOutbox!==undefined)_rollbackAuxEntries.push(['ai:event-outbox:v1',_prevAiEventOutbox]);
    if(_restoredServiceEventOutbox!==undefined)_rollbackAuxEntries.push(['service-event-outbox:v1',_prevServiceEventOutbox]);
    if(_restoredFinanceEventOutbox!==undefined)_rollbackAuxEntries.push(['kw_finance_event_outbox_v1',_prevFinanceEventOutbox]);
    await _persistAtomicSnapshotWithAux(snapJson,_rollbackAuxEntries);
     if(typeof aiEventOutboxClearFallback==='function')aiEventOutboxClearFallback();
  }else{
    saveFlush();
  }
}catch(_atomicRollbackErr){console.error('Restore rollback atomic IndexedDB gagal',_atomicRollbackErr);}
try{await _restoreEnsureInit();}catch(_restoreInitErr){console.error('Restore rollback init gagal; error restore asli dipertahankan',_restoreInitErr);}
await showAlertModal('Restore gagal pada tahap: '+__s2013Stage+'\nError: '+(__s2013Detail.error.message||__s2013Detail.error.string||'Unknown error')+'\n\nData sebelumnya sudah dipulihkan. Detail lengkap tersimpan di window.__S2013_RESTORE_DIAGNOSTIC dan console.',{icon:'❌',title:'Restore Gagal'});
return false;
}
}
function applyRestoredDataMigrations(){
if(!D.categories){if(typeof FinanceCategorySOT==='undefined')throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');FinanceCategorySOT.replaceSnapshot({income:DEFAULT_CATS.income,expense:DEFAULT_CATS.expense});}
if(!D.accounts||!D.accounts.length)AccountAssetCanonicalWriter.replaceAccounts(JSON.parse(JSON.stringify(DEFAULT_ACCOUNTS)));
// Audit #6: sanitasi satu kali -- amount string/NaN/Infinity dari backup edit-manual atau data lama meracuni saldo & laporan.
if(Array.isArray(D.transactions))D.transactions.forEach(function(t){if(!t||typeof t!=='object')return;if(typeof t.amount==='number'&&Number.isFinite(t.amount))return;if(t.amount===undefined||t.amount===null)return;var _n=(typeof t.amount==='string'&&typeof parseAmtStrict==='function')?parseAmtStrict(t.amount):Number(t.amount);t.amount=Number.isFinite(_n)?_n:0;});
if(!D.bills)D.bills=[];
if(!D.billsArchive)D.billsArchive=[];try{/* S3132: batasi riwayat harga investasi */if(typeof Investment!=='undefined'&&Investment&&typeof Investment.sanitizePriceHistory==='function')Investment.sanitizePriceHistory();}catch(_phErr){void _phErr;}
if(!D.vehicles||!D.vehicles.length)D.vehicles=[{id:'veh_1',name:'Vario 125',emoji:'🏍️'}];

if(!D.bbmLogs)D.bbmLogs=[];
if(!D.servisLogs)D.servisLogs=[];
if(!D.jalanLogs)D.jalanLogs=[];
if(!D.kmLogs)D.kmLogs=[];
if(!D.sparepartCats||!D.sparepartCats.length)D.sparepartCats=JSON.parse(JSON.stringify(DEFAULT_SPAREPARTS));
D.sparepartCats.forEach(c=>{if(!c.code)c.code=codeFromName(c.name);});
if(typeof StockCommandSOT!=='undefined'&&StockCommandSOT&&typeof StockCommandSOT.ensureStorage==='function')StockCommandSOT.ensureStorage();else if(!D.partsStock)throw new Error('StockCommandSOT wajib tersedia sebelum inisialisasi stok');
if(!D.workDays)D.workDays=[];
if(!D.catatan)D.catatan={anak:[]};
if(!D.milestones)D.milestones=[false,false,false,false,false];
if(!D.chatHistory)D.chatHistory=[];
if(!D.cobek)D.cobek=[];
if(!D.products)D.products=[];
// Preorder is additive data: preserve it from newer backups and initialize legacy backups safely.
if(!Array.isArray(D.preorders))D.preorders=[];
if(!Array.isArray(D.purchaseOrders))D.purchaseOrders=[];if(!Array.isArray(D.purchaseQuotes))D.purchaseQuotes=[];
if(!D.produsen)D.produsen=[];
if(!D.cobekKategori||!D.cobekKategori.length)D.cobekKategori=JSON.parse(JSON.stringify(DEFAULT_COBEK_KATEGORI));
D.products.forEach(p=>{if(!p.hargaByProdusen)p.hargaByProdusen={};if(p.kategoriId===undefined)p.kategoriId='';if(p.produsenId===undefined)p.produsenId='';});
if(!D.categories.expense.some(c=>c.id==='cat_cbb'||/^bisnis$/i.test(c.name))){
if(typeof FinanceCategorySOT!=='undefined')FinanceCategorySOT.addCategory('expense',{id:'cat_cbb',name:'Bisnis',emoji:'🪨',classification:'BISNIS'});else throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
if(typeof FinanceCategorySOT!=='undefined'){const _bc=FinanceCategorySOT.findById('expense','cat_cbb');if(_bc)FinanceCategorySOT.ensureSubcategory('expense',_bc.id,{id:'sub_cbb_cobek',name:'Cobek',classification:'BISNIS'});}
}
migrateShopCategory();
if(!D.targets)WealthTargetCanonicalWriter.replaceTargets([]);
if(!D.eduFunds)D.eduFunds=[];
if(!D.reminders)D.reminders=[];
if(!D.transactions)D.transactions=[];
if(!D.notifSettings)D.notifSettings={enabled:false,billDays:3,ldrDays:3};
if(!D.googleDrive)D.googleDrive={clientId:'',fileId:null,lastSync:null,autoSync:false};
if(!D.wealthSnapshots)WealthTargetCanonicalWriter.replaceSnapshots([]);
if(!D.wishlist)D.wishlist=[];
// S1959: Service History Audit / Work Package is a reference-only SOT layer. Preserve it through backup/restore; never fabricate missing source rows.
if(!Array.isArray(D.serviceAuditGroups))D.serviceAuditGroups=[];
if(typeof ServiceHistoryAuditPackage!=='undefined'&&ServiceHistoryAuditPackage&&typeof ServiceHistoryAuditPackage.normalize==='function')D.serviceAuditGroups=D.serviceAuditGroups.filter(x=>x&&x.vehicleId).map(x=>ServiceHistoryAuditPackage.normalize(x));
D.cobek.forEach(c=>{if(c.delivered===undefined)c.delivered=true;});
}
async function importData(e){
const file=e&&e.target&&e.target.files&&e.target.files[0];if(!file)return;
const inputEl=e.target;
if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.validateImportFile==='function'){const _fileCheck=PWAProductionHardening.validateImportFile(file,{extensions:['.json']});if(!_fileCheck.ok){toast('❌ '+_fileCheck.msg);inputEl.value='';return;}}
const labelEl=inputEl.labels&&inputEl.labels[0];
if(labelEl)_scanBtnBusy(labelEl,'Me-restore...');
inputEl.disabled=true;
const r=new FileReader();
let _finished=false;if(typeof restoreProgressBegin==='function')restoreProgressBegin('read-file',{fileBytes:Number(file.size)||0});/* S3295 */
const _finishRestoreInput=()=>{
if(_finished)return;
_finished=true;if(typeof restoreProgressRead==='function'){const _pr=restoreProgressRead();if(_pr&&(_pr.stage==='read-file'||_pr.stage==='parse-json'))restoreProgressClear();}/* S3295: hanya jalur pra-restore */
try{inputEl.value='';}catch(_e){void _e;}
if(labelEl)_scanBtnIdle(labelEl);
inputEl.disabled=false;
};
r.onload=async ev=>{
let imp;if(typeof restoreProgressMark==='function')restoreProgressMark('parse-json');/* S3295 */
try{
imp=JSON.parse(ev&&ev.target?ev.target.result:'');
}catch{
toast('❌ File tidak valid / rusak (bukan JSON)!');
_finishRestoreInput();
return;
}
try{
const ok=await applyRestoredData(imp);
if(ok){const _tn0=typeof _restoreIdTidyNote==='function'?_restoreIdTidyNote():'';/* S3138 (#16): backup tanpa kunci investments -> holding yang ada dipertahankan; beri tahu */const _tn=_tn0+((!Array.isArray(imp.investments)&&typeof D!=='undefined'&&D&&Array.isArray(D.investments)&&D.investments.length)?'\nℹ️ Backup ini tidak memuat Investasi — '+D.investments.length+' holding di perangkat ini dipertahankan.':'');toast('✅ Data di-restore! (semua tab: keuangan, kendaraan, bisnis shop, dll)'+_tn,_tn?6000:undefined);}
}catch(err){
console.error('Restore file gagal:',err);
toast('❌ Restore gagal: '+_sanitizeBackupError(err));
}finally{
_finishRestoreInput();
}
};
r.onerror=()=>{
const err=r.error||new Error('FileReader gagal membaca file backup.');
console.error('Gagal membaca file backup:',err);
toast('❌ Gagal membaca file backup. File tidak diubah; silakan coba lagi.');
_finishRestoreInput();
};
r.onabort=()=>{
toast('⚠️ Pembacaan file backup dibatalkan. Tidak ada perubahan data.');
_finishRestoreInput();
};
try{
r.readAsText(file);
}catch(err){
console.error('FileReader tidak dapat membaca backup:',err);
toast('❌ File backup tidak dapat dibaca. Silakan pilih file lain.');
_finishRestoreInput();
}
}
let _autoBackupTriggered=false; function _hasBackupWorthyData(){try{return ['transactions','assets','bills','debts','piutang','targets','reminders','products','cobek','renovProjects','bbmLogs','servisLogs','workDays','tukangWorkers'].some(k=>Array.isArray(D&&D[k])&&D[k].length>0);}catch(e){void e;return true;}} // S3272: profil baru (tanpa data) tidak di-backup otomatis
function _autoBackupIfOverdue(){
if(_autoBackupTriggered||!_hasBackupWorthyData())return;
_autoBackupTriggered=true;
setTimeout(()=>{
// S18-Obs6: tanpa toast "dijalankan" di depan; hasil sebenarnya ditampilkan runFullBackup() sendiri. Penolakan promise ditangkap.
Promise.resolve().then(()=>runFullBackup()).catch(e=>{console.error('Auto-backup gagal:',e);toast('❌ Backup otomatis gagal: '+_sanitizeBackupError(e),5000);});
},900);
}
function checkBackup(){
// S18-BACKUP-02 (+Obs #5/#7): D.lastBackup rusak (NaN) / di masa depan (negatif) dianggap TIDAK VALID = 'never',
// konsisten dengan BackupHealthAPI.daysSinceLastBackup(). Elemen #backupBadge/#lastBackup dijaga null.
const _badge=document.getElementById('backupBadge');
const _alertHtml='<svg class="ico" aria-hidden="true" focusable="false"><use href="#i-alert"/></svg> Backup';
const _lastMs=D.lastBackup?(new Date()-new Date(D.lastBackup)):NaN;
if(!D.lastBackup||!Number.isFinite(_lastMs)||_lastMs<0){document.getElementById('backupBanner')?.classList.remove('hidden');if(_badge)_badge.innerHTML=_alertHtml;_autoBackupIfOverdue();return;}
const days=Math.floor(_lastMs/(1000*60*60*24));
if(days>=7){document.getElementById('backupBanner')?.classList.remove('hidden');const lbd=document.getElementById('lastBackupDate');if(lbd)lbd.textContent=new Date(D.lastBackup).toLocaleDateString('id-ID');if(_badge)_badge.innerHTML=_alertHtml;_autoBackupIfOverdue();}
const _lb=document.getElementById('lastBackup');if(_lb)_lb.textContent=new Date(D.lastBackup).toLocaleDateString('id-ID');
}
function setImportType(type,el){
curImportType=type;
document.querySelectorAll('#importChips .chip-btn').forEach(b=>b.classList.remove('active'));
if(el)el.classList.add('active');
const guides={
cashew:`<div class="u-fs12 u-fw700 u-mb6">📱 Cara export dari Cashew:</div><div class="u-fs12 u-t2 u-lh16">1. Buka Cashew → Settings<br>2. Export → pilih format CSV<br>3. Kirim file ke HP Anda<br>4. Upload di sini</div>`,
csv:`<div class="u-fs12 u-fw700 u-mb6">📄 Format CSV yang didukung:</div><div class="u-fs12 u-t2 u-lh16">Kolom wajib: tanggal, jumlah, kategori<br>Kolom opsional: keterangan, tipe<br>Format tanggal: YYYY-MM-DD atau DD/MM/YYYY</div>`,
money:`<div class="u-fs12 u-fw700 u-mb6">📱 Cara export dari Money Manager:</div><div class="u-fs12 u-t2 u-lh16">1. Buka Money Manager → More<br>2. Backup/Restore → Export to Excel<br>3. Upload file CSV/XLS di sini</div>`,
spendee:`<div class="u-fs12 u-fw700 u-mb6">📱 Cara export dari Spendee:</div><div class="u-fs12 u-t2 u-lh16">1. Buka Spendee → Settings → Export Data<br>2. Pilih format CSV<br>3. Upload di sini</div>`
};
const g=document.getElementById('importGuide'); if(g) g.innerHTML=guides[type];
}
function _importTxFingerprint(t){
if(!t||typeof t!=='object')return null;
const norm=v=>String(v==null?'':v).trim().toLowerCase();
return [norm(t.date),norm(t.type),Number(t.amount)||0,norm(t.category),norm(t.subcategory),norm(t.note),norm(t.accountId),norm(t.payMethod)].join('|');
}
function _stableImportKey(type,t,occurrence){
const fp=_importTxFingerprint(t)||'';
return `import:v2:${String(type||'import').trim().toLowerCase()}:${fp}:${Number(occurrence)||0}`;
}
function _dedupeImportedTransactions(imported){
if(!Array.isArray(imported)||!imported.length)return[];
// S2464: dedupe against BOTH stable import keys AND transaction IDs.
// An imported row whose id already exists is an identity collision even when
// its legacy row has no importIdempotencyKey; allowing it would create two
// records with the same primary identity and make later update/remove by id
// ambiguous. Also keep the current-batch ID set so duplicate rows in one
// file cannot collide with each other.
const existingRows=Array.isArray(D.transactions)?D.transactions:[];
const existingKeys=new Set(existingRows.map(t=>t&&t.importIdempotencyKey).filter(Boolean));
const existingIds=new Set(existingRows.map(t=>t&&t.id).filter(id=>id!=null&&String(id)!=='' ).map(String));
const acceptedKeys=new Set();
const acceptedIds=new Set();
return imported.filter(t=>{
  const key=t&&t.importIdempotencyKey;
  const id=t&&t.id;
  const sid=id==null?'':String(id);
  if(key&&(existingKeys.has(key)||acceptedKeys.has(key)))return false;
  if(sid&&(existingIds.has(sid)||acceptedIds.has(sid)))return false;
  if(key)acceptedKeys.add(key);
  if(sid)acceptedIds.add(sid);
  return true;
}); 
}
function _validateRestoreShape(imp){
if(!imp||typeof imp!=='object'||Array.isArray(imp))return{ok:false,msg:'Root backup harus berupa objek JSON.'};
const arrayKeys=['transactions','accounts','bills','billsArchive','vehicles','bbmLogs','servisLogs','jalanLogs','kmLogs','sparepartCats','partsStock','workDays','targets','eduFunds','reminders','products','produsen','purchaseOrders','purchaseQuotes','cobek','cobekKategori','chatHistory','wealthSnapshots','wishlist','preorders'];
for(const k of arrayKeys){if(imp[k]!==undefined&&!Array.isArray(imp[k]))return{ok:false,msg:`Field "${k}" harus berupa array.`};}
if(imp.categories!==undefined&&(typeof imp.categories!=='object'||Array.isArray(imp.categories)))return{ok:false,msg:'Field "categories" harus berupa objek.'};
if(imp.profile!==undefined&&(typeof imp.profile!=='object'||Array.isArray(imp.profile)))return{ok:false,msg:'Field "profile" harus berupa objek.'};
return{ok:true};
}
// S2834 (audit R-03 sisa): jalur import (JSON/CSV/Cashew) tidak lewat saveTx -> tanggal tak wajar (>1 th ke depan / <2000) bisa masuk diam-diam
// dan transaksi masa depan tidak dihitung ke saldo aktual. Hanya PERINGATAN pada konfirmasi (data tidak diubah/dibuang).
function _importImplausibleDateNote(rows){
if(typeof isTxDateImplausible!=='function'||!Array.isArray(rows))return '';
const bad=rows.filter(r=>r&&typeof r==='object'&&isTxDateImplausible(String(r.date==null?'':r.date).slice(0,10)));
if(!bad.length)return '';
const sample=[...new Set(bad.map(r=>String(r.date).slice(0,10)))].slice(0,3).join(', ');
return `\n\n⚠️ ${bad.length} transaksi bertanggal tidak wajar (lebih dari 1 tahun ke depan atau sebelum 2000), contoh: ${sample}. Tanggal masa depan tidak dihitung ke saldo aktual. Periksa tahunnya di file sebelum lanjut.`;
}
function handleImport(e){
const file=e.target.files[0];if(!file)return;
if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.validateImportFile==='function'){const _fileCheck=PWAProductionHardening.validateImportFile(file,{extensions:['.json','.csv']});if(!_fileCheck.ok){toast('❌ '+_fileCheck.msg);e.target.value='';return;}}
const r=new FileReader();
r.onload=async ev=>{
try{
const content=ev.target.result;
let imported=[];
let taxonomySummary=null;
// S2465: Cashew taxonomy creation is part of the same Finance import
// transaction. Snapshot it before any speculative parsing so cancellation,
// stale-state rejection, dedupe-to-zero, or persistence failure cannot leave
// accounts/categories mutated while transactions were not imported.
const _cashewTaxonomySnapshot=(curImportType==='cashew'&&typeof D!=='undefined')?{
  accounts:Array.isArray(D.accounts)?D.accounts.map(x=>({...x})):[],
  categories:D.categories?JSON.parse(JSON.stringify(D.categories)):null
}:null;
const _restoreCashewTaxonomySnapshot=()=>{
  if(!_cashewTaxonomySnapshot)return;
  AccountAssetCanonicalWriter.replaceAccounts(_cashewTaxonomySnapshot.accounts.map(x=>({...x})));
  if(typeof FinanceCategorySOT!=='undefined'&&FinanceCategorySOT&&typeof FinanceCategorySOT.replaceSnapshot==='function') FinanceCategorySOT.replaceSnapshot(_cashewTaxonomySnapshot.categories||{income:[],expense:[]}); else throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
};
if(file.name.endsWith('.json')){
const parsed=JSON.parse(content);
if(!Array.isArray(parsed)&&(!parsed||typeof parsed!=='object'))throw new Error('Format JSON transaksi tidak valid');
imported=Array.isArray(parsed)?parsed:(parsed.transactions||[]);
const fingerprintOccurrences=new Map();
imported=Array.isArray(imported)?imported.map((t,i)=>{
  const row=(t&&typeof t==='object')?{...t}:t;
  if(row&&typeof row==='object'&&!row.importIdempotencyKey){
  if(row.id!=null&&String(row.id)!=='') row.importIdempotencyKey=`json:${row.id}`;
  else {
    const _fp=_importTxFingerprint(row)||'';
    const _occ=(fingerprintOccurrences.get(_fp)||0)+1;
    fingerprintOccurrences.set(_fp,_occ);
    row.importIdempotencyKey=`json:v2:${_fp}:${_occ}`;
  }
}
  return row;
}):[];
} else {
if(curImportType==='cashew'){
taxonomySummary=ensureCashewTaxonomy(content);
}
imported=parseCSVImport(content,curImportType);
}
imported=_dedupeImportedTransactions(imported);
if(imported.length===0){
_restoreCashewTaxonomySnapshot();
document.getElementById('importResult').innerHTML='<div class="u-cacc2 u-fs12" style="padding:8px">⚠️ Tidak ada transaksi baru. Data yang sama sudah pernah diimpor atau file kosong.</div>';
return;
}
// R4b #73: total dipisah per arah agar salah skala nominal terlihat sebelum mutasi data.
let confirmMsg=`Ditemukan ${imported.length} transaksi baru setelah deduplikasi.\n\nRingkasan nominal: Pemasukan Rp ${new Intl.NumberFormat('id-ID').format(Math.round(imported.filter(t=>t&&t.type==='income').reduce((n,t)=>n+(Number.isFinite(Number(t.amount))?Number(t.amount):0),0)))} · Pengeluaran Rp ${new Intl.NumberFormat('id-ID').format(Math.round(imported.filter(t=>t&&t.type==='expense').reduce((n,t)=>n+(Number.isFinite(Number(t.amount))?Number(t.amount):0),0)))}.`;
if(taxonomySummary){
const {newAccounts,newCats,newSubs}=taxonomySummary;
if(newAccounts.length) confirmMsg+=`\n\n🆕 Akun baru dibuat (${newAccounts.length}): ${newAccounts.join(', ')}`;
if(newCats.length) confirmMsg+=`\n\n🆕 Kategori baru dibuat (${newCats.length}): ${newCats.join(', ')}`;
if(newSubs.length) confirmMsg+=`\n\n🆕 Subkategori baru (${newSubs.length}): ${newSubs.join(', ')}`;
if(!newAccounts.length && !newCats.length && !newSubs.length) confirmMsg+=`\n\n✅ Semua akun & kategori sudah cocok dengan yang ada, tidak ada yang baru dibuat.`;
confirmMsg+=`\n\nSetiap transaksi otomatis dicatat ke akun & kategori aslinya dari Cashew. Akun/kategori yang sudah ada TIDAK ditimpa.\n\nImport sekarang?`;
} else {
const defAccName=D.accounts[0]?.name||'akun pertama';
confirmMsg+=` Akan dicatat ke akun "${defAccName}" (bisa dipindah manual nanti). Import sekarang?`;
}
confirmMsg+=_importImplausibleDateNote(imported);
const confirmed=await askConfirm(confirmMsg,{danger:false,okText:'Ya, Import',icon:'📥'});
if(!confirmed){
_restoreCashewTaxonomySnapshot();
if(curImportType==='cashew') await load();
return;
}
// S2464: transaction import is a Finance-owned mutation boundary even
// though the UI lives in shared backup/restore. Reject stale cross-tab state
// before mutating, route the append through FinanceTxSOT, and rollback the
// exact transaction snapshot if persistence refuses the write.
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState()){
_restoreCashewTaxonomySnapshot();
return;
}
const _importTxSnapshot=Array.isArray(D.transactions)?D.transactions.slice():[];
try{
  if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.createMany==='function') FinanceTxSOT.createMany(imported);
  else { throw new Error('FINANCE_TX_SOT_REQUIRED'); }
  const _importSaveOk=save();
  if(_importSaveOk===false){
    if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.replaceSnapshot==='function') FinanceTxSOT.replaceSnapshot(_importTxSnapshot);
    else throw new Error('FINANCE_TX_SOT_REQUIRED');
    throw new Error('Penyimpanan menolak import transaksi; perubahan dibatalkan.');
  }
}catch(_importErr){
  if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.replaceSnapshot==='function') FinanceTxSOT.replaceSnapshot(_importTxSnapshot);
  else { throw new Error('FINANCE_TX_SOT_REQUIRED'); }
  _restoreCashewTaxonomySnapshot();
  throw _importErr;
}
renderDashboard();
let resultHTML=`<div class="u-cacc3 u-fs12 u-r8" style="padding:8px;background:var(--accent3-soft)">✅ Berhasil import ${imported.length} transaksi!`;
if(taxonomySummary){
const n=taxonomySummary.newAccounts.length+taxonomySummary.newCats.length+taxonomySummary.newSubs.length;
resultHTML+=n?` (${taxonomySummary.newAccounts.length} akun, ${taxonomySummary.newCats.length} kategori, ${taxonomySummary.newSubs.length} subkategori baru dibuat otomatis)`:' (semua akun & kategori sudah cocok)';
}
resultHTML+=`</div>`;
document.getElementById('importResult').innerHTML=resultHTML;
toast('✅ Import berhasil! '+imported.length+' transaksi');
populateCatFilter();
}catch(err){document.getElementById('importResult').innerHTML='<div class="u-cacc2 u-fs12" style="padding:8px">❌ Gagal baca file: '+err.message+'</div>';}
};
r.readAsText(file);
}
// Validasi odometer untuk batch import BBM. Tanggal tanpa jam tidak dapat
// membuktikan urutan kejadian dalam hari yang sama; karena itu kebijakan
// konservatifnya adalah KM dalam satu hari harus non-menurun menurut urutan
// baris import, dan tidak boleh lebih rendah dari pembacaan yang sudah ada.
function validateBbmOdometerImportIntegrity(candidateLogs, existingLogs){
 const candidates=Array.isArray(candidateLogs)?candidateLogs:[];
 const rows=[
  ...(Array.isArray(existingLogs)?existingLogs:[]),
  ...(Array.isArray(D.kmLogs)?D.kmLogs:[]),
  ...(Array.isArray(D.servisLogs)?D.servisLogs:[]),
 ];
 const accepted=[];const invalid=[];
 for(const candidate of candidates){
  if(!candidate||!candidate.vehicleId||!/^\d{4}-\d{2}-\d{2}$/.test(String(candidate.date||''))||!Number.isFinite(Number(candidate.km))||Number(candidate.km)<=0)continue;
  const history=rows.concat(accepted).filter(r=>r&&String(r.vehicleId)===String(candidate.vehicleId)&&String(r.id||'')!==String(candidate.id||'')&&/^\d{4}-\d{2}-\d{2}$/.test(String(r.date||''))&&Number.isFinite(Number(r.km))&&Number(r.km)>=0);
  const prior=history.filter(r=>String(r.date)<=String(candidate.date)).sort((a,b)=>String(b.date).localeCompare(String(a.date))||Number(b.km)-Number(a.km))[0];
  const next=history.filter(r=>String(r.date)>String(candidate.date)).sort((a,b)=>String(a.date).localeCompare(String(b.date))||Number(a.km)-Number(b.km))[0];
  const km=Number(candidate.km);
  if(prior&&km<Number(prior.km))invalid.push({id:candidate.id||null,code:'BBM_ODOMETER_BACKSTEP',message:'KM import '+km+' lebih rendah dari catatan '+prior.km+' pada '+prior.date});
  else if(next&&km>Number(next.km))invalid.push({id:candidate.id||null,code:'BBM_ODOMETER_FUTURE_CONFLICT',message:'KM import '+km+' melebihi catatan '+next.km+' pada '+next.date});
  else accepted.push(candidate);
 }
 return{ok:invalid.length===0,checked:candidates.length,invalid};
}

function importCarData(e){
const file=e.target.files[0]; if(!file)return;
if(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.validateImportFile==='function'){const _fileCheck=PWAProductionHardening.validateImportFile(file,{extensions:['.json','.csv']});if(!_fileCheck.ok){toast('❌ '+_fileCheck.msg);e.target.value='';return;}}
const resultEl=document.getElementById('carImportResult');
resultEl.innerHTML='⏳ Memproses file...';
const reader=new FileReader();
reader.onload=function(ev){
const _v26ImportSnapshot={bbmLogs:JSON.stringify(D.bbmLogs||[]),servisLogs:JSON.stringify(D.servisLogs||[]),transactions:JSON.stringify(D.transactions||[]),partsStock:JSON.stringify(D.partsStock||[]),sparepartCats:JSON.stringify(D.sparepartCats||[]),vehicleFuelState:JSON.stringify((D.vehicles||[]).map(v=>({id:v.id,fuelState:v.fuelState,fuelEfficiencyCalibration:v.fuelEfficiencyCalibration,fuelEfficiencyCalibrationPrevious:v.fuelEfficiencyCalibrationPrevious,fuelEfficiencyCalibrationReview:v.fuelEfficiencyCalibrationReview}))),fuelStateHistory:JSON.stringify(D.fuelStateHistory||[])};
// S18-BACKUP-01: importCarData adalah mutasi data (BBM/servis + state turunan); tolak state basi lintas-tab SEBELUM
// mengubah apa pun, sama seperti jalur import transaksi (handleImport). Toast peringatan dari helper; hasil panel diperjelas.
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState()){resultEl.innerHTML='⚠️ Import dibatalkan: data aplikasi berubah di tab lain. Muat ulang lalu coba lagi.';return;}
try{
const content=ev.target.result;
if(!D.vehicles||!D.vehicles.length) D.vehicles=[{id:'veh_1',name:'Vario 125',emoji:'🏍️'}];
const selectedVehId=document.getElementById('carImportVehicle')?document.getElementById('carImportVehicle').value:'';
const vehId=(selectedVehId&&D.vehicles.find(v=>v.id===selectedVehId))?selectedVehId:D.vehicles[0].id;
let bbmCount=0, servisCount=0, skipCount=0, autoDetectCount=0, vehColDetected=false;
const importedServiceCandidates=[];
const importedBbmCandidates=[];
const importedServiceFingerprints=new Set();
const existingServiceFingerprints=new Set((Array.isArray(D.servisLogs)?D.servisLogs:[]).map(_serviceImportFingerprint).filter(Boolean));
function matchVehicleFromText(text){
if(!text)return null;
const t=text.toString().trim().toLowerCase();
if(!t)return null;
return D.vehicles.find(v=>v.name.toLowerCase()===t)
||D.vehicles.find(v=>t.includes(v.name.toLowerCase())||v.name.toLowerCase().includes(t))
||D.vehicles.find(v=>v.emoji&&t.includes(v.emoji))
||null;
}
if(file.name.toLowerCase().endsWith('.json')){
const parsed=JSON.parse(content);
if(Array.isArray(parsed.bbmLogs)){
const existingBbmFingerprints=new Set((Array.isArray(D.bbmLogs)?D.bbmLogs:[]).map(b=>_contentImportFingerprint(b)).filter(Boolean));
const importedBbmFingerprints=new Set();
const existingBbmKeys=new Set((Array.isArray(D.bbmLogs)?D.bbmLogs:[]).map(b=>_bbmImportKey(b)).filter(Boolean));
const importedBbmKeys=new Set();
parsed.bbmLogs.forEach(b=>{
const importedId=(b&&b.id)||uid();
if(b&&b.id&&D.bbmLogs.find(x=>x&&x.id===b.id))return;
const normalized={...b,vehicleId:b&&b.vehicleId||vehId};
const fp=_contentImportFingerprint(normalized);
const bbmKey=_bbmImportKey(normalized);
if((fp&&(existingBbmFingerprints.has(fp)||importedBbmFingerprints.has(fp)))||(bbmKey&&(existingBbmKeys.has(bbmKey)||importedBbmKeys.has(bbmKey)))){skipCount++;return;}
if(fp)importedBbmFingerprints.add(fp);
if(bbmKey)importedBbmKeys.add(bbmKey);
const importedBbm={...normalized,id:importedId};
D.bbmLogs.push(importedBbm);
importedBbmCandidates.push(importedBbm);
bbmCount++;
});
}
if(Array.isArray(parsed.servisLogs)){
const _v34CsvDomainSnapshot={bbmLogs:JSON.stringify(D.bbmLogs||[]),servisLogs:JSON.stringify(D.servisLogs||[])};
parsed.servisLogs.forEach(s=>{
const _sourceKey=s&&s.idempotencyKey||null;
if(_sourceKey&&typeof findServiceEventByIdempotencyKey==='function'&&findServiceEventByIdempotencyKey(D.servisLogs||[],_sourceKey,s.vehicleId||vehId))return;
if(s&&s.id&&D.servisLogs.find(x=>x.id===s.id))return;
const _serviceFp=_serviceImportFingerprint(s);
if(_serviceFp&&(existingServiceFingerprints.has(_serviceFp)||importedServiceFingerprints.has(_serviceFp))){skipCount++;return;}
if(_serviceFp)importedServiceFingerprints.add(_serviceFp);
const restoredVehicleId=s.vehicleId||vehId;
const restoredItem=s.item||'Servis';
const restoredCatId=typeof canonicalServisCategoryId==='function'
?canonicalServisCategoryId(restoredItem,restoredVehicleId,s.categoryId||null):s.categoryId||null;
const restoredCat=(D.sparepartCats||[]).find(c=>c&&c.id===restoredCatId);
const restoredSnap=(restoredCat&&typeof buildServiceNextDueSnapshot==='function'&&!s.nextDueAxis)?buildServiceNextDueSnapshot({vehicleId:restoredVehicleId,cat:restoredCat,serviceKm:s.km,serviceDate:s.date,actionType:s.actionType||null}):null;
const importedService={...s,id:(s&&s.id)||uid(),vehicleId:restoredVehicleId,categoryId:restoredCatId,...(restoredSnap?{intervalKmAtService:restoredSnap.intervalKmAtService,intervalBulanAtService:restoredSnap.intervalBulanAtService,nextDueKm:restoredSnap.nextDueKm,nextDueDate:restoredSnap.nextDueDate,nextDueAxis:restoredSnap.nextDueAxis}: {})};
importedServiceCandidates.push(importedService);
D.servisLogs.push(importedService);
servisCount++;
});
const _p23JsonValidation=validateServiceOdometerImportIntegrity(importedServiceCandidates);
if(!_p23JsonValidation.ok){D.servisLogs=D.servisLogs.filter(s=>!importedServiceCandidates.some(c=>c&&c.id===s.id));throw new Error('Import JSON servis ditolak karena integritas odometer: '+_p23JsonValidation.invalid.map(x=>x.message||x.code).join('; '));}
}
if(!Array.isArray(parsed.bbmLogs)&&!Array.isArray(parsed.servisLogs)){
resultEl.innerHTML='⚠️ File JSON ini tidak mengandung data BBM/Servis (bbmLogs/servisLogs).';
return;
}
} else {
const lines=splitCSVRecords(content);
if(lines.length<2){resultEl.innerHTML='⚠️ File CSV kosong atau format tidak terbaca.';return;}
const header=splitCSVLine(lines[0]).map(h=>h.trim().toLowerCase());
const idxDate=header.findIndex(h=>/tanggal|date/.test(h));
const idxJenis=header.findIndex(h=>/^jenis$|^tipe$|^type$/.test(h));
const idxKet=header.findIndex(h=>/keterangan|note|kategori|category|deskripsi|^item$/.test(h));
const idxJumlah=header.findIndex(h=>/jumlah|amount|total|biaya|harga|cost/.test(h));
const idxLiter=header.findIndex(h=>/liter|litre/.test(h));
const idxKm=header.findIndex(h=>/^km$|odometer/.test(h));
const idxVeh=header.findIndex(h=>/kendaraan|vehicle|^motor$|^mobil$/.test(h));
const idxFullTank=header.findIndex(h=>/full\s*tank|isi\s*penuh|tangki\s*penuh/.test(h));
vehColDetected=idxVeh>=0;
for(let i=1;i<lines.length;i++){
const cols=splitCSVLine(lines[i]);
if(!cols.length)continue;
const matchedVeh=idxVeh>=0?matchVehicleFromText(cols[idxVeh]):null;
const rowVehId=matchedVeh?matchedVeh.id:vehId;
if(matchedVeh)autoDetectCount++;
let date=idxDate>=0?cols[idxDate].trim():'';
{const _y=_impDateYmd(date);if(_y)date=_y;} // R4 #73: Y/M/D dan D/M/Y(2-4 digit tahun) lewat satu normalizer ketat
const ket=(idxKet>=0?cols[idxKet]:'').toString();
const ketLower=ket.toLowerCase();
const jenis=(idxJenis>=0?cols[idxJenis]:'').toString().toLowerCase().trim();
const amount=idxJumlah>=0?_impNum(cols[idxJumlah],true):0;
const liter=idxLiter>=0?parseFloat(String(cols[idxLiter]).replace(',','.'))||0:0;
const km=idxKm>=0?Math.abs(_impNum(cols[idxKm],false)):0;
if(!date||isNaN(new Date(date).getTime())){skipCount++;continue;}
const isBbm=jenis?/bbm/.test(jenis):(liter>0||/bbm|bensin|pertalite|pertamax|dexlite|biosolar|solar|\bfuel\b|spbu|isi.*bensin/.test(ketLower));
const isServis=jenis?/servis/.test(jenis):/servis|oli|ban|sparepart|ganti|tune|cvt|kampas|aki|busi/.test(ketLower);
if(isBbm){
// S2434 B5: JANGAN menganggap semua baris isi penuh. Kolom eksplisit -> hanya nilai 1/true/yes/ya/full/penuh;
// tanpa kolom -> teks baris harus memuat frasa eksplisit; selain itu diimpor sebagai parsial.
const fullTankCsv=idxFullTank>=0?/^(1|true|yes|ya|y|full|penuh)$/.test(String(cols[idxFullTank]==null?'':cols[idxFullTank]).trim().toLowerCase()):/full\s*tank|isi\s*penuh|tangki\s*penuh/.test(String(lines[i]).toLowerCase());
const importedBbm={id:uid(),vehicleId:rowVehId,date,km:km||null,liter,harga:liter?Math.round(amount/liter):0,cost:amount,spbu:ket,fullTank:fullTankCsv,note:'Import: '+ket,accountId:D.accounts[0]?.id,txLinkId:null};
const bbmFp=_contentImportFingerprint(importedBbm);
const bbmKey=_bbmImportKey(importedBbm);
if((bbmFp&&((D.bbmLogs||[]).some(b=>_contentImportFingerprint(b)===bbmFp)||importedBbmCandidates.some(b=>_contentImportFingerprint(b)===bbmFp)))||(bbmKey&&((D.bbmLogs||[]).some(b=>_bbmImportKey(b)===bbmKey)||importedBbmCandidates.some(b=>_bbmImportKey(b)===bbmKey)))){skipCount++;continue;}
D.bbmLogs.push(importedBbm);
importedBbmCandidates.push(importedBbm);
bbmCount++;
} else if(isServis){
const importServisItem=ket||'Servis (import)';
const importCatId=typeof canonicalServisCategoryId==='function'
?canonicalServisCategoryId(importServisItem,rowVehId,null):null;
const importCat=(D.sparepartCats||[]).find(c=>c&&c.id===importCatId);
const importSnap=(importCat&&typeof buildServiceNextDueSnapshot==='function')?buildServiceNextDueSnapshot({vehicleId:rowVehId,cat:importCat,serviceKm:km||null,serviceDate:date,actionType:null}):{};
const _csvFingerprint=[rowVehId,date,importServisItem,km||'',amount,ket].map(v=>String(v).trim().toLowerCase()).join('|');
const _csvIdemKey='csv:'+_csvFingerprint;
if(typeof findServiceEventByIdempotencyKey==='function'&&findServiceEventByIdempotencyKey(D.servisLogs||[],_csvIdemKey,rowVehId)){skipCount++;continue;}
const importedService={id:uid(),vehicleId:rowVehId,date,item:importServisItem,categoryId:importCatId,km:km||null,cost:amount,note:'Import: '+ket,accountId:D.accounts[0]?.id,txLinkId:null,idempotencyKey:_csvIdemKey,intervalKmAtService:importSnap.intervalKmAtService||null,intervalBulanAtService:importSnap.intervalBulanAtService||null,nextDueKm:importSnap.nextDueKm??null,nextDueDate:importSnap.nextDueDate||null,nextDueAxis:importSnap.nextDueAxis||'none'};
importedServiceCandidates.push(importedService);
D.servisLogs.push(importedService);
servisCount++;
} else {
skipCount++;
}
}
}
const _p24BbmValidation=validateBbmOdometerImportIntegrity(importedBbmCandidates,JSON.parse(_v26ImportSnapshot.bbmLogs));
if(!_p24BbmValidation.ok){D.bbmLogs=JSON.parse(_v26ImportSnapshot.bbmLogs);D.servisLogs=JSON.parse(_v26ImportSnapshot.servisLogs);throw new Error('Import BBM ditolak karena integritas odometer: '+_p24BbmValidation.invalid.map(x=>x.message||x.code).join('; '));}
const _p23CsvValidation=validateServiceOdometerImportIntegrity(importedServiceCandidates);
if(!_p23CsvValidation.ok){D.bbmLogs=JSON.parse(_v34CsvDomainSnapshot.bbmLogs);D.servisLogs=JSON.parse(_v34CsvDomainSnapshot.servisLogs);throw new Error('Import CSV servis ditolak karena integritas odometer: '+_p23CsvValidation.invalid.map(x=>x.message||x.code).join('; '));}
const importedBbmVehicleIds=[...new Set(importedBbmCandidates.map(b=>String(b.vehicleId||'')).filter(Boolean))];
if(typeof reconcileFuelStateFromLogs==='function')importedBbmVehicleIds.forEach(id=>reconcileFuelStateFromLogs(id));
// S18-BACKUP-01: save()===false dulu diabaikan lalu hasil sukses ditampilkan. Sekarang lempar error agar catch di bawah
// memulihkan _v26ImportSnapshot (BBM/servis/transaksi/stok + state BBM/odometer turunan) dan menampilkan pesan gagal.
if(save()===false)throw new Error('Penyimpanan menolak import Car Notes; perubahan dibatalkan.');
if(typeof renderCnTab==='function')renderCnTab();
const vehName=(D.vehicles.find(v=>v.id===vehId)||{}).name||'kendaraan terpilih';
resultEl.innerHTML=`✅ Import selesai untuk <b>${escapeHtml(vehName)}</b> (default): <b>${bbmCount}</b> catatan BBM, <b>${servisCount}</b> catatan servis ditambahkan otomatis (dikelompokkan sesuai tanggal & kata kunci). ${vehColDetected?`<br>🚗 Kolom kendaraan terdeteksi di CSV: <b>${autoDetectCount}</b> baris otomatis dicocokkan ke kendaraannya masing-masing, sisanya masuk ke "${escapeHtml(vehName)}".`:''} ${skipCount?`<br>⚠️ ${skipCount} baris dilewati karena tidak cocok format/kata kunci.`:''}`;
toast('✅ Import Car Notes selesai');
}catch(err){
// V26 G27: CSV import is atomic across both Car Notes domains.
try{D.bbmLogs=JSON.parse(_v26ImportSnapshot.bbmLogs);D.servisLogs=JSON.parse(_v26ImportSnapshot.servisLogs);D.fuelStateHistory=JSON.parse(_v26ImportSnapshot.fuelStateHistory||'[]');const _fuelSnapshots=JSON.parse(_v26ImportSnapshot.vehicleFuelState||'[]');_fuelSnapshots.forEach(s=>{const v=(D.vehicles||[]).find(x=>String(x.id)===String(s.id));if(!v)return;['fuelState','fuelEfficiencyCalibration','fuelEfficiencyCalibrationPrevious','fuelEfficiencyCalibrationReview'].forEach(k=>{if(s[k]===undefined)delete v[k];else v[k]=s[k];});});if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT)throw new Error('FINANCE_TX_SOT_REQUIRED');FinanceTxSOT.replaceSnapshot(JSON.parse(_v26ImportSnapshot.transactions));if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.replaceSnapshot!=='function')throw new Error('StockCommandSOT wajib tersedia untuk rollback import stok');StockCommandSOT.replaceSnapshot(JSON.parse(_v26ImportSnapshot.partsStock));D.sparepartCats=JSON.parse(_v26ImportSnapshot.sparepartCats);}catch(_rb){console.error('V26: CSV import rollback failed',_rb);}
resultEl.innerHTML='❌ Gagal import: '+(err&&err.message?err.message:'format file tidak dikenali');
}
};
reader.readAsText(file);
}
function splitCSVRecords(content){
const rows=[];let row='',inQ=false;
for(let i=0;i<String(content||'').length;i++){
  const ch=String(content||'')[i];
  if(ch==='"'){
    // S19-D #74: pertahankan "" apa adanya; hanya splitCSVLine yang membukanya (kalau tidak, kutip pada catatan hilang saat impor).
    if(inQ&&String(content||'')[i+1]==='"'){row+='""';i++;continue;}
    inQ=!inQ;row+=ch;continue;
  }
  if(!inQ&&(ch==='\n'||ch==='\r')){
    if(ch==='\r'&&String(content||'')[i+1]==='\n')i++;
    if(row.trim())rows.push(row); row=''; continue;
  }
  row+=ch;
}
if(row.trim())rows.push(row);
return rows;
}
function splitCSVLine(line){
const out=[];let cur='',inQ=false;
for(let i=0;i<String(line||'').length;i++){
  const ch=String(line||'')[i];
  if(ch==='"'){
    if(inQ&&String(line||'')[i+1]==='"'){cur+='"';i++;continue;}
    inQ=!inQ;continue;
  }
  if(ch===','&&!inQ){out.push(cur.trim());cur='';continue;}
  cur+=ch;
}
out.push(cur.trim());
return out;
}
const CAT_EMOJI_GUESS=[
[/gaji|penghasilan|salary/i,'💼'],[/bonus/i,'🎁'],[/bisnis|usaha|jual|dagang|shop/i,'🪨'],
[/hadiah|donasi|kurban|thr|tahlilan/i,'🎁'],[/investasi|invest/i,'📈'],[/kebun|tani/i,'🌾'],
[/kiriman|istri/i,'👩'],[/kendaraan|motor|vario|beat|grandmax|transport/i,'🏍️'],
[/bpjs|kesehatan|obat|apotik/i,'💊'],[/tagihan|listrik|wifi|pulsa|kuota|telepon|handphone|hp/i,'🧾'],
[/makan|bahan makanan|kopi|lauk/i,'🍽️'],[/anak/i,'👶'],[/renov|rumah|pipa|cat\b/i,'🔨'],
[/belanja|dapur|sabun/i,'🛒'],[/bepergian|wisata|hotel|tiket|toll/i,'✈️'],[/keluarga|orang tua|saudara/i,'👪'],
[/perawatan|salon|potong|olahraga/i,'💇'],[/shopping|baju|outfit|pakaian|aksesoris/i,'👕'],
[/elektronik/i,'🔌'],[/hewan/i,'🐾'],[/kamera/i,'📷'],[/mesin/i,'⚙️'],[/jasa|servis/i,'🔧'],
[/koreksi/i,'⚖️']
];
function guessCatEmoji(name,type){
const hit=CAT_EMOJI_GUESS.find(([re])=>re.test(name));
return hit?hit[1]:(type==='income'?'💰':'📦');
}
function slugify(s){return String(s).toLowerCase().replace(/[^a-z0-9]+/g,'_').replace(/^_+|_+$/g,'')||'x';}
function ensureCashewTaxonomy(content){
const lines=splitCSVRecords(content);
const summary={newAccounts:[],newCats:[],newSubs:[]};
if(lines.length<2)return summary;
const headers=splitCSVLine(lines[0]).map(h=>h.toLowerCase());
const idxAccount=headers.indexOf('account');
const idxIncome=headers.indexOf('income');
const idxCat=headers.indexOf('category name');
const idxSub=headers.indexOf('subcategory name');
if(idxCat<0)return summary;
const findAccByName=(n)=>D.accounts.find(a=>a.name.trim().toLowerCase()===n.trim().toLowerCase());
const findCatByName=(type,n)=>typeof FinanceCategorySOT!=='undefined'?FinanceCategorySOT.findByName(type,n):D.categories[type].find(c=>c.name.trim().toLowerCase()===n.trim().toLowerCase());
const findSubByName=(cat,n)=>(cat.subs||[]).find(s=>s.name.trim().toLowerCase()===n.trim().toLowerCase());
for(let i=1;i<lines.length;i++){
const vals=splitCSVLine(lines[i]);
if(vals.length<headers.length)continue;
const accName=(idxAccount>=0?vals[idxAccount]:'').trim();
if(accName && !findAccByName(accName)){
const newAcc={id:'acc_'+slugify(accName)+'_'+uid(),name:accName,emoji:'💰',balance:0};
AccountAssetCanonicalWriter.addAccount(newAcc);
summary.newAccounts.push(accName);
}
const isIncome=(idxIncome>=0?vals[idxIncome].toLowerCase():'false')==='true';
const type=isIncome?'income':'expense';
const catName=(idxCat>=0?vals[idxCat]:'').trim();
if(!catName)continue;
let cat=findCatByName(type,catName);
if(!cat){
cat=typeof FinanceCategorySOT!=='undefined'?FinanceCategorySOT.addCategory(type,{id:'cat_'+slugify(catName)+'_'+uid(),name:catName,emoji:guessCatEmoji(catName,type)}):{id:'cat_'+slugify(catName)+'_'+uid(),name:catName,emoji:guessCatEmoji(catName,type),subs:[]};
if(typeof FinanceCategorySOT==='undefined')throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
summary.newCats.push(`${cat.emoji} ${catName} (${type==='income'?'Pemasukan':'Pengeluaran'})`);
}
const subName=(idxSub>=0?vals[idxSub]:'').trim();
if(subName && !findSubByName(cat,subName)){
if(!cat.subs)cat.subs=[];
if(typeof FinanceCategorySOT==='undefined'||!FinanceCategorySOT)throw new Error('FINANCE_CATEGORY_SOT_REQUIRED'); FinanceCategorySOT.addSubcategory(type,cat.id,{id:'sub_'+slugify(subName)+'_'+uid(),name:subName});
summary.newSubs.push(`${catName} → ${subName}`);
}
}
return summary;
}
// R4 #73/#75: angka impor lewat parseIdNumber ('Rp 50.000' dulu 50, '1.500.000' dulu 1,5); tak terbaca -> 0, minus dipertahankan.
function _impNum(v,money){const t=String(v==null?'':v).trim();if(!t)return 0;if(typeof parseIdNumber==='function'){const n=parseIdNumber(t,{money:!!money});return Number.isFinite(n)?n:0;}return parseFloat(t.replace(/[^\d.-]/g,''))||0;}
// R4 #73: tanggal impor ketat ('2026/11/15' dan '15/11/26' dulu terbalik); hanya tanggal kalender valid, selain itu null (perilaku lama: hari ini).
function _impDateYmd(raw){const t=String(raw==null?'':raw).trim().split(/[ T]/)[0];let y,mo,d,m;
if((m=t.match(/^(\d{4})[\/.\-](\d{1,2})[\/.\-](\d{1,2})$/))){y=+m[1];mo=+m[2];d=+m[3];}
else if((m=t.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})$/))){d=+m[1];mo=+m[2];y=m[3].length===2?2000+(+m[3]):+m[3];}
else return null;
const dt=new Date(y,mo-1,d);if(dt.getFullYear()!==y||dt.getMonth()!==mo-1||dt.getDate()!==d)return null;
return y+'-'+String(mo).padStart(2,'0')+'-'+String(d).padStart(2,'0');}
function parseCashewDate(raw){
if(!raw)return _backupTodayStr();
raw=raw.trim();
const isoMatch=raw.match(/^(\d{4})-(\d{2})-(\d{2})/);
if(isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
const _ymd=_impDateYmd(raw);
if(_ymd) return _ymd;
return _backupTodayStr();
}
function parseCSVImport(content,type){
const lines=splitCSVRecords(content);
if(lines.length<2)return[];
const headers=splitCSVLine(lines[0]).map(h=>h.toLowerCase());
const results=[];
const fingerprintOccurrences=new Map();
if(type==='cashew'){
const idxDate=headers.indexOf('date');
const idxAmt=headers.indexOf('amount');
const idxIncome=headers.indexOf('income');
const idxCat=headers.indexOf('category name');
const idxSub=headers.indexOf('subcategory name');
const idxTitle=headers.indexOf('title');
const idxNote=headers.indexOf('note');
const idxAccount=headers.indexOf('account');
for(let i=1;i<lines.length;i++){
const vals=splitCSVLine(lines[i]);
if(vals.length<headers.length)continue;
const dateRaw=idxDate>=0?vals[idxDate]:'';
const date=parseCashewDate(dateRaw);
const amtRaw=idxAmt>=0?vals[idxAmt]:'0';
const amount=Math.abs(_impNum(amtRaw,true));
if(amount<=0)continue;
const incomeRaw=idxIncome>=0?vals[idxIncome].toLowerCase():'false';
const isIncome=incomeRaw==='true'||incomeRaw==='1';
const category=idxCat>=0&&vals[idxCat]?vals[idxCat]:'Lainnya';
const sub=idxSub>=0?vals[idxSub]:'';
const title=idxTitle>=0?vals[idxTitle]:'';
const noteV=idxNote>=0?vals[idxNote]:'';
const acc=idxAccount>=0?vals[idxAccount]:'';
const matchedAcc=acc?D.accounts.find(a=>a.name.toLowerCase()===acc.toLowerCase()):null;
const _tx={id:uid(),date,type:isIncome?'income':'expense',amount,category,subcategory:sub,accountId:(matchedAcc?matchedAcc.id:D.accounts[0]?.id),payMethod:'tunai',note:[title,noteV].filter(Boolean).join(' - ')};
const _fp=_importTxFingerprint(_tx)||'';
const _occ=(fingerprintOccurrences.get(_fp)||0)+1;
fingerprintOccurrences.set(_fp,_occ);
_tx.importIdempotencyKey=_stableImportKey(type,_tx,_occ);
results.push(_tx);
}
return results;
}
for(let i=1;i<lines.length;i++){
const vals=splitCSVLine(lines[i]);
const row={};
headers.forEach((h,j)=>row[h]=vals[j]||'');
let tx={id:uid(),note:'',category:'Lainnya'};
const dateKey=headers.find(h=>h.includes('date')||h==='tanggal'||h==='waktu');
tx.date=dateKey?parseCashewDate(row[dateKey]):_backupTodayStr();
const amtKey=headers.find(h=>h.includes('amount')||h.includes('jumlah')||h==='nilai'||h==='total');
if(amtKey){tx.amount=Math.abs(_impNum(row[amtKey],true));}
const typeKey=headers.find(h=>h.includes('type')||h==='tipe'||h==='income'||h==='jenis');
if(typeKey){const tv=row[typeKey].toLowerCase();tx.type=(tv.includes('income')||tv.includes('masuk')||tv.includes('pemasukan')||tv==='true')?'income':'expense';}
else tx.type='expense';
const catKey=headers.find(h=>h.includes('categ')||h==='kategori');
if(catKey&&row[catKey])tx.category=row[catKey];
const subKey=headers.find(h=>h.includes('subcateg')||h==='subkategori');
if(subKey&&row[subKey])tx.subcategory=row[subKey];
const noteKey=headers.find(h=>h.includes('note')||h==='keterangan'||h==='deskripsi'||h==='memo'||h==='title');
if(noteKey&&row[noteKey])tx.note=row[noteKey];
const accountKey=headers.find(h=>h==='akun'||h==='account');
if(accountKey&&row[accountKey]){const a=D.accounts.find(x=>x&&String(x.id)===String(row[accountKey])||x&&String(x.name||'').trim().toLowerCase()===String(row[accountKey]).trim().toLowerCase());if(a)tx.accountId=a.id;}
if(!tx.accountId)tx.accountId=D.accounts[0]?.id;
const payKey=headers.find(h=>h.includes('metode')||h==='paymethod'||h==='payment method');
if(payKey&&row[payKey])tx.payMethod=row[payKey]; else tx.payMethod='tunai';
const catIdKey=headers.find(h=>h==='category id'||h==='kategori id'||h==='categoryid');
const subIdKey=headers.find(h=>h==='subcategory id'||h==='subkategori id'||h==='subcategoryid');
if(catIdKey&&row[catIdKey])tx.categoryId=row[catIdKey];
if(subIdKey&&row[subIdKey])tx.subcategoryId=row[subIdKey];
const txIdKey=headers.find(h=>h==='transaction id'||h==='id'||h==='tx id');
if(txIdKey&&row[txIdKey])tx.id=row[txIdKey];
const keyKey=headers.find(h=>h==='import idempotency key'||h==='idempotency key'||h==='importidempotencykey');
if(keyKey&&row[keyKey])tx.importIdempotencyKey=row[keyKey];
// Sesi D (v2925): pulihkan penanda "catatan saja" dari kolom Hitung Kas hasil ekspor. "Aliran Klien" sengaja diabaikan: nilai turunan (dari tautan proyek), bukan field tersimpan.
const hitungKasKey=headers.find(h=>h==='hitung kas'||h==='hitungkas');
if(hitungKasKey&&/^(tidak|no|false|0)$/i.test(String(row[hitungKasKey]).trim()))tx.hitungKas=false;
if(tx.amount>0){
  const _fp=_importTxFingerprint(tx)||'';
  const _occ=(fingerprintOccurrences.get(_fp)||0)+1;
  fingerprintOccurrences.set(_fp,_occ);
  tx.importIdempotencyKey=_stableImportKey(type,tx,_occ);
  results.push(tx);
}
}
return results;
}
// (v94): toggleMs/showTargetAccountTx/addTarget/delTarget/delReminder sudah dipindah ke transaksi.js
// (gabung bareng saveTarget/saveCatatan/saveReminder/saveLDR yang sudah ada di sana sejak v83).
