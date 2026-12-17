import assert from 'node:assert/strict';
import {test} from 'node:test';
import {fileURLToPath} from 'node:url';
import {Readable} from 'node:stream';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {fixture} from './acceptance-fixture.mjs';

const origin='http://127.0.0.1:18497';
const site={sellerId:'9007199254740993100',region:'TH',origin:'https://seller-th.tiktok.com',
  name:'模拟店',bindingKey:'9007199254740993200TH'};
// The bytes deliberately carry no business columns or guessed financial values.
const sample=Buffer.from('\ufeffA,B\r\n01,"02,03"\r\n');
const bytes=async download=>{
  const chunks=[];
  for await(const part of await download.createReadStream())chunks.push(part);
  return Buffer.concat(chunks);
};

test('93/142/153: only deliver explicitly supplied local file bytes to the active website view',async t=>{
  const calls=[],errors=[],downloads=[],attempts=[];
  let source,intercept;
  const f=await fixture(t,{origin,csvSample:async(page,query)=>{
    calls.push({page,query});
    return source?.()??{bytes:sample};
  }});
  const device=await f.device();
  await f.request('device/shops/bind',device,{shop:site});
  const {cookie}=await f.website();
  const reports=fileURLToPath(new URL('../reports/',import.meta.url));
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-background-networking','--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const context=await browser.newContext({serviceWorkers:'block',locale:'zh-CN'});
  await context.addCookies([{name:'xinggui_session',value:cookie.split('=')[1],url:origin,httpOnly:true}]);
  await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url()),path=url.pathname;
    const isExport=path.startsWith('/api/v1/export/');
    if(url.origin!==origin||req.method()!=='GET'||path.startsWith('/api/')&&!isExport&&path!=='/api/v1/overview'){
      errors.push(req.method()+' '+path);
      return route.abort();
    }
    if(path==='/favicon.ico')return route.fulfill({status:204});
    if(isExport)attempts.push(path+url.search);
    const request=Object.assign(Readable.from([]),{url:path+url.search,method:'GET',headers:await req.allHeaders()});
    const reply=await new Promise(resolve=>{
      let status,headers;
      f.dispatch(request,{writeHead(code,h){status=code;headers=h;},end(body){resolve({status,headers,body});}});
    });
    if(isExport&&intercept)await intercept(reply);
    await route.fulfill(reply);
  });
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('download',d=>downloads.push(d));
  const button=page.locator('[data-read-csv]'),status=page.locator('[data-csv-progress]');
  const open=async uri=>{
    await page.goto(origin+'/tk/'+uri);
    await button.waitFor();
  };
  const save=async name=>{
    const result=page.waitForEvent('download');
    await button.press('Enter');
    const download=await result;
    assert.equal(download.suggestedFilename(),name);
    assert.deepEqual(await bytes(download),sample);
    await download.delete();
    assert.ok(await button.isEnabled());
  };
  await t.test('money: shop ID, currency, sort and closed filter, no paging or group sort',async()=>{
    await open('deposits?shop='+site.sellerId+'&currency=THB&closed=no&withdraw=part&sort=available&direction=asc&groupSort=frozen&page=5&size=100');
    source=()=>({bytes:sample,disposition:"attachment; filename*=UTF-8''%E6%A0%B7%E6%9C%AC.csv"});
    await save('样本.csv');
    assert.deepEqual(calls.at(-1),{page:'deposits',query:{keyword:site.sellerId,currency:'THB',banned:'0',status:'partial',sort:'withdrawable_asc'}});
    await open('funds?shelf=active&sort=current&size=50');
    source=()=>({bytes:sample,disposition:"attachment; filename*=UTF-8''..%2Fbad.csv"});
    await save('funds.csv');
    assert.deepEqual(calls.at(-1),{page:'funds',query:{shelved:'exclude',sort:'payout_desc'}});
  });
  await t.test('violations: current filters, no unsubmitted draft and no wider result on an unsupported constraint',async()=>{
    await open('violations?keyword=A%26B&dueDays=7&appeal=actionable&punishment=order_limit&sort=deadline_desc');
    const keyword=page.locator('[name=keyword]');
    await keyword.fill('不要提交的草稿');
    source=()=>({bytes:sample,disposition:'attachment; filename="local-example.csv"'});
    await save('local-example.csv');
    assert.equal(await keyword.inputValue(),'不要提交的草稿');
    assert.deepEqual(calls.at(-1),{page:'violations',query:{keyword:'A&B',appeal:'pending',punishment:'order_limit',dueDays:'7',sort:'deadline_desc'}});
    await open('violations?storeQuery=shop');
    await button.click();
    await status.filter({hasText:'保留原筛选'}).waitFor();
    assert.equal(attempts.length,3);
  });
  await t.test('fail closed on empty and HTML data, retry while keeping the view and block double submission',async()=>{
    await open('violations');
    await page.setViewportSize({width:320,height:760});
    await page.locator('#appearance [name=theme]').selectOption('dark');
    await page.locator('#appearance [name=density]').selectOption('compact');
    await page.locator('[data-only-due]').check();
    source=()=>({bytes:Buffer.alloc(0)});
    await button.click();
    await status.filter({hasText:'导出失败'}).waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    source=undefined;
    intercept=reply=>{reply.headers['Content-Type']='text/html';reply.body='<p>login</p>';};
    await button.click();
    await status.filter({hasText:'导出失败'}).waitFor();
    assert.equal(downloads.length,3);
    const hold=Promise.withResolvers(),started=Promise.withResolvers();
    intercept=async()=>{started.resolve();await hold.promise;};
    const d=page.waitForEvent('download');
    await button.click();
    await started.promise;
    assert.ok(await button.isDisabled());
    await button.evaluate(el=>el.click());
    hold.resolve();
    const received=await d;
    assert.equal(received.suggestedFilename(),'tk-violations.csv');
    assert.deepEqual(await bytes(received),sample);
    await received.delete();
    assert.deepEqual(calls.at(-1),{page:'violations',query:{dueSoon:'1'}});
    assert.equal(attempts.length,6);
  });
  await t.test('switching filters retires a pending response and session expiry ends the flow',async()=>{
    const hold=Promise.withResolvers(),started=Promise.withResolvers(),done=Promise.withResolvers();
    intercept=async()=>{started.resolve();await hold.promise;done.resolve();};
    await button.click();
    await started.promise;
    await page.locator('[data-only-due]').uncheck();
    hold.resolve();
    await done.promise;
    assert.ok(await button.isEnabled());
    assert.equal(new URL(page.url()).searchParams.has('dueSoon'),false);
    intercept=undefined;
    f.advance(86400000);
    await button.click();
    await page.locator('#login').waitFor();
    assert.equal(downloads.length,4);
    assert.equal(calls.length,7);
    assert.equal(attempts.length,8);
    assert.deepEqual(errors,[]);
  });
});
