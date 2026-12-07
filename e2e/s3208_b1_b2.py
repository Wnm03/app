"""E2E S3208 (opt-in, backup asli): B1 ringkasan filter Keuangan + B2 filter Laporan Shop, dibandingkan hitungan independen dari JSON.
Pakai:  BACKUP=/path/backup.json python3 e2e/s3208_b1_b2.py     Exit: 0 lulus | 1 gagal | 3 dilewati."""
import os,sys,json,re
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
BK=os.environ.get('BACKUP','')
if not BK or not os.path.exists(BK):
    print('S3208 E2E SKIP: set BACKUP=/path/backup.json'); sys.exit(0 if os.environ.get('E2E_SKIP_OK')=='1' else 3)
import audit_lib
audit_lib.BACKUP=BK
from audit_lib import serve,boot,sync_playwright
d=json.load(open(BK)); R=[]
def ck(n,ok,det=None):
    R.append(bool(ok)); print(('OK   ' if ok else 'GAGAL ')+n+('' if det is None else '  -> '+str(det)[:240]))
srv,port=serve(os.path.abspath(os.path.join(HERE,'..')))
with sync_playwright() as p:
    b,pg,errs=boot(p,port,390,844); ev=pg.evaluate
    def setv(i,v,fire='change'):
        ev("([i,v,f])=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event(f,{bubbles:true}))}",[i,v,fire]); pg.wait_for_timeout(500)
    def txt(i): return ev("(i)=>{const e=document.getElementById(i);return e&&e.style.display!=='none'?e.textContent:''}",i)
    # ---- B1
    ev("()=>{showPage('keuangan');setKeuanganTab('transaksi');toggleKeuFilter();setTxListPeriode&&setTxListPeriode('selamanya')}") if False else None
    ev("()=>{showPage('keuangan');setKeuanganTab('transaksi');toggleKeuFilter()}"); pg.wait_for_timeout(400)
    ev("()=>{const c=[...document.querySelectorAll('#keuanganTab-transaksi .chip-btn,#page-keuangan .chip-btn')].find(b=>/selamanya/i.test(b.textContent));if(c)c.click()}"); pg.wait_for_timeout(500)
    ck('B1 tanpa filter -> tidak ada ringkasan',txt('allTxPenanggungSummary')=='',txt('allTxPenanggungSummary'))
    cats=sorted({t['category'] for t in d['transactions'] if t['type']=='expense'})
    kat=max(cats,key=lambda c:sum(1 for t in d['transactions'] if t['category']==c))
    rows=[t for t in d['transactions'] if t['category']==kat]
    setv('kfKat',kat)
    s=txt('allTxPenanggungSummary')
    exp_n=len(rows); exp_out=sum(t['amount'] for t in rows if t['type']=='expense')
    ck('B1 filter kategori "%s": jumlah di ringkasan == independen (%d)'%(kat,exp_n),s.startswith('%d transaksi'%exp_n),s)
    digits=re.sub(r'\D','',s.split('Keluar')[1].split('·')[0].split('(')[0]) if 'Keluar' in s else ''
    ck('B1 total Keluar == independen (%d)'%exp_out,digits==str(int(exp_out)),(digits,exp_out))
    setv('kfKat','semua')
    setv('kfSearch','zzzz-tidak-ada','input')
    ck('B1 pencarian tanpa hasil -> "0 transaksi cocok"','0 transaksi cocok' in txt('allTxPenanggungSummary'),txt('allTxPenanggungSummary'))
    setv('kfSearch','','input')
    ck('B1 hapus filter -> ringkasan hilang',txt('allTxPenanggungSummary')=='')
    # ---- B2
    ev("()=>{showPage('shop');setShopTab('laporan',document.querySelectorAll('#page-shop .cn-tab')[6])}"); pg.wait_for_timeout(600)
    self_tx=[t for t in d['cobek'] if (t.get('ownership') or 'SELF').upper()=='SELF']
    ck('B2 KPI awal Transaksi == jumlah transaksi SELF',ev("()=>document.getElementById('lapTrip').textContent")==str(len(self_tx)),(ev("()=>document.getElementById('lapTrip').textContent"),len(self_tx)))
    opts=ev("()=>['lapFilterCustomer','lapFilterProduk','lapFilterKategori'].map(i=>document.getElementById(i).options.length)")
    ck('B2 opsi filter terisi (pelanggan/produk/kategori)',all(o>1 for o in opts),opts)
    # kategori: pilih kategori dengan item terbanyak
    kmap={p_['id']:p_.get('kategoriId') for p_ in d['products']}
    kc={}
    for t in self_tx:
        for it in t['items']:
            k=kmap.get(it.get('productId'))
            if k: kc[k]=kc.get(k,0)+1
    k=max(kc,key=kc.get)
    ex_tx=sum(1 for t in self_tx if any(kmap.get(it.get('productId'))==k for it in t['items']))
    ex_om=sum((it.get('lineTotal') or it['harga']*it['qty']) for t in self_tx for it in t['items'] if kmap.get(it.get('productId'))==k)
    setv('lapFilterKategori',k)
    g_tx=ev("()=>document.getElementById('lapTrip').textContent"); g_om=re.sub(r'\D','',ev("()=>document.getElementById('lapOmzet').textContent"))
    ck('B2 kategori %s: Transaksi == %d'%(k,ex_tx),g_tx==str(ex_tx),g_tx)
    ck('B2 kategori: Omzet == Σ lineTotal item (%d)'%ex_om,g_om==str(int(ex_om)),g_om)
    ck('B2 catatan filter tampil',bool(txt('lapFilterNote')),txt('lapFilterNote'))
    ev("()=>resetLaporanShopFilter()"); pg.wait_for_timeout(400)
    ck('B2 reset -> KPI kembali',ev("()=>document.getElementById('lapTrip').textContent")==str(len(self_tx)))
    cs={}
    for t in self_tx:
        nm=(t.get('customer') or {}).get('name','').strip().lower()
        if nm: cs[nm]=cs.get(nm,0)+1
    nm=max(cs,key=cs.get)
    val=ev("(n)=>[...document.getElementById('lapFilterCustomer').options].find(o=>o.textContent.trim().toLowerCase()===n)?.value",nm)
    setv('lapFilterCustomer',val)
    ck('B2 pelanggan "%s": Transaksi == %d'%(nm,cs[nm]),ev("()=>document.getElementById('lapTrip').textContent")==str(cs[nm]),ev("()=>document.getElementById('lapTrip').textContent"))
    # ---- B3 (SelectSearch Subkategori) & B4 (cari Buku Aset)
    ev("()=>{showPage('keuangan');setKeuanganTab('kelola');setKelolaTab('transaksi')}"); pg.wait_for_timeout(500)
    ev("()=>{const p=document.getElementById('keuFilterPanel');if(getComputedStyle(p).display==='none')toggleKeuFilter()}"); pg.wait_for_timeout(400)
    nsub=ev("()=>document.getElementById('kfSub').options.length")
    pg.click('#kfSub'); pg.wait_for_timeout(500)
    ck('B3 panel cari Subkategori terbuka (opsi=%d)'%nsub,ev("()=>!!document.querySelector('.ss-panel')"))
    pg.keyboard.type('bensin'); pg.wait_for_timeout(300)
    hit=ev("()=>[...document.querySelectorAll('.ss-panel [role=option]')].map(e=>e.textContent.toLowerCase())")
    ck('B3 ketik "bensin" -> hanya opsi yang cocok',hit and all('bensin' in h for h in hit) and len(hit)<nsub,hit[:5])
    pg.keyboard.press('Escape'); pg.wait_for_timeout(200)
    ev("()=>{showPage('aset');setAsetTab('buku')}"); pg.wait_for_timeout(500)
    nA=ev("()=>document.querySelectorAll('#assetList .tx-item, #assetList tbody tr').length")
    setv('assetSearch','zzzz-tidak-ada','input')
    ck('B4 cari tanpa hasil -> pesan "Tidak ada aset yang cocok"','cocok' in ev("()=>document.querySelector('#assetList .empty')?.innerText||''"))
    nm=[a for a in d['assets'] if not a.get('_migratedToInvestmentId')][0]['name']
    setv('assetSearch',nm[:4].upper(),'input')
    exp=sum(1 for a in d['assets'] if not a.get('_migratedToInvestmentId') and nm[:4].lower() in ' '.join(str(a.get(k) or '') for k in ('name','jenis','lokasi','note','catatan')).lower())
    tot=sum(1 for a in d['assets'] if not a.get('_migratedToInvestmentId')); extra=nA-tot  # banner migrasi investasi ikut terhitung selector
    got=ev("()=>document.querySelectorAll('#assetList .tx-item, #assetList tbody tr').length")-extra
    ck('B4 cari "%s" (case-insensitive): %d baris == independen %d'%(nm[:4],got,exp),got==exp and got>=1,(got,exp))
    setv('assetSearch','','input')
    ck('B4 hapus pencarian memulihkan daftar',ev("()=>document.querySelectorAll('#assetList .tx-item, #assetList tbody tr').length")==nA,nA)
    ck('B3/B4 tanpa error JS/konsol',not errs,errs[:3])
    ck('B2 tanpa error JS/konsol',not errs,errs[:3])
    b.close()
srv.shutdown() if hasattr(srv,'shutdown') else None
print('S3208 E2E: %d/%d'%(sum(R),len(R))); sys.exit(0 if all(R) else 1)
