// Title-only request reconstruction from v3.2.2 modules/d0c7994e6006c277ff7e.js.
const productFields = new Set(`audit_status brand categories category_source combo_product_info combo_version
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
const skuFields = new Set(`base_price combo_relation_edit_block_reasons combo_sku_info create_time fulfillment_info
global_sku_id id ns_pid package_dimension_unit package_dimension_v2 pre_order_ship_day pre_order_status
pre_release_order_forbid_edit properties quantities region_prices seller_sku sku_dimension sku_effect_promotions
sku_low_stock sku_package_weight sku_sold_out_detail sku_status_info sku_unit_count sku_warehouse_status
purchase_order_quantity_limit fees`.split(/\s+/));
const object=value=>value&&typeof value==='object'&&!Array.isArray(value);
const list=value=>Array.isArray(value)?value:[];
const differs=(value,normal)=>value!=null&&value!==normal;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const pick=(value,keys)=>Object.fromEntries(keys.filter(key=>Object.hasOwn(value,key)&&value[key]!==undefined).map(key=>[key,structuredClone(value[key])]));
const other=(value,keys)=>Object.fromEntries(Object.entries(value).filter(([key,entry])=>!keys.has(key)&&entry!==undefined));
const hasValue=value=>Array.isArray(value)?value.length>0:object(value)?Object.values(value).some(hasValue):value!=null&&value!==''&&value!==false&&value!==0;
function requireEdit(ok,message){if(!ok)throw new Error('无法修改商品标题：'+message);}
function validId(value){return typeof value==='string'&&/^\d+$/.test(value)&&/[1-9]/.test(value);}
function requireId(value,label){requireEdit(validId(value),label+' ID 无效');return value;}
function imageData(image){
  requireEdit(object(image)&&typeof image.uri==='string'&&image.uri.trim(),'图片 URI 缺失');
  const url=list(image.url_list)[0];
  return {...(typeof url==='string'&&url?{url_list:[url]}:{}),...pick(image,['uri','width','height'])};
}

function buildSku(sku,warehouseId,saleRegion,properties){
  requireEdit(object(sku),'SKU 格式无效');
  requireId(sku.id,'SKU');
  if(sku.global_sku_id)requireId(sku.global_sku_id,'全局 SKU');
  if(Array.isArray(sku.properties)){
    requireEdit(sku.properties.length===properties.length&&sku.properties.every(object)&&new Set(sku.properties.map(row=>row.id)).size===properties.length&&
      sku.properties.every(row=>properties.some(property=>property.id===row.id&&property.values.some(value=>value.id===row.value_id))), 'SKU 规格不一致');
  }
  requireEdit(![sku.pre_order_status,sku.pre_order_ship_day,sku.sku_status_info?.status,sku.sku_warehouse_status].some(value=>differs(value,0)),'预售或特殊 SKU 请在商家后台处理');
  requireEdit(!hasValue(sku.combo_sku_info?.combo_sku_positive_info)&&!hasValue(sku.combo_sku_info?.combo_sku_reverse_info?.sub_sku_in_combo_sku_current),'SKU 属于组合商品');
  const price=sku.base_price,regionalPrices=list(sku.region_prices);
  requireEdit(object(price)&&price.sale_price!=null&&price.sale_price!==''&&(!saleRegion||price.region==null||String(price.region).toUpperCase()===saleRegion),'SKU 价格或地区无效');
  requireEdit(regionalPrices.length<=1&&regionalPrices.every(row=>object(row)&&['region','currency','sale_price','list_price'].every(key=>row[key]===price[key])),'SKU 存在多个地区价格');
  const quantities=list(sku.quantities);
  requireEdit(quantities.length===1,'SKU 需要完整的单仓库库存');
  const stock=quantities[0];
  requireEdit(object(stock)&&(warehouseId===undefined||stock.warehouse_id==null||stock.warehouse_id===warehouseId)&&Number.isSafeInteger(stock.available_quantity)&&stock.available_quantity>=0,'SKU 库存或仓库数据无效');
  return {...other(sku,skuFields),...pick(sku,['id','global_sku_id','seller_sku','properties','pre_order_ship_day','fulfillment_info','purchase_order_quantity_limit','fees',...['sku_unit_count','ns_pid'].filter(key=>hasValue(sku[key]))]),
    base_price:pick(price,['region','currency','list_price','sale_price','localized_dutiable_price','audit_list_price']),
    quantities:[{warehouse_id:stock.warehouse_id??warehouseId,available_quantity:stock.available_quantity,quantity_variation:0}]};
}

export function buildTitleEditRequest(product,schema,title){
  requireEdit(object(product)&&object(schema)&&object(schema.schema_context),'缺少完整商品或编辑表单');
  const context=schema.schema_context,id=requireId(product.product_id,'商品'),status=product.product_status_view;
  requireEdit(context.product_id===id&&!context.get_audit_version&&!product.is_in_audit&& !differs(product.audit_status,3),'已有审核稿或表单商品不一致');
  requireEdit(!product.readonly&&!product.is_readonly&&!product.is_read_only&&!differs(product.product_status,4)&&!differs(status?.product_main_status,1)&&!differs(status?.product_display_status,1),'商品当前不可编辑');
  const regions=list(product.sale_regions),platforms=list(product.sale_platform_products);
  requireEdit(regions.length<=1&&platforms.length<=1&&platforms.every(row=>!row?.is_in_audit&&!differs(row?.sale_platform,0)&&!differs(row?.audit_status,3)&&!differs(row?.product_status,4))&&
    (product.submit_sale_platforms==null||same(product.submit_sale_platforms,[0])),'该商品涉及多个地区或销售平台');
  requireEdit(!list(context.product_type_list).length||context.product_type_list.includes('ProductType_Normal'),'商品类型不受原版编辑流程支持');
  const special=['is_auction_product','is_back_order','is_pre_order_open','is_second_hand','is_subscribe','is_open_sku_weight_and_dimension','is_not_for_sale','is_free_shipping','has_epr_task','is_with_default_sku'];
  const combo=product.combo_product_info?.combo_product_reverse_info;
  requireEdit(!special.some(key=>differs(product[key],false))&&!differs(product.hazmat?.is_hazmat,false)&&!differs(product.sale_type,1)&&!differs(product.product_warehouse_status,0)&&
    ![combo?.is_in_combo,combo?.is_in_merged_product,combo?.is_main_sub_product].some(value=>differs(value,false)),'特殊销售、组合或仓储商品请在商家后台编辑');
  const leaves=list(product.categories).filter(item=>item?.is_leaf);
  requireEdit(leaves.length<=1&&(!leaves.length||context.category_id==null||leaves[0].id===context.category_id),'详情与表单类目不一致');
  const categoryId=leaves[0]?.id??context.category_id;
  if(categoryId!=null)requireId(categoryId,'类目');
  const components=list(schema.components).filter(object),titleField=components.find(field=>field.id==='title_comp');
  requireEdit(new Set(components.map(field=>field.id)).size===components.length,'编辑表单组件重复');
  requireEdit(typeof title==='string'&&title.trim()&&title.length<=255,'标题不能为空或超过 255 个字符');
  if(typeof titleField?.value==='string'&&typeof product.product_name==='string')requireEdit(JSON.parse(titleField.value)===product.product_name,'详情与编辑表单标题不一致');
  const control=titleField?.control;
  requireEdit(control?.is_disabled!==true&&control?.is_support!==false&&control?.is_hidden!==true&&!control?.readonly&&!control?.is_read_only,'标题字段不可编辑');
  for(const {rule_type:type,rule_value:limit} of list(titleField?.rules)){
    if(type==='MIN_LENGTH')requireEdit(title.length>=Number(limit),`标题不能少于 ${limit} 个字符`);
    if(type==='MAX_LENGTH')requireEdit(title.length<=Number(limit),`标题不能超过 ${limit} 个字符`);
  }
  const sellingMethod=components.find(field=>field.id==='selling_method')?.value;
  if(typeof sellingMethod==='string'){
    const methodId=JSON.parse(sellingMethod)?.id;
    requireEdit(methodId==null||methodId==='FixedPrice','目前仅支持固定价格商品');
  }
  const propertyValue=components.find(field=>field.id==='product_property_normal')?.value;
  const schemaProperties=typeof propertyValue==='string'?JSON.parse(propertyValue):null;
  requireEdit(schemaProperties==null||object(schemaProperties),'商品属性组件格式无效');
  const detailProperties=list(product.product_properties).filter(row=>object(row)&&typeof row.id==='string'&&list(row.values).length);
  const matchingValues=values=>list(values).map(value=>{
    requireEdit(object(value)&&typeof value.id==='string','属性值标识缺失');
    return [value.id,!!value.is_custom,value.is_custom?value.name??null:null];
  }).sort(([a],[b])=>a.localeCompare(b));
  if(schemaProperties&&Array.isArray(product.product_properties)){
    requireEdit(same(detailProperties.map(row=>row.id).sort(),Object.keys(schemaProperties).filter(key=>list(schemaProperties[key]).length).sort())&&
      detailProperties.every(row=>same(matchingValues(row.values),matchingValues(schemaProperties[row.id]))),'详情与表单属性不一致');
  }
  const properties=(schemaProperties&&detailProperties.length===0?Object.keys(schemaProperties).filter(key=>list(schemaProperties[key]).length).map(id=>({id})):detailProperties)
    .map(row=>({id:row.id,values:list(schemaProperties?schemaProperties[row.id]:row.values).filter(object).map(value=>pick(value,['id','name']))}));
  const saleProperties=list(product.sale_properties).map(row=>{
    requireEdit(object(row),'规格数据格式无效');requireId(row.id,'规格');
    if(row.global_id!=null)requireId(row.global_id,'全局规格');
    const values=list(row.values).map(value=>{
      requireEdit(object(value),'规格值格式无效');requireId(value.id,'规格值');
      if(value.global_id!=null)requireId(value.global_id,'全局规格值');
      return {...pick(value,['id','name','is_custom']),global_value_id:value.global_id,...(object(value.image)?{image:imageData(value.image)}:{})};
    });
    requireEdit(new Set(values.map(value=>value.id)).size===values.length,'规格值 ID 重复');
    return {...pick(row,['id','global_id','has_image','is_custom']),text:row.name,values};
  });
  requireEdit(new Set(saleProperties.map(row=>row.id)).size===saleProperties.length,'规格 ID 重复');
  requireEdit(list(product.images).length>0&&list(product.skus).length>0,'缺少主图或 SKU');
  requireEdit(new Set(product.skus.map(sku=>sku?.id)).size===product.skus.length,'SKU ID 重复');
  const globalSkuIds=product.skus.map(sku=>sku?.global_sku_id).filter(Boolean);
  requireEdit(new Set(globalSkuIds).size===globalSkuIds.length,'全局 SKU ID 重复');
  const warehouseId=product.warehouse?.warehouse_id==null?undefined:requireId(product.warehouse.warehouse_id,'仓库');
  const brandId=product.brand===null||product.brand?.id==='0'?'0':product.brand?.id==null?undefined:requireId(product.brand.id,'品牌');
  if(product.video)requireEdit(typeof product.video.id==='string'&&product.video.id.trim(),'商品视频 ID 缺失');
  return {...other(product,productFields),
    product_id:id,pre_build_product_id:id,product_name:title,category_id:categoryId,brand_id:brandId,
    ...pick(product,['model','packing_list','warranty_policy','package_weight','package_dimension_unit','package_dimension_v2','is_cod_open','size_chart_type','is_not_for_sale','shipping_insurance_type','is_second_hand','is_auction_product','logistics_services','product_locale_info','comp_submit_data']),
    description:product.description,warranty_period:object(product.warranty_period)?product.warranty_period.id:product.warranty_period,
    images:product.images.map(imageData),product_properties:properties,sale_properties:saleProperties,warehouse_id:warehouseId,product_source:4,
    ...(product.submit_sale_platforms!=null?{sale_platforms:product.submit_sale_platforms}:{}),
    skus:product.skus.map(sku=>buildSku(sku,warehouseId,String(regions[0]??'').toUpperCase(),saleProperties)),
    is_merged_product:false,components:components.filter(field=>field.id!=='selling_method').map(field=>({id:field.id,value:field.id==='title_comp'?JSON.stringify(title):field.value})),
    is_operate_combo:false,tab_id:2,schema_context:{...pick(context,['category_id','product_id','product_type_list','extra']),page:3},
    ...(product.video?{video:product.video.id}:{}),...(product.size_chart_image?{size_chart_image:imageData(product.size_chart_image)}:{})};
}
