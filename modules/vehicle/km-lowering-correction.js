// km-lowering-correction.js — S2918 / BUG-038: menurunkan KM kendaraan lewat saveKm/commitCurKmEdit.
// Dipisah dari vehicle-core.js (guard ukuran source <= 1600 baris). HANYA deklarasi fungsi, tanpa efek saat dimuat.
// Dimuat tepat setelah modules/vehicle/vehicle-core.js di GROUP_B (normalizeVehicleOdometerKm/getVehicleKm ada di sana).
// Latar: getVehicleKm() = Math.max(bbmLogs, servisLogs, kmLogs). Menambah baris kmLogs yang lebih rendah tidak
// mengubah KM kendaraan karena "penahan" (catatan dengan KM lebih tinggi) tetap menang. Di sini penahan dikoreksi
// (setelah konfirmasi) atau penurunan ditolak bila berisiko (salah ketik, catatan BBM, catatan lama).
function normalizeOdometerReadingInput(v){
const n=parseFloat(String(v==null?'':v).replace(',','.'));
return Number.isFinite(n)?Math.floor(n):NaN;
}
function _collectOdometerRows(vehicleId,excludeRow){
const out=[];
const add=(arr,src,label)=>{
(Array.isArray(arr)?arr:[]).forEach(row=>{
if(!row||String(row.vehicleId)!==String(vehicleId)||row===excludeRow)return;
const km=normalizeVehicleOdometerKm(row.km);
if(km===null)return;
out.push({src,label,row,km,date:String(row.date||'')});
});
};
add(D.kmLogs,'manual','KM manual');
add(D.servisLogs,'servis','catatan servis');
add(D.bbmLogs,'bbm','catatan BBM');
return out;
}
function getVehicleKmExcluding(vehicleId,excludeRow){
const rows=_collectOdometerRows(vehicleId,excludeRow);
return rows.length?Math.max(...rows.map(r=>r.km)):0;
}
// true bila tanggal pembacaan >= tanggal pembacaan terbaru milik catatan lain (bukan backdate).
function isCurrentOdometerReading(vehicleId,date,excludeRow){
const dates=_collectOdometerRows(vehicleId,excludeRow).map(r=>r.date).filter(Boolean);
if(!dates.length)return true;
const latest=dates.reduce((a,b)=>(b>a?b:a));
return String(date||'')>=latest;
}
function getVehicleKmBlockers(vehicleId,km,excludeRow){
return _collectOdometerRows(vehicleId,excludeRow).filter(r=>r.km>km)
.sort((a,b)=>a.date.localeCompare(b.date)||a.km-b.km);
}
function correctServisLogKm(row,km){
const oldKm=Number(row.km);
const delta=km-oldKm;
const oldDue=row.nextDueKm;
const shift=v=>(typeof v==='number'&&Number.isFinite(v))?v+delta:v;
row.km=km;
if(oldDue!==null&&oldDue!==undefined&&oldDue!==''&&Number.isFinite(Number(oldDue)))row.nextDueKm=Number(oldDue)+delta;
if(row.serviceEvidence&&typeof row.serviceEvidence==='object')row.serviceEvidence.odometer=km;
if(row.nextDueSnapshot&&typeof row.nextDueSnapshot==='object'&&row.nextDueSnapshot.nextDueKm!=null)row.nextDueSnapshot.nextDueKm=shift(Number(row.nextDueSnapshot.nextDueKm));
if(!Array.isArray(row.editHistory))row.editHistory=[];
row.editHistory.push({changedAt:new Date().toISOString(),changedBy:'self',reason:'koreksi-km-turun',source:'km-lowering-correction-s2918',schemaVersion:'S2918',changes:{km:{from:oldKm,to:km},nextDueKm:{from:oldDue==null?null:oldDue,to:row.nextDueKm==null?null:row.nextDueKm}}});
if(row.editHistory.length>50)row.editHistory=row.editHistory.slice(-50);
}
async function resolveKmLowering(opts){
const KM_CORRECTION_MAX_AGE_DAYS=60;
const o=opts||{};
const vehicleId=o.vehicleId,km=o.km,excludeRow=o.excludeRow||null,date=String(o.date||'');
const blockers=getVehicleKmBlockers(vehicleId,km,excludeRow);
if(!blockers.length)return{ok:true,corrected:[]};
const fail=msg=>{toast(msg,5000);return{ok:false,corrected:[]};};
const fmt=n=>Number(n).toLocaleString('id-ID');
if(blockers.length>15)return fail('⚠️ KM '+fmt(km)+' lebih rendah dari '+blockers.length+' catatan lain — kemungkinan salah ketik. Periksa angka odometer.');
if(blockers.some(b=>b.src==='bbm'))return fail('⚠️ KM '+fmt(km)+' lebih rendah dari catatan BBM. Catatan BBM tidak diubah otomatis — koreksi catatan BBM-nya dulu.');
const dayMs=86400000;
const parse=s=>{const m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(s||''));return m?Date.UTC(+m[1],+m[2]-1,+m[3]):NaN;};
const readAt=parse(date);
if(Number.isFinite(readAt)&&blockers.some(b=>{const t=parse(b.date);return Number.isFinite(t)&&(readAt-t)/dayMs>KM_CORRECTION_MAX_AGE_DAYS;}))
return fail('⚠️ Ada catatan lama (lebih dari '+KM_CORRECTION_MAX_AGE_DAYS+' hari) dengan KM lebih tinggi. Tidak dikoreksi otomatis — edit catatan itu manual.');
const lines=blockers.slice(0,5).map(b=>'• '+b.label+' | '+(b.date||'-')+' | '+fmt(b.km)+' km');
if(blockers.length>5)lines.push('• +'+(blockers.length-5)+' catatan lain');
const msg='KM '+fmt(km)+' lebih rendah dari '+blockers.length+' catatan berikut. Koreksi semuanya menjadi '+fmt(km)+' km?\n'+lines.join('\n');
if(!await askConfirm(msg,{danger:false,okText:'Ya, Koreksi'}))return{ok:false,corrected:[]};
const corrected=[];
blockers.forEach(b=>{
if(b.src==='servis')correctServisLogKm(b.row,km);
else b.row.km=km;
corrected.push({src:b.src,row:b.row});
});
return{ok:true,corrected};
}
function commitKmCorrectionSideEffects(corrected){
(Array.isArray(corrected)?corrected:[]).forEach(c=>{
if(!c||c.src!=='servis')return;
const s=c.row;
const options={txId:s.txLinkId||null,categoryId:s.categoryId||null};
try{
if(typeof ServiceEventLifecycle==='undefined'||typeof ServiceEventLifecycle.update!=='function')throw new Error('ServiceEventLifecycle unavailable');
ServiceEventLifecycle.update(s,options);
}catch(_e){
if(typeof ServiceEventOutbox!=='undefined'&&ServiceEventOutbox&&typeof ServiceEventOutbox.enqueue==='function')ServiceEventOutbox.enqueue({type:'service.update',payload:s,options});
}
});
}
function kmSavedToastText(vehicleId,km,corrected,isCurrent){
const fmt=n=>Number(n).toLocaleString('id-ID');
const now=getVehicleKm(vehicleId);
if(isCurrent!==false&&now!==km)return '⚠️ KM tersimpan, tetapi KM kendaraan masih '+fmt(now)+' km — ada catatan lain yang lebih tinggi. Cek riwayat KM, BBM, dan servis.';
const n=Array.isArray(corrected)?corrected.length:0;
return '✅ KM diperbarui: '+fmt(km)+' km'+(n?' ('+n+' catatan dikoreksi)':'');
}
