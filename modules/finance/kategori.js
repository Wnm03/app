// kategori.js — Modal Kategori & Subkategori (tambah/edit/hapus, filter tampilan)
// Dipindah ke modules/finance/kategori.js (Sesi 16 restrukturisasi folder — lihat docs/FILE-MAP.md & RENCANA-SESI.md; isi & nama file TIDAK berubah, cuma lokasi folder).
// PENTING: file ini HARUS dimuat sesuai urutan build.js (GROUP_A/GROUP_B) karena beberapa modul saling referensi. Urutan grup ini: data-default.js, features-helpers-global-security.js, diagnostik-versi.js, format-tema.js, error-handler.js, helper-teks.js, keamanan-pin.js, modal-navigasi.js, reset-gaji-mingguan.js, debug-console.js, pengaturan-search.js, onboarding.js, kalkulator-input.js, scan-ocr.js, filter-laporan.js, akun.js, gaji-calc.js, transaksi.js, profil-pengaturan.js, kategori.js, tagihan-kalender.js, backup-restore.js, payroll-absensi.js, tukang-absensi.js

function getAllCats(){if(typeof FinanceCategorySOT!=='undefined')FinanceCategorySOT.normalizeMetadata();return[...D.categories.income,...D.categories.expense];}
function getCatsByType(type){return D.categories[type]||[];}
function getCat(name){
const all=getAllCats().filter(c=>c.name===name);
if(!all.length) return {name:'Lainnya',emoji:'📦',subs:[]};
return all.reduce((best,c)=>((c.subs&&c.subs.length||0)>(best.subs&&best.subs.length||0)?c:best),all[0]);
}
function getCatByType(name,type){
if(typeof FinanceCategorySOT!=='undefined'){const c=FinanceCategorySOT.findByName(type,name);if(c)return c;return null;}
const cats=(D.categories[type]||[]).filter(c=>c.name===name);
if(!cats.length) return null;
return cats.reduce((best,c)=>((c.subs&&c.subs.length||0)>(best.subs&&best.subs.length||0)?c:best),cats[0]);
}
function uniqueCatList(){
const seen=new Map();
getAllCats().forEach(c=>{ if(!seen.has(c.name)) seen.set(c.name,c.emoji||'📦'); });
return[...seen.entries()];
}
function subNamesForCat(katName){
const seen=new Set();
getAllCats().forEach(c=>{
if(katName==='semua'||c.name===katName){(c.subs||[]).forEach(s=>{if(s.name)seen.add(s.name);});}
});
return[...seen].sort((a,b)=>a.localeCompare(b,'id'));
}
// S3203 (R7): kategori yang dipakai transaksi tetapi TIDAK ada di D.categories (mis. 'Transfer' dari
// transfer antar-akun, atau kategori yang sudah dihapus) tetap harus bisa difilter. Hanya dipakai
// dropdown FILTER (populateCatSelect); form input kategori tidak berubah.
const _CAT_EXTRA_EMOJI={'Transfer':'🔁'};
function extraTxCategoriesForFilter(known){
const out=[];const seen=new Set(known);
const txs=(typeof D!=='undefined'&&Array.isArray(D.transactions))?D.transactions:[];
for(let i=0;i<txs.length;i++){const c=txs[i]&&txs[i].category;if(c&&typeof c==='string'&&!seen.has(c)){seen.add(c);out.push([c,_CAT_EXTRA_EMOJI[c]||'📦']);}}
return out.sort((a,b)=>a[0].localeCompare(b[0],'id'));
}
function populateCatSelect(id){
const sel=document.getElementById(id);
if(!sel)return;
const cur=sel.value;
const _catList=uniqueCatList();
const _catAll=_catList.concat(extraTxCategoriesForFilter(_catList.map(c=>c[0])));
const _optHtml='<option value="semua">Semua</option>'+_catAll.map(([name,emoji])=>`<option value="${escapeHtml(name)}">${escapeHtml(emoji)} ${escapeHtml(name)}</option>`).join('');
// S2741: lewati pengisian ulang bila daftar opsi identik (nilai terpilih tetap dijaga di bawah).
if(sel.__optHtml!==_optHtml||!sel.options.length){sel.__optHtml=_optHtml;sel.innerHTML=_optHtml;}
sel.value=[...sel.options].some(o=>o.value===cur)?cur:'semua';
}
function populateSubSelect(subId,katId){
const sel=document.getElementById(subId);
if(!sel)return;
const katVal=document.getElementById(katId)?.value||'semua';
const cur=sel.value;
const subs=subNamesForCat(katVal);
// S3413: teks opsi memakai label tampilan ('Cobek' -> 'Shop'); value TETAP nama asli karena dicocokkan ke transaction.subcategory.
const _optHtml='<option value="semua">Semua</option>'+subs.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml((typeof ShopUI!=='undefined'?ShopUI.subLabel(s):s))}</option>`).join('');
// S2741: lewati pengisian ulang bila daftar opsi identik (nilai terpilih tetap dijaga di bawah).
if(sel.__optHtml!==_optHtml||!sel.options.length){sel.__optHtml=_optHtml;sel.innerHTML=_optHtml;}
sel.value=subs.includes(cur)?cur:'semua';
}
function openCatModal(idx,type,callback){
catEditIdx=idx!==undefined?idx:null;
curCatModalType=type||'income';
catModalCallback=typeof callback==='function'?callback:null;
const isEdit=catEditIdx!==null&&catEditIdx!==undefined;
document.getElementById('catModalTitle').textContent=isEdit?'Edit Kategori':'Tambah Kategori';
setCatModalType(curCatModalType);
if(isEdit){
const cat=D.categories[curCatModalType][catEditIdx];
document.getElementById('catName').value=cat.name;
document.getElementById('catEmoji').value=cat.emoji;
} else {
document.getElementById('catName').value='';
document.getElementById('catEmoji').value='💰';
}
const catDelBtnEl=document.getElementById('catDelBtn'); if(catDelBtnEl) catDelBtnEl.style.display=isEdit?'':'none';
openModal('catModal');
}
async function delCatFromModal(){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
if(catEditIdx===null||catEditIdx===undefined)return;
const cat=D.categories[curCatModalType][catEditIdx];
if(!cat)return;
const before=D.categories[curCatModalType].length;
await delCat(cat.id,curCatModalType);
if(D.categories[curCatModalType].length<before){ catModalCallback=null; closeModal('catModal'); }
}
function setCatModalType(t){
curCatModalType=t;
document.getElementById('catBtnI').className='type-btn'+(t==='income'?' ai':'');
document.getElementById('catBtnE').className='type-btn'+(t==='expense'?' ae':'');
}
function refreshTxCatIfOpen(){
const modal=document.getElementById('txModal');
if(!modal||!modal.classList.contains('open'))return;
updateTxVehiclePanels();
}
function _categoryFinanceMutationSnapshot(){
return {
 categories: JSON.parse(JSON.stringify(D.categories||{income:[],expense:[]})),
 transactions: JSON.parse(JSON.stringify(D.transactions||[])),
 bills: JSON.parse(JSON.stringify(D.bills||[]))
 };
}
function _rollbackCategoryFinanceMutation(snapshot){
if(!snapshot)return;
if(typeof FinanceCategorySOT!=='undefined'&&FinanceCategorySOT&&typeof FinanceCategorySOT.replaceSnapshot==='function') FinanceCategorySOT.replaceSnapshot(snapshot.categories); else throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
if(typeof FinanceTxSOT==='undefined'||!FinanceTxSOT)throw new Error('FINANCE_TX_SOT_REQUIRED');FinanceTxSOT.replaceSnapshot(snapshot.transactions||[]);
BillDebtPiutangCanonicalWriter.replace('bills', snapshot.bills);
}
function _categoryNameExists(type,name,excludeId){
const n=String(name||'').trim().toLocaleLowerCase();
return (D.categories[type]||[]).some(c=>c.id!==excludeId&&String(c.name||'').trim().toLocaleLowerCase()===n);
}
// S3211: nama subkategori seragam huruf besar/kecil lintas kategori (Aksesoris vs aksesoris memecah laporan).
function _canonSubName(name){
const n=String(name||'').trim(),k=n.toLocaleLowerCase();if(!k)return n;
const cnt={};
['income','expense'].forEach(t=>((D.categories&&D.categories[t])||[]).forEach(c=>(c.subs||[]).forEach(s=>{const v=String(s.name||'').trim();if(v&&v.toLocaleLowerCase()===k)cnt[v]=(cnt[v]||0)+1;})));
let best=n,max=0;Object.keys(cnt).forEach(v=>{if(cnt[v]>max){max=cnt[v];best=v;}});
return max?best:n;
}
function _subCategoryNameExists(cat,name,excludeId){
const n=String(name||'').trim().toLocaleLowerCase();
return (cat.subs||[]).some(s=>s.id!==excludeId&&String(s.name||'').trim().toLocaleLowerCase()===n);
}
function saveCat(){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
const name=document.getElementById('catName').value.trim();
const emoji=document.getElementById('catEmoji').value||'📦';
const type=curCatModalType;
if(!name){toast('⚠️ Isi nama kategori');return false;}
if(_categoryNameExists(type,name,catEditIdx!==null&&catEditIdx!==undefined?(D.categories[type][catEditIdx]||{}).id:null)){
toast('⚠️ Nama kategori sudah ada pada tipe transaksi ini');return false;
}
const snapshot=_categoryFinanceMutationSnapshot();
let catRenameAffected=0;
try{
if(catEditIdx!==null&&catEditIdx!==undefined){
const cat=D.categories[type][catEditIdx];
if(!cat){toast('⚠️ Kategori tidak ditemukan');return false;}
if(typeof FinanceCategorySOT==='undefined'||!FinanceCategorySOT)throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
const oldName=cat.name;
FinanceCategorySOT.updateCategory(type,cat.id,{name,emoji});
if(oldName!==name)catRenameAffected=D.transactions.filter(t=>t&&t.type===type&&t.category===name).length;
}else{
if(typeof FinanceCategorySOT!=='undefined')FinanceCategorySOT.addCategory(type,{name,emoji});else throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
}
const saved=save();
if(saved===false)throw new Error('CATEGORY_SAVE_REJECTED');
}catch(err){
_rollbackCategoryFinanceMutation(snapshot);
if(err&&err.message==='CATEGORY_SAVE_REJECTED')toast('⚠️ Penyimpanan ditolak; perubahan kategori dibatalkan');
else toast('⚠️ Perubahan kategori dibatalkan');
return false;
}
closeModal('catModal'); renderCatList(); populateCatFilter(); populateKeuFilters(); refreshTxCatIfOpen(); if(typeof refreshAfterMutation==='function')refreshAfterMutation({dashboard:true,finance:true});
toast(catRenameAffected?`✅ Kategori disimpan, ${catRenameAffected} transaksi lama ikut disesuaikan`:'✅ Kategori disimpan',catRenameAffected?3200:undefined);
if(catModalCallback){
const cb=catModalCallback; catModalCallback=null;
cb(name);
}
return true;
}
async function delCat(id,type){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
const defaults=DEFAULT_CATS[type].map(c=>c.id);
const isDefault=defaults.includes(id);
const cat=D.categories[type].find(c=>c.id===id);
const usedCount=cat?D.transactions.filter(t=>t.category===cat.name).length:0;
let warnMsg=usedCount?`Hapus kategori "${cat.name}"? ${usedCount} transaksi yg sudah pakai kategori ini TIDAK akan ikut terhapus, tapi kategorinya tidak akan muncul lagi di pilihan Input Transaksi.`:'Hapus kategori ini beserta subkategorinya?';
if(isDefault)warnMsg=`⚠️ "${cat?cat.name:''}" adalah kategori bawaan (default) aplikasi. `+warnMsg;
if(!await askConfirm(warnMsg))return;
if(typeof FinanceCategorySOT!=='undefined')FinanceCategorySOT.removeCategory(type,id);else throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
save();renderCatList();populateCatFilter();populateKeuFilters();refreshTxCatIfOpen();toast('🗑 Kategori dihapus');
}
function openSubCatModal(catId,type,subId){
const cat=(D.categories[type]||[]).find(c=>c.id===catId);
if(!cat){toast('⚠️ Kategori tidak ditemukan');return;}
subCatParentId=catId; subCatParentType=type; subCatEditId=subId||null;
const isEdit=!!subCatEditId;
document.getElementById('subCatModalTitle').textContent=isEdit?'Edit Subkategori':'Tambah Subkategori';
document.getElementById('subCatParentLabel').textContent=cat.emoji+' '+cat.name;
if(isEdit){
const sub=(cat.subs||[]).find(s=>s.id===subCatEditId);
document.getElementById('subCatName').value=sub?sub.name:'';
}else{
document.getElementById('subCatName').value='';
}
openModal('subCatModal');
}
function saveSubCat(){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
const name=_canonSubName(document.getElementById('subCatName').value.trim());
if(!name){toast('⚠️ Isi nama subkategori');return false;}
const cat=D.categories[subCatParentType].find(c=>c.id===subCatParentId);
if(!cat){toast('⚠️ Kategori tidak ditemukan');return false;}
if(_subCategoryNameExists(cat,name,subCatEditId||null)){
toast('⚠️ Nama subkategori sudah ada pada kategori ini');return false;
}
const snapshot=_categoryFinanceMutationSnapshot();
let subRenameAffected=0;
try{
if(!cat.subs)cat.subs=[];
if(subCatEditId){
const sub=cat.subs.find(s=>s.id===subCatEditId);
if(!sub){toast('⚠️ Subkategori tidak ditemukan');return false;}
const oldName=sub.name;
if(typeof FinanceCategorySOT==='undefined'||!FinanceCategorySOT)throw new Error('FINANCE_CATEGORY_SOT_REQUIRED');
FinanceCategorySOT.updateSubcategory(subCatParentType,cat.id,sub.id,{name});
if(oldName!==name)subRenameAffected=D.transactions.filter(t=>t&&t.type===subCatParentType&&t.category===cat.name&&t.subcategory===name).length;
}else{
if(typeof FinanceCategorySOT==='undefined'||!FinanceCategorySOT)throw new Error('FINANCE_CATEGORY_SOT_REQUIRED'); FinanceCategorySOT.addSubcategory(subCatParentType,cat.id,{name});
}
const saved=save();
if(saved===false)throw new Error('SUBCATEGORY_SAVE_REJECTED');
}catch(err){
_rollbackCategoryFinanceMutation(snapshot);
if(err&&err.message==='SUBCATEGORY_SAVE_REJECTED')toast('⚠️ Penyimpanan ditolak; perubahan subkategori dibatalkan');
else toast('⚠️ Perubahan subkategori dibatalkan');
return false;
}
closeModal('subCatModal');renderCatList();populateSubSelect('fSub','fKat');populateSubSelect('kfSub','kfKat');refreshTxCatIfOpen();
if(subRenameAffected)toast(`✅ Subkategori disimpan, ${subRenameAffected} transaksi lama ikut disesuaikan`,3200);else toast('✅ Subkategori disimpan');
return true;
}
async function delSubCat(catId,type,subId){
if(typeof _financeMutationBlockedByStaleState==='function'&&_financeMutationBlockedByStaleState())return;
if(!await askConfirm('Hapus subkategori ini?'))return;
const cat=D.categories[type].find(c=>c.id===catId);
if(typeof FinanceCategorySOT==='undefined'||!FinanceCategorySOT)throw new Error('FINANCE_CATEGORY_SOT_REQUIRED'); FinanceCategorySOT.removeSubcategory(type,catId,subId);
save();renderCatList();populateSubSelect('fSub','fKat');populateSubSelect('kfSub','kfKat');refreshTxCatIfOpen();toast('🗑 Subkategori dihapus');
}
function toggleCatGroup(catId){
const el=document.getElementById('subs_'+catId);
const arrow=document.getElementById('arrow_'+catId);
if(el)el.classList.toggle('open');
if(arrow)arrow.classList.toggle('open');
}
function filterCat(f,el){
curCatFilter=f;
document.querySelectorAll('#catFilterChips .chip-btn').forEach(b=>b.classList.remove('active'));
el.classList.add('active');
renderCatList();
}
/* moved to modules-render.js: renderCatList */
