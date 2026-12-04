import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {erpPage} from '../src/workbench-page-erp.js';
import {inspectPage} from '../src/workbench-page-collector.js';

const accountId='fixture-timeout-account',sourceId='74215',shop='MX fixture shop';
const erpUrl='https://erp.91miaoshou.com/tiktok/collect_box/items';
const buttonSelector='button,[role=button]';
const checkedInput=(checked=true)=>({checked});
const element=(textContent,selectors={},overrides={})=>({
  textContent,isConnected:true,parentElement:null,classList:[],
  closest:()=>null,contains:()=>false,getClientRects:()=>[{}],click:()=>{},
  querySelectorAll:selector=>selectors[selector]??[],
  ...overrides
});
const isolated=(fn,globals)=>vm.runInNewContext('('+fn.toString()+')',globals);
const getComputedStyle=()=>({visibility:'visible',opacity:'1'});

function erpFixture(document,browserState={}){
  let now=0;
  class HTMLInputElement {
    set value(value){this.entered=value;}
    dispatchEvent(){}
    getClientRects(){return [{}];}
  }
  const run=isolated(erpPage,{
    location:new URL(erpUrl),document,getComputedStyle,HTMLInputElement,Event,
    __tkWorkbenchEditor:browserState,Date:{now:()=>now},
    setTimeout(callback,ms){now+=ms;callback();},
    async fetch(path){
      assert.equal(path,'/api/auth/account/getAccountInfo');
      return {ok:true,json:async()=>({result:'success',accountId})};
    }
  });
  return {now:()=>now,makeInput:()=>new HTMLInputElement(),
    run:action=>run({action,sourceId,shop,scope:{url:erpUrl,accountId}})};
}

test('default ERP DOM wait stops at nine seconds before sending a missing-dialog submission',async()=>{
  const f=erpFixture(element(''));
  const result=await f.run('publishSubmit');
  assert.equal(f.now(),9000);
  assert.match(result.error,/未找到妙手发布确认窗口/);
  assert.equal(result.requestNotSent,true);
  assert.equal(result.outcomeUnknown,false);
});

test('store association result allows twelve seconds starting at confirmation and preserves uncertainty on timeout',async()=>{
  const all=element('全部',{}, {querySelector:()=>checkedInput()});
  const mexico=element('墨西哥',{}, {querySelector:()=>checkedInput()});
  const target=element(shop,{}, {querySelector:()=>checkedInput(selected),click:()=>{selected=!selected;}});
  let selected=false,selectorOpen=false,confirmedAt;
  const confirm=element('确定',{}, {click:()=>{confirmedAt=f.now();}});
  const selector=element('选择店铺',{
    'label.jx-radio:has(input[type=radio])':[all,mexico],
    'label.jx-checkbox':[target],
    [buttonSelector]:[confirm]
  });
  const row=element('货源：('+sourceId+')',{
    [buttonSelector]:[element('选择店铺',{}, {click:()=>{selectorOpen=true;}})]
  });
  const inputLabel=element('货源ID',{}, {matches:selector=>selector==='label'});
  const field=element('',{}, {children:[inputLabel],querySelectorAll:()=>[input]});
  const base=element('',{
    'label:has(input[value="notPublished"])':[all],'.jx-form-item':[field],
    '.pro-virtual-table__row':[row],[buttonSelector]:[element('搜索')]
  });
  const f=erpFixture({querySelectorAll(css){
    if(css==='.jx-dialog,.jx-overlay-message-box')return selectorOpen?[selector]:[];
    return base.querySelectorAll(css);
  }});
  const input=f.makeInput(),result=await f.run('prepareShop');
  assert.ok(confirmedAt>0,result.error);
  assert.equal(input.entered,sourceId);
  assert.equal(f.now()-confirmedAt,12000);
  assert.match(result.error,/店铺关联结果超时/);
  assert.equal(result.requestNotSent,false);
  assert.equal(result.outcomeUnknown,true);
});

test('release dialog closure is a submit receipt; an open dialog fifteen seconds after click keeps the result unknown',async()=>{
  for(const closesAfter of [14880,Infinity]){
    let clickedAt,clicks=0;
    const checkboxGroup=element('',{}, {querySelectorAll:()=>[target]});
    const target=element(shop,{}, {closest:css=>css==='[class*="checkbox-group"]'?checkboxGroup:null,querySelector:()=>checkedInput()});
    const confirm=element('确认发布',{}, {click:()=>{clicks++;clickedAt=f.now();}});
    const dialog=element('发布产品',{
      'label.jx-radio-button':[element('墨西哥 1')],
      'label.jx-checkbox':[target],
      'label.jx-radio':[element('立即发布',{}, {querySelector:()=>checkedInput()})],
      [buttonSelector]:[confirm]
    },{getClientRects:()=>clickedAt===undefined||f.now()-clickedAt<closesAfter?[{}]:[]});
    const f=erpFixture(element('',{'.goods-release-dialog':[dialog]}),{publish:{sourceId,shop,dialog}});
    const result=await f.run('publishSubmit');
    assert.equal(clicks,1);
    if(Number.isFinite(closesAfter)){
      assert.equal(f.now()-clickedAt,closesAfter);
      assert.equal(result.submitted,true);
      assert.deepEqual(Object.keys(result),['submitted']);
    }else{
      assert.equal(f.now()-clickedAt,15000);
      assert.equal(result.requestNotSent,false);
      assert.equal(result.outcomeUnknown,true);
      assert.match(result.error,/提交结果待核对/);
    }
  }
});

test('collection quiet requires twelve seconds after loading ends and a new loading signal resets the clock',()=>{
  let now=0,signal='',clicks=0;
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html';
  const button=element('采集此商品',{}, {
    childNodes:[{nodeType:3,textContent:'采集此商品'}],click:()=>{clicks++;}
  });
  const signalParent=element('',{}, {matches:()=>false,getRootNode:()=>({})});
  const inspect=isolated(inspectPage,{
    location:new URL(url),getComputedStyle,Date:{now:()=>now},
    Node:{TEXT_NODE:3},NodeFilter:{SHOW_TEXT:4},setTimeout(){},
    MutationObserver:class {observe(){} disconnect(){}},
    document:{
      querySelectorAll:css=>css==='*'?[button]:[],
      createTreeWalker(){
        const currentNode=signal?{textContent:signal,parentElement:signalParent}:null;
        let read=false;
        return {currentNode,nextNode(){if(read||!currentNode)return null;read=true;return currentNode;}};
      }
    }
  });
  assert.equal(inspect(sourceId,false,{url}).status,'collectionTriggered');
  const observations=[
    [15000,'','collectionWaiting'],
    [16000,'正在采集','collectionLoading'],
    [17000,'','collectionAwaitingResult'],
    [28999,'','collectionAwaitingResult'],
    [29000,'正在采集','collectionLoading'],
    [30000,'','collectionAwaitingResult'],
    [41999,'','collectionAwaitingResult'],
    [42000,'','collectionQuiet']
  ];
  for(const [at,text,expected] of observations){
    now=at;signal=text;
    assert.equal(inspect(sourceId,true,{url}).status,expected);
  }
  assert.equal(clicks,1);
});
