/* S3180 — UI modal Renovasi: kartu ringkasan di detail proyek, modal atur target & komitmen, edit/hapus kontribusi,
 * dan pilihan "dibayar sebagai investasi modal saya" di form Tagihan. Tanpa inline handler (data-action + addEventListener). */
const RenovModalUI={
 _pid:null,_rows:[],_target:'',_editPid:null,_editCid:null,
 _esc(s){return typeof escapeHtml==='function'?escapeHtml(String(s==null?'':s)):String(s==null?'':s);},
 _fmt(n){return typeof fmt==='function'?fmt(n):'Rp '+(Number(n)||0);},
 _ensure(id){let el=document.getElementById(id);if(!el){el=document.createElement('div');el.id=id;el.className='overlay';el.setAttribute('role','dialog');el.setAttribute('aria-modal','true');document.body.appendChild(el);}return el;},
 _pctText(v){const n=Math.round((Number(v)||0)*10)/10;return String(n).replace('.',',')+'%';},
 // ---- Kartu ringkasan (disisipkan renderFundPanel) ----
 renderCard(p,panel){
  if(!p||!panel||!panel.parentElement||typeof RenovModalFlow==='undefined')return;
  let card=document.getElementById('renovModalCard');
  const sm=RenovModalFlow.summary(p);
  if(!sm.eligible){if(card)card.remove();return;}
  if(!card){card=document.createElement('section');card.id='renovModalCard';card.className='card u-mb12';panel.parentElement.insertBefore(card,panel);}
  const args=this._esc(JSON.stringify([p.id]));
  if(!sm.hasPlan){
   card.innerHTML='<div class="u-fw700 u-mb6">💼 Modal Proyek</div><div class="u-fs12 u-t2 u-mb8">Belum diatur. Isi target modal dan komitmen tiap pemilik; pembayaran tagihan yang Anda tandai sebagai investasi akan mengurangi sisa komitmen pemilik lain dan mengubah porsi modal.</div><button class="btn btn-primary" data-action="RenovModalUI.openPlan" data-args="'+args+'">Atur Modal</button>';
   return;
  }
  if(!sm.ok){card.innerHTML='<div class="u-fw700 u-mb6">💼 Modal Proyek</div><div class="u-fs12" style="color:var(--danger)">⚠️ Data modal tidak valid ('+this._esc((sm.errors||[]).join(', '))+'). Atur ulang target/komitmen.</div><button class="btn btn-ghost u-mt8" data-action="RenovModalUI.openPlan" data-args="'+args+'">Atur Modal</button>';return;}
  const rows=sm.owners.map((o)=>'<div class="u-flex u-jcsb u-fs12 u-py4"><span>'+this._esc(o.ownerName)+'</span><span class="u-fw700">'+this._fmt(o.capital)+' · '+this._pctText(o.share)+'</span></div>'+(o.offset>0?'<div class="u-fs11 u-t2">Komitmen '+this._fmt(o.commitment)+' dikurangi '+this._fmt(o.offset)+' → sisa '+this._fmt(o.remaining)+'</div>':'')).join('');
  const ks=(p.modal.kontribusi||[]).slice().sort((a,b)=>String(b.date).localeCompare(String(a.date))).map((c)=>{
   const a2=this._esc(JSON.stringify([p.id,c.id]));const off=sm.owners.find((o)=>o.ownerId===String(c.offsetOwnerId));
   return '<div class="u-flex u-jcsb u-aic u-fs12 u-py4"><span>'+this._esc(c.date)+' · '+this._esc(c.ownerName||c.ownerId)+' → mengurangi '+this._esc(off?off.ownerName:c.offsetOwnerId)+(c.note?'<br><span class="u-fs11 u-t2">'+this._esc(c.note)+'</span>':'')+'</span><span style="white-space:nowrap">'+this._fmt(c.amount)+' <button class="tx-del" data-action="RenovModalUI.openEdit" data-args="'+a2+'" aria-label="Ubah kontribusi">✏️</button><button class="tx-del" data-action="RenovModalUI.removeContribution" data-args="'+a2+'" aria-label="Hapus kontribusi">🗑</button></span></div>';
  }).join('');
  const warn=sm.orphanCount>0?'<div class="u-fs11 u-mt8" style="color:var(--danger)">⚠️ '+sm.orphanCount+' kontribusi tidak sinkron dengan transaksi/payment. <button class="btn btn-ghost" data-action="RenovModalUI.prune" data-args="'+args+'">Rapikan</button></div>':'';
  card.innerHTML='<div class="u-flex u-jcsb u-aic u-mb6"><div class="u-fw700">💼 Modal Proyek</div><button class="btn btn-ghost" data-action="RenovModalUI.openPlan" data-args="'+args+'">Atur</button></div>'+
   '<div class="u-grid u-grid2 u-gap8"><div><div class="u-fs11 u-t2">Target modal</div><div class="u-fw700">'+this._fmt(sm.target)+'</div></div><div><div class="u-fs11 u-t2">Kontribusi tercatat</div><div class="u-fw700">'+this._fmt(sm.collected)+'</div></div></div>'+
   '<div class="u-fs11 u-t2 u-mt8 u-mb4">Porsi modal efektif (sisa komitmen + kontribusi)</div>'+rows+
   (ks?'<div class="u-fs11 u-t2 u-mt10 u-mb4">Kontribusi</div>'+ks:'')+warn+
   ((Number(p.rab)>0||p.bagiHasil)?'<button class="btn btn-ghost u-mt10" style="width:100%" data-action="Renov.bhFromModal">↔ Samakan porsi laba dengan porsi modal</button><div class="u-fs11 u-t2 u-mt4">Hanya mengisi draft Bagi Hasil; tidak tersimpan sampai Anda menekan Simpan.</div>':'')+
   '<div class="u-fs11 u-t2 u-mt8">Porsi modal terpisah dari porsi bagi hasil laba. Kontribusi bukan pengeluaran pribadi dan tidak jadi piutang; saldo akun tetap berkurang.</div>';
 },
 // ---- Modal atur target & komitmen ----
 openPlan(projectId){
  const p=RenovModalFlow.projectById(projectId);if(!p){toast('⚠️ Proyek tidak ditemukan');return;}
  if(!RenovModalFlow.eligible(p)){toast('⚠️ '+RenovModalFlow._msg('NOT_ELIGIBLE'));return;}
  this._pid=p.id;const m=p.modal;
  this._target=m?String(m.target):'';
  this._rows=m?m.komitmen.map((c)=>({ownerId:c.ownerId,amount:String(c.amount)})):[{ownerId:'',amount:''}];
  const el=this._ensure('renovModalPlanModal');
  el.innerHTML='<div class="modal" style="max-height:90vh;overflow:auto"><div class="modal-handle"></div><div class="modal-title"><span>Modal Proyek</span><button aria-label="Tutup" class="modal-close" data-action="closeModal" data-args=\'["renovModalPlanModal"]\'>✕</button></div>'+
   '<div class="fg"><label class="fl" for="renovModalTarget">Target modal (Rp)</label><input id="renovModalTarget" class="fi" style="min-height:44px;font-size:16px" type="number" inputmode="numeric" min="1" step="1" value="'+this._esc(this._target)+'"></div>'+
   '<div class="fl">Komitmen awal per pemilik</div><div id="renovModalRows"></div>'+
   '<button class="btn btn-ghost u-mt8" style="min-height:44px" data-action="RenovModalUI.addRow">＋ Tambah pemilik</button>'+
   '<div id="renovModalTotals" class="u-fs12 u-fw700 u-mt10"></div>'+
   '<button id="renovModalSave" class="btn btn-primary u-mt10" style="width:100%;min-height:44px" data-action="RenovModalUI.submitPlan">Simpan</button></div>';
  this._bindPlan(el);this._drawRows();openModal('renovModalPlanModal');
 },
 _bindPlan(el){
  if(el._rmBound)return;el._rmBound=true;
  el.addEventListener('input',(e)=>{const t=e.target;if(!t)return;if(t.id==='renovModalTarget'){RenovModalUI._target=t.value;RenovModalUI._totals();}else if(t.dataset&&t.dataset.rmAmt!=null){RenovModalUI._rows[Number(t.dataset.rmAmt)].amount=t.value;RenovModalUI._totals();}});
  el.addEventListener('change',(e)=>{const t=e.target;if(t&&t.dataset&&t.dataset.rmOwner!=null)RenovModalUI._rows[Number(t.dataset.rmOwner)].ownerId=t.value;});
 },
 _drawRows(){
  const box=document.getElementById('renovModalRows');if(!box)return;const ch=RenovModalFlow.ownerChoices();
  box.innerHTML=this._rows.map((r,i)=>'<div class="u-flex u-gap8 u-mt6" style="align-items:center"><select class="fi" style="flex:1;min-width:0;min-height:44px;font-size:16px" data-rm-owner="'+i+'"><option value="">— Pilih pemilik —</option>'+ch.map((o)=>'<option value="'+this._esc(o.ownerId)+'"'+(String(r.ownerId)===o.ownerId?' selected':'')+'>'+this._esc(o.ownerName)+'</option>').join('')+'</select><input class="fi" style="flex:1;min-width:0;min-height:44px;font-size:16px" type="number" inputmode="numeric" min="1" step="1" placeholder="Rp" data-rm-amt="'+i+'" value="'+this._esc(r.amount)+'"><button class="tx-del" data-action="RenovModalUI.removeRow" data-args="['+i+']" aria-label="Hapus baris">🗑</button></div>').join('');
  this._totals();
 },
 addRow(){this._rows.push({ownerId:'',amount:''});this._drawRows();},
 removeRow(i){if(this._rows.length<=1)return;this._rows.splice(Number(i),1);this._drawRows();},
 _totals(){
  const el=document.getElementById('renovModalTotals');if(!el)return;
  const tgt=Math.round(Number(this._target)||0),sum=this._rows.reduce((s,r)=>s+(Math.round(Number(r.amount))||0),0),ok=tgt>0&&sum===tgt;
  el.style.color=ok?'var(--accent3)':'var(--accent2)';
  el.textContent=ok?'✅ Total komitmen '+this._fmt(sum)+' = target':'⚠️ Total komitmen '+this._fmt(sum)+' dari target '+this._fmt(tgt)+(tgt>0?' (selisih '+this._fmt(tgt-sum)+')':'');
 },
 submitPlan(){
  const r=RenovModalFlow.setPlan(this._pid,{target:this._target,komitmen:this._rows.filter((x)=>x.ownerId||x.amount).map((x)=>({ownerId:x.ownerId,amount:x.amount}))});
  if(!r.ok){toast('⚠️ '+r.message);return;}
  closeModal('renovModalPlanModal');this._refresh();toast('✅ Modal proyek tersimpan');
 },
 // ---- Edit / hapus kontribusi ----
 openEdit(projectId,contributionId){
  const p=RenovModalFlow.projectById(projectId);const c=p&&p.modal&&p.modal.kontribusi.find((x)=>String(x.id)===String(contributionId));if(!c){toast('⚠️ Kontribusi tidak ditemukan');return;}
  this._editPid=p.id;this._editCid=c.id;const el=this._ensure('renovModalEditModal');
  el.innerHTML='<div class="modal" style="max-height:90vh;overflow:auto"><div class="modal-handle"></div><div class="modal-title"><span>Ubah Kontribusi</span><button aria-label="Tutup" class="modal-close" data-action="closeModal" data-args=\'["renovModalEditModal"]\'>✕</button></div>'+
   '<div class="u-fs12 u-t2 u-mb8">'+this._esc(c.date)+' · '+this._fmt(c.amount)+'. Nominal, tanggal, dan akun tidak diubah di sini — hapus kontribusi lalu bayar ulang bila salah.</div>'+
   '<div class="fg"><label class="fl" for="renovModalEditOff">Mengurangi komitmen</label><select id="renovModalEditOff" class="fi">'+p.modal.komitmen.map((k)=>'<option value="'+this._esc(k.ownerId)+'"'+(String(k.ownerId)===String(c.offsetOwnerId)?' selected':'')+'>'+this._esc(k.ownerName)+'</option>').join('')+'</select></div>'+
   '<div class="fg"><label class="fl" for="renovModalEditNote">Catatan</label><input id="renovModalEditNote" class="fi" maxlength="200" value="'+this._esc(c.note||'')+'"></div>'+
   '<button class="btn btn-primary" style="width:100%" data-action="RenovModalUI.submitEdit">Simpan</button></div>';
  openModal('renovModalEditModal');
 },
 submitEdit(){
  const off=document.getElementById('renovModalEditOff'),note=document.getElementById('renovModalEditNote');
  const r=RenovModalFlow.editContribution(this._editPid,this._editCid,{offsetOwnerId:off&&off.value,note:note&&note.value});
  if(!r.ok){toast('⚠️ '+r.message);return;}
  closeModal('renovModalEditModal');this._refresh();toast('✅ Kontribusi diperbarui');
 },
 async removeContribution(projectId,contributionId){
  const r=await RenovModalFlow.removeContribution(projectId,contributionId);
  if(r&&r.ok){this._refresh();toast('🗑 Kontribusi dihapus');}else if(r&&r.code!=='CANCELLED'){toast('⚠️ '+(r.message||'Gagal menghapus'));}
 },
 prune(projectId){const r=RenovModalFlow.pruneAndSave(projectId);if(!r.ok){toast('⚠️ '+r.message);return;}this._refresh();toast(r.removed?'✅ '+r.removed+' kontribusi yatim dirapikan':'✅ Sudah sinkron');},
 _refresh(){try{if(typeof Renov!=='undefined'&&Renov){if(typeof Renov.render==='function')Renov.render();if(Renov.curId!=null&&typeof Renov.renderDetail==='function')Renov.renderDetail();if(typeof Renov._renderPayModal==='function'&&Renov._payProjectId!=null)Renov._renderPayModal();}}catch(e){console.warn('[RenovModalUI] refresh gagal',e);}},
 // ---- Form Tagihan ----
 _billProject(){const s=document.getElementById('billRenovProject');return s&&s.value&&typeof RenovModalFlow!=='undefined'?RenovModalFlow.projectById(s.value):null;},
 _billWrap(){
  let w=document.getElementById('billRenovModalWrap');if(w)return w;
  const anchor=document.getElementById('billRenovOwnerWrap')||document.getElementById('billRenovItemWrap');if(!anchor||!anchor.parentElement)return null;
  w=document.createElement('div');w.id='billRenovModalWrap';w.className='fg u-dnone';
  w.innerHTML='<label class="fl" for="billRenovModalMode">Perlakuan dana</label><select id="billRenovModalMode" class="fi" style="min-height:44px;font-size:16px"><option value="talangan">Ditalangi</option><option value="invest">Investasi saya</option></select><div id="billRenovModalOffWrap" class="u-dnone u-mt6"><label class="fl" for="billRenovModalOff">Mengurangi komitmen pemilik</label><select id="billRenovModalOff" class="fi" style="min-height:44px;font-size:16px"></select><div class="u-fs11 u-t2 u-mt4">Investasi dari akun milik sendiri. Bukan pengeluaran pribadi dan bukan piutang; saldo akun tetap berkurang.</div></div><div id="billRenovModalSyncWrap" class="u-dnone u-mt8"><label class="u-flex u-gap8 u-aic"><input id="billRenovModalSync" type="checkbox" style="width:18px;height:18px"> <span>Samakan porsi laba dengan porsi modal</span></label><div class="u-fs11 u-t2 u-mt4">Hanya mengisi draft Bagi Hasil, tidak tersimpan sampai Anda menekan Simpan.</div></div>';
  anchor.insertAdjacentElement('afterend',w);
  w.querySelector('#billRenovModalMode').addEventListener('change',()=>RenovModalUI.syncBillFields());
  return w;
 },
 syncBillFields(keep){
  const w=this._billWrap();if(!w)return;const p=this._billProject();const mode=w.querySelector('#billRenovModalMode'),off=w.querySelector('#billRenovModalOff'),offW=w.querySelector('#billRenovModalOffWrap');
  const sm=p&&p.modal?RenovModalFlow.summary(p):null;const show=!!(p&&RenovModalFlow.eligible(p)&&sm&&sm.ok);
  w.classList.toggle('u-dnone',!show);if(!show){mode.value='talangan';offW.classList.add('u-dnone');const sw0=document.getElementById('billRenovModalSyncWrap'),sc0=document.getElementById('billRenovModalSync');if(sw0)sw0.classList.add('u-dnone');if(sc0)sc0.checked=false;return;}
  if(mode.value!=='invest'&&mode.value!=='talangan')mode.value='talangan';
  const prev=keep&&keep.off!=null?String(keep.off):off.value;
  off.innerHTML=p.modal.komitmen.map((k)=>'<option value="'+this._esc(k.ownerId)+'">'+this._esc(k.ownerName)+'</option>').join('');
  const maxRem=(RenovModalFlow.calc(p).owners||[]).slice().sort((a,b)=>b.remaining-a.remaining)[0];
  off.value=[...off.options].some((o)=>o.value===prev)?prev:(maxRem?maxRem.ownerId:'');
  offW.classList.toggle('u-dnone',mode.value!=='invest');
  const sw=document.getElementById('billRenovModalSyncWrap'),sc=document.getElementById('billRenovModalSync'),eligibleProfit=Number(p.rab)>0||!!p.bagiHasil;
  if(sw)sw.classList.toggle('u-dnone',mode.value!=='invest'||!eligibleProfit);if(sc){if(mode.value!=='invest'||!eligibleProfit)sc.checked=false;else if(keep&&keep.sync!=null)sc.checked=!!keep.sync;}
 },
 fillBillFields(b){const w=this._billWrap();if(!w)return;const mode=w.querySelector('#billRenovModalMode'),sync=w.querySelector('#billRenovModalSync');mode.value=(b&&b.renovModalInvest===true)?'invest':'talangan';if(sync)sync.checked=!!(b&&b.renovModalSyncProfitDraft===true);this.syncBillFields({off:b&&(b.renovModalOffsetOwnerId||b.deductionOwnerId),sync:b&&b.renovModalSyncProfitDraft});},
 billFields(){
  const w=document.getElementById('billRenovModalWrap');if(!w||w.classList.contains('u-dnone'))return{renovModalInvest:false,renovModalOffsetOwnerId:'',renovModalSyncProfitDraft:false};
  const inv=w.querySelector('#billRenovModalMode').value==='invest',off=inv?w.querySelector('#billRenovModalOff').value:'';
  return{renovModalInvest:inv,renovModalOffsetOwnerId:off,renovModalSyncProfitDraft:!!(inv&&w.querySelector('#billRenovModalSync')&&w.querySelector('#billRenovModalSync').checked),...(inv&&off?{deductionOwnerId:off}:{})};
 },
 async changePaymentTreatment(projectId,itemId,paymentId,value){
  if(typeof RenovModalFlow==='undefined')return;const ref={projectId,itemId,paymentId};const r=value==='invest'?RenovModalFlow.convertTalanganToInvestment(ref):value==='talangan'?RenovModalFlow.convertInvestmentToTalangan(ref):null;
  if(!r){toast('⚠️ Perlakuan dana tidak dikenal');return;}if(!r.ok){toast('⚠️ '+r.message,5000);this._refresh();return;}this._refresh();toast(value==='invest'?'✅ Talangan dikonversi menjadi investasi modal. Saldo akun dan nominal transaksi tetap.':'✅ Investasi dikembalikan menjadi talangan. Saldo akun dan nominal transaksi tetap.',4000);
 },
 async movePortionToInvestment(projectId,itemId,paymentId){
  const x=typeof RenovModalFlow!=='undefined'?RenovModalFlow.precheckConvertTalanganToInvestment({projectId,itemId,paymentId}):null;
  if(!x){return;}if(!x.ok){toast('⚠️ '+x.message,5000);return;}
  const amt=Number(x.context&&x.context.tx&&x.context.tx.amount)||0;
  const ok=typeof askConfirm==='function'?await askConfirm('Pindahkan porsi '+this._fmt(amt)+' dari talangan menjadi investasi Anda? Komitmen pemilik berkurang sebesar nominal ini dan piutang talangan ditutup. Saldo akun dan nominal transaksi tidak berubah.',{title:'Pindah Porsi',okText:'Ya, Pindahkan'}):true;
  if(!ok)return;
  return this.changePaymentTreatment(projectId,itemId,paymentId,'invest');
 },
 showProfitDraftNotice(projectId){
  let el=document.getElementById('renovModalDraftNotice');if(!el){el=document.createElement('div');el.id='renovModalDraftNotice';el.className='card';el.style.cssText='position:fixed;z-index:9999;left:12px;right:12px;bottom:16px;max-width:520px;margin:auto;box-shadow:0 8px 28px rgba(0,0,0,.28)';document.body.appendChild(el);}
  const a=this._esc(JSON.stringify([projectId]));el.innerHTML='<div class="u-fw700">Draft porsi laba sudah diisi dari porsi modal.</div><div class="u-fs12 u-t2 u-mt4">Belum tersimpan. Buka Bagi Hasil untuk meninjau dan menekan Simpan.</div><div class="u-flex u-gap8 u-mt8"><button class="btn btn-primary" data-action="RenovModalUI.openProfitDraft" data-args="'+a+'">Buka Bagi Hasil untuk Simpan</button><button class="btn btn-ghost" data-action="RenovModalUI.dismissProfitDraftNotice">Tutup</button></div>';
 },
 dismissProfitDraftNotice(){const el=document.getElementById('renovModalDraftNotice');if(el)el.remove();},
 openProfitDraft(projectId){this.dismissProfitDraftNotice();if(typeof showPage==='function'){try{showPage('home');showPage('renovasi');}catch(_e){void _e;}}if(typeof Renov!=='undefined'&&Renov&&typeof Renov.openDetail==='function'){Renov.openDetail(projectId);setTimeout(()=>{const b=document.getElementById('renovBhSave');if(b&&typeof b.scrollIntoView==='function')b.scrollIntoView({behavior:'smooth',block:'center'});},120);}}
};
if(typeof window!=='undefined')window.RenovModalUI=RenovModalUI;
