import {demoViolationFacts} from './web-violation-advice.js';

// Public demo on 2026-12-16/17. Synthetic descriptions and times preserve the
// observed group counts, order, appeal codes and penalty / label pairs. These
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

// At two different hours the first two examples move with the hour. All
// other example times keep their Beijing calendar day and minute of day.
const earlierHour=(hours,minute)=>now=>(Math.floor(now/3600000)-hours)*3600000+minute*60000;
const beijingDay=(days,hour,minute)=>now=>{
  const start=Math.floor((now+8*3600000)/86400000)*86400000-8*3600000;
  return start-days*86400000+(hour*60+minute)*60000;
};

// These are display anchors in the public example, never official deadlines.
// Four dates move during the day. The other countdowns change at 18:00
// Beijing time. Use the same day key to keep equal dates in creation order.
const afterHours=hours=>now=>now+hours*3600000;
const deadlineDay=offset=>beijingDay(-offset,18,0);

// Region, example timestamp, scenario, state, optional deadline,
// optional local product suffix. Only seven confirmed products link to tickets.
const rows = [
  ['TH',earlierHour(5,12),'feedback',1,deadlineDay(7)],
  ['MY',earlierHour(9,35),'misleading',1,deadlineDay(13)],
  ['ID',beijingDay(2,15,17),'address',6],
  ['US',beijingDay(2,10,24),'mark',1,deadlineDay(5),0],
  ['TH',beijingDay(3,16,20),'feedback',1,deadlineDay(4)],
  ['MY',beijingDay(4,10,6),'deposit',6],
  ['PH',beijingDay(5,19,2),'linked',1,afterHours(41)],
  ['TH',beijingDay(5,14,8),'embargo',1,afterHours(30),2],
  ['US',beijingDay(5,11,2),'reply',6],
  ['VN',beijingDay(6,21,3),'shipment',4,deadlineDay(8)],
  ['TH',beijingDay(6,9,47),'mark',1,afterHours(54),3],
  ['PH',beijingDay(7,13,26),'late',2,deadlineDay(6)],
  ['ID',beijingDay(7,10,5),'category',1,deadlineDay(5),1],
  ['MY',beijingDay(8,17,22),'embargo',2,deadlineDay(6),2],
  ['US',beijingDay(9,15,41),'price',2,deadlineDay(5)],
  ['VN',beijingDay(9,15,37),'fake',8,afterHours(20),1],
  ['TH',beijingDay(10,13,3),'misleading',8,deadlineDay(4)],
  ['VN',beijingDay(10,12,11),'late',5,deadlineDay(-3)],
  ['PH',beijingDay(11,22,14),'fake',8,deadlineDay(5),2],
  ['SG',beijingDay(12,10,9),'reply',6],
  ['PH',beijingDay(13,8,50),'feedback',5,deadlineDay(-6)],
  ['VN',beijingDay(14,18,25),'cancel',5,deadlineDay(-7)],
  ['MY',beijingDay(15,11,58),'logistics',1,deadlineDay(6)],
  ['VN',beijingDay(16,9,54),'logistics',4,deadlineDay(-9)],
  ['TH',beijingDay(17,18,51),'late',5,deadlineDay(-10)],
  ['PH',beijingDay(19,16,7),'cancel',3,deadlineDay(-12)],
  ['ID',beijingDay(20,14,48),'category',3,deadlineDay(-6)],
  ['US',beijingDay(21,9,13),'late',3,deadlineDay(-14)],
  ['VN',beijingDay(22,20,18),'feedback',6],
  ['PH',beijingDay(24,11,19),'category',4,deadlineDay(-10)],
  ['TH',beijingDay(26,10,30),'category',3,deadlineDay(-12)],
  ['MY',beijingDay(29,19,33),'feedback',5,deadlineDay(-22)],
  ['TH',beijingDay(33,21,16),'cancel',4,deadlineDay(-26)],
  ['PH',beijingDay(36,10,45),'reply',6],
  ['VN',beijingDay(40,16,42),'mark',5,deadlineDay(-33)],
  ['US',beijingDay(44,20,5),'copyright',5,deadlineDay(-37)],
  ['SG',beijingDay(47,13,31),'price',3,deadlineDay(-33)],
  ['TH',beijingDay(52,12,44),'banned',5,deadlineDay(-45)],
  ['MY',beijingDay(58,9,40),'price',3,deadlineDay(-44)],
  ['US',beijingDay(63,14,37),'auth',4,deadlineDay(-56)],
  ['PH',beijingDay(70,14,28),'mark',5,deadlineDay(-63),2],
  ['TH',beijingDay(88,15,9),'mark',3,deadlineDay(-81),3]
];

export function demoViolations(region,now) {
  return rows.filter(([code])=>code===region).map(([,created,example,status,deadline,product],index)=>{
    const [type,reason,punishment]=examples[example];
    return {
      record_id:'V-'+region+'-'+index, create_time:created(now), type, reason, punishment,
      ...demoViolationFacts(example),
      ...(['服务指标','订单履约'].includes(type)?{violation_type:type+'违规'}:{}),
      ...(product!=null?{product_id:'P-'+region+'-'+product}:{}),
      affected_countries:[region], appeal_status:status,
      group_risk_l2:example==='linked',
      ...(['linked','deposit'].includes(example)?{order_limited:true}:{}),
      // The public fixture flags status 2 too. The due list still excludes
      // a ticket that is already under review.
      can_appeal:[1,2,8].includes(status),
      appeal_deadline:deadline?.(now)??null,
      suggestion:'请在卖家中心核对该条模拟记录和相关材料。'
    };
  });
}
