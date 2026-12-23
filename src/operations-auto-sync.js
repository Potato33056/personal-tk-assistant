import {localDepositNote,operationsShopKey} from './operations-model.js';
import {checkAutomaticReceipts,runAutomaticProducts} from './operations-product-loader.js';
import {metricJob,merchantPause} from './operations-metric-sync.js';
import {productPerformance} from './operations-product-performance.js';
import {isTablessSeller} from './product-adapter.js';

export const dueAlarm='operations-auto-due';
export const recoveryAlarm='operations-auto-recovery';
export const autoStatusKey='operationsAutoStatus';

const labels={
  page:'等待已登录的商家身份，请确认商家登录和店铺绑定',permission:'请检查运营中心访问权限',unbound:'请先确认店铺绑定',
  sellerPermission:'请检查商家站点访问权限',login:'请重新登录商家后台',
  shelved:'店铺已搁置',ignored:'已忽略健康统计',disabled:'自动同步未开启',
  busy:'同店正在同步',interval:'尚未到同步时间',unconfirmed:'上传结果待核对',
  blocked:'请在商家后台完成验证',limited:'平台限流，已暂停',failed:'读取未完成',
  noDocument:'无法确认商家后台页面，等待补查',
  depositSubject:'未确认保证金账户主体，等待重试',
  funds:'资金数据已更新',fundsPartial:'资金未读全',deposit:'保证金数据已更新',depositPartial:'保证金未读全',
  depositLocal:localDepositNote,depositUnknown:'店铺类型待确认',depositDenied:'保证金读取权限不足',depositRequest:'保证金请求失败',
  changed:'店铺或授权已变化',partial:'部分数据未读全',empty:'商品数量为零',too_many:'商品过多，仅同步数量和摘要',
  completed:'已同步',health:'健康已同步',products:'商品目录已同步',metrics:'本轮指标已同步',denied:'部分数据暂无读取权限',
  performance:'商品经营已同步',performancePartial:'商品经营指标有缺项',performanceFailed:'商品经营读取失败，等待重试'
};
const reason=error=>error.sellerPermission?'sellerPermission':error.scopeChanged||[401,403,409].includes(error.status)?'changed':
  merchantPause(error)||(error.uncertain?'unconfirmed':'failed');

// Only ordinary work shares a serial queue. Each short job owns its own receipt
// and reservation, never the catalog lease. The service coordinates profiles.
// Never persist a tab as authority or put the device credential in UI state.
export function createAutoSync({chrome,storedSession,request,discoverSellers,observeSeller,cachedSellers,
  collect,checkReceipt,refreshRisks,now,readProducts=runAutomaticProducts,readMetric,runShort,shortAlarm=dueAlarm,shortRecovery}) {
  const jobs=new Map(),shortJobs=new Map();
  const account=c=>JSON.stringify([c.origin,c.username]);
  let tail=Promise.resolve(), generation=0;
  const verify=async (connection,version)=>{
    const current=await storedSession();
    if(!current?.credential || current.credential!==connection.credential || account(connection)!==account(current) ||
       version!==generation)throw Object.assign(new Error('自动同步的登录或授权已变化。'),{scopeChanged:true});
  };
  async function notice(connection,version,message){
    await verify(connection,version);
    await chrome.storage.session.set({[autoStatusKey]:{account:account(connection),message}});
  }
  // Short and ordinary jobs may finish together. Keep the earliest wake-up.
  let scheduling=Promise.resolve();
  function wakeAt(connection,version,at,name=dueAlarm){
    if(!Number.isSafeInteger(at)||at<=0)return;
    const work=scheduling.then(async()=>{
      const alarm=await chrome.alarms.get(name);
      await verify(connection,version);
      const when=Math.max(now()+60000,at);
      if(!alarm||alarm.scheduledTime<=now()||alarm.scheduledTime>when)await chrome.alarms.create(name,{when});
    });
    scheduling=work.catch(()=>{});
    return work;
  }
  const recheck=(connection,version=generation)=>wakeAt(connection,version,now()+300000);
  async function retryOnDisconnect(connection,error,version=generation){
    if(reason(error)==='failed'&&(error instanceof TypeError||error.name==='TimeoutError'||error.name==='AbortError'||
        error.disconnected||error.status===408||error.status>=500))
      await recheck(connection,version);
  }
  function guarded(connection,source,version,expires){
    const check=async()=>{
      await verify(connection,version);
      if(now()>=expires() || !await chrome.permissions.contains({origins:[connection.origin+'/*']}))
        throw Object.assign(new Error('自动同步授权已失效。'),{scopeChanged:true});
    };
    const guard=fn=>async()=>{await check();await fn();await check();};
    return {...source,assertPage:guard(source.assertPage??source.assertCurrent),assertCurrent:guard(source.assertCurrent)};
  }
  async function execute(connection,source,version,resumeMetrics,loginRefresh,job){
    const key=operationsShopKey(source.shop);
    let expires=Infinity;
    const bound=guarded(connection,source,version,()=>job.pause?0:expires);
    await bound.assertCurrent();
    const receipt=await checkReceipt(connection,bound).catch(error=>{
      if(!error.uncertain)throw error;
      return {skipped:'unconfirmed'};
    });
    const previous=await checkAutomaticReceipts({chrome,request,connection,bound,now});
    const status=[];
    if(receipt)status.push(receipt.saved?'health':receipt.skipped);
    if(previous){
      status.push(previous.status==='completed'?'products':previous.status);
      await wakeAt(connection,version,previous.nextSyncAt);
    }
    await bound.assertPage();
    const metrics=metricJob({chrome,request,connection,bound,now,read:readMetric});
    if(!await metrics.reconcile()){
      await wakeAt(connection,version,now()+300000);
      return [...status,'unconfirmed'];
    }
    const performance=productPerformance({chrome,request,connection,bound,now});
    const prior=await performance?.reconcile();
    if(prior?.status)status.push(prior.status);
    await wakeAt(connection,version,prior?.nextSyncAt);
    if(receipt?.skipped==='unconfirmed'||previous?.status==='unconfirmed')await recheck(connection,version);
    await bound.assertPage();
    const grant=await request(connection,'auto/start',{shop:bound.shop,...(loginRefresh?{loginRefresh:true}:{}),
      ...(metrics.run?{metricVersion:1,financeVersion:1,depositSubjectVersion:1,
      ...(performance?.run&&!prior?.status?{performanceVersion:1}:{}),
      ...(resumeMetrics?{resumeMetrics:true}:{})}:{})});
    if(grant?.skipped){
      await wakeAt(connection,version,grant.nextSyncAt);
      if(grant.skipped==='busy'&&!grant.nextSyncAt)await recheck(connection,version);
      return [...status,grant.skipped];
    }
    const {autoId,healthEnabled,productEnabled,expiresAt}=grant??{};
    const refresh=grant?.loginRefresh===true;
    const performanceDue=performance?.run&&!prior?.status&&grant?.performanceVersion===1&&grant.performanceEnabled===true;
    const due=metrics.run&&grant?.metricVersion===1&&Array.isArray(grant.metricDue)&&grant.metricDue.length&&
      Number.isSafeInteger(grant.metricSequence)&&grant.metricSequence>0;
    if(!autoId||typeof autoId!=='string'||typeof healthEnabled!=='boolean'||typeof productEnabled!=='boolean'||
       (!healthEnabled&&!productEnabled&&!due&&!performanceDue)||(healthEnabled&&grant.healthAllowed===false)||
       !Number.isSafeInteger(expiresAt)||expiresAt<=now()||grant.error)return ['failed'];
    expires=expiresAt;
    let retry,snapshot;
    try{
      // A terminated worker cannot run finally. Preserve any older site's wakeup.
      const earlier=await chrome.alarms.get(recoveryAlarm);
      if(earlier)await wakeAt(connection,version,earlier.scheduledTime);
      await verify(connection,version);
      await chrome.alarms.create(recoveryAlarm,{when:expiresAt});
      await bound.assertPage();
      await wakeAt(connection,version,grant.nextSyncAt);
      let healthSynced=false;
      if(healthEnabled&&(!receipt||(refresh&&receipt.saved))) {
        try{
          const result=await collect(connection,bound,{autoId,loginRefresh:refresh,onSnapshot:value=>{snapshot=value;}});
          healthSynced=result.saved===true&&result.scoreRead===true;
          status.push(result.rateLimited?'limited':result.skipped||(!result.saved?'changed':result.problems?.length?'partial':'health'));
          if(result.rateLimited||['blocked','limited'].includes(result.skipped)){
            retry=result.rateLimited?'limited':result.skipped;
            return status;
          }
        }catch(error){
          if(error.scopeChanged||error.manualVerification||error.rateLimited||error.productReadMessage||[401,403,409,429].includes(error.status))throw error;
          status.push(reason(error));
        }
      }
      if(due){
        const outcome=await metrics.run(grant,snapshot,status);
        status.push(outcome);
        if(outcome==='blocked'||outcome==='limited'){retry=outcome;return status;}
        if(outcome==='changed')return status;
        if(outcome==='unconfirmed')await wakeAt(connection,version,now()+300000);
      }
      let catalogStatus=previous?.status;
      const refreshCatalog=refresh||grant.catalogRefresh===true;
      if(productEnabled&&(!previous||(refreshCatalog&&previous.status==='completed'))){
        if(!bound.tabId&&!isTablessSeller(bound))status.push('noDocument');
        else{
          await bound.assertCurrent();
          const result=await readProducts({chrome,storedSession,request,connection,bound,autoId,loginRefresh:refreshCatalog,
            healthEnabled:grant.healthAllowed===true,healthSynced,now,refreshRisks,metricVersion:grant.metricVersion});
          catalogStatus=result.status;
          if(result.status==='blocked'||result.status==='limited')retry=result.status;
          await wakeAt(connection,version,result.nextSyncAt);
          status.push(result.status==='completed'?'products':result.status);
        }
      }
      if(performanceDue&&(!catalogStatus||catalogStatus==='completed'||catalogStatus==='interval')){
        const result=await performance.run(autoId);
        if(result.status==='blocked'||result.status==='limited')retry=result.status;
        await wakeAt(connection,version,result.nextSyncAt);
        status.push(result.status);
      }
      return status;
    }catch(error){
      if(['blocked','limited'].includes(reason(error)))retry=reason(error);
      throw error;
    }finally{
      // Release only the reservation issued to this operation, even on navigation.
      try{
        const end=await request(connection,'auto/finish',{key,autoId,...(retry?{retry}:{})});
        if(end.released===false)await recheck(connection,version);
        else await wakeAt(connection,version,end.nextSyncAt);
      }catch{await wakeAt(connection,version,expiresAt);}
      await chrome.alarms.clear?.(recoveryAlarm);
    }
  }
  function enqueue(connection,bound,version,resumeMetrics,afterHealth,loginRefresh,shortOnly){
    const scope=JSON.stringify([version,connection.credential,account(connection),bound.shop.bindingKey,operationsShopKey(bound.shop)]);
    let short=shortJobs.get(scope);
    if(runShort&&!short){
      const checked=guarded(connection,bound,version,()=>Infinity);
      const wake=at=>wakeAt(connection,version,at,shortAlarm);
      short=checked.assertCurrent().then(()=>runShort({connection,bound:checked,now,resumeMetrics,
        recover:()=>wakeAt(connection,version,now()+300000,shortRecovery)}))
        .then(result=>{
          const pause=result?.pause||(['blocked','limited'].includes(result?.skipped)?result.skipped:null);
          if(pause&&jobs.has(scope))jobs.get(scope).pause=pause;
          return wake(result?.nextSyncAt);
        })
        .catch(error=>{
          if(reason(error)==='failed'||error.scopeChanged&&!error.sellerPermission)
            return wake(now()+60000).catch(()=>{});
        })
        .finally(async()=>{
          shortJobs.delete(scope);
          if(shortRecovery&&!shortJobs.size)await chrome.alarms.clear(shortRecovery);
        });
      shortJobs.set(scope,short);
    }
    if(shortOnly)return short;
    const active=jobs.get(scope);
    if(active){
      // A tab event must not erase a confirmed binding queued behind an old check.
      const next=active.next;
      active.next={bound:!bound.shop.sellerType&&next?.bound.shop.sellerType?next.bound:bound,
        resumeMetrics:resumeMetrics||next?.resumeMetrics,afterHealth:afterHealth||next?.afterHealth,
        loginRefresh:loginRefresh||next?.loginRefresh};
      return short?Promise.all([short,active.promise]).then(([,result])=>result):active.promise;
    }
    const job={};
    job.promise=tail.then(async()=>{
      await short;
      if(job.pause)return [job.pause];
      const result=await execute(connection,bound,version,resumeMetrics,loginRefresh,job).catch(error=>{
        if(!error.scopeChanged||error.status)throw error;
        return ['changed'];
      });
      if(job.pause)return [job.pause];
      const follow=()=>execute(connection,job.next.bound,version,job.next.resumeMetrics,loginRefresh||job.next.loginRefresh,job);
      if(job.next?.afterHealth&&version===generation&&result.includes('unbound'))return follow();
      if(job.next?.loginRefresh&&!loginRefresh&&version===generation&&result.includes('interval'))return follow();
      // Do not lose a newly identified site to an older scan of the same binding.
      if(!bound.shop.sellerType&&job.next?.bound.shop.sellerType&&version===generation&&
         result.some(key=>['depositUnknown','depositRequest','depositDenied','interval'].includes(key))&&
         !result.some(key=>['blocked','limited','unconfirmed','changed'].includes(key)))
        return follow();
      // A quick A → B → A can retire the first page before its read returns.
      // Only a stale page gets one follow-up, with a fresh grant and all checks.
      if(job.next&&version===generation&&result.includes('changed')&&bound.assertPage){
        try{await bound.assertPage();}
        catch(error){
          if(error.scopeChanged)return follow();
        }
      }
      return result;
    }).catch(async error=>{
      await retryOnDisconnect(connection,error,version).catch(()=>{});
      return [reason(error)];
    }).finally(()=>jobs.delete(scope));
    jobs.set(scope,job);
    tail=job.promise;
    return job.promise;
  }

  async function scan(connection,{page,bound,resumeMetrics=false,afterHealth=false,loginRefresh=false,onLoginChecked,shortOnly=false}={}){
    const version=generation;
    const report=message=>shortOnly?undefined:notice(connection,version,message);
    const sites=new Map(), tasks=[], names=[], issues=[];
    const add=source=>{
      const shop=source?.shop;
      if(!shop?.bindingKey||!shop.sellerId||!shop.region||!shop.origin){issues.push('page');return;}
      const key=JSON.stringify([shop.bindingKey,operationsShopKey(shop)]);
      const prior=sites.get(key);
      if(!prior||(!prior.shop.sellerType&&shop.sellerType))sites.set(key,source);
    };
    try{
      await verify(connection,version);
      if(!await chrome.permissions.contains({origins:[connection.origin+'/*']})){
        await report(labels.permission);
        return {skipped:'permission'};
      }
      if(afterHealth)await recheck(connection,version).catch(()=>{});
      if(bound)add(bound);
      else{
        const pages=page?[page]:await discoverSellers();
        const excluded=new Set();
        const failed=async error=>{
          await retryOnDisconnect(connection,error,version);
          issues.push(error.sellerPermission?'sellerPermission':error.merchantStatus===401?'login':
            merchantPause(error)||(error.scopeChanged?'changed':'page'));
        };
        for(const {sender,epoch} of pages){
          await verify(connection,version);
          const url=sender.tab.url||sender.url;
          if(url)excluded.add(new URL(url).origin);
          try{add(await observeSeller(connection,sender,epoch));}
          catch(error){await failed(error);}
        }
        if(!page&&cachedSellers)for(const cached of await cachedSellers(connection,excluded,failed))add(cached);
      }
      for(const source of sites.values()){
        const {shop}=source;
        names.push(shop.name ? shop.name+' · '+shop.region : shop.region);
        tasks.push(afterHealth&&!source.documentId?['noDocument']:enqueue(connection,source,version,resumeMetrics,afterHealth,loginRefresh,shortOnly));
      }
      if(!tasks.length){
        await report(labels[issues[0]||'page']);
        return {skipped:'page'};
      }
      await report('正在核对 '+tasks.length+' 家店的同步授权和进度');
      const results=await Promise.all(tasks);
      if(shortOnly)return {checked:tasks.length};
      if(!issues.length&&!results.some(keys=>keys.some(key=>['busy','changed','failed','unconfirmed','limited','blocked','login'].includes(key))))
        await onLoginChecked?.();
      const label=key=>Object.hasOwn(labels,key)?labels[key]:labels.failed;
      const states=results.map((keys,i)=>names[i]+' · '+[...new Set(keys.map(label))].join(' · '));
      await report('最近检查 '+tasks.length+' 家店 · '+[...states,...new Set(issues.map(label))].join('。'));
      return {checked:tasks.length};
    }catch(error){
      await retryOnDisconnect(connection,error,version).catch(()=>{});
      if(!shortOnly)await report(labels[reason(error)]).catch(()=>{});
      return {skipped:reason(error)};
    }
  }
  return {scan,recheck,retryOnDisconnect,cancel(){generation++;}};
}
