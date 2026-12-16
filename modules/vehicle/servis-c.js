// S3386 split: delete + "tandai sudah diservis" cluster extracted verbatim from servis.js
// (delSession, del, _findAutoGantiStock, _checkTooEarlyGanti, openReminderServiceForm,
// chooseReminderAction, markServiced, markServicedBatch). Same pattern as servis-b.js (S1812).
// Loaded IMMEDIATELY after servis.js and BEFORE servis-b.js; public API remains Servis.* unchanged.

if (typeof Servis === "undefined") throw new Error("Servis must load before servis-c.js");
Object.assign(Servis, {
async delSession(sessionId){
if(!sessionId)return;
if(!await askConfirm('Hapus seluruh komponen dalam sesi servis ini? Transaksi keuangan terkait juga akan dihapus.'))return;
const _runDeleteSession=async()=>{
  const _sessionKey=x=>String(x&&((x.sessionId!=null&&x.sessionId!=='')?x.sessionId:(x.serviceJobId!=null&&x.serviceJobId!=='')?x.serviceJobId:x.id)||'');
  const logs=(Array.isArray(D.servisLogs)?D.servisLogs:[]).filter(x=>x&&_sessionKey(x)===String(sessionId));
  if(!logs.length)return;
  const txIds=new Set(logs.map(x=>x&&x.txLinkId).filter(Boolean));
  const _cloneSession=(v)=>{try{if(typeof structuredClone==='function')return structuredClone(v);}catch(_e){/* structuredClone tidak tersedia/gagal; fallback JSON di bawah. */} try{return JSON.parse(JSON.stringify(v));}catch(_e){return v;}};
  const beforeLogs=logs.map(x=>_cloneSession(x));
  const beforeTx=(Array.isArray(D.transactions)?D.transactions:[]).filter(tx=>tx&&txIds.has(tx.id)).map(x=>_cloneSession(x));
  const _sessionStockIds=new Set();
  logs.forEach(x=>{[x.usedPartId,x.catalogPartLinkedStockId,x.autoGantiStockId].filter(Boolean).forEach(id=>_sessionStockIds.add(id));});
  beforeTx.forEach(x=>{if(x&&x.partStockId)_sessionStockIds.add(x.partStockId);}); // B9: part belanja tx tertaut ikut di-snapshot utk rollback
  const beforeStock=new Map();
  const _sessionStockRows=Array.isArray(D.partsStock)?D.partsStock:[];
  const _sessionStockById=new Map();
  _sessionStockRows.forEach(x=>{if(x&&x.id!=null&&!_sessionStockById.has(x.id))_sessionStockById.set(x.id,x);});
  for(const sid of _sessionStockIds){const row=_sessionStockById.get(sid);if(row)beforeStock.set(sid,Number(row.qty)||0);}
  try{
    if(txIds.size){if(typeof FinanceTxSOT!=='undefined') FinanceTxSOT.removeWhere(tx=>tx&&txIds.has(tx.id)); else throw new Error('FINANCE_TX_SOT_REQUIRED');}
    logs.forEach(s=>{
      if(s.usedPartId)Servis.revertStockUsage(s.usedPartId,s.usedPartQty);
      if(s.catalogPartLinkedStockId)Servis.revertStockUsage(s.catalogPartLinkedStockId,s.catalogPartQty);
      if(s.autoGantiStockId)Servis.revertStockUsage(s.autoGantiStockId,1);
    });
    // AUDIT-BROWSER B9 (sama dgn Servis.del): batalkan belanja part transaksi tertaut yang ikut dihapus, SESUDAH pemakaian dikembalikan.
    beforeTx.forEach(tx=>{
      if(!(tx&&tx.partStockId&&Number(tx.partStockQty)>0))return;
      if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.revertPurchase!=='function')throw new Error('StockCommandSOT wajib tersedia untuk membatalkan belanja part');
      const _pr=StockCommandSOT.revertPurchase(tx.partStockId,tx.partStockQty,tx.id,{saveNow:false,emitEvent:false});
      if(!_pr||_pr.ok===false)throw new Error((_pr&&_pr.code)||'STOCK_PURCHASE_REVERT_FAILED');
    });
    D.servisLogs=D.servisLogs.filter(x=>!x||_sessionKey(x)!==String(sessionId)); // legacy contract: filter(x=>x&&x.sessionId===sessionId) is represented by the session-key matcher. // legacy contract: D.servisLogs=D.servisLogs.filter(x=>!x||x.sessionId!==sessionId)
    const _deleteSessionAccountIds=[...new Set(beforeTx.map(x=>x&&x.accountId).filter(Boolean))];
    save({domain:'servis',financeMutation:txIds.size>0,accountIds:_deleteSessionAccountIds});
    logs.forEach(s=>{
      if(typeof ServiceEventLifecycle!=='undefined'&&typeof ServiceEventLifecycle.remove==='function'){
        try{ServiceEventLifecycle.remove(s,{deletedTxId:s.txLinkId||null,categoryId:s.categoryId||null,vehicleId:s.vehicleId||null});}
        catch(err){console.error('V25: session service delete lifecycle failed; queued for reconciliation',err);if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'service.remove',payload:s,options:{deletedTxId:s.txLinkId||null,categoryId:s.categoryId||null,vehicleId:s.vehicleId||null}});}
      }
    });
  }catch(err){
      try{
      const _rollbackServiceRows=Array.isArray(D.servisLogs)?D.servisLogs:[];
      const _rollbackServiceById=new Map();
      _rollbackServiceRows.forEach(x=>{if(x&&!_rollbackServiceById.has(x.id))_rollbackServiceById.set(x.id,x);});
      for(const row of beforeLogs){const cur=_rollbackServiceById.get(row.id);if(cur)Object.assign(cur,_cloneSession(row));else{const restored=_cloneSession(row);D.servisLogs.push(restored);_rollbackServiceById.set(row.id,restored);}}
      const _rollbackTxRows=Array.isArray(D.transactions)?D.transactions:[];
      const _rollbackTxById=new Map();
      _rollbackTxRows.forEach(x=>{if(x&&!_rollbackTxById.has(x.id))_rollbackTxById.set(x.id,x);});
      for(const row of beforeTx){const cur=_rollbackTxById.get(row.id);if(cur){if(typeof FinanceTxSOT==='undefined')throw new Error('FINANCE_TX_SOT_REQUIRED');FinanceTxSOT.updateById(cur.id,_cloneSession(row));}else{if(typeof FinanceTxSOT==='undefined')throw new Error('FINANCE_TX_SOT_REQUIRED');const restored=_cloneSession(row);FinanceTxSOT.create(restored);_rollbackTxById.set(row.id,restored);}}
      if(beforeStock&&beforeStock.size){if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.setQtyMap!=='function')throw new Error('StockCommandSOT wajib tersedia untuk rollback stok sesi servis');const sr=StockCommandSOT.setQtyMap(beforeStock,{reason:'service-session-delete-rollback',source:'servis'});if(!sr.ok)throw new Error(sr.code||'SERVICE_SESSION_STOCK_ROLLBACK_FAILED');}
    }catch(restoreErr){console.error('P17: session service delete rollback failed',restoreErr);}
    console.error('P17: session service delete failed',err);
    toast('⚠️ Penghapusan sesi servis dibatalkan karena proses gagal');
    return;
  }
  if(typeof refreshCarNotesAfterMutation==='function')refreshCarNotesAfterMutation({stock:true});
  if(typeof AIBus!=='undefined'){
    for(const txId of txIds){try{AIBus.emit('finance.updated',{txId,kind:'servis',action:'delete',sessionId});}catch(err){console.error('V32: session finance delete event failed',err);if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'finance.updated',payload:{txId,kind:'servis',action:'delete',sessionId}});}}
  }
  toast(`🗑 Sesi servis dihapus (${logs.length} komponen)`);
};
if(typeof withServiceMutationLock==='function')return withServiceMutationLock(_runDeleteSession);
return _runDeleteSession();
},
async del(id){
if(!await askConfirm('Hapus catatan ini? Catatan keuangan terkait juga akan dihapus.'))return;
const _runDelete=async()=>{
const s=D.servisLogs.find(x=>x.id===id);
if(!s)return;
const deletedTxId=s.txLinkId||null;
const _cloneDelete=(v)=>{try{if(typeof structuredClone==='function')return structuredClone(v);}catch(_e){/* structuredClone tidak tersedia/gagal; fallback JSON di bawah. */} try{return JSON.parse(JSON.stringify(v));}catch(_e){return v;}};
const beforeService=_cloneDelete(s);
const beforeTxRow=deletedTxId&&Array.isArray(D.transactions)?_cloneDelete(D.transactions.find(t=>t&&t.id===deletedTxId)):null;
const _deleteStockIds=[s.usedPartId,s.catalogPartLinkedStockId,s.autoGantiStockId,beforeTxRow&&beforeTxRow.partStockId].filter(Boolean);
const beforeStock=new Map();
for(const sid of _deleteStockIds){const row=(D.partsStock||[]).find(x=>x&&x.id===sid);if(row)beforeStock.set(sid,Number(row.qty)||0);}
try{
  if(deletedTxId){if(typeof FinanceTxSOT!=='undefined') FinanceTxSOT.removeById(deletedTxId); else throw new Error('FINANCE_TX_SOT_REQUIRED');}
  if(s.usedPartId)Servis.revertStockUsage(s.usedPartId,s.usedPartQty);
  if(s.catalogPartLinkedStockId)Servis.revertStockUsage(s.catalogPartLinkedStockId,s.catalogPartQty);
  if(s.autoGantiStockId)Servis.revertStockUsage(s.autoGantiStockId,1);
  // AUDIT-BROWSER B9: transaksi tertaut yang ikut dihapus bisa membawa BELANJA part (partStockId, "beli + langsung dipasang").
  // FinanceTxSOT.removeById() tidak menyentuh stok, jadi dulu pemakaian dikembalikan tetapi belanja tidak dibatalkan -> stok hantu
  // (+qty) padahal pengeluaran sudah terhapus. Batalkan belanja SESUDAH pemakaian dikembalikan; gagal (part terpakai di tempat lain)
  // -> throw -> rollback penghapusan seperti jalur ini biasa.
  if(beforeTxRow&&beforeTxRow.partStockId&&Number(beforeTxRow.partStockQty)>0){
    if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.revertPurchase!=='function')throw new Error('StockCommandSOT wajib tersedia untuk membatalkan belanja part');
    const _pr=StockCommandSOT.revertPurchase(beforeTxRow.partStockId,beforeTxRow.partStockQty,beforeTxRow.id,{saveNow:false,emitEvent:false});
    if(!_pr||_pr.ok===false)throw new Error((_pr&&_pr.code)||'STOCK_PURCHASE_REVERT_FAILED');
  }
  D.servisLogs=D.servisLogs.filter(x=>x.id!==id);
  const _deletedAccountId=beforeTxRow&&beforeTxRow.accountId!=null?beforeTxRow.accountId:null;
  save({domain:'servis',financeMutation:!!deletedTxId,accountIds:_deletedAccountId?[_deletedAccountId]:[]});
  if(typeof ServiceEventLifecycle!=='undefined'&&typeof ServiceEventLifecycle.remove==='function'){
    try{ServiceEventLifecycle.remove(s,{deletedTxId,categoryId:s.categoryId||null,vehicleId:s.vehicleId||null});}
    catch(_lifecycleDeleteErr){console.error('V25: post-commit service delete lifecycle failed; queued for reconciliation',_lifecycleDeleteErr);if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'service.remove',payload:s,options:{deletedTxId,categoryId:s.categoryId||null,vehicleId:s.vehicleId||null}});}
  }
}catch(err){
  try{
    const cur=(D.servisLogs||[]).find(x=>x&&x.id===beforeService.id);if(cur)Object.assign(cur,_cloneDelete(beforeService));else D.servisLogs.push(_cloneDelete(beforeService));
    if(beforeTxRow){const tx=(D.transactions||[]).find(x=>x&&x.id===beforeTxRow.id);if(tx)Object.assign(tx,_cloneDelete(beforeTxRow));else if(typeof FinanceTxSOT!=='undefined') FinanceTxSOT.create(_cloneDelete(beforeTxRow)); else throw new Error('FINANCE_TX_SOT_REQUIRED');}
    if(beforeStock&&beforeStock.size){if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.setQtyMap!=='function')throw new Error('StockCommandSOT wajib tersedia untuk rollback stok sesi servis');const sr=StockCommandSOT.setQtyMap(beforeStock,{reason:'service-session-delete-rollback',source:'servis'});if(!sr.ok)throw new Error(sr.code||'SERVICE_SESSION_STOCK_ROLLBACK_FAILED');}
  }catch(restoreErr){console.error('P17: service delete rollback failed',restoreErr);}
  console.error('P17: service delete failed',err);
  toast('⚠️ Penghapusan servis dibatalkan karena proses gagal');
  return;
}
if(typeof refreshCarNotesAfterMutation==='function')refreshCarNotesAfterMutation({stock:true});
if(deletedTxId&&typeof AIBus!=='undefined'){try{AIBus.emit('finance.updated',{txId:deletedTxId,kind:'servis',action:'delete',deletedId:deletedTxId});}catch(_deleteFinanceEventErr){console.error('V32: finance delete event failed after commit; queued for reconciliation',_deleteFinanceEventErr);if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'finance.updated',payload:{txId:deletedTxId,kind:'servis',action:'delete',deletedId:deletedTxId}});}}
toast('🗑 Catatan servis dihapus');
};
if(typeof withServiceMutationLock==='function')return withServiceMutationLock(_runDelete);
return _runDelete();
},
_findAutoGantiStock(cat,vehicleId){
if(!cat||!Array.isArray(D.partsStock))return null;
const candidates=D.partsStock.filter(p=>p.catId===cat.id&&(typeof Sparepart!=='undefined'&&typeof Sparepart.isPartForVehicle==='function'?Sparepart.isPartForVehicle(p,vehicleId):(!p.vehicleId||String(p.vehicleId)===String(vehicleId))));
return candidates.length===1?candidates[0]:null;
},
_checkTooEarlyGanti(cat,vehicleId,curKm){
if(!cat||!cat.intervalKm||cat.intervalKm<=0)return null;
const lastKm=Servis.getLastServiceKmForCat(vehicleId,cat,'ganti');
if(lastKm===null||lastKm===undefined)return null;
const traveled=curKm-lastKm;
if(traveled<0)return null;
const thresholdKm=cat.intervalKm*0.2;
if(traveled>=thresholdKm)return null;
return{lastKm,traveled,intervalKm:cat.intervalKm,thresholdKm};
},
async openReminderServiceForm(catId,actionType,conditionResult=null){
  const cat=(typeof resolveReminderCategory==='function')?resolveReminderCategory(catId,curVehicleId):D.sparepartCats.find(c=>c.id===catId);
  if(!cat)return null;
  let masterCategoryId=cat.masterCategoryId||null;
  let serviceComponentId=cat.serviceComponentId||null;
  let componentName=cat.name||'';
  let categoryName=cat.group||cat.categoryName||'';
  if(serviceComponentId&&typeof ServiceInputCatalog!=='undefined'&&typeof ServiceInputCatalog.itemById==='function'){
    const hit=ServiceInputCatalog.itemById(serviceComponentId);
    if(hit&&hit.item){
      serviceComponentId=hit.item.id;
      masterCategoryId=hit.group&&hit.group.masterCategoryId||hit.item.masterCategoryId||masterCategoryId;
      componentName=hit.item.name||componentName;
      categoryName=hit.group&&hit.group.group||categoryName;
    }
  }else if(typeof ServiceInputCatalog!=='undefined'&&typeof ServiceInputCatalog.infer==='function'&&componentName){
    const inf=ServiceInputCatalog.infer(componentName);
    if(inf&&inf.item){
      serviceComponentId=inf.item.id;
      masterCategoryId=inf.group&&inf.group.masterCategoryId||inf.item.masterCategoryId||masterCategoryId;
      componentName=inf.item.name||componentName;
      categoryName=inf.group&&inf.group.group||categoryName;
    }
  }
  if(typeof Servis.openModal!=='function')return null;
  Servis.openModal(null,componentName);
  Servis.renderServiceInputSelectors(masterCategoryId||'',serviceComponentId||'',actionType||'ganti');
  if(typeof ServisChecklist!=='undefined'&&serviceComponentId&&typeof ServisChecklist.findItemById==='function'){
    const found=ServisChecklist.findItemById(serviceComponentId);
    if(found){
      ServisChecklist._checked[serviceComponentId]=actionType||ServisChecklist._defaultActionType(found.item);
      if(conditionResult)ServisChecklist._results[serviceComponentId]=conditionResult;
      Servis._serviceChecklistMasterCategoryIds=[masterCategoryId].filter(Boolean);
      Servis._serviceChecklistGroupIdx=found.groupIdx;
      if(typeof Servis.renderServiceChecklist==='function')Servis.renderServiceChecklist();
      if(typeof Servis.syncServiceContextFromChecklist==='function')Servis.syncServiceContextFromChecklist();
      if(typeof Servis.syncServiceCostSummary==='function')Servis.syncServiceCostSummary();
    }
  }
  const itemEl=document.getElementById('servisItem');
  if(itemEl)itemEl.value=componentName;
  const catEl=document.getElementById('servisCategory');
  const compEl=document.getElementById('servisComponent');
  if(catEl)catEl.value=masterCategoryId||'';
  if(compEl)compEl.value=serviceComponentId||'';
  const conditionEl=document.getElementById('servisConditionResult');
  if(conditionEl)conditionEl.value=conditionResult||'';
  if(typeof Servis.syncVisibleServiceSotSelectors==='function')Servis.syncVisibleServiceSotSelectors();
  if(typeof Servis.syncServiceActionType==='function')Servis.syncServiceActionType(actionType||'ganti');
  return {ok:true,categoryName,componentName,masterCategoryId,serviceComponentId,actionType:actionType||'ganti'};
},
async chooseReminderAction(catId){
  const cat=(typeof resolveReminderCategory==='function')?resolveReminderCategory(catId,curVehicleId):D.sparepartCats.find(c=>c.id===catId);
  if(!cat)return;
  const meta=cat.serviceComponentId&&typeof ServiceInputCatalog!=='undefined'&&typeof ServiceInputCatalog.itemById==='function'?ServiceInputCatalog.itemById(cat.serviceComponentId):null;
  const u=typeof computeServiceUrgency==='function'?computeServiceUrgency({vehicleId:curVehicleId,cat,curKm:getVehicleKm(curVehicleId),kmPerDay:estimateKmPerDay(curVehicleId)}):null;
  const history=typeof summarizeServiceHistory==='function'?summarizeServiceHistory(curVehicleId,cat):{};
  const cond=history.lastInspected&&(history.lastInspected.conditionResult||history.lastInspected.conditionStatus)||null;
  const rec=typeof recommendServiceAction==='function'?recommendServiceAction({item:meta&&meta.item,cat,urgency:u,conditionResult:cond}):null;
  const valid=meta&&meta.item&&typeof getServiceActionOptions==='function'?getServiceActionOptions(meta.item):['periksa','ganti'];
  const choices=valid.filter(x=>['periksa','bersih','ganti'].includes(x)).map(x=>({value:x,label:`${x==='periksa'?'🔍 Periksa':x==='bersih'?'🧹 Bersihkan':'🔧 Ganti'}${rec&&rec.action===x?'  · direkomendasikan':''}`}));
  if(!choices.length)return;
  const idx=await showChoiceModal({title:`Tindakan: ${cat.name}`,message:rec&&rec.reason?`💡 ${rec.reason}`:'Pilih tindakan yang benar-benar dikerjakan.' ,choices});
  if(idx===null||idx===undefined||!choices[idx])return;
  let conditionResult=null;
  if(choices[idx].value==='periksa'&&typeof SERVICE_CONDITION_RESULTS!=='undefined') {
    const ri=await showChoiceModal({title:'Hasil pemeriksaan (opsional)',message:'Boleh dilewati jika belum ingin mengisi hasil.',choices:[...SERVICE_CONDITION_RESULTS.map(x=>({value:x.id,label:`${x.icon} ${x.label}`})),{value:null,label:'↩️ Lewati'}]});
    if(ri!==null&&ri!==undefined&&SERVICE_CONDITION_RESULTS[ri])conditionResult=SERVICE_CONDITION_RESULTS[ri].id;
  }
  return Servis.openReminderServiceForm(catId,choices[idx].value,conditionResult);
},
async markServiced(catId,actionType,opts){
opts=opts||{};
const cat=(typeof resolveReminderCategory==='function')?resolveReminderCategory(catId,curVehicleId):D.sparepartCats.find(c=>c.id===catId);
if(!cat)return;
Servis._markServicedInFlight=Servis._markServicedInFlight instanceof Set?Servis._markServicedInFlight:new Set();
const _markGuardKey=`${curVehicleId||''}::${cat.id}::${actionType||'default'}`;
if(Servis._markServicedInFlight.has(_markGuardKey))return;
Servis._markServicedInFlight.add(_markGuardKey);
const _clearMarkGuard=()=>Servis._markServicedInFlight.delete(_markGuardKey);
// The guard spans every awaited prompt and the mutation itself. A single outer
// finally is required so rejected dialogs, storage failures, and unexpected
// exceptions cannot permanently suppress a legitimate retry.
try{
const _kmEvidence=typeof getVehicleKmSource==='function'?getVehicleKmSource(curVehicleId):null;
const curKm=_kmEvidence?(_kmEvidence.source?_kmEvidence.km:null):getVehicleKm(curVehicleId);
const actLabel=actionType==='periksa'?'diperiksa':(actionType==='bersih'?'dibersihkan':'diservis');
const _effectiveActionMode=typeof getEffectiveActionMode==='function'?getEffectiveActionMode(cat):(cat.actionMode||'ganti'); const _effectiveGantiResets=typeof getEffectiveGantiResetsInterval==='function'?getEffectiveGantiResetsInterval(cat):cat.gantiResetsInterval; const willReset=!(_effectiveActionMode==='periksa-conditional'&&_effectiveGantiResets===false&&(actionType||'ganti')==='ganti');
if(actionType==='ganti'&&!opts.skipEarlyGuard&&Number.isFinite(curKm)){
const early=Servis._checkTooEarlyGanti(cat,curVehicleId,curKm);
if(early){
const earlyMsg=`⚠️ "${cat.name}" baru diganti ${early.traveled.toLocaleString('id-ID')} km lalu (interval ${early.intervalKm.toLocaleString('id-ID')} km) -- kelihatannya masih terlalu dini. Tetap tandai ganti sekarang?`;
if(!await askConfirm(earlyMsg,{danger:true,okText:'Ya, Tetap Ganti',icon:'⚠️'})){_clearMarkGuard();return;}
}
}
if(!opts.skipConfirm){
const confirmMsg=`Tandai "${cat.name}" sudah ${actLabel} hari ini`+(Number.isFinite(curKm)?` di KM ${curKm.toLocaleString('id-ID')}`:' (odometer belum tercatat)')+'?'+(willReset?' Pengingat akan otomatis reset ke KM ini.':' (Item ini basis jatuh-temponya dari "periksa" -- catatan "ganti" ini TIDAK mereset pengingat.)');
if(!await askConfirm(confirmMsg,{danger:false,okText:'Ya, Tandai',icon:'✅'})){_clearMarkGuard();return;}
}
let cost;
if(opts.presetCost!==undefined&&opts.presetCost!==null){
cost=parseFloat(opts.presetCost)||0;
}else if(actionType==='periksa'||actionType==='bersih'){
cost=0;
}else{
const costStr=await showPromptModal({title:'Biaya Servis',message:'Biaya servis ini (opsional, boleh dikosongkan/0):',icon:'💵',inputType:'number',defaultValue:0});
cost=parseFloat(costStr)||0;
}
const date=(typeof formatServiceDateOnly==='function'&&typeof parseServiceDateOnly==='function')?formatServiceDateOnly(parseServiceDateOnly(new Date())):todayStr();
const accId=D.accounts[0]?.id;

const _markStockIds=new Set();
// Only replacement actions can mutate automatic stock; inspections/cleaning
// need no stock snapshot for rollback.
const _markCatStock=actionType==='ganti'?Servis._findAutoGantiStock(cat,curVehicleId):null;
if(_markCatStock&&_markCatStock.id)_markStockIds.add(_markCatStock.id);
const _markStockBefore=new Map();
for(const sid of _markStockIds){const row=(D.partsStock||[]).find(x=>x&&x.id===sid);if(row)_markStockBefore.set(sid,Number(row.qty)||0);}
const _restoreMarkDomain=(servisId)=>{
  const _rollbackErrors=[];
  try{D.servisLogs=(D.servisLogs||[]).filter(x=>!(x&&x.id===servisId));}catch(e){_rollbackErrors.push({step:'service-log',error:e});}
  // Rollback legs are independent: a finance cleanup failure must not prevent
  // an attempt to restore stock, and vice versa.
  try{if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.removeWhere==='function')FinanceTxSOT.removeWhere(x=>x&&x.servisLinkId===servisId);else throw new Error('FINANCE_TX_SOT_REQUIRED');}catch(e){_rollbackErrors.push({step:'finance',error:e});}
  try{if(_markStockBefore&&_markStockBefore.size){if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.setQtyMap!=='function')throw new Error('StockCommandSOT wajib tersedia untuk rollback pengingat servis');const sr=StockCommandSOT.setQtyMap(_markStockBefore,{reason:'service-reminder-rollback',source:'servis'});if(!sr||!sr.ok)throw new Error(sr&&sr.code||'SERVICE_REMINDER_STOCK_ROLLBACK_FAILED');}}catch(e){_rollbackErrors.push({step:'stock',error:e});}
  if(_rollbackErrors.length)console.error('V25: markServiced rollback incomplete; reconciliation required',_rollbackErrors);
};
const _runMarkMutation=async()=>{
const veh=D.vehicles.find(v=>v.id===curVehicleId);
const servisId=uid();
const _serviceSnapshot=(typeof buildServiceNextDueSnapshot==='function')?buildServiceNextDueSnapshot({vehicleId:curVehicleId,cat,serviceKm:curKm,serviceDate:date,actionType:actionType||null}):{nextDueKm:null,nextDueDate:null,nextDueAxis:null,intervalKmAtService:null,intervalBulanAtService:null};
const entry={id:servisId,vehicleId:curVehicleId,date,item:cat.name,categoryId:cat.id,masterCategoryId:cat.masterCategoryId||null,serviceComponentId:cat.serviceComponentId||null,km:curKm,cost,note:'Ditandai selesai dari Pengingat Servis',accountId:accId,txLinkId:null,actionType:actionType||null,conditionResult:opts.conditionResult||null,batchId:opts.batchId||null,idempotencyKey:opts.idempotencyKey||(`reminder:${curVehicleId||''}:${cat.id}:${actionType||'default'}:${opts.batchId||servisId}`),intervalKmAtService:_serviceSnapshot.intervalKmAtService,intervalBulanAtService:_serviceSnapshot.intervalBulanAtService,nextDueKm:_serviceSnapshot.nextDueKm,nextDueDate:_serviceSnapshot.nextDueDate,nextDueAxis:_serviceSnapshot.nextDueAxis};
// S2290: durable duplicate detection MUST precede every domain side effect.
// A retry after a crash may re-enter markServiced after the in-memory guard is gone;
// if the transaction were created before this lookup, the duplicate service row would
// be harmlessly rejected but its finance side effect would already be duplicated.
if(entry.idempotencyKey&&typeof findServiceEventByIdempotencyKey==='function'){
const _dup=findServiceEventByIdempotencyKey(D.servisLogs||[],entry.idempotencyKey,entry.vehicleId);
if(_dup){_clearMarkGuard();return _dup;}
}
try{
if(cost>0){
const txId=uid();
const _reminderTx={id:txId,type:'expense',amount:cost,category:resolveVehicleTxCategory(veh),subcategory:'Servis & Oli',accountId:accId,payMethod:'tunai',note:cat.name+(veh?' - '+veh.name:'')+' (tandai selesai)',date,servisLinkId:servisId,vehicleId:curVehicleId}; if(typeof FinanceTxSOT!=='undefined') FinanceTxSOT.create(_reminderTx); else throw new Error('FINANCE_TX_SOT_REQUIRED');
entry.txLinkId=txId;
}
D.servisLogs.push(entry);

let autoGantiStock=null;
if(actionType==='ganti'){
autoGantiStock=Servis._findAutoGantiStock(cat,curVehicleId);
if(autoGantiStock&&(autoGantiStock.qty||0)>=1){
if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.consume!=='function')throw new Error('StockCommandSOT wajib tersedia untuk pemotongan stok pengingat servis');
const sr=StockCommandSOT.consume(autoGantiStock.id,1,{reason:'service-reminder-ganti',source:'servis',journal:false,saveNow:false});
if(sr.ok)entry.autoGantiStockId=autoGantiStock.id;
else autoGantiStock=null;
}else{
autoGantiStock=null;
}
}
if(!opts._batchDeferSave){
const _saveAccepted=save({domain:'servis',financeMutation:!!entry.txLinkId,accountIds:entry.txLinkId?[entry.accountId]:[]});
if(_saveAccepted===false)throw new Error('SERVICE_REMINDER_SAVE_REJECTED');
// Rendering/projection refresh is post-commit work. A render exception must
// not roll back domain mutations after save() has accepted the write.
if(typeof refreshCarNotesAfterMutation==='function'){
  try{refreshCarNotesAfterMutation({stock:!!autoGantiStock});}
  catch(_refreshErr){console.error('Service reminder committed; refresh failed and requires rerender',_refreshErr);}
}
}

if(!opts._batchDeferEvents){
try{
if(typeof ServiceEventLifecycle!=='undefined'){try{ServiceEventLifecycle.create(entry);}catch(_markLifecycleErr){console.error('V27: post-commit service lifecycle failed; queued for reconciliation',_markLifecycleErr);if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'service.create',payload:entry});}}
else if(typeof AIBus!=="undefined"){try{AIBus.emit("vehicle.updated",{kind:"servis",action:"create",vehicleId:entry.vehicleId,servisId:entry.id,txId:entry.txLinkId||null});}catch(_markVehicleEventErr){console.error('V31: vehicle event failed after commit; queued for reconciliation',_markVehicleEventErr);if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'vehicle.updated',payload:{kind:'servis',action:'create',vehicleId:entry.vehicleId,servisId:entry.id,txId:entry.txLinkId||null}});}}
if(entry.txLinkId&&typeof AIBus!=="undefined"){try{AIBus.emit('finance.updated',{txId:entry.txLinkId,category:resolveVehicleTxCategory(veh),type:'expense',amount:cost,kind:'servis'});}catch(_eventErr){console.error('V31: finance event failed after commit; queued for reconciliation',_eventErr);if(typeof ServiceEventOutbox!=="undefined")ServiceEventOutbox.enqueue({type:'finance.updated',payload:{txId:entry.txLinkId,category:resolveVehicleTxCategory(veh),type:'expense',amount:cost,kind:'servis'}});}}
}catch(_postCommitEventErr){console.error('Service reminder committed; event projection failed and requires reconciliation',_postCommitEventErr);}
}
if(!opts._batchDeferSave&&autoGantiStock&&typeof Sparepart!=='undefined'&&typeof Sparepart.renderStockList==='function'){
try{Sparepart.renderStockList();}catch(_stockRenderErr){console.error('Service reminder committed; stock render failed and requires rerender',_stockRenderErr);}
}
if(!opts.skipConfirm){try{toast(`✅ ${cat.name} ditandai ${actLabel}, `+(willReset?'pengingat direset ke KM sekarang':'tercatat (pengingat tidak berubah)')+(autoGantiStock?` (stok "${autoGantiStock.name}" otomatis dipotong 1)`:''));}catch(_toastErr){console.error('Service reminder committed; success notification failed',_toastErr);}}
_clearMarkGuard();
return entry;
}catch(_markSaveErr){
  _restoreMarkDomain(servisId);
  console.error('V25: markServiced failed; domain rolled back',_markSaveErr);
  throw _markSaveErr;
}finally{
  if(typeof Servis._markCommitInFlight!=='undefined')Servis._markCommitInFlight=false;
}
};
return opts._batchOwnedLock?await _runMarkMutation():(typeof withServiceMutationLock==='function'?await withServiceMutationLock(_runMarkMutation):await _runMarkMutation());
}finally{
  _clearMarkGuard();
}
},

async markServicedBatch(items){
if(!Array.isArray(items)||!items.length)return[];

const _batchStockIds=new Set();
const _batchCategoryById=new Map();
const _batchAutoStockByCatId=new Map();
const _batchCategories=Array.isArray(D.sparepartCats)?D.sparepartCats:[];
for(const it of items){
  let c;
  if(_batchCategoryById.has(it.catId))c=_batchCategoryById.get(it.catId);
  else{c=_batchCategories.find(x=>x&&x.id===it.catId);_batchCategoryById.set(it.catId,c);}
  let st=null;
  // Preflight snapshots stock only for replacement actions that can consume it.
  if(c&&it.actionType==='ganti'){
    const _stockCacheKey=c.id;
    if(_batchAutoStockByCatId.has(_stockCacheKey))st=_batchAutoStockByCatId.get(_stockCacheKey);
    else{st=Servis._findAutoGantiStock(c,curVehicleId);_batchAutoStockByCatId.set(_stockCacheKey,st);}
  }
  if(st&&st.id)_batchStockIds.add(st.id);
}
const batchStockBefore=new Map();
const _batchStockRows=Array.isArray(D.partsStock)?D.partsStock:[];
const _batchStockById=new Map();
_batchStockRows.forEach(x=>{if(x&&x.id!=null&&!_batchStockById.has(x.id))_batchStockById.set(x.id,x);});
for(const sid of _batchStockIds){const row=_batchStockById.get(sid);if(row)batchStockBefore.set(sid,Number(row.qty)||0);}
const restoreBatch=(batchId)=>{
  const _rollbackErrors=[];
  const batchIds=new Set();
  try{
    const _rollbackLogs=Array.isArray(D.servisLogs)?D.servisLogs:[];
    const _keptRollbackLogs=[];
    for(const _rollbackLog of _rollbackLogs){
      if(_rollbackLog&&_rollbackLog.batchId===batchId)batchIds.add(_rollbackLog.id);
      else _keptRollbackLogs.push(_rollbackLog);
    }
    D.servisLogs=_keptRollbackLogs;
  }catch(e){_rollbackErrors.push({step:'service-log',error:e});}
  try{if(typeof FinanceTxSOT!=='undefined'&&FinanceTxSOT&&typeof FinanceTxSOT.removeWhere==='function')FinanceTxSOT.removeWhere(x=>x&&x.servisLinkId&&batchIds.has(x.servisLinkId));else throw new Error('FINANCE_TX_SOT_REQUIRED');}catch(e){_rollbackErrors.push({step:'finance',error:e});}
  try{if(batchStockBefore&&batchStockBefore.size){if(typeof StockCommandSOT==='undefined'||!StockCommandSOT||typeof StockCommandSOT.setQtyMap!=='function')throw new Error('StockCommandSOT wajib tersedia untuk rollback batch servis');const sr=StockCommandSOT.setQtyMap(batchStockBefore,{reason:'service-batch-rollback',source:'servis'});if(!sr||!sr.ok)throw new Error(sr&&sr.code||'SERVICE_BATCH_STOCK_ROLLBACK_FAILED');}}catch(e){_rollbackErrors.push({step:'stock',error:e});}
  if(_rollbackErrors.length)console.error('V26: batch rollback incomplete; reconciliation required',_rollbackErrors);
};
const runBatch=async()=>{
  const batchId=uid();
  const results=[];
  try{
    for(const it of items){
      const entry=await Servis.markServiced(it.catId,it.actionType,{skipConfirm:true,skipEarlyGuard:true,presetCost:it.cost!==undefined?it.cost:0,batchId,_batchOwnedLock:true,_batchDeferEvents:true,_batchDeferSave:true});

      if(entry)results.push(entry);
    }

    const _batchAccountIds=[...new Set(results.filter(e=>e&&e.txLinkId&&e.accountId!=null).map(e=>e.accountId))];
    const _batchSaveAccepted=save({domain:'servis',financeMutation:_batchAccountIds.length>0,accountIds:_batchAccountIds});
    if(_batchSaveAccepted===false)throw new Error('SERVICE_BATCH_SAVE_REJECTED');
    const _batchHasStock=results.some(entry=>!!(entry&&entry.autoGantiStockId));
    if(typeof refreshCarNotesAfterMutation==='function'){
      try{refreshCarNotesAfterMutation({stock:_batchHasStock});}catch(e){console.error('Service batch committed; refresh failed and requires rerender',e);}
    }
    if(_batchHasStock&&typeof Sparepart!=='undefined'&&typeof Sparepart.renderStockList==='function'){
      try{Sparepart.renderStockList();}catch(e){console.error('Service batch committed; stock render failed and requires rerender',e);}
    }
    const _batchVehicleById=new Map();
    for(const entry of results){
      try{
      // V36: lifecycle and finance projections are independent post-commit effects.
      // A lifecycle failure must never skip the Finance event for the same committed item.
      try{
        if(typeof ServiceEventLifecycle!=='undefined'&&typeof ServiceEventLifecycle.create==='function')ServiceEventLifecycle.create(entry);
        else if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'service.create',payload:entry});
      }catch(e){if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'service.create',payload:entry});else console.error('V36: batch service lifecycle failed',e);}
      if(entry.txLinkId&&typeof AIBus!=='undefined'){
        let _batchVehicle;
        if(_batchVehicleById.has(entry.vehicleId))_batchVehicle=_batchVehicleById.get(entry.vehicleId);
        else{_batchVehicle=D.vehicles.find(v=>v.id===entry.vehicleId);_batchVehicleById.set(entry.vehicleId,_batchVehicle);}
        const _batchFinancePayload={txId:entry.txLinkId,category:resolveVehicleTxCategory(_batchVehicle),type:'expense',amount:entry.cost||0,kind:'servis'};
        try{AIBus.emit('finance.updated',_batchFinancePayload);}
        catch(_batchFinanceEventErr){if(typeof ServiceEventOutbox!=='undefined')ServiceEventOutbox.enqueue({type:'finance.updated',payload:_batchFinancePayload});else console.error('V36: batch finance event failed',_batchFinanceEventErr);}
      }
      }catch(_batchPostCommitErr){console.error('Service batch committed; one event projection failed and requires reconciliation',_batchPostCommitErr);}
    }
    try{toast(`✅ ${results.length} item servis ditandai selesai`);}catch(e){console.error('Service batch committed; success notification failed',e);}
    return results;
  }catch(err){
    restoreBatch(batchId);
    throw err;
  }
};
return typeof withServiceMutationLock==='function'?await withServiceMutationLock(runBatch):await runBatch();
},
});
