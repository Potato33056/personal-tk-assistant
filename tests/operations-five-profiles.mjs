// Five independent extension profiles, one local fixture owner and no live shop.
// The TH and MY profiles deliberately share a seller ID, never a site key.
import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {operationsShopKey} from '../src/operations-model.js';

export async function checkFiveProfiles({stations,before,saved,checkReads,checkpoint,db}){
  assert.equal(stations.length,5);
  const [us,th,my,ph,vn]=stations;
  const key=({d})=>operationsShopKey({...d,sellerId:d.id});
  const active=async n=>{
    const {rows:[row]}=await db.query('SELECT COUNT(*) AS n FROM operations_devices WHERE expires_at>$1',[Date.now()]);
    assert.equal(Number(row.n),n);
  };
  const compare=async({profiles=stations,ignored=[],enabled=true}={})=>{
    const replies=await Promise.all(profiles.map(({send})=>send('OVERVIEW')));
    assert.equal(replies.length,profiles.length);
    for(const result of replies){
      assert.equal(result.healthEnabled,enabled);
      assert.equal(result.shops.length,stations.length);
      assert.equal(result.bindings.length,stations.length);
      assert.deepEqual(result,replies[0]);
      assert.equal(new Set(result.shops.map(shop=>shop.key)).size,5);
      for(const station of stations){
        const {d}=station;
        const shop=result.shops.find(row=>row.key===key(station));
        assert.equal(shop?.region,d.region);
        assert.equal(shop.sellerId,d.id);
        assert.equal(shop.snapshot.score.value,d.score);
        assert.equal(shop.ignored,ignored.includes(station));
        assert.equal(result.bindings.filter(binding=>binding.siteKeys.includes(shop.key)).length,1);
      }
    }
    assert.deepEqual(await saved(),before);
    for(const {d} of stations)checkReads(d,1);
  };
  const ignore=({send},selected,ignored)=>send('IGNORE',{keys:selected.map(key),ignored});
  assert.equal(th.d.id,my.d.id);
  assert.notEqual(key(th),key(my));
  await active(5);
  await compare();
  await checkpoint('Five active sessions each read the same five shops, including two sites with a shared seller ID.');

  await Promise.all([ignore(us,[th],true),ignore(vn,[ph],true)]);
  await compare({ignored:[th,ph]});
  await ignore(my,[th,us],true);
  await compare({ignored:[th,ph,us]});
  await Promise.all([ignore(ph,[us,th],false),ignore(th,[my,ph],false)]);
  await compare();
  await checkpoint('Concurrent changes and mixed restore affected only selected keys. The same ID at MY kept its flag and score.');

  await vn.send('LOGOUT');
  assert.equal((await vn.send('CONNECTION')).authenticated,false);
  const profiles=stations.filter(s=>s!==vn);
  await active(4);
  await compare({profiles});
  await my.send('HEALTH',{enabled:false});
  await compare({profiles,enabled:false});
  await vn.login();
  await active(5);
  await compare({enabled:false});
  await us.send('HEALTH',{enabled:true});
  await compare();
  await checkpoint('Signing out one profile retained four sessions. After re-login all five observed the shared off/on setting.');

  const pages=await Promise.all(stations.map(({visit})=>visit()));
  await Promise.all(pages.map(page=>page.locator('#tk-personal-page-root [data-open-main]').waitFor()));
  // Leave all five top documents open through the initial identity calls.
  // Closing a tab before the decision could hide an unintended second read.
  await wait(1500);
  await compare();
  await Promise.all(pages.map(page=>page.close()));
  await compare();
  for(const {times,initial} of stations){
    const clock=await times();
    assert.equal(clock.nextSyncAt,initial.nextSyncAt);
    assert.equal(clock.lastSentAt,initial.lastSentAt);
    assert.equal(clock.period,900);
  }
  await checkpoint('Five parallel reopens kept each original deadline and score. No extra health reads or snapshot writes.');
}
