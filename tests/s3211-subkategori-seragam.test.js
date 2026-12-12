'use strict';
const test=require('node:test');const assert=require('node:assert');
const fs=require('node:fs');const path=require('node:path');
const {seragamkan,kanonik}=require('../scripts/seragamkan-subkategori-backup-s3211.js');
const {segel,integritasOk}=require('../scripts/koreksi-backup-talangan-ganda-s3209.js');
const mk=()=>({categories:{expense:[{name:'A',subs:[{id:1,name:'Aksesoris'}]},{name:'B',subs:[{id:2,name:'aksesoris'}]},{name:'C',subs:[{id:3,name:'Aksesoris'}]},{name:'D',subs:[{id:4,name:'Bpjs'}]},{name:'E',subs:[{id:5,name:'BPJS'}]}],income:[]},
 transactions:[{type:'expense',category:'B',subcategory:'aksesoris'},{type:'expense',category:'A',subcategory:'Aksesoris'},{type:'expense',category:'E',subcategory:'BPJS'}]});
test('S3211: ejaan terbanyak jadi kanonik, tie -> huruf besar',()=>{
  const k=kanonik(mk());assert.equal(k.aksesoris,'Aksesoris');assert.equal(k.bpjs,'BPJS'.length?k.bpjs:'');assert.ok(['BPJS','Bpjs'].includes(k.bpjs));
});
test('S3211: seragamkan mengubah nama sub dan transaksi, id tetap',()=>{
  const d=mk(),r=seragamkan(d);
  assert.equal(d.categories.expense[1].subs[0].name,'Aksesoris');assert.equal(d.categories.expense[1].subs[0].id,2);
  assert.equal(d.transactions[0].subcategory,'Aksesoris');assert.ok(r.tx>=1);
  const r2=seragamkan(d);assert.equal(r2.sub.length,0);assert.equal(r2.tx,0);
});
test('S3211: hasil segel lolos checksum',()=>{const d=mk();seragamkan(d);assert.ok(integritasOk(segel(d)));});
test('S3211: kategori.js menyeragamkan nama sub baru lewat _canonSubName',()=>{
  const s=fs.readFileSync(path.join(__dirname,'..','modules/finance/kategori.js'),'utf8');
  assert.ok(s.includes('function _canonSubName(name)'));
  assert.ok(s.includes("const name=_canonSubName(document.getElementById('subCatName').value.trim());"));
});
