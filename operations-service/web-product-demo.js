import {riskTotals} from './web-product-model.js';

// Site counts and relative sync times observed in the public demo. All
// names, item keys, titles and illustrations are local to the example.
const inventory={SG:[22,1],US:[64,2],TH:[42,3],MY:[28,6],ID:[16,24],PH:[36,48],VN:[0,null]};
const removedPrices=[
  ['TH','349','559'],['PH','459'],['SG','16.99'],['US','12.99'],['MY','53.99'],['TH','659'],
  ['US','16.99'],['PH','969'],['TH','1149','1359'],['US','33.99','39.99'],['US','36.99']
];
const labels=['晴岛','海风','飞鸟','野径','榕树','山谷','云帆','赤枫','雨桥','青禾','沐光',
  '蓝湾','极昼','夏木','栖风','白桦','竹影','暮山','远岚','橙屿','简行','寻光','晨星','麦田','春水','晚风','草间','新月','流沙','微澜'];
const models=[
  ['便携折叠耳机 · 蓝牙双模','数码配件'],['植物精华补水套装','个护美妆'],
  ['透明防摔手机壳 · 轻薄款','手机配件'],['轻量旅行收纳包','箱包与旅行'],
  ['不锈钢随行保温杯','厨房用品'],['多用途桌面收纳筐','家居收纳'],
  ['软封面活页笔记本','办公文具'],['无线静音鼠标','电脑配件']
];
// Country evidence is separate from the coverage of the term. A global
// entry may come from tickets in just one country.
const brandStats=[
  [null,64,'TH MY'],[null,51,'US MY PH TH GB'],[null,44,'US GB MY ID'],['US',38],
  [null,33,'SG PH'],[null,31,'PH TH VN'],[null,27,'PH VN'],[null,22,'VN ID'],
  ['US',21],[null,19,'US GB'],['TH',18],[null,17,'PH US GB'],[null,16,'SG'],[null,15,'PH VN'],
  ['GB',14],[null,13],['US',12],[null,12,'US'],['ID',11],[null,11,'SG MY'],
  [null,10,'MX US'],['MY',9],['US',9],['US',8],['GB',7],['US',6],
  [null,null,'US'],['US',5],['TH',3],[null,2]
];
// The order in each group is independent of the clickable level sort.
const risks=[
  {region:'US',model:0,high:true,match:'图片相似'},
  {region:'MY',model:1,brand:21},
  {region:'US',model:2,brand:1,ai:true},
  {region:'TH',model:1,match:'标题相似'},
  {region:'US',model:7,match:'标题相似'},
  {region:'SG',model:0,removed:true,high:true,match:'图片相似'},
  {region:'US',model:2,removed:true,word:2,ai:true},
  {region:'PH',model:3,removed:true,match:'标题相似'},
  {region:'TH',model:4,removed:true,match:'图片相似'},
  {region:'TH',model:1,high:true,brand:10,ticket:3,category:'知识产权'},
  {region:'US',model:4,high:true,brand:3,ticket:0,category:'知识产权'},
  {region:'TH',model:5,high:true,ticket:2,category:'商品安全与禁限售'},
  {region:'MY',model:1,high:true,ticket:2,category:'商品安全与禁限售'},
  {region:'PH',model:3,high:true,brand:4,ticket:2,category:'知识产权'},
  {region:'VN',model:6,high:true,ticket:1,category:'知识产权'},
  {region:'ID',model:5,ticket:1,category:'商品信息与资质'}
];
function addRisk(item,example,shop) {
  const {model,brand,word,match,ai,high,ticket,category}=example;
  const [name,category_name]=models[model];
  const record=shop.snapshot.violations.records[ticket];
  const prefix=labels[brand??word]||'蓝湾';
  const points=brand==null?[10]:brand===10?[10,15]:[25,10];
  const samples=match||brand!=null ? points.map((value,i)=>({
    title:prefix+' '+name+' '+(i?'套装':'基础款'),region:shop.region,
    category:'知识产权',reason:i||brand==null?'侵犯商标':'销售假冒商品',
    punishment:'扣健康分 '+value+' 分 · 商品冻结',
    illustration:model,brand:labels[brand]||''
  })) : [];
  Object.assign(item,{risk:true,title:prefix+' '+name,category_name,illustration:model,
    level:high?'high':'medium',samples,
    reasons:[match,labels[brand]&&'品牌词 '+prefix,labels[word]&&'违规词 '+prefix,ai&&'AI检测'].filter(Boolean)});
  if(record) {
    item.product_id=record.product_id;
    item.penalty={record_id:record.record_id,category,reason:record.reason,punishment:record.punishment};
  }
}

export function demoCatalog(shops,now) {
  const sites=[],products=[],ticketProducts=[],riskBySite=new Map(),checkedAt=now-23*60000,order=new Map();
  for(const [region,[active,hours]] of Object.entries(inventory)) {
    const shop=shops.find(s=>!s.shelved && s.region===region);
    if(!shop)continue;
    const key=shop.key;
    sites.push({key,active,remark:shop.remark,incomplete:region==='PH',tooMany:false,
      completedAt:hours?now-hours*3600000:null});
    const local=[];
    const removed=removedPrices.filter(row=>row[0]===region);
    const examples=risks.filter(x=>x.region===region);
    const current=examples.filter(x=>!x.removed);
    const previous=examples.filter(x=>x.removed);
    // VN has one explicit penalty without a catalog or a detection. Do not
    // fabricate an inventory row to account for this specific demonstration.
    const length=hours ? active+removed.length : examples.length;
    for(let n=0;n<length;n++) {
      const gone=removed[n-active];
      const model=(n+sites.length)%models.length;
      const [name,category_name]=models[model];
      const min=gone?gone[1]:String(10+(n*7+sites.length*3)%50)+'.90';
      const p={key,catalog:!!hours,removed:!!gone,risk:false,product_id:'P-'+region+'-'+(100+n),
        title:labels[(n+sites.length)%labels.length]+' '+name+' '+(100+n),category_name,illustration:model,
        level:null,reasons:[],samples:[],penalty:null,min_price:min,
        max_price:gone?gone[2]||min:model%3===1?String(parseFloat(min)+5):min,fingerprinted:n%8!==7,
        create_time:now-(gone?20+removedPrices.indexOf(gone):10+sites.length+n*2)*86400000,
        detected_at:hours?checkedAt:null};
      const example=gone?previous[n-active]:current[n];
      if(example){
        addRisk(p,example,shop);
        order.set(p,risks.indexOf(example));
      }
      products.push(p);
      local.push(p);
    }
    // A repeated ticket gets its own detail without counting another item.
    for(const r of shop.snapshot.violations.records) {
      if(!r.product_id)continue;
      const match=local.find(p=>p.penalty && p.product_id===r.product_id);
      if(match)ticketProducts.push({...match,penalty:{record_id:r.record_id}});
    }
    riskBySite.set(key,riskTotals(local));
  }
  products.sort((a,b)=>(order.get(a)??risks.length)-(order.get(b)??risks.length));
  // Keep local example terms, with the visible ordering of the public demo.
  const termIds=[3102,3101,3100,3104,3103,3106,3108,3107,3109,3110,3111,3112,3113,3105];
  const keywords=labels.slice(0,14).map((keyword,i)=>({id:String(termIds[i]),keyword,reason:['名称含品牌词','图案授权待核','商标使用范围待核'][i%3],
    audience:i<5||i===13?'global':'self',audit:i<3?'approved':i<5?'pending':i===13?'rejected':'effective',
    can_delete:true,audit_by_username:i<3?'平台审核':null,
    created_by:'演示账号',updated_at:now-(i+1)*86400000}));
  const brands=brandStats.map(([region,occurrences,countries],i)=>({id:String(brandStats.length-i),keyword:labels[i],region,
    source:[2,19,26].includes(i)?'手工':'AI 提炼',occurrences,ignored:i>=27,
    reason:i>=27?'常用词，已忽略':'品牌名称',reason_tags:{countries:countries?.split(' ')||[]}}));
  return {products,ticketProducts,sites,keywords,brands,riskBySite,demoCheckedAt:checkedAt};
}
