// gather__background__9uRxF:27–32,57–69. This is separate from ranking's filter-first selection.
export const NATIVE_OPPORTUNITY_GATHER_DEFAULTS={imageGatherCount:3,imageMax:100,poolLimit:1,priceMin:0,priceMax:0};
export function pickNativeOpportunityCollection(list,settings={}){
  const config={...NATIVE_OPPORTUNITY_GATHER_DEFAULTS,...settings};
  return list.slice(0,config.imageGatherCount).filter(item=>config.priceMin?Number(item.priceInfo.price)>=config.priceMin:!config.priceMax||Number(item.priceInfo.price)<=config.priceMax);
}
export async function collectNativeOpportunitySimilar({image,uploadConfirmed},bound,{storage,readAccount,searchRaw,sync,acknowledge}={}){
  if(uploadConfirmed!==true)throw Object.assign(new Error('请先确认主图上传去向。'),{requestNotSent:true});
  await bound.verifyCurrent();
  const settings={...NATIVE_OPPORTUNITY_GATHER_DEFAULTS,...(await storage.get('tk-gather-config'))['tk-gather-config']};
  await readAccount({assertCurrent:bound.verifyCurrent,signal:AbortSignal.timeout(120000)});
  await bound.verifyCurrent();
  const raw=await searchRaw({imageUrl:image,maxResults:settings.imageGatherCount,uploadConfirmed},{signal:AbortSignal.timeout(120000)});await bound.verifyCurrent();
  const matches=pickNativeOpportunityCollection(raw,settings);
  if(!matches.length)return {status:'empty',message:'价格不符合'};
  const result=await sync({expected:bound.context,urls:matches.map(item=>item.promotionURL),runId:crypto.randomUUID()},bound.verifyCurrent);
  if(result.status==='synced'&&result.pending){
    try{await acknowledge(bound.context,JSON.stringify(result.pending),bound.verifyCurrent);return {...result,pending:null};}
    catch(error){return {...result,pending:result.pending,stop:true,message:'妙手已确认接收，但回执尚未确认：'+error.message};}
  }
  return result;
}
