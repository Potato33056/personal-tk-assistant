
// Independent timers are real browser state. Run both tests in order of their due times.
const [th,us]=sites;
const paths=['/api/v1/pay/statement/order/list','/api/v1/pay/payout/seller/payment/list',
  '/api/v1/account/ahr/score','/api/v1/seller/growth_center/shop/violation/records/list'];
const group=['identity','sps','growth','deposit','funds','health','violations'];
const hits=(site,suffix)=>report.reads.filter(r=>r.region===site.region&&r.path.endsWith(suffix));
const scores=()=>hits(us,'score-overview');
const assertBlocked=()=>assert.deepEqual(paths.map(p=>hits(th,p).length),[1,0,0,0]);
const assertBack=()=>assert.deepEqual(paths.map(p=>hits(th,p).length),[3,1,1,1]);
let step=0;
async function readGroups(site,groups,first=false){
  step++;
  const start=Date.now(),calls=report.calls.length;
  const page=await openSeller(site);
  try{
    await until(async()=>{
      const state=await clocks(site);
      return state.product&&actions(calls,'summary/finish').length>=groups.length+1&&
        (!first||actions(calls,'products/complete').length===1)&&
        groups.every(g=>state.metrics?.[g]?.successAt>=start||state.metrics?.[g]?.retryAt>start);
    },'merchant '+site.region,90000);
    await wait(1000);
    assert.deepEqual(report.errors,[]);
    assert.equal(actions(calls,'summary/start').length,1);
    assert.equal(actions(calls,'summary/finish').length,1+groups.length);
    assert.equal(actions(calls,'products/complete').length,first?1:0);
    const state=await clocks(site);
    if(first)assert.ok(state.product>=start+20*hour);
    return state;
  }finally{await page.close();}
}
async function readCount(site,before){
  const after=await readGroups(site,[]);
  assert.deepEqual(after,before);
}
async function run(){
  const {at}=await stage('start');
  assert.ok(Math.abs(at-Date.now())<300000,'请先核对电脑时钟。');
  await setup();
  await sleepTo(at+1500);
  let hostUpdate;
  th.limitedPath=paths[0];
  th.onLimit=async()=>{hostUpdate=await stage('race');};
  const firstTH=await readGroups(th,group.slice(0,5),true);
  delete th.onLimit;
  delete th.limitedPath;
  assertBlocked();
  const due=firstTH.metrics.funds.retryAt;
  assert.equal(firstTH.metrics.funds.fails,1);
  assert.equal(hits(th,paths[0])[0].status,429);
  assert.ok(due>=hits(th,paths[0])[0].at+hour&&due<=Date.now()+hour);
  for (const name of ['health','violations'])assert.deepEqual(firstTH.metrics[name],{retryAt:due});
  await stage('th_late',[hits(th,paths[0])[0].at,due,firstTH.product]);
  await sleepTo(hostUpdate.at+1500);
  await readCount(th,firstTH);
  assertBlocked();
  await stage('th_wait',[due]);
  us.failSps=true;
  const firstUS=await readGroups(us,group,true);
  let current=firstUS;
  assert.equal(scores().length,1);
  const metrics=[5,15,30,60];
  async function failed(i){
    const {retryAt,fails}=current.metrics.sps;
    const hit=scores().at(-1);
    assert.equal(scores().length,i+1);
    assert.equal(fails,i+1);
    assert.ok(hit.failed);
    assert.ok(retryAt>=hit.at+metrics[i]*minute&&retryAt<=Date.now()+metrics[i]*minute);
    assert.equal(current.product,firstUS.product);
    for(const key of group.filter(k=>k!=='sps'))assert.deepEqual(current.metrics[key],firstUS.metrics[key]);
    await stage('us_failed',[i+1,hit.at,retryAt,current.product]);
    await readCount(us,current);
    assert.equal(scores().length,i+1);
    await stage('us_wait',[i+1,retryAt]);
    console.log('美国模拟店第 '+(i+1)+' 次失败，保留原分值。等待 '+metrics[i]+' 分钟。');
  }
  await failed(0);
  await stage('first',[due,current.metrics.sps.retryAt]);
  console.log('第一轮通过。泰国模拟店的旧请求未覆盖新金额。');
  if(check)return await stage('preview_done');
  async function release(){
    assert.ok(Date.now()<due-minute);
    await sleepTo(due-minute);
    await readCount(th,firstTH);
    assertBlocked();
    assert.ok(Date.now()<due);
    await stage('th_wait',[due]);
    await sleepTo(due+2000);
    const done=await readGroups(th,group.slice(4));
    assertBack();
    assert.ok(hits(th,paths[0])[1].at>=due);
    assert.equal(done.product,firstTH.product);
    for(const key of group.slice(0,4))assert.deepEqual(done.metrics[key],firstTH.metrics[key]);
    for(const key of group.slice(4))assert.ok(done.metrics[key].successAt>=due&&!done.metrics[key].retryAt);
    await stage('th_recovered',[due,hits(th,paths[0])[1].at]);
    await readCount(th,done);
    assertBack();
    console.log('泰国模拟店已按时恢复在途资金、健康分和违规。');
  }
  let recovered=false;
  for(const [i,minutes] of metrics.entries()){
    const expected=current.metrics.sps.retryAt;
    if(!recovered&&due<expected){
      await release();
      recovered=true;
    }
    await sleepTo(expected+2000);
    us.failSps=i<3;
    current=await readGroups(us,['sps']);
    assert.equal(scores().length,i+2);
    assert.ok(scores().at(-1).at>=expected);
    if(i<3)await failed(i+1);
    else{
      assert.equal(current.product,firstUS.product);
      assert.ok(current.metrics.sps.successAt>=expected&&!current.metrics.sps.retryAt&&!current.metrics.sps.fails);
      for(const key of group.filter(k=>k!=='sps'))assert.deepEqual(current.metrics[key],firstUS.metrics[key]);
      await stage('us_recovered',[expected,scores().at(-1).at,current.metrics.sps.successAt]);
      await readCount(us,current);
      assert.equal(scores().length,5);
    }
  }
  if(!recovered)await release();
  assert.equal(actions(0,'products/complete').length,2);
  assert.deepEqual(report.errors,[]);
  await stage('done',[scores().length,actions(0,'products/complete').length]);
  console.log('全部通过。可关闭本窗口。原 R29 联测窗口请保留。');
}
try{await run();}
catch(e){
  process.exitCode=1;
  await stage('failed',[step,report.errors.length,report.calls.length,report.reads.length]).catch(()=>{});
  if(check)console.error(e);
  else console.error('分项联测在第 '+step+' 次访问时停止。请保留原 R29 窗口，不要重试本次联测。');
}finally{
  await context?.close();
  if(listener.listening){
    listener.closeAllConnections();
    await new Promise(r=>listener.close(r));
  }
  // No persisted browser profile, database or code from the host is used.
}
