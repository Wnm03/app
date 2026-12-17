// debug-console.js — explicit opt-in developer console.
// Production does not initialize Eruda merely because this module is loaded.
// The only activation path in this module is the explicit Settings toggle.
const KW_DEBUG_CONSOLE_KEY='kw_debug_console';
function _isDebugConsoleOptedIn(){
try{return localStorage.getItem(KW_DEBUG_CONSOLE_KEY)==='1';}catch(e){return false;}
}
function updateDebugConsoleBtn(){
const btn=document.getElementById('btnToggleDebugConsole');
if(!btn)return;
const active=_isDebugConsoleOptedIn();
btn.textContent=active?'🐞 Matikan Debug Console':'🐞 Aktifkan Debug Console';
btn.setAttribute('aria-pressed',active?'true':'false');
}
function toggleDebugConsole(){
// Explicit user action only: this function is the opt-in boundary.
const active=_isDebugConsoleOptedIn();
if(active){
try{localStorage.removeItem(KW_DEBUG_CONSOLE_KEY);}catch(e){void e;}
try{if(window.eruda)eruda.destroy();}catch(e){void e;}
toast('🐞 Debug console dimatikan');
updateDebugConsoleBtn();
return;
}
try{localStorage.setItem(KW_DEBUG_CONSOLE_KEY,'1');}catch(e){
console.warn('Debug console tidak dapat diaktifkan: localStorage tidak tersedia.',e);
updateDebugConsoleBtn();
return;
}
if(window.eruda){
try{eruda.init();}catch(e){void e;}
toast('🐞 Debug console diaktifkan');
updateDebugConsoleBtn();
return;
}
const s=document.createElement('script');
s.src='https://cdn.jsdelivr.net/npm/eruda@3.4.3';
s.async=true;
s.onload=function(){
try{eruda.init();toast('🐞 Debug console diaktifkan');}
catch(e){try{localStorage.removeItem(KW_DEBUG_CONSOLE_KEY);}catch(_e){void _e;}toast('⚠️ Gagal menyalakan debug console: '+e.message);}
updateDebugConsoleBtn();
};
s.onerror=function(){
try{localStorage.removeItem(KW_DEBUG_CONSOLE_KEY);}catch(e){void e;}
toast('⚠️ Gagal memuat debug console (butuh internet saat pertama kali aktif)');
updateDebugConsoleBtn();
};
(document.head||document.documentElement).appendChild(s);
}

// S3402: pintu masuk mode pengembang dari HP. Ketuk "Versi build" (Pengaturan > Diagnostik > Tentang Aplikasi)
// 7x dalam jeda <=2 detik antar ketukan -> localStorage kw_dev='1' (dibaca isDevMode()). Ketuk 7x lagi untuk mematikan.
// Mode pengembang yang aktif karena ?dev=1 / file:// / localhost tidak bisa dimatikan dari sini.
let _kwDevTapCount=0,_kwDevTapLast=0;
function tapBuildVersionForDev(){
const now=Date.now();
_kwDevTapCount=(now-_kwDevTapLast<=2000)?_kwDevTapCount+1:1;
_kwDevTapLast=now;
if(_kwDevTapCount<7)return;
_kwDevTapCount=0;
let stored=false;
try{stored=localStorage.getItem('kw_dev')==='1';}catch(e){void e;}
if(stored){
try{localStorage.removeItem('kw_dev');}catch(e){void e;}
toast('🛠️ Mode pengembang dimatikan');
}else if(typeof isDevMode==='function'&&isDevMode()){
toast('🛠️ Mode pengembang aktif (dari ?dev=1, file:// atau localhost)');
return;
}else{
try{localStorage.setItem('kw_dev','1');}catch(e){toast('⚠️ Mode pengembang tidak bisa diaktifkan: penyimpanan browser tidak tersedia');return;}
toast('🛠️ Mode pengembang diaktifkan');
}
if(typeof renderSettings==='function')renderSettings();
}
