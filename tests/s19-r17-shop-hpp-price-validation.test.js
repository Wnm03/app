'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadSource}=require('./helpers/loadSource');

test('R17 #100: openEditModal benar-benar memulihkan unitCost historis dari transaksi',()=>{
 const D={products:[{id:'p1',name:'Cobek',hargaBeli:8000,hargaJual:10000,stock:10}],accounts:[],piutang:[],
  cobek:[{id:'s1',date:'2026-01-01',items:[{productId:'p1',name:'Cobek',qty:2,harga:10000,unitCost:5000,cogs:10000}]}]};
 const elements=new Map();
 const document={getElementById:id=>{if(!elements.has(id))elements.set(id,{value:'',innerHTML:'',textContent:'',style:{},checked:false});return elements.get(id);}};
 const ctx=loadSource(['modules/shop/cobek-order.js'],{D,document,FinanceTxSOT:{},toast:()=>{},openModal:()=>{},escapeHtml:String,toggleOrderDeliveredField:()=>{}},['Order']);
 ctx.Order.populateProductSelect=()=>{};
 ctx.Order.renderItems=()=>{};
 ctx.Order.openEditModal('s1');
 assert.equal(ctx.Order.items[0].unitCost,5000);
 assert.equal(ctx.Order.items[0].productId,'p1');
});

test('R17 #100: menyimpan Order membawa modalUnit sebagai unitCost snapshot',()=>{
 const source=fs.readFileSync('modules/shop/cobek-order.js','utf8');
 assert.match(source,/const items=lines\.map\(l=>\(\{[^}]*unitCost:l\.modalUnit/);
});

test('R17 #100: HPP historis tetap dipakai saat harga beli katalog berubah',()=>{
 const D={products:[{id:'p1',name:'Cobek',hargaBeli:8000,hargaJual:10000,stock:10}]};
 const document={getElementById:id=>({value:id==='oPriceType'?'normal':id==='oDiskon'?'0':id==='oOngkir'?'0':''})};
 const ctx=loadSource(['modules/shop/cobek-order.js'],{D,document,calculateNetProfit:(subtotal,modal,diskon)=>subtotal-modal-diskon},['Order']);
 ctx.Order.items=[{productId:'p1',qty:2,unitCost:5000}];
 const result=ctx.Order.computeTotals();
 assert.equal(result.modal,10000);
 assert.equal(result.profit,10000);
});

test('R17 #102: diskon katalog >100 atau harga negatif tidak membuat total baris negatif',()=>{
 const D={products:[{id:'p1',name:'Produk rusak',hargaBeli:3000,hargaJual:-100,hargaReseller:-50,diskonPersen:150,stock:10}]};
 const document={getElementById:id=>({value:id==='oPriceType'?'normal':id==='oDiskon'?'0':id==='oOngkir'?'0':''})};
 const ctx=loadSource(['modules/shop/cobek-order.js'],{D,document,calculateNetProfit:(subtotal,modal,diskon)=>subtotal-modal-diskon},['Order']);
 ctx.Order.items=[{productId:'p1',qty:2}];
 const result=ctx.Order.computeTotals();
 assert.equal(result.lines[0].harga,0);
 assert.equal(result.lines[0].lineTotal,0);
 assert.equal(result.subtotal,0);
 assert.equal(result.total,0);
});

test('R17 #102: repository menolak nilai kosong, tipe non-numerik, harga negatif, dan diskon di luar rentang',()=>{
 const ctx=loadSource(['modules/shop/generic/product-repository.js'],{D:{products:[]}},['ProductRepository']);
 const repo=ctx.ProductRepository;
 for(const fields of [
  {hargaBeli:-5000},{hargaBeli:''},{hargaJual:true},{hargaReseller:-1},
  {diskonPersen:150},{diskonPersen:-1},{diskonPersen:' '}
 ]) assert.equal(repo.createProduct(fields).ok,false,JSON.stringify(fields));
 const product={id:'p1',name:'X',hargaBeli:1000,hargaJual:2000,diskonPersen:10};
 assert.equal(repo.updateProduct(product,{hargaBeli:-1}).ok,false);
 assert.equal(repo.updateProduct(product,{diskonPersen:101}).ok,false);
 assert.equal(repo.updateProduct(product,{diskonPersen:100,hargaBeli:0}).ok,true);
 assert.equal(product.hargaBeli,1000,'update tetap immutable');
});

test('R17 #102 [baca-sumber]: Etalase tidak boleh bypass repository ketika validasi gagal',()=>{
 const source=fs.readFileSync('modules/shop/cobek-etalase.js','utf8');
 assert.match(source,/if\(!hasil\.ok\)\{toast\([^;]*\);return;\}\s*Object\.assign\(product,hasil\.product\)/);
 assert.match(source,/if\(!hasil\.ok\)\{toast\([^;]*\);return;\}\s*produkBaru=hasil\.product/);
});
