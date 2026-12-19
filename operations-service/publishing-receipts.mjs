import {randomUUID} from 'node:crypto';
import {publishingProfiles,checkPostingDuration} from './publishing-samples.mjs';
import {sampleVideoSource} from './publishing-library.mjs';

// Only enabled in the loopback publishing exercise. No file name, URL,
// caption, cover, account name or user-provided video identifier is stored.
export async function initPostingReceipts(db) {
  await db.exec(`CREATE TABLE IF NOT EXISTS operations_publish_receipts (
    request_id text PRIMARY KEY,
    state text NOT NULL CHECK (state IN ('recorded','removed','gone','notApplied')),
    payload jsonb, recorded_at bigint,
    CHECK ((state='recorded')=(recorded_at IS NOT NULL))
  )`);
}
export async function localPostHistory(db) {
  const {rows}=await db.query(`SELECT request_id,payload,recorded_at FROM operations_publish_receipts
    WHERE state='recorded' ORDER BY recorded_at DESC,request_id DESC`);
  return rows.map(({request_id,payload,recorded_at})=>({id:request_id,...payload,at:Number(recorded_at)}));
}
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
const uuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(value);
const exact=(input,keys)=>Object.keys(input).length===keys.length&&keys.every(k=>Object.hasOwn(input,k));
const fields=['action','account','revision','source','item','durationMs','ai'];
const localId=kind=>'sample-'+kind+'-'+randomUUID().replaceAll('-','').slice(0,16);

function check(input) {
  if(!uuid(input?.id))fail('模拟操作编号无效。');
  if(input.action==='review'&&exact(input,['id','action']))return;
  if(input.action==='remove'&&exact(input,['id','action','target','publishId'])&&uuid(input.target)&&
    input.target!==input.id&&typeof input.publishId==='string'&&/^sample-publish-[0-9a-f]{16}$/.test(input.publishId))return;
  if(!['direct','inbox'].includes(input.action)||!exact(input,['id',...fields])||
    typeof input.account!=='string'||!Number.isSafeInteger(input.revision)||input.revision<0||
    !Number.isSafeInteger(input.durationMs)||input.durationMs<3000||input.durationMs>600000||
    (input.action==='inbox'?input.ai!==null:typeof input.ai!=='boolean'))fail('请核对模拟发布信息。');
  if(input.source==='upload'){
    if(input.item!==null)fail('本地上传不保存文件标识。');
  }else{
    const {video}=sampleVideoSource({source:input.source,key:input.item});
    if(video.generated&&input.action==='direct'&&!input.ai)fail('生成视频直发须标注 AI 生成。');
  }
}
function result(id,row) {
  const value={sample:true,id,state:row.state};
  if(row.state==='recorded')return {...value,post:{id,...row.payload,at:Number(row.recorded_at)}};
  if(row.state==='removed')return {...value,target:row.payload.target};
  return value;
}

// Called within the authenticated website transaction. A lookup that wins
// the race with an unknown submission permanently fences that identifier.
export async function changePostingReceipt(tx,input,now,onChange) {
  check(input);
  const {id,action}=input;
  const first=await tx.query(`INSERT INTO operations_publish_receipts (request_id,state)
    VALUES($1,'notApplied') ON CONFLICT DO NOTHING RETURNING request_id`,[id]);
  if(action==='review'||!first.rows.length){
    const {rows:[row]}=await tx.query(`SELECT state,payload,recorded_at FROM operations_publish_receipts
      WHERE request_id=$1 FOR UPDATE`,[id]);
    if(action==='review'||action==='remove'&&row.state==='removed'&&row.payload.target===input.target||
      row.state==='recorded'&&fields.every(k=>input[k]===row.payload[k]))return result(id,row);
    fail('本次操作编号已使用或停用，请先核对记录。',409);
  }
  if(action==='remove'){
    const removed=await tx.query(`UPDATE operations_publish_receipts SET state='gone',payload=NULL,recorded_at=NULL
      WHERE request_id=$1 AND state='recorded' AND payload->>'publishId'=$2 RETURNING request_id`,
      [input.target,input.publishId]);
    if(!removed.rows.length)fail('发布记录已变化，请刷新核对。',409);
    await tx.query(`UPDATE operations_publish_receipts SET state='removed',payload=$2::jsonb
      WHERE request_id=$1`,[id,JSON.stringify({target:input.target})]);
    onChange?.();
    return {sample:true,id,state:'removed',target:input.target};
  }
  const {accounts}=await publishingProfiles(tx,true);
  const profile=accounts.find(p=>p.key===input.account);
  if(!profile||profile.reconnect||profile.revision!==input.revision)fail('发布账号已变化，请刷新核对。',409);
  checkPostingDuration(profile,input.durationMs);
  const details=Object.fromEntries(fields.map(k=>[k,input[k]]));
  details.publishId=localId('publish');
  details.videoId=action==='direct'?localId('video'):null;
  const {rows:[row]}=await tx.query(`UPDATE operations_publish_receipts SET state='recorded',payload=$2::jsonb,recorded_at=$3
    WHERE request_id=$1 RETURNING state,payload,recorded_at`,[id,JSON.stringify(details),now()]);
  onChange?.();
  return result(id,row);
}
