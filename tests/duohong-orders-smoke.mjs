import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='https://fx.obrase.com';
const url=origin+'/hpiApp/web-shell/home2.html#/orderV6';
const reports=path.resolve('reports');
const temp=await fs.mkdtemp(path.join(reports,'duohong-test-'));
const extension=path.join(temp,'extension');
const manifest=JSON.parse(await fs.readFile('dist/manifest.json','utf8'));
assert.ok(!manifest.host_permissions.includes(origin+'/*'));
// Pregrant the test origin in this isolated manifest copy.
manifest.host_permissions.push(origin+'/*');
await fs.cp('dist',extension,{recursive:true});
await fs.writeFile(path.join(extension,'manifest.json'),JSON.stringify(manifest));

const orders=[
  ['987654321098765431','TikTok_TEST-1_墨西哥',[
    ['Funda simulada A','17380111585089275504','[A, iPhone 15 Pro Max','520005-四角防摔壳[全屏]-苹果15PROMAX-透明[0]-DEMO',1],
    ['Funda simulada B','17380111585089275505','Blanco, iPhone 17','520005----无图',2]
  ]],
  ['987654321098765432','TikTok_TEST-2_墨西哥',[
    ['Funda simulada C','17380111585089275506','Rosa, iPhone 16','520005----6',3]
  ]]
];
function script(orders){
  window.fixtureWrites=0;
  window.fixturePages=0;
  const paginators=Array.from(document.querySelectorAll('#orderV2 .el-pagination'));
  for(const button of document.querySelectorAll('.write'))button.onclick=()=>window.fixtureWrites++;
  const updatePaginator=(paginator,page)=>{
    for(const number of paginator.querySelectorAll('.el-pager li')){
      number.classList.toggle('active',Number(number.textContent)===page);
    }
    paginator.querySelector('.btn-prev').disabled=page===1;
    paginator.querySelector('.btn-next').disabled=page===2;
  };
  const draw=(page,delayLines=false)=>{
    const [id,shop,products]=orders[page-1];
    const rows=products.map(([title,sku,attributes,code,quantity])=>
      '<tr class="dropDiv"><td></td><td><div class="product"><a title="'+title+'">'+title+'</a><input type="text" value="'+code+'"> <span>'+attributes+'</span> '+
      '<span title="'+sku+'">SKUID:'+sku+'</span><span title="17380115589408818800">商品ID:17380115589408818800</span>'+
      '<img alt="复制商品ID" title="复制商品ID"></div></td><td><div title="数量"><input type="number" min="1" value="'+quantity+'"></div></td>'+
      '<td><img alt="修改子订单New" title="修改子订单New"><button class="write">修改并推送</button></td><td>已付款</td></tr>').join('');
    const tbody=document.querySelector('#fixture-order');
    const oldLines=tbody.querySelector('.box-body > table > tbody')?.innerHTML;
    tbody.innerHTML='<tr><td colspan="2"><input type="checkbox"><a>'+shop+'</a> '+id+
      '<img title="复制订单号" alt="复制订单号"></td><td>合计：3</td><td><button>已付款</button></td>'+
      '<td>PRIVATE-FIXTURE-RECIPIENT</td></tr><tr><td colspan="99"><div class="box-body no-padding"><table><tbody>'+
      (delayLines?oldLines:rows)+'</tbody></table></div></td></tr>';
    const attachWriteChecks=()=>document.querySelectorAll('.dropDiv .write').forEach(button=>button.onclick=()=>window.fixtureWrites++);
    attachWriteChecks();
    if(delayLines)setTimeout(()=>{
      tbody.querySelector('.box-body > table > tbody').innerHTML=rows;
      attachWriteChecks();
    },260);
    updatePaginator(paginators[0],page);
    if(delayLines)setTimeout(()=>updatePaginator(paginators[1],page),120);
    else updatePaginator(paginators[1],page);
  };
  for(const paginator of paginators){
    paginator.querySelector('.btn-next').onclick=()=>{window.fixturePages++;setTimeout(()=>draw(2,true),180);};
    paginator.querySelector('.btn-prev').onclick=()=>{window.fixturePages++;setTimeout(()=>draw(1),180);};
  }
  draw(1);
}
const paginator='<div class="pull-right el-pagination is-background">'+
  '<button type="button" class="btn-prev"><i class="el-icon el-icon-arrow-left"></i></button>'+
  '<ul class="el-pager"><li class="number active">1</li><li class="number">2</li></ul>'+
  '<button type="button" class="btn-next"><i class="el-icon el-icon-arrow-right"></i></button></div>';
const fixture='<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>我的订单(新版本V6)</title></head><body>'+
  '<header><span>欢迎您,</span><span>TEST_ACCOUNT</span><span id="company">公司id:654321</span></header>'+
  '<div id="orderV2"><div class="btn-group statusTab status-wp">'+
  ['全部','待审核','待推送','待推送云仓','推送中','推送失败','已推工厂'].map(label=>
    '<label class="btn btn-default buttons_bgc'+(label==='待审核'?' active':'')+'"><span>'+label+
    (label==='待审核'?' <i title="待审核订单">&#xf059;</i> <span class="badge">16</span>':'')+'</span></label>').join('')+'</div>'+
  '<label>筛选店铺<select id="shop-filter"><option>全部店铺</option><option>模拟店铺</option></select></label>'+
  '<div>全部 总共 2 页, 16 条记录, 已选：0 条记录，每页 <select aria-label="每页"><option selected>15</option></select> 条记录</div>'+paginator+
  '<table class="table table-condensed table-responsive"><thead><tr><th></th><th>商品信息</th><th>数量</th><th>订单状态</th><th>买家信息</th></tr></thead><tbody id="fixture-order" class="no-translate"></tbody></table>'+
  paginator+'<button class="write">订单推送</button><button class="write">保存</button></div>'+
  '<script>('+script.toString()+')('+JSON.stringify(orders)+')</script></body></html>';

const report={simulated:true,checks:[],errors:[]};
let context;
try{
  context=await chromium.launchPersistentContext(path.join(temp,'chrome'),{
    executablePath:testChromeExecutable(reports),headless:true,
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging'],
    viewport:{width:1600,height:1100}
  });
  await context.route('https://**/*',route=>new URL(route.request().url()).origin===origin&&route.request().isNavigationRequest()
    ? route.fulfill({contentType:'text/html',body:fixture})
    : route.abort());
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  if(!worker){
    const cdp=await context.newCDPSession(context.pages()[0]);
    await cdp.send('Extensions.loadUnpacked',{path:extension});
    worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:8000});
  }
  const base='chrome-extension://'+new URL(worker.url()).hostname+'/';
  const app=await context.newPage();
  app.on('pageerror',error=>report.errors.push(error.message));
  await app.goto(base+'app.html');
  const rpc=(action,payload={})=>app.evaluate(({action,payload})=>chrome.runtime.sendMessage({type:'DUOHONG_ORDERS',action,payload}),{action,payload});
  assert.equal((await rpc('read')).ok,false,'missing tab is distinct from an empty list');
  const native=await context.newPage();
  await native.goto(url);
  const pageClicks=()=>native.evaluate(()=>window.fixturePages);
  const denied=await app.evaluate(async()=>{
    const [tab]=await chrome.tabs.query({url:'https://fx.obrase.com/*'});
    const [outcome]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',
      func:()=>chrome.runtime.sendMessage({type:'DUOHONG_ORDERS',action:'read',payload:{}})});
    return outcome.result;
  });
  assert.equal(denied.ok,false,'website content script cannot call the privileged bridge');
  const first=await rpc('read');
  assert.equal(first.ok,true,first.error);
  assert.equal(first.data.status,'待审核');
  assert.equal(first.data.page,1);
  assert.equal(first.data.pages,2);
  assert.equal(first.data.total,16);
  assert.equal(first.data.pageSize,15);
  assert.equal(first.data.orders[0].id,orders[0][0]);
  assert.equal(first.data.orders[0].status,'已付款');
  assert.deepEqual(first.data.orders[0].lines.map(line=>line.skuId),orders[0][2].map(line=>line[1]));
  assert.deepEqual(first.data.orders[0].lines.map(line=>line.quantity),[1,2]);
  assert.doesNotMatch(JSON.stringify(first),/PRIVATE-FIXTURE-/);
  const second=await rpc('page',{direction:'next',connection:first.data.connection});
  assert.equal(second.ok,true,second.error);
  assert.equal(await pageClicks(),1,'dual paginators click exactly once on next');
  assert.equal(second.data.page,2);
  assert.equal(second.data.orders[0].id,orders[1][0]);
  assert.deepEqual(second.data.orders[0].lines.map(line=>line.skuId),orders[1][2].map(line=>line[1]),'page snapshot waits for associated child lines');
  assert.equal((await rpc('page',{direction:'next',connection:first.data.connection})).ok,false);
  await native.evaluate(()=>{document.querySelector('#company').textContent='公司id:654322';});
  assert.equal((await rpc('page',{direction:'previous',connection:second.data.connection})).ok,false);
  await native.evaluate(()=>{document.querySelector('#company').textContent='公司id:654321';});
  assert.equal((await rpc('page',{direction:'previous',connection:second.data.connection})).ok,false);
  const reread=await rpc('read');
  assert.equal(reread.ok,true,reread.error);
  const back=await rpc('page',{direction:'previous',connection:reread.data.connection});
  assert.equal(back.ok,true,back.error);
  assert.equal(await pageClicks(),2,'dual paginators click exactly once on previous');
  assert.equal((await rpc('page',{direction:'next',connection:first.data.connection})).ok,false,'returning to page 1 does not revive its old connection');
  assert.equal((await rpc('save')).ok,false);
  assert.equal((await rpc('push')).ok,false);
  await native.evaluate(()=>{
    const marker=document.querySelectorAll('img[alt="复制商品ID"]')[1];
    marker.alt=marker.title='未识别商品按钮';
  });
  assert.equal((await rpc('read')).code,'DUOHONG_PARSE','a missing product marker cannot hide a line');
  await native.evaluate(()=>{
    const marker=document.querySelector('img[alt="未识别商品按钮"]');
    marker.alt=marker.title='复制商品ID';
  });
  await native.evaluate(()=>{
    document.querySelector('.dropDiv').className='unrecognized-native-child';
  });
  assert.equal((await rpc('read')).code,'DUOHONG_PARSE','unrecognized nested child cannot be parsed through its aggregate wrapper');
  await native.evaluate(()=>{document.querySelector('.unrecognized-native-child').className='dropDiv';});
  await native.evaluate(()=>{
    const [header,items]=document.querySelector('tbody').rows;
    const secondHeader=header.cloneNode(true);
    secondHeader.className='fixture-extra';
    secondHeader.cells[0].innerHTML='<input type="checkbox"><a>TikTok_TEST-3_墨西哥</a> 987654321098765433';
    const secondItems=items.cloneNode(true);
    secondItems.className='fixture-extra';
    header.parentElement.append(secondHeader,secondItems);
  });
  assert.equal((await rpc('read')).code,'DUOHONG_PARSE','a header without its order marker cannot merge its products into the previous order');
  await native.evaluate(()=>document.querySelectorAll('.fixture-extra').forEach(row=>row.remove()));
  await native.evaluate(()=>{
    const login=document.createElement('aside');
    login.id='fixture-login';
    login.setAttribute('aria-modal','true');
    login.innerHTML='<label>重新登录<input type="password"></label>';
    document.body.append(login);
  });
  assert.equal((await rpc('read')).code,'DUOHONG_LOGIN','login overlay hides prior orders even while the old welcome header is visible');
  await native.evaluate(()=>document.querySelector('#fixture-login').remove());
  report.checks.push('trusted sender, original string IDs, no buyer data, real previous/next, account and stale page rejection');

  await app.locator('[data-nav="workbench-orders"]').click();
  await app.getByRole('heading',{name:'订单匹配与推工',exact:true}).waitFor();
  const read=app.locator('[data-duohong-action="read"]');
  await read.click();
  await app.getByText(orders[0][0],{exact:true}).waitFor();
  await app.locator('[data-duohong-action="preview"]').first().click();
  const dialog=app.locator('dialog[open]');
  await dialog.waitFor();
  await dialog.getByText(/iPhone 15 Pro Max/).first().waitFor();
  assert.match(await dialog.innerText(),/iPhone 15 Pro Max/);
  assert.match(await dialog.innerText(),/520005-/);
  assert.equal(await dialog.locator('.dh-match-line').count(),2,'each native nested line appears exactly once');
  assert.equal(await dialog.getByRole('button',{name:/^(保存|推工|记住)/}).count(),0);
  await app.screenshot({path:path.join(reports,'duohong-matching-readonly.png')});
  await app.keyboard.press('Escape');
  await app.locator('[data-duohong-workbench] [data-duohong-action="gallery"]').click();
  await app.getByText(/图库入口已保留/).waitFor();
  await app.keyboard.press('Escape');
  await app.locator('[data-duohong-action="next"]').click();
  await app.getByText(orders[1][0],{exact:true}).waitFor();
  assert.equal(await pageClicks(),3);
  await app.locator('[data-duohong-action="previous"]').click();
  await app.getByText(orders[0][0],{exact:true}).waitFor();
  assert.equal(await pageClicks(),4);
  await app.screenshot({path:path.join(reports,'duohong-orders-readonly.png')});
  for(const [width,height] of [[1024,768],[390,844]]){
    await app.setViewportSize({width,height});
    assert.ok(await app.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  const beforeHide=await rpc('read');
  assert.equal(beforeHide.ok,true,beforeHide.error);
  await native.evaluate(()=>{document.querySelector('#shop-filter').selectedIndex=1;});
  assert.equal((await rpc('read',{connection:beforeHide.data.connection})).code,'DUOHONG_SCOPE');
  await native.evaluate(()=>{document.querySelector('#shop-filter').selectedIndex=0;});
  const beforeStatus=await rpc('read');
  assert.equal(beforeStatus.ok,true,beforeStatus.error);
  const setStatus=label=>native.evaluate(label=>{
    for(const tab of document.querySelectorAll('#orderV2 .statusTab > label')){
      tab.classList.toggle('active',tab.firstElementChild.firstChild.textContent.trim()===label);
    }
  },label);
  await setStatus('待推送云仓');
  assert.equal((await rpc('read',{connection:beforeStatus.data.connection})).code,'DUOHONG_SCOPE');
  const warehouse=await rpc('read');
  assert.equal(warehouse.ok,true,warehouse.error);
  assert.equal(warehouse.data.status,'待推送云仓');
  await setStatus('待审核');
  const aligned=await rpc('read');
  assert.equal(aligned.ok,true,aligned.error);
  const setLowerActive=page=>native.evaluate(page=>{
    const lower=document.querySelectorAll('#orderV2 .el-pager')[1];
    for(const number of lower.children)number.classList.toggle('active',Number(number.textContent)===page);
  },page);
  await setLowerActive(2);
  assert.equal((await rpc('read')).code,'DUOHONG_BUSY','synchronized native paginators are required for a snapshot');
  assert.equal((await rpc('page',{direction:'next',connection:aligned.data.connection})).ok,false);
  assert.equal(await pageClicks(),4,'contradictory page numbers prevent either button from being clicked');
  await setLowerActive(1);
  const beforeHiddenPage=await rpc('read');
  assert.equal(beforeHiddenPage.ok,true,beforeHiddenPage.error);
  const setNextVisibility=visibility=>native.evaluate(value=>{
    document.querySelector('.btn-next').style.visibility=value;
  },visibility);
  await setNextVisibility('hidden');
  assert.equal((await rpc('page',{direction:'next',connection:beforeHiddenPage.data.connection})).ok,false);
  await setNextVisibility('');
  const nativeBefore=await rpc('read');
  assert.equal(nativeBefore.ok,true,nativeBefore.error);
  await native.evaluate(()=>{
    const next=document.querySelector('.btn-next');
    const form=document.createElement('form');
    form.addEventListener('submit',event=>{event.preventDefault();window.fixtureWrites++;});
    const submit=document.createElement('button');
    submit.className='btn-next';
    submit.setAttribute('aria-label','下一页');
    submit.textContent='下一页';
    next.replaceWith(form);
    form.append(submit);
  });
  assert.equal((await rpc('page',{direction:'next',connection:nativeBefore.data.connection})).ok,false);
  report.writes=await native.evaluate(()=>window.fixtureWrites);
  report.pageChanges=await pageClicks();
  assert.equal(report.writes,0);
  assert.equal(report.pageChanges,4);
  assert.deepEqual(report.errors,[]);
  report.checks.push('installed UI, preview, gallery entry, one click per hop across mirrored native paginators, disagreement and unsafe controls rejected, narrow layout, zero writes');
  report.passed=true;
}catch(error){
  report.error=error.stack;
  throw error;
}finally{
  await context?.close();
  await fs.writeFile(path.join(reports,'duohong-orders-smoke.json'),JSON.stringify(report,null,2));
}
console.log(JSON.stringify(report));
