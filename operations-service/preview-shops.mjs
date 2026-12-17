// Shared by the offline kit and its checks. Never load demo data as a
// fallback for an account. This module does not open a database or a port.
import {operationsShopKey} from '../src/operations-model.js';
import {demoShops} from './web-demo.js';

export function previewShopPlan(origin,now=Date.now()) {
  if(!/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(origin)||new URL(origin).origin!==origin)
    throw new Error('仅限本机模拟店');
  const shops=demoShops(now).map((shop,i)=>{
    const sellerId='991200000000000'+(10+i),region=shop.region;
    const key=operationsShopKey({sellerId,region,origin});
    return {shop,sellerId,region,key};
  });
  return {
    keys:shops.map(s=>s.key),
    async populate(db) {
      await db.transaction(async tx=>{
        if((await tx.query('SELECT shop_key FROM operations_shops LIMIT 1')).rows.length)
          throw new Error('仅限空模拟库');
        await tx.query('UPDATE operations_owner SET health_enabled=true WHERE singleton=1');
        for(const [i,{shop:s,sellerId,region,key}] of shops.entries()) {
          const grant=sellerId+region,name='模拟 · '+s.name;
          const {summary,snapshot}=s;
          const at=now-60000*(i+1);
          summary.identity={observedAt:at,value:{shop_name:name,shop_code:'DEMO-'+region,shop_status:snapshot.shop_status||2}};
          const reviews=snapshot.reviews;
          if(reviews) {
            if(region==='US') {
              const examples=reviews.records;
              reviews.records=Array.from({length:101},(_,n)=>({
                ...examples[n%examples.length],review_id:'90120000000000'+String(n).padStart(3,'0'),review_time:now-(n+1)*3600000,
                product_name:'模拟水杯 '+(n+1),is_replied:n>=51,reply_text:n>=51?'已收到您的反馈，我们会核对商品。':''
              }));
            }
            const total=region==='US'?153:s.sample.total;
            const neutral=region==='US'?11:s.sample.neutral??0;
            Object.assign(reviews,{total:reviews.records.length,review_count:total,neutral_review_count:neutral,
              positive_review_count:total-neutral-reviews.records.length});
          }
          const boundAt=Math.min(at,s.shelvedAt??at);
          await tx.query('INSERT INTO operations_bindings(binding_key,bound_at,shelved,shelved_at,revision) VALUES($1,$2,$3,$4,1)',
            [grant,boundAt,!!s.shelved,s.shelvedAt??null]);
          await tx.query(`INSERT INTO operations_shops(shop_key,seller_id,region,origin,name,bound_at,snapshot,summary,web_remark,web_remark_revision)
            VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8::jsonb,$9,$10)`,[key,sellerId,region,origin,name,boundAt,JSON.stringify(snapshot),
            JSON.stringify(summary),s.remark||'',s.remark?1:0]);
          await tx.query('INSERT INTO operations_binding_sites(binding_key,shop_key) VALUES($1,$2)',[grant,key]);
        }
      });
    }
  };
}
