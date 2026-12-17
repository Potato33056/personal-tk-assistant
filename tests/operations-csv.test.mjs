import {test} from 'node:test';
import assert from 'node:assert/strict';
import {csvName,csvQuery,validCsvQuery,appealCodes,penaltyCodes} from '../operations-service/web-csv.js';
import {demoShops} from '../operations-service/web-demo.js';
import {pageUrl,readView,websiteScope} from '../operations-service/web-filters.js';
import {fixture} from '../operations-service/acceptance-fixture.mjs';

const now=Date.UTC(2026,11,17),day=86400000,origin='http://127.0.0.1:18497';
const shop={sellerId:'9007199254740993100',region:'TH',origin:'https://seller-th.tiktok.com',
  name:'模拟店',bindingKey:'9007199254740993200TH'};
const sites=[{...shop,key:'mock-th'}];
const make=(page,options={},records=sites)=>websiteScope(records,
  readView(new URL(pageUrl(page,options),origin)),now);
const params=(...args)=>Object.fromEntries(csvQuery(make(...args)));

test('93: use the applied deadline window, independently of quick urgency, time order and chart totals',()=>{
  const shops=demoShops(now);
  for(const [days,count] of [[1,1],[3,4],[7,10],[30,12],[90,12],[0,42],[91,42],['1.5',42]]){
    const result=make('violations',{dueDays:days},shops);
    assert.equal(result.total,count,String(days));
    assert.equal(result.allMetrics.due30.length,12);
  }
  const urgent=make('violations',{dueSoon:1},shops);
  const card=make('violations',{dueDays:3,sort:'deadline'},shops);
  assert.equal(urgent.total,4);
  assert.deepEqual(urgent.rows.map(r=>r.record.record_id).sort(),card.rows.map(r=>r.record.record_id).sort());
  assert.notEqual(urgent.rows[0].record.record_id,card.rows[0].record.record_id);
  assert.equal(csvQuery(urgent).toString(),'dueSoon=1');
  assert.equal(csvQuery(card).toString(),'dueDays=3&sort=deadline');
  const records=[0,30*day,30*day+1,90*day,90*day+1].map((delta,i)=>({
    record_id:String(i+1),can_appeal:true,appeal_status:1,appeal_deadline:now+delta,create_time:now-i*1000
  }));
  const one={...sites[0],snapshot:{violations:{records}}};
  const wide=make('violations',{dueDays:'90',sort:'deadline'},[one]);
  assert.deepEqual(wide.rows.map(r=>r.record.record_id),['2','3','4']);
  assert.equal(wide.metrics.due30.length,1);
  assert.equal(make('violations',{dueDays:90},[{...one,ignored:true}]).total,0);
  assert.equal(make('violations',{dueDays:90},[{...one,shelved:true}]).total,0);
});

test('93: encode all confirmed appeals and punishment filters, omitting page, display size and legacy store scopes',()=>{
  const raw='A & B / 雾灯 + 2';
  const base={keyword:raw,shop:'mock-th',region:'TH',appeal:'actionable',kind:'severe',punishment:'限单',reason:raw,
    dueSoon:'1',period:'7',sort:'time_asc',size:50,index:3};
  assert.deepEqual(params('violations',base),{keyword:raw,shop:shop.sellerId,country:'TH',appeal:'pending',kind:'severe',
    punishment:'order_limit',reason:raw,dueSoon:'1',days:'7',sort:'time_asc'});
  assert.deepEqual(params('violations',{sort:'deadline_desc',dueDays:30,dueSoon:1}),{dueDays:'30',sort:'deadline_desc'});
  assert.deepEqual(params('violations',{sort:'created',direction:'desc'}),{});
  assert.equal(appealCodes.size,8);
  assert.equal(penaltyCodes.size,11);
  for(const [choices,key] of [[appealCodes,'appeal'],[penaltyCodes,'punishment']]){
    for(const [title,code] of choices){
      assert.equal(params('violations',{[key]:title})[key],code);
      assert.equal(make('violations',{[key]:code}).view[key],title);
    }
  }
  for(const field of ['storeKind','unreplied','status','storeQuery','appeal','punishment','sort']){
    assert.throws(()=>params('violations',{[field]:'1'}),/条件/);
  }
  const more=[...sites,{...sites[0],region:'US',key:'mock-us'}];
  for(const list of ['deposits','funds','violations']){
    assert.throws(()=>params(list,{shop:'mock-th'},more),/唯一/);
    assert.throws(()=>params(list,{shop:'no-longer-bound'}),/唯一/);
  }
});

test('142/153: omit pagination, inactive filters and currency group order, preserve assigned sort and issuer',()=>{
  const v={shop:'mock-th',currency:'THB',closed:'no',shelf:'only',index:5,size:'50'};
  const expected={keyword:shop.sellerId,currency:'THB',banned:'0',shelved:'only'};
  assert.deepEqual(params('funds',{...v,sort:'asc'}),{...expected,sort:'transit_asc'});
  assert.deepEqual(params('funds',{sort:'current'}),{sort:'payout_desc'});
  assert.deepEqual(params('deposits',{...v,withdraw:'manual',sort:'recent',direction:'desc',groupSort:'count'}),
    {...expected,status:'manual_completed',sort:'withdraw_desc'});
  assert.deepEqual(params('deposits',{issue:'due'}),{issue:'due',shelved:'exclude',status:'all'});
  assert.deepEqual(params('deposits',{issue:'not_enough',shelf:'all',withdraw:'open'}),{issue:'not_enough'});
  for(const [key,sort] of Object.entries({balance:'balance',frozen:'frozen',available:'withdrawable',recent:'withdraw',synced:'synced'})){
    for(const direction of ['asc','desc']){
      assert.equal(params('deposits',{sort:key,direction})?.sort,sort+'_'+direction);
    }
  }
  for(const [key,status] of Object.entries({none:'none',part:'partial',full:'completed',manual:'manual_completed',all:'all'})){
    assert.equal(params('deposits',{withdraw:key}).status,status);
  }
  assert.deepEqual(params('deposits'),{});
  assert.deepEqual(params('funds'),{});
  for(const [page,q] of [['deposits','status=all&status=none'],['funds','status=none'],['funds','sort=withdraw_asc'],
    ['violations','dueDays=7&dueSoon=1'],['violations','dueDays=91'],['violations','shop=12.5'],
    ['deposits','page=1'],['funds','pageSize=50'],['funds','constructor=THB'],['ads','']]){
    assert.equal(validCsvQuery(page,new URLSearchParams(q)),false,q);
  }
});

test('93/142/153: respect the two distinct download-name formats and reject unsafe file names',()=>{
  assert.equal(csvName('deposits',"attachment; filename*=UTF-8''%E4%BF%9D%E8%AF%81%E9%87%91.csv"),'保证金.csv');
  assert.equal(csvName('funds','attachment; filename="ignore.csv"'),'funds.csv');
  assert.equal(csvName('violations','attachment; filename="a.csv"'),'a.csv');
  assert.equal(csvName('violations',"filename*=UTF-8''b.csv"),'tk-violations.csv');
  for(const input of ['..%2Fshop.csv','a%5Cshop.csv','bad%0A.csv','%E4.csv','a.exe','CON.csv','%E2%80%AE.csv']){
    assert.equal(csvName('deposits',"attachment; filename*=UTF-8''"+input),'deposits.csv');
  }
});

test('93/142/153: only a signed-in loopback website with bound sites and an explicit sample can read files',async t=>{
  let mode='ok',sent=0;
  const bytes=Buffer.from([0xef,0xbb,0xbf,66,13,10,49,13,10]);
  const f=await fixture(t,{origin,csvSample:async(page,filters)=>{
    sent++;
    assert.equal(page,'funds');
    assert.deepEqual(filters,{keyword:shop.sellerId});
    if(mode==='changed')await f.db.query('UPDATE operations_bindings SET revision=revision+1');
    if(mode==='expired')f.advance(24*60*60*1000);
    if(mode==='bad')return {bytes,disposition:'a\r\nb'};
    return {bytes};
  }});
  const web=await f.website(),device=await f.device(),get='export/funds?keyword='+shop.sellerId;
  assert.equal((await f.request('overview',web)).data.csvSample,undefined);
  await f.request(get,web,undefined,409);
  await f.request('device/shops/bind',device,{shop});
  assert.equal((await f.request('overview',web)).data.csvSample,true);
  assert.equal((await f.request('device/overview',device)).data.csvSample,undefined);
  await f.request('device/'+get,device,undefined,404);
  await f.request(get,device,undefined,401);
  await f.request(get,{...web,origin:'https://unrelated.invalid'},undefined,403);
  await f.request(get,{...web,'sec-fetch-site':'cross-site'},undefined,403);
  await f.request(get+'&page=2',web,undefined,400);
  await f.request(get+'&keyword=3',web,undefined,400);
  await f.request('export/funds?keyword=3',web,undefined,409);
  assert.equal(sent,0);
  assert.deepEqual((await f.request(get,web)).data,bytes);
  for(const [state,expected] of [['bad',502],['changed',409],['expired',401]]){
    mode=state;
    await f.request(get,web,undefined,expected);
  }
  assert.equal(sent,4);
});

test('93/142/153: normal and remote services never expose a file source',async t=>{
  for(const options of [{origin,fixtureMode:false},{origin:'https://example.invalid'},{origin,csvSample:null}]){
    const f=await fixture(t,{csvSample:()=>assert.fail('unexpected file'),...options});
    const web=await f.website();
    await f.request('device/shops/bind',await f.device(),{shop});
    assert.equal((await f.request('overview',web)).data.csvSample,undefined);
    await f.request('export/violations',web,undefined,404);
  }
});
