// Pass the unpacked Guangzhou .35 or .40 delivery. Only disposable copies are loaded.
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {cp,mkdir,mkdtemp,readFile,realpath,rename,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const [previous,current='src']=process.argv.slice(2);
if(!previous)throw new Error('用法：node tests/operations-upgrade-mv3-smoke.mjs 旧版解压目录 [新版解压目录]');
const reports=path.resolve('reports');
await mkdir(reports,{recursive:true});
const root=await realpath(await mkdtemp(path.join(reports,'upgrade-mv3-')));
const extension=path.join(root,'extension'),profile=path.join(root,'profile');
const manifest=async dir=>JSON.parse(await readFile(path.join(dir,'manifest.json'),'utf8'));
const old=await manifest(previous),next=await manifest(current);
const modern=old.version==='0.2.118.40';
assert.ok(modern||old.version==='0.2.118.35');
assert.equal(next.name,old.name);
assert.equal(next.manifest_version,3);
// A development build normally has a lower version than the installed extension.
const version=modern?'0.2.118.41':'0.2.118.36';
const origin='https://192.0.2.41',username='fixture-account',retired='https://vi.91jiguang.com';
const previousSession={origin,username,fixedOrigin:true,credential:'fixture-only',...(modern?{autoSyncVersion:1}:{})};
const shop={origin:'https://seller-th.tiktok.com',region:'TH',sellerId:'9007199254740993125'};
const accountId='fixture',orderKey=JSON.stringify([accountId,'模拟订单','101']),time=Date.now();
const scope=[shop.origin,shop.region,shop.sellerId],titleScope=JSON.stringify([...scope,'compatible','https://model.invalid/v1','fixture-model',createHash('sha256').update('').digest('hex')]);
const titleKey='jg_title_optimize_result_cache:'+titleScope,flashKey='jg-flash-sale-schedule:v1:'+shop.sellerId+'|TH';
const state={
  ...(modern?{operationsObservedSeller:{account:JSON.stringify([origin,username]),fixedOrigin:true,
    pageOrigin:shop.origin,shop:{...shop,bindingKey:'735300001TH'}}}:{}),
  operationsBrowserId:randomUUID(),operationsLoginPreferences:{origin,username},
  operationsAccountSession:{origin:retired,username:'other',fixedOrigin:true,credential:'unusable-fixture'},
  ['operationsHealth:'+JSON.stringify([origin,username])]:{enabled:false,checkedAt:time},
  jg_flash_sale_end_title_keyword:'仅核对这批',jg_flash_sale_advantage_closed:true,
  [flashKey]:{remindEnabled:true,autoRenew:{config:{titlePrefix:'历史活动'},enabled:false}},
  ['flash-sale-pending:TH:'+shop.sellerId]:{id:'old-flash',kind:'end'},
  ['jg_submit_records:'+JSON.stringify(scope)]:{'lead-1':['p1']},jg_skip_submit_repeat:true,
  'jg_product_manage_config-new-2':{showDay:12,removeBrand:false},
  [titleKey]:{version:1,cacheScope:titleScope,items:{p1:{originalTitle:'旧标题',optimizedTitle:'历史生成结果',applyStatus:'applying',applyRequestId:'edit-1'},p2:{status:'previewing',previewRequestId:'model-2'}}},
  'duohong.model.pending.v1':{[orderKey]:{operationId:randomUUID(),time}},
  'duohong.orders.ledger.v1':{pending:{[orderKey]:{key:orderKey,id:'101',scope:accountId,shop:'模拟订单',action:'push',outcome:'unknown',identity:'fixture',operation:randomUUID(),time,automatic:false,count:1,quantity:1,saved:0}},history:[],facts:{[orderKey]:{identity:'fixture',lines:{}}}}
};
const report={from:old.version,to:version,requests:[],errors:[],workers:[]};
let extensionId,baseline,permissions;
const phases=modern?['install','upgrade','restart','rollback']:['install','upgrade'];
for(const phase of phases){
  const upgrading=phase!=='install',currentBuild=phase==='upgrade'||phase==='restart';
  const expected=currentBuild?version:old.version;
  if(phase==='upgrade'||phase==='rollback'){
    assert.equal(await realpath(extension),extension);
    await rename(extension,path.join(root,phase==='upgrade'?'old-copy':'new-copy'));
  }
  if(phase!=='restart')await cp(currentBuild?current:previous,extension,{recursive:true,errorOnExist:true,force:false});
  if(phase==='upgrade'){
    await writeFile(path.join(extension,'manifest.json'),JSON.stringify({...next,version}));
    const model=path.join(extension,'operations-model.js');
    await writeFile(model,(await readFile(model,'utf8')).replace("export const packagedOrigin = '';",`export const packagedOrigin = '${origin}';`));
  }
  // The non-forwarding proxy also covers startup before Playwright attaches.
  const context=await chromium.launchPersistentContext(profile,{headless:true,offline:true,executablePath:testChromeExecutable(reports),
    ignoreDefaultArgs:['--disable-extensions'],viewport:{width:1366,height:850},args:['--enable-unsafe-extension-debugging',
      '--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND','--proxy-server=http://127.0.0.1:1','--proxy-bypass-list=<-loopback>']});
  try{
    context.setDefaultTimeout(15000);
    context.on('request',request=>{if(/^https?:/.test(request.url()))report.requests.push(new URL(request.url()).hostname);});
    context.on('page',page=>page.on('pageerror',error=>report.errors.push(error.message)));
    await context.route(/^https?:/,route=>route.abort());
    const client=await context.browser().newBrowserCDPSession();
    const load=async()=>(await client.send('Extensions.loadUnpacked',{path:extension})).id;
    const id=await load();
    if(!upgrading)extensionId=id;
    assert.equal(id,extensionId);
    // Check the retained fixture in an inert page before any storefront or overview can load.
    const session=async (data,seed)=>{
      const tab=await context.newPage();
      await tab.goto('chrome-extension://'+id+'/manifest.json');
      const retained=await tab.evaluate(async ({seed,data})=>{
        const {readOperationsSession}=await import('./operations-bridge.js');
        if(seed)await chrome.storage.local.set({operationsAccountSession:data});
        const value=await readOperationsSession(chrome);
        if(!seed)await chrome.storage.local.set({operationsAccountSession:data});
        return value;
      },{seed,data});
      await tab.close();
      assert.deepEqual(retained,seed?data:retainedSession);
    };
    const retainedSession=['restart','rollback'].includes(phase)?{...previousSession,unreadVersion:1}:previousSession;
    const open=async()=>{
      const p=await context.newPage();
      await p.goto('chrome-extension://'+id+'/app.html?view=account');
      await p.locator('[data-ops-login]').or(p.getByText(/扩展后台仍是旧版本/)).waitFor();
      return p;
    };
    const probe=p=>p.evaluate(async retired=>{
      const r=await chrome.runtime.sendMessage({type:'OPERATIONS_OPEN_LOGIN',origin:retired});
      return {version:chrome.runtime.getManifest().version,loginVisible:!!document.querySelector('[data-ops-login]'),
        reloadRequired:document.body.innerText.includes('扩展后台仍是旧版本'),error:r.error};
    },retired);
    const loginCapability=async p=>{
      // An old worker can read the new manifest. Check the marker it actually
      // sends, without granting network access or completing a login.
      const worker=context.serviceWorkers().find(w=>w.url().startsWith('chrome-extension://'+id+'/'));
      await worker.evaluate(origin=>{
        const contains=chrome.permissions.contains.bind(chrome.permissions);
        chrome.permissions.contains=async input=>input.origins?.[0]===origin+'/*'||contains(input);
        self.fetch=async (url,init)=>{
          if(url!==origin+'/api/v1/device/login')throw Error('unexpected request');
          const unread=JSON.parse(init.body).unreadVersion===1;
          return Response.json({error:unread?'fixture-new':'fixture-old'},{status:400});
        };
      },origin);
      const login=await p.evaluate(({origin,username})=>chrome.runtime.sendMessage({
        type:'OPERATIONS_LOGIN',origin,username,password:'fixture-only'
      }),{origin,username});
      return login.error;
    };
    if(upgrading){
      await session(state.operationsAccountSession,false);
      report.sameOriginSession=true;
      const first=await open();
      const before=await probe(first);
      if(phase==='upgrade')report.beforeReload=before;
      assert.equal(before.version,expected);
      if(modern&&phase!=='restart')before.capability=await loginCapability(first);
      const stale=before.capability?before.capability!==(currentBuild?'fixture-new':'fixture-old'):before.error.includes('预设');
      assert.equal(before.reloadRequired,stale,JSON.stringify({phase,before}));
      assert.equal(before.loginVisible,!stale);
      await first.close();
      if(phase!=='restart'){
        await new Promise(resolve=>setTimeout(resolve,1200));
        assert.equal(await load(),id);
        await new Promise(resolve=>setTimeout(resolve,1000));
      }
    }
    await client.detach();
    const p=await open(),result=await probe(p);
    assert.equal(result.version,expected);
    assert.match(result.error,currentBuild||modern?/自己的星轨/:/预设/);
    const form=p.locator('[data-ops-login]');
    await form.waitFor();
    assert.equal(await form.locator('[name=origin]').inputValue(),origin);
    assert.equal(await form.locator('[name=origin]').isEditable(),false);
    assert.equal(await form.locator('[name=password]').inputValue(),'');
    const grant=await p.evaluate(async origin=>{
      const granted=await chrome.permissions.getAll();
      return {permissions:granted.permissions.sort(),origins:granted.origins.sort(),access:await chrome.permissions.contains({origins:[origin+'/*']})};
    },origin);
    if(!upgrading)permissions=grant;
    assert.deepEqual(grant,permissions);
    assert.equal(grant.access,false);
    if(!upgrading)await p.evaluate(data=>chrome.storage.local.set(data),state);
    const clocks=await p.evaluate(async({origin,username,shop,time,seed})=>{
      const {operationsShopKey}=await import('./operations-model.js');
      const {productUploadBlock}=await import('./operations-product-sync.js');
      const account=[origin,username],local=chrome.storage.local;
      const check=async (site,clock)=>{
        const key=operationsShopKey(site),bindingKey='735300001TH';
        const name='operationsProductSync:'+JSON.stringify([...account,bindingKey,key]);
        if(seed)await local.set({[name]:clock});
        const status=await productUploadBlock(account,{bindingKey,key},local,time);
        return {status,clock:(await local.get(name))[name]};
      };
      return [await check(shop,{until:time+3600000}),
        await check({...shop,sellerId:'9007199254740993222'},{until:time+3600000,pending:'simulated-receipt'})];
    },{origin,username,shop,time,seed:!upgrading});
    assert.deepEqual(clocks,[{status:'synced_recently',clock:{until:time+3600000}},
      {status:'unconfirmed',clock:{until:time+3600000,pending:'simulated-receipt'}}]);
    const readState=()=>p.evaluate(keys=>chrome.storage.local.get(keys),Object.keys(state));
    assert.deepEqual(await readState(),state);
    const history=await p.evaluate(async ({seed,accountId})=>{
      const {createWorkbenchStore}=await import('./workbench-store.js');
      const store=createWorkbenchStore(),productIds=['one','two','three'];
      try{
        if(seed)await store.change(s=>{
          s.products=productIds.map((id,i)=>({id,accountId,sid:'900719925474099312'+i,status:i===2?'needs_review':'collected',title:'模拟商品'+i,version:1,updatedAt:1,pending:i===2?{id:'call-3',runId:'r',kind:'ai',unknown:true,startedAt:1}:null}));
          s.runs=[{id:'r',workflow:'collect',accountId,status:'blocked',quantity:3,done:['one','two'],productIds,events:[{id:'event',at:1,productId:'three',stage:'fixture',message:'结果待核对'}],calls:[{id:'call-3',productId:'three',status:'unknown',startedAt:1,receipt:{id:'receipt-3'}}],updatedAt:1}];
        });
        return {run:await store.readRun('r'),product:await store.readProduct('three'),events:(await store.readRecords({accountId,runId:'r',page:1,pageSize:10})).events};
      }finally{await store.close();}
    },{seed:!upgrading,accountId});
    if(!upgrading){
      baseline=history;
      assert.deepEqual(history.run.done,['one','two']);assert.equal(history.run.quantity,3);
      assert.equal(history.product.pending.unknown,true);assert.equal(history.run.calls[0].receipt.id,'receipt-3');assert.equal(history.events[0].id,'event');
    }else{
      // Each worker recovery marks an interrupted AI operation for manual review.
      const {version:revision,error,...product}=history.product;
      assert.ok(revision>baseline.product.version);
      assert.equal(error,'AI 请求结果待核对。');
      assert.deepEqual({...history,product:{...product,version:baseline.product.version}},baseline);
      const info=await p.evaluate(async({shop,titleKey})=>{
        const local=chrome.storage.local;
        const {storedFlashSchedule,flashScheduleKeys}=await import('./flash-sale-schedule.js');
        const {readNativeProductConfig}=await import('./native-product-tools.js');
        const {readOpportunitySubmissionState}=await import('./opportunity-actions.js');
        const {restoreTitleWorkspaceRow,titleApplicationTargets}=await import('./title-workspace.js');
        const rows=Object.fromEntries(Object.entries((await local.get(titleKey))[titleKey].items).map(([id,item])=>[id,restoreTitleWorkspaceRow({id},item)]));
        const {operationsProtocol}=await import('./operations-model.js');
        return {operationsProtocol,connection:await chrome.runtime.sendMessage({type:'OPERATIONS_CONNECTION'}),
          schedule:await storedFlashSchedule(flashScheduleKeys(shop),keys=>local.get(keys)),
          config:await readNativeProductConfig(local),ledger:await readOpportunitySubmissionState(shop),
          otherShop:await readOpportunitySubmissionState({...shop,sellerId:'999'}),rows,
          writeTargets:titleApplicationTargets({ids:Object.keys(rows),selected:new Set(),rows})};
      },{shop,titleKey});
      assert.deepEqual(info.connection,{ok:true,data:{fixedOrigin:true,operationsProtocol:info.operationsProtocol,origin,authenticated:false,username}});
      assert.deepEqual(info.schedule,{key:flashKey,stored:state[flashKey]});
      assert.deepEqual(info.config.raw,state['jg_product_manage_config-new-2']);
      assert.deepEqual(info.ledger.submittedIds,{'lead-1':['p1']});assert.equal(info.ledger.skipRepeat,true);
      assert.deepEqual(info.otherShop.submittedIds,{});
      assert.equal(info.rows.p1.applyStatus,'pending');assert.equal(info.rows.p1.applyRequestId,'edit-1');
      assert.equal(info.rows.p2.previewRequestId,'model-2');assert.deepEqual(info.writeTargets,[]);
      assert.deepEqual(await readState(),state);
      if(phase==='upgrade')report.afterReload=result;
    }
    if(modern){
      const capability=await loginCapability(p);
      assert.equal(capability,currentBuild?'fixture-new':'fixture-old',phase);
      report.workers.push([phase,expected,capability]);
      if(phase==='upgrade'){
        const key=JSON.stringify([shop.sellerId,shop.region,shop.origin]);
        const marker='operationsUnreadReceipt:'+JSON.stringify([origin,username,'735300001TH',key]);
        state[marker]={autoId:'unconfirmed-unread',sequence:42};
        // A rollback must not erase the new receipt or the second site's hint.
        const hint=state.operationsObservedSeller,other='https://seller-sg.tiktok.com';
        state.operationsObservedSeller=[hint,{...hint,pageOrigin:other,
          shop:{origin:other,region:'SG',sellerId:'9007199254740993127',bindingKey:'735300002SG'}}];
        await p.evaluate(data=>chrome.storage.local.set(data),{[marker]:state[marker],operationsObservedSeller:state.operationsObservedSeller});
      }
      assert.deepEqual(await readState(),state);
    }
    await p.close();
    if(phase!==phases.at(-1))await session(currentBuild?{...previousSession,unreadVersion:1}:previousSession,true);
  }finally{await context.close();}
}
assert.deepEqual(report.requests,[]);assert.deepEqual(report.errors,[]);
if(modern)Object.assign(report,{retainedSiteHints:state.operationsObservedSeller.length,retainedUnreadReceipt:true});
Object.assign(report,{sameId:true,permissionsUnchanged:true,fixedAddress:true,ignoredForeignSession:true,localKeys:Object.keys(state).length,productClocks:2,history:'2/3',unknownReceipt:true,titlePending:true,duplicatesIsolated:true});
await writeFile(path.join(root,'result.json'),JSON.stringify(report,null,2));
console.log(path.basename(root),report);
