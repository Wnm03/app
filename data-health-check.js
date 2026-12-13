// data-health-check.js — Cek integritas data lintas-domain (runDataHealthCheck): transaksi
// dengan akun/tanggal/jumlah tidak valid, ID duplikat, tagihan/aset/BBM dengan tautan akun atau
// kendaraan yang sudah dihapus, dll. Dipisah dari features-aiwidget-reminder-gdrive-search.js
// (Sesi 5 restrukturisasi folder, blok 2 — lihat AUDIT-STRUKTUR-FOLDER.md) murni pengelompokan
// ulang file, BUKAN perubahan perilaku. Taruh di /modules/shared karena baca lintas D.transactions/
// D.bills/D.assets/D.bbmLogs/D.vehicles/D.accounts.
//
// PERUBAHAN SESI INI (S268, audit ringan pra-migrasi bridge scan Keuangan->
// Stok — lihat NEXT_SESSION.md "Kandidat migrasi penuh"): tambah 1 cek warn
// baru "catalogId duplikat" di D.partsStock (baca-saja, 0 perubahan ke cek
// yang sudah ada). Rekomendasi lain hasil audit (audit 1-per-1 ke-9 file
// konsumen sync lain sebelum migrasi VehicleCatalog.getAll() penuh) SENGAJA
// belum dikerjakan sesi ini — di luar cakupan "paling ringan".
//
// PERUBAHAN SESI S580 (DL-Next-7, lihat DESIGN-LOCK-DL-NEXT-7-DATA-HEALTH-
// CHECK-OWNER-SOURCE.md & AUDIT-12-OWNER-RESOLVER-POST-DL-NEXT-6.md): fix
// false-positive warning "Pemilik Sumber Potongan tidak ditemukan" utk
// transaksi yang deductionOwnerId-nya valid dari SUMBER ASET tertaut
// (bukan acc.owners[] akun) -- gap sama persis pola DL-Next-1/DL-Next-6,
// ditemukan di consumer ke-2 (`data-health-check.js`) yang belum pernah
// diaudit di rantai Owner Resolver. Detail lihat blok
// `resolveOwnerDefaultForAccount` di bawah.

// Tampilan bertahap: grup PERINGATAN dgn kartu > DH_COLLAPSE_MIN diciutkan (semua kartu TETAP ada di DOM, hanya `hidden`).
// State buka/tutup di luar render supaya bertahan saat aksi perbaikan memanggil ulang runDataHealthCheck(); direset saat modal belum terbuka.
const DH_COLLAPSE_MIN=5;
// Batas kartu yg DIRENDER per grup PERINGATAN (hanya tampilan; nilai kembalian & hitungan ringkasan tetap lengkap). Error tidak pernah dibatasi.
const DH_GROUP_CAP=100;
// S19-D #40: tanggal LOKAL (toISOString = UTC, bisa mundur sehari di WIB).
function _dhLocalYmd(ms){const d=new Date(ms);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');}
let _dhOpenGroups=new Set();
let _dhGroupTitles=[];
function runDataHealthCheck(){
const issues=[];
const _dhL=x=>Array.isArray(x)?x.filter(e=>e!=null&&typeof e==='object'):[];
const accIds=new Set(_dhL(D.accounts).map(a=>a.id));
const vehIds=new Set(_dhL(D.vehicles).map(v=>v.id));
const txIds=new Set();
const dupTxIds=[];
_dhL(D.transactions).forEach(t=>{
if(txIds.has(t.id))dupTxIds.push(t.id); else txIds.add(t.id);
if(t.accountId && !accIds.has(t.accountId)){
issues.push({level:'error',title:'Transaksi dengan akun tidak valid',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) menunjuk ke akun yang sudah dihapus.`});
}
if(!t.amount || isNaN(t.amount) || t.amount<=0){
issues.push({level:'error',title:'Transaksi dengan jumlah tidak valid',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) punya jumlah kosong/0/negatif.`});
}else if(typeof t.amount!=='number'||!Number.isFinite(t.amount)){
// S19-D #39: Infinity atau string ("5000") lolos cek di atas tapi merusak penjumlahan saldo.
issues.push({level:'error',title:'Transaksi dengan jumlah bukan angka',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) punya jumlah ${typeof t.amount==='number'?'tak hingga (Infinity)':'berupa teks'}, bukan angka biasa.`});
}
if(!t.date || isNaN(new Date(t.date).getTime())){
issues.push({level:'error',title:'Transaksi dengan tanggal tidak valid',detail:`"${t.note||t.category||t.id}" punya tanggal kosong/rusak.`});
}
// PERUBAHAN SESI 402 (audit ringan, gap sama persis pola assetId Piutang/
// Utang di S401b): D.transactions[].assetId (dipilih via dropdown "Kaitkan
// ke Aset Multi-Owner" di modal Transaksi, lihat modules/finance/
// transaksi.js resolveTxAssetSplit()) bisa jadi orphan kalau asetnya sudah
// dihapus -- rincian pembagian ke pemilik (badge/preview "👥 N pemilik")
// otomatis "hilang" diam-diam (resolveTxAssetSplit balikin {ok:false},
// bukan crash), jadi user tidak pernah diberi tahu tautannya putus. Murni
// baca, sameId() sama persis cek assetId Piutang/Utang di atas (field ini
// juga dibaca lewat sameId() di resolveTxAssetSplit()), 0 perubahan ke cek
// lain.
if(t.assetId && !(D.assets||[]).some(a=>sameId(a.id,t.assetId))){
issues.push({level:'warn',title:'Transaksi tertaut ke Aset Multi-Owner yang sudah dihapus',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) masih menyimpan tautan ke aset multi-owner yang sudah dihapus -- rincian pembagian ke pemilik tidak lagi ditampilkan, cek/lepas tautannya di modal Transaksi.`});
}
// AUDIT sesi ini (menutup gap dari tests/data-health-check-tx-assetid-
// selflink-s559.test.js, ditulis follow-up patch akun-majoris-selflink-
// redundant/updateTxAssetWrapVisibility() tapi belum pernah diimplementasi
// di sini): transaksi LAMA yang kadung tersimpan SEBELUM patch itu bisa
// masih punya t.assetId yang menunjuk ke aset yang accountId-nya SAMA dgn
// accountId transaksi itu sendiri (self-link redundan -- akun pembayar
// sudah otomatis = akun aset, jadi tautan manual ke aset yang sama itu
// double/tidak perlu). Gap ini TIDAK kena cek orphan di atas (asetnya
// masih ada, cuma tautannya redundan) -- murni baca, 0 auto-repair, guard
// `_linkedAsset &&` (skip kalau assetId orphan, sudah ditangani cek di
// atas) dan `t.accountId &&` (skip kalau transaksi tanpa accountId).
if(t.assetId){
const _linkedAsset=(D.assets||[]).find(a=>sameId(a.id,t.assetId));
if(_linkedAsset&&t.accountId&&sameId(_linkedAsset.accountId,t.accountId)){
issues.push({level:'warn',title:'Transaksi tertaut ke Aset Multi-Owner yang redundan (menautkan diri sendiri)',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) menautkan diri ke aset multi-owner "${escapeHtml(_linkedAsset.name||_linkedAsset.id)}" yang accountId-nya sama dengan akun transaksi ini sendiri -- tautan ini redundan (akun pembayar sudah otomatis jadi akun aset ini, 0 rincian pembagian tambahan yang perlu). Cek/lepas tautannya di modal Transaksi.`});
}
}
// PERUBAHAN SESI S574-E (lanjutan S574-A..D, lihat
// AUDIT-S574-PEMILIK-SUMBER-POTONGAN.md §5/§9 Tahap 6): orphan check utk
// `t.deductionOwnerId` (dipilih via dropdown "Pemilik Sumber Potongan" di
// modal Transaksi, cuma tampil kalau akun-nya multi-owner -- lihat
// modules/finance/transaksi.js/akun.js). Field ini murni TAG/metadata
// (siapa penanggung), TIDAK pernah masuk rumus saldo (recalcAccBalance()
// tetap 100% dari accountId, agnostik siapa pemiliknya) -- jadi cek ini
// MURNI BACA, 0 auto-repair/auto-delete, sama disiplin semua cek orphan
// lain di file ini. Transaksi lama tanpa deductionOwnerId (mayoritas,
// akun single-owner atau transaksi sebelum fitur ini ada) -> blok ini
// di-skip sepenuhnya (`if(t.deductionOwnerId)`), TETAP dianggap VALID,
// bukan error.
// S3293: talangan Dana Titipan (tx-renov.js: deductionOwnerId=titipanLinkId=pemilik titipan) memang dibayar dari akun SENDIRI -> pemilik potongan bukan pemilik akun itu by design, bukan data salah.
if(t.deductionOwnerId&&!(t.titipanTalangan===true&&t.titipanLinkId!=null&&sameId(t.titipanLinkId,t.deductionOwnerId))){
const dOwnerAcc=_dhL(D.accounts).find(a=>sameId(a.id,t.accountId));
if(!dOwnerAcc){
// B. account tidak ditemukan -- t.accountId sendiri sudah ditandai error
// oleh cek "Transaksi dengan akun tidak valid" di atas; di sini cukup
// tandai tambahan bahwa tautan Pemilik Sumber Potongan-nya jadi tidak
// bisa diverifikasi sama sekali (akun sudah tidak ada, owners[]-nya pun
// ikut hilang).
issues.push({level:'warn',title:'Pemilik Sumber Potongan tidak bisa diverifikasi (akun tidak valid)',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) menyimpan Pemilik Sumber Potongan, tapi akun transaksi ini sudah dihapus -- tautan pemiliknya tidak lagi bisa dicek. Cek/lepas tautan akun transaksi ini di modal Transaksi.`});
}else{
// DL-Next-7 (S580, lihat DESIGN-LOCK-DL-NEXT-7-DATA-HEALTH-CHECK-OWNER-
// SOURCE.md, lanjutan pola source-mismatch DL-Next-1/DL-Next-6): basis
// owners diganti dari `dOwnerAcc.owners||[]` (BUTA aset tertaut) ke
// resolveOwnerDefaultForAccount(t.accountId) -- SUMBER SAMA PERSIS yang
// dipakai guard _saveTxInner() (S578) & badge riwayat (DL-Next-6). Guard
// `typeof` dipertahankan: kalau fungsi belum termuat (mis. test harness
// yang isolasi per-file), fallback ke `dOwnerAcc.owners||[]` lama -- 0
// perubahan perilaku utk kasus itu, 0 crash. `D` tetap dibaca global
// (dependency injection di luar cakupan DL-Next-7, lihat Design Lock §1).
let dOwnerList=dOwnerAcc.owners||[];
let ownerSource='account';
if(typeof resolveOwnerDefaultForAccount==='function'){
const resolved=resolveOwnerDefaultForAccount(t.accountId);
if(resolved&&resolved.ok&&resolved.owners.length>0){
dOwnerList=resolved.owners;
ownerSource=resolved.source;
}
}
const isOwnerOfThisAcc=dOwnerList.some(o=>sameId(o.ownerId,t.deductionOwnerId));
if(!isOwnerOfThisAcc){
// Bedakan C (owner valid tapi di akun LAIN) vs A (owner tidak ditemukan
// sama sekali di manapun) -- murni untuk pesan yang lebih jelas ke user,
// 0 perbedaan level/severity/perbaikan otomatis antara keduanya.
//
// DL-Next-8 (S581, lihat DESIGN-LOCK-DL-NEXT-8-DATA-HEALTH-CHECK-OTHER-
// ACC-SOURCE.md, lanjutan pola source-mismatch DL-Next-1/6/7): basis per
// akun lain diganti dari `a.owners||[]` (BUTA aset tertaut akun itu) ke
// resolveOwnerDefaultForAccount(a.id) -- sumber sama persis yang dipakai
// cabang utama (DL-Next-7). Guard `typeof` + fallback ke `a.owners||[]`
// lama dipertahankan (0 crash kalau fungsi belum termuat). Wording pesan
// kasus C TIDAK berubah (sudah cukup akurat generik).
const existsOnOtherAcc=_dhL(D.accounts).some(a=>{
if(sameId(a.id,dOwnerAcc.id))return false;
let otherOwners=a.owners||[];
if(typeof resolveOwnerDefaultForAccount==='function'){
const r=resolveOwnerDefaultForAccount(a.id);
if(r&&r.ok&&r.owners.length>0)otherOwners=r.owners;
}
return otherOwners.some(o=>sameId(o.ownerId,t.deductionOwnerId));
});
if(existsOnOtherAcc){
issues.push({level:'warn',title:'Pemilik Sumber Potongan bukan pemilik akun transaksi ini',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) menyimpan Pemilik Sumber Potongan yang valid secara global, tapi bukan salah satu pemilik akun "${escapeHtml(dOwnerAcc.name||dOwnerAcc.id)}" yang dipakai transaksi ini (kemungkinan porsi kepemilikan akun diubah setelah transaksi dibuat). Cek ulang di modal Transaksi.`});
}else if(ownerSource==='asset'){
// DL-Next-7 pesan BARU: sumbernya aset multi-owner tertaut, BUKAN
// `acc.owners[]` -- wording lama ("dihapus dari akun X") keliru di sini
// karena akun ini sendiri memang tidak pernah punya owners[] manual.
const linkedAsset=(D.assets||[]).find(a=>sameId(a.accountId,dOwnerAcc.id));
issues.push({level:'warn',title:'Pemilik Sumber Potongan tidak ditemukan',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) menyimpan Pemilik Sumber Potongan yang sudah tidak ada lagi di aset multi-owner tertaut "${escapeHtml((linkedAsset&&(linkedAsset.name||linkedAsset.id))||dOwnerAcc.name||dOwnerAcc.id)}" (kemungkinan porsi kepemilikan aset diubah setelah transaksi dibuat). Cek ulang di modal Transaksi.`});
}else{
issues.push({level:'warn',title:'Pemilik Sumber Potongan tidak ditemukan',detail:`"${t.note||t.category||t.id}" (${t.date||'?'}) menyimpan Pemilik Sumber Potongan yang sudah tidak ada lagi (kemungkinan owner dihapus dari akun "${escapeHtml(dOwnerAcc.name||dOwnerAcc.id)}" setelah transaksi dibuat). Cek ulang di modal Transaksi.`});
}
}
}
}
});
if(dupTxIds.length){
issues.push({level:'error',title:'ID transaksi duplikat',detail:`${dupTxIds.length} transaksi punya ID yang sama (bisa bikin data ganda/salah hitung). ID: ${[...new Set(dupTxIds)].slice(0,5).join(', ')}${dupTxIds.length>5?'...':''}`});
}
// PERUBAHAN SESI INI (rekomendasi audit fitur Shop): cek ID produk duplikat di
// D.products, pola sama persis dgn dupTxIds di atas (transaksi). Ini gap yang
// belum ada sebelumnya -- D.products cuma dicek stok minus & orphan link dari
// D.cobek, belum pernah dicek ID dobel. Risiko rendah (ProductRepository SSOT
// sudah guard create via uid()), tapi jalur import (CSV/Excel/JSON) belum tentu
// selalu lewat SSOT itu -- cek ini murni baca, 0 auto-repair, safety-net kalau
// ada ID dobel lolos dari jalur manapun.
const prodIdSeen=new Set();
const dupProductIds=[];
(D.products||[]).forEach(p=>{
if(prodIdSeen.has(p.id))dupProductIds.push(p.id); else prodIdSeen.add(p.id);
});
if(dupProductIds.length){
issues.push({level:'error',title:'ID produk duplikat',detail:`${dupProductIds.length} produk di etalase Shop punya ID yang sama (bisa bikin stok/harga salah hitung). ID: ${[...new Set(dupProductIds)].slice(0,5).join(', ')}${dupProductIds.length>5?'...':''}`});
}
_dhL(D.bills).forEach(b=>{
if(b.accountId && !accIds.has(b.accountId)){
issues.push({level:'warn',title:'Tagihan dengan akun tidak valid',detail:`"${escapeHtml(b.name)}" menunjuk ke akun yang sudah dihapus.`});
}
});
(D.assets||[]).forEach(a=>{
if(a.accountId && !accIds.has(a.accountId)){
issues.push({level:'warn',title:'Aset dengan akun tautan tidak valid',detail:`"${escapeHtml(a.name)}" ditautkan ke akun yang sudah dihapus — akun tautan otomatis dianggap kosong, cek/lepas tautannya di modal Aset.`});
}
// PERUBAHAN SESI B6 (gap sama persis cek accountId di atas, follow-up B1-B5
// Aset<->Investasi bridge): a.investmentId (dropdown "🔗 Hubungkan ke Holding
// Investasi", B1) bisa jadi ORPHAN kalau holding-nya sudah dihapus dari Investasi
// -- baris bridge "🔗 Terhubung ke Investasi" (B3) & read-only Atur Porsi (B2a/B2b)
// otomatis fallback ke perilaku lama (Aset._resolveLinkedInvestment() balikin null,
// 0 crash), tapi user tidak pernah diberi tahu tautannya putus. Murni baca
// (sameId(), pola sama cek assetId orphan Transaksi/Piutang/Utang di atas), 0
// perubahan ke cek lain.
if(a.investmentId && !(D.investments||[]).some(h=>sameId(h.id,a.investmentId))){
// PERUBAHAN SESI B8 (update teks, konsekuensi dari fix Aset.totalValue() --
// lihat komentar Opsi A di aset.js): SEBELUM B8, field investmentId orphan
// cuma bikin baris bridge UI hilang (tampilan doang). SESUDAH B8, Aset.
// totalValue()/asetZakatable EXCLUDE aset SELAMA `a.investmentId` masih
// terisi -- TIDAK dicek dulu apa holding-nya masih ada -- jadi aset orphan
// begini nilainya SEKARANG juga hilang sementara dari Kekayaan Bersih/Zakat
// Maal, bukan cuma dari baris bridge UI. Teks diupdate supaya user tahu
// dampaknya lebih besar dari sebelumnya -- level tetap 'warn' (bukan
// 'error'), sama pola cek accountId orphan Aset di atas yg juga level warn.
// PERUBAHAN SESI B11 (QoL #5 dari rencana B1-B10, ide user): tambah field
// `assetId` di issue -- BUKAN render tombol di sini (file ini murni logic/
// data, 0 HTML/DOM). Konsumen render list (di luar cakupan patch ini, lihat
// FIX-B11 md) bisa reuse dispatcher data-action="openAssetModal" data-args=
// "[assetId]" yang SUDAH ADA (pola sama persis baris list Aset di aset.js)
// utk bikin tombol "Buka Aset" langsung dari saran ini, tanpa user cari
// manual. 0 perubahan ke title/detail/level issue yang sudah ada.
issues.push({level:'warn',title:'Aset tertaut ke Holding Investasi yang sudah dihapus',detail:`"${escapeHtml(a.name)}" masih menyimpan tautan ke Holding Investasi yang sudah dihapus -- baris "🔗 Terhubung ke Investasi" & porsi kepemilikan tertaut otomatis dianggap kosong, DAN nilai aset ini (${fmtFull(a.nilai||0)}) untuk sementara TIDAK ikut dihitung di Kekayaan Bersih/Zakat Maal (dianggap masih "milik" holding yang sudah terhapus). Cek/lepas tautannya di modal Aset (dropdown "🔗 Hubungkan ke Holding Investasi") supaya nilainya terhitung lagi.`,assetId:a.id});
}
// SESI B7 (audit) menambahkan warn "berpotensi dihitung 2x di Kekayaan Bersih"
// di sini -- SESI B8 sudah MEMPERBAIKI rumusnya (Aset.totalValue() &
// Zakat.hitungMaal() sekarang exclude aset yg `a.investmentId`-nya resolve ke
// holding yg masih ada, lihat komentar Opsi A di totalValue()/asetZakatable
// masing-masing). Warn B7 DIHAPUS di sesi ini krn sudah tidak akurat lagi --
// dulu ngasih tau "ini dobel-hitung", sekarang KALAU dibiarkan nyala isinya
// jadi bohong (rumus sudah tidak dobel-hitung). 0 pengganti: link B1 yg
// resolve ke holding valid sekarang perilaku NORMAL/diharapkan (bukan lagi
// gejala bug), tidak perlu warning apapun.
// PERUBAHAN SESI 501 (F3, AUDIT-SESI-B-PERLUASAN-ASET.md §3.2, follow-up
// dari Sesi B1/B2): aset yang punya KEDUANYA `a.ownership` non-SELF
// (whole-entity, dropdown Kepemilikan) DAN `a.owners[]` EKSPLISIT non-SELF
// (porsi majemuk, modal "Atur Porsi Kepemilikan") sekaligus -- kartu
// "Dana Kelolaan" (DanaKelolaan.sumAssets(), 100% a.nilai sbg 1 tipe
// generik) vs tab "Dana Titipan" (DanaTitipanPortfolioAPI.build(), HANYA
// porsi owners[] per orang) bisa menampilkan pecahan BERBEDA utk aset yang
// sama -- BUKAN dobel-hitung di mana pun (2 angka ini tidak pernah
// dijumlah bareng), tapi bisa bikin user bingung ("kok di Dana Kelolaan
// keitung 100rb, di Dana Titipan cuma 60rb"). Murni deteksi+beritahu
// (level warn, 0 mutasi data, 0 perubahan ke sumAssets()/build() itu
// sendiri -- REKOMENDASI audit F3 SENGAJA bukan mengubah rumus salah satu
// sisi, karena keduanya "benar" utk definisi masing-masing/whole-entity vs
// porsi eksplisit, cuma perlu USER TAHU ada 2 sumber kebenaran berbeda utk
// aset itu). Guard ganda typeof OwnershipEngine/MultiOwnerEngine (pola
// sama semua guard lain di file ini) -- kalau salah satu belum dimuat, cek
// ini diam saja (0 false-positive).
if(typeof OwnershipEngine!=='undefined' && typeof MultiOwnerEngine!=='undefined' && typeof MultiOwnerEngine.getOwners==='function'){
const ownType=OwnershipEngine.resolve?OwnershipEngine.resolve(a).type:'SELF';
if(ownType && ownType!=='SELF'){
const res=MultiOwnerEngine.getOwners(a);
if(res && res.ok && !res.isSynthesized){
const nonSelfPorsi=(res.owners||[]).filter(o=>o&&!o.isSelf&&o.porsi>0).reduce((s,o)=>s+o.porsi,0);
if(nonSelfPorsi>0){
issues.push({level:'warn',title:'Aset dengan kepemilikan ganda (Kepemilikan + Porsi Majemuk) berpotensi tidak sinkron',detail:`"${escapeHtml(a.name)}" punya dropdown Kepemilikan non-SELF (dihitung 100% di kartu Dana Kelolaan) SEKALIGUS Porsi Kepemilikan eksplisit (${nonSelfPorsi}% dihitung di tab Dana Titipan) -- 2 tempat ini bisa menampilkan pecahan berbeda utk aset yang sama. Bukan bug hitung ganda, tapi cek konsistensinya di modal Aset kalau angka terasa janggal.`});
}
}
}
}
});
// PERUBAHAN SESI 554 (restore rule S551 — lihat
// FIX-s551-asset-investasi-duplicate-name-owner-mismatch-audit.md &
// tests/data-health-check-asset-investasi-owner-mismatch-s551.test.js):
// rule ini SUDAH terdokumentasikan lengkap sejak S551 (termasuk 9 test
// permanen) tapi kodenya sendiri tidak pernah benar-benar masuk ke file
// ini — audit S540-D menemukan 3/9 test regresinya FAIL persis di titik
// ini. Diimplementasikan sekarang, 0 rumus baru (100% reuse
// MultiOwnerEngine.getOwners(), murni baca, 0 mutasi D.assets/D.investments).
//
// PERUBAHAN SESI konsolidasi §D.2 (AUDIT-UNIFIED-ASSET-INVESTMENT-FORM.md
// §D.2): rule ini tadinya punya `ownerSignature()` LOKAL sendiri di file
// ini, terpisah/paralel dari `_aiOwnerSig()`/`assetInvestmentMismatch()` di
// modules/asset/investasi.js (dipakai badge cross-check
// InvestmentListUI/Aset.renderList) — 2 implementasi paralel utk 1 concept
// yang sama, beda formula, risiko drift kalau salah satu diperbaiki.
//
// PENTING (koreksi thd draft sesi sebelumnya): konsolidasi ini SENGAJA
// TIDAK memanggil `assetInvestmentMismatch()` dari investasi.js secara
// langsung — itu cuma memindahkan duplikasi jadi dependency antar 2 file
// FEATURE yang seharusnya independen (data-health-check.js jadi bergantung
// diam-diam ke investasi.js lewat guard `typeof
// assetInvestmentMismatch==='function'`). Guard begitu memang tidak
// crash, tapi begitu file ini dites terisolasi tanpa investasi.js ikut
// dimuat (lihat tests/data-health-check-asset-investasi-owner-mismatch-
// s551.test.js — sengaja cuma load ['modules/shared/multi-owner-engine.js',
// 'data-health-check.js']), `assetInvestmentMismatch` selalu undefined,
// guard selalu diam, rule S551 tidak pernah warn — persis 3/9 test S551
// yang gagal. Fix yang benar: logic canonical dipindah ke layer SHARED
// (`ownerMismatch()` di modules/shared/multi-owner-engine.js — file yang
// SUDAH jadi dependency langsung file ini lewat MultiOwnerEngine, 0
// dependency baru), lalu investasi.js & data-health-check.js SAMA-SAMA
// reuse dari sana tanpa saling depend satu sama lain. Test S551 sengaja
// DIBIARKAN terisolasi seperti semula (bukan ditambah investasi.js ke
// daftar load) — isolasi itu justru yang menemukan bug di atas.
//
// Deteksi (BUKAN link resmi B1/investmentId — itu kasusnya sudah
// tertangani cek orphan B6/B7-B8 di atas): instrumen nama sama tercatat
// SEKALIGUS di Buku Aset & sbg Holding Investasi TANPA ditautkan, dgn
// susunan pemilik BERBEDA di kedua sisi (mis. laporan user: "Schorder" —
// di Aset dimiliki investor "renov" 100%, di Investasi dimiliki "Milik
// Sendiri" 100%) — indikasi instrumen yang sama tercatat 2x dgn data
// kepemilikan tidak sinkron (risiko dobel-hitung nilai & porsi dana
// titipan salah, akar masalah yang sama dgn fix dobel-hitung Dana Titipan
// Sesi 554 di dana-titipan-portfolio-presenter.js).
//
// Match nama EXACT (trim+lowercase, SENGAJA bukan fuzzy — hindari
// false-positive, beda dari saran mirip-nama B4 di bawah yang memang
// fuzzy). Guard `typeof ownerMismatch` (pola sama semua guard lain di
// file ini) — kalau modules/shared/multi-owner-engine.js belum dimuat sama
// sekali, cek diam saja (0 crash, 0 false-positive), sama seperti
// perilaku sebelumnya kalau MultiOwnerEngine belum dimuat.
if(typeof ownerMismatch==='function'){
(D.investments||[]).forEach(h=>{
if(!h||!h.name)return;
const hName=String(h.name).trim().toLowerCase();
if(!hName)return;
(D.assets||[]).forEach(a=>{
if(!a||!a.name)return;
if(String(a.name).trim().toLowerCase()!==hName)return;
if(!ownerMismatch(a,h))return;
issues.push({level:'warn',title:'Nama sama di Buku Aset & Investasi dgn kepemilikan berbeda',detail:`"${escapeHtml(a.name)}" tercatat DUA KALI dgn nama yang sama -- 1x di Buku Aset, 1x sbg Holding Investasi -- tapi susunan pemiliknya BERBEDA di kedua sisi. Kemungkinan instrumen yang sama tercatat 2x dengan data kepemilikan tidak sinkron (risiko dobel-hitung nilai & porsi dana titipan salah). Cek kedua sisi di modal Aset & modal Investasi -- kalau memang instrumen yang sama, samakan datanya atau tautkan lewat dropdown "🔗 Hubungkan ke Holding Investasi".`,assetId:a.id});
});
});
}
// PERUBAHAN SESI 552 (gap FIX-s552-asset-investasi-link-badge.md bag. "Data
// Health Check tambahan", lihat tests/data-health-check-investment-asset-
// link-orphan-s552.test.js): orphan check utk `D.investments[].assetId` --
// field link RESMI baru (arah kebalikan dari `a.investmentId` yang sudah
// dicek orphan di atas) yang menunjuk entry Buku Aset yang sudah dihapus.
// Pola SAMA PERSIS orphan check S506 utk `vehicle.assetId` (lihat cek
// Kendaraan di bawah) -- level warn, murni baca, 0 auto-repair
// (h.assetId TIDAK di-null-kan otomatis).
(D.investments||[]).forEach(h=>{
if(!h)return;
if(h.assetId && !(D.assets||[]).some(a=>sameId(a.id,h.assetId))){
issues.push({level:'warn',title:'Link Buku Aset investasi tidak ditemukan',detail:`Holding Investasi "${escapeHtml(h.name||'?')}" masih menyimpan tautan ke entry Buku Aset yang sudah dihapus -- cek/lepas tautannya di modal Investasi (dropdown "🔗 Hubungkan ke Holding Investasi" di modal Aset).`});
}
});
// PERUBAHAN SESI B4 (RENCANA-SESI-RINGKAS.md, alat bantu migrasi B1-B3 field
// investmentId): saran (BUKAN auto-link) utk pasangan Aset & Holding Investasi
// yang namanya mirip & belum ditautkan lewat dropdown "🔗 Hubungkan ke Holding
// Investasi" (B1) -- kemungkinan instrumen yang sama tercatat 2x (1x manual di
// Buku Aset, 1x di Holding Investasi). Guard typeof Aset (pola sama guard lain
// di file ini) -- kalau module belum dimuat, cek ini diam saja. 100% REUSE
// Aset._findInvestmentMigrationCandidates() (PURE, baca-saja) -- 0 logic
// pencocokan baru di sini, cuma merangkai hasilnya jadi issue level 'warn' 1
// per pasangan. User tetap memutuskan link-nya manual di modal Aset.
if(typeof Aset!=='undefined' && typeof Aset._findInvestmentMigrationCandidates==='function'){
Aset._findInvestmentMigrationCandidates().forEach(c=>{
const holdingValueTxt=c.holdingValue!=null?` (nilai holding ${fmtFull(c.holdingValue)})`:'';
// PERUBAHAN SESI B11: tambah `assetId:c.assetId` (sudah ada di return
// _findInvestmentMigrationCandidates(), tinggal diteruskan) -- pola sama
// persis komentar B11 di cek orphan investmentId di atas.
issues.push({level:'warn',title:'Kemungkinan Aset & Investasi dobel-catat (belum ditautkan)',detail:`Aset "${escapeHtml(c.assetName)}" (${fmtFull(c.assetNilai)}) namanya mirip Holding Investasi "${escapeHtml(c.holdingName)}"${holdingValueTxt} yang belum ditautkan -- kemungkinan instrumen yang sama tercatat 2x. Ini cuma SARAN, bukan otomatis ditautkan; kalau memang sama, buka modal Aset ini lalu pilih holding tersebut di dropdown "🔗 Hubungkan ke Holding Investasi".`,assetId:c.assetId});
});
}
// PERUBAHAN SESI 293 (audit lanjutan Sesi 292 akun-del-targets-assets-gapfix):
// D.targets punya accountId (dipakai progress "via Akun" — lihat akun.js
// delAcc() & modules-calc.js) tapi belum pernah dicek orphan di sini, gap
// yang sama persis seperti D.assets di atas. Pola SAMA PERSIS cek Aset di
// atas (1 syarat, 1 issue, level warn, 0 logic baru).
(D.targets||[]).forEach(t=>{
if(t.accountId && !accIds.has(t.accountId)){
issues.push({level:'warn',title:'Target Tabungan dengan akun tautan tidak valid',detail:`"${escapeHtml(t.name||'?')}" ditautkan ke akun yang sudah dihapus — saldo tautan otomatis dianggap kosong, cek/lepas tautannya di modal Target Tabungan.`});
}
});
// PERUBAHAN SESI 401b (audit ringan, gap sama persis pola D.targets di atas):
// D.eduFunds[].accountId (Dana Pendidikan) & D.sewaKios.units[].accountId
// (akun tujuan pembayaran sewa) belum pernah dicek orphan, walau field-nya
// sudah ada & dipakai sync saldo (lihat modules/finance/edukasi-dana.js &
// modules/business/sewakios.js). Pola & level SAMA PERSIS cek Target di
// atas. Murni baca, 0 perubahan ke cek lain.
(D.eduFunds||[]).forEach(f=>{
if(f.accountId && !accIds.has(f.accountId)){
issues.push({level:'warn',title:'Dana Pendidikan dengan akun tautan tidak valid',detail:`"${escapeHtml(f.name||'?')}" ditautkan ke akun yang sudah dihapus — "Sudah Terkumpul" tautan otomatis dianggap kosong, cek/lepas tautannya di modal Dana Pendidikan.`});
}
});
((D.sewaKios&&D.sewaKios.units)||[]).forEach(u=>{
if(u.accountId && !accIds.has(u.accountId)){
issues.push({level:'warn',title:'Unit Sewa Kios dengan akun tujuan tidak valid',detail:`"${escapeHtml(u.name||'?')}" menunjuk ke akun tujuan pembayaran sewa yang sudah dihapus, cek/lepas tautannya di modal Unit Kios.`});
}
});
_dhL(D.bbmLogs).forEach(b=>{
if(b.vehicleId && !vehIds.has(b.vehicleId)){
issues.push({level:'error',title:'Catatan BBM dengan kendaraan tidak valid',detail:`Catatan BBM tgl ${b.date||'?'} menunjuk ke kendaraan yang sudah dihapus.`});
}
if(b.accountId && !accIds.has(b.accountId)){
issues.push({level:'warn',title:'Catatan BBM dengan akun tidak valid',detail:`Catatan BBM tgl ${b.date||'?'} menunjuk ke akun yang sudah dihapus.`});
}
if(b.txLinkId && !txIds.has(b.txLinkId)){
issues.push({level:'warn',title:'Catatan BBM kehilangan transaksi tertaut',detail:`Catatan BBM tgl ${b.date||'?'} seharusnya tertaut ke transaksi keuangan, tapi transaksinya tidak ditemukan.`});
}
});
D.servisLogs.forEach(s=>{
if(s.vehicleId && !vehIds.has(s.vehicleId)){
issues.push({level:'error',title:'Catatan servis dengan kendaraan tidak valid',detail:`Servis "${s.item||'?'}" tgl ${s.date||'?'} menunjuk ke kendaraan yang sudah dihapus.`});
}
if(s.accountId && !accIds.has(s.accountId)){
issues.push({level:'warn',title:'Catatan servis dengan akun tidak valid',detail:`Servis "${s.item||'?'}" tgl ${s.date||'?'} menunjuk ke akun yang sudah dihapus.`});
}
if(s.txLinkId && !txIds.has(s.txLinkId)){
issues.push({level:'warn',title:'Catatan servis kehilangan transaksi tertaut',detail:`Servis "${s.item||'?'}" tgl ${s.date||'?'} seharusnya tertaut ke transaksi keuangan, tapi transaksinya tidak ditemukan.`});
}
});
D.products.forEach(p=>{
if((p.stock||0)<0){
issues.push({level:'error',title:'Stok produk minus',detail:`"${escapeHtml(p.name)}" stoknya ${p.stock} (minus). Cek riwayat transaksi Shop terkait.`});
}
// PERUBAHAN SESI INI (rekomendasi #2 audit fitur Shop): orphan check utk
// product.kategoriId (-> D.cobekKategori, lihat modules/shop/generic/
// category-store.js CategoryStore.list()) & product.produsenId (->
// D.produsen, lihat modules/shop/generic/supplier-store.js
// SupplierStore.list()) -- 2 gap yang belum pernah dicek di sini,
// pola sama persis dgn orphan check aset/kendaraan lain di file ini.
// Murni baca, 0 auto-repair -- badge kategori/produsen produk terkait
// cukup "hilang diam-diam" di UI kalau master-nya dihapus, sama seperti
// gap assetId sebelum diaudit.
if(p.kategoriId && !(D.cobekKategori||[]).some(k=>sameId(k.id,p.kategoriId))){
issues.push({level:'warn',title:'Produk tertaut ke Kategori Shop yang sudah dihapus',detail:`"${escapeHtml(p.name)}" masih menyimpan tautan kategori yang sudah dihapus dari Master Kategori -- cek/lepas tautannya di modal Produk.`});
}
if(p.produsenId && !(D.produsen||[]).some(s=>sameId(s.id,p.produsenId))){
issues.push({level:'warn',title:'Produk tertaut ke Produsen/Supplier yang sudah dihapus',detail:`"${escapeHtml(p.name)}" masih menyimpan tautan produsen/supplier yang sudah dihapus dari Master Produsen -- cek/lepas tautannya di modal Produk.`});
}
});
const prodIds=new Set(D.products.map(p=>p.id));
(D.cobek||[]).forEach(c=>{
(c.items||[]).forEach(it=>{
if(it.productId && !prodIds.has(it.productId)){
// PERUBAHAN SESI INI (rekomendasi perbaikan data-health): tambahkan tombol aksi
// "Buka/Edit Transaksi Shop" yang reuse Order.openEditModal(id) yang SUDAH ADA
// (modules/shop/cobek-order.js) -- modal itu sendiri sudah punya tombol
// 🗑 Hapus Transaksi (Order.deleteFromModal) begitu dibuka dalam mode edit, jadi
// user bisa langsung hapus/ganti item yang produknya sudah terhapus dari sini,
// tanpa perlu cari manual transaksinya di tab Shop. 0 perubahan ke cek/level
// issue lain, 0 auto-repair (user tetap yang memutuskan hapus/edit).
issues.push({level:'error',title:'Transaksi Shop dengan produk tidak valid',detail:`Transaksi Shop tgl ${c.date||'?'} (pelanggan: ${(c.customer&&c.customer.name)||'-'}) berisi item "${it.name||it.productId}" yang produknya sudah dihapus dari etalase.`,actions:[{label:'🛒 Buka/Edit Transaksi Shop',action:'Order.openEditModal',args:[c.id]}]});
}
});
if(c.accountId && !accIds.has(c.accountId)){
issues.push({level:'warn',title:'Transaksi Shop dengan akun tidak valid',detail:`Transaksi Shop tgl ${c.date||'?'} menunjuk ke akun yang sudah dihapus.`});
}
if(c.txLinkId && !txIds.has(c.txLinkId)){
issues.push({level:'warn',title:'Transaksi Shop kehilangan transaksi tertaut',detail:`Transaksi Shop tgl ${c.date||'?'} seharusnya tertaut ke transaksi keuangan, tapi transaksinya tidak ditemukan.`});
}
});
(D.workDays||[]).forEach(w=>{
if(!w.date || isNaN(new Date(w.date).getTime())){
issues.push({level:'error',title:'Absensi dengan tanggal tidak valid',detail:`Catatan absensi (ID ${w.id}) punya tanggal kosong/rusak.`});
}
if(w.total==null || isNaN(w.total) || w.total<0){
issues.push({level:'error',title:'Absensi dengan total gaji tidak valid',detail:`Absensi tgl ${w.date||'?'} punya total gaji kosong/negatif/rusak.`});
}
});
const wsIds=new Set(),dupWsIds=[],wsDates=new Set(),dupWsDates=[];
(D.wealthSnapshots||[]).forEach(s=>{
if(wsIds.has(s.id))dupWsIds.push(s.id); else wsIds.add(s.id);
if(wsDates.has(s.date))dupWsDates.push(s.date); else wsDates.add(s.date);
if(!s.date || isNaN(new Date(s.date).getTime())){
issues.push({level:'error',title:'Snapshot kekayaan dengan tanggal tidak valid',detail:`Snapshot (ID ${s.id}) punya tanggal kosong/rusak.`});
}
if(s.netWorth==null || isNaN(s.netWorth)){
issues.push({level:'error',title:'Snapshot kekayaan dengan nilai tidak valid',detail:`Snapshot tgl ${s.date||'?'} punya nilai Kekayaan Bersih kosong/rusak (bukan angka). Ini bisa bikin CAGR ikut rusak.`});
}
});
if(dupWsIds.length){
issues.push({level:'error',title:'ID snapshot kekayaan duplikat',detail:`${dupWsIds.length} snapshot punya ID yang sama (kemungkinan dari restore/sync yang tidak bersih). ID: ${[...new Set(dupWsIds)].slice(0,5).join(', ')}${dupWsIds.length>5?'...':''}`});
}
if(dupWsDates.length){
issues.push({level:'warn',title:'Tanggal snapshot kekayaan duplikat',detail:`${dupWsDates.length} tanggal punya lebih dari 1 snapshot (seharusnya cuma 1 snapshot per tanggal). Tanggal: ${[...new Set(dupWsDates)].slice(0,5).join(', ')}${dupWsDates.length>5?'...':''}. Ini bisa bikin CAGR keliru karena tidak jelas snapshot mana yang dipakai sbg titik data.`});
}
const lbIds=new Set(),dupLbIds=[],lbDates=new Set(),dupLbDates=[];
(D.lifeBalanceSnapshots||[]).forEach(s=>{
if(lbIds.has(s.id))dupLbIds.push(s.id); else lbIds.add(s.id);
if(lbDates.has(s.date))dupLbDates.push(s.date); else lbDates.add(s.date);
if(!s.date || isNaN(new Date(s.date).getTime())){
issues.push({level:'error',title:'Snapshot Skor Hidup Seimbang dengan tanggal tidak valid',detail:`Snapshot (ID ${s.id}) punya tanggal kosong/rusak.`});
}
if(s.score==null || isNaN(s.score) || s.score<0 || s.score>100){
issues.push({level:'error',title:'Snapshot Skor Hidup Seimbang dengan nilai tidak valid',detail:`Snapshot tgl ${s.date||'?'} punya skor kosong/rusak/luar rentang 0-100.`});
}
});
if(dupLbIds.length){
issues.push({level:'error',title:'ID snapshot Skor Hidup Seimbang duplikat',detail:`${dupLbIds.length} snapshot punya ID yang sama (kemungkinan dari restore/sync yang tidak bersih). ID: ${[...new Set(dupLbIds)].slice(0,5).join(', ')}${dupLbIds.length>5?'...':''}`});
}
if(dupLbDates.length){
issues.push({level:'warn',title:'Tanggal snapshot Skor Hidup Seimbang duplikat',detail:`${dupLbDates.length} tanggal punya lebih dari 1 snapshot (seharusnya cuma 1 per tanggal). Tanggal: ${[...new Set(dupLbDates)].slice(0,5).join(', ')}${dupLbDates.length>5?'...':''}.`});
}
(D.piutang||[]).forEach(p=>{
if(!p.name || !p.name.trim()){
issues.push({level:'error',title:'Piutang tanpa nama peminjam',detail:`Catatan piutang (ID ${p.id}) tidak punya nama peminjam.`});
}
if(p.nilai==null || isNaN(p.nilai) || p.nilai<0){
issues.push({level:'error',title:'Piutang dengan nilai tidak valid',detail:`Piutang "${p.name||'?'}" punya nilai kosong/negatif/rusak, ikut memengaruhi Kekayaan Bersih & Zakat Maal.`});
}
if(p.jatuhTempo && isNaN(new Date(p.jatuhTempo).getTime())){
issues.push({level:'warn',title:'Piutang dengan tanggal jatuh tempo tidak valid',detail:`Piutang "${p.name||'?'}" punya tanggal jatuh tempo yang tidak terbaca sebagai tanggal.`});
}
// PERUBAHAN SESI 401b (audit ringan): assetId (Kaitkan ke Aset Multi-Owner,
// lihat modules/finance/piutang-utang.js resolveEntryAssetSelfPorsi()) bisa
// jadi orphan kalau asetnya sudah dihapus -- porsi kepemilikan jadi salah
// hitung diam-diam. Pola sama persis cek assetId lain di file ini.
if(p.assetId && !(D.assets||[]).some(a=>sameId(a.id,p.assetId))){
issues.push({level:'warn',title:'Piutang tertaut ke Aset Multi-Owner yang sudah dihapus',detail:`Piutang "${p.name||'?'}" masih menyimpan tautan ke aset multi-owner yang sudah dihapus -- porsi kepemilikan yang dihitung bisa salah, cek/lepas tautannya di modal Piutang.`});
}
// PERUBAHAN SESI 553 (gap dari rekomendasi audit S551/S552, lihat
// FIX-s553-debt-piutang-nonmultiowner-link-audit.md &
// tests/data-health-check-debt-piutang-nonmultiowner-link-s553.test.js):
// field assetId di Piutang berlabel "Kaitkan ke Aset Multi-Owner", tapi
// kalau asetnya ternyata SINGLE-owner, tautan itu silent no-op
// (resolveEntryAssetSelfPorsi() fallback 100%, sama spt tidak ditautkan) --
// sebelumnya 0 peringatan soal ini. Guard `linkedAsset` (asetnya harus
// ADA -- orphan case sudah ditangani cek di atas, 0 tumpang tindih).
if(p.assetId){
const linkedAsset=(D.assets||[]).find(a=>sameId(a.id,p.assetId));
if(linkedAsset){
const ownersArr=Array.isArray(linkedAsset.owners)?linkedAsset.owners:[];
if(ownersArr.length<2){
issues.push({level:'warn',title:'Piutang tertaut ke aset yang bukan multi-owner',detail:`Piutang "${p.name||'?'}" ditautkan ke aset "${escapeHtml(linkedAsset.name||'?')}" yang BUKAN aset multi-owner -- porsi kepemilikan tidak berpengaruh apa-apa (tautannya silent no-op), cek ulang di modal Piutang.`});
}
}
}
});
// PERUBAHAN SESI INI (audit data-health backup 2026-08-16, temuan prioritas
// #1): dulu cek ini cuma MELAPORKAN qty minus, tidak ada cara memperbaikinya
// langsung dari kartu Hasil Pemindaian Data -- user harus buka modal Stok
// Sparepart lalu edit qty manual. Tambah 1 tombol aksi cepat "0️⃣ Koreksi ke
// 0" (pola SAMA PERSIS "🔓 Lepas Tautan Katalog" di bawah: DataHealth.<method>
// (idx) dgn idx = index asli D.partsStock, bukan re-implementasi rumus
// apa pun, cuma set qty=0 lalu save()+refresh). idx diberi eksplisit di
// forEach ini (pola sama persis blok catalogId di bawah) supaya index yang
// dikirim ke aksi selalu index ARRAY ASLI, bukan index hasil filter.
(D.partsStock||[]).forEach((p,idx)=>{
if((p.qty||0)<0){
issues.push({level:'error',title:'Stok sparepart minus',detail:`"${escapeHtml(p.name)}" stoknya ${p.qty} (minus). Cek riwayat pemakaian di catatan servis, atau koreksi langsung ke 0 kalau memang tidak ada stok fisik yang tersisa.`,actions:[{label:'✏️ Buka Stok',action:'openStockModal',args:[idx]},{label:'0️⃣ Koreksi ke 0',action:'DataHealth.correctNegativeStock',args:[idx]}]});
}
});
// Cek tambahan (S506 — Vehicle ↔ Asset Identity Link, lihat PROMPT
// IMPLEMENTASI S506 §9): D.vehicles[].assetId (opsional, dibuat lewat "🔗
// Hubungkan ke Buku Aset" di modal Kelola Kendaraan, lihat modules/vehicle/
// vehicle-core.js resolveVehicleAssetLink()/saveVehicle()) bisa jadi orphan
// kalau asetnya sudah dihapus dari Buku Aset -- tautannya "diam-diam putus"
// (field tetap ada di D.vehicles tapi tidak match apa pun, bukan crash).
// Pola & level SAMA PERSIS cek assetId Transaksi/Piutang/Utang di atas.
// Murni baca, TIDAK auto-repair/auto-null/auto-delete (guardrail S506 §9 —
// level warn saja, bukan error yang blokir app).
_dhL(D.vehicles).forEach(v=>{
if(v.assetId && !(D.assets||[]).some(a=>sameId(a.id,v.assetId))){
issues.push({level:'warn',title:'Kendaraan tertaut ke Buku Aset yang sudah dihapus',detail:`"${escapeHtml(v.name||'?')}" masih menyimpan tautan ke entry Buku Aset yang sudah dihapus -- cek/lepas tautannya di modal Kelola Kendaraan.`});
}
});
// Cek tambahan (S506 §10, duplicate link safety): 1 entry Buku Aset TIDAK
// seharusnya jadi identity >1 kendaraan sekaligus (assetId kependa dipakai
// dobel) -- pola sama persis cek catalogId duplikat (D.partsStock) di bawah.
// Murni deteksi/warning, TIDAK ada aturan bisnis baru yang memblokir/
// menghapus/mengubah data (guardrail S506 §10: "jangan merusak data
// existing").
const vehAssetIdCount={};
_dhL(D.vehicles).forEach(v=>{
if(v.assetId)vehAssetIdCount[v.assetId]=(vehAssetIdCount[v.assetId]||0)+1;
});
Object.keys(vehAssetIdCount).forEach(aid=>{
if(vehAssetIdCount[aid]>1){
const names=_dhL(D.vehicles).filter(v=>v.assetId===aid).map(v=>v.name).join(', ');
issues.push({level:'warn',title:'Entry Buku Aset ditautkan ke lebih dari 1 kendaraan',detail:`${vehAssetIdCount[aid]} kendaraan menunjuk ke entry Buku Aset yang sama (${names}) -- cek apakah memang disengaja, lepas tautan salah satunya di modal Kelola Kendaraan kalau keliru.`});
}
});
// Cek tambahan (Opsi A -- AUDIT-SYNC-ASET-KEPEMILIKAN-SENDIRI-KE-BUKU-ASET.md,
// keputusan produk): sejak fitur auto-create diaktifkan, kendaraan BARU dgn
// ownership SELF otomatis dapat entry Buku Aset (lihat _autoCreateVehicleAsset()
// di vehicle-core.js). Kendaraan LAMA (dibuat sebelum fitur ini ada) TIDAK
// di-backfill massal (guardrail: tidak ada migrasi data otomatis) -- baru
// ikut ter-auto-create begitu diedit & disimpan ulang. Cek ini murni PENGINGAT
// (level warn, 0 auto-repair) utk kendaraan ownership SELF yang MASIH belum
// tertaut ke Buku Aset sama sekali, supaya user tahu nilai kendaraan itu belum
// ikut ke Total Aset/Net Worth & tinggal buka+simpan modal Kelola Kendaraan utk
// melengkapi. isVehicleOwnershipSelf() reuse OwnershipEngine (S196), guard
// typeof sama pola cek lain di file ini.
_dhL(D.vehicles).forEach((v,vIdx)=>{
if(!v.assetId&&typeof isVehicleOwnershipSelf==='function'&&isVehicleOwnershipSelf(v.id)){
issues.push({level:'warn',title:'Kendaraan milik sendiri belum tercatat nilainya di Buku Aset',detail:`"${escapeHtml(v.name||'?')}" (kepemilikan Milik Sendiri) belum tertaut ke entry Buku Aset mana pun -- nilainya belum ikut dihitung ke Total Aset/Kekayaan Bersih. Buka modal Kelola Kendaraan, edit kendaraan ini, isi field "Nilai/Harga Kendaraan" lalu Simpan Perubahan supaya otomatis tercatat.`,actions:[{label:'✏️ Buka Kendaraan',action:'editVehicle',args:[vIdx]}]});
}
});
// Cek tambahan (S268 — bridge scan Keuangan->Stok, lihat NEXT_SESSION.md
// "Kandidat migrasi penuh"): syncPartsStockFromCatalog() di modules/finance/
// tx-stok-sparepart.js MENGASUMSIKAN 1 catalogId cuma nempel ke 1 baris
// D.partsStock (dia pakai .find() pertama yang cocok). Kalau ada 2+ baris
// dgn catalogId sama (mis. dari restore data lama/edit manual), sync jadi
// ambigu (baris mana yg dianggap "sumber kebenaran" berubah-ubah tergantung
// urutan array) -- dan ini juga PERSIS jenis data yang bakal bikin migrasi
// penuh ke VehicleCatalog.getAll() makin berisiko. Cek murni read-only,
// TIDAK mengubah data, TIDAK menyentuh alur sync yang sudah ada.
const catalogIdCount={};
(D.partsStock||[]).forEach(p=>{
if(p.catalogId)catalogIdCount[p.catalogId]=(catalogIdCount[p.catalogId]||0)+1;
});
Object.keys(catalogIdCount).forEach(cid=>{
if(catalogIdCount[cid]>1){
const names=(D.partsStock||[]).filter(p=>p.catalogId===cid).map(p=>p.name).join(', ');
issues.push({level:'warn',title:'Part katalog terhubung ke lebih dari 1 baris stok',detail:`${catalogIdCount[cid]} baris stok sparepart menunjuk ke part katalog yang sama (${names}). Sinkronisasi scan bisa jadi tidak konsisten -- gabungkan/lepas tautan salah satunya.`});
}
});
// Cek tambahan (S276 — audit sinkronisasi lintas-fitur, temuan lanjutan
// dari S274/275): catalogId di D.partsStock bisa jadi ORPHAN kalau part-nya
// sudah dihapus dari Katalog Suku Cadang (VehicleCatalog.remove()) --
// badge "🔗 Katalog" & "📦 Stok N" di VehicleCatalogUI otomatis "hilang"
// begitu itemnya tak ketemu (bukan crash, cuma silently tidak match), jadi
// user tidak pernah diberi tahu tautannya sudah putus. Guard ganda: cuma
// jalan kalau VehicleCatalog sudah dimuat (isLoaded(), Sesi 276) SEKALIGUS
// tersedia (typeof) -- kalau belum/tidak dimuat, cek ini diam saja (0
// false-positive), sama prinsipnya dgn guard typeof lain di seluruh file
// ini. Murni baca (VehicleCatalog.getStore() + D.partsStock), 0 tulis.
if(typeof VehicleCatalog!=='undefined' && typeof VehicleCatalog.isLoaded==='function' && VehicleCatalog.isLoaded() && typeof VehicleCatalog.getStore==='function'){
const catalogIds=new Set((VehicleCatalog.getStore().items||[]).map(it=>it.id));
// PERUBAHAN SESI INI (rekomendasi perbaikan data-health): tambahkan 2 tombol aksi
// per item -- "✏️ Buka Stok" (reuse openStockModal(idx) yang SUDAH ADA di
// modules/vehicle/sparepart-servis.js, index array asli dipakai persis spt
// tombol ✏️ di baris daftar stok) & "🔓 Lepas Tautan Katalog" (aksi baru
// DataHealth.unlinkStockCatalog(idx) di bawah -- cukup kosongkan catalogId lalu
// simpan & refresh list ini, TANPA menghapus data stok itu sendiri). idx dipakai
// harus index di ARRAY D.partsStock ASLI (bukan index hasil filter), makanya
// forEach diberi index eksplisit di sini.
(D.partsStock||[]).forEach((p,idx)=>{
if(p.catalogId && !catalogIds.has(p.catalogId)){
issues.push({level:'warn',title:'Stok sparepart tertaut ke part katalog yang sudah dihapus',detail:`"${escapeHtml(p.name)}" masih menyimpan tautan catalogId ke part di Katalog Suku Cadang yang sudah dihapus/tidak ditemukan -- badge "🔗 Katalog"/"📦 Stok" terkait jadi tidak muncul. Data stok sendiri tetap aman, cek/lepas tautannya kalau perlu.`,actions:[{label:'✏️ Buka Stok',action:'openStockModal',args:[idx]},{label:'🔓 Lepas Tautan Katalog',action:'DataHealth.unlinkStockCatalog',args:[idx]}]});
}
});
}
(D.debts||[]).forEach(d=>{
if(!d.name || !d.name.trim()){
issues.push({level:'error',title:'Utang tanpa nama pemberi pinjaman',detail:`Catatan utang (ID ${d.id}) tidak punya nama pemberi pinjaman.`});
}
if(d.nilai==null || isNaN(d.nilai) || d.nilai<0){
issues.push({level:'error',title:'Utang dengan nilai tidak valid',detail:`Utang "${d.name||'?'}" punya nilai kosong/negatif/rusak, ikut memengaruhi Kekayaan Bersih & Zakat Maal.`});
}
if(d.jatuhTempo && isNaN(new Date(d.jatuhTempo).getTime())){
issues.push({level:'warn',title:'Utang dengan tanggal jatuh tempo tidak valid',detail:`Utang "${d.name||'?'}" punya tanggal jatuh tempo yang tidak terbaca sebagai tanggal.`});
}
// PERUBAHAN SESI 401b (audit ringan): sama persis cek assetId Piutang di
// atas, utk Utang.
if(d.assetId && !(D.assets||[]).some(a=>sameId(a.id,d.assetId))){
issues.push({level:'warn',title:'Utang tertaut ke Aset Multi-Owner yang sudah dihapus',detail:`Utang "${d.name||'?'}" masih menyimpan tautan ke aset multi-owner yang sudah dihapus -- porsi kepemilikan yang dihitung bisa salah, cek/lepas tautannya di modal Utang.`});
}
// PERUBAHAN SESI 553: sama persis cek non-multi-owner Piutang di atas, utk Utang.
if(d.assetId){
const linkedAsset=(D.assets||[]).find(a=>sameId(a.id,d.assetId));
if(linkedAsset){
const ownersArr=Array.isArray(linkedAsset.owners)?linkedAsset.owners:[];
if(ownersArr.length<2){
issues.push({level:'warn',title:'Utang tertaut ke aset yang bukan multi-owner',detail:`Utang "${d.name||'?'}" ditautkan ke aset "${escapeHtml(linkedAsset.name||'?')}" yang BUKAN aset multi-owner -- porsi kepemilikan tidak berpengaruh apa-apa (tautannya silent no-op), cek ulang di modal Utang.`});
}
}
}
});
// Cek tambahan (S686 — audit rekomendasi fitur DSR/rasio cicilan, lihat
// chat audit "cek foto audit langkah implementasi"): DSR (Debt Service
// Ratio) sebelumnya HANYA kelihatan kalau user buka halaman Debt Strategy
// sendiri (piutang-utang.js render()) atau kartu dashboard Debt Optimizer
// (debt-optimizer-presenter.js) -- kalau DSR sudah di zona merah (>35%,
// threshold SAMA PERSIS dgn yang dipakai kedua tempat itu) tapi user tidak
// pernah buka salah satu halaman itu, dia bisa lolos tanpa disadari.
// 0 rumus baru -- reuse PENUH DebtStrategy.computeDSR() (piutang-utang.js)
// apa adanya, threshold >35 disamakan persis dgn debt-optimizer-api.js
// (debt_dsr_high) & debt-optimizer-presenter.js (_dsrCard cls 'red').
// Guard typeof DebtStrategy!=='undefined' sama pola dgn cek lain di file
// ini yang bergantung ke modul luar (mis. DataHealth.unlinkStockCatalog
// dkk) -- aman kalau load order berubah / dipanggil dari test terisolasi.
if(typeof DebtStrategy!=='undefined'&&typeof DebtStrategy.computeDSR==='function'){
const dsr=DebtStrategy.computeDSR();
if(dsr&&dsr.incAvg>0&&typeof dsr.pct==='number'&&dsr.pct>35){
const money=typeof fmtFull==='function'?fmtFull:(n=>'Rp '+Math.round(n||0).toLocaleString('id-ID'));
issues.push({level:'warn',title:'DSR (Rasio Cicilan) di zona merah',detail:`Rasio cicilan/tagihan bulanan ${dsr.pct.toFixed(0)}% dari rata-rata income ${money(dsr.incAvg)}/bln -- sudah lewat batas aman 30–35%. Cek Debt Optimizer utk rekomendasi & simulasi percepatan pelunasan.`,actions:[{label:'💳 Buka Debt Optimizer',action:'dashHubNavigateToFeature',args:[{page:'keuangan',tab:'laporan',goTo:'debtOptimizerWrap'}]}]});
}
}
// Cek tambahan (S283 — audit data integrity, temuan gap): D.renovProjects[].
// items[] punya accountId & txId (lihat modules/finance/tx-renov.js) persis
// spt bills/wishlist, tapi belum pernah dicek orphan di sini. Pola & level
// disamakan persis dgn cek bills (accountId) & wishlist (txId) di atas.
// Murni baca, 0 perubahan ke cek lain.
const _renovKnownPaymentTxIds=new Set();
const _renovMoney=typeof fmtFull==='function'?fmtFull:(n=>'Rp '+Math.round(Number(n)||0).toLocaleString('id-ID'));
const _renovSame=(a,b)=>String(a)===String(b);
const _renovFindTx=id=>(D.transactions||[]).find(tx=>tx&&_renovSame(tx.id,id));
const _renovProjectExists=id=>(D.renovProjects||[]).some(project=>project&&_renovSame(project.id,id));
const _renovItemExists=(projectId,itemId)=>(D.renovProjects||[]).some(project=>project&&_renovSame(project.id,projectId)&&(project.items||[]).some(item=>item&&_renovSame(item.id,itemId)));
(D.renovProjects||[]).forEach(p=>{
(p.items||[]).forEach(it=>{
if(it.accountId && !(D.accounts||[]).some(a=>_renovSame(a.id,it.accountId)) && !(typeof Renov!=='undefined'&&Renov&&typeof Renov.reconcileItemAccounts==='function'&&it.txId&&(()=>{const _tx=_renovFindTx(it.txId);return !!(_tx&&_tx.accountId&&(D.accounts||[]).some(a=>_renovSame(a.id,_tx.accountId)));})())){/* S3137 #13: item yang bisa diperbaiki otomatis dilaporkan sekali oleh cek 'memakai akun yang tidak valid' */
issues.push({level:'warn',title:'Item Renovasi dengan akun tidak valid',detail:`"${escapeHtml(it.name||'?')}" (proyek "${escapeHtml(p.name||'?')}") menunjuk ke akun yang sudah dihapus.`});
}
if(it.txId && !_renovFindTx(it.txId)){
issues.push({level:'warn',title:'Item Renovasi kehilangan transaksi tertaut',detail:`"${escapeHtml(it.name||'?')}" (proyek "${escapeHtml(p.name||'?')}") ditandai sudah dibayar & tertaut ke transaksi keuangan, tapi transaksinya tidak ditemukan.`});
}
if(Array.isArray(it.payments)){
const localTxIds=new Set(),localPaymentIds=new Set();let paymentTotal=0;
it.payments.forEach(pay=>{
if(!pay||!pay.txId){issues.push({level:'error',title:'Pembayaran cicilan Renovasi tanpa ID transaksi',detail:`Pembayaran pada item "${escapeHtml(it.name||'?')}" tidak memiliki txId.`});return;}
const key=String(pay.txId);paymentTotal+=Math.max(0,Number(pay.amount)||0);
if(pay.id&&localPaymentIds.has(String(pay.id)))issues.push({level:'error',title:'ID pembayaran Renovasi duplikat',detail:`Item "${escapeHtml(it.name||'?')}" memiliki ID pembayaran ${escapeHtml(pay.id)} lebih dari sekali.`});if(pay.id)localPaymentIds.add(String(pay.id));
if(localTxIds.has(key)||_renovKnownPaymentTxIds.has(key))issues.push({level:'error',title:'Transaksi pembayaran Renovasi duplikat',detail:`Item "${escapeHtml(it.name||'?')}" memiliki lebih dari satu baris pembayaran dengan txId ${escapeHtml(key)}.`});
localTxIds.add(key);_renovKnownPaymentTxIds.add(key);
const tx=_renovFindTx(pay.txId);
if(!tx)issues.push({level:'error',title:'Pembayaran cicilan Renovasi kehilangan transaksi',detail:`Pembayaran ${escapeHtml(key)} untuk item "${escapeHtml(it.name||'?')}" tidak memiliki transaksi Keuangan.`});
else {
if(!_renovSame(tx.renovProjectLinkId,p.id)||!_renovSame(tx.renovItemLinkId,it.id)||!_renovSame(tx.renovPaymentId,pay.id))issues.push({level:'warn',title:'Tautan transaksi cicilan Renovasi tidak konsisten',detail:`Transaksi ${escapeHtml(key)} tidak cocok dengan proyek/item/pembayaran yang menyimpannya.`});
if(Number(pay.amount)!==Number(tx.amount)||String(pay.date||'')!==String(tx.date||'')||!_renovSame(pay.accountId,tx.accountId))issues.push({level:'warn',title:'Nilai pembayaran Renovasi berbeda dari transaksi',detail:`Pembayaran ${escapeHtml(key)} pada item "${escapeHtml(it.name||'?')}" berbeda nominal/tanggal/akun dari transaksi Keuangan. Periksa sinkronisasi tanpa mengubah harga rencana.`});
}
});
if(paymentTotal>(Number(it.harga)||0))issues.push({level:'warn',title:'Item Renovasi kelebihan bayar',detail:`"${escapeHtml(it.name||'?')}" dibayar ${_renovMoney(paymentTotal)} melebihi harga rencana ${_renovMoney(it.harga||0)}. Periksa perubahan transaksi; harga rencana tidak diubah otomatis.`});
}
});
});
(D.transactions||[]).forEach(tx=>{
if(tx&&tx.renovDpProjectId&&!_renovProjectExists(tx.renovDpProjectId))issues.push({level:'warn',title:'Income DP/Termin Renovasi tanpa proyek',detail:`Transaksi income ${escapeHtml(tx.id)} menunjuk ke proyek renovasi yang tidak ditemukan.`});
if(tx&&tx.renovDpProjectId&&tx.type!=='income')issues.push({level:'warn',title:'Tautan DP/Termin Renovasi bukan transaksi income',detail:`Transaksi ${escapeHtml(tx.id)} memiliki renovDpProjectId tetapi tipenya bukan income.`});
if(tx&&tx.renovDpProjectId&&!['dp','termin'].includes(tx.renovDpKind))issues.push({level:'warn',title:'Jenis DP/Termin Renovasi tidak valid',detail:`Transaksi ${escapeHtml(tx.id)} memiliki renovDpKind yang kosong/tidak dikenal.`});
if(tx&&tx.renovPaymentId&&!_renovKnownPaymentTxIds.has(String(tx.id)))issues.push({level:'warn',title:'Transaksi Renovasi tanpa baris pembayaran',detail:`Transaksi ${escapeHtml(tx.id)} memiliki renovPaymentId tetapi tidak ditemukan dalam payments[] item mana pun.`});
if(tx&&tx.renovProjectLinkId&&!_renovProjectExists(tx.renovProjectLinkId))issues.push({level:'warn',title:'Transaksi Renovasi dengan tautan proyek tidak valid',detail:`Transaksi ${escapeHtml(tx.id)} masih tertaut ke proyek yang tidak ditemukan.`});
if(tx&&tx.renovItemLinkId&&!_renovItemExists(tx.renovProjectLinkId,tx.renovItemLinkId))issues.push({level:'warn',title:'Transaksi Renovasi dengan tautan item tidak valid',detail:`Transaksi ${escapeHtml(tx.id)} masih tertaut ke item yang tidak ditemukan pada proyek yang sama.`});
});
const catNames=new Set([...D.categories.income,...D.categories.expense].flatMap(c=>[c.id,c.name,...(c.subs||[]).map(s=>s.id)]));
(D.budgets||[]).forEach(b=>{
const ids=b.catIds||(b.catId?[b.catId]:[]);
const invalid=ids.filter(id=>id!=='__total__' && !catNames.has(id));
if(invalid.length){
issues.push({level:'warn',title:'Anggaran dengan kategori tidak valid',detail:`Anggaran "${escapeHtml(b.name)}" merujuk ke kategori yang sudah dihapus/diubah. Buka & simpan ulang anggaran ini untuk memperbaiki.`});
}
});
(D.wishlist||[]).forEach(w=>{
if(!w.name || !w.name.trim()){
issues.push({level:'error',title:'Barang Prioritas Belanja tanpa nama',detail:`Item wishlist (ID ${w.id}) tidak punya nama.`});
}
if(w.price==null || isNaN(w.price) || w.price<=0){
issues.push({level:'error',title:'Barang Prioritas Belanja dengan harga tidak valid',detail:`"${w.name||'?'}" punya harga kosong/0/negatif/rusak.`});
}
if(w.isDiskon && (w.hargaNormal==null || isNaN(w.hargaNormal) || w.hargaNormal<=(w.price||0))){
issues.push({level:'warn',title:'Barang Prioritas Belanja dengan info diskon tidak konsisten',detail:`"${w.name||'?'}" ditandai diskon tapi harga normalnya kosong/lebih kecil-sama dgn harga bayar. Skor prioritasnya bisa jadi kurang akurat.`});
}
if(w.bought && w.txId && !txIds.has(w.txId)){
issues.push({level:'warn',title:'Barang "Sudah Beli" kehilangan transaksi tertaut',detail:`"${w.name||'?'}" ditandai sudah dibeli & tertaut ke transaksi keuangan, tapi transaksinya tidak ditemukan (mungkin terhapus di luar jalur normal). Buka Prioritas Belanja → Sudah Dibeli → ↺ buat kembalikan barang ini ke list aktif kalau memang belum jadi dibeli.`});
}
if(w.bought && !w.txId){
issues.push({level:'warn',title:'Barang "Sudah Beli" tanpa transaksi tertaut',detail:`"${w.name||'?'}" berstatus sudah dibeli tapi tidak punya catatan transaksi terkait di Keuangan (kemungkinan data lama dari sebelum fitur sync 2 arah ditambahkan).`});
}
});
const wlDupCheck=new Map();
(D.wishlist||[]).filter(w=>!w.bought).forEach(w=>{
const key=(w.name||'').trim().toLowerCase();
if(!key)return;
wlDupCheck.set(key,(wlDupCheck.get(key)||0)+1);
});
const wlDupNames=[...wlDupCheck.entries()].filter(([,c])=>c>1).map(([n])=>n);
if(wlDupNames.length){
issues.push({level:'warn',title:'Barang Prioritas Belanja kemungkinan duplikat',detail:`Nama barang yang sama muncul lebih dari 1x di list aktif: ${wlDupNames.slice(0,5).join(', ')}${wlDupNames.length>5?'...':''}. Cek apakah memang 2 barang berbeda atau kepencet tambah dobel.`});
}
// Dana Proyek Klien (audit konsumen): akun tertaut aset/holding yang memuat dana klien. Akun tertaut keluar dari saldo pribadi
// sementara dana tertahan tetap dikurangkan, jadi angka bisa janggal. HANYA info + langkah manual (tanpa migrasi otomatis).
try{
if(typeof adaProyekKlienSafe==='function'&&typeof saldoPribadi!=='function'&&typeof ensureKlienEngineSafe==='function'&&adaProyekKlienSafe()){
// Mesin dana klien (renovasi.js) lazy-load: tanpa itu aliran klien tidak terdeteksi. Muat, lalu pindai ulang bila modal masih terbuka.
const _kp=ensureKlienEngineSafe();
if(_kp&&typeof _kp.then==='function')_kp.then(function(){const m=typeof document!=='undefined'?document.getElementById('dataHealthModal'):null;if(m&&m.classList&&m.classList.contains('open'))runDataHealthCheck();}).catch(function(e){void e;});
}
if(typeof akunTertautBerisiKlienSafe==='function'){
akunTertautBerisiKlienSafe().forEach(x=>{
const _ai=(D.accounts||[]).findIndex(a=>a&&String(a.id)===String(x.accountId));
issues.push({level:'warn',title:'Akun tertaut aset memuat dana klien',detail:`Akun \"${x.nama||'?'}\" tertaut ke aset/holding dan memuat dana proyek klien. Saldo akun tertaut tidak masuk saldo pribadi, sementara dana klien tertahan tetap dikurangkan, sehingga angka bisa janggal. Pindahkan dana klien ke akun lain atau lepas tautan akun secara manual; tidak ada data yang diubah otomatis.`,actions:_ai>=0?[{label:'✏️ Buka Akun',action:'openAccModal',args:[_ai]}]:[]});
});
}
}catch(_e){if(typeof console!=='undefined'&&console.warn)console.warn('[DataHealth] cek akun tertaut dana klien dilewati:',_e&&_e.message);}
// SESI 3E — Service ↔ Reminder Integrity Guard.
// Read-only: tidak memperbaiki/menulis data. Tujuan utamanya mendeteksi
// tautan Riwayat Servis yang bisa membuat Pengingat membaca kategori/interval
// yang salah. Canonical relation tetap categoryId -> D.sparepartCats, dengan
// resolveServisCatForVehicle() hanya sebagai fallback legacy untuk log lama.
// S2818 F4/F8/F9: temuan yang punya tombol perbaikan (konfirmasi dulu, transaksi = sumber kebenaran).
// S19-D #38/#42: tiap cek dibungkus try/catch sendiri supaya satu error tidak membungkam empat cek lain,
// dan cek yang gagal tampil sebagai isu (bukan hanya console.warn) agar tidak terkesan "bersih".
const _dhSkip=(nama,e)=>{
  if(typeof console!=='undefined'&&console.warn)console.warn('[DataHealth] cek '+nama+' dilewati:',e&&e.message);
  issues.push({level:'warn',title:'Pemeriksaan dilewati karena error',detail:`Cek "${nama}" gagal dijalankan (${escapeHtml(String((e&&e.message)||e||'error tidak diketahui'))}). Hasil cek lain tetap berlaku, tetapi bagian ini belum terperiksa.`});
};
try{
  if(typeof TitipanReconcile!=='undefined'&&TitipanReconcile&&typeof TitipanReconcile.checkPinjamUtangLinkage==='function'){
    const _pl=TitipanReconcile.checkPinjamUtangLinkage();
    const _n=(_pl.amountMismatch||[]).length+(_pl.missingDebt||[]).length;
    if(_n>0)issues.push({level:'warn',title:'Utang "Pinjam Dana Titipan" tidak sinkron dengan transaksi',detail:`${(_pl.amountMismatch||[]).length} utang berbeda nominal dari transaksinya, ${(_pl.missingDebt||[]).length} transaksi pinjam belum punya utang. Perbaiki menyamakan utang belum lunas dengan nominal transaksi.`,actions:[{label:'🔧 Sinkronkan utang',action:'DataHealth.repairPinjamUtang',args:[]}]});
  }
}catch(_e){_dhSkip('sinkron utang Pinjam Dana Titipan',_e);}
try{
  const _ri=(typeof Renov!=='undefined'&&Renov&&typeof Renov.reconcileItemAccounts==='function')?Renov.reconcileItemAccounts(true):0;
  if(_ri>0)issues.push({level:'warn',title:'Item Renovasi memakai akun yang tidak valid',detail:`${_ri} item menyimpan akun yang sudah tidak ada, sementara transaksinya punya akun sendiri. Perbaiki menyamakan akun item dengan akun transaksi.`,actions:[{label:'🔧 Samakan akun item',action:'DataHealth.repairRenovItemAccounts',args:[]}]});
}catch(_e){_dhSkip('akun item Renovasi',_e);}
try{
  // S19-D #40: tanggal jauh di masa depan dicek untuk SEMUA transaksi; tombol koreksi hanya bila ID = timestamp pembuatan.
  const _yr=new Date().getFullYear();
  _dhL(D.transactions).forEach(t=>{
    if(!/^\d{4}-/.test(String(t.date||'')))return;
    if(Number(String(t.date).slice(0,4))<_yr+5)return;
    const ms=Number(t.id);
    const idIsTs=ms>1e12&&ms<4e12;
    const issue={level:'warn',title:'Transaksi bertanggal jauh di masa depan',detail:`Transaksi "${escapeHtml(t.note||t.category||'?')}" bertanggal ${escapeHtml(t.date)}`+(idIsTs?`, padahal dibuat ${_dhLocalYmd(ms)}. Kemungkinan salah ketik tahun.`:`. Kemungkinan salah ketik tahun; ID transaksi bukan penanda waktu, jadi tanggal harus dikoreksi manual.`)};
    if(idIsTs)issue.actions=[{label:'📅 Pakai tanggal pembuatan',action:'DataHealth.fixFutureTxDate',args:[String(t.id)]}];
    issues.push(issue);
  });
}catch(_e){_dhSkip('tanggal jauh di masa depan',_e);}
try{
  // S2819: nominal pecahan (bukan rupiah utuh) pada transaksi, utang, dan piutang.
  // Nilai unit/harga satuan aset & investasi memang boleh pecahan -> tidak dicek di sini.
  // S2820 (F6): log BBM/servis yang punya biaya tapi belum tertaut ke transaksi. Yang cocok tanggal+nominal+akun+kategori kendaraan
  // bisa ditautkan aman. Sisanya TIDAK dibuat transaksi otomatis (akan menambah pengeluaran & menurunkan saldo): putuskan per log.
  const _vl=DataHealth._collectUnlinkedVehicleLogs();
  if(_vl.matched.length>0)issues.push({level:'warn',title:'Log kendaraan bisa ditautkan ke transaksi yang sudah ada',detail:`${_vl.matched.length} log BBM/servis (Rp${Math.round(_vl.matched.reduce((a,m)=>a+m.log.cost,0)).toLocaleString('id-ID')}) punya transaksi dengan tanggal, nominal, akun, dan kendaraan yang sama tetapi belum tertaut. Menautkan tidak mengubah nominal atau saldo.`,actions:[{label:`🔗 Tautkan ${_vl.matched.length} log`,action:'DataHealth.linkVehicleLogs',args:[]}]});
  if(_vl.rest.length>0)issues.push({level:'warn',title:'Log kendaraan berbiaya tanpa transaksi',detail:`${_vl.rest.length} log (Rp${Math.round(_vl.rest.reduce((a,r)=>a+r.log.cost,0)).toLocaleString('id-ID')}) belum punya transaksi. Tidak dibuat otomatis karena akan menurunkan saldo akun. Contoh: ${_vl.rest.slice(0,4).map(r=>`${r.kind==='bbm'?'BBM':'Servis'} ${r.log.date} Rp${Math.round(r.log.cost).toLocaleString('id-ID')}`).join('; ')}. Catat transaksinya dari log yang memang dibayar, atau tandai abaikan.`,actions:[{label:'🙈 Abaikan sisa log',action:'DataHealth.ignoreVehicleLogsWithoutTx',args:[]}]});
}catch(_e){_dhSkip('log kendaraan tanpa transaksi',_e);}
try{
  const _fr=DataHealth._collectFractionalAmounts();
  const _frN=_fr.tx.length+_fr.debts.length+_fr.piutang.length;
  if(_frN>0)issues.push({level:'warn',title:'Nominal pecahan (bukan rupiah utuh)',detail:`${_fr.tx.length} transaksi, ${_fr.debts.length} utang, ${_fr.piutang.length} piutang memakai nominal bersen/desimal (mis. 9.145.761,35). Rupiah tidak punya pecahan, jadi saldo dan total bisa tampak janggal. Pembulatan mengubah tiap nominal paling banyak Rp0,5; backup dulu sebelum menekan tombol.`,actions:[{label:'🔢 Bulatkan nominal',action:'DataHealth.roundFractionalAmounts',args:[]}]});
}catch(_e){_dhSkip('nominal pecahan',_e);}
if(Array.isArray(D.servisLogs)){
  D.servisLogs.forEach(s=>{
    if(!s||!s.item)return;
    const vehicleId=s.vehicleId||null;
    const _sameId=s.categoryId?(D.sparepartCats||[]).filter(c=>c&&c.id===s.categoryId):[];
    // S2818 F7: ID kategori yang sama boleh ada di beberapa kendaraan -> utamakan yang cocok dgn kendaraan log.
    const linked=_sameId.find(c=>!c.vehicleId||!vehicleId||c.vehicleId===vehicleId)||_sameId[0]||null;
    if(s.categoryId&&!linked){
      issues.push({level:'warn',title:'Riwayat servis memiliki categoryId orphan',detail:`"${s.item}" (${s.date||'?'}) menyimpan categoryId "${s.categoryId}" tetapi kategori tersebut sudah tidak ada. Catatan ini tidak boleh dipakai untuk mereset Pengingat Servis.`});
      return;
    }
    if(linked&&linked.vehicleId&&vehicleId&&linked.vehicleId!==vehicleId){
      issues.push({level:'error',title:'Riwayat servis tertaut ke kategori kendaraan lain',detail:`"${s.item}" (${s.date||'?'}) untuk kendaraan "${vehicleId}" menunjuk kategori privat kendaraan "${linked.vehicleId}". Tautan ini berisiko membuat Pengingat kendaraan yang salah.`});
      return;
    }
    const resolved=(typeof resolveServisCatForVehicle==='function'&&vehicleId)
      ?resolveServisCatForVehicle(s.item,vehicleId):null;
    if(!s.categoryId&&resolved){
      issues.push({level:'warn',title:'Riwayat servis belum memiliki categoryId canonical',detail:`"${s.item}" (${s.date||'?'}) dapat dihubungkan ke kategori "${escapeHtml(resolved.name||resolved.id)}", tetapi entry masih categoryId kosong. Data lama ini masih bisa difallback, namun sebaiknya dimigrasikan ke linkage canonical.`});
    }
    const cat=linked||resolved;
    if(cat&&cat.showInReminder===true&&(!Number.isFinite(Number(cat.intervalKm))||Number(cat.intervalKm)<=0)){
      issues.push({level:'warn',title:'Kategori Pengingat aktif tetapi interval KM tidak valid',detail:`Kategori "${escapeHtml(cat.name||cat.id)}" ditandai tampil di Pengingat tetapi intervalKm belum valid. Cek 🔧 Kelola Kategori Sparepart.`});
    }
  });
}
// Guard kategori yang terdaftar untuk Pengingat tetapi tidak lagi terlihat pada
// kendaraan aktif bukan error data; vehicle visibility memang merupakan aturan
// runtime. Karena itu Sesi 3E sengaja tidak mengubah/menandai kasus tersebut.
// Preorder integrity (read-only): orphan product and fulfilled sale links are warnings, not mutations.
if(Array.isArray(D.preorders)){
const _preorderProductIds=new Set((D.products||[]).filter(Boolean).map(p=>String(p.id)));
const _preorderShopIds=new Set((D.cobek||[]).filter(Boolean).map(c=>String(c.id)));
D.preorders.forEach(po=>{
if(!po)return;
if(po.productId&&!_preorderProductIds.has(String(po.productId)))issues.push({level:'warn',title:'Preorder tertaut ke produk yang sudah dihapus',detail:`Preorder "${escapeHtml(po.id||'tanpa ID')}" menunjuk productId "${escapeHtml(po.productId)}" yang tidak ada di Etalase.`});
if(po.status==='fulfilled'&&po.shopId&&!_preorderShopIds.has(String(po.shopId)))issues.push({level:'warn',title:'Preorder dipenuhi tanpa penjualan terkait',detail:`Preorder "${escapeHtml(po.id||'tanpa ID')}" menyimpan shopId "${escapeHtml(po.shopId)}" yang tidak ditemukan di Riwayat Shop.`});
});
}
// S3129 sesi 4 (audit B1/C2/C3/C4, murni baca): tautan yatim dari LinkRegistry (modules/shared/link-registry.js).
// Tanpa tombol perbaikan & tanpa mengubah perilaku hapus (guard hapus = sesi berikutnya).
try{
  if(typeof LinkRegistry!=='undefined'&&LinkRegistry&&typeof LinkRegistry.findOrphans==='function'){
    const _lr=LinkRegistry.findOrphans(D,{ids:['billArchive.accountId','tx.kategoriId','tx.stockProductId','part.lastTxId','part.txRefs','part.priceHistory.txId']});
    const _lrMoney=typeof fmtFull==='function'?fmtFull:(n=>'Rp '+Math.round(Number(n)||0).toLocaleString('id-ID'));
    _lr.filter(o=>o.entry.id==='billArchive.accountId').forEach(o=>issues.push({level:'warn',title:'Tagihan arsip memakai akun yang sudah dihapus',detail:`Arsip tagihan "${escapeHtml(o.row.name||o.row.title||o.rowId)}" menyimpan akun "${escapeHtml(o.value)}" yang sudah tidak ada. Akun dihapus tanpa memindahkan arsip tagihan.`}));
    _lr.filter(o=>o.entry.id==='tx.kategoriId').forEach(o=>issues.push({level:'warn',title:'Transaksi Shop tertaut ke Kategori Shop yang sudah dihapus',detail:`"${escapeHtml(o.row.note||o.row.category||o.rowId)}" (${escapeHtml(o.row.date||'?')}) masih menyimpan kategori "${escapeHtml(o.value)}" yang sudah dihapus dari Master Kategori.`}));
    _lr.filter(o=>o.entry.id==='tx.stockProductId').forEach(o=>issues.push({level:'warn',title:'Pembelian stok Shop menunjuk produk yang sudah dihapus',detail:`"${escapeHtml(o.row.note||o.rowId)}" (${escapeHtml(o.row.date||'?')}, ${_lrMoney(o.row.amount)}) menunjuk produk "${escapeHtml(o.value)}" yang tidak ada. Uang sudah keluar dari akun, tetapi stok/riwayat produknya tidak ada lagi.`}));
    const _byPart=new Map();
    _lr.filter(o=>/^part\./.test(o.entry.id)).forEach(o=>{const k=String(o.rowId);const e=_byPart.get(k)||{row:o.row,ids:new Set()};e.ids.add(o.value);_byPart.set(k,e);});
    _byPart.forEach((e,k)=>issues.push({level:'warn',title:'Riwayat pembelian stok sparepart menunjuk transaksi yang sudah dihapus',detail:`Stok "${escapeHtml(e.row.name||k)}" punya ${e.ids.size} transaksi pembelian di riwayatnya yang sudah tidak ada (${[...e.ids].map(escapeHtml).join(', ')}). Cek jumlah stok dengan riwayatnya.`,actions:[{label:'🧹 Buang riwayat yatim',action:'DataHealth.repairPartHistory',args:[String(k)]}]}));
  }
}catch(_e){_dhSkip('tautan yatim (registri tautan)',_e);}
// Render SETELAH semua cek selesai: issue yang di-push di blok mana pun kini ikut tampil di ringkasan & daftar modal.
function _renderDataHealth(issues){
const _mEl=typeof document!=='undefined'?document.getElementById('dataHealthModal'):null;
if(!(_mEl&&_mEl.classList&&_mEl.classList.contains('open')))_dhOpenGroups=new Set();
const _first={},_cnt={};
issues.forEach((i,ix)=>{if(!(i.title in _first))_first[i.title]=ix;if(i.level!=='error')_cnt[i.title]=(_cnt[i.title]||0)+1;});
const _sorted=issues.slice().sort((x,y)=>{const rx=x.level==='error'?0:1,ry=y.level==='error'?0:1;if(rx!==ry)return rx-ry;return rx===1?_first[x.title]-_first[y.title]:0;});
_dhGroupTitles=[];const _gIdx={};
_sorted.forEach(i=>{if(i.level!=='error'&&_cnt[i.title]>DH_COLLAPSE_MIN&&!(i.title in _gIdx)){_gIdx[i.title]=_dhGroupTitles.length;_dhGroupTitles.push(i.title);}});
const _seenHead={};
const _seenN={};
const errCount=issues.filter(i=>i.level==='error').length;
const warnCount=issues.filter(i=>i.level==='warn').length;
const summaryEl=typeof document!=='undefined'?document.getElementById('dataHealthSummary'):null;
const listEl=typeof document!=='undefined'?document.getElementById('dataHealthList'):null;
if(!summaryEl||!listEl){
// DOM tidak tersedia (mis. harness tes / dipanggil headless): cukup kembalikan issues.
} else if(!issues.length){
summaryEl.innerHTML='✅ Tidak ditemukan masalah. Data terlihat sehat!';
listEl.innerHTML='';
} else {
summaryEl.innerHTML=`Ditemukan <b>${errCount} error</b> & <b>${warnCount} peringatan</b> dari ${D.transactions.length} transaksi, ${D.bbmLogs.length+D.servisLogs.length} catatan kendaraan, ${(D.cobek||[]).length} transaksi Shop, ${(D.workDays||[]).length} catatan absensi, ${(D.wealthSnapshots||[]).length} snapshot kekayaan, ${(D.piutang||[]).length} piutang, ${(D.debts||[]).length} utang, ${(D.budgets||[]).length} anggaran, ${(D.lifeBalanceSnapshots||[]).length} snapshot Skor Hidup Seimbang & ${(D.wishlist||[]).length} barang Prioritas Belanja.`;
// PERUBAHAN SESI B11 (QoL #5 dari rencana B1-B10): kalau issue punya
// `assetId` (baru ditambahkan di 2 cek Aset<->Investasi B4/B6/B8 di atas),
// render 1 tombol "Buka Aset" yang reuse dispatcher data-action=
// "openAssetModal" data-args="[assetId]" yang SUDAH ADA (pola sama persis
// baris list Aset di aset.js, lihat FIX-B11 md) -- 0 dispatcher baru, 0
// logic buka-modal baru di sini. Issue lain (tanpa assetId) tampilannya
// tidak berubah sama sekali.
// PERUBAHAN SESI INI (rekomendasi perbaikan data-health, lihat catatan di 2 cek
// di atas): render generik tombol `i.actions[]` (kalau ada) di samping tombol
// "📦 Buka Aset" lama (dipertahankan apa adanya utk issue berbasis assetId).
// Setiap actions[] item = {label, action, args} -- dipetakan langsung ke
// data-action/data-args dispatcher yang SUDAH ADA di seluruh app (pola sama
// persis tombol "📦 Buka Aset" di bawah), jadi 0 dispatcher baru yang perlu
// didaftarkan secara khusus di sini.
{const _g={};issues.forEach(i=>{_g[i.title]=(_g[i.title]||0)+1;});const _k=Object.keys(_g);
if(_k.length>=2)summaryEl.innerHTML+='<div class="u-fs11 u-t2 u-mt2">Rincian: '+_k.sort((x,y)=>_g[y]-_g[x]).slice(0,8).map(k=>escapeHtml(k)+' ('+_g[k]+')').join(' · ')+(_k.length>8?' · …':'')+'</div>';}
listEl.innerHTML=_sorted.map(i=>{const _capOn=i.level!=='error'&&_cnt[i.title]>DH_GROUP_CAP;const _n=(_seenN[i.title]=(_seenN[i.title]||0)+1);if(_capOn&&_n>DH_GROUP_CAP)return '';const _g=_gIdx[i.title];const _isG=_g!==undefined;const _open=_isG&&_dhOpenGroups.has(i.title);let _head='';
if(_isG&&!_seenHead[_g]){_seenHead[_g]=1;_head=`<button class="u-fs12 u-r6" style="width:100%;text-align:left;padding:8px 10px;margin-bottom:8px;border:1px dashed var(--accent4);background:transparent;color:var(--accent4);font-weight:700" data-action="DataHealth.toggleGroup" data-args="${escapeHtml(JSON.stringify([_g]))}" data-dh-head="${_g}" aria-expanded="${_open?'true':'false'}">⚠️ ${escapeHtml(i.title)} · ${_cnt[i.title]} temuan — <span data-dh-lbl>${_open?'Sembunyikan':'Lihat detail'}</span></button>`;}
return _head+`<div${_isG?` data-dh-grp="${_g}"${_open?'':' hidden'}`:''} style="padding:10px;border-radius:10px;margin-bottom:8px;background:${i.level==='error'?'var(--accent2-soft)':'var(--accent4-soft)'}">
      <div style="font-weight:700;font-size:13px;color:${i.level==='error'?'var(--accent2)':'var(--accent4)'}">${i.level==='error'?'❌':'⚠️'} ${escapeHtml(i.title)}</div>
      <div class="u-fs12 u-t2 u-mt2">${escapeHtml(i.detail)}</div>
      <div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap">
      ${i.assetId?`<button class="u-fs11 u-r6" style="padding:4px 10px;border:1px solid var(--accent4);background:transparent;color:var(--accent4)" data-action="openAssetModal" data-args="${escapeHtml(JSON.stringify([i.assetId]))}">📦 Buka Aset</button>`:''}
      ${(i.actions||[]).map(a=>`<button class="u-fs11 u-r6" style="padding:4px 10px;border:1px solid ${i.level==='error'?'var(--accent2)':'var(--accent4)'};background:transparent;color:${i.level==='error'?'var(--accent2)':'var(--accent4)'}" data-action="${escapeHtml(a.action)}" data-args="${escapeHtml(JSON.stringify(a.args||[]))}">${escapeHtml(a.label)}</button>`).join('')}
      </div>
    </div>${_capOn&&_n===DH_GROUP_CAP?`<div data-dh-note="${_g}" data-dh-grp="${_g}"${_open?'':' hidden'} class="u-fs12 u-t2" style="margin:0 0 8px;padding:6px 10px">Menampilkan ${DH_GROUP_CAP} dari ${_cnt[i.title]} temuan jenis ini. Perbaiki yang tampil lalu pindai ulang untuk melihat sisanya.</div>`:''}`;}).join('');
}
}
(D.renovProjects||[]).forEach(p=>{
const f=p&&p.pencairanFinal;if(!f||!Array.isArray(f.rows))return;
f.rows.forEach(r=>{
if(!r||r.isSelf||r.tahan||!(Number(r.jumlah)>0))return;
const open=(D.debts||[]).filter(d=>d&&!d.lunas&&d.renovBagiProjectId!=null&&String(d.renovBagiProjectId)===String(p.id)&&String(d.renovBagiOwnerId)===String(r.ownerId)&&(Number(d.nilai)||0)>0);
if(open.length)issues.push({level:'warn',title:'Hak bagi hasil berpotensi tercatat ganda',detail:`Proyek "${escapeHtml(p.name||p.id)}": bagian ${escapeHtml(r.ownerName||'pemilik')} sudah dicairkan ke rekeningnya (${fmtFull(r.jumlah)}) tetapi utang bagi hasil masih terbuka (${fmtFull(open.reduce((a,d)=>a+(Number(d.nilai)||0),0))}). Hak pemilik itu terhitung dua kali di Dana Titipan.`});
});
});
// S2917 — referensi pemilik lintas fitur (baca-saja): id yatim, nama ganda, nama basi.
try{
if(typeof OwnerRegistry!=='undefined'&&typeof OwnerRegistry.auditRefs==='function'){
const _ar=OwnerRegistry.auditRefs();
_ar.orphans.forEach(o=>issues.push({level:'warn',title:'Referensi pemilik tidak ada di daftar pemilik',detail:`Id pemilik "${escapeHtml(o.ownerId)}" dipakai di ${escapeHtml(o.kinds.join(', '))} tetapi tidak terdaftar. Cek Pengaturan > Daftar Pemilik sebelum menggabung atau mengganti nama.`}));
_ar.duplicateNames.forEach(d=>issues.push({level:'warn',title:'Nama pemilik ganda di daftar pemilik',detail:`Nama "${escapeHtml(d.name)}" terdaftar ${d.ids.length} kali. Gabungkan lewat Daftar Pemilik bila orangnya sama.`}));
_ar.staleNames.forEach(x=>issues.push({level:'warn',title:'Nama pemilik basi di salah satu fitur',detail:`${escapeHtml(x.kind)}: tertulis "${escapeHtml(x.rowName)}", daftar pemilik "${escapeHtml(x.registryName)}". Ubah nama sekali lagi lewat Daftar Pemilik untuk menyamakan.`}));
}
}catch(_eRef){console.warn('[health] cek referensi pemilik dilewati',_eRef);}
_renderDataHealth(issues);
openModal('dataHealthModal');
return issues;
}

// PERUBAHAN SESI INI (rekomendasi perbaikan data-health): namespace kecil utk
// aksi cepat yang dipicu langsung dari kartu Hasil Pemindaian Data, tanpa perlu
// buka modal lain dulu. Saat ini baru berisi 1 aksi (lepas tautan catalogId di
// Stok Sparepart yang orphan) -- sengaja dibuat sbg objek terpisah (bukan
// nambah fungsi global baru satu-satu) supaya aksi data-health berikutnya bisa
// ditambah di sini tanpa mengotori namespace global lain.
const DataHealth={
// Buka/tutup 1 grup peringatan yang diciutkan. Murni DOM + state: TIDAK memindai ulang data & tidak membuka modal.
toggleGroup(idx){
const n=Number(idx);const t=_dhGroupTitles[n];if(t===undefined)return;
const open=!_dhOpenGroups.has(t);if(open)_dhOpenGroups.add(t);else _dhOpenGroups.delete(t);
if(typeof document==='undefined'||typeof document.querySelectorAll!=='function')return;
document.querySelectorAll('[data-dh-grp="'+n+'"]').forEach(el=>{el.hidden=!open;});
document.querySelectorAll('[data-dh-head="'+n+'"]').forEach(el=>{el.setAttribute('aria-expanded',open?'true':'false');const l=el.querySelector?el.querySelector('[data-dh-lbl]'):null;if(l)l.textContent=open?'Sembunyikan':'Lihat detail';});
},
// Lepas tautan p.catalogId (BUKAN hapus stoknya) utk 1 baris D.partsStock,
// lalu simpan & refresh ulang modal Hasil Pemindaian Data supaya kartu warning
// terkait langsung hilang. idx = index asli di D.partsStock (lihat cek
// "Stok sparepart tertaut ke part katalog yang sudah dihapus" di atas).
async repairPinjamUtang(){
if(typeof TitipanReconcile==='undefined'||!TitipanReconcile||typeof TitipanReconcile.repairPinjamUtangLinkage!=='function'){toast('⚠️ Modul rekonsiliasi Titipan tidak tersedia');return;}
if(typeof askConfirm==='function'&&!await askConfirm('Samakan nominal utang "Pinjam Dana Titipan" (yang belum lunas) dengan nominal transaksinya, dan buat utang untuk transaksi pinjam yang belum punya? Utang yang sudah lunas tidak diubah.',{title:'Sinkronkan utang titipan',okText:'Ya, sinkronkan'}))return;
const r=TitipanReconcile.repairPinjamUtangLinkage();
if(r&&(r.blocked||r.persisted===false)){toast(r.blocked?'⚠️ Data berubah di tab lain. Muat ulang halaman lalu coba lagi.':'⚠️ Gagal menyimpan, perubahan dibatalkan');return;}
toast(`🔧 ${r.fixed} utang disamakan, ${r.created} utang dibuat`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
},
_collectUnlinkedVehicleLogs(){
const txs=D.transactions||[],veh=D.vehicles||[];
const used=new Set();
[D.bbmLogs,D.servisLogs].forEach(L=>(L||[]).forEach(l=>{if(l&&l.txLinkId!=null&&l.txLinkId!=='')used.add(String(l.txLinkId));}));
const taken=new Set();
const matched=[],rest=[];
[['bbm',D.bbmLogs,'bbmLinkId'],['servis',D.servisLogs,'servisLinkId']].forEach(([kind,list,linkKey])=>(list||[]).forEach(l=>{
if(!l||!(Number(l.cost)>0)||(l.txLinkId!=null&&l.txLinkId!=='')||l.txSkip===true)return;
const vName=String((veh.find(v=>v&&String(v.id)===String(l.vehicleId))||{}).name||'').trim().toLowerCase();
const c=txs.filter(t=>t&&t.type==='expense'&&t.date===l.date&&Math.abs(Number(t.amount)-Number(l.cost))<1&&!used.has(String(t.id))&&!taken.has(String(t.id))&&!t.bbmLinkId&&!t.servisLinkId&&(!l.accountId||t.accountId===l.accountId)&&vName&&String(t.category||'').trim().toLowerCase()===vName);
if(c.length===1){taken.add(String(c[0].id));matched.push({kind,linkKey,log:l,tx:c[0]});}else rest.push({kind,log:l});
}));
return{matched,rest};
},
async linkVehicleLogs(){
const r=DataHealth._collectUnlinkedVehicleLogs();
if(!r.matched.length){toast('✅ Tidak ada log yang bisa ditautkan');return;}
if(typeof askConfirm==='function'&&!await askConfirm(`Tautkan ${r.matched.length} log BBM/servis ke transaksi yang cocok (tanggal, nominal, akun, kendaraan sama)? Nominal dan saldo tidak berubah.`,{title:'Tautkan log kendaraan',okText:'Ya, tautkan'}))return;
r.matched.forEach(m=>{
m.log.txLinkId=m.tx.id;
const patch={};patch[m.linkKey]=m.log.id;
if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.patchMetaById==='function')FinanceTxSOT.patchMetaById(m.tx.id,patch);else m.tx[m.linkKey]=m.log.id;
});
if(typeof save==='function')save();
toast(`🔗 ${r.matched.length} log ditautkan ke transaksi`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
},
async ignoreVehicleLogsWithoutTx(){
const r=DataHealth._collectUnlinkedVehicleLogs();
if(!r.rest.length){toast('✅ Tidak ada log tersisa');return;}
if(typeof askConfirm==='function'&&!await askConfirm(`Tandai ${r.rest.length} log berbiaya tanpa transaksi sebagai "abaikan"? Tidak ada transaksi dibuat dan data log tetap utuh; temuan ini hanya berhenti muncul untuk log tersebut.`,{title:'Abaikan sisa log',okText:'Ya, abaikan'}))return;
r.rest.forEach(x=>{x.log.txSkip=true;});
if(typeof save==='function')save();
toast(`🙈 ${r.rest.length} log ditandai abaikan`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
},
_collectFractionalAmounts(){
const isFrac=v=>typeof v==='number'&&isFinite(v)&&Math.abs(v-Math.round(v))>1e-6;
return{
tx:(D.transactions||[]).filter(t=>t&&isFrac(t.amount)),
debts:(D.debts||[]).filter(d=>d&&isFrac(d.nilai)),
piutang:(D.piutang||[]).filter(p=>p&&isFrac(p.nilai))
};
},
async roundFractionalAmounts(){
const f=DataHealth._collectFractionalAmounts();
const n=f.tx.length+f.debts.length+f.piutang.length;
if(!n){toast('✅ Tidak ada nominal pecahan');return;}
if(typeof askConfirm==='function'&&!await askConfirm(`Bulatkan ${f.tx.length} transaksi, ${f.debts.length} utang, ${f.piutang.length} piutang ke rupiah terdekat? Tiap nominal berubah paling banyak Rp0,5. Disarankan backup dulu.`,{title:'Bulatkan nominal',okText:'Ya, bulatkan'}))return;
f.tx.forEach(t=>{const v=Math.round(t.amount);if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.updateById==='function')FinanceTxSOT.updateById(t.id,{amount:v});else t.amount=v;});
const W=(typeof BillDebtPiutangCanonicalWriter!=='undefined')?BillDebtPiutangCanonicalWriter:null;
const fix=(key,list)=>list.forEach(x=>{const v=Math.round(x.nilai);if(W&&typeof W.updateById==='function')W.updateById(key,x.id,d0=>Object.assign(d0,{nilai:v}));else x.nilai=v;});
fix('debts',f.debts);fix('piutang',f.piutang);
if(typeof save==='function')save();
toast(`🔢 ${n} nominal dibulatkan ke rupiah utuh`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
},
async repairRenovItemAccounts(){
if(typeof Renov==='undefined'||!Renov||typeof Renov.reconcileItemAccounts!=='function'){toast('⚠️ Modul Renovasi tidak tersedia');return;}
const n=Renov.reconcileItemAccounts(false);
toast(`🔧 ${n} item Renovasi disamakan akunnya dengan transaksi`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
},
async fixFutureTxDate(txId){
const t=(D.transactions||[]).find(x=>x&&String(x.id)===String(txId));
if(!t){toast('⚠️ Transaksi tidak ditemukan');return;}
const _ms=Number(t.id);
if(!(_ms>1e12&&_ms<4e12)){toast('⚠️ ID transaksi bukan penanda waktu, koreksi tanggal manual');return;}
const d=_dhLocalYmd(_ms);
if(typeof askConfirm==='function'&&!await askConfirm(`Ubah tanggal transaksi dari ${t.date} menjadi ${d} (tanggal pembuatan)?`,{title:'Koreksi tanggal',okText:'Ya, ubah'}))return;
if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.updateById==='function')FinanceTxSOT.updateById(t.id,{date:d});else t.date=d;
if(typeof save==='function')save();
toast('📅 Tanggal transaksi dikoreksi');
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
},
// S3130 (C3): buang entri riwayat pembelian (priceHistory/txRefs/lastTxId) yang menunjuk transaksi yang sudah tidak ada.
// Stok (qty) dan harga rata-rata TIDAK diubah: pemilik memeriksa stok fisik sendiri. Eksplisit lewat konfirmasi.
async repairPartHistory(partId){
const p=(D.partsStock||[]).find(x=>x&&String(x.id)===String(partId));
if(!p){toast('⚠️ Item stok tidak ditemukan (coba pindai ulang).');return;}
const txIds=new Set((D.transactions||[]).filter(Boolean).map(t=>String(t.id)));
const gone=x=>x!=null&&x!==''&&!txIds.has(String(x));
const ph=(Array.isArray(p.priceHistory)?p.priceHistory:[]).filter(h=>!(h&&gone(h.txId)));
const refs=(Array.isArray(p.txRefs)?p.txRefs:[]).filter(x=>!gone(x));
const n=(Array.isArray(p.priceHistory)?p.priceHistory.length:0)-ph.length;
const m=(Array.isArray(p.txRefs)?p.txRefs.length:0)-refs.length;
if(n+m===0&&!gone(p.lastTxId)){toast('ℹ️ Tidak ada riwayat yatim pada item ini.');return;}
if(typeof askConfirm==='function'&&!await askConfirm(`Buang ${n} entri riwayat harga dan ${m} rujukan transaksi yang transaksinya sudah tidak ada dari stok "${escapeHtml(p.name)}"? Jumlah stok dan harga rata-rata TIDAK diubah; cek stok fisik setelahnya.`))return;
if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.update!=='function')throw new Error('StockCommandSOT wajib tersedia untuk merapikan riwayat stok');
const last=ph[ph.length-1];
const r=StockCommandSOT.update(p.id,{priceHistory:ph,txRefs:refs,lastTxId:gone(p.lastTxId)?(last&&last.txId!=null?last.txId:null):p.lastTxId},{saveNow:false});
if(!r.ok)throw new Error(r.code||'STOCK_HISTORY_REPAIR_FAILED');
if(typeof save==='function')save();
toast(`🧹 Riwayat yatim stok "${p.name}" dibuang`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
if(typeof renderStockList==='function')renderStockList();
},
unlinkStockCatalog(idx){
const p=(D.partsStock||[])[idx];
if(!p){toast('⚠️ Item stok tidak ditemukan (mungkin sudah berubah urutannya, coba pindai ulang).');return;}
if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.update!=='function')throw new Error('StockCommandSOT wajib tersedia untuk melepas tautan katalog stok');
const r=StockCommandSOT.update(p.id,{catalogId:undefined},{saveNow:false});
if(!r.ok)throw new Error(r.code||'STOCK_CATALOG_UNLINK_FAILED');
delete r.part.catalogId;
if(typeof save==='function')save();
toast(`🔓 Tautan katalog utk "${p.name}" dilepas`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
if(typeof renderStockList==='function')renderStockList();
},
// correctNegativeStock(idx) — PERUBAHAN SESI INI (audit data-health backup
// 2026-08-16, temuan prioritas #1 "Stok sparepart minus"): tombol koreksi
// cepat dari kartu Hasil Pemindaian Data, pola SAMA PERSIS
// unlinkStockCatalog() di atas (idx = index asli D.partsStock, cukup ubah 1
// field lalu save()+refresh, TIDAK ada rumus baru). Sengaja tanya konfirmasi
// dulu (askConfirm) karena ini MENGUBAH angka stok, beda dgn
// unlinkStockCatalog() yang cuma melepas referensi -- dan sengaja HANYA
// menyentuh field `qty` (set ke 0), tidak menyentuh priceHistory/txRefs/
// avgPrice supaya riwayat pembelian & harga rata-rata tetap utuh apa adanya,
// murni koreksi jumlah fisik saat ini (persis kelas aksi "Koreksi Stok"
// yang sudah ada di modal Produk Shop, cuma versi ringkas utk Stok
// Sparepart yang belum punya field koreksi terpisah).
async correctNegativeStock(idx){
const p=(D.partsStock||[])[idx];
if(!p){toast('⚠️ Item stok tidak ditemukan (mungkin sudah berubah urutannya, coba pindai ulang).');return;}
const before=p.qty||0;
if(typeof askConfirm==='function'){
const ok=await askConfirm(`Koreksi stok "${p.name}" dari ${before} jadi 0? Riwayat pembelian/pemakaian TIDAK diubah, ini cuma koreksi jumlah fisik saat ini.`,{danger:false,okText:'Ya, Koreksi ke 0'});
if(!ok)return;
}
if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.setQty!=='function')throw new Error('StockCommandSOT wajib tersedia untuk koreksi stok');
const sr=StockCommandSOT.setQty(p.id,0,{reason:'data-health-correct-negative',source:'data-health-check',journal:true,saveNow:false});
if(!sr.ok)throw new Error(sr.code||'STOCK_CORRECTION_FAILED');
if(typeof save==='function')save();
toast(`0️⃣ Stok "${p.name}" dikoreksi dari ${before} jadi 0`);
if(typeof runDataHealthCheck==='function')runDataHealthCheck();
if(typeof renderStockList==='function')renderStockList();
}
};
// BUGFIX (audit "tombol Lepas Tautan Katalog belum berfungsi"): DataHealth
// didefinisikan sbg `const` top-level TAPI tidak pernah di-window-expose --
// dispatcher klik global (features-helpers-global-security.js,
// _dataActionClickHandler()) selalu resolve data-action="X.method" lewat
// window[X][method], jadi tanpa baris ini window.DataHealth selalu undefined
// & tombol "🔓 Lepas Tautan Katalog" gagal DIAM-DIAM (toast "Tombol ini
// belum berfungsi (DataHealth.unlinkStockCatalog)"). Bug class ini sama
// persis dgn s345/s346/s347/s348 (lihat scripts/verify-window-expose.js) --
// TAPI lolos dari lint gate otomatis itu karena action-nya ditulis sbg
// field `action:'DataHealth.unlinkStockCatalog'` di dalam objek `issues`
// (dirender ke atribut data-action secara DINAMIS saat modal dibangun),
// bukan literal string `data-action="DataHealth.unlinkStockCatalog"` yang
// discan lint gate itu -- blind spot scanner statis, bukan gate-nya salah.
// Pola expose sama persis TitipanReconcile/TitipanSync (lihat modules/finance/).
if (typeof window !== 'undefined') window.DataHealth = DataHealth;
