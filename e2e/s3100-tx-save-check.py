import os,sys,json; sys.path.insert(0,os.path.dirname(__file__))
from audit_lib import *
srv,port=serve(sys.argv[1])
def setv(pg,id,v):
    pg.evaluate("([i,v])=>{const e=document.getElementById(i);e.value=v;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));}",[id,v])
with sync_playwright() as p:
    b,pg,errs=boot(p,port,390,844)
    n0=pg.evaluate("[D.transactions.length,D.servisLogs.length]")
    pg.evaluate("()=>openTxModal('expense')"); pg.wait_for_timeout(300)
    setv(pg,'txCat','Vario 125'); setv(pg,'txSubCat','Sparepart'); pg.evaluate("updateTxVehiclePanels()")
    pg.evaluate("()=>{['txAddStock','txSyncServis'].forEach(id=>{const e=document.getElementById(id);e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))})}"); pg.wait_for_timeout(400)
    # pick an in-stock existing part
    pg.evaluate("()=>{const s=document.getElementById('txStockItem');const i=[...s.options].findIndex(o=>/stok [1-9]/.test(o.text));s.selectedIndex=i;s.dispatchEvent(new Event('change',{bubbles:true}))}"); pg.wait_for_timeout(500)
    partTxt=pg.evaluate("document.getElementById('txStockItem').selectedOptions[0].text")
    setv(pg,'txAmt','45000'); setv(pg,'txStockQty','1')
    pg.wait_for_timeout(500)
    st=pg.evaluate("""()=>({ph:document.getElementById('txServisItem').placeholder, km:document.getElementById('txServisKm').placeholder,
      chip:!!document.getElementById('txVehChip-servis'), vehHidden:document.getElementById('txServisVehicle').closest('.fg').classList.contains('tx-veh-collapsed'),
      vehVal:document.getElementById('txServisVehicle').value, item:document.getElementById('txServisItem').value})""")
    print('part:',partTxt); print('UI state before save:',st)
    pg.screenshot(path='shots_after/e2e_before_save.png')
    pg.evaluate("document.querySelector('#txModal [data-action=saveTx]').click()"); pg.wait_for_timeout(1500)
    n1=pg.evaluate("[D.transactions.length,D.servisLogs.length]")
    last=pg.evaluate("D.servisLogs[D.servisLogs.length-1]"); tx=pg.evaluate("D.transactions[D.transactions.length-1]")
    print('counts',n0,'->',n1)
    print('servis log:',{k:last.get(k) for k in ('vehicleId','item','km','usedPartId','usedPartQty','cost')} if last else None)
    print('tx:',{k:tx.get(k) for k in ('amount','category','subcategory','partStockId','partStockQty','servisLinkId','vehicleId')})
    print('toast:',pg.evaluate("(document.querySelector('.toast,#toast')||{}).innerText"))
    # chip "Ganti" test
    pg.evaluate("()=>openTxModal('expense')"); pg.wait_for_timeout(300)
    setv(pg,'txCat','Vario 125'); setv(pg,'txSubCat','bensin'); pg.evaluate("updateTxVehiclePanels()")
    pg.evaluate("()=>{const e=document.getElementById('txSyncBbm');e.checked=true;e.dispatchEvent(new Event('change',{bubbles:true}))}"); pg.wait_for_timeout(500)
    print('bbm chip',pg.evaluate("document.getElementById('txVehChip-bbm')&&document.getElementById('txVehChip-bbm').innerText"))
    pg.evaluate("document.querySelector('#txVehChip-bbm button').click()"); pg.wait_for_timeout(300)
    print('after Ganti: select visible',pg.evaluate("!!document.getElementById('txBbmVehicle').offsetParent"),'chip gone',pg.evaluate("!document.getElementById('txVehChip-bbm')"))
    # category w/o vehicle context: Transport > Bensin
    setv(pg,'txCat','Transport'); setv(pg,'txSubCat','Bensin'); pg.evaluate("updateTxVehiclePanels()"); pg.wait_for_timeout(500)
    print('Transport>Bensin: select visible',pg.evaluate("!!document.getElementById('txBbmVehicle').offsetParent"),'chip',pg.evaluate("!!document.getElementById('txVehChip-bbm')"))
    print('errs',[e for e in errs if 'TUNNEL' not in e])
    b.close()
