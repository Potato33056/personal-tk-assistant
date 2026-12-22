import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import fs from 'node:fs';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {productRankingKind,isProductRankingUrl,rankingTimeRange,clampRankingRange,rankingPages,rankingPageBody,normalizeRankingRow,pickRanking1688Matches,rankingExportRows,collectRankingRange,runRankingCollection} from '../src/product-ranking-tools.js';
import {normalizeRankingCapture,readProductRankings,fetchProductRankingPageInPage,PRODUCT_RANKING_CAPTURE_TTL} from '../src/product-ranking-adapter.js';
const page='https://seller-th.tiktok.com/compass/marketing/product-rankings?shop_region=TH';
const context={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'};
const url=context.origin+'/api/v1/pop/product_growth/top_selling/product/overall?oec_seller_id='+context.sellerId+'&locale=th-TH&X-Bogus=stale';
const now=Date.parse('2026-11-25T00:00:00Z');
const body={time_selector:{begin_time:now-86400000,end_time:now},category:{ids:['1737520807745127561']},opaque:'preserved',pagination:{page_no:3,page_size:20,other:1}};
const capture={url,method:'POST',bodyText:JSON.stringify(body),capturedAt:now,pageUrl:page,sellerId:context.sellerId,region:'TH',kind:'overall',body};
const raw=(id,rank)=>({product_meta:{product_id:String(id),product_name:'商品 '+id,product_image:{url_list:['https://example.test/image.png'],thumb_url_list:['https://example.test/thumb.png']}},product_rank:{rank_number:rank,rank_change:'1'},shop_meta:{shop_id:'1737520807745127568',shop_name:'原店铺'},product_price:{min_value:{display:'฿10'},max_value:{display:'฿20'}},product_score:'4.8',product_review_cnt:'10',transac_amt:{min_value:{display:'10'},max_value:{display:'20'}},click_cnt:{display:'2K'},ctr:{value:'0.2'},on_site_similar_cnt:{value:3},creator_meta_list:[{creator_name:'A'},{creator_name:'B'}]});
const clone=value=>JSON.parse(JSON.stringify(value));
function originalHelpers(){const exports={};const factory=vm.runInNewContext(readSourceReference('project/common/productRankingTools__background__gQ4Pv.js'),{_0x61643e(){},_0x18aadf(){},a14_0x38d6(){},a0_0x59b2(){},URL},{timeout:1000});factory(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},exports);return exports;}

test('ranking helpers match original kind/range/page/body/row/export/match behavior',sourceOnly,()=>{
  const original=originalHelpers();
  assert.equal(productRankingKind(url),original.getProductRankingKind(url));assert.equal(isProductRankingUrl(url),original.isProductRankingListUrl(url));
  assert.equal(rankingTimeRange(body),original.getProductRankingTimeRange(body));
  for(const [start,end] of [[1,50],[2000,-5],[90.9,3.4],[undefined,undefined],['',20]])assert.deepEqual(clone(clampRankingRange(start,end)),clone(original.clampProductRankingRange(start,end)));
  assert.deepEqual(rankingPages(49,101),clone(original.planProductRankingPages(49,101)));
  assert.deepEqual(rankingPageBody(body,2),clone(original.buildProductRankingPageBody(body,2)));
  const normalized=normalizeRankingRow(raw('1737520807745127561',12),1,'TH');
  assert.deepEqual(normalized,clone(original.normalizeProductRankingRow(raw('1737520807745127561',12),1,'TH')));
  assert.deepEqual(rankingExportRows([normalized],{kindLabel:'总榜',timeRange:'2026'}),clone(original.buildProductRankingExportRows([normalized],{kindLabel:'总榜',timeRange:'2026'})));
  const matches=[{offerId:'1',promotionURL:'https://detail.1688.com/offer/1.html',priceInfo:{price:10},subject:'中文',subjectTrans:'翻译'},{offerId:'2',promotionURL:'https://detail.1688.com/offer/2.html',priceInfo:{price:20}}];
  assert.deepEqual(clone(pickRanking1688Matches(matches,{count:2,priceMin:11})),clone(original.pickProductRanking1688Matches(matches,{count:2,priceMin:11})));
});

test('range collector matches original page planning, rank fallback, deduplication and selected bounds',sourceOnly,async()=>{
  const pages={1:{rows:[raw('1',49),raw('2',50)],total:100,hasMore:true},2:{rows:[raw('2',51),raw('3',52)],total:100,hasMore:false}},source=readSourceReference('project/background/productRankings__background__aYxvh.js');
  const start=source.indexOf('async function _0x5144b9('),end=source.indexOf('function _0x382f31(',start);
  const original=vm.runInNewContext('('+source.slice(start,end).trim()+')',{_0x147cd4(){},_0x19a0c3(){},a14_0x38d6(){},a0_0x59b2(){},_0x17e179:async()=>capture,_0xd22252:async(_,page)=>pages[page],_0x3ba3c8:originalHelpers()},{timeout:1000});
  const expected=await original({start:49,end:52,region:'TH'},1),calls=[];
  const actual=await collectRankingRange({start:49,end:52,region:'TH',capture,readPage:async page=>{calls.push(page);return pages[page];}});
  assert.deepEqual(clone(actual),clone(expected));assert.deepEqual(calls,[1,2]);assert.deepEqual(actual.items.map(item=>item.productId),['1','2','3']);
});

test('capture validation requires real URL/body/current document and preserves opaque selectors without stale signatures',()=>{
  const normalized=normalizeRankingCapture(capture,page,now);
  assert.equal(new URL(normalized.url).searchParams.has('X-Bogus'),false);assert.equal(new URL(normalized.url).searchParams.get('locale'),'th-TH');assert.deepEqual(normalized.body,body);
  for(const bad of [null,{...capture,method:'GET'},{...capture,bodyText:''},{...capture,bodyText:'[]'},{...capture,url:context.origin+'/api/v1/promotion/destroy'},{...capture,pageUrl:page+'&changed=1'}])assert.throws(()=>normalizeRankingCapture(bad,page,now));
  assert.throws(()=>normalizeRankingCapture(capture,page,now+PRODUCT_RANKING_CAPTURE_TTL+1),/过期/);
});

test('worker reader replays only native URL/body pagination and verifies identity without inventing category or query',async()=>{
  const calls=[];let identities=0;
  const result=await readProductRankings({start:49,end:52},page,capture,async()=>{},async(requestPage,address,text)=>{
    calls.push({requestPage,address,body:JSON.parse(text)});return {ok:true,status:200,text:JSON.stringify({code:0,data:{rows:JSON.parse(text).pagination.page_no===1?[raw('1',49),raw('2',50)]:[raw('3',51),raw('4',52)],pagination:{total_count:100,has_more:true}}})};
  },{now:()=>now,readIdentity:async()=>{identities++;return {sellerId:context.sellerId,region:'TH',local:true};}});
  assert.equal(identities,2);assert.equal(result.items.length,4);assert.equal(result.items[0].productUrl,'https://shop.tiktok.com/th/pdp/1');
  for(const [index,call] of calls.entries()){assert.equal(call.requestPage,page);assert.deepEqual(call.body,{...body,pagination:{...body.pagination,page_no:index+1,page_size:50}});assert.equal(new URL(call.address).searchParams.has('X-Bogus'),false);assert.equal(new URL(call.address).searchParams.get('oec_seller_id'),context.sellerId);}
});

test('D18 uses verified merchant region without a query hint and never substitutes US links',async()=>{
  const base=page.split('?')[0];
  const fetchPage=async()=>({ok:true,text:JSON.stringify({code:0,data:{rows:[raw('1',1)]}})});
  const read=address=>readProductRankings({},address,{...capture,pageUrl:address},async()=>{},fetchPage,
    {now:()=>now,readIdentity:async()=>({...context,local:true})});
  assert.equal((await read(base)).items[0].productUrl,'https://shop.tiktok.com/th/pdp/1');
  await assert.rejects(()=>read(base+'?shop_region=US'),error=>error.scopeChanged===true);
  const missing=normalizeRankingRow(raw('2',2),2);
  assert.equal(missing.productUrl,'');
  assert.equal(rankingExportRows([missing],{})[1][4],'');
  const us=normalizeRankingRow(raw('3',3),3,'US'),calls=[];
  const task=await runRankingCollection({items:[missing,us],mode:'miaoshou_link',collect:async input=>{
    calls.push(input.urls);return {status:'synced'};
  }});
  assert.deepEqual(calls,[['https://www.tiktok.com/view/product/3']]);
  assert.deepEqual(task.rows.map(item=>item.status),['failed','success']);
});

test('wrong-seller native captures and schema/verification failures never become a successful empty list',async()=>{
  const dependencies={now:()=>now,readIdentity:async()=>({sellerId:context.sellerId,region:'TH',local:true})};let requests=0;
  await assert.rejects(()=>readProductRankings({},page,{...capture,sellerId:'different'},async()=>{},async()=>{requests++;},dependencies),error=>error.scopeChanged===true);assert.equal(requests,0);
  await assert.rejects(()=>readProductRankings({},page,capture,async()=>{},async()=>({ok:true,status:200,text:'{"code":0,"data":{}}'}),dependencies),/缺少商品行/);
  await assert.rejects(()=>readProductRankings({},page,capture,async()=>{},async()=>({ok:true,status:200,text:'{"code":10000}'}),dependencies),error=>error.manualVerification===true);
});

test('original direct-link collection chunks by10 and stops after login, unknown or in-flight user stop',async()=>{
  const items=Array.from({length:25},(_,index)=>normalizeRankingRow(raw(index+1,index+1),index+1,'TH')),calls=[];
  const task=await runRankingCollection({items,mode:'miaoshou_link',context,collect:async options=>{calls.push(options);return {status:'synced'};}});
  assert.deepEqual(calls.map(call=>call.urls.length),[10,10,5]);assert.equal(task.rows.filter(row=>row.status==='success').length,25);
  let count=0;
  const unknown=await runRankingCollection({items,mode:'miaoshou_link',context,collect:async()=>{count++;return {status:'unknown',stop:true,message:'unknown',pending:{runId:'actual'}};}});
  assert.equal(count,1);assert.equal(unknown.rows.filter(row=>row.status==='unknown').length,10);assert.equal(unknown.rows.filter(row=>row.status==='skipped').length,15);assert.equal(unknown.pending.runId,'actual');
  const login=await runRankingCollection({items,mode:'miaoshou_link',context,collect:async()=>({status:'failed',code:'miaoshou-login'})});assert.equal(login.message,'妙手未登录，已停止');
});

test('1688 mode uses original speed worker limit and reports matches only after actual collection result',async()=>{
  const items=Array.from({length:8},(_,index)=>normalizeRankingRow(raw(index+1,index+1),index+1,'TH'));let active=0,max=0;
  for(const uploadConfirmed of [undefined,false,'true'])await assert.rejects(runRankingCollection({items,mode:'image_1688',uploadConfirmed,context,collect:()=>assert.fail('unconfirmed upload')}),/确认本次图搜/);
  const result=await runRankingCollection({items,mode:'image_1688',uploadConfirmed:true,speed:2,context,collect:async options=>{assert.equal(options.uploadConfirmed,true);assert.ok(options.image.endsWith('/thumb.png'));active++;max=Math.max(max,active);await new Promise(resolve=>setImmediate(resolve));active--;return {status:'success',matches:[{offerId:'1',url:'https://detail.1688.com/offer/1.html'}]};}});
  assert.equal(max,2);assert.equal(result.rows.every(row=>row.status==='success'),true);assert.equal(result.rows[0].matches[0].offerId,'1');
});

test('request observer captures exact ranking/video readonly requests and preserves original product/opportunity behavior',async()=>{
  const events=[],calls=[],location={href:page,pathname:new URL(page).pathname};
  class XHR{open(){}setRequestHeader(){}send(){}}
  const window={fetch:async(...args)=>{calls.push(args);return {ok:true,status:200,text:async()=>'{}',headers:new Headers()};},dispatchEvent:event=>events.push(event)};
  class Event{constructor(type,options){this.type=type;this.detail=options.detail;}}
  const sandbox={window,location,XMLHttpRequest:XHR,URL,Headers,Request,Date,performance:{now:()=>5},CustomEvent:Event};
  vm.runInNewContext(fs.readFileSync(new URL('../src/request-observer.js',import.meta.url),'utf8'),sandbox);
  const cache=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;
  await window.fetch(url,{method:'GET'});assert.equal(cache.rankings,null);
  await window.fetch(url,{method:'POST',body:'[]'});assert.equal(cache.rankings,null);
  await window.fetch(url,{method:'POST',body:JSON.stringify(body),headers:{'x-tt-oec-region':'TH',Authorization:'must-not-capture'}});
  assert.equal(cache.rankings.bodyText,JSON.stringify(body));assert.equal(new URL(cache.rankings.url).searchParams.has('X-Bogus'),false);assert.equal(cache.rankings.region,'TH');assert.ok(!JSON.stringify(cache).includes('must-not-capture'));
  assert.ok(events.some(event=>event.type==='tk-personal-ranking-context'));assert.ok(events.some(event=>event.type==='tk-personal-seller-context'));
  const prior=cache.rankings;cache.suppressRankingCapture=1;await window.fetch(url,{method:'POST',body:'{"ignored":true}'});assert.equal(cache.rankings,prior);cache.suppressRankingCapture=0;
  await window.fetch(context.origin+'/api/v1/product/local/products/list?oec_seller_id='+context.sellerId,{headers:{'agw-js-conv':'str'}});assert.equal(cache.list.sellerId,context.sellerId);
  await window.fetch(context.origin+'/api/v1/product/oc/seller_product_opportunity/seller/lead/list?oec_seller_id='+context.sellerId,{method:'GET'});assert.equal(cache.opportunities,null);
  await window.fetch(context.origin+'/api/v1/product/oc/seller_product_opportunity/seller/lead/list?oec_seller_id='+context.sellerId,{method:'POST'});assert.equal(cache.opportunities.sellerId,context.sellerId);
  location.href=context.origin+'/shoppable-videos/inspiration';location.pathname='/shoppable-videos/inspiration';
  await window.fetch(context.origin+'/api/v1/seller/livecenter/video_feed/list?oec_seller_id='+context.sellerId,{method:'POST',body:'{"page":{"cursor":"real"}}'});
  assert.equal(cache.videos.method,'POST');assert.equal(cache.videos.bodyText,'{"page":{"cursor":"real"}}');assert.ok(events.some(event=>event.type==='tk-personal-video-context'));
  await window.fetch(context.origin+'/api/v1/pop/content/script_skill/list?oec_seller_id='+context.sellerId,{method:'GET'});assert.equal(cache.videos.method,'GET');assert.equal(cache.videos.bodyText,'');
  assert.equal(calls.length,9);
});

test('observer Request/XHR captures keep newest native body and only actual seller metadata changes scope',async()=>{
  const events=[],location={href:page,pathname:new URL(page).pathname};let resolveOld;
  class Input{constructor(address){this.url=address;this.method='POST';this.headers=new Headers({'x-tt-oec-region':'TH'});}clone(){return {text:()=>new Promise(resolve=>{resolveOld=resolve;})};}}
  class XHR{open(){}setRequestHeader(){}send(){}}
  const window={fetch:async()=>({ok:true}),dispatchEvent:event=>events.push(event)};
  class Event{constructor(type,options){this.type=type;this.detail=options.detail;}}
  vm.runInNewContext(fs.readFileSync(new URL('../src/request-observer.js',import.meta.url),'utf8'),{window,location,XMLHttpRequest:XHR,URL,Headers,Request:Input,Date,performance:{now:()=>1},CustomEvent:Event});
  const cache=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;
  await window.fetch(new Input(url));
  await window.fetch(url,{method:'POST',body:'{"native":"newest"}',headers:{'x-tt-oec-region':'TH'}});
  resolveOld('{"native":"old"}');await new Promise(resolve=>setImmediate(resolve));
  assert.equal(cache.rankings.bodyText,'{"native":"newest"}');
  const xhr=new XHR();xhr.open('POST',url.replace(context.sellerId,'7496314056348436618'));xhr.setRequestHeader('x-tt-oec-region','TH');xhr.setRequestHeader('Authorization','secret');xhr.send('{"xhr":true}');
  assert.equal(cache.rankings.sellerId,'7496314056348436618');assert.equal(cache.rankings.bodyText,'{"xhr":true}');assert.ok(!JSON.stringify(cache).includes('secret'));
  const sellerEvents=events.filter(event=>event.type==='tk-personal-seller-context');assert.equal(sellerEvents.length,2);assert.equal(JSON.parse(sellerEvents[1].detail).sellerId,'7496314056348436618');
  await window.fetch(context.origin+'/api/v1/pop/product_growth/top_selling/product/video',{method:'POST',body:'{"noSeller":true}'});assert.equal(events.filter(event=>event.type==='tk-personal-seller-context').length,2);
});

test('MAIN ranking replay never captures itself and does not hide native requests while awaiting response',async()=>{
  const location={href:page,pathname:new URL(page).pathname};let finishReplay;
  class XHR{open(){}setRequestHeader(){}send(){}}
  const window={fetch:()=>new Promise(resolve=>{finishReplay=resolve;}),dispatchEvent(){}};
  const sandbox={window,location,XMLHttpRequest:XHR,URL,Headers,Request,Date,performance:{now:()=>1},CustomEvent:class{},AbortSignal};
  vm.runInNewContext(fs.readFileSync(new URL('../src/request-observer.js',import.meta.url),'utf8'),sandbox);
  const cache=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__;cache.rankings={bodyText:'original'};
  const replay=vm.runInNewContext('('+fetchProductRankingPageInPage.toString()+')',sandbox)(page,url,JSON.stringify(body));
  assert.equal(cache.suppressRankingCapture,0);assert.equal(cache.rankings.bodyText,'original');const finish=finishReplay;
  void window.fetch(url,{method:'POST',body:'{"native":"duringReplay"}'});assert.equal(cache.rankings.bodyText,'{"native":"duringReplay"}');
  finish({ok:true,status:200,text:async()=>'{}',headers:new Headers()});assert.equal((await replay).text,'{}');assert.equal(cache.rankings.bodyText,'{"native":"duringReplay"}');
});

test('FastMoss capture is exact GET/route/host with six original header names and unchanged signed URL',async()=>{
  const events=[],location={href:'https://www.fastmoss.com/e-commerce/hotvideo?country=TH',pathname:'/e-commerce/hotvideo'};
  class XHR{open(){}setRequestHeader(){}send(){}}
  const window={fetch:async()=>({ok:true}),dispatchEvent:event=>events.push(event)};
  class Event{constructor(type,options){this.type=type;this.detail=options.detail;}}
  vm.runInNewContext(fs.readFileSync(new URL('../src/request-observer.js',import.meta.url),'utf8'),{window,location,XMLHttpRequest:XHR,URL,Headers,Request,Date,performance:{now:()=>1},CustomEvent:Event});
  const cache=window.__TK_PERSONAL_REQUEST_CONTEXT_V1__,address='https://www.fastmoss.com/api/video/hotGoodsVideoGroupByProduct?page=2&country=TH&opaque=keep';
  await window.fetch(address,{method:'POST',body:'{}'});assert.equal(cache.fastMossVideos,null);
  const headers={accept:'application/json','accept-language':'zh-CN','fm-sign':'real-sign',lang:'zh',region:'TH',source:'web',Authorization:'must-not-capture',cookie:'must-not-capture'};
  await window.fetch(address,{headers});assert.equal(cache.fastMossVideos.url,address);assert.equal(cache.fastMossVideos.method,'GET');assert.deepEqual(clone(cache.fastMossVideos.headers),Object.fromEntries(Object.entries(headers).slice(0,6)));assert.ok(!JSON.stringify(cache).includes('must-not-capture'));
  const event=events.find(event=>event.type==='tk-personal-fastmoss-video-context');assert.deepEqual(Object.keys(JSON.parse(event.detail)),['at']);
  const prior=cache.fastMossVideos;cache.suppressVideoCapture=1;await window.fetch(address+'&self=1',{headers});assert.equal(cache.fastMossVideos,prior);cache.suppressVideoCapture=0;
  location.href='https://www.fastmoss.com/other';location.pathname='/other';await window.fetch(address,{headers});assert.equal(cache.fastMossVideos,prior);
  location.href='https://www.fastmoss.com/e-commerce/hotvideo';location.pathname='/e-commerce/hotvideo';await window.fetch(address.replace('/api/video/hotGoodsVideoGroupByProduct','/api/video/other'),{headers});assert.equal(cache.fastMossVideos,prior);
  const xhr=new XHR();xhr.open('GET',address);for(const [key,value] of Object.entries(headers))xhr.setRequestHeader(key,value);xhr.send();assert.equal(cache.fastMossVideos.url,address);assert.deepEqual(clone(cache.fastMossVideos.headers),Object.fromEntries(Object.entries(headers).slice(0,6)));
});
