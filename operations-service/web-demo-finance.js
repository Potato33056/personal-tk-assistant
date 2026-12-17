// Only the labelled public demo uses this snapshot. Identifiers are local.
import {financeScope, fundsRow, units, toCny} from './web-money.js';

export const demoRates=Object.freeze({USD:'6.70',THB:'0.2085',MYR:'1.62',PHP:'0.1225',
  VND:'0.000283',SGD:'5.52',IDR:'0.000448',GBP:'8.94'});
const sampledAt=Date.parse('2026-12-16T11:47+08:00');
const day=86400000;
const beijingDay=ms=>Math.floor((ms+8*3600000)/day);
// In the public sample, payouts advance with the clock. Deposit events
// retain their Beijing hour and minute across visits on the same date.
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

// Age in milliseconds, received CNY and displayed settlement amount.
// The 85 public examples move with the viewing time. Retain their precise
// ages across Beijing month boundaries without storing original shop IDs.
// The two amounts are independent. Never back-calculate one from the other.
const payments={
  GB:[
    [301944663,'4459.87','498.87'], [992090500,'3648.23','408.08'],
    [1545518032,'1271.83','142.26'], [2119602026,'729.43','81.59'],
    [2666320242,'1854.97','207.49'], [3321939285,'4211.54','471.09'],
    [3934432058,'2367.64','264.84'], [4538076287,'3185.88','356.36'],
    [5175710685,'1714.77','191.81'], [5720236901,'4185.55','468.18'],
    [6379342179,'1644.34','183.93']
  ],
  US:[
    [205581566,'1724.17','257.34'], [881104048,'3168.60','472.93'],
    [1467266443,'608.26','90.78'], [2140011326,'3934.41','587.23'],
    [2667338231,'3357.03','501.05'], [3343216406,'4232.18','631.67'],
    [3904369090,'2734.94','408.20'], [4579484527,'4301.70','642.04'],
    [5229711124,'1435.82','214.30'], [5851954884,'2889.80','431.31'],
    [6430854114,'1943.91','290.14']
  ],
  MY:[
    [187822913,'778.95','480.83'], [706921160,'3663.99','2261.72'],
    [1295317435,'2583.86','1594.97'], [1917007900,'1996.32','1232.29'],
    [2520806220,'3946.33','2436.01'], [3134271524,'1502.51','927.48'],
    [3734399545,'3662.00','2260.49'], [4284185992,'701.91','433.28'],
    [4874806123,'3651.77','2254.18'], [5459349405,'3748.49','2313.89'],
    [6027575373,'2654.43','1638.54']
  ],
  TH:[
    [190871681,'1228.04','5889.89'], [796701377,'3763.52','18050.45'],
    [1473184413,'2623.43','12582.41'], [2052813870,'1438.91','6901.26'],
    [2576153143,'4110.94','19716.72'], [3099247492,'646.53','3100.85'],
    [3640506661,'4321.92','20728.63'], [4308460921,'2060.35','9881.77'],
    [4863708934,'2339.02','11218.32'], [5444045634,'3824.38','18342.33'],
    [6125937840,'3729.56','17887.57']
  ],
  ID:[
    [267873120,'3480.56','7769101'], [877074815,'2383.68','5320705'],
    [1438266825,'3348.99','7475424'], [1986246539,'2658.79','5934791'],
    [2550166065,'2600.34','5804329'], [3174254057,'1223.04','2730004'],
    [3712060466,'3761.04','8395177'], [4301454093,'4089.78','9128968'],
    [4910311232,'3965.35','8851232'], [5583028906,'3164.93','7064584'],
    [6168435663,'3352.91','7484170']
  ],
  SG:[
    [127894485,'3223.79','584.02'], [650560192,'600.06','108.71'],
    [1221749971,'2660.68','482.01'], [1817075002,'2708.52','490.67'],
    [2489047378,'3578.65','648.31'], [3034614440,'2880.71','521.87'],
    [3621694754,'702.90','127.34'], [4184359404,'2793.68','506.10'],
    [4730542549,'1281.18','232.10'], [5347904005,'1696.07','307.26'],
    [6010866275,'1457.70','264.08']
  ],
  PH:[
    [146603685,'3518.63','28723.55'], [816118862,'4019.73','32814.11'],
    [1408522945,'2676.20','21846.50'], [2078577523,'2858.42','23334.04'],
    [2675772709,'2491.09','20335.46'], [3236573756,'3615.98','29518.22'],
    [3833666273,'2583.75','21091.82'], [4358584359,'843.09','6882.38'],
    [5009166757,'1950.07','15918.91'], [5582581525,'2834.22','23136.46'],
    [6122630286,'3523.54','28763.57']
  ],
  VN:[
    [1930064840,'3902.12','13788397'], [2469558821,'1181.08','4173428'],
    [3150641617,'954.03','3371117'], [3805210632,'4402.22','15555539'],
    [4350831400,'3371.16','11912211'], [4963165326,'1915.10','6767129'],
    [5646575397,'797.74','2818856'], [6199500727,'2289.11','8088738']
  ]
};

function sampleFunds(region,now,observedAt) {
  const [currency,settled,adjustment,paid,unsettled]=statements[region];
  const statement={currency,settled_amount:decimal(settled),adjustment_amount:decimal(adjustment),
    paid_amount:decimal(paid),unsettled_amount:decimal(unsettled)};
  const payouts=payments[region].map(([age,amount,settle_amount],i)=>({
    payment_id:'P-'+region+'-'+i,payment_status:20,started_at:now-age-4000,paid_at:now-age,amount,currency:'CNY',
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
export function demoFinanceScope(shops,view,now) {
  if(view.page!=='deposits')return {...financeScope(shops,view,now,demoRates,demoFundsRow),demoRates:true};
  // Preserve equal-balance ties in this fixture only. Leave picker order,
  // explicit user sorts and account data independent of the example.
  const ordered=view.sort ? shops : [...shops].sort((a,b)=>sampleOrder.indexOf(a.region)-sampleOrder.indexOf(b.region));
  const scope=financeScope(ordered,view,now,demoRates);
  scope.shops=shops;
  return {...scope,demoRates:true};
}

function sampleDeposit(region,now,observedAt) {
  const currency=region==='GB'?'GBP':region==='ID'?'IDR':'USD';
  const [balance,topUp,when]=deposits[region];
  const margin=region==='US'?1500:['ID','GB'].includes(region)?0:90;
  const payable=region==='MY'?40:region==='TH'?90:0;
  const flows=[];
  function flow(type,subType,status,delta,time) {
    const create_time=depositTime(now,time);
    const record={flow_id:'D-'+region+'-'+flows.length,flow_type:type,flow_sub_type:subType,
      status,currency,create_time,quote_amount:decimal(delta)};
    if(type!==2)Object.assign(record,{payment_amount:decimal(delta*Number(demoRates[currency])),
      fee:decimal(0),exchange_rate:String(Number(demoRates[currency]))});
    if(type===1)Object.assign(record,{statement_id:'SD-'+region,payment_method_code:'个人网银'});
    flows.push(record);
  }
  if(region==='GB')flow(4,40,3,-400,'2026-12-06T15:47');
  if(region==='SG') {
    flow(4,40,3,-90,'2026-11-26T16:30');
    flow(4,40,4,-90,'2026-11-16T10:29');
  }
  if(region==='PH')flow(2,21,2,-30,'2026-12-12T20:39');
  if(region==='MY')flow(2,20,3,-40,'2026-12-12T11:06');
  if(topUp)flow(1,10,3,topUp,when);
  const account={opened:region!=='ID',currency,available_balance:decimal(balance),margin_amount:decimal(margin),
    margin_payable_amount:decimal(payable),margin_freeze_amount:decimal(region==='PH'?30:0),
    margin_withdraw_freeze_amount:decimal(0),margin_withdrawable_amount:decimal(region==='SG'?balance:0)};
  if(account.opened)account.enough=region!=='MY';
  if(region==='PH'||region==='VN')account.frozen_at=depositTime(now,region==='PH'?'2026-12-12T20:06':'2026-12-10T23:03');
  const refunds=region==='GB'?[{refund_id:'RF-GB-01',currency,amount:decimal(400),
    create_time:depositTime(now,'2026-12-06T14:02'),update_time:depositTime(now,'2026-12-08T14:02')}]:[];
  return {observedAt,first_frozen_at:account.frozen_at??null,value:{deposit_currency:currency,deposit_balance:decimal(balance),deposit_account:account,
    deposit_flows:flows,deposit_refunds:refunds}};
}

export function sampleFinance(region,now,observedAt) {
  return {deposit:sampleDeposit(region,now,observedAt),funds:sampleFunds(region,now,observedAt)};
}
