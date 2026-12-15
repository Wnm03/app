'use strict';
// S3352 — kunci perilaku hasil audit browser: penanggung otomatis, konfirmasi saldo titipan, item upah yatim, CSV sumber dana + absensi.
const test=require('node:test');const assert=require('node:assert');const fs=require('node:fs');const path=require('node:path');
const rd=(f)=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
test('bayar upah mengisi deductionOwnerId untuk akun satu pemilik',()=>{
  const s=rd('modules/business/tukang-absensi.js');
  assert.match(s,/_ow\.length===1[\s\S]{0,80}_meta\.deductionOwnerId=_ow\[0\]\.ownerId/);
  assert.ok(s.indexOf('_meta.deductionOwnerId')<s.indexOf('FinanceTxSOT.patchMetaById(txId,_meta)'));
});
test('konfirmasi saldo titipan tidak cukup di bayar item dan bayar upah',()=>{
  assert.match(rd('modules/home/renovasi.js'),/renovTitipanShortfall\(accountId,deductionOwnerId,amount\)[\s\S]{0,1800}askConfirm\(_sf\.msg\)/);
  assert.match(rd('modules/finance/transaksi-b.js'),/renovTitipanShortfall\([\s\S]{0,600}askConfirm\(_sf\.msg\)/);
});
test('hapus transaksi upah menghapus item upah otomatis (bukan menyisakan rencana belum dibayar)',()=>{
  assert.match(rd('modules/home/renovasi.js'),/tukangPaymentEntryIds[\s\S]{0,300}p\.items=p\.items\.filter\(x=>!sameId\(x\.id,it\.id\)\)/);
});
test('CSV proyek memuat seksi SUMBER DANA dan ABSENSI TUKANG',()=>{
  const s=rd('modules/home/renovasi.js');
  assert.ok(s.includes("'=== SUMBER DANA ==='")&&s.includes("'=== ABSENSI TUKANG ==='"));
});
test('peringatan titipan memakai sisa pemilik (kartu Dana Titipan) selain saldo akun',()=>{
  const s=rd('modules/finance/tx-renov.js');
  assert.match(s,/function renovTitipanPayWarning\(accountId,ownerId,amount\)/);
  assert.match(s,/DanaTitipanPortfolioAPI\.build\(\)[\s\S]{0,900}_ownerAlign\(o\)\.sisa/);
});
