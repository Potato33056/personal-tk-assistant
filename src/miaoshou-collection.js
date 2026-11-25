// Original ERP protocol: background/miaoshouCollection__background__4tqKY:13–47.
export const MIAOSHOU_API_ORIGIN='https://erp.91miaoshou.com/api';
export const MIAOSHOU_LOGIN_URL='https://erp.91miaoshou.com';
export const MIAOSHOU_COLLECT_BOX_URL='https://erp.91miaoshou.com/common_collect_box/items?tabPaneName=all';
const formHeaders={'Content-Type':'application/x-www-form-urlencoded; charset=UTF-8'};

function loginError(){return Object.assign(new Error('请在当前浏览器打开妙手ERP登录账户。'),{code:'miaoshou-login',requestNotSent:true});}
async function request(path,options,{fetchImpl,signal,assertCurrent,onSend}){
  await assertCurrent();
  onSend?.();
  const response=await fetchImpl(MIAOSHOU_API_ORIGIN+path,{...options,credentials:'include',redirect:'error',signal});
  if(!response.ok)throw new Error(`妙手请求失败（HTTP ${response.status}）`);
  const payload=await response.json();
  await assertCurrent();
  return payload;
}
function dependencies({fetchImpl=globalThis.fetch,assertCurrent=async()=>{},signal,markPending}={}){
  return {fetchImpl,assertCurrent,signal,markPending};
}
export async function readMiaoshouAccount(options={}){
  const deps=dependencies(options);
  const data=await request('/auth/account/getAccountInfo',{method:'GET'},deps);
  if(data?.result!=='success')throw loginError();
  // The source has no account-id field requirement. Do not invent a private author/ERP binding.
  return {connected:true};
}

export async function createMiaoshouCollector(options={}){
  const deps=dependencies(options);
  let settings;
  try{
    await readMiaoshouAccount(deps);
    const migrations=await request('/auth/account/getFinishDataMigratePlatformList',{method:'GET'},deps);
    const body=new URLSearchParams();
    if(Array.isArray(migrations?.platformList))migrations.platformList.forEach((platform,index)=>body.append(`finishDataMigratePlatformList[${index}]`,platform));
    settings=await request('/move/common_collect_box/initCollectBoxSetting',{method:'POST',headers:formHeaders,body:body.toString()||undefined},deps);
    if(settings?.result!=='success')throw new Error('采集失败，请在当前浏览器窗口登录妙手，检查妙手是否正常');
  }catch(error){throw Object.assign(error,{requestNotSent:true});}
  const collectBoxSetting=JSON.stringify({...settings,isAutoPublish:'0'});
  return async function collect(urls,{runId}={}){
    if(!Array.isArray(urls)||!urls.length||urls.some(url=>typeof url!=='string'||!url.trim()))
      throw Object.assign(new Error('没有有效的商品链接可采集'),{requestNotSent:true});
    const form=new FormData();
    form.append('collectBoxSetting',collectBoxSetting);
    form.append('fetchInfo[fetchType]','userDefinedLinksCopy');
    form.append('fetchInfo[collectLinks]',urls.join('\n'));
    form.append('autoClaimedConfig[claimedPlatforms][0]','tiktok');
    form.append('autoClaimedConfig[isAutoClaimed]','1');
    try{await deps.assertCurrent();await deps.markPending?.({urls,runId});}
    catch(error){throw Object.assign(error,{requestNotSent:true});}
    let sent=false;
    try{
      await deps.assertCurrent();
      const data=await request('/move/common_collect_box/fetchItem',{method:'POST',body:form},{...deps,onSend:()=>{sent=true;}});
      if(data?.result==='success')return {status:'synced',syncedCount:urls.length};
      if(data?.result===undefined||data?.result===null)return {status:'unknown',stop:true,message:'妙手同步结果待确认，请先查看妙手采集箱，勿重复提交。'};
      return {status:'failed',message:String(data.reason||'采集失败')};
    }catch(error){
      if(!sent)throw Object.assign(error,{requestNotSent:true});
      return {status:'unknown',stop:true,message:error.scopeChanged?'页面或店铺已切换，请核对刚才的妙手同步结果。':
        '妙手同步结果待确认，请先查看妙手采集箱，勿重复提交。'};
    }
  };
}
export async function syncMiaoshouRecords({urls,runId},options={}){
  return (await createMiaoshouCollector(options))(urls,{runId});
}

// Original 1de94ea6c97813bb3490:313–334: source + search, then unsynced, then optional selected IDs.
export function selectMiaoshouSyncRecords(records,{platform,keyword='',selected=new Set(),id}={}){
  const term=keyword.toLowerCase();
  const candidates=records.filter(record=>(!platform||record.platform===platform)&&(!term||
    [record.product_name,record.product_id,record.shop_name].some(value=>String(value??'').toLowerCase().includes(term)))&&!record.sync_to_miaoshou);
  const chosen=id?candidates.filter(record=>record.id===id):selected.size?candidates.filter(record=>selected.has(record.id)):candidates;
  const syncable=chosen.filter(record=>typeof record.product_link==='string'&&record.product_link.trim());
  return {records:syncable,urls:syncable.map(record=>record.product_link),missingLinks:chosen.length-syncable.length};
}
