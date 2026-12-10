import test from 'node:test';
import assert from 'node:assert/strict';
import {installProductImageReplacementBridge} from '../src/product-image-replacement-bridge.js';
const id='9007199254740993001',sellerId='9007199254740993999',expected={sellerId,region:'TH',origin:'https://seller-th.tiktok.com'};
const clone=value=>structuredClone(value),key='product-image-replacement:v1:TH:'+sellerId;
function setup({allowed,write='success',failMarker=false,failReceipt=false,taskStatus='已完成',pauseTos=false,differentSecondUploadHost=false,merchant=expected,platformStatuses=[{code:0}]}={}){
  const listeners=new Set(),storage={},calls={scripts:[],writes:[],fetches:[],permissions:[],reads:[],routes:[],locks:0,invalidations:[],verified:0},tasks=new Map();let valid=true,receiptFailed=false,applyCount=0,finishTos,tosStarted;
  const tosReady=new Promise(resolve=>tosStarted=resolve);
  const merchantPage=merchant.origin+'/product/manage?oec_seller_id='+sellerId,merchantKey='product-image-replacement:v1:'+merchant.region+':'+sellerId;
  const scope={...merchant,tabId:1,documentId:'merchant-doc',epoch:7,contextEpoch:7,pageUrl:merchantPage};
  const sender={id:'extension-id',url:'chrome-extension://extension-id/app.html?embedded=1',frameId:2,documentId:'app-doc',tab:{id:1,url:merchantPage}};
  const product={product_id:id,product_name:'原商品',images:[{uri:'main-original',url_list:['https://cdn.example.invalid/original.png'],width:800,height:800}],description:'<p>原描述</p>',sale_regions:[merchant.region],skus:[{id:'100',base_price:{region:merchant.region,currency:merchant.region==='ID'?'IDR':'THB',sale_price:'29'},quantities:[{available_quantity:10}]}]};
  const schema={schema_context:{product_id:id,product_type_list:['ProductType_Normal']},components:[{id:'title_comp',value:JSON.stringify(product.product_name),control:{is_disabled:true}}]};
  tasks.set('task-one',{id:'task-one',kind:'image',status:taskStatus,groupId:'own-group',images:[{url:'data:image/png;base64,AQIDBA==',mimeType:'image/png'}],sourceImages:[{url:product.images[0].url_list[0],imageId:'main-original',source:'main',productId:id,...merchant}]});
  const products=new Map([[id,product]]);
  const binding={scope,context:merchant,target:{tabId:1,documentIds:['merchant-doc']},assertCurrent:async()=>{if(!valid)throw Object.assign(new Error('文档或店铺已切换'),{scopeChanged:true});},verifyCurrent:async()=>{calls.verified++;if(!valid)throw Object.assign(new Error('文档或店铺已切换'),{scopeChanged:true});}};
  const chrome={runtime:{id:'extension-id',getURL:path=>'chrome-extension://extension-id/'+path,onMessage:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}},
    storage:{local:{get:async wanted=>({[wanted]:clone(storage[wanted])}),set:async value=>{const next=value[merchantKey];if(failMarker&&next?.pending?.status==='submitting')throw new Error('quota marker');if(failReceipt&&!receiptFailed&&storage[merchantKey]?.pending&&!next.pending){receiptFailed=true;throw new Error('quota receipt');}for(const [name,item]of Object.entries(value))storage[name]=clone(item);}}},
    permissions:{contains:async options=>{calls.permissions.push(options.origins[0]);return !allowed||allowed.has(options.origins[0]);}},
    scripting:{executeScript:async options=>{calls.scripts.push(options);let result;
      if(options.func.name==='readSellerPageQuery')result={sellerId,origin:merchant.origin,query:{language:merchant.region.toLowerCase(),fp:'native-fp',msToken:'must-not-forward'}};
      else if(options.func.name==='fetchTitleRequestInPage'){
        const [page,url,region,bodyText]=options.args,address=new URL(url),body=bodyText===null?null:JSON.parse(bodyText);assert.equal(page,merchantPage);assert.equal(region,merchant.region);assert.equal(address.origin,merchant.origin);assert.equal(address.searchParams.has('msToken'),false);assert.equal(address.searchParams.get('fp'),'native-fp');calls.routes.push(address.pathname);let payload;
        if(address.pathname==='/api/v1/product/local/product/get'||address.pathname==='/api/v1/product/audit/product/get')payload={code:0,data:{product:clone(products.get(address.searchParams.get('product_id')))}};
        else if(address.pathname==='/api/v1/product/comp/get_schema_v2')payload={code:0,data:{...schema,schema_context:{...schema.schema_context,product_id:body.schema_context.product_id}}};
        else if(address.pathname==='/api/v1/multimedia/image/upload_token/get')payload={code:0,data:{access_key_id:'PRIVATE-ACCESS',secret_access_key:'PRIVATE-SECRET',session_token:'PRIVATE-TOKEN',service_id:'source-service',region:'ap',web_upload_domain:{normal:'imagex.actual.invalid'},expired_time:'2099-01-01T00:00:00Z'}};
        else if(address.pathname==='/api/v1/multimedia/image/get')payload={code:0,data:{image:{uri:'uploaded-actual',url_list:['https://cdn.example.invalid/uploaded.png'],width:600,height:600}}};
        else if(address.pathname==='/api/v1/product/local/product/edit'){
          assert.ok(storage[merchantKey]?.pending?.operationId,'pending marker must be durable before actual edit');assert.equal(storage[merchantKey].records.at(-1).status,'submitting');calls.writes.push(body);
          if(write==='throw')throw new Error('actual edit connection lost');if(write==='unacknowledged')payload={code:0};else if(write==='deny')payload={code:33,msg:'denied'};else if(write==='verificationUnknown')payload={code:10000,data:{product_id:body.product_id}};else {products.get(body.product_id).images=body.images;payload={code:0,data:{product_id:body.product_id,is_in_audit:write==='audit',sale_platform_statuses:platformStatuses}};if(write==='switch')valid=false;}
        }else assert.fail('unknown merchant endpoint '+address.pathname);
        result={ok:true,status:200,text:JSON.stringify(payload).replaceAll('"'+id+'"',id)};
      }else assert.fail('unexpected MAIN function');return [{frameId:0,documentId:'merchant-doc',result}];}}
  };
  let lock=Promise.resolve();const withLock=(context,operation)=>{calls.locks++;const pending=lock.then(operation);lock=pending.catch(()=>{});return pending;};
  const bridge=installProductImageReplacementBridge({chrome,bindAppScope:async(source,epoch,context)=>{assert.equal(source.id,sender.id);if(epoch!==7||JSON.stringify(context)!==JSON.stringify(merchant))throw new Error('scope mismatch');return binding;},withProductWriteLock:withLock,
    readTask:async taskId=>{calls.reads.push(taskId);return clone(tasks.get(taskId)||null);},invalidateProducts:async(...args)=>calls.invalidations.push(args),createId:()=> 'pending-operation',now:()=>1000,
    prepareImage:async input=>({bytes:Uint8Array.from([1,2,3,4]),mimeType:input.mimeType,width:600,height:600}),
    fetch:async(url,options)=>{calls.fetches.push({url,options});let payload;if(url.includes('Action=Apply')){applyCount++;payload={Result:{UploadAddress:{StoreInfos:[{StoreUri:'actual-store',Auth:'PRIVATE-TOS-AUTH'}],UploadHosts:[differentSecondUploadHost&&applyCount>1?'tos-second.actual.invalid':'tos.actual.invalid'],SessionKey:'PRIVATE-SESSION'}}};}
      else if(url.includes('Action=Commit'))payload={Result:{Results:[{Uri:'uploaded-actual',UriStatus:2000}]}};else if(url.includes('/upload/v1/')){if(pauseTos){tosStarted();await new Promise(resolve=>finishTos=resolve);}payload={code:2000};}else {return {ok:true,status:200,headers:new Headers({'content-type':'image/png'}),arrayBuffer:async()=>Uint8Array.from([1,2,3,4]).buffer};}
      return {ok:true,status:200,text:async()=>JSON.stringify(payload)};}});
  const jobs=[{productId:id,items:[{taskId:'task-one',resultIndex:0,target:{kind:'main',mode:'replace',index:0,imageId:'main-original'}}]}];
  const send=(action,options={},override={},source=sender)=>new Promise(resolve=>{const handled=[...listeners][0]({type:'PRODUCT_IMAGE_REPLACEMENT',action,contextEpoch:7,options:{expected:merchant,...options},...override},source,resolve);if(!handled)resolve(null);});
  return {chrome,calls,storage,tasks,scope,sender,send,jobs,bridge,invalidate:()=>valid=false,product,products,tosReady,finishTos:()=>finishTos()};
}
test('app-only bridge reconstructs actual IDB result and fresh target, signs/uploads, durably marks then edits under shared lock and stores compact confirmed receipt',async()=>{
  const fixture=setup(),{send,calls,storage,jobs}=fixture;
  const snapshot=await send('snapshot',{productId:id});assert.equal(snapshot.ok,true);assert.equal(snapshot.data.product.product_id,id);assert.equal(calls.fetches.length,0);
  jobs[0].items[0].resultUrl='https://evil.invalid/arbitrary.png';jobs[0].items[0].asset={uri:'FORGED'};jobs[0].items[0].headers={Authorization:'FORGED'};
  const result=await send('submit',{jobs});assert.equal(result.ok,true);assert.equal(result.data.pending,null);assert.equal(result.data.submittedProducts,1);assert.equal(calls.writes.length,1);assert.equal(calls.writes[0].images[0].uri,'uploaded-actual');assert.equal(calls.writes[0].skus[0].quantities[0].available_quantity,10);
  assert.equal(result.data.records.at(-1).taskId,'task-one');assert.equal(result.data.records.at(-1).status,'updated');assert.equal(result.data.records.at(-1).verification,'confirmed');assert.equal(result.data.records.at(-1).asset.uri,'uploaded-actual');
  assert.ok(calls.reads.filter(value=>value==='task-one').length>=2);assert.ok(calls.fetches.every(call=>!call.url.includes('evil.invalid')));assert.ok(calls.locks>0);assert.deepEqual(calls.invalidations,[[[id],expected]]);
  const stored=JSON.stringify(storage);assert.ok(stored.length<10000);assert.equal(stored.includes('data:image'),false);assert.equal(stored.includes('PRIVATE-'),false);assert.equal(JSON.stringify(result).includes('PRIVATE-'),false);fixture.bridge();
});

test('Indonesian cross-platform edit appends the tenth main image and preserves both warehouse quantities through audit read-back',async()=>{
  const merchant={...expected,region:'ID',origin:'https://seller-id.tiktok.com'};
  const fixture=setup({merchant,write:'audit',platformStatuses:[{sale_platform:0,code:0},{sale_platform:1,code:'0'}]});
  const {product,jobs,send,calls}=fixture;
  product.sale_platform_products=[{sale_platform:0,product_status:4},{sale_platform:1,product_status:4}];
  product.submit_sale_platforms=[0,1];
  product.warehouse={warehouse_id:'200'};
  product.skus[0].quantities=[{warehouse_id:'200',available_quantity:14,warehouse:{warehouse_source:2}},{warehouse_id:'100',available_quantity:27,warehouse:{warehouse_source:1}}];
  product.images=Array.from({length:9},(_,index)=>({uri:'original-'+index,url_list:['https://cdn.example.invalid/original-'+index+'.png'],width:800,height:800}));
  jobs[0].items[0].target={kind:'main',mode:'append',index:9};
  const result=await send('submit',{jobs});
  assert.equal(result.ok,true,result.error);
  assert.equal(result.data.pending,null);
  assert.equal(calls.writes.length,1);
  const [body]=calls.writes;
  assert.deepEqual(body.sale_platforms,[0,1]);
  assert.equal(body.warehouse_id,'100');
  assert.deepEqual(body.skus[0].quantities,[{warehouse_id:'200',available_quantity:14,quantity_variation:0},{warehouse_id:'100',available_quantity:27,quantity_variation:0}]);
  assert.deepEqual(body.images.map(image=>image.uri),[...Array.from({length:9},(_,index)=>'original-'+index),'uploaded-actual']);
  assert.deepEqual(calls.routes.slice(-2),['/api/v1/product/local/product/edit','/api/v1/product/audit/product/get']);
  const reopened=await send('state');
  assert.equal(reopened.data.records.at(-1).status,'pending_review');
  assert.equal(reopened.data.records.at(-1).verification,'confirmed');
  fixture.bridge();
});
test('one unsuccessful Indonesian platform reply leaves the edit outstanding without reading it back as accepted',async()=>{
  const merchant={...expected,region:'ID',origin:'https://seller-id.tiktok.com'};
  const fixture=setup({merchant,write:'audit',platformStatuses:[{sale_platform:0,code:0},{sale_platform:1,code:32}]});
  fixture.product.submit_sale_platforms=[0,1];
  const result=await fixture.send('submit',{jobs:fixture.jobs});
  assert.equal(result.ok,true);
  assert.equal(result.data.pending.status,'unknown');
  assert.equal(result.data.records.at(-1).status,'unknown');
  assert.equal(fixture.calls.writes.length,1);
  assert.equal(fixture.calls.routes.at(-1),'/api/v1/product/local/product/edit');
  fixture.bridge();
});
test('bridge rejects foreign app, forged runtime/epoch/store, arbitrary operation, missing task/image and invented slots before any edit',async()=>{
  const fixture=setup(),{send,sender,calls,jobs}=fixture;
  for(const source of [{...sender,id:'other'},{...sender,url:'chrome-extension://other/app.html'},{...sender,url:expected.origin+'/app.html'},{...sender,url:'chrome-extension://extension-id/app.html-evil'}])assert.equal((await send('snapshot',{productId:id},{},source)).ok,false);
  assert.equal((await send('snapshot',{productId:id},{contextEpoch:8})).ok,false);assert.equal((await send('state',{expected:{...expected,sellerId:'111'}})).ok,false);assert.equal((await send('fetch',{url:'https://evil.invalid'})).ok,false);
  const missing=clone(jobs);missing[0].items[0].taskId='missing';assert.equal((await send('submit',{jobs:missing})).ok,false);const invalidIndex=clone(jobs);invalidIndex[0].items[0].resultIndex=3;assert.equal((await send('submit',{jobs:invalidIndex})).ok,false);
  const fakeSlot=clone(jobs);fakeSlot[0].items[0].target.imageId='guessed-uri';assert.equal((await send('submit',{jobs:fakeSlot})).ok,false);assert.equal(calls.writes.length,0);assert.equal(calls.fetches.length,0);fixture.bridge();
});
test('dynamic upload permissions expose only actual origins, no arbitrary URLs; technical retry allowed only while no actual edit was sent',async()=>{
  const allowed=new Set(),fixture=setup({allowed});let result=await fixture.send('submit',{jobs:fixture.jobs});
  assert.equal(result.ok,false);assert.equal(result.code,'PERMISSION_REQUIRED');assert.equal(result.requestNotSent,true);assert.deepEqual(result.origins,['https://imagex.actual.invalid/*']);assert.equal(fixture.calls.fetches.length,0);assert.equal(fixture.calls.writes.length,0);
  allowed.add(result.origins[0]);result=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(result.ok,false);assert.deepEqual(result.origins,['https://tos.actual.invalid/*']);assert.equal(fixture.calls.writes.length,0);
  allowed.add(result.origins[0]);result=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(result.ok,true);assert.equal(fixture.calls.writes.length,1);assert.equal(result.data.requestNotSent,false);fixture.bridge();
});
test('actual edit unknown remains durable, blocks all later writes, and exact explicit ACK is required',async()=>{
  const fixture=setup({write:'throw'}),result=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(result.ok,true);assert.equal(result.data.pending.status,'unknown');assert.equal(result.data.records.at(-1).status,'unknown');assert.equal(fixture.calls.writes.length,1);
  const blocked=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(blocked.data.blocked,true);assert.equal(fixture.calls.writes.length,1);
  assert.equal((await fixture.send('ack',{pendingToken:{operationId:'forged',startedAt:1000}})).ok,false);const state=await fixture.send('state');assert.equal(state.data.pending.operationId,'pending-operation');
  const ack=await fixture.send('ack',{pendingToken:{operationId:state.data.pending.operationId,startedAt:state.data.pending.startedAt}});assert.equal(ack.ok,true);assert.equal(ack.data.pending,null);assert.equal(ack.data.records.at(-1).status,'unknown');assert.equal(ack.data.records.at(-1).acknowledgedAt,1000);fixture.bridge();
});
test('pending persistence failure prevents actual edit; post-write receipt failure preserves pending instead of enabling replay',async()=>{
  const before=setup({failMarker:true});const failed=await before.send('submit',{jobs:before.jobs});assert.equal(failed.ok,true);assert.equal(before.calls.writes.length,0);assert.equal(before.storage[key].pending,null);before.bridge();
  const after=setup({failReceipt:true});const result=await after.send('submit',{jobs:after.jobs});assert.equal(result.ok,true);assert.ok(result.data.pending);assert.equal(after.calls.writes.length,1);assert.equal(result.data.records.at(-1).status,'unknown');assert.equal((await after.send('submit',{jobs:after.jobs})).data.blocked,true);assert.equal(after.calls.writes.length,1);after.bridge();
});
test('trusted image with count-mismatch status remains usable, generating image does not; stale document cannot write',async()=>{
  const pending=setup({taskStatus:'待核对'});assert.equal((await pending.send('submit',{jobs:pending.jobs})).ok,true);assert.equal(pending.calls.writes.length,1);pending.bridge();
  const running=setup({taskStatus:'生成中'});assert.equal((await running.send('submit',{jobs:running.jobs})).ok,false);assert.equal(running.calls.writes.length,0);running.bridge();
  const stale=setup();stale.invalidate();assert.equal((await stale.send('submit',{jobs:stale.jobs})).ok,false);assert.equal(stale.calls.writes.length,0);stale.bridge();
});
test('identical in-flight submit is deduplicated, and an upload finishing in a changed merchant document cannot create an edit',async()=>{
  const fixture=setup({pauseTos:true});const pending=fixture.send('submit',{jobs:fixture.jobs});await fixture.tosReady;
  assert.equal((await fixture.send('state')).data.running,true);const duplicate=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(duplicate.ok,false);assert.match(duplicate.error,/相同.*正在处理/);
  fixture.invalidate();fixture.finishTos();const result=await pending;assert.equal(result.ok,false);assert.equal(result.scopeChanged,true);assert.equal(fixture.calls.writes.length,0);fixture.bridge();
});
test('new worker normalizes interrupted submitting marker to unknown and never resumes or auto-acknowledges old document writes',async()=>{
  const fixture=setup();fixture.storage[key]={pending:{operationId:'old-operation',startedAt:12,documentId:'old-document',contextEpoch:1,status:'submitting'},records:[{id:'task-one:0',taskId:'task-one',resultIndex:0,status:'submitting',operationId:'old-operation'}]};
  const result=await fixture.send('state');assert.equal(result.data.pending.status,'unknown');assert.equal(result.data.records[0].status,'unknown');const blocked=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(blocked.data.blocked,true);assert.equal(fixture.calls.writes.length,0);assert.equal(fixture.calls.fetches.length,0);fixture.bridge();
});
test('ambiguous verification preserves unknown outcome against the source queue secondary verification-required status',async()=>{
  const fixture=setup({write:'verificationUnknown'}),result=await fixture.send('submit',{jobs:fixture.jobs});assert.equal(result.data.pending.status,'unknown');assert.equal(result.data.records.at(-1).status,'unknown');assert.equal(fixture.storage[key].records.at(-1).status,'unknown');assert.equal((await fixture.send('submit',{jobs:fixture.jobs})).data.blocked,true);assert.equal(fixture.calls.writes.length,1);fixture.bridge();
});
test('partial completed product followed by a new dynamic upload origin reports permission but prohibits whole-intent technical replay',async()=>{
  const allowed=new Set(['https://imagex.actual.invalid/*','https://tos.actual.invalid/*']),fixture=setup({allowed,differentSecondUploadHost:true}),second='9007199254740993002';
  fixture.products.set(second,{...clone(fixture.product),product_id:second});fixture.tasks.get('task-one').images.push({url:'data:image/png;base64,BQYHCA==',mimeType:'image/png'});
  const jobs=[...fixture.jobs,{productId:second,items:[{taskId:'task-one',resultIndex:1,target:{kind:'main',mode:'replace',index:0,imageId:'main-original'}}]}],result=await fixture.send('submit',{jobs});
  assert.equal(result.ok,true);assert.equal(result.data.requestNotSent,false);assert.equal(result.data.submittedProducts,1);assert.deepEqual(result.data.origins,['https://tos-second.actual.invalid/*']);assert.equal(fixture.calls.writes.length,1);assert.equal(result.data.records.find(record=>record.resultIndex===0).status,'updated');assert.equal(result.data.records.find(record=>record.resultIndex===1).status,'failed');fixture.bridge();
});
