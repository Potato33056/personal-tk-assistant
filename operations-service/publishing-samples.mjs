import {publisherChange,publisherRows,publisherConnection} from './web-publish-model.js';
import {checkDuration} from './web-video-model.js';

// This list is only available when explicitly enabled by a loopback fixture.
// Statistics are synthetic. Nothing in a shop grant enrolls a TikTok account.
const fixtures=[
  ['sample-orbit-th','星轨日用','sample_orbit_th','TH',['日用','主号'],'曼谷店',3600,16528,32,false,false],
  ['sample-orbit-us','星轨日用','sample_orbit_us','US',['日用'],'家居展示',850,2420,11,false,false],
  ['sample-garden','阳台花园','sample_garden','TH',['园艺'],'',1690,3407,16,false,true],
  ['sample-food','一日三餐','sample_food',null,[],'',0,0,0,false,false],
  ['sample-travel','小城散步','sample_travel','GB',['旅行'],'伦敦',null,null,null,true,true],
  ['sample-canvas','手作日记','sample_canvas',null,[],'',0,0,0,false,false]
].map(([key,displayName,username,country,tags,note,followers,likes,videos,reconnect,statsReconnect],i)=>({
  key,displayName,username,country,tags,note,followers,likes,videos,reconnect,statsReconnect,
  connectedAt:Date.UTC(2026,10,3+i,4,15),
  duetDisabled:key==='sample-garden',commentDisabled:false,stitchDisabled:false
}));

export async function seedPublishing(db) {
  await db.transaction(async tx=>{
    await tx.exec(`CREATE TABLE IF NOT EXISTS operations_publish_samples (
      profile_key text PRIMARY KEY, revision integer NOT NULL DEFAULT 0, label jsonb NOT NULL)`);
    await tx.exec(`ALTER TABLE operations_publish_samples ADD COLUMN IF NOT EXISTS connected boolean NOT NULL DEFAULT true;
      ALTER TABLE operations_publish_samples ADD COLUMN IF NOT EXISTS activated_at bigint;
      ALTER TABLE operations_publish_samples ADD COLUMN IF NOT EXISTS max_video_seconds integer
        CHECK (max_video_seconds > 0)`);
    for(const {key,country,tags,note} of fixtures)await tx.query(
      'INSERT INTO operations_publish_samples (profile_key,label,connected) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING',
      [key,JSON.stringify({country,tags,note}),key!=='sample-canvas']);
  });
}

export async function publishingProfiles(db,lock=false) {
  const {rows}=await db.query('SELECT profile_key,revision,label,connected,activated_at,max_video_seconds FROM operations_publish_samples ORDER BY profile_key'+(lock?' FOR UPDATE':''));
  const labels=new Map(rows.map(r=>[r.profile_key,r]));
  const accounts=[],available=[];
  for(const f of fixtures) {
    if(!labels.has(f.key))continue;
    const {revision,connected,activated_at,max_video_seconds,label:{country,tags,note}}=labels.get(f.key);
    if(!connected)available.push({key:f.key,revision,username:f.username,displayName:f.displayName});
    else accounts.push({...f,country,tags,note,revision,
      ...(max_video_seconds==null?{}:{maxVideoSeconds:max_video_seconds}),...(activated_at===null?{}:{
      reconnect:false,statsReconnect:false,connectedAt:Number(activated_at)})});
  }
  const data={sample:true,accounts,available,recentTopics:['居家','开箱','旅行']};
  publisherRows(data);
  return data;
}

// This optional value belongs to the current sample connection. Neither the
// user nor the country supplies a limit. Never revalidate a saved receipt.
export function checkPostingDuration(profile,milliseconds) {
  try{checkDuration(milliseconds/1000,profile.maxVideoSeconds);}
  catch(error){throw Object.assign(error,{status:400});}
}

// The ad mock has its own independent grants. Derive its fixed set of
// historical posts from the original examples, including across a restart.
export const sampleAuthors=()=>fixtures.filter(f=>f.key!=='sample-canvas').map(
  ({key,username,reconnect})=>({key,username,reconnect}));

export async function changePublishingConnection(tx,input,now) {
  const data=await publishingProfiles(tx,true);
  const step=publisherConnection(data,input);
  const connected=step.action!=='disconnect';
  const {affectedRows}=await tx.query(`UPDATE operations_publish_samples
    SET connected=$1,activated_at=$2,revision=$3,max_video_seconds=NULL,
        label=CASE WHEN $4 THEN label ELSE $5::jsonb END
    WHERE profile_key=$6 AND revision=$7`,[connected,connected?now():null,step.revision,
    step.action==='reconnect',JSON.stringify({country:null,tags:[],note:''}),step.key,input.revision]);
  if(affectedRows!==1)throw Object.assign(new Error('模拟账号已变化，请刷新列表。'),{status:409});
  return {sample:true,...step};
}

export async function savePublishingLabels(tx,input,checkSession) {
  const {accounts}=await publishingProfiles(tx,true);
  const updates=publisherChange(accounts,input);
  await checkSession();
  for(const {key,country,tags,note,revision} of updates) {
    const {affectedRows}=await tx.query(`UPDATE operations_publish_samples SET label=$1,revision=$2
      WHERE profile_key=$3 AND revision=$4`,[JSON.stringify({country,tags,note}),revision,key,revision-1]);
    if(affectedRows!==1)throw Object.assign(new Error('发布账号已变化，请刷新列表核对。'),{status:409});
  }
  return {saved:updates.map(({key,revision})=>({key,revision}))};
}
