'use strict';
// R7 #32, #76, #77, #80, #87: jaga boundary atomic, saringan aliran klien, saldo target, render baca-saja, dan nominal pensiun.
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('./helpers/loadSource');

test('R7 #76: SalaryAllocation tidak memasukkan pemasukan aliran klien',()=>{
 const now=new Date();const date=now.getFullYear()+'-'+String(now.getMonth()+1).padStart(2,'0')+'-'+String(Math.min(10,now.getDate())).padStart(2,'0');
 const D={transactions:[{type:'income',amount:100,date},{type:'income',amount:900,date,clientFlow:true}]};
 const ctx=loadSource(['modules/shared/modules-calc.js'],{D,isAliranKlienSafe:t=>!!t.clientFlow},['SalaryAllocation']);
 assert.equal(ctx.SalaryAllocation.avgMonthlyIncome(),100);
});

test('R7 #76: DanaDaruratAI tidak memakai pemasukan klien untuk mengubah estimasi stabilitas income',()=>{
 const now=new Date();const months=[0,1,2].map(i=>{const day=i===0?Math.min(10,now.getDate()):10;const d=new Date(now.getFullYear(),now.getMonth()-i,day);return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(day).padStart(2,'0');});
 const transactions=months.map(date=>({type:'income',amount:100,date}));transactions.push({type:'income',amount:10000,date:months[0],clientFlow:true});
 const D={transactions,workDays:[],finansialFreedom:{avgMonths:6},assets:[],accounts:[],debts:[],pajakZakat:{}};
 const ctx=loadSource(['modules/shared/modules-calc.js'],{D,isAliranKlienSafe:t=>!!t.clientFlow,budgetMatchesTx:()=>true},['DanaDaruratAI']);
 assert.equal(ctx.DanaDaruratAI.computeRecommendation().multiplier,6);
});

test('R7 #77: Self Reward memakai saldo hidup akun tertaut, bukan saved cache',()=>{
 const D={targets:[{id:'t1',name:'Dana',amount:1000,saved:100,accountId:'a1',isDanaDarurat:true},{id:'t2',name:'Investasi',amount:1000,saved:100,accountId:'a1'}]};
 const ctx=loadSource(['modules/self-reward/self-reward-engine.js'],{D,recalcAccBalance:()=>1000},['SelfReward']);
 assert.equal(ctx.SelfReward.checkDanaDarurat().ok,true);
 assert.equal(ctx.SelfReward.checkTargetInvestasi().ok,true);
});

test('R7 #80: renderBillHistory menampilkan kandidat legacy tanpa menulis billLinkId atau save()',()=>{
 let saves=0;const tx={id:'tx1',type:'expense',amount:50000,note:'Bayar Internet Rumah',date:'2026-11-01'};
 const els={billHistoryModal:{classList:{contains:()=>true}},billHistorySub:{textContent:''},billHistoryList:{innerHTML:''}};
 const D={bills:[{id:'b1',name:'Internet Rumah',amount:50000}],billsArchive:[],transactions:[tx]};
 const ctx=loadSource(['modules/shared/modules-render.js'],{D,document:{getElementById:id=>els[id]||null},escapeHtml:s=>String(s),fmt:n=>'Rp '+n,save:()=>{saves++;return true}},['renderBillHistory','curBillHistoryId']);
 ctx.curBillHistoryId='b1';ctx.renderBillHistory();
 assert.match(els.billHistoryList.innerHTML,/Bayar Internet Rumah/);assert.equal(tx.billLinkId,undefined);assert.equal(saves,0);
});

test('R7 #87: kontribusi pensiun menolak nominal negatif dan di atas batas sebelum membuat transfer',async()=>{
 let creates=0;const D={pensiun:{accId:'p',kontribusiBulanan:0},accounts:[{id:'p',name:'Pensiun'},{id:'s',name:'Sumber'}],transactions:[]};
 const ctx=loadSource(['modules/shared/kalkulator-input.js','modules/shared/modules-calc.js'],{
  D,showPromptModal:async()=>'-500000',toast:()=>{},escapeHtml:s=>String(s),FinanceTxSOT:{createMany:()=>{creates++;}},uid:()=> 'x',
 },['Pensiun']);
 await ctx.Pensiun.catatKontribusi();assert.equal(creates,0);
});

test('R7 #32 [baca-sumber]: flag pinjam utang dibentuk sebelum createMany di dalam TitipanExpenseFlow',()=>{
 const fs=require('node:fs');const flow=fs.readFileSync('modules/finance/titipan-expense-flow.js','utf8');
 const ui=fs.readFileSync('modules/finance/titipan-expense-ui.js','utf8');
 assert.match(flow,/input\.pinjamUtang===true\?\{titipanPinjamUtang:true\}/);
 assert.match(ui,/pinjamUtang,\s*\};\s*const res = TitipanExpenseFlow\.submit\(input\)/);
 assert.doesNotMatch(ui,/tx\.titipanPinjamUtang\s*=\s*true/);
});
