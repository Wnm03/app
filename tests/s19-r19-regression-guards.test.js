'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const {loadSource}=require('./helpers/loadSource');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');

test('R19 T0: E2E roundtrip memakai window.getAccBalance agar lint tidak mengandalkan global implisit',()=>{
  const s=read('e2e/sesi-e-roundtrip-d3.js');
  assert.equal((s.match(/(?<!window\.)\bgetAccBalance\(/g)||[]).length,0,'semua pemanggilan harus eksplisit melalui window');
  assert.ok((s.match(/window\.getAccBalance\(/g)||[]).length>=5);
});

test('R19 T3: Etalase.confirmMerge menolak harga gabungan negatif, nol, dan bukan angka sebelum mutasi',()=>{
  const src=read('modules/shop/cobek-etalase.js');
  const body=src.slice(src.indexOf('confirmMerge(){'),src.indexOf('async unlinkFromGroup'));
  assert.match(body,/!Number\.isFinite\(price\)\|\|price<=0/);
  assert.ok(body.indexOf('price<=0')<body.indexOf('const selected='));
});

test('R19 T4: Preorder.canFulfil memvalidasi total kuantitas keranjang minimal sebesar qty preorder',()=>{
  const D={products:[{id:'p1',name:'Produk',stock:10}],preorders:[{id:'po1',productId:'p1',productName:'Produk',qty:3,status:'open'}]};
  const ctx=loadSource(['modules/shop/preorder.js'],{D,save:()=>true,toast(){}},['Preorder']);
  assert.equal(ctx.Preorder.canFulfil('po1',[{productId:'p1',qty:2}]).ok,false);
  assert.equal(ctx.Preorder.canFulfil('po1',[{productId:'p1',qty:3}]).ok,true);
  assert.equal(ctx.Preorder.canFulfil('po1',[{productId:'p1',qty:1},{productId:'p1',qty:2}]).ok,true);
});

test('R19 T6: Payroll menolak potongan/tambahan negatif sebelum mengubah absensi',()=>{
  const s=read('modules/business/payroll-absensi.js');
  assert.match(s,/potongan<0\|\|tambahan<0/);
  assert.ok((s.match(/potongan<0\|\|tambahan<0/g)||[]).length>=2);
});

test('R19 T8: pemeriksaan forecast AI harus menghormati basisCampur sampai aturan decline',()=>{
  const s=read('modules/asset/aset-misc.js');
  assert.match(s,/basisCampur/);
  assert.match(s,/fc\.basisCampur/);
});

test('R19 T1: hapus penjualan setelah partial return hanya memulihkan qty yang belum diretur',()=>{
  const D={shopReturns:[{saleId:'s1',status:'POSTED',items:[{productId:'p1',qty:2}]}]};
  const ctx=loadSource(['modules/shop/cobek-tx-cart.js'],{D},[]);
  const remaining=ctx.shopSaleItemsRemaining({id:'s1',items:[{productId:'p1',qty:5},{productId:'p2',qty:1}]});
  assert.deepEqual(remaining.map(x=>[x.productId,x.qty]),[['p1',3],['p2',1]]);
  const duplicates=ctx.shopSaleItemsRemaining({id:'s1',items:[{productId:'p1',qty:2},{productId:'p1',qty:3}]});
  assert.deepEqual(duplicates.map(x=>x.qty),[0,3],'retur dialokasikan sekali lintas baris produk duplikat');assert.equal(duplicates.reduce((n,x)=>n+x.qty,0),3);
});

test('R19 T1/T7: snapshot penjualan mencakup ledger, retur, audit, dan preorder untuk rollback atomik',()=>{
  const s=read('modules/shop/cobek-tx-cart.js');
  assert.match(s,/shopInventoryLedger.*shopAuditTrail.*shopReturns.*shopStockAdjustments.*preorders/);
  assert.match(s,/function restoreShopSaleSnapshot/);
  const order=read('modules/shop/cobek-order.js');
  assert.match(order,/shopSaleItemsRemaining\(t\)/);
  assert.match(order,/save\(\)===false\)throw new Error\('PERSISTENCE_FAILED'\)/);
});

test('R19 T2: Renov.confirmLinkTx menolak pemasukan/tautan ganda dan memulihkan saat save gagal',()=>{
  const s=read('modules/home/renovasi.js');
  const body=s.slice(s.indexOf('async confirmLinkTx(txId){'),s.indexOf('\n}\n};',s.indexOf('async confirmLinkTx(txId){')));
  assert.match(body,/t\.type!=='expense'/);
  assert.match(body,/t\.renovItemLinkId/);
  assert.match(body,/t\.renovProjectLinkId/);
  assert.match(body,/patchMetaById\(t\.id,_linkPatch\)/);
  assert.match(body,/save\(\)===false/);
  assert.match(body,/replaceSnapshot\(JSON\.parse\(_snap\.transactions\)\)/);
});

test('R19 T2: Renov.saveItem mengembalikan proyek, transaksi, piutang, dan absensi saat save gagal',()=>{
  const s=read('modules/home/renovasi.js');
  const body=s.slice(s.indexOf('saveItem(){'),s.indexOf('togglePaid(projectId,itemId)'));
  assert.match(body,/save\(\)!==false/);
  for(const key of ['D.renovProjects=JSON.parse','FinanceTxSOT.replaceSnapshot','D.workDays=JSON.parse','D.tukangAbsensi=JSON.parse','BillDebtPiutangCanonicalWriter.replace'])assert.ok(body.includes(key),key);
});

test('R19 T5: Etalase restock memulihkan produk, ledger, transaksi bila transaksi restock atau save gagal',()=>{
  const s=read('modules/shop/cobek-etalase.js');
  const body=s.slice(s.indexOf('_saveInner(){'),s.indexOf('async delete(i)'));
  assert.match(body,/const _restoreEtalase=/);
  assert.match(body,/STOCK_TX_CREATE_FAILED/);
  assert.match(body,/Gagal menyimpan restock/);
  assert.match(body,/const cost=Math\.round\(delta\*hargaBeli\)/);
  assert.match(body,/const _emitProductUpdated=/);
  assert.equal((body.match(/_emitProductUpdated\(\)/g)||[]).length,3,'emit hanya pada tiga jalur persist sukses');
});

test('R19 T7: Kasir rollback seluruh snapshot jika save final gagal dan keranjang tidak direset',()=>{
  const s=read('modules/business/kasir.js');
  const body=s.slice(s.indexOf('_checkoutInner(){'),s.indexOf('\n}\n};',s.indexOf('_checkoutInner(){')));
  assert.match(body,/captureShopSaleSnapshot\(\)/);
  assert.match(body,/save\(\)!==false/);
  assert.match(body,/restoreShopSaleSnapshot\(_checkoutSnap\)/);
  assert.ok(body.indexOf('restoreShopSaleSnapshot(_checkoutSnap)')<body.indexOf('Kasir.reset()'));
});

test('R19 T8 #3: modal Dana Pendidikan dan kalkulator Zakat aman bila elemen anak tidak ada',()=>{
  const calls=[];
  const c=loadSource(['modules/finance/edukasi-dana.js','modules/finance/pajak-pbb-zakat.js'],{
    D:{eduFunds:[],accounts:[],transactions:[],pajakZakat:{nisabPenghasilanBulan:1000000,hargaEmasPerGram:1000000,haulMaalMulai:null},assets:[],piutang:[],debts:[]},
    document:{getElementById:()=>null},openModal(){},save(){},toast:m=>calls.push(m),fmtFull:String,
    totalSaldoAkun:()=>0,totalPiutangValue:()=>0,totalDebtValue:()=>0,totalCicilanOutstanding:()=>0,renderKekayaanBersih(){},todayStr:()=> '2026-11-30'
  },['EduFund','Zakat']);
  assert.doesNotThrow(()=>c.EduFund.openModal());
  assert.doesNotThrow(()=>c.EduFund.updatePreview());
  assert.doesNotThrow(()=>c.Zakat.hitungPenghasilan());
});

test('R19 T8 #24/#27: ID numerik dan string dinormalisasi pada render/pool API',()=>{
  const D={assets:[{id:123,name:'Aset'}],investments:[{id:456,name:'Holding'}],titipanPool:[{id:'123',amount:1}]};
  const c=loadSource(['modules/finance/dana-titipan-aggregation-api.js','modules/finance/dana-titipan-pool-api.js','modules/finance/dana-titipan-portfolio-render.js'],{
    D,escapeHtml:s=>String(s).replace(/&/g,'&amp;').replace(/"/g,'&quot;').replace(/</g,'&lt;'),save:()=>true,toast(){},
    document:{getElementById:()=>null},fmt:String,fmtFull:String
  },['DanaTitipanPortfolioPresenter','DanaTitipanPoolAPI']);
  assert.equal(c._dtAggIdEq(123,'123'),true);
  const html=c.DanaTitipanPortfolioPresenter._assetOptionsHtml();
  assert.match(html,/value="123"/);assert.match(html,/value="h:456"/);
  assert.equal(c.DanaTitipanPoolAPI.deleteEntry(123),true);
  assert.equal(D.titipanPool.length,0);
});

test('R19 T8 #54: basis snapshot campuran tidak memicu rule AI penurunan kekayaan',()=>{
  const c=loadSource(['modules/asset/aset-misc.js'],{window:{},Aset:{},Penyusutan:{},PajakAset:{},LaporanAset:{},IDBStore:{},PORTFOLIO_LABELS:{},TimelineW:{},netWorthForecast:()=>({ok:true,basisCampur:true,netWorthNow:100,projectedEnd:-100})},[]);
  assert.deepEqual(JSON.parse(JSON.stringify(c._assetNetWorthDeclineCheck())),{trigger:false});
});

test('R19 T9: BillMultiScan stale-state guard menghentikan impor sebelum writer/save',()=>{
  const D={bills:[{id:'old'}],accounts:[{id:'a1'}]};let writes=0,saves=0,closes=0;
  const c=loadSource(['pajak-aset-ui-wrappers.js','modules/shared/scan-ocr.js'],{
    D,document:{getElementById:()=>null},toast(){},save(){saves++;return true;},closeModal(){closes++;},uid:()=> 'new',todayStr:()=> '2026-11-30',
    _financeMutationBlockedByStaleState:()=>true,
    BillDebtPiutangCanonicalWriter:{add(){writes++;return{};},replace(k,rows){D[k]=rows;return rows;}}
  },['BillMultiScan']);
  c.BillMultiScan.items=[{checked:true,nama:'Tagihan',nominal:100}];
  assert.equal(c.BillMultiScan.importSelected(),false);
  assert.equal(writes,0);assert.equal(saves,0);assert.equal(closes,0);assert.deepEqual(D.bills,[{id:'old'}]);
});

test('R19 T7: checkout save false memulihkan stok/penjualan/transaksi dan mempertahankan keranjang',()=>{
  const vals={kasirAcc:{value:'a1'},kasirCustName:{value:''},kasirCustPhone:{value:''},kasirCustAddr:{value:''},kasirDelivered:{checked:true},kasirNote:{value:''},kasirDP:{value:''}};
  const D={products:[{id:'p1',name:'Barang',stock:5,hargaJual:100,hargaBeli:50}],accounts:[{id:'a1'}],transactions:[],cobek:[],piutang:[],profile:{}};
  const snapshot={products:JSON.stringify(D.products),transactions:JSON.stringify(D.transactions),cobek:JSON.stringify(D.cobek),piutang:JSON.stringify(D.piutang)};
  const c=loadSource(['modules/business/kasir.js'],{
    D,document:{getElementById:id=>vals[id]||null},window:{},escapeHtml:String,fmt:String,fmtFull:String,fmtFullSigned:String,
    uid:()=> 'tx1',todayStr:()=> '2026-11-30',toast(){},
    captureShopSaleSnapshot:()=>snapshot,
    restoreShopSaleSnapshot:s=>{D.products=JSON.parse(s.products);D.transactions=JSON.parse(s.transactions);D.cobek=JSON.parse(s.cobek);D.piutang=JSON.parse(s.piutang);return true;},
    recordShopSale:o=>{D.products[0].stock-=o.items[0].qty;D.cobek.push({id:'s1'});return{ok:true,shopId:'s1'};},
    syncShopSalePayment:()=>({ok:true,dp:100,sisa:0}),save:()=>false,
    renderProductList(){},renderShop(){},Order:{renderRecent(){}},renderSiapPulang(){},refreshAfterMutation(){}
  },['Kasir']);
  c.Kasir.cart=[{productId:'p1',qty:1,hargaOverride:null}];
  c.Kasir.computeTotals=()=>({lines:[{productId:'p1',product:D.products[0],qty:1,harga:100,lineTotal:100}],subtotal:100,diskonEfektif:0,ongkir:0,total:100,profit:50});
  c.Kasir._checkoutInner();
  assert.equal(D.products[0].stock,5);assert.equal(D.cobek.length,0);assert.equal(D.transactions.length,0);
  assert.equal(c.Kasir.cart.length,1);assert.equal(c.Kasir.lastReceipt,null);
});

test('R19 T3: confirmMerge menolak harga negatif sebelum mengubah anggota grup',()=>{
  const D={products:[{id:'p1',name:'A',hargaJual:10},{id:'p2',name:'B',hargaJual:20}]};
  const el={value:'-500'};const messages=[];
  const c=loadSource(['modules/shop/cobek-etalase.js'],{
    D,window:{},document:{getElementById:()=>el},parseIdNumber:v=>Number(v),toast:m=>messages.push(m),save(){},closeModal(){},fmtFull:String
  },['Etalase']);
  c.Etalase.mergeSelectedIds=['p1','p2'];c.Etalase.renderList=()=>{};c.Etalase.confirmMerge();
  assert.deepEqual(D.products.map(p=>p.hargaJual),[10,20]);
  assert.ok(messages.some(m=>/lebih dari 0/.test(m)));
});

test('R19 T6: Payroll addWorkDay menolak potongan negatif pada mode borongan dan harian',()=>{
  const vals={whDate:{value:'2026-11-30'},whJenisHari:{value:'borongan'},whBorTotal:{value:'1000'},whBorNote:{value:''},whPotongan:{value:'-100'},whTambahan:{value:'0'},whMasuk:{value:'08:00'},whPulang:{value:'16:00'},whIstMulai:{value:'12:00'},whIstSelesai:{value:'13:00'},whGaji:{value:'1000'}};
  const D={workDays:[],profile:{gajiPokok:1000,lemburMultiplier:1.5,tarifMinggu:1000}};const messages=[];
  const c=loadSource(['modules/business/payroll-absensi.js'],{
    D,window:{},document:{getElementById:id=>vals[id]||null},getWeekRange:()=>({start:new Date('2026-11-30'),end:new Date('2026-12-06')}),
    parsePzNum:v=>Number(v),uid:()=> 'w1',save(){},toast:m=>messages.push(m),fmtFull:String,fmt:String
  },['Payroll']);
  c.Payroll.addWorkDay();
  vals.whJenisHari.value='biasa';
  c.Payroll.addWorkDay();
  assert.equal(D.workDays.length,0);
  assert.equal(messages.filter(m=>/tidak boleh negatif/.test(m)).length,2);
});

test('R19 T8 #3: Zakat.hitungMaal aman saat child DOM tidak tersedia',()=>{
  const c=loadSource(['modules/finance/pajak-pbb-zakat.js'],{
    D:{pajakZakat:{nisabPenghasilanBulan:1,hargaEmasPerGram:1,haulMaalMulai:null,utangJT:0},assets:[],transactions:[],piutang:[],debts:[]},
    document:{getElementById:()=>null},save(){},parsePzNum:v=>Number(v)||0,fmtFull:String,
    totalSaldoAkun:()=>0,totalPiutangValue:()=>0,totalDebtValue:()=>0,totalCicilanOutstanding:()=>0,renderKekayaanBersih(){},todayStr:()=> '2026-11-30'
  },['Zakat']);
  assert.doesNotThrow(()=>c.Zakat.hitungMaal());
});

test('R19 T8 #7: saldo berjalan masa depan diberi label proyeksi pada baris transaksi',()=>{
  const c=loadSource(['modules/finance/tx-list-cashflow.js'],{
    window:undefined,D:{accounts:[{id:'a1',name:'Cash',emoji:'💵'}]},
    _accTxIsFuture:()=>true,_accTodayKey:()=> '2026-11-30',
    getAllCats:()=>[],fmt: String,fmtTxDateDisplay:String,escapeHtml:s=>String(s),
  },[]);
  const html=c.txTableRowHTML({id:'t1',type:'income',category:'Gaji',date:'2026-12-01',amount:100,accountId:'a1'},100,{cats:[],catsByName:new Map(),accounts:new Map([['a1',{id:'a1',name:'Cash',emoji:'💵'}]])});
  assert.match(html,/>proyeksi</);
});


test('R19 T1: hapus sale bundle setelah return penuh tetap memulihkan komponen linked yang tidak ikut diretur',()=>{
  const source=read('modules/shop/cobek-tx-cart.js');
  const extract=name=>{const lines=source.split('\n');const i=lines.findIndex(x=>x.startsWith('function '+name+'('));assert.ok(i>=0,name);let j=i;while(!(lines[j]==='}'&&(lines[j+1]===''||lines[j+1].startsWith('function '))))j++;return lines.slice(i,j+1).join('\n');};
  const D={products:[{id:'bundle',stock:4},{id:'base',stock:0}],shopReturns:[{saleId:'s-full',status:'POSTED',items:[{productId:'bundle',qty:5}]}]};
  const ctx={D,console};vm.createContext(ctx);
  vm.runInContext([extract('_bundleMutate'),extract('applyBundleLinkedStock'),extract('rollbackShopItems'),extract('shopSaleItemsRemaining')].join('\n')+';this.remaining=shopSaleItemsRemaining;this.rollback=rollbackShopItems;',ctx);
  const remaining=ctx.remaining({id:'s-full',items:[{productId:'bundle',qty:5,linked:[{productId:'base',qty:2}]}]});
  assert.equal(remaining.length,1);assert.equal(remaining[0].qty,0);
  ctx.rollback(remaining,1,'s-full');
  assert.equal(D.products[0].stock,4,'SKU utama tidak dikembalikan dua kali');
  assert.equal(D.products[1].stock,2,'komponen bundle dipulihkan meski SKU utama sudah diretur penuh');
});
