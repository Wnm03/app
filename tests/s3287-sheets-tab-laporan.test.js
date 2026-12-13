'use strict';
// S3287: tab "Laporan" bergrafik di Google Sheets.
const test=require('node:test');
const assert=require('node:assert');
const fs=require('node:fs');
const path=require('node:path');
const {loadSource}=require('./helpers/loadSource');
const baca=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const jj=x=>JSON.parse(JSON.stringify(x));
const DATA={profile:{nama:'W'},transactions:[{type:'income',amount:1000,category:'=1+1',date:'2026-12-01'},{type:'expense',amount:300,category:'Makan',date:'2026-12-02'}],accounts:[{id:'a',name:'Cash',balance:700}]};
function muat(extra){return loadSource(['laporan-lengkap.js','sheets-laporan.js'],Object.assign({D:DATA},extra),['kumpulkanLaporanLengkap','sheetsBuildLaporanRequests','sheetsWriteLaporan']);}
const bangun=(lama)=>{const a=muat();return jj(a.sheetsBuildLaporanRequests(a.kumpulkanLaporanLengkap('2026-12-13'),7,lama,'x'));};
const sel=r=>r.find(x=>x.updateCells&&x.updateCells.rows).updateCells.rows;
test('grafik menunjuk kolom angka yang benar, hanya untuk bagian berisi data',()=>{
  const r=bangun([]),rows=sel(r);
  const charts=r.filter(x=>x.addChart).map(x=>x.addChart.chart);
  assert.deepStrictEqual(charts.map(c=>c.spec.title),['Pemasukan vs pengeluaran','Surplus / defisit per bulan','Pengeluaran per kategori (12 bulan)','Saldo akun']);
  charts.forEach(c=>c.spec.basicChart.series.forEach(s=>{const g=s.series.sourceRange.sources[0];
    for(let i=g.startRowIndex+1;i<g.endRowIndex;i++)assert.ok('numberValue' in rows[i].values[g.startColumnIndex].userEnteredValue,c.spec.title);}));
});
test('teks tidak pernah jadi rumus; grafik lama dibuang sebelum isi ditulis ulang',()=>{
  const r=bangun([11,12]);
  assert.deepStrictEqual(r.slice(0,2),[{deleteEmbeddedObject:{objectId:11}},{deleteEmbeddedObject:{objectId:12}}]);
  assert.ok(!JSON.stringify(r).includes('formulaValue'));
  assert.ok(sel(r).some(x=>(x.values||[]).some(c=>c.userEnteredValue.stringValue==='=1+1')));
});
test('tab yang sudah ada dipakai ulang dalam satu batch; tab baru dibuat bila belum ada',async()=>{
  for(const [sheets,nPost] of [[[{properties:{sheetId:5,title:'Laporan'},charts:[{chartId:9}]}],1],[[],2]]){
    const posts=[];
    const a=muat({sheetsFetch:async(u,o)=>{if(!o)return{sheets};posts.push(JSON.parse(o.body).requests);return{replies:[{addSheet:{properties:{sheetId:8}}}]};}});
    await a.sheetsWriteLaporan('ss1');
    assert.strictEqual(posts.length,nPost);
  }
});
test('terpasang di sync, lazy loader, precache; bukan modul yang ditarik balik',()=>{
  assert.ok(baca('sheets-sync.js').includes('await sheetsWriteLaporan(ssId)'));
  assert.ok(baca('modules/shared/feature-lazy-loader.js').includes("'sheets-laporan.js'"));
  assert.ok(baca('sw.js').includes("'./sheets-laporan.js'"));
  assert.ok(!/SHEETS_MODULES=\[[^\]]*'Laporan'/.test(baca('sheets-schema.js')));
});
