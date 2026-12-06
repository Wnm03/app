'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {loadSource}=require('./helpers/loadSource');

test('Shop JSON lama tetap valid dan mode timpa tanpa field quote tidak menghapus riwayat baru',()=>{
  const D={products:[{id:'p1',name:'Beras'}],produsen:[],purchaseOrders:[{id:'po1'}],purchaseQuotes:[{id:'q1'}]};
  const c=loadSource(['modules/business/shop-data-io-api.js'],{D,SCHEMA_VERSION:1,save:()=>{},uid:()=>1},['ShopDataIO']);
  const legacy={products:[{id:'p1',name:'Beras'}],produsen:[]};
  assert.equal(c.ShopDataIO.validateShopJSON(legacy).ok,true);
  const r=c.ShopDataIO.importShopJSON(legacy,'timpa');
  assert.equal(r.ok,true); assert.equal(D.purchaseOrders[0].id,'po1'); assert.equal(D.purchaseQuotes[0].id,'q1');
});

test('Shop JSON gabung menambahkan PO dan quote tanpa duplikasi dan tidak menimpa quote lama',()=>{
  const D={products:[{id:'p1',name:'Beras'}],produsen:[{id:'s1',name:'Supplier'}],purchaseOrders:[{id:'po1',productId:'p1',supplierId:'s1',qty:1}],purchaseQuotes:[{id:'q1',productId:'p1',supplierId:'s1',unitPrice:10}]};
  const c=loadSource(['modules/business/shop-data-io-api.js'],{D,SCHEMA_VERSION:1,save:()=>{},uid:()=>1},['ShopDataIO']);
  const r=c.ShopDataIO.importShopJSON({products:[],produsen:[],purchaseOrders:[{id:'po1',productId:'p1',supplierId:'s1',qty:9},{id:'po2',productId:'p1',supplierId:'s1',qty:2}],purchaseQuotes:[{id:'q1',productId:'p1',supplierId:'s1',unitPrice:99},{id:'q2',productId:'p1',supplierId:'s1',unitPrice:20}]},'gabung');
  assert.equal(r.ok,true); assert.equal(r.purchaseOrdersAdded,1); assert.equal(r.purchaseQuotesAdded,1);
  assert.equal(D.purchaseOrders.find(x=>x.id==='po1').qty,1); assert.equal(D.purchaseQuotes.find(x=>x.id==='q1').unitPrice,10);
});

test('backup restore and default migration preserve new quote collection while accepting legacy backups',()=>{
  const backup=fs.readFileSync('modules/shared/backup-restore.js','utf8');
  const defaults=fs.readFileSync('modules/shared/features-helpers-global-security.js','utf8');
  assert.match(backup,/out\.purchaseQuotes=Array\.isArray\(D\.purchaseQuotes\)\?D\.purchaseQuotes:\[\]/);
  assert.match(backup,/if\(!Array\.isArray\(D\.purchaseQuotes\)\)D\.purchaseQuotes=\[\]/);
  assert.match(backup,/\'purchaseOrders\',\'purchaseQuotes\'/);
  assert.match(defaults,/purchaseQuotes:\[\]/);
  assert.match(defaults,/if\(!Array\.isArray\(D\.purchaseQuotes\)\)D\.purchaseQuotes=\[\]/);
});

test('Shop JSON gabung melewati PO/quote orphan tanpa membuat referensi yatim',()=>{
  const D={products:[{id:'p1',name:'Beras'}],produsen:[{id:'s1',name:'Supplier'}],purchaseOrders:[],purchaseQuotes:[]};
  const c=loadSource(['modules/business/shop-data-io-api.js'],{D,SCHEMA_VERSION:1,save:()=>{},uid:()=>1},['ShopDataIO']);
  const r=c.ShopDataIO.importShopJSON({products:[],produsen:[],purchaseOrders:[{id:'poX',productId:'missing'}],purchaseQuotes:[{id:'qX',productId:'p1',supplierId:'missing'}]},'gabung');
  assert.equal(r.ok,true); assert.equal(r.purchaseOrdersAdded,0); assert.equal(r.purchaseQuotesAdded,0); assert.equal(r.purchaseOrdersSkipped,1); assert.equal(r.purchaseQuotesSkipped,1);
  assert.equal(D.purchaseOrders.length,0); assert.equal(D.purchaseQuotes.length,0);
});

test('UI Pembanding Kulak terdaftar di kedua entry HTML dan semua aksi memakai data-action',()=>{
  const build=fs.readFileSync('scripts/build.js','utf8');
  { const lazy=fs.readFileSync('modules/shared/feature-lazy-loader.js','utf8'); /* S3197: Shop lazy -> terdaftar di SHOP_FEATURE_SCRIPTS */ assert.match(lazy,/modules\/shop\/purchase-compare-engine\.js/); assert.match(lazy,/modules\/shop\/purchase-compare-ui\.js/); }
  for(const file of ['index.html','app_production.html']){
    const html=fs.readFileSync(file,'utf8');
    assert.match(html,/id="shopTab-kulak"/); assert.match(html,/data-action="ShopPurchaseCompare\.compare"/);
    const section=html.split('id="shopTab-kulak"',2)[1].split('id="shopTab-produsen"',1)[0];
    assert.doesNotMatch(section,/\sonclick\s*=/i);
  }
});

test('Shop JSON export menyertakan PO dan quote tanpa mengubah D',()=>{
  const D={products:[{id:'p1'}],produsen:[{id:'s1'}],purchaseOrders:[{id:'po1',productId:'p1'}],purchaseQuotes:[{id:'q1',productId:'p1',supplierId:'s1'}]};
  const c=loadSource(['modules/business/shop-data-io-api.js'],{D,SCHEMA_VERSION:1,save:()=>{},todayStr:()=> '2026-11-30',document:{createElement:()=>({click(){},remove(){}})},URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}},Blob:class{constructor(parts){this.parts=parts;}}},['ShopDataIO']);
  const before=JSON.stringify(D),payload=c.ShopDataIO.exportShopJSON();
  assert.equal(payload.purchaseOrders[0].id,'po1');assert.equal(payload.purchaseQuotes[0].id,'q1');assert.equal(JSON.stringify(D),before);
});
