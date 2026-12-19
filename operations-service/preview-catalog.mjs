// Seed only the integrated preview's own, newly created, loopback-only shops.
// Do not run this when opening an account, a normal service or an existing kit.
import {demoCatalog} from './web-product-demo.js';
import {operationsShopKey} from '../src/operations-model.js';

export async function seedPreviewCatalog(tx,origin,username,keys,now) {
  if(origin!=='http://127.0.0.1:18450'||username!=='xinggui-local')throw new Error('仅限本机整合模拟');
  const {rows:shops}=await tx.query(`SELECT shop_key AS key,region,seller_id AS "sellerId",origin,web_remark AS remark,
    snapshot FROM operations_shops ORDER BY region`);
  if(shops.length!==keys.length||shops.some(s=>s.origin!==origin||!keys.includes(s.key)||
    !/^9912000000000001\d$/.test(s.sellerId)||s.key!==operationsShopKey(s)))throw new Error('只为初始模拟店填充商品');
  const {rows:[owner]}=await tx.query('SELECT username FROM operations_owner WHERE singleton=1');
  if(owner?.username!==username)throw new Error('本机模拟账号不匹配');

  // The guest view uses non-numeric example IDs. The authenticated product and
  // violation paths require decimal IDs and must agree on each (site, item).
  const ids=new Map();
  const itemId=(key,raw)=>{
    const id=key+'|'+raw;
    if(!ids.has(id))ids.set(id,'99170000000000'+String(ids.size+1).padStart(4,'0'));
    return ids.get(id);
  };
  let record=0;
  for(const shop of shops){
    for(const row of shop.snapshot.violations?.records||[]){
      row.record_id='99180000000000'+String(++record).padStart(4,'0');
      if(row.product_id)row.product_id=itemId(shop.key,row.product_id);
    }
    for(const row of shop.snapshot.reviews?.records||[])if(row.product_id)row.product_id=itemId(shop.key,row.product_id);
    await tx.query('UPDATE operations_shops SET snapshot=$2::jsonb WHERE shop_key=$1',[shop.key,JSON.stringify(shop.snapshot)]);
  }
  const catalog=demoCatalog(shops,now);
  const bindings=await tx.query('SELECT shop_key,binding_key FROM operations_binding_sites');
  for(const {key,active,completedAt,incomplete} of catalog.sites) {
    if(!completedAt)continue;
    const binding=bindings.rows.find(r=>r.shop_key===key);
    await tx.query(`INSERT INTO operations_product_runs
      (shop_key,sequence,device_digest,sync_key,binding_key,expected,mode,started_at,completed_at,last_complete)
      VALUES ($1,1,'local-sample',$2,$3,$4,'full',$5,$6,$7)`,
      [key,'preview-'+key,binding.binding_key,active,completedAt,incomplete?null:completedAt,completedAt]);
  }
  for(const {keyword,reason,audience,audit,updated_at,audit_by_username,audit_note} of catalog.keywords){
    await tx.query(`INSERT INTO operations_keywords(keyword,reason,audience,audit,created_by,updated_at,audit_by_username,audit_note)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,[keyword,reason,audience,audit,username,updated_at,audit_by_username,audit_note]);
  }
  for(const {keyword,region,source,occurrences,reason,ignored,reason_tags} of catalog.brands){
    await tx.query(`INSERT INTO operations_brands(keyword,region,source,occurrences,reason,ignored,evidence_countries)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`,[keyword,region,source,occurrences,reason,ignored,reason_tags?.countries??null]);
  }
  const products=[],evidence=[];
  for(const p of catalog.products){
    const {key,category_name,create_time,min_price,max_price,removed,level,detected_at}=p;
    const product_id=/^\d+$/.test(p.product_id)?p.product_id:itemId(key,p.product_id);
    // Decorative example store prefixes would match the simulated keyword
    // library on every row. Retain them only for explicit brand/keyword cases.
    const title=p.reasons.some(v=>/^(品牌词|违规词) /.test(v))?p.title:p.title.replace(/^\S+ /,'');
    if(p.catalog)products.push({key,product_id,removed,item:{key,product_id,title,category_name,create_time,min_price,max_price}});
    const penalty_details=catalog.ticketProducts.filter(t=>t.key===key&&t.product_id===p.product_id)
      .map(t=>({key,product_id,title,record_id:t.penalty.record_id}));
    const penalty=p.penalty?{...p.penalty,key,product_id,title}:null;
    const findings={key,product_id,title,removed,level,detected_at,penalty,penalty_details,illustration:p.illustration,
      samples:p.samples,reasons:p.reasons,ai:p.reasons.includes('AI检测')};
    evidence.push({key,product_id,findings});
  }
  await tx.query(`INSERT INTO operations_products(shop_key,product_id,item,removed)
    SELECT key,product_id,item,removed FROM jsonb_to_recordset($1::jsonb)
    AS x(key text, product_id text, item jsonb, removed boolean)`,[JSON.stringify(products)]);
  await tx.query(`INSERT INTO operations_product_evidence(shop_key,product_id,evidence)
    SELECT key,product_id,findings FROM jsonb_to_recordset($1::jsonb)
    AS x(key text, product_id text, findings jsonb)`,[JSON.stringify(evidence)]);
}

// Use the same local drawings as the guest view. Never offer a merchant
// edit link for an example ID. The authenticated product filters still run.
export function previewPictures(db,keys) {
  let pictures;
  return async page=>{
    if(!pictures){
      const {rows}=await db.query(`SELECT shop_key,product_id,evidence->'illustration' AS art
        FROM operations_product_evidence WHERE shop_key=ANY($1::text[])`,[keys]);
      pictures=new Map(rows.map(r=>[r.shop_key+'|'+r.product_id,r.art]));
    }
    for(const p of page.visible){
      p.previewOnly=true;
      const art=pictures.get(p.key+'|'+p.product_id);
      if(Number.isInteger(art))p.illustration=art;
    }
    return page;
  };
}
