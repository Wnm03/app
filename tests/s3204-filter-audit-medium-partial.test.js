'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('S1: grafik, saldo akun, dan proyeksi arus kas diberi batasan cakupan filter',()=>{
 const html=read('index.html');
 assert.match(html,/Tren 6 bulan terakhir; mengikuti basis Pribadi\/Fisik, bukan filter\/periode laporan/);
 assert.match(html,/Saldo akun saat ini; tidak terpengaruh filter\/periode laporan/);
 assert.match(html,/Proyeksi global 30 hari; tidak terpengaruh filter\/periode laporan/);
});

test('S2: hitungan dan rata-rata Laporan memakai jumlah transaksi pada basis aktif',()=>{
 const src=read('modules/shared/modules-render-b.js');
 assert.match(src,/const _lapCountBasis=.*txs\.filter\(t=>!isAliranKlienSafe\(t\)\):txs/);
 assert.match(src,/lapCount'\)\.textContent=_lapCountBasis\.length/);
 assert.match(src,/aliran klien tidak dihitung di basis Pribadi/);
});

test('S3: kartu ringkasan bulan memakai scope transaksi ringkasan terpisah dari filter daftar',()=>{
 const html=read('index.html'),src=read('modules/finance/filter-laporan.js');
 assert.match(html,/id="keuSummaryFilterNote"/);
 assert.match(html,/\["keuangan-summary", "income"/);
 assert.match(src,/scope==='keuangan-summary'/);
});

test('S4: filter Tagihan mendukung jenis dan pencarian nama tanpa menghapus status/kategori',()=>{
 const html=read('index.html'),src=read('modules/shared/modules-render.js'),state=read('modules/finance/tagihan-kalender.js');
 assert.match(html,/id="billFilterKind"/); assert.match(html,/id="billFilterSearch"/);
 assert.match(state,/billFilterKind='all', billFilterSearch=''/);
 assert.match(src,/b\.kind!==billFilterKind/); assert.match(src,/hay\.includes\(q\)/);
 assert.equal(state.trimEnd().split(/\r?\n/).length,1599,'tagihan-kalender.js harus tetap 1599 baris');
});

test('S5: pencarian transaksi meliputi tanggal, proyek, dan nama pemilik',()=>{
 const src=read('modules/finance/filter-laporan.js');
 assert.match(src,/t\.date,project&&project\.name,ownerNames/);
});

test('S3: label dan klik kartu ringkasan tetap jelas saat filter daftar aktif',()=>{
 const html=read('index.html'),src=read('modules/shared/modules-render-b.js');
 assert.match(html,/Ringkasan bulan ini tidak terpengaruh filter daftar transaksi/);
 assert.match(src,/keuSummaryFilterNote/);
});

test('S6: filter Laporan menyediakan penanggung, kategori/komponen servis, dan pencarian',()=>{
 const html=read('index.html'),filters=read('modules/finance/filter-laporan.js'),render=read('modules/shared/modules-render-b.js');
 for(const id of ['fPenanggung','fServiceCategory','fServiceComponent','fSearch'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(filters,/penanggung:document\.getElementById\('fPenanggung'\)/);
 assert.match(filters,/serviceCategory:document\.getElementById\('fServiceCategory'\)/);
 assert.match(filters,/search:\(document\.getElementById\('fSearch'\)/);
 assert.match(render,/txMatchesSearch\(t,f\.search\)/);
});

test('S7: periode Tahun Ini dapat dinavigasi terpisah untuk Laporan dan daftar Keuangan',()=>{
 const html=read('index.html'),src=read('modules/finance/tx-list-cashflow.js');
 assert.match(html,/id="lapYearNav"/);assert.match(html,/id="txListYearNav"/);
 assert.match(src,/function changeLapYear\(dir\)/);assert.match(src,/function changeTxListYear\(dir\)/);
 assert.match(src,/now\.getFullYear\(\)\+\(typeof lapYearOffset/);assert.match(src,/now\.getFullYear\(\)\+\(typeof txListYearOffset/);
});

test('S8: Riwayat BBM dan Servis punya pencarian, Riwayat BBM punya filter jenis',()=>{
 const html=read('index.html'),fuel=read('car-notes.js'),service=read('modules/vehicle/servis-b.js');
 assert.match(html,/id="bbmHistoryJenis"/);assert.match(html,/id="bbmHistorySearch"/);assert.match(html,/id="servisHistorySearch"/);
 assert.match(fuel,/_listLogs=logs\.filter/);assert.match(service,/_historySearch/);
});

test('S9: Piutang dan Utang menyediakan filter status, pemilik terkait, dan pencarian',()=>{
 const html=read('index.html'),src=read('modules/finance/piutang-utang.js');
 for(const id of ['piutangFilterStatus','piutangFilterOwner','piutangFilterSearch','debtFilterStatus','debtFilterOwner','debtFilterSearch'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(src,/function filterPiutangUtangRows\(kind,rows\)/);
 assert.match(src,/x\.autoTitipanOwnerId\|\|x\.linkedOwnerId\|\|x\.ownerId/);
});

test('S10: Shop menyediakan pencarian riwayat penjualan, pelanggan, dan produsen',()=>{
 const html=read('index.html'),src=read('modules/shop/cobek-order.js'),bridge=read('modules/shop/cobek-io.js');
 for(const id of ['shopHistorySearch','customerSearch','produsenSearch'])assert.ok(html.includes(`id="${id}"`),id);
 assert.match(src,/customer\.name,customer\.phone,customer\.address,acc&&acc\.name,method,items/);
 assert.match(src,/customerSearch/);assert.match(src,/produsenSearch/);
 assert.match(bridge,/function onShopHistorySearchInput/);assert.match(bridge,/function onShopDirectorySearchInput/);
});

test('S10 regresi: input cari Pelanggan/Produsen memakai data-oninput + data-oninput-args (bukan pemanggilan fungsi inline)',()=>{
 const html=read('index.html');
 for(const [id,arg] of [['customerSearch','customer'],['produsenSearch','produsen']]){
  const tag=(html.match(new RegExp(`<input[^>]*id="${id}"[^>]*>`))||[''])[0];
  assert.ok(tag,id);
  assert.match(tag,/data-oninput="onShopDirectorySearchInput"/);
  assert.ok(tag.includes(`data-oninput-args='["${arg}"]'`),id+' args');
  assert.doesNotMatch(tag,/data-oninput="[^"]*\(/,id+' tidak boleh memuat tanda kurung');
 }
});
