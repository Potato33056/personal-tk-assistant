import test from 'node:test';
import assert from 'node:assert/strict';
import {demoShops, demoRates} from '../operations-service/web-demo.js';
import {websiteScope,readView,pageUrl} from '../operations-service/web-filters.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';
import {homeDeposits} from '../operations-service/web-finance.js';
import {units,money,toCny,months,depositRow,financeScope,fundsRow} from '../operations-service/web-money.js';
const now=Date.UTC(2026,11,15);
const shops=demoShops(now);
const query=(page,options={},list=shops,demo=true)=>websiteScope(list,readView(new URL(pageUrl(page,options),'https://test.invalid')),now,{demo});
const render=scope=>renderWebsite(scope,{demo:true,empty:true});

test('103,135–139: eight shops, seven by default, two due, active scope and per-currency sorting',()=>{
  const initial=query('deposits');
  assert.equal(initial.total,7);
  assert.equal(initial.summary.count,8);
  assert.equal(initial.summary.withdrawn,1);
  assert.equal(initial.summary.closed,1);
  assert.equal(initial.visible[0].shop.key,'demo-US');
  const usd=initial.groups.find(g=>g.currency==='USD');
  assert.equal(usd.balance,15650000n);
  assert.equal(usd.frozen,1250000n);
  assert.equal(usd.locked,900000n);
  assert.equal(usd.count,6);
  const amount=homeDeposits(shops);
  assert.equal(amount.due,2);
  assert.equal(amount.shortage,1);
  assert.match(amount.html,/1,565\.00/);
  assert.doesNotMatch(amount.html,/英镑/);
  const due=query('deposits',{issue:'due'});
  assert.deepEqual(due.rows.map(row=>row.shop.key),['demo-MY','demo-TH']);
  assert.equal(due.rows[0].due,350000n);
  assert.equal(due.rows[1].shortage,false);
  assert.equal(due.view.withdraw,'all');
  assert.equal(due.summary.count,7);
  assert.equal(query('deposits',{withdraw:'all'}).total,8);
  assert.equal(query('deposits',{withdraw:'full'}).visible[0].shop.key,'demo-GB');
  assert.equal(query('deposits',{withdraw:'part'}).visible[0].shop.key,'demo-SG');
  assert.equal(query('deposits',{withdraw:'none'}).total,6);
  assert.equal(query('deposits',{shelf:'only'}).total,0);
  const closed=query('deposits',{currency:'USD',closed:'yes',groupSort:'count'});
  assert.equal(closed.summary.count,8);
  assert.equal(closed.total,1);
  assert.equal(closed.groups[0].currency,'USD');
  assert.equal(query('deposits',{sort:'available'}).rows[0].shop.region,'SG');
  assert.equal(query('deposits',{sort:'balance',direction:'asc'}).rows[0].balance,0n);
  assert.match(render(initial),/保证金管理/);
  assert.match(render(due),/平台判定不足额/);
});

test('137–141: no false withdrawal from refunds, failure or unrecognized numeric status',()=>{
  const shop=structuredClone(shops.at(-1));
  const value=shop.summary.deposit.value;
  assert.equal(depositRow(shop).state,'full');
  value.deposit_flows[0].status=2;
  assert.equal(depositRow(shop).state,'unknown');
  value.deposit_flows[0].status='失败';
  assert.equal(depositRow(shop).state,'none');
  value.deposit_flows=[];
  assert.equal(value.deposit_refunds.length,1);
  assert.equal(depositRow(shop).state,'none');
  value.deposit_account.enough=false;
  assert.equal(homeDeposits([shop]).due,0);
  shop.shelved=false;
  assert.equal(homeDeposits([shop]).due,1);
  assert.equal(depositRow(shop).due,null);
  assert.equal(depositRow({}).state,'unknown');
  assert.equal(depositRow({}).balance,null);
});

test('144–150: signed fixed-point calculations never mix currencies or reuse demo or transaction rates',()=>{
  const max=units('9999999999999999.9999');
  assert.equal(max+1n,100000000000000000000n);
  assert.equal(money(max,4),'9,999,999,999,999,999.9999');
  assert.equal(money(-123450n),'−12.35');
  assert.equal(money(null),'—');
  assert.equal(toCny(units('45.0000'),'USD',{'USD':'7.121234'}),3204555n);
  assert.equal(toCny(units('45.0000'),'USD'),null);
  const entry=structuredClone(shops[1]);
  const value=entry.summary.funds.value.funds;
  value.statement={currency:'USD',settled_amount:'100.0000',adjustment_amount:'-5.0000',paid_amount:'70.0000',unsettled_amount:'20.0000'};
  const row=fundsRow(entry,months(now));
  assert.equal(row.transit,450000n);
  assert.equal(row.estimate,null);
  assert.equal(fundsRow(entry,months(now),{USD:'7'}).estimate,3150000n);
  assert.equal(query('funds',{},shops,false).summary.estimate,null);
  assert.equal(query('deposits',{},shops,false).summary.estimate,null);
  assert.equal(query('deposits',{shop:'demo-GB',withdraw:'all'},shops,false).summary.estimate,null);
  assert.equal(query('funds',{closed:'yes'}).summary.count,8);
  assert.equal(query('funds',{closed:'yes'}).total,1);
  assert.equal(query('funds',{shelf:'active'}).summary.count,7);
  assert.ok(query('funds',{}).summary.estimate>0n);
  const last=query('funds',{}).rows.at(-1);
  assert.equal(query('funds',{sort:'asc'}).rows[0].shop.key,last.shop.key);
  assert.ok(query('funds',{sort:'current'}).rows[0].current.count);
});

test('145,148–152: Beijing success date, December rollover, no payout, unavailable and incomplete windows',()=>{
  const january=Date.UTC(2026,11,31,16), period=months(january+3600000);
  assert.equal(period.current,'1 月回款');
  assert.equal(period.previous,'12 月回款');
  assert.equal(period.lastMonth,Date.UTC(2026,10,30,16));
  const paid=(t,currency='CNY')=>({paid_at:t,started_at:january-86400000,amount:'123.4567',currency});
  const entry={observedAt:january,value:{funds:{payouts:[paid(january-1),paid(january),paid(null),paid(period.lastMonth),
    paid(period.lastMonth-1),paid(period.now+1)],payouts_since:january+1,payouts_capped:true}}};
  const read=()=>fundsRow({summary:{funds:entry}},period);
  const r=read();
  assert.equal(r.current.count,1);
  assert.equal(r.previous.count,2);
  assert.equal(r.currentSum,1234567n);
  assert.equal(r.previousSum,2469134n);
  assert.equal(r.latest.paid_at,january);
  assert.equal(r.partial,true);
  entry.value.funds.payouts=[paid(january,'USD'),paid(january+1)];
  assert.equal(read().currentSum,null);
  assert.equal(read().current.currencies.size,2);
  entry.value.funds.payouts=[];
  assert.equal(read().currentSum,0n);
  delete entry.value.funds.payouts;
  assert.equal(read().currentSum,null);
  assert.equal(read().current.count,null);
});

test('138,151–153: same seller on different sites, missing data, hostile labels and 20/50/100 paging',()=>{
  const list=Array.from({length:101},(_,i)=>({...shops[1],name:'<img src=x onerror=boom>',key:'S-'+i}));
  for(const page of ['deposits','funds']){
    assert.equal(query(page,{shop:list[0].sellerId},list).total,0);
    assert.equal(query(page,{shop:'S-2'},list).total,1);
    for(const size of [20,50,100]){
      const scope=query(page,{index:999,size:String(size)},list);
      assert.equal(scope.visible.length,1);
      assert.equal(scope.pageCount,Math.ceil(list.length/size));
      assert.equal(scope.view.index,scope.pageCount);
      assert.doesNotMatch(render(scope),/<img src=x/);
    }
    const missing=financeScope([{key:'x',region:'SG'}],{page},now,demoRates);
    assert.equal(missing.summary.estimate,null);
    assert.equal(missing.summary.known,0);
    assert.equal(missing.groups[0].missing,1);
    assert.match(render(missing),/未同步/);
    assert.doesNotMatch(render(missing),/NaN|undefined|Infinity/);
  }
});
