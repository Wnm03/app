'use strict';
// S3208 (B2): filter Pelanggan/Produk/Kategori produk di tab Laporan Shop.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const { loadSource } = require('./helpers/loadSource');

function makeD(){
  return {
    cobek:[
      {id:1,date:'2026-07-01',total:100000,subtotal:100000,ongkir:0,profit:60000,customer:{name:'Budi',phone:'081111111111'},
        items:[{productId:'p1',name:'Cobek',qty:1,harga:80000,lineTotal:80000,cogs:20000},{productId:'p2',name:'Alu',qty:1,harga:20000,lineTotal:20000,cogs:5000}]},
      {id:2,date:'2026-07-02',total:50000,subtotal:50000,ongkir:0,profit:10000,customer:{name:'Sari',phone:''},
        items:[{productId:'p2',name:'Alu',qty:2,harga:25000,lineTotal:50000}]},
      {id:3,date:'2026-07-03',total:300000,subtotal:300000,ongkir:0,profit:99,ownership:'INVESTOR',customer:{name:'Budi',phone:'081111111111'},
        items:[{productId:'p1',name:'Cobek',qty:3,harga:100000,lineTotal:300000}]},
    ],
    products:[{id:'p1',name:'Cobek',kategoriId:'k1'},{id:'p2',name:'Alu',kategoriId:'k2'}],
    cobekKategori:[{id:'k1',name:'Cobek'},{id:'k2',name:'Alu'}],
    accounts:[],transactions:[],produsen:[],
  };
}
function ctx(D){
  return loadSource(['modules/shared/ownership-engine.js','modules/shop/cobek-order.js'],
    {D,escapeHtml:s=>String(s),fmt:n=>String(n),fmtFull:n=>String(n),MONTHS:['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des']},
    ['Laporan','Pelanggan','isCobekOwnershipSelf']);
}
const selfList=(D,c)=>D.cobek.filter(c.isCobekOwnershipSelf);

test('B2: tanpa filter -> list apa adanya',()=>{
  const D=makeD(),c=ctx(D);const l=selfList(D,c);
  const v=c.Laporan.lapView(l);
  assert.equal(v.txs,l);assert.equal(v.estimated,0);assert.equal(c.Laporan.lapFilterActive(),false);
});
test('B2: filter pelanggan -> transaksi utuh, angka persis (investor tetap dikecualikan)',()=>{
  const D=makeD(),c=ctx(D);
  c.Laporan.lapFilter={customer:c.Pelanggan.key({name:'Budi',phone:'081111111111'}),produk:'',kategori:''};
  const v=c.Laporan.lapView(selfList(D,c));
  assert.equal(v.txs.length,1);assert.equal(v.txs[0].total,100000);assert.equal(v.txs[0].profit,60000);
});
test('B2: filter produk -> per item; profit pakai cogs bila ada',()=>{
  const D=makeD(),c=ctx(D);
  c.Laporan.lapFilter={customer:'',produk:'p1',kategori:''};
  const v=c.Laporan.lapView(selfList(D,c));
  assert.equal(v.txs.length,1);
  assert.equal(v.txs[0].total,80000);assert.equal(v.txs[0].profit,60000);assert.equal(v.txs[0].ongkir,0);
  assert.equal(v.txs[0].items.length,1);assert.equal(v.estimated,0);
});
test('B2: item lama tanpa cogs -> alokasi proporsional & dihitung sbg estimasi',()=>{
  const D=makeD(),c=ctx(D);
  c.Laporan.lapFilter={customer:'',produk:'p2',kategori:''};
  const v=c.Laporan.lapView(selfList(D,c));
  assert.equal(v.txs.length,2);
  const t2=v.txs.find(t=>t.id===2);
  assert.equal(t2.total,50000);assert.equal(t2.profit,10000);
  const t1=v.txs.find(t=>t.id===1);
  assert.equal(t1.total,20000);assert.equal(t1.profit,15000);
  assert.equal(v.estimated,1);
});
test('B2: filter kategori + pelanggan digabung (AND)',()=>{
  const D=makeD(),c=ctx(D);
  c.Laporan.lapFilter={customer:c.Pelanggan.key({name:'Sari'}),produk:'',kategori:'k2'};
  const v=c.Laporan.lapView(selfList(D,c));
  assert.equal(v.txs.length,1);assert.equal(v.txs[0].id,2);
  c.Laporan.lapFilter={customer:c.Pelanggan.key({name:'Sari'}),produk:'',kategori:'k1'};
  assert.equal(c.Laporan.lapView(selfList(D,c)).txs.length,0);
});
test('B2: view tidak memutasi data sumber; Top Produk memakai item cocok saja',()=>{
  const D=makeD(),c=ctx(D);
  const before=JSON.stringify(D.cobek);
  c.Laporan.lapFilter={customer:'',produk:'p1',kategori:''};
  const v=c.Laporan.lapView(selfList(D,c));
  assert.equal(JSON.stringify(D.cobek),before);
  const agg=c.Laporan.topProdukAgg(v.txs);
  assert.deepEqual(Array.from(agg.map(a=>a.name)),['Cobek']);
  assert.equal(agg[0].omzet,80000);
});
test('B2: produk yatim (tanpa productId) difilter lewat nama',()=>{
  const D=makeD();D.cobek[1].items[0].productId='';D.cobek[1].items[0].name='Alu';
  const c=ctx(D);
  assert.equal(c.Laporan._lapProdKey({name:' Alu '}),'n:alu');
  c.Laporan.lapFilter={customer:'',produk:'n:alu',kategori:''};
  assert.equal(c.Laporan.lapView(selfList(D,c)).txs.length,1);
});
test('B2: reset mengosongkan nilai select (renderTab membaca ulang dari DOM)',()=>{
  const o=fs.readFileSync(path.join(__dirname,'..','modules/shop/cobek-order.js'),'utf8');
  assert.ok(o.includes("forEach(id=>{const e=document.getElementById(id);if(e)e.value='';});this.renderTab();},"));
});
test('B2: markup + wiring (index.html, cobek-io.js, renderTab, grafik)',()=>{
  const r=p=>fs.readFileSync(path.join(__dirname,'..',p),'utf8');
  const html=r('index.html');
  for(const id of ['lapFilterCustomer','lapFilterProduk','lapFilterKategori','lapFilterNote'])assert.ok(html.includes('id="'+id+'"'),id);
  assert.ok(html.includes('data-action="resetLaporanShopFilter"'));
  assert.ok(r('modules/shop/cobek-io.js').includes('function resetLaporanShopFilter(){return Laporan.resetLapFilters();}'));
  const o=r('modules/shop/cobek-order.js');
  assert.ok(o.includes('const _lapV=this.lapView(inRange.filter(isCobekOwnershipSelf));'));
  assert.ok(o.includes("if(elId==='lapGrafikBars')cobM=this.lapView(cobM).txs;"));
});
