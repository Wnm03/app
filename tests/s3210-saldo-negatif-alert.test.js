'use strict';
// S3210: peringatan akun kas bersaldo minus (tampilan saja).
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { loadSource } = require('./helpers/loadSource');
function ctx(accounts,bal,linked){
  return loadSource(['modules/finance/saldo-negatif-alert.js'],
    {D:{accounts},recalcAccBalance:id=>bal[id]||0,linkedAssetAccountIds:()=>new Set(linked||[]),fmt:n=>'Rp'+Math.round(n),escapeHtml:s=>String(s).replace(/"/g,'&quot;')},
    ['saldoNegatifAkun','saldoNegatifHtml']);
}
const accs=[{id:'a',name:'Cash',emoji:'💵',jenis:'kas_bebas'},{id:'b',name:'BRI',jenis:'kas_bebas'},{id:'c',name:'Invest',jenis:'investasi'},{id:'d',name:'Off',includeInBalance:false,jenis:'kas_bebas'},{id:'e',name:'Aset',jenis:'kas_bebas'},{id:'f',name:'Kecil',jenis:'kas_bebas'}];
test('hanya akun kas dihitung, minus > ambang, bukan tertaut aset / tidak dihitung / investasi',()=>{
  const c=ctx(accs,{a:-4703084,b:-499336,c:-5e6,d:-9e6,e:-3e6,f:-500},['e']);
  const l=c.saldoNegatifAkun();
  assert.deepEqual(Array.from(l.map(x=>x.id)),['a','b']);
  assert.equal(l[0].idx,0);
});
test('tanpa saldo minus -> kosong',()=>{
  const c=ctx(accs,{a:100,b:0},[]);
  assert.equal(c.saldoNegatifAkun().length,0);assert.equal(c.saldoNegatifHtml([]),'');
});
test('html memuat nama, nominal minus & tombol Sesuaikan ke openAccModal(idx)',()=>{
  const c=ctx(accs,{a:-4703084},[]);
  const h=c.saldoNegatifHtml(c.saldoNegatifAkun());
  assert.match(h,/1 akun kas bersaldo minus/);assert.match(h,/Cash/);assert.match(h,/-Rp4703084/);
  assert.match(h,/data-action="openAccModal" data-args="\[0\]"/);
});
test('hook render & registrasi build terpasang',()=>{
  const r=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
  const m=r('modules/shared/modules-render.js');
  assert.equal((m.match(/renderSaldoNegatifAlertSafe\(\);\/\* S3210 \*\//g)||[]).length,2);
  assert.ok(r('scripts/build.js').includes("'modules/finance/saldo-negatif-alert.js'"));
});
