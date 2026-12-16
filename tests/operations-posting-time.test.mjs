import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import test from 'node:test';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {checkSchedule,defaultZone,minimumLead,maximumLead,wallTime,postingChoices,postingInstant,postingZones,
  timePair} from '../operations-service/web-posting-time.js';

const ms=Date.UTC(2026,11,15);
const min=60_000,hr=min*60;
const format=d=>new Date(d).toISOString().slice(0,16);
const sample=(config={})=>({key:randomUUID(),account:'sample-orbit-th',revision:0,zone:'TH',
  value:'2026-12-15T08:00',instant:ms+hr,durationMs:4000,...config});

test('197: country defaults and all 18 choices round trip independently of the machine clock',()=>{
  assert.equal(defaultZone('US'),'US-E');
  assert.equal(defaultZone('MX'),'MX');
  assert.equal(defaultZone('ID'),'ID');
  assert.equal(defaultZone(null),'CN');
  assert.equal(defaultZone('invalid'),'CN');
  const winter=[-5,-8,-6,-3,0,0,1,1,1,1,9,7,7,7,8,8,8,8];
  const summer=[-4,-7,-6,-3,1,1,2,2,2,2,9,7,7,7,8,8,8,8];
  assert.equal(postingZones.size,18);
  for(const [instant,offsets] of [[ms,winter],[Date.UTC(2026,6,1,23,59),summer]]){
    for(const [i,key] of [...postingZones.keys()].entries()){
      const local=format(instant+offsets[i]*hr);
      assert.equal(wallTime(instant,key),local,key);
      assert.equal(postingInstant(local,key),instant,key);
      assert.ok(timePair(instant,key).includes('北京时间 '+format(instant+8*hr).replace('T',' ')));
    }
  }
});
test('197: exactly 5 min and 10 days are valid, including when clocks change',()=>{
  const now=Date.UTC(2026,2,8,6,55);
  const earliest='2026-03-08T03:00';
  assert.equal(checkSchedule(earliest,'US-E',now),now+minimumLead);
  assert.throws(()=>checkSchedule(earliest,'US-E',now+1),/5 分钟/);
  const latest=wallTime(now+maximumLead,'US-E');
  assert.equal(checkSchedule(latest,'US-E',now),now+maximumLead);
  assert.throws(()=>checkSchedule(latest,'US-E',now-1),/10 天/);
  for(const value of ['',undefined,'2026-02-29T12:00','2026-12-15T24:00','2026-12-15T00:60',
    '2026-12-15T00:10:00','2026-12-15T09:00+08:00','2026-12-15T09:00Z'])assert.throws(()=>postingInstant(value,'CN'));
  assert.throws(()=>postingInstant(earliest,'other'));
  assert.throws(()=>checkSchedule(earliest,'US-E',NaN));
});
test('197: no silently moved or ambiguous local times in American or European DST transitions',()=>{
  for(const [zone,spring,fall] of [['US-E','2026-03-08T02:30','2026-11-01T01:30'],
    ['US-W','2026-03-08T02:30','2026-11-01T01:30'],['GB','2026-03-29T01:45','2026-10-25T01:45'],
    ['FR','2026-03-29T02:45','2026-10-25T02:45']]){
    assert.throws(()=>postingInstant(spring,zone),/跳过/);
    assert.throws(()=>postingInstant(fall,zone),/两次/);
  }
  assert.equal(wallTime(Date.UTC(2026,10,1,5,30),'CN'),'2026-11-01T13:30');
  assert.equal(wallTime(Date.UTC(2026,10,1,6,30),'CN'),'2026-11-01T14:30');
});
test('197: choose up to four local slots, skip the past and advance the calendar across year end',()=>{
  const labels=at=>postingChoices('TH',at).map(c=>c.label);
  const early=ms+11*hr+55*min;
  assert.deepEqual(labels(early),['今晚 7 点','今晚 9 点','明早 7 点','明天中午 12 点']);
  assert.deepEqual(labels(early+1),['今晚 9 点','明早 7 点','明天中午 12 点','明晚 7 点']);
  assert.deepEqual(labels(early+2*hr+1),['明早 7 点','明天中午 12 点','明晚 7 点','明晚 9 点']);
  const midnight=Date.UTC(2027,0,1,7,50);
  assert.equal(postingChoices('US-W',midnight)[0].value,'2027-01-01T07:00');
  assert.equal(postingChoices('US-E',midnight)[0].value,'2027-01-01T19:00');
  assert.equal(postingChoices('US-E',Date.UTC(2026,2,8,4,59))[0].value,'2026-03-08T07:00');
});

test('197: an authenticated local schedule stores no content, permits one cancellation and never claims publication',async t=>{
  const f=await fixture(t,{origin:'http://127.0.0.1',publishSamples:true});
  const web=await f.website(),route='publishing/times';
  const action=(body,status=200,headers=web)=>f.request(route,headers,body,status);
  const list=async()=> (await action()).data.items;
  const item=sample();
  const cancel={key:item.key,cancel:true};
  await action(item,401,{origin:web.origin});
  await action(item,403,await f.device());
  await action(item,403,{...web,origin:'https://example.invalid'});
  await action({...item,revision:1},409);
  await action({...item,account:'sample-travel'},403);
  await action({...item,account:'missing'},403);
  for(const extra of [{key:'not-an-id'},{caption:'do not persist'},{filename:'clip.webm'},{zone:'other'},
    {instant:ms+2*hr},{durationMs:2999},{durationMs:600001},{value:'2026-12-15T07:01'},{value:'2026-12-25T07:01'}])
    await action({...item,...extra},400);
  await action(cancel,404);
  assert.deepEqual(await list(),[]);
  const saved=await Promise.all([action(item),action(item)]);
  assert.deepEqual(saved[0],saved[1]);
  await f.restart();
  const only=await list();
  assert.deepEqual(only,[{key:item.key,account:item.account,zone:'TH',instant:ms+hr,durationMs:4000,due:false}]);
  await action({...item,durationMs:5000},409);
  const other=sample({account:'sample-orbit-us',zone:'US-W',value:'2026-12-14T17:00'});
  await action(other);
  f.advance(hr-1);
  const removed=await Promise.all([action(cancel,[200,409]),action(cancel,[200,409])]);
  assert.deepEqual(removed.map(r=>r.status).sort(),[200,409]);
  await action(item,409);
  assert.equal((await list()).length,1);
  f.advance(1);
  await action({key:other.key,cancel:true},409);
  const due=await list();
  assert.equal(due[0].key,other.key);
  assert.equal(due[0].due,true);
  assert.ok(!Object.hasOwn(due[0],'published'));
  f.advance(86400000);
  await action(undefined,401);
  await action(item,401);
});
test('197: time samples stay off without an opted-in loopback fixture',async t=>{
  const f=await fixture(t,{origin:'https://operations.invalid',publishSamples:true});
  const web=await f.website();
  await f.request('publishing/times',web,undefined,404);
  await f.request('publishing/times',web,sample(),404);
});
