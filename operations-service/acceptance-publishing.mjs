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
import {previewMedia} from '../tests/operations-publishing-media.mjs';
import {previewSources} from '../tests/operations-publishing-sources.mjs';
import {previewData} from '../tests/operations-publishing-data.mjs';
import {previewTiming} from '../tests/operations-publishing-timing.mjs';
import {previewMusic} from '../tests/operations-publishing-music.mjs';

const origin='http://127.0.0.1:18440',base=origin+'/tk/ads/publish';
const reports=fileURLToPath(new URL('../reports/',import.meta.url));
const publish='/api/v1/publishing/';
test('194/198: signed-in local publishing profile workflow without platform access',async t=>{
  const directory=await mkdtemp(join(reports,'operations-publishing-'));
  console.log(directory);
  const db=new PGlite();
  t.after(()=>db.close());
  const account={username:'publish-fixture',password:randomUUID()};
  let clockOffset=0,loseTime=false;
  const server=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true,publishSamples:true,
    now:()=>Date.now()+clockOffset});
  const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true,
    args:['--disable-extensions','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
  t.after(()=>browser.close());
  const context=await browser.newContext({locale:'zh-CN',serviceWorkers:'block',viewport:{width:1440,height:900}});
  const errors=[],calls=[],writes=[];
  let lose=false,loseConnection=false,statsHook;
  const connectionResults=[];
  // Exercise the real web listener in memory, with an allow list for every
  // request. No browser profile, TCP server or third-party connection.
  await context.route('**/*',async route=>{
    const request=route.request(),url=new URL(request.url()),method=request.method();
    if(url.protocol==='blob:'&&url.origin===origin)return route.continue();
    const path=url.pathname,api=path.startsWith('/api/');
    const read=method==='GET'&&(!api||['/api/v1/overview',publish+'accounts',publish+'times'].includes(path));
    const write=method==='POST'&&['/api/v1/login','/api/v1/logout',publish+'labels',publish+'video',
      publish+'cover',publish+'videos',publish+'times',publish+'music',publish+'connection',publish+'library'].includes(path);
    if(url.origin!==origin||(!read&&!write)){errors.push(method+' '+path);return route.abort();}
    if(path==='/favicon.ico')return route.fulfill({status:204});
    if(api)calls.push(method+' '+path);
    const input=request.postDataBuffer();
    const req=Object.assign(Readable.from(input?[input]:[]),{headers:await request.allHeaders(),method,url:path+url.search});
    // HTTP adds this header after the browser interception stage. The in-memory
    // listener must see the same length as the real loopback listener.
    if(input&&[publish+'video',publish+'cover'].includes(path))req.headers['content-length']??=String(input.length);
    const reply=await new Promise(resolve=>{
      let status,headers;
      server.emit('request',req,{writeHead(code,h){status=code;headers=h;},end(body){resolve({status,headers,body});}});
    });
    if(path===publish+'labels'){
      writes.push(reply.status);
      if(lose){lose=false;return route.abort('timedout');}
    }
    if(path===publish+'videos'&&statsHook)await statsHook(JSON.parse(input),reply);
    if(path===publish+'connection'){
      connectionResults.push(reply.status);
      if(loseConnection){loseConnection=false;return route.abort('timedout');}
    }
    if(method==='POST'&&path===publish+'times'&&loseTime){loseTime=false;return route.abort('timedout');}
    await route.fulfill(reply);
  });
  if(context.routeWebSocket)await context.routeWebSocket('**/*',socket=>{errors.push('WebSocket');return socket.close();});
  context.on('page',page=>{page.on('pageerror',err=>errors.push(err.message));page.setDefaultTimeout(7500);});
  const page=await context.newPage();
  const at=sel=>page.locator(sel);
  const table='.pub-table tbody tr';
  const row=(user,p=page)=>p.locator(table).filter({hasText:'@sample_'+user});
  const ready=p=>p.locator('[data-publishing]:not([aria-busy]) .pub-table').waitFor();
  const tab=value=>at('[data-publish-tab="'+value+'"]').click();
  const search=at('.pub-filter [type=search]'),country=at('.pub-filter [name=country]'),tag=at('.pub-filter [name=tag]');
  const all=at('[data-account-all]');
  const save=(p=page)=>p.locator('[data-save-label]').click();
  const status=async (message,p=page)=>p.locator('.pub-status').filter({hasText:message}).waitFor();
  const shot=async name=>{
    const modal=await at('dialog[open]').count()>0;
    if(!modal)await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:join(directory,name+'.png'),fullPage:!modal});
  };
  const fit=async()=>{
    const bad=await page.evaluate(()=>[document.documentElement,document.body,...document.querySelectorAll('[data-publishing],.pub-body,dialog[open],.web-content')]
      .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.tagName,n.className,n.scrollWidth,n.clientWidth]));
    assert.deepEqual(bad,[]);
    const clipped=await at('.pub-list button').evaluateAll(nodes=>nodes.filter(n=>
      n.scrollHeight>n.clientHeight+1 || n.scrollWidth>n.clientWidth+1).map(n=>n.dataset.choose));
    assert.deepEqual(clipped,[]);
  };
  await page.goto(base+'?tab=accounts');
  await at('#guest-login').waitFor();
  assert.deepEqual(calls,['GET /api/v1/overview']);
  assert.equal(await at('[data-publishing]').count(),0);
  await at('#guest-login').click();
  await at('#login [name=username]').fill(account.username);
  await at('#login [name=password]').fill(account.password);
  await at('#login button').click();
  await ready(page);
  assert.equal(await at(table).count(),5);
  assert.equal(await at(table).filter({hasText:'星轨日用'}).count(),2);
  assert.match(await row('travel').innerText(),/重新连接才能发/);
  assert.match(await row('garden').innerText(),/重新连接才能看数据/);
  await shot('accounts');
  await previewSources(t,{page,base,fit,shot,calls,publish});
  assert.deepEqual(errors,[]);
  if(process.argv.includes('--sources'))return;
  await page.goto(base+'?tab=accounts');
  await ready(page);
  await t.test('Visible selection is reversible, hidden selection and live filters survive appearance changes',async()=>{
    const start=calls.length;
    assert.ok(await at('[data-batch=tags]').isDisabled());
    await row('orbit_us').locator('[data-account]').check();
    assert.ok(await all.evaluate(el=>el.indeterminate));
    await country.selectOption('TH');
    await all.check();
    assert.equal(await at(table).count(),2);
    assert.match(await at('.pub-batch').innerText(),/已选 3 个（含筛选外 1 个）/);
    await all.uncheck();
    assert.match(await at('.pub-batch').innerText(),/已选 1 个/);
    await tag.selectOption('主号');
    assert.equal(await at(table).count(),1);
    await all.check();
    await search.fill('不存在');
    assert.equal(await at(table).count(),0);
    assert.ok(await all.isDisabled());
    await search.fill('曼谷');
    for(const [theme,density] of [['light','standard'],['dark','compact'],['system','standard']]){
      await at('#appearance [name=theme]').selectOption(theme);
      await at('#appearance [name=density]').selectOption(density);
      for(const width of [320,390,768,1024,1440]){
        await page.setViewportSize({width,height:820});
        await fit();
        assert.equal(await search.inputValue(),'曼谷');
        assert.ok(await all.isChecked());
        assert.match(await at('.pub-batch').innerText(),/已选 2 个（含筛选外 1 个）/);
      }
    }
    await at('#appearance [name=theme]').selectOption('dark');
    await at('#appearance [name=density]').selectOption('compact');
    await at('[data-batch=tags]').click();
    await at('dialog[open]').waitFor();
    assert.equal(await at('.pub-targets li').count(),2);
    assert.match(await at('.pub-targets').innerText(),/@sample_orbit_us/);
    assert.match(await at('dialog').innerText(),/含筛选外 1 个/);
    await page.keyboard.press('Escape');
    await at('dialog').waitFor({state:'detached'});
    assert.ok(await at('[data-batch=tags]').evaluate(el=>document.activeElement===el));
    assert.equal(calls.length,start);
  });

  await t.test('Append without replacing, bulk country, escaped personal note and keyboard tags',async()=>{
    await page.setViewportSize({width:320,height:780});
    await at('[data-batch=tags]').click();
    const newTag=at('dialog [name=tag]');
    await save();
    await at('dialog [role=alert]').filter({hasText:'先添加标签'}).waitFor();
    await newTag.fill('新品');
    await newTag.press('Enter');
    await newTag.fill('新品');
    await newTag.press('Enter');
    assert.equal(await at('[data-delete-tag]').count(),1);
    await fit();
    await shot('tags-compact');
    await save();
    await status('已核对 2 个');
    assert.deepEqual(writes,[200]);
    await search.fill('');
    await country.selectOption('');
    await tag.selectOption('新品');
    assert.equal(await at(table).count(),2);
    assert.match(await row('orbit_us').innerText(),/日用/);
    assert.match(await row('orbit_th').innerText(),/主号/);
    await page.setViewportSize({width:1440,height:900});
    await all.check();
    await at('[data-batch=country]').click();
    const countries=at('dialog [name=country]');
    assert.equal(await countries.locator('option').count(),17);
    await countries.selectOption('GB');
    await save();
    await status('已核对 2 个');
    await country.selectOption('GB');
    assert.equal(await at(table).filter({hasText:'英国'}).count(),2);
    await row('orbit_th').locator('[data-edit-account]').click();
    await at('[data-delete-tag]').first().click();
    await countries.selectOption('TH');
    const note='<img src=x> & 试验';
    await at('dialog [name=note]').fill(note);
    await at('dialog [name=tag]').fill('补货');
    await save();
    await status('已核对 1 个');
    assert.equal(await at(table).count(),1);
    await country.selectOption('');
    assert.ok((await row('orbit_th').innerText()).includes(note));
    assert.equal(await row('orbit_th').locator('img').count(),0);
    assert.match(await row('orbit_th').innerText(),/补货/);
    assert.equal(await row('orbit_th').getByText('日用',{exact:true}).count(),0);
    await search.fill('试验');
    assert.equal(await at(table).count(),1);
    await search.fill(' @SAMPLE_ORBIT_US ');
    assert.equal(await at(table).count(),1);
    await search.fill('');
    await tag.selectOption('');
    await country.selectOption('none');
    assert.equal(await at(table).count(),1);
    await country.selectOption('');
    await shot('labels-dark');
    assert.deepEqual(writes,[200,200,200]);
  });
  await t.test('A stale second window cannot overwrite data. Lost receipt requires a read before another edit',async()=>{
    const second=await context.newPage();
    await second.goto(base+'?tab=accounts');
    await ready(second);
    const edit=p=>row('food',p).locator('[data-edit-account]').click();
    await edit(second);
    await second.locator('dialog [name=note]').fill('旧值');
    await edit(page);
    await at('dialog [name=note]').fill('窗口一');
    lose=true;
    await save();
    await status('尚未确认保存结果');
    assert.ok(await row('food').locator('[data-edit-account]').isDisabled());
    await save(second);
    await status('账号资料已变化',second);
    await second.close();
    assert.deepEqual(writes,[200,200,200,200,409]);
    await at('#session [data-action=refresh]').click();
    await row('food').getByText('窗口一',{exact:true}).waitFor();
    assert.equal(await row('food').locator('[data-edit-account]').isEnabled(),true);
    assert.equal(writes.length,5);
    await row('orbit_th').locator('[data-edit-account]').click();
    await at('dialog [name=note]').fill('曼谷试验组');
    await save();
    await status('已核对 1 个');
  });
  await t.test('Publisher picker searches country, respects posting access and never posts',async()=>{
    await tab('');
    const picker=at('.pub-chooser input');
    await picker.fill('英国');
    assert.equal(await at('[data-choose]').count(),2);
    assert.ok(await at('[data-choose=sample-travel]').isDisabled());
    await picker.fill('补货');
    assert.equal(await at('[data-choose]').count(),1);
    await at('[data-choose]').click();
    await picker.fill('试验');
    assert.ok((await at('[data-chosen-account]').innerText()).includes('@sample_orbit_th'));
    await picker.fill('');
    await page.setViewportSize({width:390,height:800});
    await fit();await shot('picker-mobile');
    await tab('accounts');await ready(page);
    await page.goBack();
    await at('[data-choose=sample-orbit-th][aria-pressed=true]').waitFor();
    await page.setViewportSize({width:1440,height:900});
  });
  await t.test('195/196/199: local media validation, cancellation, frames, cover, review and return',async()=>{
    await previewMedia({page,shot,fit,calls,publish});
  });
  await t.test('200: switch sample audio, preserve the original video and verify mix levels',async()=>{
    await previewMusic({page,shot,fit});
  });
  await t.test('197/203: preview local and Beijing time, recover a lost receipt and cancel before due',async()=>{
    const advance=async delta=>{
      clockOffset+=delta;
      await page.clock.setFixedTime(new Date(Date.now()+clockOffset));
    };
    await previewTiming({page,shot,fit,advance,loseReceipt:()=>{loseTime=true;}});
  });
  await t.test('201: load authorized accounts, sort and export all pages with pictures',async()=>{
    await previewData({page,shot,fit,calls,tab,directory,hook:fn=>{statsHook=fn;}});
  });
  await t.test('194: cancel, reconnect and clear one profile, reject stale tabs and recover a lost reply',async()=>{
    await tab('accounts');await ready(page);
    const confirm=at('dialog [data-confirm-connection]');
    const scope='[data-disconnect-publisher]';
    const add=at('[data-connect-publisher]');
    const reset=at('#session [data-action=refresh]');
    await search.fill('');
    await country.selectOption('');
    await tag.selectOption('');
    await page.setViewportSize({width:1440,height:900});
    await row('garden').locator('[data-reconnect-publisher]').click();
    await at('dialog').filter({hasText:'仍能发视频'}).waitFor();
    await page.keyboard.press('Escape');
    assert.equal(connectionResults.length,0);
    await row('garden').locator('[data-reconnect-publisher]').click();
    await confirm.click();
    await status('已重新连接');
    assert.equal(await row('garden').locator('[data-reconnect-publisher]').count(),0);
    assert.ok(await row('garden').locator('[data-account-stats]').isEnabled());
    await row('orbit_us').locator('[data-account]').check();
    await row('orbit_th').locator(scope).click();
    await at('dialog').filter({hasText:'标签和备注会清空'}).waitFor();
    assert.ok(await at('dialog footer [data-close]').evaluate(n=>n===document.activeElement));
    for(const [theme,density,width] of [['light','standard',1440],['dark','compact',320],['system','standard',390]]){
      await page.setViewportSize({width,height:820});
      await page.evaluate(([theme,density])=>{
        for(const [name,value] of Object.entries({theme,density})){
          const item=document.querySelector('#appearance [name="'+name+'"]');
          item.value=value;
          item.dispatchEvent(new Event('change',{bubbles:true}));
        }
      },[theme,density]);
      await fit();await shot('disconnect-'+theme);
      assert.match(await at('dialog').innerText(),/@sample_orbit_th/);
    }
    await at('dialog footer [data-close]').click();
    assert.deepEqual(connectionResults,[200]);
    const other=await context.newPage();
    await other.goto(base+'?tab=accounts');
    await ready(other);
    await row('orbit_th',other).locator(scope).click();
    await row('orbit_th').locator(scope).click();
    loseConnection=true;
    await confirm.click();
    await status('尚未确认连接状态');
    assert.ok(await add.isDisabled());
    assert.ok(await row('orbit_th').locator(scope).isDisabled());
    await other.locator('dialog [data-confirm-connection]').click();
    await status('账号资料已变化',other);
    await other.close();
    assert.deepEqual(connectionResults,[200,200,409]);
    await reset.click();
    await at('[data-account-table]').filter({hasNotText:'@sample_orbit_th'}).waitFor();
    assert.equal(await at(table).count(),4);
    await tab('');
    await at('[data-choose=sample-orbit-us]').waitFor();
    assert.equal(await at('[data-choose=sample-orbit-th]').count(),0);
    await tab('accounts');await ready(page);
    await add.click();
    assert.ok(await confirm.isDisabled());
    await at('[data-provider-choice]').selectOption('sample-orbit-th');
    await fit();await shot('connect');
    await confirm.click();
    await status('已连接模拟账号');
    assert.match(await row('orbit_th').innerText(),/没设国家/);
    assert.doesNotMatch(await row('orbit_th').innerText(),/曼谷试验组|日用.*主号/);
    assert.deepEqual(connectionResults,[200,200,409,200]);
    await page.setViewportSize({width:1440,height:900});
  });
  await t.test('194: all three tabs handle an empty set, choosing a new profile is explicit',async()=>{
    const confirm=at('dialog [data-confirm-connection]');
    for(const key of ['orbit_us','orbit_th','travel','food','garden']){
      await row(key).locator('[data-disconnect-publisher]').click();
      await confirm.click();
      await row(key).waitFor({state:'detached'});
    }
    for(const v of ['accounts','','data','']){
      await tab(v);
      await at('[data-connect-publisher]').waitFor();
      assert.equal(await at('[data-choose],[data-account]').count(),0);
    }
    await shot('disconnected');
    await at('[data-connect-publisher]').click();
    await at('[data-provider-choice]').selectOption('sample-canvas');
    await confirm.click();
    await at('[data-choose=sample-canvas]').waitFor();
    assert.equal(await at('[data-choose]').count(),1);
    assert.equal(await at('[data-choose][aria-pressed=true]').count(),0);
    await tab('accounts');await ready(page);
    assert.equal(await at(table).count(),1);
    assert.ok(await row('canvas').locator('[data-edit-account]').isEnabled());
  });
  assert.deepEqual(errors,[]);
  await at('#session [data-action=logout]').click();
  await at('#login').waitFor();
  assert.equal(await at('#workspace').innerHTML(),'');
  assert.equal(writes.length,6);
});
