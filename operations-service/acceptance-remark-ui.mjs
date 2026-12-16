import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {fixture} from './acceptance-fixture.mjs';

const reports=fileURLToPath(new URL('../reports/',import.meta.url)),origin='http://127.0.0.1:18441';
const sellerId='9007199254740993123',bindingKey=sellerId+'-DEFT';
const avatar='https://example.tiktokcdn.com/';
test('116: edit, preview, search, failed receipt, expiry and avatar fallback on the website',async t=>{
  const directory=await mkdtemp(join(reports,'operations-remark-'));
  console.log(directory);
  const a=await fixture(t,{origin}),device=await a.device();
  for(const [region,url] of [['SG',avatar+'ok'],['TH',avatar+'broken'],['MY','https://example.invalid/no']]){
    const shop={sellerId,bindingKey,region,name:'模拟 '+region+' 店',origin:'https://seller-'+region.toLowerCase()+'.tiktok.com'};
    await a.request('device/shops/bind',device,{shop});
    await a.db.query('UPDATE operations_shops SET avatar_url=$1,summary=$2 WHERE region=$3',[url,
      JSON.stringify({identity:{value:{shop_name:shop.name,shop_code:'EX-'+region}}}),region]);
  }
  const snapshot=(await a.request('device/overview',device)).data;
  assert.ok(snapshot.shops.every(s=>!('avatar_url' in s)));
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1440,height:900}});
  const errors=[],posted=[],images=[];
  let drop='',readback=false;
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method(),path=url.pathname;
    if(request.url().startsWith(avatar)&&method==='GET'){
      images.push([path,request.headers().referer]);
      if(path==='/broken')return route.fulfill({status:404});
      return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="22" height="22"><rect width="22" height="22" fill="#1766ab"/><circle cx="11" cy="11" r="6" fill="#baf"/></svg>'});
    }
    const writing=method==='POST'&&path==='/api/v1/shops/remark';
    if(url.origin!==origin||!(writing||method==='GET'&&(!path.startsWith('/api/')||path==='/api/v1/overview'))){
      errors.push(method+' '+path);return route.abort();
    }
    if(path==='/favicon.ico')return route.fulfill({status:204});
    const input=request.postDataBuffer();
    if(writing)posted.push(JSON.parse(input));
    const req=Object.assign(Readable.from(input?[input]:[]),{headers:await request.allHeaders(),method,url:path+url.search});
    const reply=await new Promise(resolve=>{
      let status,headers;
      a.dispatch(req,{writeHead(code,h){status=code;headers=h;},end(body){resolve({status,headers,body});}});
    });
    if(writing&&drop==='reply'){drop='';return route.abort();}
    if(writing&&drop==='list'){drop='';readback=true;}
    if(path==='/api/v1/overview'&&readback){
      readback=false;
      const result=JSON.parse(reply.body);
      result.shops.find(s=>s.region==='SG').remark='旧数据';
      return route.fulfill({...reply,body:JSON.stringify(result)});
    }
    return route.fulfill(reply);
  });
  if(context.routeWebSocket)await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  const page=await context.newPage();
  page.setDefaultTimeout(9000);
  page.on('pageerror',error=>errors.push(error.message));
  await page.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async value=>{window.copied=value;}}}));
  const at=s=>page.locator(s),shops=origin+'/tk/shops',name=at('[data-ops-shop][data-code=EX-SG]').first();
  const edit=at('[data-remark-site][aria-label$=" · SG"]'),field=at('#web-remark-field'),save=at('.web-remark [type=submit]');
  const shot=title=>page.screenshot({path:join(directory,title+'.png')});
  const status=message=>at('#status').filter({hasText:message}).waitFor();
  await page.goto(shops);
  await at('[data-remark-site]').first().click();
  await at('dialog [data-login]').waitFor();
  assert.equal(await field.count(),0);
  await at('dialog [data-login]').click();
  await at('#login:not([hidden])').waitFor();
  const web=await a.website(),[cookie,value]=web.cookie.split('=');
  await context.addCookies([{name:cookie,value,url:origin,httpOnly:true,sameSite:'Strict'}]);
  await page.goto(shops);
  await edit.waitFor();
  await page.waitForFunction(()=>document.querySelector('[data-code=EX-SG] img')?.naturalWidth>0);
  await page.waitForFunction(()=>!document.querySelector('[data-code=EX-TH] img'));
  assert.equal(await at('[data-code=EX-TH] .web-initial').first().textContent(),'模');
  assert.equal(await at('[data-code=EX-MY] img').count(),0);
  const keyword=at('input[name=keyword]');
  await keyword.fill('筛选草稿');
  await edit.click();
  assert.equal(await save.isDisabled(),true);
  assert.equal(await field.getAttribute('maxlength'),'50');
  await field.fill('取消');
  await page.keyboard.press('Escape');
  await edit.click();
  assert.equal(await field.inputValue(),'');
  const remark='北店 <SG> & "一"';
  await field.fill(' '+remark+' ');
  await shot('edit');
  await field.press('Enter');
  await status('已保存店铺备注');
  assert.equal(posted.length,1);
  assert.equal(await keyword.inputValue(),'筛选草稿');
  assert.equal(await name.getAttribute('data-remark'),remark);
  assert.ok((await name.textContent()).includes(remark));
  assert.equal(await at('[data-code=EX-TH]').first().getAttribute('data-remark'),'');
  await name.hover();
  await at('.web-copy-panel img').waitFor();
  await shot('hover');
  for(const [key,expected] of [['name','模拟 SG 店'],['remark',remark],['code','EX-SG']]){
    await at('[data-copy='+key+']').click();
    assert.equal(await page.evaluate(()=>window.copied),expected);
  }
  await page.keyboard.press('Escape');
  await keyword.fill('北店');
  await keyword.press('Enter');
  await page.waitForFunction(()=>document.querySelectorAll('.web-records tbody tr').length===1);
  await at('[data-ops-reset]').click();
  await page.goto(origin+'/tk/health');
  await name.waitFor();
  assert.equal(await name.getAttribute('data-remark'),remark);
  await at('[data-shop-trigger]').first().click();
  await at('[data-picker-search]').first().fill('北店');
  await at('[role=option]:visible').filter({hasText:remark}).first().waitFor();
  await page.goto(shops);
  await edit.click();
  for(const [theme,density] of [['light','standard'],['dark','compact']]){
    await page.keyboard.press('Escape');
    await at('#appearance [name=theme]').selectOption(theme);
    await at('#appearance [name=density]').selectOption(density);
    await edit.click();
    assert.equal(await field.inputValue(),remark);
    await field.fill('字'.repeat(50));
    for(const width of [1440,768,390,320]){
      await page.setViewportSize({width,height:730});
      const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open],.web-remark form,.web-remark footer,.web-remark .web-content')]
        .filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.tagName,el.className,el.clientWidth,el.scrollWidth]));
      assert.deepEqual(overflow,[]);
      if(width===390)await shot('edit-'+theme);
    }
    await page.setViewportSize({width:1440,height:900});
  }
  await field.fill('  ');
  await save.click();
  await status('已清除备注');
  assert.equal(await name.getAttribute('data-remark'),'');
  assert.equal(await name.getAttribute('data-name'),'模拟 SG 店');
  for(const kind of ['reply','list','conflict']){
    const draft='待确认 '+kind;
    await edit.click();
    await field.fill(draft);
    if(kind==='conflict')await a.request('shops/remark',web,{...posted[0],remarkRevision:4,remark:'另一窗口'});
    drop=kind;
    await save.click();
    await status(kind==='conflict'?'备注已变化':'尚未确认店铺备注');
    assert.equal(await edit.isDisabled(),true);
    assert.notEqual(await name.getAttribute('data-remark'),draft);
    await at('#session [data-action=refresh]').click();
    await page.waitForFunction(()=>document.querySelector('[data-remark-site]:enabled'));
    assert.equal(await name.getAttribute('data-remark'),kind==='conflict'?'另一窗口':draft);
  }
  assert.equal(posted.length,5);
  assert.ok(images.some(([path])=>path==='/broken')&&images.every(([,referrer])=>!referrer));
  assert.deepEqual((await a.request('device/overview',device)).data,snapshot);
  await edit.click();
  await field.fill('过期');
  await a.request('logout',web,{});
  await save.click();
  await at('#login:not([hidden])').waitFor();
  assert.equal(await edit.count(),0);
  assert.deepEqual(errors,[]);
});
