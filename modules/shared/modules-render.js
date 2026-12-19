// Fungsi render (85 fungsi) dipisah dari app_production.html untuk pemerataan ukuran file.
// Dipindah ke modules/shared/modules-render.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// Semua fungsi ini murni definisi function global (bukan module), jadi tetap bisa dipanggil dari file manapun
// yang loadnya belakangan (sama seperti modules-calc.js/features-*.js).
// Audit ukuran file (lanjutan S589/s644 aset.js & business-flow-presenter.js): file ini
// dipecah jadi 2 supaya di bawah OVERSIZED_FILE_LINE_THRESHOLD (1600 baris). Lanjutannya
// (renderDashboard()/renderKeuangan()/renderLaporan()/renderVehicleManageList() dkk, dari
// runDeferredOrNow() sampai akhir file lama) dipindah ke modules/shared/modules-render-b.js.
// TIDAK butuh Object.assign mixin (beda dari aset.js/business-flow-presenter.js) karena
// semua isinya fungsi global (function foo(){...}) yang otomatis nempel ke scope global
// begitu file-nya di-load -- urutan load modules-render.js lalu modules-render-b.js
// (lihat scripts/build.js GROUP_A) cukup supaya semuanya tetap saling bisa panggil.
const MODULE_RENDER_VERSION='s3413-gemini-retry-zakat-3557';

function renderAsetCore(){
// Shared UI renderer for Ringkasan/Buku/Analisis. Aset.renderList() remains the existing
// source of truth; this helper only centralizes when it is invoked so hidden Manajemen/
// Investasi presenters do not run during page navigation.
renderAssetList();
AlokasiAset.init();
renderWealthSnapshots();
}

// S2288 PERF — "render scope" cache. Render Car Notes/Dashboard memanggil predictService() dan
// getLastServiceKmForCat() berulang kali dgn argumen sama dalam SATU render sinkron (getSummary,
// getInsights, maintenanceRisk/Impact/Recommendation, computeServiceUrgency...). Di dalam scope ini
// hasilnya di-memo per (kunci) dan otomatis dibuang saat scope terluar selesai ATAU save() dipanggil,
// jadi TIDAK ada data basi di luar satu render (tes unit yg memanggil fungsi langsung tidak terpengaruh).
let _kwScopeDepth=0,_kwScopeCache=null;
function kwRenderScope(fn){
_kwScopeDepth++;
if(!_kwScopeCache)_kwScopeCache=new Map();
try{return fn();}
finally{_kwScopeDepth--;if(_kwScopeDepth<=0){_kwScopeDepth=0;_kwScopeCache=null;}}
}
function kwScopeMemo(key,compute){
if(!_kwScopeCache)return compute();
if(_kwScopeCache.has(key))return _kwScopeCache.get(key);
const v=compute();
_kwScopeCache.set(key,v);
return v;
}
function kwScopeInvalidate(){if(_kwScopeCache)_kwScopeCache.clear();}

function renderPageContent(name){
return kwRenderScope(function(){return _renderPageContentImpl(name);});
}
function _renderPageContentImpl(name){
// PERF NAVIGATION GUARD (S2331): navigation is a read/render operation, not a data
// mutation boundary. Clearing finance caches here forced the next page to rebuild account
// indexes, cash-flow forecasts, and Finance Intelligence even when data had not changed.
// Their canonical mutation boundary is save() (features-helpers-global-security.js), which
// invalidates the affected caches before post-save renderers run. Cross-tab stale state is
// guarded and requires reload, so a page hop must not masquerade as a finance mutation.
// Keep renderPageContent focused on the active page's visible presenter only.

if(name==='dashboard')renderDashboard();
if(name==='dashboard-hub'&&typeof DashboardHub!=='undefined')DashboardHub.render();
if(name==='keuangan'){
  const tab=getActivePageTab('page-keuangan','kelola');
  if(tab==='kelola'||tab==='ringkasan'){ /* S3273: tab default 'ringkasan' dulu tak punya cabang -> label bulan kosong di kunjungan pertama */
    populateKeuFilters();loadKeuFilterPrefsIntoDOM();renderKeuangan();
  }else if(tab==='tagihan'){
    renderBillList();
  }else if(tab==='budget'){
    renderBudgets();if(typeof BudgetReko!=='undefined')BudgetReko.init();
  }else if(tab==='utangpiutang'){
    if(typeof Piutang!=='undefined')Piutang.renderList();
    if(typeof Debt!=='undefined')Debt.renderList();
  }else if(tab==='akun'){
    if(typeof renderAccGrid==='function')renderAccGrid();
  }else if(tab==='asetproyek'){
    if(typeof Pensiun!=='undefined')Pensiun.render();
    if(typeof Renov!=='undefined')Renov.render();
    else if(typeof ensureRenov==='function')ensureRenov().then(function(){if(typeof Renov!=='undefined')Renov.render();}).catch(function(e){console.error('[Renov] Gagal lazy-load modules/home/renovasi.js:',e);});
    if(typeof SewaKios!=='undefined')SewaKios.render();
    else if(typeof ensureSewaKios==='function')ensureSewaKios().then(function(){if(typeof SewaKios!=='undefined')SewaKios.render();}).catch(function(e){console.error('[SewaKios] Gagal lazy-load modules/business/sewakios.js:',e);});
  }else if(tab==='laporan'){
    populateCatFilter();populateAccFilters();renderLaporan();renderKeuangan();
  }
}
if(name==='shop'&&typeof isShopFeatureLoaded==='function'&&!isShopFeatureLoaded()){
  // S3197: modul Shop dimuat on-demand; render ulang halaman Shop begitu siap (hanya bila masih aktif).
  // Gagal muat: hapus penanda "sudah dirender" cache navigasi supaya kembali ke Shop mencoba memuat lagi.
  whenShopReady(function(){const pg=document.getElementById('page-shop');if(pg&&pg.classList.contains('active'))renderPageContent('shop');}).then(function(ok){if(ok===false){const pg=document.getElementById('page-shop');if(pg&&pg.dataset)delete pg.dataset.kwNavRenderedKey;}});
  return;
}
if(name==='shop'){
  // Shop sebelumnya merender 5+ presenter besar sekaligus saat masuk halaman,
  // walaupun hanya satu sub-tab yang terlihat. Sekarang 1 sub-tab = 1 render owner.
  const tab=getActivePageTab('page-shop','kasir');
  if(typeof Laporan!=='undefined'&&typeof Laporan.renderKpi==='function')Laporan.renderKpi();
  if(tab==='kasir'){
    if(typeof Kasir!=='undefined')Kasir.render();
  }else if(tab==='jual'){
    renderShopRecent();
  }else if(tab==='etalase'){
    renderProductList();
  }else if(tab==='produsen'){
    renderProdusenList();
  }else if(tab==='riwayat'){
    renderShop();renderShopGrafik();
  }else if(tab==='pelanggan'){
    renderCustomerList();
  }else if(tab==='laporan'){
    if(typeof Laporan!=='undefined'&&typeof Laporan.renderTab==='function')Laporan.renderTab();
    else renderShop();
  }else if(tab==='bi'){
    if(typeof ShopBusinessEnginePresenter!=='undefined')ShopBusinessEnginePresenter.render();
    if(typeof TripPresenter!=='undefined')TripPresenter.render();
    if(typeof BusinessFlowPresenter!=='undefined')BusinessFlowPresenter.render();
    if(typeof BusinessIntelligencePresenter!=='undefined')BusinessIntelligencePresenter.render();
    else if(typeof ensureBusinessIntelligence==='function')ensureBusinessIntelligence().then(function(){if(typeof BusinessIntelligencePresenter!=='undefined')BusinessIntelligencePresenter.render();}).catch(function(e){console.error('[BusinessIntelligencePresenter] Gagal lazy-load:',e);});
  }
}
if(name==='laporan'){populateCatFilter();populateAccFilters();renderLaporan();}
if(name==='carnotes'){renderVehicleSelect();renderCnTab();}
if(name==='ai')initChat();
if(name==='pajak')renderPajakZakat();
if(name==='aset'){
  const tab=getActivePageTab('page-aset','ringkasan');
  // Aset.renderList() tetap menjadi SoT untuk Buku/summary/analysis (renderer ini memang
  // mengisi beberapa kartu terkait). Yang dihindari di sini adalah presenter domain yang
  // hanya hidup di tab Manajemen/Investasi dan sebelumnya selalu dihitung saat page dibuka.
  if(tab!=='manajemen'&&tab!=='investasi')renderAsetCore();
  if(tab==='manajemen'){
    if(typeof PropertyManagementPresenter!=='undefined')PropertyManagementPresenter.render();
    if(typeof RentalManagementPresenter!=='undefined')RentalManagementPresenter.render();
    if(typeof AssetPortfolioPresenter!=='undefined')AssetPortfolioPresenter.render();
    if(typeof AssetMaintenancePresenter!=='undefined')AssetMaintenancePresenter.render();
  }
  if(tab==='investasi'){
    if(typeof InvestmentListUI!=='undefined')InvestmentListUI.render();
  }
}
if(name==='settings'){renderSettings();renderBillList();}
}

function renderAccGrid(){
const el=document.getElementById('accGrid');
if(!el)return;
if(typeof renderSaldoNegatifAlertSafe==='function')renderSaldoNegatifAlertSafe();/* S3210 */
// BARU (permintaan user): tampilkan ringkasan Total Saldo Akun di kartu "🏦 Akun & Metode
// Pembayaran" pada Pengaturan > Keuangan -- sebelumnya kartu ini cuma daftar per-akun tanpa
// total, padahal total-nya sudah dihitung di tempat lain (Dashboard/Laporan) lewat
// totalSaldoAkun()/recalcAccBalance() yang sama, jadi 100% REUSE, 0 rumus baru. Guard
// getElementById null krn accGridTotal/accGridTotalWrap cuma ada di halaman Pengaturan
// (renderAccGrid() juga dipanggil dari page lain yang tidak punya elemen ini).
const totalEl=document.getElementById('accGridTotal');
const totalSubEl=document.getElementById('accGridTotalSub');
if(totalEl){
const t=totalSaldoAkun();
totalEl.textContent=(t<0?'-':'')+fmt(Math.abs(t));
totalEl.className='stat-val '+((typeof moneyTone==='function'?moneyTone(t):(t<0?'red':(t>0?'green':''))));
}
if(totalSubEl){
const linked=linkedAssetAccountIds();
const counted=D.accounts.filter(a=>a.includeInBalance!==false&&!linked.has(String(a.id))).length;
totalSubEl.textContent=counted+' dari '+D.accounts.length+' akun dihitung';
if(typeof catatanSaldoKlienSafe==='function')catatanSaldoKlienSafe(totalSubEl,'accGridTotalKlien');
// Peringatan akun tertaut aset yang memuat dana klien (data lama): hanya info + langkah manual, tanpa migrasi.
if(typeof akunTertautBerisiKlienSafe==='function'){const _tl=akunTertautBerisiKlienSafe();let _w=document.getElementById('accGridTautKlienWarn');if(_tl.length){if(!_w){_w=document.createElement('div');_w.id='accGridTautKlienWarn';_w.className='u-fs11';_w.style.cssText='margin-top:4px;color:var(--danger)';totalSubEl.parentNode.appendChild(_w);}_w.textContent='⚠️ Akun tertaut aset memuat dana klien: '+_tl.map(x=>x.nama).join(', ')+'. Pindahkan dana klien atau lepas tautan akun secara manual.';}else if(_w&&_w.parentNode)_w.remove();}
}
// Ownership Filter UI (S235) — reuse OwnershipEngine.filterByType() apa adanya, TIDAK ada
// filter/logic baru. HANYA memfilter daftar yang DIRENDER di grid; accGridTotal/
// accGridTotalSub di atas TETAP dihitung dari D.accounts penuh (Jangan mengubah
// perhitungan). "Semua"/elemen filter belum ada (halaman lain yg juga panggil
// renderAccGrid() tanpa elemen ini) -> tampilkan semua apa adanya (fallback aman).
const accOwnFilterEl=document.getElementById('accOwnFilter');
const accOwnFilterVal=accOwnFilterEl?accOwnFilterEl.value:'ALL';
let accGridList=D.accounts;
if(accOwnFilterVal&&accOwnFilterVal!=='ALL'&&typeof OwnershipEngine!=='undefined'){
const accOwnFiltered=OwnershipEngine.filterByType(accGridList,accOwnFilterVal);
if(accOwnFiltered.ok)accGridList=accOwnFiltered.items;
// Filter Kepemilikan "1 SOT" (patch delacc-titipan-debt susulan): filterByType()
// di atas MURNI baca acc.ownership (badge manual) apa adanya -- 100% REUSE apa
// adanya (0 logic filter baru di engine generik itu, dipakai domain lain juga,
// mis. Kendaraan baris ~1542). Fix HANYA di titik pakai akun ini: kalau user
// pilih filter "SELF" (Milik Sendiri), akun yang porsi REAL-nya non-SELF tapi
// badge-nya masih DEFAULT (belum diklasifikasi -- lihat resolveAccOwnershipBadgeState()
// di akun.js & ownBadgeState di bawah) DIKELUARKAN dari hasil filter SELF --
// menampilkannya sebagai "Milik Sendiri" menyesatkan padahal porsi aslinya
// bukan 100% milik sendiri. Guard typeof resolveAccOwnershipBadgeState aman
// kalau akun.js belum dimuat (0 filter berubah, fallback ke perilaku lama).
if(accOwnFilterVal==='SELF'&&typeof resolveAccOwnershipBadgeState==='function'){
accGridList=accGridList.filter(a=>!resolveAccOwnershipBadgeState(a.id).mismatch);
}
}
// Gap Badge Titipan (2026-08-14 sesi lanjutan #2, Rekomendasi #3,
// PATCH-NOTES-akun-dana-titipan-sync.md §5): 100% REUSE
// TitipanReconcile.checkAccounts() -- 0 logic gap dihitung ulang di sini.
// Dihitung SEKALI per render (bukan per-kartu) lalu dicocokkan ke tiap akun
// lewat Set id akun yang punya gap. Murni informasi, 0 mutasi ke D. Guard
// typeof TitipanReconcile -- kalau file itu belum dimuat di suatu halaman,
// fallback ke Set kosong (0 badge tampil), tidak error.
const titipanGapAccIds=(()=>{
const s=new Set();
if(typeof TitipanReconcile!=='undefined'&&typeof TitipanReconcile.checkAccounts==='function'){
const res=TitipanReconcile.checkAccounts();
// key berbentuk "accId::ownerId" (lihat _expectedFromAccounts()) -- ambil
// bagian accId saja (split '::' pertama), krn badge di kartu Akun cukup
// tandai per-akun (bukan per-owner).
(res&&res.missing||[]).forEach(m=>{ if(m&&m.key!=null)s.add(String(m.key).split('::')[0]); });
}
return s;
})();
// Lencana kartu akun hanya bila masih ada dana klien tertahan (> 0); setelah laba dicairkan penuh lencana hilang.
const _klienRingkas=(typeof saldoKlienRingkasSafe==='function')?saldoKlienRingkasSafe():null;
const _klienAccIds=(_klienRingkas&&_klienRingkas.tertahan>0&&typeof akunAliranKlienSetSafe==='function')?akunAliranKlienSetSafe():new Set();
el.innerHTML=(!accGridList.length&&D.accounts.length>0)?'<div class="empty" style="grid-column:1/-1"><div class="empty-icon"></div><div class="empty-text">Tidak ada akun dengan kepemilikan ini</div></div>':accGridList.map((a)=>{
const i=D.accounts.indexOf(a);
const bal=recalcAccBalance(a.id);
const off=a.includeInBalance===false;
// linkedHoldingObj (fix bareng linkedPorsiLine di bawah, skenario "Majoris"): akun
// yang ditautkan LANGSUNG dari Holding Investasi lewat dropdown "🔗 Hubungkan ke
// Akun" (investAccId, investasi-list-view.js, S601-3 -- field `h.accountId`) TIDAK
// pernah kena isAccLinkedToAsset() (fungsi itu HANYA baca D.assets[].accountId,
// beda sumber data dari D.investments[].accountId). Sebelum fix ini kartu Akun utk
// jalur Holding-langsung tidak dianggap `linked` sama sekali -- badge/porsi/hint
// riwayat semuanya 0 tampil, padahal test lama (S566) sudah pakai nama "Majoris"
// utk skenario Aset tertaut yang MESTINYA konsisten juga utk Holding tertaut
// langsung. 100% REUSE findLinkedHoldingForAccount() (transaksi.js, S601-3) --
// guard typeof aman kalau file itu belum dimuat di suatu halaman (0 fungsi baru).
const linkedHoldingObj=(typeof findLinkedHoldingForAccount==='function')?findLinkedHoldingForAccount(a.id):null;
const linked=!off&&(isAccLinkedToAsset(a.id)||!!linkedHoldingObj);
const badge=off?' <span class="u-fs12t2">(off)</span>':(linked?' <span class="u-fs12t2">(via Aset)</span>':'');
let jenisLabel=a.jenis==='dikunci'?'🔒 Dikunci':(a.jenis==='investasi'?'📈 Investasi':'');
if(a.jenis==='investasi'&&a.platform)jenisLabel+=' · '+a.platform;
if(a.jenis==='dikunci'&&a.targetTanggalBuka)jenisLabel+=' · buka '+a.targetTanggalBuka;
const jenisBadge=jenisLabel?` <span class="u-fs12t2">${escapeHtml(jenisLabel)}</span>`:'';
// Ownership Badge (S233) — upgrade dari teks sederhana (S232) jadi badge, reuse class
// "acc-chip" yang SUDAH ADA di project ini (styles.css) — TIDAK ada style baru, TIDAK
// ada layout baru. Data diambil HANYA dari OwnershipEngine.resolve()/label() (0 rumus baru).
// Data lama tanpa field ownership: resolve() fallback ke SELF/DEFAULT.
// Ownership Badge (S233) + Ownership Detail View (S234) — SATU pemanggilan
// OwnershipEngine.resolve(a) dipakai bareng utk badge (label Bahasa Indonesia) DAN detail
// view di bawahnya (kode tipe mentah/TYPE, mis. "SELF") — supaya TIDAK ada logic
// resolve/hitung ulang yang duplikat. Data lama tanpa field ownership: resolve() fallback
// ke SELF/DEFAULT (backward compatible, sama seperti S232/S233).
const ownResolved=(typeof OwnershipEngine!=='undefined')?OwnershipEngine.resolve(a):null;
// badgeState (patch delacc-titipan-debt susulan, "1 SOT badge Kepemilikan &
// Filter vs porsi Holding/acc.owners") -- 100% REUSE resolveAccOwnershipBadgeState()
// (akun.js) baru, 0 rumus baru di sini. Kalau porsi REAL akun ini (Holding
// tertaut/acc.owners eksplisit) non-SELF tapi badge "Kepemilikan" masih DEFAULT
// (belum pernah diklasifikasi manual) -- badge chip generik "Milik Sendiri" yang
// SEBELUM ini tampil itu MENYESATKAN (porsi aslinya bukan 100% milik sendiri).
// Ganti jadi chip peringatan eksplisit (idiom sama titipanGapLine di bawah),
// TIDAK auto-tebak tipe spesifik (INVESTOR/CUSTOMER/THIRD_PARTY/FAMILY) karena
// porsi cuma punya nama pemilik, bukan tipe semantik -- keputusan tipe akhir
// tetap manual lewat dropdown "Kepemilikan" di modal Edit Akun.
const ownBadgeState=(typeof resolveAccOwnershipBadgeState==='function')?resolveAccOwnershipBadgeState(a.id):null;
const ownMismatch=!!(ownBadgeState&&ownBadgeState.mismatch);
const ownText=ownMismatch?' <span class="acc-chip" style="color:var(--accent4)">⚠️ Belum diklasifikasi</span>':(ownResolved?` <span class="acc-chip">${escapeHtml(OwnershipEngine.label(ownResolved.type))}</span>`:'');
const ownDetail=ownResolved?`<div class="u-fs10 u-t2">Ownership<br>${escapeHtml(ownResolved.type)}</div>`:'';
// investDetail (S308) -- field DINAMIS hasil scan layar Detail Portofolio Bibit (Modal
// Investasi/Keuntungan/Harga Beli/Jumlah Unit, lihat UniversalScan.importSelected() di
// modules/shared/scan-ocr.js). MURNI TAMPILAN read-only di sini -- akun tanpa field ini
// (mayoritas: bank/e-wallet biasa) TIDAK menampilkan baris tambahan sama sekali (guard
// a.investDetail null/undefined), jadi 0 perubahan tampilan utk akun yang sudah ada.
const invD=a.investDetail;
const invDetailLine=invD?(()=>{
const parts=[];
if(invD.modal!=null)parts.push('Modal '+fmt(invD.modal));
if(invD.keuntungan!=null)parts.push((invD.keuntungan<0?'Rugi ':'Untung ')+fmt(Math.abs(invD.keuntungan)));
if(invD.jumlahUnit!=null)parts.push(Number(invD.jumlahUnit).toLocaleString('id-ID')+' unit');
return parts.length?`<div class="u-fs11 u-t2" style="margin-top:2px">${escapeHtml(parts.join(' · '))}</div>`:'';
})():'';
// linkedPorsiLine + linkedTxHint (permintaan user: "perjelas aset yang ditautkan
// utk akun transaksi agar menampilkan porsi lengkap dgn riwayat transaksi modal
// total") -- SEBELUM ini, akun berbadge "(via Aset)" cuma nampilin ownText
// generik (mis. "Investor", 1 tipe) & invDetailLine statis dari a.investDetail
// (snapshot hasil scan OCR, TIDAK mencerminkan porsi multi-owner Aset yg
// sebenarnya nautin akun ini). 2 tambahan di bawah PURE UI/read-only, 0 field
// baru, 0 rumus baru -- 100% REUSE MultiOwnerEngine.getOwners() (sama pola
// persis linkMultiOwnerWarn di Aset.openActionsMenu()/aset.js) & aksi klik
// kartu yg SUDAH ADA (data-action="openAccTxHistory" di wrapper div, tidak
// berubah) -- linkedTxHint cuma bikin affordance itu KELIHATAN, bukan bikin
// aksi baru.
const linkedAssetObj=(linked||off)?(D.assets||[]).find(x=>String(x.accountId)===String(a.id)):null;/* akun off tertaut aset/holding: baris porsi hanya bila multi-pemilik (mis. Saldo tagihan) */
// linkedPorsiLine -- FIX (skenario "Majoris", lanjutan komentar linkedHoldingObj di
// atas): SEBELUM ini baris porsi HANYA baca dari linkedAssetObj (D.assets), jadi
// akun yang tertaut LANGSUNG ke Holding Investasi (linkedHoldingObj, tanpa Aset
// perantara) tidak pernah dapat baris porsi sama sekali -- kelihatan "tidak
// sync" padahal porsinya beneran ada & LIVE di Holding tsb. Prioritas: Holding
// menang kalau ADA (konsisten dgn resolveOwnerDefaultForAccount() di transaksi.js,
// "Holding adalah sumber kebenaran porsi LIVE"), baru fallback ke Aset seperti
// semula -- 100% REUSE Investment.getOwners()/MultiOwnerEngine.getOwners(), 0
// rumus porsi baru.
const linkedPorsiLine=((linked||off)&&linkedHoldingObj)?(()=>{
if(typeof Investment==='undefined')return'';
const owners=Investment.getOwners(linkedHoldingObj);
if(!owners||!owners.length||(off&&owners.length<2))return'';
const porsiTxt=(typeof ownerPorsiTextSafe==='function'&&typeof recalcAccBalance==='function')?ownerPorsiTextSafe(owners,recalcAccBalance(a.id)):owners.map(o=>`${escapeHtml(o.ownerName)} (${o.porsi}%)`).join(' · ');
return`<div class="u-fs11 u-t2" style="margin-top:2px">👥 Porsi: ${porsiTxt}</div>`;
})():(linkedAssetObj&&typeof MultiOwnerEngine!=='undefined')?(()=>{
const res=MultiOwnerEngine.getOwners(linkedAssetObj);
if(!res||!res.ok||!res.owners.length||(off&&res.owners.length<2))return'';
const porsiTxt=(typeof ownerPorsiTextSafe==='function'&&typeof recalcAccBalance==='function')?ownerPorsiTextSafe(res.owners,recalcAccBalance(a.id)):res.owners.map(o=>`${escapeHtml(o.ownerName)} (${o.porsi}%)`).join(' · ');
return`<div class="u-fs11 u-t2" style="margin-top:2px">👥 Porsi: ${porsiTxt}</div>`;
})():'';
// standalonePorsiLine (patch delacc-titipan-debt susulan) -- SEBELUM ini,
// akun BERDIRI-SENDIRI (bukan `linked` ke Aset/Holding, mis. porsi diisi lewat
// modal "⚖️ Atur Porsi Kepemilikan Akun" / AccOwners.save(), akun.js) TIDAK
// PERNAH dapat baris "👥 Porsi:" sama sekali -- linkedPorsiLine di atas cuma
// isi utk akun `linked`. Fallback ini 100% REUSE ownBadgeState.owners (sumber
// 'account' = getAccOwnersRaw(), sudah dihitung di atas utk badge) -- 0 rumus
// porsi baru, cuma tampilkan apa yang sudah dihitung. Guard `!linkedPorsiLine`
// jaga 0 duplikasi kalau akun ini ternyata JUGA linked (linkedPorsiLine sudah
// mengisi lebih dulu, prioritas Holding/Aset tetap menang).
const standalonePorsiLine=(!linkedPorsiLine&&ownBadgeState&&ownBadgeState.source==='account'&&ownBadgeState.owners.length)?(()=>{
const porsiTxt=(typeof ownerPorsiTextSafe==='function'&&typeof recalcAccBalance==='function')?ownerPorsiTextSafe(ownBadgeState.owners,recalcAccBalance(a.id)):ownBadgeState.owners.map(o=>`${escapeHtml(o.ownerName)} (${o.porsi}%)`).join(' · ');
return`<div class="u-fs11 u-t2" style="margin-top:2px">👥 Porsi: ${porsiTxt}</div>`;
})():'';
const _opaSt=(typeof ownerPorsiAutoStatusSafe==='function'?ownerPorsiAutoStatusSafe(a.id):null);
const porsiAutoWarnLine=_opaSt?`<div class="u-fs11" style="margin-top:2px;color:var(--accent4)">⚠️ Porsi tidak bisa menyesuaikan otomatis (${_opaSt.alasan==='saldo'?'saldo akun nol/minus':'nominal salah satu pemilik minus'}). Atur ulang porsi lewat Atur Porsi.</div>`:'';
const linkedTxHint=linked?'<div class="u-fs10 u-t2" style="margin-top:2px">📜 Ketuk kartu untuk riwayat transaksi modal</div>':'';
// titipanGapLine (sesi lanjutan #2, Rekomendasi #3) -- murni informasi, 0
// tombol/aksi baru, 0 mutasi ke D. Hanya tampil utk akun berdiri-sendiri
// (bukan `linked` ke Aset -- itu sudah otomatis sync via cabang lain,
// lihat komentar _expectedFromAccounts()) yang ada di titipanGapAccIds.
const klienLine=(_klienAccIds.has(String(a.id)))?'<div class="u-fs11 u-t2" style="margin-top:2px">🏗️ Memuat dana klien (tidak termasuk saldo pribadi)</div>':'';
const titipanGapLine=(!linked&&titipanGapAccIds.has(String(a.id)))?'<div class="u-fs11" style="margin-top:2px;color:var(--accent4)">⚠️ Porsi titipan belum sinkron ke Dana Titipan</div>':'';
return`<div class="acc-card" style="${off?'opacity:.55':''}" data-action="openAccTxHistory" data-args="${escapeHtml(JSON.stringify([a.id]))}">
      <button class="acc-card-edit" data-stop="1" data-action="openAccModal" data-args="${escapeHtml(JSON.stringify([i]))}" title="Edit" aria-label="Edit">✏️</button>
      <button class="acc-card-del" data-stop="1" data-action="delAcc" data-args="${escapeHtml(JSON.stringify([i]))}" aria-label="Hapus">🗑</button>
      <div class="acc-card-icon">${escapeHtml(a.emoji)}</div>
      <div class="acc-card-name">${escapeHtml(a.name)}${badge}${jenisBadge}${ownText}</div>
      ${ownDetail}
      ${invDetailLine}
      ${linkedPorsiLine}
      ${standalonePorsiLine}
      ${porsiAutoWarnLine}
      ${linkedTxHint}
      ${titipanGapLine}
      ${klienLine}
      <div class="acc-card-bal ${(typeof moneyTone==='function'?moneyTone(bal):(bal<0?'red':(bal>0?'green':'')))}">${bal<0?'-':''}${fmt(Math.abs(bal))}</div>${(()=>{const pb=(typeof recalcAccProjectedBalance==='function')?recalcAccProjectedBalance(a.id):bal;return pb!==bal?`<div class="u-fs11 u-t2">📅 Proyeksi ${pb<0?'-':''}${fmt(Math.abs(pb))} (termasuk transaksi bertanggal setelah hari ini)</div>`:'';})()}
    </div>`;
}).join('');
}

function renderDashAccList(){
const el=document.getElementById('dashAccList');
if(!el)return;
if(typeof renderSaldoNegatifAlertSafe==='function')renderSaldoNegatifAlertSafe();/* S3210 */
if(!D.accounts.length){el.innerHTML='<div class="empty"><div class="empty-text">Belum ada akun</div></div>';return;}
const visible=D.accounts.filter(a=>a.includeInBalance!==false);
el.innerHTML=(visible.length?visible:D.accounts).map(a=>{
const bal=recalcAccBalance(a.id);
return`<div class="aset-item"><div class="tx-icon u-bgaccsoft">${escapeHtml(a.emoji)}</div><div class="tx-info"><div class="tx-name">${escapeHtml(a.name)}</div></div><div class="tx-amount ${(typeof moneyTone==='function'?moneyTone(bal):(bal<0?'red':(bal>0?'green':'')))}">${bal<0?'-':''}${fmt(Math.abs(bal))}</div></div>`;
}).join('');
const tEl=document.getElementById('dashAccTotal');
if(tEl){const t=totalSaldoAkun();tEl.textContent=(t<0?'-':'')+fmt(Math.abs(t));tEl.className='stat-val '+((typeof moneyTone==='function'?moneyTone(t):(t<0?'red':(t>0?'green':''))));if(typeof catatanSaldoKlienSafe==='function')catatanSaldoKlienSafe(tEl,'dashAccTotalKlien',true);}
}

function renderLapAccList(){
const el=document.getElementById('lapAccList');
if(!el)return;
if(!D.accounts.length){el.innerHTML='<div class="empty"><div class="empty-text">Belum ada akun</div></div>';return;}
el.innerHTML=D.accounts.map(a=>{
const bal=recalcAccBalance(a.id);
const off=a.includeInBalance===false;
const linked=!off&&isAccLinkedToAsset(a.id);
const badge=off?' <span class="u-fs12t2">(tidak dihitung)</span>':(linked?' <span class="u-fs12t2">(sudah dihitung via 📋 Buku Aset)</span>':'');
return`<div class="aset-item" style="${off?'opacity:.5':''};cursor:pointer" data-action="quickToggleInclude" data-args="${escapeHtml(JSON.stringify([a.id]))}">
      <div class="tx-icon u-bgaccsoft">${escapeHtml(a.emoji)}</div>
      <div class="tx-info"><div class="tx-name">${escapeHtml(a.name)}${badge}</div></div>
      <div class="tx-amount ${(typeof moneyTone==='function'?moneyTone(bal):(bal<0?'red':(bal>0?'green':'')))}">${bal<0?'-':''}${fmt(Math.abs(bal))}</div>
    </div>`;
}).join('');
const tEl=document.getElementById('lapAccTotal');
if(tEl){const t=totalSaldoAkun();tEl.textContent=(t<0?'-':'')+fmt(Math.abs(t));tEl.className='stat-val '+((typeof moneyTone==='function'?moneyTone(t):(t<0?'red':(t>0?'green':''))));if(typeof catatanSaldoKlienSafe==='function')catatanSaldoKlienSafe(tEl,'lapAccTotalKlien',true);}
}

function renderReceiptInsight(amt,catName,guessedCat){
const el=document.getElementById('txScanInsight');
if(!el)return;
if(!amt||!catName){el.style.display='none';el.innerHTML='';return;}
const lines=[];
lines.push(`<div class="u-fw700 u-mb4">💡 Insight Otomatis</div>`);
lines.push(`<div>${escapeHtml(guessedCat?guessedCat.emoji||'📦':'📦')} Kategori terdeteksi: <b>${escapeHtml(catName)}</b></div>`);
const hist=(D.transactions||[]).filter(t=>t.type==='expense'&&t.category&&t.category.trim().toLowerCase()===catName.trim().toLowerCase());
if(hist.length){
const avg=hist.reduce((s,t)=>s+t.amount,0)/hist.length;
const diffPct=avg>0?Math.round(((amt-avg)/avg)*100):0;
if(Math.abs(diffPct)<8){
lines.push(`<div>📊 Sekitar rata-rata belanja kategori ini (${fmt(avg)}/transaksi, dari ${hist.length}x catatan).</div>`);
}else if(diffPct>0){
lines.push(`<div>📈 <b>${diffPct}% lebih tinggi</b> dari rata-rata belanja kategori ini (${fmt(avg)}/transaksi, dari ${hist.length}x catatan).</div>`);
}else{
lines.push(`<div>📉 <b>${Math.abs(diffPct)}% lebih rendah</b> dari rata-rata belanja kategori ini (${fmt(avg)}/transaksi, dari ${hist.length}x catatan).</div>`);
}
}else{
lines.push(`<div>🆕 Ini catatan pertama untuk kategori ini.</div>`);
}
const fakeTx={type:'expense',category:catName,subcategory:(document.getElementById('txSubCat')?document.getElementById('txSubCat').value.trim():''),amount:amt};
const matchedBudgets=(D.budgets||[]).filter(b=>budgetMatchesTx(b,fakeTx));
matchedBudgets.forEach(b=>{
const used=getBudgetUsed(b);
const lim=getBudgetEffectiveLimit(b);
const projected=used+amt;
const sisaAfter=lim-projected;
const pctAfter=lim>0?Math.round((projected/lim)*100):0;
if(sisaAfter<0){
lines.push(`<div><svg class="ico" aria-hidden="true"><use href="#i-alert"/></svg> Anggaran "<b>${escapeHtml(b.name)}</b>" akan <b>lewat ${fmt(Math.abs(sisaAfter))}</b> kalau transaksi ini disimpan (${pctAfter}% terpakai).</div>`);
}else if(pctAfter>=80){
lines.push(`<div>⚠️ Anggaran "<b>${escapeHtml(b.name)}</b>" akan terpakai <b>${pctAfter}%</b>, sisa ${fmt(sisaAfter)}.</div>`);
}else{
lines.push(`<div>✅ Anggaran "<b>${escapeHtml(b.name)}</b>" masih aman, sisa ${fmt(sisaAfter)} (${pctAfter}% terpakai).</div>`);
}
});
el.innerHTML=lines.join('');
el.style.display='block';
}


function renderPajakRekomendasi(applyOpen){
const card=document.getElementById('pajakRekomendasiCard'),txt=document.getElementById('pajakRekomendasiText');
if(!card||!txt)return;
const status=D.profile&&D.profile.statusPekerjaan;
const umkmDetails=document.getElementById('umkmDetails');
if(!status){card.style.display='none';return;}
card.classList.remove('u-dnone');card.style.display='block';
if(status==='karyawan'){
txt.innerHTML='💡 Status kerjamu <b>Karyawan</b> — pakai kalkulator <b>🧾 Estimasi PPh 21</b> di bawah. Kalkulator PPh Final UMKM bisa diabaikan kecuali ada usaha sampingan.';
if(applyOpen&&umkmDetails)umkmDetails.open=false;
} else if(status==='freelance'){
txt.innerHTML='💡 Status kerjamu <b>Freelance/UMKM</b> — pakai kalkulator <b>🏪 Pajak Bisnis Shop (UMKM)</b> di bawah (PPh Final 0,5% dari omzet). Kalkulator PPh 21 untuk skema karyawan bisa diabaikan.';
if(applyOpen&&umkmDetails)umkmDetails.open=true;
} else {
txt.innerHTML='💡 Kamu punya penghasilan <b>Karyawan & usaha sendiri</b> — cek dua-duanya: <b>PPh 21</b> untuk gaji, <b>PPh Final UMKM</b> untuk omzet usaha.';
if(applyOpen&&umkmDetails)umkmDetails.open=true;
}
}

function renderCatList(){
const el=document.getElementById('catList');if(!el)return;
let types=curCatFilter==='semua'?['income','expense']:[curCatFilter];
let html='';
const _catQ=String((document.getElementById('catSearchInput')||{}).value||'').trim().toLocaleLowerCase('id');
types.forEach(type=>{
D.categories[type].forEach((c,idx0)=>{
const idx=idx0;
let _catSubs=c.subs||[];
if(_catQ){const _selfHit=String(c.name||'').toLocaleLowerCase('id').includes(_catQ);const _subHits=_catSubs.filter(s=>String(s.name||'').toLocaleLowerCase('id').includes(_catQ));if(!_selfHit&&!_subHits.length)return;if(!_selfHit)_catSubs=_subHits;}
const hasSubs=_catSubs.length>0;
html+=`<div class="cat-group">
        <div class="cat-group-head">
          ${hasSubs?`<span class="cat-group-toggle" id="arrow_${c.id}" data-action="toggleCatGroup" data-args="${escapeHtml(JSON.stringify([c.id]))}" role="button" tabindex="0" aria-label="Tampilkan/sembunyikan subkategori ${escapeHtml(c.name)}">▶</span>`:'<span style="width:11px;display:inline-block"></span>'}
          <div class="cat-emoji" data-action="openCatModal" data-args="${escapeHtml(JSON.stringify([idx, type]))}" aria-label="Edit kategori ${escapeHtml(c.name)}">${escapeHtml(c.emoji)}</div>
          <div class="cat-name" data-action="openCatModal" data-args="${escapeHtml(JSON.stringify([idx, type]))}">${escapeHtml(c.name)}</div>
          <span class="cat-type-badge ${type==='income'?'cat-type-in':'cat-type-out'}">${type==='income'?'Masuk':'Keluar'}</span>
          <button class="tx-del" data-action="openSubCatModal" data-args="${escapeHtml(JSON.stringify([c.id, type]))}" title="Tambah subkategori" aria-label="Tambah subkategori">➕</button>
          <button class="tx-del" data-action="delCat" data-args="${escapeHtml(JSON.stringify([c.id, type]))}" aria-label="Hapus">🗑</button>
        </div>
        ${hasSubs?`<div class="cat-sub-list${_catQ?' open':''}" id="subs_${c.id}">${_catSubs.map(s=>`<div class="cat-sub-item"><span class="u-fs12 u-ctext3">↳</span><div class="cat-sub-name u-pointer" data-action="openSubCatModal" data-args="${escapeHtml(JSON.stringify([c.id, type, s.id]))}" title="Edit subkategori" aria-label="Edit subkategori ${escapeHtml(s.name)}">${escapeHtml((typeof ShopUI!=='undefined'?ShopUI.subLabel(s.name):s.name))}</div><button class="tx-del" data-action="delSubCat" data-args="${escapeHtml(JSON.stringify([c.id, type, s.id]))}" aria-label="Hapus">🗑</button></div>`).join('')}</div>`:''}
      </div>`;
});
});
el.innerHTML=html||(_catQ?'<div class="empty"><div class="empty-icon"></div><div class="empty-text">Tidak ada kategori/subkategori yang cocok</div></div>':'<div class="empty"><div class="empty-text">Belum ada kategori</div></div>');
}
function onCatSearchInput(){clearTimeout(window._catSearchTimer);window._catSearchTimer=setTimeout(renderCatList,150);}

// findFallbackBillPaymentTxIdsForActiveBill(bill, transactions) -- FIX ringkas
// (audit s306 saran #1, dikerjakan s310): findFallbackBillPaymentTxId()
// (s304, tagihan-kalender.js) cuma didesain utk tagihan yang SUDAH lunas/
// diarsip (1 completedAt tunggal -> pilih 1 kandidat tanggal-terdekat).
// Tagihan AKTIF (belum diarsip) beda -- punya BANYAK periode pembayaran
// (tiap bulan/minggu), jadi tidak ada "1 completedAt" buat jadi acuan jarak
// tanggal. Fungsi murni ini pakai strategi lebih sederhana yang cocok utk
// kasus ini: kembalikan SEMUA transaksi expense yang belum bertaut ke bill
// manapun, nominal cocok b.amount, & catatan menyebut nama tagihan ini --
// bukan cuma 1 kandidat. Dipakai renderBillHistory() supaya transaksi lama
// (dicatat manual sebelum billLinkId ada) tidak hilang diam-diam dari
// "📋 Riwayat Pembayaran" tagihan aktif (beda dari kasus arsip yang sudah
// dilaporkan user & diperbaiki s304 lewat toast error -- di sini transaksi
// cuma hilang tanpa jejak sama sekali, makanya perlu ditangani di titik
// render, bukan di titik "gagal edit" seperti arsip).
function findFallbackBillPaymentTxIdsForActiveBill(bill,transactions){
if(!bill||!bill.name)return[];
const nameLower=String(bill.name).toLowerCase();
return (transactions||[]).filter(t=>t.type==='expense'&&!t.billLinkId&&Math.abs((t.amount||0)-(bill.amount||0))<1&&t.note&&String(t.note).toLowerCase().includes(nameLower)).map(t=>t.id);
}
function renderBillHistory(){
if(curBillHistoryId==null)return;
const modal=document.getElementById('billHistoryModal');
if(!modal||!modal.classList.contains('open'))return;
const activeBill=D.bills.find(x=>x.id===curBillHistoryId);
const b=activeBill||(D.billsArchive||[]).find(x=>x.id===curBillHistoryId);
const subEl=document.getElementById('billHistorySub');
const listEl=document.getElementById('billHistoryList');
if(!listEl)return;
// R7 #80: render bersifat baca-saja. Cocokkan transaksi legacy untuk ditampilkan,
// tetapi jangan menulis billLinkId atau memanggil save() dari proses render.
const fallbackIds=activeBill?findFallbackBillPaymentTxIdsForActiveBill(activeBill,D.transactions):[];
const fallbackSet=new Set(fallbackIds.map(String));
const rows=D.transactions.filter(t=>t&&(t.billLinkId===curBillHistoryId||(!t.billLinkId&&fallbackSet.has(String(t.id))))).sort((a,b2)=>new Date(b2.date)-new Date(a.date));
const lunasTag=activeBill?'':' · ✅ Lunas';
const healedTag=fallbackIds.length?` · ℹ️ ${fallbackIds.length} transaksi lama cocok berdasarkan nama/nominal`:'';
if(subEl)subEl.textContent=b?`${b.name} · ${rows.length}x pembayaran tercatat${lunasTag}${healedTag}`:`${rows.length}x pembayaran tercatat${healedTag}`;
if(!rows.length){
listEl.innerHTML='<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-list"/></svg></div><div class="empty-text">Belum ada riwayat pembayaran</div></div>';
return;
}
listEl.innerHTML=rows.map(t=>{
const d=new Date(t.date);
return`<div class="bill-item">
      <div class="tx-icon u-bgaccsoft">💸</div>
      <div class="tx-info">
        <div class="tx-name">${d.toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'})}</div>
        <div class="tx-meta">${escapeHtml(t.note||'-')}</div>
      </div>
      <div class="tx-amount red">${fmt(t.amount)}</div>
      <div class="u-flex u-fdcol u-gap4 u-ml4">
        <button class="tx-del u-cacc" data-action="editBillHistoryTx" data-args="${escapeHtml(JSON.stringify([t.id]))}" title="Edit" aria-label="Edit">✏️</button>
      </div>
    </div>`;
}).join('');
}

// s325: HTML tombol arsip (Riwayat/Edit/Hapus) DISATUKAN di sini supaya tidak ada lagi
// 2 tempat terpisah yang bisa drift (lihat bill-archive-actionbtn-parity.test.js). Semua
// kind (tagihan/cicilan/langganan) & semua status lunas WAJIB dapat 3 tombol yang sama --
// termasuk kasus cicilan tenor 1x "Bayar Bulan Depan" yang langsung ke-archive tanpa
// pernah tampil di list utama (laporan user, lihat CHANGELOG s325).
function billArchiveActionButtonsHtml(id){
return`<div class="u-flex u-fdcol u-gap4 u-ml4">
      <button class="tx-del u-cacc3" data-action="openBillHistory" data-args="${escapeHtml(JSON.stringify([id]))}" title="Riwayat Pembayaran" aria-label="Riwayat Pembayaran">📋</button>
      <button class="tx-del u-bgaccsoft u-cacc" data-action="openBillModal" data-args="${escapeHtml(JSON.stringify([id]))}" title="Edit" aria-label="Edit">✏️</button>
      <button class="tx-del" data-action="delBillArchive" data-args="${escapeHtml(JSON.stringify([id]))}" title="Hapus dari Arsip" aria-label="Hapus dari Arsip">🗑</button>
    </div>`;
}

function renderBillArchive(){
const listEl=document.getElementById('billArchiveList');
if(!listEl)return;
const rows=[...(D.billsArchive||[])].sort((a,b)=>new Date(b.completedAt||0)-new Date(a.completedAt||0));
const icons={tagihan:'🧾',cicilan:'💳',langganan:'🔁'};
if(!rows.length){
listEl.innerHTML='<div class="empty"><div class="empty-icon"></div><div class="empty-text">Belum ada cicilan/tagihan yang lunas</div></div>';
return;
}
listEl.innerHTML=rows.map(b=>`<div class="bill-item">
    <div class="tx-icon u-bgaccsoft">${icons[b.kind]||'✅'}</div>
    <div class="tx-info">
      <div class="tx-name">${escapeHtml(b.name)}</div>
      <div class="tx-meta">Lunas ${b.completedAt?new Date(b.completedAt).toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'}):'-'}${b.tenor?` · ${b.tenor}x cicilan`:''}</div>
    </div>
    ${billArchiveActionButtonsHtml(b.id)}
  </div>`).join('');
}

function renderBillList(){
const targets=['billList','billListKeu'].map(id=>document.getElementById(id)).filter(Boolean);
if(!targets.length)return;
populateBillFilterOptions();
// FIX (user report + Screenshot 2026-07-31): sinkronkan billFilterBulan/Tahun ke bulan berjalan
// SEBELUM combined difilter di bawah -- lihat komentar lengkap di initBillStatMonthDefault()
// (tagihan-kalender.js). Tanpa ini, render PERTAMA (belum pernah nav ‹›) menyaring dgn
// billFilterBulan masih 'all' walau label besar sudah terlanjur bilang bulan sekarang.
initBillStatMonthDefault();
// S322: sinkronkan dropdown status & tombol tab Bayar/Lunas ke state billFilterStatus tiap
// render (dipanggil dari mana saja: ganti tab, ganti halaman, dsb) supaya UI tidak pernah
// "nyasar" ke kombinasi kontradiktif (mis. tab Bayar aktif tapi dropdown masih di Lunas).
const billStatusSelEl=document.getElementById('billFilterStatus');
if(billStatusSelEl)billStatusSelEl.value=billFilterStatus;
const billTabBayarEl=document.getElementById('billTabBayarBtn'), billTabLunasEl=document.getElementById('billTabLunasBtn');
if(billTabBayarEl)billTabBayarEl.className='type-btn'+(billFilterStatus==='aktif'?' at':'');
if(billTabLunasEl)billTabLunasEl.className='type-btn'+(billFilterStatus==='lunas'?' ai':'');
const icons={tagihan:'🧾',cicilan:'💳',langganan:'🔁'};
const today=new Date();today.setHours(0,0,0,0);
// Lanjutan S322: tagihan/cicilan AKTIF yang sudah dibayar utk periode berjalan (baik pas
// tanggal maupun dibayar di muka/"bayar bulan depan") ditambahkan SEBAGAI ENTRI KEDUA
// (duplikat, _paidPeriodOnly:true) khusus tab Lunas -- entri ASLI-nya (_lunas:false) TETAP
// ada & tetap tampil di tab Bayar seperti biasa (lihat getBillPaidThisPeriodInfo, dipisah
// dari D.billsArchive/_lunas murni karena tagihannya sendiri masih aktif, belum benar2
// selesai/tidak berulang lagi).
// S2362: D.bills dipindai sekali (entri aktif + paid-period); urutan & bentuk objek tetap.
const activeBillEntries=[];const paidPeriodEntries=[];
for(const b of (D.bills||[])){activeBillEntries.push({...b,_lunas:false,_dateForFilter:b.nextDue});const info=getBillPaidThisPeriodInfo(b,billFilterBulan,billFilterTahun);
if(info)paidPeriodEntries.push({...b,_lunas:true,_paidPeriodOnly:true,_dateForFilter:(typeof localISO==='function'?localISO(info.date):(info.date.getFullYear()+'-'+String(info.date.getMonth()+1).padStart(2,'0')+'-'+String(info.date.getDate()).padStart(2,'0')))});}
let combined=[
...activeBillEntries,
...(D.billsArchive||[]).map(b=>({...b,_lunas:true,_dateForFilter:b.completedAt||b.nextDue})),
...paidPeriodEntries
];
const totalCount=combined.length;
combined=combined.filter(b=>{
if(billFilterStatus==='aktif'&&b._lunas)return false;
if(billFilterStatus==='lunas'&&!b._lunas)return false;
if(billFilterKategori!=='all'&&(billFilterKategori==='__none'?!!b.category:b.category!==billFilterKategori))return false;
if(typeof billFilterKind!=='undefined'&&billFilterKind!=='all'&&b.kind!==billFilterKind)return false;
if(typeof billFilterSearch!=='undefined'&&billFilterSearch){const q=billFilterSearch,hay=[b.name,b.category,b.note,b.description].filter(Boolean).join(' ').toLowerCase();if(!hay.includes(q))return false;}
// BUGFIX (cicilan/tagihan berulang "hilang" pas geser ‹bulan berikutnya› di kartu Tagihan,
// Cicilan & Langganan / changeBillStatMonth) — lihat komentar lengkap di
// getBillActiveDateForFilter() (tagihan-kalender.js). Tagihan yg sudah Lunas/diarsip (_lunas)
// TETAP exact-match ke tanggal historis asli (completedAt/tanggal bayar beneran) -- itu event
// yang sudah pasti terjadi, bukan proyeksi.
if(!b._lunas){
const eff=getBillActiveDateForFilter(b,billFilterBulan,billFilterTahun,b._dateForFilter);
if(eff===null)return false;
b._dateForFilter=eff;
} else {
const d=new Date(b._dateForFilter);
if(billFilterBulan!=='all'&&(isNaN(d)||d.getMonth()!==parseInt(billFilterBulan)))return false;
if(billFilterTahun!=='all'&&(isNaN(d)||d.getFullYear()!==parseInt(billFilterTahun)))return false;
}
return true;
});
// "aktif"/"lunas" sekarang jadi 2 tampilan UTAMA lewat tab Bayar/Lunas (bukan lagi filter
// tambahan) -- jadi cuma kategori/bulan/tahun, atau memilih "Semua Status" lewat dropdown
// lanjutan, yang dianggap "sedang memfilter" (S322).
// FIX (user report + Screenshot 2026-07-30): geser ‹bulan› di nav besar (changeBillStatMonth)
// dulu selalu bikin isFiltering true (karena reuse billFilterBulan/billFilterTahun yg sama
// dgn dropdown Filter lanjutan), jadi bulan kosong nyasar ke pesan "cocok dgn filter" + tombol
// "Reset Filter" -- padahal user cuma browsing bulan, sama seperti Daftar Transaksi biasa yang
// TIDAK menghitung navigasi bulan sbg "filter" (lihat hasFilter/kf di renderKeuangan()). Sekarang
// billFilterBulan/Tahun cuma dihitung sbg filter aktif kalau BUKAN hasil browsing nav besar
// (billStatNavActive, lihat komentar di tagihan-kalender.js) -- kategori & pilihan "Semua Status"
// eksplisit via dropdown tetap dihitung filter seperti biasa.
const isFiltering=billFilterStatus==='all'||billFilterKategori!=='all'||(typeof billFilterKind!=='undefined'&&billFilterKind!=='all')||(typeof billFilterSearch!=='undefined'&&!!billFilterSearch)||(!billStatNavActive&&(billFilterBulan!=='all'||billFilterTahun!=='all'));
const countEl=document.getElementById('billFilterCount');
const resetBtn=document.getElementById('billFilterResetBtn');
if(countEl)countEl.textContent=isFiltering?`Menampilkan ${combined.length} dari ${totalCount} tagihan`:'';
if(resetBtn)resetBtn.style.display=isFiltering?'inline-block':'none';
const filterToggleBtn=document.getElementById('billFilterToggleBtn');
if(filterToggleBtn)filterToggleBtn.innerHTML=isFiltering?'🔍 Filter •':'🔍 Filter';
if(!combined.length){
const resetHtml=isFiltering?'<button class="btn btn-ghost btn-sm u-mt10" data-action="resetBillFilter">↺ Reset Filter</button>':'';
// Kalau kosong gara2 browsing bulan lewat nav besar (bukan filter eksplisit), pesan ikut sebut
// bulan yg lagi dibuka -- konsisten dgn "Belum ada transaksi di periode ini" di Daftar Transaksi.
const navBrowsing=!isFiltering&&billStatNavActive&&billStatMonth!==null;
const msg=isFiltering?'Tidak ada tagihan yang cocok dengan filter':(navBrowsing?`Belum ada tagihan${billFilterStatus==='lunas'?' lunas':''} di ${MONTHS_FULL[billStatMonth]} ${billStatYear}`:'Belum ada tagihan terjadwal');
// S2638 (rekomendasi P1 empty state): bulan ini kosong tapi ada tagihan terjadwal di bulan
// depan (mis. cicilan tenor 1x) -> tampilkan ringkasan "Berikutnya" + tombol lompat ke bulan itu.
let nextHtml='';
if(navBrowsing&&billFilterStatus!=='lunas'&&billFilterKategori==='all'&&typeof getBillOccurrencesInMonth==='function'){
for(let step=1;step<=12&&!nextHtml;step++){
const nd=new Date(billStatYear,billStatMonth+step,1);
let cnt=0,sum=0;
for(const bb of (D.bills||[])){const occ=getBillOccurrencesInMonth(bb,nd.getFullYear(),nd.getMonth());cnt+=occ.length;sum+=occ.length*(bb.amount||0);}
if(cnt){
const jt=sum>=1000000?(Math.round(sum/100000)/10).toLocaleString('id-ID')+' jt':fmt(sum);
const nextLbl=`Berikutnya: ${MONTHS_FULL[nd.getMonth()].slice(0,3)} ${nd.getFullYear()} · ${cnt} tagihan · ${jt}`;
nextHtml=step===1?`<button class="btn btn-ghost btn-sm u-mt10" data-action="changeBillStatMonth" data-args="[1]">${nextLbl} ›</button>`:`<div class="u-fs12 u-t2 u-mt10">${nextLbl}</div>`;
}
}
}
targets.forEach(el=>el.innerHTML=`<div class="empty"><div class="empty-icon"><svg class="ico" aria-hidden="true"><use href="#i-bell"/></svg></div><div class="empty-text">${msg}</div>${nextHtml}${resetHtml}${(isFiltering||navBrowsing)?'':'<button class="btn btn-ghost btn-sm empty-cta" type="button" data-action="openBillModal">Tambah tagihan</button>'}</div>`);
updateBillStatGrid('keuBill');
return;
}
const sorted=combined.sort((a,b)=>{
if(a._lunas!==b._lunas)return a._lunas?1:-1;
return new Date(a._dateForFilter)-new Date(b._dateForFilter);
});
// S322 split tab Bayar/Lunas: kalau SEMUA item yang lolos filter itu lunas (billListTab==='lunas'
// atau filter status manual diset 'lunas'), kelompokkan per bulan (terbaru dulu) + subtotal per
// bulan -- jauh lebih gampang ditelusuri drpd list panjang tak berujung yg cuma diurut per tanggal
// (ini juga akar dari bug "tombol Edit lunas error", karena sebelumnya lunas & aktif dicampur jadi
// satu list tanpa pembeda visual selain opacity).
const allLunas=combined.length>0&&combined.every(b=>b._lunas);
let html;
if(allLunas){
const sortedLunas=[...combined].sort((a,b)=>new Date(b._dateForFilter)-new Date(a._dateForFilter));
const groups=[];
let curKey=null,curGroup=null;
sortedLunas.forEach(b=>{
const d=new Date(b._dateForFilter);
const key=isNaN(d)?'Tanggal tidak diketahui':(MONTHS_FULL[d.getMonth()]+' '+d.getFullYear());
if(key!==curKey){curKey=key;curGroup={label:key,items:[]};groups.push(curGroup);}
curGroup.items.push(b);
});
html=groups.map(g=>{
const groupTotal=g.items.reduce((s,b)=>s+(b.amount||0),0);
return `<div class="u-flex u-jcb u-aic u-mt10 u-mb4" style="padding:0 2px">
      <span class="u-fs12 u-fw700 u-t2" style="text-transform:uppercase;letter-spacing:.5px">${escapeHtml(g.label)}</span>
      <span class="u-fs12 u-fw700 u-cacc3">${fmt(groupTotal)}</span>
    </div>`+g.items.map(b=>renderBillItemHtml(b,today,icons)).join('');
}).join('');
} else {
html=sorted.map(b=>renderBillItemHtml(b,today,icons)).join('');
}
targets.forEach(el=>el.innerHTML=html);
updateBillStatGrid('keuBill');
}
// renderBillItemHtml — template 1 kartu tagihan di renderBillList(), dipisah jadi fungsi sendiri
// (S322) supaya bisa dipakai ulang baik utk list flat (tab Bayar/aktif) maupun list terkelompok
// per-bulan (tab Lunas) tanpa duplikasi template gede.
function renderBillItemHtml(b,today,icons){
const due=new Date(b._dateForFilter);
const diff=Math.ceil((due-today)/(1000*60*60*24));
let cicilanBar='';
if(b.kind==='cicilan'&&b.tenor&&b.sisaTenor!=null&&Number.isFinite(Number(b.sisaTenor))&&Number.isFinite(Number(b.tenor))){
// S19-C #86: sisaTenor undefined/NaN tidak lagi tampil "NaN%"; sudah dijepit 0..tenor, pct 0..100.
const sudah=Math.min(Math.max(Number(b.tenor)-Number(b.sisaTenor),0),Number(b.tenor));
const pct=Math.min(100,Math.max(0,Math.round((sudah/b.tenor)*100)));
// Warna progress ikut sisa tenor (S299 UI polish pt.4) — reuse class .prog-fill.green/
// .orange yg SUDAH ADA (var(--accent)/--accent3/--accent4, 0 warna baru): hijau = masih
// jauh dari akhir tenor (on-track), oranye = 2x cicilan terakhir (mepet akhir tenor,
// jadi pengingat siapin pelunasan/cek perpanjangan sebelum tenor habis).
const barColor=b.sisaTenor<=2?'orange':'green';
cicilanBar=`<div class="u-mt4"><div class="u-flex u-jcb u-fs12 u-t2 u-mb2"><span>Cicilan ke-${sudah} dari ${b.tenor}x</span><span>${pct}%</span></div><div class="prog-bar" style="height:4px"><div class="prog-fill ${barColor}" style="width:${pct}%"></div></div></div>`;
}
// Urgensi 3-tier (S299 UI polish pt.2): <=3 hari/lewat = merah (urgent), 4-7 hari = oranye
// (soon), >7 hari = abu-abu netral (far, belum perlu perhatian). Kategori/subkategori/shared/
// sisaTenor TETAP pakai .acc-chip abu-abu netral (SUDAH begitu dari awal) — jadi sekarang ada
// urutan jelas: kategori (netral, kecil) vs urgensi (warna, langsung nangkep tanpa baca teks).
const urgClass=diff<=3?'bill-due-urgent':(diff<=7?'bill-due-soon':'bill-due-far');
// _paidPeriodOnly (lanjutan S322): entri duplikat "sudah dibayar periode ini" milik tagihan
// yang MASIH AKTIF (bukan D.billsArchive) -- badge & label dibedakan dari "Lunas" murni
// (yang berarti tagihan itu sendiri sudah 100% selesai) supaya tidak menyesatkan user.
const isArchived=b._lunas&&!b._paidPeriodOnly;
// Badge kecil "sudah dibayar bulan ini" KHUSUS kartu di tab Bayar (entri asli, bukan
// duplikat _paidPeriodOnly) -- supaya user langsung lihat status tanpa perlu pindah ke tab
// Lunas (lanjutan ringkas dari fitur _paidPeriodOnly di atas).
const paidThisPeriod=(!isArchived&&!b._paidPeriodOnly)?getBillPaidThisPeriodInfo(b,billFilterBulan,billFilterTahun):null;
const paidThisPeriodChip=paidThisPeriod?`<span class="acc-chip" style="color:var(--accent3)">✅ Sudah dibayar bulan ini</span>`:'';
// UX (lanjutan audit user, laporan "chip 🧾 satu arah aja (Piutang->Tagihan)"): kebalikan
// dari chip "🧾 Tagihan asal" di kartu Piutang (s300) -- kartu Tagihan yang jadi sumber
// piutang otomatis (b.shared+sharedAutoPiutang) sekarang dapat chip balik "🤝 Piutang
// terkait" yang buka piutangnya langsung (reuse openPiutangModal). Dibatasi ke b.shared
// (bukan cuma b.sharedAutoPiutang) supaya piutang LAMA yang sudah terlanjur dibuat tetap
// tertaut walau togglenya belakangan dimatikan. data-stop="1" wajib (pola sama chip lain
// di kartu ini) supaya tap chip tidak ikut trigger data-action="openBillModal" milik kartu.
const autoPiutangId=(b.shared&&typeof getAutoPiutangIdForBill==='function')?getAutoPiutangIdForBill(b.id,D.piutang):null;
const autoPiutangChip=autoPiutangId?`<span class="acc-chip u-pointer" data-stop="1" data-action="openPiutangModal" data-args="${escapeHtml(JSON.stringify([autoPiutangId]))}" title="Lihat piutang terkait">🤝 Piutang terkait</span>`:'';
const statusBadge=b._paidPeriodOnly?`<span class="bill-due-badge bill-due-ok">✅ Dibayar</span>`:(b._lunas?`<span class="bill-due-badge bill-due-ok">✅ Lunas</span>`:`<span class="bill-due-badge ${urgClass}">${diff<0?'Lewat':diff===0?'Hari ini':diff+' hari'}</span>`);
const anomaly=isArchived?null:getBillAnomalyInfo(b.id,b.amount);
const anomalyNote=anomaly?`<div class="u-fs11 u-mt2 u-fw700" style="color:var(--accent4)">⚠️ Naik ${anomaly.pctChange}% dari rata-rata ${anomaly.count}x terakhir (${fmt(anomaly.avgPrev)}) — cek lagi sebelum bayar</div>`:'';
// S2638 (rekomendasi P3 kartu): kartu hanya menampilkan MAKS 2 chip (urutan prioritas: status
// bayar, sisa tenor, porsi bersama, kategori, subkategori, piutang terkait); sisanya pindah ke
// area detail (chevron ▾) supaya nama tidak terjepit di layar 390 px. Murni tampilan.
// S2844: chip pemilik titipan (identitas apa adanya, tidak digabung); tagihan pribadi tidak diberi chip.
let ownerChip='';
if(typeof billOwnershipOf==='function'){const _own=billOwnershipOf(b);if(_own&&_own.scope==='titipan')ownerChip=`<span class="acc-chip" style="color:var(--accent3)" title="Dibayar dari dana titipan">🤝 ${escapeHtml(_own.ownerName)}${(typeof billTalanganOwnerForPay==='function'&&billTalanganOwnerForPay(b))?' · ditalangi':''}</span>`;}
const chipPool=[paidThisPeriodChip,ownerChip,(!isArchived&&b.sisaTenor!=null?`<span class="acc-chip">${b.sisaTenor}x lagi</span>`:''),(b.shared?`<span class="acc-chip">👫 ${b.sharedPct}% dari ${fmt(b.totalAmount)}</span>`:''),(b.category?`<span class="acc-chip">${escapeHtml(String(b.category))}</span>`:''),(b.subcategory?`<span class="acc-chip">${escapeHtml(String(b.subcategory))}</span>`:''),autoPiutangChip].filter(Boolean);
const chipsVisible=chipPool.slice(0,2).join('');
const chipsExtra=chipPool.slice(2).join('');
const extraChipsHtml=chipsExtra?`<div class="bill-chips u-mt4">${chipsExtra}</div>`:'';
const hasDetail=!!(cicilanBar||anomalyNote||chipsExtra);
const chevron=hasDetail?`<span class="bill-card-chevron" data-stop="1" data-action="toggleBillCardDetail" data-args='["$el"]' title="Detail" aria-label="Tampilkan detail">▾</span>`:'';
const actionBtns=isArchived?
`<button class="tx-del u-cacc3" data-stop="1" data-action="openBillHistory" data-args="${escapeHtml(JSON.stringify([b.id]))}" title="Riwayat Pembayaran" aria-label="Riwayat Pembayaran">📋</button>
       <button class="tx-del" data-stop="1" data-action="openBillActionsMenu" data-args="${escapeHtml(JSON.stringify([b.id,true]))}" title="Aksi lainnya" aria-label="Aksi lainnya">⋮</button>`:
(b._paidPeriodOnly?
// FIX (laporan user, screenshot tab Lunas — "tombol centang bayar tidak tampil, pencil malah
// buka Edit Transaksi"): kartu _paidPeriodOnly ini SENGAJA tidak punya tombol ✅ (bayar lagi
// akan dobel-bayar periode yang sama, lihat catatan getBillPaidThisPeriodInfo di atas), dan
// ✏️ di sini SUDAH BENAR memanggil openBillModal(b.id) yang lalu redirect ke editTx() (bill
// ini masih aktif, bukan arsip — lihat catatan gap "Edit Tagihan vs Detail Cicilan" di
// openBillModal()), yaitu membuka transaksi pembayaran periode INI, bukan pengaturan tagihan
// umum. Label lama "Edit" generik menyesatkan (kelihatan seperti tombol edit kartu, padahal
// hasilnya lompat ke modal Edit Transaksi) — diperjelas jadi "Edit Pembayaran Bulan Ini" tanpa
// mengubah routing/logic apa pun (aman, 0 risiko regresi ke openBillModal/editTx).
`<button class="tx-del u-cacc3" data-stop="1" data-action="openBillHistory" data-args="${escapeHtml(JSON.stringify([b.id]))}" title="Riwayat Pembayaran" aria-label="Riwayat Pembayaran">📋</button>
       <button class="tx-del u-bgaccsoft u-cacc" data-stop="1" data-action="openBillModal" data-args="${escapeHtml(JSON.stringify([b.id]))}" title="Edit Pembayaran Bulan Ini" aria-label="Edit Pembayaran Bulan Ini">✏️</button>
       <button class="tx-del" data-stop="1" data-action="openBillActionsMenu" data-args="${escapeHtml(JSON.stringify([b.id,false]))}" title="Aksi lainnya" aria-label="Aksi lainnya">⋮</button>`:
`<button class="tx-del bill-pay-btn" data-stop="1" data-action="markBillPaid" data-args="${escapeHtml(JSON.stringify([b.id]))}" title="Bayar sekarang" aria-label="Bayar sekarang">✅ Bayar</button>
       <button class="tx-del u-bgaccsoft u-cacc" data-stop="1" data-action="openBillModal" data-args="${escapeHtml(JSON.stringify([b.id]))}" title="Edit" aria-label="Edit">✏️</button>
       <button class="tx-del" data-stop="1" data-action="openBillActionsMenu" data-args="${escapeHtml(JSON.stringify([b.id,false]))}" title="Aksi lainnya" aria-label="Aksi lainnya">⋮</button>`);
return`<div class="bill-item u-pointer" data-action="openBillModal" data-args="${escapeHtml(JSON.stringify([b.id]))}" style="flex-direction:column;align-items:stretch;gap:8px;${isArchived?'opacity:0.75':''}">
      <div class="u-flex u-aic u-gap10">
        <div class="tx-icon u-bgaccsoft">${icons[b.kind]||'🔔'}</div>
        <div class="tx-info">
          <div class="tx-name bill-name">${escapeHtml(b.name)}</div>
          ${chipsVisible?`<div class="bill-chips">${chipsVisible}</div>`:''}
          <div class="tx-meta">${b._paidPeriodOnly?'Sudah dibayar':(b._lunas?'Lunas':'Jatuh tempo')} ${due.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'})} · ${b.freq}</div>
        </div>
        <div class="u-flex u-fdcol u-gap4" style="align-items:flex-end">
          <div class="tx-amount red">${fmt(b.amount)}</div>
          ${statusBadge}
        </div>
        ${chevron}
      </div>
      ${hasDetail?`<div class="bill-card-detail">${extraChipsHtml}${cicilanBar}${anomalyNote}</div>`:''}
      <div class="u-flex u-gap6 u-fwrap" style="justify-content:flex-end">
        ${actionBtns}
      </div>
    </div>`;
}

function renderBillCalendar(){
const labelEl=document.getElementById('billCalLabel');
const gridEl=document.getElementById('billCalGrid');
const totalEl=document.getElementById('billCalTotal');
const dayListEl=document.getElementById('billCalDayList');
if(!gridEl)return;
labelEl.textContent=MONTHS_FULL[billCalMonth]+' '+billCalYear;
const byDate={};
D.bills.forEach(b=>{
getBillOccurrencesInMonth(b,billCalYear,billCalMonth).forEach(d=>{
const key=(typeof localISO==='function'?localISO(d):(d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')));
if(!byDate[key])byDate[key]=[];
byDate[key].push(b);
});
});
const monthTotal=Object.values(byDate).flat().reduce((s,b)=>s+(b.amount||0),0);
const totalCount=Object.values(byDate).flat().length;
totalEl.textContent=totalCount?`${totalCount} jatuh tempo bulan ini · Total ${fmt(monthTotal)}`:'Tidak ada tagihan jatuh tempo bulan ini';
const firstDow=new Date(billCalYear,billCalMonth,1).getDay();
const daysInMonth=new Date(billCalYear,billCalMonth+1,0).getDate();
const todayStrLocal=typeof todayStr==='function'?todayStr():(()=>{const n=new Date();return n.getFullYear()+'-'+String(n.getMonth()+1).padStart(2,'0')+'-'+String(n.getDate()).padStart(2,'0');})();
let html='';
for(let i=0;i<firstDow;i++)html+='<div class="billcal-day empty"></div>';
for(let day=1;day<=daysInMonth;day++){
const dateStr=`${billCalYear}-${String(billCalMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}`;
const hasBill=!!byDate[dateStr];
const cls=['billcal-day'];
if(dateStr===todayStrLocal)cls.push('today');
if(hasBill)cls.push('has-bill');
if(dateStr===billCalSelectedDate)cls.push('selected');
const ariaLbl=`Tanggal ${day}${hasBill?', ada tagihan jatuh tempo':''}`;
html+=`<div class="${cls.join(' ')}" data-action="selectBillCalDay" data-args="${escapeHtml(JSON.stringify([dateStr]))}" aria-label="${escapeHtml(ariaLbl)}">${day}${hasBill?'<div class="billcal-dot"></div>':''}</div>`;
}
gridEl.innerHTML=html;
const selList=billCalSelectedDate?(byDate[billCalSelectedDate]||[]):[];
if(!billCalSelectedDate){
dayListEl.innerHTML='';
} else if(!selList.length){
const dLabel=new Date(billCalSelectedDate).toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'});
dayListEl.innerHTML=`<div class="u-fs12 u-t2 u-mb8">${dLabel}</div><div class="empty" style="padding:16px 0"><div class="empty-icon"></div><div class="empty-text">Tidak ada tagihan jatuh tempo</div></div>`;
} else {
const icons={tagihan:'🧾',cicilan:'💳',langganan:'🔁'};
const dLabel=new Date(billCalSelectedDate).toLocaleDateString('id-ID',{weekday:'long',day:'numeric',month:'long'});
dayListEl.innerHTML=`<div class="u-fs12 u-t2 u-mb8">${dLabel} · ${selList.length} tagihan</div>`
+selList.map(b=>`<div class="bill-item">
        <div class="tx-icon u-bgaccsoft">${icons[b.kind]||'🔔'}</div>
        <div class="tx-info">
          <div class="tx-name">${escapeHtml(b.name)} ${b.category?`<span class="acc-chip">${escapeHtml(b.category)}</span>`:''}</div>
          <div class="tx-meta">${b.freq}${b.sisaTenor!=null?` · sisa ${b.sisaTenor}x`:''}</div>
        </div>
        <div class="tx-amount red">${fmt(b.amount)}</div>
      </div>`).join('');
}
}



function renderLDR(){
{const _np=document.getElementById('nextPulang');if(D.nextPulang&&_np)_np.value=D.nextPulang;} // S2288-d B4: elemen #nextPulang tidak ada di HTML manapun -> sebelumnya TypeError bila D.nextPulang terisi
const now=new Date(),m=now.getMonth(),y=now.getFullYear();
const whThisMonth=D.workDays.filter(w=>{const d=new Date(w.date);return d.getMonth()===m&&d.getFullYear()===y;});
const cycleEl=document.getElementById('ldrCycle');
if(cycleEl) cycleEl.textContent=`📋 ${whThisMonth.length} hari kerja tercatat bulan ini`;
if(!D.nextPulang){const num=document.getElementById('ldrNum');const sub=document.getElementById('ldrSub');if(num)num.textContent='?';if(sub)sub.textContent='Atur tanggal pulang berikutnya';return;}
const today=new Date();today.setHours(0,0,0,0);
const pulang=new Date(D.nextPulang);
const diff=Math.ceil((pulang-today)/(1000*60*60*24));
if(diff<=0){const num=document.getElementById('ldrNum');const unit=document.getElementById('ldrUnit');const sub=document.getElementById('ldrSub');const fill=document.getElementById('ldrFill');if(num)num.textContent='🏠';if(unit)unit.textContent='';if(sub)sub.textContent='Sudah pulang ke Pekalongan!';if(fill)fill.style.width='100%';return;}
const num=document.getElementById('ldrNum');const unit=document.getElementById('ldrUnit');const sub=document.getElementById('ldrSub');if(num)num.textContent=diff;if(unit)unit.textContent='hari';if(sub)sub.textContent='lagi pulang ke Pekalongan 💙';
const cycleStart=D.ldrCycleStart?new Date(D.ldrCycleStart):null;
let pct=0;
if(cycleStart && pulang>cycleStart){
const totalCycle=(pulang-cycleStart)/(1000*60*60*24);
const elapsed=(today-cycleStart)/(1000*60*60*24);
pct=(elapsed/totalCycle)*100;
} else {
pct=100-(diff/14)*100;
}
const fill=document.getElementById('ldrFill');const dateEl=document.getElementById('ldrDate');if(fill)fill.style.width=Math.max(0,Math.min(100,pct))+'%';
if(dateEl)dateEl.textContent=pulang.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
}

// Sesi 197 (Ownership Sync — Dashboard): TAMBAH 1 filter
// isVehicleOwnershipSelf(v.id) di atas D.vehicles (0 logic lama diubah) —
// kendaraan ber-ownership INVESTOR/CUSTOMER/THIRD_PARTY/FAMILY dikecualikan
// dari widget Beranda "Reminder Servis" (chip filter & daftar reminder),
// pola sama persis isVehicleOwnershipSelf() di vehicle-core.js (Sesi 196).
// Guard typeof: kalau helper belum dimuat, anggap semua SELF.
function _dashServisSelfVehicles(){
return D.vehicles.filter(v=>typeof isVehicleOwnershipSelf!=='function'||isVehicleOwnershipSelf(v.id));
}
function renderDashServisVehChips(){
const selfVehicles=_dashServisSelfVehicles();
if(dashServisVehFilter!=='semua'&&!selfVehicles.find(v=>v.id===dashServisVehFilter)){
dashServisVehFilter='semua';
safeSetItem('kw_dashServisVehFilter','semua');
}
if(selfVehicles.length<2)return'';
const chips=[{id:'semua',label:'Semua'},...selfVehicles.map(v=>({id:v.id,label:`${escapeHtml(v.emoji||'🏍️')} ${escapeHtml(v.name)}`}))];
return `<div class="u-flex u-gap6 u-mb10" style="overflow-x:auto;padding-bottom:2px">`
+chips.map(c=>`<button class="chip-btn${dashServisVehFilter===c.id?' active':''}" data-action="setDashServisVehFilter" data-args="${escapeHtml(JSON.stringify([c.id]))}">${escapeHtml(c.label)}</button>`).join('')
+`</div>`;
}

// B13: renderDashboardServisReminder() DIHAPUS (kode mati: #dashServisReminderCard tidak ada di HTML; Beranda memakai VehicleReminder.summary()).
function renderDashboardSewaKiosReminder(){
const card=document.getElementById('dashSewaKiosReminderCard');
if(!card)return;
const units=(D.sewaKios&&D.sewaKios.units)||[];
const rows=units.map(u=>({u,nt:SewaKios.nextTagih(u)})).filter(r=>r.nt&&r.nt.diffDays<=5);
if(!rows.length){card.style.display='none';return;}
rows.sort((a,b)=>a.nt.diffDays-b.nt.diffDays);
const top=rows.slice(0,3);
card.classList.remove('u-dnone');card.style.display='block';
card.innerHTML=`<div class="card-title"><svg class="ico" aria-hidden="true"><use href="#i-home"/></svg> Pengingat Tagih Sewa <span class="acc-chip u-cacc2" style="border-color:var(--accent2)">${rows.length}</span> <span class="card-collapse-toggle" id="dashSewaKiosReminderCard-chev" data-action="toggleCardCollapse" data-args='["dashSewaKiosReminderCard","$event"]' aria-label="Buka/tutup bagian">▾</span></div><div class="card-collapse-body" id="dashSewaKiosReminderCard-cbody">`
+top.map(r=>{
const col=r.nt.diffDays<0?'red':'orange';
const dueLabel=r.nt.due.toLocaleDateString('id-ID',{day:'numeric',month:'short'});
const msg=r.nt.diffDays<0?`⚠️ Telat ${Math.abs(r.nt.diffDays)} hari`:(r.nt.diffDays===0?'🔔 Jatuh tempo hari ini':`🔔 ${r.nt.diffDays} hari lagi (${dueLabel})`);
return `<div class="u-flex u-jcb u-aic u-mb8 u-pointer" data-action="SewaKios.catatSewa" data-args="${escapeHtml(JSON.stringify([r.u.id]))}">
        <span class="u-fs12 u-fw700">${escapeHtml(r.u.name)}${r.u.penyewa?' — '+escapeHtml(r.u.penyewa):''}</span>
        <span class="${col} u-fs12 u-fw700">${msg}</span>
      </div>`;
}).join('')
+(rows.length>top.length?`<div class="u-fs12 u-cacc u-tar u-pointer" data-action="showPage" data-args='["keuangan", "$nav:1"]'>Lihat semua (${rows.length}) →</div>`:'')
+`</div>`;
applyOneCardCollapsePref('dashSewaKiosReminderCard');
}

// Nudge sekali (bisa di-dismiss permanen) kalau user BELUM PERNAH sync ke Google Drive/Sheets
// sama sekali TAPI datanya sudah cukup banyak -- soalnya semua data cuma tersimpan lokal di HP
// (localStorage + IndexedDB mirror), kalau HP hilang/rusak/di-uninstall tanpa backup, data hilang
// total. Bukan wajib/blocking, cuma pengingat.
const BACKUP_REMINDER_DISMISS_KEY='kw_backup_reminder_dismissed';
const BACKUP_REMINDER_DATA_THRESHOLD=30; // total catatan (transaksi+bbm+servis+shop) sebelum dianggap "udah lumayan banyak"
// Daftar card Dashboard yang BOLEH disembunyikan user lewat Pengaturan → Tampilan → Kartu di
// Beranda. Ini satu-satunya sumber data buat checklist di Pengaturan (renderDashCardPrefsUI) DAN
// buat renderDashboard() memutuskan mana yang di-skip. Card "inti" (Penasihat, Skor Hidup
// Seimbang, saldo bulan ini, Saldo Akun, Transaksi Terakhir) sengaja TIDAK dimasukkan sini —
// selalu tampil karena jadi acuan utama tiap buka Beranda.
// Field `render(ctx)`: dipanggil renderDashboard() kalau card ini aktif (isDashCardOn). `ctx`
// berisi konteks bulan-berjalan yang sudah dihitung sekali di renderDashboard() (now/m/y/txM/
// inc/exp/billStats) — dipakai kalau card butuh (mis. laporanMini, zakatMini, bill), diabaikan
// kalau tidak. Urutan render sesungguhnya (beda dari urutan checklist Pengaturan di bawah, yang
// sengaja dikelompokkan per tema) diatur lewat DASH_RENDER_ORDER, bukan urutan array ini.
// S138 (breadcrumb-navigasi-3lapis, cleanup #page-dashboard lama): 13 entry lama
// (bill/servisReminder/sewaKiosReminder/backupReminder/danaDarurat/cashflowForecast/
// timeline/budgetMini/eduFund/zakatMini/laporanMini/siapPulang/ldr) DIHAPUS dari sini —
// elemen target masing2 (dashBillCard/dashServisReminderCard/dst) HANYA ada di dalam
// blok HTML #page-dashboard lama (app_production.html/index.html baris 202-325 sebelum
// dihapus sesi ini), BUKAN di #page-dashboard-hub. 4 entry sisanya (fi/pensiun/absensi/
// refleksi) TETAP karena elemennya (dashFiCard/dashPensiunCard/dashAbsensiCard/
// refleksiCard) sudah pindah ke #page-dashboard-hub sejak migrasi Tahap 3a.
// _renderCashProjectionCard(ctx) — Sesi P2 (RENCANA-KERJA-toggle-hitungkas-dan-proyeksi-kas.md
// Track 2, lanjutan Sesi P1 modules/finance/cash-projection.js). Card baru "💰 Proyeksi Kas
// Bulan Ini" -- 100% REUSE getMonthlyCashProjection() (0 rumus baru di sini, murni presenter).
// Kriteria #5 (acceptance criteria P1-P2): SELALU render 3 angka terpisah (Proyeksi Gaji /
// Sisa Kewajiban / Proyeksi Kas) -- TIDAK ADA mode 1-angka gabungan.
// ctx (dari renderDashboard()) dipakai kalau ada (ctx.m/ctx.y = bulan berjalan yang sudah
// dihitung sekali di atas), tapi function ini juga aman dipanggil tanpa ctx (fallback ke
// bulan/tahun berjalan lewat getMonthlyCashProjection(undefined,undefined) sendiri).
// Sesi Q1 (AUDIT-RENCANA-proyeksi-arus-kas-lengkap.md, Keputusan #1): tambah 2 angka
// "Pemasukan Bulan Ini"/"Pengeluaran Bulan Ini" -- REUSE ctx.inc/ctx.exp (kas riil, semua
// tipe transaksi, sudah dihitung 1x di renderDashboard() lewat _dashMonthlyIncExp() & sudah
// dioper ke sini sejak awal, cuma sebelum sesi ini tidak pernah dipakai). Kalau dipanggil
// tanpa ctx (mis. dari test lama/pemanggilan berdiri sendiri), fallback hitung sendiri dari
// D.transactions bulan target (m/y yang sama dipakai getMonthlyCashProjection() di atas),
// tetap ter-guard hitungKas!==false -- pola sama persis FinCoach.compute() (modules-calc.js).
// 0 perubahan ke getMonthlyCashProjection() sendiri (acceptance criteria #4) -- murni consumer.
// Sesi Q2 (AUDIT-RENCANA-proyeksi-arus-kas-lengkap.md, Keputusan #3): breakdown gaji tercatat
// vs pending & kewajiban total vs sudah dibayar -- field SUDAH ADA di getMonthlyCashProjection()
// (recordedGaji/pendingGajiEstimate/billMonthTotal/billPaidThisPeriod), 0 hitungan baru, murni
// ditampilkan di balik toggle "Detail" (class u-dnone, pola sama hideDashCardEl() di atas) supaya
// kartu tidak makin padat by default (kartu sudah 5 angka utama sejak Sesi Q1).
// Sesi Q3 (Keputusan #2): tambah "Rata-rata Surplus Bulanan" (REUSE fiMonthlySurplus(), 0 rumus
// baru) sbg metrik ke-4 SELALU tampil (bukan di balik toggle -- beda dari breakdown Q2 yang murni
// info tambahan, metrik ini beda SEMANTIK dari Proyeksi Kas jadi wajib kelihatan supaya user tidak
// menyangka 2 angka itu sama). WAJIB disertai 1-2 baris penjelasan (window rata-rata multi-bulan
// vs bulan kalender berjalan) persis sesuai catatan risiko "SEDANG" di dokumen audit -- tanpa
// penjelasan ini user bisa salah paham dikira Proyeksi Kas dihitung ulang/beda karena bug.
// Guard typeof FI/fiMonthlySurplus -- aman kalau modules-calc.js belum dimuat bareng.
// _dashCashProjSettingsToggle(el)/_dashCashProjApplySettings()/dst (S667B) — panel inline
// "⚙️ Atur" (siklus tagihan), REUSE PERSIS CashflowProjSettings (cashflow-projection-
// settings.js, Sesi 95/S667 — SAMA D.profile.cashflowProjSettings, jadi 1 setting dipakai
// kedua kartu "Proyeksi Kas Bulan Ini" & "Proyeksi Pemasukan/Pengeluaran/Saldo Kas" --
// TIDAK ada struktur data baru). Cuma expose billWindowMode('kalender'/'siklus')+
// cycleStartDay -- field months/accountId TIDAK relevan di kartu ini (proyeksiGaji selalu
// bulan kalender, bukan rata-rata N-bulan), jadi sengaja tidak ditampilkan di sini walau
// field-nya tetap ada di objek settings yang sama (dipakai kartu satunya). Ditaruh sbg
// sibling #dashCashProjBody (bukan di-replace innerHTML-nya tiap render, pola sama persis
// _renderSettingsToggle() di cashflow-projection-presenter.js).
function _dashCashProjSettingsToggle(bodyEl){
const wrap=bodyEl.parentElement;
if(!wrap)return;
let toggle=document.getElementById('dashCashProjSettingsToggle');
if(!toggle){
toggle=document.createElement('button');
toggle.id='dashCashProjSettingsToggle';
toggle.type='button';
toggle.className='chip-btn u-mb8';
toggle.setAttribute('data-action','_dashCashProjToggleSettings');
wrap.insertBefore(toggle,bodyEl);
}
const customized=(typeof CashflowProjSettings!=='undefined')&&CashflowProjSettings.isCustomized();
toggle.textContent=customized?'⚙️ Atur (aktif)':'⚙️ Atur';
if(!document.getElementById('dashCashProjSettingsPanel')){
const panel=document.createElement('div');
panel.id='dashCashProjSettingsPanel';
panel.className='u-dnone u-mb10 u-r10';
panel.style.padding='10px';
panel.style.background='var(--surface3)';
wrap.insertBefore(panel,bodyEl);
}
}
function _dashCashProjToggleSettings(){
const panel=document.getElementById('dashCashProjSettingsPanel');
if(!panel)return;
const opening=panel.classList.contains('u-dnone');
if(opening)_dashCashProjFillSettingsPanel(panel);
panel.classList.toggle('u-dnone',!opening);
}
function _dashCashProjFillSettingsPanel(panel){
if(typeof CashflowProjSettings==='undefined'){panel.innerHTML='<div class="empty-text">Pengaturan belum tersedia</div>';return;}
const s=CashflowProjSettings.get();
// Default settings global (CASHFLOW_PROJ_SETTINGS_DEFAULT) = '30hari', dipakai kartu
// Proyeksi Saldo Kas satunya -- kartu INI cuma kenal 'kalender'/'siklus' (lihat komentar
// getMonthlyCashProjection() di cash-projection.js), jadi '30hari'/belum-diset dianggap
// 'kalender' KHUSUS utk tombol aktif di sini (0 perubahan ke value tersimpan).
const effMode=s.billWindowMode==='siklus'?'siklus':'kalender';
const modeBtn=(mode,label)=>`<button type="button" class="chip-btn${effMode===mode?' active':''}" data-action="_dashCashProjSetBillWindowMode" data-args='["${mode}"]'>${label}</button>`;
// Sesi pengaturan-proyeksi-kas-lengkap: kiriman mingguan (nominal) dibaca LANGSUNG dari
// D.profile.kiriman (SATU-SATUNYA sumber, sama persis dipakai InsightTargetMingguan) --
// input di sini nulis ke field itu juga (bukan field baru), jadi tetap konsisten kalau
// diubah dari Pengaturan → Profil.
const kirimanVal=(D.profile&&D.profile.kiriman)||0;
panel.innerHTML=`
<div class="fg u-mb8"><label class="fl">Mode Jendela Kewajiban</label>
<div class="u-flex u-fwrap u-gap6">
${modeBtn('kalender','Kalender Bulan Ini')}
${modeBtn('siklus','Siklus Custom')}
</div>
</div>
<div class="fg u-mb8${s.billWindowMode==='siklus'?'':' u-dnone'}" id="dashCashProjCycleWrap">
<label class="fl">Tanggal Mulai Siklus</label>
<input type="number" class="fi" id="dashCashProjCycleDay" min="1" max="28" value="${s.cycleStartDay}" data-onchange="_dashCashProjSetCycleDay">
</div>
<div class="fg u-mb8">
<label class="fl">Kiriman Mingguan (Rp)</label>
<input type="number" class="fi" id="dashCashProjKirimanVal" min="0" step="1000" value="${kirimanVal}" data-onchange="_dashCashProjSetKirimanVal">
<label class="u-flex u-gap6 u-fs12 u-t2 u-mt6"><input type="checkbox" id="dashCashProjIncludeKiriman"${s.includeKiriman?' checked':''} data-onchange="_dashCashProjSetIncludeKiriman"> Sertakan ke Proyeksi Kas</label>
</div>
<div class="fg u-mb8">
<label class="u-flex u-gap6 u-fs12"><input type="checkbox" id="dashCashProjIncludePending"${s.includePendingGaji?' checked':''} data-onchange="_dashCashProjSetIncludePendingGaji"> Sertakan Gaji Pending (estimasi absensi belum di-reset) ke Proyeksi Gaji</label>
</div>
<div class="fg u-mb8">
<label class="fl">Rentang Rata-rata Surplus Bulanan</label>
<select class="fs" id="dashCashProjSurplusMonths" data-onchange="_dashCashProjSetSurplusMonths">
<option value=""${s.surplusMonths?'':' selected'}>Otomatis (ikut pengaturan Financial Freedom)</option>
${[3,6,12].map(n=>`<option value="${n}"${s.surplusMonths===n?' selected':''}>${n} bulan terakhir</option>`).join('')}
</select>
</div>
<div class="fg u-mb8">
<label class="fl">Basis Pola Absen (Proyeksi Pola Absen)</label>
<select class="fs" id="dashCashProjPolaAbsenWeeks" data-onchange="_dashCashProjSetPolaAbsenWeeks">
<option value=""${s.polaAbsenWeeks?'':' selected'}>Default (10 minggu terakhir)</option>
${[5,10,15,20,26].map(n=>`<option value="${n}"${s.polaAbsenWeeks===n?' selected':''}>${n} minggu terakhir</option>`).join('')}
</select>
<div class="u-fs10 u-t2 u-mt4">Jumlah minggu absen TERCATAT terakhir (bukan minggu kalender) yang dipakai hitung rata-rata hari kerja/minggu & gaji/hari.</div>
</div>
<div class="u-flex u-gap8">
<button type="button" class="btn btn-primary" data-action="_dashCashProjResetSettings">↺ Reset ke Default</button>
</div>
`;
}
function _dashCashProjSetKirimanVal(){
const el=document.getElementById('dashCashProjKirimanVal');
const v=el?parseInt(el.value,10):0;
if(D.profile)D.profile.kiriman=(Number.isFinite(v)&&v>=0)?v:0;
if(typeof save==='function')save();
_dashCashProjRefreshAll();
}
function _dashCashProjSetIncludeKiriman(){
const el=document.getElementById('dashCashProjIncludeKiriman');
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.set({includeKiriman:!!(el&&el.checked)});
_dashCashProjRefreshAll();
}
function _dashCashProjSetIncludePendingGaji(){
const el=document.getElementById('dashCashProjIncludePending');
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.set({includePendingGaji:!!(el&&el.checked)});
_dashCashProjRefreshAll();
}
function _dashCashProjSetSurplusMonths(){
const el=document.getElementById('dashCashProjSurplusMonths');
const v=el?parseInt(el.value,10):NaN;
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.set({surplusMonths:(Number.isFinite(v)&&v>=1)?v:null});
_dashCashProjRefreshAll();
}
// _dashCashProjSetPolaAbsenWeeks() — follow-up "UI pengaturan limit minggu" (sesi lanjutan
// fitur Proyeksi Pola Absen). Pola sama persis _dashCashProjSetSurplusMonths() di atas:
// value kosong -> null (fallback default 10 dari getAttendancePatternStats() sendiri).
function _dashCashProjSetPolaAbsenWeeks(){
const el=document.getElementById('dashCashProjPolaAbsenWeeks');
const v=el?parseInt(el.value,10):NaN;
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.set({polaAbsenWeeks:(Number.isFinite(v)&&v>=1)?v:null});
_dashCashProjRefreshAll();
}
function _dashCashProjSetBillWindowMode(mode){
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.set({billWindowMode:mode});
_dashCashProjRefreshAll();
}
function _dashCashProjSetCycleDay(){
const el=document.getElementById('dashCashProjCycleDay');
const v=el?parseInt(el.value,10):16;
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.set({cycleStartDay:(Number.isFinite(v)&&v>=1&&v<=28)?v:16});
_dashCashProjRefreshAll();
}
function _dashCashProjResetSettings(){
if(typeof CashflowProjSettings!=='undefined')CashflowProjSettings.reset();
_dashCashProjRefreshAll();
if(typeof toast==='function')toast('↺ Pengaturan proyeksi kas direset');
}
// _dashCashProjRefreshAll() — re-render kartu ini + isi ulang panel kalau lg kebuka, LALU
// (S667B) ikut refresh kartu "Proyeksi Pemasukan/Pengeluaran/Saldo Kas" satunya juga kalau
// ada di halaman -- 1 setting dipakai 2 kartu, jadi harus sinkron 2 arah (lihat juga
// perubahan simetris di CashFlowProjectionPresenter._applySettings/resetSettings,
// cashflow-projection-presenter.js).
function _dashCashProjRefreshAll(){
_renderCashProjectionCard();
const panel=document.getElementById('dashCashProjSettingsPanel');
if(panel&&!panel.classList.contains('u-dnone'))_dashCashProjFillSettingsPanel(panel);
if(typeof CashFlowProjectionPresenter!=='undefined')CashFlowProjectionPresenter.render();
}
// _renderPolaAbsenBlock(ctx,cfg) — Sesi "Proyeksi Pola Absen" (Keputusan #2 W: muncul di
// kartu Proyeksi Kas Bulan Ini di Beranda). 100% REUSE getPolaAbsenProjection() (cash-
// projection.js) — 0 rumus baru di sini, murni presenter. Guard typeof (aman kalau
// cash-projection.js belum dimuat bareng, pola sama getMonthlyCashProjection() di atas).
// hasEnoughData:false (riwayat D.gajiMingguanHistory kosong / 0 hari kerja tercatat) ->
// tampilkan pesan "belum cukup data" alih-alih angka proyeksi yang tidak berdasar.
function _renderPolaAbsenBlock(ctx,cfg){
if(typeof getPolaAbsenProjection!=='function')return'';
let p;
try{p=getPolaAbsenProjection(ctx&&ctx.m,ctx&&ctx.y,{billWindowMode:cfg.billWindowMode,cycleStartDay:cfg.cycleStartDay,includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji,polaAbsenWeeks:cfg.polaAbsenWeeks});}
catch(e){console.warn('_renderPolaAbsenBlock: gagal hitung proyeksi pola absen',e);return'';}
if(!p||!p.hasEnoughData){
return`
<div class="u-tac u-mt10 divider-top">
<div class="u-fs11 u-t2">📊 Proyeksi Pola Absen</div>
<div class="u-fs11 u-t2 u-mt4">Belum cukup riwayat absen mingguan (butuh minimal 1 minggu yang sudah di-reset) utk memproyeksikan pola.</div>
</div>`;
}
const weeklyCls=p.weeklyVerdict==='tercapai'?'green':'red';
const weeklyLabel=p.weeklyVerdict==='tercapai'?'Tercapai':'Kurang';
const monthlyCls=p.monthlyVerdict==='plus'?'green':'red';
// Badge "data masih sedikit" (quick win #6, audit-kartu-proyeksi-kas-insight) --
// hasEnoughData cuma cek weeksUsed>0, jadi pola dari 1-2 minggu riwayat TETAP
// tampil sbg angka pasti walau kurang bisa dipercaya. 0 rumus baru, cuma badge
// visual kalau weeksUsed<4 (ambang sederhana, bukan statistik formal -- tujuannya
// sekadar sinyal "hati-hati", bukan penolakan tampil).
const sedikitDataBadge=p.pattern.weeksUsed<4?` <span class="u-fs9 u-t2" style="border:1px solid var(--border);border-radius:6px;padding:1px 5px;">data masih sedikit (${p.pattern.weeksUsed} minggu)</span>`:'';
return`
<div class="u-mt10 divider-top">
<div class="u-fs11 u-t2 u-tac u-mt6">📊 Proyeksi Pola Absen${p.isCurrentMonth?'':' (bulan bukan berjalan — bagian bulan tidak diproyeksikan)'}${sedikitDataBadge}</div>
<div class="u-fs10 u-t2 u-tac u-mt4">Basis: rata-rata ${p.pattern.avgHariKerjaPerMinggu.toFixed(1)} hari kerja/minggu & ${fmtFull(p.pattern.avgGajiPerHari)}/hari, dari ${p.pattern.weeksUsed} minggu absen terakhir yang tercatat.</div>
<div class="grid2 u-mt8">
<div class="stat-box"><div class="stat-label">Target Kiriman Mingguan</div><div class="stat-val u-fs13 ${weeklyCls}">${weeklyLabel}</div><div class="u-fs10 u-t2 u-mt2">Proyeksi ${fmtFull(p.projectedGajiMingguIni)} vs target ${fmtFull(p.kirimanTarget)}</div></div>
<div class="stat-box"><div class="stat-label">Proyeksi Kas Akhir Bulan</div><div class="stat-val u-fs13 ${monthlyCls}">${fmtFullSigned(p.proyeksiKasPolaAbsen)}</div><div class="u-fs10 u-t2 u-mt2">Kalau pola absen berlanjut ${p.remainingDaysInMonth} hari sisa bulan ini</div></div>
</div>
</div>`;
}
// _dashCashProjMoMHtml(r,ctx,cfg) — quick win #3 (audit-kartu-proyeksi-kas-insight):
// perbandingan bulan lalu (MoM). 100% REUSE getMonthlyCashProjection() dipanggil SEKALI
// lagi utk bulan m-1 (0 rumus baru, cuma 1 panggilan tambahan pola sama persis "Rata-rata
// Surplus Bulanan" di atas -- consumer, bukan formula). Guard try/catch (aman kalau bulan
// lalu data D.bills/D.transactions kosong/aneh, tidak boleh bikin seluruh kartu gagal render).
function _dashCashProjMoMHtml(r,ctx,cfg){
if(typeof getMonthlyCashProjection!=='function')return'';
try{
const now=new Date();
const y=(ctx&&ctx.y!=null)?ctx.y:now.getFullYear();
const m=(ctx&&ctx.m!=null)?ctx.m:now.getMonth();
const prevM=m===0?11:m-1;
const prevY=m===0?y-1:y;
const prev=getMonthlyCashProjection(prevM,prevY,{billWindowMode:cfg.billWindowMode,cycleStartDay:cfg.cycleStartDay,includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji});
const delta=r.proyeksiKas-prev.proyeksiKas;
const arrow=delta>0?'▲':(delta<0?'▼':'▬');
const cls=delta>0?'green':(delta<0?'red':'u-t2');
return`<div class="u-fs10 u-t2 u-tac u-mt4">vs bulan lalu (${fmtFullSigned(prev.proyeksiKas)}): <span class="${cls}">${arrow} ${fmtFull(Math.abs(delta))}</span></div>`;
}catch(e){console.warn('_dashCashProjMoMHtml: gagal hitung MoM',e);return'';}
}
// _dashCashProjInsightHtml(r) — quick win #4 (audit-kartu-proyeksi-kas-insight): 1 baris
// insight RULE-BASED (bukan AI, murni if/else atas angka yang SUDAH dihitung
// getMonthlyCashProjection() -- 0 rumus baru) supaya user tidak harus menyimpulkan sendiri
// dari 8+ angka di kartu. topKewajiban (sudah diurutkan desc dari fungsi itu) dipakai kalau
// ada, utk sebut kontributor terbesar pas defisit.
function _dashCashProjInsightHtml(r){
let text;
if(r.proyeksiKas>=0){
text=r.topKewajiban&&r.topKewajiban.length
?`Proyeksi kas surplus ${fmtFull(r.proyeksiKas)} bulan ini, meski ada kewajiban ${fmtFull(r.topKewajiban[0].amount)} dari "${r.topKewajiban[0].name}".`
:`Proyeksi kas surplus ${fmtFull(r.proyeksiKas)} bulan ini.`;
}else if(r.topKewajiban&&r.topKewajiban.length){
text=`Defisit ${fmtFull(Math.abs(r.proyeksiKas))} bulan ini, kontributor terbesar: "${r.topKewajiban[0].name}" (${fmtFull(r.topKewajiban[0].amount)}).`;
}else{
text=`Defisit ${fmtFull(Math.abs(r.proyeksiKas))} bulan ini — proyeksi gaji lebih kecil dari kiriman mingguan terjadwal.`;
}
return`<div class="u-fs11 u-tac u-mt8" style="background:var(--surface3);border-radius:8px;padding:6px 8px;">💡 ${text}</div>`;
}
// _dashCashProjSparklineHtml(ctx,cfg) — sparkline tren beberapa bulan (audit-kartu-
// proyeksi-kas-insight, item besar-effort #9). 100% REUSE getCashProjectionTrend()
// (cash-projection.js, murni panggil getMonthlyCashProjection() berulang, 0 rumus
// baru) -- dirender sbg inline SVG polyline sederhana (0 dependency chart library
// baru, sama filosofi "presenter murni" file ini). Guard typeof + try/catch (aman
// kalau cash-projection.js belum dimuat / trend<2 titik, tidak boleh bikin seluruh
// kartu gagal render).
function _dashCashProjSparklineHtml(ctx,cfg){
if(typeof getCashProjectionTrend!=='function')return'';
try{
const now=new Date();
const y=(ctx&&ctx.y!=null)?ctx.y:now.getFullYear();
const m=(ctx&&ctx.m!=null)?ctx.m:now.getMonth();
const opts={billWindowMode:cfg.billWindowMode,cycleStartDay:cfg.cycleStartDay,includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji};
const trend=getCashProjectionTrend(m,y,opts,6);
if(!trend||trend.length<2)return'';
const vals=trend.map(t=>t.proyeksiKas);
const min=Math.min.apply(null,vals.concat([0]));
const max=Math.max.apply(null,vals.concat([0]));
const range=(max-min)||1;
const w=240,h=40,pad=4;
const stepX=(vals.length>1)?(w-pad*2)/(vals.length-1):0;
const pts=vals.map((v,i)=>{
const x=pad+i*stepX;
const py=h-pad-((v-min)/range)*(h-pad*2);
return x.toFixed(1)+','+py.toFixed(1);
}).join(' ');
const zeroY=h-pad-((0-min)/range)*(h-pad*2);
const lastCls=vals[vals.length-1]<0?'var(--red,#e5484d)':'var(--green,#30a46c)';
const monthNames=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const labelFirst=monthNames[trend[0].month]||'';
const labelLast=monthNames[trend[trend.length-1].month]||'';
return`
<div class="u-tac u-mt10 divider-top">
<div class="u-fs11 u-t2">Tren Proyeksi Kas (${trend.length} bln terakhir)</div>
<svg viewBox="0 0 ${w} ${h}" width="100%" height="${h}" style="max-width:280px;margin-top:4px;" preserveAspectRatio="none">
<line x1="${pad}" y1="${zeroY.toFixed(1)}" x2="${w-pad}" y2="${zeroY.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="2,2"/>
<polyline points="${pts}" fill="none" stroke="${lastCls}" stroke-width="2"/>
</svg>
<div class="u-fs9 u-t2 u-mt2">${labelFirst} → ${labelLast}</div>
</div>`;
}catch(e){console.warn('_dashCashProjSparklineHtml: gagal render sparkline tren',e);return'';}
}
// _dashCashProjCalibrationHtml() — kalibrasi proyeksi vs realisasi (item besar-effort
// #10, carry-forward S721). 100% REUSE getCashProjectionCalibrationSummary() (cash-
// projection.js) -- 0 rumus baru di sini, murni presenter. available:false (belum ada
// snapshot bulan lampau tersimpan -- fitur baru mulai sesi ini, wajar kosong di awal)
// -> return string kosong (BUKAN pesan "belum ada data" yang mengesankan bug, cukup
// tidak tampil dulu sampai ada minimal 1 bulan lampau dgn snapshot).
function _dashCashProjCalibrationHtml(){
if(typeof getCashProjectionCalibrationSummary!=='function')return'';
try{
const s=getCashProjectionCalibrationSummary(6);
if(!s||!s.available||s.avgPctError==null)return'';
const pct=Math.round(Math.abs(s.avgPctError)*100);
const biasText=s.biasVerdict==='optimis'
?`proyeksi cenderung TERLALU OPTIMIS -- realisasi rata-rata ${pct}% lebih rendah dari proyeksi`
:(s.biasVerdict==='pesimis'
?`proyeksi cenderung TERLALU PESIMIS -- realisasi rata-rata ${pct}% lebih tinggi dari proyeksi`
:`proyeksi cukup akurat -- rata-rata meleset ${pct}%`);
return`
<div class="u-fs11 u-t2 u-tac u-mt8">📏 Kalibrasi (${s.history.length} bln lampau): ${biasText}.</div>`;
}catch(e){console.warn('_dashCashProjCalibrationHtml: gagal hitung kalibrasi',e);return'';}
}
// _dashCashProjForecastHtml(ctx,cfg) — proyeksi multi-bulan ke depan (carry-forward
// S723). 100% REUSE getCashProjectionForecast() (cash-projection.js) -- 0 rumus baru
// di sini, murni presenter (daftar N bulan + label sumber gaji aktual/pola). Ditaruh
// di dalam blok Detail (info sekunder, sama posisi dgn kalibrasi/topKewajiban) --
// beda dari sparkline tren (yg SELALU tampil di luar Detail) krn forecast ini angka
// PROYEKSI (bukan histori), lebih berisiko disalahartikan sbg kepastian kalau
// ditaruh menonjol tanpa penjelasan "gajiSource" per baris.
// hasEnoughData:false (dari pattern absen) -> tetap ditampilkan (SESUAI filosofi
// under-estimate-lebih-aman di cash-projection.js: 0/defisit besar yg tampak SENGAJA
// tidak disembunyikan), TAPI diberi 1 baris peringatan eksplisit di atas daftar biar
// user tau kenapa bulan ke-2 dst kelihatan pesimis banget kalau riwayat kerja masih
// sedikit.
//
// ==== Sesi S725 (carry-forward S724, 3 dari 6 saran "proyeksi lebih informatif") ====
// 3 tambahan per baris, SEMUA 100% REUSE field yang sudah dihitung
// getCashProjectionForecast() (0 rumus baru di presenter ini):
// 1) confidence -- badge titik (●/◐/○ utk tinggi/sedang/rendah) di depan tiap baris.
// 2) breakdown komponen -- HANYA muncul kalau proyeksiKas<0 (bulan aman tidak perlu
//    penjelasan penyebab), pecah gaji/kewajiban/kiriman biar kelihatan penyebab
//    dominan defisit, bukan cuma angka net.
// 3) additionalWorkDaysNeeded -- HANYA muncul kalau ada nilainya (bulan defisit +
//    pattern.avgGajiPerHari>0, lihat guard di cash-projection.js), 1 baris kecil
//    "≈N hari kerja tambahan" di bawah breakdown.
//
// ==== Sesi S726 (carry-forward S725, item "rentang optimis/pesimis") ====
// rangeHtml -- muncul di SEMUA bulan (bukan cuma yg defisit, beda dari breakdown/
// hari-kerja) kalau rangeLow/rangeHigh tersedia (kalibrasi cukup riwayat) -- rentang
// relevan buat baca ketidakpastian titik tengah proyeksiKas terlepas dari
// surplus/defisit. 100% REUSE rangeLow/rangeHigh dari getCashProjectionForecast(),
// 0 rumus baru di presenter ini.
function _dashCashProjForecastHtml(ctx,cfg){
if(typeof getCashProjectionForecast!=='function')return'';
try{
const monthNames=['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
const f=getCashProjectionForecast(3,cfg);
if(!f||!f.available||!f.months||f.months.length<2)return'';
const warnHtml=f.hasEnoughData?'':`
<div class="u-fs10 u-t2 u-mt2">⚠️ Riwayat absensi belum cukup -- estimasi gaji bulan ke-2 dst di bawah dianggap 0 (bukan proyeksi sungguhan, lihat "pola") sampai riwayat cukup.</div>`;
const confidenceIcon={tinggi:'●',sedang:'◐',rendah:'○'};
const rows=f.months.slice(1).map(o=>{
const cls=(typeof moneyTone==='function'?moneyTone(o.proyeksiKas):(o.proyeksiKas<0?'red':(o.proyeksiKas>0?'green':'')));
const saldoCls=(o.proyeksiSaldoKumulatif!=null&&o.proyeksiSaldoKumulatif<0)?'red':'';
const saldoSuffix=(o.proyeksiSaldoKumulatif!=null)?` <span class="${saldoCls}">(saldo ${fmtFullSigned(o.proyeksiSaldoKumulatif)})</span>`:'';
const confIcon=confidenceIcon[o.confidence]||'';
const breakdownHtml=o.proyeksiKas<0?`
<div class="u-fs10 u-t2 u-tac">gaji ${fmtFull(o.proyeksiGaji)} − kewajiban ${fmtFull(o.sisaKewajiban)}${o.includeKiriman?` − kiriman ${fmtFull(o.kirimanEstimate)}`:''}</div>`:'';
const workDaysHtml=(o.additionalWorkDaysNeeded!=null)?`
<div class="u-fs10 u-t2 u-tac">≈${o.additionalWorkDaysNeeded} hari kerja tambahan buat nutup</div>`:'';
const rangeHtml=(o.rangeLow!=null&&o.rangeHigh!=null)?`
<div class="u-fs10 u-t2 u-tac">rentang: ${fmtFullSigned(o.rangeLow)} — ${fmtFullSigned(o.rangeHigh)}</div>`:'';
return`<div class="u-fs11 u-tac u-mt4"><span class="u-t2" title="keyakinan: ${o.confidence}">${confIcon}</span> ${monthNames[o.month]} ${o.year}: <span class="${cls}">${fmtFullSigned(o.proyeksiKas)}</span>${saldoSuffix} <span class="u-t2">(gaji: ${o.gajiSource})</span>${breakdownHtml}${workDaysHtml}${rangeHtml}</div>`;
}).join('');
return`
<div class="u-mt8 divider-top">
<div class="u-fs11 u-t2 u-tac u-mt6">📆 Proyeksi 2 bulan ke depan</div>
${warnHtml}
${rows}
</div>`;
}catch(e){console.warn('_dashCashProjForecastHtml: gagal hitung proyeksi multi-bulan',e);return'';}
}
function _renderCashProjectionCard(ctx){
const el=document.getElementById('dashCashProjBody');
if(!el)return;
_dashCashProjSettingsToggle(el);
if(typeof getMonthlyCashProjection!=='function'){el.innerHTML='<div class="u-fs12 u-t2">Modul proyeksi kas belum dimuat.</div>';return;}
const cfg=(typeof CashflowProjSettings!=='undefined')?CashflowProjSettings.get():{};
const r=getMonthlyCashProjection(ctx&&ctx.m,ctx&&ctx.y,{billWindowMode:cfg.billWindowMode,cycleStartDay:cfg.cycleStartDay,includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji});
// Kalibrasi proyeksi vs realisasi (item besar-effort #10, carry-forward S721) — snapshot
// proyeksiKas bulan target DIAMBIL OTOMATIS di sini, kali PERTAMA kartu dirender bulan
// itu (recordCashProjectionSnapshot() idempoten per month/year, lihat komentar desain di
// cash-projection.js). Guard try/catch+typeof: gagal simpan snapshot TIDAK boleh bikin
// seluruh kartu gagal render (mis. D belum siap ditulis).
if(typeof recordCashProjectionSnapshot==='function'){
try{recordCashProjectionSnapshot(ctx&&ctx.m,ctx&&ctx.y,{billWindowMode:cfg.billWindowMode,cycleStartDay:cfg.cycleStartDay,includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji});}
catch(e){console.warn('_renderCashProjectionCard: gagal simpan snapshot kalibrasi',e);}
}
const kasCls=(typeof moneyTone==='function'?moneyTone(r.proyeksiKas):(r.proyeksiKas<0?'red':(r.proyeksiKas>0?'green':'')));
const momHtml=_dashCashProjMoMHtml(r,ctx,cfg);
const insightHtml=_dashCashProjInsightHtml(r);
// saldoKasSekarang/proyeksiSaldoAkhirBulan (quick win #1) -- null kalau totalSaldoAkun()
// belum dimuat (guard sama persis field-nya sendiri di cash-projection.js).
const saldoHtml=(r.saldoKasSekarang!=null)?`
<div class="u-tac u-mt10 divider-top">
<div class="u-fs11 u-t2">Proyeksi Saldo Akhir Bulan</div>
<div class="stat-val ${(typeof moneyTone==='function'?moneyTone(r.proyeksiSaldoAkhirBulan):(r.proyeksiSaldoAkhirBulan<0?'red':(r.proyeksiSaldoAkhirBulan>0?'green':'')))} u-fs16">${fmtFullSigned(r.proyeksiSaldoAkhirBulan)}</div>
<div class="u-fs10 u-t2 u-mt4">Saldo kas sekarang ${fmtFull(r.saldoKasSekarang)} + Proyeksi Kas ${fmtFullSigned(r.proyeksiKas)} di atas -- lebih menunjukkan posisi akhir sebenarnya drpd delta saja (defisit kecil bisa tetap aman kalau saldo sekarang masih longgar).</div>
</div>`:'';
// topKewajiban (quick win #5) -- Top-3 kontributor Sisa Kewajiban terbesar.
const topKewajibanHtml=(r.topKewajiban&&r.topKewajiban.length)?`
<div class="u-fs11 u-t2 u-tac u-mt6">Kontributor terbesar: ${r.topKewajiban.map(k=>`${escapeHtml(k.name)} (${fmtFull(k.amount)})`).join(', ')}</div>`:'';
// sparkline tren beberapa bulan (item besar-effort #9) — dipanggil di sini (bukan di
// dalam blok Detail yang di-toggle) supaya trennya kelihatan tanpa perlu expand dulu.
const sparklineHtml=(typeof _dashCashProjSparklineHtml==='function')?_dashCashProjSparklineHtml(ctx,cfg):'';
// kalibrasi proyeksi vs realisasi (item besar-effort #10) — ditaruh di dalam blok
// Detail (info sekunder, bukan angka yang harus kelihatan sekilas spt sparkline).
const calibrationHtml=(typeof _dashCashProjCalibrationHtml==='function')?_dashCashProjCalibrationHtml():'';
// proyeksi multi-bulan (item carry-forward S723) — pola sama kalibrasi di atas,
// ditaruh di dalam blok Detail (lihat komentar desain di fungsinya).
const forecastHtml=(typeof _dashCashProjForecastHtml==='function')?_dashCashProjForecastHtml(ctx,cfg):'';
let inc,exp;
if(ctx&&ctx.inc!=null&&ctx.exp!=null){
inc=ctx.inc;exp=ctx.exp;
}else{
const now=new Date();
const y=(ctx&&ctx.y!=null)?ctx.y:now.getFullYear();
const m=(ctx&&ctx.m!=null)?ctx.m:now.getMonth();
// S2361: agregasi income/expense satu pass; guard hitungKas & parsing tanggal tetap.
const txList=D.transactions||[];inc=0;exp=0;
for(const t of txList){const d=new Date(t.date);
if(d.getMonth()!==m||d.getFullYear()!==y||!isCashEffective(t))continue;
if(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t))continue;
if(t.type==='income')inc+=t.amount;else if(t.type==='expense')exp+=t.amount;}
if(typeof pencairanKlienBulanSafe==='function')inc+=pencairanKlienBulanSafe(y+'-'+String(m+1).padStart(2,'0'));
}
let surplusHtml='';
if(typeof fiMonthlySurplus==='function'){
try{
const surplusMonthsOverride=cfg.surplusMonths;
const surplus=fiMonthlySurplus(surplusMonthsOverride);
const surplusMonths=surplusMonthsOverride||((typeof FI!=='undefined'&&typeof FI.effectiveMonths==='function')?FI.effectiveMonths():null);
const surplusCls=(typeof moneyTone==='function'?moneyTone(surplus):(surplus<0?'red':(surplus>0?'green':'')));
surplusHtml=`
<div class="u-tac u-mt10 divider-top">
<div class="u-fs11 u-t2">Rata-rata Surplus Bulanan${surplusMonths?` (${surplusMonths} bln terakhir)`:''}</div>
<div class="stat-val ${surplusCls} u-fs16">${fmtFullSigned(surplus)}</div>
<div class="u-fs10 u-t2 u-mt4">Beda dari "Proyeksi Kas" di atas: ini rata-rata pemasukan−pengeluaran kas riil selama beberapa bulan terakhir, bukan bulan kalender berjalan saja -- wajar kalau angkanya tidak sama.</div>
</div>`;
}catch(e){console.warn('_renderCashProjectionCard: gagal hitung surplus rata-rata',e);}
}
// Proyeksi 30 hari ke depan (gaji mingguan + jatah mingguan istri + tagihan rutin tgl 1 & 5) -- getCashProjection30Hari(), cash-projection.js.
let h30Html='';
if(typeof getCashProjection30Hari==='function'){
try{
const p=getCashProjection30Hari({includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji});
const tone=(v)=>(typeof moneyTone==='function'?moneyTone(v):(v<0?'red':(v>0?'green':'')));
const fmtD=(d)=>d?d.toLocaleDateString('id-ID',{day:'numeric',month:'short'}):'';
const awal=p.cadanganItems.length?`<div class="u-fs11 u-t2 u-mt4">Tagihan rutin tgl 1 &amp; 5 bulan depan: ${p.cadanganItems.map(i=>escapeHtml(i.name)+' '+fmtD(i.date)+' ('+fmtFull(i.amount)+')').join(', ')}</div>`:'<div class="u-fs11 u-t2 u-mt4">Belum ada tagihan rutin tgl 1 &amp; 5 bulan depan di Tagihan.</div>';
const eomOk=p.sisaSetelahCadangan==null?'':(p.sisaSetelahCadangan>=0?'✅ Aman untuk tagihan awal bulan depan':'⚠️ Kurang untuk tagihan awal bulan depan');
// Uji skenario "bagaimana kalau" (S3111): proyeksi yang sama dgn gaji turun / tidak ada gajian, hasil = sisa setelah cadangan tagihan awal bulan.
const skRow=(label,o)=>{const q=getCashProjection30Hari(Object.assign({includeKiriman:cfg.includeKiriman,includePendingGaji:cfg.includePendingGaji},o));const v=q.sisaSetelahCadangan;if(v==null)return '';return `<div class="u-flex u-jcb u-fs11" style="padding:3px 0"><span>${escapeHtml(label)}</span><span class="${tone(v)}">${v>=0?'✅':'⚠️'} ${fmtFullSigned(v)}</span></div>`;};
// Pengeluaran tak terduga (S3114): 25% dari rata-rata pengeluaran bulanan (suggestEmergencyFundTarget), dibulatkan ke ribuan; sekali keluar di hari pertama.
let skShock=0;
if(typeof suggestEmergencyFundTarget==='function'){try{const es=suggestEmergencyFundTarget({months:1});if(es&&es.ok&&es.monthlyExpenseAvg>0)skShock=Math.round(es.monthlyExpenseAvg*0.25/1000)*1000;}catch(e){skShock=0;}}
const skRows=[skRow('Gaji turun 20%',{gajiFactor:0.8}),skRow('Gaji turun 50%',{gajiFactor:0.5}),skRow('Tanpa gaji 2 minggu',{skipGajiWeeks:2}),
skShock>0?skRow('Pengeluaran tak terduga '+fmtFull(skShock)+' (25% pengeluaran bulanan)',{pengeluaranTakTerduga:skShock}):'',
skShock>0?skRow('Gaji turun 20% + pengeluaran tak terduga',{gajiFactor:0.8,pengeluaranTakTerduga:skShock}):''].join('');
const skenarioHtml=(p.saldoProyeksi==null||!skRows)?'':`<div class="u-mt8" style="border:1px dashed var(--border);border-radius:8px;padding:6px 8px;"><div class="u-fs11 u-t2 u-mb4">Uji skenario — sisa akhir bulan setelah cadangan tagihan</div>${skRows}</div>`;
h30Html=p.saldoProyeksi==null?'':`
<div class="u-tac u-mt10 divider-top">
<div class="u-fs11 u-t2">Proyeksi Saldo 30 Hari ke Depan (s.d. ${fmtD(p.end)})</div>
<div class="stat-val ${tone(p.saldoProyeksi)} u-fs20">${fmtFullSigned(p.saldoProyeksi)}</div>
<div class="u-fs10 u-t2 u-mt4">Saldo sekarang ${fmtFullSigned(p.saldoNow)} + gaji mingguan − jatah istri − tagihan.</div>
</div>
<div class="grid3 u-mt8 u-mb8">
<div class="stat-box"><div class="stat-label">Gaji Mingguan</div><div class="stat-val green u-fs12">${fmtFull(p.totalGaji)}</div></div>
<div class="stat-box"><div class="stat-label">Jatah Istri</div><div class="stat-val red u-fs12">${fmtFull(p.totalKiriman)}</div></div>
<div class="stat-box"><div class="stat-label">Tagihan</div><div class="stat-val red u-fs12">${fmtFull(p.totalTagihan)}</div></div>
</div>
<div class="u-fs11 u-t2 u-tac">${p.saturdayCount} gajian Sabtu · estimasi minggu tanpa absensi: ${p.weeklyEstimate>0?fmtFull(p.weeklyEstimate)+' ('+escapeHtml(p.estimateSource)+')':'belum ada data'}${p.kirimanSudahMingguIni?' · jatah istri minggu ini sudah tercatat':''}</div>
${p.lowestDate&&p.lowest<p.saldoNow?`<div class="u-fs11 u-tac u-mt4 ${tone(p.lowest)}">Saldo terendah ${fmtFullSigned(p.lowest)} sekitar ${fmtD(p.lowestDate)}</div>`:''}
<div class="u-tac u-mt8" style="border:1px dashed var(--border);border-radius:8px;padding:6px 8px;">
<div class="u-fs11 u-t2">Akhir bulan ${fmtFullSigned(p.saldoAkhirBulan)} − cadangan tagihan tgl 1 &amp; 5 ${fmtFull(p.cadangan)}</div>
<div class="stat-val ${tone(p.sisaSetelahCadangan)} u-fs14">${fmtFullSigned(p.sisaSetelahCadangan)}</div>
<div class="u-fs11 u-mt4">${eomOk}</div>
${awal}
</div>
${skenarioHtml}`;
}catch(e){console.warn('_renderCashProjectionCard: gagal hitung proyeksi 30 hari',e);}
}
// Dana musiman (S3113): sisihan per bulan utk tagihan tahunan / sekali bayar 12 bulan ke depan -- getDanaMusiman(), cash-projection.js.
let musimanHtml='';
if(typeof getDanaMusiman==='function'){
try{
const m=getDanaMusiman();
const fmtM=(d)=>d.toLocaleDateString('id-ID',{day:'numeric',month:'short',year:'numeric'});
const rows=m.items.map(i=>`<div class="u-flex u-jcb u-fs11" style="padding:2px 0"><span>${escapeHtml(i.name)} · ${fmtM(i.due)}</span><span>${fmtFull(Math.round(i.perBulan))}/bln</span></div>`).join('');
const nn=m.tanpaNominal.length?`<div class="u-fs11 u-t2 u-mt4">Belum ada nominal: ${m.tanpaNominal.map(x=>escapeHtml(x.name)+' ('+x.label+' '+fmtM(x.due)+')').join(', ')}. Masukkan sebagai tagihan tahunan di Tagihan agar ikut dihitung.</div>`:'';
if(m.items.length||m.tanpaNominal.length){
musimanHtml=`<div class="u-mt8" style="border:1px dashed var(--border);border-radius:8px;padding:6px 8px;"><div class="u-fs11 u-t2 u-mb4">Dana musiman — tagihan tahunan/sekali bayar ${m.months} bulan ke depan</div>${m.items.length?`<div class="u-fs12 u-mb4">Sisihkan <b>${fmtFull(Math.round(m.perBulan))}</b>/bulan (total ${fmtFull(m.total)})</div>${rows}`:''}${nn}</div>`;
}
}catch(e){console.warn('_renderCashProjectionCard: gagal hitung dana musiman',e);}
}
const polaAbsenHtml=(typeof _renderPolaAbsenBlock==='function')?_renderPolaAbsenBlock(ctx,cfg):'';
el.innerHTML=`
<div class="grid2 u-mb10">
<div class="stat-box u-pointer" data-action="_dashCashProjOpenDetail"><div class="stat-label">Proyeksi Gaji</div><div class="stat-val u-fs14">${fmtFull(r.gajiProjected)}</div></div>
<div class="stat-box u-pointer" data-action="_dashCashProjOpenDetail"><div class="stat-label">Sisa Kewajiban</div><div class="stat-val u-fs14">${fmtFull(r.kewajibanSisa)}</div></div>
<div class="stat-box u-pointer" data-action="showFilteredTx" data-args="${escapeHtml(JSON.stringify(['dashboard','income','Pemasukan Bulan Ini']))}"><div class="stat-label">Pemasukan Bulan Ini</div><div class="stat-val u-fs14 green">${fmtFull(inc)}</div></div>
<div class="stat-box u-pointer" data-action="showFilteredTx" data-args="${escapeHtml(JSON.stringify(['dashboard','expense','Pengeluaran Bulan Ini']))}"><div class="stat-label">Pengeluaran Bulan Ini</div><div class="stat-val u-fs14 red">${fmtFull(exp)}</div></div>
</div>
<div class="stat-box u-pointer u-mb10" data-action="_dashCashProjOpenDetail"><div class="stat-label">Kiriman Mingguan (Estimasi)</div><div class="stat-val u-fs14">${fmtFull(r.kirimanEstimate)}</div></div>
<div class="u-tac">
<div class="u-fs11 u-t2">Proyeksi Kas Bulan Ini</div>
<div class="stat-val ${kasCls} u-fs20">${fmtFullSigned(r.proyeksiKas)}</div>
${momHtml}
</div>
${insightHtml}
${h30Html}
${musimanHtml}
${saldoHtml}
${sparklineHtml}
${surplusHtml}
<div class="u-tac u-mt6">
<button type="button" class="btn btn-ghost btn-sm" data-action="_dashCashProjToggleDetail">Detail ▾</button>
</div>
<div id="dashCashProjDetailBody" class="u-dnone u-mt8">
<div class="grid2 u-mb8">
<div class="stat-box u-pointer" data-action="showFilteredTx" data-args="${escapeHtml(JSON.stringify(['dashboard','gaji','Gaji Tercatat Bulan Ini']))}"><div class="stat-label">Gaji Tercatat</div><div class="stat-val u-fs12">${fmtFull(r.recordedGaji)}</div></div>
<div class="stat-box u-pointer" data-action="_dashCashProjGoToAbsensi"><div class="stat-label">Gaji Pending</div><div class="stat-val u-fs12">${fmtFull(r.pendingGajiEstimate)}</div></div>
<div class="stat-box u-pointer" data-action="_dashCashProjGoToTagihan"><div class="stat-label">Total Kewajiban</div><div class="stat-val u-fs12">${fmtFull(r.billMonthTotal)}</div></div>
<div class="stat-box u-pointer" data-action="_dashCashProjGoToTagihan"><div class="stat-label">Sudah Dibayar</div><div class="stat-val u-fs12">${fmtFull(r.billPaidThisPeriod)}</div></div>
</div>
<div class="u-fs11 u-t2 u-tac">Kiriman Mingguan: ${fmtFull(r.kirimanPerMinggu)} × ${r.weeksInMonth} minggu (setting Pengaturan → Profil) = ${fmtFull(r.kirimanEstimate)}${r.includeKiriman?'':' (tidak disertakan ke Proyeksi Kas)'}</div>
${r.includePendingGaji?'':'<div class="u-fs11 u-t2 u-tac u-mt4">Gaji Pending tidak disertakan ke Proyeksi Gaji</div>'}
${r.titipanPinjamUnscheduledTotal?`<div class="u-fs11 u-t2 u-tac u-mt4">Termasuk pinjaman Dana Titipan belum berjadwal: ${fmtFull(r.titipanPinjamUnscheduledTotal)} (lihat komentar fix GAP-CP-002)</div>`:''}
${topKewajibanHtml}
${r.piutangJatuhTempoBulanIni?`<div class="u-fs11 u-tac u-mt8" style="border:1px dashed var(--border);border-radius:8px;padding:6px 8px;">📎 Skenario optimis: ada piutang jatuh tempo bulan ini ${fmtFull(r.piutangJatuhTempoBulanIni)} -- kalau cair TEPAT WAKTU, proyeksi saldo akhir bulan bisa jadi ${fmtFullSigned((r.proyeksiSaldoAkhirBulan!=null?r.proyeksiSaldoAkhirBulan:r.proyeksiKas)+r.piutangJatuhTempoBulanIni)}. TIDAK dijamin cair sesuai jadwal, jadi TIDAK ikut dihitung ke angka utama di atas.</div>`:''}
${calibrationHtml}
${forecastHtml}
</div>
${polaAbsenHtml}`;
}
// _dashCashProjOpenDetail() — buka + scroll ke bagian Detail kartu ini (Proyeksi Gaji/
// Sisa Kewajiban/Kiriman Mingguan sudah punya breakdown-nya sendiri DI DALAM kartu,
// jadi klik cukup expand+scroll ke situ, TIDAK perlu modal baru — sesuai keputusan user).
function _dashCashProjOpenDetail(){
const body=document.getElementById('dashCashProjDetailBody');
if(!body)return;
body.classList.remove('u-dnone');
body.scrollIntoView({behavior:'smooth',block:'nearest'});
}
// _dashCashProjToggleDetail() — Sesi Fix Bug #2 (CSP script-src-attr 'none' memblokir
// onclick inline di tombol "Detail ▾" kartu Proyeksi Kas). Exact-preserve logika toggle
// lama (`document.getElementById('dashCashProjDetailBody').classList.toggle('u-dnone')`),
// cuma dipindah jadi fungsi bernama supaya bisa dipanggil lewat dispatcher
// data-action (0 perubahan perilaku).
function _dashCashProjToggleDetail(){
const body=document.getElementById('dashCashProjDetailBody');
if(!body)return;
body.classList.toggle('u-dnone');
}
// _dashCashProjGoToAbsensi()/_dashCashProjGoToTagihan() — "Gaji Pending" sumbernya
// D.workDays (belum di-reset), bukan daftar transaksi; "Total Kewajiban"/"Sudah Dibayar"
// sumbernya D.bills — keduanya BUKAN tab Uang, jadi diarahkan ke halaman asalnya lewat
// dashHubNavigateToFeature() yang sudah ada (0 navigasi baru dibuat).
function _dashCashProjGoToAbsensi(){
if(typeof dashHubNavigateToFeature==='function')dashHubNavigateToFeature({page:'dashboard-hub',dashKey:'absensi',goTo:'dashAbsensiCard'});
}
function _dashCashProjGoToTagihan(){
if(typeof dashHubNavigateToFeature==='function')dashHubNavigateToFeature({page:'keuangan',tab:'tagihan'});
}

const DASH_CARD_DEFS=[
{key:'fi',label:'🎯 Kebebasan Finansial',elId:'dashFiCard',render:()=>renderFinancialFreedom()},
{key:'cashProjection',label:'💰 Proyeksi Kas Bulan Ini',elId:'dashCashProjCard',render:(ctx)=>_renderCashProjectionCard(ctx)},
{key:'pensiun',label:'🏖️ Dana Pensiun',elId:'dashPensiunCard',render:()=>Pensiun.renderDashMini()},
{key:'absensi',label:'📅 Absensi Harian',elId:'dashAbsensiCard',render:()=>Payroll.renderDashMini()},
{key:'refleksi',label:'🌱 Refleksi & Self-Care',elId:'refleksiCard',render:()=>Refleksi.renderDashCard()},
];
// Urutan render sesungguhnya di Beranda (beda dari urutan checklist Pengaturan di
// DASH_CARD_DEFS). Dipisah dari DASH_CARD_DEFS supaya menambah/menyusun ulang checklist
// Pengaturan tidak diam-diam mengubah urutan tampilan Beranda, begitu juga sebaliknya.
const DASH_RENDER_ORDER=['fi','cashProjection','pensiun','absensi','refleksi'];
const DASH_CARD_BY_KEY={};
DASH_CARD_DEFS.forEach(c=>{DASH_CARD_BY_KEY[c.key]=c;});
function isDashCardOn(key){
return !(D.dashCardPrefs && D.dashCardPrefs[key]===false);
}
function hideDashCardEl(elId){
const el=document.getElementById(elId);
if(!el)return;
el.classList.add('u-dnone');
el.style.display='none';
}
// BUGFIX (kartu Beranda tidak muncul lagi setelah dimatikan lalu dinyalakan
// ulang lewat Pengaturan -> Tampilan -> Kartu di Beranda): hideDashCardEl()
// di atas menyembunyikan elemen lewat DUA jalur -- classList 'u-dnone' DAN
// inline style.display='none'. toggleDashCardPref(key,true)/setAllDashCardPrefs(true)
// sudah benar memanggil save()+renderDashboard() ulang, dan loop di bawah
// (DASH_RENDER_ORDER) sudah benar SKIP hideDashCardEl() begitu isDashCardOn()
// balik jadi true -- tapi TIDAK ADA fungsi kebalikan yang pernah dipanggil
// utk melepas inline style.display='none' yang sudah kadung ditulis
// hideDashCardEl() sebelumnya. Inline style attribute punya spesifisitas
// LEBIH TINGGI dari class CSS apa pun (termasuk kalau .u-dnone dilepas
// lewat classList.remove yang sudah benar), jadi elemen TETAP invisible
// selama-lamanya sampai reload penuh SPA, walau checkbox Pengaturan &
// D.dashCardPrefs sudah benar menunjukkan "aktif". showDashCardEl() ini
// murni kebalikan simetris hideDashCardEl() (0 fungsi lama diubah) --
// dipanggil di loop DASH_RENDER_ORDER di bawah, tiap render normal
// (bukan cuma sesudah toggle), supaya idempotent & aman dipanggil berkali-kali.
function showDashCardEl(elId){
const el=document.getElementById(elId);
if(!el)return;
el.classList.remove('u-dnone');
el.style.display='';
}


