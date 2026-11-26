/** Aurora v3.2.2 opportunity read contracts. No fetch/storage/UI side effects.
 * Source references, stricter input guards and pending dependencies:
 * notes/opportunity-adapter.md.
 */
export const OPPORTUNITY_LIST_PATH = '/v1/product/oc/seller_product_opportunity/seller/lead/list';
export const OPPORTUNITIES_PAGE_SIZE = 100;
export const OPPORTUNITY_PAGE_SIZE_OPTIONS = Object.freeze([20, 50, 100]);

// The original uses exact equality for val. Never infer a type from its label.
export function resolveOpportunityType(globalConfig, opportunityType) {
  const list = globalConfig?.op?.list;
  return Array.isArray(list)?list.find(item => item?.val === opportunityType):undefined;
}

export function buildOpportunityListRequest({page = 1, pageSize = OPPORTUNITIES_PAGE_SIZE,
  opportunityType, categoryInfos, keyword} = {}, globalConfig) {
  if (!Number.isSafeInteger(page) || page < 1) throw new Error('商机页码必须为正整数。');
  if (!Number.isSafeInteger(pageSize)||pageSize<1) throw new Error('商机每页数量必须为正整数。');
  if (keyword != null && typeof keyword !== 'string') throw new Error('商机关键词必须为文本。');
  if (categoryInfos != null && !Array.isArray(categoryInfos)) throw new Error('商机类目必须为已转换的 category_infos 数组。');
  const type = resolveOpportunityType(globalConfig, opportunityType);
  if (type?.extraGet != null && (typeof type.extraGet !== 'object' || Array.isArray(type.extraGet))) {
    throw new Error('商机类型请求配置格式异常。');
  }
  const body = {use_like: false, sort_field: 1, page_number: page,
    page_size: pageSize, traffic_source: 'seller_organic'};
  if (keyword && keyword !== 'null') body.search_text = keyword;
  if (categoryInfos?.length) body.category_infos = structuredClone(categoryInfos);
  // Source order matters: region configuration is applied after search/pagination.
  Object.assign(body, structuredClone(type?.extraGet || {}));
  return {path: OPPORTUNITY_LIST_PATH, method: 'POST', body};
}

// Matches convertSEAOpportunityData, including the original compatibility defaults.
// Defaults such as clue_gmv_30d: 0 are NOT evidence of measured store metrics.
export function convertSEAOpportunityData(items) {
  return items.map(item => ({
    ...item,
    category_id: item.level3_cate_name_key || item.level2_cate_name_key || item.level1_cate_name_key || '',
    category_path: [item.level1_cate_name, item.level2_cate_name, item.level3_cate_name].filter(Boolean).join(' > '),
    clue_leaf_category_id: item.level3_cate_name_key || '',
    suggested_price_range: {
      min: 100 * parseFloat(item.recommend_price_low || '0'),
      max: 100 * parseFloat(item.recommend_price_high || '0')
    },
    clue_gmv_30d: 0,
    clue_order_30d_cnt: parseInt(item.order || '0'),
    expire_time: 0,
    search_volume: item.search_volume,
    l30d_sales_volume: item.l30d_sales_volume,
    recruit_time: 0,
    region_list: [],
    clue_valid_status: 1,
    online_product_30d: parseInt((item.online_products || '0').replace(/,/g, '')),
    supplier_collect: item.collect || false,
    opportunity_type: item.opportunity_type,
    clue_tag_info_list: (item.lead_tag || []).map(tag => ({
      tag_code: tag.tag_code, tag_name: tag.desc, desc: tag.explain || '',
      business_type_list: [], clue_type_list: [], desc_starling_key: '',
      staling_key: '', support_region: [], tag_type: 0, visible_tabs: []
    }))
  }));
}

export function opportunityColumns(typeConfig, items = []) {
  const type2 = Number(typeConfig?.extraGet?.opportunity_type ?? items[0]?.opportunity_type) === 2;
  return ['商品信息', ...(type2 ? ['搜索次数', '在售商品'] : []), '指标数据', '已采集平台', '采集同款'];
}

export function parseOpportunityCategories(payload) {
  checkBusinessCode(payload,'商机类目');
  if(!Array.isArray(payload.categories))throw new Error('商机类目的返回格式与预期不符。');
  const index=new Map(payload.categories.map(item=>[String(item?.id),item]));
  const categories=[];
  for(const [id,item] of index){
    if(!/^\d+$/.test(id)||!Number.isSafeInteger(Number(id))||Number(id)<=0||typeof item?.name!=='string'||!item.name.trim())continue;
    const path=[id],names=[item.name];
    let parent=String(item.parent_id??'');
    while(parent&&parent!=='0'&&path.length<4){
      const category=index.get(parent);
      if(!category||path.includes(parent)||typeof category.name!=='string')break;
      path.unshift(parent);
      names.unshift(category.name);
      parent=String(category.parent_id??'');
    }
    if(path.length<=3&&(!parent||parent==='0'))categories.push({id,path,label:names.join(' / '),level:path.length});
  }
  return categories;
}

// Opportunity search uses the parent strategy. Product search uses Arco's default leaf strategy.
export function opportunityCategorySelection(categories, values, change, {strategy='parent'}={}) {
  const byId=new Map(categories.map(item=>[item.id,item]));
  const children=new Map();
  for(const item of categories){
    const parent=item.path.at(-2);
    if(!children.has(parent))children.set(parent,[]);
    children.get(parent).push(item);
  }
  const leaves=new Map();
  for(const item of categories){
    if(children.has(item.id))continue;
    for(const id of item.path){
      if(!leaves.has(id))leaves.set(id,[]);
      leaves.get(id).push(item.id);
    }
  }
  const selected=new Set(values.flatMap(item=>leaves.get(String(item.cate_id))||[]));
  if(change){
    for(const id of leaves.get(change.id)||[]){
      if(change.checked)selected.add(id);
      else selected.delete(id);
    }
  }
  const marks=new Map();
  for(const [id,branch] of leaves){
    const count=branch.filter(leaf=>selected.has(leaf)).length;
    marks.set(id,count===branch.length?'checked':count?'partial':'');
  }
  if(!change)return marks;
  const next=values.filter(item=>!byId.has(String(item.cate_id)));
  for(const item of categories){
    const included=strategy==='child'?!children.has(item.id):!item.path.slice(0,-1).some(id=>marks.get(id)==='checked');
    if(marks.get(item.id)==='checked'&&included){
      next.push({cate_id:Number(item.id),level:item.level});
    }
  }
  return next;
}

export function sortOpportunityRows(rows,key,direction){
  if(!['search_volume','online_products'].includes(key))return rows;
  const number=value=>{
    const parsed=Number.parseFloat(String(value??'').replaceAll(',',''));
    return Number.isFinite(parsed)?parsed:0;
  };
  return [...rows].sort((a,b)=>(number(a[key])-number(b[key]))*(direction==='asc'?1:-1));
}

export function opportunityCsv(items,typeConfig){
  const type2=opportunityColumns(typeConfig,items).includes('搜索次数');
  const headers=['商机ID','商机名称','类目',...(type2?['搜索次数','搜索比例','在售商品','在线商品增长比例']:['搜索']),'30天销量','提报状态'];
  const rows=items.map(row=>[row.lead_id,row.lead_name,row.category_path,
    ...(type2?[row.search_volume,row.search_volume_ring_ratio,row.online_products,row.online_products_ring_ratio]:[row.search_volume]),
    row.l30d_sales_volume,row.submit_status==='submitted'?'已提报':'未提报']);
  const quote=value=>{
    const text=String(value??'');
    const safe=/^[\s]*[=+\-@]/.test(text)&&!/^[-+]?(?:\d[\d,]*\.?\d*|\.\d+)%?$/.test(text)?"'"+text:text;
    return '"'+safe.replaceAll('"','""')+'"';
  };
  return '\ufeff'+[headers,...rows].map(row=>row.map(quote).join(',')).join('\r\n');
}

// Takes the TikTok payload itself, NOT the outer extension message {code, data}.
export function readOpportunityListPayload(payload, {deduplicate = true} = {}) {
  checkBusinessCode(payload,'商机');
  const rawTotal = payload.total_product_count;
  const total = typeof rawTotal === 'string' && /^\d+$/.test(rawTotal) ? Number(rawTotal) : rawTotal;
  if (!Array.isArray(payload.data)) {
    if (payload.data == null && payload.message === 'success' && (rawTotal == null || total === 0)) {
      return {opportunities: [], total: 0, receivedCount: 0};
    }
    const shape = payload.data === undefined ? '缺少 data' : `data 为 ${payload.data === null ? 'null' : typeof payload.data}`;
    throw new Error(`商机接口返回的列表格式与预期不符（${shape}）。`);
  }
  for (const row of payload.data) {
    const id = row?.lead_id;
    if (!row || typeof row !== 'object' || Array.isArray(row) ||
        !(typeof id === 'string' && id.trim() || typeof id === 'number' && Number.isSafeInteger(id))) {
      throw new Error('商机 ID 缺失或精度已丢失，请核对原始响应。');
    }
  }
  const converted = convertSEAOpportunityData(payload.data);
  const summary={total:Number.isSafeInteger(total)&&total>=0?total:null,receivedCount:payload.data.length};
  if(!deduplicate)return {opportunities:converted,...summary};
  const seen = new Set();
  const opportunities = converted.filter(item => {
    if (seen.has(item.lead_id)) return false;
    seen.add(item.lead_id); return true;
  });
  return {opportunities,...summary};
}

function businessCodes(payload) {
  return [payload?.code,payload?.data?.code,payload?.base_resp?.code].map(businessCode);
}

export function opportunityVerificationRequired(payload,headers) {
  const codes=businessCodes(payload);
  return Boolean(headers?.get('bdturing-verify')||headers?.get('x-vc-bdturing-parameters'))||
    codes.includes(10000)&&codes.every(code=>code===null||code===0||code===10000);
}

function checkBusinessCode(payload,label){
  if (opportunityVerificationRequired(payload)) {
    throw new Error('商家后台要求人工验证（错误码 10000）。请在商家页面完成验证后点击重试。');
  }
  const codes=businessCodes(payload);
  const errorCode = codes.find(code=>code!==null&&code!==0&&code!==10000);
  if (errorCode!==undefined) throw Object.assign(new Error(`TikTok Shop 拒绝读取${label}（错误码 ${errorCode}）。请确认商家原生列表能正常加载。`),{businessRejected:true});
  if (codes[0]!==0) throw new Error(`${label}接口缺少有效的状态码，请确认商家原生列表能正常加载。`);
}

function businessCode(value) {
  if (typeof value!=='number'&&(typeof value!=='string'||!value.trim())) return null;
  const code=Number(value);
  return Number.isSafeInteger(code)?code:null;
}
