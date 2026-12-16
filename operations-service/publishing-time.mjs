import {publishingProfiles} from './publishing-samples.mjs';
import {checkSchedule,wallTime,postingZones} from './web-posting-time.js';

const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const matches=(obj,fields)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&
  fields.length===Object.keys(obj).length&&fields.every(k=>Object.hasOwn(obj,k));
const shape=['key','account','revision','zone','value','instant','durationMs'];

// The local exercise records only the selected clock time and a sample profile.
// There is no media reference, caption, platform task or background publisher.
export async function seedPostingTimes(db){
  await db.exec(`CREATE TABLE IF NOT EXISTS operations_publish_time_samples (
    key uuid PRIMARY KEY, profile_key text NOT NULL REFERENCES operations_publish_samples(profile_key),
    zone text NOT NULL, instant bigint NOT NULL, duration_ms integer NOT NULL, canceled boolean NOT NULL DEFAULT false
  )`);
}

export async function postingTimes(db,now){
  const {rows}=await db.query(`SELECT key,profile_key,zone,instant,duration_ms,connected
    FROM operations_publish_time_samples JOIN operations_publish_samples USING (profile_key)
    WHERE NOT canceled ORDER BY instant,key`);
  const time=now();
  return {sample:true,time,items:rows.map(r=>({
    key:r.key,account:r.profile_key,zone:r.zone,instant:Number(r.instant),durationMs:r.duration_ms,
    due:Number(r.instant)<=time,...(r.connected?{}:{disconnected:true})
  }))};
}

export async function changePostingTime(tx,input,now){
  if(typeof input?.key!=='string'||!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(input.key))
    fail(400,'请核对模拟排期。');
  const removing=matches(input,['key','cancel'])&&input.cancel===true;
  if(!removing&&!matches(input,shape))fail(400,'模拟排期信息不完整。');
  const {key,account,revision,zone,value,instant,durationMs}=input;
  const {accounts}=await publishingProfiles(tx,true);
  const {rows:[found]}=await tx.query('SELECT * FROM operations_publish_time_samples WHERE key=$1 FOR UPDATE',[key]);
  if(removing){
    if(!found||!accounts.some(r=>r.key===found.profile_key&&!r.reconnect))fail(404,'未找到可取消的模拟排期。');
    if(found.canceled||Number(found.instant)<=now())fail(409,'排期已取消或已到时间，请核对最新列表。');
    await tx.query('UPDATE operations_publish_time_samples SET canceled=true WHERE key=$1',[key]);
    return {sample:true,key,canceled:true};
  }
  const p=accounts.find(row=>row.key===account&&!row.reconnect);
  if(!p)fail(403,'模拟发布账号不可用。');
  if(p.revision!==revision)fail(409,'账号资料已变化，请刷新后重新核对。');
  if(!Number.isSafeInteger(durationMs)||durationMs<3000||durationMs>600000||
     !postingZones.has(zone)||!Number.isSafeInteger(instant))fail(400,'请核对视频时长和时间。');
  // Replaying the same receipt cannot revive a canceled entry, even after
  // the five-minute lead window has passed.
  if(found){
    if(found.canceled||found.profile_key!==account||found.zone!==zone||Number(found.instant)!==instant||
        found.duration_ms!==durationMs||wallTime(instant,zone)!==value)fail(409,'原排期已变化，请刷新核对。');
    return {sample:true,key,canceled:false};
  }
  let checked;
  try{checked=checkSchedule(value,zone,now());}
  catch(err){fail(400,err.message);}
  if(checked!==instant)fail(400,'本机和服务端换算的时间不同，请核对时区。');
  await tx.query(`INSERT INTO operations_publish_time_samples (key,profile_key,zone,instant,duration_ms)
    VALUES ($1,$2,$3,$4,$5)`,[key,account,zone,instant,durationMs]);
  return {sample:true,key,canceled:false};
}
