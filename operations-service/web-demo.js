// The public site's counts illustrate different scopes. Nothing here enters an
// overview response, an account store, a sync, or a write request.
import {months} from './web-money.js';

// These illustrative rates live only on the sample dataset. Never supply them
// to the account summary, apply them to saved stores, or cache them in storage.
export const demoRates = Object.freeze({USD:'7.01', GBP:'8.72', SGD:'5.24', THB:'0.21', IDR:'0.00044',
  MYR:'1.58', PHP:'0.12', VND:'0.00028'});
const decimal = n => n.toFixed(4);
function sampleFinance(region,index,now) {
  const day = 86400000;
  const observedAt = now-(index+1)*360000;
  const currency = region==='GB'?'GBP':region==='ID'?'IDR':'USD';
  const opened = region!=='ID';
  const balance = [120,1200,55,0,100,90,0,0][index];
  const frozen = region==='PH'?35:region==='VN'?90:0;
  const flows = [];
  const amount = region==='GB'?350:120;
  function flow(type,status,delta,age) {
    return {flow_id:'D-'+region+'-'+age,flow_type:type,status,currency,create_time:now-age*day,
      quote_amount:decimal(delta),payment_amount:decimal(delta*demoRates[currency]),fee:decimal(0),
      exchange_rate:String(demoRates[currency]),...(type===1?{statement_id:'SD-'+region,payment_method_code:'网银'}:{})};
  }
  if (['GB','SG'].includes(region)) flows.push(flow(4,'成功',-amount,8));
  if (region==='SG') flows.push(flow(4,'失败',-amount,10));
  if (opened && (balance || flows.length)) flows.push(flow(1,'成功',balance+(flows.length?amount:0),60));
  const deposit = {observedAt,value:{deposit_currency:currency,deposit_balance:opened?decimal(balance):'0',
    deposit_account:{opened,currency,margin_payable_amount:decimal(['MY','TH'].includes(region)?90:balance),
      ...(region==='MY'?{enough:false}:{}),margin_freeze_amount:decimal(frozen),
      margin_withdrawable_amount:decimal(region==='SG'?balance:0),...(frozen?{frozen_at:now-3*day}:{})},
    deposit_flows:flows, deposit_refunds:region==='GB'?[{refund_id:'RF-GB-01',currency,
      amount:decimal(amount),create_time:now-9*day,update_time:now-7*day}]:[]}};
  const code = ['SGD','USD','MYR','THB','PHP','VND','IDR','GBP'][index];
  const base = [2200,880,1900,48000,128000,81000000,12600000,480][index];
  const {thisMonth,lastMonth} = months(now);
  const payouts = [lastMonth+day*6,lastMonth+day*17,...(region==='VN'?[]:[thisMonth+Math.floor((now-thisMonth)/2)])];
  const statement = {currency:code, settled_amount:decimal(base), adjustment_amount:decimal(-5),
    paid_amount:decimal(base*0.8),unsettled_amount:decimal(base*0.65)};
  const funds = {observedAt,value:{funds:{statement, payouts_since:lastMonth-7*day,
    payouts:payouts.map((time,i)=>({
      payment_id:'P-'+region+'-'+i, started_at:time-2*day,paid_at:time,amount:decimal((800+100*i)*demoRates[code]),
      currency:'CNY',settle_currency:code,settle_amount:decimal(800+100*i),exchange_rate:Number(demoRates[code]).toFixed(6)
    }))}}};
  return {deposit,funds};
}

export function demoShops(now) {
  const day = 86400000;
  const examples = [
    ['SG','晴岛文具',100], ['US','野径家居',96,'北美家居店'], ['MY','榕树小铺',91],
    ['TH','海风百货',86], ['PH','飞鸟旅行',72], ['VN','白桦生活',41], ['ID','远岚日用',null]
  ];
  const active = examples.map(([region,name,score,remark], index) => {
    const key = 'demo-' + region;
    const observedAt = now - (index + 1) * 600000;
    const section = {observedAt, complete:true, attempt:'complete'};
    const violations = Array.from({length:6}, (_, n) => {
      const sequence = n * examples.length + index;
      const open = sequence < 12;
      return {
        record_id:'V-' + region + '-' + n, create_time:now - (sequence + 1) * 3600000,
        type:sequence < 5 ? '严重违规' : '政策合规', reason:n % 2 ? '商品规格信息不一致' : '商品图片与说明不一致',
        punishment:n % 2 ? '商品冻结' : '商品下架', can_appeal:open,
        appeal_deadline:open ? now + (sequence < 4 ? (sequence + 1) * 0.6 : sequence + 1) * day : null,
        appeal_status_label:open ? '未申诉' : sequence < 15 ? '申诉中' : '无需申诉',
        suggestion:'请核对商品图片、规格及详情页中的说明。'
      };
    });
    const reviews = Array.from({length:4}, (_, n) => ({
      review_id:'R-' + region + '-' + n, review_time:now - (n + 1) * day, star_level:1 + n % 2,
      is_replied:!index || n === 3, product_name:'便携水杯', product_id:'P-' + region + '-' + n,
      review_text:n % 2 ? '收到的颜色与图片不同。' : '杯盖有划痕。',
      reply_text:!index || n === 3 ? '已收到您的反馈，我们会核对商品。' : ''
    }));
    const summary = region === 'ID' ? undefined : {
      count:{observedAt,value:{count:[120,83,52,16,0,24][index]}},
      sps:{observedAt,value:{sps_score:[4.9,4.7,4.2,3.8,null,0][index]},
        ...(region === 'TH' ? {failedAt:now-60000} : {})},
      ...(region === 'MY' ? {growth:{observedAt,value:{order_limit:30}}} : {}),
      ...(region === 'PH' ? {growth:{observedAt,value:{order_limit:0}}} : {})
    };
    return {key, name, region, remark, sellerId:'DEMO-' + region, shopCode:'EX-' + region, ignored:false,
      summary:{...summary,...sampleFinance(region,index,now)},
      snapshot:{score:{...section,value:score}, shop_status:region === 'VN' ? 3 : 2,
        violations:{...section, records:violations,total:violations.length},
        reviews:{...section, records:reviews,total:reviews.length}}};
  });
  return [...active,{key:'demo-GB',name:'山谷工坊',region:'GB',sellerId:'DEMO-GB',shopCode:'EX-GB',
    shelved:true,ignored:false,snapshot:{violations:{records:[],total:0,complete:true,observedAt:now-day}},
    summary:{...sampleFinance('GB',7,now),identity:{observedAt:now-day,value:{shop_status:2}}}}];
}
