// tx-list-cashflow.js — domain "List Transaksi (kartu tx, hapus tx), filter
// Dipindah ke modules/finance/tx-list-cashflow.js (Sesi 16 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// periode Keuangan/Laporan, & Cashflow Forecast".
// Dipindah dari transaksi.js (lihat CLAUDE.md catatan kerja "split
// transaksi.js" bagian ke-11 -- lanjutan bagian ke-5/6/7/8/9). Semua tetap
// fungsi global verbatim (tidak ada perubahan logika sama sekali), dipanggil
// sama persis dari HTML (app_production.html/index.html: onclick
// changeMonth/setTxListPeriode/setPeriode/setKeuanganTab), dari
// modules-render.js (renderKeuangan/renderLaporan/renderCashflowForecast
// masing2 makai getTxListRange/getRange/computeCashflowForecast), dari
// backup-restore.js & cobek.js (getRange/txHTML/computeCashflowForecast utk
// ekspor & kartu shop), dan features-sheets-pwa-selftest.js (self-test
// makai setKeuanganTab).
//
// Variabel state `txListPeriode` (filter periode List Transaksi di tab
// Kelola) ikut dipindah ke sini karena cuma dipakai bareng
// setTxListPeriode/getTxListRange di bawah -- beda dari `filterPeriode`
// (filter Laporan) yang sudah dideklarasikan bareng variabel global lain di
// features-helpers-global-security.js sejak awal, jadi TIDAK ikut dipindah.
// `curMonth`/`curYear`/`txListPage` juga TIDAK dipindah -- sudah dipakai
// modul lain (features-helpers-global-security.js, filter-laporan.js)
// sebelum sesi ini, dibiarkan di tempat asalnya.
// S468b (lanjutan s468-PLAN-virtual-bill-item-tx-list.md, s471a):
// item virtual tagihan (dari generateVirtualBillItemsForMonth(), lihat
// tagihan-kalender.js) dikirim ke txHTML() lewat array section terpisah
// (bukan D.transactions/sorted/visible -- s468c). Router murni pakai
// prefix eksplisit 'vbill_' di id, jadi TIDAK perlu cross-check ke D.bills
// tiap kali. Klik kartu -> openBillModal(billId asli, hasil strip prefix),
// tombol 🗑 diganti non-fungsional (data-action kosong via bill id null,
// lihat cabang khusus di delTx()) supaya tidak memicu dialog "Hapus
// transaksi?" yang menyesatkan (poin bahaya #2 di plan).
// BUGFIX (audit pola sama S601 InvestmentListUI._renderList "0 reaksi"): txHTML()
// dipanggil via .map(txHTML) di ~10 titik (allTx/lapTx/filterTxList/tx-target/
// modules-render.js/shop/modules-render.js dst) TANPA try/catch di sisi pemanggil
// maupun di dalam fungsi ini -- 1 transaksi bermasalah (mis. resolveTxAssetSplit()/
// resolveOwnerDefaultForAccount()/getAccOwners() throw krn data lama/korup) bikin
// SELURUH .map() gagal SEBELUM innerHTML sempat ke-assign di titik manapun -- daftar
// transaksi (halaman paling sering dibuka) bisa nampilin HTML render sukses
// SEBELUMNYA & tap jadi 0 reaksi (data-action sudah basi). Fix minimal-invasif:
// bungkus SELURUH badan txHTML() di 1 try/catch di sini -- otomatis melindungi
// semua titik panggil sekaligus tanpa menyentuh 10 call site itu satu-satu.
// Fallback: baris aman ber-badge ⚠️, tetap bisa di-tap (editTx) utk cek/benerin data.
// S2797: tanggal daftar transaksi tampil "11 Nov 2026" (bukan ISO "2026-11-11"). Murni tampilan:
// data t.date tetap ISO; input non-ISO/kosong dikembalikan apa adanya (ter-escape) supaya aman.
function fmtTxDateDisplay(ds){
const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(ds==null?'':ds));
if(!m)return escapeHtml(ds);
const mi=parseInt(m[2],10)-1;
if(mi<0||mi>11)return escapeHtml(ds);
return parseInt(m[3],10)+' '+['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'][mi]+' '+m[1];
}
function _txPerfDateMs(t){return typeof getCachedTxDateMs==='function'?getCachedTxDateMs(t):new Date(/^\d{4}-\d{2}-\d{2}$/.test(t&&t.date)?t.date+'T00:00:00':t&&t.date).getTime();}
function txHTML(t,renderCtx){
try{
return _txHTMLInner(t,renderCtx);
}catch(err){
if(typeof console!=='undefined'&&console.error)console.error('[txHTML] gagal render transaksi',t&&t.id,err);
const safeId=t&&t.id!=null?t.id:null;
return `<div class="tx-item u-pointer" data-action="editTx" data-args="${escapeHtml(JSON.stringify([safeId]))}"><div class="tx-icon" style="background:var(--accent2-soft)">⚠️</div><div class="tx-info"><div class="tx-name">Gagal menampilkan transaksi ini</div><div class="tx-meta">Tap untuk buka & cek datanya</div></div><div class="tx-amount">⚠️</div></div>`;
}
}
function _txHTMLInner(t,renderCtx){
renderCtx=renderCtx||null;
if(t&&t.virtual&&String(t.id).startsWith('vbill_')){
const cats=renderCtx&&renderCtx.cats?renderCtx.cats:getAllCats();
const cat=renderCtx&&renderCtx.catsByName?renderCtx.catsByName.get(t.category):((typeof _getPerfCategoryIndex==='function'?_getPerfCategoryIndex():null)?.get(t.category)||cats.find(c=>c.name===t.category));
const icon=cat?cat.emoji:'⏳';
// BUGFIX (laporan user, video 2026-09-09 -- "kegagalan bayar tagihan dari fitur
// transaksi"): kartu tagihan belum-lunas ("⏳ Terjadwal") di daftar transaksi ini
// SEBELUMNYA tap -> openBillModal(t.billId), action YANG SAMA dipakai tombol ✏️ Edit
// di kartu .bill-item tab Tagihan (lihat toggleBillCardDetail() di action-wrappers.js
// & komentar openBillModal() di tagihan-kalender.js: kalau bill.kind tagihan/langganan/
// cicilan SUDAH PERNAH punya transaksi ter-link (linkedTxIds, dari pembayaran PERIODE
// SEBELUMNYA), openBillModal() SELALU redirect ke editTx() transaksi LAMA itu -- TANPA
// cek getBillPaidThisPeriodInfo() sama sekali. Akibatnya: tap kartu "wifi ⏳ Terjadwal"
// yg belum dibayar bulan ini malah membuka & (kalau user tekan Simpan) menyimpan ULANG
// transaksi bulan LALU -- toast "✅ Pembayaran tagihan diperbarui" muncul (sukses semu),
// TAPI tidak ada transaksi baru ter-billLinkId utk periode berjalan, jadi kartu ini
// tetap nangkring sbg "Terjadwal" selamanya (generateVirtualBillItemsForMonth() masih
// menganggap belum lunas). User mengira sudah bayar, padahal gagal total.
// Fix: kartu virtual ini CUMA pernah dirender kalau getBillPaidThisPeriodInfo() sudah
// bilang belum lunas (lihat generateVirtualBillItemsForMonth() di tagihan-kalender.js),
// jadi tap-nya seharusnya memang alur BAYAR, bukan alur Edit. Diarahkan langsung ke
// markBillPaid(t.billId) -- fungsi "Bayar sekarang" yang SAMA PERSIS dipakai tombol ✅
// di tab Tagihan (modules-render.js): ada konfirmasi tanggal/jumlah, bikin transaksi
// baru ter-billLinkId utk periode ini, majukan nextDue, & toast yang jujur sesuai hasil.
return`<div class="tx-item u-pointer" data-action="markBillPaid" data-args="${escapeHtml(JSON.stringify([t.billId]))}">
    <div class="tx-icon" style="background:var(--accent-soft)">${escapeHtml(icon)}</div>
    <div class="tx-info"><div class="tx-name">${escapeHtml(t.name)} <span class="acc-chip">⏳ Terjadwal</span></div><div class="tx-meta">${fmtTxDateDisplay(t.date)}</div></div>
    <div class="u-flex u-aic u-gap6">
      <div class="tx-amount red">-${fmt(t.amount)}</div>
    </div>
  </div>`;
}
const cats=renderCtx&&renderCtx.cats?renderCtx.cats:getAllCats();
const catsByName=renderCtx&&renderCtx.catsByName?renderCtx.catsByName:((typeof _getPerfCategoryIndex==='function'?_getPerfCategoryIndex():null)||new Map(cats.map(c=>[c.name,c])));
let icon='💰', bg='var(--accent-soft)';
if(t.type==='transfer_out'||t.type==='transfer_in'){icon='⇄';bg='var(--accent-soft)';}
else { const cat=catsByName?catsByName.get(t.category):cats.find(c=>c.name===t.category); if(cat){icon=cat.emoji;} bg=t.type==='income'?'var(--accent3-soft)':'var(--accent2-soft)'; }
const sign=(t.type==='income'||t.type==='transfer_in')?'+':'-';
const cls=(t.type==='income'||t.type==='transfer_in')?'green':'red';
const acc=renderCtx&&renderCtx.accounts?renderCtx.accounts.get(t.accountId):((typeof _getPerfAccountIndex==='function'?_getPerfAccountIndex():null)?.get(t.accountId)||D.accounts.find(a=>a.id===t.accountId));
const subText=t.subcategory?(' · '+(typeof ShopUI!=='undefined'?ShopUI.subLabel(t.subcategory):t.subcategory)):''; // S3412: tampilan 'Cobek' -> 'Shop'
// FIX (BUG-004, TODO.md — Bill/Piutang/Debt audit 2026-08-01): kind
// 'tagihan'/'utang' belum terdaftar di sini (dropdown filter `#kfMethod`
// di index.html SUDAH punya opsi 🧾 Tagihan/📕 Utang sejak sebelumnya —
// cuma badge kartu transaksi ini yang ketinggalan), jadi badge payMethod
// utk transaksi bayar Tagihan/Utang (dari markBillPaid(), payMethod:b.kind
// bisa 'tagihan'/'utang' selain 'cicilan'/'langganan') tampil TANPA ikon
// (pmIcons[t.payMethod]||'' jatuh ke string kosong). Ikon disamakan persis
// dgn yang dipakai opsi dropdown #kfMethod (🧾/📕) supaya konsisten 1
// sumber makna di seluruh app.
const pmIcons={cicilan:'💳',langganan:'🔁',tagihan:'🧾',utang:'📕',tunai:''};
const pmBadge=(t.payMethod&&t.payMethod!=='tunai')?` <span class="acc-chip">${pmIcons[t.payMethod]||''} ${t.payMethod}</span>`:'';
// Sesi 394: badge "👥 N pemilik" di judul + rincian pembagian per pemilik di
// tx-meta, kalau transaksi ini dikaitkan ke aset multi-owner (t.assetId,
// lihat resolveTxAssetSplit() di transaksi.js -- 0 kalkulasi baru di sini).
// Guard typeof resolveTxAssetSplit: aman kalau transaksi.js belum dimuat
// (urutan build.js) atau fitur belum ada -- badge/rincian cuma tidak tampil,
// bukan error.
const assetSplit=(t.assetId&&typeof resolveTxAssetSplit==='function')?resolveTxAssetSplit(t):null;
const ownerBadge=(assetSplit&&assetSplit.ok)?` <span class="acc-chip">👥 ${assetSplit.splits.length} pemilik</span>`:'';
const ownerSplitLine=(assetSplit&&assetSplit.ok)?`<div class="tx-meta">👥 ${assetSplit.splits.map(s=>escapeHtml(s.ownerName)+': '+fmt(s.bagian)).join(' · ')}</div>`:'';
// Sesi T3 (RENCANA-KERJA-toggle-hitungkas-dan-proyeksi-kas.md Track 1, lanjutan Sesi T1
// tx.hitungKas): badge "📝 Catatan saja" utk transaksi yg SENGAJA di-skip dari saldo akun
// (Sesi T1, recalcAccBalance()) & Pemasukan/Pengeluaran Dashboard (Sesi T2, _dashMonthlyIncExp())
// -- murni presentasi, 0 logic hitung apa pun di sini, cuma nampilin status yg SUDAH ditentukan
// !isCashEffective(t) biar user tidak bingung kenapa transaksi ini "menghilang" dari saldo/laporan.
// Scope T3 HANYA txHTML() (dipakai 10 tema lama) sesuai rencana kerja -- txTableRowHTML() (tema
// "modern"/Ledger Pro, S637) SENGAJA tidak disentuh sesi ini, dicicil terpisah kalau diperlukan.
const hitungKasBadge=!isCashEffective(t)?' <span class="acc-chip">📝 Catatan saja</span>':'';
// S574-E: badge "👤 Ditanggung: <nama owner>" di riwayat -- MURNI PRESENTASI,
// tidak menghitung/split nominal apa pun (beda domain dari assetSplit di
// atas, lihat AUDIT-S574-PEMILIK-SUMBER-POTONGAN.md §2.5/§7 -- assetId tetap
// relasi riwayat, deductionOwnerId adalah domain akun/pemilik-penanggung yang
// terpisah). Transaksi lama tanpa t.deductionOwnerId -> baris ini tetap
// kosong, tampilan tx-item TIDAK berubah sama sekali (backward compatible).
//
// S579 FIX (DL-Next-6, source-mismatch lanjutan DL-Next-1/S578 -- lihat
// DESIGN-LOCK-OWNER-RESOLVER-AUDIT-3-6-FOLLOWUP.md &
// AUDIT-8-11-OWNER-RESOLVER-POST-DL-NEXT-1.md §Audit-9): basis lookup nama
// diganti dari getAccOwners()/acc.owners (KEDUANYA cuma baca
// acc.owners[]/acc.ownership, buta terhadap aset tertaut) ke
// resolveOwnerDefaultForAccount(t.accountId) -- SUMBER SAMA PERSIS yang
// dipakai guard validasi di _saveTxInner() (S578) & UI
// updateTxDeductionOwnerVisibility() (Res-C). Sebelum fix ini, transaksi
// yang deductionOwnerId-nya berasal dari source:'asset' (akun tanpa
// acc.owners[] sendiri, tertaut aset multi-owner) tidak pernah ketemu
// namanya di sini -> badge kosong walau data tersimpan benar. Guard typeof
// tetap dipertahankan (aman kalau transaksi.js belum dimuat/urutan
// build.js berubah, badge cuma tidak tampil, bukan error).
let deductionOwnerLine='';
if(t.deductionOwnerId){
let ownerName=null;
if(typeof resolveOwnerDefaultForAccount==='function'){
const resolved=resolveOwnerDefaultForAccount(t.accountId);
if(resolved&&resolved.ok){
const ownerMatch=(resolved.owners||[]).find(o=>String(o.ownerId)===String(t.deductionOwnerId));
if(ownerMatch)ownerName=ownerMatch.ownerName;
}
}
if(!ownerName&&typeof getAccOwners==='function'){
const ownRes=getAccOwners(t.accountId);
if(ownRes&&ownRes.ok){
const ownerMatch=(ownRes.owners||[]).find(o=>String(o.ownerId)===String(t.deductionOwnerId));
if(ownerMatch)ownerName=ownerMatch.ownerName;
}
}
if(!ownerName&&acc&&Array.isArray(acc.owners)){
const ownerMatch=acc.owners.find(o=>String(o.ownerId)===String(t.deductionOwnerId));
if(ownerMatch)ownerName=ownerMatch.ownerName;
}
if(ownerName)deductionOwnerLine=`<div class="tx-meta">👤 Ditanggung: ${escapeHtml(ownerName)}</div>`;
}
return`<div class="tx-item u-pointer" data-action="editTx" data-args="${escapeHtml(JSON.stringify([t.id]))}">
    <div class="tx-icon" style="background:${bg}">${escapeHtml(icon)}</div>
    <div class="tx-info"><div class="tx-name">${escapeHtml(t.category)}${escapeHtml(subText)}${ownerBadge}${typeof txPenanggungBadgeHtml==='function'?txPenanggungBadgeHtml(t):''}${hitungKasBadge}</div><div class="tx-meta">${fmtTxDateDisplay(t.date)}${t.note?' · '+escapeHtml(t.note):''}${acc?` <span class="acc-chip">${escapeHtml(acc.emoji)} ${escapeHtml(acc.name)}</span>`:''}${pmBadge}</div>${ownerSplitLine}${(typeof txPenanggungBadgeHtml==='function'&&txPenanggungBadgeHtml(t))?'':deductionOwnerLine}</div>
    <div class="u-flex u-aic u-gap6">
      <div class="tx-amount ${cls}">${sign}${fmt(t.amount)}</div>
      <button class="tx-del" data-stop="1" data-action="delTx" data-args="${escapeHtml(JSON.stringify([t.id]))}" aria-label="Hapus">🗑</button>
    </div>
  </div>`;
}
// txTableRowHTML/txTableHTML — S637 (RENCANA-MODERNISASI-UI.md, tema
// "modern"/Ledger Pro). Jalur render BARU, ADDITIF -- txHTML() di atas 0
// disentuh, tetap dipakai apa adanya utk 10 tema lama. Dipanggil dari
// renderKeuangan() (modules-render.js) HANYA saat D.profile.theme==='modern',
// menggantikan visible.map(txHTML) utk container #allTx.
// Cakupan sesi ini: HANYA tab Uang (#allTx). Riwayat (filterTxList) & Dana
// Titipan sengaja TIDAK disentuh (rencana bertahap, sesi terpisah).
// Item virtual tagihan (vbill_*, #allTxVirtualBills) TIDAK lewat sini --
// tetap dirender via txHTML() apa adanya di jalur terpisah (bukan transaksi
// riil, tidak boleh ikut hitungan saldo berjalan).
// Kolom "Saldo" (saldo berjalan) HANYA muncul kalau balMap diisi (dipanggil
// dgn accId spesifik, bukan "Semua Akun") -- keputusan user: saldo berjalan
// lintas-akun (gabungan kas+bank+e-wallet dst) tidak bermakna secara
// finansial, jadi kolom itu sengaja disembunyikan total (bukan ditampilkan
// "0"/keliru) saat filter Akun = Semua Akun.
// S2773 (Fase 4B, Rencana §D Fase 4: "Tabel padat untuk riwayat transaksi di >=1024px") — di layar lebar, SEMUA tema memakai jalur
// tabel padat yang sama (txTableHTML) untuk #allTx dan Riwayat; <1024px & tema non-modern tetap kartu txHTML() apa adanya.
// Hanya presentasi daftar: data, filter, data-action (editTx/delTx), saldo berjalan tidak berubah.
function kwWideTxTable(){
return typeof window!=='undefined'&&typeof window.matchMedia==='function'&&window.matchMedia('(min-width:1024px)').matches;
}
// Lintas breakpoint (resize/rotasi) daftar Uang, Aset, Dana Titipan, dan Etalase Shop dirender ulang sekali; tema modern selalu tabel
// di Uang/Aset/Dana Titipan jadi dilewati, tetapi Etalase Shop tetap dirender ulang.
(function(){
if(typeof window==='undefined'||typeof window.matchMedia!=='function'||window.__kwWideTxTableWired)return;
window.__kwWideTxTableWired=true;
const mq=window.matchMedia('(min-width:1024px)');
const onChange=function(){
const modern=typeof D!=='undefined'&&D.profile&&D.profile.theme==='modern';
if(!modern){
const pg=document.getElementById('page-keuangan');
if(pg&&pg.classList.contains('active')&&typeof renderKeuangan==='function'){try{renderKeuangan();}catch(e){void e;}}
// S2774: Aset ikut jalur lebar; Dana Titipan ada di halaman Keuangan, jadi sudah dirender ulang oleh renderKeuangan() di atas.
const pa=document.getElementById('page-aset');
if(pa&&pa.classList.contains('active')&&typeof Aset!=='undefined'&&typeof Aset.renderList==='function'){try{Aset.renderList();}catch(e){void e;}}
}
// S2774: tabel produk Shop hanya ada di >=1024px untuk SEMUA tema (termasuk modern), jadi selalu dirender ulang.
const ps=document.getElementById('page-shop');
if(ps&&ps.classList.contains('active')&&typeof Etalase!=='undefined'&&typeof Etalase.renderList==='function'){try{Etalase.renderList();}catch(e){void e;}}
};
if(typeof mq.addEventListener==='function')mq.addEventListener('change',onChange);
})();
function txTableRowHTML(t,balAfter,renderCtx){
renderCtx=renderCtx||null;
const cats=renderCtx&&renderCtx.cats?renderCtx.cats:getAllCats();
const catsByName=renderCtx&&renderCtx.catsByName?renderCtx.catsByName:null;
let icon='💰';
if(t.type==='transfer_out'||t.type==='transfer_in')icon='⇄';
else{const cat=catsByName?catsByName.get(t.category):cats.find(c=>c.name===t.category);if(cat)icon=cat.emoji;}
const sign=(t.type==='income'||t.type==='transfer_in')?'+':'-';
const cls=(t.type==='income'||t.type==='transfer_in')?'green':'red';
const acc=renderCtx&&renderCtx.accounts?renderCtx.accounts.get(t.accountId):((typeof _getPerfAccountIndex==='function'?_getPerfAccountIndex():null)?.get(t.accountId)||D.accounts.find(a=>a.id===t.accountId));
const subText=t.subcategory?(' · '+(typeof ShopUI!=='undefined'?ShopUI.subLabel(t.subcategory):t.subcategory)):''; // S3412: tampilan 'Cobek' -> 'Shop'
const pmIcons={cicilan:'💳',langganan:'🔁',tagihan:'🧾',utang:'📕',tunai:''};
const pmBadge=(t.payMethod&&t.payMethod!=='tunai')?` <span class="acc-chip">${pmIcons[t.payMethod]||''} ${t.payMethod}</span>`:'';
const assetSplit=(t.assetId&&typeof resolveTxAssetSplit==='function')?resolveTxAssetSplit(t):null;
const ownerBadge=(assetSplit&&assetSplit.ok)?` <span class="acc-chip">👥 ${assetSplit.splits.length} pemilik</span>`:'';
// S19-D #7: saldo akun resmi (recalcAccBalance) TIDAK menghitung transaksi bertanggal setelah hari ini,
// sedangkan saldo berjalan ini menghitungnya -> tandai barisnya "proyeksi" supaya tidak dikira saldo nyata.
const _isProy=(typeof _accTxIsFuture==='function')?_accTxIsFuture(t,(typeof _accTodayKey==='function'?_accTodayKey():undefined)):false;
const saldoCell=(balAfter!==undefined&&balAfter!==null)?`<td class="tx-amount tx-tbl-saldo num">${fmt(balAfter)}${_isProy?' <span class="acc-chip" title="Transaksi bertanggal setelah hari ini: saldo ini proyeksi, belum masuk saldo akun">proyeksi</span>':''}</td>`:'';
return`<tr class="tx-tbl-row u-pointer" data-action="editTx" data-args="${escapeHtml(JSON.stringify([t.id]))}">
    <td class="tx-tbl-date" title="${escapeHtml(t.date)}">${fmtTxDateDisplay(t.date)}</td>
    <td class="tx-tbl-desc"><div class="tx-name">${escapeHtml(icon)} ${escapeHtml(t.category)}${escapeHtml(subText)}${ownerBadge}${typeof txPenanggungBadgeHtml==='function'?txPenanggungBadgeHtml(t):''}${!isCashEffective(t)?' <span class="acc-chip">📝 Catatan saja</span>':''}</div><div class="tx-meta">${t.note?escapeHtml(t.note)+' · ':''}${acc?`<span class="acc-chip">${escapeHtml(acc.emoji)} ${escapeHtml(acc.name)}</span>`:''}${pmBadge}</div></td>
    <td class="tx-amount ${cls} num">${sign}${fmt(t.amount)}</td>
    ${saldoCell}
    <td class="tx-tbl-del"><button class="tx-del" data-stop="1" data-action="delTx" data-args="${escapeHtml(JSON.stringify([t.id]))}" aria-label="Hapus">🗑</button></td>
  </tr>`;
}
function txTableHTML(items,accIdForBalance,renderCtx){
const balMap=accIdForBalance&&typeof computeAccRunningBalances==='function'?computeAccRunningBalances(accIdForBalance):null;
const showSaldo=!!balMap;
return`<div class="tx-tbl-wrap"><table class="tx-tbl"><thead><tr><th>Tanggal</th><th>Uraian</th><th class="num">Nominal</th>${showSaldo?'<th class="num">Saldo</th>':''}<th></th></tr></thead><tbody>${items.map(t=>txTableRowHTML(t,balMap?balMap.get(t.id):undefined,renderCtx)).join('')}</tbody></table></div>`;
}
// BUGFIX (Bug E, s633, lihat AUDIT-s632-bugE-renovasi-delete-cascade.md):
// diekstrak APA ADANYA (0 perubahan logika/urutan/pesan toast) dari badan
// delTx() -- cascade bbmLinkId/partStockId/stockItems/stockProductId/
// cobekLinkId/servisLinkId/renovItemLinkId/wishlistLinkId/sewaKiosLinkId/
// tukangPaymentEntryIds SEKARANG jadi SATU SSOT yang dipakai delTx() (jalur
// List Transaksi) DAN Renov.deleteItem() (jalur hapus item langsung dari UI
// Renovasi, modules/home/renovasi.js) -- sebelum sesi ini Renov.deleteItem()
// menghapus transaksi terkait langsung lewat D.transactions=D.transactions.
// filter(...) TANPA menjalankan cascade ini sama sekali (Bug E: stok
// sparepart/servis/BBM jadi orphan). titipanLinkId & billLinkId SENGAJA
// TIDAK diikutkan di sini (tetap inline di delTx()) -- transaksi yang sudah
// billLinkId/titipan-linked TIDAK BISA dihubungkan ke item Renov lewat
// LinkTx (lihat LinkTx._getFiltered(), linktx.js), jadi kombinasi itu tidak
// pernah terjadi utk transaksi renovItemLinkId -- 0 scope creep di luar
// Bug E.
// opts.skipRenovCascade: dipakai Renov.deleteItem() supaya TIDAK memanggil
// Renov.onLinkedTxDeleted(t) balik ke dirinya sendiri -- onLinkedTxDeleted()
// cuma mereset status lunas item (paid=false/txId=null), yang PERCUMA &
// berpotensi konflik krn item itu SENDIRI sedang dihapus total oleh
// pemanggil (p.items=p.items.filter(...) tepat setelah cascade ini
// selesai) -- lihat komentar di Renov.deleteItem().
function runTxDeleteCascades(t,opts){
opts=opts||{};
if(t&&t.bbmLinkId&&D.bbmLogs){
const linkedBbm=D.bbmLogs.find(b=>b.id===t.bbmLinkId);
D.bbmLogs=D.bbmLogs.filter(b=>b.id!==t.bbmLinkId);
if(linkedBbm&&typeof reconcileFuelStateFromLogs==='function')reconcileFuelStateFromLogs(linkedBbm.vehicleId);
}
if(t&&t.partStockId&&typeof revertStockPurchase==='function'){
// AUDIT-BROWSER B8: transaksi "beli part + langsung dipasang" -- stok pembelian SUDAH terpotong pemakaian servis tertaut. Dulu revert
// pembelian jalan lebih dulu: stok < qty -> revertStockPurchase() gagal DIAM-DIAM (return false), lalu blok servis di bawah
// mengembalikan pemakaian -> stok hantu (+qty) padahal transaksi & servis sudah terhapus. Lepas pemakaian servis tertaut lebih dulu.
{const _lgPart=t.servisLinkId&&D.servisLogs?D.servisLogs.find(s=>s&&s.id===t.servisLinkId):null;
if(_lgPart&&_lgPart.usedPartId&&String(_lgPart.usedPartId)===String(t.partStockId)&&typeof revertStockUsage==='function'){revertStockUsage(_lgPart.usedPartId,_lgPart.usedPartQty);_lgPart.usedPartId=null;_lgPart.usedPartQty=0;_lgPart.autoLinkedPartStock=false;}}
if(revertStockPurchase(t.partStockId,t.partStockQty,t.id)===false)throw new Error('STOCK_PURCHASE_REVERT_FAILED');
toast(`📦 Stok sparepart dikurangi (transaksi dihapus)`,2600);
renderStockList();
}
if(t&&t.stockItems&&t.stockItems.length){
const _stockShort=[];
t.stockItems.forEach((si,_si_i)=>{
const p=D.products.find(x=>x.id===si.productId);
// S2725 (K4): stok < qty pembelian (sebagian sudah terjual) -> pengurangan di-clamp ke 0 & selisih hilang diam-diam. Catat utk peringatan.
if(p&&(Number(p.stock)||0)<(Number(si.qty)||0))_stockShort.push(p.name+' (kurang '+((Number(si.qty)||0)-(Number(p.stock)||0))+')');
if(p){if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(p,-(si.qty||0),{source:'finance-delete',reason:'stock purchase reverted: transaction deleted',refType:'transaction',refId:t.id,idempotencyKey:'tx-delete-stock:'+t.id+':'+p.id+':'+_si_i});else p.stock=Math.max(0,(p.stock||0)-(si.qty||0));}
});
toast(`📦 Stok dikurangi (transaksi dihapus)`,2600);
if(_stockShort.length)toast('⚠️ Sebagian stok sudah terjual, stok diset 0: '+_stockShort.join(', ')+'. Cek ulang stok fisik.',6000);
// S2726: produk tidak dihapus otomatis (bisa dipakai di tempat lain) — beri tahu bila kini berstok 0.
const _zeroNow=t.stockItems.map(si=>D.products.find(x=>x.id===si.productId)).filter(p=>p&&(Number(p.stock)||0)===0).map(p=>p.name);
if(_zeroNow.length)toast('ℹ️ Produk tetap ada di Etalase dengan stok 0: '+[...new Set(_zeroNow)].join(', ')+'. Hapus manual bila tidak dipakai.',6000);
} else if(t&&t.stockProductId){
const p=D.products.find(x=>x.id===t.stockProductId);
if(p){if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(p,-(t.stockQty||0),{source:'finance-delete',reason:'stock purchase reverted: transaction deleted',refType:'transaction',refId:t.id,idempotencyKey:'tx-delete-stock:'+t.id+':'+p.id});else p.stock=Math.max(0,(p.stock||0)-(t.stockQty||0));toast(`📦 Stok "${p.name}" dikurangi ${t.stockQty} (transaksi dihapus)`,2600);}
}
if(t&&t.cobekLinkId){
const linkedShop=D.cobek.find(c=>c.id===t.cobekLinkId);
if(linkedShop&&linkedShop.items){
if(typeof rollbackShopItems==='function')rollbackShopItems(linkedShop.items,1,t.id);
else linkedShop.items.forEach(it=>{const p=D.products.find(x=>x.id===it.productId);if(p){if(typeof ProductRepository!=='undefined')ProductRepository.mutateStockDelta(p,it.qty);else p.stock=(p.stock||0)+it.qty;}});
toast(`🪨 Stok dikembalikan, penjualan Shop terkait dihapus`,2600);
}
if(linkedShop&&linkedShop.piutangLinkId&&typeof BillDebtPiutangCanonicalWriter!=='undefined'&&BillDebtPiutangCanonicalWriter.removeById){if(typeof reverseShopReceivablePayoff==='function')reverseShopReceivablePayoff((D.piutang||[]).find(p=>p&&p.id===linkedShop.piutangLinkId));BillDebtPiutangCanonicalWriter.removeById('piutang',linkedShop.piutangLinkId);}
D.cobek=D.cobek.filter(c=>c.id!==t.cobekLinkId);
if(typeof Preorder!=='undefined'&&typeof Preorder.onSaleRemoved==='function'&&linkedShop)Preorder.onSaleRemoved(linkedShop.id);
renderShop();renderShopRecent();
}
if(t&&t.servisLinkId&&D.servisLogs){
const linkedServis=D.servisLogs.find(s=>s.id===t.servisLinkId);
if(linkedServis){
if(linkedServis.usedPartId)revertStockUsage(linkedServis.usedPartId,linkedServis.usedPartQty);
toast(`🔧 Catatan servis terkait ikut dihapus`,2600);
if(typeof ServiceEventLifecycle!=='undefined')ServiceEventLifecycle.remove(linkedServis,{deletedTxId:t.id,source:'finance'});
}
D.servisLogs=D.servisLogs.filter(s=>s.id!==t.servisLinkId);
renderStockList();
}
if(t&&t.renovItemLinkId&&typeof Renov!=='undefined'&&!opts.skipRenovCascade){
Renov.onLinkedTxDeleted(t);
}
if(t&&t.renovDpProjectId&&typeof Renov!=='undefined'&&typeof Renov.onDpTxDeleted==='function')Renov.onDpTxDeleted(t);
if(t&&t.renovRefundProjectId&&typeof Renov!=='undefined'&&typeof Renov.onRefundTxDeleted==='function')Renov.onRefundTxDeleted(t);
if(t&&t.wishlistLinkId){
WorthIt.onLinkedTxDeleted(t);
}
if(t&&t.sewaKiosLinkId&&typeof SewaKios!=='undefined'){
SewaKios.onLinkedTxDeleted(t);
}
if(t&&t.tukangPaymentEntryIds&&t.tukangPaymentEntryIds.length){
Tukang.unmarkPaidEntries(t.tukangPaymentEntryIds);
}
// FIX (audit s-async-ownership lanjutan): cascade BARU -- sebelumnya
// `investmentTxLinkId` (dibuat Investment.addTransaction() saat Beli/Jual
// pakai "Akun Sumber Dana", modules/asset/investasi.js) TIDAK PERNAH dibaca
// di manapun. Kalau transaksi Keuangan yang ditautkan dihapus dari SINI
// (Transaksi/Cashflow, bukan dari layar Investasi), tx investasi (D.investmentTx)
// & holding-nya (unit/avgPrice) tetap seolah pembelian/penjualan itu terjadi --
// desync permanen antara Akun & Holding Investasi (saldo akun sudah balik,
// tapi unit investasi tidak). Fix: cascade SAMA PERSIS pola cobekLinkId/
// servisLinkId di atas -- hapus tx investasi terkait & recomputeHolding()
// (fungsi yang SUDAH ADA, 0 rumus baru, sumber kebenarannya tetap 100%
// riwayat D.investmentTx sisa).
if(t&&t.investmentTxLinkId&&typeof Investment!=='undefined'&&D.investmentTx){
const linkedInvTx=D.investmentTx.find(it=>it.id===t.investmentTxLinkId);
if(linkedInvTx){
D.investmentTx=D.investmentTx.filter(it=>it.id!==t.investmentTxLinkId);
if(linkedInvTx.type==='beli'||linkedInvTx.type==='jual'){
Investment.recomputeHolding(linkedInvTx.investmentId);
}
toast(`📈 Transaksi investasi terkait ikut dihapus & holding disesuaikan`,2600);
// Sesi C (investasi.js dasar): cascade ini SEBELUMNYA 0% emit AIBus -- unit/avgPrice
// holding berubah lewat delTx() (jalur Transaksi/Cashflow) sunyi, beda dari CRUD holding
// langsung (investasi-list-view.js) yang sudah emit. Pola payload SAMA PERSIS cascade
// finance.updated di akhir delTx() (kind/action/deletedId), ditambah holdingId supaya
// konsumen tahu holding mana yang ikut disesuaikan.
if(typeof FinanceCrossEntityAtomic!=='undefined')FinanceCrossEntityAtomic.emit('investment.updated',{kind:'tx-cascade',action:'delete',deletedTxLinkId:linkedInvTx.id,holdingId:linkedInvTx.investmentId});
}
}
}
// S2727: kebijakan hapus pembelian stok — TOLAK bila stok produk kini lebih kecil dari qty pembelian
// (sebagian sudah terjual). Mengembalikan daftar produk yang menghalangi; kosong = aman dihapus.
function stockPurchaseDeleteBlockers(t){
const out=[];
if(!t)return out;
const chk=(pid,qty)=>{const p=(D.products||[]).find(x=>x.id===pid);const q=Number(qty)||0;if(p&&(Number(p.stock)||0)<q)out.push({name:p.name,stock:Number(p.stock)||0,qty:q,short:q-(Number(p.stock)||0)});};
if(t.stockItems&&t.stockItems.length)t.stockItems.forEach(si=>chk(si.productId,si.qty));
else if(t.stockProductId)chk(t.stockProductId,t.stockQty);
// AUDIT-BROWSER B8: belanja Sparepart (partStockId) -- tolak bila stok part < qty belanja (sebagian sudah terpakai servis lain).
// Pemakaian servis yang tertaut ke transaksi ini sendiri ikut dihapus, jadi dihitung kembali ke stok.
if(t.partStockId&&Number(t.partStockQty)>0){
const part=(D.partsStock||[]).find(x=>x&&String(x.id)===String(t.partStockId));
if(part){
const lg=t.servisLinkId?(D.servisLogs||[]).find(s=>s&&s.id===t.servisLinkId):null;
const rel=lg&&lg.usedPartId&&String(lg.usedPartId)===String(part.id)?(Number(lg.usedPartQty)||0):0;
const have=(Number(part.qty)||0)+rel,q=Number(t.partStockQty);
if(have<q)out.push({name:part.name||'part',stock:have,qty:q,short:q-have});
}
}
return out;
}
async function delTx(id){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
// S468b guard (defense in depth, lihat poin bahaya #2 di
// s468-PLAN-virtual-bill-item-tx-list.md): id item virtual tagihan
// (prefix 'vbill_', lihat txHTML()) BUKAN transaksi asli -- kalau
// ke-trigger (mis. race re-render, atau dipanggil langsung bukan lewat
// tombol yg sudah disembunyikan di txHTML()), JANGAN tampilkan dialog
// "Hapus transaksi?" yang menyesatkan (tidak ada apa pun yang akan
// terhapus). Guard di baris PERTAMA, sebelum askConfirm() dipanggil.
if(String(id).startsWith('vbill_')){toast('Tagihan ini belum dibayar');return;}
if(typeof ensureShopIfData==='function'&&!(await ensureShopIfData())){toast('⛔ Modul Shop gagal dimuat — transaksi tidak dihapus. Cek koneksi lalu coba lagi');return;}
{const _t0=D.transactions.find(x=>x.id===id);const _blk=stockPurchaseDeleteBlockers(_t0);
if(_blk.length){toast('⛔ Pembelian tidak bisa dihapus: stok sudah terjual/terpakai sebagian — '+_blk.map(b=>b.name+' (stok '+b.stock+', pembelian '+b.qty+')').join(', ')+'. Gunakan retur atau penyesuaian stok.',7000);return;}}
// S3333 (T2-10, sebelum dialog konfirmasi): transfer bagi hasil proyek Renovasi (pencairanFinal.rows[].transferPairId) tidak boleh dihapus dari Transaksi: menghapus pasangan transfer mengubah saldo akun & utang titipan sementara proyek tetap tercatat selesai.
const _t10=D.transactions.find(x=>x.id===id);
if(_t10&&(_t10.type==='transfer_out'||_t10.type==='transfer_in')&&_t10.transferPairId!=null&&Array.isArray(D.renovProjects)){const _bhp=D.renovProjects.find(p=>p&&p.pencairanFinal&&Array.isArray(p.pencairanFinal.rows)&&p.pencairanFinal.rows.some(r=>r&&r.transferPairId!=null&&String(r.transferPairId)===String(_t10.transferPairId)));if(_bhp){toast('⛔ Transfer ini adalah bagi hasil proyek '+(_bhp.name||'')+' dan tidak bisa dihapus dari Transaksi. Batalkan pencairan dari proyeknya.',7000);return;}}
if(!await askConfirm('Hapus transaksi ini?'))return;
const t=D.transactions.find(x=>x.id===id);
// S2851: modul Renovasi lazy -> muat dulu bila transaksi bertaut proyek; gagal = batal (cegah payment/piutang yatim diam-diam)
if(t&&typeof renovEnsureForTx==='function'&&!(await renovEnsureForTx(t))){toast('⚠️ Modul Renovasi belum termuat; hapus dibatalkan. Coba lagi.');return;}
// S2922: transaksi tertaut BBM -> log BBM ikut terhapus (cascade) dan itu mengubah dua segmen konsumsi. Peringatkan; hapus tetap boleh.
if(t&&t.bbmLinkId&&typeof analyzeFuelLogChangeImpact==='function'&&typeof describeFuelImpact==='function'){
const _bi=analyzeFuelLogChangeImpact({op:'delete',logId:t.bbmLinkId});
if(_bi&&_bi.newSuspects.length&&!await askConfirm('Transaksi ini tertaut catatan BBM yang ikut terhapus. ⚠️ '+describeFuelImpact(_bi)+' Tetap hapus?',{title:'Catatan BBM ikut terhapus',okText:'Tetap hapus',cancelText:'Batal'}))return;
}
// S3290 (T2-03): transaksi ini bagian dari "Bayar/Terima sebagian" utang/piutang -> peringatkan; bila lanjut, sisa catatan dikembalikan di cascade di bawah.
if(t&&typeof DebtCashSync!=='undefined'&&typeof DebtCashSync.partialRefsForTx==='function'){const _pr=DebtCashSync.partialRefsForTx(t.id);if(_pr.length&&!await askConfirm(DebtCashSync.deleteWarning(t,_pr),{title:'Bagian dari pembayaran sebagian',okText:'Tetap hapus',cancelText:'Batal'}))return;}
// SESI 432 (audit fitur Transfer Antar Akun): transfer_out/transfer_in
// SEKARANG dibuat berpasangan lewat `transferPairId` (baru, lihat
// tx-transfer.js saveTransfer()) -- sebelum sesi ini, delTx() cuma
// menghapus 1 baris transaksi yg diklik, jadi kalau salah satu kaki
// transfer dihapus, kaki satunya jadi ORPHAN (saldo akun tujuan/asal
// jadi pincang permanen krn transaksi lawan pasangnya masih ada sendirian
// -- bug yg ditemukan audit, lihat FIX-*-s433-audit-fix-renov-edit-not-saving.md).
// Fix: kalau transaksi yg dihapus adalah salah satu kaki transfer & PUNYA
// transferPairId (transfer baru, dibuat setelah sesi ini), pasangannya
// (transferPairId sama, id beda) ikut dicari & dihapus BARENGAN.
// Transfer LAMA (dibuat sebelum sesi ini, belum punya field
// `transferPairId` sama sekali) TIDAK bisa dipasangkan otomatis -- 0 cara
// aman menebak pasangannya cuma dari amount/date/accountId (bisa salah
// pasang kalau ada transfer lain dgn nominal/tanggal sama) -- tetap
// berperilaku SAMA seperti sebelum sesi ini (hapus 1 sisi saja, TIDAK
// ada regresi utk data lama).
let pairedTx=null;
if(t&&(t.type==='transfer_out'||t.type==='transfer_in')&&t.transferPairId){
pairedTx=D.transactions.find(x=>x.id!==id&&x.transferPairId===t.transferPairId);
}
// S631 (Bug D fix, lihat AUDIT-s630-bugD-transfer-legacy-orphan.md §5.1
// Opsi A): transfer LEGACY tanpa transferPairId TIDAK bisa dipasangkan
// otomatis dgn aman -- heuristic amount+date+accountId TERBUKTI berisiko
// salah pasang kalau ada >1 transfer lain dgn nominal/tanggal kebetulan
// sama (lihat regression test 4 s630/s631, guard rail wajib tetap lolos).
// Daripada menebak & menghapus transaksi lain secara diam-diam, user
// diberi PERINGATAN eksplisit sebelum lanjut -- supaya sadar bahwa sisi
// pasangannya TIDAK akan ikut terhapus & tidak bisa dipastikan otomatis.
// Kalau user membatalkan di sini, TIDAK ADA apa pun yang terhapus (0
// mutasi D.transactions) -- non-destruktif, keputusan tetap di tangan
// user, 0 heuristic auto-pairing baru diciptakan.
if(t&&(t.type==='transfer_out'||t.type==='transfer_in')&&!t.transferPairId){
if(!await askConfirm('⚠️ Ini transfer lama (legacy) tanpa penanda pasangan otomatis. Sisi pasangannya TIDAK akan ikut terhapus dan tidak bisa dipastikan otomatis — cek & sesuaikan akun pasangan secara manual jika perlu. Tetap hapus transaksi ini?'))return;
}
// S2198: seluruh cascade DELETE transaksi harus atomic terhadap canonical collections.
// Jika salah satu cascade gagal (stok/Shop/servis/investasi/titipan/tagihan), jangan
// biarkan D.transactions sudah terhapus sementara domain terkait masih setengah berubah.
let _deleteAtomicCommitted=false;
const _deleteAtomic=(typeof FinanceCrossEntityAtomic!=='undefined')
  ? FinanceCrossEntityAtomic.begin([
      'transactions','bills','billsArchive','debts','piutang',
      'bbmLogs','products','cobek','servisLogs','partsStock',
      'investmentTx','renovProjects','sewaKios','tukangAbsensi','titipanBorrowings','titipanOwnerMovements',
      // S3130 (B4): cascade stok memanggil ProductRepository.mutateStockDelta -> menulis ledger; ikut boundary (pola cobek-tx-cart.js captureShopSaleSnapshot).
      'shopInventoryLedger','shopAuditTrail'
    ])
  : null;
try{
if(t&&typeof DanaTitipanOwnerMovementAPI!=='undefined'&&(t.titipanBorrowingId||(typeof DanaTitipanOwnerMovementAPI.getEntries==='function'&&DanaTitipanOwnerMovementAPI.getEntries().some((entry)=>entry&&String(entry.sourceTxId)===String(t.id))))){const _tbDel=DanaTitipanOwnerMovementAPI.onTransactionDeleting(t);if(!_tbDel||_tbDel.ok!==true)throw new Error('TITIPAN_BORROWING_DELETE_BLOCKED:'+((_tbDel&&_tbDel.code)||'UNKNOWN'));}
runTxDeleteCascades(t);

// Sesi 519 (LANJUTKAN-S519, Design Lock S518 §7 "tx-list-cashflow.js —
// DELETE PATH", scope expansion resmi — DELETE cascade Dana Titipan
// SENGAJA ditaruh di sini, BUKAN transaksi.js, krn delTx() ada di file
// ini). Pola SAMA PERSIS cascade *LinkId di atas (bbmLinkId/cobekLinkId/
// servisLinkId dst): kalau transaksi yang dihapus punya `titipanLinkId`
// (talangan Dana Titipan, `piutang-utang.js` S519), piutang otomatisnya
// (`autoTxId===t.id`) dihapus HANYA kalau BELUM lunas -- piutang yang
// SUDAH lunas dipertahankan sbg historical record (Hard Invariant #19/#20,
// 100% reuse `removeUnpaidTitipanTalanganPiutangForTx()`, 0 cascade
// architecture baru ditulis di sini). 0 `recordReturn()`/transaksi
// kompensasi/perubahan `principalAmount`/`D.assets` (Design Lock S518 §7
// "JANGAN"). `usedTotal`/`available` (dana-titipan-portfolio-presenter.js
// build()) otomatis turun sendiri begitu `t` hilang dari
// `D.transactions` di baris filter di bawah -- TIDAK ada counter manual
// yang perlu di-decrement di sini (Hard Invariant #21/#22).
if(t&&t.renovModalContributionId&&typeof RenovModalFlow!=='undefined')RenovModalFlow.onTxDeleted(t);/* S3180: kontribusi modal ikut hilang bersama transaksinya (atomik di boundary hapus) */
if(t&&t.renovPaymentId!=null&&typeof Renov!=='undefined'&&Renov&&typeof Renov.onTalanganTxDeleted==='function'){Renov.onTalanganTxDeleted(t);}
if(t&&t.talanganPelunasanOwnerId&&typeof talanganPayoffTxDeleted==='function'){talanganPayoffTxDeleted(t);}// S2849: hapus pemasukan pelunasan talangan langsung -> piutang menyesuaikan
if(t&&t.titipanLinkId&&typeof removeUnpaidTitipanTalanganPiutangForTx==='function'){
removeUnpaidTitipanTalanganPiutangForTx(t.id);
}
if(t&&t.titipanLinkId&&typeof removeUnpaidTitipanPinjamUtangForTx==='function'){
removeUnpaidTitipanPinjamUtangForTx(t.id);
}
// FIX B1 (audit browser 2026-11-11): utang/piutang yang dibuat lewat toggle
// "Catat juga sebagai transaksi arus kas" menyimpan `linkedTxId`. Hapus
// transaksi sumbernya sekarang ikut membereskan rekaman tertaut (belum lunas ->
// dihapus; sudah lunas -> hanya dilepas), jadi tidak ada yatim yang tak bisa
// dihapus. Di dalam boundary atomic (debts/piutang/bills sudah ter-snapshot).
// S3290 (T2-03): kembalikan sisa utang/piutang yang dikurangi transaksi ini (kasTx), di dalam boundary atomic.
if(t&&typeof DebtCashSync!=='undefined'&&typeof DebtCashSync.restoreForDeletedTx==='function'){const _rs=DebtCashSync.restoreForDeletedTx(t);if(_rs.restored){if(typeof Debt!=='undefined'&&Debt.renderList)Debt.renderList();if(typeof Piutang!=='undefined'&&Piutang.renderList)Piutang.renderList();if(typeof renderKekayaanBersih==='function')renderKekayaanBersih();if(typeof hitungZakatMaal==='function')hitungZakatMaal();}}
let linkedPU=null;
if(t&&typeof removeLinkedPiutangUtangForTx==='function'){
linkedPU=removeLinkedPiutangUtangForTx(t.id);
if(linkedPU.removedPiutang&&typeof Piutang!=='undefined')Piutang.renderList();
if(linkedPU.removedUtang){if(typeof Debt!=='undefined')Debt.renderList();if(typeof renderBillList==='function')renderBillList();if(typeof checkBills==='function')checkBills();}
if(linkedPU.removedPiutang||linkedPU.removedUtang){if(typeof renderKekayaanBersih==='function')renderKekayaanBersih();if(typeof hitungZakatMaal==='function')hitungZakatMaal();}
}
// FIX (audit lanjutan "tablist sync Dana Titipan", bug sekelas ke-5):
// titipanLinkId adalah SATU-SATUNYA cascade *LinkId di fungsi ini yang
// TIDAK memanggil render modulnya sendiri (bandingkan cobekLinkId ->
// renderShop(), servisLinkId -> renderStockList(), renovItemLinkId ->
// Renov.onLinkedTxDeleted(), dst di atas). Komentar Sesi 519 di atas
// cuma menjamin KEBENARAN data (`usedTotal`/`available` otomatis benar
// di render berikutnya) -- bukan REFRESH tampilan. Kalau tx yg dihapus
// dibuat lewat modal Pengeluaran Dana Titipan (titipan-expense-flow.js,
// type:'expense'), baris "Estimasi dari Transaksi <Akun>" di kartu owner
// (_expenseComparisonForOwner(), Sesi C/S597) ikut berubah -- tapi kalau
// dihapus dari sini (list transaksi umum, bukan tombol khusus Dana
// Titipan), kartu yg sedang dilihat user (#danaTitipanTabList) tidak
// ter-refresh sampai pindah tab/reload. Sync eksplisit, pola PERSIS
// sama dgn cascade lain di atas, 0 logic baru.
if(t&&t.titipanLinkId){
if(typeof DanaTitipanPortfolioPresenter!=='undefined')DanaTitipanPortfolioPresenter.render();
if(typeof DanaTitipanPortfolioPresenter!=='undefined'&&typeof DanaTitipanPortfolioPresenter.renderInto==='function')DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList');
}
// BUGFIX (Bug A, audit DELETE transaksi pembayaran): delTx() TIDAK PERNAH
// memanggil revertBillFromDeletedTx(t) (tagihan-kalender.js) -- beda dari
// deleteBillHistoryTx() (jalur DELETE lain, modal 📋 Riwayat Pembayaran)
// yang SUDAH memanggilnya sejak sesi 291 (lihat komentar SSOT di definisi
// revertBillFromDeletedTx()). Akibatnya hapus transaksi pembayaran
// Tagihan/Cicilan/Langganan/Utang lewat tombol 🗑 di List Transaksi biasa
// TIDAK membalikkan sisaTenor/nextDue/reaktivasi arsip/saldo utang/auto-
// piutang "Ditanggung Bersama" -- data D.bills/D.billsArchive/D.debts/
// D.piutang jadi basi/nyangkut permanen. Fix: panggil fungsi SSOT yang
// SAMA PERSIS dipakai deleteBillHistoryTx(), guard typeof (pola sama
// cascade *LinkId lain di atas -- aman kalau tagihan-kalender.js belum
// dimuat/urutan build.js berubah). SENGAJA ditaruh SEBELUM baris filter
// D.transactions di bawah (bukan sesudah) -- revertBillFromDeletedTx()
// memanggil isLatestBillPaymentTx() yang re-scan D.transactions, harus
// dijalankan SAAT `t` masih ada di array supaya identik dgn urutan yang
// sudah terbukti benar di deleteBillHistoryTx() (0 logic baru ditulis di
// sini, 100% reuse).
let billRevert=null;
if(t&&t.billLinkId&&typeof revertBillFromDeletedTx==='function'){
billRevert=revertBillFromDeletedTx(t);
if(typeof renderBillList==='function')renderBillList();
if(typeof checkBills==='function')checkBills();
if(billRevert&&billRevert.linkedBill&&billRevert.linkedBill.kind==='utang'&&typeof renderDebtList==='function')renderDebtList();
if(billRevert&&(billRevert.isLatest||billRevert.removedPiutang)){
if(typeof renderKekayaanBersih==='function')renderKekayaanBersih();
if(typeof hitungZakatMaal==='function')hitungZakatMaal();
}
if(billRevert&&billRevert.removedPiutang&&typeof Piutang!=='undefined')Piutang.renderList();
}
let billRevertMsg='';
if(billRevert&&billRevert.restoredFromArchive)billRevertMsg=' (tagihan diaktifkan lagi)';
else if(billRevert&&billRevert.isLatest&&billRevert.linkedBill&&billRevert.linkedBill.kind==='cicilan')billRevertMsg=' (sisa tenor dikembalikan)';
else if(billRevert&&billRevert.isLatest&&billRevert.linkedBill&&billRevert.linkedBill.kind==='utang')billRevertMsg=' (sisa utang dikembalikan)';
else if(billRevert&&billRevert.isLatest&&billRevert.linkedBill&&(billRevert.linkedBill.kind==='langganan'||billRevert.linkedBill.kind==='tagihan'))billRevertMsg=' (jatuh tempo dikembalikan)';
if(typeof FinanceTxSOT!=='undefined'){FinanceTxSOT.removeById(id);if(pairedTx)FinanceTxSOT.removeById(pairedTx.id);}else throw new Error('FINANCE_TX_SOT_REQUIRED');
if(_deleteAtomic){_deleteAtomic.commit();_deleteAtomicCommitted=true;}
save();
if(t&&typeof DanaTitipanOwnerMovementAPI!=='undefined'&&(t.titipanBorrowingId||DanaTitipanOwnerMovementAPI.getEntries().some((entry)=>entry&&entry.kind==='REALLOCATION_REVERSAL'&&String(entry.sourceTxId)===String(t.id)))){if(typeof DanaTitipanPortfolioPresenter!=='undefined')DanaTitipanPortfolioPresenter.render();if(typeof DanaTitipanPortfolioPresenter!=='undefined'&&typeof DanaTitipanPortfolioPresenter.renderInto==='function')DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList');if(typeof Debt!=='undefined'&&Debt&&typeof Debt.renderList==='function')Debt.renderList();}
if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true,finance:true});else{if(typeof renderDashboard==='function')renderDashboard();if(typeof renderKeuangan==='function')renderKeuangan();}renderCnTab();renderProductList();
// Sesi C (lanjutan AUDIT-SESI-C-EVENTBUS-D-WRITES-NO-EMIT.md temuan #2):
// delTx() SEBELUMNYA 0% emit AIBus sama sekali -- cascade transfer/titipan/
// tagihan/investasi di atas semua jalan sunyi, beda dari saveTx()/
// _saveTxInner() (transaksi-b.js) yang sudah emit finance.updated per-kind.
// Pola payload SAMA PERSIS dgn delVehicle() (vehicle-core.js, Sesi C
// sebelumnya): {kind,action:"delete",deletedId}, ditambah category/type dari
// `t` (kalau ada) supaya konsumen event bisa filter tanpa lookup balik ke
// D.transactions (yg saat ini dipanggil sudah tidak berisi baris ini lagi).
// 0 cascade baru ditulis di sini -- murni penambahan 1 baris emit.
if(typeof FinanceCrossEntityAtomic!=='undefined')FinanceCrossEntityAtomic.emit('finance.updated',{kind:'transaksi',action:'delete',deletedId:id,category:t&&t.category,type:t&&t.type});
if(pairedTx)toast('🗑 Transfer dihapus (2 sisi sekaligus, saldo kedua akun ikut disesuaikan)');
else if(!t||(!t.stockProductId&&!t.cobekLinkId&&!t.servisLinkId&&!t.partStockId&&!(t.stockItems&&t.stockItems.length)))toast('🗑 Dihapus'+(linkedPU&&linkedPU.removedPiutang?' (piutang tertaut ikut dihapus)':linkedPU&&linkedPU.removedUtang?' (utang tertaut ikut dihapus)':t&&t.renovItemLinkId?' (status lunas di Proyek Renovasi dibatalkan)':(t&&t.wishlistLinkId?' (barang dikembalikan ke Prioritas Belanja)':(t&&t.tukangPaymentEntryIds&&t.tukangPaymentEntryIds.length?' (absensi tukang terkait dibuka kembali)':billRevertMsg))));
}catch(_deleteErr){
  if(_deleteAtomic){if(_deleteAtomicCommitted&&typeof _deleteAtomic.rollbackAfterCommit==='function')_deleteAtomic.rollbackAfterCommit();else _deleteAtomic.rollback();}
  console.error('S2198: atomic transaction delete rollback',_deleteErr);
  if(String(_deleteErr&&_deleteErr.message||'').includes('BORROWING_HAS_REPAYMENTS'))toast('⚠️ Transfer pinjaman tidak bisa dihapus karena sudah memiliki riwayat cicilan. Batalkan cicilan terlebih dahulu.');
  else toast('⚠️ Penghapusan transaksi dibatalkan karena proses cascade gagal');
  return;
}
}
function changeMonth(dir){
curMonth+=dir;
if(curMonth>11){curMonth=0;curYear++;}
if(curMonth<0){curMonth=11;curYear--;}
closeModal('filterTxModal');
txListPage=1;
// FIX (BUG-012, audit 2026-08): FinanceIntelligence men-cache hasil panggilan TANPA
// argumen eksplisit (mis. incomeVsExpense()/budgetSummary() bulan default -- lihat
// komentar _ivxCache/invalidateCache() di finance-intelligence.js), diinvalidate lewat
// hook yang sama dgn cache saldo akun (save()/renderPageContent()). changeMonth() ganti
// curMonth/curYear (bulan aktif yg jadi acuan default itu) TAPI tidak lewat salah satu
// hook itu -- dipanggil langsung dari tombol ‹ › navigasi bulan, cuma renderKeuangan().
// Akibatnya kartu turunan yang baca FinanceIntelligence tanpa argumen (mis. "Skor
// Kesehatan Finansial") tetap nampilin angka cache bulan SEBELUMNYA sampai ada
// save()/pindah halaman berikutnya yang kebetulan invalidate cache-nya. Invalidate
// eksplisit di sini, pola sama renderPageContent() -- 0 cache baru, cuma dipanggil juga
// di titik ganti-bulan ini.
if(typeof FinanceIntelligence!=='undefined'&&typeof FinanceIntelligence.invalidateCache==='function')FinanceIntelligence.invalidateCache();
renderKeuangan();
}
// BUGFIX (audit menyeluruh "tab nav tidak respon"): tombol ‹ › month-nav di kartu "📋 Semua
// Transaksi" (index.html) sudah lama pakai data-action="changeTxListMonth", tapi fungsinya
// TIDAK PERNAH ditulis di manapun -- tombol mati total, tanpa error (data-action dispatcher
// diam-diam no-op kalau nama fungsinya tidak ada). txListMonthLabel sudah baca curMonth/curYear
// yang SAMA dgn monthLabel (lihat renderKeuangan(), modules-render.js), jadi alias tipis ke
// changeMonth() (0 logic baru) sudah cukup -- persis pola setCobekTab->setShopTab.
function changeTxListMonth(dir){return changeMonth(dir);}
let txListPeriode='bulan';
function setTxListPeriode(p,el){
txListPeriode=p;if(p==='tahun')txListYearOffset=0;
document.querySelectorAll('#txListPeriodeChips .chip-btn').forEach(b=>b.classList.remove('active'));el.classList.add('active');
document.getElementById('txListCustomRange').classList.toggle('u-dnone', p!=='custom');
document.getElementById('txListCustomRange').style.display='';
const yNav=document.getElementById('txListYearNav');if(yNav)yNav.classList.toggle('u-dnone',p!=='tahun');
resetTxPageAndRender();
}
let txListYearOffset=0;
let lapYearOffset=0;
function changeTxListYear(dir){txListYearOffset+=Number(dir)||0;resetTxPageAndRender();}
function changeLapYear(dir){lapYearOffset+=Number(dir)||0;renderLaporan();}
function getTxListRange(){
if(txListPeriode==='selamanya')return{from:new Date(0),to:new Date(8640000000000000)};
const now=new Date();now.setHours(23,59,59,999);let from;
// Fix (audit lanjutan S695 -- "chip lain" kartu Semua Transaksi belum dicek
// apakah punya bug serupa Fix 2): SEBELUMNYA chip hari/minggu/tahun selalu
// to=now (terpotong "hari ini"/"jam ini" -- sama persis bug yang sudah
// diperbaiki utk chip "bulan" di getRange()/getTxListRange() versi lama),
// jadi 0 cara lihat transaksi bertanggal ke depan dalam periode yang sama
// (mis. tagihan yang sengaja dicatat tgl akhir minggu/akhir tahun). Sekarang
// tiap chip kembalikan rentang PENUH periodenya (awal s/d akhir hari/minggu/
// tahun), pola sama chip "bulan" yang sudah lebih dulu begini.
if(txListPeriode==='hari'){from=new Date();from.setHours(0,0,0,0);const to2=new Date();to2.setHours(23,59,59,999);return{from,to:to2};}
else if(txListPeriode==='minggu'){from=new Date();from.setDate(from.getDate()-from.getDay());from.setHours(0,0,0,0);const to2=new Date(from);to2.setDate(to2.getDate()+6);to2.setHours(23,59,59,999);return{from,to:to2};}
else if(txListPeriode==='bulan'){from=new Date(curYear,curMonth,1);const to2=new Date(curYear,curMonth+1,0);to2.setHours(23,59,59,999);return{from,to:to2};}
else if(txListPeriode==='tahun'){from=new Date(now.getFullYear()+(typeof txListYearOffset==='number'?txListYearOffset:0),0,1);const to2=new Date(now.getFullYear()+(typeof txListYearOffset==='number'?txListYearOffset:0),11,31);to2.setHours(23,59,59,999);return{from,to:to2};}
// S3090 FIX: new Date('YYYY-MM-DD') dibaca UTC (bukan lokal); di zona waktu di depan UTC (Jakarta UTC+7) transaksi pada tanggal 'dari' (00:00 lokal) jatuh sebelum from dan terbuang. Pakai T00:00:00 (lokal) agar simetris dgn 'to' dan getCachedTxDateMs.
else{const f=document.getElementById('txListFrom').value,t2=document.getElementById('txListTo').value;return{from:f?new Date(f+'T00:00:00'):new Date(0),to:t2?new Date(t2+'T23:59:59'):new Date(8640000000000000)};}
}
function setPeriode(p,el){
filterPeriode=p;if(p==='tahun')lapYearOffset=0;
// Fix (permintaan user: "slide bulan sebelum/sesudah di filter Laporan") —
// reset lapMonthOffset tiap chip "Bulan Ini" di-tap (termasuk RE-tap chip
// yang sama), supaya user yang sudah geser ‹ › ke bulan lampau lalu tap
// ulang "Bulan Ini" balik ke bulan berjalan, bukan nyangkut di offset lama.
// Chip lain (hari/minggu/tahun/selamanya/custom) tidak pakai lapMonthOffset
// sama sekali (lihat getRange() di bawah) jadi 0 dampak ke chip2 itu.
if(p==='bulan')lapMonthOffset=0;
document.querySelectorAll('#periodeChips .chip-btn').forEach(b=>b.classList.remove('active'));
if(el&&el.classList)el.classList.add('active');
document.getElementById('customRange').classList.toggle('u-dnone', p!=='custom');
document.getElementById('customRange').style.display='';
// lapMonthNav (‹ bulan ›) cuma relevan/aktif saat filterPeriode==='bulan' —
// chip lain (hari/minggu/tahun/selamanya/custom) punya rentang sendiri yang
// tidak digeser lewat lapMonthOffset, jadi navnya disembunyikan biar tidak
// menyesatkan user (pola sama toggle #customRange di atas).
const lapMonthNavEl=document.getElementById('lapMonthNav');
if(lapMonthNavEl)lapMonthNavEl.classList.toggle('u-dnone', p!=='bulan');
const lapYearNavEl=document.getElementById('lapYearNav');if(lapYearNavEl)lapYearNavEl.classList.toggle('u-dnone',p!=='tahun');
renderLaporan();
}
// changeLapMonth(dir) — tombol ‹ › panel filter Laporan (pola sama
// changeMonth()/changeTxListMonth() di atas, TAPI geser lapMonthOffset,
// BUKAN curMonth/curYear — lihat komentar lapMonthOffset di
// features-helpers-global-security.js kenapa harus state terpisah).
function changeLapMonth(dir){
lapMonthOffset+=dir;
renderLaporan();
}
function getRange(){
if(filterPeriode==='selamanya')return{from:new Date(0),to:new Date(8640000000000000)};
const now=new Date();now.setHours(23,59,59,999);let from;
// Fix (audit lanjutan S695, pola sama getTxListRange() di atas): chip
// hari/minggu/tahun panel Laporan punya bug SAMA PERSIS dgn chip "bulan"
// sebelum Fix 2 -- to=now (terpotong "hari ini"), bukan akhir periode.
// Disamakan jadi rentang PENUH periode, konsisten dgn chip "bulan" (S695)
// dan getTxListRange() (kartu Semua Transaksi) di atas.
if(filterPeriode==='hari'){from=new Date();from.setHours(0,0,0,0);const to2=new Date();to2.setHours(23,59,59,999);return{from,to:to2};}
else if(filterPeriode==='minggu'){from=new Date();from.setDate(from.getDate()-from.getDay());from.setHours(0,0,0,0);const to2=new Date(from);to2.setDate(to2.getDate()+6);to2.setHours(23,59,59,999);return{from,to:to2};}
else if(filterPeriode==='bulan'){
// Fix (permintaan user: "slide bulan sebelum/sesudah di filter Laporan") —
// SEBELUMNYA chip "Bulan Ini" selalu from=awal bulan berjalan, to=now
// (terpotong di HARI INI, bukan akhir bulan) -- jadi 0 cara melihat sisa
// hari bulan berjalan (kalau ditanggal ke depan, mis. cicilan tercatat
// akhir bulan) ATAU bulan lain sama sekali. Sekarang pakai lapMonthOffset
// (0=bulan berjalan, +-N=N bulan sesudah/sebelum) DAN kembalikan rentang
// PENUH 1 bulan (tanggal 1 s/d akhir bulan), bukan cuma s/d "now" --
// konsisten dgn getTxListRange() (txListPeriode==='bulan', tx-list-
// cashflow.js) yang sudah lebih dulu begini utk kartu "Semua Transaksi".
const base=new Date(now.getFullYear(),now.getMonth()+lapMonthOffset,1);
const to2=new Date(base.getFullYear(),base.getMonth()+1,0);to2.setHours(23,59,59,999);
return{from:base,to:to2};
}
else if(filterPeriode==='tahun'){from=new Date(now.getFullYear()+(typeof lapYearOffset==='number'?lapYearOffset:0),0,1);const to2=new Date(now.getFullYear()+(typeof lapYearOffset==='number'?lapYearOffset:0),11,31);to2.setHours(23,59,59,999);return{from,to:to2};}
else{const f=document.getElementById('fFrom').value,t2=document.getElementById('fTo').value;return{from:f?new Date(f+'T00:00:00'):new Date(0),to:t2?new Date(t2+'T23:59:59'):new Date(8640000000000000)};}
}
// KW perf fix lanjutan: computeCashflowForecast() dipanggil berulang di siklus render yang
// sama (FinanceIntelligence.cashflowSummary()/healthScore()/insights(), renderCashflowForecast(),
// ai-core.js) — tiap panggilan scan D.transactions dari nol walau datanya sama persis. Cache
// singleton (fungsi ini tanpa parameter), invalidate lewat hook yang sama dgn cache saldo akun
// (save()/renderPageContent(), lihat akun.js/features-helpers-global-security.js/modules-render.js).
let _cashflowForecastCache=undefined;
function invalidateCashflowForecastCache(){
_cashflowForecastCache=undefined;
}
// billingCycleRange(refDate, cycleStartDay) — Desain siklus tagihan
// (dikonfirmasi user, lanjutan CashflowProjSettings di file
// cashflow-projection-settings.js): tagihan yang jatuh tempo tgl 1–15
// tetap dihitung masuk siklus yang MULAI tgl 16 bulan SEBELUMNYA --
// kebiasaan tagihan yang periode pemakaiannya potong di tengah bulan
// (kartu kredit, listrik pascabayar, dst), bukan ikut kalender 1-akhir
// bulan begitu saja. `cycleStartDay` bisa diatur manual (default 16,
// dipaksa ke rentang 1-28 supaya tetap valid di bulan Februari) --
// sumbernya CashflowProjSettings.get().cycleStartDay, diteruskan lewat
// parameter di sini, TIDAK dibaca langsung dari D (fungsi ini tetap pure,
// 0 dependency ke D/DOM).
//
// Contoh (cycleStartDay=16): refDate 3 Sep -> {from:16 Agu, to:15 Sep}.
// refDate 20 Sep -> {from:16 Sep, to:15 Okt}.
function billingCycleRange(refDate,cycleStartDay){
const day=(typeof cycleStartDay==='number'&&cycleStartDay>=1&&cycleStartDay<=28)?cycleStartDay:16;
const d=refDate?new Date(refDate):new Date();
let start;
if(d.getDate()>=day){start=new Date(d.getFullYear(),d.getMonth(),day);}
else{start=new Date(d.getFullYear(),d.getMonth()-1,day);}
start.setHours(0,0,0,0);
const end=new Date(start.getFullYear(),start.getMonth()+1,day);
end.setDate(end.getDate()-1);
end.setHours(23,59,59,999);
return{from:start,to:end};
}
// computeCashflowForecast(opts) — S95 (lanjutan Sesi 93 Cash Flow
// Projection Foundation, docs/BATCH_PLAN.md): parameter `opts` BARU &
// OPSIONAL ({months, accountId, billWindowMode, cycleStartDay, from}) --
// 100% BACKWARD-COMPATIBLE. Dipanggil TANPA argumen (computeCashflowForecast(),
// pola lama, dipakai puluhan caller existing lewat app), perilakunya PERSIS
// SAMA seperti sebelum sesi ini SELAMA user belum pernah menyimpan
// CashflowProjSettings custom (defaultnya sengaja identik ke hardcode lama
// -- lihat komentar CASHFLOW_PROJ_SETTINGS_DEFAULT di file settings).
// Cache singleton (_cashflowForecastCache) TETAP HANYA dipakai jalur
// tanpa-argumen (opts===undefined) -- panggilan dgn opts eksplisit (dipakai
// panel "⚙️ Atur" utk pratinjau sebelum Simpan) SENGAJA selalu dihitung
// fresh, TIDAK ikut nyampah/menimpa cache singleton.
// Guard hitungKas (Sesi Normalisasi hitungKas T4+, lanjutan): transaksi
// "Catatan saja" (!isCashEffective(t), 0 pengaruh ke kas/saldo -- lihat
// hitungKasBadge di atas) TIDAK BOLEH ikut nge-hitung incAvg/expAvg di
// bawah -- sebelum guard ini, Perkiraan Pemasukan/Pengeluaran (Financial
// Forecast) & Proyeksi Saldo 30 Hari (cashflow-projection-presenter.js)
// SAMA-SAMA basi krn keduanya 100% reuse computeCashflowForecast() ini
// (via FinanceIntelligence.cashflowSummary(), lihat komentar file itu) --
// 1 titik guard di sini otomatis membersihkan turunan di 2 presenter itu
// sekaligus, TIDAK perlu sentuh 2 file presenter (keduanya 0 akses D
// langsung by design). Pola & alasan sama persis 5 titik hitungKas di
// modules-calc.js (lihat SESI-NORMALISASI-HITUNGKAS-DAN-AUDIT-FINAL-P1.md).
// T2 (temuan 2): pembagi rata-rata bulanan yang jujur. Jendela rata-rata = (months-1)
// bulan penuh + bulan berjalan yang baru berjalan sebagian (tgl 1 s.d. hari ini). Dulu
// total dibagi `months` utuh, jadi rata-rata selalu terlalu kecil (mis. tgl 4 = 3 bulan
// dibagi 3 padahal bulan ke-3 baru 4 hari). Sekarang pembagi = months-1 + porsi bulan
// berjalan yang sudah lewat, dengan lantai 1 (months=1 tetap /1, supaya awal bulan tidak
// meledak oleh pembagi mendekati 0). Pure, tanpa D/DOM.
function cfMonthDivisor(months,now){
const m=(Number.isFinite(months)&&months>=1)?months:1;
const n=now?new Date(now):new Date();
const dim=new Date(n.getFullYear(),n.getMonth()+1,0).getDate();
const frac=Math.min(1,Math.max(0,n.getDate()/dim));
return Math.max(1,(m-1)+frac);
}
function computeCashflowForecast(opts){
if(opts===undefined&&_cashflowForecastCache!==undefined)return _cashflowForecastCache;
const settings=(typeof CashflowProjSettings!=='undefined')?CashflowProjSettings.get():null;
const cfg=Object.assign({},settings,opts||{});
const avail=(typeof BudgetReko!=='undefined')?BudgetReko.monthsAvailable():0;
const months=cfg.months||((typeof BudgetReko!=='undefined')?BudgetReko.effectiveMonths():3);
const from=cfg.from||((typeof BudgetReko!=='undefined')?BudgetReko.rangeFrom():(()=>{const n=new Date();return new Date(n.getFullYear(),n.getMonth()-2,1);})());
const now=new Date();
// S2366: satu pass transaksi untuk rentang tanggal, hitungKas, akun, income,
// dan expense. Sebelumnya filter tanggal + filter akun + dua filter agregasi
// memindai array berulang. Urutan penjumlahan per jenis dan semua guard tetap sama.
const accountId=cfg.accountId;
const accFiltered=accountId&&accountId!=='semua';
let incTotal=0,expTotal=0,billPaidTotal=0;
for(const t of (D.transactions||[])){
const d=new Date(_txPerfDateMs(t));
if(!(d>=from&&d<=now&&isCashEffective(t))||(typeof isAliranKlienSafe==='function'&&isAliranKlienSafe(t)))continue;
if(accFiltered&&t.accountId!==accountId)continue;
if(t.type==='income')incTotal+=t.amount;
else if(t.type==='expense'){expTotal+=t.amount;if(t.billLinkId)billPaidTotal+=t.amount;}
}
// T-A: pencairan laba klien bukan transaksi akun -> hanya masuk forecast total (tanpa filter akun).
if(!accFiltered&&typeof pencairanKlienRentangSafe==='function'&&typeof _ymdLocal==='function')incTotal+=pencairanKlienRentangSafe(_ymdLocal(from),_ymdLocal(now));
const divisor=cfMonthDivisor(months,now);
const incAvg=incTotal/divisor;
const expAvg=expTotal/divisor;
// T3 (temuan 3): pembayaran tagihan (billLinkId) ikut di expAvg, lalu tagihan jatuh tempo
// dikurangkan lagi lewat billsDue = terhitung dobel. expAvgOperasional = pengeluaran di luar
// pembayaran tagihan; dipakai untuk `projected`. expAvg tetap total (dipakai tampilan lain).
const expAvgOperasional=(expTotal-billPaidTotal)/divisor;
// Langkah 2 (U-user-6): forecast total memakai saldo PRIBADI (fisik - dana klien tertahan), sama dgn incAvg yg sudah basis pribadi.
// Filter per akun tetap FISIK (mutasi akun, I-01). saldoFisik/danaKlienTertahan = info pembanding (aditif).
const saldoFisik=(accFiltered&&typeof recalcAccBalance==='function')?recalcAccBalance(accountId):totalSaldoAkun();
const saldoNow=(accFiltered||typeof saldoPribadiSafe!=='function')?saldoFisik:saldoPribadiSafe();
const danaKlienTertahan=saldoFisik-saldoNow;
// Mode jendela tagihan (cfg.billWindowMode): '30hari' (default, PERSIS
// perilaku lama) | 'kalender' (sisa bulan kalender berjalan, now s.d.
// akhir bulan) | 'siklus' (billingCycleRange() di atas, cycleStartDay
// dari cfg -- tetap dipotong mulai `now`, bukan dari awal siklus, supaya
// tagihan yang SUDAH lewat di siklus berjalan tidak ikut kehitung dobel
// sbg "akan datang").
const billWindowMode=cfg.billWindowMode||'30hari';
let billRangeTo;
if(billWindowMode==='kalender'){
const to=new Date(now.getFullYear(),now.getMonth()+1,0);to.setHours(23,59,59,999);
billRangeTo=to;
}else if(billWindowMode==='siklus'){
billRangeTo=billingCycleRange(now,cfg.cycleStartDay).to;
}else{
const in30=new Date(now);in30.setDate(in30.getDate()+30);
billRangeTo=in30;
}
let upcoming=(D.bills||[]).filter(b=>{const d=new Date(b.nextDue);return d>=now&&d<=billRangeTo;});
if(accFiltered)upcoming=upcoming.filter(b=>!b.accountId||b.accountId===accountId);
const billsDue=upcoming.reduce((s,b)=>s+b.amount,0);
const projected=saldoNow+incAvg-expAvgOperasional-billsDue;
const result={incAvg,expAvg,expAvgOperasional,divisor,saldoNow,saldoFisik,danaKlienTertahan,billsDue,upcoming,projected,months,avail};
if(opts===undefined)_cashflowForecastCache=result;
return result;
}
const KEU_TAB_ORDER=['kelola','tagihan','budget','utangpiutang','asetproyek','laporan','akun'];
// S679 (rekomendasi #4 audit S677): breadcrumb utk 6 tab utama, pola SAMA
// PERSIS dgn *_SUBTAB_LABEL/*BreadcrumbSub yg sudah ada di sub-tab
// Laporan/Kelola (lihat setLaporanTab/setKelolaTab di bawah).
const KEU_TAB_LABEL={kelola:'Kelola',tagihan:'Tagihan & Cicilan',budget:'Budget',utangpiutang:'Piutang & Utang',asetproyek:'Aset & Proyek',laporan:'Laporan',akun:'Akun'};
function setKeuanganTab(t,el){
if(!KEU_TAB_ORDER.includes(t))t='kelola';
// S3104 (P1 navigasi ringkas): `t` = satu-satunya sumber kebenaran. Bar atas
// kini 4 tombol utama (data-prime); tombol aktif di-resolve dari `t`, BUKAN
// dari `el`/indeks, jadi semua pemanggil lama (FinCoach, goToList, hub
// Beranda) tetap benar tanpa diubah. State disimpan di dataset agar
// getActivePageTab() (modules-render-b.js) tetap bisa membaca kunci tab.
const _keuPage=document.getElementById('page-keuangan');
if(_keuPage&&_keuPage.dataset)_keuPage.dataset.activeKeuTab=t;
// BUGFIX (audit bug serupa S619 -- lihat dismissAllToasts() di
// modules/shared/format-tema.js): toast basi bisa nyangkut menutupi tombol
// di sub-tab baru begitu user ganti sub-tab Keuangan. Pola sama persis dgn
// setAsetTab(), lihat CHANGELOG-S620.md.
if(typeof dismissAllToasts==='function')dismissAllToasts();
const keuTabBtns=document.querySelectorAll('#page-keuangan .cn-tab');
keuTabBtns.forEach(b=>b.classList.remove('active'));
const _activeBtn=keuPrimaryBtnFor(t);
if(_activeBtn) _activeBtn.classList.add('active');
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
const keuBc=document.getElementById('keuanganBreadcrumbSub');
if(keuBc)keuBc.textContent=KEU_TAB_LABEL[t]||t;
document.getElementById('keuanganTab-kelola').classList.toggle('u-dnone', t!=='kelola');
document.getElementById('keuanganTab-kelola').style.display='';
document.getElementById('keuanganTab-tagihan').classList.toggle('u-dnone', t!=='tagihan');
document.getElementById('keuanganTab-tagihan').style.display='';
document.getElementById('keuanganTab-budget').classList.toggle('u-dnone', t!=='budget');
document.getElementById('keuanganTab-budget').style.display='';
document.getElementById('keuanganTab-utangpiutang').classList.toggle('u-dnone', t!=='utangpiutang');
document.getElementById('keuanganTab-utangpiutang').style.display='';
document.getElementById('keuanganTab-asetproyek').classList.toggle('u-dnone', t!=='asetproyek');
document.getElementById('keuanganTab-asetproyek').style.display='';
document.getElementById('keuanganTab-laporan').classList.toggle('u-dnone', t!=='laporan');
document.getElementById('keuanganTab-laporan').style.display='';
// BUGFIX (audit "tombol 🏦 Akun di tab Keuangan tidak respon", laporan
// user): tombol "🏦 Akun" (data-args=["akun"]) sudah ada di HTML sejak
// awal, tapi panel #keuanganTab-akun & pemanggilan render-nya TIDAK PERNAH
// ditambahkan ke sini -- akibatnya panel itu permanen ketutup class
// u-dnone (default di HTML) berapa kali pun tombolnya ditap, kelihatan
// persis seperti tombol "mati". Fix: toggle panel sama seperti tab lain +
// panggil renderAccGrid() (modules-render.js) yang memang sudah ada &
// dipakai listener onchange filter di panel ini, cuma belum pernah
// dipanggil saat tab-nya dibuka pertama kali.
document.getElementById('keuanganTab-akun').classList.toggle('u-dnone', t!=='akun');
document.getElementById('keuanganTab-akun').style.display='';
if(_keuPage&&_keuPage.dataset)_keuPage.dataset.keuHub='0';
keuSyncPrimaryTabs(t);
if(t==='tagihan'||t==='utangpiutang')_keuLastTagihan=t;
if(t==='kelola'){populateKeuFilters();loadKeuFilterPrefsIntoDOM();renderKeuangan();}
if(t==='tagihan'){renderBillList();}
if(t==='budget'){renderBudgets();if(typeof BudgetReko!=='undefined')BudgetReko.init();}
if(t==='utangpiutang'){if(typeof Piutang!=='undefined')Piutang.renderList();if(typeof Debt!=='undefined')Debt.renderList();}
if(t==='akun'){if(typeof renderAccGrid==='function')renderAccGrid();}
if(t==='asetproyek'){
if(typeof Pensiun!=='undefined')Pensiun.render();
// Sesi 13 Tahap 1b: Renov (modules/home/renovasi.js) sekarang lazy-load --
// kalau belum ke-load, muat dulu lewat ensureRenov() (index.html, pola sama
// dgn ensureTesseract() dkk), baru render begitu selesai. Pensiun/SewaKios
// TIDAK terpengaruh (masih dari bundle, render sinkron seperti sebelumnya).
if(typeof Renov!=='undefined'){Renov.render();}
else if(typeof ensureRenov==='function'){
ensureRenov().then(function(){if(typeof Renov!=='undefined')Renov.render();}).catch(function(e){
console.error('[Renov] Gagal lazy-load modules/home/renovasi.js:',e);
if(typeof window.__moduleLoadFail==='function')window.__moduleLoadFail('modules/home/renovasi.js');
});
}
if(typeof SewaKios!=='undefined'){SewaKios.render();}
else if(typeof ensureSewaKios==='function'){
ensureSewaKios().then(function(){if(typeof SewaKios!=='undefined')SewaKios.render();}).catch(function(e){
console.error('[SewaKios] Gagal lazy-load modules/business/sewakios.js:',e);
if(typeof window.__moduleLoadFail==='function')window.__moduleLoadFail('modules/business/sewakios.js');
});
}
}
if(t==='laporan'){populateCatFilter();populateAccFilters();(typeof kwRenderScope==='function'?kwRenderScope:function(f){return f();})(function(){renderLaporan();renderKeuangan();});}
}

// 2026-07-17: split tab 📊 Laporan jadi 3 sub-tab (Ringkasan / Arus Kas &
// Kategori / Transaksi & Export) — pola SAMA PERSIS dgn setAsetTab (aset.js),
// murni toggle DOM, tidak ada logic baru. renderLaporan() (dipanggil sekali
// saat masuk tab Laporan di atas) tetap mengisi semua kartu di ketiga
// sub-tab sekaligus, terlepas dari sub-tab mana yang lagi aktif.
// SESI 498 (Tab "Dana Titipan" Terpadu, Sesi A) — tambah sub-tab ke-4
// 'titipan', pola SAMA PERSIS 3 sub-tab lama di atas (murni toggle DOM,
// 0 logic baru). Konten sub-tab ini diisi DanaTitipanPortfolioPresenter.
// renderInto('danaTitipanTabList'), dipanggil dari renderLaporan() sama
// seperti ketiga sub-tab lain (semua sub-tab tetap diisi sekaligus,
// terlepas mana yang aktif — konsisten pola existing).
const LAPORAN_SUBTAB_ORDER=['ringkasan','aruskas','transaksi','titipan'];
const LAPORAN_SUBTAB_LABEL={ringkasan:'Ringkasan',aruskas:'Arus Kas & Kategori',transaksi:'Transaksi & Export',titipan:'Dana Titipan'};
function setLaporanTab(t,el){
// BUGFIX (audit bug serupa S619): lihat komentar dismissAllToasts() di
// setKeuanganTab() di atas / modules/shared/format-tema.js.
if(typeof dismissAllToasts==='function')dismissAllToasts();
const lapSubtabBtns=document.querySelectorAll('#keuanganTab-laporan .lap-subtab');
lapSubtabBtns.forEach(b=>b.classList.remove('active'));
let _activeBtn=el;
if(el) el.classList.add('active');
else { const idx=LAPORAN_SUBTAB_ORDER.indexOf(t); const btn=lapSubtabBtns[idx>=0?idx:0]; if(btn){btn.classList.add('active');_activeBtn=btn;} }
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
document.getElementById('laporanTab-ringkasan').classList.toggle('u-dnone', t!=='ringkasan');
document.getElementById('laporanTab-ringkasan').style.display='';
document.getElementById('laporanTab-aruskas').classList.toggle('u-dnone', t!=='aruskas');
document.getElementById('laporanTab-aruskas').style.display='';
document.getElementById('laporanTab-transaksi').classList.toggle('u-dnone', t!=='transaksi');
document.getElementById('laporanTab-transaksi').style.display='';
const titipanTabEl=document.getElementById('laporanTab-titipan');
if(titipanTabEl){ titipanTabEl.classList.toggle('u-dnone', t!=='titipan'); titipanTabEl.style.display=''; }
// S3366 PERF: renderLaporan() melewati sub-tab Dana Titipan saat tersembunyi, jadi isinya diisi di sini
// begitu pane ditampilkan (selalu render ulang = selalu segar; sebelumnya diisi sekaligus bersama Laporan).
// Pane tidak ada di DOM = tidak render (sama seperti guard `if (!el) return` di renderInto).
if(t==='titipan'&&titipanTabEl&&typeof DanaTitipanPortfolioPresenter!=='undefined'&&typeof DanaTitipanPortfolioPresenter.renderInto==='function'){
const _renderTitipan=function(){DanaTitipanPortfolioPresenter.renderInto('danaTitipanTabList');};
if(typeof kwRenderScope==='function')kwRenderScope(_renderTitipan);else _renderTitipan();
}
const lapBc=document.getElementById('laporanBreadcrumbSub');
if(lapBc)lapBc.textContent=LAPORAN_SUBTAB_LABEL[t]||t;
}

// 2026-07-17 (bagian ke-3): split tab 💰 Kelola jadi 3 sub-tab (Ringkasan /
// Transaksi / Kelola Data) — pola SAMA PERSIS dgn setLaporanTab/setAsetTab
// di atas, murni toggle DOM. renderKeuangan() (dipanggil sekali saat masuk
// tab Kelola) tetap mengisi semua kartu di ketiga sub-tab sekaligus,
// terlepas dari sub-tab mana yang lagi aktif.
const KELOLA_SUBTAB_ORDER=['ringkasan','transaksi','pengaturan'];
const KELOLA_SUBTAB_LABEL={ringkasan:'Ringkasan',transaksi:'Transaksi',pengaturan:'Kelola Data'};

// ---------------------------------------------------------------------------
// S3104 P1 — navigasi Uang ringkas: 7 tab -> 4 tab utama (Ringkasan |
// Transaksi | Tagihan & Utang | Lainnya). MURNI lapisan navigasi: 7 panel
// #keuanganTab-* & kunci setKeuanganTab/setKelolaTab TIDAK berubah kontraknya.
// ---------------------------------------------------------------------------
const KEU_MORE_LABEL={budget:'Anggaran',laporan:'Laporan',akun:'Akun',asetproyek:'Aset & Proyek',pengaturan:'Kelola Data'};
let _keuLastTagihan='tagihan';
function _keuActiveTab(){
const pg=document.getElementById('page-keuangan');
const v=pg&&pg.dataset&&pg.dataset.activeKeuTab;
return v||'kelola';
}
function _keuActiveKelolaSub(){
try{
const b=document.querySelector('#keuanganTab-kelola .kel-subtab.active');
if(b){const a=JSON.parse(b.getAttribute('data-args')||'[]');if(a&&KELOLA_SUBTAB_ORDER.includes(a[0]))return a[0];}
}catch(e){void e;}
return 'ringkasan';
}
function keuPrimaryOf(t,sub){
if(t==='kelola'){if(sub==='transaksi')return 'transaksi';if(sub==='pengaturan')return 'lainnya';return 'ringkasan';}
if(t==='tagihan'||t==='utangpiutang')return 'tagihan';
return 'lainnya';
}
function keuPrimaryBtnFor(t){
const p=keuPrimaryOf(t,_keuActiveKelolaSub());
return document.querySelector('#page-keuangan .cn-tab[data-prime="'+p+'"]');
}
function keuSyncPrimaryTabs(t){
if(!t)t=_keuActiveTab();
const sub=_keuActiveKelolaSub();
const p=t==='lainnya'?'lainnya':keuPrimaryOf(t,sub);
document.querySelectorAll('#page-keuangan .cn-tab').forEach(b=>{
const on=b.getAttribute('data-prime')===p;
b.classList.toggle('active',on);
if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
});
const hub=document.getElementById('keuMoreHub');
if(hub)hub.classList.toggle('u-dnone',t!=='lainnya');
const back=document.getElementById('keuMoreBack');
if(back)back.classList.toggle('u-dnone',!(p==='lainnya'&&t!=='lainnya'));
const bc=document.getElementById('keuanganBreadcrumbSub');
if(bc){
if(t==='lainnya')bc.textContent='Lainnya';
else if(p==='lainnya')bc.textContent='Lainnya › '+(KEU_MORE_LABEL[t==='kelola'?'pengaturan':t]||KEU_TAB_LABEL[t]||t);
else bc.textContent=KEU_TAB_LABEL[t]||t;
}
}
function keuShowMore(){
if(typeof dismissAllToasts==='function')dismissAllToasts();
KEU_TAB_ORDER.forEach(function(k){const e=document.getElementById('keuanganTab-'+k);if(e){e.classList.add('u-dnone');e.style.display='';}});
const pg=document.getElementById('page-keuangan');
if(pg&&pg.dataset){pg.dataset.keuHub='1';pg.dataset.activeKeuTab='lainnya';}
keuSyncPrimaryTabs('lainnya');
}
function keuPrimaryTab(p){
if(p==='ringkasan'||p==='transaksi'){setKeuanganTab('kelola');setKelolaTab(p);return;}
if(p==='tagihan'){setKeuanganTab(_keuLastTagihan==='utangpiutang'?'utangpiutang':'tagihan');return;}
keuShowMore();
}
function keuOpenMore(k){
if(k==='pengaturan'){setKeuanganTab('kelola');setKelolaTab('pengaturan');return;}
setKeuanganTab(k);
}
function setKelolaTab(t,el){
// BUGFIX (audit bug serupa S619): lihat komentar dismissAllToasts() di
// setKeuanganTab() di atas / modules/shared/format-tema.js.
if(typeof dismissAllToasts==='function')dismissAllToasts();
const kelSubtabBtns=document.querySelectorAll('#keuanganTab-kelola .kel-subtab');
kelSubtabBtns.forEach(b=>b.classList.remove('active'));
let _activeBtn=el;
if(el) el.classList.add('active');
else { const idx=KELOLA_SUBTAB_ORDER.indexOf(t); const btn=kelSubtabBtns[idx>=0?idx:0]; if(btn){btn.classList.add('active');_activeBtn=btn;} }
if(typeof scrollTabBarIntoView==='function') scrollTabBarIntoView(_activeBtn);
document.getElementById('kelolaTab-ringkasan').classList.toggle('u-dnone', t!=='ringkasan');
document.getElementById('kelolaTab-ringkasan').style.display='';
document.getElementById('kelolaTab-transaksi').classList.toggle('u-dnone', t!=='transaksi');
document.getElementById('kelolaTab-transaksi').style.display='';
document.getElementById('kelolaTab-pengaturan').classList.toggle('u-dnone', t!=='pengaturan');
document.getElementById('kelolaTab-pengaturan').style.display='';
const kelBc=document.getElementById('kelolaBreadcrumbSub');
if(kelBc)kelBc.textContent=KELOLA_SUBTAB_LABEL[t]||t;
keuSyncPrimaryTabs(null);
}

// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 5/6: fungsi prediktif domain FINANCE.
// Lihat RENCANA-SESI-RINGKAS.md untuk peta 6 sesi. "Inventory" (baris §4
// dokumen) SENGAJA DI-SKIP sesi ini (keputusan eksplisit: dikerjakan
// Finance/Asset/Vehicle dulu) — TIDAK ada stockPrediction/deadStockDetector/
// restockRecommendation di sini atau di modul manapun sesi ini.
//
// Ketiga fungsi di bawah SENGAJA tidak menduplikasi computeCashflowForecast()
// di atas (rata-rata income/expense N bulan terakhir dari BudgetReko, kalau
// ada) — mereka MEMBUNGKUS hasilnya jadi proyeksi bulan-demi-bulan ke DEPAN.
// Rule-based & gratis (rata-rata historis flat, bukan panggilan AI/ML),
// konsisten dgn gaya estimateKmPerDay/estimateRpPerKm (vehicle-core.js).
// PURE/read-only — TIDAK PERNAH memanggil save() atau menulis ke D. Belum
// ada UI/tombol baru, belum ada wiring otomatis (itu tugas Sesi 6).
// ---------------------------------------------------------------------------

// _predictMonthlySeries(startAmount, monthsAhead) — helper internal: bangun
// array {month:'YYYY-MM', amount} unt N bulan ke depan (bulan berjalan+1..+N)
// dgn nilai flat (rata-rata historis diasumsikan konstan). Dipakai oleh
// predictIncome/predictExpense di bawah supaya bentuk outputnya konsisten.
function _predictMonthlySeries(amount,monthsAhead){
const out=[];
const now=new Date();
for(let i=1;i<=monthsAhead;i++){
const d=new Date(now.getFullYear(),now.getMonth()+i,1);
out.push({month:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),amount});
}
return out;
}

// predictIncome({monthsAhead}) — proyeksi pemasukan N bulan ke depan, dari
// rata-rata pemasukan historis (incAvg, computeCashflowForecast()). Balikin
// {ok:false} kalau computeCashflowForecast belum dimuat (guard urutan load).
function predictIncome({monthsAhead=3}={}){
if(typeof computeCashflowForecast!=='function')return{ok:false,reason:'computeCashflowForecast belum dimuat'};
const cf=computeCashflowForecast();
return{ok:true,monthlyAvg:cf.incAvg,basedOnMonths:cf.months,months:_predictMonthlySeries(cf.incAvg,monthsAhead)};
}

// predictExpense({monthsAhead}) — sama seperti predictIncome, tapi dari
// rata-rata pengeluaran historis (expAvg). billsDue (tagihan jatuh tempo
// 30 hari ke depan) TIDAK dimasukkan ke sini (itu bagian predictCashflow()
// di bawah, biar predictExpense murni cerminan pola pengeluaran historis).
function predictExpense({monthsAhead=3}={}){
if(typeof computeCashflowForecast!=='function')return{ok:false,reason:'computeCashflowForecast belum dimuat'};
const cf=computeCashflowForecast();
return{ok:true,monthlyAvg:cf.expAvg,basedOnMonths:cf.months,months:_predictMonthlySeries(cf.expAvg,monthsAhead)};
}

// predictCashflow({monthsAhead}) — proyeksi saldo akun bulan-demi-bulan ke
// depan: mulai dari saldoNow (computeCashflowForecast()), tiap bulan
// ditambah incAvg dikurang expAvg; billsDue (tagihan jatuh tempo 30 hari
// ke depan, sudah dihitung computeCashflowForecast()) dikurangkan HANYA di
// bulan pertama (sesuai jendela 30 hari-nya) supaya tidak dobel-hitung di
// bulan-bulan berikutnya.
function predictCashflow({monthsAhead=3}={}){
if(typeof computeCashflowForecast!=='function')return{ok:false,reason:'computeCashflowForecast belum dimuat'};
const cf=computeCashflowForecast();
const monthlyNet=cf.incAvg-cf.expAvg;
let saldo=cf.saldoNow;
const months=[];
const now=new Date();
for(let i=1;i<=monthsAhead;i++){
saldo+=monthlyNet;
if(i===1)saldo-=cf.billsDue;
const d=new Date(now.getFullYear(),now.getMonth()+i,1);
months.push({month:d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0'),income:cf.incAvg,expense:cf.expAvg,saldoProjected:saldo});
}
return{ok:true,saldoNow:cf.saldoNow,monthlyNet,billsDue:cf.billsDue,basedOnMonths:cf.months,months,projectedEnd:saldo};
}

// suggestEmergencyFundTarget({months}) — Sesi A1 (LANGKAH-SESI-IMPLEMENTASI.md
// Kelompok A, tidak ada dependency ke keputusan lain): fungsi MURNI, TIDAK
// menulis apa pun ke D (cuma menghitung & mengembalikan angka saran) — 100%
// reuse computeCashflowForecast() yang SUDAH ADA di atas (cf.expAvg =
// rata-rata pengeluaran bulanan historis, cf.months = basis jumlah bulan
// histori yang dipakai hitungan itu). Guard/return-shape mengikuti pola
// predictIncome()/predictExpense() persis di file ini ({ok:false,reason}
// kalau computeCashflowForecast belum dimuat).
//
// PENTING beda makna param `months` di sini vs predictIncome/predictExpense:
// di fungsi prediksi lain, `months`/`monthsAhead` = jumlah bulan PROYEKSI ke
// depan. Di sini `months` = MULTIPLIER dana darurat (mis. 6 = target 6x
// rata-rata pengeluaran bulanan, patokan umum dana darurat) -- default 6
// kalau tidak diisi atau diisi nilai tidak valid (<=0/bukan number).
//
// Sesi A2 (berikutnya) akan mengonsumsi targetAmount di sini utk dibandingkan
// vs D.targets tersimpan (isDanaDarurat) — SENGAJA 0 akses D di fungsi ini
// supaya tetap murni & gampang dites terisolasi (pola sama alasan komentar
// _financeOverspendCheck()/_financeLowBalanceCheck() di bawah, yang juga
// cuma terima angka jadi dari computeCashflowForecast(), tidak baca D dobel).
function suggestEmergencyFundTarget({months=6}={}){
if(typeof computeCashflowForecast!=='function')return{ok:false,reason:'computeCashflowForecast belum dimuat'};
const cf=computeCashflowForecast();
if(!cf.expAvg||cf.expAvg<=0)return{ok:false,reason:'data pengeluaran historis belum cukup'};
const multiplier=(typeof months==='number'&&months>0)?months:6;
const targetAmount=Math.round(cf.expAvg*multiplier);
return{ok:true,monthlyExpenseAvg:cf.expAvg,multiplier,targetAmount,basedOnMonths:cf.months};
}

// ---------------------------------------------------------------------------
// Smart Delivery Engine, Sesi 7: rule domain FINANCE pertama utk AIDecision
// (lihat RENCANA-SESI-RINGKAS.md — "Status nyata setelah Sesi 6": bus sudah
// hidup dari Sesi 6 tapi AIDecision.rules._rules masih kosong). Rule ini:
// "pengeluaran bulan berjalan > X% dari rata-rata pengeluaran computeCashflow-
// Forecast()". X BISA DIATUR user (bukan hardcode) lewat
// D.profile.aiFinanceOverspendThresholdPct, field baru di Pengaturan > 🤖 AI
// Asisten (default 150 = 1.5x rata-rata).
// TIDAK menduplikasi FinCoach (modules-calc.js) — FinCoach itu insight instan
// di Dashboard (tidak dipersist). Rule ini masuk decisionLog lewat
// AIDecision.decide() supaya muncul juga di AIService.dailyBriefing()/.simulate().
// Additive murni: TIDAK mengubah computeCashflowForecast/predict* di atas.
// ---------------------------------------------------------------------------
const AI_FINANCE_OVERSPEND_DEFAULT_PCT=150;

// getAIFinanceOverspendThreshold()/setAIFinanceOverspendThreshold(pct) —
// getter/setter D.profile.aiFinanceOverspendThresholdPct, dipakai field
// Pengaturan (renderSettings()/autoSaveProfile() di modules-render.js /
// profil-pengaturan.js) & rule di bawah. Minimum dipaksa 100 (di bawah itu
// rule akan selalu trigger begitu ada pengeluaran sama sekali).
function getAIFinanceOverspendThreshold(){
const v=D.profile&&D.profile.aiFinanceOverspendThresholdPct;
return(typeof v==='number'&&v>=100)?v:AI_FINANCE_OVERSPEND_DEFAULT_PCT;
}
function setAIFinanceOverspendThreshold(pct){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
const n=parseInt(pct,10);
D.profile.aiFinanceOverspendThresholdPct=(Number.isFinite(n)&&n>=100)?n:AI_FINANCE_OVERSPEND_DEFAULT_PCT;
return D.profile.aiFinanceOverspendThresholdPct;
}

// _financeOverspendCheck() — helper dipakai condition() & action() rule di
// bawah supaya angka yang dievaluasi & yang ditampilkan di message konsisten
// (satu sumber hitung, tidak dihitung ulang beda cara di 2 tempat).
function _financeOverspendCheck(){
if(typeof computeCashflowForecast!=='function')return{trigger:false};
const cf=computeCashflowForecast();
if(!cf.expAvg||cf.expAvg<=0)return{trigger:false};
const now=new Date();
const monthExpense=(D.transactions||[]).filter(t=>{
if(t.type!=='expense')return false;
const d=new Date(_txPerfDateMs(t));
return d.getFullYear()===now.getFullYear()&&d.getMonth()===now.getMonth();
}).reduce((s,t)=>s+t.amount,0);
const thresholdPct=getAIFinanceOverspendThreshold();
const pct=Math.round((monthExpense/cf.expAvg)*100);
return{trigger:pct>thresholdPct,monthExpense,expAvg:cf.expAvg,pct,thresholdPct};
}

// ---------------------------------------------------------------------------
// Rule kedua FINANCE (keputusan produk dikonfirmasi user): 'finance-low-balance'
// — saldo total akun (totalSaldoAkun(), akun.js) jatuh di bawah X kali
// rata-rata pengeluaran bulanan (computeCashflowForecast().expAvg). Ambang X
// (default 0.5) BISA DIATUR user (pola sama dgn getAIFinanceOverspendThreshold
// di atas / getAIDeliveryThinMarginThreshold Sesi 9) lewat
// D.profile.aiFinanceLowBalanceMultiplier, field baru di Pengaturan > 🤖 AI
// Asisten. _financeLowBalanceCheck() dipisah dari _financeOverspendCheck()
// krn beda sumber data (saldo akun, bukan pengeluaran bulan berjalan) —
// tidak menduplikasi hitungan yang sama.
// ---------------------------------------------------------------------------
const AI_FINANCE_LOW_BALANCE_DEFAULT_MULTIPLIER=0.5;

// getAIFinanceLowBalanceMultiplier()/setAIFinanceLowBalanceMultiplier(mult) —
// getter/setter D.profile.aiFinanceLowBalanceMultiplier, dipakai field
// Pengaturan (renderSettings()/autoSaveProfile()) & rule di bawah. Dijaga
// di rentang 0.1-2 (di luar itu rule jadi tidak berguna: <=0 selalu trigger,
// >2 nyaris tidak pernah trigger untuk kondisi wajar).
function getAIFinanceLowBalanceMultiplier(){
const v=D.profile&&D.profile.aiFinanceLowBalanceMultiplier;
return(typeof v==='number'&&v>=0.1&&v<=2)?v:AI_FINANCE_LOW_BALANCE_DEFAULT_MULTIPLIER;
}
function setAIFinanceLowBalanceMultiplier(mult){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
const n=parseFloat(mult);
D.profile.aiFinanceLowBalanceMultiplier=(Number.isFinite(n)&&n>=0.1&&n<=2)?n:AI_FINANCE_LOW_BALANCE_DEFAULT_MULTIPLIER;
return D.profile.aiFinanceLowBalanceMultiplier;
}

function _financeLowBalanceCheck(){
if(typeof totalSaldoAkun!=='function'||typeof computeCashflowForecast!=='function')return{trigger:false};
const cf=computeCashflowForecast();
if(!cf.expAvg||cf.expAvg<=0)return{trigger:false};
const saldo=(typeof saldoPribadiSafe==='function'?saldoPribadiSafe():totalSaldoAkun());
const multiplier=getAIFinanceLowBalanceMultiplier();
return{trigger:saldo<cf.expAvg*multiplier,saldo,expAvg:cf.expAvg,multiplier};
}

let _financeAIRulesRegistered=false;
// registerFinanceAIRules() — dipanggil sekali saat boot (init() di
// self-test.js, persis setelah AIService.wireEvents() — lihat komentar di
// sana). Idempotent lewat guard _financeAIRulesRegistered supaya aman kalau
// termanggil dobel. Return false (bukan throw) kalau AIDecision belum ada
// (mis. urutan load lain di test) — sama pola dgn guard fungsi lain di file
// ini (typeof computeCashflowForecast!=='function').
function registerFinanceAIRules(){
if(_financeAIRulesRegistered)return false;
if(typeof AIDecision==='undefined'||!AIDecision.rules||typeof AIDecision.rules.register!=='function')return false;
AIDecision.rules.register({
id:'finance-overspend-month',
category:'finance',
severity:'warning',
weight:5,
cooldownHours:24,
description:'Pengeluaran bulan berjalan melebihi ambang % dari rata-rata pengeluaran (computeCashflowForecast).',
condition:()=>_financeOverspendCheck().trigger,
action:()=>{
const c=_financeOverspendCheck();
const fmt=typeof fmtFull==='function'?fmtFull:(n=>'Rp '+Math.round(n||0).toLocaleString('id-ID'));
return{message:`Pengeluaran bulan ini sudah ${fmt(c.monthExpense)} (${c.pct}% dari rata-rata ${fmt(Math.round(c.expAvg))}/bulan, ambang ${c.thresholdPct}%).`};
},
});
AIDecision.rules.register({
id:'finance-low-balance',
category:'finance',
severity:'warning',
weight:4,
cooldownHours:24,
description:'Saldo total akun (totalSaldoAkun) di bawah X kali rata-rata pengeluaran bulanan (computeCashflowForecast().expAvg, X bisa diatur user).',
condition:()=>_financeLowBalanceCheck().trigger,
action:()=>{
const c=_financeLowBalanceCheck();
const fmt=typeof fmtFull==='function'?fmtFull:(n=>'Rp '+Math.round(n||0).toLocaleString('id-ID'));
return{message:`Saldo total akun cuma ${fmt(c.saldo)}, di bawah ${c.multiplier}x rata-rata pengeluaran bulanan (${fmt(Math.round(c.expAvg))}).`};
},
});
_financeAIRulesRegistered=true;
return true;
}
