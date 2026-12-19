// data-archive.js — Storage usage estimate & Archive (export lalu hapus data lama per tahun).
// Dipindah ke modules/shared/data-archive.js (Sesi 17-18 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// Dipisah dari tukang-absensi.js (2026-07-12, roadmap split file besar bagian
// ke-2) murni pengelompokan ulang file, BUKAN perubahan perilaku. Domain ini (kuota penyimpanan +
// arsip/hapus data) tidak overlap dengan Tukang/Vehicle/Sparepart/Servis yang masih ada di file asal
// selain sama-sama "data lama numpuk" secara tema besar — cukup berdiri sendiri.
// Dipakai oleh: modules-render.js (renderStorageUsage, renderActualStorageQuota, renderArchiveSuggestHint,
// renderArchiveHistory — panggilan runtime lewat referensi variabel/fungsi di bawah, tidak ada
// dependensi urutan load) dan modals.js (HTML archiveModal, tombol data-action="archiveExportStep"/
// "archiveDeleteStep", checkbox data-onchange="toggleArchiveYear" (s1604b) — dievaluasi saat modal
// dibuka/ditap, bukan saat parse, jadi urutan load juga tidak masalah). Tidak ada state di sini yang
// di-assign dari file lain sebelum dideklarasikan (beda dengan chatInited di chat-action.js), jadi
// file ini boleh diletakkan di mana saja di GROUP_B asal sebelum features-sheets-pwa-selftest.js
// (yang memanggil archiveAvailableYears()/archiveCollectByYears() di self-test-nya).
const STORAGE_QUOTA_ESTIMATE=5*1024*1024;
const STORAGE_BIG_MODULES=[
{key:'transactions',label:'💰 Transaksi Keuangan'},
{key:'cobek',label:'🪨 Shop (Order)'},
{key:'bbmLogs',label:'⛽ Log BBM'},
{key:'servisLogs',label:'🔧 Log Servis'},
{key:'kmLogs',label:'📍 Catatan KM'},
{key:'jalanLogs',label:'🛣️ Catatan Perjalanan (fitur lama, data lama)'},
{key:'partsStock',label:'📦 Stok Sparepart'},
{key:'products',label:'🛍️ Produk Etalase (Shop)'},
{key:'bills',label:'🧾 Tagihan'},
{key:'targets',label:'🎯 Target Tabungan'},
{key:'eduFunds',label:'🎓 Dana Pendidikan'},
{key:'renovProjects',label:'🛠️ Proyek Renovasi'},
{key:'wishlist',label:'📋 Prioritas Belanja'},
];
function byteSize(v){ try{ return new Blob([JSON.stringify(v)]).size; }catch(e){ return 0; } }
/* moved to modules-render.js: renderStorageUsage */
/* moved to modules-render.js: renderActualStorageQuota */
function fmtBytes(b){
if(b<1024) return b+' B';
if(b<1024*1024) return (b/1024).toFixed(1)+' KB';
return (b/1024/1024).toFixed(2)+' MB';
}
const ARCHIVE_MODULES=[
{key:'transactions',label:'💰 Transaksi Keuangan'},
{key:'cobek',label:'🪨 Shop (Order)'},
{key:'bbmLogs',label:'⛽ Log BBM'},
{key:'servisLogs',label:'🔧 Log Servis'},
{key:'kmLogs',label:'📍 Catatan KM'},
{key:'jalanLogs',label:'🛣️ Catatan Perjalanan (fitur lama)'},
];
let archiveSelectedYears=new Set();
let archiveExportedYears=null;
let archiveExportSnapshot=null;
function archiveGetYear(dateStr){
// Tahun diambil dari prefix YYYY-MM-DD apa adanya; new Date('YYYY-MM-DD') dibaca UTC sehingga
// di zona waktu negatif (mis. UTC-5) '2024-01-01' jatuh ke 2023 dan hitungan per tahun meleset.
const m=/^(\d{4})-\d{2}-\d{2}/.exec(String(dateStr==null?'':dateStr));
if(m)return Number(m[1]);
const d=new Date(dateStr);
return isNaN(d)?null:d.getFullYear();
}
function archiveAvailableYears(){
const years=new Set();
ARCHIVE_MODULES.forEach(m=>{
(D[m.key]||[]).forEach(item=>{
const y=archiveGetYear(item.date);
if(y) years.add(y);
});
});
return Array.from(years).sort((a,b)=>b-a);
}
/* moved to modules-render.js: renderArchiveSuggestHint */
/* moved to modules-render.js: renderArchiveHistory */
function openArchiveModal(){
archiveSelectedYears=new Set();
archiveExportedYears=null;
archiveExportSnapshot=null;
document.getElementById('archiveStep1').style.display='block';
document.getElementById('archiveStep2').style.display='none';
const years=archiveAvailableYears();
const curYear=new Date().getFullYear();
const listEl=document.getElementById('archiveYearList');
const hintEl=document.getElementById('archiveEmptyHint');
if(!years.length){
listEl.innerHTML='';
hintEl.textContent='Belum ada data riwayat yang bisa diarsip.';
} else {
hintEl.textContent=years.includes(curYear)?'⚠️ Tahun berjalan ('+curYear+') tetap bisa dipilih, tapi hati-hati kalau masih aktif dipakai.':'';
listEl.innerHTML=years.map(y=>{
const counts=Object.values(archivePrepareDataByYears(new Set([y])).data).reduce((s,arr)=>s+arr.length,0);
return `<label class="u-flex u-aic u-gap10 u-r10 u-pointer" style="padding:10px 12px;background:var(--surface3);border:1px solid var(--border2)">
        <input type="checkbox" style="width:18px;height:18px" data-onchange="toggleArchiveYear" data-onchange-args='[${y},"$el"]'>
        <span class="u-flex1">${y}</span>
        <span class="u-fs12t2">${counts.toLocaleString('id-ID')} data</span>
      </label>`;
}).join('');
}
updateArchivePreview();
openModal('archiveModal');
}
function toggleArchiveYear(year,el){
if(el.checked) archiveSelectedYears.add(year); else archiveSelectedYears.delete(year);
updateArchivePreview();
}
function _archiveTodayKey(){
return typeof todayStr==='function'?todayStr():(()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');})();
}
function _archiveIsFutureTx(t,today){const d=String(t&&t.date!=null?t.date:'');return /^\d{4}-\d{2}-\d{2}/.test(d)&&d.slice(0,10)>today;}
function _archiveClone(value){return JSON.parse(JSON.stringify(value));}
function archiveBuildJSONPayload(years,data){
const yearsSorted=Array.from(years||[]).sort((a,b)=>a-b);
const modules=Object.keys(data||{}).filter(k=>Array.isArray(data[k])&&data[k].length).sort();
const createdAt=new Date().toISOString();
return {schemaVersion:SCHEMA_VERSION,archivedAt:createdAt,archivedYears:yearsSorted,...data,backupScope:{kind:'archive-export',partial:true,modules,years:yearsSorted,createdAt}};
}
function _archiveTxEffect(t){
if(!t||!isCashEffective(t))return 0;
const amount=Number(t.amount);
if(!Number.isFinite(amount))return 0;
if(t.type==='income'||t.type==='transfer_in')return amount;
if(t.type==='expense'||t.type==='transfer_out')return -amount;
return 0;
}
function _archiveValidTransferPair(rows){
if(!Array.isArray(rows)||rows.length!==2)return false;
const out=rows.find(t=>t&&t.type==='transfer_out'),inc=rows.find(t=>t&&t.type==='transfer_in');
return !!(out&&inc&&out.accountId!=null&&inc.accountId!=null&&out.accountId!==inc.accountId&&Number.isFinite(Number(out.amount))&&Number(out.amount)>0&&Number(out.amount)===Number(inc.amount));
}
function _archiveBuildLinkContext(data){
const refs=new Set(),keys=new Set(['linkedPayoffTxId','autoTxId','linkedTxId','txId','transactionId','txLinkId','sourceTxId']);
// S3186 (T4): ledger Dana Titipan (titipanOwnerMovements/titipanBorrowings) menunjuk transaksi lewat sourceTxId dan txIds[].
const arrayKeys=new Set(['txIds','kasTx']); // S3289: kasTx = transaksi "Bayar/Terima sebagian" utang/piutang (S3280)
const seen=new Set();
const visit=value=>{
if(!value||typeof value!=='object'||seen.has(value))return;seen.add(value);
if(Array.isArray(value)){value.forEach(visit);return;}
Object.keys(value).forEach(key=>{const v=value[key];if(keys.has(key)&&v!=null)refs.add(String(v));if(arrayKeys.has(key)&&Array.isArray(v))v.forEach(x=>{if(x!=null&&typeof x!=='object')refs.add(String(x));});if(v&&typeof v==='object')visit(v);});
};
Object.keys(D||{}).forEach(key=>{if(key==='transactions'||key==='accounts'||key==='servisLogs'||key==='cobek')return;visit(D[key]);});
return {refs,serviceIds:new Set((data.servisLogs||[]).map(x=>String(x&&x.id))),cobekIds:new Set((data.cobek||[]).map(x=>String(x&&x.id)))};
}
function _archiveTxHasExternalLink(tx,context){
if(!tx)return false;
// Domain yang tidak ikut diekspor bersama transaksi harus tetap punya transaksi sumbernya.
if(['billLinkId','titipanLinkId','renovProjectLinkId','renovItemLinkId','deductionOwnerId','talanganPiutangId','wishlistLinkId','sewaKiosLinkId'].some(k=>tx[k]!=null&&tx[k]!==''))return true;
if(tx.titipanTalangan===true||tx.titipanPinjamUtang===true)return true;
const id=String(tx.id==null?'':tx.id);
if(id&&context&&context.refs.has(id))return true;
if(tx.servisLinkId!=null&&!(context&&context.serviceIds.has(String(tx.servisLinkId))))return true;
if(tx.cobekLinkId!=null&&!(context&&context.cobekIds.has(String(tx.cobekLinkId))))return true;
if(id&&tx.servisLinkId==null&&(D.servisLogs||[]).some(s=>s&&s.txLinkId!=null&&String(s.txLinkId)===id&&!(context&&context.serviceIds.has(String(s.id)))))return true;
return false;
}
function archivePrepareDataByYears(years){
const out={};
ARCHIVE_MODULES.forEach(m=>{out[m.key]=(D[m.key]||[]).filter(it=>years.has(archiveGetYear(it.date)));});
const allTx=Array.isArray(D.transactions)?D.transactions:[];
const today=_archiveTodayKey();
const selected=allTx.filter(t=>years.has(archiveGetYear(t&&t.date))&&!_archiveIsFutureTx(t,today));
const selectedSet=new Set(selected);
const pairIds=new Set(selected.filter(t=>t&&t.transferPairId).map(t=>String(t.transferPairId)));
const blockedPairs=new Set();
// Transfer berpasangan harus diarsip sebagai satu unit walau tanggalnya beda tahun.
// Transfer legacy tanpa pair ID ditahan agar tidak menciptakan kaki yatim.
selected.forEach(t=>{
if(!t||t.type!=='transfer_out'&&t.type!=='transfer_in')return;
if(!t.transferPairId){selectedSet.delete(t);return;}
const pid=String(t.transferPairId),pair=allTx.filter(x=>x&&String(x.transferPairId||'')===pid);
if(!_archiveValidTransferPair(pair)||pair.some(x=>_archiveIsFutureTx(x,today))){blockedPairs.add(pid);return;}
pair.forEach(x=>selectedSet.add(x));
});
blockedPairs.forEach(pid=>allTx.forEach(t=>{if(t&&String(t.transferPairId||'')===pid)selectedSet.delete(t);}));
// Domain yang tidak ikut arsip harus mempertahankan transaksi sumber/tautannya.
const heldLinkedPairs=new Set();let heldLinkedTransactions=0;
const linkContext=_archiveBuildLinkContext(out);
Array.from(selectedSet).forEach(t=>{if(_archiveTxHasExternalLink(t,linkContext)){heldLinkedTransactions++;if(t&&t.transferPairId)heldLinkedPairs.add(String(t.transferPairId));else selectedSet.delete(t);}});
heldLinkedPairs.forEach(pid=>allTx.forEach(t=>{if(t&&String(t.transferPairId||'')===pid)selectedSet.delete(t);}));
// Jika pasangan ditambahkan dari tahun lain, ia ikut file arsip yang sama.
out.transactions=allTx.filter(t=>selectedSet.has(t));
return {data:out,heldTransfers:allTx.filter(t=>t&&(t.type==='transfer_out'||t.type==='transfer_in')&&(!t.transferPairId||blockedPairs.has(String(t.transferPairId)))&&years.has(archiveGetYear(t.date))).length,heldLinkedTransactions,futureTransactions:allTx.filter(t=>years.has(archiveGetYear(t&&t.date))&&_archiveIsFutureTx(t,today)).length};
}
function archiveCollectByYears(years){return archivePrepareDataByYears(years).data;}
function _archiveFingerprint(value){try{return JSON.stringify(value);}catch(_e){return null;}}
function _archiveRemoveSnapshotRows(current,snapshot){
const counts=new Map();(snapshot||[]).forEach(row=>{const key=_archiveFingerprint(row);if(key!==null)counts.set(key,(counts.get(key)||0)+1);});
const removed=[];const kept=[];(current||[]).forEach(row=>{const key=_archiveFingerprint(row),n=key===null?0:(counts.get(key)||0);if(n>0){removed.push(row);counts.set(key,n-1);}else kept.push(row);});
return {kept,removed};
}
function _archiveBalanceSnapshot(accounts,transactions,today){
const result={};(accounts||[]).forEach(a=>{if(!a||a.id==null)return;let balance=a.baseBalance!==undefined?a.baseBalance:(a.balance||0);(transactions||[]).forEach(t=>{if(!t||t.accountId!==a.id||!isCashEffective(t)||_archiveIsFutureTx(t,today))return;const effect=_archiveTxEffect(t);balance+=effect;});result[String(a.id)]=Number(balance);});return result;
}
function _archiveSameBalances(before,after){
const ids=new Set([...Object.keys(before||{}),...Object.keys(after||{})]);for(const id of ids){const a=Number(before[id]),b=Number(after[id]);if(!Number.isFinite(a)||!Number.isFinite(b)||Math.abs(a-b)>0.01)return false;}return true;
}
function updateArchivePreview(){
const el=document.getElementById('archivePreview');
if(!el)return;
if(!archiveSelectedYears.size){ el.textContent='Pilih minimal 1 tahun dulu.'; return; }
const prepared=archivePrepareDataByYears(archiveSelectedYears);
const data=prepared.data;
const total=Object.values(data).reduce((s,arr)=>s+arr.length,0);
const yearsSorted=Array.from(archiveSelectedYears).sort();
const notes=[];if(prepared.heldTransfers)notes.push(prepared.heldTransfers+' kaki transfer tidak lengkap/legacy ditahan');if(prepared.heldLinkedTransactions)notes.push(prepared.heldLinkedTransactions+' transaksi tertaut ditahan');if(prepared.futureTransactions)notes.push(prepared.futureTransactions+' transaksi masa depan tidak ikut');
el.textContent=`Akan mengarsip ${total.toLocaleString('id-ID')} data dari tahun ${yearsSorted.join(', ')} (semua modul riwayat di atas).${notes.length?' '+notes.join('; ')+'.':''}`;
}
function archiveExportStep(){
if(!archiveSelectedYears.size){ toast('⚠️ Pilih minimal 1 tahun dulu'); return; }
const years=new Set(archiveSelectedYears);
const prepared=archivePrepareDataByYears(years);
const data=prepared.data;
const total=Object.values(data).reduce((s,arr)=>s+arr.length,0);
if(!total){ toast('⚠️ Tidak ada data di tahun terpilih'); return; }
const format=document.getElementById('archiveFormat').value;
const yearsTag=Array.from(years).sort().join('-');
const dateTag=todayStr();
if(format==='json'){
const out=archiveBuildJSONPayload(years,data);
const blob=new Blob([JSON.stringify(out,null,2)],{type:'application/json'});
const url=URL.createObjectURL(blob);
const a=document.createElement('a');a.href=url;a.download='arsip-W-'+yearsTag+'-'+dateTag+'.json';a.click();
if(typeof a.remove==='function')a.remove();else if(a.parentNode&&typeof a.parentNode.removeChild==='function')a.parentNode.removeChild(a);
if(typeof URL.revokeObjectURL==='function')setTimeout(()=>URL.revokeObjectURL(url),0);
} else {
const csvParts=[];
const toCSVRow=arr=>arr.map(v=>{v=(v===null||v===undefined)?'':String(v);return v.includes(',')||v.includes('"')?'"'+v.replace(/"/g,'""')+'"':v;}).join(',');
ARCHIVE_MODULES.forEach(m=>{
const arr=data[m.key];
if(!arr||!arr.length)return;
csvParts.push('=== '+m.label+' ===');
csvParts.push(toCSVRow(['ID','Tanggal','Data (JSON)']));
arr.forEach(it=>csvParts.push(toCSVRow([it.id,it.date,JSON.stringify(it)])));
csvParts.push('');
});
const blob=new Blob([csvParts.join('\n')],{type:'text/csv'});
const url=URL.createObjectURL(blob);
const a=document.createElement('a');a.href=url;a.download='arsip-W-'+yearsTag+'-'+dateTag+'.csv';a.click();
if(typeof a.remove==='function')a.remove();else if(a.parentNode&&typeof a.parentNode.removeChild==='function')a.parentNode.removeChild(a);
if(typeof URL.revokeObjectURL==='function')setTimeout(()=>URL.revokeObjectURL(url),0);
}
archiveExportedYears=years;
archiveExportSnapshot=_archiveClone(data);
document.getElementById('archiveStep1').style.display='none';
document.getElementById('archiveStep2').style.display='block';
toast('✅ File arsip sudah di-download ('+total.toLocaleString('id-ID')+' data)'+(prepared.heldTransfers?' · '+prepared.heldTransfers+' kaki transfer ditahan':'')+(prepared.heldLinkedTransactions?' · '+prepared.heldLinkedTransactions+' transaksi tertaut ditahan':'')+(prepared.futureTransactions?' · '+prepared.futureTransactions+' transaksi masa depan dilewati':''));
}
async function archiveDeleteStep(){
if(!archiveExportedYears||!archiveExportedYears.size||!archiveExportSnapshot){toast('⚠️ Export dulu sebelum hapus');return;}
const years=archiveExportedYears;
const yearsSorted=Array.from(years).sort();
const exportedTotal=Object.values(archiveExportSnapshot).reduce((sum,arr)=>sum+(Array.isArray(arr)?arr.length:0),0);
const ok=await askConfirm(`Hapus ${exportedTotal.toLocaleString('id-ID')} data tahun ${yearsSorted.join(', ')} dari HP? File arsip yang sudah diunduh akan dipakai sebagai acuan penghapusan. Saldo akun akan dipertahankan.`,{title:'Hapus Data Arsip',danger:true,okText:'Ya, Hapus dari HP',icon:'🗑️'});
if(!ok)return;
const currentYear=new Date().getFullYear();
const includesCurrentYear=years.has(currentYear)||(archiveExportSnapshot.transactions||[]).some(t=>archiveGetYear(t&&t.date)===currentYear);
if(includesCurrentYear){
const currentOk=await askConfirm('⚠️ Arsip mencakup tahun berjalan. Data tahun ini mungkin masih aktif dipakai. Pastikan file hasil ekspor sudah dibuka dan diverifikasi sebelum menghapus.',{title:'Konfirmasi Tahun Berjalan',danger:true,okText:'Saya sudah memeriksa file'});
if(!currentOk)return;
}
const snapshot=archiveExportSnapshot;
const currentTx=Array.isArray(D.transactions)?D.transactions:[];
const txRemoval=_archiveRemoveSnapshotRows(currentTx,snapshot.transactions||[]);
const newlyLinkedPairs=new Set();
const currentLinkContext=_archiveBuildLinkContext(snapshot);
for(let i=txRemoval.removed.length-1;i>=0;i--){const t=txRemoval.removed[i];if(_archiveTxHasExternalLink(t,currentLinkContext)){if(t&&t.transferPairId)newlyLinkedPairs.add(String(t.transferPairId));txRemoval.removed.splice(i,1);}}
newlyLinkedPairs.forEach(pid=>{for(let i=txRemoval.removed.length-1;i>=0;i--)if(txRemoval.removed[i]&&String(txRemoval.removed[i].transferPairId||'')===pid)txRemoval.removed.splice(i,1);});
// Jika salah satu kaki transfer berubah/hilang setelah ekspor, tahan kedua kaki.
const selectedPairs=new Set((snapshot.transactions||[]).filter(t=>t&&t.transferPairId).map(t=>String(t.transferPairId)));
const removedPairIds=new Set(txRemoval.removed.filter(t=>t&&t.transferPairId).map(t=>String(t.transferPairId)));
selectedPairs.forEach(pid=>{
const snapPair=(snapshot.transactions||[]).filter(t=>t&&String(t.transferPairId||'')===pid);
const currentPair=currentTx.filter(t=>t&&String(t.transferPairId||'')===pid);
const removedPair=txRemoval.removed.filter(t=>t&&String(t.transferPairId||'')===pid);
if(!_archiveValidTransferPair(snapPair)||!_archiveValidTransferPair(currentPair)||removedPair.length!==2){
for(let i=txRemoval.removed.length-1;i>=0;i--)if(txRemoval.removed[i]&&String(txRemoval.removed[i].transferPairId||'')===pid)txRemoval.removed.splice(i,1);
}
});
// Rebuild kept transactions from the exact set approved for deletion.
const removeFingerprints=new Map();txRemoval.removed.forEach(t=>{const k=_archiveFingerprint(t);removeFingerprints.set(k,(removeFingerprints.get(k)||0)+1);});
const keptTx=[];currentTx.forEach(t=>{const k=_archiveFingerprint(t),n=removeFingerprints.get(k)||0;if(n>0)removeFingerprints.set(k,n-1);else keptTx.push(t);});
const removalByModule={transactions:{kept:keptTx,removed:txRemoval.removed}};
ARCHIVE_MODULES.filter(m=>m.key!=='transactions').forEach(m=>{removalByModule[m.key]=_archiveRemoveSnapshotRows(Array.isArray(D[m.key])?D[m.key]:[],snapshot[m.key]||[]);});
const actualTx=txRemoval.removed;
const today=_archiveTodayKey();
const beforeBalances=_archiveBalanceSnapshot(D.accounts||[],currentTx,today);
const effects={};actualTx.forEach(t=>{if(_archiveIsFutureTx(t,today))return;const delta=_archiveTxEffect(t);if(!delta||t.accountId==null)return;const key=String(t.accountId);effects[key]=(effects[key]||0)+delta;});
const accountsBefore=_archiveClone(D.accounts||[]);
const arraysBefore={};ARCHIVE_MODULES.forEach(m=>{arraysBefore[m.key]=_archiveClone(Array.isArray(D[m.key])?D[m.key]:[]);});
const historyBefore=_archiveClone(D.archiveHistory||[]);
try{
// Capitalize efek transaksi yang dihapus ke baseBalance; saldo aktual tetap sama.
(D.accounts||[]).forEach(a=>{if(!a||a.id==null)return;const delta=effects[String(a.id)]||0;if(!delta)return;const base=a.baseBalance!==undefined?a.baseBalance:(a.balance||0);a.baseBalance=Number(base)+delta;});
ARCHIVE_MODULES.forEach(m=>{if(m.key==='transactions')D[m.key]=removalByModule[m.key].kept;else if(Array.isArray(D[m.key]))D[m.key]=removalByModule[m.key].kept;});
const afterBalances=_archiveBalanceSnapshot(D.accounts||[],D.transactions||[],today);
if(!_archiveSameBalances(beforeBalances,afterBalances))throw new Error('Verifikasi saldo gagal: saldo akun berubah setelah arsip.');
if(!D.archiveHistory)D.archiveHistory=[];
const total=Object.values(removalByModule).reduce((sum,x)=>sum+x.removed.length,0);
const includedYears=Array.from(new Set(Object.values(removalByModule).flatMap(x=>x.removed.map(t=>archiveGetYear(t&&t.date)).filter(Boolean)))).sort((a,b)=>a-b);
D.archiveHistory.push({date:new Date().toISOString(),years:yearsSorted,includedYears,totalItems:total,accountEffects:effects,transferPairs:actualTx.filter(t=>t&&t.transferPairId).length/2});
if(typeof save!=='function'||typeof saveFlush!=='function')throw new Error('Jalur penyimpanan tidak tersedia; arsip dibatalkan.');
const scheduled=save({financeMutation:false});
if(scheduled===false)throw new Error('Penyimpanan diblokir; perubahan arsip dibatalkan.');
const persisted=saveFlush();
if(persisted===false)throw new Error('Penyimpanan gagal atau diblokir; perubahan arsip dibatalkan.');
if(typeof _savePersistChain!=='undefined'&&_savePersistChain&&typeof _savePersistChain.then==='function')await _savePersistChain;
if(typeof _readSavePersistMeta==='function'&&typeof _saveQueuedStamp==='number'&&_saveQueuedStamp>0){
let metaReadable=false;try{if(typeof localStorage!=='undefined'){localStorage.getItem('kw_v4_persist_meta');metaReadable=true;}}catch(_metaErr){metaReadable=false;}
if(metaReadable){const meta=_readSavePersistMeta();if(Math.max(Number(meta.localTs)||0,Number(meta.idbTs)||0)<_saveQueuedStamp)throw new Error('Snapshot arsip belum mendapat tanda persistensi; perubahan dibatalkan.');}
}
const persistedBalances=_archiveBalanceSnapshot(D.accounts||[],D.transactions||[],today);
if(!_archiveSameBalances(beforeBalances,persistedBalances))throw new Error('Verifikasi saldo setelah penyimpanan gagal; arsip dibatalkan.');
if(typeof renderStorageUsage==='function')renderStorageUsage();
if(typeof closeModal==='function')closeModal('archiveModal');
const held=archivePrepareDataByYears(years);
toast('✅ '+total.toLocaleString('id-ID')+' data berhasil diarsip. Saldo akun tetap; '+(held.heldTransfers?'transfer ditahan: '+held.heldTransfers+'. ':'')+(held.heldLinkedTransactions?'transaksi tertaut ditahan: '+held.heldLinkedTransactions+'. ':'')+'transfer berpasangan tetap utuh.',5000);
archiveExportedYears=null;archiveExportSnapshot=null;
}catch(err){
AccountAssetCanonicalWriter.replaceAccounts(accountsBefore);ARCHIVE_MODULES.forEach(m=>{D[m.key]=arraysBefore[m.key];});D.archiveHistory=historyBefore;
try{if(typeof save==='function')save({financeMutation:false});if(typeof saveFlush==='function')saveFlush();if(typeof _savePersistChain!=='undefined'&&_savePersistChain&&typeof _savePersistChain.then==='function')await _savePersistChain;}catch(_rollbackErr){console.warn('[Archive] rollback persistence flush failed:',_rollbackErr);}
console.error('[Archive] rollback:',err);
toast('⚠️ Arsip dibatalkan: '+(err&&err.message?err.message:'gagal memverifikasi penyimpanan'),6000);
}
}
