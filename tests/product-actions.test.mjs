import test,{afterEach} from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {hasSourceReference,readSourceReference} from './source-reference.mjs';
import {buildTitleEditRequest} from '../src/product-title-edit.js';
import {fetchTitleRequestInPage,performProductAction} from '../src/product-actions.js';

const originalFetch=globalThis.fetch;
afterEach(()=>{globalThis.fetch=originalFetch;});
const id='9007199254740993999',otherId='9007199254740994000',sellerId='9007199254740993001';
const origin='https://seller-us.tiktok.com';
const expected={sellerId,region:'US',origin};
const product={product_id:id,product_name:'原标题',product_status:4,audit_status:3,sale_regions:['US'],
  description:'原描述',images:[{uri:'tos/original',url_list:['https://example.test/item.jpg'],width:600,height:600,extra:'transport'}],
  warehouse:{warehouse_id:'88'},categories:[{id:'123',is_leaf:true}],submit_sale_platforms:[0],
  skus:[{id:'555',base_price:{region:'US',currency:'USD',sale_price:'1.25'},quantities:[{warehouse_id:'88',available_quantity:0}],future_field:'kept'}],
  logistics_services:[{id:'existing-service'}],some_product_field:{enabled:true}};
const schema={schema_context:{product_id:id,category_id:'123',page:3,product_type_list:['ProductType_Normal']},
  components:[{id:'title_comp',value:JSON.stringify(product.product_name),rules:[{rule_type:'MIN_LENGTH',rule_value:3}]},
    {id:'selling_method',value:'{"id":"FixedPrice"}'},{id:'another_comp',value:'{"keep":true}'}]};
const fixture=region=>Response.json({code:0,data:{global_seller:{global_seller_id:'1'},seller:{seller_id:sellerId,shop_region:region,seller_type:2}}});
const pageUrl=origin+'/homepage';

function titlePageFixture(fetch){
  // Evaluate only the serialized function, as chrome.scripting.executeScript does.
  return vm.runInNewContext('('+fetchTitleRequestInPage.toString()+')',{
    location:new URL(pageUrl),window:{fetch},AbortController,setTimeout,clearTimeout
  },{timeout:1000});
}

function merchantIdentityOnly(t){
  t.mock.method(globalThis,'fetch',async value=>{
    assert.equal(new URL(value).pathname,'/api/v3/seller/common/get');
    return fixture('US');
  });
}

test('标题更新保留 SKU、库存和未知字段，并在有参考源码时核对原版',()=>{
  const request=buildTitleEditRequest(product,schema,'标题更新测试');
  if(hasSourceReference){
    const source=readSourceReference('modules/d0c7994e6006c277ff7e.js');
    const original=vm.runInNewContext(source,{a3_0x147ff1(){},a3_0x10f8(){}},{timeout:1000});
    const exports={};
    original(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},exports);
    const plain=value=>JSON.parse(JSON.stringify(value));
    assert.deepEqual(plain(request),plain(exports.buildProductTitleEditRequest(product,schema,'标题更新测试')));
  }
  assert.equal(request.product_name,'标题更新测试');
  assert.deepEqual(request.some_product_field,product.some_product_field);
  assert.equal(request.skus[0].future_field,'kept');
  assert.equal(product.product_name,'原标题');
  assert.throws(()=>buildTitleEditRequest({...product,is_in_audit:true},schema,'标题更新测试'),/审核稿/);
  assert.throws(()=>buildTitleEditRequest(product,{...schema,schema_context:{...schema.schema_context,product_id:otherId}},'标题更新测试'),/不一致/);
});

test('下架使用原版地区平台值，部分失败保留精确的字符串 ID',async()=>{
  const host='https://seller-id.tokopedia.com';
  let sent;
  globalThis.fetch=async(value,options)=>{
    const url=new URL(value);
    if(url.pathname.endsWith('/seller/common/get'))return fixture('ID');
    sent={url,options,body:JSON.parse(options.body)};
    return Response.json({code:0,data:{failed_product_ids:[otherId]}});
  };
  const result=await performProductAction({action:'deactivate',productIds:[id,otherId],expected:{sellerId,origin:host,region:'ID'}},host+'/homepage',
    {sellerId,origin:host,query:{fp:'test-source-fingerprint',msToken:'do-not-send'}},async()=>{});
  assert.equal(sent.url.pathname,'/api/v1/product/products/deactivate');
  assert.equal(sent.url.searchParams.get('fp'),'test-source-fingerprint');
  assert.equal(sent.url.searchParams.has('msToken'),false);
  assert.deepEqual(sent.body,{product_ids:[id,otherId],sale_platforms:[0,1]});
  assert.deepEqual(result.succeeded,[id]);
  assert.equal(result.failed[0].id,otherId);
});

test('批量下架保留已确认结果，整组出错后停止后续分组',async()=>{
  const host='https://seller-id.tokopedia.com';
  const ids=Array.from({length:201},(_,index)=>String(9007199254740993000n+BigInt(index)));
  const groups=[],progress=[];
  globalThis.fetch=async(value,options)=>{
    if(new URL(value).pathname.endsWith('/seller/common/get'))return fixture('ID');
    groups.push(JSON.parse(options.body).product_ids);
    return groups.length===1?Response.json({code:0,data:{failed_product_ids:[ids[1]]}}):
      Response.json({code:12,message:'下架失败'});
  };
  const result=await performProductAction({action:'deactivate',productIds:ids,expected:{sellerId,origin:host,region:'ID'}},
    host+'/homepage',{sellerId,origin:host},async()=>{},undefined,(batch,total)=>progress.push([batch,total]));
  assert.deepEqual(groups,[ids.slice(0,100),ids.slice(100,200)]);
  assert.deepEqual(progress,[[1,3],[2,3]]);
  assert.deepEqual(result.succeeded,ids.slice(0,100).filter(id=>id!==ids[1]));
  assert.deepEqual(result.failed.map(entry=>entry.id),[ids[1]]);
  assert.deepEqual(result.unknown,ids.slice(100));
});

test('原版允许空销售方式组件，保留其原值而不阻止标题修改',()=>{
  for(const value of ['null','{}','{"id":null}']){
    const input={...schema,components:schema.components.map(field=>field.id==='selling_method'?{...field,value}:field)};
    const request=buildTitleEditRequest(product,input,'标题更新测试');
    assert.equal(request.product_name,'标题更新测试');
    assert.equal(request.components.some(field=>field.id==='selling_method'),false);
    if(hasSourceReference){
      const factory=vm.runInNewContext(readSourceReference('modules/d0c7994e6006c277ff7e.js'),{a3_0x147ff1(){},a3_0x10f8(){}},{timeout:1000});
      const original={};factory(()=>({defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});}}),{},original);
      assert.deepEqual(JSON.parse(JSON.stringify(request)),JSON.parse(JSON.stringify(original.buildProductTitleEditRequest(product,input,'标题更新测试'))));
    }
  }
});

test('删除遇人工验证时不重发，也不报告已删除',async()=>{
  const writes=[];
  globalThis.fetch=async(value,options)=>{
    if(new URL(value).pathname.endsWith('/seller/common/get'))return fixture('US');
    writes.push(JSON.parse(options.body));
    return Response.json({code:10000});
  };
  const result=await performProductAction({action:'delete',productIds:[id,otherId],expected},origin+'/homepage',null,async()=>{});
  assert.deepEqual(writes,[{product_ids:[id],is_delete_draft:false}]);
  assert.deepEqual(result.succeeded,[]);
  assert.deepEqual(result.unknown,[id]);
  assert.match(result.reason,/人工验证/);
});

test('当前店铺变更时，在任何写入之前拒绝',async()=>{
  globalThis.fetch=async(value,options)=>{
    assert.equal(options.method,undefined);
    assert.equal(new URL(value).pathname,'/api/v3/seller/common/get');
    return fixture('US');
  };
  await assert.rejects(performProductAction({action:'delete',productIds:[id],expected:{...expected,sellerId:'1234'}},origin+'/homepage',null,async()=>{}),/已切换/);
});

test('改标题在商家页读取详情和 schema，写入后检查实际读取结果',async t=>{
  const routes=[];
  let written;
  const title='已验证的新标题';
  merchantIdentityOnly(t);
  const requestInPage=titlePageFixture(async(value,options)=>{
    const url=new URL(value);
    routes.push(url.pathname);
    assert.equal(url.origin,origin);
    assert.equal(url.searchParams.get('seller_id'),sellerId);
    assert.equal(url.searchParams.get('fp'),'merchant-fixture');
    assert.equal(url.searchParams.has('msToken'),false);
    assert.equal(options.mode,'cors');
    assert.equal(options.credentials,'include');
    assert.equal(options.redirect,'error');
    assert.equal(options.headers['x-tt-oec-region'],'US');
    assert.equal(options.headers['agw-js-conv'],'str');
    if(url.pathname.endsWith('/product/get')){
      assert.equal(options.method,'GET');
      assert.equal(options.body,undefined);
      assert.equal(url.searchParams.get('product_id'),id);
      const text=JSON.stringify({code:0,data:{product:{...product,product_name:written?.product_name??product.product_name}}});
      return new Response(text.replace('"product_id":"'+id+'"','"product_id":'+id));
    }
    assert.equal(options.method,'POST');
    if(url.pathname.endsWith('/get_schema_v2')){
      assert.equal(JSON.parse(options.body).schema_context.product_id,id);
      return Response.json({code:0,data:schema});
    }
    written=JSON.parse(options.body);
    return new Response('{"code":0,"data":{"product_id":'+id+',"is_in_audit":false,"sale_platform_statuses":[{"code":0}]}}');
  });
  const pageContext={sellerId,origin,query:{fp:'merchant-fixture',msToken:'fixture-not-forwarded'}};
  const result=await performProductAction({action:'title',productIds:[id],expected,title,previousTitle:product.product_name},pageUrl,pageContext,async()=>{},requestInPage);
  assert.deepEqual(routes,['/api/v1/product/local/product/get','/api/v1/product/comp/get_schema_v2','/api/v1/product/local/product/edit','/api/v1/product/local/product/get']);
  assert.equal(written.product_name,title);
  assert.deepEqual(result,{succeeded:[id],failed:[],unknown:[],status:'updated'});
});

test('原版顶层编辑 schema 可用，接受写入后读回未更新保留已提交状态',async t=>{
  const title='还未在商家页反映的新标题';
  merchantIdentityOnly(t);
  const requestInPage=titlePageFixture(async value=>{
    const url=new URL(value);
    if(url.pathname.endsWith('/product/get'))return Response.json({code:0,data:{product}});
    if(url.pathname.endsWith('/get_schema_v2'))return Response.json({code:0,...schema});
    return Response.json({code:0,data:{product_id:id,is_in_audit:false,sale_platform_statuses:[{code:0}]}},
      {headers:{'x-tt-verify-id':'ordinary','x-ware-csrf-token':'required'}});
  });
  const result=await performProductAction({action:'title',productIds:[id],expected,title,previousTitle:product.product_name},pageUrl,null,async()=>{},requestInPage);
  assert.deepEqual(result.succeeded,[id]);
  assert.deepEqual(result.unknown,[]);
  assert.equal(result.status,'updated');
  assert.equal(result.verification,'unconfirmed');
});

test('商家页导航不发送新请求，标题提交遇人工验证只提交一次',async t=>{
  merchantIdentityOnly(t);
  let writes=0;
  const requestInPage=titlePageFixture(async value=>{
    const path=new URL(value).pathname;
    if(path.endsWith('/product/get'))return Response.json({code:0,data:{product}});
    if(path.endsWith('/get_schema_v2'))return Response.json({code:0,data:schema});
    writes++;
    return new Response('challenge',{status:403,headers:{'bdturing-verify':'fixture-only'}});
  });
  assert.equal(await requestInPage(origin+'/product/manage',origin+'/api/v1/product/local/product/edit','US','{}'),null);
  assert.equal(writes,0);
  const result=await performProductAction({action:'title',productIds:[id],expected,title:'已验证的新标题',previousTitle:product.product_name},
    pageUrl,null,async()=>{},requestInPage);
  assert.equal(writes,1);
  assert.deepEqual(result.unknown,[id]);
  assert.deepEqual(result.succeeded,[]);
  assert.match(result.reason,/人工验证/);
});
