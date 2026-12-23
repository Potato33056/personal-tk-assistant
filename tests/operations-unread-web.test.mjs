import {test} from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {readView,websiteScope,customerUnreadCount} from '../operations-service/web-filters.js';
import {overview,customerReminder,customerClock,watchCustomerUnread} from '../operations-service/web-overview.js';
import {customerCell,renderWebsite} from '../operations-service/web-dashboard.js';
import {lastSync} from '../operations-service/web-metrics.js';

const now=Date.parse('2026-12-23T06:00:00Z');
const unread=(count,extra={})=>({count,status:'ok',scope:'shop',observedAt:now,confirmedAt:now,expiresAt:now+180_000,...extra});
const site=(key,count,extra={})=>({key,region:'TH',name:key,sellerId:key,snapshot:{},customerUnread:unread(count),...extra});
const scope=(shops,url='/tk',opts={customer:{now}})=>
  websiteScope(shops,readView(new URL(url,'https://example.invalid')),now,opts);
const page=view=>renderWebsite(view,{empty:false,demo:view.demo});

test('customer alert counts positive confirmed active sites once and links to the same filtered shops',()=>{
  const shops=[site('One',5,{ignored:true}),site('Two',0),site('Three',11,{shelved:true}),site('Four',8,{region:'MX'})];
  const view=scope(shops,'/tk?region=TH&keyword=o');
  const alert=customerReminder(view);
  assert.match(alert,/<strong>5<\/strong> 条客户消息未读/);
  assert.match(alert,/涉及 1 家店/);
  assert.equal(customerReminder({...view,stores:[...view.stores,shops[0]]}),alert);
  const target=alert.match(/href="([^"]+)"/)[1].replaceAll('&amp;','&');
  assert.match(target,/keyword=o&region=TH&tag=customer_unread/);
  const list=scope(shops,target);
  assert.deepEqual(list.rows.map(row=>row.key),['One']);
  assert.match(page(list),/客户消息未读[\s\S]+data-customer-site="One"/);
  assert.doesNotMatch(page(list),/data-customer-site="Two"/);
  assert.match(overview(scope(shops)),/<strong>13<\/strong> 条客户消息未读/);
  assert.equal(scope(shops).metrics.unreplied.length,0);
  assert.doesNotMatch(page(scope(shops,'/tk/shops?shelved=1')),/data-customer-site|customer_unread/);
});

test('only confirmed fresh integers count, and the previous success cannot create an actionable reminder',()=>{
  const shop=site('One',0);
  assert.equal(customerReminder(scope([shop])),'');
  assert.match(customerCell(shop,{now}),/^0<small>/);
  for(const extra of [{status:'failed'},{status:'denied'},{status:'limited'},{status:'blocked'},{status:'login'},
    {status:'stale'},{scope:'unknown'},{observedAt:0},{observedAt:now+1},{expiresAt:now},{count:'5'},{count:1.5},{count:-1}]){
    shop.customerUnread=unread(5,extra);
    assert.equal(customerUnreadCount(shop,{now}),null);
    assert.match(customerCell(shop,{now}),/^—/);
    assert.doesNotMatch(overview(scope([shop])),/data-ops-pending="customer"/);
    assert.equal(scope([shop],'/tk/shops?tag=customer_unread').total,0);
  }
  shop.customerUnread=unread(5,{status:'failed'});
  assert.match(customerCell(shop,{now}),/读取失败.*上次成功 5/);
  shop.customerUnread=unread(5,{scope:'unknown'});
  assert.match(customerCell(shop,{now}),/统计范围未确认/);
  assert.doesNotMatch(customerCell(shop,{now}),/上次成功/);
  shop.customerUnread=unread(5);
  assert.match(customerCell(shop,{now:now+180_000}),/已过期.*上次成功 5/);
  assert.match(customerCell(shop,{now,offline:true}),/更新中断.*上次成功 5/);
  delete shop.customerUnread;
  assert.match(customerCell(shop,{now}),/待同步/);
  assert.doesNotMatch(page(scope([shop],'/tk/shops',{})),/data-customer-site|customer_unread/);
  assert.doesNotMatch(page(scope([shop],'/tk/shops',{demo:true,customer:{now}})),/data-customer-site|customer_unread/);
});

function monitor(t,request,count=0,extra={}){
  t.mock.timers.enable({apis:['Date','setTimeout'],now:now-86400000});
  const shop=site('One',count);
  const data={shops:[shop],customerUnreadAt:now,customerStarted:Date.now(),customerUnreadVersion:'account.0'};
  const paints=[],events=[];
  const stop=watchCustomerUnread(data,request,{
    paint:()=>paints.push(customerUnreadCount(shop,customerClock(data))),
    refresh:()=>events.push('refresh'),expired:()=>events.push('expired')
  },extra.immediate);
  t.after(stop);
  return {shop,data,paints,events,stop,tick:async ms=>{t.mock.timers.tick(ms);await setImmediate();}};
}
const result=(version,count,at)=>({version,now:at,shops:[{key:'One',customerUnread:unread(count,{observedAt:at,expiresAt:at+180_000})}]});

test('visible web poll applies 0 → 5 → 0, skips unchanged paints and never changes other sync times',async t=>{
  const calls=[];
  const responses=[result('account.1',5,now+60_000),{version:'account.1',now:now+120_000,unchanged:true},
    result('account.2',0,now+180_000)];
  const {tick,shop,paints,data}=monitor(t,route=>{calls.push(route);return responses.shift();});
  const latest=lastSync(shop);
  assert.equal(customerClock(data).now,now);
  await tick(59_999);
  assert.equal(calls.length,0);
  await tick(1);
  await tick(60_000);
  await tick(60_000);
  assert.deepEqual(calls,['account.0','account.1','account.1'].map(v=>'overview?view=customerUnread&version='+v));
  assert.deepEqual(paints,[5,0]);
  assert.equal(lastSync(shop),latest);
});

test('expiry is independent of delayed network response and an inactive view ignores late arrivals',async t=>{
  const {promise,resolve}=Promise.withResolvers();
  const {tick,paints,stop,shop}=monitor(t,()=>promise,5,{immediate:true});
  await tick(0);
  await tick(179_999);
  assert.deepEqual(paints,[]);
  await tick(1);
  assert.deepEqual(paints,[null]);
  stop();
  resolve(result('account.1',9,now+180_000));
  await tick(60_000);
  assert.equal(shop.customerUnread.count,5);
  assert.deepEqual(paints,[null]);
});

test('network interruption suppresses totals and unchanged server data can recover only while fresh',async t=>{
  let calls=0;
  const {tick,paints,data}=monitor(t,()=>{
    if(!calls++)throw new Error('offline');
    return {version:'account.0',now:now+120_000,unchanged:true};
  },5);
  await tick(60_000);
  assert.equal(customerClock(data).offline,true);
  await tick(60_000);
  assert.equal(customerClock(data).offline,false);
  assert.deepEqual(paints,[null,5]);
  await tick(60_000);
  assert.deepEqual(paints,[null,5,null]);
});

test('session or binding revision change drops previous values before reloading the full account',async t=>{
  const {tick,shop,paints,events}=monitor(t,()=>result('rebound.1',9,now),5,{immediate:true});
  await tick(0);
  assert.deepEqual(events,['refresh']);
  assert.deepEqual(paints,[null]);
  assert.equal(shop.customerUnread,undefined);
});

test('a 401 ends polling without publishing stale counts',async t=>{
  const {tick,events,paints}=monitor(t,()=>{throw Object.assign(new Error(),{status:401});},5);
  await tick(60_000);
  await tick(60_000);
  assert.deepEqual(events,['expired']);
  assert.deepEqual(paints,[]);
});
