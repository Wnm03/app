// modal-navigasi.js — Domain Modal Generik & Navigasi Halaman: modal konfirmasi/prompt/pilihan/info/pin
// Dipindah ke modules/shared/modal-navigasi.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// (askConfirm/showPromptModal/showChoiceModal/showAlertModal/showPinPromptModal & pasangan _xxxAnswer/_xxxSubmit-nya),
// buka/tutup modal & quick-switcher (openModal/closeModal/openQS/closeQS/_syncNavVisibilityForModals),
// swipe-to-dismiss modal (enableSwipeToDismiss), pindah halaman (showPage/refreshCurrentPage), dan
// collapse/expand kartu di halaman (toggleCardCollapse/applyOneCardCollapsePref/applyCardCollapsePrefs).
// Dipindah dari features-helpers-global-security.js (v71) — potongan KETIGA stlh kalkulator-input.js
// (v69) & keamanan-pin.js (v70). Blok ini dipilih krn 1 domain UI generik yang murni, kontigu (tidak
// diselang domain lain seperti 2 potongan sebelumnya), murni DOM + localStorage, TIDAK bergantung ke D
// atau state aplikasi lain sama sekali. Cuma 2 pengecualian aman: `closeModal()` cek
// `typeof WorthIt!=='undefined'` (guarded, pola lama) sebelum akses WorthIt.pendingBuyId, dan
// `showPage()` memanggil `renderPageContent()` (di modules-render.js, GROUP_A) lewat variabel global saat
// tombol nav diklik — bukan saat file dimuat. TIDAK ada kode top-level yang jalan sendiri saat file
// di-load (semua cuma deklarasi function/let).
// Dipanggil dari HAMPIR SEMUA file lain (askConfirm/openModal/closeModal dipakai di ~20 file, dst) —
// semua lewat nama global saat runtime (klik tombol / data-action di HTML / dalam fungsi lain), bukan
// referensi lokal ke file, jadi aman dipindah ke file sendiri.
// PENTING: file ini HARUS dimuat SETELAH features-helpers-global-security.js (butuh escapeHtml(), dipakai
// showChoiceModal utk render tombol pilihan).
//
// BUGFIX (audit "tombol Bayar/Riwayat macet, 0 toast", laporan user): kelima dialog custom
// di bawah (confirm/prompt/choice/alert/pin) dulu masing-masing cuma punya SATU variabel
// resolver module-scope (mis. `_confirmResolve`). Kalau fungsi show-nya terpanggil 2x
// sebelum jawaban pertama masuk (mis. double-tap tombol "Bayar" di layar sentuh -- SANGAT
// umum -- atau 2 alur berbeda yang kebetulan sama-sama minta konfirmasi), panggilan kedua
// MENIMPA resolver panggilan pertama: Promise pertama jadi orphan, tidak pernah
// resolve/reject, tidak ada error/toast (dispatcher klik di features-helpers-global-
// security.js cuma nangkep REJECT, bukan promise yang cuma diam menggantung selamanya).
// Fix: _queueDialog() di bawah menyimpan SEMUA permintaan (bukan cuma yang terakhir) di
// antrean per-jenis dialog; permintaan berikutnya BARU ditampilkan setelah yang sebelumnya
// dijawab, jadi tidak ada satupun Promise yang hilang/orphan. 0 perubahan pada pemanggil
// (askConfirm()/showPromptModal()/dst tetap 1 pemanggilan = 1 Promise seperti sebelumnya).
// BUGFIX (audit lanjutan v1026 — celah ScannerSession self-heal, laporan
// user "confirmModalOverlay tidak melewati openModal()"): v1026 memasang
// self-heal ScannerSession (ScannerSession.isActive(), lihat komentar
// lengkap di openModal() bawah) TAPI cuma di openModal(). 5 dialog custom
// (askConfirm/showPromptModal/showChoiceModal/showAlertModal/
// showPinPromptModal) semuanya TIDAK lewat openModal() -- overlay-nya
// langsung di-classList.add('open') sendiri lewat _queueDialog() di bawah.
// Kalau body.scanner-session-active nyangkut (skenario SAMA PERSIS spt
// fix v1026: proses tutup kamera scan terputus), dialog2 ini kena gejala
// identik -- classList 'open' sukses ditambahkan scr JS, tapi CSS
// _scannerSessionEnsureStyle() men-display:none!important overlay-nya DAN
// #toast, jadi dialog "macet total" tanpa jejak. Ini serius krn askConfirm()
// dipakai di ~20 file utk konfirmasi aksi DESTRUKTIF (hapus transaksi/akun/
// dll) -- user bisa kejebak tanpa jalan keluar selain reload penuh.
// Fix: 1 titik guard (_dialogSelfHeal()) dipanggil dari _queueDialog() --
// otomatis meng-cover SEMUA 5 dialog di atas krn semuanya lewat helper ini,
// dipanggil lagi di _resolveDialog() saat dialog berikutnya di antrean
// digilir (supaya self-heal juga jalan utk dialog yang sempat menunggu di
// antrean, bukan cuma dialog pertama). Pola SAMA PERSIS openModal()/
// showPage() (fix v1026) -- 0 perubahan API, 0 breaking change ke pemanggil
// existing (askConfirm()/showPromptModal()/dst tetap 1 pemanggilan = 1
// Promise seperti sebelumnya).
function _dialogSelfHeal(){
if(typeof ScannerSession!=='undefined' && ScannerSession && typeof ScannerSession.isActive==='function'){
ScannerSession.isActive();
}
}
// FIX (audit opacity-stuck-0): helper dipakai 5 dialog custom di bawah
// (askConfirm/showPromptModal/showChoiceModal/showAlertModal/showPinPromptModal),
// semuanya classList.add('open') langsung tanpa lewat openModal() -- pola identik
// yg kena race "animation overlayIn gagal terinstansiasi, opacity macet 0
// permanen" (lihat komentar lengkap di openModal()). Titik tunggal ini dipakai
// supaya fix-nya otomatis cover semua 5 dialog sekaligus.
function _openDialogOverlay(el){
// S3272: overlay dialog ada di dalam #mainApp yang masih display:none selama onboarding/PIN -> dialog (mis. "PIN harus 4 digit") tidak pernah terlihat. Pindahkan ke <body> bila induknya tersembunyi.
try{const _par=el.parentElement;if(_par&&_par!==document.body&&_par.getClientRects&&!_par.getClientRects().length)document.body.appendChild(el);}catch(e){void e;}
el.classList.add('open');
void el.offsetWidth;
// FIX (audit UI/UX aksesibilitas keyboard, lanjutan sesi focus-trap
// openModal/closeModal): titik tunggal ini dipakai SEMUA 5 dialog custom
// (askConfirm/showPromptModal/showChoiceModal/showAlertModal/
// showPinPromptModal, lihat komentar di atas), jadi cukup 1 pemanggilan
// di sini utk cover semuanya sekaligus -- reuse penuh
// _focusTrapActivate() yang sudah ada (dipakai openModal() juga), 0 fungsi
// baru ditambah.
_focusTrapActivate(el);
}
function _queueDialog(store,renderFn){
return new Promise((resolve)=>{
store.queue.push({resolve,renderFn});
if(store.queue.length===1){ _dialogSelfHeal(); renderFn(); }
});
}
function _resolveDialog(store,overlayId,val){
const el=document.getElementById(overlayId);
el.classList.remove('open');
_focusTrapDeactivate(el);
const cur=store.queue.shift();
if(cur)cur.resolve(val);
if(store._renderTimer!=null){ clearTimeout(store._renderTimer); store._renderTimer=null; }
if(store.queue.length) store._renderTimer=setTimeout(()=>{ store._renderTimer=null; if(store.queue.length){ _dialogSelfHeal(); store.queue[0].renderFn(); } },0);
}
const _confirmStore={queue:[]};
function askConfirm(message,opts){
opts=opts||{};
return _queueDialog(_confirmStore,()=>{
document.getElementById('confirmModalIcon').textContent=opts.icon||'⚠️';
document.getElementById('confirmModalTitle').textContent=opts.title||'Konfirmasi';
document.getElementById('confirmModalMsg').textContent=message;
const okBtn=document.getElementById('confirmModalOk');
okBtn.textContent=opts.okText||'Ya, Lanjutkan';
okBtn.className='btn btn-full '+(opts.danger===false?'btn-primary':'btn-danger');
document.getElementById('confirmModalCancel').textContent=opts.cancelText||'Batal';
_openDialogOverlay(document.getElementById('confirmModalOverlay'));
});
}
function _confirmModalAnswer(val){
_resolveDialog(_confirmStore,'confirmModalOverlay',val);
}
const _promptStore={queue:[]};
function showPromptModal(opts){
opts=opts||{};
const overlay=document.getElementById('promptModalOverlay');
if(!overlay){ return Promise.resolve(prompt(opts.message||'',opts.defaultValue!=null?String(opts.defaultValue):'')); }
return _queueDialog(_promptStore,()=>{
overlay._validateFn=opts.validate||null;
document.getElementById('promptModalIcon').textContent=opts.icon||'✏️';
document.getElementById('promptModalTitle').textContent=opts.title||'Isi Data';
const msgEl=document.getElementById('promptModalMsg');
msgEl.textContent=opts.message||'';
msgEl.style.display=opts.message?'':'none';
const input=document.getElementById('promptModalInput');
input.type=opts.inputType||'text';
input.inputMode=opts.inputMode||(opts.inputType==='number'?'decimal':'text');
input.placeholder=opts.placeholder||'';
input.value=opts.defaultValue!=null?String(opts.defaultValue):'';
document.getElementById('promptModalError').textContent='';
document.getElementById('promptModalOkBtn').textContent=opts.okText||'Simpan';
document.getElementById('promptModalCancelBtn').textContent=opts.cancelText||'Batal';
_openDialogOverlay(overlay);
setTimeout(()=>{input.focus();input.select();},50);
});
}
function _promptModalSubmit(){
const overlay=document.getElementById('promptModalOverlay');
const input=document.getElementById('promptModalInput');
const val=input.value;
if(overlay._validateFn){
const err=overlay._validateFn(val);
if(err){ document.getElementById('promptModalError').textContent=err; return; }
}
_resolveDialog(_promptStore,'promptModalOverlay',val);
}
function _promptModalAnswer(val){
_resolveDialog(_promptStore,'promptModalOverlay',val);
}
const _choiceStore={queue:[]};
function showChoiceModal(opts){
opts=opts||{};
const choices=opts.choices||[];
const overlay=document.getElementById('choiceModalOverlay');
if(!overlay){
const pilihan=choices.map((c,i)=>`${i+1}. ${c.label}`).join('\n');
const idxStr=prompt((opts.message||'Pilih:')+'\n'+pilihan+'\n\nKetik nomor:','1');
if(idxStr===null)return Promise.resolve(null);
const idx=parseInt(idxStr)-1;
return Promise.resolve(choices[idx]?idx:null);
}
return _queueDialog(_choiceStore,()=>{
document.getElementById('choiceModalTitle').textContent=opts.title||'Pilih';
const msgEl=document.getElementById('choiceModalMsg');
msgEl.textContent=opts.message||'';
msgEl.style.display=opts.message?'':'none';
const list=document.getElementById('choiceModalList');
list.innerHTML=choices.map((c,i)=>`<button class="btn ${c.primary?'btn-primary':'btn-ghost'} btn-full" style="justify-content:flex-start;text-align:left" data-action="_choiceModalAnswer" data-args="${escapeHtml(JSON.stringify([i]))}">${escapeHtml(c.label)}</button>`).join('');
_openDialogOverlay(document.getElementById('choiceModalOverlay'));
});
}
function _choiceModalAnswer(idx){
_resolveDialog(_choiceStore,'choiceModalOverlay',idx);
}
const _infoStore={queue:[]};
function showAlertModal(message,opts){
opts=opts||{};
const overlay=document.getElementById('infoModalOverlay');
if(!overlay){ alert(message); return Promise.resolve(); }
return _queueDialog(_infoStore,()=>{
document.getElementById('infoModalIcon').textContent=opts.icon||'⚠️';
document.getElementById('infoModalTitle').textContent=opts.title||'Perhatian';
document.getElementById('infoModalMsg').textContent=message;
document.getElementById('infoModalOk').textContent=opts.okText||'Mengerti';
_openDialogOverlay(overlay);
});
}
function _infoModalAnswer(){
_resolveDialog(_infoStore,'infoModalOverlay',true);
}
const _pinPromptStore={queue:[]};
function showPinPromptModal(opts){
opts=opts||{};
const overlay=document.getElementById('pinPromptModalOverlay');
if(!overlay){ return Promise.resolve(prompt(opts.message||'PIN baru (4 digit):')); }
return _queueDialog(_pinPromptStore,()=>{
document.getElementById('pinPromptModalTitle').textContent=opts.title||'Ganti PIN';
document.getElementById('pinPromptModalMsg').textContent=opts.message||'Masukkan PIN baru (4 digit angka)';
const input=document.getElementById('pinPromptInput');
input.value='';
document.getElementById('pinPromptError').textContent='';
_openDialogOverlay(overlay);
setTimeout(()=>input.focus(),50);
});
}
function _pinPromptSubmit(){
const input=document.getElementById('pinPromptInput');
const val=(input.value||'').trim();
if(val.length!==4){ document.getElementById('pinPromptError').textContent='PIN harus 4 digit angka.'; return; }
_resolveDialog(_pinPromptStore,'pinPromptModalOverlay',val);
}
function _pinPromptAnswer(val){
_resolveDialog(_pinPromptStore,'pinPromptModalOverlay',val);
}
// AUDIT UI/UX 2026-08 (bug: "klik tab Laporan tidak mengarah ke data yang
// sedang ditampilkan", laporan user, + audit menyeluruh lanjutan): SEMUA
// fungsi ganti-subtab di app ini (setLaporanTab/setKelolaTab/setAsetTab/
// setCnInsightTab/setCnBbmTab/setPjkTab/setKeuanganTab/setShopTab/setCnTab/
// setPajakTab/setSettingsTab/setBillListTab/BudgetTabs.switchTo/
// DashboardHub.applySectionTab) murni toggle class 'u-dnone' -- TIDAK
// PERNAH scroll ke tombol/tab yang baru aktif. Kalau user sudah scroll
// turun sebelum klik, halaman tetap di posisi scroll lama & konten baru
// bisa jatuh di luar viewport -- kelihatan seperti klik "tidak ngefek".
// Helper generik, dipanggil dari 14 titik di atas dgn tombol yang baru
// jadi aktif -- diberi 2 lapis guard (typeof method + try/catch) supaya
// aman dipanggil dari sandbox test manapun (banyak test pakai fake
// document/element minimal yang tidak selalu punya scrollIntoView) tanpa
// perlu tahu detail tiap mock. 0 perubahan DOM/behaviour lain.
function scrollTabBarIntoView(el){
// S679 (rekomendasi #3 audit S677): tambah flash-highlight setelah scroll,
// pola SAMA PERSIS dgn goToList()/DashboardHub.jumpToTarget() (remove ->
// void offsetWidth (force reflow) -> add -> setTimeout remove 1200ms).
// Ditaruh DI SINI (1 titik, bukan diulang di 14 fungsi pemanggil) supaya
// otomatis berlaku ke semua 14 titik ganti-tab yang sudah panggil helper
// ini -- 0 perubahan di 14 fungsi tsb.
try{
if(el && typeof el.scrollIntoView==='function'){
const run=()=>{
// S2313 U-04: 'start' menggulung halaman ~539px saat render awal Mobil; 'nearest' hanya menggulung bila tab di luar layar.
// S3272: kalau tab berada di luar layar SECARA VERTIKAL (render awal di HP pendek, mis. 360x640), jangan gulung halaman --
// itu membuat #scrollRoot ikut turun ~233px dan nav-scroll.js menyembunyikan nav bawah. Cukup gulung bar tab secara horizontal.
// S3359: 'nearest' tetap menggulung ~25px saat tab hanya TERPOTONG sebagian (mis. di bawah header/nav) -- itu penyebab auto-scroll 25px saat app dibuka.
// Halaman kini hanya digulung bila tab benar-benar ada di ATAS layar (top<0); selain itu cukup geser bar tab ke samping.
let _vertOff=false;
try{const _r=el.getBoundingClientRect();_vertOff=!(_r.top<0);}catch(e){void e;}
if(_vertOff){
try{const _bar=el.parentElement;if(_bar&&_bar.scrollWidth>_bar.clientWidth){_bar.scrollLeft=Math.max(0,el.offsetLeft-(_bar.clientWidth-el.offsetWidth)/2);}}catch(e){void e;}
}else{
try{ el.scrollIntoView({behavior:'smooth',block:'nearest',inline:'nearest'}); }catch(e){void e;}
}
try{
if(el.classList && typeof el.classList.add==='function'){
el.classList.remove('flash-highlight');
void el.offsetWidth;
el.classList.add('flash-highlight');
if(typeof setTimeout==='function') setTimeout(()=>{ try{ el.classList.remove('flash-highlight'); }catch(e){void e;} },1200);
}
}catch(e){void e;}
};
if(typeof requestAnimationFrame==='function') requestAnimationFrame(run);
else run();
}
}catch(e){void e;}
}
// FIX (S41/S42): cancel all custom dialog queues on forced tab navigation and
// prevent a previously scheduled queue-render timer from resurrecting a canceled dialog.
function _cancelDialogQueue(store,overlayId,value){
if(store._renderTimer!=null){ clearTimeout(store._renderTimer); store._renderTimer=null; }
const el=document.getElementById(overlayId);
if(el){
  el.classList.remove('open');
  el.classList.remove('closing');
  _focusTrapDeactivate(el);
}
const pending=store.queue.splice(0);
pending.forEach(item=>{ try{item.resolve(value);}catch(e){void e;} });
}
function _cancelAllCustomDialogQueues(){
_cancelDialogQueue(_confirmStore,'confirmModalOverlay',false);
_cancelDialogQueue(_promptStore,'promptModalOverlay',null);
_cancelDialogQueue(_choiceStore,'choiceModalOverlay',null);
_cancelDialogQueue(_infoStore,'infoModalOverlay',true);
_cancelDialogQueue(_pinPromptStore,'pinPromptModalOverlay',null);
}
let _mainAppNavPopInProgress=false;
const _MAIN_APP_NAV_PAGES=new Set(['dashboard-hub','keuangan','shop','aset','carnotes','pajak','settings']);
function _mainAppNavState(name){
  return {__mainAppNav:String(name||'dashboard-hub')};
}
function _mainAppNavEnsureInitial(){
  try{
    if(typeof history==='undefined'||typeof history.replaceState!=='function')return;
    const st=history.state||{};
    if(!st.__mainAppNav){
      history.replaceState(Object.assign({},st,_mainAppNavState('dashboard-hub')),'',location.href);
    }
  }catch(e){void e;}
}
function _mainAppNavPush(name){
  try{
    if(typeof history==='undefined'||typeof history.pushState!=='function')return;
    const target=String(name||'dashboard-hub');
    if(!_MAIN_APP_NAV_PAGES.has(target))return;
    const current=history.state&&history.state.__mainAppNav;
    if(current===target)return;
    history.pushState(Object.assign({},history.state||{},_mainAppNavState(target)),'',location.href);
  }catch(e){void e;}
}
// S3118: showPage() terprogram (tanpa el: tombol "Setelan lanjutan", goToDashboardHub, dll.) tidak
// mendorong riwayat, sehingga history.state.__mainAppNav tertinggal di halaman lama. Modal yang dibuka
// kemudian menyalin state itu; saat modal ditutup (history.back()) popstate membaca halaman lama dan
// melempar user ke sana (mis. simpan modal Holding -> Beranda). Selaraskan state TANPA push (Back tetap).
function _mainAppNavSync(name){
  try{
    if(typeof history==='undefined'||typeof history.replaceState!=='function')return;
    const target=String(name||'');
    if(!_MAIN_APP_NAV_PAGES.has(target))return;
    const st=history.state||{};
    if(st.__mainAppNav===target)return;
    history.replaceState(Object.assign({},st,_mainAppNavState(target)),'',location.href);
  }catch(e){void e;}
}
if(typeof document!=='undefined'&&document.readyState!=='loading')_mainAppNavEnsureInitial();
else if(typeof document!=='undefined'&&typeof document.addEventListener==='function')document.addEventListener('DOMContentLoaded',_mainAppNavEnsureInitial,{once:true});
if(typeof window!=='undefined'&&typeof window.addEventListener==='function'&&!window.__mainAppNavBackBound){
  window.__mainAppNavBackBound=true;
  window.addEventListener('popstate',function(e){
    if(_mainAppNavPopInProgress)return;
    const st=e&&e.state;
    const target=st&&st.__mainAppNav;
    if(!_MAIN_APP_NAV_PAGES.has(String(target||'')))return;
    const page=document.getElementById('page-'+target);
    if(page&&page.classList&&page.classList.contains('active'))return;
    _mainAppNavPopInProgress=true;
    try{showPage(target,null,{fromHistory:true});}finally{_mainAppNavPopInProgress=false;}
  });
}
let _kwNavRenderSeq=0;
// S256x PERF: reuse an already-rendered page during rapid tab hopping. The cache is
// valid only while both the active sub-tab and the application mutation clock stay the same.
function _kwNavSubtabKey(name,pageEl){
  try{
    if(typeof getActivePageTab==='function')return String(getActivePageTab(pageEl&&pageEl.id||('page-'+name),''));
  }catch(e){void e;}
  return '';
}
function _kwNavRenderKey(name,pageEl){return String(name||'')+'::'+String(pageEl&&pageEl.id||'')+'::'+_kwNavSubtabKey(name,pageEl);}
function _kwNavRenderVersion(){
  try{if(typeof getRuntimeRenderVersion==='function')return Number(getRuntimeRenderVersion())||0;}catch(e){void e;}
  return 0;
}
function _kwNavSchedule(fn){if(typeof requestAnimationFrame==='function')requestAnimationFrame(fn);else if(typeof setTimeout==='function')setTimeout(fn,0);else fn();}
function showPage(name,el,opts){
if(name==='dashboard-hub'&&typeof renderDashTiles==='function')_kwNavSchedule(renderDashTiles);
// S1926 REGRESSION HARDENING: ScannerSession self-heal MUST happen before
// the destination-exists guard. S1907-era behavior deliberately lets the
// self-heal run even for a stale/invalid page target, because the navigation
// attempt itself is a safe recovery point. Keep this ordering stable before
// any page lookup/early return.
if(typeof ScannerSession!=='undefined' && ScannerSession && typeof ScannerSession.isActive==='function'){
ScannerSession.isActive();
}
// S1923 BASELINE NAV SAFETY: resolve the destination BEFORE clearing the
// current page/nav state. Previously an invalid/missing page id caused
// showPage() to remove every `.active` class and then return, leaving the app
// with no visible page. A bad deep-link or stale FEATURE_REGISTRY target could
// therefore look like a completely blank/broken application. Validation is
// side-effect free; only a real page may trigger navigation cleanup.
const pageEl=document.getElementById('page-'+name);
if(!pageEl){
  console.warn(`showPage: halaman #page-${name} tidak ditemukan di DOM -- navigasi dibatalkan tanpa mengosongkan halaman aktif.`);
  return false;
}
// Capture the no-op navigation guard before any cleanup removes active classes.
// The guard is limited to an actual nav-item tap; programmatic showPage()
// calls must continue to refresh the destination normally.
const _sameActiveNav=!!(pageEl.classList&&typeof pageEl.classList.contains==='function'&&pageEl.classList.contains('active')&&el&&el.classList&&typeof el.classList.contains==='function'&&el.classList.contains('nav-item')&&el.classList.contains('active'));
if(!_mainAppNavPopInProgress&&!(opts&&opts.fromHistory)&&el){
  _mainAppNavPush(name);
} else if(!_mainAppNavPopInProgress&&!(opts&&opts.fromHistory)){
  _mainAppNavSync(name);
}
_cancelAllCustomDialogQueues();
_modalHistoryClearForPage();
const _openOverlays=document.querySelectorAll('.overlay.open,.calc-overlay.open,.qs-modal-overlay.open');
_openOverlays.forEach(o=>{
  _focusTrapDeactivate(o);
});
// BUGFIX (audit "semua tombol di Car Notes tidak respon", laporan user, v1025):
// root cause -- showPage() (dipanggil tiap pindah tab bawah) TIDAK PERNAH
// membersihkan overlay/modal yang masih class="open" (mis. catalogModal
// ditinggal terbuka krn user pindah tab lewat nav/gesture back, bukan lewat
// tombol ✕ / closeModal() eksplisit). Overlay itu full-viewport & selalu di
// atas konten halaman manapun -- dispatcher klik global
// (features-helpers-global-security.js) resolve lewat
// e.target.closest('[data-action]'); overlay yg nyangkut selalu jadi target
// duluan & TIDAK match [data-action], jadi handler `return` diam-diam (nol
// error, nol toast) utk SEMUA tombol di halaman manapun, bukan cuma tab yg
// sedang dibuka. Fix: paksa tutup semua overlay yg masih 'open'/'closing'
// tiap kali user pindah tab bawah -- pindah tab = keluar dari konteks modal
// manapun, jadi aman ditutup paksa tanpa animasi (bukan closeModal() biasa,
// supaya tidak nunggu 260ms/animationend & tidak konflik state modal lain).
_openOverlays.forEach(o=>{
if(o&&o.classList&&typeof o.classList.remove==='function'){o.classList.remove('open');o.classList.remove('closing');}
});
if(document.body&&document.body.classList)document.body.classList.remove('has-open-modal');
// BUGFIX (audit video user -- lihat komentar dismissAllToasts() di
// modules/shared/format-tema.js): toast basi dari halaman sebelumnya bisa
// tetap tampil/mengantre & menutupi tombol di halaman/tab baru. Titik ini
// (showPage, dipanggil tiap pindah tab bawah) pola sama dgn paksa-tutup
// overlay yg nyangkut di atas -- pindah tab = keluar dari konteks toast lama,
// aman dibersihkan tanpa animasi.
if(typeof dismissAllToasts==='function')dismissAllToasts();
// S1926: ScannerSession self-heal is intentionally performed at the start of
// showPage(), before the page-not-found guard. Do not duplicate the call here;
// one deterministic invocation avoids duplicate recovery side effects.
const _currentPage=document.querySelector('.page.active');
const _isUserNav=!!(el&&el.classList&&el.classList.contains('nav-item')&&!(opts&&opts.fromHistory));
const _navSeq=++_kwNavRenderSeq;
const _currentRenderKey=_kwNavRenderKey(name,pageEl);
if(pageEl.dataset)pageEl.dataset.kwRenderKey=_currentRenderKey;
// S1931/S2515: user navigation commits the destination first; expensive presenter work is scheduled.

if(_sameActiveNav){
  if(el&&el.classList&&typeof el.classList.add==='function')el.classList.add('active');
  if(el&&typeof el.setAttribute==='function')el.setAttribute('aria-current','page');
  return;
}
if(_currentPage&&_currentPage!==pageEl&&_currentPage.classList&&typeof _currentPage.classList.add==='function'){
  _currentPage.classList.add('nav-transition-hold');
  _currentPage.classList.remove('active');
}
if(pageEl.classList&&typeof pageEl.classList.add==='function'){
  pageEl.classList.add('active');
  pageEl.classList.add('nav-transition-pending');
}
const activeBtn=el||document.querySelector(`.nav-item[onclick*="'${name}'"]`);
// A previous render failure must not become a permanent false alarm.
// Remove the recovery card before a fresh render attempt; if this attempt
// fails again, the catch block below recreates it with the current error state.
const _staleRenderError=typeof pageEl.querySelector==='function'?pageEl.querySelector('.page-render-error'):null;
if(_staleRenderError&&typeof _staleRenderError.remove==='function')_staleRenderError.remove();
if(pageEl.dataset)delete pageEl.dataset.renderError;
const _renderNow=()=>{
  if(_navSeq!==_kwNavRenderSeq)return;
  if(pageEl.dataset&&pageEl.dataset.kwRenderKey!==_currentRenderKey)return;
  const _renderVersion=_kwNavRenderVersion();
  const _cachedVersion=pageEl.dataset?Number(pageEl.dataset.kwNavRenderedVersion):NaN;
  const _cachedKey=pageEl.dataset?String(pageEl.dataset.kwNavRenderedKey||''):'';
  if(_cachedKey===_currentRenderKey&&Number.isFinite(_cachedVersion)&&_cachedVersion===_renderVersion)return;
  try{renderPageContent(name);}catch(err){
    console.error('[showPage] renderPageContent gagal:',err);
    if(pageEl.dataset)pageEl.dataset.renderError='1';
    let box=typeof pageEl.querySelector==='function'?pageEl.querySelector('.page-render-error'):null;
    if(!box&&typeof pageEl.insertBefore==='function'&&typeof document.createElement==='function'){
      box=document.createElement('div');
      box.className='page-render-error card';
      box.setAttribute('role','status');
      box.innerHTML='<div class="card-title">Halaman belum selesai dimuat</div><div class="u-fs12 u-t2">Coba buka halaman ini lagi. Data lokal tidak dihapus.</div>';
      pageEl.insertBefore(box,pageEl.firstChild||null);
    }
    return;
  }
  if(pageEl.dataset){
    pageEl.dataset.kwNavRenderedKey=_currentRenderKey;
    pageEl.dataset.kwNavRenderedVersion=String(_kwNavRenderVersion());
  }
};if(_isUserNav){_kwNavSchedule(_renderNow);}else{
  _renderNow();
}
// S1931: reveal destination and commit bottom-nav only after render completes.
if(_currentPage&&_currentPage!==pageEl&&_currentPage.classList&&typeof _currentPage.classList.remove==='function'){
  _currentPage.classList.remove('nav-transition-hold');
}
if(pageEl.classList&&typeof pageEl.classList.remove==='function'){
  pageEl.classList.remove('nav-transition-pending');
}
document.querySelectorAll('.page').forEach(p=>{
  if(p!==pageEl&&p&&p.classList&&typeof p.classList.remove==='function')p.classList.remove('active');
});
document.querySelectorAll('.nav-item').forEach(n=>{
  if(n&&n.classList&&typeof n.classList.remove==='function')n.classList.remove('active');
  if(n&&typeof n.setAttribute==='function')n.setAttribute('aria-current','false');
});
if(activeBtn){
  if(activeBtn.classList&&typeof activeBtn.classList.add==='function')activeBtn.classList.add('active');
  if(typeof activeBtn.setAttribute==='function')activeBtn.setAttribute('aria-current','page');
}
const sr=document.getElementById('scrollRoot');
if(sr&&('scrollTop' in sr))sr.scrollTop=0;
}
/* moved to modules-render.js: renderPageContent */
function refreshCurrentPage(){
const active=document.querySelector('.page.active');
if(!active)return;
renderPageContent(active.id.replace('page-',''));
}
function _syncNavVisibilityForModals(){
const anyOpen=document.querySelector('.overlay.open,.qs-modal-overlay.open,.calc-overlay.open');
if(document.body&&document.body.classList)document.body.classList.toggle('has-open-modal',!!anyOpen);
}
// FOCUS TRAP (audit UI/UX aksesibilitas keyboard, Agustus 2026): sebelum ini,
// Tab/Shift+Tab masih bisa "bocor" dari dalam modal ke elemen di belakang
// overlay (elemen halaman yang tertutup visual tapi tetap ada di DOM & masih
// fokusable) — menyulitkan pengguna keyboard/screen reader, fokus terasa
// hilang/lompat tak terduga. Implementasi MINIMAL & additive: TIDAK mengubah
// alur openModal()/closeModal() yang sudah ada (cuma 1 baris panggilan
// ditambah di titik yang sudah ada, lihat _focusTrapActivate/_focusTrapDeactivate
// di bawah), 0 perubahan pada pemanggil openModal/closeModal di file lain.
// Ditumpuk pakai array (bukan 1 variabel tunggal) supaya modal bertumpuk
// (lihat komentar `_stacked` di openModal() bawah) tetap benar: Tab dikunci
// ke modal PALING ATAS saja, & saat modal teratas ditutup, trap otomatis
// kembali berlaku ke modal di bawahnya kalau masih ada yg terbuka.
// Cakupan sengaja dibatasi ke openModal()/closeModal() (modal fitur generik)
// dulu di sesi ini — 5 dialog custom (askConfirm/showPromptModal/
// showChoiceModal/showAlertModal/showPinPromptModal) yang lewat
// _queueDialog() BELUM disentuh, supaya perubahan tetap kecil & mudah
// diverifikasi. Bisa disusulkan sesi terpisah kalau audit ini terbukti aman.
const _focusTrapStack=[];
function _focusTrapFocusableEls(container){
if(!container||typeof container.querySelectorAll!=='function')return [];
return Array.prototype.slice.call(container.querySelectorAll(
'a[href],button:not([disabled]),textarea:not([disabled]),input:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])'
)).filter(function(el){return !!(el.offsetWidth||el.offsetHeight||el.getClientRects().length);});
}
function _focusTrapKeydown(e){
if(e.key!=='Tab')return;
const top=_focusTrapStack[_focusTrapStack.length-1];
if(!top)return;
const focusables=_focusTrapFocusableEls(top.container);
if(!focusables.length)return;
const first=focusables[0],last=focusables[focusables.length-1];
if(e.shiftKey && document.activeElement===first){
e.preventDefault();last.focus();
}else if(!e.shiftKey && document.activeElement===last){
e.preventDefault();first.focus();
}
}
function _focusTrapActivate(container){
if(!container)return;
_focusTrapStack.push({container:container,lastFocused:document.activeElement});
if(_focusTrapStack.length===1){
document.addEventListener('keydown',_focusTrapKeydown,true);
}
const focusables=_focusTrapFocusableEls(container);
if(focusables.length){
focusables[0].focus();
}else if(typeof container.focus==='function'){
if(typeof container.setAttribute==='function'&&(typeof container.hasAttribute!=='function'||!container.hasAttribute('tabindex')))container.setAttribute('tabindex','-1');
container.focus();
}
}
function _focusTrapDeactivate(container){
const idx=_focusTrapStack.map(function(x){return x.container;}).lastIndexOf(container);
if(idx===-1)return;
const entry=_focusTrapStack[idx];
_focusTrapStack.splice(idx,1);
if(_focusTrapStack.length===0){
document.removeEventListener('keydown',_focusTrapKeydown,true);
}
if(entry.lastFocused && typeof entry.lastFocused.focus==='function' && document.contains(entry.lastFocused)){
try{entry.lastFocused.focus();}catch(e){void e;}
}
}
const _swipeDismissCloseTimers=typeof WeakMap==='function'?new WeakMap():null;
function _clearSwipeDismissCloseTimer(overlay){
if(!_swipeDismissCloseTimers||!overlay)return;
const timer=_swipeDismissCloseTimers.get(overlay);
if(timer!=null){clearTimeout(timer);_swipeDismissCloseTimers.delete(overlay);}
}
// S1735 — modal back-stack hardening for Android/browser Back.
// Standard feature modals previously only listened to Escape/✕. On Android,
// system Back usually becomes history.back()/popstate in a PWA/WebView, so a
// visible modal could be skipped or the app could leave the current feature.
// Keep a tiny history marker per openModal() call; nested modals therefore
// unwind one level at a time. The marker is URL-state only (no query/hash), so
// reload/deep links are unaffected. closeModal() consumes its own marker;
// popstate closes the visual modal without calling history.back() again.
const _MODAL_HISTORY_KEY='__kwModalStack';
let _modalHistoryPopInProgress=false;
function _modalHistoryStack(){
try{
const st=history&&history.state;
return st&&Array.isArray(st[_MODAL_HISTORY_KEY])?st[_MODAL_HISTORY_KEY].slice():[];
}catch(e){return []}
}
function _modalHistoryPush(id){
try{
if(!history||typeof history.pushState!=='function')return;
const stack=_modalHistoryStack();
stack.push(String(id));
history.pushState(Object.assign({},history.state||{}, {[_MODAL_HISTORY_KEY]:stack}),'',location.href);
}catch(e){void e;}
}
function _modalHistoryConsume(id){
try{
if(!history||typeof history.back!=='function')return false;
const stack=_modalHistoryStack();
if(stack[stack.length-1]!==String(id))return false;
_modalHistoryPopInProgress=true;
history.back();
setTimeout(()=>{_modalHistoryPopInProgress=false;},800);
return true;
}catch(e){_modalHistoryPopInProgress=false;return false;}
}
function _modalHistoryClearForPage(){
try{
if(!history||typeof history.replaceState!=='function')return;
const st=Object.assign({},history.state||{});
if(st[_MODAL_HISTORY_KEY]!==undefined){delete st[_MODAL_HISTORY_KEY];history.replaceState(st,'',location.href);}
}catch(e){void e;}
}

// S1747: lightweight dirty-form guard for Car Notes escape actions. We snapshot only
// editable controls when a Car Notes modal opens; the global close button remains
// immediate, while the explicit "Aplikasi Utama" route can ask before discarding edits.
let _proModalEditSnapshot=null;
function _proModalSnapshot(el){
try{
 if(!el||!document.getElementById('page-carnotes')?.classList.contains('active'))return null;
 const controls=Array.from(el.querySelectorAll('input,select,textarea')).filter(x=>!x.disabled);
 return JSON.stringify(controls.map(x=>({name:x.name||x.id||'',type:x.type||'',value:x.type==='checkbox'||x.type==='radio'?!!x.checked:x.value,files:x.type==='file'?(x.files?x.files.length:0):0})));
}catch(e){return null;}
}
function proHasUnsavedChanges(){
try{
 if(!_proModalEditSnapshot)return false;
 const el=document.getElementById(_proModalEditSnapshot.id);
 if(!el||!el.classList.contains('open'))return false;
 return _proModalSnapshot(el)!==_proModalEditSnapshot.snapshot;
}catch(e){return false;}
}
function _proClearModalEditSnapshot(id){if(_proModalEditSnapshot&&_proModalEditSnapshot.id===String(id))_proModalEditSnapshot=null;}

// S1960 SHOP MODAL ROUTING: modal Shop harus selalu dibuka di workspace/tab yang
// menjadi konteks modalnya. Ini hanya mengubah halaman/tab Shop, bukan menutup
// modal lain yang sedang terbuka; penting untuk modal bertumpuk seperti
// produsen -> harga atau BI -> drill-down. Jika Shop belum aktif, pindah ke Shop
// lebih dulu; setelah Shop aktif, setShopTab() cukup mengganti sub-tab tanpa
// merusak modal stack. Modal yang tidak termasuk daftar ini tidak disentuh.
const SHOP_MODAL_TAB={
  orderModal:'jual',
  productModal:'etalase',
  produsenModal:'produsen',
  produsenHargaModal:'produsen',
  customerDetailModal:'pelanggan',
  importKatalogModal:'etalase',
  importShopExcelModal:'etalase',
  shopCsvImportModal:'etalase',
  shopPdfImportModal:'produsen',
  shopScanModal:'produsen',
  shopJsonModal:'etalase',
  mergeProductModal:'etalase',
  shopKatalogDinamisModal:'etalase',
  inventoryTransferModal:'etalase',
  purchaseOrderBatchModal:'produsen',
  deliveryPlanModal:'jual',
  biDrillDownModal:'bi'
};
function _routeShopModal(id){
  const tab=SHOP_MODAL_TAB[String(id)];
  if(!tab)return;
  try{
    const shopPage=document.getElementById('page-shop');
    if(!shopPage)return;
    if(!shopPage.classList.contains('active')){
      if(typeof showPage==='function')showPage('shop');
    }
    if(typeof setShopTab==='function')setShopTab(tab,null);
  }catch(e){ console.warn('[ShopModalRouting] gagal mengarahkan modal',id,e); }
}
// S2732: lipat field opsional di modal. <details data-fold-auto> terbuka otomatis
// bila ada field teks/angka di dalamnya yang terisi (mode edit, preorder->order);
// reset=true menutup lagi lipatan yang kosong (dipakai saat modal dibuka ulang).
// Hanya menyentuh atribut open — nilai field & handler tidak berubah.
function _syncFoldAutoOpen(root,reset){
if(!root||typeof root.querySelectorAll!=='function')return;
root.querySelectorAll('details[data-fold-auto]').forEach(d=>{
let filled=false;
d.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=hidden]),textarea').forEach(f=>{if(!filled&&String(f.value==null?'':f.value).trim()!=='')filled=true;});
// S3223: <details data-fold-select> juga dianggap terisi bila ada <select> bernilai bukan kosong (mis. akun/kustodian tertaut)
if(!filled&&d.hasAttribute('data-fold-select')){d.querySelectorAll('select').forEach(f=>{if(!filled&&String(f.value==null?'':f.value).trim()!=='')filled=true;});}
if(filled)d.open=true;else if(reset)d.open=false;
});
}
function openModal(id){
_routeShopModal(id);
const el=document.getElementById(id);
if(!el){
console.warn(`Modal #${id} tidak ditemukan di DOM — cek document.write index (lihat modals.js MODAL_HTML[] vs document.write(MODAL_HTML[i]) di index.html/app_production.html, urutan/jumlahnya harus persis sama).`);
return;
}
_syncFoldAutoOpen(el,true);
// FIX (audit: openModal() langsung dari tombol, mis. openVehicleModal()/
// VehicleCatalogUI.open(), tanpa lewat showPage() dulu — laporan user "tab
// Kelola Kendaraan/Katalog Suku Cadang tidak respon, 0 toast"): self-heal
// ScannerSession SEBELUMNYA cuma dipanggil dari showPage() (pindah tab) atau
// ScannerSession.enter() (coba buka scanner lagi) — kalau _scannerSessionActive
// nyangkut true (kamera scan kependam: izin ditolak/app di-minimize/tab
// di-suspend saat scan) TAPI user cuma tap tombol buka modal biasa (bukan
// pindah tab, bukan buka scanner), state nyangkut ini tidak pernah ke-heal.
// Akibatnya el.classList.add('open') di bawah tetap jalan (modal "berhasil"
// dibuka secara JS), tapi CSS body.scanner-session-active memaksa
// display:none ke SEMUA .overlay.open DAN #toast (lihat
// scanner-session.js/_scannerSessionEnsureStyle) — user tidak lihat modal
// atau toast apa pun. Fix: panggil isActive() di sini juga, pola SAMA PERSIS
// showPage() — 0 perubahan API ScannerSession, 0 breaking change.
if(typeof ScannerSession!=='undefined' && ScannerSession && typeof ScannerSession.isActive==='function'){
ScannerSession.isActive();
}
// FIX (audit: race condition scan-ocr.js async vs pindah record) — naikkan
// epoch tiap modal dibuka (termasuk dibuka ULANG utk record berbeda, mis. edit
// Tagihan A lalu edit Tagihan B, sama-sama lewat openBillModal->openModal
// 'billModal'). scan-ocr.js pakai epoch ini utk tahu kalau OCR yang sedang
// berjalan sudah "basi" krn modal/record sudah berpindah sebelum hasil scan
// selesai -- lihat komentar lengkap di _scanEpochNow()/_scanEpochStale().
window._modalEpoch=(window._modalEpoch||0)+1;
// FIX (audit "dropdown Pilih Pemilik tidak bisa dipilih", laporan user Agustus
// 2026): kalau modal ini dibuka SEBAGAI TUMPUKAN di atas modal lain yang masih
// terbuka (mis. assetOwnersModal dari dalam assetModal -- lihat
// Aset.openOwnersModal()), tandai `.modal` di dalamnya dengan class `.no-anim`
// (lihat styles.css) supaya animasi slideUp/transform TIDAK dipasang -- mencegah
// compositing layer tumpukan yang jadi pemicu native <select> di dalamnya gagal
// merespons tap opsi selain opsi yang sedang aktif. Modal yang dibuka sendirian
// (tanpa modal lain yang masih `.open`) tidak terpengaruh sama sekali -- animasi
// tetap seperti semula. querySelector('.overlay.open') dicek SEBELUM class
// 'open' baru ditambahkan ke `el` di bawah, supaya `el` sendiri tidak ikut
// terhitung sebagai "modal lain yang masih terbuka".
const _stacked=!!document.querySelector('.overlay.open');
const _modalInner=(typeof el.querySelector==='function')?el.querySelector('.modal'):null;
if(_modalInner)_modalInner.classList.toggle('no-anim',_stacked);
// FIX (S2833, laporan user "Tambah Pemilik tidak bisa diklik" dari Proyek Renovasi): modal yang dibuka
// bertumpuk (mis. accountOwnersModal dari dalam renovItemModal) sama-sama z-index --z-overlay dan bersaudara
// di DOM, sehingga yang lebih belakang di DOM menutupi yang baru dibuka. Naikkan z-index inline modal baru
// satu tingkat di atas overlay terbuka lain (maks. di bawah --z-overlay-qs=300); dilepas saat ditutup.
if(_stacked){
let _topZ=0;
document.querySelectorAll('.overlay.open').forEach(function(o){
if(o===el)return;
const z=parseInt((typeof getComputedStyle==='function'?getComputedStyle(o).zIndex:o.style&&o.style.zIndex),10)||0;
if(z>_topZ)_topZ=z;
});
if(_topZ>0&&_topZ<299&&el.style)el.style.zIndex=String(_topZ+1);
}else if(el.style){
el.style.zIndex='';
}
el.classList.remove('closing');
_modalHistoryPush(id);
el.classList.add('open');
void el.offsetWidth;
if(typeof PWAUX!=='undefined'&&PWAUX&&typeof PWAUX.resetOverlayGeometry==='function')PWAUX.resetOverlayGeometry(el);
// FIX (audit opacity-stuck-0, laporan user "vehicleModal keluar tapi opacity 0
// permanen walau display:flex & class .open benar, prefers-reduced-motion OFF"):
// .overlay.open melakukan 2 perubahan sekaligus dlm 1 rule yg sama, dipicu 1
// classList.add('open') ini -- display:none->flex DAN mulai animasi CSS overlayIn
// (opacity 0->1). Kalau browser sempat menggabungkan 2 perubahan itu jadi 1 style
// recalc (tanpa reflow di antaranya), instansiasi Animation utk overlayIn bisa
// gagal total: computed style tetap "mengaku" animationName:overlayIn &
// animationPlayState:running (krn itu cuma refleksi rule CSS yg match), TAPI
// el.getAnimations() kosong & currentTime tidak pernah maju -- elemen macet
// permanen di keyframe from{opacity:0}. Fix: paksa 1 synchronous reflow di
// antara display berubah & animasi mulai, supaya browser tidak sempat
// menggabungkan 2 perubahan itu. void sengaja dipakai supaya linter/minifier
// tidak membuang baris ini krn dikira "unused expression" -- efek sampingnya
// (memaksa reflow) yg memang dibutuhkan, bukan nilainya.
// Reflow sudah dipaksa tepat setelah classList.add('open') di atas.
_proModalEditSnapshot={id:String(id),snapshot:_proModalSnapshot(el)};
_syncNavVisibilityForModals();
_focusTrapActivate(el);
}
// CARD_COLLAPSE_DEFAULT_CLOSED (Sesi 156b, permintaan eksplisit user):
// key card yang defaultnya TERTUTUP kalau user belum pernah tap toggle-nya
// sama sekali (belum ada entry di localStorage cardCollapsePrefs). Card di
// luar daftar ini defaultnya tetap TERBUKA seperti sebelumnya (0 perubahan
// perilaku). Reuse penuh mekanisme toggleCardCollapse/localStorage yang
// sudah ada — TIDAK ada storage/mekanisme collapse baru, cuma nilai default
// saat prefs[key] belum pernah diset.
const CARD_COLLAPSE_DEFAULT_CLOSED=['vehAnalyticsCard','fuelDashCard','fuelCompareCard','fuelTrendCard','priceRekoWidgetCard','stockRekoWidgetCard','etalaseKategoriCard',
// M36 (audit UI halaman panjang 2026-12-03): lipatan bawaan supaya halaman tidak memanjang. Pilihan manual user (prefs) tetap menang.
// - Laporan > Ringkasan: Dana Kelolaan (±1.500px) sudah punya sub-tab sendiri (Dana Titipan).
// - Beranda > Fitur: tiap kategori Semua Fitur tertutup kecuali 'dashboard' (3.649px -> ±700px bila kartu dibuka).
'danaKelolaanLapCard','dashHubCat-keuangan','dashHubCat-bisnis','dashHubCat-kendaraan','dashHubCat-pajak-zakat','dashHubCat-aset','dashHubCat-personal','dashHubCat-ai','dashHubCat-backup','dashHubCat-settings',
// S3107 (lipat bawaan, disetujui user): Beranda > Widget (Proyeksi Kas/Kebebasan Finansial/Skor Hidup Seimbang) dan Mobil > Insight AI > Rekomendasi (vehSpecCard). Pilihan manual user (prefs) tetap menang; advisorCard & dashAbsensiCard tetap terbuka.
'dashCashProjCard','dashFiCard','lifeBalanceCard','vehSpecCard'];
function _cardCollapseShouldBeCollapsed(key,prefs){
if(Object.prototype.hasOwnProperty.call(prefs,key))return !!prefs[key];
return CARD_COLLAPSE_DEFAULT_CLOSED.indexOf(key)!==-1;
}
function toggleCardCollapse(key,ev){
if(ev)ev.stopPropagation();
const body=document.getElementById(key+'-cbody');
const chev=document.getElementById(key+'-chev');
if(!body)return;
const collapsed=body.classList.toggle('collapsed');
if(chev)chev.classList.toggle('collapsed',collapsed);
try{
const prefs=JSON.parse(localStorage.getItem('cardCollapsePrefs')||'{}');
prefs[key]=collapsed;
localStorage.setItem('cardCollapsePrefs',JSON.stringify(prefs));
}catch(e){void e;}
}
function applyOneCardCollapsePref(key){
let prefs={};
try{prefs=JSON.parse(localStorage.getItem('cardCollapsePrefs')||'{}');}catch(e){void e;}
const body=document.getElementById(key+'-cbody');
const chev=document.getElementById(key+'-chev');
if(_cardCollapseShouldBeCollapsed(key,prefs)){
if(body)body.classList.add('collapsed');
if(chev)chev.classList.add('collapsed');
}else{
if(body)body.classList.remove('collapsed');
if(chev)chev.classList.remove('collapsed');
}
}
function applyCardCollapsePrefs(){
let prefs={};
try{prefs=JSON.parse(localStorage.getItem('cardCollapsePrefs')||'{}');}catch(e){void e;}
const keys=new Set(Object.keys(prefs).concat(CARD_COLLAPSE_DEFAULT_CLOSED));
keys.forEach(key=>applyOneCardCollapsePref(key));
}
function _clearPendingTxDomainLinks(){
// R8 #96/#97: modal transaksi yang ditutup tanpa simpan harus membatalkan token tautan sekali pakai.
if(typeof SewaKios!=='undefined'&&SewaKios&&typeof SewaKios.cancelPendingPaymentLink==='function')SewaKios.cancelPendingPaymentLink();
if(typeof Tukang!=='undefined'&&Tukang&&typeof Tukang.cancelPendingPayment==='function')Tukang.cancelPendingPayment();
}
function closeModal(id,opts){
opts=opts||{};
const el=document.getElementById(id);
if(!el)return;
if(id==='txModal')_clearPendingTxDomainLinks();
_proClearModalEditSnapshot(id);
if(!opts.skipHistory && !_modalHistoryPopInProgress && _modalHistoryConsume(id)){
  // Visual close happens immediately; popstate only consumes the marker.
}

_clearSwipeDismissCloseTimer(el);
if(typeof _cleanupSwipeDismissForOverlay==='function')_cleanupSwipeDismissForOverlay(el);
if(id==='txModal'&&typeof WorthIt!=='undefined'&&WorthIt.pendingBuyId){
WorthIt.pendingBuyId=null;
}
if(el.classList.contains('closing'))return;
el.classList.add('closing');
_focusTrapDeactivate(el);
let done=false;
function finish(){
if(done)return;
done=true;
if(el.removeEventListener)el.removeEventListener('animationend',onAnimEnd);
// Kalau di antara closeModal() & sini modal ini sempat dibuka lagi
// (openModal melepas class 'closing'), jangan ikut menutup modal yang
// baru saja dibuka ulang itu.
if(el.classList.contains('closing')){
el.classList.remove('open');
el.classList.remove('closing');
if(el.style)el.style.zIndex='';
_syncNavVisibilityForModals();
}
}
function onAnimEnd(e){ if(e.target===el)finish(); }
if(el.addEventListener)el.addEventListener('animationend',onAnimEnd);
if(opts.instant){finish();return;}
setTimeout(finish,260);
}
// V25 MODAL LIFECYCLE HARDENING: bind swipe listeners idempotently per handle.
// Fungsi ini bisa dipanggil ulang oleh bootstrap/test/re-render. Jangan menumpuk
// listener touch/window pada handle yang sama karena satu gesture bisa dieksekusi
// N kali. WeakSet memakai identity DOM node; kalau isi modal diganti total, handle
// baru tetap bisa dibind tanpa membawa state/listener dari node lama.
// S30 MODAL SWIPE LIFECYCLE HARDENING: selain idempotensi bind (S25), simpan
// cleanup per handle supaya listener touch + window mouse ikut dilepas saat modal
// ditutup. WeakSet saja tidak cukup: DOM handle yang sudah dilepas dari modal
// masih bisa tertahan oleh listener window yang menangkap closure onMove/onEnd.
const _swipeDismissCleanupByHandle=typeof WeakMap==='function'?new WeakMap():null;
function _cleanupSwipeDismissForOverlay(overlay){
if(!overlay||!_swipeDismissCleanupByHandle)return;
const handle=overlay.querySelector('.modal-handle');
if(!handle)return;
const cleanup=_swipeDismissCleanupByHandle.get(handle);
if(typeof cleanup==='function')cleanup();
}
function enableSwipeToDismiss(overlayId){
const overlay=document.getElementById(overlayId);
if(!overlay)return;
const sheet=overlay.querySelector('.modal');
const handle=overlay.querySelector('.modal-handle');
if(!sheet||!handle)return;
if(_swipeDismissCleanupByHandle&&_swipeDismissCleanupByHandle.has(handle))return;
const THRESHOLD=90;
let startY=0,lastDy=0,dragging=false;
function pointY(e){return e.touches?e.touches[0].clientY:e.clientY;}
function onStart(e){
dragging=true;
startY=pointY(e);
lastDy=0;
sheet.style.transition='none';
}
function onMove(e){
if(!dragging)return;
const dy=pointY(e)-startY;
if(dy<=0)return;
lastDy=dy;
sheet.style.transform=`translateY(${dy}px)`;
}
function onEnd(){
if(!dragging)return;
dragging=false;
sheet.style.transition='transform 0.2s ease';
if(lastDy>THRESHOLD){
sheet.style.transform='translateY(100%)';
_clearSwipeDismissCloseTimer(overlay);
const timer=setTimeout(()=>{
  if(_swipeDismissCloseTimers&&_swipeDismissCloseTimers.get(overlay)===timer){
    _swipeDismissCloseTimers.delete(overlay);
  }
  closeModal(overlayId);
  sheet.style.transform='';
},160);
if(_swipeDismissCloseTimers)_swipeDismissCloseTimers.set(overlay,timer);
} else {
sheet.style.transform='';
}
lastDy=0;
}
handle.addEventListener('touchstart',onStart,{passive:true});
handle.addEventListener('touchmove',onMove,{passive:true});
handle.addEventListener('touchend',onEnd);
handle.addEventListener('touchcancel',onEnd);
handle.addEventListener('mousedown',onStart);
window.addEventListener('mousemove',onMove);
window.addEventListener('mouseup',onEnd);
if(_swipeDismissCleanupByHandle){
  _swipeDismissCleanupByHandle.set(handle,()=>{
    handle.removeEventListener('touchstart',onStart,{passive:true});
    handle.removeEventListener('touchmove',onMove,{passive:true});
    handle.removeEventListener('touchend',onEnd);
    handle.removeEventListener('touchcancel',onEnd);
    handle.removeEventListener('mousedown',onStart);
    window.removeEventListener('mousemove',onMove);
    window.removeEventListener('mouseup',onEnd);
    _swipeDismissCleanupByHandle.delete(handle);
    dragging=false;
  });
}
}
// BUGFIX (audit lanjutan v1026, sama persis kasus _queueDialog() di atas):
// openQS() juga langsung classList.add('open') tanpa lewat openModal(),
// jadi Quick Switcher kena celah self-heal ScannerSession yang sama.
function openQS(id){
_dialogSelfHeal();
const el=document.getElementById(id);
if(typeof PWAUX!=='undefined'&&PWAUX&&typeof PWAUX.resetOverlayGeometry==='function')PWAUX.resetOverlayGeometry(el);
else{const sheet=el&&el.querySelector?el.querySelector('.qs-modal'):null;if(sheet){sheet.style.transform='';sheet.style.transition='';}}
el.classList.add('open');
void el.offsetWidth; // FIX opacity-stuck-0: pola sama persis openModal(), lihat komentar lengkap di sana
_syncNavVisibilityForModals();
}
function closeQS(id){const el=document.getElementById(id);if(!el||!el.classList)return false;el.classList.remove('open');_syncNavVisibilityForModals();return true;}

// SARAN (dari review sebelumnya): dukung tombol Escape utk nutup modal, tidak cuma tap ✕/backdrop.
// Urutan prioritas: kalkulator popup (di atas modal lain) -> quick-switcher (qsXxx) -> modal
// sistem generik (confirm/prompt/choice/info/pinPrompt -- ini WAJIB lewat resolver `_xxxAnswer`-nya
// masing2, BUKAN closeModal() biasa, supaya Promise yg lagi nunggu (await askConfirm(), dst) tetap
// ke-resolve, bukan nge-hang selamanya) -> modal fitur generik (.overlay.open biasa, dipilih yg
// z-index paling tinggi kalau lebih dari 1 yg terbuka bertumpuk, spt renovItemModal di atas
// renovDetailModal). Escape TIDAK dipakai kalau fokus lagi di input/textarea yg sedang autocomplete
// suggest-box terbuka (biar tidak nutup modal saat user cuma mau tutup dropdown saran).
if(typeof window!=='undefined'&&typeof window.addEventListener==='function')window.addEventListener('popstate',function(){
  const stack=_modalHistoryStack();
  const open=Array.from(document.querySelectorAll('.overlay.open'));
  if(!_modalHistoryPopInProgress && !stack.length && open.length){
    open.sort((a,b)=>(parseInt(getComputedStyle(b).zIndex)||0)-(parseInt(getComputedStyle(a).zIndex)||0));
    closeModal(open[0].id,{skipHistory:true});
    return;
  }
  if(_modalHistoryPopInProgress){
    _modalHistoryPopInProgress=false;
    const top=stack[stack.length-1];
    if(!top)return;
    const el=document.getElementById(top);
    if(el&&el.classList.contains('open'))return;
  }
  const tracked=new Set(stack);
  const stale=open.filter(o=>!tracked.has(o.id));
  if(stale.length){
    stale.sort((a,b)=>(parseInt(getComputedStyle(b).zIndex)||0)-(parseInt(getComputedStyle(a).zIndex)||0));
    closeModal(stale[0].id,{skipHistory:true});
  }
});

document.addEventListener('keydown', function(e){
if(e.key!=='Escape')return;
const calc=document.getElementById('calcModal');
if(calc&&calc.classList.contains('open')){ closeCalc(); return; }
const qs=document.querySelector('.qs-modal-overlay.open');
if(qs){ closeQS(qs.id); return; }
const pinPrompt=document.getElementById('pinPromptModalOverlay');
if(pinPrompt&&pinPrompt.classList.contains('open')){ _pinPromptAnswer(null); return; }
const promptM=document.getElementById('promptModalOverlay');
if(promptM&&promptM.classList.contains('open')){ _promptModalAnswer(null); return; }
const choiceM=document.getElementById('choiceModalOverlay');
if(choiceM&&choiceM.classList.contains('open')){ _choiceModalAnswer(null); return; }
const confirmM=document.getElementById('confirmModalOverlay');
if(confirmM&&confirmM.classList.contains('open')){ _confirmModalAnswer(false); return; }
const infoM=document.getElementById('infoModalOverlay');
if(infoM&&infoM.classList.contains('open')){ _infoModalAnswer(); return; }
const openOverlays=Array.from(document.querySelectorAll('.overlay.open'));
if(!openOverlays.length)return;
openOverlays.sort((a,b)=>(parseInt(getComputedStyle(b).zIndex)||0)-(parseInt(getComputedStyle(a).zIndex)||0));
closeModal(openOverlays[0].id);
});

// PD-007 (docs/PRODUCT_DECISIONS.md "Scanner — Exclusive Scanner Mode via
// ScannerSession"): blok DOM-Detection reaktif yang dulu ada di sini
// (MutationObserver + document.querySelector('video') + setInterval 400ms +
// class body 'camera-scan-active', dipasang utk mencegah preview kamera
// scanner ketiban modal/toast lain yang masih 'open' -- lihat riwayat bugfix
// di CHANGELOG) DIHAPUS & digantikan ScannerSession.pauseUI()/resumeUI()
// (modules/shared/scanner-session.js), dipanggil EKSPLISIT dari
// ScannerSession.enter()/exit() -- satu-satunya titik masuk/keluar scanner
// (VehicleScanner.scan()/SparepartScanner.scan() & scanner masa depan).
// State "scanner aktif" sekarang eksplisit (di-set enter()/exit() sendiri),
// bukan lagi ditebak dari keberadaan elemen <video> di DOM.

// openShopKatalogDinamis() — trigger tipis utk modal shopKatalogDinamisModal
// (modals.js) + render pertama ShopKatalogDinamisPresenter (modules/vehicle/
// shop-katalog-dinamis-presenter.js). 100% REUSE openModal() yang SUDAH ADA
// di atas — TIDAK ada mekanisme modal baru dibuat.
function openShopKatalogDinamis(){
  openModal('shopKatalogDinamisModal');
  if (typeof ShopKatalogDinamisPresenter !== 'undefined') ShopKatalogDinamisPresenter.render();
}
