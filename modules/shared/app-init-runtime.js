// App bootstrap runtime extracted from self-test.js.
// Kept separate so diagnostic tests do not own the application bootstrap.
// S1763: lifecycle/interval installation is explicitly idempotent. `init()` can
// be reached again by recovery/test harnesses; repeating global timers/listeners
// would otherwise multiply reminder/backup work and lifecycle flushes.
let __kwRuntimeMaintenanceTimer=null;
let __kwRuntimeMaintenanceStopped=false;

function __kwScheduleRuntimeMaintenance(delay){
if(__kwRuntimeMaintenanceStopped)return;
if(__kwRuntimeMaintenanceTimer!=null)clearTimeout(__kwRuntimeMaintenanceTimer);
__kwRuntimeMaintenanceTimer=setTimeout(()=>{
__kwRuntimeMaintenanceTimer=null;
if(document.visibilityState!=='hidden'){
applyEffectiveTheme();
checkAndFireReminders();
if(D.googleDrive.autoSync&&gdriveAccessToken)uploadBackupToDrive(true);
}
__kwScheduleRuntimeMaintenance(5*60*1000);
},delay);
}

function __kwInstallRuntimeMaintenance(){
if(__kwRuntimeMaintenanceTimer!=null)return;
__kwRuntimeMaintenanceStopped=false;
__kwScheduleRuntimeMaintenance(5*60*1000);
}

// S3295: init() juga dipanggil dari dalam restore (memuat ulang seluruh aplikasi). Selama itu, tiap tahap init menulis penanda
// restore supaya kalau halaman mati di tengah init(), pembukaan berikutnya tahu di tahap mana. Di luar restore: tidak menulis apa pun.
function __kwRestoreInitMark(stage){
if(typeof window!=='undefined'&&window.__kwRestoreActive===true&&typeof restoreProgressMark==='function'){try{restoreProgressMark(stage);}catch(e){void e;}}
}

async function __kwInitRuntime(){
// FIX (2026-07-30): tandai boot sudah mulai SEBELUM apa pun lain -- dibaca oleh guard
// controllerchange di index.html/app_production.html supaya reload anti-flash SW tidak
// menembak lagi begitu init() (dan showPinScreen()) sudah jalan. Lihat komentar lengkap
// di blok controllerchange index.html soal bug "PIN muncul 2x".
window.__kwBooted=true;
__kwRestoreInitMark('init-load');
await load();
if(typeof window!=='undefined'&&window.__kwPersistenceRecoveryRequired===true){
  console.warn('[KW] Boot dihentikan: persistence recovery diperlukan.');
  return;
}
// S3295: sisa penanda restore dari halaman yang mati? Catat sebagai diagnostik dan siapkan pesan "Restore Terhenti" (ditampilkan oleh showMain()).
if(typeof restoreInterruptedBoot==='function'){try{await restoreInterruptedBoot();}catch(e){console.warn('[KW] cek restore terhenti gagal:',e);}}
__kwRestoreInitMark('init-setup');
// Dana proyek klien: mulai muat mesinnya (renovasi.js, lazy) SEDINI MUNGKIN supaya halaman pertama langsung memakai angka PRIBADI,
// bukan angka fisik sekilas. Tanpa proyek klien: tidak memuat apa pun. Dengan PIN: dimuat di belakang layar PIN (tidak ditunggu).
let __kwMesinKlien=null;
try{__kwMesinKlien=(typeof siapkanMesinKlienSafe==='function')?siapkanMesinKlienSafe(1500):null;if(__kwMesinKlien&&typeof __kwMesinKlien.catch==='function')__kwMesinKlien.catch(function(e){void e;});/* S2897: selaraskan utang bagi hasil setelah mesin siap (boot & restore); idempoten, no-op tanpa proyek klien */if(__kwMesinKlien&&typeof __kwMesinKlien.then==='function')__kwMesinKlien.then(function(ok){if(ok===true&&typeof renovSyncBagiHasilUtangSemua==='function')renovSyncBagiHasilUtangSemua();}).catch(function(e){void e;});}catch(e){console.warn('[KlienEngine] pemuatan awal gagal:',e);}
if(typeof AIService!=='undefined'&&typeof AIService.wireEvents==='function'){
try{AIService.wireEvents();}catch(e){console.warn('[AIService] wireEvents gagal:',e);}
}
// Sesi 7: daftarkan rule domain FINANCE pertama ke AIDecision (lihat komentar
// registerFinanceAIRules() di modules/finance/tx-list-cashflow.js). Sama
// pola guard/try-catch dgn wireEvents() di atas — 1 domain gagal register
// tidak boleh menjatuhkan boot.
if(typeof registerFinanceAIRules==='function'){
try{registerFinanceAIRules();}catch(e){console.warn('[AIDecision] registerFinanceAIRules gagal:',e);}
}
// Sesi 8: lanjutan Sesi 7 — rule domain VEHICLE/ASSET/DELIVERY (lihat
// komentar masing-masing register*AIRules() di file domainnya).
if(typeof registerVehicleAIRules==='function'){
try{registerVehicleAIRules();}catch(e){console.warn('[AIDecision] registerVehicleAIRules gagal:',e);}
}
if(typeof registerAssetAIRules==='function'){
try{registerAssetAIRules();}catch(e){console.warn('[AIDecision] registerAssetAIRules gagal:',e);}
}
if(typeof registerDeliveryAIRules==='function'){
try{registerDeliveryAIRules();}catch(e){console.warn('[AIDecision] registerDeliveryAIRules gagal:',e);}
}
// TODO.md #1: rule Cross Module pertama (Finance + Delivery), lihat komentar
// registerCrossModuleAIRules() di modules/ai/ai-decision-engine.js. Dipanggil
// setelah domain rules di atas (urutan tidak wajib, tapi lebih runut dibaca).
if(typeof registerCrossModuleAIRules==='function'){
try{registerCrossModuleAIRules();}catch(e){console.warn('[AIDecision] registerCrossModuleAIRules gagal:',e);}
}
applyEffectiveTheme();
setupPWA();
enableSwipeToDismiss('txModal');
enableSwipeToDismiss('worthItModal');
if(navigator.storage&&navigator.storage.persist){
const persistStorage=()=>navigator.storage.persist().catch(()=>{});
if(typeof requestIdleCallback==='function')requestIdleCallback(persistStorage,{timeout:2000});
else setTimeout(persistStorage,0);
}
const now=new Date();
document.getElementById('headerDate').textContent=now.toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'});
__kwInstallRuntimeMaintenance();
const pin=localStorage.getItem('kw_pin');
if(pin){showPinScreen();return;}
// S3196: tanpa PIN, API key AI dimuat lagi dari penyimpanan lokal (sebelumnya hilang tiap app ditutup).
if(typeof loadApiKeyNoPin==='function'){try{loadApiKeyNoPin();}catch(e){void e;}}
if(typeof AIFailover!=='undefined'){try{AIFailover.loadKeysNoPin();}catch(e){void e;}}
const setup=localStorage.getItem('kw_setup');
if(!setup){const ob=document.getElementById('onboard');ob.classList.remove('u-dnone');ob.style.display='flex';updateOnboardPreview();return;}
if(__kwMesinKlien){try{await __kwMesinKlien;}catch(e){void e;/* gagal/lambat: tetap tampil, render ulang menyusul */}}
__kwRestoreInitMark('init-show-main');
showMain();
}
