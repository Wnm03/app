'use strict';
// R7 #100, #102, #106, #107: jaga snapshot HPP, validasi produk, stok bundel, dan rekomendasi harga.
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('./helpers/loadSource');

test('R7 #100: edit order menghitung laba memakai unitCost historis, bukan harga beli katalog terbaru',()=>{
 const D={products:[{id:'p1',name:'Cobek',hargaBeli:8000,hargaJual:10000,stock:10}]};
 const document={getElementById:id=>({value:id==='oPriceType'?'normal':id==='oDiskon'?'0':id==='oOngkir'?'0':''})};
 const ctx=loadSource(['modules/shop/cobek-order.js'],{D,document,calculateNetProfit:(subtotal,modal,diskon)=>subtotal-modal-diskon},['Order']);
 ctx.Order.items=[{productId:'p1',qty:2,unitCost:5000}];
 const r=ctx.Order.computeTotals();
 assert.equal(r.modal,10000);assert.equal(r.profit,10000);
});

test('R7 #102: repository menolak harga negatif dan diskon di luar 0–100 pada create maupun update',()=>{
 const ctx=loadSource(['modules/shop/generic/product-repository.js'],{D:{products:[]}},['ProductRepository']);
 const repo=ctx.ProductRepository;
 assert.equal(repo.createProduct({name:'X',hargaBeli:-5000}).ok,false);
 assert.equal(repo.createProduct({name:'X',diskonPersen:150}).ok,false);
 const p={id:'p1',name:'X',hargaBeli:1000,hargaJual:2000,diskonPersen:10};
 assert.equal(repo.updateProduct(p,{diskonPersen:-1}).ok,false);
 assert.equal(repo.updateProduct(p,{hargaReseller:-1}).ok,false);
 assert.equal(repo.updateProduct(p,{hargaBeli:0,diskonPersen:100}).ok,true);
 assert.equal(p.hargaBeli,1000,'update tetap immutable');
});

test('R7 #106: penjualan bundel ditolak bila stok komponen dasar atau alu/muntu tidak cukup',()=>{
 const D={products:[
  {id:'bundle',name:'Cobek 20 cm + alu',stock:5,bundle:true,bracket:'20'},
  {id:'base',name:'Cobek 20 cm',stock:0,bracket:'20'},
  {id:'alu',name:'Alu 20 cm',stock:0}
 ],cobek:[]};
 const Etalase={bundleAddonShape:p=>p&&p.bundle?'alu':null,bracketRange:p=>p&&p.bracket||'',parseSizeName:n=>/alu/i.test(n)?{shape:'alu'}:null};
 const ctx=loadSource(['modules/shop/cobek-tx-cart.js'],{D,Etalase,uid:()=> 'sale1'},[]);
 const r=ctx.recordShopSale({items:[{productId:'bundle',qty:3}],date:'2026-11-29',total:30000,subtotal:30000,profit:10000});
 assert.equal(r.ok,false);assert.match(r.message,/komponen dasar/);
 assert.equal(D.products[0].stock,5);assert.equal(D.cobek.length,0);
});

test('R7 #107: harga BBM per liter tidak lagi dijadikan biaya angkut otomatis per produk',()=>{
 const D={bbmLogs:[{liter:10,harga:12000},{liter:20,harga:15000}]};
 const ctx=loadSource(['modules/shop/cobek-pricing.js'],{D},['PriceRekoWidget']);
 assert.equal(ctx.PriceRekoWidget.avgTransport(),0);
});
