// error-handler.js — Domain Error Handler Global: tangkap error tak tertangani (uncaught error &
// Dipindah ke modules/shared/error-handler.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// unhandled promise rejection) di seluruh app, catat ke console utk debugging, dan tampilkan toast
// singkat yang ramah ke pengguna (dibatasi maksimal 1x per 3 detik biar tidak spam kalau error
// beruntun) lewat `_friendlyErrorNotice`.
// Dipindah dari features-helpers-global-security.js (v77) — potongan KESEPULUH stlh
// kalkulator-input.js (v69), keamanan-pin.js (v70), modal-navigasi.js (v71),
// reset-gaji-mingguan.js (v72), debug-console.js/pengaturan-search.js (v73), onboarding.js (v74),
// diagnostik-versi.js (v75), format-tema.js (v76). Domain PALING mandiri sejauh ini: `_lastErrorToastAt`
// & `_friendlyErrorNotice` TIDAK dipakai/direferensi sama sekali dari file lain (dicek `grep -rn`,
// 0 hasil di luar file ini) — cuma dipanggil dari 2 listener `window.addEventListener` di bawah,
// yang juga ikut pindah.
// Satu2nya dependensi luar: `toast()` (format-tema.js), diakses lewat `typeof toast==='function'`
// (fallback ke console.warn kalau belum siap) — pola yang sama seperti sebelum dipindah.
// PENTING: file ini HARUS dimuat SETELAH format-tema.js (biar toast() sudah ada saat error
// pertama mungkin terjadi), walau tetap aman kalau belum krn ada typeof-check.
let _lastErrorToastAt=0;
function _friendlyErrorNotice(msg){
const now=Date.now();
if(now-_lastErrorToastAt<3000)return;
_lastErrorToastAt=now;
try{
const safeMsg=(typeof PWAProductionHardening!=='undefined'&&PWAProductionHardening&&typeof PWAProductionHardening.sanitizeErrorMessage==='function')?PWAProductionHardening.sanitizeErrorMessage(msg):String(msg==null?'':msg).slice(0,120);
const detail=safeMsg?(': '+safeMsg):'';
if(typeof toast==='function'){
toast('⚠️ Ada error kecil, coba ulangi aksi terakhir'+detail,5000);
}else{
console.warn('App error (toast belum siap):',msg);
}
}catch(_e){void _e;}
}
// S3221: log error persisten (ring buffer 40 entri, dedup, tanpa URL/path) supaya diagnosa tidak hilang setelah reload.
const KW_ERRLOG_KEY='kw_error_log',KW_ERRLOG_MAX=40;
function _errLogClean(v){
const raw=String(v&&v.message!=null?v.message:v==null?'':v);
return raw.replace(/(?:https?:\/\/|file:\/\/)[^\s)]+/gi,'[resource]').replace(/(?:[A-Za-z]:\\|\\\\)[^\s)]+/g,'[path]').replace(/\s+/g,' ').slice(0,160);
}
function _errLogRead(){try{const a=JSON.parse(localStorage.getItem(KW_ERRLOG_KEY)||'[]');return Array.isArray(a)?a:[];}catch(_e){void _e;return[];}}
function _errLogWrite(a){try{localStorage.setItem(KW_ERRLOG_KEY,JSON.stringify(a));}catch(_e){void _e;}}
function _errLogRecord(kind,msg,where){
try{
const m=_errLogClean(msg);if(!m)return;
const w=String(where||'').replace(/^.*\//,'').slice(0,60);
const list=_errLogRead(),now=new Date().toISOString(),hit=list.find(x=>x&&x.k===kind&&x.m===m&&x.w===w);
if(hit){hit.n=(hit.n||1)+1;hit.t=now;}else{list.push({t:now,k:kind,m,w,n:1});while(list.length>KW_ERRLOG_MAX)list.shift();}
_errLogWrite(list);
}catch(_e){void _e;}
}
function _errLogBuild(){try{const sc=document.querySelector('script[src*="app-bundle"]');const m=sc&&sc.getAttribute('src').match(/[?&]v=([^&]+)/);return m?m[1]:'?';}catch(_e){void _e;return'?';}}
window.KWErrorLog={
list:_errLogRead,
clear:function(){try{localStorage.removeItem(KW_ERRLOG_KEY);}catch(_e){void _e;}},
report:function(){
const l=_errLogRead();
const head='Laporan error KW — '+new Date().toISOString()+' — build '+_errLogBuild()+' — '+l.length+' entri';
return head+'\n'+l.map(x=>x.t+' ['+x.k+'] x'+(x.n||1)+' '+x.m+(x.w?' @'+x.w:'')).join('\n');
}
};
function kwCopyErrorLog(){
const txt=window.KWErrorLog.report();
const done=function(){if(typeof toast==='function')toast('✅ Laporan error disalin ('+window.KWErrorLog.list().length+' entri)');};
try{if(navigator.clipboard&&typeof navigator.clipboard.writeText==='function'){navigator.clipboard.writeText(txt).then(done,function(){if(typeof toast==='function')toast('⚠️ Gagal menyalin laporan');});return;}}catch(_e){void _e;}
if(typeof toast==='function')toast('⚠️ Clipboard tidak tersedia');
}
function kwClearErrorLog(){window.KWErrorLog.clear();if(typeof toast==='function')toast('🧹 Log error dihapus');}
window.addEventListener('error',function(e){
console.error('Uncaught error:',e.error||e.message,e.filename,e.lineno);
_errLogRecord('error',e.message,(e.filename||'')+(e.lineno?':'+e.lineno:''));
_friendlyErrorNotice(e.message);
});
window.addEventListener('unhandledrejection',function(e){
console.error('Unhandled promise rejection:',e.reason);
_errLogRecord('promise',e.reason,'');
_friendlyErrorNotice(e.reason);
});
