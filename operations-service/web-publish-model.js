// The website keeps publishing profiles separate from the seller bindings
// and advertising accounts. There is no token or post endpoint in this model.
export const publishingCountries = new Map([
  ['US','美国'],['MX','墨西哥'],['BR','巴西'],['GB','英国'],['IE','爱尔兰'],['FR','法国'],['DE','德国'],
  ['ES','西班牙'],['IT','意大利'],['JP','日本'],['ID','印尼'],['TH','泰国'],['VN','越南'],['MY','马来西亚'],
  ['PH','菲律宾'],['SG','新加坡']
]);

export const countryName = code=>publishingCountries.get(code) || '没设国家';
export const publishingName = row=>[row.displayName,row.username && '@'+row.username].filter(Boolean).join(' · ');
const record = v=>v!==null && typeof v==='object' && !Array.isArray(v);
const fields = (v,keys)=>record(v) && Object.keys(v).length===keys.length && keys.every(k=>Object.hasOwn(v,k));
const text = v=>typeof v==='string' && !v.includes('\0') && !/[\ud800-\udfff]/u.test(v);
const count = v=>Number.isSafeInteger(v) && v>=0;
const allowed = country=>country===null || publishingCountries.has(country);
const validTags = tags=>Array.isArray(tags) && tags.length<=8 && new Set(tags).size===tags.length &&
  tags.every(tag=>text(tag) && !!tag && tag===tag.trim());
const validLabel = v=>allowed(v.country) && validTags(v.tags) && text(v.note) && v.note.length<=200;
const profile = v=>record(v) && text(v.key) && !!v.key && count(v.revision) && validLabel(v) &&
  text(v.displayName) && text(v.username) && !!publishingName(v) && typeof v.reconnect==='boolean' &&
  (v.maxVideoSeconds==null||Number.isFinite(v.maxVideoSeconds)&&v.maxVideoSeconds>0) &&
  ['duetDisabled','commentDisabled','stitchDisabled'].every(k=>!Object.hasOwn(v,k)||typeof v[k]==='boolean') &&
  typeof v.statsReconnect==='boolean' && [v.followers,v.likes,v.videos,v.connectedAt].every(k=>k===null||count(k));

export function publisherRows(data) {
  const rows=data?.accounts;
  const choices=data?.available===undefined?[]:data.available;
  if(data?.sample!==true || !Array.isArray(rows) || !rows.every(profile) ||
      !Array.isArray(choices) || !choices.every(choice=>fields(choice,['key','revision','username','displayName']) &&
        text(choice.key) && choice.key && count(choice.revision) && text(choice.username) && choice.username && text(choice.displayName)) ||
      !(rows.length+choices.length) || new Set([...rows,...choices].map(r=>r.key)).size!==rows.length+choices.length)
    throw new Error('未取得完整的模拟发布账号，请刷新列表。');
  return rows;
}

// Local consent simulation only. A disconnected fixture can be selected
// again from a fixed roster, but it never carries over its custom labels.
export function publisherConnection(data,input) {
  const rows=publisherRows(data);
  if(!fields(input,['action','key','revision'])||!['connect','disconnect','reconnect'].includes(input.action)||
     !text(input.key)||!input.key||!count(input.revision))invalid('请核对模拟账号。');
  const {action,key,revision}=input;
  const row=(action==='connect'?data.available||[]:rows).find(r=>r.key===key);
  if(!row||row.revision!==revision||action==='reconnect'&&!row.reconnect&&!row.statsReconnect)
    invalid('模拟账号的连接已变化，请刷新列表核对。',409);
  return {action,key,revision:revision+1};
}

export function connectionConfirmed(expected,receipt,data) {
  if(receipt?.sample!==true||!['key','action','revision'].every(k=>receipt[k]===expected[k]))return false;
  const rows=publisherRows(data);
  const detached=expected.action==='disconnect';
  const current=(detached?data.available||[]:rows).find(r=>r.key===expected.key);
  return current?.revision===expected.revision && (detached||(!current.reconnect&&!current.statsReconnect&&
    (expected.action!=='connect'||current.country===null&&!current.tags.length&&current.note==='')));
}

export function publishingMatches(rows,{search='',country='',tag=''}={},picker=false) {
  const term=search.trim().toLowerCase();
  return rows.filter(row=>{
    if(country && (country==='none'?row.country!==null:country!==row.country))return false;
    if(tag && !row.tags.includes(tag))return false;
    if(!term)return true;
    return [row.displayName,row.username,row.username&&'@'+row.username,...row.tags,row.note,
      picker&&publishingCountries.get(row.country)].filter(Boolean).join(' ').toLowerCase().includes(term);
  });
}

export function selectionState(visible,chosen) {
  const n=visible.filter(r=>chosen.has(r.key)).length;
  return {checked:n>0 && n===visible.length,partial:n>0 && n<visible.length,disabled:!visible.length,hidden:chosen.size-n};
}

export function changeSelection(chosen,rows,on) {
  const next=new Set(chosen);
  for(const row of rows)if(on)next.add(row.key);else next.delete(row.key);
  return next;
}

const invalid = (message='请核对所选账号和要保存的资料。',status=400)=>{
  throw Object.assign(new Error(message),{status});
};

// Use this for both the preview and the locked server-side validation. A
// missing or stale row cancels the whole local edit, never a smaller batch.
export function publisherChange(rows,input) {
  const {action,targets,country,tags,note}=input||{};
  const keys=action==='edit'?['country','tags','note']:action==='tags'?['tags']:action==='country'?['country']:null;
  if(!keys || !fields(input,['action','targets',...keys]) || !Array.isArray(targets) || !targets.length ||
      (action==='edit' && (targets.length!==1 || !validLabel(input))) ||
      (action==='tags' && (!validTags(tags) || !tags.length)) || (action==='country' && !allowed(country)))invalid();
  const seen=new Set();
  const byKey=new Map(rows.map(r=>[r.key,r]));
  return targets.map(target=>{
    if(!fields(target,['key','revision']) || !text(target.key) || !target.key ||
        !count(target.revision) || seen.has(target.key))invalid();
    seen.add(target.key);
    const row=byKey.get(target.key);
    if(!row || row.revision!==target.revision)invalid('发布账号或分组已变化，请刷新列表核对。',409);
    const merged=action==='tags'?[...new Set([...row.tags,...tags])]:action==='edit'?tags:row.tags;
    if(merged.length>8)invalid(publishingName(row)+' 合并后超过 8 个标签，请减少标签后再保存。');
    return {...row,revision:row.revision+1,country:action==='tags'?row.country:country,
      tags:merged,note:action==='edit'?note.trim():row.note};
  });
}

export function labelsConfirmed(preview,receipt,accounts) {
  if(!Array.isArray(receipt?.saved)||!preview.length||receipt.saved.length!==preview.length)return false;
  const byKey=new Map(accounts.map(r=>[r.key,r]));
  return preview.every(p=>{
    const row=byKey.get(p.key);
    return receipt.saved.some(r=>r?.key===p.key && r.revision===p.revision) &&
      row?.revision===p.revision && row.note===p.note && row.country===p.country &&
      row.tags.length===p.tags.length && row.tags.every((t,i)=>t===p.tags[i]);
  });
}
