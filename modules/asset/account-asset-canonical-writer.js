// Canonical mutation boundary for D.accounts and D.assets (SSOT).
// S3415: satu-satunya pintu tulis tingkat-koleksi untuk rekening & aset. Aturan domain
// (validasi, saldo, sinkron titipan) tetap di modul masing-masing; di sini hanya
// add / remove / replace (rollback) supaya tidak ada penulisan ganda ke koleksi.
var AccountAssetCanonicalWriter = (function(){
  'use strict';
  function arr(key){
    if(!Array.isArray(D[key])) D[key]=[];
    return D[key];
  }
  function same(a,b){
    if(typeof sameId==='function')return sameId(a,b);
    return String(a)===String(b);
  }
  function ensure(){
    arr('accounts');arr('assets');
    return true;
  }
  function add(key,row){
    if(!row||typeof row!=='object')throw new Error('canonical writer: '+key+' row must be an object');
    arr(key).push(row);
    return row;
  }
  function addAccount(row){return add('accounts',row);}
  function addAsset(row){return add('assets',row);}
  function removeAccountAt(index){
    const list=arr('accounts');
    if(!(index>=0&&index<list.length))return null;
    return list.splice(index,1)[0];
  }
  function removeAssetById(id){
    const list=arr('assets'), before=list.length;
    D.assets=list.filter(a=>!(a&&same(a.id,id)));
    return before-D.assets.length;
  }
  // replace* dipakai untuk rollback snapshot & seeding default; array asli dipulihkan persis.
  function replaceAccounts(next){
    D.accounts=Array.isArray(next)?next:[];
    return D.accounts;
  }
  function replaceAssets(next){
    D.assets=Array.isArray(next)?next:[];
    return D.assets;
  }
  return {ensure,addAccount,addAsset,removeAccountAt,removeAssetById,replaceAccounts,replaceAssets,same};
})();
if(typeof window!=='undefined')window.AccountAssetCanonicalWriter=AccountAssetCanonicalWriter;
if(typeof module!=='undefined'&&module.exports)module.exports=AccountAssetCanonicalWriter;
