'use strict';
// R5: regresi perilaku untuk keputusan #48/#52/#103/#105 dan penghapusan pemakai #34.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {loadSource,makePermissiveStub}=require('./helpers/loadSource');
const read=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');

test('R5 #52: zakat mengabaikan aset termigrasi/tertaut; PBB mengabaikan properti non-SELF',()=>{
 const D={assets:[
  {id:'self',jenis:'Rumah',nilai:100000000,zakatable:true,ownership:'SELF'},
  {id:'migrated',jenis:'Rumah',nilai:50000000,zakatable:true,ownership:'SELF',_migratedToInvestmentId:'h1'},
  {id:'holding',jenis:'Tanah',nilai:25000000,zakatable:true,ownership:'SELF',investmentId:'h2'},
  {id:'investor',jenis:'Rumah',nilai:300000000,zakatable:true,ownership:'INVESTOR'}
 ]};
 const P=loadSource(['modules/asset/aset-reports.js'],{D,Aset:{selfOwnedNilai:a=>a.nilai},isAssetOwnershipSelf:a=>a.ownership==='SELF',fmtFull:String,fmtFullSigned:String,fmt:String,document:{getElementById:()=>null,addEventListener(){}},window:{}},['PajakAset']).PajakAset;
 assert.deepEqual(P.zakatableAssets().map(a=>a.id),['self','investor']);
 assert.equal(P.hitungPBB(D.assets.find(a=>a.id==='investor'),{njoptkp:0,tarifPersen:1}),null);
});

test('R5 #34 [baca-sumber]: pemakai field akunTitipan* yang tidak pernah diproduksi sudah dibuang',()=>{
 for(const p of ['data-health-check.js','e2e/s2916-invarian-lintas-fitur.js','e2e/s2917-catat-pengembalian-browser.js']) assert.doesNotMatch(read(p),/akunTitipanLive|akunTitipanTotal|akunTitipanDebtTotal/);
});

test('R5 #48: aset otomatis lama ditautkan ulang, tidak dibuat duplikat setelah pilihan Tidak terhubung',()=>{
 const a={id:'a1',jenis:'Kendaraan',name:'Motor Lama',ownership:'SELF',nilai:12000000,autoCreatedFromVehicleId:'v1'};
 const D={assets:[a]}; const ctx=loadSource(['modules/shared/ownership-engine.js','modules/vehicle/vehicle-core.js'],{D,document:{getElementById:()=>({value:'15000000'})},uid:()=> 'new',todayStr:()=> '2026-11-29',toast(){},window:{}},['_autoCreateVehicleAsset']);
 const v={id:'v1',name:'Motor Baru'};ctx._autoCreateVehicleAsset(v,'SELF');
 assert.equal(D.assets.length,1);assert.equal(v.assetId,'a1');assert.equal(a.name,'Motor Baru');
});

test('R5 #103: margin dan modal dihitung dari omzet tanpa ongkir, omzet tampilan tetap termasuk ongkir',()=>{
 const D={cobek:[{id:'o1',date:'2026-11-10',total:21000,ongkir:1000,profit:10000,items:[]} ]};
 const els={};const doc={getElementById:id=>(els[id]||(els[id]={textContent:'',innerHTML:'',style:{},classList:{toggle(){}}})),querySelectorAll:()=>[],addEventListener(){}};
 const L=loadSource(['modules/shop/cobek-order.js'],{D,OwnershipEngine:{resolve:()=>({type:'SELF'})},document:doc,fmt:n=>'Rp'+n,fmtFull:n=>'Rp'+n,escapeHtml:String,window:{},MONTHS:['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']},['Laporan']).Laporan;
 L.periode='selamanya';L.renderGrafik=()=>{};L.renderTopProduk=()=>{};L.renderTopPelanggan=()=>{};
 L.renderTab();
 assert.equal(els.lapOmzet.textContent,'Rp21000');assert.equal(els.lapMargin.textContent,'50%');
});

test('R5 #105: receiveItem dua kali dengan request yang sama hanya menambah stok satu kali',()=>{
 const product={id:'p1',stock:0};const item={productId:'p1',qty:5,receivedQty:0};const trip={id:'t1',items:[item]};const D={products:[product],cobek:[trip]};const keys=new Set();const ledger=[];
 const PR={mutateStockDelta(p,d,m){if(keys.has(m.idempotencyKey))return{ok:true,stock:p.stock,duplicate:true};keys.add(m.idempotencyKey);const before=p.stock;p.stock+=d;ledger.push({...m,before,after:p.stock,delta:d});return{ok:true,stock:p.stock};}};
 const ctx=loadSource(['modules/shop/business-flow-presenter-inventory.js','modules/shop/business-flow-presenter.js'],{D,ProductRepository:PR,ShopInventoryLedger:{},save:()=>true,renderProductList(){},renderShop(){},renderShopRecent(){},toast(){},document:{getElementById:()=>null,querySelectorAll:()=>[],addEventListener(){}},window:{},runDeferredOrNow:fn=>fn(),ShopInsight:{render(){}},StockRekoWidget:{render(){}},OwnershipEngine:{resolve:()=>({type:'SELF'})}},['BusinessFlowPresenter']);
 const B=ctx.BusinessFlowPresenter;B.receiveItem('t1','p1',5);item.receivedQty=0;B.receiveItem('t1','p1',5);
 assert.equal(product.stock,5);assert.equal(ledger.length,1);assert.equal(ledger[0].source,'receiveItem');assert.equal(ledger[0].refType,'trip');
});
