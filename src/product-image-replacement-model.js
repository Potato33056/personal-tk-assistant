// Aurora v3.3.2 product edit request (ggGXL), shared by image and title writes.
import {parseSellerJson} from './seller-json.js';
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value),list=value=>Array.isArray(value)?value:[];
const clone=value=>JSON.parse(JSON.stringify(value)),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pick=(value,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(value,key)&&value[key]!==undefined).map(key=>[key,clone(value[key])]));
const other=(value,keys)=>Object.fromEntries(Object.entries(value).filter(([key,entry])=>!keys.has(key)&&entry!==undefined).map(([key,entry])=>[key,clone(entry)]));
const differs=(value,normal)=>value!=null&&value!==normal;
const populated=value=>Array.isArray(value)?value.length>0:object(value)?Object.values(value).some(populated):value!=null&&value!==''&&value!==false&&value!==0;
const requireImage=(condition,message)=>{if(!condition)throw new Error('无法修改商品图片：'+message);};
const id=(value,label)=>{requireImage(typeof value==='string'&&/^\d+$/.test(value)&&/[1-9]/.test(value),label+' 缺失或不是字符串 ID，请重新读取完整商品');return value;};
const component=(value,label)=>{requireImage(typeof value==='string',label+' 组件数据格式无效');try{return parseSellerJson(value);}catch{throw new Error('无法修改商品图片：'+label+' 组件不是有效 JSON');}};
const productFields=new Set(`audit_status brand categories category_source combo_product_info combo_version
description global_product_id has_epr_task hazmat images is_auction_product is_back_order is_cod_open
is_free_shipping is_not_for_sale is_open_sku_weight_and_dimension is_pop_new_version is_pre_order_open
is_second_hand is_subscribe is_support_save_draft is_tax_calculated is_with_default_sku model
package_dimension_unit package_dimension_v2 package_height package_length package_weight package_width
packing_list product_discount_promotion product_id product_name product_properties product_status
product_status_view product_warehouse_status sale_platform_products sale_price_ranges sale_properties
sale_regions sale_type shipping_insurance_type showcase_bind_count size_chart_image size_chart_type
skus submit_sale_platforms support_list_price support_minimum_order suspend_reason video warehouse
warranty_period warranty_policy logistics_services product_locale_info comp_submit_data is_in_audit
is_readonly is_read_only readonly`.split(/\s+/));
const skuFields=new Set(`base_price combo_relation_edit_block_reasons combo_sku_info create_time fulfillment_info
global_sku_id id ns_pid package_dimension_unit package_dimension_v2 pre_order_ship_day pre_order_status
pre_release_order_forbid_edit properties quantities region_prices seller_sku sku_dimension
sku_effect_promotions sku_low_stock sku_package_weight sku_sold_out_detail sku_status_info sku_unit_count
sku_warehouse_status purchase_order_quantity_limit fees`.split(/\s+/));
export function parseProductEditIdentity(value){if(typeof value!=='string'||!value.trim())return null;const parts=value.trim().toUpperCase().split('.'),index=parts.findIndex(part=>part==='CB'||part==='LOCAL');
  return index<0?null:{region:/^[A-Z]{2,3}$/.test(parts[index-1]||'')?parts[index-1]:'',shopType:parts[index]};}
function imageData(image){requireImage(object(image)&&typeof image.uri==='string'&&image.uri.trim(),'图片 URI 缺失');const url=list(image.url_list)[0];return {...(typeof url==='string'&&url?{url_list:[url]}:{}),...pick(image,['uri','width','height'])};}
function snapshot(productInput,schemaInput){
  requireImage(object(productInput),'完整商品数据缺失');if(Object.hasOwn(productInput,'code'))requireImage(productInput.code===0,'商品详情请求未成功');
  const product=productInput.data?.product??productInput.product??productInput;requireImage(object(product),'完整商品数据格式无效');const productId=id(product.product_id,'商品');
  requireImage(object(schemaInput),'编辑表单数据缺失');if(Object.hasOwn(schemaInput,'code'))requireImage(schemaInput.code===0,'编辑表单请求未成功');
  const schema=object(schemaInput.data)&&(schemaInput.data.components||schemaInput.data.schema_context)?schemaInput.data:schemaInput,context=schema.schema_context;
  requireImage(object(context)&&context.product_id===productId,'编辑表单与商品 ID 不一致，请重新读取商品');requireImage(context.get_audit_version!==true,'不能覆盖已有审核稿，请等待审核完成');
  const regions=list(product.sale_regions).map(value=>String(value).toUpperCase()),identity=parseProductEditIdentity(context.extra?.identity),saleRegion=regions[0]||'';
  requireImage(regions.length<=1,'该商品同时在 '+regions.join('/')+' 多个地区销售，插件暂不支持，请在商家后台编辑');
  requireImage(!Array.isArray(context.product_type_list)||!context.product_type_list.length||context.product_type_list.includes('ProductType_Normal'),'暂不支持该商品类型，请在商家后台编辑');
  requireImage(!product.is_in_audit&&!differs(product.audit_status,3),'商品正在审核或审核状态异常，请处理已有审核稿后重试');requireImage(!product.readonly&&!product.is_readonly&&!product.is_read_only,'商品当前为只读状态');
  requireImage(!differs(product.product_status,4)&&!differs(product.product_status_view?.product_main_status,1)&&!differs(product.product_status_view?.product_display_status,1),'目前仅支持正常在售商品，请在商家后台处理当前商品状态');
  for(const platform of list(product.sale_platform_products)){
    const name=platform?.sale_platform===0?'TikTok Shop ':platform?.sale_platform===1?'Tokopedia ':'';
    requireImage(!platform?.is_in_audit&&!differs(platform?.audit_status,3)&&!differs(platform?.product_status,4),name+'销售平台存在审核稿或商品状态异常，请在商家后台处理后重试');
  }
  for(const key of ['is_auction_product','is_back_order','is_pre_order_open','is_second_hand','is_subscribe','is_not_for_sale'])requireImage(!differs(product[key],false),'暂不支持 '+key+' 商品，请在商家后台编辑');
  requireImage(!differs(product.hazmat?.is_hazmat,false),'暂不支持危险品');
  requireImage(!differs(product.product_warehouse_status,0),'暂不支持特殊仓储商品');
  const combo=product.combo_product_info?.combo_product_reverse_info;requireImage(![combo?.is_in_combo,combo?.is_in_merged_product,combo?.is_main_sub_product].some(value=>differs(value,false)),'暂不支持组合、套装或合并商品');
  const leaves=list(product.categories).filter(value=>object(value)&&value.is_leaf);requireImage(leaves.length<=1&&(!leaves.length||context.category_id==null||String(leaves[0].id)===String(context.category_id)),'详情与编辑表单类目不一致');
  const categoryId=leaves[0]?.id??context.category_id??undefined;
  const components=list(schema.components).filter(object);
  const title=components.find(value=>value.id==='title_comp');if(typeof title?.value==='string'&&typeof product.product_name==='string')requireImage(component(title.value,'标题')===product.product_name,'详情与编辑表单标题不一致，请重新读取商品');
  const selling=components.find(value=>value.id==='selling_method'),sellingValue=typeof selling?.value==='string'?component(selling.value,'销售方式'):undefined;requireImage(sellingValue?.id==null||sellingValue.id==='FixedPrice','目前仅支持固定价格商品');
  requireImage(!differs(product.sale_type,1)||product.sale_type===0&&sellingValue?.id==='FixedPrice','暂不支持特殊销售商品');
  const property=components.find(value=>value.id==='product_property_normal'),propertyValue=typeof property?.value==='string'?component(property.value,'商品属性'):undefined;
  requireImage(propertyValue==null||object(propertyValue),'商品属性组件数据格式无效');
  const propertyMap=object(propertyValue)?{...propertyValue}:null;
  if(propertyMap)for(const field of components){
    if(typeof field.id!=='string'||field.id==='product_property_normal'||!field.id.startsWith('product_property_'))continue;
    let supplemental=field.value;
    if(typeof supplemental==='string')try{supplemental=parseSellerJson(supplemental);}catch{continue;}
    if(!object(supplemental))continue;
    for(const [key,value] of Object.entries(supplemental)){
      if(key!=='__proto__'&&!(Array.isArray(propertyMap[key])&&propertyMap[key].length))propertyMap[key]=value;
    }
  }
  const properties=list(product.product_properties).filter(value=>object(value)&&value.id!=null&&value.id!==''&&Array.isArray(value.values)&&value.values.length);
  const signatures=values=>list(values).filter(object).map(value=>[String(value.id??''),!!value.is_custom,value.is_custom?value.name??null:null]).sort(([a],[b])=>a.localeCompare(b));
  if(propertyMap&&Array.isArray(product.product_properties)){requireImage(same(properties.map(value=>String(value.id)).sort(),Object.keys(propertyMap).filter(key=>Array.isArray(propertyMap[key])&&propertyMap[key].length).sort()),'详情与表单属性不一致，请重新读取商品');
    for(const property of properties)requireImage(same(signatures(property.values),signatures(propertyMap[property.id])),'商品属性 '+property.id+' 已变化，请重新读取商品');}
  requireImage(Array.isArray(product.images)&&product.images.length>0,'主图缺失，请读取完整商品');
  return {product,schema,context,productId,region:saleRegion||identity?.region||'',saleRegion,identity,categoryId,components,title,propertyMap,properties};
}
export function assertProductImageEditable(product,schema){const data=snapshot(product,schema);return {productId:data.productId,region:data.region,shopType:data.identity?.shopType??null,mainImageCount:data.product.images.length};}
export function buildProductImageEditRequest(productInput,schemaInput,changes){
  requireImage(Array.isArray(changes)&&changes.length>0,'没有需要修改的内容');
  return buildProductEditRequest(productInput,schemaInput,changes);
}
export function buildProductEditRequest(productInput,schemaInput,changes,productName){
  const {product,context,productId,saleRegion,categoryId,components,title,propertyMap,properties}=snapshot(productInput,schemaInput);
  const editTitle=typeof productName==='string';
  if(editTitle){
    requireImage(productName.trim()&&productName.length<=255,'标题不能为空或超过 255 个字符');
    const control=title?.control;
    requireImage(control?.is_disabled!==true&&control?.is_support!==false&&control?.is_hidden!==true&&!control?.readonly&&!control?.is_read_only,'商品标题当前不可编辑');
    for(const {rule_type:type,rule_value:limit} of list(title?.rules)){
      if(type==='MIN_LENGTH')requireImage(productName.length>=Number(limit),`标题不能少于 ${limit} 个字符`);
      if(type==='MAX_LENGTH')requireImage(productName.length<=Number(limit),`标题不能超过 ${limit} 个字符`);
    }
  }
  const targets=new Set(),saleChanges=new Map(),images=product.images.map(imageData);let description=product.description;
  for(const change of changes){
    requireImage(object(change)&&['main','sale','detail'].includes(change.kind)&&['replace','append'].includes(change.mode),'图片替换参数无效');const asset=change.image;
    requireImage(object(asset)&&typeof asset.uri==='string'&&asset.uri.trim(),'新图片缺少 TikTok 图片 URI');requireImage(typeof asset.url==='string'&&/^https:\/\//.test(asset.url),'新图片缺少 TikTok 图片地址');
    requireImage(Number.isInteger(asset.width)&&asset.width>0&&Number.isInteger(asset.height)&&asset.height>0,'新图片尺寸缺失');const image={url_list:[asset.url],uri:asset.uri,width:asset.width,height:asset.height};
    const key=change.mode==='append'?'append:'+targets.size:change.kind+':'+(change.kind==='main'?change.index:change.imageId);requireImage(!targets.has(key),'同一位置只能替换一次');targets.add(key);
    if(change.kind==='main'){
      if(change.mode==='append'){images.push(image);continue;}
      const index=change.imageId&&product.images[change.index]?.uri!==change.imageId?product.images.findIndex(value=>value?.uri===change.imageId):change.index;
      requireImage(Number.isInteger(index)&&index>=0&&index<images.length,change.imageId?'商品主图已变化，请重新读取商品':'目标主图序号不存在，请重新读取商品');images[index]=image;
    }else if(change.kind==='sale'){requireImage(change.mode==='replace'&&typeof change.imageId==='string'&&change.imageId.trim(),'规格图替换需要原图 URI');saleChanges.set(change.imageId,image);
    }else{
      requireImage(change.mode==='replace'&&typeof change.imageId==='string'&&/^https?:\/\//.test(change.imageId),'详情图替换需要原图地址');requireImage(typeof description==='string','商品描述缺失，无法替换详情图');
      const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),urls=[...new Set([change.imageId,change.imageId.replace(/&/g,'&amp;')])];
      const regex=new RegExp('(<img\\b[^>]*?\\bsrc\\s*=\\s*)(["\']?)('+urls.map(escape).join('|')+')\\2','gi');let hits=0;
      description=description.replace(regex,(_match,before,quote)=>{hits++;return before+quote+image.url_list[0]+quote;});requireImage(hits>0,'详情图已变化，请重新读取商品');
    }
  }
  const warehouseId=product.warehouse?.warehouse_id??undefined;
  const stocks=list(product.skus).flatMap(sku=>list(sku?.quantities)).filter(object);
  const warehouseSource=warehouseId==null?undefined:stocks.find(stock=>stock.warehouse_id!=null&&String(stock.warehouse_id)===String(warehouseId))?.warehouse?.warehouse_source;
  const primaryWarehouse=warehouseSource===2?stocks.find(stock=>stock.warehouse_id!=null&&stock.warehouse?.warehouse_source===1)?.warehouse_id??warehouseId:warehouseId;
  const skuDimensions=[true,1,'true'].includes(product.is_open_sku_weight_and_dimension);
  const brandId=product.brand===null?'0':product.brand?.id??undefined;
  const saleProperties=list(product.sale_properties).map(property=>{requireImage(object(property),'规格数据格式无效');id(property.id,'规格');
    return {...pick(property,['id','global_id','has_image','is_custom']),text:property.name,values:list(property.values).map(value=>{requireImage(object(value),'规格值数据格式无效');id(value.id,'规格值');
      const replacement=object(value.image)&&typeof value.image.uri==='string'?saleChanges.get(value.image.uri):undefined;if(replacement)saleChanges.delete(value.image.uri);
      return {...pick(value,['id','name','is_custom']),global_value_id:value.global_id,...(replacement?{image:replacement}:object(value.image)?{image:imageData(value.image)}:{})};})};});
  requireImage(saleChanges.size===0,'规格图片已变化，请重新读取商品');requireImage(new Set(saleProperties.map(value=>value.id)).size===saleProperties.length&&saleProperties.every(property=>new Set(property.values.map(value=>value.id)).size===property.values.length),'规格或规格值 ID 重复');
  requireImage(Array.isArray(product.skus)&&product.skus.length>0,'SKU 数据缺失，请读取完整商品');const skuIds=new Set(),globalSkuIds=new Set();
  const skus=product.skus.map(sku=>{requireImage(object(sku),'SKU 数据格式无效');const skuId=id(sku.id,'SKU');requireImage(!skuIds.has(skuId),'SKU ID 重复，不能提交');skuIds.add(skuId);
    const globalSkuId=typeof sku.global_sku_id==='string'?sku.global_sku_id.trim():typeof sku.global_sku_id==='number'&&Number.isFinite(sku.global_sku_id)?String(sku.global_sku_id):'';
    if(/^\d+$/.test(globalSkuId)&&/[1-9]/.test(globalSkuId)){requireImage(!globalSkuIds.has(globalSkuId),'全局 SKU ID 重复，不能提交');globalSkuIds.add(globalSkuId);}
    if(Array.isArray(sku.properties))requireImage(sku.properties.every(object)&&sku.properties.length===saleProperties.length&&new Set(sku.properties.map(value=>value.id)).size===sku.properties.length&&sku.properties.every(value=>saleProperties.some(property=>property.id===value.id&&property.values.some(option=>option.id===value.value_id))),'SKU 引用了不存在的规格值');
    requireImage(!differs(sku.pre_order_status,0)&&!differs(sku.pre_order_ship_day,0)&&!differs(sku.sku_status_info?.status,0)&&!differs(sku.sku_warehouse_status,0),'暂不支持预售、异常或特殊仓储 SKU');
    requireImage(!populated(sku.combo_sku_info?.combo_sku_positive_info)&&!populated(sku.combo_sku_info?.combo_sku_reverse_info?.sub_sku_in_combo_sku_current),'SKU 属于组合商品');
    const price=sku.base_price;requireImage(object(price)&&price.sale_price!=null&&price.sale_price!==''&&(!saleRegion||price.region==null||String(price.region).toUpperCase()===saleRegion),'SKU 价格缺失或与销售地区不一致');
    requireImage(list(sku.region_prices).length<=1,'SKU 存在多个区域价格，请在商家后台编辑');
    requireImage(Array.isArray(sku.quantities)&&sku.quantities.length>0,'SKU 库存数据缺失，请读取完整商品');
    const quantities=sku.quantities.map(stock=>{requireImage(object(stock)&&stock.available_quantity!=null&&stock.available_quantity!=='','SKU 库存数量缺失，请读取完整商品');return {warehouse_id:stock.warehouse_id??warehouseId,available_quantity:stock.available_quantity,quantity_variation:0};});
    return {...other(sku,skuFields),...pick(sku,['id','global_sku_id','seller_sku','properties','pre_order_ship_day','fulfillment_info','purchase_order_quantity_limit','fees',...['sku_unit_count','ns_pid'].filter(key=>populated(sku[key]))]),
      ...(skuDimensions?pick(sku,['sku_package_weight','sku_dimension','package_dimension_v2','package_dimension_unit']):{}),
      base_price:pick(price,['region','currency','list_price','sale_price','localized_dutiable_price','audit_list_price']),quantities};});
  const propertyValues=values=>list(values).filter(object).map(value=>pick(value,['id','name']));
  const productProperties=propertyMap?(properties.length?properties.map(value=>value.id):Object.keys(propertyMap).filter(key=>Array.isArray(propertyMap[key])&&propertyMap[key].length)).map(key=>({id:key,values:propertyValues(propertyMap[key])})):properties.map(value=>({id:value.id,values:propertyValues(value.values)}));
  const result={product_id:productId,pre_build_product_id:productId,product_name:editTitle?productName:typeof product.product_name==='string'?product.product_name:undefined,category_id:categoryId,brand_id:brandId,
    ...pick(product,['model','packing_list','warranty_policy','package_weight','package_dimension_unit','package_dimension_v2','is_cod_open','size_chart_type','is_not_for_sale','shipping_insurance_type','is_second_hand','is_auction_product']),
    ...(product.is_free_shipping===true?{is_free_shipping:true}:{}),...(skuDimensions?{is_open_sku_weight_and_dimension:true}:{}),
    description,warranty_period:object(product.warranty_period)?product.warranty_period.id:product.warranty_period,images,product_properties:productProperties,sale_properties:saleProperties,warehouse_id:primaryWarehouse,product_source:4,
    ...(product.submit_sale_platforms!=null?{sale_platforms:clone(product.submit_sale_platforms)}:{}),skus,is_merged_product:false,components:components.filter(value=>value.id!=='selling_method').map(value=>({id:value.id,value:editTitle&&value.id==='title_comp'?JSON.stringify(productName):value.value})),is_operate_combo:false,tab_id:2,
    schema_context:{...pick(context,['category_id','product_id','product_type_list','extra']),page:3}};
  if(product.video){requireImage(typeof product.video.id==='string'&&product.video.id.trim().length>0,'商品视频 ID 缺失');result.video=product.video.id;}if(product.size_chart_image)result.size_chart_image=imageData(product.size_chart_image);
  Object.assign(result,pick(product,['logistics_services','product_locale_info','comp_submit_data']));for(const [key,value]of Object.entries(other(product,productFields)))if(!Object.hasOwn(result,key))result[key]=value;
  for(const key of Object.keys(result))if(result[key]===undefined)delete result[key];return result;
}
export function productImageChangesSaved(product,changes){const images=list(product.images),saleUris=new Set(list(product.sale_properties).flatMap(property=>list(property?.values).map(value=>value?.image?.uri)).filter(value=>typeof value==='string')),description=typeof product.description==='string'?product.description:'';
  return changes.every(change=>change.kind==='main'?change.mode==='append'?images.some(image=>image?.uri===change.image.uri):images[change.index??-1]?.uri===change.image.uri:change.kind==='sale'?saleUris.has(change.image.uri):description.includes(change.image.url)||description.includes(change.image.url.replace(/&/g,'&amp;')));}
export function productImageKey(value){if(typeof value!=='string'||!value)return '';try{const url=new URL(value);return url.hostname.toLowerCase()+url.pathname.replace(/:(\d+):(\d+)(?=\.[a-z0-9]+$|$)/i,'');}catch{return value.split(/[?#]/)[0];}}
export function productReplacementSlots(product){
  const slots=[],urls=new Set(),ids=new Set(),counts={main:0,sale:0,detail:0};const add=(image,kind,label)=>{const url=typeof image?.url_list?.[0]==='string'?image.url_list[0].trim():'',imageId=typeof image?.uri==='string'?image.uri.trim():'';
    if(!/^https?:\/\//i.test(url)||urls.has(url)||imageId&&ids.has(imageId))return;urls.add(url);if(imageId)ids.add(imageId);slots.push({kind,index:counts[kind]++,imageId:imageId||url,label,url});};
  list(product.images).forEach((image,index)=>add(image,'main','主图 '+(index+1)));for(const property of list(product.sale_properties))for(const value of list(property?.values))add(value?.image,'sale',String(value?.name||property?.name||'规格图片'));
  const detailUrls=new Set();if(typeof product.description==='string'&&product.description.includes('<img'))for(const match of product.description.matchAll(/<img\b[^>]*?\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)){const url=String(match[1]??match[2]??match[3]??'').trim().replace(/&amp;/g,'&');if(/^https:\/\//i.test(url))detailUrls.add(url);}
  [...detailUrls].forEach((url,index)=>add({url_list:[url]},'detail','详情图 '+(index+1)));return slots;
}
export const describeImageTarget=target=>target.mode==='append'?'新增'+({main:'主图',sale:'规格图',detail:'详情图'}[target.kind]):target.kind==='sale'?'规格图 · '+(target.label||target.index+1):({main:'主图',detail:'详情图'}[target.kind])+' '+(target.index+1);
export function targetOptionsForProduct(slots,rawMainCount){const main=slots.filter(slot=>slot.kind==='main'),count=Math.max(main.length,rawMainCount??0),options=slots.map(slot=>({...slot,mode:'replace',label:describeImageTarget(slot),value:slot.kind+':replace:'+slot.index}));
  options.splice(main.length,0,{kind:'main',mode:'append',index:count,label:'新增为主图',value:'main:append:'+count});return options;}
export function defaultReplacementTarget(candidate,options){const placement=candidate.placement;return placement&&options.find(target=>target.mode==='replace'&&target.kind===placement.kind&&(placement.imageId?target.imageId===placement.imageId:target.index===placement.index))||null;}
export function sourcePlacementForImage(product,image){const key=productImageKey(image?.url);return key?productReplacementSlots(product).find(slot=>productImageKey(slot.url)===key)||null:null;}
