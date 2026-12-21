import test from 'node:test';
import assert from 'node:assert/strict';
import {readInfringementCache,parseInfringementReceipt,checkPendingInfringement,infringementKey} from '../src/operations-infringement-result.js';
import {productRisk,applyIdenticalWarnings} from '../operations-service/product-risk.mjs';
import {PRODUCT_FP_ALGO} from '../src/operations-product-fingerprint.js';
import {catalogView,parseKeywordRows,riskTotals,importPersonalKeywords,linkedPenaltyId,penaltyProductsFor,
  keywordDraft,decodeKeywordFile,keywordStatus} from '../operations-service/web-product-model.js';
import {demoCatalog} from '../operations-service/web-product-demo.js';
import {demoShops} from '../operations-service/web-demo.js';
import {readView,pageUrl,websiteScope} from '../operations-service/web-filters.js';
import {productAction,productMarkup} from '../operations-service/web-products.js';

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

test('159/164/167: missing and unreadable main images cannot confirm a historic comparison',()=>{
  const penalty={key:'A',product_id:item.product_id,record_id:'7000002'};
  const prior={...item,key:'A',removed:false,detected_at:now,ai:true,level:'high',penalty,
    samples:[{title:'旧判罚图',category:'知识产权'}],reasons:['图片相似']};
  for(const address of ['无效主图','https://example.invalid/not-a-listing',42,'https://p.tiktokcdn.com/']){
    for(const current of [null,'另一个无效地址',address]){
      const risk=productRisk(row('A',{image_url:current},{...prior,image_url:address}),[],[]);
      assert.deepEqual(risk.reasons,[]);
      assert.equal(risk.level,null);
      assert.equal(risk.detected_at,null);
      assert.deepEqual(risk.samples,[]);
      assert.equal(risk.penalty.record_id,penalty.record_id);
    }
  }
  const signed=productRisk(row('A',{image_url:image_url.replace('version=1','version=2')},prior),[],[]);
  assert.deepEqual(signed.reasons,['图片相似','AI检测']);
  assert.equal(signed.detected_at,now);
});

test('166–168: the task itself must agree with the current site, product, country, account and media',()=>{
  const input={title:item.title,imageUrl:image_url,country:'SG'};
  const here={sellerId:'9007199254740999000',origin:'https://seller-sg.tiktok.com',region:'SG'};
  const account=task.userScope;
  const entry={...task,...here,productId:item.product_id,key:infringementKey(input,account)};
  const check={key:'A',product_id:item.product_id,account,http:200,reply};
  const evaluate=changes=>{
    const evidence={...item,check:{...check,task:{...entry,...changes}}};
    const source=productRisk({...row('A',{},evidence),seller_id:here.sellerId,origin:here.origin},[],[]);
    return applyIdenticalWarnings([source,productRisk(row('B'),[],[])]).map(p=>p.reasons);
  };
  assert.deepEqual(evaluate({}),[['AI检测'],['其他店铺同款 AI 检出']]);
  for(const changes of [{sellerId:'9007199254740999001'},{region:'TH'},{origin:'https://seller-th.tiktok.com'},
    {productId:'123'},{productId:Number(item.product_id)},{userScope:'旧账号'},{key:''},{key:infringementKey(input,'其他账号')},
    ...[{country:'US'},{imageUrl:image_url+'-different'},{title:'另一个标题'}].map(p=>({key:infringementKey({...input,...p},account)}))])
    assert.deepEqual(evaluate(changes),[[],[]],JSON.stringify(changes));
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

test('159/166–168 a published flag cannot override contradictory site, listing, or penalty evidence',()=>{
  const penalty={key:'A',product_id:item.product_id,record_id:'7000111'};
  const evidence={...item,key:'A',ai:true,level:'high',detected_at:now,removed:false,penalty,
    samples:[{title:'外部标题',category:'知识产权'}],reasons:['图片相似']};
  const term={keyword:'商品',audience:'self',audit:'effective'};
  for(const delta of [{key:'B'},{product_id:'111'},{product_id:Number(item.product_id)}]){
    const input=row('A',{},{...evidence,...delta});
    for(const local of [input,{...input,item:null}]){
      const [direct,other]=applyIdenticalWarnings([productRisk(local,[term],[]),productRisk(row('B'),[],[])]);
      assert.equal(direct.penalty.record_id,penalty.record_id);
      assert.deepEqual(direct.reasons,local.item?['侵权词 商品']:[]);
      assert.equal(direct.level,null);
      assert.equal(direct.detected_at,null);
      assert.deepEqual(direct.samples,[]);
      assert.equal(other.risk,false);
    }
  }
  const conflict=productRisk(row('A',{product_id:'111'},evidence),[],[]);
  assert.deepEqual(conflict.reasons,[]);
  assert.equal(conflict.penalty.record_id,penalty.record_id);
  const [valid,wrong]=applyIdenticalWarnings([productRisk(row('A',{},{ai:true}),[],[]),
    productRisk(row('B',{product_id:'111'}),[],[])]);
  assert.deepEqual(valid.reasons,['AI检测']);
  assert.equal(wrong.risk,false);
  const fallback=productRisk(row('A',{},{penalty:{...penalty,key:'B'},penalty_details:[{...penalty,title:'已核实'}]}),[],[]);
  assert.equal(fallback.penalty.record_id,penalty.record_id);
});

test('159/163/168 web comparison label identifies another shop without claiming a new detection',()=>{
  const shops=demoShops(now),view={page:'products'};
  const source=productRisk(row('demo-US',{},{ai:true,detected_at:now}),[],[]);
  const word={keyword:'测试商品',audience:'self',audit:'effective'};
  const peer=productRisk(row('demo-TH',{},{penalty:{key:'demo-TH',product_id:item.product_id,record_id:'7800112'}}),[word],[]);
  const onlyWord=productRisk(row('demo-SG',{image_url:null}),[word],[]);
  const products=applyIdenticalWarnings([source,peer,onlyWord]);
  const render=p=>productMarkup({shops,demo:true,now,view,
    catalog:{...catalogView({products,sites:[]},view),visible:[p]}});
  assert.match(render(source),/>AI检测<\/span>/);
  assert.doesNotMatch(render(source),/其他店铺同款/);
  assert.deepEqual(peer.reasons,['侵权词 测试商品','其他店铺同款 AI 检出']);
  const html=render(peer);
  assert.match(html,/已被平台判罚[\s\S]*侵权词 测试商品[\s\S]*>AI检测<\/span>\s*<small>其他店铺同款<\/small>/);
  assert.equal(html.match(/>AI检测<\/span>/g).length,1);
  assert.equal(peer.detected_at,null);
  assert.equal(riskTotals(products).detected,1);
  assert.doesNotMatch(render(onlyWord),/>AI检测<|其他店铺同款/);
});

test('164/168/173: service matches current main-image fingerprints with titles, without inventing receipts',()=>{
  const photos=new Map(),fp='955af8c6f461af76';
  const input={image_fp:fp,fp_algo:PRODUCT_FP_ALGO,image_low_info:false,title:'Ｍix   BOX'};
  const other={...input,image_url:'https://p.tiktokcdn.com/b/new.jpg',title:'Mix box'};
  const risk=(site,fields,proof={})=>productRisk(row(site,fields,proof),[],[],photos);
  const source=risk('A',input,{ai:true}),peer=risk('B',other);
  const excluded=[risk('A',other),risk('C',{...other,image_low_info:true}),risk('D',{...other,title:'原标题不同'}),
    risk('E',{...other,fp_algo:'old'}),risk('F',{...other,image_fp:'0000000000000000'}),risk('G',{...other,image_url:''})];
  const products=[source,peer,...excluded];
  applyIdenticalWarnings(products,photos);
  assert.deepEqual(peer.reasons,['其他店铺主图指纹与标题相同，待核对']);
  assert.equal(peer.detected_at,null);
  assert.equal(JSON.stringify(products).includes(fp),false);
  assert.ok(excluded.every(p=>!p.risk));
  source.removed=true;
  applyIdenticalWarnings(products,photos);
  assert.equal(peer.risk,false);
  const terms=[{audience:'self',keyword:'mix box'}],marks=[{keyword:'MiX',region:'SG'},{keyword:'BOX',region:'TH'}];
  assert.deepEqual(productRisk(row('A',input),terms,marks).reasons,['品牌词 MiX','侵权词 mix box']);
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
    {...product,penalty:{record_id},samples:[item]},{...product,penalty:null},{...product,key:'B'},
    {...product,penalty:{...product.penalty,key:'B'}},{...product,penalty:{...product.penalty,product_id:'999999999999999998'}}];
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

test('73/125/163/172 retain the product search when only a later verified ticket is current',()=>{
  const key='A',product_id=item.product_id;
  const primary={key,product_id,record_id:'0009007199254740993123'};
  const other={...primary,record_id:'0009007199254740993124',title:'留存凭据'};
  const product=productRisk(row(key,{},{penalty:primary,penalty_details:[other]}),[],[]);
  const ticket={record_id:other.record_id};
  const shop={key,region:'SG',name:'模拟店',snapshot:{violations:{records:[ticket,{record_id:'23'}]}}};
  const links=penaltyProductsFor(shop,[{key,product_id,penalty:other}]);
  const view=readView(new URL(pageUrl('products',{shop:key,penalized:'1'}),'https://test.invalid'));
  const paint=(records,penaltyProducts=links)=>productMarkup({
    ...websiteScope([{...shop,penaltyProducts,snapshot:{violations:{records}}}],view,now),
    catalog:catalogView({products:[product],sites:[]},view)});
  const html=paint([ticket]);
  assert.ok(html.includes('>看违规记录</a>'));
  assert.doesNotMatch(html,/data-ops-record/);
  const href=html.match(/href="([^"]+)">看违规记录<\/a>/)[1].replaceAll('&amp;','&');
  const target=readView(new URL(href,'https://test.invalid'));
  assert.equal(target.shop,key);
  assert.equal(target.keyword,product_id);
  const current={...shop,penaltyProducts:links};
  const scope=websiteScope([current,{...current,key:'B'}],target,now);
  assert.deepEqual(scope.rows.map(r=>[r.shop.key,r.record.record_id]),[[key,other.record_id]]);
  const both=paint([ticket,{record_id:primary.record_id}]);
  assert.ok(both.includes('>看违规记录</a>'));
  assert.ok(both.includes('data-ops-record="'+primary.record_id+'"'));
  assert.ok(!both.includes('data-ops-record="'+other.record_id+'"'));
  for(const invalid of [paint([]),paint([ticket,ticket]),paint([ticket],[]),
    paint([{...ticket,product_id:'999999999999999998'}]),
    paint([ticket],[{...other,key:'B'}]),paint([ticket],[{...other,product_id:'999999999999999998'}]),
    paint([{record_id:other.record_id.slice(3)}]),paint([{object_id:other.record_id}])])
    assert.doesNotMatch(invalid,/看违规记录|data-ops-record/);
  assert.match(paint([{record_id:primary.record_id}],[]),/data-ops-record=.*>看违规记录<\/button>/);
  assert.match(paint([{record_id:primary.record_id,product_id}],[]),/>查看详情<\/button>/);
  // A later ticket may already identify the product and need no media lookup.
  const direct={...ticket,product_id};
  const later=paint([direct],[]);
  assert.ok(later.includes('>看违规记录</a>'));
  assert.doesNotMatch(later,/data-ops-record/);
  for(const rows of [[direct,direct],[{...direct,product_id:product_id.slice(1)}],[{object_id:product_id,record_id:'123'}]])
    assert.doesNotMatch(paint(rows,[]),/看违规记录|data-ops-record/);
  const onlyLater={...shop,snapshot:{violations:{records:[direct]}}};
  assert.deepEqual(websiteScope([onlyLater,{...onlyLater,key:'B'}],target,now).rows.map(r=>r.record),[direct]);
});

test('73/93/125 malformed or obsolete supplemental links cannot match a different store or an ambiguous ticket',()=>{
  const product_id=item.product_id;
  const ticket={record_id:'1001'},link={record_id:'1001',product_id,title:'证据'};
  const filter=(links,records=[ticket])=>{
    const store={key:'A',region:'TH',name:'模拟',snapshot:{violations:{records}},penaltyProducts:links};
    return websiteScope([store],{page:'violations',shop:'A',keyword:product_id},now).total;
  };
  assert.equal(filter([link]),1);
  assert.equal(filter([{...link,key:'A'}]),1);
  assert.equal(filter([{...link,key:'B'}]),0);
  assert.equal(filter([link],[ticket,ticket]),0);
  assert.equal(filter([link],[{...ticket,product_id:'999999999999999998'}]),0);
  assert.equal(filter([null,{...link,product_id:null}]),0);
});

test('163/164/172 product evidence names the actual sources in both the action and dialog',()=>{
  const shop={key:'A',region:'SG',sellerId:'17',name:'模拟店'};
  const ticket={category:'知识产权',title:'<样本>',region:'MY'};
  const brand={...ticket,brand:'商品',region:'PH'};
  const own={category:'知识产权',record_id:'99',reason:'本人判罚原因'};
  for(const [samples,penalty,caption,title] of [
    [[ticket,brand],null,'查看判罚库工单和品牌词来源','判罚库工单和品牌词来源'],
    [[brand],null,'看品牌词来源','品牌词来源'],
    [[ticket],null,'查看判罚库工单','判罚库工单'],
    [[ticket],own,'查看判罚库工单','判罚库工单'],
    [[brand,ticket],own,'看判罚原因和品牌词来源','判罚原因和品牌词来源'],
    [[brand],own,'看判罚原因和品牌词来源','判罚原因和品牌词来源'],
    [[],own,'看判罚原因','判罚原因']
  ]){
    const product=productRisk(row('A',{},{title:item.title,samples,reasons:['标题相似']}),[],[{keyword:'商品',region:'SG'}]);
    const view={page:'products',penalized:penalty?'1':''};
    const catalog=catalogView({sites:[shop],products:[{...product,penalty}]},view);
    const scope={shops:[shop],catalog,view,now,demo:true};
    assert.ok(productMarkup(scope).includes('data-product="evidence" data-item="0">'+caption+'</button>'),caption);
    const modal=productAction(null,scope,{dataset:{product:'evidence',item:'0'}},
      {openDialog:(_host,_button,name,body)=>({name,body})});
    assert.equal(modal.name,title);
    assert.equal(modal.body.includes('判罚库里的商品'),samples.includes(ticket));
    assert.equal(modal.body.includes('品牌词「商品」（新加坡）的来源'),samples.includes(brand));
    assert.equal(modal.body.includes(own.reason),!!penalty);
    assert.doesNotMatch(modal.body,/<样本>/);
  }
});

test('163/172 empty product results distinguish filters, binding and incomplete penalty listings',()=>{
  const shops=[{key:'A',region:'SG',sellerId:'17',name:'模拟店'}];
  const paint=(fields={},products=[],sites=shops)=>{
    const view={page:'products',...fields};
    return productMarkup({shops:sites,catalog:catalogView({sites,products},view),view,now,demo:true});
  };
  const absent={...productRisk(row('A'),[],[]),catalog:false,risk:true,title:'',removed:null,penalty:{category:'知识产权'}};
  assert.match(paint({},[],[]),/还没有绑定店铺/);
  assert.match(paint({keyword:'无匹配'}),/没有符合条件的商品/);
  assert.match(paint({level:'high'}),/没有符合条件的商品/);
  assert.match(paint({tab:'all'}),/没有符合条件的商品/);
  assert.match(paint(),/暂无疑似侵权商品/);
  assert.match(paint({penalized:'1'}),/没有被平台判罚的商品/);
  assert.match(paint({penalized:'1'},[absent]),/切换到「含已下架」/);
  const shown=paint({penalized:'1',include:'1'},[absent]);
  assert.match(shown,/违规记录中没有商品标题/);
  assert.doesNotMatch(shown,/已下架，无需处理|当前显示违规记录中的商品信息/);
  assert.match(paint({penalized:'1',include:'1'},[{...absent,title:'已知标题'}]),/当前显示违规记录中的商品信息/);
});

test('164/173 country of a comparison ticket never supplies the coverage of a brand match',()=>{
  const sample={category:'知识产权',title:'<样本>',region:'MY',brand:'商品',brand_scope:'TH',seller_id:'not-visible'};
  const proof={title:item.title,samples:[sample,{...sample,region:'PH'},{...sample,category:'其他'}]};
  const mark=region=>({keyword:'商品',region,ignored:false});
  const check=(marks,scope,expected)=>{
    const product=productRisk(row('A',{},proof),[],marks);
    assert.equal(product.samples.length,2);
    assert.deepEqual(product.samples.map(t=>t.region),['MY','PH']);
    assert.deepEqual(product.samples.map(t=>t.brand_scope),[scope,scope]);
    assert.ok(product.samples.every(t=>!Object.hasOwn(t,'seller_id')));
    const {body}=productAction(null,{catalog:{visible:[product]},shops:[{key:'A',region:'SG'}]},
      {dataset:{product:'evidence',item:'0'}},{openDialog:(_h,_b,_t,body)=>({body})});
    assert.ok(body.includes('品牌词「商品」（'+expected+'）的来源'));
    assert.match(body,/店铺站点 新加坡[\s\S]*判罚国家 马来西亚[\s\S]*判罚国家 菲律宾/);
    assert.doesNotMatch(body,/<样本>|not-visible|（马来西亚）|（菲律宾）|（泰国）/);
    assert.equal(body.match(/没有主图/g)?.length,2);
    assert.equal(body.match(/&lt;样本&gt;/g)?.length,2);
  };
  check([mark(null)],'global','全局');
  check([mark('*')],'global','全局');
  check([mark(null),mark('*')],'global','全局');
  check([mark('*'),mark('SG')],undefined,'范围待核');
  check([{...mark('*'),ignored:true},mark('SG')],'SG','新加坡');
  assert.equal(productRisk(row('A'),[],[mark('*')]).level,'medium');
  assert.equal(productRisk(row('A'),[],[{...mark('*'),ignored:true}]).risk,false);
  check([mark('SG'),mark('SG')],'SG','新加坡');
  check([mark(null),{...mark('SG'),ignored:true}],'global','全局');
  for(const list of [[],[mark('MY')],[mark(null),mark('SG')],[mark(undefined)],[{...mark(null),ignored:true}]])
    check(list,undefined,'范围待核');
  assert.equal(productRisk(row('A',{title:'修改后'},proof),[],[mark(null)]).samples.length,0);
  assert.equal(sample.brand_scope,'TH');
});

test('161–164/172/173 public risk example has separate ticket countries, global coverage and the unsynced penalty',()=>{
  const shops=demoShops(now),data=demoCatalog(shops,now),risk=data.products.filter(p=>p.risk);
  const matches=risk.filter(p=>p.samples.some(s=>s.brand));
  assert.equal(risk.length,16);
  assert.equal(risk.filter(p=>p.penalty).length,7);
  assert.equal(risk.filter(p=>!p.catalog&&p.penalty).length,1);
  assert.deepEqual(matches.map(p=>[p.key,p.samples.map(s=>s.brand_scope+':'+s.region)]),[
    ['demo-MY',['MY:MY','MY:MY']],['demo-US',['global:MY','global:PH','global:TH']],
    ['demo-TH',['TH:TH','TH:TH']],['demo-US',['US:US','US:US']],['demo-PH',['global:US','global:GB','global:PH']]
  ]);
  for(const p of matches)for(const sample of p.samples){
    const mark=data.brands.find(b=>b.keyword===sample.brand&&!b.ignored);
    assert.equal(sample.brand_scope,mark.region??'global');
    if(!mark.region)assert.ok(mark.reason_tags.countries.includes(sample.region));
  }
  assert.deepEqual(risk.filter(p=>p.samples[0]&&!p.samples[0].brand).map(p=>p.samples[0].category),
    ['知识产权','商品信息与资质','其他','知识产权','其他','其他']);
  for(const [tab,n] of [['',3],['all',64]]){
    const count=keyword=>catalogView(data,{page:'products',tab,keyword}).total;
    assert.equal(count('  北美家居店  '),n);
    assert.equal(count('P-US-100'),1);
    for(const term of ['野径家居','EX-US','DEMO-US','马来西亚','手机配件','AI检测'])assert.equal(count(term),0,term);
  }
});

test('T15: live risk totals show the checked fraction and retain independently confirmed hits',()=>{
  const shop={key:'A',name:'测试店铺',region:'SG'},view={page:'products'};
  const site={key:'A',completedAt:now,active:2};
  const one={key:'A',catalog:true,removed:false,detected_at:now};
  const two={...one,detected_at:null};
  const page=(products,meta=site)=>catalogView({products,sites:[meta]},view);
  const partial=page([one,two]);
  assert.equal(partial.totals.live,0);
  assert.deepEqual(partial.totals.coverage,{checked:1,total:2,complete:true});
  const html=productMarkup({shops:[shop],view,catalog:partial,now});
  assert.match(html,/在售已检 1\/2 件 · 未检 1 件/);
  assert.match(html,/仅计已知结果/);
  const penalty={...two,risk:true,penalty:{record_id:'11'}};
  const hits=page([one,penalty]).totals;
  assert.deepEqual([hits.live,hits.penalized,hits.coverage.checked],[1,1,1]);
  assert.equal(page([two,{...one,removed:true}]).totals.live,null);
  assert.equal(page([one,{...penalty,removed:null}]).totals.coverage.complete,false);
  for(const changed of [{incomplete:true},{tooMany:true},{completedAt:null},{active:3}]) {
    const scoped=page([one,penalty],{...site,...changed});
    assert.equal(scoped.totals.live,1);
    assert.equal(scoped.totals.coverage.complete,false);
  }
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

test('158/161/162 fingerprint labels cover 219 catalog rows independently from risk or price order',()=>{
  const shops=demoShops(now),data=demoCatalog(shops,now);
  const listing=(filter={})=>catalogView(data,{page:'products',tab:'all',size:'100',...filter});
  const tally=rows=>['current','outdated','missing','plain'].map(status=>rows.filter(p=>
    (p.low_information?'plain':p.fingerprint)===status).length);
  const active=[1,2,3].flatMap(index=>listing({index}).visible);
  assert.deepEqual(tally(active),[176,14,12,6]);
  assert.deepEqual(tally(listing({removed:'1',sort:'price'}).visible),[10,0,1,0]);
  for(const [site,counts] of Object.entries({SG:[19,1,1,1],US:[55,4,3,2],TH:[35,3,3,1],
    MY:[23,2,2,1],ID:[14,1,1,0],PH:[30,3,2,1],VN:[0,0,0,0]}))
    assert.deepEqual(tally(listing({shop:'demo-'+site,sort:'price',direction:'asc'}).visible),counts,site);
  const catalog=listing();
  const render=fields=>productMarkup({shops,demo:true,now,view:{page:'products',tab:'all'},
    catalog:{...catalog,visible:[{...active[0],...fields}]}});
  assert.match(render({fingerprint:'outdated',low_information:true}),/高风险时[^>]*><span[^>]*>纯色图/);
  assert.match(render({fingerprint:'current'}),/data-kind="good">已算/);
  assert.match(render({fingerprint:'outdated'}),/data-kind="warning">待重算/);
  assert.match(render({fingerprint:'missing'}),/data-kind="">未算/);
  assert.doesNotMatch(render({fingerprint:'<unknown>'}),/unknown|待重算|未算|已算/);
  const before=riskTotals(data.products);
  for(const p of data.products){p.fingerprint='missing';p.low_information=false;}
  assert.deepEqual(riskTotals(data.products),before);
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

test('173: eligible global terms cover regional rows before search and status without deleting evidence',()=>{
  const mark=(id,keyword,region,occurrences,ignored=false,source='AI 提炼')=>
    ({id:String(id),keyword,region,occurrences,ignored,source});
  const brands=[
    mark(1,'ABC',null,0,false,'手工'),mark(2,'Abc','US',9),mark(3,'abc','GB',8,true),
    mark(4,'Sea','*',0),mark(5,'SEA','SG',12),
    mark(6,'tree',null,7,true),mark(7,'Tree','SG',6),mark(8,'old','MY',0,true),
    mark(9,'manual','TH',null,false,'manual'),mark(10,'legacy','TH',null,false,null),
    {...mark(11,'Label','SG',3),normalized:'alias'}
  ];
  const query=fields=>catalogView({brands},{page:'penalty-library',...fields});
  const ids=fields=>query(fields).visible.map(b=>b.id);
  const saved=structuredClone(brands);
  assert.deepEqual(ids({}),['5','7','11','10','9','1','6','8']);
  assert.deepEqual(ids({status:'ignored'}),['6','8']);
  assert.deepEqual(ids({region:'US'}),[]);
  assert.deepEqual(ids({region:'global'}),['1','6']);
  assert.deepEqual(ids({keyword:'ALIas'}),['11']);
  assert.deepEqual(query({keyword:'missing'}).regions,['SG','TH','MY']);
  assert.deepEqual(brands,saved);
  brands[0].ignored=true;
  assert.deepEqual(ids({keyword:'abc'}),['2','3','1']);
  assert.deepEqual(ids({region:'GB',status:'ignored'}),['3']);
  brands[3].occurrences=1;
  assert.deepEqual(ids({keyword:'sea'}),['4']);
  brands[3].occurrences=0;
  assert.deepEqual(ids({keyword:'sea'}),['5']);
  // Country evidence alone cannot assign a new risk to an unrelated product.
  assert.deepEqual(ids({keyword:'ab c'}),[]);
});

test('164/173: missing brand coverage cannot override country evidence or trigger a cross-site warning',()=>{
  const local={id:'1',keyword:'商品',region:'TH',source:'手工',occurrences:2,ignored:false};
  const unknown={id:'2',keyword:'商品',source:'手工',occurrences:4,ignored:false,reason_tags:{countries:['SG']}};
  const brands=[unknown,local];
  const listing=view=>catalogView({brands},{page:'penalty-library',...view});
  assert.deepEqual(listing({}).visible,[unknown,local]);
  assert.deepEqual(listing({}).regions,['TH']);
  assert.equal(listing({}).hasGlobal,false);
  assert.deepEqual(listing({region:'global'}).visible,[]);
  assert.deepEqual(listing({region:'TH',status:'active'}).visible,[local]);
  assert.deepEqual(listing({status:'active'}).visible,[local]);
  const html=productMarkup({view:{page:'penalty-library'},catalog:listing({})});
  assert.match(html,/范围待核/);
  assert.doesNotMatch(html,/>全局</);
  for(const region of [undefined,'','-','global','sg','SG,TH']) {
    assert.equal(productRisk(row('A'),[],[{...unknown,region},local]).risk,false);
  }
  assert.equal(productRisk({...row('A'),region:'TH'},[],brands).level,'medium');
  const retained=productRisk(row('A'),[{keyword:'商品',audience:'self'}],brands);
  assert.deepEqual(retained.reasons,['侵权词 商品']);
  assert.equal(retained.level,null);
});

test('169/170: missing scope stays unknown and another author is not treated as the current owner',()=>{
  const word={id:'3',keyword:'商品',created_by:'示例',is_mine:false};
  const visible=[word,{...word,id:'4',audience:'self'}];
  const view={page:'keywords'};
  const html=productMarkup({view,catalog:catalogView({keywords:visible},view)});
  assert.doesNotMatch(html,/<td>全局<\/td>|data-product="remove"/);
  assert.match(html,/尚未取得生效范围/);
  assert.equal(productRisk(row('A'),[word],[]).risk,false);
});

test('173/174: brand ranks use precise IDs, explicit hits span status groups, deep links retain older page names',()=>{
  const brands=Array.from({length:55},(_,i)=>({keyword:'word'+i,region:'TH',ignored:i===54,
    id:String(9007199254741000n+BigInt(i)),source:'AI 提炼',occurrences:i===54?101:4,updated_at:i===0?12:1}));
  const query=fields=>catalogView({brands},{page:'penalty-library',...fields});
  assert.deepEqual(query({}).visible.slice(0,3).map(b=>b.keyword),['word0','word53','word52']);
  assert.deepEqual(query({index:2}).visible.map(b=>b.keyword),['word4','word3','word2','word1','word54']);
  const read=s=>readView(new URL('https://mock.invalid/tk/penalty-library?'+s));
  const current=read('country=th&sort=hits_desc&status=all&pageSize=20');
  assert.equal(current.status,'');
  assert.equal(query(current).size,20);
  assert.deepEqual(query(current).visible.slice(0,3).map(b=>b.keyword),['word54','word53','word52']);
  assert.deepEqual(current,read('region=TH&sort=occurrences&direction=desc&size=20'));
  assert.equal(read('country=*&keyword='+('k'.repeat(91))).keyword.length,80);
  assert.equal(read('country=*').region,'global');
  assert.equal(query(read('country=*&status=active')).total,0);
  assert.equal(query(read('country=abc&sort=hits_invalid&pageSize=-1')).total,55);
  assert.equal(query({}).hasGlobal,false);
});

test('174: 200 rows applies to the brand library only, with the last row on the next page',()=>{
  const brands=Array.from({length:201},(_,i)=>({keyword:'示例'+i,id:String(i+1),ignored:false,source:'手工',occurrences:201-i}));
  const query=s=>catalogView({brands},readView(new URL('https://mock.invalid/tk/penalty-library?'+s)));
  assert.equal(query('').size,50);
  assert.equal(query('size=200').visible.length,200);
  assert.deepEqual(query('pageSize=200&page=2').visible.map(k=>k.id),['201']);
  assert.equal(query('size=201').size,50);
  assert.equal(query('size=20').pageCount,11);
  assert.equal(catalogView({keywords:[]},{page:'keywords',size:'200'}).size,20);
  assert.equal(catalogView({products:[],sites:[]},{page:'products',size:'200'}).size,20);
});

test('173: known country evidence is distinct from coverage, notes supersede hints and older strings remain text',()=>{
  const brands=[
    {keyword:'A',region:null,source:'manual',occurrences:0,reason_tags:{what:'演示品牌',countries:['SG']}},
    {keyword:'B',region:'TH',source:'ai',occurrences:8,reason_tags:{countries:['TH']}},
    {keyword:'C',region:null,source:'ai',occurrences:6,reason_tags:{countries:['US','GB','US','<b>']}},
    {keyword:'D',region:'SG',source:'手工',occurrences:null,reason_tags:{countries:['MY','MX'],note:{kind:'only_in',countries:['SG','TH']}}},
    {keyword:'E',region:null,source:'ai',occurrences:0,ignored:true,reason_tags:{note:{kind:'rejected',text:'<b>未取用</b>'}}},
    {keyword:'F',region:null,ignored:true,reason:'公开旧例',evidence:'<img src="x">'}
  ].map(b=>({ignored:false,...b}));
  const view={page:'penalty-library'};
  const html=productMarkup({view,catalog:catalogView({brands},view)});
  assert.match(html,/演示品牌/);
  assert.match(html,/新加坡有违规罚单/);
  assert.doesNotMatch(html,/泰国有违规罚单|墨西哥|<b>未取用|<img/);
  assert.match(html,/只在新加坡、泰国生效/);
  assert.match(html,/美国、英国均有违规罚单/);
  assert.equal(html.match(/data-brand-tip=/g).length,1);
  assert.equal(html.match(/class="brand-hits">0 次/g).length,1);
  assert.equal(html.match(/class="brand-hits">—/g).length,3);
  assert.match(html,/&lt;b&gt;未取用/);
  assert.match(html,/公开旧例/);
  assert.match(html,/&lt;img/);
});

test('169/171: creator labels do not grant deletion, change searches or imply ownership of imported rows',()=>{
  const view={page:'keywords'};
  const example=demoCatalog(demoShops(now),now);
  const find=keyword=>catalogView(example,{...view,keyword}).total;
  assert.equal(find('演示'),14);
  for(const keyword of ['3102','#3102','我','名称含品牌词','未通过'])assert.equal(find(keyword),0);
  const sample=example.keywords[0];
  const keywords=[
    {...sample,created_by:'本人',can_delete:false},
    {...sample,created_by:'其他人',is_mine:false,can_delete:true},
    {...sample,created_by:'未确定',is_mine:undefined,can_delete:false}
  ];
  const html=productMarkup({view,catalog:catalogView({keywords},view)});
  assert.equal(html.match(/>我<\/span>/g).length,1);
  assert.match(html,/本人 <span [^>]+>我<\/span>/);
  assert.match(html,/其他人<\/td>/);
  assert.equal(html.match(/data-product="remove"/g).length,1);
});

test('169/171: keyword examples use Beijing minute stamps independent of sorting or elapsed time',()=>{
  const at=t=>catalogView(demoCatalog(demoShops(t),t),{page:'keywords'}).visible.map(k=>k.updated_at);
  const t=Date.parse('2027-01-01T00:00:00+08:00');
  const list=at(t);
  assert.deepEqual(list,at(t+86399999));
  assert.deepEqual(at(t-1),list.map(time=>time-86400000));
  assert.equal(list[0],Date.parse('2026-11-26T10:30:00+08:00'));
  assert.equal(list.at(-1),Date.parse('2026-12-24T10:30:00+08:00'));
  assert.equal(list[6]-list[7],60000);
});

test('169/171: personal terms bypass review and only global rows participate in audit filters',()=>{
  const data=demoCatalog(demoShops(now),now);
  const view=fields=>catalogView(data,{page:'keywords',...fields});
  assert.deepEqual(view({}).visible.map(k=>k.id),
    '3102 3101 3100 3104 3103 3106 3108 3107 3109 3110 3111 3112 3113 3105'.split(' '));
  assert.equal(view({audience:'self'}).total,8);
  assert.equal(view({audience:'global'}).total,6);
  for(const [audit,n] of Object.entries({approved:3,pending:2,rejected:1})){
    assert.equal(view({audit}).total,n);
    assert.equal(view({audience:'self',audit}).total,0);
  }
  const personal={id:'9007199254740993000',created_by:'Local',keyword:'青',audience:'self',audit:'pending',updated_at:5};
  const approved={...personal,id:'5',audience:'global',audit:'approved',audit_by_username:'张',updated_at:1};
  const rejected={...approved,id:'7',audit:'rejected',audit_note:'示例原因',updated_at:6};
  const missing={...approved,id:'1',app_tag:null};
  const pending={...approved,id:'2',audit:'pending',updated_at:4};
  assert.equal(keywordStatus(personal).active,true);
  assert.equal(keywordStatus(approved).active,true);
  assert.match(keywordStatus(approved).hint,/张/);
  assert.equal(keywordStatus(missing).active,false);
  assert.equal(keywordStatus(missing).text,'归属缺失');
  assert.equal(keywordStatus(pending).active,false);
  assert.equal(keywordStatus(rejected).hint,'示例原因');
  data.keywords=[personal,rejected,pending,approved,missing,{...personal,id:'9007199254740993001'}];
  assert.deepEqual(view({keyword:'LoCaL'}).visible.map(k=>k.id),['5','1','9007199254740993001',personal.id,'2','7']);
  assert.equal(view({audit:'pending'}).total,1);
  assert.equal(view({keyword:'示例原因'}).total,0);
});

test('170: term preview handles headers, quoted delimiters, punctuation and the first spelling per draft',()=>{
  const input=['\uFEFF"KEYword",Reason','  # 备注','', '  "Air,  Sea"｜"使用范围,  US"',"' 蓝|山 ';;'原因一，原因二'",
    ' "air, SEA" ,重复','春草\t\t注释,留着','冬雪，原因；后缀','秋水；', '｜没有词','夏风|理由,2','词,首行之外'].join('\r\n');
  const draft=keywordDraft(input,' 默认 ');
  assert.deepEqual(draft,{duplicates:1,skipped:3,batches:1,rows:[
    ['Air,  Sea','使用范围,  US'],['蓝|山','原因一，原因二'],['春草','注释,留着'],['冬雪','原因；后缀'],
    ['秋水','默认'],['夏风','理由,2'],['词','首行之外']
  ].map(([keyword,violationReason])=>({keyword,violationReason}))});
  for(const label of ['关键词','侵权词','违规词','词','keyword','KEYWORDS','Word']){
    assert.deepEqual(keywordDraft(label+',原因\n#说明\n\n'),{rows:[],duplicates:0,skipped:2,batches:0});
  }
  assert.deepEqual(parseKeywordRows('  A   b  ;重复\nC,新','',[{keyword:'a b'}]),[{keyword:'C',violationReason:'新'}]);
  const two=Array.from({length:1001},(_,i)=>'词'+i);
  assert.equal(keywordDraft(two.join('\n')).batches,2);
  assert.equal(keywordDraft([...two.slice(0,-1),'词1'].join('\n')).batches,1);
});

test('170: UTF-8 and GBK term files decode without replacing damaged bytes or accepting NUL',()=>{
  assert.equal(decodeKeywordFile(Buffer.from('\uFEFF平安｜测试')),'平安｜测试');
  assert.equal(decodeKeywordFile(Buffer.from('d6d0cec42cb2e2cad4','hex')),'中文,测试');
  for(const bytes of [[0xc3,0x28],[0x00],[0x61,0x00,0x62],[0x81]])assert.throws(()=>decodeKeywordFile(Uint8Array.from(bytes)));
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
  const progress=(added,duplicates,failed)=>{
    assert.equal(failed,0);
    history.push([added,duplicates]);
  };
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

test('170: explicit failures are distinct from lost receipts and may not report another batch',async()=>{
  const rows=Array.from({length:1001},(_,i)=>({keyword:'词'+i,violationReason:''}));
  const one=rows.slice(0,1);
  const submit=(block,answer)=>importPersonalKeywords(block,async()=>answer,()=>{},()=>true);
  const item={keyword:'词0',reason:'模拟拒绝'};
  for(const bad of [
    null,{saved:1,duplicates:0,failed_count:1},{success_count:0,failed_count:0},
    {success_count:0,failed_count:1,failed_items:[{keyword:'词1'}]},
    {success_count:1,failed_count:0,failed_items:[item]},
    {success_count:0,failed_count:1,failed_items:[item,item]},
    {success_count:-1,failed_count:2},{success_count:1.1}
  ])await assert.rejects(submit(one,bad),/未收到完整/);
  const history=[];
  const saved=await importPersonalKeywords(rows,async(url,{rows})=>rows.length===1000?
    {success_count:999,failed_count:1,failed_items:[item]}:{saved:0,duplicates:1},
    (...data)=>history.push(data),()=>true);
  assert.deepEqual(saved,{saved:999,duplicates:1,failed:1,rejected:[item]});
  assert.deepEqual(history,[[999,0,1],[999,1,1]]);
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
