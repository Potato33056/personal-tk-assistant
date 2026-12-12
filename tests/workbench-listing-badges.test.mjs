import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {checkWorkbenchListingBadges,readWorkbenchListing} from '../src/workbench-page-context.js';

const listing='https://www.shein.com.mx/Cases-c-3340.html?sort=8';

// Run the serialized function in a tab with no network or shared module bindings.
function fixture(t,{count=1,mountAt=0,marked=[],painted=marked,initial=[],onRequest}={}){
  t.mock.timers.enable({apis:['Date','setTimeout']});
  const location=new URL(listing),listeners=new Set(),entered=[],groups=[];
  const observers=new Set();
  class MutationObserver {
    constructor(callback){this.callback=callback;}
    observe(){observers.add(this);}
    disconnect(){observers.delete(this);}
  }
  function notify(target,type){
    for(const observer of observers)observer.callback([{target,type,attributeName:type==='attributes'?'class':null}]);
  }
  const window={
    addEventListener(type,fn){if(type==='message')listeners.add(fn);},
    removeEventListener(type,fn){if(type==='message')listeners.delete(fn);}
  };
  function emit(kind,uuid,payload){
    const message={uuid,key:'plwFetch','__$$__MESSAGE__$$__':true,...payload};
    const data={type:'__$$earth_browser_extension$$__service_'+kind+'_key__',message};
    for(const fn of listeners)fn({source:window,origin:location.origin,data});
  }
  const ids=Array.from({length:count},(_,i)=>String(810000000+i));
  const cards=ids.map((sid,index)=>{
    const link=new URL('https://www.shein.com.mx/Phone-case-p-'+sid+'.html');
    const status={
      isConnected:true,textContent:index%2?'已采集':'已采\u200e集',
      classList:new Set(['earth-wxt-collect-status'])
    };
    status.classList.contains=key=>status.classList.has(key);
    if(initial.includes(index))status.classList.add('is-collected');
    const card={
      isConnected:true,
      querySelector(selector){return this.querySelectorAll(selector)[0]??null;},
      querySelectorAll(selector){
        if(selector==='a[href*="-p-"]')return [link];
        if(Date.now()<mountAt)return [];
        if(selector.includes('.earth-wxt-collect-status')){
          if(selector.includes('.is-collected')&&!status.classList.has('is-collected'))return [];
          return [status];
        }
        if(selector==='div,span,button,[role="status"]')return [status];
        return [];
      },
      dispatchEvent(event){
        assert.equal(event.type,'mouseenter');
        assert.ok(Date.now()>=mountAt,'must wait for the Miaoshou controls');
        entered.push(sid);
        if(entered.length%10===0||entered.length===count-initial.length)check(entered.slice(groups.length*10));
        return true;
      },
      link,status
    };
    return card;
  });
  function check(group){
    groups.push(group);
    const uuid='check-'+groups.length;
    const sourceInfoList=group.map(sid=>({itemUrl:cards[ids.indexOf(sid)].link.href,itemId:sid,site:'mx',source:'shein',postFee:''}));
    const params={method:'POST',url:'https://erp.91miaoshou.com/api/open/niu/batch_check_item_has_fetch',data:{sourceInfoList}};
    const rows=sourceInfoList.map(item=>({...item,hasFetch:Number(marked.includes(ids.indexOf(item.itemId)))}));
    const response={error:null,result:{result:'success',sourceInfoList:rows}};
    const batch={params,uuid,response};
    onRequest?.(batch,groups.length);
    setTimeout(()=>{
      emit('request',uuid,{data:{params:[params]}});
      if(!batch.response)return;
      setTimeout(()=>{
        emit('response',batch.uuid,{response:batch.response});
        // The real plugin adds the class in a later rendering turn, after the response.
        setTimeout(()=>{
          for(const index of painted)if(group.includes(ids[index])){
            cards[index].status.classList.add('is-collected');
            notify(cards[index].status,'attributes');
          }
        },20);
      },130);
    },group.length===10?10:1750);
  }
  const document={visibilityState:'hidden',querySelectorAll(css){
    if(css==='.bs-product-card')return cards;
    if(css==='.bs-product-card .earth-wxt-collect-status')return cards.flatMap(c=>c.querySelectorAll('.earth-wxt-collect-status'));
    return [];
  }};
  async function run(fn=checkWorkbenchListingBadges,extra={}){
    const inspect=vm.runInNewContext('('+fn.toString()+')',{
      URL,window,location,document,Date,setTimeout,clearTimeout,MutationObserver,
      MouseEvent:class {constructor(type){this.type=type;}}
    });
    const args={expectedUrl:listing,items:ids.map(sid=>({sid})),challengeSelector:'#challenge',requireControls:true,...extra};
    let done=false;
    const pending=inspect(args).finally(()=>{done=true;});
    // Advance the tab's clock in small increments and yield to the serialized function's promises.
    for(let i=0;!done&&i<6000;i++){t.mock.timers.tick(10);await Promise.resolve();}
    assert.ok(done,'badge check must have a bounded wait');
    const result=await pending;
    assert.equal(listeners.size,0,'finished check must release its message listener');
    assert.equal(observers.size,0,'finished check must disconnect its observer');
    return structuredClone(result);
  }
  return {ids,cards,location,run,entered,groups};
}

function assertBlocked(result){
  assert.ok(result.error);
  assert.equal(result.requestNotSent,true);
  assert.equal(result.cards,undefined);
}

test('列表读取等控件挂载后再返回，只有真正亮标的卡片标为已采集',async t=>{
  const f=fixture(t,{count:2,mountAt:17500,initial:[0]});
  const result=await f.run(readWorkbenchListing);
  assert.ok(Date.now()>=17500);
  assert.deepEqual(result.cards.map(card=>card.collected),[true,false]);
  assert.deepEqual(f.entered,[]);
});

test('列表无法确认妙手已挂载时向调度器返回专门的暂停原因',async t=>{
  const result=await fixture(t,{mountAt:Infinity}).run(readWorkbenchListing);
  assertBlocked(result);
  assert.equal(result.code,'WORKBENCH_LISTING_UNCHECKED');
});

test('翻页观察区分控件未挂载和返回上一页的同一批商品',async t=>{
  const f=fixture(t,{mountAt:1000});
  const opts={observation:true,previous:f.ids.join(',')};
  const pending=await f.run(readWorkbenchListing,opts);
  assert.equal(pending.waiting,true);
  assert.equal(pending.mounting,true);
  t.mock.timers.tick(1000);
  const repeat=await f.run(readWorkbenchListing,opts);
  assert.equal(repeat.waiting,true);
  assert.notEqual(repeat.mounting,true);
});

test('慢挂载后分组检查 10 + 2 件，等待第二批回执及灰标渲染，忽略隐藏文字',async t=>{
  const marked=[0,2,4,10];
  const f=fixture(t,{count:12,mountAt:17500,marked});
  const result=await f.run();
  assert.deepEqual(f.entered,f.ids);
  assert.deepEqual(f.groups,[f.ids.slice(0,10),f.ids.slice(10)]);
  assert.deepEqual(result.cards,f.ids.map((sid,i)=>({sid,collected:marked.includes(i)})));
});

test('妙手成功检查但没有亮标时保留未采集候选',async t=>{
  const f=fixture(t,{count:2});
  assert.deepEqual((await f.run()).cards,f.ids.map(sid=>({sid,collected:false})));
});

test('已亮标的商品直接跳过，剩余商品仍独立触发检查',async t=>{
  const f=fixture(t,{count:2,initial:[0]});
  assert.deepEqual((await f.run()).cards,[{sid:f.ids[0],collected:true},{sid:f.ids[1],collected:false}]);
  assert.deepEqual(f.entered,[f.ids[1]]);
});

test('回执提示已采集但灰标迟迟未渲染时不把商品当作未采集',async t=>{
  const f=fixture(t,{marked:[0],painted:[]});
  assertBlocked(await f.run());
});

test('控件一直未挂载时不触发悬停或把无标记当作未采集',async t=>{
  const f=fixture(t,{mountAt:Infinity});
  assertBlocked(await f.run());
  assert.deepEqual(f.entered,[]);
});

test('页面在启动前变化时拒绝检查',async t=>{
  const f=fixture(t);
  f.location.href=listing+'&page=2';
  assertBlocked(await f.run());
  assert.deepEqual(f.entered,[]);
});

for(const [label,change] of [
  ['妙手检查失败',batch=>{batch.response.result.result='failed';}],
  ['回执缺失',batch=>{batch.response=null;}],
  ['回执 UUID 属于其他请求',batch=>{batch.uuid='not-this-request';}],
  ['成功回执中缺失货源记录',batch=>{batch.response.result.sourceInfoList=[];}],
  ['同一货源重复回执',batch=>{batch.response.result.sourceInfoList.push(batch.response.result.sourceInfoList[0]);}],
  ['回执的采集状态未知',batch=>{delete batch.response.result.sourceInfoList[0].hasFetch;}],
  ['回执来自其他地区',batch=>{batch.response.result.sourceInfoList[0].site='us';}],
  ['成功回执的货源 ID 与卡片不符',batch=>{batch.response.result.sourceInfoList[0].itemId='999';}],
  ['接口不匹配',batch=>{batch.params.url+='_other';}],
  ['请求只覆盖其他货源',batch=>{batch.params.data.sourceInfoList=[{itemUrl:'https://www.shein.com.mx/Other-p-999.html'}];}]
]){
  test(label+'时拒绝把卡片当作可采集',async t=>{
    const f=fixture(t,{onRequest:change});
    assertBlocked(await f.run());
  });
}

test('第一组检查成功，第二组缺少回执时不释放整批候选',async t=>{
  const f=fixture(t,{count:12,onRequest(batch,index){if(index===2)batch.response=null;}});
  assertBlocked(await f.run());
  assert.equal(f.groups.length,2);
});

test('检查开始后卡片链接被页面复用时拒绝原来的回执',async t=>{
  const f=fixture(t,{onRequest(){
    setTimeout(()=>{f.cards[0].link.pathname='/Other-p-999.html';},100);
  }});
  assertBlocked(await f.run());
});
