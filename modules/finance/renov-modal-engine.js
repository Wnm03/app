/* S3178 — mesin hitung modal Renovasi. Pure: tidak membaca/menulis D, DOM, atau storage. */
(function(root){
'use strict';
function validate(modal,allowedOwnerIds){
 const errors=[];const allowed=new Set((allowedOwnerIds||[]).map(String));
 if(!modal||modal.version!==1)errors.push('VERSION_INVALID');
 if(!Number.isSafeInteger(modal&&modal.target)||modal.target<=0)errors.push('TARGET_INVALID');
 if(!allowed.size)errors.push('OWNER_SET_MISSING');
 const commitments=Array.isArray(modal&&modal.komitmen)?modal.komitmen:[];
 const contributions=Array.isArray(modal&&modal.kontribusi)?modal.kontribusi:[];
 const owners=new Map();
 commitments.forEach((c)=>{if(!c||!c.ownerId||!Number.isSafeInteger(c.amount)||c.amount<=0||owners.has(String(c.ownerId))|| (allowed.size&&!allowed.has(String(c.ownerId))))errors.push('COMMITMENT_INVALID');else owners.set(String(c.ownerId),{ownerId:String(c.ownerId),ownerName:String(c.ownerName||c.ownerId),amount:c.amount});});
 if(commitments.reduce((s,c)=>s+(Number(c&&c.amount)||0),0)!==(modal&&modal.target))errors.push('COMMITMENT_TARGET_MISMATCH');
 const txIds=new Set(),paymentIds=new Set(),contributionIds=new Set(),offsets=new Map(),effective=new Map();let collected=0;
 contributions.forEach(c=>{
  if(!c||!c.id||contributionIds.has(String(c.id))||!owners.has(String(c.offsetOwnerId))||!(owners.has(String(c.ownerId))||allowed.has(String(c.ownerId)))||!Number.isSafeInteger(c.amount)||c.amount<=0||!c.txId||!c.paymentId||!/^\d{4}-\d{2}-\d{2}$/.test(String(c.date||''))||Number.isNaN(Date.parse(String(c.date)+'T00:00:00Z'))||new Date(String(c.date)+'T00:00:00Z').toISOString().slice(0,10)!==String(c.date)||txIds.has(String(c.txId))||paymentIds.has(String(c.paymentId))){errors.push('CONTRIBUTION_INVALID');return;}
  contributionIds.add(String(c.id));txIds.add(String(c.txId));paymentIds.add(String(c.paymentId));
  offsets.set(String(c.offsetOwnerId),(offsets.get(String(c.offsetOwnerId))||0)+c.amount);
  effective.set(String(c.ownerId),(effective.get(String(c.ownerId))||0)+c.amount);collected+=c.amount;
 });
 owners.forEach((o,id)=>{if((offsets.get(id)||0)>o.amount)errors.push('OVER_COMMITMENT_OFFSET');});
 const remaining=new Map();owners.forEach((o,id)=>remaining.set(id,Math.max(0,o.amount-(offsets.get(id)||0))));
 let effectiveTotal=0;new Set([...owners.keys(),...effective.keys()]).forEach(id=>{effectiveTotal+=(effective.get(id)||0)+(remaining.get(id)||0);});
 if(effectiveTotal>(modal&&modal.target))errors.push('EFFECTIVE_CAPITAL_OVER_TARGET');
 return{ok:errors.length===0,errors:[...new Set(errors)],owners:[...owners.values()],collected,effectiveTotal};
}
function calculate(modal,allowedOwnerIds){
 const v=validate(modal,allowedOwnerIds);if(!v.ok)return{ok:false,errors:v.errors};
 const commitments=new Map(modal.komitmen.map(c=>[String(c.ownerId),c]));
 const contributed=new Map(),offset=new Map();
 modal.kontribusi.forEach(c=>{const id=String(c.ownerId),off=String(c.offsetOwnerId);contributed.set(id,(contributed.get(id)||0)+c.amount);offset.set(off,(offset.get(off)||0)+c.amount);});
 const ownerIds=new Set([...modal.komitmen.map(c=>String(c.ownerId)),...modal.kontribusi.map(c=>String(c.ownerId))]);
 const rows=[...ownerIds].map(id=>{const c=commitments.get(id)||{ownerId:id,ownerName:id,amount:0},remaining=Math.max(0,c.amount-(offset.get(id)||0)),capital=remaining+(contributed.get(id)||0);return{ownerId:id,ownerName:String(c.ownerName||id),commitment:c.amount,contributed:contributed.get(id)||0,offset:offset.get(id)||0,remaining,capital};});
 const total=rows.reduce((s,r)=>s+r.capital,0);rows.forEach(r=>r.share=total?r.capital/total*100:0);
 const collected=modal.kontribusi.reduce((s,c)=>s+c.amount,0);
 return{ok:true,target:modal.target,collected,remainingTarget:Math.max(0,modal.target-collected),effectiveCapital:total,owners:rows};
}
const api={validate,calculate};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
root.RenovModalEngine=api;
})(typeof globalThis!=='undefined'?globalThis:this);
