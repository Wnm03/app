// link-registry.js — Registri tautan antar-koleksi (S3129 sesi 4, audit B2). SATU tabel yang menjawab
// "field mana menunjuk ke koleksi mana, dan apa kebijakan saat target dihapus".
// Murni BACA: tidak menulis D, tidak mengubah perilaku hapus. Dipakai Data Health (C2/C3/C4/B1) dan
// scripts/audit-link-registry.js; delAcc/delVehicle/Etalase.delete akan memakainya di sesi hapus-aman.
// Entri: id (stabil), from (jalur ke baris di D, titik = turun ke array/objek bersarang), path (nilai di baris;
// "x[]" = iterasi array), to (koleksi target; array = salah satu; jalur titik untuk bersarang), sentinel (nilai khusus
// yang sah), del (kebijakan TARGET: migrate|block|nullify|cascade|keep), guarded (true/false = kode hapus SAAT INI
// sudah/belum memeriksa tautan ini; kosong = belum dinilai), dh (cek Data Health: 'baru' = ditambah S3129).
// Sumber: tabel tautan audit S3127 (v1 + pemindaian backup 4 Des 2026); bukan daftar final semua field *Id.
const LINK_REGISTRY=[
// --- transactions -> ...
{id:'tx.accountId',from:'transactions',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'tx.billLinkId',from:'transactions',path:'billLinkId',to:['bills','billsArchive'],del:'nullify'},
{id:'tx.bbmLinkId',from:'transactions',path:'bbmLinkId',to:'bbmLogs',del:'cascade'},
{id:'tx.servisLinkId',from:'transactions',path:'servisLinkId',to:'servisLogs',del:'cascade'},
{id:'tx.cobekLinkId',from:'transactions',path:'cobekLinkId',to:'cobek',del:'cascade'},
{id:'tx.stockProductId',from:'transactions',path:'stockProductId',to:'products',del:'block',guarded:true,dh:'baru',note:'B1: pembelian stok Shop; Etalase.delete memberi peringatan terhitung'},
{id:'tx.stockItems.productId',from:'transactions',path:'stockItems[].productId',to:'products',del:'block',guarded:true,note:'S3130: Etalase.delete memberi peringatan terhitung (bukan blok keras)'},
{id:'tx.partStockId',from:'transactions',path:'partStockId',to:'partsStock',del:'block'},
{id:'tx.produsenId',from:'transactions',path:'produsenId',to:'produsen',del:'nullify'},
{id:'tx.kategoriId',from:'transactions',path:'kategoriId',to:'cobekKategori',del:'nullify',guarded:true,dh:'baru',note:'C4: delKategori (S3130) ikut mengosongkan tx.kategoriId'},
{id:'tx.assetId',from:'transactions',path:'assetId',to:'assets',del:'nullify'},
{id:'tx.renovProjectLinkId',from:'transactions',path:'renovProjectLinkId',to:'renovProjects',del:'block'},
{id:'tx.renovDpProjectId',from:'transactions',path:'renovDpProjectId',to:'renovProjects',del:'block'},
{id:'tx.renovLabaProjectId',from:'transactions',path:'renovLabaProjectId',to:'renovProjects',del:'block'},
{id:'tx.renovItemLinkId',from:'transactions',path:'renovItemLinkId',to:'renovProjects.items',del:'block'},
{id:'tx.renovPaymentId',from:'transactions',path:'renovPaymentId',to:'renovProjects.items.payments',del:'block'},
{id:'tx.renovLabaOwnerId',from:'transactions',path:'renovLabaOwnerId',to:'ownerRegistry',sentinel:['SELF','FAMILY'],del:'block'},
{id:'tx.deductionOwnerId',from:'transactions',path:'deductionOwnerId',to:'ownerRegistry',sentinel:['SELF','FAMILY'],del:'block',note:'sumber potongan juga bisa dari pemilik akun/aset (cek DH khusus sudah ada)'},
{id:'tx.titipanLinkId',from:'transactions',path:'titipanLinkId',to:'ownerRegistry',del:'block',note:'isinya id pemilik'},
{id:'tx.ownerPorsiId',from:'transactions',path:'ownerPorsiId',to:'ownerRegistry',sentinel:['SELF','FAMILY'],del:'block'},
// --- log kendaraan, stok sparepart
{id:'bbm.txLinkId',from:'bbmLogs',path:'txLinkId',to:'transactions',del:'nullify'},
{id:'bbm.vehicleId',from:'bbmLogs',path:'vehicleId',to:'vehicles',del:'block',guarded:false,note:'B6'},
{id:'bbm.accountId',from:'bbmLogs',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'servis.txLinkId',from:'servisLogs',path:'txLinkId',to:'transactions',del:'nullify'},
{id:'servis.vehicleId',from:'servisLogs',path:'vehicleId',to:'vehicles',del:'block',guarded:false,note:'B6'},
{id:'servis.accountId',from:'servisLogs',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'servis.usedPartId',from:'servisLogs',path:'usedPartId',to:'partsStock',del:'nullify'},
{id:'servis.catalogPartLinkedStockId',from:'servisLogs',path:'catalogPartLinkedStockId',to:'partsStock',del:'nullify'},
{id:'servis.categoryId',from:'servisLogs',path:'categoryId',to:'sparepartCats',del:'nullify'},
{id:'km.vehicleId',from:'kmLogs',path:'vehicleId',to:'vehicles',del:'block',guarded:false},
{id:'fuelState.vehicleId',from:'fuelStateHistory',path:'vehicleId',to:'vehicles',del:'block',guarded:false},
{id:'part.vehicleId',from:'partsStock',path:'vehicleId',to:'vehicles',del:'block',guarded:false},
{id:'part.catId',from:'partsStock',path:'catId',to:'sparepartCats',del:'nullify'},
{id:'part.lastTxId',from:'partsStock',path:'lastTxId',to:'transactions',del:'keep',dh:'baru',note:'C3: riwayat pembelian part'},
{id:'part.txRefs',from:'partsStock',path:'txRefs[]',to:'transactions',del:'keep',dh:'baru',note:'C3'},
{id:'part.priceHistory.txId',from:'partsStock',path:'priceHistory[].txId',to:'transactions',del:'keep',dh:'baru',note:'C3: revertPurchase harus membuang entri ini'},
{id:'sparepartCat.vehicleId',from:'sparepartCats',path:'vehicleId',to:'vehicles',del:'cascade'},
{id:'vehicle.assetId',from:'vehicles',path:'assetId',to:'assets',del:'nullify'},
// --- Shop
{id:'cobek.txLinkId',from:'cobek',path:'txLinkId',to:'transactions',del:'nullify'},
{id:'cobek.accountId',from:'cobek',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'cobek.items.productId',from:'cobek.items',path:'productId',to:'products',del:'block',dh:'ada'},
{id:'product.kategoriId',from:'products',path:'kategoriId',to:'cobekKategori',del:'nullify',dh:'ada'},
{id:'product.produsenId',from:'products',path:'produsenId',to:'produsen',del:'nullify',dh:'ada'},
{id:'stockCorrection.productId',from:'productStockCorrections',path:'productId',to:'products',del:'keep'},
{id:'ledger.productId',from:'shopInventoryLedger',path:'productId',to:'products',del:'keep'},
{id:'ledger.refId',from:'shopInventoryLedger',path:'refId',to:'transactions',del:'keep',note:'refType shopSale/transaction; 22 sale lama tanpa refId (B7)'},
{id:'preorder.productId',from:'preorders',path:'productId',to:'products',del:'block',dh:'ada'},
// --- utang, piutang, aset, investasi, tagihan
{id:'debt.linkedAssetId',from:'debts',path:'linkedAssetId',to:'assets',del:'nullify'},
{id:'debt.linkedInvestmentId',from:'debts',path:'linkedInvestmentId',to:'investments',del:'nullify'},
{id:'debt.linkedOwnerId',from:'debts',path:'linkedOwnerId',to:'ownerRegistry',sentinel:['SELF','FAMILY'],del:'block'},
{id:'debt.linkedAccountId',from:'debts',path:'linkedAccountId',to:'accounts',del:'cascade',guarded:true,note:'baris turunan dana titipan; dibuat ulang tiap save()'},
{id:'debt.autoTxId',from:'debts',path:'autoTxId',to:'transactions',del:'nullify'},
{id:'debt.autoTitipanOwnerId',from:'debts',path:'autoTitipanOwnerId',to:'ownerRegistry',del:'block'},
{id:'debt.renovBagiProjectId',from:'debts',path:'renovBagiProjectId',to:'renovProjects',del:'block'},
{id:'debt.renovBagiOwnerId',from:'debts',path:'renovBagiOwnerId',to:'ownerRegistry',sentinel:['SELF','FAMILY'],del:'block'},
{id:'piutang.autoBillId',from:'piutang',path:'autoBillId',to:['bills','billsArchive'],del:'nullify'},
{id:'piutang.autoTxId',from:'piutang',path:'autoTxId',to:'transactions',del:'nullify'},
{id:'piutang.linkedPayoffTxId',from:'piutang',path:'linkedPayoffTxId',to:'transactions',del:'nullify'},
{id:'debt.linkedTxId',from:'debts',path:'linkedTxId',to:'transactions',del:'nullify',note:'S3289: transaksi asal (S3280 catat susulan)'},
{id:'debt.linkedPayoffTxId',from:'debts',path:'linkedPayoffTxId',to:'transactions',del:'nullify',note:'S3289'},
{id:'debt.kasTx',from:'debts',path:'kasTx[]',to:'transactions',del:'nullify',note:'S3289: pembayaran sebagian (S3280)'},
{id:'piutang.linkedTxId',from:'piutang',path:'linkedTxId',to:'transactions',del:'nullify',note:'S3289'},
{id:'piutang.kasTx',from:'piutang',path:'kasTx[]',to:'transactions',del:'nullify',note:'S3289: penerimaan sebagian (S3280)'},
{id:'asset.accountId',from:'assets',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'asset.investmentId',from:'assets',path:'investmentId',to:'investments',del:'nullify'},
{id:'asset.migratedToInvestmentId',from:'assets',path:'_migratedToInvestmentId',to:'investments',del:'nullify'},
{id:'asset.autoCreatedFromVehicleId',from:'assets',path:'autoCreatedFromVehicleId',to:'vehicles',del:'nullify'},
{id:'investment.accountId',from:'investments',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'investment.debtLinkId',from:'investments',path:'debtLinkId',to:'debts',del:'nullify'},
{id:'investment.custodianId',from:'investments',path:'custodianId',to:'investmentCustodians',del:'block'},
{id:'bill.accountId',from:'bills',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'billArchive.accountId',from:'billsArchive',path:'accountId',to:'accounts',del:'migrate',guarded:true,dh:'baru',note:'C2: delAcc (S3130) ikut memindahkan billsArchive'},
{id:'billArchive.deductionOwnerId',from:'billsArchive',path:'deductionOwnerId',to:'ownerRegistry',sentinel:['SELF','FAMILY'],del:'block'},
{id:'billArchive.renovProjectLinkId',from:'billsArchive',path:'renovProjectLinkId',to:'renovProjects',del:'block'},
{id:'target.accountId',from:'targets',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'eduFund.accountId',from:'eduFunds',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'sewaKios.unit.accountId',from:'sewaKios.units',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'renov.item.accountId',from:'renovProjects.items',path:'accountId',to:'accounts',del:'migrate',guarded:true,dh:'ada'},
{id:'renov.payment.accountId',from:'renovProjects.items.payments',path:'accountId',to:'accounts',del:'migrate',guarded:true},
{id:'investmentTx.accountId',from:'investmentTx',path:'accountId',to:'accounts',del:'migrate',guarded:true,note:'S3292: delAcc memindahkan'},
{id:'servis.checklist.accountId',from:'servisLogs.checklist',path:'accountId',to:'accounts',del:'migrate',guarded:true,note:'S3292'},
{id:'vehicle.maintState.lastService.accountId',from:'vehicles.sot.maintenanceState.items.lastService',path:'accountId',to:'accounts',del:'migrate',guarded:true,note:'S3335: salinan baris servisLogs di proyeksi SOT kendaraan'},
{id:'vehicle.maintState.lastService.checklist.accountId',from:'vehicles.sot.maintenanceState.items.lastService.checklist',path:'accountId',to:'accounts',del:'migrate',guarded:true,note:'S3335'},
{id:'renov.labaLedger.accountId',from:'renovProjects.labaLedger',path:'accountId',to:'accounts',del:'migrate',guarded:true,note:'S3292'},
{id:'renov.pencairanFinal.sumberAkunId',from:'renovProjects.pencairanFinal',path:'sumberAkunId',to:'accounts',del:'migrate',guarded:true,note:'S3292: akun asal transfer pencairan'},
{id:'renov.pencairanFinal.row.accountId',from:'renovProjects.pencairanFinal.rows',path:'accountId',to:'accounts',del:'migrate',guarded:true,note:'S3292'},
{id:'renov.payment.txId',from:'renovProjects.items.payments',path:'txId',to:'transactions',del:'keep'},
{id:'titipanCommitment.ownerId',from:'titipanCommitments',path:'ownerId',to:'ownerRegistry',del:'block'}
];
const LinkRegistry=(function(){
const _empty=v=>v===undefined||v===null||v==='';
// Baris pada jalur "a.b.c": array di tiap langkah diratakan, objek tunggal dipakai apa adanya. Sumber tak terduga => [].
function rowsAt(d,spec){
let cur=[d||{}];
String(spec).split('.').forEach(seg=>{const next=[];cur.forEach(c=>{const v=c&&typeof c==='object'?c[seg]:undefined;if(Array.isArray(v))v.forEach(x=>{if(x&&typeof x==='object')next.push(x);});else if(v&&typeof v==='object')next.push(v);});cur=next;});
return cur;
}
// Nilai pada jalur "x", "x[]", "x[].y" dari satu baris (selalu array nilai).
function valuesAt(row,path){
const segs=String(path).split('.');
let cur=[row];
segs.forEach(seg=>{const it=seg.endsWith('[]');const key=it?seg.slice(0,-2):seg;const next=[];cur.forEach(c=>{if(c===null||typeof c!=='object')return;const v=c[key];if(it){if(Array.isArray(v))v.forEach(x=>next.push(x));}else next.push(v);});cur=next;});
return cur.filter(v=>!_empty(v)&&(typeof v==='string'||typeof v==='number'));
}
function idSet(d,to){
const s=new Set();
(Array.isArray(to)?to:[to]).forEach(spec=>rowsAt(d,spec).forEach(r=>{if(!_empty(r.id))s.add(String(r.id));}));
return s;
}
function find(id){return LINK_REGISTRY.find(e=>e.id===id)||null;}
// Setiap tautan yang menunjuk ke id yang tidak ada di target. opts.ids = batasi ke entri tertentu.
function findOrphans(d,opts){
const only=opts&&opts.ids?new Set(opts.ids):null,out=[];
LINK_REGISTRY.forEach(e=>{
if(only&&!only.has(e.id))return;
const targets=idSet(d,e.to),sen=e.sentinel?new Set(e.sentinel):null;
rowsAt(d,e.from).forEach(row=>valuesAt(row,e.path).forEach(v=>{
const s=String(v);
if(targets.has(s)||(sen&&sen.has(s)))return;
out.push({entry:e,rowId:row.id,row,value:s});
}));
});
return out;
}
// Ringkasan per entri: {id,n (tautan terisi),orphan}. Sama maksud dgn tabel skrip audit Python v1/v2.
function audit(d){
return LINK_REGISTRY.map(e=>{
const targets=idSet(d,e.to),sen=e.sentinel?new Set(e.sentinel):null;let n=0,orphan=0;
rowsAt(d,e.from).forEach(row=>valuesAt(row,e.path).forEach(v=>{n++;const s=String(v);if(!targets.has(s)&&!(sen&&sen.has(s)))orphan++;}));
return {id:e.id,n,orphan};
});
}
// Siapa yang menunjuk ke target (koleksi, id)? Dasar guard hapus. Mengembalikan [{entry,rowId,row}].
function refsTo(d,collection,targetId){
const want=String(targetId),out=[];
LINK_REGISTRY.forEach(e=>{
if(!(Array.isArray(e.to)?e.to:[e.to]).includes(collection))return;
rowsAt(d,e.from).forEach(row=>{if(valuesAt(row,e.path).some(v=>String(v)===want))out.push({entry:e,rowId:row.id,row});});
});
return out;
}
return {entries:LINK_REGISTRY,find,rowsAt,valuesAt,idSet,findOrphans,audit,refsTo};
})();
// S3186 (T5): ledger yang menunjuk transaksi/utang lewat ID. Dipakai restore: bila backup membawa transaksi tetapi tidak membawa ledger ini
// (backup lebih lama), ledger perangkat akan menunjuk ID yang sudah diganti -> pemanggil mengosongkannya sebelum merge dangkal.
const RESTORE_TX_LINKED_LEDGERS=['titipanOwnerMovements','titipanBorrowings','investmentOwnerAllocations'];
function restoreStaleLedgerKeys(imp,cur){
if(!imp||!cur||!Array.isArray(imp.transactions))return [];
return RESTORE_TX_LINKED_LEDGERS.filter(k=>imp[k]===undefined&&Array.isArray(cur[k])&&cur[k].length>0);
}
if(typeof window!=='undefined')window.LinkRegistry=LinkRegistry;
if(typeof window!=='undefined')window.restoreStaleLedgerKeys=restoreStaleLedgerKeys;
if(typeof module!=='undefined'&&module.exports)module.exports={LINK_REGISTRY,LinkRegistry,restoreStaleLedgerKeys};
