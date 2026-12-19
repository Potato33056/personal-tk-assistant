// Optional files supplied to the single-owner service. No network retrieval,
// no updates to merchant snapshots and no inferred links from object IDs.
import {readFile} from 'node:fs/promises';
import {currencies,selectionReading} from './web-selection-model.js';
import {supplyQuote} from './web-selection-source-model.js';
import {productImageAddress} from '../src/operations-product-fingerprint.js';
import {parseInfringementReceipt} from '../src/operations-infringement-result.js';
import {penaltyPair,parsePenaltyDetail} from '../src/operations-penalty-details.js';
import {parseSellerJson} from '../src/seller-json.js';
import {withOwnerTables} from './owner-tables.mjs';

export async function loadOwnerData(file) {
  if(!file)return null;
  try{return await withOwnerTables(file,parseSellerJson((await readFile(file,'utf8')).replace(/^\ufeff/,'')));}
  catch{console.warn('星轨自备清单无法读取，请核对路径和 JSON 格式。其余功能照常使用。');return null;}
}

const text=s=>typeof s==='string'?s.trim():'';
const amount=v=>Number.isSafeInteger(v)&&v>=0;
const error=(status,message)=>{throw Object.assign(new Error(message),{status});};
const pair=(record,product)=>record+'/'+product;

const scopeOf=r=>JSON.stringify([r.bindingKey,r.sellerId,r.region]);
function supplement(row,fragment){
  if(!row.title)row.title=text(fragment.title).replace(/\s+/gu,' ').slice(0,500);
  if(!row.image_url&&productImageAddress(fragment.image_url))row.image_url=fragment.image_url;
}

// Build the target list before matching any replies. An offline reply can
// arrive separately, but never authorizes an additional ticket or product.
function indexPenalties(manual,batches){
  const groups=new Map();
  function add(r,record_id,product_id){
    if(!text(r?.bindingKey)||!text(r.sellerId)||!text(r.region))return;
    const scope=scopeOf(r);
    if(!groups.has(scope))groups.set(scope,new Map());
    const tickets=groups.get(scope);
    if(!tickets.has(record_id))tickets.set(record_id,new Map());
    const products=tickets.get(record_id);
    if(!products.has(product_id))products.set(product_id,{record_id,product_id,title:'',image_url:null});
    return products.get(product_id);
  }
  for(const r of manual){
    const record=text(r?.record_id),product=text(r?.product_id);
    if(!/^\d{1,32}$/.test(record)||!/^\d{6,32}$/.test(product))continue;
    const row=add(r,record,product);
    if(row)supplement(row,r);
  }
  const enabled=batches.filter(b=>b&&b.missing?.enabled!==false);
  for(const batch of enabled){
    if(!Array.isArray(batch.missing?.records))continue;
    for(const item of batch.missing.records){
      const target=penaltyPair(item);
      if(target)add(batch,target.recordId,target.productId);
    }
  }
  for(const batch of enabled){
    const scope=scopeOf(batch),tickets=groups.get(scope);
    if(!tickets||!Array.isArray(batch.replies))continue;
    for(const reply of batch.replies){
      const recordId=String(reply?.data?.detail?.record_id??'').trim();
      const rows=tickets.get(recordId);
      if(!rows)continue;
      const query={scope,recordId,productIds:[...rows.keys()]};
      let detail;
      try{detail=parsePenaltyDetail(JSON.stringify(reply),query,scope,{offlineImage:productImageAddress});}
      catch{continue;}
      for(const item of detail.products)supplement(rows.get(item.product_id),item);
    }
  }
  return groups;
}

// A link survives only while its own ticket, site and original grant are
// present. Removing a row from the file also removes the derived association.
export function ownerPenalties(rows,batches=[]) {
  const groups=indexPenalties(rows,batches);
  return {async references(db){
    if(!groups.size)return [];
    const {rows:sites}=await db.query(`SELECT s.shop_key AS key,g.binding_key,s.seller_id,s.region,
      s.snapshot->'violations'->'records' AS tickets FROM operations_shops s
      JOIN operations_binding_sites l USING(shop_key) JOIN operations_bindings g USING(binding_key)
      WHERE NOT g.revoked AND s.snapshot IS NOT NULL`);
    const links=new Map();
    for(const {key,binding_key,seller_id,region,tickets} of sites){
      const group=groups.get(JSON.stringify([binding_key,seller_id,region]));
      if(!group||!Array.isArray(tickets))continue;
      const known=new Map();
      for(const t of tickets)if(t?.record_id)known.set(t.record_id,known.has(t.record_id)?null:t);
      for(const products of group.values())for(const r of products.values()){
        const {record_id,product_id}=r;
        const ticket=known.get(record_id);
        if(!ticket||ticket.product_id&&ticket.product_id!==product_id)continue;
        const id=key+'/'+pair(record_id,product_id);
        if(links.has(id))continue;
        links.set(id,{key,record_id,product_id,owner:true,reason:ticket.reason,punishment:ticket.punishment,
          title:r.title,image_url:r.image_url});
      }
    }
    return [...links.values()];
  }};
}

// A file can carry already completed receipts, never jobs to submit. Keep
// timestamps from the original run. A service restart does not refresh them.
export function ownerEvidence(data,now){
  if(!data)return null;
  const manual=Array.isArray(data.penalties)?data.penalties:[];
  const batches=Array.isArray(data.penaltyBatches)?data.penaltyBatches:[];
  const source=ownerPenalties(manual,batches);
  if(!Array.isArray(data.checks)||!data.checks.length)return source;
  const key=(scope,id)=>JSON.stringify([scope.bindingKey,scope.sellerId,scope.region,id]);
  const entries=new Map();
  for(const r of data.checks){
    if(!r||!text(r.product_id)||!text(r.title)||!Number.isSafeInteger(r.checkedAt))continue;
    const input={requestId:r.requestId,userScope:data.username};
    const receipt=parseInfringementReceipt(input,data.username,r.http,r.reply);
    if(receipt.status!=='SUCCESS')continue;
    const id=key(r,r.product_id);
    if(!entries.has(id))entries.set(id,[]);
    entries.get(id).push({title:r.title,image_url:r.image_url||'',checkedAt:r.checkedAt,finding:receipt.data});
  }
  if(entries.size)source.attachChecks=async(db,rows)=>{
    const at=now();
    const {rows:grants}=await db.query(`SELECT shop_key,binding_key FROM operations_binding_sites
      JOIN operations_bindings USING(binding_key) WHERE NOT revoked`);
    const bindings=new Map();
    for(const {shop_key,binding_key} of grants){
      if(!bindings.has(shop_key))bindings.set(shop_key,[]);
      bindings.get(shop_key).push(binding_key);
    }
    for(const row of rows){
      if(!row.item||row.removed!==false)continue;
      for(const bindingKey of bindings.get(row.shop_key)||[]){
        const id=key({bindingKey,sellerId:row.seller_id,region:row.region},row.product_id);
        for(const receipt of entries.get(id)||[]){
          if(row.item.title!==receipt.title||(row.item.image_url||'')!==receipt.image_url||
              receipt.checkedAt>at||receipt.checkedAt+15*86400000<=at||
              row.ownerCheck?.checkedAt>=receipt.checkedAt)continue;
          row.ownerCheck=receipt;
        }
      }
    }
  };
  return source;
}

// All prices below are integer fen. Only explicitly matched offers enter
// the median. Total cost must be supplied, never inferred from purchase price.
function quotation(row,yuan) {
  const sale=Number.isFinite(yuan)&&yuan>0?Math.round(yuan*100):null;
  const profit=sale&&amount(row.cost)?sale-row.cost:null;
  const estimate={profit,marginBps:profit===null?null:Math.round(profit*10000/sale)};
  // Known total cost is sufficient to show profit. Missing supplier data
  // establishes neither a supplier count nor stock availability.
  if(!Array.isArray(row.offers))return {quote:null,supply:null,offers:[],estimate};
  const ranked=row.offers.slice(0,10).flatMap((o,i)=>{
    if(o?.match!==true||!amount(o.buy))return [];
    const cost=amount(o.cost)?o.cost:null;
    return [{id:'offer-'+String(i+1).padStart(2,'0'),match:true,name:text(o.name)||'报价 '+(i+1),buy:o.buy,cost,
      profit:sale&&cost!==null?sale-cost:null}];
  });
  return supplyQuote(ranked,estimate);
}

export async function ownerSelection(db,records) {
  const groups=new Map(),details=new Map();
  for(const r of records){
    const site=r?.site;
    if(!Object.hasOwn(currencies,site))continue;
    const {id,title,shop,category,price,yuan,sales,previous,rating,comments,exclusions}=r;
    const row={site,id,title,shop,category,price,yuan,sales,previous,rating,comments,exclusions};
    if(!groups.has(site))groups.set(site,[]);
    const list=groups.get(site);
    if(r.currency&&r.currency!==currencies[site]){list.push(null);continue;}
    const {rows:[item]}=selectionReading({owner:true,site,items:[row]},site);
    if(!item||details.has(site+'/'+id)){list.push(null);continue;}
    let quote;
    try{quote=quotation(r,item.yuan);}catch{quote={quote:null,supply:null,offers:[]};}
    if(amount(r.cost))item.cost=r.cost;
    details.set(site+'/'+id,{...item,...quote});
    list.push({...item,quote:quote.quote,supply:quote.supply,...(quote.estimate?.profit!=null?{estimate:quote.estimate}:{})});
  }
  await db.exec(`CREATE TABLE IF NOT EXISTS operations_owner_favorites (
    site text NOT NULL, item text NOT NULL, marked boolean NOT NULL DEFAULT false,
    revision integer NOT NULL DEFAULT 0, PRIMARY KEY(site,item))`);
  function find(site,id){
    const row=details.get(site+'/'+id);
    if(!row||row.site!==site||row.id!==id)error(404,'自备榜单中没有这件商品。');
    return row;
  }
  async function read({site}={}){
    if(!Object.hasOwn(currencies,site))error(400,'请选择站点。');
    const {rows}=await db.query('SELECT item,marked,revision FROM operations_owner_favorites WHERE site=$1',[site]);
    const marks=new Map(rows.map(({item,...mark})=>[item,mark]));
    return {owner:true,site,items:(groups.get(site)||[]).map(r=>r&&({...r,...(marks.get(r.id)??{marked:false,revision:0})}))};
  }
  async function favorite(tx,{site,id,marked,revision}={}){
    find(site,id);
    if(typeof marked!=='boolean'||!amount(revision))error(400,'请核对收藏状态。');
    await tx.query('INSERT INTO operations_owner_favorites (site,item) VALUES ($1,$2) ON CONFLICT DO NOTHING',[site,id]);
    const {rows:[result]}=await tx.query(`UPDATE operations_owner_favorites SET marked=$3, revision=revision+1
      WHERE site=$1 AND item=$2 AND revision=$4 RETURNING revision,marked`,[site,id,marked,revision]);
    if(!result)error(409,'收藏已变化，请重新查询。');
    return {owner:true,site,id,...result};
  }
  function sources({site,id}={}){
    const row=find(site,id);
    if(!row.quote)error(404,'自备清单没有这件商品的货源。');
    return {owner:true,...row};
  }
  return {read,favorite,sources,owner:true};
}
