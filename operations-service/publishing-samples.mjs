import {publisherChange,publisherRows} from './web-publish-model.js';

// This list is only available when explicitly enabled by a loopback fixture.
// Statistics are synthetic. Nothing in a shop grant enrolls a TikTok account.
const fixtures=[
  ['sample-orbit-th','星轨日用','sample_orbit_th','TH',['日用','主号'],'曼谷店',3600,16528,32,false,false],
  ['sample-orbit-us','星轨日用','sample_orbit_us','US',['日用'],'家居展示',850,2420,11,false,false],
  ['sample-garden','阳台花园','sample_garden','TH',['园艺'],'',1690,3407,16,false,true],
  ['sample-food','一日三餐','sample_food',null,[],'',0,0,0,false,false],
  ['sample-travel','小城散步','sample_travel','GB',['旅行'],'伦敦',null,null,null,true,true]
].map(([key,displayName,username,country,tags,note,followers,likes,videos,reconnect,statsReconnect],i)=>({
  key,displayName,username,country,tags,note,followers,likes,videos,reconnect,statsReconnect,
  connectedAt:Date.UTC(2026,10,3+i,4,15),
  duetDisabled:key==='sample-garden',commentDisabled:false,stitchDisabled:false
}));

export async function seedPublishing(db) {
  await db.transaction(async tx=>{
    await tx.exec(`CREATE TABLE IF NOT EXISTS operations_publish_samples (
      profile_key text PRIMARY KEY, revision integer NOT NULL DEFAULT 0, label jsonb NOT NULL)`);
    for(const {key,country,tags,note} of fixtures)await tx.query(
      'INSERT INTO operations_publish_samples (profile_key,label) VALUES ($1,$2) ON CONFLICT DO NOTHING',
      [key,JSON.stringify({country,tags,note})]);
  });
}

export async function publishingProfiles(db,lock=false) {
  const {rows}=await db.query('SELECT profile_key,revision,label FROM operations_publish_samples ORDER BY profile_key'+(lock?' FOR UPDATE':''));
  const labels=new Map(rows.map(r=>[r.profile_key,r]));
  const accounts=fixtures.filter(f=>labels.has(f.key)).map(f=>{
    const {revision,label:{country,tags,note}}=labels.get(f.key);
    return {...f,country,tags,note,revision};
  });
  const data={sample:true,accounts,recentTopics:['居家','开箱','旅行']};
  if(accounts.length)publisherRows(data);
  return data;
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
