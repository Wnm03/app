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
test('R8 #97: nominal dan tipe transaksi harus cocok dengan total absensi sebelum dikunci',()=>{
  const D={tukangAbsensi:[{id:'a1',upah:90000},{id:'a2',upah:50000}],tukangWorkers:[],transactions:[{id:'t1',type:'expense',amount:5000}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById(){}}},['Tukang']);
  c.Tukang._pendingPaymentEntryIds=['a1','a2'];
  assert.equal(c.Tukang.validatePendingPayment('expense',5000).ok,false);
  assert.equal(c.Tukang.validatePendingPayment('income',140000).ok,false);
  assert.equal(c.Tukang.validatePendingPayment('expense',140000).ok,true);
  assert.throws(()=>c.Tukang.applyPendingPayment('t1'),/Nominal transaksi harus sama/);
  assert.equal(D.tukangAbsensi.some(a=>a.paidTxId),false);
  c.Tukang.cancelPendingPayment();assert.equal(c.Tukang._pendingPaymentEntryIds,null);
});


test('R8 #97: transaksi pengeluaran yang cocok baru mengunci absensi dan menyimpan metadata',()=>{
  const D={tukangAbsensi:[{id:'a1',upah:90000},{id:'a2',upah:50000}],tukangWorkers:[],transactions:[{id:'t1',type:'expense',amount:140000}]};
  const c=loadSource(['modules/business/tukang-absensi.js'],{D,getWeekRange:()=>({start:new Date()}),sameId:(a,b)=>String(a)===String(b),fmtFull:n=>'Rp'+n,FinanceTxSOT:{patchMetaById:(id,meta)=>Object.assign(D.transactions.find(t=>t.id===id),meta)}},['Tukang']);
  c.Tukang._pendingPaymentEntryIds=['a1','a2'];c.Tukang.applyPendingPayment('t1');
  assert.deepEqual(D.tukangAbsensi.map(a=>a.paidTxId),['t1','t1']);assert.deepEqual(D.transactions[0].tukangPaymentEntryIds,['a1','a2']);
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
