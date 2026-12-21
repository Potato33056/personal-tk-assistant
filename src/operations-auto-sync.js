import {operationsShopKey} from './operations-model.js';
import {checkAutomaticReceipts,runAutomaticProducts} from './operations-product-loader.js';

export const dueAlarm='operations-auto-due';
export const autoStatusKey='operationsAutoStatus';

const labels={
  page:'等待已登录的商家后台页面',permission:'请检查运营中心访问权限',unbound:'请先确认店铺绑定',
  shelved:'店铺已搁置',ignored:'已忽略健康统计',disabled:'自动同步未开启',
  busy:'同店正在同步',interval:'尚未到同步时间',unconfirmed:'上传结果待核对',
  blocked:'请在商家后台完成验证',limited:'平台限流，已暂停',failed:'读取未完成',
  changed:'店铺或授权已变化',partial:'部分数据未读全',empty:'商品数量为零',too_many:'商品过多，仅同步数量和摘要',
  completed:'已同步',health:'健康已同步',products:'商品已同步'
};
const reason=error=>error.manualVerification?'blocked':error.scopeChanged||[401,403,409].includes(error.status)?'changed':
  error.status===429||error.rateLimited?'limited':error.uncertain?'unconfirmed':'failed';

// A worker owns one serial queue. The service owns the cross-profile reservation.
// Never persist a tab as authority or put the device credential in UI state.
export function createAutoSync({chrome,storedSession,request,discoverSellers,observeSeller,cachedSeller,
  collect,checkReceipt,refreshRisks,now,readProducts=runAutomaticProducts}) {
  const jobs=new Map();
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
  async function wakeAt(connection,version,at){
    if(!Number.isSafeInteger(at)||at<=now())return;
    const alarm=await chrome.alarms.get(dueAlarm);
    await verify(connection,version);
    const when=Math.max(now()+60000,at);
    if(!alarm || alarm.scheduledTime>when)await chrome.alarms.create(dueAlarm,{when});
  }
  async function execute(connection,source,version){
    const key=operationsShopKey(source.shop);
    let expires=Infinity;
    const check=async()=>{
      await verify(connection,version);
      if(now()>=expires || !await chrome.permissions.contains({origins:[connection.origin+'/*']}))
        throw Object.assign(new Error('自动同步授权已失效。'),{scopeChanged:true});
    };
    const guard=fn=>async()=>{await check();await fn();await check();};
    const bound={...source,assertPage:guard(source.assertPage??source.assertCurrent),assertCurrent:guard(source.assertCurrent)};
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
    const grant=await request(connection,'auto/start',{shop:bound.shop});
    if(grant?.skipped){
      await wakeAt(connection,version,grant.nextSyncAt);
      return status.length?status:[grant.skipped];
    }
    const {autoId,healthEnabled,productEnabled,expiresAt}=grant??{};
    if(!autoId||typeof autoId!=='string'||typeof healthEnabled!=='boolean'||typeof productEnabled!=='boolean'||
       (!healthEnabled&&!productEnabled)||(healthEnabled&&grant.healthAllowed===false)||
       !Number.isSafeInteger(expiresAt)||expiresAt<=now()||grant.error)return ['failed'];
    expires=expiresAt;
    try{
      await bound.assertPage();
      await wakeAt(connection,version,grant.nextSyncAt);
      let healthSynced=false;
      if(healthEnabled&&!receipt) {
        try{
          const result=await collect(connection,bound,{autoId});
          healthSynced=result.saved===true&&result.scoreRead===true;
          status.push(result.rateLimited?'limited':result.skipped||(!result.saved?'changed':result.problems?.length?'partial':'health'));
          if(result.rateLimited)return status;
        }catch(error){
          if(error.scopeChanged||error.manualVerification||error.rateLimited||error.productReadMessage||[401,403,409,429].includes(error.status))throw error;
          status.push(reason(error));
        }
      }
      if(productEnabled&&!previous){
        if(!bound.tabId)status.push('page');
        else{
          await bound.assertCurrent();
          const result=await readProducts({chrome,storedSession,request,connection,bound,autoId,
            healthEnabled:grant.healthAllowed===true,healthSynced,now,refreshRisks});
          await wakeAt(connection,version,result.nextSyncAt);
          status.push(result.status==='completed'?'products':result.status);
        }
      }
      return status;
    }finally{
      // Release only the reservation issued to this operation, even on navigation.
      try{
        const end=await request(connection,'auto/finish',{key,autoId});
        await wakeAt(connection,version,end.nextSyncAt);
      }catch{await wakeAt(connection,version,expiresAt);}
    }
  }
  function enqueue(connection,bound,version){
    const scope=JSON.stringify([version,connection.credential,account(connection),bound.shop.bindingKey,operationsShopKey(bound.shop)]);
    if(jobs.has(scope))return jobs.get(scope);
    const job=tail.then(()=>execute(connection,bound,version)).catch(error=>[reason(error)]).finally(()=>jobs.delete(scope));
    jobs.set(scope,job);
    tail=job;
    return job;
  }

  async function scan(connection,{page,bound,alarm=false}={}){
    const version=generation;
    const report=message=>notice(connection,version,message);
    const seen=new Set(), tasks=[], issues=[];
    const add=source=>{
      const shop=source?.shop;
      if(!shop?.bindingKey||!shop.sellerId||!shop.region||!shop.origin){issues.push('page');return;}
      const key=JSON.stringify([shop.bindingKey,operationsShopKey(shop)]);
      if(seen.has(key))return;
      seen.add(key);
      tasks.push(enqueue(connection,source,version));
    };
    try{
      await verify(connection,version);
      if(!await chrome.permissions.contains({origins:[connection.origin+'/*']})){
        await report(labels.permission);
        return {skipped:'permission'};
      }
      if(bound)add(bound);
      else{
        const pages=page?[page]:await discoverSellers();
        for(const {sender,epoch} of pages){
          await verify(connection,version);
          try{add(await observeSeller(connection,sender,epoch));}
          catch(error){issues.push(error.manualVerification?'blocked':'page');}
        }
        if(alarm&&!pages.length){
          const cached=await cachedSeller(connection);
          if(cached)add(cached);
        }
      }
      if(!tasks.length){
        await report(labels[issues[0]||'page']);
        return {skipped:'page'};
      }
      await report('正在核对 '+tasks.length+' 家店的同步授权和进度');
      const results=await Promise.all(tasks);
      const states=[...new Set([...results.flat(),...issues].map(key=>Object.hasOwn(labels,key)?labels[key]:labels.failed))];
      await report('最近检查 '+tasks.length+' 家店 · '+states.join(' · '));
      return {checked:tasks.length};
    }catch(error){
      await report(labels[reason(error)]).catch(()=>{});
      return {skipped:reason(error)};
    }
  }
  return {scan,cancel(){generation++;}};
}
