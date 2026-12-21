// Source: Aurora v3.2.2 tiktokShopViolationUtils / tiktokShopReviewUtils and ShopManagement.
import {appealStatusText,distinctReading,sharedHealthSnapshot,violationHealth} from './operations-model.js';
const text=value=>value==null?'':Array.isArray(value)?value.map(text).filter(Boolean).join('；'):typeof value==='object'?JSON.stringify(value):String(value).trim();
const number=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
const integer=(value,fallback=0)=>Math.floor(number(value,fallback));
const optionalInteger=value=>value==null||value===''?undefined:Number.isFinite(Number(value))?Math.floor(Number(value)):undefined;
const uniqueText=values=>[...new Set(values.map(text).filter(Boolean))];
const boolean=value=>typeof value==='boolean'?value:typeof value==='number'?value===1:['true','1'].includes(text(value).toLowerCase());
function optionalFlag(value){
  const flag=typeof value==='string'?value.trim().toLowerCase():value;
  if([true,1,'true','1'].includes(flag))return true;
  if([false,0,'false','0'].includes(flag))return false;
  return null;
}
function countValue(value){
  const n=typeof value==='string'&&/^\d+$/.test(value.trim())?Number(value):value;
  return Number.isSafeInteger(n)&&n>=0?n:null;
}
const identifier=value=>typeof value==='string'||Number.isSafeInteger(value)?text(value):'';

export function normalizeViolationRecord(raw){
  const id=identifier(raw?.record_id);
  if(!id)return null;
  const expression=raw.static_expression||{},enforcement=expression.enforcement_expression||{},appeal=raw.state?.appeal_state||{},strategy=raw.strategy_information||{};
  const descriptions=Array.isArray(enforcement.enforcement_descriptions)?enforcement.enforcement_descriptions:[];
  const actions=Array.isArray(enforcement.action_informations)?enforcement.action_informations:[];
  const punishment=uniqueText(descriptions).join('；')||uniqueText([...descriptions,...actions.flatMap(action=>[action?.action_title,action?.action_detail])]).join('；');
  const status=typeof appeal.appeal_status==='number'||typeof appeal.appeal_status==='string'&&appeal.appeal_status.trim()?Number(appeal.appeal_status):null;
  const objectId=text(strategy.object_id),objectType=optionalInteger(strategy.object_type),deadline=countValue(appeal.appeal_deadline);
  const canAppeal=optionalFlag(appeal.can_appeal);
  const countries=Array.isArray(strategy.affected_countries)?uniqueText(strategy.affected_countries.map(value=>text(value).toUpperCase())):[];
  const punishmentTypes=Array.isArray(enforcement.punishment_types)?[...new Set(enforcement.punishment_types.map(optionalInteger).filter(value=>value!==undefined))]:[];
  const actionIds=uniqueText(actions.map(action=>action?.action_id));
  return {record_id:id,enforcement_plan_id:text(strategy.enforcement_plan_id),label_code:text(strategy.label_code),
    ...([...descriptions,...actions.map(action=>action?.action_title)].some(value=>text(value)==='每日订单创建数量已受限')?{order_limited:true}:{}),
    ...(objectId?{object_id:objectId}:{}),...(objectType!==undefined?{object_type:objectType}:{}),...(deadline>0?{appeal_deadline:deadline}:{}),
    ...(canAppeal!=null?{can_appeal:canAppeal}:{}),...(countries.length?{affected_countries:countries}:{}),
    ...(punishmentTypes.length?{punishment_types:punishmentTypes}:{}),...(actionIds.length?{action_ids:actionIds}:{}),
    type:text(expression.type),reason:text(expression.reason),punishment,suggestion:text(expression.SuggestionWithoutSor)||text(expression.suggestion),
    appeal_status:status!==null&&Number.isInteger(status)&&status>=0?status:null,create_time:integer(raw.create_time),raw_record:raw};
}
export function normalizeViolationResponse(payload){
  const rows=Array.isArray(payload?.data?.records)?payload.data.records:[];
  return {records:rows.map(normalizeViolationRecord).filter(Boolean),rawCount:rows.length,total:countValue(payload?.data?.total)};
}

function imageUrls(raw){
  const urls=[],seen=new Set();
  const add=value=>{const url=text(value);if(url&&!seen.has(url)){seen.add(url);urls.push(url);}};
  function visit(value){
    if(value==null)return;
    if(typeof value==='string'||typeof value==='number'){add(value);return;}
    if(Array.isArray(value)){value.forEach(visit);return;}
    if(typeof value!=='object')return;
    for(const key of ['url','uri','url_key','image_url','image_uri','thumb_url','origin_url','display_url','src'])add(value[key]);
    for(const key of ['image','img','media','image_info','media_info','url_list','uri_list','thumb_url_list','origin_url_list','display_url_list','image_url_list'])visit(value[key]);
  }
  for(const key of ['review_image_list','review_img_list','review_images','review_image_infos','review_media_list','media_list','media_infos','image_list','images','img_list','attachments'])visit(raw?.[key]);
  return urls;
}
export function reviewRatingLevel(value){const star=countValue(value);return star===1||star===2?'negative':star===3?'neutral':star===4||star===5?'positive':'unknown';}
export function normalizeReviewRecord(raw){
  const id=identifier(raw?.main_review_id)||identifier(raw?.review_id);
  if(!id)return null;
  const product=raw.product_info||{},image=product.img||{},images=imageUrls(raw);
  const replies=countValue(raw.reply_count),reply=text(raw.reply_text);
  return {review_id:id,main_review_id:id,star_level:countValue(raw.star_level),rating_level:reviewRatingLevel(raw.star_level),review_text:text(raw.review_text),
    reply_text:reply,reply_count:replies,is_replied:reply||replies>0?true:optionalFlag(raw.is_replied),
    review_time:countValue(raw.review_time),product_id:text(product.product_id),product_name:text(product.product_name),sku_id:text(product.sku_id),sku_specification:text(product.sku_specification),
    product_image_url:[image.thumb_url_list?.[0],image.url_list?.[0],image.thumb_url,image.url].map(text).find(Boolean)||'',review_image_urls:images,
    order_id:text(raw.order_id),user_name:text(raw.user_name),has_imgs:boolean(raw.has_imgs)||images.length>0,can_reply:optionalFlag(raw.can_reply),raw_review:raw};
}
export function normalizeReviewResponse(payload){
  const rows=Array.isArray(payload?.data?.list)?payload.data.list:[];
  return {reviews:rows.map(normalizeReviewRecord).filter(Boolean),rawCount:rows.length,total:countValue(payload?.data?.total)};
}
export function normalizeNegativeReviewStats(payload){
  const segment=Array.isArray(payload?.data?.segments)?payload.data.segments[0]:null;
  const timed=Array.isArray(segment?.timed_stats)?segment.timed_stats[0]:null,stats=timed?.stats;
  if(!stats)return null;
  const result={};
  for(const name of ['total','service','product','other']){
    const count=stats[`negative_review_core_${name}_cnt`],rate=stats[`negative_review_core_${name}_rate`];
    const n=typeof rate==='string'&&rate.trim()?Number(rate):rate;
    result[`negative_review_core_${name}_cnt`]=countValue(count);
    result[`negative_review_core_${name}_rate`]=Number.isFinite(n)&&n>=0&&n<=1?n:null;
  }
  result.negative_review_core_violation_cnt=countValue(stats.negative_review_core_violation_cnt);
  if(!Object.values(result).some(Number.isFinite))return null;
  return {...result,stats_start_time:countValue(timed.start_timestamp??segment.time_selector?.start_timestamp),
    stats_end_time:countValue(timed.end_timestamp??segment.time_selector?.end_timestamp),raw_stats:stats};
}
export function normalizeHealthScore(payload){
  if(!payload?.data||!Object.hasOwn(payload.data,'score'))throw new Error('健康分响应缺失');
  const value=payload.data.score;
  if(value===null||typeof value==='string'&&['','--','—'].includes(value.trim()))return {score:null};
  if(!['number','string'].includes(typeof value)||!Number.isFinite(Number(value))||Number(value)<0)throw new Error('健康分格式无效');
  return {score:Number(value)};
}

// The service key includes the seller, region AND API origin. Use it verbatim for
// selection and writes, never infer a shared key from the current tab's display ID.
export const shopHealthKey=shop=>shop.operationsKey??`${shop.shop_id||shop.seller_key}__${shop.region_code||''}`;
export const shopHealthName=shop=>shop.seller_shop_name||shop.shop_name||shop.seller_key||shop.shop_id;
const healthCountries={US:'美国',GB:'英国',JP:'日本',DE:'德国',ES:'西班牙',FR:'法国',IT:'意大利',IE:'爱尔兰',MY:'马来西亚',VN:'越南',PH:'菲律宾',SG:'新加坡',TH:'泰国',ID:'印度尼西亚',SA:'沙特阿拉伯',NO:'挪威',UK:'英国',BR:'巴西',MX:'墨西哥',PL:'波兰',NL:'荷兰',BE:'比利时',CZ:'捷克',AT:'奥地利',GR:'希腊',PT:'葡萄牙',HU:'匈牙利'};
export function healthCountryName(region){const local=region?.startsWith('LOCAL-'),code=local?region.slice(6):region;return Object.hasOwn(healthCountries,code)?healthCountries[code]+(local?'本地':''):region;}
export function healthRegionLabel(shop){return healthCountryName(shop.seller_shop_region||shop.region_code||'-');}
// Thai Seller Center, Account Health Rating. Other sites need their own verified thresholds.
export function lowHealthScore(region,value){
  const score=typeof value==='string'&&value.trim()?Number(value):value;
  return ['TH','LOCAL-TH'].includes(region)&&Number.isFinite(score)&&score>=0&&score<=1000?score<200:null;
}
export function healthScoreGroup(value){
  const score=typeof value==='string'&&value.trim()?Number(value):value;
  return !Number.isFinite(score)||score<0?'unknown':score===0?'zero':score<=80?'danger':score<180?'warning':'normal';
}
// Aurora v3.3.2 ShopManagement compares the bars with the largest group, not the shop total.
export function healthScoreDistribution(shops){
  const counts={normal:0,warning:0,danger:0,zero:0,unknown:0};
  for(const shop of shops)counts[healthScoreGroup(shop.health_score)]++;
  const largest=Math.max(1,...Object.values(counts));
  return Object.entries(counts).map(([key,count])=>({key,count,width:Math.round(count/largest*100)}));
}
export function healthSyncTime(value,now=Date.now()){
  if(!value)return null;
  const date=new Date(typeof value==='number'?(value<1e12?value*1000:value):String(value).replace(/^(\d{4})-(\d\d)-(\d\d)(?= |$)/,'$1/$2/$3'));
  if(!Number.isFinite(date.getTime()))return null;
  const pad=n=>String(n).padStart(2,'0');
  const exact=`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const minutes=Math.floor((now-date.getTime())/60000),days=Math.floor(minutes/1440);
  const relative=minutes<1?'刚刚':minutes<60?minutes+'分钟前':minutes<1440?Math.floor(minutes/60)+'小时前':
    days<30?days+'天前':days<365?Math.floor(days/30)+'个月前':Math.floor(days/365)+'年前';
  return {relative,exact,iso:date.toISOString()};
}
export function formatHealthRate(rate){if(basicReviewRate(rate)==null)return '—';const value=100*Number(rate);return value===0?'0%':(value<1?value.toFixed(2):value.toFixed(1))+'%';}
export function filterHealthShops(shops,{mode='violations',country='',ignoreStatus='active',shopStatus='all',replyStatus='all',minNegativeReviewCount,minHealthScore,keyword=''}={}){
  const term=keyword.trim().toLowerCase();
  return shops.filter(shop=>{
    const region=shop.seller_shop_region||shop.region_code||'-',ignored=!!shop.ignored;
    // Aurora's normal filter excludes only closed shops. It does not assign unknown shops a status.
    if(country&&region!==country||shopStatus==='normal'&&shop.shop_status===3||shopStatus==='banned'&&shop.shop_status!==3||ignoreStatus==='active'&&ignored||ignoreStatus==='ignored'&&!ignored)return false;
    if(mode==='negativeReviews'){
      if(typeof minNegativeReviewCount==='number'&&(shop.negative_review_count??-Infinity)<minNegativeReviewCount)return false;
      if(replyStatus==='unreplied'&&!((shop.unreplied_negative_review_count??0)>0)||replyStatus==='replied'&&!shop.all_negative_reviews_replied)return false;
    }else if(typeof minHealthScore==='number'&&!((shop.health_score??-Infinity)>minHealthScore))return false;
    return !term||`${shopHealthName(shop)} ${region} ${shop.country_name||healthRegionLabel(shop)} ${shop.shop_id||''}`.toLowerCase().includes(term);
  });
}
export function sortHealthShops(shops,{mode='violations',sortBy=mode==='negativeReviews'?'basic_negative_review_rate':'health_score',direction='desc',currentKey=''}={}){
  const value=shop=>mode==='negativeReviews'?shop[sortBy]:shop.health_score;
  const rows=[...shops].sort((a,b)=>{const left=value(a),right=value(b);return left==null&&right==null?0:left==null?1:right==null?-1:direction==='desc'?right-left:left-right;});
  const index=rows.findIndex(shop=>shopHealthKey(shop)===currentKey);
  if(index>0)rows.unshift(rows.splice(index,1)[0]);
  return rows;
}

// Merchant responses can mix seconds and milliseconds in one page. Compare
// instants in milliseconds, retaining the winning source unit for current-shop data.
function latestTime(rows,key,normalize=false){
  let latest=null,raw=null;
  for(const row of rows||[]){
    const value=Number(row?.[key]);
    if(!Number.isFinite(value)||value<=0)continue;
    const ms=value<1e12?value*1000:value;
    if(latest===null||ms>latest){latest=ms;raw=value;}
  }
  return normalize?latest:raw;
}
function replySummary(rows,complete){
  const count=rows?.filter(row=>row.is_replied===false&&!String(row.reply_text??'').trim()).length;
  const known=complete && rows?.every(row=>typeof row.is_replied==='boolean');
  return {unreplied_negative_review_count:count||(known?0:null),
    all_negative_reviews_replied:!!(known&&rows.length&&count===0)};
}
export function currentHealthShop(context,{violations,reviews,score,stats},now=Date.now()){
  const records=violations?.records??null,allReviews=reviews?.reviews??null,negative=allReviews?.filter(review=>review.rating_level==='negative')??null;
  const categories=stats?{total_count:stats.negative_review_core_total_cnt,total_rate:stats.negative_review_core_total_rate,
    service_count:stats.negative_review_core_service_cnt,service_rate:stats.negative_review_core_service_rate,product_count:stats.negative_review_core_product_cnt,
    product_rate:stats.negative_review_core_product_rate,other_count:stats.negative_review_core_other_cnt,other_rate:stats.negative_review_core_other_rate,
    violation_count:stats.negative_review_core_violation_cnt,stats_start_time:stats.stats_start_time,stats_end_time:stats.stats_end_time}:null;
  return {shop_id:context.sellerId,seller_key:context.sellerId,region_code:context.region,seller_shop_region:context.region,country_name:healthCountryName(context.region),
    shop_name:context.shopName||'',shop_status:context.shopStatus??null,health_score:score?.score??null,
    violation_count:violations?.total??null,...(violationHealth(violations)??{actionable_record_count:null}),
    recent_records:records?.map(record=>({...record,violation_type:record.type,violation_create_time:record.create_time}))??null,
    latest_violation_time:latestTime(records,'create_time'),negative_review_count:negative?.length??null,
    review_count:reviews?.complete&&allReviews?allReviews.length:null,
    neutral_review_count:allReviews?.filter(review=>review.rating_level==='neutral').length??null,positive_review_count:allReviews?.filter(review=>review.rating_level==='positive').length??null,
    basic_negative_review_rate:null,negative_review_rate:categories?.total_rate??null,negative_review_stats:categories,recent_negative_reviews:negative,
    ...replySummary(negative,reviews?.complete),
    latest_negative_review_time:latestTime(negative,'review_time'),latest_sync_time:now,read_source:'current-merchant-session',
    violations_complete:violations?.complete??false,reviews_complete:reviews?.complete??false};
}

// Read the shop and account fields independently. A merchant fault rate or
// the total number of paged reviews cannot stand in for either one.
function basicReviewRate(value){
  const rate=typeof value==='string'&&value.trim()?Number(value):value;
  return Number.isFinite(rate)&&rate>=0&&rate<=1?rate:null;
}
const reportedCount=value=>Number.isSafeInteger(value)&&value>=0?value:null;

// Operations snapshots contain normalized records, not the raw merchant payload.
// In particular the reviews total includes other ratings, the records do not.
export function sharedHealthShop(shop){
  const snapshot=sharedHealthSnapshot(shop.snapshot)||{};
  const {score,stats,shop_status}=snapshot;
  const violations=distinctReading(snapshot.violations,'violations');
  const reviews=distinctReading(snapshot.reviews,'reviews');
  const records=Array.isArray(violations?.records)?violations.records:null;
  const negative=reviews?.records??null;
  const failed=section=>['partial','failed'].includes(section?.attempt);
  const ratingCount=value=>negative&&reviews.complete===true&&Number.isSafeInteger(value)&&value>=0?value:null;
  return {
    operationsKey:shop.key,shop_id:shop.sellerId,region_code:shop.region,seller_shop_region:shop.region,
    shop_name:shop.name||shop.sellerId,country_name:healthCountryName(shop.region),ignored:shop.ignored===true,
    bind_time:shop.boundAt,shop_status:[2,3].includes(shop_status)?shop_status:null,
    health_status:['healthy','watch','action_required'].includes(shop.health_status)?shop.health_status:null,
    basic_negative_review_rate:basicReviewRate(shop.basic_negative_review_rate),
    actionable_record_count:reportedCount(shop.actionable_record_count),
    health_score:score?.value??null,negative_review_stats:stats?.value??null,negative_review_rate:stats?.value?.total_rate??null,
    recent_records:records?.map(record=>({...record,violation_type:record.type,violation_create_time:record.create_time}))??null,
    violation_count:records?(violations.total??(violations.complete?records.length:null)):null,
    violations_complete:!!records&&violations.complete===true&&!(violations.total>records.length),
    latest_violation_time:latestTime(records,'create_time',true),
    recent_negative_reviews:negative?.map(review=>({...review,review_image_urls:review.review_image_urls??[]}))??null,
    review_count:ratingCount(reviews?.review_count),
    negative_review_count:negative?.length??null,...replySummary(negative,reviews?.complete===true&&!failed(reviews)),
    neutral_review_count:ratingCount(reviews?.neutral_review_count),positive_review_count:ratingCount(reviews?.positive_review_count),
    reviews_complete:!!negative&&reviews.complete===true,latest_negative_review_time:latestTime(negative,'review_time',true),
    latest_sync_time:latestTime([violations,reviews,score,stats],'observedAt',true),
    violationUpdated:violations?.observedAt,reviewUpdated:reviews?.observedAt,
    violationStale:failed(violations),reviewStale:failed(reviews),scoreStale:failed(score),statsStale:failed(stats)
  };
}

// v3.3.2 uses the whole account for headline metrics, and the base filters
// (before keyword and minimum score) for the two distributions and product issues.
export function sharedHealthSummary(rows,mode,distributionRows=rows,summary){
  const reviews=mode==='negativeReviews';
  const field=reviews?'negative_review_count':'violation_count';
  const known=rows.filter(shop=>shop[field]!=null);
  const sum=values=>values.some(Number.isFinite)?values.reduce((n,v)=>n+(Number.isFinite(v)?v:0),0):null;
  const issues=Object.fromEntries(['total','service','product','other'].map(key=>[key,sum(distributionRows.map(shop=>shop.negative_review_stats?.[key+'_count']))]));
  const withStatus=rows.filter(shop=>[2,3].includes(shop.shop_status));
  const closed=withStatus.length?withStatus.filter(shop=>shop.shop_status===3).length:null;
  const counts=known.map(shop=>shop[field]);
  const affected=known.length?counts.filter(count=>count>0).length:null;
  const rate=basicReviewRate(summary?.basic_negative_review_rate);
  // The account totals can cover more shops than the loaded rows. Never infer
  // ordinary rates or actionable counts from merchant stats or appeal deadlines.
  const bound=reportedCount(summary?.shop_count)??rows.length;
  const stats=reviews?[
    ['已绑定店铺',bound],['差评率',rate===null?null:formatHealthRate(rate)],
    ['近30天差评',reportedCount(summary?.negative_review_count)??sum(counts)],
    ['有差评店铺',reportedCount(summary?.negative_review_shop_count)??affected],['商品问题',issues.product]
  ]:[
    ['已绑定店铺',bound],['有违规店铺',reportedCount(summary?.violated_shop_count)??affected],
    ['关店',reportedCount(summary?.banned_shop_count)??closed],
    ['违规记录',reportedCount(summary?.violation_record_count)??sum(counts)],
    ['跟进中',reportedCount(summary?.actionable_record_count)]
  ];
  return {stats,issues,coverage:known.length,statusCoverage:withStatus.length,
    incomplete:rows.some(shop=>reviews
      ?shop.reviewStale||shop.statsStale||!shop.reviews_complete||shop.negative_review_stats?.total_count==null
      :shop.violationStale||shop.scoreStale||!shop.violations_complete||shop.health_score==null)};
}

export const healthSummaryFields=['店铺名称','国家/地区','店铺状态','健康分','违规记录数','跟进中','近30天差评数','差评率','商责差评率','服务问题','商品问题','其他问题','绑定时间','最近违规时间','最近差评时间','最近同步时间'];
export const healthViolationFields=['店铺名称','国家/地区','违规类型','原因','处罚','建议','申诉状态','违规时间','执法ID','记录ID'];
export const healthReviewFields=['店铺名称','国家/地区','星级分类','评价内容','是否已回复','回复内容','评价时间','商品名称','商品图片','买家评论图片','SKU','买家','订单ID','评价ID'];
export function healthExportSheets(shops,mode,{selected=new Set(),formatDate=value=>value??'-'}={}){
  const chosen=selected.size?shops.filter(shop=>selected.has(shopHealthKey(shop))):shops;
  const summary=chosen.map(shop=>({
    '店铺名称':shopHealthName(shop),'国家/地区':shop.country_name||healthRegionLabel(shop),'店铺状态':shop.shop_status===2?'正常':shop.shop_status===3?'关店':'-',
    '健康分':shop.health_score??'-','违规记录数':shop.violation_count??'-','跟进中':shop.actionable_record_count??'-','近30天差评数':shop.negative_review_count??'-',
    '差评率':formatHealthRate(shop.basic_negative_review_rate),'商责差评率':formatHealthRate(shop.negative_review_rate),
    '服务问题':shop.negative_review_stats?.service_count??'-','商品问题':shop.negative_review_stats?.product_count??'-','其他问题':shop.negative_review_stats?.other_count??'-',
    '绑定时间':formatDate(shop.bind_time),'最近违规时间':formatDate(shop.latest_violation_time),'最近差评时间':formatDate(shop.latest_negative_review_time),'最近同步时间':formatDate(shop.latest_sync_time)}));
  const details=chosen.flatMap(shop=>mode==='negativeReviews'?(shop.recent_negative_reviews||[]).map(review=>({
    '店铺名称':shopHealthName(shop),'国家/地区':shop.country_name||healthRegionLabel(shop),'星级分类':review.star_level>0?review.star_level+'星'+(review.star_level<=2?'差评':review.star_level===3?'中评':'好评'):'-',
    '评价内容':review.review_text||'-','是否已回复':review.is_replied==null?'-':review.is_replied?'已回复':'未回复','回复内容':review.reply_text||'-','评价时间':formatDate(review.review_time),
    '商品名称':review.product_name||'-','商品图片':review.product_image_url||'-','买家评论图片':(review.review_image_urls||[]).join('\n')||'-',
    SKU:review.sku_specification||review.sku_id||'-','买家':review.user_name||'-','订单ID':review.order_id||'-','评价ID':review.review_id||'-'})):
    (shop.recent_records||[]).map(record=>({'店铺名称':shopHealthName(shop),'国家/地区':shop.country_name||healthRegionLabel(shop),'违规类型':record.violation_type||record.reason||'-',
      '原因':record.reason||'-','处罚':record.punishment||'-','建议':record.suggestion||'-','申诉状态':appealStatusText(record)||(record.appeal_status==null?'-':String(record.appeal_status)),
      '违规时间':formatDate(record.violation_create_time),'执法ID':record.enforcement_plan_id||'-','记录ID':record.record_id||'-'})));
  return [{name:'店铺汇总',fields:healthSummaryFields,data:summary},{name:mode==='negativeReviews'?'差评明细':'违规明细',fields:mode==='negativeReviews'?healthReviewFields:healthViolationFields,data:details}];
}
