// Validate the list reached in R29, including the CSV and browser Back.
// This is a check of the local release, not a rule for the original service.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {once} from 'node:events';
import {createServer} from 'node:http';
import {mkdtemp} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';

const pair=process.argv[2];
assert.match(pair,/^pair-r29-[A-Za-z0-9]{6}$/);
const base=new URL('./'+pair+'/',import.meta.url);
const {fixture}=await import(new URL('operations-service/acceptance-fixture.mjs',base));
const {previewShopPlan}=await import(new URL('operations-service/preview-shops.mjs',base));
const reports=fileURLToPath(new URL('reports/',base));

test('R29 simulated shops: health card, violation detail, all matching CSV pages and back',async t=>{
  let app;
  const originServer=createServer((req,res)=>app.dispatch(req,res));
  originServer.listen(0,'127.0.0.1');
  await once(originServer,'listening');
  t.after(()=>{originServer.closeAllConnections();originServer.close();});
  const origin='http://127.0.0.1:'+originServer.address().port;
  const plan=previewShopPlan(origin);
  app=await fixture(t,{origin,sampleSheetKeys:plan.keys,now:Date.now});
  await plan.populate(app.db);
  const output=await mkdtemp(join(reports,'health-sheets-'));
  console.log(output);
  const browser=await chromium.launch({executablePath:testChromeExecutable(fileURLToPath(new URL('../',import.meta.url))),
    headless:true,args:['--disable-background-networking','--disable-extensions','--no-proxy-server',
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  t.after(()=>browser.close());
  const ctx=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',acceptDownloads:true,colorScheme:'dark',
    viewport:{width:1440,height:900}});
  const errors=[];
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(u.origin!==origin||req.method()!=='GET'||(u.pathname.startsWith('/api/')&&u.pathname!=='/api/v1/overview')){
      errors.push(req.method()+' '+u.pathname);
      return r.abort();
    }
    if(u.pathname==='/favicon.ico')return r.fulfill({status:204});
    return r.continue();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on('pageerror',e=>errors.push(e.message));
  const el=s=>p.locator(s);
  const ready=()=>el('#workspace[aria-busy=true]').waitFor({state:'detached'});
  const button=p.getByRole('button',{name:'导出星轨样表 CSV',exact:true});
  const card=label=>el('.metrics-health a').filter({hasText:label});
  const records=()=>el('[data-ops-record]').evaluateAll(rows=>rows.map(row=>row.dataset.opsRecord));
  const shot=async name=>{
    assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await p.screenshot({path:join(output,name+'.png'),animations:'disabled'});
  };
  const review=async (label,kind,expected,sites,tag)=>{
    const start=p.url();
    const current=card(label);
    await current.waitFor();
    const value=(await current.innerText()).trim().replace(/\s+/g,' ');
    assert.equal(Number(value.match(/\d+/)?.[0]),expected,value);
    await current.scrollIntoViewIfNeeded();
    await shot(tag+'-health');
    await current.click();
    await button.waitFor();
    const url=new URL(p.url());
    assert.equal(url.pathname,'/tk/violations');
    const keys=url.searchParams;
    if(kind==='single')assert.ok(keys.get('shop'));
    if(kind==='group'){
      assert.equal(keys.get('storeKind'),'severe');
      assert.equal(keys.get('unreplied'),'1');
    }
    if(kind==='all')for(const key of ['shop','storeKind','unreplied'])assert.ok(!keys.has(key));
    if(label==='临期申诉'){
      assert.equal(keys.get('dueDays'),'3');
      assert.equal(keys.get('sort'),'deadline');
    }
    if(label==='待处理违规')assert.equal(keys.get('appeal'),'pending');
    const ids=await records(),firstPage=ids.length;
    assert.ok(firstPage>0&&firstPage<=expected);
    if(expected>firstPage)for(let i=2;i<=Math.ceil(expected/firstPage);i++){
      await el('[data-page-number="'+i+'"]').click();
      await ready();
      ids.push(...await records());
    }
    assert.equal(ids.length,expected);
    assert.equal(new Set(ids).size,expected);
    const pages=Math.ceil(expected/firstPage);
    const backCount=pages;
    await el('[name=keyword]').fill('未应用的搜索');
    const [download]=await Promise.all([p.waitForEvent('download'),button.press('Enter')]);
    assert.equal(download.suggestedFilename(),'星轨样表-违规记录.csv');
    const chunks=[];
    for await(const chunk of await download.createReadStream())chunks.push(chunk);
    const bytes=Buffer.concat(chunks);
    assert.equal(bytes.subarray(0,3).toString('hex'),'efbbbf');
    const [header,...lines]=bytes.subarray(3).toString().trimEnd().split('\r\n');
    assert.ok(header.startsWith('"星轨样表 · 违规记录",'));
    assert.equal(lines.length,expected);
    const downloaded=lines.map(row=>{
      assert.ok(row.startsWith('"模拟店",'));
      const result=row.match(/,"([A-Z]{2})","(V-[A-Z]{2}-\d+)",/);
      assert.ok(result&&result[2].startsWith('V-'+result[1]+'-'));
      if(sites)assert.ok(sites.includes(result[1]));
      return result[2];
    });
    assert.deepEqual(downloaded,ids);
    await download.saveAs(join(output,'星轨样表-违规记录-'+tag+'.csv'));
    await download.delete();
    await el('[data-csv-progress]').filter({hasText:'已生成星轨样表'}).waitFor();
    assert.equal(await el('[name=keyword]').inputValue(),'未应用的搜索');
    await button.scrollIntoViewIfNeeded();
    await shot(tag+'-sheet');
    for(let n=0;n<backCount&&new URL(p.url()).pathname==='/tk/violations';n++)await p.goBack();
    await current.waitFor();
    await ready();
    assert.equal(p.url(),start);
    assert.equal((await current.innerText()).trim().replace(/\s+/g,' '),value);
    console.log(tag,expected,'matching IDs in view order, pages',pages,'restored',kind);
  };
  await p.goto(origin+'/tk/health');
  await card('临期申诉').waitFor();
  await card('临期申诉').click();
  await el('[data-violation-export]').waitFor();
  assert.equal(await button.count(),0);
  const {cookie}=await app.website();
  await ctx.addCookies([{name:'xinggui_session',value:cookie.split('=')[1],url:origin,httpOnly:true}]);
  await p.goto(origin+'/tk/health');
  await card('临期申诉').waitFor();
  await review('违规记录','all',42,null,'全部');
  await review('临期申诉','all',4,null,'全店临期');
  await review('待处理违规','all',15,null,'全店待处理');
  await el('[data-shop-trigger]').click();
  await el('#shop-choices [role=option]').filter({hasText:'DEMO-PH'}).click();
  await ready();
  await review('临期申诉','single',1,['PH'],'菲律宾临期');
  await review('违规记录','single',8,['PH'],'菲律宾');
  await el('[data-shop-clear]').click();
  await el('[data-quick-filter=kind][value=severe]').click();
  await el('[name=unreplied]').check();
  await ready();
  await p.setViewportSize({width:390,height:820});
  await el('#appearance [name=theme]').selectOption('dark');
  await el('#appearance [name=density]').selectOption('compact');
  await review('待处理违规','group',7,['MY','PH','VN'],'严重且有未回复待处理');
  await review('违规记录','group',21,['MY','PH','VN'],'严重且有未回复');
  assert.deepEqual(errors,[]);
});
