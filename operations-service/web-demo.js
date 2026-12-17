// The public site's counts illustrate different scopes. Nothing here enters an
// overview response, an account store, a sync, or a write request.
import {demoViolations} from './web-demo-violations.js';
import {sampleFinance} from './web-demo-finance.js';
export {demoRates} from './web-demo-finance.js';

// The public health card and table can differ even with one shop selected.
// The demo supplies both counts for the ordinary rate and a separate row
// rate. These examples must never be a fallback for a signed-in shop.
const reviewExamples = {
  SG:{total:130,neutral:3, count:1, unread:0,rate:0.4},
  US:{total:412,neutral:14,count:6, unread:1,rate:0.9},
  MY:{total:96, neutral:5, count:4, unread:2,rate:4.2},
  TH:{total:268,neutral:11,count:9, unread:3,rate:3.1},
  PH:{total:184,neutral:9, count:11,unread:5,rate:5.8},
  VN:{total:75, neutral:4, count:8, unread:6,rate:10.7},
  ID:{total:18, neutral:2, count:1, unread:1,rate:5.6}
};

export function demoReviewRate(active,metrics,page) {
  if(!active.length || new Set(active.map(s=>s.region)).size!==active.length)return null;
  let negative=0,total=0;
  for(const shop of active) {
    const example=Object.hasOwn(reviewExamples,shop.region) && reviewExamples[shop.region];
    if(!example || shop.key!=='demo-'+shop.region || shop.ignored || shop.shelved || !shop.snapshot?.reviews?.complete ||
      shop.snapshot.reviews.attempt!=='complete' || shop.basic_negative_review_rate!==example.count/example.total ||
      example.total!==shop.sample?.total || example.rate!==shop.sample.rate ||
      metrics.negative.filter(row=>row.shop===shop).length!==example.count ||
      metrics.unreplied.filter(row=>row.shop===shop).length!==example.unread) return null;
    negative+=example.count;
    total+=example.total;
  }
  if(page!=='health' && active.length===1)return active[0].sample.rate+'%';
  if(page!=='health' && active.length!==Object.keys(reviewExamples).length)return null;
  return total>0 ? Number((100*negative/total).toFixed(1))+'%' : null;
}

export function demoShops(now) {
  const day = 86400000;
  const examples = [
    ['SG','晴岛文具',100], ['US','野径家居',96,'北美家居店'], ['MY','榕树小铺',91],
    ['TH','海风百货',86], ['PH','飞鸟旅行',72], ['VN','白桦生活',41], ['ID','远岚日用',null]
  ];
  const minute = Math.floor(now/60000)*60000;
  // Public shop demo, ordered here by site. A missing product time can
  // coexist with a link count and a successful metrics read.
  const syncMinutes = {SG:[9,95], US:[6,128], MY:[32,410], TH:[14,205],
    PH:[48,2950], VN:[184,null], ID:[1560,1560], GB:[2880,17400]};
  const financeMinutes = {SG:9,US:6,MY:32,TH:14,PH:48,VN:180,ID:1440};
  const times = region => {
    const [metrics,products] = syncMinutes[region];
    return {metricsSyncedAt:minute-metrics*60000,productSyncedAt:products==null?null:minute-products*60000};
  };
  const active = examples.map(([region,name,score,remark], index) => {
    const key = 'demo-' + region;
    const observedAt = times(region).metricsSyncedAt;
    const section = {observedAt, complete:true, attempt:'complete'};
    // Keep the sample's numerator and denominator separate from the
    // merchant review snapshot, which contains only negative reviews.
    const {total,count,neutral,unread,rate}=reviewExamples[region];
    const sample = {accu:region==='US',total,rate,neutral,positive:total-count-neutral};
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
      growth:{observedAt,value:['MY','ID'].includes(region) ?
        {novice_status:2,order_limit:region==='MY'?20:200} : {novice_status:4,order_limit:-1}}
    };
    return {key, name, region, remark, sample, ...times(region), sellerId:'DEMO-' + region, shopCode:'EX-' + region, ignored:false,
      basic_negative_review_rate:total>0 ? count/total : null,
      // Finance uses its own refresh time, including seconds.
      summary:{...summary,...sampleFinance(region,now,now-financeMinutes[region]*60000)},
      snapshot:{score:{...section,value:score}, shop_status:region === 'VN' ? 3 : 2,
        violations:{...section, records:violations,total:violations.length},
        reviews:{...section, records:reviews,total:reviews.length}}};
  });
  // The demo schedules the shelf twelve Beijing calendar days ago at 16:20.
  // Its stored metrics belong to this site only and stay out of active totals.
  const beijingMidnight=Math.floor((now+8*3600000)/day)*day-8*3600000;
  const gb=times('GB');
  return [...active,{key:'demo-GB',name:'山谷工坊',region:'GB',sellerId:'DEMO-GB',shopCode:'EX-GB',
    shelved:true,shelvedAt:beijingMidnight-12*day+(16*60+20)*60000,ignored:false,...gb,
    snapshot:{violations:{records:[],total:0,complete:true,observedAt:now-day}},
    summary:{...sampleFinance('GB',now,now-2*day),identity:{observedAt:now-day,value:{shop_status:2}},
      count:{observedAt:gb.productSyncedAt,value:{count:133}},sps:{observedAt:gb.metricsSyncedAt,value:{sps_score:4.3}},
      health:{observedAt:gb.metricsSyncedAt,value:{health_score:93}},
      growth:{observedAt:now-day,value:{novice_status:4,order_limit:-1}}}}];
}
