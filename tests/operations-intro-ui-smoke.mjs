import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const root=fileURLToPath(new URL('../',import.meta.url));
const out=path.join(root,'reports','operations-intro-ui');
await mkdir(out,{recursive:true});
const origin='https://web-check.invalid';
const browser=await chromium.launch({executablePath:testChromeExecutable(path.join(root,'reports')),headless:true,args:['--disable-background-networking','--disable-sync','--disable-extensions','--host-resolver-rules=MAP * ~NOTFOUND','--no-proxy-server']});
try{
 const p=await browser.newPage({viewport:{width:1440,height:900},serviceWorkers:'block',acceptDownloads:false});
 p.setDefaultTimeout(9000);
 const errors=[],requests=[];
 let signed=false,failLand=false;
 p.on('console',msg=>{if(msg.type()==='error'&&/Content Security Policy|Refused to/i.test(msg.text()))errors.push(msg.text())});
 p.on('pageerror',e=>errors.push(e.message));
 p.on('popup',()=>errors.push('Unexpected popup'));
 p.on('download',()=>errors.push('Unexpected download'));
 p.on('websocket',()=>errors.push('Unexpected web socket'));
 await p.route('**/*',route=>{
   const url=new URL(route.request().url()),s=url.pathname;
   if(url.origin!==origin||route.request().method()!=='GET'){errors.push(s);return route.abort();}
   if(failLand&&s==='/web-intro-land.js')return route.abort();
   let file;
   if(/^\/tk(?:\/[\w-]+)?$/.test(s))file='operations-service/index.html';
   if(s==='/app.js')file='operations-service/web.js';
   if(s==='/app.css')file='operations-service/web.css';
   if(/^\/web-[\w-]+\.(js|css)$/.test(s))file='operations-service'+s;
   if(/^\/src\/[\w-]+\.(js|css)$/.test(s))file=s.slice(1);
   if(/^\/(operations|ui)-[\w-]+\.(js|css)$/.test(s))file='src'+s;
   if(file)return route.fulfill({path:path.join(root,file),headers:{'Content-Security-Policy':"default-src 'self'; img-src 'self' https:; base-uri 'self'; frame-ancestors 'none'"}});
   if(s==='/api/v1/overview'){
     requests.push(s);
     return route.fulfill(signed?{json:{healthEnabled:true,shops:[],bindings:[]}}:{status:401,json:{}});
   }
   if(s==='/favicon.ico')return route.fulfill({status:204});
   errors.push('Unexpected '+s);
   return route.abort();
 });
 const capture=async name=>p.screenshot({path:path.join(out,name+'.png'),animations:'disabled'});
 const ready=async()=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 const loadPage=async page=>{
   const res=await p.goto(origin+'/tk/'+page,{waitUntil:'load'});
   assert.ok(res.ok());
   await p.locator(signed?'.web-intro':'.intro-world .intro-grid').first().waitFor();
   await ready();
   assert.match(await p.locator('.web-intro').innerText(),/首次绑定或撤销后重绑[\s\S]*按权限自动同步[\s\S]*独立更新/);
   assert.deepEqual(await p.locator('a').evaluateAll(nodes=>nodes.filter(a=>a.origin!==location.origin).map(a=>a.href)),[]);
   assert.deepEqual(errors,[]);
 };
 const el=s=>p.locator(s);
 const pick=async n=>{
   await el('[data-intro="'+n+'"]').click();
   await ready();
   assert.equal(await el('.intro-feature article:visible').count(),1);
   assert.equal(await el('[data-intro][aria-pressed=true]').getAttribute('data-intro'),String(n));
   assert.equal(new URL(p.url()).pathname,'/tk/intro');
 };
 const menu=el('[data-intro-menu]');
 const nav=el('.web-nav');
 const globe=el('.intro-map svg');
 const paths=async selector=>el(selector).evaluateAll(links=>links.map(a=>a.getAttribute('href')));
 const geometry=()=>el('.intro-grid').getAttribute('d');
 const bounds=async(label)=>{
   const bad=await p.evaluate(()=>[...document.querySelectorAll('html,body,main,header,#workspace,.intro-feature *')]
     .filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1)
     .map(el=>[el.localName,el.className?.baseVal||el.className,el.clientWidth,el.scrollWidth]));
   assert.deepEqual(bad,[],label);
 };
 const landReady=async()=>p.waitForFunction(()=>{
   const canvas=document.querySelector('.intro-map canvas');
   return canvas.getContext('2d').getImageData(0,0,600,600).data.filter((v,i)=>i%4===3&&v).length>4000;
 });
 await loadPage('intro');
 await landReady();
 assert.equal(await menu.getAttribute('aria-expanded'),'false');
 assert.equal(await nav.isVisible(),false);
 assert.equal(await el('[data-intro-back]').getAttribute('href'),'/tk');
 assert.equal(await el('.intro-feature h2').innerText(),'功能介绍');
 assert.equal(await el('[data-site]').count(),7);
 assert.equal(await el('[data-intro]').count(),3);
 assert.equal(await el('[data-topic]').count(),2);
 assert.equal(await el('.intro-hints li').count(),6);
 assert.deepEqual(await paths('.intro-links a'),['/tk','/tk/shops','/tk/violations','/tk/products','/tk/deposits']);
 assert.deepEqual(await paths('.web-intro a'),['/tk/health','/tk/violations']);
 assert.match(await el('.intro-world').innerText(),/演示数据/);
 assert.match(await el('[data-topic="1"]').innerText(),/96\.8/);
 assert.match(await el('[data-topic="2"]').innerText(),/28,400/);
 assert.match(await el('[data-example]').innerText(),/在用 7 家/);
 const locations=['运营中心','$28,400','98.2','申诉剩 2 天','无违规','3 条差评未回复','1 件疑似侵权'];
 const meshes=new Set();
 for(const [i,location] of locations.entries()){
   await el('[data-site="'+i+'"]').click();
   assert.ok((await el('.intro-labels').innerText()).includes(location));
   assert.equal(await el('[data-site][aria-pressed=true]').getAttribute('data-site'),String(i));
   meshes.add(await geometry());
 }
 assert.equal(meshes.size,7);
 for(const key of ['ArrowUp','ArrowLeft','ArrowDown','ArrowRight']){
   const old=await geometry();
   await globe.press(key);
   assert.notEqual(await geometry(),old);
 }
 const before=await geometry();
 const box=await globe.boundingBox();
 const center=box.x+box.width/2,top=box.y+box.height/2;
 await p.mouse.move(center,top);
 await p.mouse.down();
 await p.mouse.move(center+85,top+35,{steps:4});
 await p.mouse.up();
 await ready();
 assert.notEqual(await geometry(),before);
 await el('[data-topic="1"]').click();
 assert.equal(await el('[data-intro="1"]').getAttribute('aria-pressed'),'true');
 assert.equal(await el('[data-step]').count(),4);
 assert.equal(await el('.intro-target:visible b').innerText(),'店铺状态');
 assert.deepEqual(await paths('[data-safety-link]'),['/tk/shops','/tk/health','/tk/violations','/tk/products']);
 await p.mouse.move(3,3);
 await el('[data-step="1"][aria-pressed=true]').waitFor();
 await el('[data-step-pause]').click();
 assert.equal(await el('.intro-sweep').evaluate(n=>getComputedStyle(n).animationPlayState),'paused');
 for(let i=0;i<4;i++){
   await el('[data-step="'+i+'"]').click();
   assert.equal(await el('.intro-target:visible small').innerText(),(i+1)+' / 4');
   assert.equal(await el('[data-safety-link][data-active]').getAttribute('data-safety-link'),String(i));
 }
 await el('[data-step-pause]').click();
 await el('[data-safety-link="1"]').hover();
 assert.equal(await el('.intro-target:visible b').innerText(),'健康与评价');
 await el('[data-safety-link="2"]').focus();
 assert.equal(await el('.intro-target:visible b').innerText(),'违规与申诉');
 await p.emulateMedia({reducedMotion:'reduce'});
 assert.equal(await el('.intro-sweep').evaluate(n=>getComputedStyle(n).animationName),'none');
 assert.equal(await el('[data-step-pause]').isVisible(),false);
 await el('[data-step="3"]').press('Enter');
 assert.equal(await el('.intro-target:visible b').innerText(),'侵权商品');
 await pick(0);
 await el('[data-topic="2"]').click();
 assert.equal(await el('[data-intro="2"]').getAttribute('aria-pressed'),'true');
 assert.deepEqual(await el('.intro-cards b').allTextContents(),['$28,400','£6,200','RM14,500']);
 assert.deepEqual(await el('.intro-split b').allTextContents(),['95.8%','4.2%']);
 assert.match(await el('.intro-flow').innerText(),/占比仅按美元计算/);
 assert.deepEqual(await paths('.intro-deposit a'),Array(3).fill('/tk/deposits'));
 assert.equal(await el('.intro-flow .flow-free').evaluate(n=>getComputedStyle(n).animationName),'none');
 assert.equal(requests.length,1);
 await p.evaluate(()=>localStorage.setItem('xinggui.web.layout','rail'));
 const widths=[1440,1366,1025,1024,820,768,390,320];
 let views=0;
 for(const login of [false,true]){
   signed=login;
   await loadPage('intro');
   if (!signed) await landReady();
   else {
     assert.equal(await el('[data-intro],[data-topic],[data-example],.intro-world,[data-demo-toggle]').count(),0);
     assert.doesNotMatch(await el('#workspace').textContent(),/演示数据|数据大盘示例|96\.8|28,400/);
     assert.equal(await el('.web-intro ol li').count(),3);
     assert.equal(await el('.intro-details a').count(),7);
     assert.match(await el('[data-demo-guide]').innerText(),/还没有绑定店铺/);
   }
   assert.equal(await el('main').getAttribute('data-layout'),'top');
   const before=requests.length;
   for(const width of widths){
     await p.setViewportSize({width,height:width<700?844:900});
     const dark=(width===320||width===820||width===1366)!==signed;
     await el('select[name=theme]').selectOption(dark?'dark':'light');
     await el('select[name=density]').selectOption(dark?'compact':'standard');
     if(!signed)await el('[data-site="0"]').click();
     for(const topic of signed?['account']:[0,1,2]){
       if(!signed)await pick(topic);
       await p.evaluate(()=>window.scrollTo(0,0));
       await ready();
       await bounds([login,width,topic].join('-'));
       assert.equal(await el('.intro-feature > h3 em').evaluate(e=>e.getClientRects().length),1);
       if(width<=1024){
         const small=await el('header > button:visible,.intro-feature button:visible,.intro-feature a:visible')
           .evaluateAll(all=>all.filter(n=>n.clientWidth+2<44||n.clientHeight+2<44).map(n=>n.outerHTML.slice(0,80)));
         assert.deepEqual(small,[]);
       }
       if([320,390,1440].includes(width))await capture((dark?'dark':'light')+'-'+width+'-'+topic);
       views++;
     }
     if(!signed)await pick(0);
     await menu.click();
     assert.equal(await menu.getAttribute('aria-expanded'),'true');
     assert.equal(await nav.isVisible(),true);
     assert.equal(await nav.locator('a:not([target])').count(),signed?15:13);
     assert.equal(await nav.locator('[aria-current]').getAttribute('href'),'/tk/intro');
     if(width<=1024)await p.keyboard.press('Escape');
     else assert.equal(await el('main').getAttribute('data-layout'),'rail');
     await bounds('expanded '+width);
     assert.ok(await el('header').evaluate(e=>e.clientHeight<=65));
     assert.equal(await el(signed?'#session':'#guest-login').isVisible(),true);
     await menu.click();
     assert.equal(await menu.getAttribute('aria-expanded'),'false');
     assert.equal(await nav.isVisible(),false);
     assert.equal(await p.evaluate(()=>localStorage.getItem('xinggui.web.layout')),'rail');
   }
   assert.equal(requests.length,before);
 }
 await p.setViewportSize({width:1440,height:900});
 await el('[data-intro-back]').click();
 await p.waitForURL(origin+'/tk');
 await nav.waitFor();
 assert.equal(await el('main').getAttribute('data-layout'),'rail');
 assert.equal(await menu.isVisible(),false);
 assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').some(r=>r.name.endsWith('web-intro-land.js'))),false);
 signed=false;
 failLand=true;
 await loadPage('intro');
 await el('[data-site="1"]').click();
 assert.match(await el('.intro-labels').innerText(),/美国/);
 assert.ok((await geometry()).length>1000);
 assert.deepEqual(errors,[]);
 console.log({views,sites:meshes.size,steps:4,topics:3,errors});
}finally{await browser.close()}
