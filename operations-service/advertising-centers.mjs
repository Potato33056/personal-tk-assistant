import {advertisers,adShops} from './advertising-samples.mjs';

// Accounts shared with the paired publishing fixture use stable sample handles.
// Null is an unread field. An empty list is a known absence of assignments.
const centers=[
  {id:'9101',name:'模拟北美商务中心',isAdmin:true,advertisers:[
    ['8101','ADMIN',1740.39,null],['8102','OPERATOR',385.24,826.16],['8104','ANALYST',0,0],
    ['8201','ANALYST',null,null,'SHOW_ACCOUNT_STATUS_IN_REVIEW']
  ],profiles:[
    ['101','@sample_orbit_us',['POST','SHOWCASE'],['8101']],
    ['102','@sample_garden',['POST','LIVE'],[]],
    ['103','@sample_travel',['PUBLISH_VIDEO_ADS_ONLY'],['8102']],
    ['104','@sample_sport',['POST'],['8201']],
    ['105','@sample_home',['POST'],null],
    ['106','@sample_life',['POST','PUBLISH_VIDEO_SHOW_ON_TT_PROFILE_AND_ADS'],['8101','8102','8104']]
  ],shops:[
    ['s1','owner','MANAGER'],['s2','partner','AD_PROMOTION','模拟运动合作方'],['s3','owner','MANAGER'],
    ['s6','owner','MANAGER'],['s7','partner','AD_PROMOTION','模拟家饰合作方']
  ]},
  {id:'9102',name:'模拟曼谷商务中心',isAdmin:false,advertisers:[['8103','OPERATOR',28400,5030.52]],
    profiles:[['201','@sample_orbit_th',['POST'],['8103']],['202','@sample_craft',['POST','SHOWCASE'],[]]],
    shops:[['s4','owner','MANAGER'],['s5','partner','AD_PROMOTION','模拟灯饰合作方']]}
];
const unconnected={id:'8201',name:'模拟北美 · 待连接',currency:'USD'};
const localShops=[...adShops,{id:'s6',name:'模拟露营 · US',owner:null},{id:'s7',name:'模拟家饰 · US',owner:null}];

export function centerReport(input,connected=advertisers) {
  if(!input||Object.keys(input).length!==1||typeof input.center!=='string')
    throw Object.assign(new Error('请指定商务中心。'),{status:400});
  const active=new Set(connected.map(a=>a.id));
  const visible=centers.filter(c=>c.advertisers.some(([id])=>active.has(id)));
  const selected=visible.find(c=>c.id===(input.center||visible[0]?.id));
  if(!selected)throw Object.assign(new Error('未找到这个模拟商务中心。'),{status:404});
  const shops=selected.shops.map(([id,relation,role,ownerName=''])=>{
    const shop=localShops.find(s=>s.id===id);
    return {id,name:shop.name,role,relation,ownerName,exclusiveKnown:id!=='s7',exclusive:shop.owner};
  });
  const accounts=selected.profiles.map(([id,name,roles,advertiserIds])=>({id,name,roles,advertiserIds}));
  const rows=selected.advertisers.map(([id,role,balance,spend7d,status=''])=>{
    const account=advertisers.find(a=>a.id===id)||unconnected;
    const linked=active.has(id);
    const stores=linked?shops.filter(s=>s.exclusive===id&&s.exclusiveKnown).map(s=>s.name):null;
    return {id,role,balance:linked?balance:null,spend7d:linked?spend7d:null,status,
      name:account.name,currency:account.currency,connected:linked,stores};
  });
  return {sample:true,id:selected.id,
    centers:visible.map(({id,name,isAdmin,advertisers})=>({id,name,isAdmin,count:advertisers.length})),
    advertisers:rows,accounts,shops};
}
