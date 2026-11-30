'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {loadSource}=require('./helpers/loadSource');

const KI='modules/shared/kalkulator-input.js';
const WR='pajak-aset-ui-wrappers.js';
function parserContext(){
  return loadSource([KI,WR],{
    document:{getElementById:()=>null,querySelectorAll:()=>[],addEventListener(){}},
    D:{pajakZakat:{},transactions:[],accounts:[]},
    dismissAllToasts(){},scrollTabBarIntoView(){},save(){},
  },['parseIdNumber','parseQuantityID','parseAmtStrict','safeCalc','parsePzNum','parseMoneyID','parseDecimalID','parseDecStr','normalizeOcrNumber']);
}

test('S19-F #88: tabel nominal rupiah konsisten lintas parser uang',()=>{
  const c=parserContext();
  const cases=[
    ['1.500',1500],['1,500',1.5],['0.500',0.5],['12.5',12.5],
    ['1500,50',1500.5],['-25.000',-25000],['Rp 12.500',12500],
  ];
  for(const [raw,want] of cases){
    assert.equal(c.parseMoneyID(raw),want,`parseMoneyID ${raw}`);
    assert.equal(c.parseAmtStrict(raw),want,`parseAmtStrict ${raw}`);
    assert.equal(c.normalizeOcrNumber(raw),want,`normalizeOcrNumber ${raw}`);
    assert.equal(c.parsePzNum(raw),Math.round(want),`parsePzNum membulatkan rupiah ${raw}`);
  }
});

test('S19-F #88: parser menolak notasi ilmiah dan teks bebas tanpa mengarang nominal',()=>{
  const c=parserContext();
  for(const raw of ['1e3','12abc34','1.2.3','Rp abc','']){
    assert.ok(Number.isNaN(c.parseIdNumber(raw)),`parseIdNumber ${raw}`);
    assert.equal(c.parseMoneyID(raw),null,`parseMoneyID ${raw}`);
    assert.ok(Number.isNaN(c.parseAmtStrict(raw)),`parseAmtStrict ${raw}`);
    assert.ok(Number.isNaN(c.normalizeOcrNumber(raw)),`normalizeOcrNumber ${raw}`);
  }
});

test('S19-F #88: parser kuantitas memakai desimal tunggal dan menolak prefix uang',()=>{
  const c=parserContext();
  const cases=[['1.500',1.5],['1,500',1.5],['0.500',0.5],['12.5',12.5],['1500,50',1500.5],['-25.000',-25],['2.5 kg',2.5],['120 m2',120],['12,5%',12.5]];
  for(const [raw,want] of cases){
    assert.equal(c.parseDecStr(raw),want,`parseDecStr ${raw}`);
    assert.equal(c.parseDecimalID(raw),want,`parseDecimalID ${raw}`);
  }
  assert.equal(c.parseDecStr('Rp 12.500'),null);
  assert.ok(Number.isNaN(c.parseQuantityID('1e3')));
});

test('S19-F #88: kalkulator mempertahankan ekspresi dan menghitung 0.125 sebagai desimal',()=>{
  const c=parserContext();
  assert.equal(c.safeCalc('0.125*8'),1);
  assert.equal(c.safeCalc('1.500+500'),2000);
  assert.equal(c.parseAmtStrict('0.125*8'),1);
  assert.equal(c.parseAmtStrict('1.500+500'),2000);
  assert.ok(Number.isNaN(c.parseAmtStrict('1.5jt')));
  assert.equal(c.parseMoneyID('1.5jt'),1500000);
  assert.ok(Number.isNaN(c.safeCalc('1.2.3')));
});

test('S19-F #95: Renovasi memakai parser rupiah kanonis untuk CSV/Excel',()=>{
  const c=loadSource([KI,WR,'modules/home/renovasi.js'],{
    document:{getElementById:()=>null,addEventListener(){}},
    D:{renovProjects:[],transactions:[],accounts:[]},sameId:(a,b)=>String(a)===String(b),
    escapeHtml:s=>String(s),fmt:n=>String(n),fmtFull:n=>String(n),toast(){},save:()=>true,
  },['Renov']);
  const parse=c.Renov._renovParsePrice.bind(c.Renov);
  assert.equal(parse('0.125'),0.125);
  assert.equal(parse('1e3'),null);
  assert.equal(parse('1.5jt'),1500000);
  assert.equal(parse('1.500.000'),1500000);
  assert.equal(parse('1.500,50'),1500.5);
  assert.equal(parse('Rp 12.500'),12500);
});

test('S19-F #95: preview import CSV menampilkan input asli dan hasil rupiah yang dipakai',async()=>{
  const project={id:'p1',name:'Proyek Uji',items:[]};
  const D={renovProjects:[project],transactions:[],accounts:[]};let preview='';let input;
  const document={body:{appendChild(){}},createElement(){
    input={style:{},files:[{size:60,text:async()=> 'Item;Harga\nBesi;1,500\nCat;1.5jt\nSalah;1e3'}],
      addEventListener(name,fn){if(name==='change')this.change=fn;},click(){this.changePromise=this.change();},remove(){}};return input;
  }};
  const c=loadSource([KI,WR,'modules/home/renovasi.js'],{
    document,D,sameId:(a,b)=>String(a)===String(b),escapeHtml:s=>String(s),fmt:n=>String(n),fmtFull:n=>'Rp '+Math.round(n),
    toast(){},save:()=>true,uid:(()=>{let n=0;return()=>`new-${++n}`;})(),askConfirm:async text=>{preview=text;return true;},
  },['Renov']);
  c.Renov.render=()=>{};c.Renov.renderDetail=()=>{};
  await c.Renov.importCSV('p1');await input.changePromise;
  assert.match(preview,/Besi: "1,500" → Rp 2/);
  assert.match(preview,/Cat: "1\.5jt" → Rp 1500000/);
  assert.equal(D.renovProjects[0].items.length,2);
  assert.equal(D.renovProjects[0].items[0].harga,2);
  assert.equal(D.renovProjects[0].items[1].harga,1500000);
});

test('S19-F #95: parser Excel menyimpan contoh nilai mentah hanya untuk preview, bukan data proyek',()=>{
  const c=loadSource([KI,WR,'modules/home/renovasi.js'],{
    document:{getElementById:()=>null,addEventListener(){}},D:{renovProjects:[],transactions:[],accounts:[]},
    sameId:(a,b)=>String(a)===String(b),escapeHtml:s=>String(s),fmt:n=>String(n),fmtFull:n=>String(n),toast(){},save:()=>true,
  },['Renov']);
  const result=c.Renov._xlsxParse([['ITEM','JUMLAH HARGA'],['Pintu','1.5jt']],[]);
  assert.equal(result.valid[0].harga,1500000);
  assert.equal(result.previewValues.length,1);
  assert.equal(result.previewValues[0].name,'Pintu');
  assert.equal(result.previewValues[0].raw,'1.5jt');
  assert.equal(result.previewValues[0].parsed,1500000);
  assert.equal(Object.prototype.hasOwnProperty.call(result.valid[0],'previewValues'),false);
});
