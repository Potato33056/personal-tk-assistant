import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {createWorkbenchExecutor,WORKBENCH_TIKTOK} from '../src/workbench-executor.js';
import {readWorkbenchListing} from '../src/workbench-page-context.js';
import {readSupplierProduct} from '../src/workbench-page-source.js';
import {erpPage} from '../src/workbench-page-erp.js';

const url='https://www.shein.com.mx/p-p-12345.html';
const proof={sourceId:'12345',title:'Funda TPU para iPhone 16 Pro',category:'Fundas para móviles',features:'TPU',image:'https://img.ltwebstatic.com/case.jpg',imageLabel:'Funda',collectionDetailsReady:true};
function fixture(){
  const tabs=new Map([[1,{id:1,url:WORKBENCH_TIKTOK,status:'complete',doc:'erp-old'}],[7,{id:7,url,status:'complete',doc:'source-old'}]]),activations=[];
  let challenge=false,challengeOnce=true,account='A';
  const chromeApi={runtime:{getURL:name=>'chrome-extension://fixture/'+name},tabs:{get:async id=>({...tabs.get(id)}),query:async()=>[...tabs.values()].map(tab=>({...tab})),update:async(id,values)=>{if(values.active)activations.push(id);Object.assign(tabs.get(id),values);return {...tabs.get(id)};},create:async()=>{throw Error('fixture uses owned tabs');}},scripting:{executeScript:async({target,func,args})=>{
    const tab=tabs.get(target.tabId);if(target.documentIds&&!target.documentIds.includes(tab.doc))throw Error('old document');
    let result;if(func.name==='readWorkbenchPageContext'){const erp=target.tabId===1;result=erp?{kind:'erp',connected:true,accountId:account,shops:args[0].includeShops?[{id:'mx',name:'MX',site:'MX'}]:[]}:{kind:'source',connected:!challenge,verification:challenge};}
    else if(func.name==='readSupplierProduct'){if(challengeOnce){challengeOnce=false;challenge=true;result={error:'challenge appeared during DOM read',verification:true,requestNotSent:true};}else result={...proof};}
    else throw Error('Unexpected fixture script '+func.name);
    return [{documentId:tab.doc,result}];
  }}};
  const executor=createWorkbenchExecutor({chromeApi,context:{accountId:'A',tabs:{shein:7},documents:{shein:{url,documentId:'source-old'}}},catalog:{entries:[{name:'大孔仿液态TPU'}]}});
  return {executor,tabs,activations,setChallenge:value=>{challenge=value;},setAccount:value=>{account=value;}};
}
test('challenge appearing inside source read captures an owned waiting descriptor and requires explicit document rebind',async()=>{
  const f=fixture();let waiting;await assert.rejects(()=>f.executor.sourceDetails({sid:'12345',url}),error=>{waiting=error.waiting;return error.verification===true&&error.requestNotSent===true;});
  assert.equal(waiting.kind,'shein');assert.equal(waiting.tabId,7);assert.equal(waiting.sourceId,'12345');assert.equal(waiting.accountId,'A');assert.deepEqual(f.activations,[]);
  await f.executor.openVerification(waiting);assert.deepEqual(f.activations,[7]);await assert.rejects(()=>f.executor.resumeVerification(waiting),error=>error.verification===true);
  f.setChallenge(false);f.tabs.get(7).doc='source-after-human';const result=await f.executor.resumeVerification(waiting,{sourceProof:proof});assert.equal(result.verified,true);assert.equal(f.executor.runtime.documents.shein.documentId,'source-after-human');
  assert.equal((await f.executor.sourceDetails({sid:'12345',url})).accepted,true);
});
test('manual rebind rejects another source or account and never turns an automatic read into foreground activation',async()=>{
  const f=fixture();let waiting;try{await f.executor.sourceDetails({sid:'12345',url});}catch(error){waiting=error.waiting;}
  f.setChallenge(false);f.tabs.get(7).url='https://www.shein.com.mx/p-p-99999.html';await assert.rejects(()=>f.executor.resumeVerification(waiting),error=>error.scopeChanged===true);
  f.tabs.get(7).url=url;f.setAccount('B');await assert.rejects(()=>f.executor.resumeVerification(waiting),error=>error.scopeChanged===true);assert.equal(f.executor.runtime.documents.shein.documentId,'source-old');assert.deepEqual(f.activations,[]);
});
test('serialized edit reader returns supplier variant evidence independent of ERP SKU',async()=>{
 const option={innerText:'iPhone 16 Pro',getClientRects:()=>[{}],matches:()=>false};
 const heading={innerText:'Funda TPU',getClientRects:()=>[{}]};
 const schema={textContent:JSON.stringify({'@type':'Product',name:'Funda TPU',description:'Funda flexible.',hasVariant:[{size:'iPhone 15'}]})};
 const context=vm.createContext({URL,location:new URL(url),document:{querySelector:()=>null,querySelectorAll:selector=>{
  if(selector==='script[type="application/ld+json"]')return [schema];
  if(selector.includes('[data-testid=product-title]'))return [heading];
  if(selector.includes('[data-testid="size-option"]'))return [option];
  return [];
 }},getComputedStyle:()=>({visibility:'visible'}),Date,setTimeout});
 const result=await vm.runInContext('('+readSupplierProduct.toString()+')',context)('12345',{expectedUrl:url,requireImage:false,editDetails:true});
 assert.equal(result.title,'Funda TPU');
 assert.equal(result.description,'Funda flexible.');
 assert.deepEqual(Array.from(result.specifications),['iPhone 16 Pro','iPhone 15']);
});
test('serialized listing and source readers distinguish actual challenge from route drift after preflight',async()=>{
  const password={getClientRects:()=>[{}],getAttribute:()=>null},listingUrl='https://www.shein.com.mx/pdsearch/funda/';let checks=0;
  const listingContext=vm.createContext({URL,location:new URL(listingUrl),document:{querySelectorAll:selector=>selector.includes('input[type=password]')&&++checks>=2?[password]:[]},getComputedStyle:()=>({visibility:'visible'}),Date,setTimeout});
  const result=await vm.runInContext('('+readWorkbenchListing.toString()+')',listingContext)({expectedUrl:listingUrl});assert.equal(result.verification,true);assert.equal(result.requestNotSent,true);
  const drift=await vm.runInContext('('+readWorkbenchListing.toString()+')',listingContext)({expectedUrl:listingUrl+'different'});assert.equal(drift.scopeChanged,true);assert.notEqual(drift.verification,true);
  const sourceContext=vm.createContext({URL,location:new URL(url),document:{querySelectorAll:selector=>selector.includes('input[type=password]')?[password]:[]},getComputedStyle:()=>({visibility:'visible'}),Date,setTimeout});
  const source=await vm.runInContext('('+readSupplierProduct.toString()+')',sourceContext)('12345',{expectedUrl:url});assert.equal(source.verification,true);assert.equal(source.requestNotSent,true);
});
test('serialized ERP account read exposes known login and throttling causes before any click',async()=>{
  for(const [status,verification,code] of [[401,true,'WORKBENCH_ACCOUNT'],[429,false,'WORKBENCH_THROTTLED'],[503,false,'WORKBENCH_SERVICE']]){
    const context=vm.createContext({URL,location:new URL(WORKBENCH_TIKTOK),fetch:async()=>({ok:false,status}),Date,setTimeout});
    const result=await vm.runInContext('('+erpPage.toString()+')',context)({action:'save',scope:{url:WORKBENCH_TIKTOK,accountId:'A'}});
    assert.equal(result.verification,verification);assert.equal(result.code,code);assert.equal(result.requestNotSent,true);assert.equal(result.outcomeUnknown,false);
  }
});
