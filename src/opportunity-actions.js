import {resolveOpportunityType} from './opportunity-model.js';

export const OPPORTUNITY_RELATION_PATH='/v1/product/oc/seller_product_opportunity/relate';
export const OPPORTUNITY_RELATION_BATCH_SIZE=5;
export const OPPORTUNITY_SKIP_REPEAT_KEY='xg_skip_submit_repeat';
export const OPPORTUNITY_ID_PREFIXES=['xg_submit_records:','jg_submit_records:'];
export const OPPORTUNITY_CATEGORY_LIMIT_KEY='opportunityCategoryLimit';
export const OPPORTUNITY_CATEGORY_LIMIT_DEFAULT=100;
export const OPPORTUNITY_RECORD_TTL=604800000;
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

// e7d15fa7a53b53e1121f:753–788; fbd2baee96651551e115:1098–1118.
export function buildOpportunityRelationRequest({clueId,productItems,optionPpportunityType},globalConfig){
  const body={lead_id:clueId,source:1,traffic_source:'seller_organic',tour_id:'7398097458277680901',opportunity_type:null,relate_product_items:[]};
  Object.assign(body,structuredClone(resolveOpportunityType(globalConfig,optionPpportunityType)?.extraPost??{}));
  body.relate_product_items=productItems.map(product=>body.opportunity_type===2?
    {tts_product_id:product.product_id,title:product.title,update_title:true}:{tts_product_id:product.product_id});
  return {path:OPPORTUNITY_RELATION_PATH,method:'POST',body};
}
const noSubmitCountRegions=new Set(['MY','VN','PH','SG','TH','LOCAL-MY','LOCAL-VN','LOCAL-PH','LOCAL-SG','LOCAL-TH',
  'LOCAL-ID','LOCAL-MX','ES','FR','IE','IT','DE','SA','GB','UK','US','LOCAL-ES','LOCAL-FR','LOCAL-IE','LOCAL-IT',
  'LOCAL-DE','LOCAL-SA','LOCAL-GB','LOCAL-NO','LOCAL-UK','JP','LOCAL-JP']);
export function buildOpportunitySubmitStatusRequests(region){
  if(noSubmitCountRegions.has(region))return [];
  return [1,3].map(status=>({path:'/global_selling/product_supply/seller/search_clue_product_for_supplier',method:'POST',
    body:{clue_submit_time:1,clue_submit_audit_status:status,page_info:{page_no:1,page_size:1}}}));
}

// f3ea79755fcd1e6e5929:71–80. Stock filtering follows category preference, including its fallback order.
export function matchOpportunityProducts(opportunity,products){
  const category=(opportunity.level3_cate_name_key||'').replace(/^magellan_/,'');
  const matching=products.filter(product=>!category||category===(product.category_id||product.second_category_id));
  return (matching.length?matching:products).filter(product=>!(product.total_stock<=0));
}

// ab7f9d6c74140ff0945e:283–300. The complete inventory reader owns data readiness.
export function groupOpportunityProducts(products){
  const groups=new Map();
  for(const product of products){
    const id=product.category_id;
    if(!id)continue;
    if(!groups.has(id))groups.set(id,{categoryId:id,categoryName:product.category_name||'',
      secondCategoryId:product.second_category_id||'',secondCategoryName:product.second_category_name||'',
      leafLevel:product.leaf_level,products:[],productCount:0});
    const group=groups.get(id);group.products.push(product);group.productCount++;
  }
  return [...groups.values()].sort((left,right)=>right.productCount-left.productCount);
}

// Original per-opportunity metadata is distinct from product-ID deduplication and the author's cloud click history.
export function opportunitySubmissionStorageKeys(scope){
  const key=JSON.stringify([scope.origin,scope.region,scope.sellerId]);
  return {records:`product_opportunity_submit_records:${key}`,submittedIds:OPPORTUNITY_ID_PREFIXES[0]+key,legacyIds:OPPORTUNITY_ID_PREFIXES[1]+key};
}
export function recentOpportunitySubmissionRecords(records={},now=Date.now()){
  return Object.fromEntries(Object.entries(records).filter(([,record])=>record&&now-record.submit_time<OPPORTUNITY_RECORD_TTL));
}
export function applyOpportunitySubmissionRecords(items,records={},now=Date.now()){
  const recent=recentOpportunitySubmissionRecords(records,now);
  return items.map(item=>{
    const record=recent[item.lead_id];
    return record?{...item,submit_status:record.status==='submitted'?'submitted':'failed',
      submitted_product_count:record.product_count,submit_time:record.submit_time,submit_result:record.submit_result}:
      {...item,submit_status:'not_submitted'};
  });
}
const storageQueues=new Map();
async function updateStorage(storage,key,update){
  const previous=storageQueues.get(key)??Promise.resolve();
  const next=previous.catch(()=>{}).then(async()=>{
    const data=await storage.get(key),value=update(data[key]??{});
    await storage.set({[key]:value});return value;
  });
  storageQueues.set(key,next);
  try{return await next;}finally{if(storageQueues.get(key)===next)storageQueues.delete(key);}
}
function checkedSubmissionIds(records={}){
  if(!records||typeof records!=='object'||Array.isArray(records)||
      Object.values(records).some(ids=>!Array.isArray(ids)||ids.some(id=>typeof id!=='string'||!id.trim())))
    throw new Error('本机提报去重记录格式异常，已暂停提报，请先核对历史记录。');
  return records;
}
export async function readOpportunitySubmissionState(scope,storage=globalThis.chrome.storage.local){
  const keys=opportunitySubmissionStorageKeys(scope),data=await storage.get([...Object.values(keys),OPPORTUNITY_SKIP_REPEAT_KEY,'jg_skip_submit_repeat']);
  // Both generations count toward deduplication. New submissions never rewrite the old ledger.
  const submittedIds={...checkedSubmissionIds(data[keys.legacyIds])};
  for(const [id,ids] of Object.entries(checkedSubmissionIds(data[keys.submittedIds])))
    submittedIds[id]=[...new Set([...(submittedIds[id]??[]),...ids])];
  return {skipRepeat:data[OPPORTUNITY_SKIP_REPEAT_KEY]??data.jg_skip_submit_repeat??true,submittedIds,
    records:recentOpportunitySubmissionRecords(data[keys.records])};
}
export function saveOpportunitySubmittedIds(scope,clueId,ids,storage=globalThis.chrome.storage.local){
  return updateStorage(storage,opportunitySubmissionStorageKeys(scope).submittedIds,records=>({...checkedSubmissionIds(records),
    [clueId]:[...new Set([...(records[clueId]??[]),...ids])]}));
}
export function saveOpportunitySubmissionRecord(scope,record,storage=globalThis.chrome.storage.local){
  return updateStorage(storage,opportunitySubmissionStorageKeys(scope).records,records=>({
    ...recentOpportunitySubmissionRecords(records),[record.opportunity_id]:record}));
}

function stopped(shouldStop){return shouldStop?.()===true;}
function itemsFrom(result){return Array.isArray(result)?result:result?.items??[];}

// Aurora v3.3.2, opportunityPaging (fUROd).
async function readSubmissionOpportunityPages({category,opportunityType,limit,listOpportunities,check,onLog}){
  const pageSize=100,items=[],seen=new Set();
  for(let page=1;page<=Math.ceil(limit/pageSize)&&items.length<limit;page++){
    if(!await check())break;
    let response;
    try{response=await listOpportunities({page,pageSize,opportunityType,categoryInfos:[category]});}
    catch(error){
      if(error.scopeChanged)throw error;
      if(page>1)onLog('warning',`第 ${page} 页商品机会没取到（${error.message}），先处理已取到的 ${items.length} 个`);
      break;
    }
    if(!await check())break;
    const count=items.length,rows=itemsFrom(response);
    for(const item of rows){
      const id=String(item.lead_id??'');
      if(id&&seen.has(id))continue;
      seen.add(id);items.push(item);
      if(items.length>=limit)break;
    }
    if((response?.receivedCount??rows.length)<pageSize||response?.hasMore===false||
      page>1&&items.length===count)break;
  }
  return items;
}

// Explicit button dispatch only. Requests, merchant checks and durable unknown claims belong to the injected bridge.
export async function runOpportunitySubmission({opportunityType,nativeCategories=[],skipRepeat=true,submittedIds={},
  selectedIds=[],opportunities=[],selectedProductIds=[],categoryLimit=OPPORTUNITY_CATEGORY_LIMIT_DEFAULT}={},dependencies){
  const {loadProducts,listOpportunities,submit,assertCurrent=()=>{},shouldStop=()=>false,onProgress=()=>{},onLog=()=>{},
    saveRecord=()=>{},saveSubmittedIds=()=>{},readSubmitCounts,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms)),random=Math.random}=dependencies;
  const progress={isRunning:true,currentCategory:'',currentCategoryName:'',currentCategoryProcessed:0,currentCategoryTotal:0,
    processedOpportunities:0,totalOpportunities:selectedIds.length,successCount:0,failedCount:0,totalSubmittedProducts:0,
    currentCategoryProductCount:0};
  const results=[];let stopReason='',pending=null,beforeCounts=null,statusDiff=null;
  const check=async()=>{await assertCurrent();return !stopped(shouldStop);};
  const update=()=>onProgress({...progress});
  async function process(opportunity,products){
    if(!await check())return false;
    const matched=matchOpportunityProducts(opportunity,products),seen=new Set();
    const previous=new Set(skipRepeat?submittedIds[opportunity.lead_id]??[]:[]);
    const wanted=matched.filter(product=>!seen.has(product.product_id)&&(seen.add(product.product_id),!previous.has(product.product_id)));
    let confirmed=0,failed=0,unknown=0,message='',skipped=matched.length-wanted.length;
    for(let offset=0;offset<wanted.length;offset+=OPPORTUNITY_RELATION_BATCH_SIZE){
      if(!await check())break;
      const batch=wanted.slice(offset,offset+OPPORTUNITY_RELATION_BATCH_SIZE);
      // The normal source path waits a random 0–500ms before a batch; no retry is performed on an unknown write.
      await wait(500*random());
      if(!await check())break;
      let result;
      try{
        result=await submit({clueId:opportunity.lead_id,opportunityType:opportunity.opportunity_type||0,
          optionPpportunityType:opportunityType,productItems:batch.map(product=>({product_id:product.product_id,title:product.product_name,update_title:false}))});
      }catch(error){
        if(error.scopeChanged)throw error;
        result={status:error.outcomeUnknown?'unknown':'failed',message:error.message,stop:error.stopSubmission===true};
      }
      await assertCurrent();
      if(result?.status==='submitted'){
        confirmed+=batch.length;progress.totalSubmittedProducts+=batch.length;
        const ids=batch.map(product=>product.product_id);
        await saveSubmittedIds(opportunity.lead_id,ids);
        submittedIds[opportunity.lead_id]=[...new Set([...(submittedIds[opportunity.lead_id]??[]),...ids])];
      }else if(result?.status==='unknown'){
        unknown+=batch.length;message=result.message||'创建结果待确认，请先到 Seller Center 核验，勿重复提交';
        pending=result.pending??{clueId:opportunity.lead_id,productIds:batch.map(product=>product.product_id)};
        stopReason=message;
      }else{
        failed+=batch.length;message=result?.message||'提报失败';
        if(result?.stop)stopReason=message;
      }
      update();
      if(stopReason)break;
    }
    if(wanted.length&&confirmed+failed+unknown===0)return false;
    const status=unknown?'unknown':confirmed?'submitted':failed||!matched.length?'failed':'skipped';
    const result={opportunityId:opportunity.lead_id,name:opportunity.lead_name,status,productCount:confirmed,failedProducts:failed,
      unknownProducts:unknown,skippedProducts:skipped,message:message||(!matched.length?'未找到匹配的商品':skipped===matched.length?'已跳过重复商品':`${confirmed} 个商品`)};
    results.push(result);progress.processedOpportunities++;progress.currentCategoryProcessed++;
    if(confirmed)progress.successCount++;else if(status==='failed'||status==='unknown')progress.failedCount++;
    onLog(status==='submitted'?'success':status==='skipped'?'info':'warning',`机会 ${opportunity.lead_name}：${result.message}`);
    // Do not label an ambiguous write as a definitive local failure or overwrite a successful record with uncertainty.
    if(status!=='unknown'&&status!=='skipped')await saveRecord({opportunity_id:opportunity.lead_id,submit_time:Date.now(),
      product_count:confirmed,status:confirmed?'submitted':'failed',submit_result:{success_count:confirmed,failed_count:failed,message:result.message}});
    update();return !stopReason&&!stopped(shouldStop);
  }
  update();
  try{
    if(readSubmitCounts){
      try{beforeCounts=await readSubmitCounts();}
      catch(error){if(error.scopeChanged)throw error;onLog('warning','未读取到提报统计');}
      if(!await check())return {results,progress,stopped:true};
    }
    const products=await loadProducts();
    if(!await check())return {results,progress,stopped:true};
    const selected=new Set(selectedProductIds.map(id=>String(id).trim()).filter(Boolean));
    if(selectedIds.length){
      progress.currentCategoryTotal=selectedIds.length;
      for(const id of selectedIds){
        if(!await check())break;
        const opportunity=opportunities.find(item=>item.lead_id===id);
        if(!opportunity)continue;
        let candidates=products;
        if(selected.size){
          const category=String(opportunity.category_id||opportunity.level3_cate_name_key||'').replace(/^magellan_/,'');
          candidates=products.filter(product=>String(product.category_id)===category&&selected.has(String(product.product_id)));
          if(!candidates.length){
            onLog('warning',`机会 ${opportunity.lead_name} 对应类目下没有已选的商品，跳过`);
            continue;
          }
        }
        if(!await process(opportunity,candidates))break;
      }
    }else{
      const groups=groupOpportunityProducts(products);
      const available=selected.size?groups.map(group=>{
        const chosen=group.products.filter(product=>selected.has(String(product.product_id)));
        return {...group,products:chosen,productCount:chosen.length};
      }).filter(group=>group.productCount).sort((a,b)=>b.productCount-a.productCount):groups;
      if(selected.size){
        const matched=new Set(available.flatMap(group=>group.products.map(product=>String(product.product_id))));
        onLog('info',`已选择 ${selected.size} 个商品，只提报这些商品（分布在 ${available.length} 个类目）`);
        if(matched.size<selected.size)onLog('warning',`有 ${selected.size-matched.size} 个已选商品在当前商品数据里找不到（可能已删除或下架），跳过`);
        if(!available.length)onLog('warning','已选的商品都不在当前商品数据里，任务结束；请重新选择商品');
      }
      for(const group of available){
        if(!await check())break;
        const list=category=>readSubmissionOpportunityPages({category,opportunityType,limit:categoryLimit,listOpportunities,check,onLog});
        let candidates=await list({cate_id:Number(group.categoryId),level:group.leafLevel});
        if(!await check())break;
        if(!candidates.length&&group.secondCategoryId){
          const category=nativeCategories.find(item=>String(item.id)===String(group.categoryId));
          if(category&&Number(category.parent_id)){
            candidates=await list({cate_id:Number(category.parent_id),level:category.level-1});
            if(!await check())break;
          }
        }
        Object.assign(progress,{currentCategory:group.categoryId,currentCategoryName:group.categoryName,
          currentCategoryProcessed:0,currentCategoryTotal:candidates.length,currentCategoryProductCount:group.productCount});
        progress.totalOpportunities+=candidates.length;update();
        for(const opportunity of candidates)if(!await process(opportunity,group.products))break;
        if(stopReason||stopped(shouldStop))break;
      }
    }
  }finally{progress.isRunning=false;update();}
  if(readSubmitCounts&&beforeCounts&&await check()){
    try{
      const after=await readSubmitCounts();
      if(await check()&&after)statusDiff={passedDiff:after.passed_count-beforeCounts.passed_count,pendingDiff:after.pending_count-beforeCounts.pending_count};
    }catch(error){if(error.scopeChanged)throw error;onLog('warning','未读取到提报统计');}
  }
  return {results,progress,stopped:!!stopReason||stopped(shouldStop),stopReason,pending,statusDiff};
}

export function renderOpportunityActions({selectedCount=0,selectedProductCount=0,skipRepeat=true,submissionRunning=false,collectionRunning=false,pending=false}={}){
  const button=(label,action,extra='')=>`<button type="button" data-op-action="${action}" ${extra}>${esc(label)}</button>`;
  return `<label class="check"><input type="checkbox" data-op-skip-repeat ${skipRepeat?'checked':''}>不重复提报</label>
    ${button(selectedProductCount?`选择商品（${selectedProductCount}）`:'选择商品','choose-products',submissionRunning||collectionRunning?'disabled':'')}
    ${selectedProductCount?button('清空已选商品','clear-products',submissionRunning||collectionRunning?'disabled':''):''}
    ${submissionRunning?button('结束提报','stop-submit','class="primary"'):button(selectedProductCount?`提报已选商品 (${selectedProductCount})`:selectedCount?`提报选中商机 (${selectedCount})`:'一键提报全店商品','submit',`class="primary" ${pending||collectionRunning?'disabled':''}`)}
    ${collectionRunning?button('停止采集','stop-collect'):`<details class="opportunity-collect-menu"><summary ${submissionRunning?'aria-disabled="true" tabindex="-1"':''}>批量采集</summary><div class="opportunity-collect-options actions">${button('采集国内货源 (1688)','collect-1688',submissionRunning?'disabled':'')}${button('采集亚马逊货源 (Amazon)','collect-amazon',submissionRunning?'disabled':'')}</div></details>`}
    ${button('提报记录','records','disabled title="本机记录近 7 天的提报结果，暂不支持云端历史查询"')}
    ${pending?button('已在商家后台核对','acknowledge'):''}`;
}
export function bindOpportunityActions(host,{onSubmit,onStopSubmission,onCollect,onStopCollection,onSkipRepeat,onAcknowledge,onChooseProducts,onClearProducts,onError=()=>{}}){
  const controller=new AbortController();
  host.addEventListener('change',event=>{if(event.target.matches('[data-op-skip-repeat]'))Promise.resolve(onSkipRepeat?.(event.target.checked)).catch(onError);},{signal:controller.signal});
  host.addEventListener('click',event=>{
    if(event.target.closest('summary[aria-disabled="true"]')){event.preventDefault();return;}
    const target=event.target.closest('[data-op-action]');if(!target||!host.contains(target)||target.disabled)return;
    const action=target.dataset.opAction;
    const handler=action==='choose-products'?onChooseProducts:action==='clear-products'?onClearProducts:
      action==='submit'?onSubmit:action==='stop-submit'?onStopSubmission:action==='stop-collect'?onStopCollection:
      action==='acknowledge'?onAcknowledge:action.startsWith('collect-')?()=>onCollect?.(action.slice(8)):null;
    if(handler){event.preventDefault();Promise.resolve().then(handler).catch(onError);}
  },{signal:controller.signal});
  return ()=>controller.abort();
}

export const AMAZON_STYLESNAP_PAGE='https://www.amazon.com/shopthelook';
export const AMAZON_STYLESNAP_UPLOAD='https://www.amazon.com/stylesnap/upload';
const domesticSearchBase='https://www.temaishuju.com/api/v1/union/search-image/1688-kuajing';
const price=text=>{const match=text?.match(/[\d.,]+/);return match?parseFloat(match[0].replace(/,/g,'')):0;};

// amazonImageSearchUtil__background__bHBj4:31–58.
export function normalizeAmazonCollectionProducts(items,maxResults){
  return items.slice(0,maxResults).map(item=>({product_id:item.asin,product_name:item.title||'',
    product_images:item.imageUrl?[item.imageUrl]:[],product_link:`https://www.amazon.com/dp/${item.asin}`,
    min_price:price(item.price),max_price:price(item.listPrice||item.price),shop_name:item.byLine||'',shop_id:'',sales_count:0,
    rating:item.averageOverallRating||0,review_count:parseInt(item.totalReviewCount?.replace(/,/g,'')||'0'),asin:item.asin,
    gl_product_group:item.glProductGroup,availability:item.availability,is_prime_eligible:item.isEligibleForPrimeShipping,
    color_swatches:item.colorSwatches,twister_variations:item.twisterVariations}));
}
// productCollection__background__3XrQV:80–99.
export function normalizeDomesticCollectionProducts(items,maxResults){
  return items.slice(0,maxResults).map(item=>({product_id:String(item.offerId||''),product_name:item.subject||item.subjectTrans||'',
    product_images:item.imageUrl?[item.imageUrl]:[],product_link:item.promotionURL||'',min_price:Number(item.priceInfo?.price||0),
    max_price:Number(item.priceInfo?.consignPrice||item.priceInfo?.price||0),shop_name:'',shop_id:'',sales_count:Number(item.monthSold||0),
    rating:item.tradeScore?Number(item.tradeScore):0,review_count:0,top_category_id:item.topCategoryId,second_category_id:item.secondCategoryId,
    min_order_quantity:item.minOrderQuantity,repurchase_rate:item.repurchaseRate,is_one_sale:item.isOnePsale,
    seller_identities:item.sellerIdentities,offer_identities:item.offerIdentities}));
}
async function imageBlob(imageUrl,fetchImpl,signal){
  const response=await fetchImpl(imageUrl,{mode:'cors',signal});
  if(!response.ok)throw new Error(`下载图片失败（HTTP ${response.status}）`);
  return response.blob();
}
async function uploadBase64(imageUrl,{fetchImpl,signal}){
  // backgroundMethods__background__1C5sJ:115–142: JPEG 0.8, width-only 1920 scaling, raw base64.
  const bitmap=await createImageBitmap(await imageBlob(imageUrl,fetchImpl,signal));
  let width=bitmap.width,height=bitmap.height;
  if(width>1920){height=Math.round(height*1920/width);width=1920;}
  try{
    const canvas=new OffscreenCanvas(width,height),context=canvas.getContext('2d');
    if(!context)throw new Error('无法获取 Canvas 上下文');
    context.drawImage(bitmap,0,0,width,height);
    const data=new Uint8Array(await (await canvas.convertToBlob({type:'image/jpeg',quality:0.8})).arrayBuffer());
    let binary='';for(const byte of data)binary+=String.fromCharCode(byte);
    return btoa(binary).replace(/\s/g,'');
  }finally{bitmap.close?.();}
}
async function jsonResponse(response,label){
  if(!response.ok)throw new Error(`${label}失败（HTTP ${response.status}）`);
  return response.json();
}

// Public third-party requests, intended for the background bridge with its existing URL/merchant checks.
export async function searchDomesticCollectionProductsRaw({imageUrl,maxResults=1,uploadConfirmed},{fetchImpl=globalThis.fetch,signal,imageToBase64=uploadBase64}={}){
  if(uploadConfirmed!==true)throw new Error('尚未确认将商品主图上传至第三方 www.temaishuju.com，未发送图片。');
  const base64=await imageToBase64(imageUrl,{fetchImpl,signal});
  const headers={'Content-Type':'application/x-www-form-urlencoded'};
  const uploaded=await jsonResponse(await fetchImpl(`${domesticSearchBase}/upload-image`,{method:'POST',headers,
    body:`base64=${encodeURIComponent(base64)}`,signal}),'上传图片');
  if(!uploaded.data?.imageId)throw new Error('上传图片失败');
  const data=await jsonResponse(await fetchImpl(domesticSearchBase,{method:'POST',headers,
    body:`imageId=${uploaded.data.imageId}&page=1&size=${Math.max(maxResults,50)}`,signal}),'以图搜图');
  return data?.data?.list||[];
}
export async function searchOpportunityCollection({platform,imageUrl,maxResults=1,uploadConfirmed},{fetchImpl=globalThis.fetch,signal,imageToBase64=uploadBase64}={}){
  if(platform==='amazon'){
    const response=await fetchImpl(AMAZON_STYLESNAP_PAGE,{signal});
    if(!response.ok)throw new Error(`获取 StyleSnap Token 失败（HTTP ${response.status}）`);
    const html=await response.text(),token=html.match(/<input[^>]*name=['"]stylesnap['"][^>]*value=['"]([^'"]+)['"][^>]*>/i)?.[1];
    if(!token)throw new Error('获取 StyleSnap Token 失败');
    const encoded=encodeURIComponent(token),form=new FormData();
    form.append('explore-looks.jpg',await imageBlob(imageUrl,fetchImpl,signal),'explore-looks.jpg');
    form.append('token',encoded);
    const data=await jsonResponse(await fetchImpl(`${AMAZON_STYLESNAP_UPLOAD}?stylesnapToken=${encoded}`,{method:'POST',body:form,signal}),'亚马逊以图搜图');
    return normalizeAmazonCollectionProducts(data?.searchResults?.[0]?.bbxAsinMetadataList||[],maxResults);
  }
  if(platform==='1688'){
    return normalizeDomesticCollectionProducts(await searchDomesticCollectionProductsRaw({imageUrl,maxResults,uploadConfirmed},{fetchImpl,signal,imageToBase64}),maxResults);
  }
  throw new Error('无法识别采集货源。');
}

export function opportunityCollectionRecords(platform,opportunity,products,{now=Date.now(),id=()=>crypto.randomUUID()}={}){
  return products.map(product=>({id:`${platform==='amazon'?'amazon_':''}collect_${now}_${id()}`,
    product_id:product.product_id||product.asin||'',product_name:product.product_name||'',
    product_images:product.product_images||[opportunity.pic_url?.[0]],product_link:product.product_link||'',
    min_price:product.min_price||0,max_price:product.max_price||0,shop_name:product.shop_name||'',shop_id:product.shop_id||'',
    sales_count:product.sales_count||0,rating:product.rating||0,review_count:product.review_count||0,
    platform,country:platform==='amazon'?'US':'CN',collection_status:'success',collection_time:now,
    source_opportunity_id:opportunity.lead_id,sync_to_miaoshou:false,created_at:now,updated_at:now}));
}
export async function collectOpportunityProducts({scope,platform,opportunity,maxResults=1},
  {search=searchOpportunityCollection,saveRecords,assertCurrent=()=>{},shouldStop=()=>false}={}){
  if(!opportunity.pic_url?.[0])return {success:false,productCount:0,message:'商机缺少图片'};
  await assertCurrent();if(stopped(shouldStop))return {success:false,productCount:0,stopped:true};
  const products=await search({platform,imageUrl:opportunity.pic_url[0],maxResults});
  await assertCurrent();if(stopped(shouldStop))return {success:false,productCount:0,stopped:true};
  if(!products.length)return {success:false,productCount:0,message:'未找到相关商品'};
  const records=opportunityCollectionRecords(platform,opportunity,products);
  const write=saveRecords??(async(scope,records)=>(await import('./collection-workspace.js')).addCollectionRecords(scope,records));
  await write(scope,records);
  return {success:true,productCount:records.length,records};
}

export async function runOpportunityCollection({scope,platform,total,keyword='',categoryInfos=[],opportunityType,maxResults=1,
  collectedIds=new Set()}={},dependencies){
  const {listOpportunities,search,saveRecords,assertCurrent=()=>{},shouldStop=()=>false,onProgress=()=>{},
    onCollected=()=>{},wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}=dependencies;
  const progress={isRunning:true,total,current:0,success:0,failed:0,totalProducts:0,currentOpportunityName:''},results=[];
  const update=()=>onProgress({...progress});
  update();
  try{
    // Use the source's 100-row batch read consistently; the visible list page size must not truncate collection coverage.
    for(let page=1;page<=Math.ceil(total/100);page++){
      if(stopped(shouldStop))break;
      await assertCurrent();
      const opportunities=itemsFrom(await listOpportunities({page,pageSize:100,keyword,categoryInfos,opportunityType}));
      await assertCurrent();await wait(500);
      let next=0;
      async function worker(){
        while(next<opportunities.length&&!stopped(shouldStop)){
          const opportunity=opportunities[next++];
          if(collectedIds.has(opportunity.lead_id)){progress.current++;update();continue;}
          progress.currentOpportunityName=opportunity.lead_name;update();
          let result;
          try{result=await collectOpportunityProducts({scope,platform,opportunity,maxResults},{search,saveRecords,assertCurrent,shouldStop});}
          catch(error){if(error.scopeChanged)throw error;result={success:false,productCount:0,message:error.message};}
          if(result.stopped)break;
          results.push({opportunityId:opportunity.lead_id,...result});progress.current++;
          if(result.success){progress.success++;progress.totalProducts+=result.productCount;collectedIds.add(opportunity.lead_id);await onCollected(opportunity.lead_id,platform,result.records);}
          else progress.failed++;
          update();
        }
      }
      await Promise.all(Array.from({length:Math.min(5,opportunities.length)},worker));
    }
  }finally{progress.isRunning=false;update();}
  return {progress,results,stopped:stopped(shouldStop)};
}
