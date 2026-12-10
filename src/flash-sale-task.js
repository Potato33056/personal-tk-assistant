// Aurora v3.3.2 occupancy and creation: Parcel 9zjOH, bf6I3, 1LzuL.
// Transport/unknown outcomes keep the personal edition's pending-result stop policy.
export async function waitForNextPromotionBatch({local,shouldStop=()=>false,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  if(shouldStop())return false;
  if(local)await wait(5000);
  return !shouldStop();
}

export async function runFlashSaleBatch(options,_config,{create,shouldStop=()=>false,onAttempt,afterTransientFailure=false,
  wait=()=>Promise.resolve()}){
  const {name,start,end}=options;
  let products=options.products,isRetry=false;
  const excluded=[],attempts=[];
  const finish=result=>({...result,name,start,end,delayCount:0,excluded,attempts});
  for(;;){
    if(shouldStop())return finish({status:'stopped',message:'已停止后续创建。',stop:true});
    const request={...options,products};
    let result;
    try{result=await create(request);}
    catch(error){
      const failure=error instanceof Error?error:new Error(String(error));
      attempts.push({name,start,end,delayCount:0,status:failure.outcomeUnknown?'unknown':'failed',message:failure.message});
      throw Object.assign(failure,{flashSaleRecovery:finish({})});
    }
    const attempt={name,start,end,delayCount:0,status:result.status,code:result.code,message:result.message,details:result.details};
    attempts.push(attempt);
    await onAttempt?.(attempt);
    if(result.status!=='failed'||result.stop||result.pending)return finish(result);

    const price=result.message==='product abnormal'&&!isRetry;
    const conflict=Number(result.code)===17003212||String(result.message).includes('已在所选时段内报名参加其他促销活动');
    if(!price&&!conflict)return finish(result);
    const details=result.details;
    const currentIds=new Set(products.map(product=>product.product_id));
    // Do not infer affected products from missing, rounded, or foreign IDs.
    if(!Array.isArray(details)||!details.length||details.some(item=>typeof item?.id!=='string'||
      !/^\d+$/.test(item.id)||!currentIds.has(item.id)))return finish({...result,recoveryMessage:'平台失败商品明细不完整，未自动重试。'});
    const failedIds=new Set(details.map(item=>item.id));
    const remainder=products.filter(product=>!failedIds.has(product.product_id));
    if(price||remainder.length){
      for(const id of failedIds)excluded.push({id,type:price?'price':'conflict',
        message:details.filter(item=>item.id===id).map(item=>item.message).filter(Boolean).join('；')||(price?'价格异常':'已参加其他促销活动')});
      if(!remainder.length)return finish({...result,message:'所有商品价格异常，无剩余商品可创建。'});
      products=remainder;isRetry=true;
    }else return finish(afterTransientFailure?{...result,message:'所有商品时段冲突，该批次可能已在上一次请求中创建成功，请到秒杀活动管理核验'}:
      {...result,status:'skipped',message:'这组商品这个时段都已参加其他活动，已跳过'});
    await wait();
    // The loop guard also handles a shop switch or user stop during this wait.
  }
}

export function flashSaleSplitRetry(result,products,depth){
  if(depth>=3||result.status!=='failed'||result.stop||result.pending||result.details?.length)return null;
  const busy=[98001021,98001001].includes(Number(result.code))||/系统错误，?请稍后重试/.test(result.message);
  const skuLimit=Number(result.code)===17003157||/line items?[\s\S]{0,60}maximum allowed/i.test(result.message);
  if(!busy&&!skuLimit)return null;
  if(skuLimit){
    const limit=Number(result.message.match(/maximum allowed is\s*(\d+)/i)?.[1])||3000;
    const groups=[];
    let group=[],count=0;
    for(const product of products){
      const skus=Math.max(1,product.skus?.length??1);
      if(group.length&&count+skus>limit){groups.push(group);group=[];count=0;}
      group.push(product);count+=skus;
    }
    if(group.length)groups.push(group);
    if(groups.length>1)return {groups,afterTransientFailure:false};
  }
  const split=Math.ceil(products.length/2);
  const groups=products.length<=10?[products]:[products.slice(0,split),products.slice(split)];
  return {groups,afterTransientFailure:!skuLimit};
}

export function appendFlashSaleNameSuffix(name,suffix){
  const budget=50-suffix.length-1;
  let prefix='';
  for(const character of String(name)){
    if(prefix.length+character.length>budget)break;
    prefix+=character;
  }
  return prefix.replace(/[\s\-(（]+$/u,'')+'-'+suffix;
}

export function readFlashSaleOccupancy(abnormal){
  const entries=[];
  for(const [productId,info] of Object.entries(abnormal??{})){
    for(const entry of info?.abnormal_infos??[]){
      for(const overlap of entry?.overlap_promotion_list??[]){
        for(const promotion of overlap?.seller_promotion_infos??[]){
          if(Number(promotion.promotion_detail_type)!==9)continue;
          const seconds=value=>Number(value)>1e12?Math.floor(Number(value)/1000):Math.floor(Number(value));
          const start=seconds(promotion.period?.start_time),end=seconds(promotion.period?.end_time);
          if(start>0&&end>=start)entries.push({productId,id:String(promotion.id??''),name:promotion.name,start,end});
        }
      }
    }
  }
  return entries;
}

export async function loadFlashSaleOccupancy(start,end,{readPage,shouldStop=()=>false,pageSize}){
  const occupancy=new Map();
  let error='';
  const windowSeconds=30*86400;
  for(let time=start;time<end&&!shouldStop();time+=windowSeconds){
    const abnormalCheckPeriod={startTime:time,endTime:Math.min(end,time+windowSeconds)};
    try{
      for(let page=1;!shouldStop();page++){
        const data=await readPage(page,abnormalCheckPeriod);
        for(const row of data.occupancy){
          const intervals=occupancy.get(row.productId)??[];
          if(!intervals.some(item=>row.id?item.id===row.id:item.start===row.start&&item.end===row.end)){
            intervals.push(row);occupancy.set(row.productId,intervals);
          }
        }
        if(page*pageSize>=data.total)break;
      }
    }catch(failure){
      if(failure.scopeChanged)throw failure;
      error=failure.message;
    }
  }
  return {occupancy,error};
}

export function planFlashSaleWindows(windows,products,groupSize,occupancy){
  return windows.map(slot=>{
    const excluded=[],available=[];
    for(const product of products){
      const conflict=occupancy.get(product.product_id)?.find(item=>item.start<=slot.end&&slot.start<=item.end);
      if(conflict)excluded.push({id:product.product_id,type:'conflict',message:conflict.name||'已参加其他促销活动'});
      else available.push(product);
    }
    const batches=[];
    for(let index=0;index<available.length;index+=groupSize)batches.push(available.slice(index,index+groupSize));
    return {slot,batches,excluded};
  });
}
