import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {once} from 'node:events';
import {cp,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import test from 'node:test';
import {PGlite} from '@electric-sql/pglite';
import {chromium,testChromeExecutable} from '../tests/browser-runtime.mjs';
import {createOperationsService} from './server.mjs';

test('175/176/179 · isolated MV3 and the website share local selection without handing a session to the frame',async t=>{
  const reports=resolve('reports'),directory=await mkdtemp(join(reports,'ops-embed-'));
  console.log(directory);
  const mock=join(directory,'extension');
  await cp(resolve(process.env.XG_EMBED_EXTENSION||'src'),mock,{recursive:true});
  // Only the temporary copy pre-grants the optional loopback host. Do not
  // add a host to a packaged extension or prompt an existing browser.
  const config=join(mock,'manifest.json');
  const manifest=JSON.parse(await readFile(config,'utf8'));
  const local='http://127.0.0.1/*';
  assert.ok(manifest.optional_host_permissions.includes(local));
  manifest.host_permissions=[local];
  manifest.optional_host_permissions=manifest.optional_host_permissions.filter(host=>host!==local);
  await writeFile(config,JSON.stringify(manifest));
  const calls=[],errors=[];
  let service;
  const server=createServer((req,res)=>{
    const path=req.url;
    if(path==='/favicon.ico'){res.writeHead(204);res.end();return;}
    if(path.startsWith('/embed/')){
      if(req.headers.cookie||req.headers.authorization||req.headers.referer)errors.push('unexpected frame credentials');
      calls.push(path);
    }
    if(path.includes('/selection/')&&path.startsWith('/api/')){
      calls.push(path);
      if(path.startsWith('/api/v1/device/')&&(!req.headers.authorization||req.headers.cookie))errors.push('wrong device credentials');
    }
    service.emit('request',req,res);
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const db=new PGlite();
  const account={username:'embed-fixture',password:randomUUID()};
  t.after(async()=>{server.close();service?.emit('close');await db.close();});
  service=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true,selectionSamples:true,selectionEmbed:true});
  const context=await chromium.launchPersistentContext(join(directory,'profile'),{
    executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],
    locale:'zh-CN',viewport:{width:1440,height:900},
    args:['--disable-extensions-except='+mock,'--load-extension='+mock,'--enable-unsafe-extension-debugging',
      '--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
  });
  t.after(()=>context.close());
  context.setDefaultTimeout(12000);
  const worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');
  const app='chrome-extension://'+new URL(worker.url()).host+'/app.html?view=';
  await context.route('https://**/*',route=>{errors.push('unexpected remote '+new URL(route.request().url()).hostname);return route.abort();});
  await context.route('http://**/*',route=>{
    if(new URL(route.request().url()).origin===origin)return route.continue();
    errors.push('unexpected http host');return route.abort();
  });
  const [page,web]=await Promise.all([context.newPage(),context.newPage()]);
  for(const tab of [page,web]){
    tab.on('pageerror',err=>errors.push(err.message));
    tab.on('console',m=>{if(m.type()==='error'&&/Content Security Policy|frame-ancestors|postMessage|module script/.test(m.text()))console.log(m.text().slice(0,180));});
  }
  const portal=page.frameLocator('[data-ranking-panel] iframe');
  const rank=portal.locator('form[data-selection]'),website=web.locator('form[data-selection]');
  const send=body=>page.evaluate(body=>chrome.runtime.sendMessage(body),body);
  const query=async (form,keyboard=false)=>{
    const submit=form.locator('[type=submit]');
    if(keyboard)await submit.press('Enter');
    else await submit.click();
    await form.locator('[data-selection-item]').first().waitFor();
    await form.locator('[type=submit]:enabled').waitFor();
  };
  const star=(form,status)=>form.locator('[data-selection-item="demo-04"] [data-item-star][aria-pressed="'+status+'"]:enabled');
  const country=(form,code)=>form.locator('input[name=country][value='+code+']');
  const fit=async (width,height,name)=>{
    await page.setViewportSize({width,height});
    const box=await rank.evaluate(async form=>{
      await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
      const de=document.documentElement;
      return {width:innerWidth,content:de.scrollWidth,form:form.clientWidth,overflow:
        [...form.querySelectorAll('.selection-filters, .selection-actions, .selection-tools, .selection-pages, [type=submit]')]
          .filter(el=>el.scrollWidth>el.clientWidth+2||el.getBoundingClientRect().right>innerWidth+1)
          .map(el=>el.className||el.type)};
    });
    console.log(name,box);
    await page.screenshot({path:join(directory,name+'.png')});
    assert.ok(box.content<=box.width+1,JSON.stringify(box));
    assert.deepEqual(box.overflow,[]);
  };
  const inspect=async (link,pattern,dark=false)=>{
    const [preview]=await Promise.all([context.waitForEvent('page'),link.click()]);
    await preview.waitForLoadState();
    assert.ok(await preview.evaluate(()=>!window.opener));
    assert.ok(preview.url().startsWith('blob:'+origin+'/'));
    assert.equal(await preview.locator('script').count(),0);
    assert.ok(await preview.evaluate(()=>getComputedStyle(document.querySelector('article')).maxWidth==='640px'));
    if(dark)assert.equal(await preview.locator('html[data-xg-theme=dark][data-xg-density=compact]').count(),1);
    assert.match(await preview.locator('body').innerText(),pattern);
    await preview.close();
  };
  try{
    await page.goto(app+'account');
    const login=await send({type:'OPERATIONS_LOGIN',origin,...account,onlyWhenSignedOut:true});
    assert.equal(login.ok,true,login.error);
    assert.deepEqual(login.data,{origin,username:account.username});
    await page.goto(app+'rankings');
    await rank.waitFor();
    assert.deepEqual(calls,['/embed/tiktok-selection?country=TH&scroll=inner']);
    assert.ok(await country(rank,'TH').isChecked());
    assert.equal(await rank.locator('[data-selection-item]').count(),0);
    assert.equal(await rank.locator('[data-selection-export]').isDisabled(),true);
    await query(rank);
    assert.equal(await rank.locator('[data-selection-item]').count(),10);
    await star(rank,false).click();
    await star(rank,true).waitFor();
    const clear=rank.locator('[data-selection-clear]');
    const original=calls.length;
    await rank.locator('thead input').check();
    await clear.click();
    assert.ok(await star(rank,true).isVisible());
    assert.equal(await rank.locator('[data-item-check]:checked').count(),0);
    assert.equal(calls.length,original);
    await inspect(rank.locator('[data-selection-item="demo-04"] a'),/THB 593 · ¥146/);
    await web.goto(origin+'/tk/selection');
    await web.locator('#guest-login').click();
    await web.locator('#login [name=username]').fill(account.username);
    await web.locator('#login [name=password]').fill(account.password);
    await web.locator('#login button').click();
    await query(website);
    await star(website,true).waitFor();
    await star(website,true).click();
    await star(website,false).waitFor();
    await star(rank,true).click();
    await rank.locator('.selection-warning').waitFor();
    assert.equal(await rank.locator('[data-item-star]:enabled').count(),9);
    assert.equal(await rank.locator('[data-selection-item="demo-04"] [data-item-star]').isDisabled(),true);
    await query(rank);
    await star(rank,false).waitFor();
    const chosen=rank.locator('[data-selection-item="demo-04"]');
    await chosen.locator('[data-item-check]').check();
    await chosen.locator('[data-selection-source]').click();
    const panel=rank.locator('#sample-sources:popover-open');
    await panel.locator('li').first().waitFor();
    assert.equal(await panel.locator('li').count(),10);
    await inspect(panel.locator('li a').first(),/拿货 .*成本 .*利润/);
    await panel.locator('[data-source-close]').click();
    await fit(1440,900,'light');
    const before=calls.length;
    await worker.evaluate(()=>chrome.storage.local.set({'xinggui.ui.theme':'dark','xinggui.ui.density':'compact'}));
    await portal.locator('html[data-xg-theme=dark][data-xg-density=compact]').waitFor();
    assert.equal(calls.length,before);
    assert.ok(await chosen.locator('[data-item-check]').isChecked());
    await fit(1024,820,'dark');
    await inspect(chosen.locator('a'),/THB 593 · ¥146/,true);
    await fit(390,800,'narrow');
    const afterPreview=calls.length;
    await rank.locator('.selection-tools').screenshot({path:join(directory,'narrow-selection.png')});
    const exportTop=()=>rank.locator('[data-selection-export]').evaluate(n=>n.offsetTop);
    const previousTop=await exportTop();
    assert.ok(await clear.isVisible());
    await clear.click();
    assert.ok(await clear.isHidden());
    assert.equal(await exportTop(),previousTop);
    assert.equal(await chosen.locator('[data-item-check]').isChecked(),false);
    assert.equal(calls.length,afterPreview);
    await page.setViewportSize({width:1440,height:900});
    for(const code of ['US','JP','SG','MY','PH','VN','MX','GB','TH']){
      const previous=calls.length;
      await country(rank,code).check();
      assert.equal(await rank.locator('[data-selection-item]').count(),0);
      assert.equal(calls.length,previous);
      await query(rank);
      await star(rank,false).waitFor();
      if(code==='GB'){
        await star(rank,false).click();
        await star(rank,true).waitFor();
      }
    }
    const session=await send({type:'OPERATIONS_SELECTION',action:'open'});
    assert.ok(session.data.selectionId);
    assert.deepEqual(Object.keys(session.data).sort(),['origin','selectionId']);
    const beforeRegion=calls.length;
    await page.evaluate(async()=>{
      const {mountRankingPanel,rankingPanel}=await import(chrome.runtime.getURL('selection-panel.js'));
      const slot=document.createElement('div');
      slot.id='test-country';
      slot.innerHTML=rankingPanel({fallbackUrl:'',fallbackLabel:''},s=>s);
      document.body.append(slot);
      window.closeRegion=mountRankingPanel(slot.firstElementChild,'LOCAL-jp',()=>{});
    });
    await page.frameLocator('#test-country iframe').locator('input[name=country][value=JP]:checked').waitFor();
    assert.deepEqual(calls.slice(beforeRegion),['/embed/tiktok-selection?country=JP&scroll=inner']);
    await page.evaluate(()=>{window.closeRegion();document.querySelector('#test-country').remove();});
    const logout=await send({type:'OPERATIONS_LOGOUT',accountOrigin:origin,accountUsername:account.username});
    assert.ok(logout.ok,logout.error);
    await page.locator('[data-ranking-panel] [role=alert]').waitFor();
    assert.equal(await page.locator('[data-ranking-panel] iframe').count(),0);
    await country(website,'GB').check();
    await query(website);
    await star(website,true).waitFor();
    const old={type:'OPERATIONS_SELECTION',action:'list',selectionId:session.data.selectionId,input:{site:'TH'}};
    assert.equal((await send(old)).status,401);
    service.emit('close');
    const id='9007199254740993988';
    const offers=[1400,2900,3100].map((buy,i)=>({match:true,buy,cost:i?null:3500,name:'本机报价 '+i}));
    const ownerData={username:account.username,selection:[
      {site:'TH',shop:'自备甲店',id,title:'收纳盒',price:500,yuan:100,cost:7500,sales:30,offers},
      {site:'TH',shop:'自备乙店',id:'9007199254740993989',title:'旅行杯',price:120,yuan:100,cost:11000,sales:11},
    ]};
    service=await createOperationsService({db,webOrigin:origin,ownerData});
    assert.equal((await send({type:'OPERATIONS_LOGIN',origin,...account})).ok,true);
    assert.equal((await send(old)).status,401);
    await page.bringToFront();
    await page.goto(app+'account');
    await page.goto(app+'rankings');
    await rank.locator('.selection-intro p').filter({hasText:'自备选品清单'}).waitFor();
    await page.locator('[data-ranking-panel] [role=status]').filter({hasText:'自备选品清单 · 与运营中心共用收藏'}).waitFor();
    await rank.locator('[data-selection-status]').filter({hasText:'点「查询」读取本站自备清单'}).waitFor();
    // Let the embedded page apply the parent's density before aiming at its button.
    await fit(1440,900,'owner-wide');
    await query(rank);
    assert.equal(await rank.locator('[data-selection-item]').count(),2);
    await rank.locator('[type=reset]').click();
    assert.equal(await rank.locator('[data-selection-item]').count(),0);
    await query(rank,true);
    assert.equal(await rank.locator('[data-selection-item]').count(),2);
    assert.doesNotMatch(await rank.innerText(),/本机模拟|星轨样表/);
    const local=rank.locator('[data-selection-item="'+id+'"]');
    assert.match(await local.innerText(),/国内有货 · 3 家/);
    assert.match(await rank.locator('[data-selection-item="9007199254740993989"]').innerText(),/暂无报价[\s\S]*利润 ¥-10\.00/);
    await local.locator('[data-selection-source]').click();
    await panel.locator('li').first().waitFor();
    assert.match(await panel.innerText(),/自备报价[\s\S]*利润 ¥65.00[\s\S]*成本 —/);
    assert.equal(await panel.locator('a').count(),0);
    await panel.locator('[data-source-close]').click();
    await local.locator('[data-item-star]').click();
    await local.locator('[data-item-star][aria-pressed=true]').waitFor();
    await local.locator('[data-item-check]').check();
    const [pluginFile]=await Promise.all([page.waitForEvent('download'),rank.locator('[data-selection-export]').click()]);
    assert.equal(pluginFile.suggestedFilename(),'星轨-选品-TH.csv');
    await fit(390,800,'owner-narrow');
    await web.goto(origin+'/tk/selection');
    await query(website);
    await website.locator('[data-item-star][aria-pressed=true]').waitFor();
    const unquoted=website.locator('[data-selection-item="9007199254740993989"]');
    assert.match(await unquoted.innerText(),/暂无报价[\s\S]*利润 ¥-10\.00/);
    assert.doesNotMatch(await unquoted.innerText(),/国内有货|利润不够/);
    await website.locator('[data-item-check]').first().check();
    const [file]=await Promise.all([web.waitForEvent('download'),website.locator('[data-selection-export]').click()]);
    assert.equal(file.suggestedFilename(),'星轨-选品-TH.csv');
    const csv=await (await import('node:fs/promises')).readFile(await file.path(),'utf8');
    assert.ok(csv.includes(id)&&csv.includes('收纳盒')&&!csv.includes('旅行杯'));
    assert.deepEqual(errors,[]);
  }catch(error){
    console.log('requests',calls,'errors',errors);
    console.log('frames',page.frames().map(f=>new URL(f.url()).pathname));
    for(const child of page.frames().slice(1))console.log(await child.locator('body').innerText({timeout:600}).then(s=>s.slice(0,420)).catch(()=>''));
    console.log((await page.locator('body').innerText()).slice(0,340));
    await page.screenshot({path:join(directory,'failure.png')});
    throw error;
  }
});
