// shop-sot-governance.js — S1932-S1940 cumulative Shop Professional/SOT governance.
// Backward-compatible: legacy fields remain valid; this layer adds evidence,
// cutover, returns/adjustments/opname, explicit cost policy, finance links and certification.
const ShopSotGovernance = {
  _D(data){ return data || (typeof D !== 'undefined' ? D : {}); },
  _arr(v){ return Array.isArray(v) ? v : []; },
  _num(v, d=0){ const n=Number(v); return Number.isFinite(n) ? n : d; },
  _now(){ return new Date().toISOString(); },
  _id(prefix){ return prefix+'_'+Date.now()+'_'+Math.random().toString(36).slice(2,8); },
  _ensure(D0){
    if(!Array.isArray(D0.shopInventoryLedger))D0.shopInventoryLedger=[];
    if(!Array.isArray(D0.shopStockAdjustments))D0.shopStockAdjustments=[];
    if(!Array.isArray(D0.shopStockOpnames))D0.shopStockOpnames=[];
    if(!Array.isArray(D0.shopReturns))D0.shopReturns=[];
    if(!Array.isArray(D0.shopAuditTrail))D0.shopAuditTrail=[];
    if(!D0.shopCostPolicy)D0.shopCostPolicy={version:1,method:'SNAPSHOT',label:'Historical unit cost snapshot'};
    return D0;
  },
  _audit(D0, action, refType, refId, before, after, reason=''){
    this._ensure(D0).shopAuditTrail.push({id:this._id('audit'),at:this._now(),action,refType,refId:refId||null,before:before===undefined?null:before,after:after===undefined?null:after,reason,actor:'local-user'});
  },

  // S1932 — legacy cutover. Creates an explicit zero-delta opening evidence row.
  establishOpeningBalance(productId, {stock, unitCost=0, reason='Legacy stock cutover', at}={}){
    const D0=this._ensure(this._D()); const p=this._arr(D0.products).find(x=>x&&x.id===productId);
    if(!p)return{ok:false,reason:'Produk tidak ditemukan'};
    const q=this._num(stock,NaN); if(!Number.isFinite(q)||q<0)return{ok:false,reason:'Opening stock tidak valid'};
    const cost=this._num(unitCost,0); if(cost<0)return{ok:false,reason:'Opening cost tidak valid'};
    const exists=this._arr(D0.shopInventoryLedger).find(x=>x&&x.productId===productId&&x.source==='opening-balance');
    if(exists)return{ok:true,duplicate:true,entry:exists};
    const before=this._num(p.stock,0);
    // Opening balance is an explicit cutover snapshot; do not silently rewrite stock.
    const entry={id:this._id('open'),productId,before,after:before,delta:0,openingStock:q,openingUnitCost:cost,source:'opening-balance',reason,refType:'legacy-cutover',refId:productId,idempotencyKey:'opening:'+productId,at:at||this._now(),actor:'local-user'};
    D0.shopInventoryLedger.push(entry);
    p.shopOpeningStock=q; p.shopOpeningUnitCost=cost; p.shopSotStatus='OPENING_BALANCE'; p.shopOpeningAt=entry.at;
    this._audit(D0,'OPENING_BALANCE','product',productId,null,{stock:q,unitCost:cost},reason);
    return{ok:true,entry};
  },

  // S1933 — receiving guard. Existing receiving remains the mutation SOT; this API
  // provides a transaction-safe orchestration point for callers that do not use UI.
  receivePurchase(purchaseId, qty, accountId){
    const D0=this._ensure(this._D());
    if(typeof BusinessFlowPresenterInventoryMixin==='undefined'||typeof ProductRepository==='undefined')return{ok:false,reason:'Purchase/stock engine belum dimuat'};
    const snapshot={purchaseOrders:JSON.stringify(D0.purchaseOrders||[]),products:JSON.stringify(D0.products||[]),transactions:JSON.stringify(D0.transactions||[]),ledger:JSON.stringify(D0.shopInventoryLedger||[])};
    try{
      // Keep UI rendering outside the mutation contract: the existing mixin's
      // renderMovement() is presentation-only and may depend on a full UI context.
      const presenter=Object.assign({},BusinessFlowPresenterInventoryMixin,{renderMovement(){} });
      const r=presenter.receivePurchaseOrder(purchaseId,qty,accountId);
      if(!r||!r.ok)return r||{ok:false,reason:'Receiving gagal'};
      this._audit(D0,'RECEIVE','purchaseOrder',purchaseId,null,r.purchase,'PO receiving');
      return r;
    }catch(e){
      try{
        D0.purchaseOrders=JSON.parse(snapshot.purchaseOrders); D0.products=JSON.parse(snapshot.products);
        D0.transactions=JSON.parse(snapshot.transactions); D0.shopInventoryLedger=JSON.parse(snapshot.ledger);
      }catch(_){/* no-op */}
      return{ok:false,reason:e&&e.message?e.message:'Receiving gagal'};
    }
  },

  // S1934 — explicit return/cancellation evidence. Partial returns are cumulative per sale;
  // each request has its own idempotency key so a retry is safe without blocking later returns.
  returnSale(saleId,{reason='Sale return',qtyByProduct,returnId}={}){
    const D0=this._ensure(this._D()); const sale=this._arr(D0.cobek).find(x=>x&&x.id===saleId);
    if(!sale)return{ok:false,reason:'Penjualan tidak ditemukan'};
    const items=this._arr(sale.items); if(!items.length)return{ok:false,reason:'Penjualan tidak memiliki item'};
    const returns=this._arr(D0.shopReturns).filter(x=>x&&x.saleId===saleId&&x.status==='POSTED');
    const normalized={};
    if(qtyByProduct&&typeof qtyByProduct==='object'&&!Array.isArray(qtyByProduct)){
      for(const [id,value] of Object.entries(qtyByProduct)){
        const q=Number(value);
        if(!id||!Number.isFinite(q)||q<=0)return{ok:false,reason:'Qty return tidak valid',productId:id};
        normalized[String(id)]=q;
      }
      if(!Object.keys(normalized).length)return{ok:false,reason:'Qty return kosong'};
    }
    // Return ID eksplisit adalah kontrak idempotensi terbaik. Tanpanya, payload
    // menjadi kunci deterministik: retry payload yang sama aman, payload parsial
    // berbeda dapat diproses sebagai tahap return berikutnya.
    const requestKey=returnId!=null&&String(returnId).trim()?String(returnId).trim():JSON.stringify(Object.keys(normalized).length?Object.keys(normalized).sort().map(id=>[id,normalized[id]]):'FULL_REMAINING');
    const duplicate=returns.find(x=>x&&(String(x.returnId||'')===requestKey||String(x.requestKey||'')===requestKey));
    if(duplicate)return{ok:true,duplicate:true,return:duplicate};
    // Record legacy sebelum R18 tidak memiliki request key. Pertahankan idempotensi
    // untuk pemanggilan full-return lama; return bertahap berikutnya harus memakai returnId.
    if(!returnId&&qtyByProduct==null&&returns.some(x=>!x.returnId&&!x.requestKey))return{ok:true,duplicate:true,return:returns.find(x=>!x.returnId&&!x.requestKey)};
    const alreadyByProduct={};
    returns.forEach(r=>this._arr(r.items).forEach(it=>{alreadyByProduct[String(it.productId)]=(alreadyByProduct[String(it.productId)]||0)+this._num(it.qty,0);}));
    const saleByProduct=new Map();
    items.forEach(it=>{const id=String(it.productId),q=Math.max(0,this._num(it.qty,0)),cogsRaw=Number(it.cogs),unitRaw=Number(it.unitCost),cost=Number.isFinite(cogsRaw)&&cogsRaw>=0?cogsRaw:(Number.isFinite(unitRaw)&&unitRaw>=0?unitRaw*q:0);const prev=saleByProduct.get(id)||{productId:it.productId,qty:0,cogs:0};prev.qty+=q;prev.cogs+=cost;prev.unitCost=prev.qty>0?prev.cogs/prev.qty:0;saleByProduct.set(id,prev);});
    const requested=Object.keys(normalized).length?normalized:Object.fromEntries(Array.from(saleByProduct.entries()).map(([id,it])=>[id,Math.max(0,it.qty-(alreadyByProduct[id]||0))]).filter(([,q])=>q>0));
    const posted=[];
    for(const [productId,qty] of Object.entries(requested)){
      const saleItem=saleByProduct.get(String(productId));
      if(!saleItem)return{ok:false,reason:'Produk tidak termasuk dalam penjualan',productId};
      const soldQty=saleItem.qty, returnedQty=alreadyByProduct[String(productId)]||0, remaining=Math.max(0,soldQty-returnedQty);
      if(qty>remaining)return{ok:false,reason:'Qty return melebihi sisa yang dapat dikembalikan ('+remaining+')',productId,remaining};
      const p=this._arr(D0.products).find(x=>x&&String(x.id)===String(productId));
      if(!p)return{ok:false,reason:'Produk return tidak ditemukan',productId};
      const rawUnitCost=Number(saleItem.unitCost);
      const unitCost=Number.isFinite(rawUnitCost)&&rawUnitCost>=0?rawUnitCost:0;
      posted.push({productId:saleItem.productId,qty,unitCost,cogsReversal:unitCost*qty});
    }
    if(!posted.length)return{ok:false,reason:'Tidak ada sisa kuantitas untuk diretur'};
    const productRefs=this._arr(D0.products).slice();
    const productStates=productRefs.map(p=>JSON.parse(JSON.stringify(p)));
    const snapshot={ledger:JSON.parse(JSON.stringify(this._arr(D0.shopInventoryLedger))),returns:JSON.parse(JSON.stringify(this._arr(D0.shopReturns))),audit:JSON.parse(JSON.stringify(this._arr(D0.shopAuditTrail))),sale:Object.assign({},sale)};
    const rollback=()=>{
      productRefs.forEach((p,i)=>{Object.keys(p).forEach(k=>delete p[k]);Object.assign(p,productStates[i]);});
      if(!Array.isArray(D0.products))D0.products=[];D0.products.splice(0,D0.products.length,...productRefs);
      const restore=(key,values)=>{if(!Array.isArray(D0[key]))D0[key]=[];D0[key].splice(0,D0[key].length,...values);};
      restore('shopInventoryLedger',snapshot.ledger);restore('shopReturns',JSON.parse(JSON.stringify(snapshot.returns)));restore('shopAuditTrail',snapshot.audit);
      Object.keys(sale).forEach(k=>delete sale[k]);Object.assign(sale,snapshot.sale);
    };
    try{
      for(const it of posted){
        const p=this._arr(D0.products).find(x=>x&&String(x.id)===String(it.productId));
        const key='return:'+saleId+':'+requestKey+':'+it.productId;
        const r=ProductRepository.mutateStockDelta(p,it.qty,{source:'sale-return',reason,refType:'shopReturn',refId:saleId,idempotencyKey:key});
        if(!r||!r.ok)throw new Error(r&&r.reason||'Mutasi stok return gagal');
        if(r.duplicate)throw new Error('Ledger return sudah memiliki kunci ini tanpa bukti return; perlu rekonsiliasi');
        it.ledgerId=r.ledger&&r.ledger.entry?r.ledger.entry.id:null;
      }
      const totalCogsReversal=posted.reduce((sum,x)=>sum+x.cogsReversal,0);
      const rec={id:this._id('ret'),saleId,returnId:returnId||null,requestKey,status:'POSTED',date:this._now(),items:posted,totalCogsReversal,reason};
      D0.shopReturns.push(rec);
      const returnedAfter=Object.assign({},alreadyByProduct);
      posted.forEach(it=>{returnedAfter[String(it.productId)]=(returnedAfter[String(it.productId)]||0)+it.qty;});
      const fullyReturned=Array.from(saleByProduct.entries()).every(([id,it])=>(returnedAfter[id]||0)>=it.qty);
      sale.returnStatus=posted.length?'PARTIAL_OR_FULL':'NONE'; // kompatibilitas field lama
      sale.returnCompletionStatus=fullyReturned?'FULL':'PARTIAL';
      sale.returnCogsReversed=this._num(sale.returnCogsReversed,0)+totalCogsReversal;
      this._audit(D0,'SALE_RETURN','shopSale',saleId,null,rec,reason);
      return{ok:true,return:rec,remainingByProduct:Object.fromEntries(Array.from(saleByProduct.entries()).map(([id,it])=>[id,Math.max(0,it.qty-(returnedAfter[id]||0))]))};
    }catch(e){
      rollback();
      return{ok:false,reason:e&&e.message?e.message:'Return gagal; seluruh perubahan dibatalkan'};
    }
  },

  // S1935 — explicit cost policy. SNAPSHOT preserves current historical behavior.
  setCostPolicy(method='SNAPSHOT'){
    const allowed=['SNAPSHOT','FIFO','WEIGHTED_AVERAGE'];
    if(!allowed.includes(method))return{ok:false,reason:'Metode COGS tidak didukung'};
    const D0=this._ensure(this._D()); const before=D0.shopCostPolicy;
    D0.shopCostPolicy={version:1,method,label:method==='SNAPSHOT'?'Historical unit cost snapshot':method==='FIFO'?'FIFO':'Weighted average',updatedAt:this._now()};
    this._audit(D0,'COST_POLICY','shop','cost-policy',before,D0.shopCostPolicy,'Explicit COGS policy');
    return{ok:true,policy:D0.shopCostPolicy};
  },
  cogsForSale(sale){
    const s=sale||{}; const items=this._arr(s.items);
    return{method:(this._D().shopCostPolicy||{method:'SNAPSHOT'}).method||'SNAPSHOT',totalCogs:items.reduce((sum,it)=>sum+this._num(it.cogs,this._num(it.unitCost,0)*this._num(it.qty,0)),0)};
  },

  // S1936 — all governed manual stock changes carry reason/evidence and ledger entry.
  adjustStock(productId, delta, {reason='Manual stock adjustment',type='ADJUSTMENT',refType='stockAdjustment',refId='',idempotencyKey}={}){
    const D0=this._ensure(this._D()); const p=this._arr(D0.products).find(x=>x&&x.id===productId);
    if(!p)return{ok:false,reason:'Produk tidak ditemukan'};
    const d=this._num(delta,NaN); if(!Number.isFinite(d)||d===0)return{ok:false,reason:'Delta adjustment tidak valid'};
    if(!reason||!String(reason).trim())return{ok:false,reason:'Alasan adjustment wajib diisi'};
    const key=idempotencyKey||this._id('adj-key');
    const beforeStock=this._num(p.stock,0); // S18-SHOP-06: stok SEBELUM gate, untuk menghitung delta aktual (gate meng-clamp ke >=0)
    const r=typeof ProductRepository!=='undefined'?ProductRepository.mutateStockDelta(p,d,{source:'stock-adjustment',reason,refType,refId,idempotencyKey:key}):{ok:false,reason:'ProductRepository belum dimuat'};
    if(!r.ok)return r;
    // S18-SHOP-04: retry dengan idempotencyKey sama (mis. approve opname diulang) dijawab gate dengan duplicate:true.
    // Jangan tambah record shopStockAdjustments maupun audit STOCK_ADJUSTMENT; kembalikan record lama bila ada.
    if(r.duplicate){const prev=this._arr(D0.shopStockAdjustments).find(a=>a&&idempotencyKey&&a.refId===idempotencyKey)||null;return{ok:true,duplicate:true,adjustment:prev};}
    // S18-SHOP-06: catat delta AKTUAL (stok sesudah - sebelum), bukan delta yang diminta; stok 2 lalu adjust -5 => {delta:-2,before:2,after:0}.
    const actualDelta=r.stock-beforeStock;
    const rec={id:this._id('adj'),productId,delta:actualDelta,type,reason,refType,refId:idempotencyKey||refId,at:this._now(),before:beforeStock,after:r.stock,ledgerId:r.ledger&&r.ledger.entry?r.ledger.entry.id:null,status:'POSTED'};
    D0.shopStockAdjustments.push(rec); this._audit(D0,'STOCK_ADJUSTMENT','product',productId,rec.before,rec.after,reason);
    return{ok:true,adjustment:rec};
  },

  // S1937 — physical stock opname workflow.
  startOpname({note='',at}={}){ const D0=this._ensure(this._D()); const o={id:this._id('opname'),status:'COUNTING',startedAt:at||this._now(),note,lines:[]}; D0.shopStockOpnames.push(o); this._audit(D0,'OPNAME_START','opname',o.id,null,o,note); return{ok:true,opname:o}; },
  countOpname(opnameId, productId, physicalQty){
    const D0=this._ensure(this._D()); const o=D0.shopStockOpnames.find(x=>x&&x.id===opnameId); const p=D0.products&&D0.products.find(x=>x&&x.id===productId);
    const q=this._num(physicalQty,NaN); if(!o||!p||!Number.isFinite(q)||q<0)return{ok:false,reason:'Data opname tidak valid'};
    const line={productId,systemQty:this._num(p.stock,0),physicalQty:q,difference:q-this._num(p.stock,0),countedAt:this._now()}; const old=o.lines.find(x=>x.productId===productId); if(old)Object.assign(old,line);else o.lines.push(line); return{ok:true,line};
  },
  approveOpname(opnameId){
    const D0=this._ensure(this._D()); const o=D0.shopStockOpnames.find(x=>x&&x.id===opnameId); if(!o)return{ok:false,reason:'Opname tidak ditemukan'}; if(o.status==='APPROVED')return{ok:true,duplicate:true,opname:o};
    // S18-SHOP-02: loop adjustStock per baris dulu berhenti di tengah (produk dihapus / delta tak valid) dan menyisakan perubahan
    // sebagian dengan status tetap COUNTING. Validasi SEMUA baris lebih dulu (produk ada, delta finite); bila ada yang gagal
    // tidak ada perubahan apa pun dan status tetap COUNTING. Kontrak idempotency key 'opname:<id>:<productId>' tidak berubah.
    const _bad=this._arr(o.lines).filter(l=>l&&l.difference!==0&&(!this._arr(D0.products).some(p=>p&&p.id===l.productId)||!Number.isFinite(this._num(l.difference,NaN))));
    if(_bad.length)return{ok:false,reason:'Opname tidak dapat disetujui: produk tidak ditemukan / selisih tidak valid ('+_bad.map(l=>l.productId).join(', ')+'). Tidak ada perubahan stok.',invalidLines:_bad.map(l=>l.productId)};
    // R18: preflight di atas mencegah produk/selisih invalid, tetapi belum cukup untuk
    // kegagalan saat mutasi berjalan (mis. ledger writer melempar pada baris ke-2).
    // Simpan snapshot seluruh state yang disentuh agar approval multi-line benar-benar atomik.
    const productRefs=this._arr(D0.products).slice();
    const productStates=productRefs.map(p=>JSON.parse(JSON.stringify(p)));
    const snapshot={
      ledger:JSON.parse(JSON.stringify(this._arr(D0.shopInventoryLedger))),
      adjustments:JSON.parse(JSON.stringify(this._arr(D0.shopStockAdjustments))),
      audit:JSON.parse(JSON.stringify(this._arr(D0.shopAuditTrail))),
    };
    const rollback=()=>{
      productRefs.forEach((p,i)=>{Object.keys(p).forEach(k=>delete p[k]);Object.assign(p,productStates[i]);});
      if(!Array.isArray(D0.products))D0.products=[];
      D0.products.splice(0,D0.products.length,...productRefs);
      const restore=(key,values)=>{if(!Array.isArray(D0[key]))D0[key]=[];D0[key].splice(0,D0[key].length,...values);};
      restore('shopInventoryLedger',snapshot.ledger);
      restore('shopStockAdjustments',snapshot.adjustments);
      restore('shopAuditTrail',snapshot.audit);
    };
    const applied=[];
    try {
      for(const l of this._arr(o.lines)){
        if(l.difference===0)continue;
        const r=this.adjustStock(l.productId,l.difference,{reason:'Stock opname '+o.id,type:'OPNAME',refType:'opname',refId:o.id,idempotencyKey:'opname:'+o.id+':'+l.productId});
        if(!r||!r.ok){rollback();return r||{ok:false,reason:'Stock opname gagal'};}
        if(r.adjustment)applied.push(r.adjustment);
      }
      o.status='APPROVED'; o.approvedAt=this._now(); o.adjustments=applied;
      this._audit(D0,'OPNAME_APPROVE','opname',o.id,null,o,'Physical reconciliation');
      return{ok:true,opname:o};
    } catch(e) {
      rollback();
      return{ok:false,reason:e&&e.message?e.message:'Stock opname gagal; seluruh perubahan dibatalkan'};
    }
  },

  // S1938 — finance ↔ Shop reconciliation; never assumes an unrelated transaction is a Shop event.
  reconcileFinance(){
    const D0=this._D(), sales=this._arr(D0.cobek), purchases=this._arr(D0.purchaseOrders), tx=this._arr(D0.transactions);
    const saleRows=sales.map(s=>({id:s.id,linked:tx.some(t=>t&&t.cobekLinkId===s.id),txId:(tx.find(t=>t&&t.cobekLinkId===s.id)||{}).id||null}));
    const purchaseRows=purchases.map(p=>({id:p.id,linked:tx.some(t=>t&&t.shopPurchaseId===p.id),txIds:tx.filter(t=>t&&t.shopPurchaseId===p.id).map(t=>t.id)}));
    return{sales:saleRows,purchases:purchaseRows,unlinkedSales:saleRows.filter(x=>!x.linked).map(x=>x.id),unlinkedPurchases:purchaseRows.filter(x=>!x.linked&&purchases.length).map(x=>x.id),status:(saleRows.every(x=>x.linked)&&purchaseRows.every(x=>x.linked))?'PASS':'GAP'};
  },

  // S1939 — certification is evidence-based, never backfills history.
  certify(){
    const D0=this._ensure(this._D()); const products=this._arr(D0.products), ledger=this._arr(D0.shopInventoryLedger), sales=this._arr(D0.cobek), pos=this._arr(D0.purchaseOrders);
    const recon=typeof ShopInventoryLedger!=='undefined'?ShopInventoryLedger.reconcileAll(products):[];
    const tracked=products.filter(p=>ledger.some(l=>l&&l.productId===p.id)).length;
    const costComplete=sales.filter(Boolean).every(s=>this._arr(s.items).every(i=>this._num(i.unitCost,null)!==null&&this._num(i.cogs,null)!==null));
    const finance=this.reconcileFinance();
    let status='LEGACY_UNTRACKED';
    if(products.length&&tracked===products.length&&costComplete&&finance.status==='PASS'&&recon.every(r=>r.status==='PASS'))status='VERIFIED';
    else if(tracked>0||sales.length||pos.length)status='PARTIALLY_VERIFIED';
    if(recon.some(r=>r.status==='MISMATCH'))status='CONFLICT';
    return{status,cutoverRequired:products.some(p=>!ledger.some(l=>l&&l.productId===p.id)),ledgerCoverage:products.length?tracked/products.length:1,historicalCogsComplete:costComplete,finance,reconciliation:recon};
  },

  // S1940 — compact dashboard model; UI may render it without recomputing business rules.
  dashboard(){ const D0=this._ensure(this._D()); const cert=this.certify(); return{title:'Shop Professional SOT',certification:cert.status,ledger:{entries:D0.shopInventoryLedger.length},purchase:{orders:this._arr(D0.purchaseOrders).length},sales:{orders:this._arr(D0.cobek).length},cogs:{policy:(D0.shopCostPolicy||{}).method||'SNAPSHOT',complete:cert.historicalCogsComplete},reconciliation:{status:cert.finance.status,stock:cert.reconciliation.every(r=>r.status==='PASS')?'PASS':'GAP'},auditTrail:D0.shopAuditTrail.length,legacy:{cutoverRequired:cert.cutoverRequired}}; }
};
if(typeof window!=='undefined')window.ShopSotGovernance=ShopSotGovernance;
