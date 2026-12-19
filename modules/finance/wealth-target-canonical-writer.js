// Canonical mutation boundary for D.wealthSnapshots and D.targets (SSOT).
// S3416: pintu tulis tingkat-koleksi tunggal. Aturan domain (hitung net worth,
// validasi target, save/render) tetap di modul pemakai.
var WealthTargetCanonicalWriter = (function(){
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
    arr('wealthSnapshots');arr('targets');
    return true;
  }
  function add(key,row){
    if(!row||typeof row!=='object')throw new Error('canonical writer: '+key+' row must be an object');
    arr(key).push(row);
    return row;
  }
  function addSnapshot(row){return add('wealthSnapshots',row);}
  function addTarget(row){return add('targets',row);}
  function sortSnapshots(){
    arr('wealthSnapshots').sort((a,b)=>String(a.date).localeCompare(String(b.date)));
    return D.wealthSnapshots;
  }
  function removeSnapshotById(id){
    const list=arr('wealthSnapshots'), before=list.length;
    D.wealthSnapshots=list.filter(s=>!(s&&same(s.id,id)));
    return before-D.wealthSnapshots.length;
  }
  function removeTargetAt(index){
    const list=arr('targets');
    if(!(index>=0&&index<list.length))return null;
    return list.splice(index,1)[0];
  }
  // replace* untuk rollback snapshot & seeding: array asli dipulihkan persis.
  function replaceSnapshots(next){
    D.wealthSnapshots=Array.isArray(next)?next:[];
    return D.wealthSnapshots;
  }
  function replaceTargets(next){
    D.targets=Array.isArray(next)?next:[];
    return D.targets;
  }
  return {ensure,addSnapshot,addTarget,sortSnapshots,removeSnapshotById,removeTargetAt,replaceSnapshots,replaceTargets,same};
})();
if(typeof window!=='undefined')window.WealthTargetCanonicalWriter=WealthTargetCanonicalWriter;
if(typeof module!=='undefined'&&module.exports)module.exports=WealthTargetCanonicalWriter;
