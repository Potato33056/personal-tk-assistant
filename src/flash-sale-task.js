// Recovery rules: Aurora v3.2.2 modules/d8a6edb4a296381631ba.js:226-295.
// Transport/unknown outcomes keep the personal edition's pending-result stop policy.
export async function waitForNextPromotionBatch({local,shouldStop=()=>false,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}){
  if(shouldStop())return false;
  if(local)await wait(5000);
  return !shouldStop();
}

export async function runFlashSaleBatch(options,config,{create,shouldStop=()=>false,onAttempt,nameForWindow,
  wait=()=>Promise.resolve()}){
  let products=options.products,start=options.start,end=options.end,delayCount=0,isRetry=false;
  const excluded=[],attempts=[];
  const activityName=()=>delayCount?(nameForWindow?.({start,end,delayCount})??`${options.name} · 顺延${delayCount}`):options.name;
  const finish=result=>({...result,name:activityName(),start,end,delayCount,excluded,attempts});
  for(;;){
    if(shouldStop()){
      const last=attempts.at(-1);
      return {...finish({status:'stopped',message:'已停止后续创建。',stop:true}),
        ...(last?{name:last.name,start:last.start,end:last.end,delayCount:last.delayCount}:{})};
    }
    const request={...options,name:activityName(),start,end,products};
    let result;
    try{result=await create(request);}
    catch(error){
      const failure=error instanceof Error?error:new Error(String(error));
      attempts.push({name:request.name,start,end,delayCount,status:failure.outcomeUnknown?'unknown':'failed',message:failure.message});
      throw Object.assign(failure,{flashSaleRecovery:finish({})});
    }
    const attempt={name:request.name,start,end,delayCount,status:result.status,code:result.code,message:result.message,details:result.details};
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
    }else{
      if(config.timeType!=='hours'||delayCount>=5)return finish({...result,
        message:`所有商品时段冲突，${config.timeType==='custom'?'指定时间模式不支持顺延':'已顺延5次仍冲突'}。`});
      const shift=(Number(config.hours)||4)*3600;
      if(!Number.isSafeInteger(shift)||shift<=0||!Number.isSafeInteger(start+shift)||!Number.isSafeInteger(end+shift))
        return finish({...result,recoveryMessage:'活动时长无效，未自动顺延。'});
      start+=shift;end+=shift;delayCount++;isRetry=false;
    }
    await wait();
    // The loop guard also handles a shop switch or user stop during this wait.
  }
}
