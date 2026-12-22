// Test-only provider for the extension timer. All merchant responses pass
// through installCommerceTransport on this transient extension page.
import assert from 'node:assert/strict';
import {sites,catalog,installCommerceTransport} from './operations-commerce-seller.mjs';

export async function checkCommerceSilent({control,context,origin,checkpoint,report,actions,db,saved}) {
  const inputs=[];
  for(const {region,sellerId,origin:shopOrigin,bindingKey} of sites) {
    const page=await context.newPage();
    await page.goto(shopOrigin+'/product/manage');
    inputs.push({region,sellerId,origin:shopOrigin,bindingKey});
  }
  await control.bringToFront();
  await control.evaluate(installCommerceTransport,{origin,hosts:Object.fromEntries(inputs.map(s=>[s.origin,s.region]))});
  const start=report.calls.length;
  const result=await control.evaluate(async({origin,inputs})=>{
    const {createProductLoader}=await import(chrome.runtime.getURL('operations-product-loader.js'));
    const {readProducts}=await import(chrome.runtime.getURL('product-adapter.js'));
    const local=chrome.storage.local;
    const storedSession=async()=>(await local.get('operationsAccountSession')).operationsAccountSession;
    const request=async(session,path,body)=>{
      if(!origin.startsWith('http://127.0.0.1:')||session.origin!==origin)throw Error('Local origin required');
      const response=await fetch(origin+'/api/v1/device/'+path,{
        credentials:'omit',redirect:'error',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Bearer '+session.credential,'Content-Type':'application/json'},
        ...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)})
      });
      if(!response.ok)throw Error(path+': '+response.status);
      return response.json();
    };
    const session=await storedSession();
    await request(session,'product-flags',{name:'product_auto_sync_enabled',enabled:true});
    const loader=createProductLoader({local,request,storedSession});
    const reads=[],errors=[],events=[],times=[],saved={};
    const started=Date.now();
    let manual;
    const options=async site=>{
      const pageUrl=site.origin+'/product/manage';
      const tab=(await chrome.tabs.query({})).find(t=>t.url===pageUrl);
      const frame=()=>chrome.webNavigation.getFrame({tabId:tab.id,frameId:0});
      const doc=(await frame()).documentId;
      const read=async opts=>{
        const reply=await readProducts(opts,pageUrl);
        if(!reply.ok)errors.push(reply.error);
        return reply;
      };
      return {
        schedule:(fn,ms)=>new Promise(resolve=>setTimeout(async()=>{times.push(Date.now()-started);resolve(await fn());},ms)),
        isSellerPage:async()=>{const f=await frame();return f?.url===pageUrl&&f.documentId===doc;},
        scope:async()=>site,authorized:async()=>true,pageSize:50,
        enabled:async()=>(await request(session,'product-flags')).product_auto_sync_enabled,
        cached:async()=>saved[site.region],
        save:async(shop,value)=>{saved[shop.region]=value;},
        clear:async()=>{errors.push('unexpected empty shop');},
        readPage:async opts=>{
          reads.push([site.region,opts.page,opts.pageSize,Date.now()-started]);
          const reply=await read(opts);
          if(site.region==='US'&&opts.page===1){
            // Hold the first response until manual work has requested priority.
            events.push('US first');
            manual=loader.manual(site,async()=>{
              events.push('US manual');
              const page=await read({...opts,reportShopCount:false,captureCatalog:false});
              return page.data?.products?.map(item=>item.id);
            });
            await new Promise(resolve=>setTimeout(resolve,50));
            events.push('US released');
          }
          return reply;
        }
      };
    };
    const [th,us]=await Promise.all(inputs.map(options));
    const results=await Promise.all([loader.schedule(th),loader.schedule(th),loader.schedule(us)]);
    const manualIds=await manual;
    const sync=Object.entries(await local.get(null)).filter(([k])=>k.startsWith('operationsProductSync:'));
    return {events,manualIds,errors,times,reads,cache:Object.keys(saved),items:saved.TH?.items,
      completed:results.filter(r=>r?.status==='completed').length,
      retained:sync.length===1&&sync[0][0].includes(inputs[0].sellerId)&&!sync[0][1].pending&&sync[0][1].until>started+20*3600000};
  },{origin,inputs});
  report.silent={...result,items:result.items?.length};
  assert.deepEqual(result.errors,[]);
  assert.equal(result.times.length,3);
  assert.ok(result.times.concat(result.reads.map(r=>r[3])).every(n=>n>=60000));
  const readPages=region=>result.reads.filter(r=>r[0]===region).map(r=>r.slice(1,3)).sort(([a],[b])=>a-b);
  assert.deepEqual(readPages('TH'),[[1,50],[2,2],[3,2]]);
  assert.deepEqual(readPages('US'),[[1,50]]);
  assert.deepEqual(result.events,['US first','US released','US manual']);
  assert.deepEqual(result.manualIds,catalog(sites[1]).slice(0,2).map(item=>item.product_id));
  assert.equal(result.completed,1);
  assert.ok(result.retained);
  assert.deepEqual(result.cache,['TH']);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE|sourceUrl|credential|pageUrl/);
  const [th,us]=await Promise.all(sites.map(saved));
  assert.deepEqual(th.written,['count']);
  assert.equal(th.summary.count.value.count,5);
  assert.deepEqual(th.items.map(p=>[p.product_id,p.seller_sku]),catalog(sites[0]).map(p=>[p.product_id,p.skus[0].seller_sku]));
  assert.deepEqual(result.items.map(p=>p.product_id),th.items.map(p=>p.product_id));
  assert.ok(!us.seq&&!us.completed_at&&!us.items);
  assert.deepEqual((await db.query('SELECT silent FROM operations_product_runs')).rows,[{silent:true}]);
  for(const path of ['summary/start','summary/finish','products/begin','products/upload','products/complete'])
    assert.equal(actions(start,path).length,1,path);
  assert.equal(actions(start,'products/preflight').length,2);
  assert.equal(actions(start,'products/status').length,0);
  assert.ok(report.reads.every(r=>['/api/v1/product/local/products/list','/api/v3/seller/common/get'].includes(r.path)));
  await checkpoint('60s: one 3-page TH catalog, first page changed size to 2. US yielded to manual without uploading or replacing the cache.');
}
