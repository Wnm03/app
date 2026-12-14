'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadSource}=require('./helpers/loadSource');

// R8 #47: pembayaran pajak harus memakai akun yang dipilih dan menyegarkan reminder terkait.
test('R8 #47: pembayaran pajak memakai akun pilihan dan memajukan Tagihan taxLink',async()=>{
  const D={vehicles:[{id:'v1',name:'Mobil',pajakTahunanTgl:'2026-12-01',biayaTahunan:125000}],accounts:[{id:'a1',name:'Tunai'},{id:'a2',name:'Bank'}],transactions:[],bills:[{id:'b1',name:'STNK - Mobil',amount:125000,nextDue:'2026-12-01',taxLink:{key:'vehtax:v1:tahunan'}}],billsArchive:[],lastAccByCategory:{Tagihan:'a2'}};
  let pickedChoices=[];
  const c=loadSource(['car-notes.js','modules/vehicle/vehicle-core.js'],{
    D,sameId:(a,b)=>String(a)===String(b),uid:()=>`tx${D.transactions.length+1}`,
    askConfirm:async()=>true,showChoiceModal:async o=>{pickedChoices=o.choices;return 1;},
    isAccOwnershipSelf:a=>a.id==='a1'||a.id==='a2',FinanceTxSOT:{create:t=>D.transactions.push(t)},
    BillDebtPiutangCanonicalWriter:{updateById:(key,id,fn)=>{const row=D[key].find(x=>String(x.id)===String(id));if(row)fn(row);return row;}},
    save:()=>true,toast(){},fmtFull:String,todayStr:()=> '2026-11-29',localISO:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),
    fmtDateID:String,renderVehTaxList(){},refreshAfterMutation(){}
  },['bayarPajakKendaraan','VEHTAX_ITEMS']);
  await c.bayarPajakKendaraan('v1','tahunan');
  assert.equal(pickedChoices.length,2);
  assert.equal(D.transactions.length,1);
  assert.equal(D.transactions[0].accountId,'a1');
  assert.equal(D.vehicles[0].pajakTahunanTgl,'2027-12-01');
  assert.equal(D.bills[0].nextDue,'2027-12-01');
  assert.equal(D.bills[0].accountId,'a1');
});

test('R8 #47: kegagalan save() mengembalikan tanggal kendaraan, Tagihan, dan kas',async()=>{
  const D={vehicles:[{id:'v1',name:'Mobil',pajakTahunanTgl:'2026-12-01',biayaTahunan:125000}],accounts:[{id:'a1',name:'Tunai'}],transactions:[],bills:[{id:'b1',amount:125000,nextDue:'2026-12-01',taxLink:{key:'vehtax:v1:tahunan'}}],billsArchive:[]};
  const c=loadSource(['car-notes.js','modules/vehicle/vehicle-core.js'],{D,sameId:(a,b)=>String(a)===String(b),uid:()=> 'tx1',askConfirm:async()=>true,showChoiceModal:async()=>0,isAccOwnershipSelf:()=>true,FinanceTxSOT:{create:t=>D.transactions.push(t)},BillDebtPiutangCanonicalWriter:{updateById:(k,id,fn)=>{const row=D[k].find(x=>x.id===id);if(row)fn(row);return row;}},save:()=>false,toast(){},fmtFull:String,todayStr:()=> '2026-11-29',localISO:d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'),fmtDateID:String},['bayarPajakKendaraan']);
  await c.bayarPajakKendaraan('v1','tahunan');assert.equal(D.transactions.length,0);assert.equal(D.vehicles[0].pajakTahunanTgl,'2026-12-01');assert.equal(D.bills[0].nextDue,'2026-12-01');
});
test('R8 #47: akun non-SELF tidak tersedia sebagai pilihan pembayaran pajak',async()=>{
  const D={vehicles:[{id:'v1',name:'Mobil',pajakTahunanTgl:'2026-12-01',biayaTahunan:1000}],accounts:[{id:'investor',name:'Investor'}],transactions:[],bills:[],billsArchive:[]};
  const c=loadSource(['car-notes.js','modules/vehicle/vehicle-core.js'],{D,sameId:(a,b)=>String(a)===String(b),uid:()=>`tx${D.transactions.length+1}`,askConfirm:async()=>true,isAccOwnershipSelf:()=>false,showChoiceModal:async()=>0,FinanceTxSOT:{create:t=>D.transactions.push(t)},save:()=>true,toast(){},fmtFull:String},['bayarPajakKendaraan']);
  await c.bayarPajakKendaraan('v1','tahunan');
  assert.equal(D.transactions.length,0);
  assert.equal(D.vehicles[0].pajakTahunanTgl,'2026-12-01');
});

// R8 #56: validasi transaksi investasi berdasarkan harga, biaya, tanggal, dan kronologi unit.
function investmentCtx(overrides={}){
  const D=overrides.D||{investments:[{id:'h1',name:'Reksa Dana',unit:0,avgPrice:0,purchaseDate:'2026-01-01'}],investmentTx:[],transactions:[],accounts:[{id:'a1'}],debts:[]};
  return loadSource(['modules/asset/investasi.js'],{D,todayStr:()=> '2026-11-29',save:()=>true,FinanceCategorySOT:{ensureCategory(){}},FinanceTxSOT:overrides.FinanceTxSOT||{create:t=>D.transactions.push(t),removeWhere:fn=>{D.transactions=D.transactions.filter(t=>!fn(t));}},...overrides.globals},['Investment']);
}
test('R8 #56: menolak harga nol/negatif, fee negatif, dan tanggal jauh di masa depan tanpa mutasi',()=>{
  const c=investmentCtx();const D=c.D;const I=c.Investment;
  for(const args of [
    {type:'beli',qty:1,price:0,date:'2026-11-29'},
    {type:'beli',qty:1,price:-500,date:'2026-11-29'},
    {type:'beli',qty:1,price:500,fee:-100,date:'2026-11-29'},
    {type:'beli',qty:1,price:500,date:'2062-01-01'},
  ])assert.throws(()=>I.addTransaction({investmentId:'h1',...args}));
  assert.equal(D.investmentTx.length,0);assert.equal(D.transactions.length,0);assert.equal(D.investments[0].unit,0);
});
test('R8 #56: jual bertanggal mundur ditolak berdasarkan unit pada tanggal transaksi',()=>{
  const D={investments:[{id:'h1',name:'Reksa Dana',unit:10,avgPrice:100}],investmentTx:[{id:'b1',investmentId:'h1',type:'beli',date:'2026-02-01',qty:10,price:100,fee:0,createdAt:1}],transactions:[],accounts:[{id:'a1'}],debts:[]};
  const c=investmentCtx({D});
  assert.throws(()=>c.Investment.addTransaction({investmentId:'h1',type:'jual',date:'2026-01-01',qty:10,price:150,accountId:'a1'}),/melebihi unit/);
  assert.equal(D.investmentTx.length,1);assert.equal(D.transactions.length,0);assert.equal(D.investments[0].unit,10);
});
test('R8 #56: kegagalan membuat transaksi Keuangan rollback riwayat dan holding',()=>{
  const D={investments:[{id:'h1',name:'Reksa Dana',unit:0,avgPrice:0}],investmentTx:[],transactions:[],accounts:[{id:'a1'}],debts:[]};
  const c=investmentCtx({D,FinanceTxSOT:{create(){throw new Error('finance gagal');}}});
  assert.throws(()=>c.Investment.addTransaction({investmentId:'h1',type:'beli',date:'2026-11-29',qty:2,price:100,fee:5,accountId:'a1'}),/finance gagal/);
  assert.equal(D.investmentTx.length,0);assert.equal(D.transactions.length,0);assert.equal(D.investments[0].unit,0);assert.equal(D.investments[0].avgPrice,0);
});
test('R8 #56: save() yang menolak commit membatalkan transaksi investasi dan transaksi kas',()=>{
  const D={investments:[{id:'h1',name:'Reksa Dana',unit:0,avgPrice:0}],investmentTx:[],transactions:[],accounts:[{id:'a1'}],debts:[]};
  const c=loadSource(['modules/asset/investasi.js'],{D,todayStr:()=> '2026-11-29',save:()=>false,FinanceCategorySOT:{ensureCategory(){}},FinanceTxSOT:{create:t=>D.transactions.push(t)},},['Investment']);
  assert.throws(()=>c.Investment.addTransaction({investmentId:'h1',type:'beli',date:'2026-11-29',qty:2,price:100,accountId:'a1'}),/Penyimpanan transaksi investasi gagal/);
  assert.equal(D.investmentTx.length,0);assert.equal(D.transactions.length,0);assert.equal(D.investments[0].unit,0);
});
test('R8 #56: pembelian tidak dapat dihapus bila membuat penjualan sesudahnya kekurangan unit',()=>{
  const D={investments:[{id:'h1',name:'Reksa Dana',unit:0,avgPrice:0}],investmentTx:[{id:'b1',investmentId:'h1',type:'beli',date:'2026-01-01',qty:10,price:100,createdAt:1},{id:'s1',investmentId:'h1',type:'jual',date:'2026-02-01',qty:10,price:150,createdAt:2}],transactions:[],accounts:[],debts:[]};
  const c=investmentCtx({D});
  assert.throws(()=>c.Investment.deleteTransaction('b1'),/riwayat jual/);
  assert.equal(D.investmentTx.length,2);
});

// R8 #96/#97: linkage hanya berlaku untuk transaksi baru yang cocok; pembatalan menghapus token.
test('R8 #56: UI menampilkan pesan bila hapus pembelian ditolak karena dipakai penjualan',async()=>{
  const toasts=[];
  const c=loadSource(['modules/asset/investasi-tx-view.js'],{Investment:{getTransactions:()=>[{id:'b1',type:'beli',qty:10}],deleteTransaction(){throw new Error('riwayat jual setelahnya membutuhkan unit');}},askConfirm:async()=>true,toast:m=>toasts.push(m)},['InvestmentTxUI']);
  c.InvestmentTxUI.holdingId='h1';
  await assert.doesNotReject(c.InvestmentTxUI.deleteTx('b1'));
  assert.ok(toasts.some(t=>/riwayat jual setelahnya/.test(t)));
});
test('R8 #96: sewa kios hanya menerima transaksi pemasukan dan token dapat dibatalkan',()=>{
  const D={sewaKios:{units:[{id:'u1',name:'Kios A',hargaSewaBulanan:500000,riwayat:[]}]},renovProjects:[],accounts:[],transactions:[{id:'t1',type:'expense',amount:500000}]};
  const c=loadSource(['modules/business/sewakios.js'],{D,sameId:(a,b)=>String(a)===String(b),uid:()=> 'r1',FinanceTxSOT:{patchMetaById(){}},renderDashboardSewaKiosReminder(){}},['SewaKios']);
  c.SewaKios.pendingUnitId='u1';c.SewaKios.pendingAmount=500000;
  assert.equal(c.SewaKios.validatePaymentLink('expense').ok,false);
  assert.throws(()=>c.SewaKios.applyPaymentLink('t1'),/pemasukan/);
  c.SewaKios.cancelPendingPaymentLink();
  assert.equal(c.SewaKios.pendingUnitId,null);assert.equal(D.sewaKios.units[0].riwayat.length,0);
});
test('R8 #96: pemasukan baru tertaut ke unit yang dipilih dan mencatat riwayat sekali',()=>{
  const D={sewaKios:{units:[{id:'u1',name:'Kios A',hargaSewaBulanan:500000,riwayat:[]}]},renovProjects:[],accounts:[],transactions:[{id:'t1',type:'income',amount:500000,date:'2026-11-29'}]};
  const c=loadSource(['modules/business/sewakios.js'],{D,sameId:(a,b)=>String(a)===String(b),uid:()=> 'r1',FinanceTxSOT:{patchMetaById:(id,meta)=>Object.assign(D.transactions.find(t=>t.id===id),meta)},renderDashboardSewaKiosReminder(){}},['SewaKios']);
  c.SewaKios.pendingUnitId='u1';assert.equal(c.SewaKios.validatePaymentLink('income').ok,true);c.SewaKios.applyPaymentLink('t1');
  assert.equal(D.sewaKios.units[0].riwayat.length,1);assert.equal(D.transactions[0].sewaKiosLinkId,'u1');assert.equal(c.SewaKios.pendingUnitId,null);
});
test('R8 #97 (S3341): pembayaran sebagian boleh, melebihi sisa/nol/pemasukan ditolak',()=>{
  const D={tukangAbsensi:[{id:'a1',date:'2026-01-02',upah:90000},{id:'a2',date:'2026-01-01',upah:50000}],tukangWorkers:[],transactions:[{id:'t1',type:'expense',amount:5000}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById(id,meta){Object.assign(D.transactions.find(t=>t.id===id),meta);}}},['Tukang']);
  c.Tukang._pendingPaymentEntryIds=['a1','a2'];
  assert.equal(c.Tukang.validatePendingPayment('expense',5000).ok,true);
  assert.equal(c.Tukang.validatePendingPayment('expense',0).ok,false);
  assert.equal(c.Tukang.validatePendingPayment('expense',140001).ok,false);
  assert.equal(c.Tukang.validatePendingPayment('income',140000).ok,false);
  assert.equal(c.Tukang.validatePendingPayment('expense',140000).ok,true);
  c.Tukang.applyPendingPayment('t1');
  assert.equal(D.tukangAbsensi.some(a=>a.paidTxId),false,'paidTxId tidak lagi ditulis (status diturunkan)');
  assert.deepEqual(JSON.parse(JSON.stringify(D.transactions[0].tukangPayAlloc)),[{entryId:'a2',amount:5000}]);
  c.Tukang.cancelPendingPayment();assert.equal(c.Tukang._pendingPaymentEntryIds,null);
});


test('R8 #97 (S3341): pembayaran penuh menyimpan alokasi FIFO + metadata, status diturunkan',()=>{
  const D={tukangAbsensi:[{id:'a1',date:'2026-01-02',upah:90000},{id:'a2',date:'2026-01-01',upah:50000}],tukangWorkers:[],transactions:[{id:'t1',type:'expense',amount:140000}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById:(id,meta)=>Object.assign(D.transactions.find(t=>t.id===id),meta)}},['Tukang']);
  c.Tukang._pendingPaymentEntryIds=['a1','a2'];c.Tukang.applyPendingPayment('t1');
  assert.deepEqual(JSON.parse(JSON.stringify(D.transactions[0].tukangPayAlloc)),[{entryId:'a2',amount:50000},{entryId:'a1',amount:90000}]);
  assert.deepEqual(JSON.parse(JSON.stringify(D.transactions[0].tukangPaymentEntryIds)),['a2','a1']);
  assert.equal(c.Tukang.remaining(D.tukangAbsensi[0]),0);assert.equal(c.Tukang.remaining(D.tukangAbsensi[1]),0);
});
test('S3341: bayar sebagian 300rb dari 450rb -> sisa 150rb; bayar lagi tidak boleh melebihi sisa; hapus tx mengembalikan sisa',()=>{
  const D={tukangAbsensi:[{id:'s',date:'2026-01-05',upah:150000},{id:'r',date:'2026-01-06',upah:150000},{id:'b',date:'2026-01-07',upah:150000}],tukangWorkers:[],transactions:[{id:'p1',type:'expense',amount:300000}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById:(id,meta)=>Object.assign(D.transactions.find(t=>t.id===id),meta)}},['Tukang']);
  const T=c.Tukang,ids=['s','r','b'];
  T._pendingPaymentEntryIds=ids;T.applyPendingPayment('p1');
  const rem=()=>D.tukangAbsensi.map(a=>T.remaining(a));
  assert.deepEqual(rem(),[0,0,150000]);
  const sumRem=rem().reduce((x,y)=>x+y,0),sumPaid=D.tukangAbsensi.reduce((x,a)=>x+T.paidAmount(a),0);
  assert.equal(sumPaid+sumRem,450000,'rekonsiliasi: total upah = dibayar + sisa');
  T._pendingPaymentEntryIds=['b'];
  assert.equal(T.validatePendingPayment('expense',150001).ok,false);
  D.transactions.push({id:'p2',type:'expense',amount:50000});
  T.applyPendingPayment('p2');
  assert.deepEqual(rem(),[0,0,100000]);
  T._pendingPaymentEntryIds=['s'];assert.equal(T.validatePendingPayment('expense',1).ok,false,'absensi lunas tidak bisa dibayar lagi');
  D.transactions=D.transactions.filter(t=>t.id!=='p1');
  assert.deepEqual(rem(),[150000,150000,100000],'hapus transaksi melepas alokasi tanpa status lunas palsu');
  assert.equal(T.isPaid(D.tukangAbsensi[2]),true);assert.equal(T.isPaid(D.tukangAbsensi[0]),false);
});
test('S3341: kompatibilitas data lama (paidTxId / tukangPaymentEntryIds tanpa alokasi = lunas penuh)',()=>{
  const D={tukangAbsensi:[{id:'o1',upah:80000,paidTxId:'x'},{id:'o2',upah:60000},{id:'o3',upah:40000}],tukangWorkers:[],transactions:[{id:'x2',type:'expense',amount:60000,tukangPaymentEntryIds:['o2']}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById(){}}},['Tukang']);
  assert.deepEqual(D.tukangAbsensi.map(a=>c.Tukang.remaining(a)),[0,0,40000]);
  assert.equal(c.Tukang.paidAmount(D.tukangAbsensi[2]),0);
});
test('S3341: edit nominal tx pembayaran upah dijaga memakai total alokasi [baca-sumber]',()=>{
  const txSource=fs.readFileSync('modules/finance/transaksi-b.js','utf8');
  assert.match(txSource,/existingTx\.tukangPayAlloc\.reduce/);
});
test('R8 #96/#97: menutup txModal membatalkan kedua token tautan sekali pakai [baca-sumber]',()=>{
  const SewaKios={pendingUnitId:'u1',pendingAmount:100,cancelPendingPaymentLink(){this.pendingUnitId=null;this.pendingAmount=null;}};
  const Tukang={_pendingPaymentEntryIds:['a1'],_pendingPaymentRange:{from:'2026-01-01'},cancelPendingPayment(){this._pendingPaymentEntryIds=null;this._pendingPaymentRange=null;}};
  const c=loadSource(['modules/shared/modal-navigasi.js'],{SewaKios,Tukang},['_clearPendingTxDomainLinks']);
  c._clearPendingTxDomainLinks();
  assert.equal(SewaKios.pendingUnitId,null);assert.equal(Tukang._pendingPaymentEntryIds,null);
  const source=fs.readFileSync('modules/shared/modal-navigasi.js','utf8');
  assert.match(source,/if\(id==='txModal'\)_clearPendingTxDomainLinks\(\)/);
  const txSource=fs.readFileSync('modules/finance/transaksi-b.js','utf8');
  const preflight=Math.min(txSource.indexOf('SewaKios.validatePaymentLink(curTxType)'),txSource.indexOf('Tukang.validatePendingPayment(curTxType,amt)'));
  const persist=txSource.indexOf('FinanceTxSOT.create(newTx)');
  assert.ok(preflight>=0&&persist>preflight,'preflight linkage harus terjadi sebelum FinanceTxSOT.create');
  assert.match(txSource,/curPayMethod!=='tunai'/);
});

// R8 #104: pilih akun SELF dan rollback seluruh penerimaan jika ledger/Finance/save gagal.
function poCtx({accountId='self',save=()=>true,financeCreate,accounts}={}){
  const D={products:[{id:'p1',name:'Cobek',stock:10,hargaBeli:100}],purchaseOrders:[{id:'po1',productId:'p1',qty:5,receivedQty:0,status:'ORDERED',orderedUnitCost:100}],transactions:[],accounts:accounts||[{id:'self',name:'Pribadi'},{id:'investor',name:'Investor'}],shopInventoryLedger:[],shopAuditTrail:[],lastAccByCategory:{}};
  const c=loadSource(['modules/shop/shop-inventory-ledger.js','modules/shop/generic/product-repository.js','modules/shop/business-flow-presenter-inventory.js'],{D,isAccOwnershipSelf:a=>a.id==='self',FinanceTxSOT:{create:financeCreate||((t)=>D.transactions.push(t))},save,rememberLastAccForCat:(cat,id)=>{D.lastAccByCategory[cat]=id;},todayStr:()=> '2026-11-29',toast(){}},['ShopInventoryLedger','ProductRepository','BusinessFlowPresenterInventoryMixin']);
  const presenter=Object.assign({},c.BusinessFlowPresenterInventoryMixin,{renderMovement(){}});
  return {D,presenter,c,accountId};
}
test('R8 #104: PO menerima biaya ke akun SELF yang dipilih, bukan akun pertama',()=>{
  const {D,presenter}=poCtx();
  const r=presenter.receivePurchaseOrder('po1',2,'self');
  assert.equal(r.ok,true);assert.equal(D.products[0].stock,12);assert.equal(D.transactions[0].amount,200);assert.equal(D.transactions[0].accountId,'self');assert.equal(D.purchaseOrders[0].receivedQty,2);assert.equal(D.lastAccByCategory.Bisnis,'self');
});
test('R8 #104: akun non-SELF atau tanpa akun menolak penerimaan sebelum stok berubah',()=>{
  const a=poCtx();const r=a.presenter.receivePurchaseOrder('po1',2,'investor');assert.equal(r.ok,false);assert.equal(a.D.products[0].stock,10);assert.equal(a.D.purchaseOrders[0].receivedQty,0);
  const b=poCtx({accounts:[]});const r2=b.presenter.receivePurchaseOrder('po1',2);assert.equal(r2.ok,false);assert.equal(b.D.products[0].stock,10);assert.equal(b.D.transactions.length,0);
});

test('R8 #104: form penerimaan PO menampilkan pemilih akun SELF saja',()=>{
  const D={products:[{id:'p1',name:'Cobek',stock:0}],purchaseOrders:[{id:'po1',productId:'p1',qty:2,status:'ORDERED',orderedUnitCost:100}],accounts:[{id:'self',name:'Pribadi'},{id:'investor',name:'Investor'}],transactions:[]};
  const el={innerHTML:''};
  const c=loadSource(['modules/shop/shop-inventory-ledger.js','modules/shop/generic/product-repository.js','modules/shop/business-flow-presenter-inventory.js'],{D,isAccOwnershipSelf:a=>a.id==='self',document:{getElementById:id=>id==='productPurchaseOrderBox'?el:null},escapeHtml:String},['BusinessFlowPresenterInventoryMixin','ProductRepository','ShopInventoryLedger']);
  c.BusinessFlowPresenterInventoryMixin.renderPurchaseOrderBox('p1');
  assert.match(el.innerHTML,/pPoReceiveAccount/);assert.match(el.innerHTML,/Pribadi/);assert.doesNotMatch(el.innerHTML,/Investor/);
});

test('R8 #104: FinanceTxSOT gagal -> stok, ledger, PO, dan kas rollback',()=>{
  const {D,presenter}=poCtx({financeCreate(){throw new Error('finance reject');}});
  const r=presenter.receivePurchaseOrder('po1',2,'self');
  assert.equal(r.ok,false);assert.match(r.reason,/finance reject/);assert.equal(D.products[0].stock,10);assert.equal(D.shopInventoryLedger.length,0);assert.equal(D.purchaseOrders[0].receivedQty,0);assert.equal(D.transactions.length,0);
});
test('R8 #104: save() gagal -> stok dan transaksi modal tidak tertinggal',()=>{
  const {D,presenter}=poCtx({save:()=>false});
  const r=presenter.receivePurchaseOrder('po1',2,'self');
  assert.equal(r.ok,false);assert.equal(D.products[0].stock,10);assert.equal(D.shopInventoryLedger.length,0);assert.equal(D.purchaseOrders[0].receivedQty,0);assert.equal(D.transactions.length,0);
});

test('S3341 Tahap 2: ringkasan per tukang total = dibayar + Renovasi + sisa',()=>{
  const D={tukangAbsensi:[
    {id:'a',workerId:'w1',date:'2026-01-01',upah:150000},
    {id:'b',workerId:'w1',date:'2026-01-02',upah:150000},
    {id:'c',workerId:'w1',date:'2026-01-03',upah:100000,renovItemLinkId:'it1'},
    {id:'d',workerId:'w2',date:'2026-01-01',upah:999}],tukangWorkers:[],
    transactions:[{id:'p',type:'expense',amount:200000,tukangPayAlloc:[{entryId:'a',amount:150000},{entryId:'b',amount:50000}]}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById(){}}},['Tukang']);
  const m=JSON.parse(JSON.stringify(c.Tukang.workerSummary('w1')));
  assert.deepEqual(m,{total:400000,paid:200000,renov:100000,renovLunas:0,renovBelum:100000,sisa:100000}); // S3349: renov dipecah lunas/belum untuk label
  assert.equal(m.total,m.paid+m.renov+m.sisa);
  assert.match(c.Tukang.summaryLine('w1'),/Sisa Rp100000/);
  assert.equal(c.Tukang.summaryLine('tidak-ada'),'');
});
test('S3341 Tahap 2: petunjuk bayar aman tanpa DOM & sisa pending dihitung dari alokasi',()=>{
  const D={tukangAbsensi:[{id:'a',date:'2026-01-01',upah:150000},{id:'b',date:'2026-01-02',upah:150000}],tukangWorkers:[],
    transactions:[{id:'p',type:'expense',amount:100000,tukangPayAlloc:[{entryId:'a',amount:100000}]}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById(){}}},['Tukang']);
  c.Tukang._pendingPaymentEntryIds=['a','b'];
  assert.equal(c.Tukang._pendingRemaining(),200000);
  assert.doesNotThrow(()=>{c.Tukang._showPayHint();c.Tukang._hidePayHint();c.Tukang.cancelPendingPayment();});
});
test('S3341 Tahap 2: calcRange hanya mode item bila argumen === true [baca-sumber]',()=>{
  const src=fs.readFileSync('modules/business/tukang-absensi.js','utf8');
  assert.match(src,/forItem=\(forItem===true\)/);
  assert.match(src,/Tukang\.calcRange\(true\)/);
  assert.match(src,/Tukang\._showPayHint\(\)/);
});
test('S3341 Tahap 3a: petunjuk bayar memperingatkan kategori Renovasi tanpa tautan proyek (DOM tiruan)',()=>{
  const els={};const mk=(id)=>({id,value:'',textContent:'',innerHTML:'',style:{},parentNode:null,listeners:{},addEventListener(t,f){this.listeners[t]=f;},setAttribute(){},appendChild(e){e.parentNode=this;els[e.id]=e;},removeChild(e){delete els[e.id];}});
  const wrap={appendChild(e){e.parentNode=wrap;els[e.id]=e;},removeChild(e){delete els[e.id];}};
  els.txAmt=mk('txAmt');els.txAmt.parentNode=wrap;els.txAmt.value='100000';els.txCat=mk('txCat');els.txCat.value='Renov';
  const document={getElementById:id=>els[id]||null,createElement:()=>mk('')};
  const D={tukangAbsensi:[{id:'a',date:'2026-01-01',upah:150000}],tukangWorkers:[],transactions:[]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,document,isRenovCatName:n=>/renov/i.test(n||''),getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById(){}}},['Tukang']);
  c.Tukang._pendingPaymentEntryIds=['a'];c.Tukang._showPayHint();
  assert.match(els.txTukangHint.textContent,/tidak masuk biaya proyek/);
  assert.match(els.txTukangHint.textContent,/Sisa setelah bayar: Rp50000/);
  els.txCat.value='Makan';els.txCat.listeners.change();
  assert.doesNotMatch(els.txTukangHint.textContent,/biaya proyek/);
  els.txAmt.value='200000';els.txAmt.listeners.input();
  assert.match(els.txTukangHint.textContent,/melebihi sisa/);
  c.Tukang.cancelPendingPayment();assert.equal(els.txTukangHint,undefined);
});
test('S3341 Tahap 3a: jalur simpan transaksi generik mewajibkan & menyimpan pemilik sumber potongan untuk akun multi-pemilik [baca-sumber]',()=>{
  const src=fs.readFileSync('modules/finance/transaksi-b.js','utf8');
  assert.match(src,/owners\.length>1&&!deductionOwnerIdVal/);
  assert.match(src,/if\(deductionOwnerIdVal\)newTx\.deductionOwnerId=deductionOwnerIdVal/);
  const iVal=src.indexOf('Tukang.validatePendingPayment(curTxType,amt)'),iOwn=src.indexOf('owners.length>1&&!deductionOwnerIdVal');
  assert.ok(iVal>0&&iOwn>0,'kedua pemeriksaan harus ada sebelum FinanceTxSOT.create');
  assert.ok(src.indexOf('FinanceTxSOT.create(newTx)')>Math.max(iVal,iOwn));
});

const _mkTk=(extra)=>{
  const D={tukangAbsensi:[{id:'a',workerId:'w',date:'2026-01-01',upah:150000},{id:'b',workerId:'w',date:'2026-01-02',upah:150000},{id:'c',workerId:'w',date:'2026-01-03',upah:150000}],tukangWorkers:[{id:'w',name:'Tukang A'}],transactions:[{id:'p',type:'expense',amount:250000}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],Object.assign({D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById:(id,meta)=>Object.assign(D.transactions.find(t=>t.id===id),meta)}},extra||{}),['Tukang']);
  return {D,T:c.Tukang};
};
test('S3341 Tahap 3b: alokasi manual valid menimpa FIFO dan tersimpan di tx',()=>{
  const {D,T}=_mkTk();
  T._pendingPaymentEntryIds=['a','b','c'];T._manualAlloc={a:0,b:100000,c:150000};
  assert.equal(T.validatePendingPayment('expense',250000).ok,true);
  T.applyPendingPayment('p');
  assert.deepEqual(JSON.parse(JSON.stringify(D.transactions[0].tukangPayAlloc)),[{entryId:'b',amount:100000},{entryId:'c',amount:150000}]);
  assert.deepEqual(JSON.parse(JSON.stringify(D.transactions[0].tukangPaymentEntryIds)),['b','c']);
  assert.equal(T._manualAlloc,null,'state manual dibersihkan setelah sukses');
  assert.deepEqual(D.tukangAbsensi.map(a=>T.remaining(a)),[150000,50000,0]);
});
test('S3341 Tahap 3b: alokasi manual ditolak bila melebihi sisa / jumlah beda / kunci asing / negatif',()=>{
  const {T}=_mkTk();T._pendingPaymentEntryIds=['a','b'];
  T._manualAlloc={a:160000,b:0};assert.match(T.validatePendingPayment('expense',160000).reason,/melebihi sisa absensi/);
  T._manualAlloc={a:100000,b:100000};assert.match(T.validatePendingPayment('expense',150000).reason,/tidak sama dengan nominal/);
  T._manualAlloc={a:100000,zzz:50000};assert.match(T.validatePendingPayment('expense',150000).reason,/di luar pilihan/);
  T._manualAlloc={a:-5,b:5};assert.match(T.validatePendingPayment('expense',0+1).reason,/negatif|tidak sama/);
  T._manualAlloc={a:150000,b:150000};assert.equal(T.validatePendingPayment('expense',300000).ok,true);
});
test('S3341 Tahap 3b: batal/tutup membersihkan alokasi manual',()=>{
  const {T}=_mkTk();T._pendingPaymentEntryIds=['a'];T._manualAlloc={a:1};
  T.cancelPendingPayment();assert.equal(T._manualAlloc,null);
});
test('S3341 Tahap 3b: panel alokasi manual via DOM tiruan menyinkronkan nominal & hint',()=>{
  const els={};const mk=(id)=>({id,value:'',textContent:'',innerHTML:'',style:{},parentNode:null,listeners:{},addEventListener(t,f){this.listeners[t]=f;},setAttribute(){},appendChild(e){e.parentNode=this;els[e.id]=e;},removeChild(e){delete els[e.id];}});
  const wrap={appendChild(e){e.parentNode=wrap;els[e.id]=e;},removeChild(e){delete els[e.id];}};
  els.txAmt=mk('txAmt');els.txAmt.parentNode=wrap;els.txAmt.value='250000';els.txCat=mk('txCat');els.txCat.value='Makan';
  const document={getElementById:id=>els[id]||null,createElement:()=>mk('')};
  const {D,T}=_mkTk({document,escapeHtml:v=>String(v)});
  T._pendingPaymentEntryIds=['a','b','c'];T._showPayHint();
  assert.equal(els.txTukangAllocPanel.style.display,'none');
  els.txTukangAllocBtn.onclick();
  assert.equal(els.txTukangAllocPanel.style.display,'block');
  assert.match(els.txTukangAllocPanel.innerHTML,/data-tk-alloc="a"/);
  assert.deepEqual(JSON.parse(JSON.stringify(T._manualAlloc)),{a:150000,b:100000});
  const ev=(id,v)=>({target:{getAttribute:()=>id,value:String(v)}});
  els.txTukangAllocPanel.oninput(ev('a',0));els.txTukangAllocPanel.oninput(ev('b',150000));els.txTukangAllocPanel.oninput(ev('c',70000));
  assert.equal(els.txAmt.value,220000);
  assert.match(els.txTukangHint.textContent,/Alokasi manual: Rp220000/);
  assert.equal(T.validatePendingPayment('expense',220000).ok,true);
  els.txAmt.value='100000';els.txAmt.listeners.input();
  assert.match(els.txTukangHint.textContent,/tidak sama dengan jumlah alokasi manual/);
  assert.equal(T.validatePendingPayment('expense',100000).ok,false);
  els.txTukangAllocBtn.onclick();
  assert.equal(T._manualAlloc,null);assert.equal(els.txTukangAllocPanel.style.display,'none');
  T.cancelPendingPayment();assert.equal(els.txTukangHint,undefined);assert.equal(els.txTukangAllocPanel,undefined);
});
