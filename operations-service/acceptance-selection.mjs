import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {mkdtemp} from 'node:fs/promises';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import test from 'node:test';
import {fileURLToPath} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {createOperationsService} from './server.mjs';
import {checkLocalOffers} from '../tests/operations-selection-quotes.mjs';

const origin='http://127.0.0.1:18442',base=origin+'/tk/selection',prefix='/api/v1/selection/';
const reports=fileURLToPath(new URL('../reports/',import.meta.url));
test('175–179: signed-in local selection without third-party or quota requests',async t=>{
  const directory=await mkdtemp(join(reports,'operations-selection-'));
  console.log(directory);
  const db=new PGlite();
  t.after(()=>db.close());
  const account={username:'selection-fixture',password:randomUUID()};
  let clockOffset=0;
  const server=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true,selectionSamples:true,
    now:()=>Date.now()+clockOffset});
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1440,height:900}});
  const errors=[],queries=[],writes=[],offers=[];
  const intercept={};
  let loseWrite=false,holdList,breakList=false;
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method(),path=url.pathname;
    const read=method==='GET'&&(!path.startsWith('/api/')||path==='/api/v1/overview');
    const post=method==='POST'&&['/api/v1/login','/api/v1/logout',prefix+'list',prefix+'favorite',prefix+'sources'].includes(path);
    if(url.origin!==origin||(!read&&!post)||url.search){errors.push(method+' '+path);return route.abort();}
    if(path==='/favicon.ico')return route.fulfill({status:204});
    const input=request.postDataBuffer();
    const req=Object.assign(Readable.from(input?[input]:[]),{headers:await request.allHeaders(),method,url:path});
    const reply=await new Promise(resolve=>{
      let status,headers;
      server.emit('request',req,{writeHead(code,h){status=code;headers=h;},end(body){resolve({status,headers,body});}});
    });
    if(path===prefix+'list'){
      queries.push(JSON.parse(input));
      if(holdList){const hold=holdList;holdList=null;await hold();}
      if(intercept.catalog){
        const change=intercept.catalog;
        delete intercept.catalog;
        const result=JSON.parse(reply.body);
        change(result.items);
        reply.body=JSON.stringify(result);
      }
      if(breakList){
        breakList=false;
        const result=JSON.parse(reply.body);
        result.items[0].site='ZZ';
        reply.body=JSON.stringify(result);
      }
    }
    if(path===prefix+'favorite'){
      writes.push([JSON.parse(input),reply.status]);
      if(loseWrite){loseWrite=false;return route.abort('timedout');}
    }
    if(path===prefix+'sources'){
      offers.push(JSON.parse(input));
      if(intercept.next){
        const action=intercept.next;
        delete intercept.next;
        await action(reply);
      }
    }
    await route.fulfill(reply);
  });
  if(context.routeWebSocket)await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  context.on('page',page=>{page.on('pageerror',err=>errors.push(err.message));page.setDefaultTimeout(10000);});
  const page=await context.newPage();
  const at=sel=>page.locator(sel),form=at('[data-selection-form]');
  const field=key=>form.locator('[name="'+key+'"]');
  const country=site=>form.locator('[name=country][value="'+site+'"]').check();
  const rows=form.locator('tbody tr'),id=n=>form.locator('[data-selection-item="demo-'+n+'"]');
  const pages=form.locator('.selection-pages'),caption=pages.locator('span');
  const next=pages.getByText('下一页'),prev=pages.getByText('上一页');
  const order=k=>form.locator('[data-selection-sort="'+k+'"]');
  const star=n=>id(n).locator('[data-item-star]');
  const query=form.locator('[type=submit]'),reset=form.locator('[type=reset]');
  const message=value=>at('[data-selection-status]').filter({hasText:value}).waitFor();
  const read=async()=>{await query.click();await message('只显示样例');};
  const fit=async p=>{
    assert.deepEqual(await (p||page).evaluate(()=>[document.documentElement,document.body,
      ...document.querySelectorAll('[data-selection-form],.selection-results,.selection-filters,.selection-pages,.selection-tools,.selection-sample-preview,dialog[open]')]
      .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.tagName,n.className,n.scrollWidth,n.clientWidth])),[]);
    if(!p)assert.ok(await form.evaluate(n=>n.querySelector('.selection-pages').getBoundingClientRect().top>=
      n.querySelector('.selection-scroll').getBoundingClientRect().bottom-1),'pagination covered the result table');
    if(!p)assert.ok(await form.evaluate(n=>n.querySelector('.selection-tools').getBoundingClientRect().bottom<=
      n.querySelector('.selection-scroll').getBoundingClientRect().top+1),'switches covered the table header');
  };
  const shot=async (name,p=page)=>{
    await p.evaluate(()=>window.scrollTo(0,0));
    await p.screenshot({path:join(directory,name+'.png'),fullPage:true});
  };
  const appearance=async(theme,density)=>{
    await at('#appearance [name=theme]').selectOption(theme);
    await at('#appearance [name=density]').selectOption(density);
  };
  const login=async()=>{
    await at('#login [name=username]').fill(account.username);
    await at('#login [name=password]').fill(account.password);
    await at('#login button').click();
    await message('本机模拟榜单');
  };
  await page.goto(base);
  await at('#guest-login').waitFor();
  assert.equal(await form.count(),0);
  const previewUrl=base+'/sample/TH/demo-04';
  const statusOf=url=>page.evaluate(u=>fetch(u).then(r=>r.status),url);
  assert.equal(await statusOf(previewUrl),401);
  await at('#guest-login').click();
  await login();
  assert.equal(await statusOf(base+'/sample/TH/demo-87'),404);
  assert.equal(await rows.count(),0);
  assert.ok(await field('country').filter({visible:true}).count()===9);
  assert.equal(await caption.innerText(),'共 — 条');
  assert.equal(queries.length,0);

  await t.test('No implicit request. Cross-page checked and filtered downloads, sorting and size changes',async()=>{
    await read();
    assert.deepEqual(queries,[{site:'TH'}]);
    assert.equal(await rows.count(),10);
    assert.equal(await rows.first().getAttribute('data-selection-item'),'demo-09');
    assert.match(await id('04').innerText(),/THB 593/);
    assert.match(await id('04').innerText(),/¥146/);
    const all=form.locator('thead input');
    const clear=form.getByRole('button',{name:'取消勾选'});
    assert.ok(await clear.isHidden());
    await id('04').locator('[data-item-check]').check();
    assert.ok(await all.evaluate(n=>n.indeterminate));
    assert.equal(await form.locator('[data-selection-count]').innerText(),'已勾选 1 个');
    await clear.press('Enter');
    assert.ok(await all.evaluate(n=>document.activeElement===n&&!n.indeterminate&&!n.checked));
    assert.ok(await clear.isHidden());
    assert.equal(await form.locator('[data-item-check]:checked').count(),0);
    await all.check();
    assert.match(await caption.innerText(),/本页已选 10 条/);
    const spreadsheet=async()=>{
      const [file]=await Promise.all([page.waitForEvent('download'),form.locator('[data-selection-export]').click()]);
      assert.equal(file.suggestedFilename(),'星轨样表-选品-TH.csv');
      const bytes=[];
      for await(const part of await file.createReadStream())bytes.push(part);
      await file.delete();
      return Buffer.concat(bytes).toString().trimEnd().split('\r\n').slice(1);
    };
    assert.equal((await spreadsheet()).length,10);
    assert.ok(await prev.isDisabled());
    for(let i=0;i<3;i++)await next.click();
    assert.ok(await next.isDisabled());
    assert.equal(await caption.innerText(),'共 32 条 · 4 / 4');
    assert.equal(await rows.count(),2);
    assert.equal(await form.locator('[data-item-check]:checked').count(),0);
    await rows.last().locator('[data-item-check]').check();
    assert.equal(await form.locator('[data-selection-count]').innerText(),'已勾选 11 个');
    const picked=await spreadsheet();
    assert.equal(picked.length,11);
    assert.ok(picked.at(-1).includes(await rows.last().getAttribute('data-selection-item')));
    await clear.click();
    await prev.click();
    await field('pageSize').selectOption('20');
    assert.equal(await rows.count(),20);
    await next.click();
    assert.equal(await rows.count(),12);
    await order('price').click();
    assert.equal(await rows.first().getAttribute('data-selection-item'),'demo-32');
    await order('price').click();
    assert.equal(await rows.first().getAttribute('data-selection-item'),'demo-01');
    await order('rating').click();
    await order('rating').click();
    await next.click();
    assert.equal(await rows.last().locator('[data-measure=rating]').innerText(),'—');
    assert.equal(await id('28').locator('[data-measure=price] small').innerText(),'—');
    const sorted=await rows.allTextContents();
    await all.check();
    assert.equal(await form.locator('[data-selection-count]').innerText(),'已勾选 12 个');
    await clear.click();
    assert.equal(await caption.innerText(),'共 32 条 · 2 / 2');
    assert.equal(await form.locator('[data-item-check]:checked').count(),0);
    assert.deepEqual(await rows.allTextContents(),sorted);
    assert.equal((await spreadsheet()).length,32);
    assert.equal(writes.length+offers.length,0);
    assert.equal(queries.length,1);
    await reset.click();
  });

  await t.test('Thai categories, text, shop and local prices remain in the browser. Empty and invalid criteria',async()=>{
    await field('category').click();
    await at('[data-selection-category-search]').fill('收纳盒');
    await at('[data-category-key][value=收纳盒]').check();
    await page.keyboard.press('Escape');
    await field('keyword').fill('  折叠 ');
    await field('shop').fill('收纳屋');
    await field('minPrice').fill('590');
    await field('maxPrice').fill('590.00');
    await field('minSales').fill('389');
    await field('maxSales').fill('389');
    await read();
    assert.equal(await rows.count(),1);
    await form.locator('thead input').check();
    await form.locator('[data-selection-clear]').click();
    assert.equal(await field('shop').inputValue(),'收纳屋');
    assert.equal(await field('keyword').inputValue(),'  折叠 ');
    assert.match(await field('category').innerText(),/收纳盒/);
    assert.ok(await id('01').isVisible());
    assert.deepEqual(queries.at(-1),{site:'TH'});
    assert.equal(page.url(),base);
    const before=queries.length;
    await field('maxSales').fill('388');
    await query.click();
    await message('最低销量不能高于');
    assert.ok(await field('maxSales').evaluate(n=>n===document.activeElement));
    assert.equal(queries.length,before);
    await field('maxSales').fill('400');
    await field('keyword').fill('不存在的样本');
    await read();
    assert.equal(await rows.count(),0);
    assert.equal(await at('.selection-empty').innerText(),'没有符合条件的模拟商品');
    assert.ok(await form.locator('thead input').isDisabled());
    await reset.click();
    assert.equal(await field('keyword').inputValue(),'');
    assert.equal(await field('category').innerText(),'请选择');
  });
  await t.test('Adjacent sales and white-label screening, usable with stock, dark, light, compact and system appearance',async()=>{
    const before=queries.length;
    await field('whiteLabel').check();
    assert.equal(queries.length,before);
    await read();
    assert.equal(await form.locator('th[aria-sort=descending] button').getAttribute('data-selection-sort'),'growth');
    assert.equal(await rows.first().getAttribute('data-selection-item'),'demo-04');
    assert.equal(await rows.first().locator('[data-measure=growth]').innerText(),'+302');
    assert.equal(await caption.innerText(),'共 16 条 · 1 / 2');
    const values=(await form.locator('[data-measure=growth]').allInnerTexts()).map(Number);
    assert.ok(values.every((x,i)=>x>0&&(!i||x<=values[i-1])));
    await field('inStock').check();
    assert.equal(await rows.count(),4);
    await fit();
    await shot('white-stock');
    await field('inStock').uncheck();
    await page.emulateMedia({colorScheme:'dark'});
    for(const [width,theme,density] of [[1440,'dark','compact'],[1280,'system','standard'],[768,'light','compact'],[390,'dark','standard'],[320,'light','standard']]){
      await page.setViewportSize({width,height:850});
      await appearance(theme,density);
      await fit();
      assert.equal(await rows.count(),10);
      assert.equal(await at('html').getAttribute('data-xg-theme'),theme==='light'?'light':'dark');
      const overflow=await at('.selection-scroll').evaluate(n=>[n.scrollWidth>n.clientWidth,n.scrollHeight>n.clientHeight]);
      if(width<900)assert.equal(overflow[0],true);
      if(density==='standard')assert.equal(overflow[1],true);
      await at('.selection-scroll').evaluate(n=>n.scrollTo(n.scrollWidth,n.scrollHeight));
      assert.ok(await at('.selection-scroll').evaluate(n=>Math.abs(n.querySelector('th').getBoundingClientRect().top-
        n.getBoundingClientRect().top)<=2&&n.querySelector('tbody tr:last-child').getBoundingClientRect().bottom<=
        n.getBoundingClientRect().bottom+1),'column heading and final row must be reachable');
      await at('.selection-scroll').evaluate(n=>n.scrollTo(0,0));
      await shot('selection-'+width);
    }
    await page.setViewportSize({width:1440,height:900});
    await appearance('dark','compact');
    const [preview]=await Promise.all([context.waitForEvent('page'),id('04').locator('a').click()]);
    await preview.waitForLoadState();
    assert.equal(preview.url(),previewUrl);
    assert.ok(await preview.evaluate(()=>!window.opener));
    await preview.locator('html[data-xg-theme=dark][data-xg-density=compact]').waitFor();
    assert.match(await preview.locator('article').innerText(),/THB 593 · ¥146/);
    await preview.setViewportSize({width:320,height:640});
    await fit(preview);
    await shot('preview-dark',preview);
    await appearance('light','standard');
    await preview.locator('html[data-xg-theme=light]').waitFor();
    await preview.close();
    assert.equal(queries.length,before+1);
  });
  await t.test('Favorite readback, recovery after a lost reply, cross-site isolation and stale concurrent tabs',async()=>{
    await star('04').focus();
    await page.keyboard.press('Space');
    await message('已收藏 ·');
    assert.equal(await star('04').getAttribute('aria-pressed'),'true');
    assert.ok(await star('04').evaluate(n=>n===document.activeElement));
    await field('favorite').check();
    assert.equal(await rows.count(),1);
    await country('US');
    assert.equal(await rows.count(),0);
    await form.locator('[name=category]:enabled').waitFor();
    assert.equal(await field('category').innerText(),'请选择');
    await read();
    assert.equal(await rows.count(),0);
    await country('TH');
    await read();
    assert.equal(await rows.count(),1);
    const second=await context.newPage();
    await second.goto(base);
    await second.locator('.selection-sample [type=submit]').click();
    await second.locator('[data-selection-item="demo-04"] [data-item-star][aria-pressed=true]').waitFor();
    loseWrite=true;
    await star('04').click();
    await message('避免重复操作');
    assert.ok(await star('04').isDisabled());
    assert.equal(await star('04').getAttribute('title'),'收藏状态待核对');
    assert.equal(writes.length,2);
    await second.locator('[data-selection-item="demo-04"] [data-item-star]').click();
    await second.locator('[data-selection-status]').filter({hasText:'避免重复操作'}).waitFor();
    await second.close();
    assert.deepEqual(writes.map(r=>r[1]),[200,200,409]);
    await read();
    assert.equal(await rows.count(),0);
    await field('favorite').uncheck();
    assert.equal(await star('04').getAttribute('aria-pressed'),'false');
    await reset.click();
  });
  await t.test('176: all local boards support independent categories and repeated queries without a credit check',async()=>{
    const modal=at('[data-selection-categories]');
    const menuSearch=at('[data-selection-category-search]');
    const pick=name=>modal.getByRole('checkbox',{name,exact:true});
    const before=queries.length,priorWrites=writes.length;
    const sites=['US','JP','TH','SG','MY','PH','VN','MX','GB'];
    for(const [i,site] of sites.entries()){
      await country(site);
      assert.equal(await rows.count(),0);
      await field('category').click();
      await modal.waitFor();
      assert.equal(await menuSearch.inputValue(),'');
      assert.equal(await modal.locator('input:is(:checked,:indeterminate)').count(),0);
      await menuSearch.fill('收纳盒');
      await pick('收纳盒').check();
      assert.ok(await pick('家居收纳').evaluate(n=>n.indeterminate));
      await page.keyboard.press('Escape');
      assert.equal(queries.length,before+i*2);
      for(let attempt=0;attempt<2;attempt++){
        await read();
        assert.deepEqual(queries.at(-1),{site});
        assert.equal(await rows.count(),7,site);
        assert.deepEqual(await rows.locator('.selection-leaf').allTextContents(),Array(7).fill('收纳盒'));
        assert.ok((await rows.locator('td:nth-child(2) small').allTextContents()).every(s=>s.endsWith(' · '+site)));
        assert.doesNotMatch(await form.innerText(),/剩余次数|充值余额|会员|付费|购买套餐|使用上限/);
      }
      if(site==='JP'||site==='MX'){
        await appearance(site==='JP'?'dark':'light',site==='JP'?'compact':'standard');
        await field('category').click();
        await modal.waitFor();
        assert.ok(await pick('收纳盒').isChecked());
        await fit();
        await shot('selection-categories-'+site);
        await page.keyboard.press('Escape');
      }
    }
    assert.equal(queries.length,before+sites.length*2);
    assert.equal(writes.length,priorWrites);
    await reset.click();
    assert.equal(await field('category').innerText(),'请选择');
    assert.equal(await form.locator('[name=country]:checked').inputValue(),'TH');
    assert.equal(await rows.count(),0);
  });
  assert.equal(offers.length,0);
  await checkLocalOffers(t,{page,base,context,intercept,offers,fit,appearance,id,read,reset,form,field,
    country,rows,star,message,login,statusOf,advance:()=>{clockOffset+=86400001;},directory});
  await t.test('Late responses, malformed rows, navigation history and account expiration',async()=>{
    let release,ready;
    const blocked=new Promise(r=>{release=r;});
    const seen=new Promise(r=>{ready=r;});
    holdList=async()=>{ready();await blocked;};
    await query.click();
    await seen;
    await country('GB');
    await read();
    const source=id('09').locator('[data-selection-source]');
    await source.click();
    await form.locator('#sample-sources:popover-open .selection-source-note').waitFor();
    await page.keyboard.press('Escape');
    const manual=offers.length;
    assert.match(await source.innerText(),/模拟同款 · 2 家/);
    const pending=page.waitForResponse(res=>res.url()===origin+prefix+'list');
    release();
    await (await pending).finished();
    assert.match(await rows.first().innerText(),/GBP/);
    await read();
    assert.match(await source.innerText(),/模拟同款 · 2 家/);
    assert.equal(offers.length,manual);
    breakList=true;
    await query.click();
    await message('跳过 1 条');
    assert.equal(await rows.count(),10);
    assert.match(await caption.innerText(),/共 31 条/);
    await read();
    await next.click();
    await field('keyword').fill('未提交草稿');
    const before=queries.length;
    await at('#nav-slot a[href="/tk/intro"]').first().click();
    await page.goBack();
    await form.waitFor();
    assert.equal(await caption.innerText(),'共 32 条 · 2 / 4');
    assert.equal(await field('keyword').inputValue(),'未提交草稿');
    assert.equal(queries.length,before);
    assert.ok(!JSON.stringify(await page.evaluate(()=>history.state)).includes('未提交草稿'));
    clockOffset+=86400001;
    await query.click();
    await at('#login').waitFor();
    assert.equal(await form.count(),0);
    assert.equal(await statusOf(previewUrl),401);
    await login();
    assert.equal(await field('keyword').inputValue(),'');
    assert.equal(await rows.count(),0);
    assert.ok(await at('[name=country][value=TH]').isChecked());
  });
  for(const input of queries)assert.deepEqual(Object.keys(input),['site']);
  assert.deepEqual(errors,[]);
});
