import test from 'node:test';
import assert from 'node:assert/strict';
import {readOpportunityProductCandidates} from '../src/opportunity-adapter.js';

const pageUrl='https://seller.tiktokshopglobalselling.com/product/opportunity';
const sellerId='9007199254740993123';
const categoryId='9007199254740993124';
const context={sellerId,region:'TH',origin:'https://api16-normal-sg.tiktokshopglobalselling.com',pageUrl};
const listPath='/api/v1/product/local/products/list';
const pageContext={sellerId,origin:new URL(pageUrl).origin,query:{fp:'merchant-fingerprint',msToken:'unused-token'}};
const product=(ids,stock,categories=[])=>`{"product_id":${ids},"product_name":"商品 ${ids}","categories":[${categories}],"total_available_stock":${stock}}`;
const category=(id,level)=>`{"id":${id},"level":${level}}`;
const exactId='9007199254740993125',secondId='9007199254740993126',outId='9007199254740993127',otherId='9007199254740993128';
const exact=product(exactId,5,[category('12',2),category(categoryId,3)]);
const second=product(secondId,2,[category('11',1),category(categoryId,2),'{"id":"","level":3}']);
const out=product(outId,0,[category(categoryId,3)]);
const other=product(otherId,1,[category('12',2)]);

function mockShop(t, pageResponse, onIdentity){
  const calls=[];
  let identityReads=0;
  t.mock.method(globalThis,'fetch',async(input,init)=>{
    const url=new URL(input);
    calls.push({url,init});
    if(url.pathname==='/api/v3/seller/common/get'){
      const id=onIdentity?.(++identityReads)??sellerId;
      return new Response(`{"code":0,"data":{"seller":{"seller_id":${id},"shop_region":"TH","seller_type":1}}}`);
    }
    assert.equal(url.pathname,listPath);
    return pageResponse(Number(url.searchParams.get('page_number')));
  });
  return calls;
}

const list=(products,total=4,size=2)=>new Response(`{"code":0,"data":{"products":[${products}],"total_product_count":${total},"page_size":${size}}}`);
const read=(opportunities,current=context,assertCurrent=async()=>{})=>readOpportunityProductCandidates({opportunities,context:current},pageUrl,pageContext,assertCurrent);

test('reads complete merchant inventory then applies the original leaf category, second category and positive-stock rules',async t=>{
  const calls=mockShop(t,page=>list(page===1?[exact,out]:[second,other]));
  const result=await read([{lead_id:'1',level3_cate_name_key:'magellan_'+categoryId},
    {lead_id:'2',level3_cate_name_key:'magellan_456'}, {lead_id:'3'}]);
  assert.equal(result.total,4);
  assert.deepEqual(result.matches.map(({opportunityId,matchByCategory,products})=>[opportunityId,matchByCategory,products.map(product=>product.id)]),[
    ['1',true,[exactId,secondId]],['2',false,[exactId,secondId,otherId]],['3',false,[exactId,secondId,otherId]]
  ]);
  const inventory=calls.filter(call=>call.url.pathname===listPath);
  assert.deepEqual(inventory.map(({url})=>[url.searchParams.get('page_number'),url.searchParams.get('page_size')]),[['1','50'],['2','2']]);
  for(const {url,init} of inventory){
    assert.equal(url.origin,context.origin);
    assert.equal(url.searchParams.get('fp'),'merchant-fingerprint');
    assert.equal(url.searchParams.get('oec_seller_id'),sellerId);
    assert.equal(url.searchParams.get('tab_id'),'2');
    assert.equal(url.searchParams.has('category_ids'),false);
    assert.equal(url.searchParams.has('msToken'),false);
    assert.equal(init.method,'GET');
    assert.equal(init.credentials,'include');
  }
});

test('rejects incomplete pages, session verification and shop changes',async t=>{
  await t.test('duplicate product IDs fail the full snapshot',async t=>{
    mockShop(t,page=>list(page===1?[exact,out]:[exact,other]));
    await assert.rejects(read([{lead_id:'1'}]),/读取不完整（3\/4）/);
  });
  await t.test('changing shop total fails the full snapshot',async t=>{
    mockShop(t,page=>page===1?list([exact,out]):list([other,second],5));
    await assert.rejects(read([{lead_id:'1'}]),/商品总数或分页发生变化/);
  });
  await t.test('passes the merchant verification response through',async t=>{
    mockShop(t,()=>new Response('{"code":10000}'));
    await assert.rejects(read([{lead_id:'1'}]),/完成人工验证/);
  });
  await t.test('rejects an identity changed during the first read',async t=>{
    const calls=mockShop(t,()=>list([exact],1),index=>index===2?otherId:sellerId);
    await assert.rejects(read([{lead_id:'1'}]),{scopeChanged:true});
    assert.equal(calls.length,3);
  });
  await t.test('rejects a different opportunity page without requests',async t=>{
    const calls=mockShop(t,()=>list([exact],1));
    await assert.rejects(read([{lead_id:'1'}],{...context,pageUrl:pageUrl+'/other'}),{scopeChanged:true});
    assert.equal(calls.length,0);
  });
  await t.test('stops pagination when the merchant tab changes after the first read',async t=>{
    const calls=mockShop(t,()=>list([exact,out]));
    await assert.rejects(read([{lead_id:'1'}],context,async()=>{throw Object.assign(new Error('页面切换'),{scopeChanged:true});}),{scopeChanged:true});
    assert.equal(calls.filter(call=>call.url.pathname===listPath).length,1);
  });
});
