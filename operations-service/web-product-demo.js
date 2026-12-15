import {riskTotals} from './web-product-model.js';

const inventory=[22,64,28,42,36,0,16];
const labels=['晴岛','海风','飞鸟','野径','榕树','山谷','云帆','赤枫','雨桥','青禾','沐光',
  '蓝湾','极昼','夏木','栖风','白桦','竹影','暮山','远岚','橙屿','简行','寻光','晨星','麦田','春水','晚风','草间','新月','流沙','微澜'];
const models=[
  ['便携折叠耳机 · 蓝牙双模','数码配件'],['植物精华补水套装','个护美妆'],
  ['透明防摔手机壳 · 轻薄款','手机配件'],['轻量旅行收纳包','箱包与旅行'],
  ['不锈钢随行保温杯','厨房用品'],['多用途桌面收纳筐','家居收纳'],
  ['软封面活页笔记本','办公文具'],['无线静音鼠标','电脑配件']
];
const reason=['图片相似','品牌词 晴岛','品牌词 飞鸟','标题相似','标题相似'];

export function demoCatalog(shops,now) {
  const sites=shops.filter(s=>!s.shelved).map((shop,i)=>({
    key:shop.key,remark:shop.remark,active:inventory[i]||0,incomplete:i===4,tooMany:false,
    completedAt:inventory[i]?now-[1,2,6,3,48,0,24][i]*3600000:null
  }));
  const products=[];
  const riskBySite=new Map();
  for(const [i,site] of sites.entries()) {
    const shop=shops.find(s=>s.key===site.key);
    if(!site.active)continue;
    const source=shop.snapshot.violations.records;
    const local=[];
    for(let n=0;n<site.active+(i===0?1:2);n++) {
      const removed=n>=site.active;
      const index=[0,1,2,3,4,6].indexOf(i);
      const suspect=n===0&&index<5;
      const order=removed ? n-site.active : n;
      const penalized=!removed && (n===1||i===1&&n===2);
      const record=penalized?source[n-1]:null;
      const risk=penalized||suspect||removed&&order===0&&index<4;
      const model=(n+i)%models.length;
      const [name,category_name]=models[model];
      const primary=suspect&&reason[i].startsWith('品牌词')?reason[i].slice(4):labels[(n+i)%labels.length];
      const title=primary+' '+name+' '+(100+i*100+n);
      const min=String(10+(n*7+i*3)%50)+'.90';
      const reasons=suspect?[reason[i],...(i===2?['AI检测']:[])]:risk&&(!penalized||n===2)?['标题相似']:[];
      const brand=reasons[0]?.startsWith('品牌词');
      const samples=reasons.length?Array.from({length:brand?2:1},(_,k)=>({
        title:(brand?reasons[0].slice(4):'演示')+' '+name+' '+(k?'套装':'基础款'),region:shop.region,
        category:'知识产权',reason:k?'销售假冒商品':'侵犯商标',punishment:k?'扣健康分 25 分 · 商品冻结':'扣健康分 10 分 · 商品冻结',
        illustration:model,brand:brand?reasons[0].slice(4):''
      })):[];
      const p={key:site.key,catalog:true,removed,risk,product_id:record?.product_id||'P-'+shop.region+'-'+(100+n),
        title,category_name,illustration:model,level:risk?penalized||suspect&&i===0?'high':'medium':null,
        reasons,samples,penalty:record?{record_id:record.record_id,category:record.type,reason:record.reason,punishment:record.punishment}:null,
        min_price:min,max_price:model%3===1?String(parseFloat(min)+5):min,fingerprinted:n%8!==7,
        create_time:now-(10+i*3+n*2)*86400000,detected_at:now-(23+i)*60000};
      products.push(p);local.push(p);
    }
    riskBySite.set(site.key,riskTotals(local));
  }
  const keywords=labels.slice(0,14).map((keyword,i)=>({id:String(3100+i),keyword,reason:['名称含品牌词','图案授权待核','商标使用范围待核'][i%3],
    audience:i<5||i===13?'global':'self',audit:i<3?'approved':i<5?'pending':i===13?'rejected':'effective',
    created_by:'演示账号',updated_at:now-(i+1)*86400000}));
  const brands=labels.map((keyword,i)=>({keyword,region:[null,'US','MY',null,'TH','SG','ID'][i%7],
    source:i%4===0?'手工':'AI 提炼',occurrences:i===26?null:Math.ceil((30-i)*1.7),ignored:i>=27,
    reason:i>=27?'常用词，已忽略':'品牌名称',evidence:i%7===0?'多国判罚标题中出现':''}));
  return {products,sites,keywords,brands,riskBySite};
}
