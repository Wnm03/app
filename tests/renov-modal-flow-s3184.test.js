'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
function setup(opts={}){
  for(const p of ['../modules/finance/renov-modal-engine.js','../modules/finance/renov-modal-flow.js']){try{delete require.cache[require.resolve(p)];}catch(_e){void _e;}}
  const tx={id:'TX1',type:'expense',amount:1500000,accountId:opts.accountId||'ACC_SELF',date:'2026-12-05',billLinkId:'B1',renovProjectLinkId:'P1',renovItemLinkId:'I1',renovPaymentId:'PAY1',titipanLinkId:'OWN1',titipanTalangan:true,deductionOwnerId:'OWN1'};
  const bill={id:'B1',renovProjectLinkId:'P1',deductionOwnerId:'OWN1',renovModalInvest:false};
  const project={id:'P1',name:'Renov',dana:opts.client?'klien':'pribadi',rab:20000000,items:[{id:'I1',name:'Closet',harga:1500000,paid:true,payments:[{id:'PAY1',txId:'TX1',amount:1500000,date:'2026-12-05',accountId:tx.accountId}]}]};
  if(opts.plan)project.modal={version:1,target:opts.target||10000000,komitmen:[{ownerId:opts.ownerMissing?'OWN2':'OWN1',ownerName:'Pemilik',amount:opts.target||10000000}],kontribusi:[]};
  globalThis.D={profile:{nama:'Saya'},accounts:[{id:'ACC_SELF'},{id:'ACC_SHARED'}],transactions:[tx],renovProjects:[project],bills:[bill],billsArchive:[],debts:[],piutang:[{id:'PI1',name:'Talangan',nilai:opts.piutangValue==null?1500000:opts.piutangValue,lunas:!!opts.paid,autoTxId:'TX1',autoTitipanOwnerId:'OWN1',...(opts.linkedPayoff?{linkedPayoffTxId:'PAYOFF'}:{})}]};
  globalThis.__saveOk=true;globalThis.save=()=>globalThis.__saveOk;
  let n=0;globalThis.uid=()=>`UID${++n}`;
  globalThis.DanaTitipanPortfolioAPI={listExistingOwners:()=>[{ownerId:'OWN1',ownerName:'Pemilik'},{ownerId:'OWN2',ownerName:'Pemilik 2'}]};
  globalThis.renovAccountOwners=(id)=>id==='ACC_SHARED'?[{ownerId:'OWN2',isSelf:false}]:[{ownerId:'SELF',isSelf:true}];
  globalThis.FinanceTxSOT={findById:id=>D.transactions.find(t=>String(t.id)===String(id))||null,patchMetaById(id,patch){const t=this.findById(id);if(!t)return null;Object.keys(patch).forEach(k=>patch[k]===undefined?delete t[k]:t[k]=patch[k]);return t;}};
  globalThis.BillDebtPiutangCanonicalWriter={removeById(key,id){const a=D[key]||[];const before=a.length;D[key]=a.filter(x=>String(x.id)!==String(id));return before-D[key].length;},add(key,row){if(!Array.isArray(D[key]))D[key]=[];D[key].push(row);return row;},ensure(){['bills','billsArchive','debts','piutang'].forEach(k=>{if(!Array.isArray(D[k]))D[k]=[];});}};
  globalThis.talanganPartialTxs=pi=>(D.transactions||[]).filter(t=>t&&t.type==='income'&&String(t.talanganPiutangId)===String(pi.id));
  globalThis.billTalanganOwnerForPay=b=>{const id=String(b&&b.deductionOwnerId||'');return id&&id!=='SELF'&&!(renovAccountOwners('ACC_SELF').some(o=>String(o.ownerId)===id))?id:'';};
  globalThis.billEnsureTalanganPiutang=txId=>{const t=FinanceTxSOT.findById(txId);if(!t||t.titipanTalangan!==true)return null;let pi=(D.piutang||[]).find(x=>String(x.autoTxId)===String(txId));if(!pi){pi={id:uid(),name:'Talangan',nilai:t.amount,lunas:false,autoTxId:t.id,autoTitipanOwnerId:t.titipanLinkId};BillDebtPiutangCanonicalWriter.add('piutang',pi);}return pi;};
  require('../modules/finance/finance-cross-entity-atomic.js');
  require('../modules/finance/renov-modal-engine.js');
  const F=require('../modules/finance/renov-modal-flow.js');
  return{F,tx,project,bill};
}
function plan(F,target=10000000){return F.setPlan('P1',{target,komitmen:[{ownerId:'OWN1',ownerName:'Pemilik',amount:target}]});}
const ref={projectId:'P1',itemId:'I1',paymentId:'PAY1'};
function snapshot(){return JSON.stringify({transactions:D.transactions,projects:D.renovProjects,bills:D.bills,billsArchive:D.billsArchive,debts:D.debts,piutang:D.piutang});}
test('konversi talangan → investasi: transaksi/saldo tidak berubah, piutang tertutup, modal 15/85',()=>{
 const{F,tx,project}=setup({plan:true});const before={n:D.transactions.length,amount:tx.amount,account:tx.accountId,type:tx.type};
 const r=F.convertTalanganToInvestment(ref);assert.equal(r.ok,true,r.message);assert.equal(D.transactions.length,before.n);assert.equal(tx.amount,before.amount);assert.equal(tx.accountId,before.account);assert.equal(tx.type,before.type);
 assert.equal(D.piutang.length,0);assert.equal(tx.titipanTalangan,undefined);assert.equal(tx.titipanLinkId,undefined);assert.equal(tx.deductionOwnerId,undefined);assert.equal(tx.renovModalContribution,true);assert.equal(tx.renovModalTreatment,'investasi');
 const c=project.modal.kontribusi[0];assert.equal(c.amount,1500000);assert.equal(c.offsetOwnerId,'OWN1');assert.equal(c.convertedFromTalangan,true);const m=F.calc(project).owners;assert.equal(Math.round(m.find(x=>x.ownerId==='SELF').share),15);assert.equal(Math.round(m.find(x=>x.ownerId==='OWN1').share),85);
 assert.equal(F.paymentTreatment('P1','I1','PAY1'),'invest');
});
test('konversi balik investasi → talangan: kontribusi dihapus, piutang dibuat, nominal/akun tetap',()=>{
 const{F,tx,project}=setup({plan:true});assert.equal(F.convertTalanganToInvestment(ref).ok,true);const cid=project.modal.kontribusi[0].id;const before={amount:tx.amount,account:tx.accountId,count:D.transactions.length};
 const r=F.convertInvestmentToTalangan(ref);assert.equal(r.ok,true,r.message);assert.equal(project.modal.kontribusi.length,0);assert.equal(D.piutang.length,1);assert.equal(D.piutang[0].autoTxId,'TX1');assert.equal(D.piutang[0].nilai,1500000);assert.equal(tx.amount,before.amount);assert.equal(tx.accountId,before.account);assert.equal(D.transactions.length,before.count);assert.equal(tx.titipanTalangan,true);assert.equal(tx.titipanLinkId,'OWN1');assert.equal(tx.renovModalContributionId,undefined);assert.equal(F.paymentTreatment('P1','I1','PAY1'),'talangan');assert.ok(cid);
});
test('konversi talangan ditolak untuk piutang dibayar sebagian/lunas tanpa perubahan data',()=>{
 for(const opts of [{plan:true,piutangValue:1000000},{plan:true,paid:true},{plan:true,linkedPayoff:true}]){const{F}=setup(opts);if(opts.piutangValue)D.transactions.push({id:'PART',type:'income',amount:500000,talanganPiutangId:'PI1'});const before=snapshot();const r=F.convertTalanganToInvestment(ref);assert.equal(r.code,'TALANGAN_SUDAH_DIBAYAR');assert.equal(snapshot(),before);}
});
test('aturan TOLAK: akun non-SELF, proyek klien, tanpa rencana, owner tidak ada, over-commitment',()=>{
 let x=setup({plan:true,accountId:'ACC_SHARED'});let before=snapshot();assert.equal(x.F.convertTalanganToInvestment(ref).code,'ACCOUNT_NOT_SELF');assert.equal(snapshot(),before);
 x=setup({plan:true,client:true});assert.equal(x.F.convertTalanganToInvestment(ref).code,'NOT_ELIGIBLE');
 x=setup({plan:false});assert.equal(x.F.convertTalanganToInvestment(ref).code,'NO_PLAN');
 x=setup({plan:true,ownerMissing:true});assert.equal(x.F.convertTalanganToInvestment(ref).code,'OFFSET_OWNER_MISSING');
 x=setup({plan:true,target:1000000});before=snapshot();assert.equal(x.F.convertTalanganToInvestment(ref).code,'OVER_COMMITMENT_OFFSET');assert.equal(snapshot(),before);
});
test('konversi dua kali ditolak (idempoten); investasi tanpa asal talangan tidak dapat dibalik',()=>{
 const{F,project}=setup({plan:true});assert.equal(F.convertTalanganToInvestment(ref).ok,true);assert.equal(F.convertTalanganToInvestment(ref).code,'NOT_TALANGAN');
 const c=project.modal.kontribusi[0];delete c.convertedFromTalangan;delete c.originalTalanganOwnerId;D.bills[0].deductionOwnerId='';assert.equal(F.convertInvestmentToTalangan(ref).code,'OFFSET_OWNER_MISSING');
});
test('save() gagal saat konversi talangan → investasi mengembalikan semua entitas',()=>{
 const{F}=setup({plan:true});const before=snapshot();globalThis.__saveOk=false;const r=F.convertTalanganToInvestment(ref);assert.equal(r.code,'SAVE_FAILED');assert.equal(snapshot(),before);
});
test('save() gagal saat konversi balik mengembalikan kontribusi, transaksi, dan piutang',()=>{
 const{F}=setup({plan:true});assert.equal(F.convertTalanganToInvestment(ref).ok,true);const before=snapshot();globalThis.__saveOk=false;const r=F.convertInvestmentToTalangan(ref);assert.equal(r.code,'SAVE_FAILED');assert.equal(snapshot(),before);
});
test('detail treatment tidak tersedia untuk pembayaran non-tagihan/tidak sinkron',()=>{
 const{F}=setup({plan:true});D.transactions[0].billLinkId=undefined;assert.equal(F.paymentTreatment('P1','I1','PAY1'),'');
});

test('Samakan porsi laba: draft hanya dipicu sesudah transaksi sukses dan kontribusi tertaut',()=>{
 const{F,tx,project}=setup({plan:true});
 tx.renovModalContribution=true;tx.renovModalContributionId='C1';tx.renovModalSyncProfitDraft=true;
 project.modal.kontribusi.push({id:'C1',ownerId:'SELF',offsetOwnerId:'OWN1',amount:1500000,date:tx.date,txId:tx.id,paymentId:'PAY1'});
 const calls=[];globalThis.Renov={bhFromModal:id=>{calls.push(['draft',id]);return true;}};globalThis.RenovModalUI={showProfitDraftNotice:id=>calls.push(['notice',id])};
 assert.equal(F.afterPaymentSaved('TX1'),true);assert.deepEqual(calls,[['draft','P1'],['notice','P1']]);
 calls.length=0;tx.renovModalSyncProfitDraft=false;assert.equal(F.afterPaymentSaved('TX1'),false);assert.deepEqual(calls,[]);
});
test('FinanceCrossEntityAtomic menahan event piutang sampai commit; rollback membuang event',()=>{
 setup({plan:true});const events=[];globalThis.AIBus={emit:(type,payload)=>events.push([type,payload])};
 const a=FinanceCrossEntityAtomic.begin(['transactions','piutang']);FinanceCrossEntityAtomic.emit('finance.updated',{action:'rollback'});assert.equal(FinanceCrossEntityAtomic.isActive(),true);assert.equal(events.length,0);a.rollback();assert.equal(events.length,0);assert.equal(FinanceCrossEntityAtomic.isActive(),false);
 const b=FinanceCrossEntityAtomic.begin(['transactions','piutang']);FinanceCrossEntityAtomic.emit('finance.updated',{action:'commit'});b.commit();assert.equal(events.length,1);assert.equal(events[0][1].action,'commit');assert.equal(FinanceCrossEntityAtomic.isActive(),false);
 delete globalThis.AIBus;
});

test('recordFromPayment mengonsumsi centang Samakan sekali; marker transaksi tetap tertaut',()=>{
 const{F,tx,project,bill}=setup({plan:true});bill.renovModalSyncProfitDraft=true;Object.assign(tx,F.txMeta(true));
 const c=F.recordFromPayment({project,tx,paymentId:'PAY1',itemId:'I1',offsetOwnerId:'OWN1',billId:'B1'});
 assert.equal(bill.renovModalSyncProfitDraft,false);assert.equal(tx.renovModalSyncProfitDraft,true);assert.equal(tx.renovModalContributionId,c.id);assert.equal(project.modal.kontribusi[0].txId,tx.id);
});
test('rollback transaksi mengembalikan centang sekali-pakai dan menghapus draft kontribusi',()=>{
 const{F,tx,project,bill}=setup({plan:true});bill.renovModalSyncProfitDraft=true;Object.assign(tx,F.txMeta(true));
 const atomic=FinanceCrossEntityAtomic.begin(['transactions','renovProjects','bills','billsArchive','debts','piutang']);
 F.recordFromPayment({project,tx,paymentId:'PAY1',itemId:'I1',offsetOwnerId:'OWN1',billId:'B1'});
 assert.equal(bill.renovModalSyncProfitDraft,false);assert.equal(project.modal.kontribusi.length,1);
 atomic.rollback();const restored=D.renovProjects[0];assert.equal(D.bills[0].renovModalSyncProfitDraft,true);assert.equal(restored.modal.kontribusi.length,0);assert.equal(D.transactions[0].renovModalContributionId,undefined);assert.equal(D.transactions[0].renovModalSyncProfitDraft,true);
});

test('konversi talangan menyiarkan penghapusan piutang setelah commit saja',()=>{
 const{F}=setup({plan:true});const events=[];globalThis.AIBus={emit:(type,payload)=>events.push([type,payload])};
 const r=F.convertTalanganToInvestment(ref);assert.equal(r.ok,true);assert.equal(events.length,1);assert.equal(events[0][0],'finance.updated');assert.equal(events[0][1].action,'delete');assert.equal(events[0][1].source,'renov-modal-conversion');delete globalThis.AIBus;
});

test('proyek arsip atau batal tidak dapat dikonversi',()=>{
 for(const status of ['arsip','batal']){const{F}=setup({plan:true});D.renovProjects[0].status=status;const before=snapshot();assert.equal(F.convertTalanganToInvestment(ref).code,'NOT_ELIGIBLE');assert.equal(snapshot(),before);}
});

test('afterPaymentSaved tidak melempar error UI; draft dipulihkan jika pengisian gagal',()=>{
 const{F,tx,project}=setup({plan:true});tx.renovModalContribution=true;tx.renovModalContributionId='C2';tx.renovModalSyncProfitDraft=true;project.modal.kontribusi.push({id:'C2',txId:tx.id,paymentId:'PAY1',ownerId:'SELF',offsetOwnerId:'OWN1',amount:1500000,date:tx.date});
 globalThis.Renov={_bh:{pid:'OLD',owners:[{ownerId:'OLD',porsi:100}]},bhFromModal(){this._bh={pid:'P1',owners:[]};throw new Error('render failed');}};
 assert.doesNotThrow(()=>F.afterPaymentSaved('TX1'));assert.equal(F.afterPaymentSaved('TX1'),false);assert.equal(Renov._bh.pid,'OLD');
});
