// Public query parameters only. The output fields belong to the Xinggui sample.
// Source references for parameter names: ../notes/operations-read-sample.md
const integer=(minimum,maximum,initial)=>({type:'integer',minimum,maximum,default:initial});
const flag=description=>({type:'boolean',description});
const term=(maxLength,description)=>({type:'string',minLength:1,maxLength,description});
const choice=(values,description)=>({type:'string',enum:values.split(' '),description});
const sorted=names=>choice(names.split(' ').flatMap(key=>[key+'_desc',key+'_asc']).join(' '),'desc 降序，asc 升序');
const page={page:integer(1,100000,1),page_size:integer(1,100,20)};
const country=term(16,'国家代码，例如 US 或 TH');
// The public API uses decimal strings. Keep the named local samples usable
// without converting an ID to Number or relaxing the numeric length limit.
const formats={shop_id:/^(?:\d{1,20}|DEMO-[A-Z]{2})$/,region_code:/^[A-Za-z-]{2,12}$/};
const shop_id={type:'string',pattern:formats.shop_id.source,description:'原样传回店铺 ID 字符串，模拟店使用 DEMO- 加两位大写地区码'};
const detail={shop_id,region_code:{type:'string',pattern:formats.region_code.source,description:'原样传回地区代码，和店铺 ID 配对使用'},
  limit:{...integer(1,2000,500),description:'仅用于单店明细'}};
const identity=term(255,'店名、店铺 ID 或备注');
export const kinds={severe:'严重违规',policy:'政策合规',fulfillment:'订单履约',service:'服务指标',other:'其他'};
export const penalties={freeze:'商品冻结',remove:'商品下架',visibility:'降曝光',affiliate:'联盟取消',points:'违规扣分',
  order_limit:'限单',shop_close:'关店/店铺暂停',listing_ban:'发品受限',withdraw_freeze:'资金提现冻结',notice:'仅通知',other:'其他处罚'};
const appeals={pending:'pending',unappealed:'未申诉',appealing:'申诉中',succeeded:'申诉成功',
  failed_retry:'申诉失败（可再申诉）',failed_final:'申诉失败（不可再申诉）',expired:'已过期',no_need:'无需申诉'};
export function appealFilter(value) {return value ? appeals[value] : undefined;}

function tool(route,name,description,properties) {
  const inputSchema={type:'object',properties,additionalProperties:false};
  return {route,path:'/api/v1/tk/'+route,definition:{name:'tk_'+name,description:'星轨本机模拟，只读。'+description,
    inputSchema,annotations:{readOnlyHint:true,openWorldHint:false}}};
}
export const readTools=[
  tool('overview','get_overview','先查大盘，按待办再查店铺、违规和资金。',{}),
  tool('shops','list_shops','店铺状态、链接、健康分和保证金。默认只列在用店铺，最近同步在前。',{
    ...page,keyword:term(255,'备注、店名、ShopCode 或店铺 ID'),region:term(32,'地区代码'),tag:term(64,'列表中返回的店铺标签'),
    shelved:choice('only all','only 只查搁置，all 包含全部'),sync:choice('stale never','超过 30 天未更新或从未同步'),
    sort:sorted('count sps health deposit')}),
  tool('shop-health','list_shop_health','店铺健康、违规和近 30 天差评。需要健康统计已开启。',{
    ...page,keyword:identity,severe:flag('只查有严重违规的店'),unreplied:flag('只查近 30 天有未回复且可回复差评的店'),
    recent_limit:integer(1,20,3),sort:sorted('health violations reviews latest')}),
  tool('violations','list_violations','按处罚、申诉状态或时限查违规。需要健康统计已开启。',{
    ...page,keyword:term(80,'店名、备注、店铺 ID、类型、原因、单号或商品 ID'),country,
    kind:choice(Object.keys(kinds).join(' '),'违规大类'),punishment:choice(Object.keys(penalties).join(' '),'处罚类型'),
    appeal:choice(Object.keys(appeals).join(' '),'pending 仅查仍可发起申诉且未截止的记录，appealing 单查申诉中'),reason:term(255,'从 reasons 选取原文'),
    due_days:{type:'integer',minimum:1,maximum:90,description:'未来几天内到期且仍能申诉'},
    days:{type:'number',enum:[7,30,90],description:'最近天数'},
    sort:choice('time_desc time_asc deadline deadline_desc','按违规时间或申诉截止时间排序')}),
  tool('products','list_risk_products','查命中证据和被罚商品，或查已同步的全部商品。',{
    ...page,keyword:term(255,'商品 ID、标题或店铺备注'),shop_id,view:choice('risk all','默认查风险商品'),
    level:choice('high medium','风险等级'),penalized:flag('true 只查被罚，false 只查比对命中，省略查两者'),
    include_resolved:flag('包含已下架的风险商品'),state:choice('active removed','全部商品中默认查在架'),
    sort:choice('level_desc level_asc price_desc price_asc created_desc created_asc','风险商品按等级，全部商品按价格或上架时间')}),
  tool('deposits','list_deposits','查保证金。用列表中的 shop_id 和 region_code 查单店流水。',{
    ...page,keyword:identity,issue:choice('due not_enough payable','待处理、不足或待补缴'),
    sort:sorted('balance withdrawable frozen withdraw synced'),...detail}),
  tool('funds','list_funds','查在途资金和两个月的回款。用列表中的 shop_id 和 region_code 查单店回款。',{
    ...page,keyword:term(255,'店名、ShopCode 或店铺 ID'),sort:choice('transit_desc transit_asc payout_desc','在途金额或本月回款'),...detail}),
  tool('brand-words','list_brand_words','查共享判罚品牌词和出现次数。',{
    ...page,page_size:integer(1,100,50),country,keyword:term(255,'搜索品牌词'),
    status:choice('active ignored','生效中或已忽略，省略包含两种'),sort:sorted('hits')})
];

export class ReadFailure extends Error {
  constructor(status,code,message) {
    super(message);
    this.status=status;
    this.code=code;
  }
}
function invalid(message) {throw new ReadFailure(400,'invalid_input',message);}
export function validateRead(tool,input) {
  const {properties}=tool.definition.inputSchema;
  const http=input instanceof URLSearchParams;
  if(!http&&(!input||Array.isArray(input)||typeof input!=='object'))invalid('需要参数对象。');
  const result={};
  for(let [key,value] of http?input:Object.entries(input)) {
    if(!Object.hasOwn(properties,key))invalid('参数未定义，请核对工具的参数表。');
    if(Object.hasOwn(result,key))invalid('请勿重复传入 '+key+'。');
    const rule=properties[key];
    if(http) {
      if(rule.type==='boolean'&&['true','false'].includes(value))value=value==='true';
      if(['number','integer'].includes(rule.type)&&/^\d+$/.test(value))value=Number(value);
    }
    if((rule.type==='integer'?!Number.isSafeInteger(value):typeof value!==rule.type)||
      rule.enum&&!rule.enum.includes(value)||typeof value==='number'&&(value<rule.minimum||value>rule.maximum)||
      typeof value==='string'&&(value.length<rule.minLength||[...value].length>rule.maxLength))invalid('请核对 '+key+' 的类型和范围。');
    result[key]=value;
  }
  if(['deposits','funds'].includes(tool.route)) {
    const detail=result.shop_id!==undefined||result.region_code!==undefined||result.limit!==undefined;
    if(detail&&(!result.shop_id||!result.region_code))invalid('查明细时需要同时提供店铺 ID（shop_id）和地区代码（region_code）。');
    const extra=['keyword','page','page_size','sort','issue'].find(k=>Object.hasOwn(result,k));
    if(detail&&extra)invalid('本机单店明细不接受 '+extra+'，请只传 shop_id、region_code 和可选的 limit。');
  }
  if(tool.route==='products') {
    const all=result.view==='all';
    const extra=(all?['level','penalized','include_resolved']:['state']).find(k=>Object.hasOwn(result,k));
    if(extra)invalid('当前商品视图不接受 '+extra+'，请核对 view。');
    if(result.sort&&result.sort.startsWith('level_')===all)invalid('请核对当前商品视图（view）允许的排序（sort）。');
  }
  // Report missing partners or incompatible list options before checking the
  // two identifiers. Never put the supplied ID into an error message.
  for(const [key,format] of Object.entries(formats)){
    if(Object.hasOwn(result,key)&&!format.test(result[key]))invalid('请原样传入列表中的 '+key+'。');
  }
  for(const [key,rule] of Object.entries(properties))if(rule.default!==undefined)result[key]??=rule.default;
  return result;
}
