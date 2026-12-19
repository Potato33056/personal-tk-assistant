// Real browser downloads over an ephemeral loopback service. No installed
// extensions, stored profile, external account or merchant requests.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {previewShopPlan} from './preview-shops.mjs';
import {when} from './web-table.js';
import {fixture} from './acceptance-fixture.mjs';

const reports=fileURLToPath(new URL('../reports/',import.meta.url));
const output=join(reports,'operations-sample-sheets');
const save=process.argv.includes('--keep-samples');
test('93/142/153: personal exports keep applied order, separate selections and the signed-in owner',async t=>{
  let app;
  const server=createServer((req,res)=>app.dispatch(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin='http://127.0.0.1:'+server.address().port;
  app=await fixture(t,{origin,fixtureMode:false,now:Date.now});
  await previewShopPlan(origin).populate(app.db);
  // The preview catalog uses V- and P- labels, which must not be usable as
  // actual owner ticket/product pairs. Give these isolated rows numeric IDs.
  let ticket=9234567890123456789n;
  for(const {shop_key,snapshot} of (await app.db.query('SELECT shop_key,snapshot FROM operations_shops')).rows){
    for(const r of snapshot?.violations?.records||[]){
      r.record_id=String(ticket++);
      delete r.product_id;
    }
    await app.db.query('UPDATE operations_shops SET snapshot=$1 WHERE shop_key=$2',[JSON.stringify(snapshot),shop_key]);
  }
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-background-networking','--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({acceptDownloads:true,serviceWorkers:'block',viewport:{width:1280,height:800}});
  await ctx.route('**/*',route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const p=await ctx.newPage(),errors=[];
  p.setDefaultTimeout(8000);
  p.on('pageerror',e=>errors.push(e.message));
  const login=async()=>{
    const {cookie}=await app.website();
    await ctx.addCookies([{name:'xinggui_session',value:cookie.split('=')[1],url:origin,httpOnly:true}]);
  };
  await login();
  const button=p.locator('[data-read-csv]'),checks=p.locator('tbody .web-export-check');
  const download=async title=>{
    const [d]=await Promise.all([p.waitForEvent('download'),button.click()]);
    assert.equal(d.suggestedFilename(),'星轨-'+title+'.csv');
    const bytes=[];
    for await(const part of await d.createReadStream())bytes.push(part);
    await d.delete();
    const text=Buffer.concat(bytes).toString();
    assert.doesNotMatch(text,/星轨样表|ownerExport|xinggui_session|http:|https:/);
    return text.trimEnd().split('\r\n').slice(1);
  };
  await p.goto(origin+'/tk/violations');
  assert.equal((await download('违规记录')).length,42);
  const firstId=()=>p.locator('[data-ops-record]').first().getAttribute('data-ops-record');
  const a=await firstId();
  await checks.first().check();
  await p.locator('[data-page-number="2"]').click();
  const b=await firstId();
  await checks.first().check();
  assert.equal(await button.innerText(),'导出已选 (2)');
  const chosen=await download('违规记录');
  assert.equal(chosen.length,2);
  assert.ok(chosen[0].includes(a)&&chosen[1].includes(b));
  const [file]=await Promise.all([p.waitForEvent('download'),p.locator('[data-penalty-sheet]').click()]);
  assert.equal(file.suggestedFilename(),'penalties.csv');
  const chunks=[];
  for await(const chunk of await file.createReadStream())chunks.push(chunk);
  await file.delete();
  const [header,...links]=Buffer.concat(chunks).toString().trimEnd().split('\r\n');
  assert.match(header,/授权标识.+店铺 ID.+站点.+记录 ID.+商品 ID/);
  assert.equal(links.length,2);
  assert.ok(links.some(r=>r.includes(a))&&links.some(r=>r.includes(b)));
  assert.ok(links.every(r=>r.includes(a)||r.includes(b)));
  assert.doesNotMatch(links.join(''),/xinggui_session|https?:|ownerExport/);
  await p.getByRole('button',{name:'取消勾选'}).click();
  assert.equal(await button.innerText(),'导出筛选结果 (42)');
  for(const [page,title] of [['deposits','保证金'],['funds','在途资金']]){
    await p.goto(origin+'/tk/'+page);
    await checks.first().check();
    assert.equal((await download(title)).length,1);
    await p.locator('thead .web-export-check').check();
    assert.equal((await download(title)).length,await checks.count());
    await p.setViewportSize({width:390,height:800});
    await p.locator('#appearance [name=theme]').selectOption('dark');
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await login();
  await button.click();
  await p.locator('[data-csv-progress]').filter({hasText:'已变化'}).waitFor();
  assert.deepEqual(errors,[]);
});

test('93, 142, 153 · signed simulated shops download only the displayed list, in applied order',async t=>{
  const errors=[],downloads=[],paths=[];
  let app;
  const server=createServer((req,res)=>app.dispatch(req,res));
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(()=>{server.closeAllConnections();server.close();});
  const origin='http://127.0.0.1:'+server.address().port;
  const plan=previewShopPlan(origin);
  app=await fixture(t,{origin,sampleSheetKeys:plan.keys,now:Date.now});
  await plan.populate(app.db);
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-background-networking','--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,
    viewport:{width:1440,height:900}});
  let intercept;
  await ctx.route('**/*',async route=>{
    const req=route.request(),u=new URL(req.url());
    if(u.origin!==origin||req.method()!=='GET'||(u.pathname.startsWith('/api/')&&u.pathname!=='/api/v1/overview')){
      errors.push(req.method()+' '+u.pathname);
      return route.abort();
    }
    if(u.pathname==='/favicon.ico')return route.fulfill({status:204});
    if(u.pathname==='/api/v1/overview'){
      paths.push(u.pathname+u.search);
      if(intercept)return intercept(route);
    }
    return route.continue();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(13000);
  p.on('pageerror',e=>errors.push(e.message));
  p.on('download',d=>downloads.push(d.suggestedFilename()));
  const button=p.getByRole('button',{name:'导出星轨样表 CSV',exact:true});
  const status=p.locator('[data-csv-progress]');
  const open=async path=>{
    await p.goto(origin+'/tk/'+path);
    await button.waitFor();
    assert.match(await p.locator('.web-pages').innerText(),/仅模拟店/);
  };
  const download=async (title,expected,keep=false)=>{
    const [d]=await Promise.all([p.waitForEvent('download'),button.press('Enter')]);
    assert.equal(d.suggestedFilename(),'星轨样表-'+title+'.csv');
    const chunks=[];
    for await(const part of await d.createReadStream())chunks.push(part);
    const bytes=Buffer.concat(chunks);
    assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');
    const [head,...rows]=bytes.subarray(3).toString().trimEnd().split('\r\n');
    assert.ok(head.startsWith('"星轨样表 · '+title+'"'));
    if(title==='保证金')assert.match(head,/"账户同步（北京）","流水同步（北京）","数据提示"$/);
    if(title==='在途资金')assert.match(head,/"摘要同步（北京）","回款同步（北京）","数据提示"$/);
    assert.equal(rows.length,expected);
    assert.ok(rows.every(r=>r.startsWith('"模拟店",')));
    assert.doesNotMatch(bytes.toString(),/bindingKey|http:|https:|xinggui_session|sheetRevision/);
    if(save&&keep)await d.saveAs(join(output,d.suggestedFilename()));
    await d.delete();
    await status.filter({hasText:'已生成星轨样表'}).waitFor();
    assert.ok(await button.isEnabled());
    return rows;
  };
  const layout=async (name,width,theme,density)=>{
    await p.setViewportSize({width,height:820});
    await p.locator('#appearance [name=theme]').selectOption(theme);
    await p.locator('#appearance [name=density]').selectOption(density);
    const footer=p.locator('.web-pages');
    await footer.scrollIntoViewIfNeeded();
    assert.ok(await footer.evaluate(f=>document.documentElement.scrollWidth<=innerWidth&&f.scrollWidth<=f.clientWidth+1));
    if(save)await footer.screenshot({path:join(output,name+'.png')});
  };
  const refresh=async()=>{
    await p.locator('#session [data-action=refresh]').click();
    await p.locator('#workspace[aria-busy=true]').waitFor({state:'detached'});
  };
  if(save)await mkdir(output,{recursive:true});
  await p.goto(origin+'/tk/violations');
  await p.locator('[data-violation-export]').waitFor();
  assert.equal(await button.count(),0);
  const login=async()=>{
    const {cookie}=await app.website();
    await ctx.addCookies([{name:'xinggui_session',value:cookie.split('=')[1],url:origin,httpOnly:true}]);
  };
  await login();
  await t.test('record order, previous pages, draft, direct filter, empty results and narrow theme',async()=>{
    await open('violations?sort=created&direction=asc');
    const ids=()=>p.locator('[data-ops-record]').evaluateAll(els=>els.map(el=>el.dataset.opsRecord));
    const all=await ids();
    for(const n of [2,3]) {
      await p.locator('[data-page-number="'+n+'"]').click();
      all.push(...await ids());
    }
    assert.equal(all.length,42);
    assert.equal((await ids()).length,2);
    await layout('violations-light',1440,'light','standard');
    await layout('violations-dark-320',320,'dark','compact');
    await p.locator('[name=keyword]').fill('尚未提交');
    const rows=await download('违规记录',42,true);
    for(const [i,id] of all.entries())assert.ok(rows[i].includes('"'+id+'"'));
    assert.equal(await p.locator('[name=keyword]').inputValue(),'尚未提交');
    await p.locator('[name=keyword]').press('Enter');
    assert.ok(await button.isDisabled());
    await open('violations?dueDays=3&sort=deadline');
    await download('违规记录',(await ids()).length);
  });
  await t.test('store keyword narrows every page of the simulated violation download, with a separate unsubmitted draft',async()=>{
    await open('violations');
    const input=p.locator('[name=keyword]');
    for(const term of ['北美家居店','野径家居','99120000000000011']){
      await input.fill(term);
      await input.press('Enter');
      assert.equal(await p.locator('[data-ops-record]').count(),6);
      await input.fill('海风百货');
      const rows=await download('违规记录',6);
      assert.ok(rows.every(row=>row.includes('"US"')&&row.includes('北美家居店')&&!row.includes('海风百货')));
    }
    await input.press('Enter');
    assert.equal(await p.locator('[data-ops-record]').count(),10);
    assert.ok((await download('违规记录',10)).every(row=>row.includes('"TH"')));
    await input.fill('DEMO-TH');
    await input.press('Enter');
    assert.ok(await button.isDisabled());
    await p.locator('[data-ops-reset]').click();
    assert.equal((await download('违规记录',42)).length,42);
  });
  await t.test('health cards, return and applied store constraints keep the same rows through a multi-page sheet',async()=>{
    const card=title=>p.locator('.metrics-health a').filter({hasText:title});
    const params=()=>new URL(p.url()).searchParams;
    const recordIds=()=>p.locator('[data-ops-record]').evaluateAll(els=>els.map(el=>el.dataset.opsRecord));
    const checkStores=()=>{
      assert.equal(params().get('storeKind'),'severe');
      assert.equal(params().get('unreplied'),'1');
    };
    await p.goto(origin+'/tk/health');
    await p.locator('[data-shop-trigger]').click();
    await p.locator('#shop-choices [role=option]').filter({hasText:'DEMO-PH'}).click();
    const selected=params().get('shop');
    assert.ok(plan.keys.includes(selected));
    assert.equal(await card('临期申诉').locator('strong').innerText(),'1');
    await card('临期申诉').click();
    assert.equal(params().get('shop'),selected);
    assert.equal(params().get('dueDays'),'3');
    assert.equal((await recordIds()).length,1);
    assert.ok((await download('违规记录',1))[0].includes('"PH"'));
    await p.goBack();
    await p.locator('[data-shop-clear]').click();
    await p.locator('[data-quick-filter=kind][value=severe]').click();
    await p.locator('[name=unreplied]').check();
    assert.equal(await card('待处理违规').locator('strong').innerText(),'7');
    await card('待处理违规').click();
    checkStores();
    assert.equal((await recordIds()).length,7);
    const group=rows=>rows.every(row=>/,"(PH|VN|MY)",/.test(row));
    assert.ok(group(await download('违规记录',7)));
    await p.goBack();
    await card('违规记录').click();
    await layout('health-scope',1280,'light','standard');
    await p.locator('[data-sort=created]').first().click();
    const ids=await recordIds();
    await p.locator('[data-page-number="2"]').click();
    ids.push(...await recordIds());
    checkStores();
    assert.equal(ids.length,21);
    await p.locator('[name=keyword]').fill('未提交的条件');
    const rows=await download('违规记录',21);
    assert.ok(group(rows));
    for(const [i,id] of ids.entries())assert.ok(rows[i].includes('"'+id+'"'));
    await p.locator('[data-ops-reset]').click();
    assert.equal((await download('违规记录',42)).length,42);
    await p.goto(origin+'/tk/health?unreplied=1&kind=severe');
    await card('已封店').click();
    await layout('health-closed',360,'dark','compact');
    checkStores();
    const input=p.locator('[name=keyword]');
    await input.fill('DEMO-VN');
    await input.press('Enter');
    checkStores();
    assert.equal(params().get('tag'),'banned');
    assert.equal(await p.locator('[data-shelf-site]').count(),1);
    await p.locator('[data-ops-reset]').click();
    assert.equal(params().has('storeKind')||params().has('unreplied'),false);
    assert.equal(await p.locator('[data-shelf-site]').count(),7);
  });
  await t.test('deposit currency, in-transit amount, original currency and shelf filters',async()=>{
    await open('deposits?withdraw=all&sort=balance&direction=asc');
    await layout('deposits-light',1280,'light','standard');
    const all=await download('保证金',8,true);
    const keys=await p.locator('.money-stores [data-ops-shop]').evaluateAll(ns=>ns.map(n=>JSON.parse(n.dataset.opsShop)[0]));
    assert.equal(keys.length,8);
    for(const [i,id] of keys.entries())assert.ok(all[i].includes('"\''+id+'"'));
    await p.locator('[data-money-filters] [name=currency]').selectOption('USD');
    const usd=await download('保证金',6);
    assert.ok(usd.every(row=>row.includes('"USD"')));
    const amounts=p.locator('.money-stores [data-sort=frozen]');
    for(const step of ['desc','asc','']) {
      await amounts.click();
      const url=new URL(p.url());
      assert.equal(url.searchParams.get('currency'),'USD');
      assert.equal(url.searchParams.get('direction'),step||null);
      const sorted=await download('保证金',6);
      const ids=await p.locator('.money-stores [data-ops-shop]').evaluateAll(ns=>ns.map(n=>JSON.parse(n.dataset.opsShop)[0]));
      for(const [i,id] of ids.entries())assert.ok(sorted[i].includes(id));
    }
    await open('funds');
    await download('在途资金',8,true);
    await p.locator('[data-money-filters] [name=currency]').selectOption('USD');
    const [us]=await download('在途资金',1);
    assert.match(us,/"US","USD","1087.60","1002.18"/);
    await open('funds?shelf=only');
    const [shelved]=await download('在途资金',1);
    assert.match(shelved,/"GB"/);
    await layout('funds-dark',390,'dark','compact');
  });
  await t.test('the file and table share clocks and error messages after a partial read in the local fixture',async()=>{
    const {rows:[{summary}]}=await app.db.query("SELECT summary FROM operations_shops WHERE region='US'");
    const write=fields=>app.db.query("UPDATE operations_shops SET summary=$1::jsonb WHERE region='US'",[JSON.stringify(fields)]);
    const initial=downloads.length;
    await open('funds');
    const at=Date.now()-60000,old=at-7200000;
    const next=structuredClone(summary);
    delete next.funds.value.funds.statement;
    next.funds.value.funds.statement_error='failed';
    next.funds.observedAt=at;
    next.deposit.observedAt=at;
    next.deposit.fieldObservedAt={deposit_flows:old};
    next.deposit.value.deposit_account.flows_error='failed';
    next.deposit.value.deposit_account.refunds_error='skipped';
    delete next.deposit.value.deposit_refunds;
    try {
      await write(next);
      await button.click();
      await status.filter({hasText:'数据已变化'}).waitFor();
      assert.equal(downloads.length,initial);
      await refresh();
      const store=p.locator('.money-stores tr').filter({hasText:'北美家居店'});
      assert.match(await store.innerText(),/摘要未读全/);
      assert.doesNotMatch(await store.innerText(),/未同步/);
      const payments=(await download('在途资金',8)).filter(row=>row.includes('"US"'));
      assert.equal(payments.length,1);
      assert.ok(payments[0].includes('"—","'+when(at)+'","摘要未读全'));
      assert.doesNotMatch(payments[0],/未同步/);
      await open('deposits?withdraw=all');
      assert.match(await store.innerText(),/流水沿用上次[\s\S]*退款已跳过/);
      const deposits=(await download('保证金',8)).filter(row=>row.includes('"US"'));
      assert.equal(deposits.length,1);
      assert.ok(deposits[0].includes('"'+when(at)+'","'+when(old)+'","流水沿用上次 / 退款已跳过'));
    } finally {
      await write(summary);
    }
  });
  for(const [page,change] of [
    ['violations',login],
    ['deposits',()=>app.db.query("UPDATE operations_shops SET web_remark_revision=web_remark_revision+1, web_remark='样表更新' WHERE region='US'")],
    ['funds',()=>ctx.clearCookies()]
  ])await t.test(page+' rechecks the original session and shop list after loading the sample generator',async()=>{
    await open(page);
    const initial=downloads.length,before=paths.length;
    const slow=Promise.withResolvers();
    const resource=origin+'/web-sample-sheet.js';
    await p.route(resource,async route=>{
      await slow.promise;
      await route.continue();
    },{times:1});
    try {
      await Promise.all([p.waitForRequest(resource),button.click()]);
      assert.ok(await button.isDisabled());
      assert.equal(paths.length,before);
      await change();
    } finally {
      slow.resolve();
    }
    if(page==='funds'){
      try {
        await p.locator('#login:visible,[data-read-csv]:enabled').first().waitFor();
        assert.equal(await p.locator('#login').isVisible(),true);
      } finally {await login();}
    }else{
      await p.locator('[data-read-csv]:enabled').waitFor();
      assert.match(await status.innerText(),/数据已变化/);
    }
    assert.equal(paths.length,before+1);
    assert.equal(downloads.length,initial);
  });
  await t.test('leave the original list during module loading, then export the new filter only',async()=>{
    await open('violations');
    const resource=origin+'/web-sample-sheet.js';
    const slow=Promise.withResolvers();
    const initial=downloads.length,before=paths.length;
    await p.route(resource,async route=>{
      await slow.promise;
      await route.continue();
    },{times:1});
    const finished=p.waitForResponse(resource);
    try {
      await Promise.all([p.waitForRequest(resource),button.click()]);
      await p.locator('[name=keyword]').fill('海风百货');
      await p.locator('[name=keyword]').press('Enter');
      assert.equal(await p.locator('[data-ops-record]').count(),10);
    } finally {slow.resolve();}
    await finished;
    const rows=await download('违规记录',10);
    assert.ok(rows.every(row=>row.includes('海风百货')));
    assert.equal(paths.length,before+1);
    assert.equal(downloads.length,initial+1);
  });
  await t.test('hold or reject downloads after changed bindings, expired sessions, aborted reads and unrelated data',async()=>{
    await open('violations');
    const initial=downloads.length;
    await app.db.query("UPDATE operations_shops SET web_remark='改过的备注',web_remark_revision=web_remark_revision+1 WHERE region='US'");
    await button.click();
    await status.filter({hasText:'数据已变化'}).waitFor();
    assert.equal(downloads.length,initial);
    await refresh();
    await login();
    await button.click();
    await status.filter({hasText:'数据已变化'}).waitFor();
    assert.equal(downloads.length,initial);
    await refresh();
    const wait=Promise.withResolvers(),got=Promise.withResolvers();
    intercept=async route=>{
      got.resolve();
      await wait.promise;
      await route.continue().catch(()=>{});
    };
    try {
      await button.click();
      await Promise.race([got.promise,p.waitForTimeout(12000).then(()=>{throw new Error('未收到样表核对请求');})]);
      assert.ok(await button.isDisabled());
      await p.locator('[data-page-number="2"]').click();
    }finally{
      intercept=null;
      wait.resolve();
    }
    await p.locator('[data-page-number="2"][aria-current=page]').waitFor();
    const latest=await download('违规记录',42);
    assert.ok(latest.some(row=>row.includes('改过的备注')));
    assert.equal(downloads.length,initial+1);
    await ctx.clearCookies();
    await button.click();
    await p.locator('#login').waitFor();
    assert.equal(downloads.length,initial+1);
    await login();
    await app.db.query("UPDATE operations_shops SET origin='https://other.invalid' WHERE region='US'");
    await p.goto(origin+'/tk/violations');
    await p.locator('.web-pages').waitFor();
    assert.equal(await button.count(),0);
    assert.deepEqual([...new Set(paths)],['/api/v1/overview']);
    assert.deepEqual(errors,[]);
  });
});
