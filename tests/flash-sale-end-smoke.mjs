import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const merchantOrigin='https://seller-th.tiktok.com',moduleOrigin='https://tk-flash-end-fixture.invalid';
const route=merchantOrigin+'/promotion/marketing-tools/management?tab=3';
const files=new Set(['page-policy.js','page-entry.js','ui-appearance.js','ui-theme.css','flash-sale-end.js','native-product-tools.js','native-dialog-style.js']);
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realStore:false,realWrites:false,workerBridge:'isolated mock; real background tested separately',checks:[],screenshots:[]};
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.addInitScript(()=>{
    const key='tk-flash-end-browser-fixture',saved=JSON.parse(localStorage.getItem(key)||'{}');
    const state={epoch:23,pending:null,keyword:undefined,writes:[],lists:[],acks:[],...saved,pages:[],total:null,behavior:'success',inFlight:0,maxConcurrent:0,flags:{},rpcEpochs:[]};
    const scope={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'};
    const listeners=[];
    const persist=()=>localStorage.setItem(key,JSON.stringify({epoch:state.epoch,pending:state.pending,keyword:state.keyword,writes:state.writes,lists:state.lists,acks:state.acks}));
    self.flashEndFixture={state,scope,persist,emit:message=>listeners.forEach(listener=>listener(message,{id:'flash-end-browser-fixture'},()=>{})),
      reset:options=>{Object.assign(state,{pages:[],total:null,behavior:'success',writes:[],lists:[],acks:[],maxConcurrent:0},options);persist();}};
    self.chrome??={};self.chrome.runtime={id:'flash-end-browser-fixture',getURL:name=>'https://tk-flash-end-fixture.invalid/'+name,
      onMessage:{addListener:listener=>listeners.push(listener)},sendMessage:async message=>{
        if(message.type==='GET_PAGE_TOOLS')return {ok:true,flags:state.flags,epoch:state.epoch};
        if(message.type==='PAGE_CONTEXT_CHANGED'){state.epoch++;persist();return {ok:true,epoch:state.epoch};}
        if(!message.type.startsWith('FLASH_END_'))return {ok:true};
        state.rpcEpochs.push([message.type,message.contextEpoch]);
        const expected=message.options?.expected;
        if(message.contextEpoch!==state.epoch||!location.pathname.includes('promotion/marketing-tools/management')||new URL(location.href).searchParams.get('tab')!=='3'||
          expected&&(expected.sellerId!==scope.sellerId||expected.region!==scope.region||expected.origin!==scope.origin))return {ok:false,scopeChanged:true,outcomeUnknown:false,error:'模拟店铺页面或 epoch 已切换'};
        if(message.type==='FLASH_END_SAVE_KEYWORD'){state.keyword=message.keyword;persist();return {ok:true,data:null};}
        if(message.type==='FLASH_END_PENDING')return {ok:true,data:{context:scope,pending:state.pending,keyword:state.keyword}};
        if(message.type==='FLASH_END_ACK'){
          state.acks.push(message.options.pendingToken);
          if(state.pending&&JSON.stringify(state.pending)!==message.options.pendingToken)return {ok:false,error:'活动核对记录已更新，请重新读取后核对'};
          state.pending=null;persist();return {ok:true,data:null};
        }
        if(message.type==='FLASH_END_LIST'){
          if(state.pending)return {ok:true,data:{context:scope,pending:state.pending,promotions:[],total:0}};
          const index=message.options.index;state.lists.push({index,at:performance.now()});persist();
          return {ok:true,data:{context:scope,promotions:state.pages[index]||[],total:state.total??state.pages.flat().length}};
        }
        if(message.type==='FLASH_END_ONE'){
          if(state.pending)return {ok:true,data:{status:'unknown',pending:state.pending,stop:true,message:'已有活动操作结果待确认'}};
          const {promotionId,name}=message.options;state.pending={operationId:crypto.randomUUID(),kind:'end',id:promotionId,name,startedAt:Date.now()};
          state.writes.push({id:promotionId,name,at:performance.now(),epoch:message.contextEpoch});state.inFlight++;state.maxConcurrent=Math.max(state.maxConcurrent,state.inFlight);persist();
          try{
            if(state.behavior==='deferred')await new Promise(resolve=>{state.release=resolve;});
            if(state.behavior==='unknown')return {ok:true,data:{status:'unknown',id:promotionId,pending:state.pending,stop:true,message:'模拟传输结果待确认'}};
            state.pending=null;persist();return {ok:true,data:{status:'ended',id:promotionId,message:'已结束'}};
          }finally{state.inFlight--;}
        }
        throw new Error('Unexpected fixture RPC '+message.type);
      }};
  });
  await context.route('**/*',async intercepted=>{
    const url=new URL(intercepted.request().url());
    if(url.origin===moduleOrigin&&files.has(url.pathname.slice(1)))return intercepted.fulfill({path:path.resolve('src',url.pathname.slice(1)),contentType:url.pathname.endsWith('.css')?'text/css':'text/javascript; charset=utf-8',headers:{'access-control-allow-origin':'*'}});
    if(url.origin===merchantOrigin)return intercepted.fulfill({contentType:'text/html; charset=utf-8',body:`<!doctype html><html lang="zh-CN"><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>秒杀结束隔离模拟</title><style>body{margin:0;background:#f1f4f8;color:#142236;font:16px/1.6 "Segoe UI","Microsoft YaHei",sans-serif}header{padding:20px 32px;background:#fff;border-bottom:1px solid #dce3ed}main{padding:32px;max-width:760px}h1{font-size:24px}p{color:#53647a}</style><header>TikTok Shop · 模拟商家后台</header><main><h1>秒杀活动管理</h1><p>本页面仅用于隔离浏览器模拟。请求由本地 fixture 响应，没有真实店铺写入。</p></main><script src="${moduleOrigin}/page-policy.js"></script><script src="${moduleOrigin}/page-entry.js"></script></html>`});
    report.realNetworkRequests++;return intercepted.abort();
  });
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));
  const tools=()=>page.locator('[data-page-tool="flashsales"]');
  const main=()=>tools().getByRole('button',{name:'批量结束秒杀活动（未开始状态）',exact:true});
  const dialog=()=>page.locator('dialog.tk-flash-end-dialog[open]');
  const open=async()=>{await main().click();await dialog().waitFor();};
  const confirm=async()=>dialog().getByRole('button',{name:'确认结束',exact:true}).click();
  const setup=async options=>page.evaluate(options=>self.flashEndFixture.reset(options),options);
  const row=(id,name='星轨秒杀-'+id,status=3)=>({id:String(id),name,status});
  const snapshot=async name=>{await page.screenshot({path:'reports/'+name});report.screenshots.push(name);};

  await page.goto(route);await main().waitFor();await main().isEnabled();
  await open();assert.equal(await dialog().getByRole('textbox',{name:'标题关键词'}).inputValue(),'星轨秒杀');
  assert.equal(await dialog().getByRole('textbox',{name:'标题关键词'}).getAttribute('maxlength'),'30');
  await snapshot('flash-sale-end-confirm-desktop.png');
  await dialog().getByLabel('全部关闭',{exact:true}).check();
  assert.equal(await dialog().getByRole('textbox',{name:'标题关键词'}).inputValue(),'');assert.equal(await dialog().getByRole('textbox',{name:'标题关键词'}).isDisabled(),true);
  await dialog().getByLabel('全部关闭',{exact:true}).uncheck();assert.equal(await dialog().getByRole('textbox',{name:'标题关键词'}).inputValue(),'');
  await confirm();await dialog().getByText('请输入标题关键词',{exact:true}).waitFor();
  await dialog().getByRole('button',{name:'取消',exact:true}).click();assert.equal(await page.evaluate(()=>flashEndFixture.state.writes.length),0);
  report.checks.push('real page-policy/page-entry dynamic import on original tab3 route; original keyword/max30, close-all clearing/disabling, empty-word rejection and cancel without writes');

  await setup({pages:[[row(1,'Aurora-one'),row(2,'aurora-lower'),row(3,'Aurora-running',2)],[row(4,'prefixAurora-last'),row(5,'Aurora-string','3')]],total:5});
  await open();await dialog().getByRole('textbox',{name:'标题关键词'}).fill('Aurora');await confirm();
  await tools().getByText('共结束 2 个活动，成功 2，失败 0',{exact:true}).waitFor();
  let captured=await page.evaluate(()=>({writes:flashEndFixture.state.writes,lists:flashEndFixture.state.lists,maxConcurrent:flashEndFixture.state.maxConcurrent}));
  assert.deepEqual(captured.lists.map(item=>item.index),[0,1]);assert.deepEqual(captured.writes.map(item=>item.id),['1','4']);assert.equal(captured.maxConcurrent,1);
  assert.ok(captured.writes[1].at-captured.writes[0].at>=190,'sequential writes preserve the original 200ms wait');
  report.pacingGapsMs=captured.writes.slice(1).map((write,index)=>write.at-captured.writes[index].at);
  report.checks.push('two native-style pages, case-sensitive includes, strict numeric status3, serial writes and >=200ms pacing');
  await snapshot('flash-sale-end-desktop.png');

  await setup({pages:[[row(10,'其他标题'),row(11,'其他标题2')]],total:2});
  await open();await dialog().getByLabel('全部关闭',{exact:true}).check();await confirm();
  await tools().getByText('共结束 2 个活动，成功 2，失败 0',{exact:true}).waitFor();assert.deepEqual(await page.evaluate(()=>flashEndFixture.state.writes.map(row=>row.id)),['10','11']);
  assert.equal(await page.evaluate(()=>flashEndFixture.state.keyword),'');report.checks.push('close-all ends all numeric unstarted titles and persists empty keyword');

  await setup({pages:[[row(20),row(21)]],total:2,behavior:'deferred'});await open();await confirm();
  await page.waitForFunction(()=>flashEndFixture.state.inFlight===1);await tools().getByRole('button',{name:'停止结束',exact:true}).click();
  await tools().getByText('正在停止，当前活动处理完成后不再继续',{exact:true}).waitFor();
  await page.evaluate(()=>flashEndFixture.state.release());await tools().getByText('已停止：已处理 1 / 2，成功 1，失败 0',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>flashEndFixture.state.writes.length),1);report.checks.push('stop lets the in-flight end complete and suppresses the next end');

  await setup({pages:[[row(30),row(31)]],total:2,behavior:'unknown'});await open();await confirm();
  await tools().getByRole('button',{name:'我已核对活动记录',exact:true}).waitFor();assert.equal(await main().isDisabled(),true);
  const pending=await page.evaluate(()=>flashEndFixture.state.pending);assert.equal(await page.evaluate(()=>flashEndFixture.state.writes.length),1);
  await page.evaluate(()=>{flashEndFixture.state.epoch=42;flashEndFixture.persist();});await page.reload();
  await tools().getByRole('button',{name:'我已核对活动记录',exact:true}).waitFor();assert.equal(await main().isDisabled(),true);
  assert.equal(await page.evaluate(()=>flashEndFixture.state.writes.length),1);
  assert.ok((await page.evaluate(()=>flashEndFixture.state.rpcEpochs)).some(([type,epoch])=>type==='FLASH_END_PENDING'&&epoch===42));
  await page.evaluate(()=>{flashEndFixture.state.pending={...flashEndFixture.state.pending,operationId:'new-fixture-operation',name:'模拟后续活动'};flashEndFixture.persist();});
  await tools().getByRole('button',{name:'我已核对活动记录',exact:true}).click();await tools().getByText(/核对记录已更新/).waitFor();
  await tools().getByText(/模拟后续活动.*活动操作结果待确认/).waitFor();assert.equal(await main().isDisabled(),true);
  assert.equal(await page.evaluate(()=>flashEndFixture.state.acks.at(-1)),JSON.stringify(pending));
  const latestPending=await page.evaluate(()=>flashEndFixture.state.pending);
  await tools().getByRole('button',{name:'我已核对活动记录',exact:true}).click();await page.waitForFunction(()=>flashEndFixture.state.pending===null);
  assert.equal(await main().isEnabled(),true);assert.equal(await page.evaluate(()=>flashEndFixture.state.acks.at(-1)),JSON.stringify(latestPending));
  report.checks.push('unknown persists across page reload, blocks every new end, restores worker epoch42; stale ACK refreshes without clearing a newer marker, and explicit ACK sends the exact displayed pending token');

  await setup({pages:[[row(40),row(41)]],total:2,behavior:'deferred'});await open();await confirm();await page.waitForFunction(()=>flashEndFixture.state.inFlight===1);
  await page.evaluate(()=>{history.pushState({},'', '/product/manage');dispatchEvent(new PopStateEvent('popstate'));});
  await tools().waitFor({state:'detached'});await page.evaluate(()=>flashEndFixture.state.release());await page.waitForFunction(()=>flashEndFixture.state.inFlight===0);
  await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>flashEndFixture.state.writes.length),1);
  await page.evaluate(()=>{history.pushState({},'', '/promotion/marketing-tools/management?tab=3');dispatchEvent(new PopStateEvent('popstate'));});await main().waitFor();
  await setup({pages:[[row(50),row(51)]],total:2,behavior:'deferred'});await open();await confirm();await page.waitForFunction(()=>flashEndFixture.state.inFlight===1);
  await page.evaluate(()=>{flashEndFixture.state.flags={showFlashSaleEndTools:false};flashEndFixture.emit({type:'PAGE_TOOLS_CHANGED',flags:flashEndFixture.state.flags});});
  await tools().waitFor({state:'detached'});await page.evaluate(()=>flashEndFixture.state.release());await page.waitForFunction(()=>flashEndFixture.state.inFlight===0);
  await page.waitForTimeout(250);assert.equal(await page.evaluate(()=>flashEndFixture.state.writes.length),1);
  await page.evaluate(()=>{flashEndFixture.state.flags={};flashEndFixture.emit({type:'PAGE_TOOLS_CHANGED',flags:{}});});await main().waitFor();
  report.checks.push('SPA route retirement and original tool flag disable remove the surface and prevent later requests while allowing the in-flight request to settle');

  await page.goto(merchantOrigin+'/promotion/marketing-tools/management?tab=2');await page.locator('[data-open-main]').waitFor();assert.equal(await tools().count(),0);
  await page.goto(route);await main().waitFor();
  await setup({pages:[[row(60),row(61)]],total:2});
  await page.setViewportSize({width:390,height:844});await open();await snapshot('flash-sale-end-confirm-mobile.png');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  await confirm();await tools().getByText('共结束 2 个活动，成功 2，失败 0',{exact:true}).waitFor();await snapshot('flash-sale-end-mobile.png');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);
  report.checks.push('390px and desktop shadow-dialog/progress layouts render without horizontal overflow or browser errors');
  await fs.writeFile('reports/flash-sale-end-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
