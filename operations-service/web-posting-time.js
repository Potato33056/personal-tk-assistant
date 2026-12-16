import {publishingCountries} from './web-publish-model.js';

const minute=60000,day=1440*minute;
export const minimumLead=5*minute,maximumLead=10*day;
const locations=[
  ['US-E','America/New_York','美国 · 东部（纽约）'],
  ['US-W','America/Los_Angeles','美国 · 西部（洛杉矶）'],
  ['MX','America/Mexico_City','墨西哥（墨西哥城）'],['BR','America/Sao_Paulo','巴西（圣保罗）'],
  ['GB','Europe/London'],['IE','Europe/Dublin'],['FR','Europe/Paris'],['DE','Europe/Berlin'],
  ['ES','Europe/Madrid'],['IT','Europe/Rome'],['JP','Asia/Tokyo'],['ID','Asia/Jakarta','印尼（雅加达）'],
  ['TH','Asia/Bangkok'],['VN','Asia/Ho_Chi_Minh'],['MY','Asia/Kuala_Lumpur'],
  ['PH','Asia/Manila'],['SG','Asia/Singapore'],['CN','Asia/Shanghai','北京时间']
];
export const postingZones=new Map(locations.map(([key,tz,label])=>[key,{tz,label:label||publishingCountries.get(key)}]));
export const defaultZone=country=>country==='US'?'US-E':postingZones.has(country)?country:'CN';
const formatters=new Map();

export function wallTime(stamp,key){
  const zone=postingZones.get(key);
  if(!zone||!Number.isSafeInteger(stamp))throw new Error('请选择有效的时区和时间。');
  if(!formatters.has(key))formatters.set(key,new Intl.DateTimeFormat('en-GB',{
    timeZone:zone.tz,year:'numeric',month:'2-digit',day:'2-digit',
    hour:'2-digit',minute:'2-digit',hourCycle:'h23'
  }));
  const parts=Object.fromEntries(formatters.get(key).formatToParts(stamp).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

// A wall-clock time is not a timestamp. Collect offsets on both sides of
// any transition, then require an exact round trip for one instant only.
export function postingInstant(value,key){
  if(!postingZones.has(key))throw new Error('请选择发布时间所在的国家或地区。');
  if(!value)throw new Error('请选择当地发布时间。');
  const normal=typeof value==='string'&&/^[1-9]\d{3}-[01]\d-[0-3]\dT[0-2]\d:[0-5]\d$/.test(value);
  const local=normal?Date.parse(value+':00Z'):NaN;
  if(!Number.isFinite(local)||new Date(local).toISOString().slice(0,16)!==value)
    throw new Error('发布时间无效，请重新选择。');
  const candidates=new Set();
  for(const at of [local-day,local,local+day]){
    const offset=Date.parse(wallTime(at,key)+':00Z')-at;
    const instant=local-offset;
    if(wallTime(instant,key)===value)candidates.add(instant);
  }
  if(!candidates.size)throw new Error('当地时钟跳过了这个时间，请选择其他时刻。');
  if(candidates.size>1)throw new Error('当地时钟会两次经过这个时间，请改选其他时刻或用北京时间。');
  return [...candidates][0];
}

export function checkSchedule(value,key,now){
  const stamp=postingInstant(value,key);
  if(!Number.isSafeInteger(now))throw new Error('未能核对当前时间。');
  if(stamp<now+minimumLead)throw new Error('发布时间至少要在 5 分钟后。');
  if(stamp>now+maximumLead)throw new Error('最多只能安排到 10 天以内。');
  return stamp;
}

export function timePair(stamp,key){
  const beijing='北京时间 '+wallTime(stamp,'CN').replace('T',' ');
  if(key==='CN')return beijing;
  return postingZones.get(key).label+'当地 '+wallTime(stamp,key).replace('T',' ')+' · '+beijing;
}

const shortcuts=[
  [0,'19:00','今晚 7 点'],[0,'21:00','今晚 9 点'],
  [1,'07:00','明早 7 点'],[1,'12:00','明天中午 12 点'],
  [1,'19:00','明晚 7 点'],[1,'21:00','明晚 9 点']
];
export function postingChoices(key,now){
  // Advance one local calendar date. A day at a DST boundary may not be 24 hours.
  const today=wallTime(now,key).slice(0,10);
  const tomorrow=new Date(Date.parse(today+'T00:00:00Z')+day).toISOString().slice(0,10);
  return shortcuts.map(([next,time,label])=>({value:(next?tomorrow:today)+'T'+time,label}))
    .filter(o=>postingInstant(o.value,key)>=now+minimumLead).slice(0,4);
}
