import {advertisers,adShops,advertisingReport} from './advertising-samples.mjs';
import {videoReason} from './web-ad-studio-model.js';

const catalog=[
  ['收纳盒','桌面整理架','陶瓷杯','花瓶','手冲壶','灯罩'],
  ['运动水壶','登山杖','健身包','遮阳帽','护膝','运动毛巾'],
  ['花架','浇水壶','剪枝工具','花盆','铁艺栏杆','种植袋'],
  ['冰箱贴','通勤袋','零钱包','钥匙扣','头绳','挂饰'],
  ['夜灯','花灯','阅读灯','露营灯','吊灯','壁灯']
];
const clipTitles=['怎么选','实测','开箱','使用心得','春日布置','焕新','新品试用','细节','清单','一周后','体验','整理日记'];
export function campaignSamples(now){
  return adShops.map((shop,i)=>{
    const owner=advertisers.find(a=>a.id===shop.owner);
    const products=catalog[i].map((name,index)=>({
      id:'90071992547'+(i+1)+'0000'+(index+1),name,price:(i+1)*(index+1)*10+.99,
      sold:index===3?null:13*(index+1),blocked:index===5?'模拟商品未在售，暂不可选。':''
    }));
    const profiles=i===4?[]:[1,2].map(k=>({id:String((i+1)*1000+k),name:'@store'+(i+1)+'_demo'+k}));
    const videos=clipTitles.map((title,n)=>{
      const product=n===10?null:products[n%2];
      return {id:'73000000000000'+(i+1)+String(n+1).padStart(3,'0'),
        title:(product?.name??'日常')+' · '+title,product:product?.id??null,author:n<7?'@store'+(i+1)+'_demo1':'@sample_creator'+(i+1),
        authorized:n!==7&&n!==11,expires:n===8?now-1:n===9?now+86400000:null};
    });
    return {...shop,zone:owner.zone,accountName:owner.name,currency:owner.currency,products,profiles,videos,
      all:i!==3,budget:[120,80,150,690,950][i],target:[2.8,3.1,1.6,2.1,3.3][i]};
  });
}

export function campaignDetails(plan,store){
  const scope=plan.sample==='missing'||plan.shop==='s4'||plan.seed%2===0?'some':'all';
  return {scope,start:'',end:'',products:scope==='some'?store.products.slice(0,2).map(p=>p.id):[],
    mode:'auto',profiles:store.profiles.map(p=>p.id),videos:[],links:[]};
}
const statuses=['live','test','queued','idle','old','rejected','unusable','auth','auth','removed','unknown','auth'];
export function initialMaterials(plan,store,detail,now){
  const fresh=plan.sample==='created';
  const source=fresh?store.videos.filter(v=>
    !videoReason(v,detail.products,now)&&(detail.mode==='custom'?detail.videos.includes(v.id):
      store.profiles.some(p=>p.name===v.author&&detail.profiles.includes(p.id)))):store.videos;
  if(detail.mode==='auto'&&!detail.profiles.length)return [];
  const linked=detail.links.map(pair=>store.white.find(v=>v.id===pair.video));
  return [...source,...linked].map((v,index)=>({id:v.id,title:v.title,author:v.author,
    attached:detail.links.find(l=>l.video===v.id)?.product??null,
    status:fresh?'queued':statuses[index],pending:null,until:null,
    ...(!fresh&&plan.account==='8102'&&plan.id==='11001'&&index===9?{removedByRule:true}:{})}));
}

// A recorded action only becomes effective on a later observation. This
// function uses the service clock, never the browser clock or network.
export function settleMaterials(list,plan,now){
  let changed=false;
  for(const item of list){
    if(!item.pending||item.until>now)continue;
    item.status=item.pending==='remove'?'removed':'queued';
    delete item.removedByRule;
    item.pending=null;item.until=null;
    changed=true;
  }
  if(changed){plan.revision++;plan.syncedAt=now;}
}
export function measureMaterials(plan,list,range,now){
  const {start,end}=range;
  const total=advertisingReport([plan],{account:plan.account,period:'custom',start,end},now).plans[0];
  // Allocate only measured spend and orders. Unknowns and product-card
  // remainders stay separate. Synthetic rows use integer minor units.
  const allocate=(amount,weight,scale=100)=>amount===null?null:Math.floor(Math.round(amount*scale)*weight/100)/scale;
  const rows=list.map(({until,...v},i)=>{
    const weight=[40,20,10,5,4,3,2,null,null,1,null,null][i]??null;
    if(weight===null||plan.sample==='created'||v.attached)return {...v,cost:null,orders:null,revenue:null,roi:null};
    const cost=allocate(total.cost,weight),orders=allocate(total.orders,weight,1);
    const revenue=orders===null?null:orders?Math.floor(total.revenue*100*orders/total.orders)/100:0;
    return {...v,cost,orders,revenue,roi:cost>0&&revenue!==null?revenue/cost:null};
  });
  // Only the no-video fixture is known to be fully attributable to cards.
  const card=!list.length?{cost:total.cost,orders:total.orders,roi:total.roi}:null;
  return {start,end,rows,card};
}
