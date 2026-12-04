// modules/shared/boot-early.js
// SA10a (v1568) — konsolidasi 4 blok <script> inline paling awal di
// index.html/app_production.html (sebelum <script src="...bundle-load-
// guard.js" data-guard-src="app-bundle-a.min.js">) jadi 1 file eksternal.
//
// KENAPA DIGABUNG (bukan 4 file terpisah): keempatnya sama-sama boot-time
// setup TANPA saling bergantung isi satu sama lain, tapi SEMUANYA harus
// tetap jalan sinkron & dalam urutan yang sama seperti sebelumnya (sebelum
// app-bundle-a.min.js dimuat), supaya fungsi/flag global yang mereka pasang
// (_loadScriptOnce, window.__moduleLoadFail, window.__showRuntimeErrorBanner,
// listener 'error'/'unhandledrejection', reload-guard service worker) sudah
// siap dipakai oleh kode yang jalan sesudahnya. Digabung 1 file (bukan 4)
// supaya cuma 1 request tambahan, bukan 4, dan urutan relatif dijamin benar
// oleh urutan literal di file ini (identik dgn urutan 4 blok asal).
//
// FIX (SA10a): dipindah dari 4 blok inline ke sini SUPAYA TIDAK butuh
// 'unsafe-inline' di script-src -- tag pemanggilnya jadi
// <script src="modules/shared/boot-early.js?v=1568"></script> (TANPA
// defer/async, supaya tetap block parsing & jalan di posisi yang sama
// persis dgn 4 blok inline yang digantikannya).



// ===== Blok 1/4: Debug console (Eruda) =====
/* Debug console (Eruda) — aktifkan sekali lewat ?debug=1 di URL, nempel via localStorage.
   Matikan lagi lewat ?debug=0. Tidak aktif buat user biasa. */
(function(){
try{
var params=new URLSearchParams(location.search);
if(params.get('debug')==='1') localStorage.setItem('kw_debug_console','1');
if(params.get('debug')==='0') localStorage.removeItem('kw_debug_console');
if(localStorage.getItem('kw_debug_console')==='1'){
var s=document.createElement('script');
s.src='https://cdn.jsdelivr.net/npm/eruda@3.4.3';
s.onload=function(){ try{ eruda.init(); }catch(e){void e;} };
(document.head||document.documentElement).appendChild(s);
}
}catch(e){void e;}
})();


// ===== Blok 2/4: _loadScriptOnce & ensure*() lazy-load helpers =====
window._loadedScripts=window._loadedScripts||{};
// Sesi 312 BUGFIX (scanner-fatal-perframe-fix): sebelum ini SATU kali gagal
// (404 sesaat/CDN belum sinkron/hiccup jaringan) langsung reject permanen --
// module lazy-load (renovasi.js/sewakios.js/business-intelligence-presenter.js)
// jadi tampil banner "gagal dimuat" walau file-nya ADA, cuma request pertama
// yang gagal. Sekarang retry otomatis 1x dengan cache-buster baru sebelum
// benar-benar menyerah, dan promise gagal dihapus dari cache supaya tab
// dibuka ulang bisa coba lagi (bukan tersangkut gagal selamanya per sesi).
function _loadScriptOnce(src,_isRetry,integrity,crossOrigin){
if(!_isRetry && window._loadedScripts[src])return window._loadedScripts[src];
const p=new Promise((resolve,reject)=>{
const s=document.createElement('script');
s.src=_isRetry?(src+(src.indexOf('?')>-1?'&':'?')+'_retry='+Date.now()):src;
s.async=true;
if(integrity){s.integrity=integrity;s.crossOrigin=crossOrigin||'anonymous';}
let done=false;
let _graceUsed=false;
const timeoutId=setTimeout(function onTimeout(){
if(done)return;
// S2288: JANGAN memulai skrip ke-2 selagi skrip ke-1 masih bisa selesai -- keduanya akan dieksekusi dan
// deklarasi top-level (const/let, mis. BusinessIntelligencePresenter) menjadi 'already been declared'
// (global error banner palsu). Beri masa tunggu tambahan pada elemen yang SAMA; retry skrip baru hanya
// terjadi lewat onerror (kegagalan transport nyata, skrip ke-1 pasti tidak dieksekusi).
if(!_graceUsed){_graceUsed=true;setTimeout(onTimeout,15000);return;}
done=true;
delete window._loadedScripts[src];
reject(new Error('Timeout memuat '+src+' — cek koneksi internet, cache/service worker, atau kalau pakai Brave coba matikan Shields untuk situs ini, lalu coba lagi'));
},15000);
if(timeoutId&&typeof timeoutId.unref==='function')timeoutId.unref();
s.onload=()=>{if(done){window._loadedScripts[src]=Promise.resolve();return;}done=true;clearTimeout(timeoutId);resolve();};
s.onerror=()=>{
if(done)return;done=true;clearTimeout(timeoutId);
delete window._loadedScripts[src];
if(!_isRetry){
// satu kali percobaan ulang otomatis sebelum melaporkan gagal
_loadScriptOnce(src,true,integrity,crossOrigin).then(resolve).catch(reject);
}else{
reject(new Error('Gagal memuat '+src));
}
};
document.head.appendChild(s);
});
if(!_isRetry) window._loadedScripts[src]=p;
return p;
}
function ensureTesseract(){return _loadScriptOnce('https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',false,'sha512-mpQLT7yiRJ06RkhNTYhVnvvr3c71il3h+wEI16ICc+fnFHxrBRoJrMmDJ8iBY04+U/FgTj7xah5Vbltq5pg+aQ==');}
function ensureJsPDF(){return _loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',false,'sha512-qZvrmS2ekKPF2mSznTQsxqPgnpkI4DNTlrdUmTzrDgektczlKNRRhy5X5AAOnx5S09ydFYWWNSfcEqDTTHgtNA==');}
function ensureHtml2Canvas(){return _loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',false,'sha512-BNaRQnYJYiPSqHHDb58B0yaPfCu+Wgds8Gp/gU33kqBtgNS4tSPHuGibyoeqMV/TJlSKda6FXzoEyYGjTe+vXA==');}
// Google Identity Services is an intentional external-script exception: Google publishes
// the client at a non-versioned URL, so a static SRI digest cannot be safely pinned
// without replacing the supported GSI delivery contract. Keep this exception explicit.
function ensureGoogleGSI(){return _loadScriptOnce('https://accounts.google.com/gsi/client');}
function ensureXLSX(){return _loadScriptOnce('https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',false,'sha512-r22gChDnGvBylk90+2e/ycr3RVrDi8DIOkIGNhJlKfuyQM4tIRAI062MaV8sfjQKYVGjOBaZBOA87z+IhZE9DA==');}
// ZXing remains version-pinned. SRI is intentionally deferred until the exact CDN
// bytes can be retrieved and verified; never insert a guessed digest.
function ensureZXing(){return _loadScriptOnce('https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js');}
// Sesi 13 Tahap 1b (lazy-load internal module, DESIGN_lazy-load-modules.md):
// renovasi.js dikeluarkan dari app-bundle-a.min.js (scripts/build.js GROUP_A),
// dimuat on-demand lewat pola _loadScriptOnce() yang sama dgn CDN di atas.
// Dipanggil dari setKeuanganTab() (tx-list-cashflow.js) saat tab Aset & Proyek
// > Proyek Renovasi pertama dibuka.
function ensureRenov(){return _loadScriptOnce('modules/home/renovasi.js?v=1568');}
// sewakios.js dikeluarkan dari app-bundle-a.min.js (scripts/build.js GROUP_A),
// dimuat on-demand lewat pola _loadScriptOnce() yang sama dgn Renov di atas.
// Dipanggil dari setKeuanganTab() (tx-list-cashflow.js) saat tab Aset & Proyek
// pertama dibuka.
function ensureSewaKios(){return _loadScriptOnce('modules/business/sewakios.js?v=1568');}
// business-intelligence-presenter.js dikeluarkan dari app-bundle-b.min.js
// (scripts/build.js GROUP_B), dimuat on-demand lewat pola sama.
// Dipanggil dari setShopTab() (cobek-io.js) saat tab Shop > Business
// Intelligence pertama dibuka.
function ensureBusinessIntelligence(){return _loadScriptOnce('modules/shop/business-intelligence-presenter.js?v=1568');}
// S2254: diagnostic test-case modules are lazy. self-test.js remains eager because it preserves the existing 2.5s diagnostic auto-run contract.
function ensureDiagnosticCases(){
  if(window.__kwDiagnosticCasesPromise) return window.__kwDiagnosticCasesPromise;
  const v='2208';
  window.__kwDiagnosticCasesPromise=_loadScriptOnce('modules/shared/self-test-cases-a.js?v='+v)
    .then(()=>_loadScriptOnce('modules/shared/self-test-cases-b.js?v='+v))
    .catch((err)=>{ window.__kwDiagnosticCasesPromise=null; throw err; });
  return window.__kwDiagnosticCasesPromise;
}
// S2261: self-test.js sendiri adalah harness diagnostik, bukan runtime bisnis.
// Lazy-load seluruh harness; case registry tetap lazy setelah harness tersedia.
// Auto-run dipicu di sini agar kontrak lama (2.5s setelah bootstrap) tetap sama.
function ensureSelfTest(){
  if(window.__kwSelfTestPromise) return window.__kwSelfTestPromise;
  const v='2208';
  window.__kwSelfTestPromise=_loadScriptOnce('self-test.js?v='+v)
    .catch((err)=>{ window.__kwSelfTestPromise=null; throw err; });
  return window.__kwSelfTestPromise;
}
function ensureDiagnostics(){return ensureSelfTest();}
// S2288 PERF/SAFETY: auto-run self-test sekarang OPT-IN. Dulu jalan otomatis 2.5s setelah boot di DATA ASLI
// (menyapu semua sub-tab Car Notes, mengganti D.bbmLogs sementara, menyentuh kw_pin/kw_v4, menekan toast) tepat
// saat user mulai memakai app -> beku & toast hilang. Aktifkan lewat ?selftest=1 (nempel) / ?selftest=0 (matikan),
// atau localStorage.kw_selftest_auto='1'. Tes manual di Pengaturan > Diagnostik tetap berfungsi seperti biasa.
function _kwSelfTestAutoEnabled(){
  try{
    var q=new URLSearchParams(location.search).get('selftest');
    if(q==='1')localStorage.setItem('kw_selftest_auto','1');
    if(q==='0')localStorage.removeItem('kw_selftest_auto');
    return localStorage.getItem('kw_selftest_auto')==='1';
  }catch(_e){return false;}
}
setTimeout(()=>{
  if(!_kwSelfTestAutoEnabled())return;
  ensureSelfTest().then(()=>{
    if(typeof autoRunSelfTestIfNeeded==='function') return autoRunSelfTestIfNeeded();
  }).catch((err)=>{
    console.error('[S2261] Auto self-test bootstrap gagal:',err);
  });
},2500);



// ===== Blok 3/4: __moduleLoadFail & global runtime error banner =====
window.__moduleLoadFail=function(name){
try{
var b=document.createElement('div');
b.setAttribute('data-module-fail-banner','1');
b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#c0392b;color:#fff;padding:10px 14px;font:600 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3);';
b.textContent='⚠️ File '+name+' gagal dimuat -- fitur aplikasi bisa error/blank. Cek koneksi internet lalu refresh, atau pastikan file '+name+' ada di hosting yang sama.';
var closeBtn=document.createElement('span');
closeBtn.textContent=' ✕';
closeBtn.style.cssText='cursor:pointer;margin-left:10px;font-weight:900;';
closeBtn.onclick=function(){b.remove();};
b.appendChild(closeBtn);
(document.body||document.documentElement).appendChild(b);
}catch(_e){ console.error('Gagal tampilkan banner error modul:',_e); }
};
// BUGFIX: sebelum ini TIDAK ADA penangkap error runtime global -- kalau ada SATU exception
// tak tertangkap di mana pun (paling sering di app-bootstrap.js saat Object.assign(window,{...})
// atau di dalam init()), sisa kode boot script langsung berhenti TANPA pesan apa pun ke user.
// Efeknya: banyak fitur yang sama sekali tidak berhubungan (mis. semua tombol Scan & semua
// notifikasi) "mati" bersamaan dalam satu kali reload, dan satu-satunya jejak errornya cuma ada
// di DevTools Console (yang mayoritas user tidak buka) -- gejalanya jadi "app diam total", susah
// dibedakan dari sekadar lambat/loading. Handler di bawah menampilkan banner yang sama dengan
// __moduleLoadFail supaya SETIAP error runtime tak tertangkap langsung kelihatan oleh user &
// gampang dilaporkan, alih-alih diam senyap.
window.__runtimeErrorBannerShown=false;
window.__showRuntimeErrorBanner=function(msg){
try{
if(window.__runtimeErrorBannerShown)return; // 1 banner cukup, jangan spam kalau errornya beruntun
window.__runtimeErrorBannerShown=true;
var b=document.createElement('div');
b.setAttribute('data-runtime-error-banner','1');
b.style.cssText='position:fixed;top:0;left:0;right:0;z-index:99999;background:#c0392b;color:#fff;padding:10px 14px;font:600 13px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,.3);';
b.textContent='⚠️ Terjadi error yang membuat sebagian/seluruh fitur (termasuk Scan & Notifikasi) mungkin tidak berfungsi: '+msg+'. Coba refresh halaman; kalau masih berulang, laporkan pesan ini ke pengembang.';
var closeBtn=document.createElement('span');
closeBtn.textContent=' ✕';
closeBtn.style.cssText='cursor:pointer;margin-left:10px;font-weight:900;';
closeBtn.onclick=function(){b.remove();};
b.appendChild(closeBtn);
(document.body||document.documentElement).appendChild(b);
}catch(_e){ console.error('Gagal tampilkan banner error runtime:',_e); }
};
window.addEventListener('error',function(ev){
try{
var msg=(ev&&ev.message)?ev.message:'Unknown error';
var loc=(ev&&ev.filename)?(' ('+ev.filename+':'+ev.lineno+')'):'';
console.error('[Global Error]',msg+loc,ev&&ev.error);
window.__showRuntimeErrorBanner(msg);
}catch(_e){void _e;}
});
window.addEventListener('unhandledrejection',function(ev){
try{
var reason=ev&&ev.reason;
var msg=(reason&&reason.message)?reason.message:String(reason);
console.error('[Unhandled Promise Rejection]',reason);
window.__showRuntimeErrorBanner(msg);
}catch(_e){void _e;}
});


// ===== Blok 4/4: Anti-flash reload saat Service Worker controllerchange =====
/* FIX: tab yang sudah kebuka duluan bisa masih dikontrol SW versi lama
   (skipWaiting/clients.claim ga instan ganti controller tab yg lagi aktif),
   jadi HTML lama sempat ke-paint dulu sebelum JS baru koreksi tampilan
   (nyebabin "flash" onboard->pin atau sebaliknya). Reload sekali otomatis
   begitu controller SW berganti, guard sessionStorage biar ga infinite loop.
   FIX (2026-07-30): guard TAMBAHAN window.__kwBooted -- sebelumnya listener ini
   reload TANPA syarat kapan pun controllerchange nyala, termasuk SETELAH init()
   sempat jalan & showPinScreen() sudah tampil (controllerchange SW baru aktif/
   claim client-nya sering baru nyala beberapa saat SETELAH init() selesai, bukan
   cuma sebelum paint pertama). Efeknya: user sudah lihat/mulai ketik PIN, tiba-tiba
   ke-reload paksa -> app boot ulang dari nol -> layar PIN "muncul 2x" + reload
   bundle besar bikin serasa "loading lama". Guard ini di-set oleh init()
   (self-test.js) PERSIS begitu init() mulai jalan -- kalau boot sudah lewat
   titik itu, reload anti-flash ini dilewati (tujuan awalnya cuma menghindari
   flash SEBELUM boot, bukan menginterupsi sesi yang sudah berjalan). Update SW
   berikutnya tetap otomatis kepakai di sesi/reload berikutnya seperti biasa. */
(function(){
try{
if(!('serviceWorker' in navigator))return;
navigator.serviceWorker.addEventListener('controllerchange',function(){
if(sessionStorage.getItem('kw_sw_reloaded')==='1')return;
if(window.__kwBooted)return;
sessionStorage.setItem('kw_sw_reloaded','1');
window.location.reload();
});
}catch(e){void e;}
})();

// S3084 PERF: smoke-test.js hanya aktif di mode dev (kondisi sama dgn isDevMode() di file itu) dan langsung return di
// produksi. Dulu dimuat + diprecache untuk semua pengguna; sekarang hanya dimuat bila mode dev, setelah DOM siap.
(function(){
try{
var dev=new URLSearchParams(location.search).get('dev')==='1'||localStorage.getItem('kw_dev')==='1'||location.protocol==='file:'||location.hostname==='localhost'||location.hostname==='127.0.0.1';
if(!dev)return;
var cs=document.currentScript,m=cs&&/[?&]v=(\d+)/.exec(cs.src||'');
var src='modules/shared/smoke-test.js'+(m?'?v='+m[1]:'');
document.addEventListener('DOMContentLoaded',function(){_loadScriptOnce(src).catch(function(e){void e;});});
// S3088: penanda performa (User Timing) khusus mode dev, dimuat di titik yang sama; tidak diprecache, 0 efek di produksi.
var perfSrc='modules/shared/perf-marks.js'+(m?'?v='+m[1]:'');
_loadScriptOnce(perfSrc).catch(function(e){void e;});
}catch(e){void e;}
})();
