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

test('166 voided titles stay voided on cache reads and do not replace independent image findings',()=>{
  const old={...result,title_infringement:true,title_reason:'  标题含判罚库品牌词 X'};
  const hit=get(200,{...reply,result:old});
  const input={title:'示例标题',imageUrl:image_url,country:'SG'};
  const entry={version:'2026-10-09-v2',key:infringementKey(input,'A'),checkedAt:now,info:hit.data};
  const read=(info,fields={})=>readInfringementCache({...entry,info,...fields},input,'A',now+1000);
  const restored=read(hit.data);
  assert.deepEqual(restored,{...hit.data,checkedAt:now});
  assert.deepEqual(read(restored),restored);
  assert.equal(restored.titleVoided,true);
  assert.equal(restored.titleInfringement,false);
  assert.equal(restored.titleChecked,false);
  assert.equal(restored.infringementProbabilityText,'');
  assert.equal(restored.imageReason,result.image_reason);
  assert.equal(read({...restored,imageInfringement:false}),null);
  const legacy={checkedAt:undefined,expiresAt:now+86400000};
  assert.deepEqual(read(hit.data,legacy),restored);
  assert.equal(read(hit.data,{...legacy,expiresAt:String(legacy.expiresAt)}),null);
  const voided=get(200,{...reply,result:{...old,image_infringement:false}});
  assert.equal(voided.status,'FAILED');
  assert.equal(voided.taskKnown,true);
  assert.match(voided.msg,/作废/);
  assert.ok(!voided.data);
  assert.equal(get(200,{...reply,result:{...old,image_infringement:false,infringement_probability:105}}).status,'UNKNOWN');
});

test('166 a cancelled, mismatched or unconfirmed task never publishes a result or submits another check',async()=>{
  const stop=new AbortController();
  let calls=0,checks=0;
  const pending={...task};
  const answer=await checkPendingInfringement(pending,{
    signal:stop.signal,
    currentAccount:async()=>{if(++checks===2)stop.abort();return task.userScope;},
    query:async options=>{assert.equal(options.queryOnly,true);calls++;return {status:200,body:reply};}
  });
  assert.equal(answer.status,'UNKNOWN');
  assert.equal(calls,1);
  assert.deepEqual(pending,task);
  const replaced=await checkPendingInfringement(pending,{
    currentAccount:async()=>{pending.requestId='infr_replaced';return task.userScope;},
    query:async()=>{calls++;return {status:200,body:reply};}
  });
  assert.equal(replaced.status,'UNKNOWN');
  assert.equal(calls,1);
  assert.equal(get('202').status,'UNKNOWN');
  assert.equal(get(200,{...reply,requestId:'other-id'}).status,'UNKNOWN');
  assert.equal(get(404,{requestId:task.requestId}).status,'UNKNOWN');
  assert.equal(get(200,{...reply,status:'FAILED'}).taskKnown,true);
  assert.equal(get(401,{requestId:task.requestId}).taskKnown,false);
  assert.equal(get(200,{...reply,status:'PROCESSING'}).taskKnown,true);
  assert.equal(get(200,{...reply,result:{...result,infringement_probability:[68]}}).status,'UNKNOWN');
  assert.equal(get(200,{...reply,result:{...result,infringement_probability:'68'}}).data.infringementProbability,68);
});

test('166–168 a single check requires a matching item and the actual checked title or photo',()=>{
  const check={key:'A',product_id:item.product_id,task,account:task.userScope,http:200,reply};
  const evidence={...item,check};
  const risk=(fields,source=evidence)=>productRisk(row('A',fields,source),[],[]).reasons;
  assert.deepEqual(risk({}),['AI检测']);
  assert.deepEqual(risk({title:'不同标题'}),[]);
  assert.deepEqual(risk({image_url:'https://p.tiktokcdn.com/a/new.png'}),[]);
  assert.deepEqual(productRisk({...row('A',{},{removed:false,check}),item:null},[],[]).reasons,[]);
  assert.deepEqual(risk({image_url:null},{...evidence,image_url:null}),[]);
  const titleOnly={...check,reply:{...reply,result:{...result,image_checked:false,image_infringement:false,title_infringement:true}}};
  assert.deepEqual(risk({image_url:null},{...evidence,check:titleOnly,image_url:null}),['AI检测']);
  assert.deepEqual(risk({title:''},{...evidence,check:titleOnly,title:''}),[]);
});

test('167–168 contradictory item identities never seed AI warnings or replace a local penalty',()=>{
  const check={key:'A',product_id:item.product_id,task,account:task.userScope,http:200,reply};
  const penalty={key:'A',product_id:item.product_id,record_id:'7000001'};
  const evidence={...item,check,penalty};
  for(const invalid of [
    row('A',{product_id:'111111'},evidence),
    row('A',{},{...evidence,product_id:'111111'}),
    row('A',{},{...evidence,check:{...check,key:'B'}}),
    row('A',{},{...evidence,check:{...check,product_id:'111111'}})
  ]){
    const [source,peer]=applyIdenticalWarnings([invalid,row('B')].map(value=>productRisk(value,[],[])));
    assert.equal(source.penalty.record_id,penalty.record_id);
    assert.deepEqual(source.reasons,[]);
    assert.equal(peer.risk,false);
  }
});

test('168 rechecking the same view replaces derived warnings without duplicating them or clearing other causes',()=>{
  const receipt={...item,check:{key:'A',product_id:item.product_id,task,account:task.userScope,http:200,reply}};
  const source=productRisk(row('A',{},receipt),[],[]);
  const similar=productRisk(row('B'),[],[]);
  const alsoFlagged=productRisk(row('C'),[{keyword:'商品',audience:'self',audit:'effective'}],[]);
  const products=[source,similar,alsoFlagged];
  applyIdenticalWarnings(products);
  applyIdenticalWarnings(products);
  assert.deepEqual(similar.reasons,['其他店铺同款 AI 检出']);
  assert.deepEqual(alsoFlagged.reasons,['侵权词 商品','其他店铺同款 AI 检出']);
  source.removed=true;
  applyIdenticalWarnings(products);
  assert.deepEqual(similar.reasons,[]);
  assert.equal(similar.risk,false);
  assert.deepEqual(alsoFlagged.reasons,['侵权词 商品']);
  assert.equal(alsoFlagged.risk,true);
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
  const links=examples.flatMap(site=>penaltyProductsFor(site,demo.ticketProducts,{demo:true}));
  assert.equal(links.length,9);
  assert.equal(new Set(links.map(t=>t.product_id)).size,7);
  assert.deepEqual(links.filter(t=>t.product_id==='P-PH-2').map(t=>t.record_id),['V-PH-2','V-PH-7']);
  assert.ok(!links.some(t=>t.record_id==='V-TH-0'));
  assert.deepEqual(examples.flatMap(site=>penaltyProductsFor(site,demo.products)),[]);
});

test('161/162 site totals, pair counts and result filters have separate scopes',()=>{
  const demo=demoCatalog(demoShops(now),now);
  const page=q=>catalogView(demo,{page:'products',...q});
  const cases=[
    ['SG',0,0,1,23,22],['US',4,1,1,68,64],['TH',3,2,1,45,42],['MY',2,1,0,29,28],
    ['ID',1,1,0,16,16],['PH',1,1,1,38,36],['VN',1,1,0,0,0]
  ];
  for (const [region,live,penalized,removed,detected,active] of cases) {
    const shop='demo-'+region;
    const result=page({shop});
    assert.deepEqual(result.totals,{live,penalized,removed,detected,onSale:detected?active:null,last:now-23*60000});
    const all=page({tab:'all',shop});
    assert.deepEqual([all.active,all.synced,all.sites.length,all.total],[active,6,7,active]);
    assert.equal(page({tab:'all',shop,removed:'1'}).total,detected-active);
    assert.equal(page({shop,penalized:'1'}).total,penalized);
    assert.equal(page({shop,include:'1'}).total,live-penalized+removed);
  }
  const th={shop:'demo-TH',include:'1'};
  for(const filter of [{level:'high'},{keyword:'没有这样的商品'}]) {
    const empty=page({...th,...filter});
    assert.equal(empty.total,0);
    assert.deepEqual(empty.counts,[2,2,1,2]);
    assert.deepEqual(empty.totals,page(th).totals);
  }
  assert.equal(page({shop:'demo-US',keyword:'北美家居'}).total,3);
  assert.equal(page({shop:'not-authorized'}).totals.live,null);
  assert.equal(page({tab:'all',shop:'not-authorized'}).active,null);
  assert.equal(page({shop:'demo-VN',penalized:'1'}).visible[0].catalog,false);
  assert.equal(page({tab:'all'}).total,208);
  assert.equal(demo.products.length,220);
  const real={products:demo.products.filter(p=>!p.catalog),sites:[{key:'demo-VN',active:null,completedAt:null}]};
  assert.equal(catalogView(real,{page:'products',shop:'demo-VN'}).totals.detected,null);
  assert.equal(catalogView(real,{page:'products',tab:'all',shop:'demo-VN'}).active,null);
});

test('162 default live rows first, stable explicit sorting and lower price of a range',()=>{
  const data=demoCatalog(demoShops(now),now);
  const rows=input=>catalogView(data,{page:'products',include:'1',...input}).visible;
  assert.deepEqual(rows({}).map(p=>p.removed),[false,false,false,false,false,true,true,true,true]);
  assert.deepEqual(rows({}).map(p=>p.key.slice(5)),['US','MY','US','TH','US','SG','US','PH','TH']);
  assert.deepEqual(rows({sort:'level'}).slice(0,2).map(p=>p.key),['demo-US','demo-SG']);
  assert.equal(rows({sort:'level',direction:'asc'}).at(-1).key,'demo-SG');
  const removed={tab:'all',removed:'1'};
  assert.deepEqual(rows(removed).slice(0,3).map(p=>p.min_price),['349','459','16.99']);
  assert.deepEqual(rows({...removed,sort:'price'}).slice(0,5).map(p=>p.min_price),['1149','969','659','459','349']);
  const asc=rows({...removed,sort:'price',direction:'asc'});
  assert.deepEqual(asc.slice(0,4).map(p=>p.min_price),['12.99','16.99','16.99','33.99']);
  assert.deepEqual(asc.slice(1,3).map(p=>p.key),['demo-SG','demo-US']);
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
  const brands=fields=>catalogView(data,{page:'penalty-library',...fields});
  assert.equal(brands({region:'global'}).total,17);
  assert.equal(brands({region:'global',status:'ignored'}).total,1);
  assert.equal(brands({region:'US'}).total,7);
  assert.deepEqual(brands({}).regions,['US','TH','GB','ID','MY']);
  assert.deepEqual(brands({}).visible.slice(-4).map(b=>b.occurrences),[null,5,3,2]);
  const sorted=direction=>brands({sort:'occurrences',direction}).visible.map(b=>b.occurrences);
  assert.deepEqual(sorted('asc').slice(0,4),[null,2,3,5]);
  assert.deepEqual(sorted('desc').slice(-4),[5,3,2,null]);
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
