import test from 'node:test';
import assert from 'node:assert/strict';
import {readCustomerUnread} from '../src/operations-unread-read.js';

const sellerId='9007199254740993235',near='9007199254740993234';
const shop={sellerId,region:'TH',bindingKey:'123TH',sellerType:1,origin:'https://api16-normal-sg.tiktokshopglobalselling.com'};
const agent={im_customer_service_id:'510',im_shop_id:'130'};
const self={shop_region:'TH',oec_shop_id:sellerId,im_shop_id:'130',customer_service_info:agent,
  is_main_account:true,is_single_customer_service_shop:true};
const info='get_shop_and_customer_service_info',metrics='get_shop_live_metrics';
const row=count=>({oec_shop_id:sellerId,unread_count:count});
const data=count=>({shop_live_metrics:[{oec_shop_id:near,unread_count:77},row(count),
  {oec_shop_id:'3',unread_count:40},{oec_shop_id:'4',unread_count:6}],delay_seconds:'90'});

function fixture(t){
  const calls=[];
  const f={calls,first:self,stats:data(5),bound:{shop,assertPage:async()=>{}}};
  t.mock.method(globalThis,'fetch',async(address,init)=>{
    const url=new URL(address),type=url.pathname.split('/').pop();
    calls.push({url,init,type});
    if(f.intercept){
      const reply=f.intercept(type);
      if(reply)return reply;
    }
    const value=type===metrics?f.stats:calls.length===1?f.first:f.last??f.first;
    return Response.json({code:0,data:value});
  });
  f.read=async()=>{calls.length=0;return readCustomerUnread(f.bound);};
  return f;
}

test('tabless read exports only the local unread snapshot across 0 → 5 → 0 with four shops',async t=>{
  const f=fixture(t);
  for(const count of [0,'5','0']){
    f.stats=data(count);
    assert.deepEqual(await f.read(),{count:Number(count),scope:'shop',delaySeconds:90});
    assert.deepEqual(f.calls.map(c=>c.type),[info,metrics,info]);
    for(const {url,init,type} of f.calls){
      assert.equal(url.origin,shop.origin);
      assert.equal(url.pathname,'/api/v1/shop_im/shop/user/'+type);
      assert.equal(init.method??'GET','GET');
      assert.equal(init.body,undefined);
      assert.equal(init.credentials,'include');
      assert.equal(init.redirect,'error');
      assert.equal(init.cache,'no-store');
      assert.equal(init.referrerPolicy,'no-referrer');
      assert.deepEqual(Object.fromEntries(url.searchParams),type===info?
        {PIGEON_BIZ_TYPE:'1',cb_shop_region:'TH',aid:'6556'}:
        {locale:'zh-CN',language:'zh-CN',oec_seller_id:sellerId,seller_id:sellerId,aid:'6556',
          app_name:'i18n_ecom_shop',need_unread_count:'true'});
    }
  }
});

test('a simulated MX seller uses the verified regional origin only and does not invent a delay',async t=>{
  const f=fixture(t);
  f.bound.shop={...shop,sellerType:2,region:'MX',origin:'https://seller-mx.tiktok.com'};
  f.first={...self,shop_region:'MX'};
  f.stats={shop_live_metrics:[row(1)]};
  assert.deepEqual(await f.read(),{count:1,scope:'shop'});
  assert.ok(f.calls.every(call=>call.url.origin===f.bound.shop.origin));
  assert.equal(f.calls[0].url.searchParams.get('cb_shop_region'),'MX');
});

test('long integer tokens are matched without rounding adjacent shop IDs',async t=>{
  const f=fixture(t);
  f.intercept=type=>new Response(JSON.stringify({code:'0',data:type===info?self:data(8)})
    .replaceAll('"'+near+'"',near).replaceAll('"'+sellerId+'"',sellerId));
  assert.deepEqual(await f.read(),{count:8,scope:'shop',delaySeconds:90});
});

test('an unconfirmed team or non-owner scope stays separate even for an exact site match',async t=>{
  const f=fixture(t);
  for(const patch of [{is_main_account:false},{is_single_customer_service_shop:false},
    {is_main_account:'true'},{is_single_customer_service_shop:undefined}]){
    f.first={...self,...patch};
    assert.deepEqual(await f.read(),{count:5,scope:'unknown',delaySeconds:90});
  }
});

test('wrong shop or customer service identity stops before the metrics request',async t=>{
  const f=fixture(t);
  for(const patch of [{shop_region:'SG'},{oec_shop_id:near},{im_shop_id:'131'},
    {customer_service_info:null},{customer_service_info:{...agent,im_customer_service_id:[]}}]){
    f.first={...self,...patch};
    await assert.rejects(f.read(),{scopeChanged:true});
    assert.equal(f.calls.length,1);
  }
});

test('same-site changes of agent, account permissions or IM store invalidate the response',async t=>{
  const f=fixture(t);
  for(const patch of [{customer_service_info:{...agent,im_customer_service_id:'511'}},
    {im_shop_id:'131',customer_service_info:{...agent,im_shop_id:'131'}},
    {is_main_account:false},{is_single_customer_service_shop:false}]){
    f.last={...self,...patch};
    await assert.rejects(f.read(),{scopeChanged:true});
    assert.equal(f.calls.length,3);
  }
});

test('refuse unmatched, duplicate, malformed or missing counts without substituting queue depth or replies',async t=>{
  const f=fixture(t);
  for(const rows of [null,{},[],[row(2),row(0)],[{oec_shop_id:near,unread_count:3}],
    [{oec_shop_id:sellerId,queue_length:4,unresponsive_conversation_count:6}],
    ...[false,[],null,-1,0.5,'',' ','2.0','2+','4e2','9007199254740992'].map(count=>[row(count)])]){
    f.stats={shop_live_metrics:rows};
    await assert.rejects(f.read(),/未读/);
    assert.equal(f.calls.length,2);
  }
});

test('reject untrusted endpoints, missing binding or already rounded seller IDs before any request',async t=>{
  const f=fixture(t);
  for(const patch of [{origin:'https://other.invalid'},{origin:'https://seller-mx.tiktok.com'},
    {bindingKey:''},{sellerId:Number(sellerId)},{sellerId:'1e6'},{sellerType:2}]){
    f.bound.shop={...shop,...patch};
    await assert.rejects(f.read(),{scopeChanged:true});
    assert.equal(f.calls.length,0);
  }
});

test('merchant pause, login and access errors are distinct and never echo the raw response',async t=>{
  const f=fixture(t);
  for(const [reply,flags] of [
    [new Response('private',{status:403}),{merchantStatus:403}],
    [new Response('private',{status:401}),{merchantStatus:401}],
    [new Response('private',{status:429}),{rateLimited:true}],
    [new Response('private',{headers:{'bdturing-verify':'1'}}),{manualVerification:true}],
    [Response.json({code:10000,message:'private'}),{manualVerification:true}],
    [Response.json({code:1,message:'private too many requests'}),{rateLimited:true}],
    [Response.json({code:0,data:null,message:'private'}),{}],
    [new Response('private'),{}]
  ]){
    f.intercept=type=>type===metrics&&reply;
    await assert.rejects(f.read(),error=>{
      assert.doesNotMatch(error.message,/private/);
      for(const [key,value] of Object.entries(flags))assert.equal(error[key],value);
      return true;
    });
    assert.equal(f.calls.length,2);
  }
});

test('lost merchant access during a request cancels remaining reads',async t=>{
  const f=fixture(t);
  f.bound.assertPage=async()=>{if(f.calls.length===2)throw Object.assign(Error(),{scopeChanged:true});};
  await assert.rejects(f.read(),{scopeChanged:true});
  assert.equal(f.calls.length,2);
});
