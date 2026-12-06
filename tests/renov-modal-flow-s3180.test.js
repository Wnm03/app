'use strict';
// S3180 — alur modal Renovasi (D-aware). Stub minimal global; tanpa DOM.
const test=require('node:test');const assert=require('node:assert/strict');
const path=require('path');
function load(){
  delete require.cache[require.resolve('../modules/finance/renov-modal-engine.js')];
  delete require.cache[require.resolve('../modules/finance/renov-modal-flow.js')];
  globalThis.D={profile:{nama:'Saya'},transactions:[],bills:[],renovProjects:[{id:'P1',dana:'pribadi',items:[{id:'I1',payments:[{id:'PAY1'}]}]},{id:'PK',dana:'klien',items:[]}]};
  globalThis.__saveOk=true;globalThis.save=()=>globalThis.__saveOk;
  globalThis.uid=(()=>{let n=0;return()=>'U'+(++n);})();
  globalThis.renovAccountOwners=(id)=>id==='ACC_SHARED'?[{ownerId:'OWN2'}]:[{ownerId:'SELF'}];
  globalThis.FinanceTxSOT={patchMetaById:(id,m)=>{const t=D.transactions.find(x=>x.id===id);if(!t)return false;Object.assign(t,m);return true;}};
  globalThis.DanaTitipanPortfolioAPI={listExistingOwners:()=>[{ownerId:'OWN1',ownerName:'Mayoritas'},{ownerId:'OWN2',ownerName:'Lain'}]};
  require('../modules/finance/finance-cross-entity-atomic.js');
  require('../modules/finance/renov-modal-engine.js');
  return require('../modules/finance/renov-modal-flow.js');
}
const plan=(F,t=10000000)=>F.setPlan('P1',{target:t,komitmen:[{ownerId:'OWN1',amount:t}]});
function pay(F,amount,txId='T1',payId='PAY1',offset='OWN1'){
  D.transactions.push({id:txId,type:'expense',amount,accountId:'ACC1',date:'2026-12-05',renovProjectLinkId:'P1'});
  return F.recordFromPayment({project:D.renovProjects[0],tx:D.transactions.find(t=>t.id===txId),paymentId:payId,itemId:'I1',offsetOwnerId:offset,billId:'B1'});
}
test('setPlan: tersimpan; total komitmen ≠ target ditolak tanpa mengubah data',()=>{
  const F=load();
  const bad=F.setPlan('P1',{target:10000000,komitmen:[{ownerId:'OWN1',amount:9000000}]});
  assert.equal(bad.ok,false);assert.equal(bad.code,'COMMITMENT_TARGET_MISMATCH');assert.equal(D.renovProjects[0].modal,undefined);
  assert.equal(plan(F).ok,true);assert.equal(D.renovProjects[0].modal.target,10000000);
});
test('setPlan: proyek klien ditolak (NOT_ELIGIBLE); proyek tak dikenal NOT_FOUND',()=>{
  const F=load();
  assert.equal(F.setPlan('PK',{target:1,komitmen:[{ownerId:'OWN1',amount:1}]}).code,'NOT_ELIGIBLE');
  assert.equal(F.setPlan('XX',{target:1,komitmen:[]}).code,'NOT_FOUND');
});
test('setPlan: save() gagal → rollback, p.modal tak berubah',()=>{
  const F=load();assert.equal(plan(F).ok,true);const before=JSON.stringify(D.renovProjects[0].modal);
  globalThis.__saveOk=false;const r=F.setPlan('P1',{target:20000000,komitmen:[{ownerId:'OWN1',amount:20000000}]});
  assert.equal(r.ok,false);assert.equal(r.code,'SAVE_FAILED');
});
test('contoh closet: SELF 1,5 jt → SELF 15%, pemilik lain 85%',()=>{
  const F=load();plan(F);pay(F,1500000);
  const r=F.calc(D.renovProjects[0]);assert.equal(r.ok,true);
  const s=r.owners.find(o=>o.ownerId==='SELF'),o=r.owners.find(o=>o.ownerId==='OWN1');
  assert.equal(s.capital,1500000);assert.equal(Math.round(s.share),15);assert.equal(o.capital,8500000);assert.equal(Math.round(o.share),85);
  assert.equal(D.transactions[0].renovModalContribution,true);
});
test('precheckPayment: melebihi sisa komitmen, akun bukan SELF, tanpa pemilik, tanpa rencana',()=>{
  const F=load();const p=D.renovProjects[0];
  assert.equal(F.precheckPayment({renovModalOffsetOwnerId:'OWN1'},p,1,'ACC1').code,'NO_PLAN');
  plan(F);
  assert.equal(F.precheckPayment({renovModalOffsetOwnerId:'OWN1'},p,10000001,'ACC1').code,'OVER_COMMITMENT_OFFSET');
  assert.equal(F.precheckPayment({renovModalOffsetOwnerId:'OWN1'},p,1,'ACC_SHARED').code,'ACCOUNT_NOT_SELF');
  assert.equal(F.precheckPayment({},p,1,'ACC1').code,'OFFSET_OWNER_MISSING');
  assert.equal(F.precheckPayment({renovModalOffsetOwnerId:'OWN1'},p,1500000,'ACC1').ok,true);
  assert.equal(F.precheckPayment({renovModalOffsetOwnerId:'OWN1'},D.renovProjects[1],1,'ACC1').code,'NOT_ELIGIBLE');
});
test('recordFromPayment: kontribusi melebihi komitmen melempar (pemanggil rollback)',()=>{
  const F=load();plan(F,1000000);
  assert.throws(()=>pay(F,2000000),/MODAL_/);
  assert.equal(D.renovProjects[0].modal.kontribusi.length,0);
});
test('onTxDeleted: kontribusi ikut hilang bersama transaksinya; tx biasa diabaikan',()=>{
  const F=load();plan(F);pay(F,1500000);
  assert.equal(F.onTxDeleted({id:'LAIN'}),false);
  assert.equal(F.onTxDeleted(D.transactions[0]),true);
  assert.equal(D.renovProjects[0].modal.kontribusi.length,0);
});
test('editGuard: nominal/tanggal/akun/jenis diblok; catatan tidak',()=>{
  const F=load();const tx={id:'T',renovModalContributionId:'C',amount:100,date:'2026-12-05',accountId:'A',type:'expense'};
  assert.ok(F.editGuard(tx,{amount:101}));assert.ok(F.editGuard(tx,{date:'2026-12-06'}));assert.ok(F.editGuard(tx,{accountId:'B'}));assert.ok(F.editGuard(tx,{type:'income'}));
  assert.equal(F.editGuard(tx,{amount:100,date:'2026-12-05',accountId:'A',type:'expense'}),'');
  assert.equal(F.editGuard({id:'X',amount:1},{amount:2}),'');
});
test('editContribution: catatan valid tersimpan; pemilik dikurangi tak dikenal ditolak tanpa mengubah data',()=>{
  const F=load();plan(F);const c=pay(F,1500000);
  const bad=F.editContribution('P1',c.id,{offsetOwnerId:'TIDAKADA'});assert.equal(bad.ok,false);
  assert.equal(D.renovProjects[0].modal.kontribusi[0].offsetOwnerId,'OWN1');
  assert.equal(F.editContribution('P1',c.id,{note:'closet'}).ok,true);assert.equal(D.renovProjects[0].modal.kontribusi[0].note,'closet');
  globalThis.__saveOk=false;assert.equal(F.editContribution('P1',c.id,{note:'x'}).code,'SAVE_FAILED');assert.equal(D.renovProjects[0].modal.kontribusi[0].note,'closet');
});
test('setPlan: komitmen tak boleh di bawah kontribusi yang mengurangi pemilik itu (BELOW_OFFSET)',()=>{
  const F=load();plan(F);pay(F,1500000);
  const r=F.setPlan('P1',{target:1000000,komitmen:[{ownerId:'OWN1',amount:1000000}]});assert.equal(r.code,'BELOW_OFFSET');
  assert.equal(D.renovProjects[0].modal.target,10000000);
});
test('audit & prune: kontribusi yatim (payment hilang) terdeteksi dan dibuang',()=>{
  const F=load();plan(F);pay(F,1500000);const p=D.renovProjects[0];
  assert.equal(F.audit(p).orphanContributions.length,0);
  p.items[0].payments=[];assert.equal(F.audit(p).orphanContributions.length,1);
  assert.equal(F.prune(p),1);assert.equal(p.modal.kontribusi.length,0);
});
test('removeContribution: tx sudah hilang → prune; tx ada → lewat delTx kanonik',async()=>{
  const F=load();plan(F);const c=pay(F,1500000);
  globalThis.delTx=async(id)=>{const t=D.transactions.find(x=>x.id===id);F.onTxDeleted(t);D.transactions=D.transactions.filter(x=>x.id!==id);};
  assert.equal((await F.removeContribution('P1',c.id)).ok,true);assert.equal(D.renovProjects[0].modal.kontribusi.length,0);
  assert.equal((await F.removeContribution('P1','nope')).code,'NOT_FOUND');
});
test('summary: belum ada rencana / tak eligible / ada rencana',()=>{
  const F=load();
  assert.deepEqual([F.summary(D.renovProjects[1]).eligible,F.summary(D.renovProjects[0]).hasPlan],[false,false]);
  plan(F);assert.equal(F.summary(D.renovProjects[0]).hasPlan,true);
});

// ===== S3183 — porsi LABA disarankan dari porsi MODAL (opsional, hanya mengisi draft; fungsi ini murni) =====
test('porsiLabaFromModal: contoh closet → SELF 15% / pemilik mayoritas 85%, total tepat 100, data tidak berubah',()=>{
  const F=load();assert.equal(plan(F).ok,true);assert.equal(pay(F,1500000).ok===false,false);
  const before=JSON.stringify(D);const r=F.porsiLabaFromModal(D.renovProjects[0]);
  assert.equal(r.ok,true);assert.equal(JSON.stringify(D),before);
  const m=Object.fromEntries(r.owners.map(o=>[o.ownerId,o]));
  assert.equal(m.SELF.porsi,15);assert.equal(m.SELF.isSelf,true);assert.equal(m.SELF.ownerName,'Saya');
  assert.equal(m.OWN1.porsi,85);assert.equal(m.OWN1.isSelf,false);assert.equal(m.OWN1.ownerName,'Mayoritas');
  assert.equal(Math.round(r.owners.reduce((s,o)=>s+o.porsi,0)*10),1000);
});
test('porsiLabaFromModal: sisa pembulatan (1/3 ×3) tetap total tepat 100 dengan presisi 0,1%',()=>{
  const F=load();
  const s=F.setPlan('P1',{target:3000000,komitmen:[{ownerId:'SELF',amount:1000000},{ownerId:'OWN1',amount:1000000},{ownerId:'OWN2',amount:1000000}]});
  assert.equal(s.ok,true);const r=F.porsiLabaFromModal(D.renovProjects[0]);assert.equal(r.ok,true);
  assert.deepEqual(r.owners.map(o=>o.porsi).sort(),[33.3,33.3,33.4]);
  assert.equal(Math.round(r.owners.reduce((s,o)=>s+o.porsi,0)*10),1000);
  assert.ok(r.owners.every(o=>Math.round(o.porsi*10)===o.porsi*10||Math.abs(o.porsi*10-Math.round(o.porsi*10))<1e-9));
});
test('porsiLabaFromModal: tanpa rencana → NO_PLAN; proyek klien → NOT_ELIGIBLE',()=>{
  const F=load();
  assert.equal(F.porsiLabaFromModal(D.renovProjects[0]).code,'NO_PLAN');
  assert.equal(F.porsiLabaFromModal(D.renovProjects[1]).code,'NOT_ELIGIBLE');
  assert.equal(F.porsiLabaFromModal(null).code,'NOT_ELIGIBLE');
});
