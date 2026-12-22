import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFile} from 'node:fs/promises';
import {operationsShopKey} from '../src/operations-model.js';
import {productMarkup,productAction} from '../operations-service/web-products.js';

const now=Date.UTC(2026,11,15),region='SG';
const shop={bindingKey:'9007199254740994123SG',sellerId:'9007199254740993234',name:'模拟店',region,origin:'https://seller-sg.tiktok.com'};
const key=operationsShopKey(shop),bindingKey=shop.bindingKey;
const view={page:'products',tab:'all'};
const sample={key,product_id:'9007199254740994433',title:'手机 <手机壳>',catalog:true,removed:false,min_price:'20.00',max_price:'20.00'};
const site={key,active:1,completedAt:now};
const scope=(p,s=site)=>({now,view,shops:[{...shop,key}],catalog:{visible:[p],sites:[s],active:1,synced:1,tooMany:0,index:1,size:20,pageCount:1,total:1,unit:'件'}});
const performance={observedAt:now,dateRange:['2026-12-08','2026-12-15'],timeZone:'Asia/Singapore'};
function show(data){
  let html;
  productAction(null,data,{dataset:{product:'performance',item:'0'}},{openDialog:(_host,_button,_title,text)=>{html=text;}});
  return html;
}
test('D13 all 23 metric fields follow the extension keys and preserve zeros, exact amounts and date scope',async()=>{
  const definitions=JSON.parse(await readFile(new URL('../src/product-metrics.json',import.meta.url),'utf8')).options;
  const stats=Object.fromEntries(definitions.map(({key},i)=>[key,key.endsWith('gmv')?{amount:'12345678901234567.'+i,currency:'SGD'}:
    /_(ctr|cvr)$/.test(key)?i/100:1000+i]));
  stats.pv=0;
  stats.order_cnt='9007199254740994567';
  const p={...sample,offer:{stock:0,min_promotion_price:'10.00',max_promotion_price:'10.00',currency:'SGD',
    promotions:[{promotion_id:'123456',promotion_name:'<活动>'}]},offerObservedAt:now,performance:{...performance,stats}};
  const data=scope(p);
  assert.match(productMarkup(data),/经营数据<\/button>\s*<small>可售 0/);
  assert.doesNotMatch(productMarkup({...data,demo:true}),/经营数据|可售 0/);
  assert.doesNotMatch(productMarkup(scope({...p,previewOnly:true})),/data-product="performance"|可售 0/);
  const html=show(data);
  assert.match(html,/已读 23 \/ 23 项/);
  assert.match(html,/2026-12-08 至 2026-12-15.*Asia\/Singapore/);
  assert.match(html,/2026-12-15 08:00（北京时间）/);
  assert.match(html,/折扣比例<\/dt><dd>50%/);
  assert.match(html,/&lt;活动&gt; #123456/);
  assert.doesNotMatch(html,/<活动>|<手机壳>/);
  assert.equal((html.match(/<dd>/g)||[]).length,29);
  for(const source of ['video','product_card']){
    for(const [suffix,label] of [['pv','浏览次数'],['uv','去重访客数'],['buyer_cnt','购买人数']])
      assert.ok(html.includes('<dt>'+label+'</dt><dd>'+stats[source+'_'+suffix]+'</dd>'),source+' '+label);
  }
  for(const [key,value] of Object.entries(stats)){
    const formatted=key.endsWith('gmv')?value.amount+' SGD':/_(ctr|cvr)$/.test(key)?Math.round(value*100)+'%':String(value);
    assert.ok(html.includes('<dd>'+formatted+'</dd>'),key);
  }
  assert.equal(show({...data,shops:[]}),undefined);
});

test('D13 absent prices, stock, rates and stale observations never imply free or zero',()=>{
  const html=show(scope({...sample,offer:{min_promotion_price:'10'},performance:{...performance,stats:{gmv:{amount:'1.01'},pv:0}}},
    {...site,performance:{emptyAt:now+300000}}));
  assert.match(html,/可售总库存<\/dt><dd>—/);
  assert.match(html,/折扣比例<\/dt><dd>—/);
  assert.match(html,/最低 10/);
  assert.match(html,/最近未返回指标.+保留上次结果/);
  assert.match(html,/1.01 币种待核/);
  assert.match(html,/点击率<\/dt><dd>—/);
  assert.match(html,/已读 2 \/ 23 项/);
  assert.doesNotMatch(html,/100%|0%/);
  assert.match(show(scope(sample)),/尚未取得该商品的经营指标/);
  assert.match(show(scope({...sample,offer:{min_promotion_price:'0',max_promotion_price:'0'}})),/折扣比例<\/dt><dd>100%/);
  assert.match(show(scope({...sample,offer:{min_promotion_price:'0.000001',max_promotion_price:'0.000001'}})),/折扣比例<\/dt><dd>&lt;100%/);
});

let skip=false;
try{
  const require=createRequire(new URL('../operations-service/package.json',import.meta.url));
  require.resolve('pg');require.resolve('@electric-sql/pglite');
}catch(error){if(error.code!=='MODULE_NOT_FOUND')throw error;skip='requires operations-service dependencies';}

test('D13 authenticated page attaches only visible products for the same site and current binding', {skip},async t=>{
  const {fixture}=await import('../operations-service/acceptance-fixture.mjs');
  const f=await fixture(t,{fixtureMode:false});
  const web=await f.website(),device=await f.device();
  const send=async(path,input)=>(await f.request('device/'+path,device,input)).data;
  await send('shops/bind',{shop});
  const {sequence}=await send('summary/start',{shop,observedAt:now,productVersion:1});
  await send('summary/finish',{key,sequence,group:'count',observedAt:now,value:{count:21}});
  const task={key,bindingKey,sequence,total:21};
  const {sync_key}=await send('products/begin',task);
  const items=Array.from({length:21},(_,i)=>({...sample,product_id:String(BigInt(sample.product_id)+BigInt(i)),
    create_time:21-i,offer:{stock:i,promotions:[{promotion_id:'123',promotion_name:'同店'}]}}));
  await send('products/upload',{...task,sync_key,batch_no:1,items});
  await send('products/complete',{...task,sync_key,product_ids:items.map(p=>p.product_id)});
  const metadata={observedAt:now,bindingKey,autoId:'private',partial:true,deviceDigest:'private'};
  await f.db.query('UPDATE operations_shops SET metric_sync=$1 WHERE shop_key=$2',[JSON.stringify({performance:metadata}),key]);
  const raw={...performance,bindingKey,stats:{pv:0,gmv:{amount:'17.1200',currency:'SGD',private:1},private:1},private:1};
  await f.db.query('UPDATE operations_products SET performance=$1 WHERE shop_key=$2',[JSON.stringify(raw),key]);
  const page=async fields=>(await f.request('products',web,{...view,...fields})).data;
  const first=await page();
  assert.equal(first.total,21);assert.equal(first.visible.length,20);
  assert.deepEqual(first.sites[0].performance,{observedAt:now,partial:true});
  assert.deepEqual(first.visible[0].offer,items[0].offer);
  assert.equal(first.visible[0].offerObservedAt,now);
  assert.deepEqual(first.visible[0].performance,{...performance,stats:{pv:0,gmv:{amount:'17.1200',currency:'SGD'}}});
  assert.doesNotMatch(JSON.stringify(first),/private|deviceDigest|autoId|bindingKey/);
  const second=await page({index:2});
  assert.equal(second.visible.length,1);assert.equal(second.visible[0].offer.stock,20);
  assert.doesNotMatch(JSON.stringify(await send('overview')),/dateRange|offerObservedAt|product_card_ctr|private/);
  await f.db.query("UPDATE operations_products SET performance=performance||'{\"bindingKey\":\"other\"}'::jsonb WHERE shop_key=$1",[key]);
  assert.equal((await page()).visible[0].performance,undefined);
  await f.db.query('UPDATE operations_bindings SET revoked=true WHERE binding_key=$1',[bindingKey]);
  assert.equal((await page()).total,0);
});
