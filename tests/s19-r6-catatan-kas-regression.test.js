'use strict';
// R6 #82-84: Catatan saja tetap terlihat, tetapi tidak boleh masuk ringkasan, grafik, atau sinyal zakat.
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource,extractFunctionAutoStub}=require('./helpers/loadSource');

test('R6 #82 [kunci-regresi]: helper ringkasan dashboard mengecualikan Catatan saja',()=>{
 const f=extractFunctionAutoStub('modules/shared/modules-render-b.js','_dashMonthlyIncExp',{ });
 const r=f([{type:'income',amount:100},{type:'income',amount:900,hitungKas:false},{type:'expense',amount:50}]);assert.equal(r.inc,100);assert.equal(r.exp,50);
});

test('R6 #83: grafik enam bulan tidak memasukkan Catatan saja ke batang kas',()=>{
 const now=new Date();const month=now.getMonth(),year=now.getFullYear();
 const D={transactions:[
  {type:'income',amount:100,date:year+'-'+String(month+1).padStart(2,'0')+'-10'},
  {type:'expense',amount:1000,date:year+'-'+String(month+1).padStart(2,'0')+'-12',hitungKas:false}
 ]};
 const el={innerHTML:''};
 const ctx=loadSource(['modules/shared/modules-render-b.js'],{D,MONTHS:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'],document:{getElementById:()=>el},getLapBasis:()=> 'fisik',getCachedTxDateMs:t=>new Date(t.date).getTime()},['renderGrafik']);
 ctx.renderGrafik();
 assert.match(el.innerHTML,/background:var\(--accent3\);opacity:0\.85;height:100%/);
 assert.doesNotMatch(el.innerHTML,/background:var\(--accent3\);opacity:0\.85;height:10%/);
});

test('R6 #84: PajakInsight tidak memicu zakat dari pemasukan Catatan saja',()=>{
 const now=new Date();const date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-10';
 const D={pajakZakat:{nisabPenghasilanBulan:500,zakatLog:[]},transactions:[{type:'income',amount:100,date},{type:'income',amount:1000,date,hitungKas:false}]};
 const ctx=loadSource(['modules/ai/feature-insights.js'],{D,fmtFull:n=>'Rp'+n,isAliranKlienSafe:()=>false,document:{getElementById:()=>null},window:{}},['PajakInsight']);
 assert.equal(ctx.PajakInsight.compute().some(x=>x.id==='pajak-zakat-penghasilan'),false);
});
