// The 3.3.2 single-check receipt is independent of product-list similarity.
// This boundary parses a supplied response only. It holds no author credentials
// and does not dispatch a billable check or replay an unconfirmed submission.
const version='2026-10-09-v2';
const day=86400000;
const text=value=>typeof value==='string'?value:'';
const requestId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(value);
const unknown=(id,errorCode)=>({requestID:id,status:'UNKNOWN',...(errorCode?{errorCode}:{})});

export function infringementKey(input,account) {
  if(!account)return null;
  return 'infringement:'+JSON.stringify([version,text(input.title).trim(),text(input.imageUrl).trim(),
    text(input.country).trim().toUpperCase(),account]);
}

function verified(info) {
  const amount=info?.infringementProbability;
  if(typeof info?.titleInfringement!=='boolean'||typeof info?.imageInfringement!=='boolean'||
      !Number.isFinite(amount)||amount<0||amount>100||!(Number(String(info.infringementProbabilityText||'').replace('%',''))<=100))
    return null;
  const voided=text(info.titleReason).trimStart().startsWith('标题含判罚库品牌词');
  if(voided&&!info.imageInfringement)return null;
  return {titleInfringement:!voided&&info.titleInfringement,imageInfringement:info.imageInfringement,
    titleReason:voided?'':text(info.titleReason),imageReason:text(info.imageReason),titleChecked:!voided&&info.titleChecked!==false,
    imageChecked:info.imageChecked!==false,infringementProbability:amount,
    infringementProbabilityText:voided?'':text(info.infringementProbabilityText),...(voided?{titleVoided:true}:{})};
}

export function readInfringementCache(entry,input,account,now) {
  if(!account||entry?.key!==infringementKey(input,account)||entry.version!==version)return null;
  const at=Number.isFinite(entry.checkedAt)?entry.checkedAt:entry.expiresAt-day;
  if(!Number.isFinite(at)||at+15*day<=now)return null;
  const data=verified(entry.info);
  return data?{...data,checkedAt:at}:null;
}

export function parseInfringementReceipt(task,account,http,reply) {
  const id=task?.requestId;
  if(!requestId(id)||!account||task.userScope!==account)return unknown(id,'ACCOUNT_CHANGED');
  if(reply?.requestId!==id)return unknown(id);
  if(http===404)return unknown(id,reply.code==='REQUEST_NOT_FOUND'?'TASK_NOT_FOUND':undefined);
  if(reply.status==='FAILED'||[400,401,403].includes(http))return {requestID:id,status:'FAILED'};
  if(!(http>=200&&http<300))return unknown(id);
  if(reply.status==='PROCESSING')return {requestID:id,status:'PROCESSING'};
  if(http===202||reply.status!=='SUCCESS')return unknown(id);
  const result=reply.result??reply.data??reply;
  const probability=result.infringement_probability;
  if(probability==null||typeof probability==='boolean'||String(probability).trim()==='')return unknown(id);
  const data=verified({titleInfringement:result.title_infringement,imageInfringement:result.image_infringement,
    infringementProbability:Number(probability),infringementProbabilityText:result.infringement_probability_text??'0%',
    titleReason:result.title_reason,imageReason:result.image_reason,titleChecked:result.title_checked,imageChecked:result.image_checked});
  if(!data)return unknown(id);
  return {requestID:id,status:'SUCCESS',data};
}

export async function checkPendingInfringement(task,{currentAccount,query,signal}) {
  const id=task?.requestId;
  if(!requestId(id)||!Number.isFinite(task.createdAt)||!task.userScope)return unknown(id,'LEGACY_TASK_NOT_CONFIRMED');
  try{
    if(await currentAccount()!==task.userScope)return unknown(id,'ACCOUNT_CHANGED');
    if(signal?.aborted)return unknown(id);
    const {status,body}=await query({requestId:id,queryOnly:true,timeout:30000,signal});
    if(signal?.aborted)return unknown(id);
    return parseInfringementReceipt(task,await currentAccount(),status,body);
  }catch{return unknown(id);}
}
