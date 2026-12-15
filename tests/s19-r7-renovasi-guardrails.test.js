'use strict';
// R7 #90-93: jaga piutang talangan, perubahan proyek, pemasukan kas, dan refund.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadSource}=require('./helpers/loadSource');

const source=fs.readFileSync('modules/home/renovasi.js','utf8');

test('R7 #92: pemasukan proyek Catatan saja dikeluarkan dari sumber panel dan semua ekspor',()=>{
 const D={transactions:[
  {id:'a',type:'income',renovDpProjectId:'p',amount:300000},
  {id:'b',type:'income',renovDpProjectId:'p',amount:900000,hitungKas:false},
  {id:'c',type:'income',renovDpProjectId:'q',amount:500000}
 ]};
 const ctx=loadSource(['modules/home/renovasi.js'],{D,sameId:(a,b)=>String(a)===String(b)},['renovIncoming']);
 assert.deepEqual(Array.from(ctx.renovIncoming({id:'p'}),x=>x.id),['a']);
 /* S3358: +1 = renovKlienReport (laporan proyek klien) juga memakai renovIncoming. */assert.equal((source.match(/dpTxs=renovIncoming\(p\)/g)||[]).length,5);
});

test('R7 #91: batal konfirmasi klasifikasi tidak mengubah objek proyek yang sedang diedit',()=>{
 const project={id:'p1',name:'Lama',catatan:'catatan lama',klien:'Klien',rab:100000,dana:'pribadi',items:[],labaLedger:[]};
 const fields={renovProjName:{value:'Nama Baru'},renovProjNote:{value:'Catatan baru'},renovProjClient:{value:'Klien baru'},renovProjRab:{value:'200000'},renovProjLokasi:{value:'Magelang'},renovProjDana:{value:'klien'}};
 let saved=0;
 const ctx=loadSource(['modules/home/renovasi.js'],{
  D:{renovProjects:[project],profile:{nama:'Pemilik'},transactions:[],accounts:[]},
  document:{getElementById:id=>fields[id]||null},
  sameId:(a,b)=>String(a)===String(b),renovDanaTertahan:()=>0,
  confirm:()=>false,toast:()=>{},save:()=>{saved++;return true},fmtFull:String,
 },['Renov']);
 ctx.Renov.projEditId='p1';
 ctx.Renov.saveProject();
 assert.deepEqual({...project},{id:'p1',name:'Lama',catatan:'catatan lama',klien:'Klien',rab:100000,dana:'pribadi',items:[],labaLedger:[]});
 assert.equal(saved,0);
});

test('R7 #93: refund melebihi dana tertahan ditolak sebelum transaksi dibuat',async()=>{
 let created=0;const fields={renovRefundAmount:{value:'500000'},renovRefundAccount:{value:'self'},renovRefundDate:{value:'2026-11-29'},renovRefundNote:{value:''}};
 const project={id:'p1',name:'Proyek',dana:'klien',items:[],labaLedger:[]};
 const ctx=loadSource(['modules/home/renovasi.js'],{
  D:{renovProjects:[project],accounts:[{id:'self',name:'Kas Pribadi',ownership:'SELF',includeInBalance:true}],transactions:[{id:'dp1',type:'income',amount:300000,accountId:'self',date:'2026-11-01',renovDpProjectId:'p1'}]},document:{getElementById:id=>fields[id]||null},
  sameId:(a,b)=>String(a)===String(b),isAccOwnershipSelf:()=>true,
  getCatsByType:()=>[{name:'Renovasi'}],FinanceTxSOT:{create:()=>{created++;return{id:'tx1'}},removeById:()=>true},
  save:()=>true,toast:()=>{},fmtFull:n=>'Rp '+n,uid:()=> 'tx1',
 },['Renov']);
 ctx.Renov._refundProjectId='p1';
 await ctx.Renov.submitRefund();
 assert.equal(created,0);
});

test('R7 #90 [baca-sumber]: penghapusan pembayaran menghapus piutang talangan belum lunas dan melindungi yang sudah lunas',()=>{
 assert.match(source,/linkedTalangan&&linkedTalangan\.lunas/);
 assert.match(source,/renovRemoveUnpaidTalanganPiutang\(x=>sameId\(x\.renovPaymentId,paymentId\)\)/);
 assert.match(source,/linkedPaidTalangan\).*return;/);
});
