// Actual React components with local navigation fixtures. No accounts or provider calls.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), http = require('node:http');
const { spawn, spawnSync } = require('node:child_process'), assert = require('node:assert/strict'), ts = require('typescript'), WebSocket = require('ws');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'gigway-marketplace-part1-'));
const css = path.join(out, 'style.css');
const compiled = spawnSync(process.execPath, ['node_modules/tailwindcss/lib/cli.js', '-i', 'app/globals.css', '-o', css], { windowsHide: true, encoding: 'utf8' });
if (compiled.status !== 0) throw Error(compiled.stderr);
const modules = {};
for (const file of ['components/marketplace/MarketplaceMode.tsx', 'components/marketplace/MarketplaceAction.tsx', 'components/home/Hero.tsx', 'components/home/WhatYouCanDo.tsx', 'components/home/HomePricing.tsx', 'components/gigs/GigCard.tsx', 'components/layout/ModernNavbar.tsx', 'lib/auth/return-to.ts']) {
  modules[file.replace(/\.(tsx|ts)$/, '')] = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
}
const boot = `
const modules=${JSON.stringify(modules)},cache={};
window.fixture={requests:[],signedIn:false};
window.fetch=(...args)=>{fixture.requests.push(args);throw Error('Unexpected network request');};
const icon=()=>React.createElement('svg',{'aria-hidden':true,width:16,height:16});
const nav={usePathname:()=>location.pathname,useSearchParams:()=>new URLSearchParams(location.search),useRouter:()=>({push:url=>{history.pushState({},'',url);window.dispatchEvent(new PopStateEvent('popstate'));}})};
function require(name){
 if(name==='react')return React;
 if(name==='react-dom')return ReactDOM;
 if(name==='next/navigation')return nav;
 if(name==='next/link')return {__esModule:true,default:({prefetch,children,...props})=>React.createElement('a',props,children)};
 if(name==='next/image')return {__esModule:true,default:props=>React.createElement('img',props)};
 if(name==='lucide-react')return new Proxy({},{get:(_,key)=>key==='__esModule'?false:icon});
 if(name.includes('media-image'))return {MediaImage:props=>React.createElement('img',props)};
 if(name.includes('ContentTimestamp'))return {__esModule:true,default:()=>null};
 if(name.includes('AuthUiProvider'))return {useAuthUi:()=>({user:fixture.signedIn?{id:'viewer',email:'viewer@example.invalid'}:null,profile:null})};
 if(name.includes('ActivityProvider'))return {ActivityBadge:()=>null};
 if(name.includes('SwitchRole'))return {__esModule:true,default:()=>null};
 if(name.includes('MomentExperience'))return {MomentHeader:()=>null};
 if(name==='@/lib/supabase/client')return {createClient:()=>({auth:{signOut:()=>{throw Error('No auth writes allowed');}}})};
 if(name==='@/lib/async')return {withDeadline:p=>p};
 name=name.replace(/^@\\//,'');if(cache[name])return cache[name].exports;
 if(!modules[name])throw Error('Unmocked '+name);
 const m={exports:{}};cache[name]=m;new Function('require','module','exports',modules[name])(require,m,m.exports);return m.exports;
}
const mode=require('components/marketplace/MarketplaceMode'),Action=require('components/marketplace/MarketplaceAction').default;
const Navbar=require('components/layout/ModernNavbar').default,Hero=require('components/home/Hero').default,Paths=require('components/home/WhatYouCanDo').default,Pricing=require('components/home/HomePricing').default,Card=require('components/gigs/GigCard').default;
function CurrentMode(){return React.createElement('output',{'data-mode':true},mode.useMarketplaceMode().mode);}
function App(){const [revision,setRevision]=React.useState(0);React.useEffect(()=>{const update=()=>setRevision(n=>n+1);window.addEventListener('popstate',update);return()=>window.removeEventListener('popstate',update);},[]);
return React.createElement(mode.MarketplaceModeProvider,null,React.createElement(Navbar,{moment:null}),React.createElement(CurrentMode),React.createElement(Hero),React.createElement(Paths),React.createElement(Pricing),React.createElement('div',{className:'mx-auto max-w-lg p-4'},React.createElement(Card,{gig:{id:'service-1',title:'Design a professional website for your business',price:2500,delivery_days:5,category:'design',tags:['Web design'],rating:0,orders_count:0,image_url:null}}),React.createElement(Action,{kind:'job',listingId:'job-1',title:'Designer vacancy',className:'mt-4'})));}
ReactDOM.createRoot(document.getElementById('root')).render(React.createElement(App));`;
const server = http.createServer((req, res) => {
  const p = new URL(req.url, 'http://local').pathname;
  if (p === '/react.js' || p === '/react-dom.js') { res.setHeader('content-type', 'text/javascript'); res.end(fs.readFileSync(p === '/react.js' ? 'node_modules/react/umd/react.development.js' : 'node_modules/react-dom/umd/react-dom.development.js')); }
  else if (p === '/style.css') { res.setHeader('content-type', 'text/css'); res.end(fs.readFileSync(css)); }
  else if(p === '/logo.png') { res.setHeader('content-type','image/png'); res.end(fs.readFileSync('public/logo.png')); }
  else { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end('<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/style.css"></head><body style="--font-manrope:Arial"><div id="root"></div><script src="/react.js"></script><script src="/react-dom.js"></script><script>'+boot.replace(/<\/script/gi,'<\\/script')+'</script></body></html>'); }
});
let chrome, ws, next = 0; const pending = new Map(), errors = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
function cdp(method, params = {}) { const id = ++next; return new Promise((resolve, reject) => { const timer = setTimeout(() => { pending.delete(id); reject(Error('CDP timeout: '+method)); }, 15000); pending.set(id, { resolve: v => { clearTimeout(timer); resolve(v); }, reject }); ws.send(JSON.stringify({ id, method, params })); }); }
async function evaluate(expression) { const r = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw Error(JSON.stringify(r.exceptionDetails)); return r.result.value; }
async function waitFor(expression) { for (let i=0;i<200;i++) { if(await evaluate(expression))return; await sleep(50); } throw Error('Timed out: '+expression); }
const click = text => evaluate(`ReactDOM.flushSync(()=>{const b=Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()===${JSON.stringify(text)});if(!b||b.disabled)throw Error('Missing active button');b.click();})`);
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r)); const port=server.address().port;
  chrome=spawn(process.env.P0_BROWSER||'C:/Program Files/Google/Chrome/Application/chrome.exe',['--headless=new','--remote-debugging-port=0','--no-first-run','--no-default-browser-check','--disable-gpu','--disable-background-networking','--disable-extensions','--no-sandbox',`--user-data-dir=${path.join(out,'chrome')}`,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
  const endpoint=await new Promise((resolve,reject)=>{let text='';const timer=setTimeout(()=>reject(Error('Chrome startup timed out')),20000);chrome.stderr.on('data',b=>{text+=b;const m=text.match(/DevTools listening on (ws:\/\/[^\s]+)/);if(m){clearTimeout(timer);resolve(m[1]);}});chrome.on('error',reject);});
  const targets=await(await fetch(`http://127.0.0.1:${new URL(endpoint).port}/json`)).json();ws=new WebSocket(targets.find(t=>t.type==='page').webSocketDebuggerUrl);await new Promise(r=>ws.on('open',r));
  ws.on('message',raw=>{const m=JSON.parse(raw);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(Error(m.error.message)):p.resolve(m.result);}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails);});
  await cdp('Runtime.enable');await cdp('Page.enable');
  for(const width of [320,390,1280]){
    await cdp('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
    await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/work?q=design&mode=online#results`});
    await waitFor(`document.querySelector('[data-mode]')?.textContent==='online'`);
    await click('📍 Local City Jobs');await waitFor(`location.search.includes('mode=local')&&document.querySelector('[data-mode]').textContent==='local'`);
    assert.equal(await evaluate(`new URLSearchParams(location.search).get('q')`),'design');assert.equal(await evaluate('location.hash'),'#results');
    await evaluate('history.back()');await waitFor(`document.querySelector('[data-mode]').textContent==='online'`);
    await evaluate('history.forward()');await waitFor(`document.querySelector('[data-mode]').textContent==='local'`);
    await evaluate(`nav.useRouter().push('/gigs')`);await waitFor(`location.pathname==='/gigs'`);
    assert.equal(await evaluate(`document.querySelector('[data-mode]').textContent`),'local','Global choice persists across route navigation');
    await click('Book Service');await waitFor(`!!document.querySelector('dialog[open]')`);
    assert.equal(await evaluate(`document.querySelector('dialog').dataset.listingId`),'service-1');
    assert.ok(await evaluate(`document.querySelector('dialog').textContent.includes('No order has been placed')`));
    assert.equal(await evaluate(`document.activeElement.textContent`),'Continue browsing');
    await cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await cdp('Input.dispatchKeyEvent',{type:'keyUp',key:'Escape',code:'Escape',windowsVirtualKeyCode:27});await waitFor(`!document.querySelector('dialog')`);
    assert.equal(await evaluate(`document.activeElement.textContent.trim()`),'Book Service');
    await click('Apply Now');await waitFor(`!!document.querySelector('dialog[open]')`);
    assert.equal(await evaluate(`document.querySelector('dialog').dataset.listingId`),'job-1');
    assert.ok(await evaluate(`document.querySelector('dialog').textContent.includes('No application has been submitted')`));
    await click('Continue browsing');await waitFor(`!document.querySelector('dialog')`);
    await evaluate(`fixture.signedIn=true;window.dispatchEvent(new PopStateEvent('popstate'))`);
    await waitFor(`!!document.querySelector('[data-mobile-navigation]')`);
    assert.equal(await evaluate(`document.querySelectorAll('a[href^="/social"],a[href="/community"]').length`),0);
    assert.equal(await evaluate(`document.querySelectorAll('a button').length`),0,'No interactive controls nested inside links');
    assert.equal(await evaluate(`document.documentElement.scrollWidth<=innerWidth`),true,'No overflow at '+width);
    assert.equal(await evaluate('fixture.requests.length'),0,'Placeholder performs no requests');
    await evaluate('window.scrollTo(0,0)');fs.writeFileSync(path.join(out,`marketplace-${width}.png`),Buffer.from((await cdp('Page.captureScreenshot',{format:'png'})).data,'base64'));
  }
  await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/login?mode=join&next=%2Fjobs`});await waitFor(`!!document.querySelector('[data-mode]')`);
  assert.equal(await evaluate(`document.querySelector('[aria-label="Marketplace mode"]')===null`),true);
  assert.equal(await evaluate(`new URLSearchParams(location.search).get('mode')`),'join');
  await cdp('Page.navigate',{url:`http://127.0.0.1:${port}/jobs?mode=local`});await waitFor(`document.querySelector('[data-mode]')?.textContent==='local'`);
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log(JSON.stringify({result:'PASS',checks:['320/390/1280 layouts','mode URL, query/hash, back/forward, deep link and cross-route state','auth mode untouched','booking/application dialogs, Escape, focus return','listing identity preserved','no nested buttons/links','no social navigation','no writes or checkout calls'],artifacts:out}));
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{ws?.close();chrome?.kill();server.close();});
