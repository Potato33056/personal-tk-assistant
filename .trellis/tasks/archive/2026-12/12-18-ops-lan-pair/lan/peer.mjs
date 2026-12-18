import assert from 'node:assert/strict';
import {appendFile} from 'node:fs/promises';
import {setTimeout as wait} from 'node:timers/promises';
import {pair} from './dial.mjs';
import {openFixture} from './runner/operations-service/fixture.mjs';
const check=process.argv[2]==='check';
if(!check)assert.equal(process.argv.length,2);
const {account,forward,stage}=await pair(check);
const devices=[{region:'PH',id:'9007199254740993003',score:207},
  {region:'MY',id:'9007199254740993002',score:206,home:'TH'}];
for(const d of devices)d.origin='https://seller-'+d.region.toLowerCase()+'.tiktok.com';
const kit=await openFixture({account,devices,forward});
const show=async text=>{
  console.log(text);await appendFile(new URL('R29-result.txt',import.meta.url),new Date().toISOString()+' '+text+'\r\n');
};
const now=Date.now;
let lastStep='initial';
const mark=async(step,values=[])=>{lastStep=step;return stage(step,values);};
const primaryConfirmed=async name=>kit.until(async()=>(await stage('wait_home')).verified.includes(name),now()+100_000);
try{
  const stamps=await mark('starting');
  const stations=[];
  for(const d of devices){
    await show('正在打开全新测试配置，验证模拟 '+d.region+' 店。');
    lastStep='setup_'+d.region.toLowerCase();
    const st=await kit.setup(d);
    await wait(3000);await kit.resume(st);stations.push(st);
    await mark('sync_'+d.region.toLowerCase(),[st.initial.lastSentAt,st.initial.nextSyncAt,st.initial.period]);
    await show('模拟 '+d.region+' 店已同步，退出重登后原定时间保留。');
  }
  const [ph,my]=stations;
  const get=s=>s.send('OVERVIEW');
  const pack=view=>view.shops.map(s=>[s.region,s.snapshot.score.value,s.snapshot.score.observedAt,s.ignored]).sort();
  const initial=await get(my);
  const baseline=pack(initial);
  assert.deepEqual(baseline.map(r=>r[0]),['MY','PH','TH','US','VN']);
  assert.deepEqual(baseline.map(r=>r[1]),[206,207,205,204,208]);
  assert.ok(baseline.every(r=>r[2]>0&&r[3]===false));
  const key=region=>initial.shops.find(s=>s.region===region).key;
  const ignore=(s,regions,ignored)=>s.send('IGNORE',{keys:regions.map(key),ignored});
  const expect=async (ignored,enabled=true)=>{
    const target=baseline.map(([r,score,t])=>[r,score,t,ignored.includes(r)]);
    await kit.until(async()=>{
      const data=await Promise.all(stations.map(get));
      return data.every(v=>JSON.stringify(pack(v))===JSON.stringify(target)&&v.healthEnabled===enabled);
    },now()+120_000);
  };
  const report=view=>[view.bindings.length,view.shops.length,...pack(view).flatMap(r=>[r[1],r[2]])];
  await expect([]);
  await mark('five',report(initial));
  await primaryConfirmed('five');
  await show('两台电脑共读取 '+initial.bindings.length+' 个授权、'+initial.shops.length+' 份站点健康记录。');
  await ignore(my,['TH'],true);await expect(['TH']);await mark('one');
  await expect(['PH','TH']);
  await primaryConfirmed('two');
  await ignore(ph,['MY','PH'],false);await expect(['TH']);await mark('mixed');
  await expect([]);
  await primaryConfirmed('restored');
  await show('混合忽略和恢复已核对，同号不同站点的记录没有变化。');
  const previous=(await ph.times()).checkedAt;
  await my.send('HEALTH',{enabled:false});
  const cached=(await ph.times()).checkedAt;
  assert.equal(cached,previous);
  await expect([],false);
  const after=(await ph.times()).checkedAt;
  assert.ok(after>=previous);
  await mark('off',[previous,cached,after]);
  await expect([],true);await mark('on');
  await primaryConfirmed('enabled');
  await ph.send('LOGOUT');
  assert.equal((await ph.send('CONNECTION')).authenticated,false);
  assert.equal((await get(my)).shops.length,5);
  await mark('one_out');
  await primaryConfirmed('remote_logout');
  await ph.login();await expect([]);
  for(const s of stations){
    const page=await s.visit();await wait(1400);await page.close();
    const clock=await s.times();
    assert.equal(clock.lastSentAt,s.initial.lastSentAt);
    assert.equal(clock.nextSyncAt,s.initial.nextSyncAt);
    assert.equal(clock.period,900);
    for(let i=0;i<4;i++)assert.equal(kit.count('read-'+i,s.d.region),1);
  }
  await expect([]);
  const ready=await mark('short_pass',report(await get(my)));
  await primaryConfirmed('short_pass');
  await show('第一轮通过。请把本行结果告诉主机。');
  if(!check&&stamps.times?.length===2){
    const offset=ready.at-now();
    const end=Math.max(...stamps.times)-offset;
    const pause=async when=>{while(now()<when)await wait(Math.min(180000,when-now()));};
    await show('继续观察自动同步。请保持本窗口和电脑唤醒。提前关闭将保留第一轮结果。');
    const verified=await Promise.all(stations.map(s=>s.times()));
    const six=Math.max(...verified.map(c=>c.checkedAt))+6*3600000+4000;
    if(six<end){
      await pause(six);
      const renewed=[];
      for(const [index,s] of stations.entries()){
        const elapsed=verified[index].checkedAt+6*3600000;
        const page=await s.visit();
        await kit.until(async()=>(await s.times()).checkedAt>=elapsed);
        renewed.push(verified[index].checkedAt,(await s.times()).checkedAt);
        await page.close();assert.equal(kit.count('read-0',s.d.region),1);
      }
      await mark('six_hours',renewed);await show('六小时后已重新核对统计开关，未提前同步。');
    }
    await pause(end-90_000);
    if(now()<Math.min(...stamps.times)-offset){
      const before=await get(my);assert.deepEqual(pack(before),baseline);
      await mark('before_due',report(before));
    }
    await pause(end+5000);
    await kit.until(async()=>{
      const latest=await get(my);
      const rows=pack(latest);
      return rows.every(([r,score,t],i)=>baseline[i][0]===r&&score===baseline[i][1]&&
        (['US','TH'].includes(r)?t>baseline[i][2]:t===baseline[i][2]));
    },now()+120000);
    await mark('observed_at_due',report(await get(my)));
    await show('主机到期后，第二台电脑已核对两店更新时间。');
  }
  await show('完成。现在可以关闭窗口。');
}catch(error){
  await stage('failed_'+lastStep.toLowerCase(),[]).catch(()=>{});
  await show('联测在 '+lastStep+' 未完成。请保留窗口并告知主机最后一行，暂勿重复运行。');
  if(check)throw error;
  process.exitCode=1;
}finally{await kit.close();}
