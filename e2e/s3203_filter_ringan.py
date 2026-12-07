"""E2E S3203 (opt-in, backup asli): verifikasi R1-R8 di Chromium dan bandingkan dengan hitungan independen dari JSON backup.
Pakai:  BACKUP=/path/backup-keluarga-W.json python3 e2e/s3203_filter_ringan.py     (butuh playwright python + chromium)
Exit: 0 lulus | 1 ada yang gagal | 3 dilewati (tanpa BACKUP). Backup tidak ditulis ke mana pun. Invarian dihitung dari isi backup."""
import os,sys,json,collections
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
BK=os.environ.get('BACKUP','')
if not BK or not os.path.exists(BK):
    print('S3203 E2E SKIP: set BACKUP=/path/backup.json'); sys.exit(0 if os.environ.get('E2E_SKIP_OK')=='1' else 3)
from audit_lib import serve,boot,sync_playwright
d=json.load(open(BK)); R=[]
def ck(n,ok,det=None):
    R.append(bool(ok)); print(('OK   ' if ok else 'GAGAL ')+n+('' if det is None else '  -> '+str(det)[:200]))
srv,port=serve(os.path.abspath(os.path.join(HERE,'..')))
with sync_playwright() as p:
    b,pg,errs=boot(p,port,390,844); ev=pg.evaluate
    # R1: penanggung. Invarian: self+titipan+milik_lain+null == total; SELF eksplisit tidak jatuh ke titipan.
    r=ev("""()=>{const c={self:0,titipan:0,milik_lain:0,nul:0};D.transactions.forEach(t=>{const k=txPenanggungKind(t);if(k===null)c.nul++;else c[k]++;});
      const eksSelf=D.transactions.filter(t=>t.type==='expense'&&t.deductionOwnerId==='SELF');
      return {c,total:D.transactions.length,eksSelf:eksSelf.length,eksSelfTitipan:eksSelf.filter(t=>txPenanggungKind(t)!=='self').length,
              fSelf:D.transactions.filter(t=>txMatchesFilters(t,{penanggung:'self'})).length,fTit:D.transactions.filter(t=>txMatchesFilters(t,{penanggung:'titipan'})).length}}""")
    exp=[t for t in d['transactions'] if t['type']=='expense']
    ck('R1 tidak ada pengeluaran penanggung SELF eksplisit yang masuk Titipan',r['eksSelfTitipan']==0,r)
    ck('R1 self+titipan+milik_lain = jumlah pengeluaran',r['c']['self']+r['c']['titipan']+r['c']['milik_lain']==len(exp),(r['c'],len(exp)))
    ck('R1 filter self == hitungan kind self',r['fSelf']==r['c']['self'] and r['fTit']==r['c']['titipan'])
    if os.environ.get('E2E_GOLDEN_1309')=='1': ck('R1 angka emas backup 6 Des 2026: self=1030, titipan=8',r['fSelf']==1030 and r['fTit']==8,r)
    # R2
    ck('R2 hub: cari "investasi" menemukan aset-investasi',ev("()=>dashHubSearchFeatures('investasi',FEATURE_REGISTRY).some(x=>x.key==='aset-investasi')"))
    # R3/R4
    ev("()=>{showPage('aset');setAsetTab('buku')}"); pg.wait_for_timeout(400)
    ops=ev("()=>[...document.querySelectorAll('#assetOwnFilter option')].map(o=>o.textContent)")
    ck('R3 label pemilik ramah',ops==['Semua','Milik sendiri','Investor','Pelanggan','Keluarga','Pihak ketiga'],ops)
    tipe=collections.Counter((a.get('ownership') or 'SELF') for a in d['assets'] if not a.get('_migratedToInvestmentId'))
    kosong=[v for v in ['INVESTOR','CUSTOMER','FAMILY','THIRD_PARTY'] if tipe.get(v,0)==0]
    for v in kosong:
        t=ev("(v)=>{document.getElementById('assetOwnFilter').value=v;Aset.renderList();const e=document.querySelector('#assetList .empty');return e?e.innerText:null}",v)
        ck('R4 filter %s tanpa aset -> pesan 🔍 "Tidak ada aset"'%v,t and 'Tidak ada aset' in t and '📋' not in t,t)
    ev("()=>{document.getElementById('assetOwnFilter').value='ALL';Aset.renderList()}")
    # R5-R7
    ev("()=>{showPage('keuangan');setKeuanganTab('transaksi');toggleKeuFilter()}"); pg.wait_for_timeout(300)
    ph=ev("()=>document.getElementById('kfSearch').placeholder").lower()
    ck('R6 placeholder menyebut kategori/akun/nominal',all(w in ph for w in ['catatan','kategori','akun','nominal']),ph)
    cats=ev("()=>[...document.querySelectorAll('#kfServiceCategory option')].map(o=>o.value+'|'+o.textContent)")
    ck('R5 label kategori servis ramah (bukan ID)',all(c.split('|')[0]=='semua' or c.split('|')[0]!=c.split('|')[1] for c in cats),cats[:4])
    sl={l['id']:l for l in d['servisLogs']}; cnt=collections.Counter(); cc=collections.Counter()
    for t in d['transactions']:
        l=sl.get(t.get('servisLinkId'))
        if l:
            cnt[l.get('masterCategoryId')]+=1
            for it in {x.get('itemId') for x in (l.get('checklist') or []) if x}: cc[(l.get('masterCategoryId'),it)]+=1
    for c,n in cnt.items():
        u=ev("(c)=>{document.getElementById('kfServiceCategory').value=c;onKfServiceCategoryChange();return D.transactions.filter(t=>txMatchesFilters(t,getKeuFilters())).length}",c)
        ck('R5 filter kategori servis %s: UI=%d independen=%d'%(c,u,n),u==n)
    bad=0; tak=[]
    for (c,it),n in cc.items():
        u=ev("([c,it])=>{document.getElementById('kfServiceCategory').value=c;onKfServiceCategoryChange();const s=document.getElementById('kfServiceComponent');if(![...s.options].some(o=>o.value===it))return -1;s.value=it;return D.transactions.filter(t=>txMatchesFilters(t,getKeuFilters())).length}",[c,it])
        if u==-1: tak.append((c,it))   # data: log servis berkategori X tapi komponennya milik kategori lain (tidak ada di dropdown X)
        elif u!=n: bad+=1
    ck('R5 filter komponen servis: %d kombinasi kategori+komponen cocok dgn independen'%(len(cc)-len(tak)),bad==0,bad)
    if tak: print('INFO R5 data backup: komponen tidak ada di katalog kategorinya (tidak bisa dipilih di dropdown komponen):',tak)
    ev("()=>resetKeuFilter()")
    ada=sorted({t.get('category') for t in d['transactions'] if t.get('category')}-{c['name'] for k in ('income','expense') for c in d['categories'].get(k,[])})
    opts=ev("()=>[...document.querySelectorAll('#kfKat option')].map(o=>o.value)")
    ck('R7 kategori di luar D.categories ada di dropdown: %s'%ada,all(a in opts for a in ada),opts[-4:])
    for a in ada:
        n=sum(1 for t in d['transactions'] if t.get('category')==a)
        u=ev("(a)=>{const s=document.getElementById('kfKat');s.value=a;onKfKatChange();return D.transactions.filter(t=>txMatchesFilters(t,getKeuFilters())).length}",a)
        ck('R7 filter kategori %s: UI=%d independen=%d'%(a,u,n),u==n)
    ev("()=>resetKeuFilter()")
    # R8
    ev("()=>{setKeuanganTab('tagihan')}"); pg.wait_for_timeout(400)
    allb=d['bills']+d['billsArchive']; n0=sum(1 for x in allb if not x.get('category'))
    o=ev("()=>[...document.querySelectorAll('#billFilterKategori option')].map(x=>x.value)")
    ck('R8 opsi __none ada iff ada tagihan tanpa kategori (%d)'%n0,('__none' in o)==(n0>0),o)
    if n0:
        txt=ev("""()=>{const g=id=>document.getElementById(id);g('billFilterStatus').value='all';g('billFilterBulan').value='all';g('billFilterTahun').value='all';g('billFilterKategori').value='__none';applyBillFilter();return g('billFilterCount').textContent}""")
        ck('R8 "Tanpa kategori" menampilkan %d tagihan'%n0,('Menampilkan %d dari'%n0) in txt,txt)
    ck('Tidak ada error JS di konsol',len(errs)==0,errs[:3])
    b.close()
print('\n%d/%d lulus'%(sum(R),len(R))); sys.exit(0 if all(R) else 1)
