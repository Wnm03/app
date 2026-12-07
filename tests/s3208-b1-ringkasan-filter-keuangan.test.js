'use strict';
// S3208 (B1): ringkasan hasil (jumlah + total) untuk semua filter daftar Keuangan.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { loadSource } = require('./helpers/loadSource');

function ctx(){
  return loadSource(['modules/finance/filter-laporan.js'],
    {D:{accounts:[],transactions:[]},escapeHtml:s=>String(s),fmt:n=>'Rp'+n,uid:()=>1,sameId:(a,b)=>String(a)===String(b),save:()=>{},toast:()=>{},todayStr:()=>'2026-12-07'},
    ['keuFilterSummaryText','penanggungSummaryText']);
}
const F=(o)=>Object.assign({tipe:'semua',kat:'semua',sub:'semua',acc:'semua',method:'semua',proyek:'semua',sumber:'semua',penanggung:'semua',classification:'semua',serviceCategory:'semua',serviceComponent:'semua',search:''},o||{});

test('B1: tanpa filter aktif -> kosong',()=>{
  assert.equal(ctx().keuFilterSummaryText([{type:'expense',amount:5}],F()),'');
  assert.equal(ctx().keuFilterSummaryText([],null),'');
});
test('B1: hanya Penanggung aktif -> teks lama S3124 dipertahankan',()=>{
  const t=ctx().keuFilterSummaryText([{type:'expense',amount:100},{type:'expense',amount:250}],F({penanggung:'titipan'}),'Dana Titipan');
  assert.equal(t,'Dana Titipan: 2 pengeluaran · Total Rp350');
});
test('B1: filter kategori (semua pengeluaran) -> jumlah + Keluar',()=>{
  const t=ctx().keuFilterSummaryText([{type:'expense',amount:100},{type:'expense',amount:250}],F({kat:'Makan'}));
  assert.equal(t,'2 transaksi · Keluar Rp350 (2)');
});
test('B1: campuran masuk/keluar -> selisih; transfer terpisah & tak dihitung',()=>{
  const l=[{type:'income',amount:1000},{type:'expense',amount:400},{type:'transfer_out',amount:999},{type:'transfer_in',amount:999}];
  const t=ctx().keuFilterSummaryText(l,F({search:'x'}));
  assert.equal(t,'4 transaksi · Masuk Rp1000 · Keluar Rp400 · Selisih Rp600 · 2 transfer (tidak dihitung)');
});
test('B1: selisih negatif diberi tanda minus',()=>{
  const t=ctx().keuFilterSummaryText([{type:'income',amount:100},{type:'expense',amount:300}],F({acc:'a1'}));
  assert.match(t,/Selisih -Rp200/);
});
test('B1: hasil kosong -> pesan 0 transaksi; Penanggung + filter lain -> format umum',()=>{
  assert.equal(ctx().keuFilterSummaryText([],F({kat:'Makan'})),'0 transaksi cocok dengan filter');
  const t=ctx().keuFilterSummaryText([{type:'expense',amount:50}],F({penanggung:'self',kat:'Makan'}),'Milik Sendiri');
  assert.equal(t,'1 transaksi · Keluar Rp50 (1)');
});
test('B1: updatePenanggungSummary memakai keuFilterSummaryText & render tetap memanggilnya',()=>{
  const a=fs.readFileSync(path.join(__dirname,'..','modules/finance/filter-laporan.js'),'utf8');
  assert.ok(a.includes('const txt=keuFilterSummaryText(list,f,label);'));
  const b=fs.readFileSync(path.join(__dirname,'..','modules/shared/modules-render-b.js'),'utf8');
  assert.ok(b.includes("typeof updatePenanggungSummary==='function')updatePenanggungSummary(sorted,kf)"));
});
