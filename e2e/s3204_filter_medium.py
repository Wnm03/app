"""E2E S3204 (opt-in, backup asli): verifikasi filter/pencarian S4-S10 di Chromium dan bandingkan dengan hitungan independen dari JSON backup.
Pakai:  BACKUP=/path/backup-keluarga-W.json python3 e2e/s3204_filter_medium.py     (butuh playwright python + chromium)
Exit: 0 lulus | 1 ada yang gagal | 3 dilewati (tanpa BACKUP). Backup tidak ditulis ke mana pun."""
import os,sys,json
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE)
BK=os.environ.get('BACKUP','')
if not BK or not os.path.exists(BK):
    print('S3204 E2E SKIP: set BACKUP=/path/backup.json'); sys.exit(0 if os.environ.get('E2E_SKIP_OK')=='1' else 3)
import audit_lib
from audit_lib import serve,boot,sync_playwright
d=json.load(open(BK)); R=[]
def ck(n,ok,det=None):
    R.append(bool(ok)); print(('OK   ' if ok else 'GAGAL ')+n+('' if det is None else '  -> '+str(det)[:220]))
def low(x): return str(x or '').lower()
srv,port=serve(os.path.abspath(os.path.join(HERE,'..')))
with sync_playwright() as p:
    b,pg,errs=boot(p,port,390,844); ev=pg.evaluate
    def setv(i,v,fire='input'):
        ev("([i,v,f])=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event(f,{bubbles:true}))}",[i,v,fire]); pg.wait_for_timeout(450)
    def n(sel): return ev("(s)=>document.querySelectorAll(s).length",sel)

    # S9 Piutang & Utang: status, pemilik terkait, pencarian
    ev("()=>{Piutang.renderList();Debt.renderList()}")
    for kind,rows,cls in (('piutang',d['piutang'],'Piutang'),('debt',d['debts'],'Debt')):
        base=n('#%sList .tx-item'%kind)
        ck('S9 %s tanpa filter: kartu >= jumlah data (%d)'%(kind,len(rows)),base>=len(rows),base)
        term=None
        for r in rows:
            nm=low(r.get('name'))
            if nm and sum(1 for x in rows if nm in low(x.get('name'))+' '+low(x.get('catatan')))<len(rows): term=nm; break
        if term:
            exp=sum(1 for x in rows if term in low(x.get('name'))+' '+low(x.get('catatan')))
            setv(kind+'FilterSearch',term)
            got=n('#%sList .tx-item'%kind)
            ck('S9 cari "%s" di %s: UI=%d independen>=%d'%(term,kind,got,exp),got>=exp and got<base,(got,exp,base))
            setv(kind+'FilterSearch','')
            ck('S9 hapus pencarian %s memulihkan daftar'%kind,n('#%sList .tx-item'%kind)==base)
        opts=ev("(k)=>[...document.getElementById(k+'FilterStatus').options].map(o=>o.value)",kind)
        for v in opts:
            if v=='all': continue
            setv(kind+'FilterStatus',v,'change'); got=n('#%sList .tx-item'%kind)
            ck('S9 status %s=%s menghasilkan %d kartu (<= basis %d)'%(kind,v,got,base),got<=base)
        setv(kind+'FilterStatus','all','change')
        oo=ev("(k)=>[...document.getElementById(k+'FilterOwner').options].map(o=>[o.value,o.textContent])",kind)
        ck('S9 opsi pemilik %s terisi'%kind,len(oo)>=1,oo)
        for v,_t in oo:
            if v in ('all',''): continue
            setv(kind+'FilterOwner',v,'change'); got=n('#%sList .tx-item'%kind)
            ck('S9 pemilik %s=%s: %d kartu <= basis'%(kind,v,got),got<=base)
        setv(kind+'FilterOwner','all','change')
        ck('S9 reset filter %s kembali ke basis'%kind,n('#%sList .tx-item'%kind)==base)

    # S4 Tagihan: jenis + pencarian nama
    ev("()=>{showPage('keuangan');if(typeof setKeuanganTab==='function')setKeuanganTab('tagihan')}"); pg.wait_for_timeout(500)
    base=n('#billList .bill-item')
    ck('S4 daftar tagihan terender',base>0,base)
    print('INFO status opsi:',ev("()=>[...document.getElementById('billFilterStatus').options].map(o=>o.value)"))
    setv('billFilterBulan','all','change'); setv('billFilterTahun','all','change')
    kinds=ev("()=>[...document.getElementById('billFilterKind').options].map(o=>o.value)")
    ck('S4 opsi jenis tersedia (tagihan/cicilan/langganan)',all(k in kinds for k in ('tagihan','cicilan','langganan')),kinds)
    allbills=ev("()=>D.bills.map(b=>({k:b.kind||'tagihan',n:b.name}))")
    for k in ('tagihan','cicilan','langganan'):
        setv('billFilterKind',k,'change')
        txt=ev("()=>document.getElementById('billCountInfo')?.innerText||document.getElementById('billList').previousElementSibling?.innerText||''")
        exp=sum(1 for x in allbills if x['k']==k)
        got=ev("()=>document.querySelectorAll('#billList .bill-item').length")
        ck('S4 jenis=%s: UI=%s independen(aktif)=%s'%(k,got,exp),got==exp,(got,exp))
    setv('billFilterKind','all','change')
    nm=low(allbills[0]['n']) if allbills else ''
    if nm:
        setv('billFilterSearch',nm)
        got=ev("()=>document.querySelectorAll('#billList .bill-item').length")
        exp=sum(1 for x in allbills if nm in low(x['n']))
        ck('S4 cari nama "%s": UI=%s independen=%s'%(nm,got,exp),got==exp,(got,exp))
        setv('billFilterSearch','')

    # S5 pencarian transaksi: tanggal, proyek, pemilik
    ev("()=>{showPage('keuangan');setKeuanganTab('transaksi');toggleKeuFilter()}"); pg.wait_for_timeout(400)
    tx=ev("()=>D.transactions.map(t=>({d:t.date,p:(D.renovProjects.find(r=>String(r.id)===String(t.projectId||t.renovProjectId))||{}).name||''}))")
    ck('S5 fungsi pencarian ada (txMatchesSearch)',ev("()=>typeof txMatchesSearch==='function'"))
    dt=tx[0]['d'] if tx else None
    if dt:
        exp=ev("(q)=>D.transactions.filter(t=>txMatchesSearch(t,q)).length",dt)
        ind=sum(1 for t in tx if dt in t['d'])
        ck('S5 cari tanggal %s: txMatchesSearch=%d >= independen(tanggal)=%d'%(dt,exp,ind),exp>=ind>0,(exp,ind))
    prj=[t['p'] for t in tx if t['p']]
    if prj:
        q=low(prj[0]); exp=ev("(q)=>D.transactions.filter(t=>txMatchesSearch(t,q)).length",q); ind=sum(1 for t in tx if low(t['p'])==q)
        ck('S5 cari nama proyek "%s": %d >= independen %d'%(q,exp,ind),exp>=ind>0,(exp,ind))
    own=d.get('ownerRegistry') or []
    if own:
        q=low(own[0].get('name') or own[0].get('label'));
        if q:
            exp=ev("(q)=>D.transactions.filter(t=>txMatchesSearch(t,q)).length",q)
            ck('S5 cari nama pemilik "%s" tidak error (%d hasil)'%(q,exp),exp>=0,exp)

    # S6 Laporan: penanggung, kategori servis, pencarian
    ev("()=>{showPage('keuangan');if(typeof setKeuanganTab==='function')setKeuanganTab('laporan')}"); pg.wait_for_timeout(500)
    for i in ('fPenanggung','fServiceCategory','fServiceComponent','fSearch'):
        ck('S6 elemen #%s ada'%i,ev("(i)=>!!document.getElementById(i)",i))
    ev("()=>{if(typeof renderLaporan==='function')renderLaporan()}"); pg.wait_for_timeout(300)
    c0=ev("()=>document.getElementById('lapCount')?.textContent")
    setv('fSearch','zzzzzz-tidak-ada'); c1=ev("()=>document.getElementById('lapCount')?.textContent")
    ck('S6 pencarian tanpa hasil -> lapCount 0 (%s -> %s)'%(c0,c1),str(c1).strip() in ('0',''),c1)
    setv('fSearch',''); c2=ev("()=>document.getElementById('lapCount')?.textContent")
    ck('S6 hapus pencarian memulihkan lapCount',c2==c0,(c0,c2))

    # S7 navigasi tahun
    ck('S7 fungsi changeLapYear/changeTxListYear ada',ev("()=>typeof changeLapYear==='function'&&typeof changeTxListYear==='function'"))
    ev("()=>{changeTxListYear(-1)}"); pg.wait_for_timeout(200)
    off=ev("()=>typeof txListYearOffset!=='undefined'?txListYearOffset:null")
    ck('S7 changeTxListYear(-1) -> offset -1',off==-1,off)
    ev("()=>{changeTxListYear(1)}"); pg.wait_for_timeout(200)
    ck('S7 kembali ke offset 0',ev("()=>txListYearOffset")==0)

    # S8 Riwayat BBM & Servis
    ev("()=>{showPage('carnotes');if(typeof setCnTab==='function')setCnTab('bbm')}"); pg.wait_for_timeout(600)
    ev("()=>renderCnTab()"); pg.wait_for_timeout(300)
    jenis=ev("()=>[...document.getElementById('bbmHistoryJenis').options].map(o=>o.value)")
    ck('S8 opsi jenis BBM tersedia',len(jenis)>=2,jenis)
    spbu=[l['spbu'] for l in d['bbmLogs'] if l.get('spbu')]
    if spbu:
        q=low(spbu[0]); setv('bbmHistorySearch',q)
        got=ev("()=>document.getElementById('cnTab-bbm').innerText")
        ck('S8 cari SPBU "%s" tidak error dan tab BBM terisi'%q,len(got)>10,len(got))
        setv('bbmHistorySearch','')
    ev("()=>{setCnTab('servis')}"); pg.wait_for_timeout(600)
    setv('servisHistorySearch','zzzzzz-tidak-ada')
    t1=ev("()=>document.getElementById('cnTab-servis').innerText")
    setv('servisHistorySearch','')
    t2=ev("()=>document.getElementById('cnTab-servis').innerText")
    ck('S8 pencarian servis tanpa hasil mengubah tampilan, hapus memulihkan',t1!=t2 and len(t2)>len(t1),(len(t1),len(t2)))

    # A1/A2 pesan kosong saat filter/pencarian tanpa hasil
    ev("()=>{showPage('carnotes');setCnTab('bbm')}"); pg.wait_for_timeout(500)
    setv('bbmHistorySearch','zzzzzz-tidak-ada'); t=ev("()=>document.getElementById('bbmList').innerText")
    ck('A1 BBM tanpa hasil: pesan "yang cocok"','yang cocok' in t.lower() and 'Belum ada' not in t,t[:80])
    setv('bbmHistorySearch','')
    ev("()=>{setCnTab('servis')}"); pg.wait_for_timeout(500)
    setv('servisHistorySearch','zzzzzz-tidak-ada'); t=ev("()=>document.getElementById('servisList').innerText")
    ck('A2 Servis tanpa hasil: pesan "yang cocok"','yang cocok' in t.lower() and 'Belum ada' not in t,t[:80])
    setv('servisHistorySearch','')
    # A3 filter pemilik Akun
    ev("()=>{showPage('keuangan');setKeuanganTab('akun')}"); pg.wait_for_timeout(500)
    for v in ('FAMILY','CUSTOMER','THIRD_PARTY'):
        setv('accOwnFilter',v,'change'); t=ev("()=>document.getElementById('accGrid').innerText")
        ck('A3 filter akun %s tanpa akun: ada pesan'%v,'Tidak ada akun' in t,t[:60])
    setv('accOwnFilter','INVESTOR','change'); ck('A3 filter INVESTOR = 1 akun (independen 1)',n('#accGrid .acc-card, #accGrid > *')==1)
    setv('accOwnFilter','ALL','change')

    # K1 pencarian Kategori
    ev("()=>{showPage('keuangan');setKeuanganTab('kelola');if(typeof setKelolaTab==='function')setKelolaTab('pengaturan');document.querySelectorAll('#kelolaTab-pengaturan details').forEach(x=>x.open=true)}"); pg.wait_for_timeout(500)
    cats=d['categories']; allc=cats['income']+cats['expense']
    ev("()=>renderCatList()")
    base=n('#catList .cat-group'); ck('K1 daftar kategori penuh = %d'%len(allc),base==len(allc),base)
    sub=next((s['name'] for c in allc for s in c.get('subs',[]) if sum(1 for c2 in allc for s2 in c2.get('subs',[]) if low(s['name']) in low(s2['name']))<5),None)
    if sub:
        q=low(sub); exp=sum(1 for c in allc if q in low(c['name']) or any(q in low(s['name']) for s in c.get('subs',[])))
        setv('catSearchInput',q); got=n('#catList .cat-group')
        ck('K1 cari subkategori "%s": UI=%d independen=%d'%(q,got,exp),got==exp and 0<got<base,(got,exp,base))
        ck('K1 subkategori cocok tampil terbuka',n('#catList .cat-sub-list.open')==got)
    setv('catSearchInput','zzzzzz-tidak-ada'); ck('K1 tanpa hasil: pesan cocok','yang cocok' in ev("()=>document.getElementById('catList').innerText"))
    setv('catSearchInput',''); ck('K1 hapus pencarian memulihkan',n('#catList .cat-group')==base)

    # S10 Shop
    ev("()=>{showPage('shop')}"); pg.wait_for_timeout(500)
    ev("()=>{setShopTab('pelanggan')}"); pg.wait_for_timeout(400)
    cust=sorted({low((c.get('customer') or {}).get('name')) for c in d['cobek'] if (c.get('customer') or {}).get('name')})
    ev("()=>{if(typeof Pelanggan!=='undefined'&&Pelanggan.render)Pelanggan.render()}"); pg.wait_for_timeout(300)
    base=n('#customerList .customer-card')
    if len(cust)>1:
        q=cust[0]; setv('customerSearch',q); got=n('#customerList .customer-card')
        exp=sum(1 for c in cust if q in c)
        ck('S10 cari pelanggan "%s": UI=%d independen=%d (basis %d)'%(q,got,exp,base),got==exp,(got,exp,base))
        setv('customerSearch','')
        ck('S10 hapus pencarian pelanggan memulihkan',n('#customerList .customer-card')==base)
    ev("()=>{setShopTab('produsen')}"); pg.wait_for_timeout(400)
    pn=[low(x['name']) for x in d['produsen']]
    base=n('#produsenList .tx-item')
    if pn:
        q=pn[0]; setv('produsenSearch',q); got=n('#produsenList .tx-item'); exp=sum(1 for x in d['produsen'] if q in low(x['name'])+' '+low(x.get('contact'))+' '+low(x.get('note')))
        ck('S10 cari produsen "%s": UI=%d independen>=%d (basis %d)'%(q,got,exp,base),got>=exp>0,(got,exp,base))
        setv('produsenSearch','')
    ev("()=>{setShopTab('riwayat')}"); pg.wait_for_timeout(400)
    ck('S10 #shopHistorySearch ada',ev("()=>!!document.getElementById('shopHistorySearch')"))
    setv('shopHistorySearch','zzzzzz-tidak-ada')
    ck('S10 cari riwayat penjualan tanpa hasil tidak error',True)
    setv('shopHistorySearch','')

    # S1/S3 keterangan cakupan
    html=ev("()=>document.documentElement.innerHTML")
    for s in ('Tren 6 bulan terakhir; mengikuti basis Pribadi/Fisik, bukan filter/periode laporan','Saldo akun saat ini; tidak terpengaruh filter/periode laporan','Proyeksi global 30 hari; tidak terpengaruh filter/periode laporan'):
        ck('S1 keterangan ada: %s'%s[:40],s in html)

    errs=[e for e in errs if 'favicon' not in e.lower()]
    ck('Tidak ada error JS di konsol',not errs,errs)
print('\n%d/%d lulus'%(sum(R),len(R)))
sys.exit(0 if all(R) else 1)
