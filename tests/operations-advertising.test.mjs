import assert from 'node:assert/strict';
import test from 'node:test';
import {advertisingReport,adWindow,initialCampaigns} from '../operations-service/advertising-samples.mjs';
import {adReport,identity,visibleAds,orderAds,comparison,metricText} from '../operations-service/web-ad-model.js';
import {dailyGraph} from '../operations-service/web-ad-chart.js';
import {adsMarkup} from '../operations-service/web-ads.js';

const now=Date.UTC(2026,11,15);
const fetchSample=(account='',period='14',start,end)=>{
  const input={account,period,start,end};
  return adReport(advertisingReport(initialCampaigns(now),input,now),input);
};
const state={stores:[],query:'',status:'all',size:10,page:1};
const total=(rows,key)=>rows.reduce((s,r)=>s+Math.round((r[key]??0)*100),0)/100;
test('183: local exercise is opt-in and separate from publisher accounts and empty states',()=>{
  for(const enabled of [false,true]){
    assert.doesNotMatch(adsMarkup({page:'ads'},enabled),/data-advertising/);
    assert.match(adsMarkup({page:'ads'},enabled,true),/data-advertising/);
    assert.doesNotMatch(adsMarkup({page:'ads/publish'},false,enabled),/data-advertising|data-publishing/);
  }
});
test('183: advertiser and campaign form the key, including duplicate campaign IDs across shops',()=>{
  const data=fetchSample();
  assert.equal(data.accounts.length,4);
  assert.equal(data.shops.length,5);
  assert.equal(data.plans.length,18);
  assert.equal(new Set(data.plans.map(identity)).size,18);
  const first=visibleAds(data,state);
  assert.equal(first.hidden,2);
  assert.equal(first.rows.length,16);
  assert.equal(first.current.length,10);
  assert.equal(first.pages,2);
  assert.equal(visibleAds(data,{...state,page:2}).current.length,6);
  assert.equal(visibleAds(data,{...state,showOld:true}).rows.length,18);
  assert.equal(visibleAds(data,{...state,status:'balance'}).rows.length,1);
  assert.equal(visibleAds(data,{...state,status:'moved'}).rows.length,1);
  assert.equal(visibleAds(data,{...state,status:'off'}).rows.some(p=>!p.editable&&p.cost>0),true);
  assert.equal(first.rows.findLastIndex(r=>r.enabled)<first.rows.findIndex(r=>!r.enabled),true);
  assert.deepEqual(visibleAds(data,{...state,query:' 11001 '}).rows.map(identity),['8101/11001','8102/11001']);
  assert.deepEqual(visibleAds(data,{...state,query:' ciTY ',stores:['s2']}).rows.map(identity),['8101/11002']);
  assert.equal(visibleAds(data,{...state,query:'city',stores:['s1','s4']}).rows.length,0);
  const without=fetchSample('8104');
  assert.equal(without.plans.length,0);
  assert.equal(without.shops.length,1);
  assert.equal(without.summary.orders,null);
});
test('183/186: missing, no spend and actual zero orders remain distinct, percentages have safe denominators',()=>{
  const west=fetchSample('8101');
  const missing=west.plans.find(p=>p.id==='11009');
  const incomplete=west.plans.find(p=>p.id==='11007');
  assert.equal(west.partial,true);
  for(const key of ['orders','cost','roi','revenue'])assert.equal(missing[key],null);
  assert.equal(incomplete.syncedAt,null);
  assert.equal(incomplete.budget,null);
  const idle=west.days.find(day=>day.date==='2026-12-11');
  assert.deepEqual(idle,{date:'2026-12-11',cost:0,revenue:0,orders:0,roi:null,costPerOrder:null});
  for(const direction of ['asc','desc']){
    assert.equal(orderAds(west.plans,{key:'cost',direction}).at(-1).id,missing.id);
    assert.equal(orderAds(west.plans,{key:'budget',direction}).at(-1).id,incomplete.id);
  }
  assert.equal(metricText('cost',null,'USD'),'—');
  assert.equal(metricText('orders',0),'0');
  assert.equal(comparison(0,0,14),'');
  assert.equal(comparison(100.03,100,14),'比前 14 天持平');
  assert.equal(comparison(12,8,7),'比前 7 天 ↑50.0%');
});
test('186: local date cutovers, 365-day lookback and DST are calendar windows, not a UTC cutoff',()=>{
  assert.deepEqual(adWindow({period:'14'},now,'America/Los_Angeles'),{start:'2026-12-01',end:'2026-12-14',length:14});
  assert.deepEqual(adWindow({period:'14'},now,'Asia/Bangkok'),{start:'2026-12-02',end:'2026-12-15',length:14});
  for(const stamp of [Date.UTC(2026,2,9,6,59),Date.UTC(2026,10,2,7,59)]){
    const p=adWindow({period:'7'},stamp,'America/Los_Angeles');
    assert.equal(p.end.endsWith(stamp===Date.UTC(2026,2,9,6,59)?'03-08':'11-01'),true);
    assert.equal((Date.parse(p.end)-Date.parse(p.start))/86400000,6);
  }
  for(const [start,end] of [['2026-02-29','2026-02-29'],['2025-12-14','2026-12-14'],['2026-12-15','2026-12-15'],['2026-03-02','2026-03-01'],['','']]){
    assert.throws(()=>fetchSample('8101','custom',start,end),{status:400});
  }
  for(const period of ['15',null,{},7])assert.throws(()=>fetchSample('8101',period),{status:400});
  assert.throws(()=>fetchSample('unknown'),{status:400});
  assert.throws(()=>advertisingReport([],{account:'',period:'7',external:true},now),{status:400});
  assert.equal(fetchSample('8103','custom','2026-01-01','2026-12-15').days.length,349);
  assert.equal(fetchSample('8103','custom','2026-12-11','2026-12-11').days.length,1);
  assert.equal(fetchSample('8101','custom','2002-12-11','2002-12-11').summary.orders,null);
});
test('186: single-currency reports reconcile each date and plan to the cards, including 365 days',()=>{
  for(const id of ['8101','8102','8103'])for(const selection of [['7'],['14'],['custom','2025-12-15','2026-12-14']]){
    const d=fetchSample(id,...selection);
    assert.equal(d.days.length,selection[0]==='custom'?365:Number(selection[0]));
    assert.ok(d.plans.every(p=>p.account===id&&p.currency===d.currency));
    assert.equal(d.mixed,false);
    for(const col of ['orders','cost','revenue']){
      assert.equal(total(d.days,col),d.summary[col]);
      assert.equal(total(d.plans,col),d.summary[col]);
    }
    assert.ok(Math.abs(d.summary.roi-d.summary.revenue/d.summary.cost)<1e-10);
    assert.ok(Math.abs(d.summary.costPerOrder-d.summary.cost/d.summary.orders)<1e-10);
    assert.equal(dailyGraph(d,['cost','orders','roi']).includes('NaN'),false);
    assert.equal(d.other.some(o=>d.plans.some(p=>p.id===o.id)),false);
  }
  const last=fetchSample('8102','custom','2026-11-17','2026-11-30');
  assert.deepEqual(fetchSample('8102').previous,last.summary);
});
test('183/186: different currencies never share a monetary total, graph or unverified ratio',()=>{
  const data=fetchSample();
  assert.equal(data.mixed,true);
  assert.equal(data.days.length,15);
  assert.equal(data.summary.orders,1001);
  assert.equal(total(data.days,'orders'),data.summary.orders);
  assert.equal(total(data.plans,'orders'),data.summary.orders);
  for(const row of [...data.days,data.summary,data.previous]){
    for(const key of ['cost','revenue','costPerOrder','roi'])assert.equal(row[key],null);
  }
  const graph=dailyGraph(data,['cost','orders','roi']);
  assert.match(graph,/ad-line-orders/);
  assert.doesNotMatch(graph,/ad-line-(cost|roi)/);
  assert.ok(data.plans.some(p=>p.currency==='USD'&&p.cost>0));
  assert.ok(data.plans.some(p=>p.currency==='THB'&&p.cost>0));
});
test('183/186: reject mismatched, duplicate, incomplete and corrupt report snapshots',()=>{
  const source=fetchSample();
  for(const bad of [d=>d.plans.push(d.plans[0]),d=>d.plans[1].account='nope',d=>d.plans[0].cost='0',
    d=>d.accounts[1].currency='THB',d=>d.days.reverse(),d=>d.previous.cost=0,d=>d.summary.orders=NaN,
    d=>d.plans[1].shop='none',d=>d.other[1].account='none',d=>d.periods['8102'].end='1998-11-11']){
    const d=structuredClone(source);bad(d);
    assert.throws(()=>adReport(d,{account:'',period:'14'}),/报表不完整/);
  }
  assert.throws(()=>adReport(source,{account:'8103',period:'14'}));
});
