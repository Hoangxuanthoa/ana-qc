import base64, json, time, sys
from playwright.sync_api import sync_playwright
cfg=base64.b64encode(json.dumps({"api":"http://localhost:8787/api","key":"K1"}).encode()).decode()
shots=[]
def snap(p,name): p.screenshot(path=f'shot_{name}.png'); shots.append(name)
with sync_playwright() as pw:
    b=pw.chromium.launch(args=['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--use-file-for-fake-video-capture=cam.y4m'])
    ctx=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True,permissions=['camera'])
    p=ctx.new_page(); logs=[]
    p.on('console',lambda m: logs.append(f'{m.type}: {m.text}'))
    p.on('pageerror',lambda e: logs.append(f'PAGEERROR {e}'))
    p.goto(f'http://localhost:8787/#cfg={cfg}'); p.wait_for_timeout(1200)
    snap(p,'01_login')
    p.click('[data-user="Mr. Hong"]'); p.wait_for_timeout(500)
    p.click('#newF'); p.wait_for_timeout(400)
    p.fill('[data-f=customer]','tky'); p.dispatch_event('[data-f=customer]','change'); p.fill('[data-f=orderNo]','ANA-2612'); p.dispatch_event('[data-f=orderNo]','change')
    p.fill('[data-f=pi]','PI-0451'); p.dispatch_event('[data-f=pi]','change')
    p.fill('[data-f=totalQty]','1200'); p.dispatch_event('[data-f=totalQty]','change')
    p.fill('[data-f=packedPct]','85'); p.dispatch_event('[data-f=packedPct]','change')
    snap(p,'02_insp')
    p.click('#addItem'); p.wait_for_timeout(300)
    p.fill('#fItem','HDM-BSK-30'); p.fill('#fDesc','Giỏ cói tròn D30 quai mây'); p.fill('#fQty','600'); p.dispatch_event('#fQty','input'); p.fill('#fSC','8')
    p.fill('#fNcc','Xuong may Ninh Binh'); p.fill('#fCS','52x52x40')
    snap(p,'03_item')
    p.click('#fSave'); p.wait_for_timeout(2000)
    snap(p,'04_capture')
    sh='.cap [data-a=shoot]'
    for i in range(2): p.click(sh); p.wait_for_timeout(350)
    p.click('.cap [data-a=next]'); p.wait_for_timeout(300)
    for i in range(4): p.click(sh); p.wait_for_timeout(350)
    p.wait_for_timeout(900)
    snap(p,'05_after_carton')
    # defect
    p.click('.cap .chip.def'); p.wait_for_timeout(300)
    p.click(sh); p.wait_for_timeout(700)
    snap(p,'06_picker')
    p.fill('#dq','dan'); p.wait_for_timeout(200)
    p.click('#dl [data-code=L03]'); p.wait_for_timeout(300)
    p.click('.cap [data-a=qp]'); p.click('.cap [data-a=qp]'); p.wait_for_timeout(200)
    p.click(sh); p.wait_for_timeout(500)
    snap(p,'07_defect')
    p.click('.cap [data-a=newdef]'); p.click(sh); p.wait_for_timeout(600)
    p.click('#dl [data-code=L01]'); p.wait_for_timeout(400)
    p.click('.cap [data-a=close]'); p.wait_for_timeout(1500)
    snap(p,'08_insp_after')
    p.click('#fin'); p.wait_for_timeout(500)
    p.fill('#rem','Hàng đẹp, đóng gói đúng quy cách. Một số sản phẩm đan lỏng cần sửa trước khi xuất.'); p.dispatch_event('#rem','change')
    p.wait_for_timeout(300)
    snap(p,'09_finish')
    p.click('[data-lang=en]'); p.wait_for_timeout(6000)
    snap(p,'10_report')
    # export PDFs to disk
    for lang in ('en','vi'):
        b64=p.evaluate("""async (lang)=>{const {st,DB}=window.QC_APP;const ph=(await DB.photosOf(st.insp.id)).filter(x=>!x.deleted&&x.blob);
          const bl=await window.QC_REPORT.build(st.insp,ph,lang,JSON.parse(localStorage.getItem('anaqc.masters')));
          return await new Promise(r=>{const f=new FileReader();f.onload=()=>r(f.result.split(',')[1]);f.readAsDataURL(bl)})}""",lang)
        open(f'report_{lang}.pdf','wb').write(base64.b64decode(b64))
    p.wait_for_timeout(3000)
    p.click('.scrim [data-x]') if p.query_selector('.scrim [data-x]') else None
    p.click('#back'); p.wait_for_timeout(300); p.click('#back'); p.wait_for_timeout(800)
    snap(p,'11_home')
    print('\n'.join(logs[-30:]))
    b.close()
