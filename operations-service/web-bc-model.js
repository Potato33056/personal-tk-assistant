// Only the verified visible eligibility test is used here. Viewing the
// center never creates a TikTok grant or connects a new advertiser.
export const bcTabs={advertisers:'广告户',accounts:'TikTok 号',shops:'店铺'};
export const bcRoles={ADMIN:'管理员',OPERATOR:'操作员',ANALYST:'分析员'};
export const adAccess={AD_PROMOTION:'能投广告',MANAGER:'能管店'};
export const mediaRoles={POST:'现有视频',PUBLISH_VIDEO_SHOW_ON_TT_PROFILE_AND_ADS:'发新视频（上主页）',
  PUBLISH_VIDEO_ADS_ONLY:'发新视频（只当广告）',LIVE:'直播',SHOWCASE:'橱窗',DIRECT_MESSAGE:'私信',SERIES:'剧集'};
export const adStatuses={SHOW_ACCOUNT_STATUS_IN_REVIEW:'审核中',SHOW_ACCOUNT_STATUS_NOT_APPROVED:'没通过审核',
  SHOW_ACCOUNT_STATUS_PUNISHED:'被处罚'};

export function linksForVideo(account,center) {
  if(!account?.roles?.includes('POST')||!Array.isArray(account.advertiserIds))return [];
  return center.advertisers.filter(a=>a.connected&&account.advertiserIds.includes(a.id));
}
export function availableLinks(account,center) {
  if(!center.isAdmin||!account?.roles?.includes('POST')||!Array.isArray(account.advertiserIds))return [];
  return center.advertisers.filter(a=>a.connected&&!account.advertiserIds.includes(a.id));
}
const amount=v=>v===null||Number.isFinite(v);
const ids=values=>Array.isArray(values)&&values.every(id=>typeof id==='string'&&/^\d+$/.test(id))&&values.length===new Set(values).size;
const list=values=>Array.isArray(values)&&values.every(item=>item&&typeof item.name==='string'&&item.name.trim()&&typeof item.id==='string'&&/^[a-z0-9-]+$/i.test(item.id))&&
  new Set(values.map(item=>item.id)).size===values.length;
export function readCenter(data,requested) {
  const bad=()=>{throw new Error('商务中心资料不完整，请刷新重试。');};
  if(data?.sample!==true||!list(data.centers)||!data.centers.length||
    data.centers.some(c=>typeof c.isAdmin!=='boolean'||!Number.isSafeInteger(c.count)||c.count<0))bad();
  const current=data.centers.find(c=>c.id===(requested||data.centers[0].id));
  if(!current||current.id!==data.id||!list(data.advertisers)||!list(data.accounts)||!list(data.shops)||
    data.advertisers.length!==current.count||!ids(data.advertisers.map(a=>a.id)))bad();
  if(!data.advertisers.every(a=>typeof a.connected==='boolean'&&typeof a.role==='string'&&typeof a.status==='string'&&
     amount(a.balance)&&amount(a.spend7d)&&(/^[A-Z]{3}$/.test(a.currency))&&
     (a.stores===null||Array.isArray(a.stores)&&a.stores.every(shop=>typeof shop==='string'))))bad();
  if(!data.accounts.every(a=>Array.isArray(a.roles)&&a.roles.every(r=>typeof r==='string')&&
     (a.advertiserIds===null||ids(a.advertiserIds)&&a.advertiserIds.every(id=>data.advertisers.some(v=>v.id===id)))))bad();
  if(!data.shops.every(s=>typeof s.role==='string'&&typeof s.relation==='string'&&typeof s.ownerName==='string'&&typeof s.exclusiveKnown==='boolean'&&
    (s.exclusive===null||s.exclusiveKnown&&data.advertisers.some(a=>a.id===s.exclusive))))bad();
  return {...data,isAdmin:current.isAdmin};
}
