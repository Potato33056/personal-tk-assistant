// Exercise the standalone file in a sandboxed, offline browser from the repo root.
import assert from 'node:assert/strict';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {writeFile} from 'node:fs/promises';
const {chromium,testChromeExecutable}=await import(pathToFileURL(path.resolve('tests/browser-runtime.mjs')).href);
const out=path.resolve(process.argv[2]||'reports/ops-1218-r33/practice');
const url=pathToFileURL(path.join(process.argv[3]||out,'旧订单匹配练习.html')).href;
const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(path.resolve('reports')),
  args:['--no-proxy-server','--disable-sync','--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
const result=[],stray=[],errors=[];
try{
const context=await browser.newContext({offline:true,serviceWorkers:'block',reducedMotion:'reduce',colorScheme:'dark'});
await context.route(/^https?:\/\//,route=>{stray.push(route.request().url());return route.abort()});
const page=await context.newPage();
page.setDefaultTimeout(12000);
page.on('pageerror',e=>{console.error(e.stack);errors.push(e.message)});
page.on('console',m=>{if(m.type()==='error'){console.error(m.text().slice(0,280));errors.push(m.text())}});
page.on('request',r=>{if(r.url()!==url)stray.push(r.url())});
page.on('download',()=>stray.push('download'));
const desk=page.locator('#desk'),row=desk.locator('article[data-index="1"]');
const match=row.locator('[data-dh="match-order"]'),save=row.locator('[data-dh="save"]');
const opened=page.locator('dialog[open]');
const compare=()=>desk.locator('article:not([data-sample])').evaluateAll(rs=>rs.map(x=>x.outerHTML));
const state=()=>page.locator('html').evaluate(n=>[n.dataset.xgTheme,n.dataset.xgDensity]);
const screenshot=file=>page.screenshot({path:path.join(out,file+'.png'),fullPage:true});
const ready=async i=>{await page.locator('#desk[data-phase="'+i+'"][aria-busy=false]').waitFor();assert.equal(await page.locator('#error').isVisible(),false)};
async function fits(id){
 const over=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('main,.dh-desk,.desk-item,.desk-grid,.desk-actions,.desk-next,.dh-order-body,dialog[open],#finish')].filter(e=>e.clientWidth&&e.scrollWidth-e.clientWidth>2).map(e=>[e.className||e.tagName,e.scrollWidth,e.clientWidth]));
 assert.deepEqual(over,[],'Overflow '+id+' '+JSON.stringify(over));
}
for (const [width,height,mode,density] of [[1540,930,'light','standard'],[1280,768,'dark','compact'],[1024,768,'system','standard'],[941,730,'light','compact'],[852,693,'dark','standard'],[720,720,'system','compact'],[390,844,'dark','standard'],[320,667,'light','compact']]){
 await page.setViewportSize({width,height});
 await page.goto(url);await ready(0);
 assert.deepEqual(await state(),['light','standard']);
 assert.equal(await desk.locator('button').count(),1);
 const prev=await compare();assert.equal(prev.length,2);
 await page.selectOption('#density',density);await page.selectOption('#theme',mode);
 assert.deepEqual(await state(),[mode==='system'?'dark':mode,density]);
 assert.ok((await row.innerText()).includes('3401'));
 assert.equal(await row.locator('.desk-item').count(),2);
 assert.deepEqual(await row.locator('.desk-sku small').allTextContents(),['White-2, iPhone 15.','White-2, iPhone 14 Pro.']);
 assert.deepEqual(await row.locator('[data-label="数量"]').allTextContents(),['1','2']);
 assert.match(await row.innerText(),/工厂待匹配/);
 if(width===1540||width===390)await screenshot('start-'+width);
 await fits('start '+width);
 await match.dblclick();await ready(1);
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('dialog[open]').count(),0);
 assert.deepEqual(await row.locator('.practice-model').allTextContents(),['苹果15','苹果14PRO']);
 assert.equal(await row.getByText('工厂 520005',{exact:true}).count(),2);
 await fits('match '+width);
 if(mode==='system'){
  await page.emulateMedia({colorScheme:'light'});await page.locator('html[data-xg-theme=light]').waitFor();await ready(1);
  await page.emulateMedia({colorScheme:'dark'});await page.locator('html[data-xg-theme=dark]').waitFor();await ready(1);
 }
 await save.focus();await page.keyboard.press('Enter');await opened.waitFor();
 assert.equal(await opened.locator('[data-confirm-save]').innerText(),'确认模拟保存');
 assert.doesNotMatch(await opened.innerText(),/保存到多鸿|自动推送/);
 const confirmation=await opened.locator('tbody tr').evaluateAll(rs=>rs.map(tr=>[...tr.cells].map(td=>td.textContent)));
 assert.deepEqual(confirmation.map(x=>x.slice(2)),[
  ['7910000000000001001','520005','苹果15','保留','保留','保留','1'],
  ['7910000000000001002','520005','苹果14PRO','保留','保留','保留','2']]);
 await fits('confirm '+width);
 if(width===1280||width===390)await screenshot('dialog-'+width);
 await page.keyboard.press('Escape');await opened.waitFor({state:'hidden'});
 await page.getByText('已取消，匹配结果还在。',{exact:false}).waitFor();await ready(1);
 assert.ok(await save.evaluate(el=>el===document.activeElement));
 await save.click();await opened.getByText('取消',{exact:true}).click();await ready(1);
 assert.deepEqual(await compare(),prev);
 await save.click();await opened.locator('[data-confirm-save]').dblclick();await ready(2);
 assert.equal(await row.getByText('工厂和型号已保存',{exact:true}).count(),2);
 assert.deepEqual(await compare(),prev);
 await fits('saved '+width);
 await row.getByText('补齐资料',{exact:true}).click();await page.locator('#finish').waitFor();
 assert.equal(await page.locator('#next p').count(),2);
 assert.equal(await page.getByText(/待确认材质、颜色、图片名称/).count(),2);
 assert.equal(await desk.locator('[data-dh="push"]').count(),0);
 assert.deepEqual(await compare(),prev);
 await fits('finish '+width);
 if(width===1540||width===390)await screenshot('end-'+width);
 const beforeReset=await state();
 await page.click('#reset');await ready(0);assert.deepEqual(await state(),beforeReset);
 assert.deepEqual(await compare(),prev);
 await match.click();await ready(1);
 const switchTo=async (n,phase)=>{
   const button=page.locator('[data-case="'+n+'"]');
   await button.click();await ready(phase);
   assert.equal(await button.getAttribute('aria-pressed'),'true');
   assert.equal(await page.locator('.cases [aria-pressed=true]').count(),1);
   assert.deepEqual(await state(),beforeReset);
 };
 await switchTo(2,0);
 const single=desk.locator('article[data-sample]');
 assert.match(await single.innerText(),/3402/);
 assert.equal(await single.locator('.desk-item').count(),1);
 assert.deepEqual(await single.locator('.desk-sku small').allTextContents(),['White-2, iPhone 17 Pro Max.']);
 await page.locator('#suffix-note').waitFor();
 assert.equal(await page.locator('#pair-note').isVisible(),false);
 await fits('suffix before '+width);
 const others=await compare();
 if(width===1540||width===390)await screenshot('suffix-'+width);
 await single.locator('[data-dh="match-order"]').click();await ready(1);
 assert.deepEqual(await single.locator('.practice-model').allTextContents(),['苹果17PROMAX']);
 assert.equal(await single.getByText('工厂 520005',{exact:true}).count(),1);
 await switchTo(1,1);await switchTo(2,1);
 await fits('suffix matched '+width);
 const submit=single.locator('[data-dh="save"]');
 await submit.click();await opened.waitFor();
 assert.deepEqual(await opened.locator('tbody tr').evaluateAll(rs=>rs.map(tr=>[...tr.cells].slice(2).map(td=>td.textContent))),
   [['7910000000000001003','520005','苹果17PROMAX','保留','保留','保留','1']]);
 await fits('suffix preview '+width);
 await opened.getByText('取消',{exact:true}).click();await ready(1);
 await page.getByText('已取消，匹配结果还在。',{exact:false}).waitFor();
 assert.deepEqual(await compare(),others);
 await submit.click();await opened.locator('[data-confirm-save]').click();await ready(2);
 assert.equal(await single.getByText('工厂和型号已保存',{exact:true}).count(),1);
 await single.getByText('补齐资料',{exact:true}).click();await page.locator('#finish').waitFor();
 assert.equal(await page.locator('#next p').count(),1);
 assert.match(await page.locator('#next').innerText(),/苹果17PROMAX × 1.*待确认材质、颜色、图片名称/);
 assert.equal(await desk.locator('[data-dh="push"]').count(),0);
 assert.deepEqual(await compare(),others);
 await switchTo(1,1);await switchTo(2,2);
 await page.locator('#finish').waitFor();
 await fits('suffix complete '+width);
 if(width===1540||width===390)await screenshot('suffix-end-'+width);
 await page.click('#reset');await ready(0);
 await switchTo(1,1);
 await page.reload();await ready(0);
 assert.deepEqual(await page.evaluate(()=>[localStorage.length,sessionStorage.length]),[0,0]);
 assert.deepEqual(errors,[]);assert.deepEqual(stray,[]);
 result.push({width,height,mode,density,checked:'pair and suffix: match/cancel/escape/save/complete/switch/reset/reload'});
 console.log(width,'PASS');
}
await context.close();
await writeFile(path.join(out,'exercise.json'),JSON.stringify({result,errors,stray},null,2));
}finally{await browser.close()}
