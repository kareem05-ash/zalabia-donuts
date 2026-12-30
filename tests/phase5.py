# Run from the project root: python3 tests/phase5.py  (needs node and Playwright with Chromium)
import json, subprocess, threading, functools, http.server
from playwright.sync_api import sync_playwright

# Runs the real Code.gs and Setup.gs against a mocked spreadsheet.
NODE = r'''const fs=require('fs');const src=fs.readFileSync('apps-script/Code.gs','utf8')+fs.readFileSync('apps-script/Setup.gs','utf8');
const api=new Function('SpreadsheetApp','PropertiesService',src+';return {SEED,buildMenu}');let tabs;
const s=api({openById:()=>({getSheetByName:n=>({getDataRange:()=>({getValues:()=>tabs[n].map(r=>[...r])})})})},{getScriptProperties:()=>({getProperty:()=>'x'})});
const fresh=()=>tabs=JSON.parse(JSON.stringify(s.SEED));fresh();const good=s.buildMenu();
tabs.Products.push([...tabs.Products[1]]);tabs.Products[2][0]='';tabs.Products[3][2]='';tabs.Products[4][4]='yes';tabs.Prices.find(r=>r[1]=='zal-caramel')[3]=-1;
console.log(JSON.stringify({good,bad:s.buildMenu()}));'''
out = json.loads(subprocess.check_output(['node', '-e', NODE]))
good, bad = out['good'], out['bad']
results = []
def check(name, ok): results.append(ok); print('PASS' if ok else 'FAIL', name)
check('API: 51 products, 118 prices, no issues', len(good['products']) == 51 and sum(len(p['prices']) for p in good['products']) == 118 and not good['issues'])
check('API: duplicate, missing ID/name, bad flag and price are skipped', len(bad['products']) == 46 and len(bad['issues']) == 6)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory='public'))
threading.Thread(target=server.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{server.server_port}'
state = {'body': json.dumps({'ok': True, 'data': good})}
import re
config = re.sub(r"MENU_API = '.*'", "MENU_API = '/api'", open('public/assets/js/shared/config.js').read())
def api(route):
    if state['body'] is None: route.abort()
    else: route.fulfill(body=state['body'], content_type='application/json')
def card(page, name): return page.locator('.card', has=page.get_by_role('heading', name=name, exact=True)).first

with sync_playwright() as p:
    browser = p.chromium.launch()
    for width in (375, 1280):
        state['body'] = json.dumps({'ok': True, 'data': good})
        page = browser.new_page(viewport={'width': width, 'height': 800})
        errors = []; page.on('pageerror', lambda e: errors.append(str(e)))
        page.route('**/assets/js/shared/config.js', lambda r: r.fulfill(body=config, content_type='text/javascript'))
        page.route('**/api?*', api)
        page.clock.install()
        page.goto(base); page.wait_for_selector('.card')
        check(f'{width}: loads 51 products, Arabic RTL', page.locator('.card').count() == 51 and page.evaluate('document.documentElement.dir') == 'rtl')
        card(page, 'أوريو').locator('.add').click()
        changed = json.loads(json.dumps(good)); oreo = next(x for x in changed['products'] if x['id'] == 'waf-oreo'); oreo['prices'][0]['price'] = 77
        next(x for x in changed['products'] if x['id'] == 'waf-lotus')['available'] = False
        state['body'] = json.dumps({'ok': True, 'data': changed})
        page.clock.run_for(300_500); page.wait_for_timeout(300)
        check(f'{width}: 5-minute refresh updates price and cart', '77' in card(page, 'أوريو').inner_text() and '77' in page.locator('#cartBar').inner_text())
        check(f'{width}: unavailable product is marked', page.locator('.card.off').count() == 1)
        opened = page.evaluate("async()=>{const C=await import('/assets/js/public/cart.js');const W=await import('/assets/js/public/whatsapp.js');const M=await import('/assets/js/public/menu.js');const m=M.cachedMenu().menu;return W.buildMessage(C.resolve(m),m,'ar',{method:'pickup',name:'x',notes:'',address:'',coords:null})}")
        check(f'{width}: WhatsApp message uses the API price', '77' in opened)
        for label, body in (('API down', None), ('malformed JSON', '{oops'), ('incomplete response', '{"ok":true,"data":{}}')):
            state['body'] = body; page.reload(); page.wait_for_selector('#bannerRetry:visible')
            check(f'{width}: {label} keeps cached menu with warning', page.locator('.card').count() == 51 and '77' in card(page, 'أوريو').inner_text())
        page.locator('#lang').click()
        check(f'{width}: English LTR', page.evaluate('document.documentElement.dir') == 'ltr' and 'Oreo' in page.locator('#sections').inner_text())
        check(f'{width}: no sideways scroll', page.evaluate('document.documentElement.scrollWidth<=innerWidth'))
        page.evaluate('localStorage.clear()'); state['body'] = None; page.reload(); page.wait_for_selector('.status button')
        check(f'{width}: no cache shows error and retry, no prices', page.locator('.card').count() == 0)
        state['body'] = json.dumps({'ok': True, 'data': good}); page.locator('.status button').click(); page.wait_for_selector('.card')
        check(f'{width}: retry recovers', page.locator('.card').count() == 51)
        check(f'{width}: no uncaught JavaScript errors', not errors); page.close()
    browser.close()
server.shutdown()
print(f'{sum(results)}/{len(results)} passed')
