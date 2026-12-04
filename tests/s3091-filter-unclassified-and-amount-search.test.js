'use strict';
// S3091: filter Klasifikasi "Belum terklasifikasi" (pengeluaran tanpa 7 kelas) dan pencarian nominal.
const test=require('node:test');const assert=require('node:assert');const fs=require('fs');const path=require('path');const vm=require('vm');
const ROOT=path.join(__dirname,'..');
const src=fs.readFileSync(path.join(ROOT,'modules/finance/filter-laporan.js'),'utf8');
const ctx={console,D:{accounts:[{id:'a1',name:'Kas'}],servisLogs:[]},FinanceCategorySOT:{resolveSeven:t=>t.category==='BPJS'?'WAJIB':null},document:{getElementById:()=>null},window:{},Promise,String,Math,Number};
vm.createContext(ctx);vm.runInContext(src+';this.__f={txMatchesFilters,txMatchesSearch};',ctx);
const {txMatchesFilters,txMatchesSearch}=ctx.__f;
const base={tipe:'semua',kat:'semua',sub:'semua',acc:'semua',method:'semua',proyek:'semua',sumber:'semua',classification:'semua'};
const ex=(c)=>({type:'expense',category:c,accountId:'a1',amount:50000,note:'x'});
test('S3091: __none hanya pengeluaran tanpa kelas',()=>{
  const f={...base,classification:'__none'};
  assert.strictEqual(txMatchesFilters(ex('Zzz'),f),true);
  assert.strictEqual(txMatchesFilters(ex('BPJS'),f),false);
  assert.strictEqual(txMatchesFilters({type:'income',category:'Gaji',amount:1},f),false);
  assert.strictEqual(txMatchesFilters({type:'transfer_out',category:'T',amount:1},f),false);
});
test('S3091: kelas biasa tidak berubah',()=>{
  const f={...base,classification:'WAJIB'};
  assert.strictEqual(txMatchesFilters(ex('BPJS'),f),true);
  assert.strictEqual(txMatchesFilters(ex('Zzz'),f),false);
});
test('S3091: pencarian nominal (berformat) dan teks lama tetap jalan',()=>{
  const t=ex('Zzz');t.amount=1250000;
  assert.strictEqual(txMatchesSearch(t,'1250000'),true);
  assert.strictEqual(txMatchesSearch(t,'1.250.000'),true);
  assert.strictEqual(txMatchesSearch(t,'rp 1,250,000'),true);
  assert.strictEqual(txMatchesSearch(t,'250'),true);
  assert.strictEqual(txMatchesSearch(t,'99'),false);       // <3 digit tidak dicocokkan ke nominal
  assert.strictEqual(txMatchesSearch(t,'777'),false);
  assert.strictEqual(txMatchesSearch(t,'zzz'),true);       // kategori
  assert.strictEqual(txMatchesSearch(t,'kas'),true);       // nama akun
  assert.strictEqual(txMatchesSearch(t,''),true);
});
test('S3091: opsi dropdown ada di Keuangan dan Laporan',()=>{
  const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8');
  for(const id of ['kfClass','fClass']){const i=html.indexOf('id="'+id+'"');const j=html.indexOf('</select>',i);assert.ok(html.slice(i,j).includes('value="__none"'),id);}
});
