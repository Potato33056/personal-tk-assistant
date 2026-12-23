// Route every request to local extension assets, and use only synthetic shop records.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const root=path.resolve(process.argv[2]||'src'), reports=path.resolve('reports');
const out=path.join(reports,'operations-dashboard-ui');
await fs.mkdir(out,{recursive:true});
const address='https://dashboard.invalid';
const now=Date.now(), day=86400000;
const shops=['清迈生活馆','滨海家居','山野小铺','日和文具','岛屿日用'].map((name,i)=>{
  const region=['TH','MX','MX','JP','TH'][i],sellerId='741026510030000001'+i;
  const section={observedAt:now-(i+1)*3600000,complete:true,attempt:'complete'};
  const records=Array.from({length:[2,1,0,0,0][i]},(_,j)=>({
    record_id:'78000318'+j,type:['商品信息不完整','商品图片与描述不符'][j],
    reason:name+'的商品缺少规格信息',punishment:'限制商品展示',can_appeal:true,
    appeal_deadline:now+day*(1+j+i*3),suggestion:'核对商品规格与实际包装。'
  }));
  const reviews=Array.from({length:[2,1,2,0,0][i]},(_,j)=>({
    review_id:'600210'+j,star_level:2,is_replied:i===1||j===1,can_reply:i!==1&&j===0,review_time:now-day*(i+1+j),
    review_text:'收到的颜色比图片深。',product_name:'轻便折叠收纳盒',order_id:'5100102'+j
  }));
  return {name,region,sellerId,origin:address,key:JSON.stringify([sellerId,region,address]),ignored:false,snapshot:i===4?null:{
    score:{value:[196,174,203,0][i]},violations:{...section,records,total:records.length},
    reviews:{...section,total:200,records:reviews,...(i===1?{attempt:'failed',attemptedAt:now}:{})}
  }};
});
function init({shops,address}){
  const local={},listeners=new Set();
  const state=self.sample={shops,enabled:false,authenticated:false,actions:[],errors:[]};
  state.notice=(username,message)=>listeners.forEach(fn=>fn({operationsAutoStatus:{
    newValue:{account:JSON.stringify([address,username]),message}}},'session'));
  const sendMessage=async ({type,...message})=>{
    const ok=data=>({ok:true,data:structuredClone(data)});
    state.actions.push(type);
    switch(type){
      case 'CONTEXT': return ok({connected:true,platform:'tiktok',canReadProducts:true,epoch:8});
      case 'PANEL_STATE': return ok(null);
      case 'OPERATIONS_CONNECTION':return ok(JSON.parse(new URL(location.href).searchParams.get('workerProfile'))||
        {authenticated:state.authenticated,username:state.username||'演示账号',origin:address});
      case 'OPERATIONS_LOGIN':state.authenticated=true;return ok({});
      case 'OPERATIONS_OVERVIEW':
        if(state.grants && message.includeCurrentBinding) return ok({healthEnabled:false,shops,bindings:state.grants,currentBindingKey:state.current,unbindSession:state.generation});
        return ok({healthEnabled:state.enabled,shops:state.enabled?shops.slice(state.binding?1:0):[]});
      case 'OPERATIONS_UNBIND':
        state.request=message;
        if(state.timeout)return {ok:false,error:'signal timed out'};
        state.grants=state.grants.filter(g=>g.bindingKey!==message.bindingKey);
        return ok({unbound:true});
      case 'OPERATIONS_HEALTH':state.enabled=true;state.binding=true;return ok({healthEnabled:true});
      case 'OPERATIONS_CURRENT_SHOP':return ok({shop:{...shops[0],sellerType:state.sellerType},alreadyBound:!state.binding,rebind:state.rebind});
      case 'OPERATIONS_BIND':
        state.boundWith=message.rebindTicket;
        state.binding=false;
        return ok({shop:shops[0],sync:{saved:true,recordCount:2}});
      case 'OPERATIONS_SYNC':
        if(state.dropReply)throw new Error('The message port closed before a response was received.');
        return ok({saved:true,recordCount:0});
      case 'READ_SHOP_HEALTH':return ok({context:shops[0],finishedAt:Date.now(),shop:{shop_id:'600001',shop_name:shops[0].name,
        health_score:196,region_code:'TH',seller_shop_region:'TH',recent_records:[],recent_negative_reviews:[],reviews_complete:true,violations_complete:true}});
      default:state.errors.push(type);return {ok:false,error:type};
    }
  };
  self.chrome={tabs:{create:async({url})=>{state.opened=url;}},permissions:{request:async({origins})=>{
    if(!state.hold)return true;
    state.originRequests=(state.originRequests||[]).concat(origins);
    return new Promise(resolve=>{state.resolveAccess=resolve;});
  }},runtime:{id:'test',getURL:p=>address+'/'+p,getManifest:()=>({version:'0.2.118'}),
    onMessage:{addListener(){}},sendMessage},storage:{local:{get:async()=>structuredClone(local),set:async changes=>{
      Object.assign(local,changes);
      listeners.forEach(fn=>fn(Object.fromEntries(Object.entries(changes).map(([k,newValue])=>[k,{newValue}])),'local'));
    }},session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}};
}
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
const errors=[],shots=[];
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},timezoneId:'Asia/Shanghai',locale:'zh-CN',serviceWorkers:'block',reducedMotion:'reduce'});
  await context.addInitScript(init,{shops,address});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==address||!/^\/[\w-]+\.(js|css|json|html)$/.test(url.pathname)){errors.push(url.href);return route.abort();}
    return route.fulfill({path:path.join(root,url.pathname.slice(1))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7500);
  page.on('pageerror',err=>errors.push(err.message));
  const el=s=>page.locator(s);
  async function capture(name){
    for(const theme of ['light','dark']){
      await page.evaluate(theme=>chrome.storage.local.set({'xinggui.ui.theme':theme}),theme);
      await el('html[data-xg-theme='+theme+']').waitFor({state:'attached'});
      await page.mouse.move(2,2);
      await page.evaluate(async()=>{await document.fonts.ready;document.activeElement?.blur();document.querySelector('.main').scrollTop=0;});
      const file=name+'-'+theme+'.png';
      await page.screenshot({path:path.join(out,file),animations:'disabled'});
      shots.push(file);
      for(const width of [1366,768,390,320]){
        await page.setViewportSize({width,height:768});
        const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('.main,.operations-workspace,.ops-panel,.ops-stat,dialog[open]')]
          .filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>[n.className,n.clientWidth,n.scrollWidth]));
        assert.deepEqual(overflow,[],name+' '+theme+' at '+width+' '+JSON.stringify(overflow));
      }
      await page.setViewportSize({width:1440,height:900});
    }
  }
  // A fixed-address deployment must also work before its first plugin sign-in.
  const preset='https://preset.invalid';
  const modelFile=path.join(root,'operations-model.js');
  const fixed=(await fs.readFile(modelFile,'utf8')).replace("export const packagedOrigin = '';",'export const packagedOrigin = '+JSON.stringify(preset)+';');
  const asset=address+'/operations-model.js';
  await page.route(asset,route=>route.fulfill({contentType:'text/javascript',body:fixed}));
  const workerProfile=profile=>page.goto(address+'/app.html?view=account&workerProfile='+encodeURIComponent(JSON.stringify(profile)));
  for(const profile of [{origin:'http://127.0.0.1:18456'},{origin:preset},{origin:preset,fixedOrigin:true},
    {origin:preset,fixedOrigin:true,operationsProtocol:1},
    {origin:preset,fixedOrigin:true,operationsProtocol:1,authenticated:false},
    {origin:preset,fixedOrigin:true,operationsProtocol:99}]){
    await workerProfile({authenticated:true,...profile,username:'旧账号'});
    await page.getByText(/扩展后台仍是旧版本/).waitFor();
    assert.equal(await el('[data-ops-login]').count(),0);
    assert.equal(await page.evaluate(()=>sample.actions.includes('OPERATIONS_OVERVIEW')),false);
  }
  await workerProfile({authenticated:false,origin:preset,fixedOrigin:true,operationsProtocol:2});
  const field=el('[data-ops-login] [name=origin]');
  assert.equal(await field.inputValue(),preset);
  assert.equal(await field.isEditable(),false);
  await el('[data-nav=operations]').click();
  assert.equal(await page.evaluate(()=>sample.opened),preset+'/tk');
  assert.equal(await el('[data-ops-login]').count(),1);
  const sessions=await page.evaluate(async preset=>{
    const {readOperationsSession}=await import('./operations-bridge.js');
    const {normalizeOperationsOrigin}=await import('./operations-model.js');
    const read=async(origin,fixedOrigin)=>{
      const stored={operationsAccountSession:{origin,fixedOrigin,credential:'fixture'}};
      return !!await readOperationsSession({storage:{local:{get:async()=>stored}}});
    };
    const allowed=origin=>{try{return normalizeOperationsOrigin(origin)===preset;}catch{return false;}};
    const local='http://127.0.0.1:18456';
    return {r34:await read(local),r5:await read(preset),wrong:await read(local,true),current:await read(preset,true),
      origins:[local,'https://other.invalid',preset+'/tk',preset+'/'].map(allowed)};
  },preset);
  assert.deepEqual(sessions,{r34:false,r5:false,wrong:false,current:true,origins:[false,false,false,true]});
  await page.unroute(asset);
  await page.goto(address+'/app.html?view=account');
  await el('[data-ops-action=website]').waitFor();
  assert.equal(await field.isEditable(),true);
  await capture('account-login');
  const submit=el('[data-ops-login] button[type=submit]');
  const website=el('[data-ops-action=website]');
  const password=el('[data-ops-login] [name=password]');
  const startGrant=async viaWebsite=>{
    await page.evaluate(()=>{sample.hold=true;sample.resolveAccess=null;});
    await field.fill('http://127.0.0.1:18442');
    await password.fill('fixture-only');
    await (viaWebsite?website:submit).click();
    await page.waitForFunction(()=>!!sample.resolveAccess);
    assert.equal(await password.inputValue(),'');
    assert.equal(await submit.isDisabled(),true);
    assert.equal(await website.isDisabled(),true);
    assert.equal(await (viaWebsite?website:submit).innerText(),'等待授权…');
    assert.match(await el('[data-ops-login] [role=status]').innerText(),viaWebsite?/确认访问权限.*网站登录页/:/确认访问权限.*提交登录信息/);
    assert.equal(await page.evaluate(()=>sample.originRequests.at(-1)),'http://127.0.0.1:18442/*');
  };
  const authAttempts=()=>page.evaluate(()=>sample.actions.filter(t=>['OPERATIONS_OPEN_LOGIN','OPERATIONS_LOGIN'].includes(t)));
  await startGrant(false);
  await capture('account-access');
  await page.evaluate(()=>sample.resolveAccess(false));
  await el('[data-ops-login] .ops-error').filter({hasText:'访问权限未授予'}).waitFor();
  assert.equal(await submit.isEnabled(),true);
  assert.equal(await password.inputValue(),'');
  assert.equal(await field.inputValue(),'http://127.0.0.1:18442');
  assert.deepEqual(await authAttempts(),[]);
  // If sign-out invalidates the old grant and a user retries, a late result for
  // the first request must neither fire a login nor unlock the second form.
  await startGrant(true);
  await page.evaluate(async()=>{
    sample.oldGrant=sample.resolveAccess;
    await chrome.storage.local.set({operationsAccountSession:null});
  });
  assert.equal(await submit.isEnabled(),true);
  await startGrant(false);
  await page.evaluate(()=>sample.oldGrant(true));
  assert.equal(await submit.isDisabled(),true);
  assert.deepEqual(await authAttempts(),[]);
  await page.evaluate(()=>sample.resolveAccess(false));
  await el('[data-ops-login] .ops-error').waitFor();
  for(const viaWebsite of [false,true]){
    await startGrant(viaWebsite);
    assert.deepEqual(await authAttempts(),[]);
    await page.evaluate(async()=>{
      sample.authenticated=true;
      sample.username='另一页账号';
      await chrome.storage.local.set({operationsAccountSession:{username:sample.username}});
    });
    await el('.ops-profile').waitFor();
    assert.equal(await el('[data-ops-action=logout]').isEnabled(),true);
    await page.evaluate(()=>sample.resolveAccess(true));
    await page.waitForFunction(()=>!document.querySelector('[data-ops-action=logout]')?.disabled);
    assert.deepEqual(await authAttempts(),[],'a later browser grant must not submit stale credentials or open another sign-in page');
    assert.equal(await el('.ops-profile dd').first().innerText(),'另一页账号');
    await page.reload();
    await website.waitFor();
  }
  await el('[name=password]').fill('fixture-only');
  await el('[data-ops-login] button[type=submit]').click();
  await el('.ops-profile').waitFor();
  assert.equal(await el('.ops-profile dd').first().innerText(),'演示账号');
  assert.equal(await el('.operations-results').count(),0);
  await capture('account');
  await el('[data-ops-action=logout]').click();
  await el('dialog[open] [data-ops-action=confirm-logout]').waitFor();
  await capture('account-logout');
  await page.keyboard.press('Escape');
  assert.equal(await el('dialog[open]').count(),0);
  await page.evaluate(()=>{
    sample.grants=sample.shops.map((shop,i)=>({
      bindingKey:shop.sellerId+shop.region,boundAt:Date.UTC(2026,10,i+1),siteKeys:[shop.key],
      shelved:i===2,manageable:i!==4,canUnbind:i!==2&&i!==4,revision:7
    }));
    sample.current=sample.grants[1].bindingKey;
    sample.grants[1].siteKeys.push(sample.shops[0].key);
    sample.grants.shift();
    sample.grants.at(-1).siteKeys=[];
  });
  const reload=el('.ops-bindings [data-ops-action=reload]');
  const remove=el('[data-ops-action=unbind]');
  const confirm=el('[data-ops-action=confirm-unbind]');
  await reload.click();
  await remove.first().waitFor();
  assert.equal(await remove.count(),3);
  assert.equal(await remove.nth(1).isEnabled(),false);
  assert.match(await el('.ops-bindings li').first().innerText(),/滨海家居.*清迈生活馆.*当前店铺/);
  assert.equal(await el('.ops-bindings li').filter({hasText:'山野小铺'}).count(),0);
  assert.match(await el('.ops-bindings').innerText(),/在用 3 · 已搁置 1/);
  await capture('account-bindings');
  await remove.first().click();
  assert.match(await el('dialog[open]').innerText(),/滨海家居.*清迈生活馆/);
  assert.match(await el('dialog[open]').innerText(),/退出此浏览器/);
  for (const {sellerId} of shops.slice(0,2)) assert.ok((await el('dialog[open]').innerText()).includes(sellerId));
  const previousActions=await page.evaluate(()=>sample.actions.slice());
  await capture('account-unbind');
  await page.evaluate(()=>chrome.storage.local.set({'xinggui.ui.theme':'system','xinggui.ui.density':'compact'}));
  await page.setViewportSize({width:320,height:640});
  for (const colorScheme of ['light','dark']){
    await page.emulateMedia({colorScheme});
    await el('html[data-xg-theme='+colorScheme+'][data-xg-density=compact]').waitFor({state:'attached'});
    await confirm.waitFor();
    assert.ok(await el('dialog[open]').evaluate(node=>node.scrollWidth<=node.clientWidth+1));
    await page.screenshot({path:path.join(out,'account-unbind-system-'+colorScheme+'-320.png')});
    shots.push('account-unbind-system-'+colorScheme+'-320.png');
  }
  assert.deepEqual(await page.evaluate(()=>sample.actions),previousActions);
  await page.setViewportSize({width:1440,height:900});
  await page.evaluate(()=>chrome.storage.local.set({'xinggui.ui.theme':'light','xinggui.ui.density':'standard'}));
  await page.keyboard.press('Escape');
  assert.equal(await el('dialog[open]').count(),0);
  assert.equal(await page.evaluate(()=>sample.actions.includes('OPERATIONS_UNBIND')),false);
  await page.evaluate(()=>{sample.generation='new-login';sample.timeout=true;});
  await remove.last().click();
  assert.doesNotMatch(await el('dialog[open]').innerText(),/退出此浏览器/);
  await confirm.click();
  await el('.ops-error').waitFor();
  assert.match(await el('.ops-error').innerText(),/解绑结果待核对/);
  assert.equal(await page.evaluate(()=>sample.request.unbindSession),undefined);
  assert.equal(await remove.count(),0);
  await reload.click();
  assert.equal(await page.evaluate(()=>sample.actions.filter(t=>t==='OPERATIONS_UNBIND').length),1);
  await page.evaluate(()=>sample.timeout=false);
  await remove.last().click();
  await confirm.click();
  await el('[data-ops-status]').filter({hasText:'已解除绑定'}).waitFor();
  assert.equal(await remove.count(),2);
  assert.equal(await page.evaluate(()=>sample.request.revision),7);
  assert.equal(await page.evaluate(()=>sample.request.unbindSession),'new-login');
  assert.equal(await page.evaluate(()=>sample.request.bindingKey),shops[3].sellerId+shops[3].region);
  await page.evaluate(()=>sample.current=sample.grants[1].bindingKey);
  await reload.click();
  await el('.ops-bindings .ops-notice').filter({hasText:'当前店铺已搁置'}).waitFor();
  assert.deepEqual(await page.evaluate(()=>sample.errors),[]);
  await page.goto(address+'/app.html?view=operations');
  await el('[data-ops-login]').waitFor();
  await capture('login');
  await el('[name=password]').fill('fixture-only');
  await el('[data-ops-login] button').click();
  await el('.ops-empty h2').waitFor();
  await capture('empty');
  await el('[data-nav=violations]').click();
  await el('.ops-health-enable').waitFor();
  await capture('health-enable');
  assert.equal(await page.evaluate(()=>sample.actions.includes('OPERATIONS_HEALTH')),false);
  await el('[data-ops-action=enable]').click();
  await page.evaluate(()=>sample.sellerType=2);
  await el('[data-ops-action=sync]').click();
  await el('dialog[data-ops-dialog]').waitFor();
  assert.match(await el('dialog[data-ops-dialog]').innerText(),/本土店无需缴纳保证金/);
  await capture('binding');
  await page.keyboard.press('Escape');
  await el('dialog[data-ops-dialog]').waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>sample.actions.includes('OPERATIONS_BIND')),false);
  await page.evaluate(()=>{sample.sellerType=1;sample.rebind={ticket:'fixture-reconnect',count:2};});
  await el('[data-ops-action=sync]').click();
  await el('dialog[data-ops-dialog]').filter({hasText:'恢复原授权下 2 个站点及其历史记录，保留原忽略设置'}).waitFor();
  await el('[data-ops-action=bind]').click();
  const receipt=el('[data-ops-status]');
  await receipt.filter({hasText:'已绑定。店铺健康数据已同步，违规记录 2 条'}).waitFor();
  assert.match(await receipt.innerText(),/资金、保证金和经营指标另行检查/);
  const automatic=el('[data-auto-status]');
  await page.evaluate(()=>sample.notice('其他账号','其他店铺的提示'));
  assert.equal(await automatic.isVisible(),false);
  await page.evaluate(()=>sample.notice('演示账号','最近检查 1 家店 · 清迈生活馆 · TH · 保证金数据已更新 · 资金未读全'));
  await automatic.filter({hasText:'本浏览器自动检查'}).waitFor();
  assert.match(await automatic.innerText(),/清迈生活馆.*资金未读全/);
  await capture('health-and-funds');
  await page.evaluate(()=>sample.dropReply=true);
  await el('[data-ops-action=sync]').click();
  await receipt.filter({hasText:'未能确认本次同步结果'}).waitFor();
  await page.evaluate(()=>sample.notice('演示账号','最近检查 1 家店 · 清迈生活馆 · TH · 资金数据已更新'));
  assert.match(await automatic.innerText(),/资金数据已更新/);
  assert.match(await receipt.innerText(),/刷新列表.*避免重复提交/);
  assert.doesNotMatch(await receipt.innerText(),/已同步|未保存|违规记录 \d+ 条/);
  await capture('sync-unconfirmed');
  await el('[data-health-action=refresh-shared]').click();
  assert.equal(await page.evaluate(()=>sample.actions.filter(t=>t==='OPERATIONS_SYNC').length),1);
  assert.equal(await page.evaluate(()=>sample.actions.filter(t=>t==='OPERATIONS_BIND').length),1);
  assert.equal(await page.evaluate(()=>sample.boundWith),'fixture-reconnect');
  await page.evaluate(()=>{sample.dropReply=false;sample.sellerType=2;});
  await el('[data-ops-action=sync]').click();
  await receipt.filter({hasText:'店铺健康数据已同步，违规记录 0 条'}).waitFor();
  assert.match(await receipt.innerText(),/本土店无需缴纳保证金。资金和经营指标另行检查/);
  assert.equal(await page.evaluate(()=>sample.actions.filter(t=>t==='OPERATIONS_SYNC').length),2);
  // Navigate via the same extension route with a fresh mock session for read-only checks.
  const before=await page.evaluate(()=>sample.errors);
  assert.deepEqual(before,[]);
  await page.addInitScript(()=>{document.addEventListener('DOMContentLoaded',()=>{sample.authenticated=true;sample.enabled=true;},{capture:true});});
  await page.goto(address+'/app.html?view=operations');
  await el('[data-ops-shop]').first().waitFor();
  const stats=el('.ops-stat strong');
  assert.deepEqual(await stats.allTextContents(),['5','4','已知 3','已知 2']);
  const row=i=>el('tbody tr').nth(i).locator('td');
  assert.equal(await row(0).nth(3).innerText(),'2');
  assert.equal(await row(3).nth(1).innerText(),'0');
  assert.equal(await row(4).nth(1).innerText(),'—');
  await capture('dashboard');
  await el('[data-ops-pending=violations]').click();
  await el('tr').filter({hasText:'滨海家居'}).locator('[data-ops-record]').click();
  await el('dd').filter({hasText:'滨海家居的商品缺少规格信息'}).waitFor();
  await capture('appeal');
  await el('[data-ops-all]').click();
  await el('[name=region]').selectOption('MX');
  await el('[data-ops-filter-form] button[type=submit]').click();
  assert.deepEqual(await stats.allTextContents(),['2','2','1','已知 1']);
  await el('[data-ops-shop]').last().click();
  await el('[data-ops-tab=reviews]').click();
  await el('[data-ops-record]').first().click();
  await capture('reviews');
  await el('[data-ops-all]').click();
  assert.equal(await el('[name=region]').inputValue(),'MX');
  assert.equal(await el('[data-ops-shop]').count(),2);
  await el('[data-ops-reset]').click();
  await el('[data-ops-shop]').last().click();
  assert.deepEqual(await stats.allTextContents(),['1','0','—','—']);
  assert.equal(await el('[data-ops-pending]').count(),0);
  assert.deepEqual(await page.evaluate(()=>sample.errors),[]);
  assert.deepEqual(errors,[]);
  const result={passed:true,shots,shops:5,externalRequests:0,widths:[1440,1366,768,390,320]};
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(result,null,2));
  console.log(JSON.stringify(result));
}finally{await browser.close();}
