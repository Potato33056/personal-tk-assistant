// Public demo observed 2026-12-16. Only the site-level distribution, relative
// timing, status and label combinations are fixtures. No account reads these
// as seller codes or receives demo IDs, reasons, suggestions or product names.
const rows = [
  ['TH',298,'服务指标','违规扣分','未申诉', 8],
  ['MY',515,'政策合规','商品冻结；违规扣分','未申诉', 14],
  ['ID',2633,'其他','仅通知','无需申诉'],
  ['US',2926,'政策合规','商品冻结；违规扣分','未申诉', 6],
  ['TH',4010,'服务指标','违规扣分','未申诉', 5],
  ['MY',5824,'严重违规','限单','无需申诉'],
  ['PH',6728,'严重违规','降曝光；限单；资金提现冻结；其他处罚','未申诉', 2],
  ['TH',7022,'政策合规','商品冻结；违规扣分','未申诉', 2],
  ['US',7208,'服务指标','仅通知','无需申诉'],
  ['VN',8047,'严重违规','关店/店铺暂停；资金提现冻结；其他处罚','申诉失败（不可再申诉）'],
  ['TH',8723,'政策合规','商品冻结；违规扣分','未申诉', 3],
  ['PH',9944,'订单履约','降曝光；违规扣分','申诉中'],
  ['ID',10145,'政策合规','商品冻结','未申诉', 6],
  ['MY',11148,'政策合规','商品冻结；违规扣分','申诉中'],
  ['US',12689,'政策合规','降曝光','申诉中'],
  ['VN',12693,'严重违规','商品冻结；联盟取消；违规扣分','申诉失败（可再申诉）', 1],
  ['TH',14287,'政策合规','商品冻结；违规扣分','申诉失败（可再申诉）', 5],
  ['VN',14339,'订单履约','降曝光；违规扣分','已过期'],
  ['PH',15176,'严重违规','商品冻结；联盟取消；违规扣分','申诉失败（可再申诉）', 6],
  ['SG',17341,'服务指标','仅通知','无需申诉'],
  ['PH',18860,'服务指标','违规扣分','已过期'],
  ['VN',19725,'订单履约','违规扣分','已过期'],
  ['MY',21552,'订单履约','违规扣分','未申诉', 7],
  ['VN',23116,'订单履约','违规扣分','申诉失败（不可再申诉）'],
  ['TH',24019,'订单履约','降曝光；违规扣分','已过期'],
  ['PH',27063,'订单履约','违规扣分','申诉成功'],
  ['ID',28582,'政策合规','商品冻结','申诉成功'],
  ['US',30357,'订单履约','降曝光；违规扣分','申诉成功'],
  ['VN',31132,'服务指标','违规扣分','无需申诉'],
  ['PH',34551,'政策合规','商品冻结','申诉失败（不可再申诉）'],
  ['TH',37480,'政策合规','商品冻结','申诉成功'],
  ['MY',41257,'服务指标','违规扣分','已过期'],
  ['TH',46914,'订单履约','违规扣分','申诉失败（不可再申诉）'],
  ['PH',51865,'服务指标','仅通知','无需申诉'],
  ['VN',57268,'政策合规','商品冻结；违规扣分','已过期'],
  ['US',62825,'政策合规','商品下架','已过期'],
  ['SG',67539,'政策合规','降曝光','申诉成功'],
  ['TH',74786,'政策合规','商品下架；违规扣分','已过期'],
  ['MY',83610,'政策合规','降曝光','申诉成功'],
  ['US',90513,'政策合规','商品下架；违规扣分','申诉失败（不可再申诉）'],
  ['PH',100602,'政策合规','商品冻结；违规扣分','已过期'],
  ['TH',126481,'政策合规','商品冻结；违规扣分','申诉成功']
];

export const demoPunishments = ['商品冻结','商品下架','降曝光','联盟取消','违规扣分','限单',
  '关店/店铺暂停','发品受限','资金提现冻结','仅通知','其他处罚'];

// Only the ticket associations confirmed by the seven WP product links.
// Each pair identifies a local example product and the reason on this ticket.
const products={
  TH:{2:[2,'禁运商品'],3:[3,'侵犯商标'],9:[3,'侵犯商标']},
  US:{0:[0,'侵犯商标']},MY:{2:[2,'禁运商品']},VN:{1:[1,'销售假冒商品']},
  PH:{2:[2,'销售假冒商品'],7:[2,'侵犯商标']},ID:{1:[1,'错误类目-高风险']}
};
function detail(region,index,type,reason) {
  const item=products[region]?.[index];
  if(item)return {product_id:'P-'+region+'-'+item[0],reason:item[1]};
  return {reason:type==='服务指标'?'服务指标违规':reason};
}

export function demoViolations(region,now) {
  const reasons=['商品规格信息不一致','发货信息未按时更新','商品图片与说明不一致','客服回复超时','商品尺寸信息缺失','商品信息需核对','退货地址不完整'];
  return rows.filter(([code])=>code===region).map(([,minutes,type,punishment,appeal_status_label,days],index)=>({
    record_id:'V-'+region+'-'+index, create_time:now-minutes*60000,
    type, ...detail(region,index,type,reasons[index%reasons.length]), punishment, appeal_status_label,
    affected_countries:[region], can_appeal:days!=null,
    // The public example provides remaining days, not a merchant's expiry
    // instant. Use a constant fractional day for an illustrative deadline.
    appeal_deadline:days ? now+(days-0.5)*86400000 : null,
    suggestion:'请在卖家中心核对该条模拟记录和相关材料。'
  }));
}
