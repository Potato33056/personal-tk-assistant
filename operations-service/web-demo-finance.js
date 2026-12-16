// Only the labelled public demo uses this snapshot. Identifiers are local.
import {financeScope, fundsRow, units, toCny} from './web-money.js';

export const demoRates=Object.freeze({USD:'6.70',THB:'0.2085',MYR:'1.62',PHP:'0.1225',
  VND:'0.000283',SGD:'5.52',IDR:'0.000448',GBP:'8.94'});
const sampledAt=Date.parse('2026-12-16T11:47+08:00');
const day=86400000;
const beijingDay=ms=>Math.floor((ms+8*3600000)/day);
// In the public sample, payouts advance with the clock. Deposit events
// retain their Beijing hour and minute across visits on the same date.
const payoutTime=(now,stamp)=>Date.parse(stamp+'+08:00')+(now-sampledAt);
const depositTime=(now,stamp)=>Date.parse(stamp+'+08:00')+(beijingDay(now)-beijingDay(sampledAt))*day;
const decimal=n=>n.toFixed(4);

// Settlement currency, settled, adjustment, paid, unsettled. No seller codes,
// merchant IDs, source payment IDs or credentials are needed for these rows.
const statements={
  US:['USD',34351.65,-69.83,34196.40,1002.18],
  TH:['THB',1355006.83,-8.25,1354998.58,51966.78],
  MY:['MYR',111689.36,-350.71,108723.90,3473.27],
  PH:['PHP',1388519.22,-2599.65,1361701.35,141181.78],
  VN:['VND',664628315,-1349598,557959136,4721735.83],
  SG:['SGD',8016.47,-3.90,7829.48,2777.32],
  ID:['IDR',421350766,-481739,420869027,24397229.28],
  GB:['GBP',8350.69,-53.68,8297.01,490.37]
};

// Beijing date and time, received CNY, original settlement amount. The last
// two are independently displayed figures. Do not back-calculate one from the other.
const payments={
  GB:[
    ['12-12T23:53','4459.87','498.87'], ['12-05T00:11','3648.23','408.08'],
    ['11-28T14:27','1271.83','142.26'], ['11-21T22:59','729.43','81.59'],
    ['11-15T15:07','1854.97','207.49'], ['11-08T01:00','4211.54','471.09'],
    ['10-31T22:52','2367.64','264.84'], ['10-24T23:11','3185.88','356.36'],
    ['10-17T14:04','1714.77','191.81'], ['10-11T06:49','4185.55','468.18'],
    ['10-03T15:44','1644.34','183.93']
  ],
  US:[
    ['12-14T02:40','1724.17','257.34'], ['12-06T07:01','3168.60','472.93'],
    ['11-29T12:12','608.26','90.78'], ['11-21T17:19','3934.41','587.23'],
    ['11-15T14:51','3357.03','501.05'], ['11-07T19:06','4232.18','631.67'],
    ['11-01T07:14','2734.94','408.20'], ['10-24T11:42','4301.70','642.04'],
    ['10-16T23:04','1435.82','214.30'], ['10-09T18:14','2889.80','431.31'],
    ['10-03T01:25','1943.91','290.14']
  ],
  MY:[
    ['12-14T07:36','778.95','480.83'], ['12-08T07:24','3663.99','2261.72'],
    ['12-01T11:58','2583.86','1594.97'], ['11-24T07:16','1996.32','1232.29'],
    ['11-17T07:33','3946.33','2436.01'], ['11-10T05:08','1502.51','927.48'],
    ['11-03T06:26','3662.00','2260.49'], ['10-27T21:43','701.91','433.28'],
    ['10-21T01:40','3651.77','2254.18'], ['10-14T07:17','3748.49','2313.89'],
    ['10-07T17:27','2654.43','1638.54']
  ],
  TH:[
    ['12-14T06:45','1228.04','5889.89'], ['12-07T06:28','3763.52','18050.45'],
    ['11-29T10:33','2623.43','12582.41'], ['11-22T17:33','1438.91','6901.26'],
    ['11-16T16:10','4110.94','19716.72'], ['11-10T14:52','646.53','3100.85'],
    ['11-04T08:31','4321.92','20728.63'], ['10-27T14:59','2060.35','9881.77'],
    ['10-21T04:45','2339.02','11218.32'], ['10-14T11:32','3824.38','18342.33'],
    ['10-06T14:07','3729.56','17887.57']
  ],
  ID:[
    ['12-13T09:22','3480.56','7769101'], ['12-06T08:09','2383.68','5320705'],
    ['11-29T20:16','3348.99','7475424'], ['11-23T12:03','2658.79','5934791'],
    ['11-16T23:24','2600.34','5804329'], ['11-09T18:02','1223.04','2730004'],
    ['11-03T12:39','3761.04','8395177'], ['10-27T16:56','4089.78','9128968'],
    ['10-20T15:48','3965.35','8851232'], ['10-12T20:56','3164.93','7064584'],
    ['10-06T02:19','3352.91','7484170']
  ],
  SG:[
    ['12-15T00:15','3223.79','584.02'], ['12-08T23:04','600.06','108.71'],
    ['12-02T08:24','2660.68','482.01'], ['11-25T11:02','2708.52','490.67'],
    ['11-17T16:23','3578.65','648.31'], ['11-11T08:50','2880.71','521.87'],
    ['11-04T13:45','702.90','127.34'], ['10-29T01:27','2793.68','506.10'],
    ['10-22T17:44','1281.18','232.10'], ['10-15T14:15','1696.07','307.26'],
    ['10-07T22:06','1457.70','264.08']
  ],
  PH:[
    ['12-14T19:03','3518.63','28723.55'], ['12-07T01:05','4019.73','32814.11'],
    ['11-30T04:31','2676.20','21846.50'], ['11-22T10:24','2858.42','23334.04'],
    ['11-15T12:30','2491.09','20335.46'], ['11-09T00:44','3615.98','29518.22'],
    ['11-02T02:52','2583.75','21091.82'], ['10-27T01:04','843.09','6882.38'],
    ['10-19T12:21','1950.07','15918.91'], ['10-12T21:04','2834.22','23136.46'],
    ['10-06T15:03','3523.54','28763.57']
  ],
  VN:[
    ['11-24T03:39','3902.12','13788397'], ['11-17T21:47','1181.08','4173428'],
    ['11-10T00:36','954.03','3371117'], ['11-02T10:47','4402.22','15555539'],
    ['10-27T03:13','3371.16','11912211'], ['10-20T01:07','1915.10','6767129'],
    ['10-12T03:17','797.74','2818856'], ['10-05T17:42','2289.11','8088738']
  ]
};

function sampleFunds(region,now,observedAt) {
  const [currency,settled,adjustment,paid,unsettled]=statements[region];
  const statement={currency,settled_amount:decimal(settled),adjustment_amount:decimal(adjustment),
    paid_amount:decimal(paid),unsettled_amount:decimal(unsettled)};
  const payouts=payments[region].map(([time,amount,settle_amount],i)=>({
    payment_id:'P-'+region+'-'+i,paid_at:payoutTime(now,'2026-'+time),amount,currency:'CNY',
    settle_currency:currency,settle_amount,exchange_rate:Number(demoRates[currency]).toFixed(6)
  }));
  return {observedAt,value:{funds:{statement,payouts}}};
}

// The public VND breakdown uses whole units. Its table shows the actual
// subtotal to two decimals. Keep that observed total instead of inventing
// fractional components. The sample card adds the eight displayed CNY amounts.
export function demoFundsRow(shop,period,rates) {
  const row=fundsRow(shop,period,rates);
  if(shop.key!=='demo-'+shop.region || row.transit==null)return row;
  if(shop.region==='VN' && row.currency==='VND') {
    row.transit=units('110041316.84');
    row.estimate=toCny(row.transit,row.currency,rates);
  }
  if(row.estimate!=null)row.estimate=((row.estimate+(row.estimate<0n?-50n:50n))/100n)*100n;
  return row;
}

const deposits={
  // Balance, original top-up, top-up date, in the example's displayed order.
  US:[1500,1500,'2026-02-07T15:11'], PH:[90,90,'2026-06-19T10:30'],
  VN:[90,90,'2026-04-20T09:10'], SG:[90,180,'2026-03-31T14:24'],
  MY:[50,90,'2026-07-19T16:33'], TH:[0], ID:[0], GB:[0,400,'2025-11-11T13:50']
};
const sampleOrder=Object.keys(deposits);
// The public example has two independent figures. Do not infer a rule about
// closed shops or pending transactions from a single currency subtotal.
const frozenUsd={SG:0,US:0,MY:0,PH:30,VN:90,TH:0};
export function demoFinanceScope(shops,view,now) {
  if(view.page!=='deposits')return financeScope(shops,view,now,demoRates,demoFundsRow);
  // Preserve equal-balance ties in this fixture only. Leave picker order,
  // explicit user sorts and account data independent of the example.
  const ordered=view.sort ? shops : [...shops].sort((a,b)=>sampleOrder.indexOf(a.region)-sampleOrder.indexOf(b.region));
  const scope=financeScope(ordered,view,now,demoRates);
  scope.shops=shops;
  const usd=scope.groups.find(g=>g.currency==='USD');
  if(!usd || usd.missing || usd.count!==Object.keys(frozenUsd).length)return scope;
  const matches=Object.entries(frozenUsd).every(([region,amount])=>scope.base.some(row=>
    row.shop.key==='demo-'+region && row.shop.region===region && row.currency==='USD' &&
    row.frozen===units(String(amount))));
  if(matches)usd.sampleFrozen=units('90');
  return scope;
}

function sampleDeposit(region,now,observedAt) {
  const currency=region==='GB'?'GBP':region==='ID'?'IDR':'USD';
  const [balance,topUp,when]=deposits[region];
  const frozen=frozenUsd[region]??0;
  const flows=[];
  function flow(type,status,delta,time) {
    const create_time=depositTime(now,time);
    const record={flow_id:'D-'+region+'-'+flows.length,status,currency,create_time,quote_amount:decimal(delta)};
    // A descriptive label in the demo does not establish a numeric seller enum.
    if(type===null)record.sampleType='冻结/扣款';
    else Object.assign(record,{flow_type:type,payment_amount:decimal(delta*Number(demoRates[currency])),
      fee:decimal(0),exchange_rate:String(Number(demoRates[currency]))});
    if(type===1)Object.assign(record,{statement_id:'SD-'+region,payment_method_code:'个人网银'});
    flows.push(record);
  }
  if(region==='GB')flow(4,'成功',-400,'2026-12-06T15:47');
  if(region==='SG') {
    flow(4,'成功',-90,'2026-11-26T16:30');
    flow(4,'失败',-90,'2026-11-16T10:29');
  }
  if(region==='PH')flow(null,'待处理',-30,'2026-12-12T20:39');
  if(region==='MY')flow(null,'成功',-40,'2026-12-12T11:06');
  if(topUp)flow(1,'成功',topUp,when);
  const account={opened:region!=='ID',currency,margin_payable_amount:decimal(['MY','TH'].includes(region)?90:balance),
    margin_freeze_amount:decimal(frozen),margin_withdrawable_amount:decimal(region==='SG'?balance:0)};
  if(region==='MY')account.enough=false;
  if(frozen)account.frozen_at=depositTime(now,region==='PH'?'2026-12-12T20:06':'2026-12-10T23:03');
  const refunds=region==='GB'?[{refund_id:'RF-GB-01',currency,amount:decimal(400),
    create_time:depositTime(now,'2026-12-06T14:02'),update_time:depositTime(now,'2026-12-08T14:02')}]:[];
  return {observedAt,value:{deposit_currency:currency,deposit_balance:decimal(balance),deposit_account:account,
    deposit_flows:flows,deposit_refunds:refunds}};
}

export function sampleFinance(region,now,observedAt) {
  return {deposit:sampleDeposit(region,now,observedAt),funds:sampleFunds(region,now,observedAt)};
}
