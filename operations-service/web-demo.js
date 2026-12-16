// The public site's counts illustrate different scopes. Nothing here enters an
// overview response, an account store, a sync, or a write request.
import {demoViolations} from './web-demo-violations.js';
import {sampleFinance} from './web-demo-finance.js';
export {demoRates} from './web-demo-finance.js';

// The public health card and table can differ even with one shop selected.
// Store both observed labels. No merchant rate or rounding rule is inferred.
const reviewExamples = {
  SG:{total:130,count:1, unread:0,rate:0.4,card:'0.8%'},
  US:{total:412,count:6, unread:1,rate:0.9,card:'1.5%'},
  MY:{total:96, count:4, unread:2,rate:4.2,card:'4.2%'},
  TH:{total:268,count:9, unread:3,rate:3.1,card:'3.4%'},
  PH:{total:184,count:11,unread:5,rate:5.8,card:'6%'},
  VN:{total:75, count:8, unread:6,rate:10.7,card:'10.7%'},
  ID:{total:18, count:1, unread:1,rate:5.6,card:'5.6%'}
};
const healthRates = new Map([
  ['ID MY PH SG TH US VN','3.4%'], ['ID MY PH TH US VN','3.7%'], ['MY PH VN','6.5%']
]);

export function demoReviewRate(active,metrics,page) {
  if(!active.length || active.length>7)return null;
  for(const shop of active) {
    const example=reviewExamples[shop.region];
    if(!example || shop.key!=='demo-'+shop.region || shop.ignored || !shop.snapshot?.reviews?.complete ||
      example.total!==shop.sample?.total || example.rate!==shop.sample.rate ||
      metrics.negative.filter(row=>row.shop===shop).length!==example.count ||
      metrics.unreplied.filter(row=>row.shop===shop).length!==example.unread) return null;
  }
  if(active.length===1) {
    const row=reviewExamples[active[0].region];
    return page==='health'?row.card:row.rate+'%';
  }
  if(page!=='health' && active.length!==7)return null;
  return healthRates.get(active.map(shop=>shop.region).sort().join(' '))??null;
}

export function demoShops(now) {
  const day = 86400000;
  const examples = [
    ['SG','晴岛文具',100], ['US','野径家居',96,'北美家居店'], ['MY','榕树小铺',91],
    ['TH','海风百货',86], ['PH','飞鸟旅行',72], ['VN','白桦生活',41], ['ID','远岚日用',null]
  ];
  const active = examples.map(([region,name,score,remark], index) => {
    const key = 'demo-' + region;
    const observedAt = now - [9,6,32,14,48,180,1440][index] * 60000;
    const section = {observedAt, complete:true, attempt:'complete'};
    // Explicit sample labels stay here. They are not translations of seller
    // status codes or a formula for deriving the website's review rates.
    const {total,count,unread,rate}=reviewExamples[region];
    const sample = {second:region==='PH', novice:['MY','ID'].includes(region), accu:region==='US',
      limited:['MY','PH'].includes(region),normal:['US','SG','TH','ID'].includes(region),
      total,rate};
    const violations = demoViolations(region,now);
    const reviews = Array.from({length:count}, (_, n) => ({
      review_id:'R-' + region + '-' + n, review_time:now - (n + 1) * day, star_level:1 + n % 2,
      is_replied:n >= unread, product_name:'便携水杯', product_id:'P-' + region + '-' + n,
      sku_specification:n % 2 ? '浅蓝 / 350 ml' : '青绿 / 480 ml',
      sampleImages:{main:4,photos:n % 3 === 0 ? [8,9] : []},
      review_text:n % 2 ? '收到的颜色与图片不同。' : '杯盖有划痕。',
      reply_text:n >= unread ? '已收到您的反馈，我们会核对商品。' : ''
    }));
    const summary = {
      count:{observedAt,value:{count:[22,64,28,42,36,57,16][index]}},
      ...(region==='ID'?{}:{sps:{observedAt,value:{sps_score:[4.8,4.6,3.8,4.1,3.5,2.7][index]}}}),
      ...(['MY','ID'].includes(region) ? {growth:{observedAt,value:{order_limit:region==='MY'?20:200}}} : {})
    };
    return {key, name, region, remark, sample, sellerId:'DEMO-' + region, shopCode:'EX-' + region, ignored:false,
      summary:{...summary,...sampleFinance(region,now,observedAt)},
      snapshot:{score:{...section,value:score}, shop_status:region === 'VN' ? 3 : 2,
        violations:{...section, records:violations,total:violations.length},
        reviews:{...section, records:reviews,total:reviews.length}}};
  });
  return [...active,{key:'demo-GB',name:'山谷工坊',region:'GB',sellerId:'DEMO-GB',shopCode:'EX-GB',
    shelved:true,ignored:false,snapshot:{violations:{records:[],total:0,complete:true,observedAt:now-day}},
    summary:{...sampleFinance('GB',now,now-2*day),identity:{observedAt:now-day,value:{shop_status:2}}}}];
}
