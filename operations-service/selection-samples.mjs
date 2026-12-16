import {operationsEscape as e} from '../src/operations-ui.js';
import {priceText,yuanText} from './web-selection-model.js';
import {fenText} from './web-selection-source-model.js';
import {preloaded,sampleQuotes} from './selection-quotes.mjs';

// Signed-in loopback samples. All product identifiers, classifications,
// quotations and prices are invented examples. No rate or marketplace lookup.
const shops=['模拟收纳屋','模拟居家馆','模拟旅行铺','模拟文具店'];
const models=[
  ['折叠收纳盒','家居收纳','收纳盒',5],
  ['轻便保温杯','饮具','保温杯',4],
  ['分装收纳包','家居收纳','收纳包',3],
  ['桌面收纳篮','家居收纳','收纳篮',5],
  ['抽绳旅行包','家居收纳','收纳包',3],
  ['随行水瓶','饮具','水瓶',4],
  ['透明整理盒','家居收纳','收纳盒',5],
  ['便携马克杯','饮具','马克杯',4]
];
const packs=['米白款','深蓝款','浅绿款','暖灰款'];
const examplePrice={
  US:[19,23,27,31],JP:[2980,3100,4400,4870],TH:[590,690,790,890],
  SG:[25,28,35,39],MY:[83,96,120,134],PH:[999,1280,1460,1700],
  VN:[450000,570000,670000,740000],MX:[360,440,520,570],GB:[15,18,20,24]
};
const examples=[137,164,184,211];
const make=(site,i)=>{
  const [label,group,category,illustration]=models[i%models.length];
  const option=Math.floor(i/models.length);
  const units=[389,128,10,3000,84,15,124,109,6120,8,134,89,342,772,433,205,
    34,683,101,316,477,120,674,108,1218,758,319,274,480,531,433,265][i];
  const delta=[49,18,1,302,17,8,44,0,400,2,5,-3,100,113,102,54,
    14,89,49,53,16,24,77,11,44,128,88,47,39,28,102,11][i];
  const flag=({12:'brand',13:'officialStore',14:'ip',15:'food',16:'drug',17:'powered',18:'liquidCosmetic'})[i];
  const id='demo-'+String(i+1).padStart(2,'0');
  const special=({15:'夹心饼干',16:'药品样例',17:'便携蓝牙耳机',18:'补水精华液'})[i];
  const title=(i===25?'Official ':'')+(special||label)+' · '+packs[option];
  const row={site,id,title,shop:shops[(i+option)%shops.length],
    illustration:i===17?0:i===18?1:special?null:illustration,
    category:site==='TH'&&!special?[group,category]:null,price:examplePrice[site][option]+i%8,
    yuan:i===27?null:examples[option]+i%8*3,
    sales:units,previous:i===26?null:units-delta,
    rating:i===20?null:i===6?4.1:i===2?0:i===3?4.2:4.5+(i%4)/10,
    comments:i===2?0:i===20?null:Math.floor(units/5),
    // Unknown screening is distinct from a completed, clear screen.
    exclusions:i===24?null:flag?[flag]:[]};
  const {supply,quote}=preloaded(row)?sampleQuotes(row):{supply:null,quote:null};
  return {...row,supply,quote};
};
const known=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const changed=()=>fail(409,'收藏状态已变，请重新查询后再操作。');

export async function selectionSamples(db,now){
  await db.exec(`CREATE TABLE IF NOT EXISTS operations_sample_favorites (
    site text NOT NULL, item text NOT NULL, marked boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 0, PRIMARY KEY(site,item))`);
  const siteRows=site=>{
    if(typeof site!=='string'||!Object.hasOwn(examplePrice,site))fail(400,'请选择已支持的站点。');
    return Array.from({length:32},(_,i)=>make(site,i));
  };
  const item=(site,id)=>{
    const row=siteRows(site).find(r=>r.id===id);
    if(!row)fail(404,'模拟商品不存在。');
    return row;
  };
  async function read(input){
    if(!known(input,['site']))fail(400,'请核对选品站点。');
    const {site}=input,items=siteRows(site);
    const result=await db.query('SELECT item,marked,revision FROM operations_sample_favorites WHERE site=$1',[site]);
    const marks=new Map(result.rows.map(({item,...state})=>[item,state]));
    return {site,sample:true,items:items.map(row=>({...row,...(marks.get(row.id)??{marked:false,revision:0})}))};
  }
  async function favorite(input,session){
    if(!known(input,['site','id','marked','revision']))fail(400,'请核对收藏范围。');
    const {site,id,marked,revision}=input;
    item(site,id);
    if(typeof marked!=='boolean'||!Number.isSafeInteger(revision)||revision<0||revision>=2147483647)
      fail(400,'请核对收藏状态。');
    return db.transaction(async tx=>{
      const {rows:[auth]}=await tx.query('SELECT expires_at FROM operations_sessions WHERE digest=$1 FOR SHARE',[session]);
      if(!auth||auth.expires_at<=now())fail(401,'请重新登录星轨。');
      await tx.query('INSERT INTO operations_sample_favorites (site,item) VALUES ($1,$2) ON CONFLICT DO NOTHING',[site,id]);
      const {rows:[result]}=await tx.query(`UPDATE operations_sample_favorites SET marked=$3,revision=revision+1
        WHERE site=$1 AND item=$2 AND revision=$4 AND marked<>$3 RETURNING marked,revision`,[site,id,marked,revision]);
      if(!result)changed();
      return {site,id,sample:true,...result};
    });
  }
  function sources(input){
    if(!known(input,['site','id']))fail(400,'请核对货源所在站点和模拟商品。');
    const {site,id}=input,row=item(site,id);
    return {site,id,sample:true,yuan:row.yuan,...sampleQuotes(row)};
  }
  const preview=(site,id,offer)=>{
    const p=item(site,id);
    const source=offer&&sampleQuotes(p).offers.find(entry=>entry.id===offer);
    if(offer&&!source)fail(404,'模拟货源不存在。');
    const title=source?.name||p.title;
    const price=source?'拿货 '+fenText(source.buy)+' · 成本 '+fenText(source.cost)+' · 利润 '+fenText(source.profit):
      priceText(p)+' · '+yuanText(p.yuan);
    return `<!doctype html><html lang="zh-CN"><head><meta charset="utf-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${e(title)} · 星轨模拟商品</title>
      <link rel="stylesheet" href="/ui-theme.css"><link rel="stylesheet" href="/app.css">
      <link rel="stylesheet" href="/operations-workspace.css"><link rel="stylesheet" href="/web-selection.css">
      <script type="module" src="/web-selection-preview.js"></script></head>
      <body><main class="operations"><article class="ops-panel selection-sample-preview">
        <small>星轨 · ${source?'本机模拟货源':'本机模拟商品'} · ${e(site)}</small><h1>${e(title)}</h1>
        <p>${e(p.shop)} · ${e(p.id)}</p>
        <strong>${e(price)}</strong>
        <p>本机选品演示，未连接 1688 或打开实际商品。金额仅为样例。</p>
      </article></main></body></html>`;
  };
  return {read,favorite,preview,sources};
}
