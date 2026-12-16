import {publishingProfiles} from './publishing-samples.mjs';
import {allowedProfiles,orderVideos,recentLimit} from './web-video-data.js';

const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const daily=86400000;
const windowData=new Map([
  ['sample-orbit-th',{days:7,views:12300,likes:972,comments:66,shares:108,newFollowers:48}],
  ['sample-orbit-us',{days:7,views:8320,likes:481,comments:24,shares:76,newFollowers:21}]
]);
const subjects=['收纳盒','床头灯','露营杯','帆布包','折叠椅','餐垫','水壶','花架'];
function demoClips(profile) {
  const west=profile.key==='sample-orbit-us';
  const entries=[];
  const latest=Date.UTC(2026,11,12,west?1:5,30);
  for(let i=0;i<Math.min(profile.videos||0,recentLimit);i++){
    const key='example-'+(i+1);
    const noCover=west&&i===1;
    const unseen=!west&&i===1;
    entries.push({owner:profile.key,key,caption:i===4?'':subjects[(i+(west?3:0))%subjects.length]+' · 模拟短片 '+(i+1),
      createdAt:latest-i*daily,durationSec:11+i*3%47,views:unseen?0:416+i*1347%7200,
      likes:unseen?0:i*31%173,comments:unseen?0:i%11,shares:i===6?null:unseen?0:i*7%20,cover:noCover?null:i+(west?32:0),
      shareUrl:'https://media.example.invalid/'+profile.username+'/'+key});
  }
  return entries;
}

// Restricted to the same loopback fixture as the five publishing identities.
// No user-provided URLs or platform identities are accepted.
export async function publishingVideos(db,input) {
  if(!input||typeof input.account!=='string'||!Number.isSafeInteger(input.offset)||input.offset<0||
      Object.keys(input).length!==2)fail(400,'请核对所选账号。');
  const {account,offset}=input,{accounts}=await publishingProfiles(db);
  const profiles=allowedProfiles(accounts,account);
  if(!profiles.length)fail(403,'账号未在当前模拟范围内，或需要重新连接才能看数据。');
  const reports=profiles.flatMap(({key})=>windowData.has(key)?[{key,...windowData.get(key)}]:[]);
  const all=orderVideos(profiles.flatMap(demoClips));
  if(offset>all.length)fail(409,'可见账号已变化，请重新读取。');
  const entries=all.slice(offset,offset+16);
  const version=profiles.map(p=>p.key+'-'+p.revision).join('.');
  return {sample:true,account,offset,reports,entries,done:offset+entries.length===all.length,total:all.length,version};
}
