'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function makeFields(values) {
  const fields={}; Object.entries(values).forEach(([k,v])=>fields[k]={value:String(v),innerHTML:'',textContent:'',style:{},classList:{add(){},remove(){},toggle(){}},scrollIntoView(){}});
  return fields;
}

test('PO dari quote memakai jalur PO existing dan biaya total quote dialokasikan tepat pada penerimaan parsial', () => {
  const D={products:[{id:'p1',name:'Beras',stock:0,hargaBeli:8000}],produsen:[{id:'s1',name:'Supplier A'}],purchaseOrders:[],transactions:[],accounts:[{id:'a1'}]};
  const calls=[];
  const ctx=loadSource(['modules/shop/purchase-compare-engine.js','modules/shop/business-flow-presenter-inventory.js','modules/shop/profit-engine.js'],{
    D,save:()=>{},toast:()=>{},todayStr:()=> '2026-11-30',
    ProductRepository:{validatePriceValue:v=>({ok:true,value:Number(v)}),validateTextValue:v=>({ok:true,value:String(v)}),mutateSetPrice:(p,f,v)=>{p[f]=v;return{ok:true};},mutateSetHargaProdusen:(p,id,v)=>{p.hargaByProdusen=p.hargaByProdusen||{};p.hargaByProdusen[id]=v;return{ok:true};},mutateDeleteHargaProdusen:(p,id)=>{if(p.hargaByProdusen)delete p.hargaByProdusen[id];return{ok:true};},mutateStockDelta:(p,qty)=>{p.stock+=qty;return {ok:true,ledger:{ok:true,entry:{id:'ledger'}}};}},
    FinanceTxSOT:{create:tx=>{D.transactions.push(tx);calls.push(tx);return {ok:true};}},
  },['PurchaseCompareEngine','BusinessFlowPresenterInventoryMixin','ProfitEngine']);
  const api=Object.assign({renderMovement(){}},ctx.BusinessFlowPresenterInventoryMixin);
  const made=api.createPurchaseOrder({productId:'p1',qty:10,unitCost:1234.5,supplierId:'s1',supplier:'Supplier A',quoteId:'q1',orderedTotalCost:12345,quoteSnapshot:{id:'q1'},quotePackageCount:1,quotePurchaseUnit:'karung',quoteBaseUnit:'kg'});
  assert.equal(made.ok,true); assert.equal(made.purchase.quoteId,'q1'); assert.equal(D.products[0].hargaBeli,8000,'harga master tidak berubah saat quote baru menjadi PO');
  api.receivePurchaseOrder(made.purchase.id,4); assert.equal(D.products[0].hargaBeli,1235,'harga aktual baru ditulis saat penerimaan pertama'); api.receivePurchaseOrder(made.purchase.id,6);
  assert.equal(D.products[0].stock,10); assert.equal(D.products[0].hargaBeli,1235); assert.equal(D.products[0].hargaByProdusen.s1,1235); assert.equal(D.transactions.reduce((s,t)=>s+t.amount,0),12345);
  assert.equal(made.purchase.receipts.reduce((s,r)=>s+r.amount,0),12345);
  assert.equal(made.purchase.receivedCostAmount,12345); assert.equal(made.purchase.costRoundingDelta,5);
  const nextSale=ctx.ProfitEngine.analyzeSale({productId:'p1',qty:2,sellingPrice:2000,sellerDiscount:0,deliveryCost:0,marketplaceFeePct:0,marketplaceFixedFee:0,paymentFeePct:0,sellerShippingSubsidy:0,packagingCost:0,otherSellingCost:0,taxExpense:0,taxWithheld:0,taxStatus:'NOT_APPLICABLE'});
  assert.equal(nextSale.costBasis,'ESTIMATED_MASTER_COST'); assert.equal(nextSale.unitCost,1235); assert.equal(nextSale.cogs,2470);
  const historicalSale=ctx.ProfitEngine.analyzeSale({productId:'p1',qty:2,unitCost:1100,sellingPrice:2000,sellerDiscount:0,deliveryCost:0,marketplaceFeePct:0,marketplaceFixedFee:0,paymentFeePct:0,sellerShippingSubsidy:0,packagingCost:0,otherSellingCost:0,taxExpense:0,taxWithheld:0,taxStatus:'NOT_APPLICABLE'});
  assert.equal(historicalSale.costBasis,'HISTORICAL_UNIT_COST'); assert.equal(historicalSale.cogs,2200);
  assert.equal(calls.length,2);
});

test('PO lama tanpa quote mempertahankan perhitungan biaya lama', () => {
  const D={products:[{id:'p1',name:'Beras',stock:0,hargaBeli:500}],purchaseOrders:[{id:'po1',productId:'p1',qty:3,status:'ORDERED',receivedQty:0,orderedUnitCost:500}],transactions:[],accounts:[{id:'a1'}]};
  const ctx=loadSource(['modules/shop/business-flow-presenter-inventory.js'],{D,save:()=>{},toast:()=>{},todayStr:()=> '2026-11-30',ProductRepository:{mutateStockDelta:(p,q)=>{p.stock+=q;return{ok:true,ledger:{ok:true,entry:{id:'ledger'}}};}},FinanceTxSOT:{create:tx=>D.transactions.push(tx)}},['BusinessFlowPresenterInventoryMixin']);
  const api=Object.assign({renderMovement(){}},ctx.BusinessFlowPresenterInventoryMixin);
  api.receivePurchaseOrder('po1'); assert.equal(D.transactions[0].amount,1500); assert.equal(D.products[0].stock,3);
});

test('penerimaan PO dari quote memakai withSaveGuard dan jalur penerimaan PO yang sama',()=>{
  const D={products:[{id:'p1',name:'Beras',stock:0,hargaBeli:100}],purchaseOrders:[{id:'po1',productId:'p1',qty:1,status:'ORDERED',receivedQty:0,orderedUnitCost:100,quoteId:'q1',orderedTotalCost:100,supplierId:'s1'}],transactions:[],accounts:[{id:'a1'}]};
  let guarded=0;
  const ctx=loadSource(['modules/shop/business-flow-presenter-inventory.js'],{D,save:()=>{},toast:()=>{},todayStr:()=> '2026-11-30',document:{getElementById:()=>null},withSaveGuard:(k,m,fn)=>{guarded++;return fn();},ProductRepository:{validatePriceValue:v=>({ok:true,value:Number(v)}),validateTextValue:v=>({ok:true,value:String(v)}),mutateSetPrice:(p,f,v)=>{p[f]=v;return{ok:true};},mutateSetHargaProdusen:(p,id,v)=>{p.hargaByProdusen=p.hargaByProdusen||{};p.hargaByProdusen[id]=v;return{ok:true};},mutateDeleteHargaProdusen:(p,id)=>{if(p.hargaByProdusen)delete p.hargaByProdusen[id];return{ok:true};},mutateStockDelta:(p,q)=>{p.stock+=q;return{ok:true,ledger:{ok:true,entry:{id:'ledger'}}};}},FinanceTxSOT:{create:tx=>D.transactions.push(tx)}},['BusinessFlowPresenterInventoryMixin']);
  const api=Object.assign({renderMovement(){},renderPurchaseOrderBox(){},renderPurchaseOrderHistory(){}},ctx.BusinessFlowPresenterInventoryMixin);
  const result=api.clickReceivePurchaseOrder('po1','p1');
  assert.equal(guarded,1); assert.equal(result.ok,true); assert.equal(D.products[0].stock,1); assert.equal(D.transactions[0].amount,100);
});

test('transaksi keuangan gagal pada penerimaan quote-PO -> stok, PO, harga master dan harga supplier di-rollback',()=>{
  const D={products:[{id:'p1',name:'Beras',stock:2,hargaBeli:700}],produsen:[{id:'s1',name:'Supplier'}],purchaseOrders:[{id:'po1',productId:'p1',qty:2,status:'ORDERED',receivedQty:0,orderedUnitCost:900,supplierId:'s1',quoteId:'q1',orderedTotalCost:1800}],transactions:[],accounts:[{id:'a1'}]};
  const ctx=loadSource(['modules/shop/business-flow-presenter-inventory.js'],{D,save:()=>{},toast:()=>{},todayStr:()=> '2026-11-30',ProductRepository:{validatePriceValue:v=>({ok:true,value:Number(v)}),validateTextValue:v=>({ok:true,value:String(v)}),mutateSetPrice:(p,f,v)=>{p[f]=v;return{ok:true};},mutateSetHargaProdusen:(p,id,v)=>{p.hargaByProdusen=p.hargaByProdusen||{};p.hargaByProdusen[id]=v;return{ok:true};},mutateDeleteHargaProdusen:(p,id)=>{if(p.hargaByProdusen)delete p.hargaByProdusen[id];return{ok:true};},mutateStockDelta:(p,q)=>{p.stock+=q;return{ok:true,ledger:{ok:true,entry:{id:'ledger'}}};}},FinanceTxSOT:{create:()=>({ok:false,reason:'simulasi finance gagal'})}},['BusinessFlowPresenterInventoryMixin']);
  const api=Object.assign({renderMovement(){}},ctx.BusinessFlowPresenterInventoryMixin);
  const r=api.receivePurchaseOrder('po1');
  assert.equal(r.ok,false); assert.match(r.reason,/di-rollback/); assert.equal(D.products[0].stock,2); assert.equal(D.products[0].hargaBeli,700);
  assert.deepEqual(D.products[0].hargaByProdusen||{},{}); assert.equal(D.purchaseOrders[0].receivedQty,0); assert.equal(D.purchaseOrders[0].status,'ORDERED'); assert.equal(D.purchaseOrders[0].receipts,undefined); assert.equal(D.transactions.length,0);
});

