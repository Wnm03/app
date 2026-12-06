/* S3180 — alur modal Renovasi (porsi MODAL, bukan porsi laba S2860).
 * Lapisan D-aware di atas RenovModalEngine (pure). Data: p.modal = {version:1,target,komitmen[],kontribusi[]}.
 * Kontribusi SELF = pembayaran tagihan proyek yang ditandai "investasi": TIDAK jadi piutang talangan, TIDAK masuk
 * pengeluaran pribadi (isAliranKlienSafe), tetapi saldo fisik akun tetap berkurang (transaksi expense biasa).
 * Semua mutasi atomik: gagal validasi/simpan = tidak ada perubahan. Hanya proyek non-klien (p.dana!=='klien'). */
(function(root){
'use strict';
const SELF='SELF';
const isSelf=(id)=>String(id==null?'':id).trim().toUpperCase()===SELF;
const norm=(id)=>isSelf(id)?SELF:String(id);
const money=(n)=>(typeof fmtFull==='function'?fmtFull(n):'Rp '+Math.round(Number(n)||0).toLocaleString('id-ID'));
const clone=(x)=>JSON.parse(JSON.stringify(x));
const E=()=>root.RenovModalEngine;
function selfName(){return (typeof D!=='undefined'&&D&&D.profile&&D.profile.nama)||'Saya';}
function projectById(pid){return (typeof D!=='undefined'&&D&&Array.isArray(D.renovProjects))?D.renovProjects.find((x)=>x&&String(x.id)===String(pid))||null:null;}
function eligible(p){return !!p&&p.dana!=='klien'&&p.status!=='arsip'&&p.status!=='batal';}
function ownerChoices(){
 const out=[{ownerId:SELF,ownerName:selfName()}],seen=new Set([SELF]);
 try{
  if(typeof DanaTitipanPortfolioAPI!=='undefined'&&DanaTitipanPortfolioAPI&&typeof DanaTitipanPortfolioAPI.listExistingOwners==='function'){
   (DanaTitipanPortfolioAPI.listExistingOwners()||[]).forEach((o)=>{if(!o||o.ownerId==null)return;const id=norm(o.ownerId);if(seen.has(id))return;seen.add(id);out.push({ownerId:id,ownerName:String(o.ownerName||o.name||o.nama||id)});});
  }
 }catch(_e){/* daftar pemilik opsional */}
 return out;
}
function allowedIds(modal){
 const s=new Set(ownerChoices().map((o)=>o.ownerId));
 if(modal){(modal.komitmen||[]).forEach((c)=>c&&s.add(String(c.ownerId)));(modal.kontribusi||[]).forEach((c)=>{if(c){s.add(String(c.ownerId));s.add(String(c.offsetOwnerId));}});}
 return [...s];
}
function calc(p){
 if(!p||!p.modal)return{ok:false,errors:['NO_PLAN']};
 return E().calculate(p.modal,allowedIds(p.modal));
}
function _msg(code){
 return({TARGET_INVALID:'Target modal harus bilangan bulat Rupiah lebih dari 0',COMMITMENT_INVALID:'Komitmen pemilik tidak valid (pemilik ganda, nominal ≤ 0, atau pemilik tidak dikenal)',
 COMMITMENT_TARGET_MISMATCH:'Total komitmen harus sama dengan target modal',CONTRIBUTION_INVALID:'Data kontribusi tidak valid',OVER_COMMITMENT_OFFSET:'Kontribusi melebihi sisa komitmen pemilik yang dikurangi',
 EFFECTIVE_CAPITAL_OVER_TARGET:'Total modal efektif melebihi target',OWNER_SET_MISSING:'Daftar pemilik kosong',VERSION_INVALID:'Versi data modal tidak dikenal',NOT_ELIGIBLE:'Modal hanya untuk proyek non-klien (dana pribadi / belum diklasifikasi)',
 NO_PLAN:'Atur target & komitmen modal proyek dulu',NOT_FOUND:'Proyek/kontribusi tidak ditemukan',SAVE_FAILED:'Gagal menyimpan; perubahan dibatalkan',ACCOUNT_NOT_SELF:'Akun sumber memuat porsi pemilik lain; investasi SELF harus dari akun milik sendiri',
 OFFSET_OWNER_MISSING:'Pemilik talangan tidak ada di komitmen modal proyek',BELOW_OFFSET:'Komitmen tidak boleh di bawah kontribusi yang sudah mengurangi pemilik itu',TALANGAN_SUDAH_DIBAYAR:'Piutang talangan sudah dibayar sebagian atau lunas; perlakuan dana tidak dapat diubah',NOT_TALANGAN:'Pembayaran ini bukan talangan proyek yang dapat dikonversi',NOT_CONVERTIBLE:'Investasi ini tidak memiliki asal talangan yang dapat dipulihkan',PIUTANG_MISSING:'Piutang talangan sumber tidak ditemukan; perubahan ditolak',PIUTANG_INVALID:'Piutang talangan tidak cocok dengan transaksi sumber',PIUTANG_REMOVE_FAILED:'Gagal menutup piutang talangan; perubahan dibatalkan',PIUTANG_CREATE_FAILED:'Gagal membuat ulang piutang talangan; perubahan dibatalkan',TX_META_FAILED:'Gagal mengubah penanda transaksi; perubahan dibatalkan',ACCOUNT_OWNER_UNVERIFIED:'Kepemilikan akun sumber tidak dapat diverifikasi'})[code]||('Validasi gagal: '+code);
}
const fail=(code,extra)=>Object.assign({ok:false,code,message:_msg(code)},extra||{});
// Atomik: snapshot transaksi+proyek+tagihan; kegagalan apa pun (termasuk save()===false) mengembalikan semuanya.
function atomic(fn){
 const run=()=>{const r=fn();if(typeof save==='function'&&save()===false)throw new Error('SAVE_FAILED');return r;};
 const keys=['transactions','renovProjects','bills','billsArchive','debts','piutang'];
 if(typeof FinanceCrossEntityAtomic==='undefined'||!FinanceCrossEntityAtomic||typeof FinanceCrossEntityAtomic.run!=='function')throw new Error('ATOMIC_REQUIRED');
 return FinanceCrossEntityAtomic.run(run,keys);
}
function _int(v){const n=Math.round(Number(v));return Number.isSafeInteger(n)?n:NaN;}
function setPlan(projectId,input){
 const p=projectById(projectId);if(!p)return fail('NOT_FOUND');if(!eligible(p))return fail('NOT_ELIGIBLE');
 const target=_int(input&&input.target);
 const names=new Map(ownerChoices().map((o)=>[o.ownerId,o.ownerName]));
 const komitmen=((input&&input.komitmen)||[]).map((c)=>({ownerId:norm(c&&c.ownerId),ownerName:String((c&&c.ownerName)||names.get(norm(c&&c.ownerId))||(c&&c.ownerId)||''),amount:_int(c&&c.amount)}));
 const cand={version:1,target,komitmen,kontribusi:clone((p.modal&&p.modal.kontribusi)||[])};
 const v=E().validate(cand,allowedIds(cand));
 if(!v.ok){const c=v.errors.includes('OVER_COMMITMENT_OFFSET')?'BELOW_OFFSET':v.errors[0];return fail(c,{errors:v.errors});}
 try{atomic(()=>{p.modal=cand;p.modal.updatedAt=new Date().toISOString();});}catch(e){return fail(String(e&&e.message)==='SAVE_FAILED'?'SAVE_FAILED':'SAVE_FAILED',{detail:String(e&&e.message)});}
 return{ok:true,calc:calc(p)};
}
// Pra-cek SEBELUM transaksi dibuat (tanpa mutasi). Mengembalikan {ok,offsetOwnerId} atau {ok:false,code,message}.
function precheckPayment(bill,p,amount,accountId){
 if(!eligible(p))return fail('NOT_ELIGIBLE');if(!p.modal)return fail('NO_PLAN');
 const owners=(typeof renovAccountOwners==='function')?renovAccountOwners(accountId):[];
 if(owners.some((o)=>o&&!isSelf(o.ownerId)))return fail('ACCOUNT_NOT_SELF');
 const off=norm(bill&&bill.renovModalOffsetOwnerId);
 if(!off||off==='UNDEFINED'||!(p.modal.komitmen||[]).some((c)=>String(c.ownerId)===off))return fail('OFFSET_OWNER_MISSING');
 const amt=_int(amount);
 const cand=clone(p.modal);cand.kontribusi.push({id:'__pre__',ownerId:SELF,offsetOwnerId:off,amount:amt,date:'2000-01-01',txId:'__pre_tx__',paymentId:'__pre_pay__'});
 const v=E().validate(cand,allowedIds(cand));
 if(!v.ok){const r=calc(p),row=r.ok&&r.owners.find((o)=>o.ownerId===off);return fail(v.errors.includes('OVER_COMMITMENT_OFFSET')?'OVER_COMMITMENT_OFFSET':v.errors[0],row?{remaining:row.remaining,message:_msg('OVER_COMMITMENT_OFFSET')+' ('+row.ownerName+' sisa '+money(row.remaining)+')'}:{});}
 return{ok:true,offsetOwnerId:off};
}
const txMeta=(syncProfitDraft)=>({renovModalContribution:true,...(syncProfitDraft===true?{renovModalSyncProfitDraft:true}:{})});
// Dipanggil DI DALAM try/atomic markBillPaid, SETELAH applyRenovBillPayment. Melempar bila tak valid -> rollback pemanggil.
function recordFromPayment(a){
 const p=a&&a.project;if(!eligible(p)||!p.modal)throw new Error('MODAL_NO_PLAN');
 const tx=a.tx,cand=clone(p.modal);
 const _bill=[...(D.bills||[]),...(D.billsArchive||[])].find((b)=>b&&a.billId!=null&&String(b.id)===String(a.billId));const _origin=_bill&&_bill.deductionOwnerId!=null?String(_bill.deductionOwnerId):'';const c={id:(typeof uid==='function'?uid():String(Date.now())),ownerId:SELF,ownerName:selfName(),offsetOwnerId:norm(a.offsetOwnerId),amount:_int(tx.amount),date:String(tx.date),txId:tx.id,paymentId:a.paymentId,itemId:a.itemId,accountId:tx.accountId,source:'tagihan',billId:a.billId||null,...(_origin?{originalTalanganOwnerId:_origin}:{}),note:String(a.note||'')};
 cand.kontribusi.push(c);
 const v=E().validate(cand,allowedIds(cand));if(!v.ok)throw new Error('MODAL_'+v.errors[0]);
 p.modal=cand;p.modal.updatedAt=new Date().toISOString();
 if(!FinanceTxSOT.patchMetaById(tx.id,{renovModalContribution:true,renovModalContributionId:c.id}))throw new Error('MODAL_TX_LINK_FAILED');
 if(_bill&&_bill.renovModalSyncProfitDraft===true)_bill.renovModalSyncProfitDraft=false;
 return c;
}
function _findPaymentContext(ref){
 const r=ref||{},txId=r.txId||r.transactionId||null;let p=r.projectId!=null?projectById(r.projectId):null,it=null,pay=null,tx=null;
 if(txId!=null)tx=(D.transactions||[]).find((t)=>t&&String(t.id)===String(txId))||null;
 if(!p&&tx&&tx.renovProjectLinkId!=null)p=projectById(tx.renovProjectLinkId);
 if(!p&&r.contributionId){for(const x of (D.renovProjects||[])){if(x&&x.modal&&(x.modal.kontribusi||[]).some((c)=>c&&String(c.id)===String(r.contributionId))){p=x;break;}}}
 if(!p)return null;
 const itemId=r.itemId!=null?r.itemId:(tx&&tx.renovItemLinkId);
 it=(p.items||[]).find((x)=>x&&itemId!=null&&String(x.id)===String(itemId))||null;
 if(!it&&tx)it=(p.items||[]).find((x)=>x&&Array.isArray(x.payments)&&x.payments.some((y)=>y&&String(y.txId)===String(tx.id)))||null;
 if(!it)return null;
 const paymentId=r.paymentId!=null?r.paymentId:(tx&&(tx.renovPaymentId||null));
 pay=(it.payments||[]).find((x)=>x&&((paymentId!=null&&String(x.id)===String(paymentId))||(tx&&String(x.txId)===String(tx.id))))||null;
 if(!tx&&pay)tx=(D.transactions||[]).find((t)=>t&&String(t.id)===String(pay.txId))||null;
 if(!tx||!pay||String(tx.renovProjectLinkId)!==String(p.id)||String(tx.renovItemLinkId)!==String(it.id)||String(tx.renovPaymentId)!==String(pay.id)||String(pay.txId)!==String(tx.id)||Number(pay.amount)!==Number(tx.amount)||String(pay.accountId)!==String(tx.accountId)||String(pay.date)!==String(tx.date))return null;
 const billId=tx.billLinkId!=null?tx.billLinkId:(r.billId!=null?r.billId:null);
 const bill=[...(D.bills||[]),...(D.billsArchive||[])].find((b)=>b&&billId!=null&&String(b.id)===String(billId))||null;
 return{p,it,pay,tx,bill,billId};
}
function _accountHasOtherOwner(accountId,ownerId){
 if(accountId==null||accountId===''||typeof renovAccountOwners!=='function'||!(D.accounts||[]).some((a)=>a&&String(a.id)===String(accountId)))return null;
 try{const owners=renovAccountOwners(accountId);if(!Array.isArray(owners)||!owners.length)return null;return owners.some((o)=>o&&!isSelf(o.ownerId)&&(ownerId==null||String(o.ownerId)===String(ownerId)));}catch(_e){return null;}
}
function _talanganPartialRows(pi){
 if(typeof talanganPartialTxs==='function')return talanganPartialTxs(pi)||[];
 return (D.transactions||[]).filter((t)=>t&&t.type==='income'&&t.talanganPiutangId!=null&&String(t.talanganPiutangId)===String(pi.id));
}
function _validateCandidate(p,cand){
 const v=E().validate(cand,allowedIds(cand));if(v.ok)return{ok:true};
 const code=v.errors.includes('OVER_COMMITMENT_OFFSET')?'OVER_COMMITMENT_OFFSET':v.errors[0];
 const r=calc(p),off=cand.kontribusi.length?cand.kontribusi[cand.kontribusi.length-1].offsetOwnerId:'';
 const row=r.ok&&r.owners.find((o)=>String(o.ownerId)===String(off));
 return fail(code,row?{remaining:row.remaining,message:_msg(code)+' ('+row.ownerName+' sisa '+money(row.remaining)+')'}:{errors:v.errors});
}
function precheckConvertTalanganToInvestment(ref){
 const x=_findPaymentContext(ref);if(!x)return fail('NOT_FOUND');const{p,tx,bill}=x;
 if(!eligible(p))return fail('NOT_ELIGIBLE');if(!p.modal)return fail('NO_PLAN');
 if(tx.type!=='expense'||tx.renovModalContributionId||tx.renovModalContribution===true||tx.titipanTalangan!==true||!tx.titipanLinkId)return fail('NOT_TALANGAN');
 if(!bill||String(bill.renovProjectLinkId)!==String(p.id)||String(tx.billLinkId)!==String(bill.id))return fail('NOT_TALANGAN');
 const accountCheck=_accountHasOtherOwner(tx.accountId);if(accountCheck===null)return fail('ACCOUNT_OWNER_UNVERIFIED');if(accountCheck)return fail('ACCOUNT_NOT_SELF');
 const ownerId=String(tx.titipanLinkId),commit=(p.modal.komitmen||[]).find((c)=>c&&String(c.ownerId)===ownerId);
 if(!commit)return fail('OFFSET_OWNER_MISSING');
 const matches=(D.piutang||[]).filter((z)=>z&&String(z.autoTxId)===String(tx.id));
 if(matches.length!==1)return fail(matches.length?'PIUTANG_INVALID':'PIUTANG_MISSING');
 const pi=matches[0];if(!pi.autoTitipanOwnerId||String(pi.autoTitipanOwnerId)!==ownerId||pi.lunas===true||pi.linkedPayoffTxId!=null||_talanganPartialRows(pi).length>0||Number(pi.nilai)!==Number(tx.amount))return fail('TALANGAN_SUDAH_DIBAYAR');
 const cand=clone(p.modal),c={id:'__pre_convert__',ownerId:SELF,offsetOwnerId:ownerId,amount:_int(tx.amount),date:String(tx.date),txId:'__pre_convert_tx__',paymentId:'__pre_convert_pay__'};cand.kontribusi.push(c);
 const v=_validateCandidate(p,cand);if(!v.ok)return v;
 return{ok:true,context:x,offsetOwnerId:ownerId,piutangId:pi.id};
}
function convertTalanganToInvestment(ref){
 const pre=precheckConvertTalanganToInvestment(ref);if(!pre.ok)return pre;
 try{return atomic(()=>{
  const fresh=precheckConvertTalanganToInvestment(ref);if(!fresh.ok)throw new Error('PRECHECK_'+fresh.code);
  const x=fresh.context,{p,it,pay,tx,bill}=x,ownerId=fresh.offsetOwnerId,cand=clone(p.modal);
  const c={id:(typeof uid==='function'?uid():String(Date.now())),ownerId:SELF,ownerName:selfName(),offsetOwnerId:ownerId,amount:_int(tx.amount),date:String(tx.date),txId:tx.id,paymentId:pay.id,itemId:it.id,accountId:tx.accountId,source:'tagihan',billId:bill.id,note:'Konversi dari talangan',convertedFromTalangan:true,originalTalanganOwnerId:ownerId};
  cand.kontribusi.push(c);const v=_validateCandidate(p,cand);if(!v.ok)throw new Error('PRECHECK_'+v.code);
  if(!FinanceTxSOT.patchMetaById(tx.id,{titipanLinkId:undefined,titipanTalangan:undefined,deductionOwnerId:undefined,renovModalContribution:true,renovModalContributionId:c.id,renovModalTreatment:'investasi'}))throw new Error('TX_META_FAILED');
  if(!BillDebtPiutangCanonicalWriter||!BillDebtPiutangCanonicalWriter.removeById||!BillDebtPiutangCanonicalWriter.removeById('piutang',fresh.piutangId))throw new Error('PIUTANG_REMOVE_FAILED');
  FinanceCrossEntityAtomic.emit('finance.updated',{kind:'piutang',action:'delete',piutangId:fresh.piutangId,txId:tx.id,auto:true,source:'renov-modal-conversion'});
  pay.renovModalTreatment='investasi';p.modal=cand;p.modal.updatedAt=new Date().toISOString();
  return{ok:true,contribution:c,projectId:p.id,amount:c.amount};
 });}catch(e){const code=String(e&&e.message||'');return fail(code.startsWith('PRECHECK_')?code.slice(9):(['PIUTANG_REMOVE_FAILED','PIUTANG_CREATE_FAILED','TX_META_FAILED','SAVE_FAILED'].includes(code)?code:'SAVE_FAILED'),{detail:code});}
}
function precheckConvertInvestmentToTalangan(ref){
 const x=_findPaymentContext(ref);if(!x)return fail('NOT_FOUND');const{p,it,pay,tx,bill}=x;
 if(!eligible(p))return fail('NOT_ELIGIBLE');if(!p.modal)return fail('NO_PLAN');
 const c=(p.modal.kontribusi||[]).find((z)=>z&&String(z.txId)===String(tx.id)&&String(z.paymentId)===String(pay.id));
 if(!c||tx.type!=='expense'||!tx.renovModalContributionId||String(tx.renovModalContributionId)!==String(c.id)||tx.renovModalContribution!==true)return fail('NOT_CONVERTIBLE');
 if(c.source!=='tagihan'||!bill||String(bill.id)!==String(c.billId)||String(bill.renovProjectLinkId)!==String(p.id)||String(tx.billLinkId)!==String(bill.id))return fail('NOT_CONVERTIBLE');
 const ownerId=String(c.originalTalanganOwnerId||bill.deductionOwnerId||'');
 if(!ownerId||ownerId!==String(c.offsetOwnerId)||!(p.modal.komitmen||[]).some((k)=>k&&String(k.ownerId)===ownerId))return fail('OFFSET_OWNER_MISSING');
 const accountCheck=_accountHasOtherOwner(tx.accountId);if(accountCheck===null)return fail('ACCOUNT_OWNER_UNVERIFIED');if(accountCheck)return fail('ACCOUNT_NOT_SELF');
 if(typeof billTalanganOwnerForPay!=='function'||String(billTalanganOwnerForPay(bill))!==ownerId)return fail('OFFSET_OWNER_MISSING');
 if((D.piutang||[]).some((z)=>z&&String(z.autoTxId)===String(tx.id)))return fail('PIUTANG_INVALID');
 const cand=clone(p.modal);cand.kontribusi=cand.kontribusi.filter((z)=>String(z.id)!==String(c.id));
 const v=E().validate(cand,allowedIds(cand));if(!v.ok)return fail(v.errors[0],{errors:v.errors});
 return{ok:true,context:x,contribution:c,ownerId};
}
function convertInvestmentToTalangan(ref){
 const pre=precheckConvertInvestmentToTalangan(ref);if(!pre.ok)return pre;
 try{return atomic(()=>{
  const fresh=precheckConvertInvestmentToTalangan(ref);if(!fresh.ok)throw new Error('PRECHECK_'+fresh.code);
  const {p,pay,tx}=fresh.context,c=fresh.contribution,ownerId=fresh.ownerId,cand=clone(p.modal);
  cand.kontribusi=cand.kontribusi.filter((z)=>String(z.id)!==String(c.id));
  if(!FinanceTxSOT.patchMetaById(tx.id,{renovModalContribution:undefined,renovModalContributionId:undefined,renovModalSyncProfitDraft:undefined,renovModalTreatment:'talangan',titipanLinkId:ownerId,titipanTalangan:true,deductionOwnerId:ownerId}))throw new Error('TX_META_FAILED');
  p.modal=cand;p.modal.updatedAt=new Date().toISOString();pay.renovModalTreatment='talangan';
  const pi=typeof billEnsureTalanganPiutang==='function'?billEnsureTalanganPiutang(tx.id):null;if(!pi)throw new Error('PIUTANG_CREATE_FAILED');
  return{ok:true,piutang:pi,projectId:p.id,amount:Number(tx.amount)||0};
 });}catch(e){const code=String(e&&e.message||'');return fail(code.startsWith('PRECHECK_')?code.slice(9):(['PIUTANG_REMOVE_FAILED','PIUTANG_CREATE_FAILED','TX_META_FAILED','SAVE_FAILED'].includes(code)?code:'SAVE_FAILED'),{detail:code});}
}
function paymentTreatment(projectId,itemId,paymentId){
 const x=_findPaymentContext({projectId,itemId,paymentId});if(!x||!eligible(x.p)||!x.bill||String(x.bill.renovProjectLinkId)!==String(x.p.id))return'';
 if(x.tx.renovModalContribution===true&&x.tx.renovModalContributionId)return'invest';
 if(x.tx.titipanTalangan===true&&x.tx.titipanLinkId)return'talangan';
 return'';
}
function afterPaymentSaved(txId){
 const tx=(D.transactions||[]).find((t)=>t&&String(t.id)===String(txId));
 if(!tx||tx.renovModalContribution!==true||tx.renovModalSyncProfitDraft!==true||!tx.renovModalContributionId)return false;
 const p=projectById(tx.renovProjectLinkId);if(!p||!eligible(p)||!p.modal||!(Number(p.rab)>0||p.bagiHasil))return false;
 if(!(p.modal.kontribusi||[]).some((c)=>c&&String(c.id)===String(tx.renovModalContributionId)&&String(c.txId)===String(tx.id)))return false;
 if(typeof Renov==='undefined'||!Renov||typeof Renov.bhFromModal!=='function')return false;
 const before=Renov._bh===undefined?undefined:(Renov._bh?clone(Renov._bh):Renov._bh);let ok=false;
 try{ok=Renov.bhFromModal(p.id)===true;}catch(_e){Renov._bh=before;return false;}
 if(!ok){Renov._bh=before;return false;}
 try{if(typeof RenovModalUI!=='undefined'&&RenovModalUI&&typeof RenovModalUI.showProfitDraftNotice==='function')RenovModalUI.showProfitDraftNotice(p.id);}catch(_e){void _e;}
 return true;
}
function _findByTx(t){
 const ps=(typeof D!=='undefined'&&D&&D.renovProjects)||[];
 for(const p of ps){if(p&&p.modal&&(p.modal.kontribusi||[]).some((c)=>c&&((t.renovModalContributionId&&String(c.id)===String(t.renovModalContributionId))||String(c.txId)===String(t.id))))return p;}
 return null;
}
// Hook hapus transaksi (di dalam boundary atomic delTx). Tanpa save sendiri.
function onTxDeleted(t){
 if(!t||(!t.renovModalContributionId&&t.renovModalContribution!==true))return false;
 const p=_findByTx(t);if(!p)return false;
 const before=p.modal.kontribusi.length;
 p.modal.kontribusi=p.modal.kontribusi.filter((c)=>!(c&&((t.renovModalContributionId&&String(c.id)===String(t.renovModalContributionId))||String(c.txId)===String(t.id))));
 p.modal.updatedAt=new Date().toISOString();
 return p.modal.kontribusi.length<before;
}
function audit(p){
 const out={orphanContributions:[],orphanTx:[]};if(!p||!p.modal)return out;
 const txs=(typeof D!=='undefined'&&D&&D.transactions)||[];
 (p.modal.kontribusi||[]).forEach((c)=>{
  const tx=txs.find((t)=>t&&String(t.id)===String(c.txId));
  const pay=((p.items||[]).find((it)=>it&&String(it.id)===String(c.itemId))||{payments:[]}).payments||[];
  if(!tx||!pay.some((x)=>x&&String(x.id)===String(c.paymentId))||tx.renovModalContributionId!==c.id)out.orphanContributions.push(c.id);
 });
 txs.forEach((t)=>{if(t&&t.renovModalContributionId&&String(t.renovProjectLinkId)===String(p.id)&&!(p.modal.kontribusi||[]).some((c)=>c&&c.id===t.renovModalContributionId))out.orphanTx.push(t.id);});
 return out;
}
// Buang kontribusi yatim (tx/payment sudah hilang, mis. item proyek dihapus). Mengembalikan jumlah yang dibuang. Tanpa save.
function prune(p){
 if(!p||!p.modal)return 0;const bad=new Set(audit(p).orphanContributions);if(!bad.size)return 0;
 p.modal.kontribusi=p.modal.kontribusi.filter((c)=>!bad.has(c.id));p.modal.updatedAt=new Date().toISOString();return bad.size;
}
function pruneAndSave(projectId){
 const p=projectById(projectId);if(!p)return fail('NOT_FOUND');let n=0;
 try{atomic(()=>{n=prune(p);});}catch(_e){return fail('SAVE_FAILED');}
 return{ok:true,removed:n};
}
// Edit kontribusi (atomik): hanya pemilik yang dikurangi + catatan. Nominal/tanggal/akun = hapus & bayar ulang (konsisten dengan transfer).
function editContribution(projectId,contributionId,patch){
 const p=projectById(projectId);const c=p&&p.modal&&(p.modal.kontribusi||[]).find((x)=>x&&String(x.id)===String(contributionId));
 if(!p||!c)return fail('NOT_FOUND');
 const cand=clone(p.modal);const cc=cand.kontribusi.find((x)=>String(x.id)===String(contributionId));
 if(patch&&patch.offsetOwnerId!=null)cc.offsetOwnerId=norm(patch.offsetOwnerId);
 if(patch&&patch.note!=null)cc.note=String(patch.note).slice(0,200);
 const v=E().validate(cand,allowedIds(cand));
 if(!v.ok){const code=v.errors.includes('OVER_COMMITMENT_OFFSET')?'OVER_COMMITMENT_OFFSET':v.errors[0];return fail(code,{errors:v.errors});}
 try{atomic(()=>{p.modal=cand;p.modal.updatedAt=new Date().toISOString();});}catch(_e){return fail('SAVE_FAILED');}
 return{ok:true,calc:calc(p)};
}
// Hapus kontribusi = hapus transaksinya lewat jalur kanonik delTx (revert tagihan, payment, saldo; kontribusi ikut via onTxDeleted).
async function removeContribution(projectId,contributionId){
 const p=projectById(projectId);const c=p&&p.modal&&(p.modal.kontribusi||[]).find((x)=>x&&String(x.id)===String(contributionId));
 if(!p||!c)return fail('NOT_FOUND');
 if(typeof delTx!=='function')return fail('NOT_FOUND');
 const exists=(D.transactions||[]).some((t)=>t&&String(t.id)===String(c.txId));
 if(!exists){return pruneAndSave(projectId);}
 await delTx(c.txId);
 const still=(projectById(projectId).modal.kontribusi||[]).some((x)=>x&&String(x.id)===String(contributionId));
 return still?{ok:false,code:'CANCELLED',message:'Penghapusan dibatalkan'}:{ok:true};
}
// Penjaga editor transaksi biasa: kontribusi modal tidak boleh diubah nominal/tanggal/akun/tipe lewat sini.
function editGuard(existingTx,next){
 if(!existingTx||!existingTx.renovModalContributionId)return '';
 const n=next||{};
 const changed=(n.amount!=null&&Number(n.amount)!==Number(existingTx.amount))||(n.date!=null&&String(n.date)!==String(existingTx.date))||(n.accountId!=null&&String(n.accountId)!==String(existingTx.accountId))||(n.type!=null&&String(n.type)!==String(existingTx.type));
 return changed?'Transaksi ini kontribusi modal proyek Renovasi: nominal, tanggal, akun dan jenis tidak bisa diubah di sini. Hapus dari kartu Modal proyek lalu bayar ulang.':'';
}
function summary(p){
 if(!p)return{hasPlan:false,eligible:false};
 if(!eligible(p))return{hasPlan:false,eligible:false};
 if(!p.modal)return{hasPlan:false,eligible:true};
 const r=calc(p);const a=audit(p);
 return Object.assign({hasPlan:true,eligible:true,orphanCount:a.orphanContributions.length+a.orphanTx.length},r.ok?r:{ok:false,errors:r.errors});
}
// S3183: porsi LABA yang disarankan dari porsi MODAL. Pure terhadap data (tidak menulis apa pun): mengembalikan baris
// pemilik {ownerId,ownerName,porsi,isSelf} berpresisi 0,1% dengan total TEPAT 100 (sisa pembulatan ke pecahan terbesar).
function porsiLabaFromModal(p){
 if(!eligible(p))return fail('NOT_ELIGIBLE');if(!p.modal)return fail('NO_PLAN');
 const r=calc(p);if(!r.ok)return fail((r.errors&&r.errors[0])||'NO_PLAN',{errors:r.errors});
 const rows=r.owners.filter((o)=>o.share>0);if(!rows.length)return fail('NO_PLAN');
 const raw=rows.map((o)=>o.share*10),base=raw.map((x)=>Math.floor(x+1e-9));let left=1000-base.reduce((a,b)=>a+b,0);
 raw.map((x,i)=>({i,f:x-base[i]})).sort((a,b)=>b.f-a.f||a.i-b.i).slice(0,Math.max(0,left)).forEach((o)=>{base[o.i]+=1;});
 const owners=rows.map((o,i)=>({ownerId:norm(o.ownerId),ownerName:isSelf(o.ownerId)?selfName():String(o.ownerName||o.ownerId),porsi:base[i]/10,isSelf:isSelf(o.ownerId)}));
 return{ok:true,owners};
}
const api={porsiLabaFromModal,SELF,isSelf,ownerChoices,eligible,projectById,calc,summary,setPlan,precheckPayment,txMeta,recordFromPayment,precheckConvertTalanganToInvestment,convertTalanganToInvestment,precheckConvertInvestmentToTalangan,convertInvestmentToTalangan,paymentTreatment,afterPaymentSaved,onTxDeleted,audit,prune,pruneAndSave,editContribution,removeContribution,editGuard,_msg};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.RenovModalFlow=api;
})(typeof globalThis!=='undefined'?globalThis:this);
