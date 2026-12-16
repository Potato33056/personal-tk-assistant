import test from 'node:test';
import assert from 'node:assert/strict';
import {readInfringementCache,parseInfringementReceipt,checkPendingInfringement,infringementKey} from '../src/operations-infringement-result.js';
import {productRisk,applyIdenticalWarnings} from '../operations-service/product-risk.mjs';
import {catalogView,parseKeywordRows,riskTotals,importPersonalKeywords,linkedPenaltyId,penaltyProductsFor} from '../operations-service/web-product-model.js';
import {demoCatalog} from '../operations-service/web-product-demo.js';
import {demoShops} from '../operations-service/web-demo.js';
import {readView,pageUrl,websiteScope} from '../operations-service/web-filters.js';
import {productMarkup} from '../operations-service/web-products.js';

const now=Date.UTC(2026,11,15);
const task={requestId:'infr_123456789',userScope:'mock-user',createdAt:now};
const result={title_infringement:false,image_infringement:true,infringement_probability_text:'68%',
  infringement_probability:68,title_reason:'',image_reason:'模拟图形命中'};
const reply={requestId:task.requestId,status:'SUCCESS',result};
const get=(http=200,r=reply)=>parseInfringementReceipt(task,task.userScope,http,r);
const image_url='https://p.tiktokcdn.com/a/image1.png?version=1';
const item={product_id:'999999999999999999',title:'测试商品',image_url};
const row=(key,fields={},evidence={},removed=false)=>({shop_key:key,region:'SG',product_id:item.product_id,
  item:{...item,...fields},removed,evidence});

test('166 query only, uncertain replies, invalid legacy results and exact per-user 15-day cache',async()=>{
  const next=await checkPendingInfringement(task,{currentAccount:async()=>task.userScope,query:async input=>{
    assert.deepEqual(input,{requestId:task.requestId,queryOnly:true,timeout:30000,signal:undefined});
    return {status:200,body:reply};
  }});
  assert.equal(next.status,'SUCCESS');assert.equal(next.data.imageReason,'模拟图形命中');
  assert.equal(get(202).status,'UNKNOWN');
  assert.equal(get(200,{...reply,status:'PROCESSING'}).status,'PROCESSING');
  assert.equal(get(403).status,'FAILED');
  assert.equal(get(404,{...reply,code:'REQUEST_NOT_FOUND'}).errorCode,'TASK_NOT_FOUND');
  assert.equal(get(404,{...reply,requestId:'other',code:'REQUEST_NOT_FOUND'}).errorCode,undefined);
  for(const delta of [{title_infringement:1},{image_infringement:null},{infringement_probability:101},
    {infringement_probability:null},{infringement_probability_text:'120%'},{infringement_probability:-1}])
    assert.equal(get(200,{...reply,result:{...result,...delta}}).status,'UNKNOWN');
  let n=0;
  const switched=await checkPendingInfringement(task,{currentAccount:async()=>n++?'new':task.userScope,query:async()=>({status:200,body:reply})});
  assert.equal(switched.errorCode,'ACCOUNT_CHANGED');
  assert.equal((await checkPendingInfringement({...task,userScope:''},{query:()=>assert.fail()})).errorCode,'LEGACY_TASK_NOT_CONFIRMED');
  const info=get(200,{...reply,result:{...result,title_reason:'  标题含判罚库品牌词 X'}}).data;
  assert.equal(info.titleChecked,false);assert.equal(info.titleVoided,true);assert.equal(info.infringementProbabilityText,'');
  const input={title:'title',imageUrl:'url',country:' sg '};
  const entry={version:'2026-10-09-v2',key:infringementKey(input,'A'),checkedAt:now,info:next.data};
  const expiry=now+15*86400000;
  assert.equal(readInfringementCache(entry,input,'B',now),null);
  assert.equal(readInfringementCache(entry,input,'A',expiry),null);
  assert.equal(readInfringementCache(entry,{...input,country:'SG'},'A',expiry-1).checkedAt,now);
});

test('163–168 verified product can precede a catalog; no inferred penalty, thresholds, other shop identities or AI from a keyword',()=>{
  const own={key:'A',product_id:item.product_id,record_id:'7000001',category:'知识产权',reason:'示例'};
  const known={...item,penalty:own,removed:false,level:'high',detected_at:now,
    samples:[{title:'示例一',category:'其他',private:'xxx'},{title:'示例二',category:'知识产权',private:'xxx'}],
    reasons:['图片相似','不明'],check:{task,account:task.userScope,key:'A',product_id:item.product_id,http:200,reply}};
  const pre=productRisk({...row('A',{},{...known}),item:null},[],[]);
  assert.equal(pre.catalog,false);assert.equal(pre.penalty.record_id,own.record_id);
  const unconfirmed=productRisk({...row('A',{}, {...known,removed:null}),item:null},[],[]);
  assert.deepEqual(riskTotals([unconfirmed]),{live:null,penalized:null,removed:null,detected:1,onSale:null,last:now});
  assert.equal(catalogView({products:[unconfirmed],sites:[]},{page:'products',penalized:'1',include:'1'}).total,1);
  assert.equal(pre.samples.length,1);
  assert.equal(pre.reasons.includes('AI检测'),false);
  assert.doesNotMatch(JSON.stringify(pre),/private|xxx|不明/);
  assert.equal(productRisk(row('B',{},{penalty:own}),[],[]).risk,false);
  assert.equal(productRisk(row('A',{},{...known,check:{...known.check,account:'new'}}),[],[]).reasons.includes('AI检测'),false);
  const hits=applyIdenticalWarnings([row('A',{},known),row('B'),row('C',{title:'测试商品 2'}),
    row('D',{image_url:'https://p.tiktokcdn.com/a/image2.png'}),row('A'),row('E',{},{},true)].map(r=>productRisk(r,[],[])));
  assert.deepEqual(hits.map(h=>h.risk),[true,true,false,false,false,false]);
  assert.equal(hits[1].penalty,null);
  assert.deepEqual(hits[1].reasons,['其他店铺同款 AI 检出']);
  assert.equal(riskTotals(hits).detected,1);
  assert.equal(productRisk(row('A'),[{keyword:'商品',audience:'self',audit:'effective'}],[]).level,null);
  assert.equal(productRisk(row('A'),[],[{keyword:'商品',region:'SG'}]).level,'medium');
  assert.equal(productRisk(row('A'),[],[{keyword:'商品',region:'VN'}]).risk,false);
});

test('125/163/172 exact site and ticket; duplicate, unsupported and conflicting identities do not match',()=>{
  const record_id='0009007199254740993123';
  const store=(...records)=>({key:'A',snapshot:{violations:{records}}});
  const product={key:'A',...item,penalty:{record_id,title:'留存商品',image_url:null}};
  const ticket={record_id,object_id:'不可猜测'};
  const shop=store(ticket);
  assert.equal(linkedPenaltyId(shop,product),record_id);
  const linked=penaltyProductsFor(shop,[product,product]);
  assert.deepEqual(linked,[{record_id,product_id:item.product_id,title:'留存商品',image_url:null}]);
  const second={...product,penalty:{...product.penalty,record_id:'123'}};
  assert.deepEqual(penaltyProductsFor(store(ticket,{record_id:'123'}),[product,second]).map(x=>x.record_id),[record_id,'123']);
  assert.deepEqual(penaltyProductsFor(store({...ticket,product_id:item.product_id}),[product]),linked);
  for(const other of [store(ticket,ticket),store({...ticket,record_id:record_id.slice(3)}),
    store({...ticket,product_id:'999999999999999998'}),store({...ticket,record_id:Number(record_id)}),
    store({object_id:record_id}),{...shop,key:'B'},store()]) {
    assert.equal(linkedPenaltyId(other,product),null);
    assert.deepEqual(penaltyProductsFor(other,[product]),[]);
  }
  const wrong=[...['12345','x'.repeat(6),'1'.repeat(33),Number(item.product_id)].map(product_id=>({...product,product_id})),
    {...product,penalty:{record_id},samples:[item]},{...product,penalty:null},{...product,key:'B'}];
  assert.deepEqual(penaltyProductsFor(shop,wrong),[]);
  const examples=demoShops(now),demo=demoCatalog(examples,now);
  assert.equal(examples.flatMap(site=>penaltyProductsFor(site,demo.products,{demo:true})).length,7);
  assert.deepEqual(examples.flatMap(site=>penaltyProductsFor(site,demo.products)),[]);
});

test('169–174 comma syntax, case-insensitive local deduplication, retained commas and scope isolation',()=>{
  assert.deepEqual(parseKeywordRows(' AB,reason,a\nnext, \nNExt\nexisting\r\n','fallback',[{keyword:'Existing'}]),
    [{keyword:'AB',violationReason:'reason,a'},{keyword:'next',violationReason:'fallback'}]);
  const data=demoCatalog(demoShops(now),now);
  assert.deepEqual(catalogView(data,{page:'products'}).counts,[5,7,5,9]);
  assert.equal(catalogView(data,{page:'products',tab:'all',removed:'1'}).total,11);
  assert.equal(catalogView(data,{page:'products',tab:'all',index:999}).index,11);
  assert.equal(catalogView(data,{page:'keywords',audit:'approved'}).total,3);
  assert.equal(catalogView(data,{page:'penalty-library',status:'ignored'}).total,3);
  assert.equal(catalogView(data,{page:'penalty-library',region:'US'}).visible.every(b=>b.region==='US'),true);
  for(const direction of ['asc','desc']) {
    const page=catalogView(data,{page:'penalty-library',sort:'occurrences',direction});
    assert.equal(page.visible.at(-1).occurrences,null);
  }
});

test('170 website import recognizes both separators, batches after deduplication and never retries unknown writes',async()=>{
  const terms=parseKeywordRows('\ufeff词一｜理由,二\r词二,理由｜三\r\nABC\nabc,已重复\n,缺词\n｜缺词','默认');
  assert.deepEqual(terms,[{keyword:'词一',violationReason:'理由,二'},{keyword:'词二',violationReason:'理由｜三'},
    {keyword:'ABC',violationReason:'默认'}]);
  const rows=Array.from({length:2001},(_,i)=>({keyword:'词'+i,violationReason:''}));
  const calls=[],history=[];
  const send=async(path,{rows})=>{
    assert.equal(path,'keywords/import');
    calls.push(rows.length);
    return {saved:rows.length-1,duplicates:1};
  };
  const progress=(...totals)=>history.push(totals);
  await importPersonalKeywords(rows,send,progress,()=>true);
  assert.deepEqual(calls,[1000,1000,1]);
  assert.deepEqual(history,[[999,1],[1998,2],[1998,3]]);
  calls.length=history.length=0;
  await importPersonalKeywords(rows,send,progress,()=>calls.length===0);
  assert.deepEqual(calls,[1000]);
  calls.length=history.length=0;
  await assert.rejects(importPersonalKeywords(rows,async(...args)=>{
    const answer=await send(...args);
    return calls.length===2?{saved:0,duplicates:0}:answer;
  },progress,()=>true),/未收到完整/);
  assert.deepEqual(calls,[1000,1000]);
  assert.deepEqual(history,[[999,1]]);
});

test('160–165 only numeric seller IDs on a known site can expose an edit link; unsafe rendering is escaped',()=>{
  const shop={key:'a',name:'模拟店',region:'SG'};
  const v=readView(new URL(pageUrl('products',{shop:'a',keyword:'<b>',level:'high'}),'https://test.invalid'));
  const p={...item,key:'a',title:'<b>示例</b>',level:'high',risk:true,removed:false,reasons:['<script>'],samples:[],catalog:true};
  const paint=(item,demo)=>productMarkup({...websiteScope([shop],v,now,{demo}),catalog:catalogView({products:[item],sites:[]},v)});
  assert.match(paint(p,false),/product\/edit\/999999999999999999\?shop_region=SG/);
  assert.doesNotMatch(paint(p,false),/<script>|<b>示例/);
  assert.doesNotMatch(paint(p,true),/globalselling/);
  assert.doesNotMatch(paint({...p,product_id:'a&x=1'},false),/globalselling/);
});
