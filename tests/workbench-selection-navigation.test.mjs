import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createWorkbenchExecutor,WORKBENCH_SEARCH,WORKBENCH_TIKTOK,WORKBENCH_COMMON} from '../src/workbench-executor.js';
import {readWorkbenchNativePage,readWorkbenchListing} from '../src/workbench-page-context.js';
import {createMemoryWorkbenchStore} from '../src/workbench-store.js';
import {createWorkbenchEngine} from '../src/workbench-engine.js';

const detail=sid=>'https://www.shein.com.mx/p-p-'+sid+'.html';
const canonical=sid=>'https://www.shein.com.mx/Funda-para-iPhone-p-'+sid+'.html?ref=private';
const hot=WORKBENCH_SEARCH+'?sort=8',newIn=WORKBENCH_SEARCH+'?sort=9';
const card=(sid,sales)=>({url:detail(sid),title:'funda',text:sales+'k+ vendidos'});
const catalogs={entries:[{name:'大孔仿液态TPU'}]};
const sourceProof=sid=>({sourceId:sid,title:['100','101','102'].includes(sid)?'Funda de iPad':'Funda TPU para iPhone',
  category:'Fundas para móviles',image:'https://img.ltwebstatic.com/test.jpg',features:sid==='208'?'liquid glitter':'TPU',collectionDetailsReady:true});
function session({turn='full',redirect,prolonged=false,lateRedirect,challengeSid='',challengeListing=false,onProgress,onCaptcha,sortedFeeds={},badges={},badgeError,onTabRead}={}){
  const tabs=new Map(),reads=[],listingReads=[],pages=[[card('100',9),card('101',8),card('102',7)],[card('100',10),card('202',2),card('203',6)]];
  const badgeReads=[];
  let clock=0,counter=0,tabId=0,turns=0,stage=0,records=[],account='A';
  const nextDocument=()=>String(++counter);
  const navigate=(tab,url)=>{
    const sid=url.match(/-p-(\d+)\.html/)?.[1];
    Object.assign(tab,{url:sid?(redirect?.(sid)??canonical(sid)):url,documentId:nextDocument(),status:prolonged?'loading':'complete'});
  };
  const copy=tab=>({...tab});
  const chromeApi={tabs:{
    async query(){return [...tabs.values()].map(copy);},
    async create({url}){const tab={id:++tabId};navigate(tab,url);tabs.set(tab.id,tab);return copy(tab);},
    async get(id){if(!tabs.has(id))throw Error('Closed tab');onTabRead?.(tabs.get(id),clock);return copy(tabs.get(id));},
    async update(id,{url}){const tab=tabs.get(id);if(url)navigate(tab,url);return copy(tab);}
  },scripting:{async executeScript({target,func,args:[args]}){
    const tab=tabs.get(target.tabId);
    if(target.documentIds&&!target.documentIds.includes(tab.documentId))throw Error('destroyed');
    let result,frame={documentId:tab.documentId};
    switch(func.name){
      case 'readWorkbenchPageContext':
        result=args.expectedUrl!==tab.url||args.expectedAccountId&&args.expectedAccountId!==account?{error:'scope',scopeChanged:true}:
          (challengeListing&&tab.url===hot||challengeSid&&tab.url.includes('-p-'+challengeSid+'.html'))?{connected:false,verification:true}:
          {connected:true,readyState:'interactive',sourceReady:true,...(tab.url.startsWith('https://erp.91miaoshou.com/')?{accountId:account,shops:[{id:'12',name:'墨西哥店',site:'MX'}]}:{})};break;
      case 'readWorkbenchListing': {
        const sort=new URL(tab.url).searchParams.get('sort');
        listingReads.push(tab.url);
        if(sort==='9'||Object.hasOwn(sortedFeeds,sort)){
          const cards=sortedFeeds[sort]||[];
          result={cards,signature:cards.map(item=>item.url).join(','),next:false};
          break;
        }
        if(args.turn){
          turns++;stage++;
          if(['full','spa','empty','repeat','mounting'].includes(turn))tab.url=hot+'&page=2';
          else if(turn!=='unchanged')tab.url=turn;
          if(turn!=='spa'&&turn!=='unchanged')tab.documentId=nextDocument();
          result={scheduled:true};
        }else if(stage&&turn==='empty')result={waiting:true,empty:true};
        else if(stage&&['repeat','mounting'].includes(turn)){
          assert.equal(args.requireControls,true);
          result={waiting:true,empty:false,mounting:turn==='mounting'};
        }
        else{
          const index=stage;
          result={cards:pages[index],signature:index?'100,202,203':'100,101,102',next:stage===0,clicked:stage>0};
        }
        break;
      }
      case 'checkWorkbenchListingBadges':
        assert.equal(args.expectedUrl,tab.url);
        badgeReads.push(args.items.map(item=>item.sid));
        result=badgeError?{error:badgeError,requestNotSent:true}:{cards:args.items.map(({sid})=>({sid,collected:badges[sid]===true}))};
        break;
      case 'readSupplierProduct':
        reads.push(args);
        if(lateRedirect){
          tab.url=lateRedirect;tab.documentId=nextDocument();lateRedirect='';
          throw Error('document destroyed on redirect');
        }
        result=sourceProof(args);break;
      case 'inspectPage':
        result={status:'sourceVerified',sourceId:tab.url.match(/-p-(\d+)\.html/)?.[1]};break;
      case 'readWorkbenchNativePage':
        result={ids:records.map(row=>row.id),matches:records.filter(row=>args.items.some(item=>item.id===row.id||item.sid===row.sid)),total:records.length};break;
      case 'erpPage':reads.push(args.action);
        result=args.action==='lookup'?{found:tab.url===WORKBENCH_TIKTOK&&args.status==='notPublished'&&records.some(row=>row.sid===args.sourceId)}:{};
        break;
      default:throw Error(func.name);
    }
    return [{...frame,result}];
  }}};
  const exec=createWorkbenchExecutor({chromeApi,catalog:catalogs,context:{accountId:'A'},onProgress,onCaptcha,now:()=>clock,sleep:async ms=>{clock+=ms;}});
  return {exec,tabs,reads,listingReads,badgeReads,completeChallenge(){challengeSid='';challengeListing=false;},setRecords:value=>{records=value;},setAccount:value=>{account=value;},get turns(){return turns;},get clock(){return clock;}};
}
for(const turn of ['full','spa','unchanged']){
  test('先返回热销榜首件，读完当前页后支持 '+turn+' 分页',async()=>{
    let checkpoint;
    const f=session({turn,prolonged:true,onProgress:async state=>{checkpoint=structuredClone(state.selectionCheckpoint);}});
    const first=await f.exec.discover('collect',1);
    assert.deepEqual(first.map(row=>row.sid),['100']);
    assert.equal(f.turns,0);
    assert.deepEqual(f.listingReads,[hot]);
    const resumed=await f.exec.discover('collect',1,new Set(),checkpoint);
    assert.deepEqual(resumed,first,'a persisted handoff cannot lose the current card');
    const rows=await f.exec.discover('collect',4,new Set(['100']),{...checkpoint,result:[]});
    assert.deepEqual(rows.map(row=>row.sid),['101','102','202','203']);
    assert.deepEqual(f.reads,[]);
    assert.equal(f.turns,1);
  });
}
test('榜单遇到人工验证后自动读原榜单第一件',async()=>{
  let suspended=0;
  const f=session({challengeListing:true,
    onCaptcha:async waiting=>{
      if(!waiting)return;
      suspended++;
      assert.equal(waiting.kind,'listing');
      assert.equal(waiting.expectedUrl,hot);
      f.completeChallenge();
    }});
  f.setRecords([]);
  await f.exec.verifyCollection({sid:'99',accountId:'A'});
  const rows=await f.exec.discover('collect',1);
  assert.equal(suspended,1);
  assert.deepEqual(rows.map(row=>row.sid),['100']);
  assert.equal(f.turns,0);
  assert.deepEqual(f.listingReads,[hot]);
});
test('两个榜按页面顺序逐件读取，没显示销量和零销量均可处理',async()=>{
  let saved;
  const logs=[];
  const sales=(sid,text)=>({url:detail(sid),title:'Funda',text});
  const f=session({badges:{202:true},sortedFeeds:{
    8:[sales('204','8.5K+ vendidos'),sales('203','6k+ vendidos'),sales('202','3k+ vendidos')],
    9:[sales('205','0 vendidos'),sales('206','4,700 vendidos'),sales('207','Solo $ 129'),sales('204','8k+ vendidos'),sales('208','9k+ vendidos')]
  },onProgress:async value=>{saved=structuredClone(value.selectionCheckpoint);logs.push(...value.selectionEvents);}});
  const first=await f.exec.discover('collect',1);
  assert.deepEqual(first.map(item=>item.sid),['204']);
  assert.deepEqual(f.listingReads,[hot]);
  const rest=await f.exec.discover('collect',6,new Set(['204']),{...saved,result:[]});
  assert.deepEqual(rest.map(item=>item.sid),['203','205','206','207','208']);
  assert.equal(rest.some(item=>Object.hasOwn(item,'sales')),false);
  assert.deepEqual(f.listingReads,[hot,newIn]);
  assert.ok(f.badgeReads.flat().includes('202'));
  assert.deepEqual(f.reads,[]);
  assert.ok(logs.some(message=>message.includes('202')&&message.includes('已采集')));
  assert.ok(logs.some(message=>message.includes('204')&&message.includes('跳过')));
});
test('妙手未查完时暂停在原榜单，不跳页、不读取详情、不切换新品',async()=>{
  const f=session({badgeError:'妙手标记未就绪'});
  await assert.rejects(()=>f.exec.discover('collect',1),error=>error.requestNotSent&&error.message.includes('妙手标记未就绪'));
  assert.equal(f.turns,0);
  assert.deepEqual(f.listingReads,[hot]);
  assert.deepEqual(f.reads,[]);
});
test('一整组已采集不占名额，继续当前页后续商品直到选够',async()=>{
  const ids=Array.from({length:15},(_,i)=>String(810000000+i));
  const badges=Object.fromEntries(ids.slice(0,12).map(sid=>[sid,true]));
  const f=session({badges,sortedFeeds:{8:ids.map(sid=>card(sid,1))}});
  const rows=await f.exec.discover('collect',2);
  assert.deepEqual(rows.map(row=>row.sid),ids.slice(12,14));
  assert.ok(f.badgeReads.every(group=>group.length>0&&group.length<=12));
  assert.deepEqual(f.listingReads,[hot]);
  assert.deepEqual(f.reads,[]);
});
for(const target of [3,8,12])test('自动榜单按单件游标补足 '+target+' 件，晚亮标、跨榜重复和已采集商品都不占名额',async()=>{
  const ids=Array.from({length:48},(_,i)=>String(820000000+i));
  const marked=ids.filter((_,i)=>i<12||i%2===0);
  const badges=Object.fromEntries(marked.map(sid=>[sid,true]));
  const late=ids[13],clicked=[],prepared=[],store=createMemoryWorkbenchStore();
  const sortedFeeds={8:ids.slice(0,20).map(id=>card(id,1)),9:ids.slice(12).map(id=>card(id,1))};
  const engine=createWorkbenchEngine({store,createExecutor:({onProgress})=>{
    const {exec}=session({onProgress,badges,sortedFeeds});
    return {...exec,context:async()=>({erp:{connected:true,accountId:'A',shops:[]}}),
      prepareCollection:async(p,{listingUrl})=>{
        prepared.push([p.sid,listingUrl]);return {box:{listingUrl},proof:{accepted:true}};
      },
      collect:async p=>{
        if(p.sid===late)throw Object.assign(new Error('妙手已标记此货源为已采集，本批跳过。'),{requestNotSent:true,code:'WORKBENCH_SOURCE_REVIEW'});
        clicked.push(p.sid);
        return {sourceId:p.sid,erpId:'9'+p.sid,collected:true,collectionCheck:'tiktok_pending',collectionOrigin:'new'};
      }
    };
  }});
  const {runId}=await engine.start({workflow:'collect',quantity:target});
  await engine.drain();
  const run=await store.readRun(runId);
  const available=ids.filter(id=>!badges[id]&&id!==late).slice(0,target);
  assert.equal(run.status,'finished',run.note);
  assert.equal(run.succeeded,target);
  assert.equal(run.progress.collection.new,target);
  assert.deepEqual(clicked,available);
  assert.deepEqual(prepared,[late,...available].map(sid=>[sid,ids.indexOf(sid)<20?hot:newIn]));
});
test('下一页已有商品但妙手控件始终未就绪时暂停，不换新品榜',async()=>{
  const f=session({turn:'mounting'});
  await assert.rejects(()=>f.exec.discover('collect',4),error=>error.requestNotSent&&error.code==='WORKBENCH_LISTING_UNCHECKED');
  assert.equal(f.turns,1);
  assert.equal(f.listingReads.at(-1),hot+'&page=2');
  assert.deepEqual(f.reads,[]);
});
for(const turn of ['empty','repeat']){
  test('热销榜翻到'+turn+'页后换新品榜，保留已经读取的货源',async()=>{
    const f=session({turn,sortedFeeds:{9:[card('100',12),card('204',0)]}});
    const rows=await f.exec.discover('collect',5);
    assert.deepEqual(rows.map(row=>row.sid),['100','101','102','204']);
    assert.equal(f.turns,1);
    assert.equal(f.listingReads.at(-1),newIn);
  });
}
test('同站同货源的追踪和规格参数均可只读复核',async()=>{
  const f=session();
  await f.exec.sourceDetails(detail('203'));
  const tab=f.tabs.get(f.exec.runtime.tabs.shein);
  tab.url=canonical('203')+'&utm_source=fixture';
  assert.equal((await f.exec.sourceDetails(detail('203'))).sourceId,'203');
  tab.url=canonical('203')+'&variant=204';
  assert.equal((await f.exec.sourceDetails(detail('203'))).sourceId,'203');
  assert.equal(f.clock,0);
});
test('首次只读详情遇到同商品参数仍在跳转，落定后立即核对原商品',async()=>{
  for(const reload of [false,true]){
    let gets=0;
    const f=session({onTabRead(tab,clock){
      if(++gets===3)tab.pendingUrl=canonical('203')+'&variant=2';
      if(clock>=200&&tab.pendingUrl){
        tab.url=tab.pendingUrl;delete tab.pendingUrl;
        if(reload)tab.documentId='new-document';
      }
    }});
    assert.equal((await f.exec.sourceDetails(detail('203'))).sourceId,'203');
    assert.ok(f.clock>=200&&f.clock<400);
    assert.deepEqual(f.reads,['203']);
    if(reload)assert.equal(f.exec.runtime.documents.shein.documentId,'new-document');
  }
});
test('同商品参数反复变动最多等待三秒，不读取未稳定的详情',async()=>{
  let gets=0;
  const f=session({onTabRead(tab){if(++gets>=3)tab.pendingUrl=canonical('203')+'&ref='+gets;}});
  await assert.rejects(()=>f.exec.sourceDetails(detail('203')),error=>error.requestNotSent&&/网址参数/.test(error.message));
  assert.equal(f.clock,3000);
  assert.deepEqual(f.reads,[]);
});
test('参数跳转途中换商品、换站或进入验证页均不得接着读取',async()=>{
  for(const [target,challenge] of [[detail('204'),false],[canonical('203').replace('www.',''),false],['https://www.shein.com.mx/login',true]]){
    let gets=0;
    const f=session({onTabRead(tab,clock){
      if(++gets===3)tab.pendingUrl=canonical('203')+'&variant=2';
      if(clock>=100)tab.pendingUrl=target;
    }});
    await assert.rejects(()=>f.exec.sourceDetails(detail('203')),error=>challenge?error.verification:error.scopeChanged);
    assert.ok(f.clock>0&&f.clock<400);
    assert.deepEqual(f.reads,[]);
  }
});
test('验证页加载中和关闭分开提示，关闭后可按原检查点重开',async()=>{
  let waiting;
  const f=session({challengeSid:'101'});
  await f.exec.verifyCollection({sid:'99',accountId:'A'});
  await assert.rejects(()=>f.exec.sourceDetails(detail('101')),error=>{waiting=error.waiting;return error.verification;});
  const original=f.tabs.get(waiting.tabId);
  original.pendingUrl=canonical('101');
  await assert.rejects(()=>f.exec.resumeVerification(waiting,null),/正在加载/);
  f.tabs.delete(waiting.tabId);
  await assert.rejects(()=>f.exec.resumeVerification(waiting,null),/已关闭/);
  const opened=await f.exec.openVerification(waiting);
  assert.equal(opened.reopened,true);
  f.completeChallenge();
  await f.exec.resumeVerification({...waiting,tabId:opened.tabId},null);
  assert.equal((await f.exec.sourceDetails(detail('101'))).sourceId,'101');
});
test('同一妙手账号刷新后仍可核验，账号变化时停止',async()=>{
  const f=session();f.setRecords([live]);
  const row={sid:'203',accountId:'A',erpId:'81',shopId:'12',site:'MX'};
  assert.equal((await f.exec.verifyCollection(row)).erpId,'81');
  f.tabs.get(f.exec.runtime.tabs.erp).documentId='reloaded';
  assert.equal((await f.exec.verifyCollection(row)).erpId,'81');
  f.setAccount('B');
  await assert.rejects(()=>f.exec.verifyCollection(row),error=>error.scopeChanged);
});
test('下一页仅接受当前搜索的相邻页，诊断仅含页面类别和预期页码',async()=>{
  for(const turn of [hot+'&page=9',newIn+'&page=2',hot+'&page=2&token=secret','https://other.test/?sid=secret']){
    const f=session({turn});
    await assert.rejects(()=>f.exec.discover('collect',4),error=>error.scopeChanged&&/预期为希音热销榜第 2 页/.test(error.message)&&!error.message.includes('secret'));
    assert.equal(f.reads.includes('203'),false);
  }
});
test('登录后进入同 SID 长链接可以读，跨 SID 或绑定后的手动换文档立即停止',async()=>{
  const f=session({prolonged:true});
  await f.exec.sourceDetails(detail('203'));
  const tab=f.tabs.get(f.exec.runtime.tabs.shein);
  tab.url=detail('204');
  await assert.rejects(()=>f.exec.sourceDetails(detail('203')),error=>error.scopeChanged&&/预期为希音货源 203，实际为希音货源 204/.test(error.message));
  tab.url=canonical('203');tab.documentId='replacement';
  await assert.rejects(()=>f.exec.sourceDetails(detail('203')),error=>error.scopeChanged);
  const bad=session({redirect:()=>canonical('999')});
  await assert.rejects(()=>bad.exec.sourceDetails(detail('203')),error=>error.scopeChanged&&/货源 999/.test(error.message)&&!error.message.includes('private'));
});
test('只读首次详情解析期间的同货源跳转可重新取证，跨货源不重试',async()=>{
  const canonicalized=session({redirect:detail,lateRedirect:canonical('203')});
  assert.equal((await canonicalized.exec.sourceDetails(detail('203'))).sourceId,'203');
  assert.deepEqual(canonicalized.reads,['203','203']);
  const unrelated=session({redirect:detail,lateRedirect:canonical('204')});
  await assert.rejects(()=>unrelated.exec.sourceDetails(detail('203')));
  assert.deepEqual(unrelated.reads,['203']);
});
const native={id:'81',sid:'203',accountId:'A',sourceUrl:detail('203'),site:'MX',shopId:'12',shopName:'墨西哥店'};
const live={...native,scopes:[{shopId:'12',site:'MX',shopName:'墨西哥店'}]};
test('已有商品按唯一原生 ID 出具回执，核验历史未知请求只读',async()=>{
  const f=session();f.setRecords([live]);
  const row={sid:'203',url:detail('203'),accountId:'A'};
  const result=await f.exec.collect(row);
  assert.equal(result.collectionOrigin,'existing');assert.equal(result.erpId,'81');
  const checked=await f.exec.verifyCollection({...row,claimIntent:true});
  assert.equal(checked.collectionOrigin,'verified');assert.equal(checked.erpId,'81');
  assert.ok(f.reads.every(action=>action==='lookup'||action==='203'));
  assert.equal(f.reads.includes('claim'),false);
});
test('原生选中 ID 与货源、账号、店铺和站点绑定，再次写入前重新核对',async()=>{
  const f=session();f.setRecords([live]);
  const [row]=await f.exec.resolveNativeItems([native],'A');
  assert.deepEqual([row.id,row.sid,row.shopId,row.accountId],['81','203','12','A']);
  for(const diff of [{id:'82'},{sid:'202',sourceUrl:detail('202')},{shopId:'13'},{site:'US'},{shopName:'其他'},{accountId:'B'}])
    await assert.rejects(()=>f.exec.resolveNativeItems([{...native,...diff}],'A'));
  f.setRecords([live,{...live,id:'82'}]);
  await assert.rejects(()=>f.exec.erp('save',{sourceId:'203',shop:'墨西哥店',expectedItemId:'81'}));
  assert.equal(f.reads.includes('save'),false);
  f.setRecords([live]);f.setAccount('B');
  await assert.rejects(()=>f.exec.resolveNativeItems([native],'A'));
});
test('原生行在创建任务后被改绑、关联多店或审批店铺 ID 变化时禁止写入',async()=>{
  const f=session(),details={sourceId:'203',expectedItemId:'81',expectedShopId:'12',shop:'墨西哥店'};
  for(const scopes of [[{shopId:'13',site:'MX'}],[{shopId:'12',site:'MX'},{shopId:'13',site:'MX'}],[],[{shopId:'',site:'US'}]]){
    f.setRecords([{...live,scopes}]);await assert.rejects(()=>f.exec.erp('prepareShop',details),error=>error.scopeChanged);
  }
  f.setRecords([live]);await assert.rejects(()=>f.exec.erp('save',{...details,expectedShopId:'13'}));
  assert.deepEqual(f.reads,[]);
  f.setRecords([{...live,scopes:[{shopId:'',site:'TIKTOKGLOBAL'}]}]);
  await f.exec.erp('prepareShop',details);assert.deepEqual(f.reads,['prepareShop']);
});
test('序列化原生读取仅请求 TikTok 待发布列表，并核对 SHEIN 链接与货源 ID',async()=>{
  const requests=[],data={result:'success',total:1,detailList:[{collectBoxDetailId:'90071992547409932',sourceItemUrl:canonical('203'),sourceItemId:'203',
    collectBoxDetailShopList:[{shopId:12,shopName:'墨西哥店',site:'MX'}]}]};
  const fn=vm.runInNewContext('('+readWorkbenchNativePage.toString()+')',{URL,URLSearchParams,location:new URL(WORKBENCH_TIKTOK),
    fetch:async(path,options)=>{requests.push([path,options]);return {ok:true,text:async()=>JSON.stringify(data)};}});
  const args={expectedUrl:WORKBENCH_TIKTOK,pageNo:1,items:[{id:'90071992547409932',sid:'203'}]};
  const result=await fn(args);
  assert.equal(result.matches[0].sid,'203');assert.equal(result.matches[0].id,'90071992547409932');assert.equal(result.matches[0].sourceUrl.includes('private'),false);
  assert.equal(new URLSearchParams(requests[0][1].body).get('status'),'notPublished');
  data.detailList[0].sourceItemId='206';assert.equal((await fn(args)).scopeChanged,true);
});
test('原生列表中的未加引号 19 位商品、货源及店铺 ID 均按原始整数匹配',async()=>{
  const id='9123456789012345678',sid='8123456789012345678',shop='7123456789012345678';
  const body='{"result":"success","total":1,"detailList":[{"collectBoxDetailId":'+id+',"sourceItemId":'+sid+
    ',"sourceItemUrl":"'+detail(sid)+'","collectBoxDetailShopList":[{"shopId":'+shop+',"site":"MX"}]}]}';
  const fn=vm.runInNewContext('('+readWorkbenchNativePage.toString()+')',{URL,URLSearchParams,location:new URL(WORKBENCH_TIKTOK),
    fetch:async()=>({ok:true,text:async()=>body})});
  const result=await fn({expectedUrl:WORKBENCH_TIKTOK,pageNo:1,items:[{id,sid}]});
  assert.deepEqual([result.ids[0],result.matches[0].sid,result.matches[0].scopes[0].shopId],[id,sid,shop]);
});
test('原生读回分别查询待发布、发布、未认领、已认领与采集失败，TikTok 取实际认领平台',async()=>{
  for(const [box,status] of [['tiktok','notPublished'],['tiktok','published'],['common','noClaimed'],['common','claimed'],['common','collectFail']]){
    const url=box==='common'?WORKBENCH_COMMON:WORKBENCH_TIKTOK,seen=[],raw={collectBoxDetailId:'91',commonCollectBoxDetailId:'81',sourceItemUrl:detail('203'),platformList:['tiktok']};
    const fn=vm.runInNewContext('('+readWorkbenchNativePage.toString()+')',{URL,URLSearchParams,location:new URL(url),
      fetch:async(path,opts)=>{seen.push([path,new URLSearchParams(opts.body)]);return {ok:true,text:async()=>JSON.stringify({result:'success',total:1,detailList:[raw]})};}});
    const args={expectedUrl:url,pageNo:1,items:[{id:'',sid:'203'}],box,status},result=await fn(args);
    assert.equal(result.matches[0].id,box==='common'?'81':'91');assert.equal(result.matches[0].tiktok,status==='claimed');
    assert.equal(seen[0][1].get(box==='common'?'filter[tabPaneName]':'status'),status);
    if(status==='claimed'){delete raw.platformList;assert.ok((await fn(args)).error);}
  }
});
test('分页按钮须唯一且首个商品仍与扫描页相同，延迟点击前再次核对',async()=>{
  const callbacks=[];let head=detail('101'),clicks=0;
  const button={getClientRects:()=>[{}],getAttribute:()=>null,className:'next',isConnected:true,click(){clicks++;}};
  const item={innerText:'Funda\n$ 129\n0 vendidos',querySelector:selector=>selector.startsWith('a')?{href:head,title:'Funda'}:null,
    querySelectorAll:()=>[]};
  const fn=vm.runInNewContext('('+readWorkbenchListing.toString()+')',{URL,location:new URL(WORKBENCH_SEARCH),document:{
    querySelectorAll:selector=>selector==='.sui-pagination__next'?[button]:selector==='.bs-product-card'?[item]:[]},
    getComputedStyle:()=>({visibility:'visible'}),setTimeout:fn=>callbacks.push(fn)});
  assert.deepEqual(Object.keys((await fn({expectedUrl:WORKBENCH_SEARCH})).cards[0]),['url','title','collected']);
  const args={turn:true,previous:'101',expectedUrl:WORKBENCH_SEARCH};assert.equal((await fn(args)).scheduled,true);
  head=detail('999');callbacks.shift()();assert.equal(clicks,0);
  assert.equal((await fn(args)).scopeChanged,true);
  head=detail('101');await fn(args);callbacks.shift()();assert.equal(clicks,1);
});
