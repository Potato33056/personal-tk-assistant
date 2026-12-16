// Public demo on 2026-12-16. Synthetic descriptions and times preserve the
// observed group counts, order and original penalty / label pairs. These
// fixtures never supply an account's record, appeal code or eligibility.
const examples = {
  feedback:['服务指标','买家反馈商品质量或履约问题','AHR 违规分：2 分'],
  misleading:['政策合规','商品标题或主图与实物不符','商品冻结；AHR 违规分：3 分'],
  address:['其他','店铺退货地址信息不完整','通知：未产生违规处罚。'],
  mark:['政策合规','侵犯商标','商品冻结；AHR 违规分：15 分'],
  deposit:['严重违规','未完成店铺保证金的缴纳','每日订单创建数量已受限'],
  linked:['严重违规','店铺关联经营待二次审核','每日订单创建数量已受限；店铺曝光度降低；暂停资金提现功能；活动权限已暂停'],
  embargo:['政策合规','禁运商品','商品冻结；AHR 违规分：6 分'],
  reply:['服务指标','客服 24 小时回复率低于 80%','通知：未产生违规处罚。'],
  shipment:['严重违规','虚假发货，物流单号无效','店铺订单已取消；关店；暂停资金提现功能'],
  late:['订单履约','延迟发货率过高','店铺曝光度降低；AHR 违规分：4 分'],
  category:['政策合规','错误类目-高风险','商品冻结'],
  price:['政策合规','价格异常偏低','商品曝光度降低'],
  fake:['严重违规','销售假冒商品','店铺联盟计划已取消；商品冻结；AHR 违规分：50 分'],
  cancel:['订单履约','卖家原因取消率过高','AHR 违规分：4 分'],
  logistics:['订单履约','物流揽收后长时间无更新','AHR 违规分：2 分'],
  copyright:['政策合规','版权侵权投诉','商品下架'],
  banned:['政策合规','TikTok Shop禁售商品','商品下架；AHR 违规分：15 分'],
  auth:['政策合规','缺少品牌授权','商品下架；AHR 违规分：6 分']
};

// Region, age in minutes, example, state, illustrative hours to deadline,
// optional local product suffix. Only seven confirmed products link to tickets.
const rows = [
  ['TH',298,'feedback','未申诉',173],
  ['MY',515,'misleading','未申诉',315],
  ['ID',2633,'address','无需申诉'],
  ['US',2926,'mark','未申诉',129,0],
  ['TH',4010,'feedback','未申诉',101],
  ['MY',5824,'deposit','无需申诉'],
  ['PH',6728,'linked','未申诉',40],
  ['TH',7022,'embargo','未申诉',29,2],
  ['US',7208,'reply','无需申诉'],
  ['VN',8047,'shipment','申诉失败（不可再申诉）',199],
  ['TH',8723,'mark','未申诉',54,3],
  ['PH',9944,'late','申诉中',151],
  ['ID',10145,'category','未申诉',129,1],
  ['MY',11148,'embargo','申诉中',151,2],
  ['US',12689,'price','申诉中',129],
  ['VN',12693,'fake','申诉失败（可再申诉）',12,1],
  ['TH',14287,'misleading','申诉失败（可再申诉）',101],
  ['VN',14339,'late','已过期',-72],
  ['PH',15176,'fake','申诉失败（可再申诉）',129,2],
  ['SG',17341,'reply','无需申诉'],
  ['PH',18860,'feedback','已过期',-150],
  ['VN',19725,'cancel','已过期',-168],
  ['MY',21552,'logistics','未申诉',151],
  ['VN',23116,'logistics','申诉失败（不可再申诉）',-216],
  ['TH',24019,'late','已过期',-240],
  ['PH',27063,'cancel','申诉成功',-288],
  ['ID',28582,'category','申诉成功',-144],
  ['US',30357,'late','申诉成功',-336],
  ['VN',31132,'feedback','无需申诉'],
  ['PH',34551,'category','申诉失败（不可再申诉）',-240],
  ['TH',37480,'category','申诉成功',-288],
  ['MY',41257,'feedback','已过期',-528],
  ['TH',46914,'cancel','申诉失败（不可再申诉）',-624],
  ['PH',51865,'reply','无需申诉'],
  ['VN',57268,'mark','已过期',-792],
  ['US',62825,'copyright','已过期',-888],
  ['SG',67539,'price','申诉成功',-792],
  ['TH',74786,'banned','已过期',-1080],
  ['MY',83610,'price','申诉成功',-1056],
  ['US',90513,'auth','申诉失败（不可再申诉）',-1344],
  ['PH',100602,'mark','已过期',-1512,2],
  ['TH',126481,'mark','申诉成功',-1944,3]
];

export const demoPunishments = ['商品冻结','商品下架','降曝光','联盟取消','违规扣分','限单',
  '关店/店铺暂停','发品受限','资金提现冻结','仅通知','其他处罚'];

export function demoViolations(region,now) {
  return rows.filter(([code])=>code===region).map(([,minutes,example,status,hours,product],index)=>{
    const [type,reason,punishment]=examples[example];
    return {
      record_id:'V-'+region+'-'+index, create_time:now-minutes*60000, type, reason, punishment,
      ...(['服务指标','订单履约'].includes(type)?{violation_type:type+'违规'}:{}),
      ...(product!=null?{product_id:'P-'+region+'-'+product}:{}),
      affected_countries:[region], appeal_status_label:status,
      can_appeal:status==='未申诉'||status==='申诉失败（可再申诉）',
      appeal_deadline:hours==null?null:now+hours*3600000,
      suggestion:'请在卖家中心核对该条模拟记录和相关材料。'
    };
  });
}
