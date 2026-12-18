// The 3.3.2 single-check receipt is independent of product-list similarity.
// This boundary parses a supplied response only. It holds no author credentials
// and does not dispatch a billable check or replay an unconfirmed submission.
const version='2026-10-09-v2';
const day=86400000;
const text=value=>typeof value==='string'?value:'';
const requestId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{8,100}$/.test(value);
const unknown=(id,errorCode)=>({requestID:id,status:'UNKNOWN',...(errorCode?{errorCode}:{})});

export const checkSiteFields=Object.freeze(['sellerId','region','origin']);
// An older receipt may omit the optional site fields. An explicit field
// still has to agree with the site reading the result.
export function matchesTkCheckShop(record,context){
  return !!record&&checkSiteFields.every(key=>record[key]===undefined||record[key]===context[key]);
}

export function matchesTkCheckTarget(record,context,productId,account){
  return matchesTkCheckShop(record,context)&&
    (record.productId==null||record.productId===productId)&&
    (record.userScope===undefined||record.userScope===account);
}

export function infringementKey(input,account) {
  if(!account)return null;
  return 'infringement:'+JSON.stringify([version,text(input.title).trim(),text(input.imageUrl).trim(),
    text(input.country).trim().toUpperCase(),account]);
}

export function confirmedInfringementEntry(task,receipt,checkedAt){
  if(!task?.key||!task.userScope||!requestId(task.requestId)||receipt?.requestID!==task.requestId||
     receipt.status!=='SUCCESS'||!receipt.taskKnown||!Number.isFinite(checkedAt)||!validInfo(receipt.data))return null;
  return {key:task.key,version,info:receipt.data,checkedAt};
}

function validInfo(info) {
  const amount=info?.infringementProbability;
  const display=info?.infringementProbabilityText??'';
  return typeof info?.titleInfringement==='boolean'&&typeof info?.imageInfringement==='boolean'&&
    Number.isFinite(amount)&&amount>=0&&amount<=100&&
    (typeof display==='string'||typeof display==='number')&&Number(String(display).replace('%',''))<=100;
}

function normalized(info) {
  // A prior read already removed the invalid reason. Its flag must survive a
  // second read, or the combined probability could be shown again.
  const voided=info.titleVoided===true||text(info.titleReason).trimStart().startsWith('标题含判罚库品牌词');
  if(voided&&!info.imageInfringement)return null;
  return {titleInfringement:!voided&&info.titleInfringement,imageInfringement:info.imageInfringement,
    titleReason:voided?'':text(info.titleReason),imageReason:text(info.imageReason),titleChecked:!voided&&info.titleChecked!==false,
    imageChecked:info.imageChecked!==false,infringementProbability:info.infringementProbability,
    infringementProbabilityText:voided?'':text(info.infringementProbabilityText),...(voided?{titleVoided:true}:{})};
}

export function readInfringementCache(entry,input,account,now=Date.now()) {
  if(!account||!input||Array.isArray(entry)||entry?.key!==infringementKey(input,account)||entry.version!==version)return null;
  const at=Number.isFinite(entry.checkedAt)?entry.checkedAt:Number.isFinite(entry.expiresAt)?entry.expiresAt-day:NaN;
  if(!Number.isFinite(at)||!Number.isFinite(now)||at+15*day<=now||!validInfo(entry.info))return null;
  const data=normalized(entry.info);
  return data?{...data,checkedAt:at}:null;
}

export function parseInfringementReceipt(task,account,http,reply) {
  const id=task?.requestId;
  if(!requestId(id)||!account||task.userScope!==account)return unknown(id,'ACCOUNT_CHANGED');
  if(!Number.isInteger(http))return unknown(id);
  const refusal=http===401?'auth_expired':http===403?
    (reply?.code==='INFRINGEMENT_DISABLED'?'detection_disabled':'quota_exceeded'):'';
  // An HTTP refusal still stops this queue. Without a matching request ID,
  // it says nothing about the outcome of the individual task.
  if(reply?.requestId!==id)return refusal?{...unknown(id),errorType:refusal}:unknown(id);
  if(http===404)return unknown(id,reply.code==='REQUEST_NOT_FOUND'?'TASK_NOT_FOUND':undefined);
  const taskKnown=['PROCESSING','SUCCESS','FAILED'].includes(reply.status);
  if(reply.status==='FAILED'||[400,401,403].includes(http)){
    const errorType=refusal||(http>=500?'server_error':reply.code==='data_inspection_failed'?'content_inspection_failed':'unknown');
    return {requestID:id,status:'FAILED',taskKnown,errorType};
  }
  if(!(http>=200&&http<300))return unknown(id);
  if(reply.status==='PROCESSING')return {requestID:id,status:'PROCESSING',taskKnown};
  if(http===202||reply.status!=='SUCCESS')return unknown(id);
  const result=reply.result??reply.data??reply;
  const probability=result.infringement_probability;
  if(!['number','string'].includes(typeof probability)||String(probability).trim()==='')return unknown(id);
  const info={titleInfringement:result.title_infringement,imageInfringement:result.image_infringement,
    infringementProbability:Number(probability),infringementProbabilityText:result.infringement_probability_text??'0%',
    titleReason:result.title_reason,imageReason:result.image_reason,titleChecked:result.title_checked,imageChecked:result.image_checked};
  if(!validInfo(info))return unknown(id);
  const data=normalized(info);
  if(!data)return {requestID:id,status:'FAILED',taskKnown,msg:'旧检测的标题结论因品牌词误判已作废。'};
  return {requestID:id,status:'SUCCESS',taskKnown,data};
}

export async function checkPendingInfringement(task,{currentAccount,query,signal}) {
  const id=task?.requestId;
  if(!requestId(id)||!Number.isFinite(task.createdAt)||!task.userScope)return unknown(id,'LEGACY_TASK_NOT_CONFIRMED');
  const {userScope,createdAt,key}=task;
  const stopped=()=>signal?.aborted||task.requestId!==id||task.userScope!==userScope||task.createdAt!==createdAt||task.key!==key;
  try{
    if(await currentAccount()!==userScope)return unknown(id,'ACCOUNT_CHANGED');
    if(stopped())return unknown(id);
    const {status,body}=await query({requestId:id,queryOnly:true,timeout:30000,signal});
    if(stopped())return unknown(id);
    const account=await currentAccount();
    if(stopped())return unknown(id);
    return parseInfringementReceipt(task,account,status,body);
  }catch{return unknown(id);}
}
