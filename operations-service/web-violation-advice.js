// The group, suggested action and object are observed combinations from the
// 42 public examples. They are not a classifier for arbitrary seller text.
// Do not generate penalty lookup requests or infer product IDs from them.
import {VIOLATION_LABELS, violationLabel, appealStatusText, operationsTimestamp} from '../src/operations-model.js';

const cases = {
  feedback:['service', '156', '店铺'],
  misleading:['listing', '18', '商品'],
  address:['service', '6', '店铺'],
  mark:['ipr', '135', '商品'],
  deposit:['account', '6', '店铺'],
  linked:['account', '1', '店铺'],
  embargo:['restricted', '12', '商品'],
  reply:['service', '6', '店铺'],
  shipment:['service', '4', '店铺'],
  late:['service', '235', '店铺'],
  category:['listing', '134', '商品'],
  price:['listing', '23', '商品'],
  fake:['ipr', '8', '商品'],
  cancel:['service', '345', '店铺'],
  logistics:['service', '14', '店铺'],
  copyright:['ipr', '5', '商品'],
  banned:['restricted', '5', '商品'],
  auth:['ipr', '4', '商品']
};
export function demoViolationFacts(example) {
  return {label_code:VIOLATION_LABELS[example],sampleObject:cases[example][2]};
}

const byCode=new Map(Object.entries(cases).map(([example,entry])=>[VIOLATION_LABELS[example],entry]));
const guidance={
  service:{group:'履约与服务',action:'整改履约与服务',
    summary:'核查近 30 天的发货、物流、退款和差评记录，找出问题并记录整改过程。指标恢复前控制促销规模。',
    materials:['发货凭证和物流轨迹','退款和差评处理记录','整改说明']},
  listing:{group:'商品信息与资质',action:'修改商品信息',
    summary:'逐项核对商品标题、主图、类目与实物。修正有误的信息，补齐对应的资质文件。',
    materials:['修改前后的页面截图','适用的资质文件或检测报告','品牌或产地证明']},
  ipr:{group:'知识产权',action:'准备材料申诉',
    summary:'核对品牌授权和进货来源。缺少授权时下架涉事商品，停用相关品牌标识。',
    materials:['授权文件或采购发票','商品和包装的原始照片','违规通知与申诉结果截图']},
  account:{group:'账户合规',action:'核对官方要求',
    summary:'到卖家中心核实保证金、经营资质或账户审核要求，按通知补齐材料。信息不清楚时联系平台客服。',
    materials:['营业执照或身份证明','保证金付款凭证','平台通知截图']},
  restricted:{group:'商品安全与禁限售',action:'下架整改',
    summary:'对照所在站点的禁限售清单检查商品，先下架不符合要求的商品，核实合规证明。',
    materials:['合规证书或检测报告','商品详情和包装截图','平台违规通知']}
};

// Match the exact code, source permission, status and observed branch.
// No fallbacks from similar descriptions, names or numeric object types.
export function violationAdvice(record,now) {
  const entry=byCode.get(violationLabel(record));
  if(!entry)return null;
  const [key,statuses]=entry;
  if(!['string','number'].includes(typeof record.appeal_status))return null;
  const state=String(record.appeal_status);
  if(!/^[1-68]$/.test(state)||!statuses.includes(state))return null;
  const expected=appealStatusText({appeal_status:Number(state)});
  if(!expected||appealStatusText(record)!==expected)return null;
  const open=state==='1'||state==='8';
  const deadline=operationsTimestamp(record.appeal_deadline);
  if(record.can_appeal!==(open||state==='2') || ((open||state==='2') && (!Number.isFinite(new Date(deadline).getTime())||!(deadline>now))))return null;
  const guide=guidance[key];
  const result={...guide};
  if(state==='2'){
    result.action='等平台结果';
    result.summary='申诉正在审核，请等待结果，保留本次提交的材料，避免重复提交。';
  }else if(state==='3'){
    result.summary='申诉已成功。核对平台处理结果并留存材料。';
  }else if(!open){
    if(key==='ipr')result.action='核对官方要求';
    result.summary='申诉通道已关闭，请先整改。'+guide.summary;
  }else{
    result.summary+=' 需要申诉时请在截止前提交相关证明。';
  }
  return result;
}
