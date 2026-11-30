'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function engine() { return loadSource(['modules/shop/purchase-compare-engine.js'], {}, ['PurchaseCompareEngine']).PurchaseCompareEngine; }
function q(overrides = {}) { return { id:'q1', productId:'p1', supplierId:'s1', baseUnit:'kg', purchaseUnit:'karung', conversionFactor:10, unitPrice:100000, shippingCost:5000, feeType:'PER_ORDER', feeAmount:2000, feePercent:0, discountAmount:1000, moq:1, multiple:1, bonusBaseQtyPerPackage:0, validUntil:'2027-01-01', tiers:[], ...overrides }; }
const product = { id:'p1', name:'Beras', satuan:'kg', ownership:'SELF' };

test('normalisasi dan simulasi: biaya per pesanan dialokasikan, hasil dibulatkan Rupiah bulat', () => {
  const e=engine(); const r=e.simulateQuote(q(),product,15,{today:'2026-11-30'});
  assert.equal(r.eligible,true); assert.equal(r.packageCount,2); assert.equal(r.totalBaseUnits,20);
  assert.equal(r.totalCost,206000); assert.equal(r.effectiveUnitCost,10300); assert.equal(r.leftoverBaseUnits,5);
});

test('MOQ dan kelipatan dibulatkan ke atas; bonus ikut satuan dasar yang diterima', () => {
  const e=engine(); const r=e.simulateQuote(q({moq:3,multiple:2,bonusBaseQtyPerPackage:2}),product,25,{today:'2026-11-30'});
  assert.equal(r.packageCount,4); assert.equal(r.totalBaseUnits,48); assert.equal(r.leftoverBaseUnits,23);
});

test('harga bertingkat diterapkan hanya jika jumlah paket mencapai ambang', () => {
  const e=engine();
  const low=e.simulateQuote(q({tiers:[{minPackages:3,unitPrice:85000}]}),product,20,{today:'2026-11-30'});
  const high=e.simulateQuote(q({tiers:[{minPackages:3,unitPrice:85000}]}),product,30,{today:'2026-11-30'});
  assert.equal(low.unitPrice,100000); assert.equal(high.unitPrice,85000);
});

test('biaya tambahan per satuan, per pesanan, dan persentase dihitung dengan basis eksplisit', () => {
  const e=engine();
  const perUnit=e.simulateQuote(q({feeType:'PER_UNIT',feeAmount:1000,shippingCost:0,discountAmount:0}),product,10,{today:'2026-11-30'});
  const perOrder=e.simulateQuote(q({feeType:'PER_ORDER',feeAmount:3000,shippingCost:0,discountAmount:0}),product,10,{today:'2026-11-30'});
  const percent=e.simulateQuote(q({feeType:'PERCENT',feeAmount:0,feePercent:10,shippingCost:0,discountAmount:0}),product,10,{today:'2026-11-30'});
  assert.equal(perUnit.extraCost,10000); assert.equal(perOrder.extraCost,3000); assert.equal(percent.extraCost,10000);
});

test('satuan berbeda, faktor invalid, dan penawaran kedaluwarsa dikeluarkan dengan alasan', () => {
  const e=engine();
  assert.match(e.simulateQuote(q({baseUnit:'pcs'}),product,1,{today:'2026-11-30'}).reason,/Satuan dasar harus sama/);
  assert.match(e.simulateQuote(q({conversionFactor:0}),product,1).reason,/Faktor konversi/);
  assert.match(e.simulateQuote(q({validUntil:'2026-01-01'}),product,1,{today:'2026-11-30'}).reason,/kedaluwarsa/);
});

test('peringkat berdasarkan total biaya kebutuhan, penawaran terkoreksi dan kedaluwarsa tidak menang', () => {
  const e=engine();
  const rows=[q({id:'old',unitPrice:50000}),q({id:'correction',unitPrice:110000,supersedesQuoteId:'old'}),q({id:'expired',supplierId:'s2',unitPrice:1000,validUntil:'2026-01-01'})];
  const result=e.compare(rows,product,10,{today:'2026-11-30'});
  assert.equal(result.winner.quoteId,'correction');
  assert.equal(result.excluded.length,2);
  assert.match(result.excluded.map(x=>x.reason).join(' '),/koreksi|kedaluwarsa/i);
});

test('skor supplier hanya tersedia setelah lima evaluasi lengkap', () => {
  const e=engine();
  const orders=Array.from({length:5},(_,i)=>({id:'po'+i,supplierId:'s1',status:'RECEIVED',qty:1,receivedQty:1,supplierReview:{qualityRating:4,deliveryRating:5,returnRatePct:0}}));
  assert.equal(e.supplierMetrics('s1',orders.slice(0,4)).score,null);
  const m=e.supplierMetrics('s1',orders); assert.equal(m.sufficient,true); assert.equal(m.score,4.67);
});

test('tren harga mengembalikan minimum, rata-rata, harga terakhir, dan perubahan', () => {
  const e=engine(); const t=e.trend([{unitPrice:1000,conversionFactor:10,baseUnit:'kg',createdAt:'2026-01-01'},{unitPrice:1200,conversionFactor:10,baseUnit:'kg',createdAt:'2026-02-01'}],'kg');
  assert.equal(JSON.stringify(t),JSON.stringify({count:2,min:100,average:110,latest:120,changePct:20}));
});

test('anomali harga hanya ditandai setelah tiga pembanding setara dan deviasi minimal 30%', () => {
  const e=engine();
  const rows=[100,102,98,150].map((v,i)=>q({id:'a'+i,unitPrice:v*10,conversionFactor:10,createdAt:`2026-0${i+1}-01`}));
  const out=e.priceAnomalies(rows);
  assert.equal(out.length,1); assert.equal(out[0].quoteId,'a3'); assert.equal(out[0].deviationPct,50);
  assert.equal(e.priceAnomalies(rows.slice(0,3)).length,0);
});

test('peringatan kenaikan harga minimal 10% hanya membandingkan paket/satuan yang setara', () => {
  const e=engine();
  const rows=[q({id:'r1',unitPrice:100000,createdAt:'2026-01-01'}),q({id:'r2',unitPrice:111000,createdAt:'2026-02-01'}),q({id:'r3',purchaseUnit:'dus',unitPrice:200000,createdAt:'2026-03-01'})];
  const out=e.priceIncreases(rows); assert.equal(out.length,1); assert.equal(out[0].increasePct,11);
});

test('penawaran dari supplier yang sudah dihapus tidak ikut peringkat dan diberi alasan',()=>{
  const e=engine(); const r=e.compare([q({id:'gone',supplierId:'deleted'})],product,1,{today:'2026-11-30',supplierIds:['s1']});
  assert.equal(r.ranked.length,0); assert.equal(r.excluded[0].reason,'Supplier tidak ditemukan di master');
});

test('produk tanpa satuan dasar tidak boleh membandingkan lintas satuan berdasarkan tebakan',()=>{
  const e=engine(), p={id:'p1',name:'Produk legacy'};
  const r=e.compare([q({baseUnit:'kg'}),q({id:'q2',supplierId:'s2',baseUnit:'pcs'})],p,1,{today:'2026-11-30'});
  assert.equal(r.ranked.length,0); assert.equal(r.excluded.length,2); assert.match(r.excluded[0].reason,/belum ditetapkan/);
});

test('simulasi dapat membeli paket ekstra bila harga bertingkat membuat total pesanan lebih murah',()=>{
  const e=engine();
  const r=e.simulateQuote(q({unitPrice:100000,tiers:[{minPackages:3,unitPrice:60000}]}),product,20,{today:'2026-11-30'});
  assert.equal(r.packageCount,3); assert.equal(r.totalCost,186000); assert.equal(r.tierApplied,true); assert.equal(r.tierMinPackages,3);
});
