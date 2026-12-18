import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {openFixture} from './fixture.mjs';

const minute=60000,hour=60*minute;
export async function runSide({role,account,forward,stage,check,aborted=()=>false}){
  const peer=role==='peer';
  const devices=peer?[{region:'PH',id:'9007199254740993003',score:207},
    {region:'MY',id:'9007199254740993002',score:206,home:'TH'}]:
    [{region:'US',id:'9007199254740993001',score:204},{region:'TH',id:'9007199254740993002',score:205}];
  for(const d of devices) {
    d.origin='https://seller-'+d.region.toLowerCase()+'.tiktok.com';
    d.remote=peer&&!check;
  }
  const kit=await openFixture({account,devices,forward});
  const {report,until,count}=kit;
  const events=(type,d)=>report.events.filter(x=>x.type===type&&x.region===d.region);
  const assertCounts=(d,n)=>{
    for(let i=0;i<4;i++)assert.equal(count('read-'+i,d.region),n);
    assert.ok(!count('unexpected'));
  };
  const pending=async name=>{
    const deadline=Date.now()+15*minute;
    while(Date.now()<deadline&&!aborted()){
      const v=await stage('status');
      if(v.failed)throw Error('Partner stopped');
      if(v.steps.includes(name))return;
      await wait(2500);
    }
    throw Error('Missing partner');
  };
  const pause=async t=>{
    while(Date.now()<t){
      if(aborted())throw Error('Stopped');
      await wait(Math.min(90000,t-Date.now()));
    }
  };
  let step=0;
  try{
    const stations=[];
    for(const d of devices){
      if(peer&&d.home)await pending('host_ready');
      step++;
      console.log('正在核对独立模拟站点 '+d.region+' 的文件和首次登录。');
      const s=await kit.setup(d);
      await wait(3200);await kit.resume(s);stations.push(s);
      const c=s.initial;
      assert.equal(c.period,900);assert.ok(c.alarmAt>c.nextSyncAt&&c.nextSyncAt>Date.now());
      assertCounts(d,1);
    }
    const [a,b]=stations;
    const next=Math.min(...stations.map(s=>s.initial.nextSyncAt));
    const due=Math.ceil(Math.max(...stations.map(s=>s.initial.alarmAt)));
    const clocks=stations.flatMap(({initial:c})=>[c.lastSentAt,c.nextSyncAt,Math.floor(c.alarmAt),c.checkedAt,c.period]);
    await stage('ready',clocks);
    if(!peer)await pending('peer_ready');
    const view=async()=> {
      const data=await a.send('OVERVIEW');
      assert.equal(data.bindings.length,3);assert.equal(data.shops.length,4);
      assert.equal(data.healthEnabled,true);
      const rows=data.shops.map(s=>[s.region,s.snapshot.score.value,s.snapshot.score.observedAt,s.ignored]).sort();
      assert.deepEqual(rows.map(r=>r.slice(0,2)),[['MY',206],['PH',207],['TH',205],['US',204]]);
      assert.ok(rows.every(r=>r[2]>0&&!r[3]));
      return rows.map(r=>r[2]);
    };
    step=3;
    const before=await view();
    await stage('four',before);
    await pending(peer?'host_four':'peer_four');
    if(check){
      await stage('preview');
      if(peer){await pending('host_preview');await stage('preview_done')}
      console.log('Preview verified');
      return;
    }
    console.log('第一轮通过。请保留窗口，保持电脑唤醒并连接同一网络。');
    console.log('本机两个站点约在 '+new Date(due).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false})+' 北京时间到期。完成后会显示结果。');
    const verifyIdle=async()=>{
      for(const {initial,d,times} of stations){
        assertCounts(d,1);assert.equal(count('alarm',d.region),0);
        const c=await times();
        assert.equal(c.nextSyncAt,initial.nextSyncAt);assert.equal(c.lastSentAt,initial.lastSentAt);
      }
    };
    step=4;
    await pause(Math.max(...stations.map(s=>s.initial.checkedAt))+6*hour+4000);
    assert.ok(Date.now()<next);
    const renewed=[];
    for(const s of stations){
      const page=await s.visit();
      await until(async()=>(await s.times()).checkedAt>=s.initial.checkedAt+6*hour);
      renewed.push((await s.times()).checkedAt);await page.close();
    }
    await verifyIdle();
    assert.deepEqual(await view(),before);
    b.d.switched=true;
    await stage('six',renewed);
    console.log('两个配置满六小时后均重新检查了健康开关。等待自动同步。');
    step=5;
    await pause(next-minute);
    assert.ok(Date.now()<next);
    await verifyIdle();
    await stage('early',[next]);
    const deadline=due+10*minute;
    step=6;
    await pause(due);
    await until(()=>stations.every(s=>count('alarm',s.d.region)===1),deadline);
    await until(()=>events('identity',b.d).some(e=>e.switched&&e.at>=b.initial.nextSyncAt),deadline);
    const ids=peer?[1,0]:[3,2];
    await until(async()=>(await view())[ids[0]]>before[ids[0]],deadline);
    const mid=await view();
    assert.equal(mid[ids[1]],before[ids[1]]);
    const alarms=stations.map(s=>events('alarm',s.d)[0].at);
    assert.ok(alarms.every((t,i)=>t>=stations[i].initial.nextSyncAt));
    assertCounts(a.d,2);assertCounts(b.d,1);
    const reads=[0,1,2,3].map(i=>events('read-'+i,a.d).at(-1));
    assert.ok(reads.every(e=>e.at>=a.initial.nextSyncAt&&e.source==='worker'));
    const switched=events('identity',b.d).find(e=>e.switched&&e.at>=b.initial.nextSyncAt);
    await stage('alarms',[...alarms,...reads.map(e=>e.at),switched.at,mid[ids[0]],mid[ids[1]]]);
    console.log('关页站点到期已读一次，模拟换店的站点保留旧值。');
    step=7;
    b.d.switched=false;
    const page=await b.visit();
    await until(async()=>(await view())[ids[1]]>before[ids[1]]);
    await page.close();
    for(const s of stations){
      const repeat=await s.visit();await wait(1800);await repeat.close();
      assertCounts(s.d,2);assert.equal(count('alarm',s.d.region),1);
    }
    const end=await view();
    assert.equal(end[ids[0]],mid[ids[0]]);
    const complete=[0,1,2,3].map(i=>events('read-'+i,b.d).at(-1).at);
    assert.ok(complete.every(t=>t>=switched.at));
    await stage('reopened',[...complete,end[ids[0]],end[ids[1]]]);
    step=8;
    await pending(peer?'host_reopened':'peer_reopened');
    const final=await view();
    assert.ok(final.every((t,i)=>t>before[i]));
    await stage('verified',final);
    if(peer){await pending('host_verified');await stage('finished',final)}
    console.log('联测通过。当前窗口可以关闭。');
  }catch(e){
    console.error('第 '+step+' 步未完成。请保留窗口，不要重复提交。');
    if(check)console.error(e.name,e.stack?.split('\n').filter(x=>x.includes('.mjs:')).slice(0,3));
    await stage('failed',[step]).catch(()=>{});
    throw e;
  }finally{await kit.close()}
}
