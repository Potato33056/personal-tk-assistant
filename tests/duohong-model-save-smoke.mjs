import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {recognizeDuohongModels} from '../src/duohong-model-page.js';
import {entryModelCandidates} from '../src/duohong-auto-entry.js';
import {clickOrderAction} from './fixtures/duohong-list-actions.mjs';

const recognizeDuohongModel = attributes => {
  const models = recognizeDuohongModels(attributes);
  return models.length === 1 ? models[0] : '';
};

assert.equal(recognizeDuohongModel('Rosa, Samsung Galaxy A55'),'三星GALAXYA55');
assert.equal(recognizeDuohongModel('Blanco con puntos negros, Galaxia S23FE'),'三星GALAXYS23FE');
assert.deepEqual(entryModelCandidates({attributes:'iPhone 17 / Nokia G42'}),[]);
assert.deepEqual(entryModelCandidates({attributes:'Galaxia A15 4G/5G'}),['三星GALAXYA15#4G','三星GALAXYA15#5G']);
assert.deepEqual(entryModelCandidates({attributes:'[C], iPhone 17 Pro/18 Pro'}),['苹果17PRO','苹果18PRO']);
assert.deepEqual(entryModelCandidates({attributes:'Galaxia A15, Versión global'}),[]);
assert.deepEqual(entryModelCandidates({attributes:'Galaxia A55 5G'}),['三星GALAXYA555G']);
assert.deepEqual(entryModelCandidates({attributes:'beige, iPhone 17 Pro Máx./iPhone 18 Pro Máx'}),['苹果17PROMAX','苹果18PROMAX']);
assert.equal(recognizeDuohongModel('Plata【No pendant, phone case only】, iPhone 16 pro'),'苹果16PRO');
assert.equal(recognizeDuohongModel('Negro, Modelo: iPhone 17 Pro Máx.'),'苹果17PROMAX');
assert.equal(recognizeDuohongModel('Galaxy A55 5G'),'三星GALAXYA555G');
assert.equal(recognizeDuohongModel('iPhone 16 Pro, iPhone 16 Pro Max'),'');
assert.equal(recognizeDuohongModel('Rosa, A55'),'');
assert.equal(recognizeDuohongModel('1, iPhone 17, Pro Max'),'');
assert.equal(recognizeDuohongModel('1, iPhone 17, PROMAX'),'');
assert.equal(recognizeDuohongModel('Rosa, iPhone 17, E'),'');
assert.equal(recognizeDuohongModel('Rosa, Samsung A55, 5G'),'');
assert.equal(recognizeDuohongModel('iPhone 17 Pro Max, A5'),'');
assert.equal(recognizeDuohongModel('iPhone 17 Pro Max, Nokia G42'),'');
assert.equal(recognizeDuohongModel('iPhone 17 Pro Max, Modelo: no identificado'),'');
assert.equal(recognizeDuohongModel('OPPO A55 A57'),'');
assert.equal(recognizeDuohongModel('OPPO VIVO A55'),'');
assert.equal(recognizeDuohongModel('OPPO 5G'),'');
assert.equal(recognizeDuohongModel('Verde, OPPO A55 4G'),'OPPO A55 4G');
assert.deepEqual(recognizeDuohongModels('[A, iPhone 16e/17e'),['苹果16E','苹果17E']);
assert.deepEqual(recognizeDuohongModels('17e／16e'),['苹果17E','苹果16E']);
assert.deepEqual(recognizeDuohongModels('iPhone 17e / iPhone 16E'),['苹果17E','苹果16E']);
assert.deepEqual(recognizeDuohongModels('iPhone 16e/17e, Samsung A55'),[]);
assert.deepEqual(recognizeDuohongModels('beige, iPhone 17 Pro Máx./iPhone 18 Pro Máx'),['苹果17PROMAX','苹果18PROMAX']);
assert.deepEqual(recognizeDuohongModels('Para iPhone 17PROMAX/18Promax'),['苹果17PROMAX','苹果18PROMAX']);
assert.deepEqual(recognizeDuohongModels('17 Pro Max/iPhone 18 Pro Max'),['苹果17PROMAX','苹果18PROMAX']);
assert.deepEqual(recognizeDuohongModels('Samsung Galaxy A55 / A35'),['三星GALAXYA55','三星GALAXYA35']);
assert.deepEqual(recognizeDuohongModels('Galaxy S23 Ultra/24 Ultra'),['三星GALAXYS23ULTRA','三星GALAXYS24ULTRA']);
assert.deepEqual(recognizeDuohongModels('Redmi Note 12 Pro/13 Pro/K60'),['REDMI NOTE 12 PRO','REDMI NOTE 13 PRO','REDMI K60']);
assert.deepEqual(recognizeDuohongModels('Moto G54/84'),['MOTO G54','MOTO G84']);
assert.deepEqual(recognizeDuohongModels('Negro/Blanco, iPhone 16 Pro/17 Pro/18 Pro'),['苹果16PRO','苹果17PRO','苹果18PRO']);
assert.deepEqual(recognizeDuohongModels('Nokia G42 / iPhone 17 Pro Max'),['苹果17PROMAX']);
assert.deepEqual(recognizeDuohongModels('A55 / Samsung Galaxy A35 / OPPO A57'),['三星GALAXYA35','OPPO A57']);
assert.deepEqual(recognizeDuohongModels('13 Pro / Redmi Note 12 / Redmi 14'),['REDMI NOTE 12','REDMI 14']);
assert.deepEqual(recognizeDuohongModels('iPhone 17 / Nokia G42 / 18'),['苹果17']);
assert.deepEqual(recognizeDuohongModels('17 / iPhone 18 / Nokia G42'),['苹果18']);
assert.deepEqual(recognizeDuohongModels('iPhone 17 Pro Max/'),[]);
assert.deepEqual(recognizeDuohongModels('Negro/Blanco'),[]);

const origin='https://fx.obrase.com';
const nativeUrl=origin+'/hpiApp/web-shell/home2.html#/orderV6';
const reports=path.resolve('reports');
const temp=await fs.mkdtemp(path.join(reports,'duohong-model-save-'));
const extension=path.join(temp,'extension');
await fs.cp('dist',extension,{recursive:true});
const manifestPath=path.join(extension,'manifest.json');
const manifest=JSON.parse(await fs.readFile(manifestPath,'utf8'));
assert.ok(!manifest.host_permissions.includes(origin+'/*'));
manifest.host_permissions.push(origin+'/*');
await fs.writeFile(manifestPath,JSON.stringify(manifest));

const baseOrder={id:'987654321098765437',sku:'17380111585089275504',product:'17380115589408818800',
  shop:'TikTok_TEST-1_墨西哥',child:'hpi.DAO.itao_utf8.Order.C123T20261129S123test',code:'520005----6',model:'',image:'6',quantity:1,
  attributes:'1, iPhone 17 Pro Máx.'};
const newModel='苹果17PROMAX';
const newCode='520005--苹果17PROMAX--6';

function nativeFixture(initial) {
  const fixture=window.erpFixture={order:initial,clicks:0,pushes:0,opens:0,selections:0,mode:'persist'};
  const draw=()=>{
    const {id,shop,sku,product,code,quantity,child,attributes}=fixture.order;
    document.querySelector('#fixture-root').innerHTML='<tr><td colspan="2">'+shop+' '+id+
      ' <img title="复制订单号" alt="复制订单号" width="9" height="10"></td><td>合计：1</td>'+
      '<td>PRIVATE-BUYER-FIXTURE</td><td><button>已付款</button></td></tr>'+
      '<tr><td colspan="99"><div class="box-body no-padding"><table><tbody><tr class="dropDiv" data-moid="'+child+'">'+
      '<td></td><td><a>Funda simulada</a><input type="text" value="'+code+'"> '+attributes+' '+
      '<span>SKUID:'+sku+'</span> <span>商品ID:'+product+'</span> <img title="复制商品ID" alt="复制商品ID" width="9" height="10"></td>'+
      '<td><input type="number" value="'+quantity+'"></td>'+
      '<td><img title="修改子订单New" alt="修改子订单New" width="12" height="12"><button>已付款</button></td>'+
      '<td>PRIVATE-BUYER-FIXTURE<input type="number" aria-label="出库数量" value="0"></td>'+
      '</tr></tbody></table></div></td></tr>';
    document.querySelector('img[title="修改子订单New"]').onclick=()=>{
      fixture.opens++;
      const layer=document.createElement('div');
      layer.className='layui-layer layui-layer-iframe edit-trade-layer';
      layer.innerHTML='<div class="layui-layer-content"><iframe style="width:1000px;height:580px" src="'+
        '/hpiApp/web-shel/dist/dialog.html#/editTrade?tid='+id+'&v=1&moId='+child+
        '&invoiceStatus="></iframe></div>';
      document.body.append(layer);
    };
  };
  fixture.draw=draw;
  fixture.close=()=>document.querySelector('.edit-trade-layer')?.remove();
  fixture.save=model=>{
    fixture.clicks++;
    if(fixture.mode==='persist'){
      fixture.order.model=model;
      fixture.order.code='520005--'+model+'--'+fixture.order.image;
    }
    fixture.close();
    draw();
  };
  draw();
}

function editorFixture() {
  const fixture=parent.erpFixture;
  if(fixture.loadingDelay && !document.body.hasAttribute('data-ready')){
    const loading=document.createElement('div');
    loading.className='el-loading-mask';
    loading.textContent='正在加载';
    document.body.append(loading);
    setTimeout(()=>{
      loading.remove();
      document.body.setAttribute('data-ready','');
      editorFixture();
    },fixture.loadingDelay);
    return;
  }
  if(fixture.editorMethod===2){
    const [one,two]=document.querySelectorAll('.el-radio-button');
    one.classList.remove('is-active');
    one.setAttribute('aria-checked','false');
    two.classList.add('is-active');
    two.setAttribute('aria-checked','true');
  }
  const {child,sku,product,model,image,quantity,code,attributes,material='',color=''}={...fixture.order,...fixture.editorValues};
  document.querySelector('.overflow-auto').innerHTML='<div class="mb-2 bg-blue-100" data-moid="'+child+'"><div class="goodsItem">'+
    '<div>属性: <span>'+attributes.replace(', ',' ,')+'</span></div><div>编码: <span>'+code+'</span></div><div>平台编码: <span></span></div>'+
    '<div>商品ID: <span>'+product+'</span> skuID: <span>'+sku+'</span> 一级编码: <span>TEST-10</span></div></div>'+
    '<div class="flex items-center px-4 mt-1"><div class="el-select"><input class="el-input__inner" placeholder="请选择工厂" readonly value="520005 /"></div>'+
    '<div class="el-select custom-select"><div class="el-input"><input class="el-input__inner" placeholder="型号" readonly value="'+model+'"></div>'+
    '<div class="el-select-dropdown el-popper popper-wrapper" hidden><ul>'+
    '<li class="el-select-dropdown__item"><span>苹果17PROMAX</span> <span>苹果17PROMAX</span></li>'+
    '<li class="el-select-dropdown__item"><span>苹果17PRO</span> <span>苹果17PRO</span></li>'+
    '<li class="el-select-dropdown__item"><span>三星GALAXYA55</span><span>三星GALAXYA55</span></li>'+
    (fixture.sharedOptions ?? []).map(name=>'<li class="el-select-dropdown__item"><span>'+name+'</span><span>'+name+'</span></li>').join('')+
    '</ul></div></div><input class="el-input__inner" placeholder="材质" readonly value="'+material+'">'+
    '<input class="el-input__inner" placeholder="颜色" readonly value="'+color+'">'+
    '<input placeholder="图片" value="'+image+'"><input type="number" value="'+quantity+'"></div></div>';
  const select=document.querySelector('.custom-select');
  if(fixture.otherChild){
    const other=select.closest('[data-moid]').cloneNode(true);
    other.setAttribute('data-moid','another-child');
    other.querySelector('.goodsItem').textContent='另一个子单';
    document.querySelector('.overflow-auto').prepend(other);
  }
  const input=select.querySelector('input');
  const dropdown=select.querySelector('.el-select-dropdown');
  document.body.append(dropdown);
  let selected=model;
  input.onclick=()=>{dropdown.hidden=false;input.readOnly=false;input.focus();};
  input.oninput=()=>{
    input.readOnly=false;
    for(const option of dropdown.querySelectorAll('li'))option.hidden=!option.textContent.includes(input.value);
  };
  input.onblur=()=>{
    input.value=selected;
    input.readOnly=true;
    dropdown.hidden=true;
  };
  for(const option of dropdown.querySelectorAll('li')){
    if(fixture.disabledOptions?.includes(option.firstElementChild.textContent)) option.classList.add('is-disabled');
    option.onmousedown=e=>e.preventDefault();
    option.onclick=()=>{
      fixture.selections++;
      selected=option.firstElementChild.textContent;
      input.value=selected;
      input.readOnly=true;
      dropdown.hidden=true;
    };
  }
  document.querySelector('#cancel').onclick=fixture.close;
  document.querySelector('#save').onclick=()=>fixture.save(selected);
  document.querySelector('#push').onclick=()=>fixture.pushes++;
}

const pager='<div class="pull-right el-pagination is-background"><button type="button" class="btn-prev" disabled>上一页</button>'+
  '<ul class="el-pager"><li class="number active">1</li></ul><button type="button" class="btn-next" disabled>下一页</button></div>';
const nativeHtml='<meta charset="utf-8"><header>欢迎您, TEST_ACCOUNT 公司id:654321</header><main id="orderV2">'+
  '<div class="btn-group statusTab status-wp"><label class="btn btn-default">全部</label>'+
  '<label class="btn btn-default buttons_bgc active"><span>待审核</span><sup>1</sup></label>'+
  '<label class="btn btn-default">待推送</label></div><div>总共 1 页, 1 条记录，每页 <select><option>15</option></select></div>'+
  pager+'<table class="table table-condensed table-responsive"><tbody><tr><th></th><th>商品信息</th><th>数量</th><th>订单状态</th><th>买家信息</th></tr></tbody>'+
  '<tbody class="no-translate" id="fixture-root"></tbody></table>'+pager+'</main>'+
  '<script>('+nativeFixture.toString()+')('+JSON.stringify(baseOrder)+')</script>';
const editorHtml='<meta charset="utf-8"><div class="el-radio-group" role="radiogroup">'+
  '<label class="el-radio-button is-active" role="radio" aria-checked="true">方式1</label>'+
  '<label class="el-radio-button" role="radio">方式2</label></div><div class="middle"><div class="overflow-auto"></div></div>'+
  '<div class="bottom flex"><button type="button" id="cancel">取消</button>'+
  '<button type="button" id="push">修改并推送</button><button type="button" id="save">确定</button></div>'+
  '<script>('+editorFixture.toString()+')()</script>';

let context;
try{
  context=await chromium.launchPersistentContext(path.join(temp,'chrome'),{
    executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging'],
    viewport:{width:1600,height:1050}
  });
  await context.route('https://**/*',route=>{
    const url=new URL(route.request().url());
    const content=url.origin===origin&&{
      '/hpiApp/web-shell/home2.html':nativeHtml,
      '/hpiApp/web-shel/dist/dialog.html':editorHtml
    }[url.pathname];
    return content ? route.fulfill({contentType:'text/html',body:content}) : route.abort();
  });
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:1800}).catch(()=>null);
  if(!worker){
    const cdp=await context.newCDPSession(context.pages()[0]);
    await cdp.send('Extensions.loadUnpacked',{path:extension});
    worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:8000});
  }
  const base='chrome-extension://'+new URL(worker.url()).hostname+'/';
  const native=await context.newPage();
  await native.goto(nativeUrl);
  const app=await context.newPage();
  const appErrors=[];
  app.on('pageerror',error=>appErrors.push(error.message));
  await app.goto(base+'app.html');
  const rpc=(action,payload={})=>app.evaluate(args=>chrome.runtime.sendMessage({type:'DUOHONG_ORDERS',...args}),{action,payload});
  const counters=()=>native.evaluate(()=>({clicks:erpFixture.clicks,pushes:erpFixture.pushes,opens:erpFixture.opens}));
  const read=()=>rpc('read');
  const prepare=(connection,extra={})=>rpc('prepareModel',{connection,orderId:baseOrder.id,skuId:baseOrder.sku,productId:baseOrder.product,...extra});
  assert.equal((await rpc('saveModel',{approvalId:'00000000-0000-0000-0000-000000000000'})).ok,false);
  const initial=await read();
  assert.equal(initial.ok,true,initial.error);
  assert.equal((await counters()).clicks,0);
  assert.equal((await prepare(initial.data.connection,{model:'苹果17PRO'})).ok,false,'caller-supplied models cannot replace the purchased variant');
  assert.equal((await prepare(initial.data.connection,{models:['苹果17PRO']})).ok,false);
  await native.evaluate(()=>{erpFixture.order.attributes='Rosa, iPhone 17 Pro, Samsung Galaxy A55';erpFixture.draw();});
  const ambiguous=await prepare(initial.data.connection);
  assert.equal(ambiguous.code,'DUOHONG_MODEL_ATTRIBUTES');
  assert.equal((await counters()).opens,0,'ambiguous attributes do not open a native draft');
  await native.evaluate(()=>{erpFixture.order.attributes='Rosa, Samsung Galaxy A55';erpFixture.draw();});
  const galaxy=await prepare(initial.data.connection);
  assert.equal(galaxy.data?.model,'三星GALAXYA55',galaxy.detail);
  assert.equal(galaxy.data.afterCode,'520005--三星GALAXYA55--6');
  await native.evaluate(()=>{erpFixture.order.attributes='beige, iPhone 17 Pro Máx./iPhone 18 Pro Máx';erpFixture.draw();});
  const sharedProMax=await prepare(initial.data.connection);
  assert.equal(sharedProMax.data?.model,'苹果17PROMAX',sharedProMax.detail);
  assert.equal(sharedProMax.data.afterCode,'520005--苹果17PROMAX--6');
  await native.evaluate(()=>{erpFixture.order.attributes='beige, iPhone 18 Pro Max/19 Pro Max/17 Pro Max';erpFixture.draw();});
  const third=await prepare(initial.data.connection);
  assert.equal(third.data?.model,'苹果17PROMAX',third.detail);
  await native.evaluate(()=>{erpFixture.order.attributes='[A, iPhone 16e/17e';erpFixture.sharedOptions=['苹果16E','苹果17E'];erpFixture.draw();});
  const bothShared=await prepare(initial.data.connection);
  assert.equal(bothShared.data?.model,'苹果16E',bothShared.detail);
  assert.equal(bothShared.data.afterCode,'520005--苹果16E--6');
  await native.evaluate(()=>{erpFixture.sharedOptions=['苹果17E'];});
  const only17e=await prepare(initial.data.connection);
  assert.equal(only17e.data?.model,'苹果17E',only17e.detail);
  assert.equal(only17e.data.afterCode,'520005--苹果17E--6');
  await native.evaluate(()=>{erpFixture.sharedOptions=['苹果16E'];});
  const staleShared=await rpc('saveModel',{approvalId:only17e.data.approvalId});
  assert.equal(staleShared.data?.outcome,'unsent','an approved model cannot silently switch to another compatible model');
  assert.equal((await counters()).clicks,0);
  await native.evaluate(()=>{erpFixture.order.attributes='Negro, iPhone 17 Plus';erpFixture.draw();});
  const unavailable=await prepare(initial.data.connection);
  assert.equal(unavailable.ok,false,'a recognized model with no exact factory entry cannot be approved');
  assert.match(unavailable.detail,/未找到唯一匹配/);
  assert.equal(await native.locator('.edit-trade-layer').count(),0);
  await native.evaluate(attributes=>{erpFixture.order.attributes=attributes;erpFixture.draw();},baseOrder.attributes);

  await native.evaluate(()=>{erpFixture.editorMethod=2;});
  assert.equal((await prepare(initial.data.connection)).ok,false,'unverified native method fails closed');
  await native.evaluate(()=>{erpFixture.editorMethod=1;});
  await native.evaluate(()=>{
    erpFixture.editorValues={model:'苹果16PRO',material:'全屏光油',color:'白色',image:'631003圣诞主题',
      code:'520005-全屏光油-苹果16PRO-白色-631003圣诞主题'};
  });
  const conflict=await prepare(initial.data.connection);
  assert.equal(conflict.ok,false);
  assert.match(conflict.detail,/列表编码与方式1中的当前编码不同/);
  assert.equal(await native.locator('.edit-trade-layer').count(),0,'the conflicting draft is cancelled');
  assert.equal((await counters()).clicks,0,'conflicting production fields cannot issue approval or trigger native confirmation');
  await native.evaluate(()=>{delete erpFixture.editorValues;});
  const original=await rpc('inspectOrder',{connection:initial.data.connection,orderId:baseOrder.id,shop:initial.data.orders[0].shop});
  assert.ok(original.ok,original.detail||original.error);
  assert.equal(original.data.lines[0].code,baseOrder.code);
  assert.equal(original.data.lines[0].skuId,baseOrder.sku);
  assert.equal(original.data.accountScope,initial.data.accountScope);
  assert.equal((await counters()).clicks,0);
  assert.equal(await native.locator('.edit-trade-layer').count(),0);
  await app.locator('[data-nav="workbench-orders"]').click();
  const desk=app.locator('.dh-desk[aria-busy=false]');
  await desk.locator('[data-dh=select]').check();
  await desk.locator('[data-dh=check-selection]').click();
  await desk.getByText(/已核对 1 条子单/).waitFor();
  await desk.locator('[data-dh=prepare-model]').click();
  await app.locator('.dh-order-panel [data-confirm-model]').waitFor();
  await app.locator('.dh-order-panel [data-dismiss]').last().click();
  assert.equal((await counters()).clicks,0,'cancelling the new desk model confirmation never writes');
  const rebound=await read();
  initial.data.connection=rebound.data.connection;
  await native.evaluate(()=>{erpFixture.loadingDelay=5800;});
  const stale=await prepare(initial.data.connection);
  await native.evaluate(()=>{delete erpFixture.loadingDelay;});
  assert.equal(stale.ok,true,stale.error);
  assert.equal(stale.data.before.code,baseOrder.code);
  assert.equal(stale.data.afterCode,newCode);
  assert.equal(Object.hasOwn(stale.data.before,'childKey'),false);
  assert.equal((await counters()).clicks,0,'preparation and catalogue lookup never save');
  assert.equal(await native.evaluate(()=>erpFixture.selections),0,'preparation verifies the catalogue without changing the native selection');
  await native.evaluate(()=>{erpFixture.order.image='12';});
  const unsent=await rpc('saveModel',{approvalId:stale.data.approvalId});
  assert.equal(unsent.ok ? unsent.data.outcome : 'unsent','unsent');
  assert.equal((await counters()).clicks,0);
  await native.evaluate(()=>{erpFixture.order.image='6';});
  assert.equal((await rpc('saveModel',{approvalId:stale.data.approvalId})).ok,false,'confirmation cannot replay');

  await native.evaluate(()=>{
    erpFixture.order.attributes='[C], iPhone 17 Pro/18 Pro';
    erpFixture.draw();
    erpFixture.otherChild=true;
    const first=document.querySelector('tr.dropDiv');
    const second=first.cloneNode(true);
    second.setAttribute('data-moid','another-child');
    const sku=Array.from(second.querySelectorAll('span')).find(node=>node.textContent.startsWith('SKUID:'));
    sku.textContent='SKUID:10000000000000000001';
    first.after(second);
  });
  const multi=await read();
  assert.equal(multi.data.orders[0].lines.length,2);
  const lookupPayload={connection:multi.data.connection,orderId:baseOrder.id,skuId:baseOrder.sku,productId:baseOrder.product};
  const beforeLookup=await counters();
  assert.deepEqual((await rpc('lookupModel',lookupPayload)).data,{model:'苹果17PRO',factory:'520005'});
  await native.evaluate(()=>{erpFixture.sharedOptions=['苹果18PRO'];erpFixture.disabledOptions=['苹果17PRO'];});
  await app.locator('[data-dh="refresh"]').click();
  await app.locator('.dh-desk[aria-busy=false]').waitFor();
  assert.equal(await app.locator('[data-dh="auto-push"]').isEnabled(),false);
  assert.equal(await app.locator('.dh-desk article').count(),1);
  await app.locator('[data-dh="legacy"]').click();
  await clickOrderAction(app,'order-draft');
  assert.equal(await app.locator('[data-duohong-action="entry-copy"]').count(),0);
  await app.getByRole('button',{name:'自动匹配并填入',exact:true}).click();
  await app.getByRole('button',{name:'自动匹配并填入',exact:true}).waitFor();
  assert.equal(await app.getByRole('article',{name:'子单 1',exact:true}).locator('[data-entry-field="model"]').inputValue(),'苹果18PRO','disabled first option falls through to the next available exact model');
  await app.keyboard.press('Escape');
  await native.evaluate(()=>{erpFixture.sharedOptions=[];});
  const none=await read();
  const noAvailableModel=await rpc('lookupModel',{...lookupPayload,connection:none.data.connection});
  assert.equal(noAvailableModel.code,'DUOHONG_MODEL','no enabled exact alternative leaves the draft unresolved');
  assert.equal(await native.locator('.edit-trade-layer').count(),0,'a missing candidate still closes the native editor');
  assert.equal((await counters()).clicks,beforeLookup.clicks,'draft lookup never writes to native orders');
  assert.equal(await native.evaluate(()=>erpFixture.selections),0,'draft lookup never selects a native option');
  await native.evaluate(()=>{
    erpFixture.otherChild=false;
    erpFixture.disabledOptions=[];
    erpFixture.sharedOptions=[];
    erpFixture.order.attributes='1, iPhone 17 Pro Máx.';
    erpFixture.draw();
  });

  await app.getByRole('button',{name:'刷新订单',exact:true}).click();
  await app.getByRole('heading',{name:'订单 ' + baseOrder.id,exact:true}).waitFor();
  await clickOrderAction(app,'line-model',{child:0});
  const save=app.locator('[data-duohong-action="save-model"]');
  await save.waitFor();
  assert.equal(await app.locator('dialog[open] input').count(),0,'recognition goes directly to review without a model input');
  const successfulId=await app.evaluate(async()=>{
    const key='duohong.model.approval.v1';
    return (await chrome.storage.session.get(key))[key].id;
  });
  assert.match(await app.locator('dialog[open]').innerText(),/520005--苹果17PROMAX--6/);
  assert.equal((await counters()).clicks,0,'explicit workbench confirmation is required');
  await save.click();
  await app.getByRole('heading',{name:'型号已保存并核验'}).waitFor();
  assert.deepEqual(await native.evaluate(()=>({model:erpFixture.order.model,code:erpFixture.order.code,image:erpFixture.order.image,quantity:erpFixture.order.quantity})),
    {model:newModel,code:newCode,image:'6',quantity:1});
  const verified=await counters();
  assert.equal(verified.clicks,1);
  assert.ok(verified.opens>=4,'the saved native child is reopened to verify');
  const repeatedLookup=await rpc('verifyModel',{receiptId:successfulId});
  assert.equal(repeatedLookup.data.outcome,'verified','a response lost after verification can still be reconciled');
  assert.equal((await counters()).clicks,1);

  await native.evaluate(()=>{
    erpFixture.order.model='';
    erpFixture.order.code='520005----6';
    erpFixture.mode='unknown';
    erpFixture.draw();
  });
  const refreshed=await read();
  assert.equal(refreshed.ok,true,refreshed.error);
  const attempted=await prepare(refreshed.data.connection);
  assert.equal(attempted.ok,true,attempted.error);
  const uncertain=await rpc('saveModel',{approvalId:attempted.data.approvalId});
  assert.equal(uncertain.ok,true,uncertain.error);
  assert.equal(uncertain.data.outcome,'unknown');
  assert.equal((await counters()).clicks,2);
  assert.equal((await rpc('saveModel',{approvalId:attempted.data.approvalId})).ok,false);
  const pending=await rpc('pendingModels');
  assert.ok(pending.data.pending.some(record=>record.receiptId===uncertain.data.receiptId));
  const readback=await rpc('verifyModel',{receiptId:uncertain.data.receiptId});
  assert.equal(readback.data.outcome,'unknown');
  assert.equal((await counters()).clicks,2,'a readback never submits again');
  assert.equal((await counters()).pushes,0);
  assert.deepEqual(appErrors,[]);
  console.log(JSON.stringify({simulated:true,passed:true,confirmations:2,nativeSubmissions:2,nativePushes:0}));
} finally {
  await context?.close();
}
