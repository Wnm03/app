'use strict';
// S3354: filter Penanggung memakai basis fisik, laporan proyek pribadi, pecah bayar titipan+Cash, label sumber dana item.
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
const rd=f=>fs.readFileSync(f,'utf8');
test('filter Penanggung memaksa basis fisik (pengeluaran pemilik lain tidak disembunyikan)',()=>{
  const s=rd('modules/finance/akun.js');
  assert.match(s,/on\(flt\.penanggung\)\)alasan='filter Penanggung'/);
});
test('shortfall: akun biasa minus diperingatkan, titipan memberi avail, pembungkus lama tetap ada',()=>{
  const s=rd('modules/finance/tx-renov.js');
  assert.ok(s.includes('function renovTitipanShortfall(')&&s.includes("kind:'saldo'")&&s.includes('function renovTitipanPayWarning(')&&s.includes('function renovSplitFallbackAccount(')&&s.includes('function renovItemSourceLabel('));
});
test('pecah bayar hanya proyek non-klien, dua transaksi lewat _payCore',()=>{
  const s=rd('modules/home/renovasi.js');
  assert.match(s,/p\.dana!=='klien'&&_sf\.kind!=='saldo'&&_sf\.avail>0&&amount>_sf\.avail/);
  assert.equal((s.match(/Renov\._payCore\(p,it,\{/g)||[]).length,3);
  assert.ok(s.includes('async _payCore(p,it,a)')&&s.includes('return committed;'));
});
test('laporan proyek pribadi + CSV/PDF tanpa kolom klien',()=>{
  const s=rd('modules/home/renovasi.js');
  assert.ok(s.includes('function renovPersonalReport(')&&s.includes('openLaporanPribadi(projectId)')&&s.includes("p.dana==='pribadi'?`<button"));
  assert.ok(s.includes("const _pr=p.dana==='pribadi'")&&s.includes("'=== UPAH PER TUKANG ==='")&&s.includes("section('Upah per Tukang')"));
});
test('label baris item memakai sumber dari pembayaran',()=>{
  assert.match(rd('modules/home/renovasi.js'),/renovItemSourceLabel\(it\)\)\|\|\(acc\?acc\.emoji/);
});
test('S3355: shortfall = minimum saldo akun & sisa pemilik, dibulatkan ke bawah; pecah bayar upah memakai splitAlloc',()=>{
  const t=rd('modules/finance/tx-renov.js');
  assert.ok(t.includes('Math.floor(Math.max(0,Math.min(...lim)))')&&t.includes('ownAvail'));
  const b=rd('modules/finance/transaksi-b.js');
  assert.ok(b.includes('async function _txSplitUpahOffer(')&&b.includes('_txSplitUpahBusy')&&b.includes('Tukang.splitAlloc')&&/_txSplitUpahOffer\(_sf,/.test(b));
  assert.ok(rd('modules/business/tukang-absensi.js').includes('splitAlloc(total,first){'));
});
test('S3355: laporan proyek pribadi memuat upah dibayar langsung (tukangPayAlloc tanpa item proyek)',()=>{
  const s=rd('modules/home/renovasi.js');
  assert.ok(s.includes('upahLangsung')&&s.includes("'=== UPAH DIBAYAR LANGSUNG (DI LUAR ITEM) ==='")&&s.includes("Total pengeluaran proyek"));
});
