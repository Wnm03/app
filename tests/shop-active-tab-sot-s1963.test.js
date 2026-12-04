'use strict';
// S1963 — Shop active-tab SOT / Kasir AI routing regression.
// Invariant: requested Shop tab, highlighted .cn-tab, visible pane, and
// render-owner state all refer to the same tab, regardless of a stale/wrong
// button element supplied by a legacy caller.
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const ROOT=path.join(__dirname,'..');

function extractFunction(file,fnName,extra={}){
  const src=fs.readFileSync(path.join(ROOT,file),'utf8');
  const marker=`function ${fnName}(`;
  const start=src.indexOf(marker); assert.notEqual(start,-1,`${fnName} tidak ditemukan`);
  const brace=src.indexOf('{',start); let depth=1,i=brace+1;
  while(i<src.length&&depth){if(src[i]==='{')depth++;else if(src[i]==='}')depth--;i++;}
  const sandbox={console,...extra};
  vm.createContext(sandbox);
  new vm.Script(`${src.slice(start,i)}\nthis.__fn=${fnName};`).runInContext(sandbox);
  return sandbox.__fn;
}

function makeEl(name){
  const e={name,style:{},dataset:{},_c:new Set(),_attrs:{}};
  e.classList={add:c=>e._c.add(c),remove:c=>e._c.delete(c),contains:c=>e._c.has(c),toggle:(c,on)=>on?e._c.add(c):e._c.delete(c)};
  e.getAttribute=k=>e._attrs[k]??null;
  e.setAttribute=(k,v)=>{e._attrs[k]=String(v);};
  e.removeAttribute=k=>{delete e._attrs[k];};
  return e;
}

// S3104 P1: bar Shop kini 5 tombol utama (data-prime). setShopTab + helper
// SHOP_PRIME_* (dari `const SHOP_PRIME_OF=` sampai akhir shopPrimaryTab) dimuat
// ke SATU sandbox vm supaya saling melihat. Yang disorot = tab utama INDUK dari t.
function extractShopNav(extra={}){
  const src=fs.readFileSync(path.join(ROOT,'modules/shop/cobek-io.js'),'utf8');
  const a=src.indexOf('function setShopTab('); assert.notEqual(a,-1,'setShopTab tidak ditemukan');
  const cut=(from)=>{const b=src.indexOf('{',from);let d=1,k=b+1;while(k<src.length&&d){if(src[k]==='{')d++;else if(src[k]==='}')d--;k++;}return k;};
  const setEnd=cut(a);
  const p=src.indexOf('const SHOP_PRIME_OF='); assert.notEqual(p,-1,'SHOP_PRIME_OF tidak ditemukan');
  const q=src.indexOf('function shopPrimaryTab('); assert.notEqual(q,-1,'shopPrimaryTab tidak ditemukan');
  const primEnd=cut(q);
  const sandbox={console,...extra};
  vm.createContext(sandbox);
  new vm.Script(`${src.slice(a,setEnd)}\n${src.slice(p,primEnd)}\nthis.__set=setShopTab;this.__prim=shopPrimaryTab;this.__of=SHOP_PRIME_OF;`).runInContext(sandbox);
  return {setShopTab:sandbox.__set,shopPrimaryTab:sandbox.__prim,PRIME_OF:sandbox.__of};
}

function makeDom(){
  const names=['kasir','jual','etalase','kulak','produsen','riwayat','pelanggan','laporan','bi'];
  const primes=['kasir','produk','kulak','riwayat','laporan'];
  const buttons=primes.map(pr=>{const b=makeEl(pr);b._attrs['data-prime']=pr;return b;});
  const panes=Object.fromEntries(names.map(n=>['shopTab-'+n,makeEl('shopTab-'+n)]));
  const page=makeEl('page-shop'); page.dataset={};
  const byId={'page-shop':page,'shopBreadcrumbSub':makeEl('shopBreadcrumbSub'),...panes};
  const document={
    getElementById:id=>byId[id]||null,
    querySelectorAll:sel=>sel==='#page-shop .cn-tab'?buttons:[],
    querySelector:sel=>{const m=/#page-shop \.cn-tab\[data-prime="([a-z]+)"\]/.exec(sel);return m?(buttons.find(b=>b.getAttribute('data-prime')===m[1])||null):null;},
  };
  return {document,names,primes,buttons,panes,page,byId};
}

function shopExtras(d){
  const noop=()=>{};
  return {
    document:d.document,SHOP_TAB_LABEL:{kasir:'Kasir AI',jual:'Manual',etalase:'Etalase',kulak:'Pembanding Harga Kulak',produsen:'Produsen',riwayat:'Riwayat',pelanggan:'Pelanggan',laporan:'Laporan',bi:'Business Intelligence'},
    Kasir:{render:noop},renderProductList:noop,renderProdusenList:noop,
    renderShop:noop,renderShopGrafik:noop,renderShopRecent:noop,
    renderCustomerList:noop,Laporan:{renderTab:noop},PWAUX:{markRendered:noop}
  };
}

test('S1963: setShopTab menjadikan t sebagai SOT dan mengabaikan tombol legacy yang salah index',()=>{
  const d=makeDom();
  const {setShopTab:fn,PRIME_OF}=extractShopNav(shopExtras(d));
  for(let i=0;i<d.names.length;i++){
    d.buttons.forEach(b=>b.classList.remove('active'));
    const wrong=d.buttons[(i+1)%d.buttons.length];
    fn(d.names[i],wrong);
    const prime=PRIME_OF[d.names[i]];
    assert.equal(d.page.dataset.activeShopTab,d.names[i]);
    d.buttons.forEach(b=>{
      const on=b.getAttribute('data-prime')===prime;
      assert.equal(b.classList.contains('active'),on,d.names[i]+': tombol utama induk ('+prime+') saja yang aktif, bukan '+b.name);
      assert.equal(b.getAttribute('aria-current')===(on?'page':null),true,d.names[i]+' aria-current mengikuti tombol aktif');
    });
    d.names.forEach((n,j)=>assert.equal(d.panes['shopTab-'+n].classList.contains('u-dnone'),j!==i));
  }
});

test('S3104: shopPrimaryTab membuka sub-tab terakhir per grup (chip pasangan diingat)',()=>{
  const d=makeDom();
  const {setShopTab,shopPrimaryTab}=extractShopNav(shopExtras(d));
  shopPrimaryTab('produk');
  assert.equal(d.page.dataset.activeShopTab,'etalase','default grup Produk = etalase');
  setShopTab('produsen');
  shopPrimaryTab('kasir');
  assert.equal(d.page.dataset.activeShopTab,'kasir');
  shopPrimaryTab('produk');
  assert.equal(d.page.dataset.activeShopTab,'produsen','kembali ke grup Produk -> sub-tab terakhir (produsen)');
  setShopTab('bi');
  shopPrimaryTab('riwayat');
  shopPrimaryTab('laporan');
  assert.equal(d.page.dataset.activeShopTab,'bi','grup Laporan mengingat Intelijen Bisnis');
});

test('S1963: getActivePageTab membaca state Shop canonical sebelum class active',()=>{
  const d=makeDom();
  d.page.dataset.activeShopTab='bi';
  d.buttons[0].classList.add('active');
  const fn=extractFunction('modules/shared/modules-render-b.js','getActivePageTab',{document:d.document});
  assert.equal(fn('page-shop','kasir'),'bi');
});

test('S1963: quick actions tidak lagi membawa index tombol stale',()=>{
  const src=fs.readFileSync(path.join(ROOT,'modules/shared/action-wrappers.js'),'utf8');
  assert.match(src,/function qsShopLihatEtalase\(\)\{ closeQS\('qsShop'\); setShopTab\('etalase'\); \}/);
  assert.match(src,/function qsShopRiwayat\(\)\{ closeQS\('qsShop'\); setShopTab\('riwayat'\); \}/);
  assert.doesNotMatch(src,/qsShopLihatEtalase\(\).*querySelectorAll\('#page-shop \.cn-tab'\)\[1\]/s);
  assert.doesNotMatch(src,/qsShopRiwayat\(\).*querySelectorAll\('#page-shop \.cn-tab'\)\[3\]/s);
});

test('S1963: seluruh Shop entry point yang memanggil setShopTab menggunakan canonical tab name',()=>{
  const files=['modules/finance/filter-laporan.js','modules/shared/modules-calc.js','modules/shared/action-wrappers.js','modules/shared/modal-navigasi.js','modules/dashboard-hub/dashboard-hub.js'];
  const all=files.map(f=>fs.readFileSync(path.join(ROOT,f),'utf8')).join('\n');
  const bad=/setShopTab\((['"])(kasir|jual|etalase|produsen|riwayat|pelanggan|laporan|bi)\1\s*,\s*document\.querySelectorAll\('#page-shop \.cn-tab'\)\[(\d+)\]/g;
  let m; while((m=bad.exec(all))) assert.fail(`caller masih mengirim index DOM raw: ${m[0]}`);
  assert.match(all,/setShopTab\(tab,null\)/); // modal routing tetap memakai nama tab
  assert.match(all,/setShopTab\('etalase'\);/);
  assert.match(all,/setShopTab\('riwayat'\);/);
});
