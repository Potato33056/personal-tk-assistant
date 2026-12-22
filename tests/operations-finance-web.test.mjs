import test from 'node:test';
import assert from 'node:assert/strict';
import {demoShops, demoRates} from '../operations-service/web-demo.js';
import {websiteScope,readView,pageUrl} from '../operations-service/web-filters.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';
import {homeDeposits} from '../operations-service/web-finance.js';
import {mergeFinance,publicShopSummary} from '../operations-service/finance-summary.mjs';
import {units,money,toCny,months,depositRow,financeScope,fundsRow} from '../operations-service/web-money.js';
import {flowType,flowStatus,withdrawalSucceeded,paymentLabel} from '../operations-service/web-finance-status.js';
const now=Date.UTC(2026,11,15);
const shops=demoShops(now);
const query=(page,options={},list=shops,demo=true)=>websiteScope(list,readView(new URL(pageUrl(page,options),'https://test.invalid')),now,{demo});
const render=scope=>renderWebsite(scope,{demo:true,empty:true});

test('141/142: show how to recover withdrawn shops only if the remaining filters really match',()=>{
  const full=query('deposits',{withdraw:'all'}).rows.find(r=>r.state==='full');
  assert.ok(full);
  const options={shop:full.shop.key};
  const empty=query('deposits',options);
  assert.equal(empty.total,0);
  assert.equal(empty.hiddenWithdrawn,1);
  assert.match(render(empty),/将「提取状态」切换到「全部状态」/);
  assert.equal(query('deposits',{...options,withdraw:'all'}).total,1);
  for(const other of [{...options,currency:'XYZ'},{...options,withdraw:'none'},{shop:'absent'},{shelf:'only',currency:'XYZ'}]){
    const scope=query('deposits',other);
    assert.equal(scope.hiddenWithdrawn,0);
    assert.doesNotMatch(render(scope),/将「提取状态」切换/);
  }
  assert.equal(query('funds',options).hiddenWithdrawn,0);
});

test('148/152: the demo uses the precise payment time at Beijing midnight, never its initiation time',()=>{
  const midnight=Date.parse('2027-01-01T00:00:00+08:00');
  const transition=midnight+301944663;
  const read=at=>websiteScope(demoShops(at),{page:'funds',shelf:'only'},at,{demo:true});
  const earlier=read(transition-1),later=read(transition);
  const single=later.rows[0];
  assert.equal(single.shop.region,'GB');
  assert.equal(single.latest.paid_at,midnight);
  assert.equal(single.latest.started_at,midnight-4000);
  assert.equal(earlier.rows[0].latest.paid_at,midnight-1);
  assert.equal(earlier.summary.current,0n);
  assert.equal(later.summary.current,units('4459.87'));
  assert.equal(earlier.summary.previous-later.summary.previous,units('4459.87'));
  const list=demoShops(transition).flatMap(s=>s.summary.funds.value.funds.payouts);
  assert.equal(list.length,85);
  assert.ok(list.every(r=>r.started_at===r.paid_at-4000&&r.paid_at>transition-75*86400000));
});

test('135/149/150/154: public rate lists follow the shelf selection for each card, without repricing paid yuan',()=>{
  const at=Date.parse('2026-12-17T18:37:00+08:00');
  const list=demoShops(at);
  const get=(page,shelf,extra={},demo=true)=>websiteScope(list,{page,shelf,...extra},at,{demo});
  const tips=scope=>[...render(scope).matchAll(/data-money-tip="([^"]*)"/g)].slice(0,scope.deposit?1:3)
    .map(([,t])=>[...t.matchAll(/1 ([^≈\n]+) ≈ ([0-9.]+) 元/g)].map(([,name,rate])=>name+' '+rate));
  const rates=['美金 6.70','泰铢 0.2085','马来西亚林吉特 1.62','菲律宾比索 0.1225',
    '越南盾 0.000283','新加坡元 5.52','印尼盾 0.000448','英镑 8.94'];
  for(const [shelf,expected,totals,depositCodes] of [
    ['',rates,['111043.10','50931.55','91653.80'],[7,6,0]],
    ['active',rates.slice(0,7),['106659.19','42823.45','81218.39'],[6,0]],
    ['only',rates.slice(7),['4383.91','8108.10','10435.41'],[7]]
  ]) {
    const funds=get('funds',shelf);
    assert.deepEqual(['estimate','current','previous'].map(k=>funds.summary[k]),totals.map(units));
    for(const month of ['current','previous'])assert.deepEqual(funds.valuationByCard[month].used,[]);
    assert.deepEqual(tips(funds),[expected,expected,expected]);
    assert.deepEqual(tips(get('deposits',shelf)),[depositCodes.map(i=>rates[i])]);
  }
  assert.deepEqual(tips(get('funds','',{currency:'GBP'})),[rates,rates,rates]);
  assert.deepEqual(tips(get('funds','',{},false)),[[],[],[]]);
  assert.deepEqual(tips(get('deposits','',{},false)),[[]]);
});

test('103,135–139: eight shops, seven by default, two due, active scope and per-currency sorting',()=>{
  const initial=query('deposits');
  assert.equal(initial.total,7);
  assert.equal(initial.summary.count,8);
  assert.equal(initial.summary.withdrawn,1);
  assert.equal(initial.summary.closed,1);
  assert.equal(initial.visible[0].shop.key,'demo-US');
  const usd=initial.groups.find(g=>g.currency==='USD');
  assert.equal(usd.balance,18200000n);
  assert.equal(usd.frozen,300000n);
  assert.equal(usd.locked,900000n);
  assert.equal(usd.count,6);
  const amount=homeDeposits(shops);
  assert.equal(amount.due,2);
  assert.equal(amount.shortage,1);
  assert.match(amount.html,/1,820\.00/);
  assert.doesNotMatch(amount.html,/英镑/);
  const due=query('deposits',{issue:'due'});
  assert.deepEqual(due.rows.map(row=>row.shop.key),['demo-MY','demo-TH']);
  assert.equal(due.rows[0].due,400000n);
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

test('115/138/141/151: a direct store link can find a withdrawn deposit without changing picker defaults',()=>{
  const id='9007199254740993128';
  const list=shops.map(s=>s.region==='GB'?{...s,sellerId:id}:s);
  const open=(params,sites=list,page='deposits')=>websiteScope(sites,
    readView(new URL('/tk/'+page+'?'+params,'https://test.invalid')),now);
  const keys=scope=>scope.rows.map(r=>r.shop.key);
  for(const suffix of ['', '&shopName=foreign','&shopName=%3Cfoo%3E']) {
    const scope=open('shop='+id+suffix);
    assert.deepEqual(keys(scope),['demo-GB']);
    assert.equal(scope.view.withdraw,'all');
    assert.equal(scope.visible[0].state,'full');
    assert.equal(scope.summary.count,8);
    assert.doesNotMatch(render(scope),/foreign|%3Cfoo|&lt;foo/);
    assert.deepEqual(keys(websiteScope(list,readView(new URL(pageUrl('deposits',scope.view),'https://test.invalid')),now)),['demo-GB']);
  }
  assert.equal(open('shopName='+id).total,7);
  assert.equal(open('shop=demo-GB').total,0);
  assert.equal(open('shop='+id+'&shelf=active').total,0);
  assert.equal(open('shop='+id+'&withdraw=open').view.withdraw,'');
  assert.equal(open('shop='+id+'&withdraw=open').total,0);
  assert.equal(open('shop='+id+'&withdraw=none').total,0);
  assert.deepEqual(keys(open('shop='+id+'&withdraw=full')),['demo-GB']);
  assert.deepEqual(keys(open('shop='+id+'&issue=due')),['demo-MY','demo-TH']);
  assert.deepEqual(keys(open('shop='+id+'&issue=not_enough')),['demo-MY']);
  assert.deepEqual(keys(open('shop='+id+'&issue=payable')),['demo-MY','demo-TH']);
  assert.equal(open('shop=demo-GB&issue=due').total,0);
  assert.equal(open('shop='+id+'&issue=due&withdraw=all').total,0);
  const conflict=list.map(s=>s.region==='TH'?{...s,sellerId:id}:s);
  for(const page of ['funds','deposits']) {
    assert.deepEqual(keys(open('shop='+id,list,page)),['demo-GB']);
    for(const issue of ['','&issue=due']) {
      assert.equal(open('shop='+id+issue+'&shopName=GB',conflict,page).total,0);
      assert.equal(open('shop=777'+issue,list,page).total,0);
      assert.equal(open('shop=demo-TH&shop='+id+issue,list,page).total,0);
    }
    assert.deepEqual(keys(open('shop=demo-GB&withdraw=all',conflict,page)),['demo-GB']);
  }
});

test('137/152/154: a shelved store keeps eleven receipts and two Beijing months separate from its refund',()=>{
  const when=Date.parse('2026-12-17T13:33:00+08:00');
  const sites=demoShops(when);
  const pick=page=>websiteScope(sites,readView(new URL('https://test.invalid/tk/'+page+'?shop=DEMO-GB')),when,{demo:true});
  const [fund]=pick('funds').rows;
  assert.equal(fund.transit,units('490.37'));
  assert.equal(fund.current.count,2);
  assert.equal(fund.previous.count,5);
  assert.equal(fund.current.currencies.get('CNY'),units('8108.10'));
  assert.equal(fund.previous.currencies.get('CNY'),units('10435.41'));
  assert.equal(fund.entry.value.funds.payouts.length,11);
  assert.equal(fund.latest.paid_at,Date.parse('2026-12-14T01:40:35.337+08:00'));
  const [gb]=pick('deposits').rows;
  assert.equal(gb.state,'full');
  assert.equal(gb.recent,units('400'));
  assert.equal(gb.last.create_time,Date.parse('2026-12-07T15:47:00+08:00'));
  assert.equal(gb.entry.value.deposit_flows.length,2);
  assert.equal(gb.entry.value.deposit_refunds.length,1);
});

test('103/136–138: freeze totals are independent of closed balances and list-only filters',()=>{
  for(const [options,visible,groups] of [[{},7,3],[{closed:'yes'},1,3],[{closed:'no'},6,3],
    [{shelf:'active'},7,2],[{withdraw:'full'},1,3],[{issue:'due'},2,2]]) {
    const scope=query('deposits',options);
    assert.equal(scope.total,visible);
    assert.equal(scope.groups.length,groups);
    const usd=scope.groups.find(g=>g.currency==='USD');
    assert.equal(usd.frozen,units('30'));
    assert.equal(usd.locked,units('90'));
    assert.match(render(scope),/封店余额 90\.00 美金。各店冻结明细合计 30\.00 美金/);
  }
  const us=shops.find(s=>s.region==='US');
  const edited=structuredClone(shops);
  edited.find(s=>s.region==='PH').summary.deposit.value.deposit_account.margin_freeze_amount='45';
  for(const list of [shops,shops.filter(s=>s!==us),shops.map(s=>s===us?{...s,key:'another'}:s),edited]) {
    const detail=list===edited?'45':'30';
    for(const demo of [true,false]) {
      const scope=query('deposits',{},list,demo);
      const usd=scope.groups.find(g=>g.currency==='USD');
      assert.equal(usd.locked,units('90'));
      assert.equal(usd.frozen,units(detail));
      assert.ok(render(scope).includes('各店冻结明细合计 '+detail+'.00 美金'));
    }
  }
  assert.doesNotMatch(render(query('deposits',{shelf:'only'})),/冻结明细合计/);
});

test('103/136/137: home shows closed balances, actual frozen values drive row and group sorts',()=>{
  const site=(key,shop_status,currency,balance,hold,withdrawalHold,shelved=false)=>({
    key,name:key,region:'TH',shelved,summary:{identity:{observedAt:now,value:{shop_status}},
      deposit:{observedAt:now,value:{deposit_currency:currency,deposit_balance:balance,deposit_flows:[],
        deposit_account:{opened:true,margin_freeze_amount:hold,margin_withdraw_freeze_amount:withdrawalHold,
          margin_debt_freeze_amount:'999.00'}}}}
  });
  const a=site('a',3,'USD','105.25','12.70','3.20');
  const b=site('b',2,'USD','200','16.5','10.75');
  const c=site('c',3,'THB','110','2','0');
  const d=site('d',3,'USD','8.25','2','1',true);
  const list=[a,b,c,d];
  const closed=homeDeposits(list,{groupSort:'locked'}).html;
  assert.match(closed,/泰铢[\s\S]*110\.00[\s\S]*美金[\s\S]*305\.25[\s\S]*105\.25/);
  assert.doesNotMatch(closed,/12\.70|113\.50/);
  const options={groupSort:'frozen',sort:'frozen',shelf:'active'};
  const scope=query('deposits',options,list,false);
  assert.deepEqual(scope.groups.map(g=>[g.currency,g.locked,g.frozen]),[
    ['USD',units('105.25'),units('43.15')],['THB',units('110'),units('2')]]);
  assert.deepEqual(scope.rows.map(r=>[r.shop.key,r.frozen]),[
    ['b',units('27.25')],['a',units('15.90')],['c',units('2')]]);
  assert.match(render(scope),/封店余额 105\.25 美金。各店冻结明细合计 43\.15 美金/);
  const reverse=query('deposits',{...options,groupDirection:'asc',direction:'asc'},list,false);
  assert.equal(reverse.groups[0].currency,'THB');
  assert.equal(reverse.rows[0].shop.key,'c');
  const all=query('deposits',{...options,shelf:''},list,false);
  assert.equal(all.groups[0].locked,units('113.5'));
  assert.equal(all.groups[0].currency,'USD');
  delete b.summary.deposit.value.deposit_account.margin_withdraw_freeze_amount;
  const partial=query('deposits',{},[a,b],false);
  assert.equal(partial.groups[0].locked,units('105.25'));
  assert.equal(partial.groups[0].frozen,null);
  assert.equal(depositRow(b).frozen,null);
  assert.match(render(partial),/保证金冻结 16\.50/);
  assert.match(render(partial),/部分店铺的冻结明细不完整/);
  delete b.summary.identity;
  assert.equal(query('deposits',{},[a,b],false).groups[0].locked,null);
  assert.doesNotMatch(homeDeposits([a,b]).html,/105\.25/);
  assert.equal(query('deposits',{},[site('normal',2,'USD','100','55','3')],false).groups[0].locked,0n);
});

test('137–139: public input values distinguish payable, required margin, available funds and platform decision',()=>{
  const rows=Object.fromEntries(shops.map(s=>[s.region,depositRow(s)]));
  for(const [region,margin,balance,payable,hold,shortage] of [
    ['US',1500,1500,0,0,false],['TH',90,0,90,0,false],['MY',90,50,40,0,true],
    ['PH',90,90,0,30,false],['VN',90,90,0,0,false],['SG',90,90,0,0,false],
    ['ID',0,0,0,0,false],['GB',0,0,0,0,false]
  ]) {
    const r=rows[region];
    assert.deepEqual([r.margin,r.balance,r.payable,r.hold,r.withdrawalHold,r.shortage],
      [...[margin,balance,payable,hold,0].map(n=>units(String(n))),shortage],region);
  }
  assert.equal(rows.VN.frozen,0n);
  assert.equal(rows.PH.frozen,units('30'));
  const profile=structuredClone(rows.MY.shop);
  const a=profile.summary.deposit.value.deposit_account;
  for(const [enough,payable,expected,priority] of [[true,'1.25',1,0],[null,'0.0001',1,0],
    [false,'0',1,1],[false,null,1,1],[true,null,0,0],[true,'-1',0,0]]) {
    Object.assign(a,{enough,margin_payable_amount:payable});
    const home=homeDeposits([profile]);
    assert.deepEqual([home.due,home.shortage],[expected,priority]);
    const scope=query('deposits',{issue:'due'},[profile],false);
    assert.equal(scope.total,expected);
    assert.equal(depositRow(profile).due,units(payable)>0n?units(payable):null);
  }
});

test('137/140: deposit event dates move by days, separately from refresh times and payouts',()=>{
  const at=stamp=>Date.parse(stamp+'+08:00');
  const data=stamp=>Object.fromEntries(demoShops(at(stamp)).map(s=>[s.region,s.summary]));
  const earlier=data('2026-12-10T12:00');
  assert.equal(earlier.PH.deposit.value.deposit_account.frozen_at,at('2026-12-06T20:06'));
  assert.equal(earlier.VN.deposit.value.deposit_account.frozen_at,at('2026-12-04T23:03'));
  const morning=data('2026-12-16T11:47'),afternoon=data('2026-12-16T15:31:47');
  const elapsed=at('2026-12-16T15:31:47')-at('2026-12-16T11:47');
  let flows=0;
  for(const [site,item] of Object.entries(afternoon)) {
    const first=morning[site];
    assert.deepEqual(item.deposit.value,first.deposit.value,site);
    assert.equal(item.deposit.observedAt-first.deposit.observedAt,elapsed);
    assert.equal(item.funds.value.funds.payouts[0].paid_at-first.funds.value.funds.payouts[0].paid_at,elapsed);
    flows+=item.deposit.value.deposit_flows.length;
  }
  assert.equal(flows,11);
  assert.equal(afternoon.PH.deposit.value.deposit_account.frozen_at,at('2026-12-12T20:06'));
  assert.equal(afternoon.PH.deposit.value.deposit_flows[0].create_time,at('2026-12-12T20:39'));
  assert.deepEqual(afternoon.SG.deposit.value.deposit_flows.map(r=>r.create_time),
    ['2026-11-26T16:30','2026-11-16T10:29','2026-03-31T14:24'].map(at));
  const {deposit_flows,deposit_refunds}=afternoon.GB.deposit.value;
  assert.equal(deposit_flows[0].create_time,at('2026-12-06T15:47'));
  assert.equal(deposit_refunds[0].create_time,at('2026-12-06T14:02'));
  assert.equal(deposit_refunds[0].update_time,at('2026-12-08T14:02'));
  const last=data('2026-12-16T23:59:59.999'),next=data('2026-12-17T00:00');
  assert.deepEqual(last.GB.deposit.value,afternoon.GB.deposit.value);
  assert.equal(next.GB.deposit.value.deposit_flows[1].create_time,at('2025-11-12T13:50'));
  assert.equal(next.GB.deposit.value.deposit_refunds[0].update_time,at('2026-12-09T14:02'));
  assert.equal(next.GB.deposit.observedAt-last.GB.deposit.observedAt,1);
});

test('135–139/149–150: example order and visual cues do not imply confirmed account status',()=>{
  const all={withdraw:'all'};
  const shuffled=[...shops].reverse();
  const sample=query('deposits',all,shuffled);
  assert.deepEqual(sample.visible.map(r=>r.shop.region),['US','PH','VN','SG','MY','TH','ID','GB']);
  assert.deepEqual(sample.shops,shuffled);
  const ties=scope=>scope.rows.filter(r=>r.balance===units('90')).map(r=>r.shop.region);
  assert.deepEqual(ties(query('deposits',all,shuffled,false)),ties(query('deposits',{...all,sort:'balance'},shuffled)));
  assert.deepEqual(ties(query('deposits',all,shuffled,false)),shuffled.filter(s=>['SG','VN','PH'].includes(s.region)).map(s=>s.region));
  const html=render(sample);
  assert.equal((html.match(/class="money-frozen"/g)||[]).length,1);
  assert.equal((html.match(/class="money-withdrawn"/g)||[]).length,2);
  for(const [tone,label] of [['danger','平台判定不足额'],['danger','封店'],['warning','待补缴 40.00 美金'],
    ['neutral','未开户'],['neutral','未提取'],['warning','部分提取'],['good','已提取']]) {
    assert.ok(html.includes(`data-tone="${tone}">${label}</span>`),label);
  }
  const unsynced=[{key:'unread',region:'US'}];
  const unknown=render(query('deposits',all,unsynced,false));
  assert.match(unknown,/data-tone="warning">待核对/);
  assert.doesNotMatch(unknown,/money-frozen|money-withdrawn|data-tone="good"|data-money-mark/);
  assert.doesNotMatch(render(query('funds',{},unsynced,false)),/data-tone="good"/);
  for(const content of [html,render(query('funds'))])assert.equal((content.match(/ops-stat overview-tile/g)||[]).length,4);
});

test('138/141: the public demo marks only unwithdrawn or partially withdrawn rows as eligible for the guide',()=>{
  for(const [withdraw,visible] of [['',7],['all',7],['none',6],['part',1],['full',0],['manual',0]]) {
    const html=render(query('deposits',{withdraw}));
    assert.equal((html.match(/data-money-mark/g)||[]).length,visible,withdraw);
  }
});

test('148/149: the moving public sample rolls exactly one GB payment into November at Beijing midnight',()=>{
  const scope=time=>{
    const at=Date.parse('2026-12-16T'+time+'+08:00');
    return websiteScope(demoShops(at),{page:'funds'},at,{demo:true});
  };
  const before=scope('12:53:52.057'),after=scope('12:53:52.058'),afternoon=scope('15:05');
  const uk=result=>result.rows.find(row=>row.shop.region==='GB');
  assert.equal(uk(before).entry.value.funds.payouts[6].paid_at,Date.parse('2026-10-31T23:59:59.999+08:00'));
  assert.equal(uk(after).entry.value.funds.payouts[6].paid_at,Date.parse('2026-11-01T00:00:00+08:00'));
  assert.equal(before.summary.previous,units('95311.35'));
  assert.equal(uk(before).previous.count,4);
  for(const result of [after,scope('12:55:00'),afternoon]){
    assert.equal(result.summary.estimate,units('111043.10'));
    assert.equal(result.summary.current,units('44906.36'));
    assert.equal(result.summary.previous,units('97678.99'));
    assert.equal(uk(result).previous.count,5);
    assert.equal(uk(result).previous.sum,units('10435.41'));
    assert.equal(uk(result).previous.sum-uk(before).previous.sum,units('2367.64'));
    assert.equal(result.rows.reduce((n,r)=>n+r.entry.value.funds.payouts.length,0),85);
  }
});

test('135–152: the labelled eight-site snapshot reconciles original amounts, eligible shops and both Beijing months',()=>{
  const at=Date.parse('2026-12-16T11:47+08:00'),list=demoShops(at);
  const scope=(page,opts={},demo=true)=>websiteScope(list,{page,...opts},at,{demo});
  const deposits=scope('deposits'),funds=scope('funds');
  assert.equal(deposits.summary.estimate,units('12194.00'));
  assert.deepEqual(deposits.groups.map(group=>group.currency),['GBP','IDR','USD']);
  assert.equal(deposits.visible.find(x=>x.shop.region==='PH').frozen,units('30'));
  assert.equal(deposits.visible.find(x=>x.shop.region==='VN').frozen,0n);
  assert.equal(deposits.visible.find(x=>x.shop.region==='SG').recent,units('90'));
  assert.equal(scope('deposits',{withdraw:'full'}).visible[0].recent,units('400'));
  assert.deepEqual(funds.rows.map(r=>r.shop.region),['VN','PH','SG','ID','TH','MY','US','GB']);
  assert.deepEqual(funds.groups.map(g=>[g.currency,money(g.transit),money(g.unsettled),money(g.estimate)]),[
    ['GBP','490.37','490.37','4,383.91'],['IDR','24,397,229.28','24,397,229.28','10,929.96'],
    ['MYR','6,088.02','3,473.27','9,862.59'],['PHP','165,400.00','141,181.78','20,261.50'],
    ['SGD','2,960.41','2,777.32','16,341.46'],['THB','51,966.78','51,966.78','10,835.07'],
    ['USD','1,087.60','1,002.18','7,286.92'],['VND','110,041,316.84','4,721,735.83','31,141.69']
  ]);
  assert.deepEqual(funds.rows.map(r=>[r.current.count,r.previous.count]),[[0,4],[2,5],[3,4],[2,5],[2,5],[3,4],[2,5],[2,4]]);
  assert.equal(funds.rows.reduce((n,r)=>n+r.entry.value.funds.payouts.length,0),85);
  assert.equal(funds.summary.estimate,units('111043.10'));
  assert.equal(funds.summary.current,units('44906.36'));
  assert.equal(funds.summary.previous,units('95311.35'));
  assert.equal(scope('funds',{sort:'current'}).rows[0].shop.region,'GB');
  const one=scope('funds',{shop:'demo-ID'});
  assert.deepEqual(one.summary,funds.summary);
  assert.equal(one.total,1);
  const shelf=scope('funds',{shelf:'only'});
  assert.equal(shelf.summary.estimate,units('4383.91'));
  assert.equal(shelf.summary.current,units('8108.10'));
  assert.match(render(shelf),/1 英镑 ≈ 8\.94 元/);
  assert.doesNotMatch(render(shelf),/1 美金 ≈/);
  assert.match(render(funds),/1 印尼盾 ≈ 0\.000448 元/);
  const own=scope('funds',{},false);
  assert.equal(own.summary.estimate,null);
  assert.equal(own.rows.find(r=>r.shop.region==='VN').transit,units('110041316.83'));
  assert.doesNotMatch(render(own),/演示汇率|111,043\.10|1 美金 ≈/);
});

test('147–151: statement breakdown uses signed values and its own saved observation, never the payout clock',()=>{
  const previous=Date.parse('2026-11-30T20:30+08:00');
  const entry={observedAt:now,fieldObservedAt:{statement:previous},value:{funds:{statement:{
    currency:'USD',settled_amount:'100',adjustment_amount:'-5',paid_amount:'70',unsettled_amount:'20'
  },statement_error:'failed',payouts:[]}}};
  const html=render(query('funds',{},[{key:'x',name:'<svg onload=alert(1)>',region:'US',summary:{funds:entry}}],false));
  assert.match(html,/已结算 100\.00 美金\n调整 −5\.00 美金\n减去已付款 70\.00 美金\n未结算 20\.00 美金/);
  assert.match(html,/同步于 2026-11-30 20:30（北京时间）\n本次未读全，沿用上次摘要/);
  assert.doesNotMatch(html,/<svg onload|1 美金 ≈/);
  delete entry.value.funds.statement;
  assert.doesNotMatch(render(query('funds',{},[{key:'x',summary:{funds:entry}}],false)),/的在途资金明细/);
});

test('103/129/146 first failure and a missing read never claim that older money was retained',()=>{
  const failed={key:'x',name:'模拟甲',region:'US',summary:{funds:{failedAt:now},deposit:{failedAt:now}}};
  const first=homeDeposits([failed]);
  assert.match(first.html,/1 家保证金读取失败/);
  assert.doesNotMatch(first.html,/尚未同步|沿用上次/);
  const mixed=homeDeposits([failed,{},shops[1]]);
  assert.match(mixed.html,/1 家尚未同步/);
  assert.match(mixed.html,/1 家保证金读取失败/);
  for(const page of ['funds','deposits']){
    const html=render(query(page,{},[failed],false));
    assert.match(html,/读取失败/);
    assert.doesNotMatch(html,/沿用上次|请登录星轨插件|暂无同步数据/);
    const missing=render(query(page,{},[{key:'x'}],false));
    assert.match(missing,/请登录星轨插件.*店铺后台.*按权限定期同步/);
    assert.doesNotMatch(missing,/读取商品列表首页|打开星轨商品管理/);
  }
  const old=structuredClone(shops[1]);
  old.summary.deposit.failedAt=now;
  assert.match(homeDeposits([old]).html,/1 家保证金沿用上次/);
  assert.match(render(query('deposits',{},[old],false)),/读取失败，沿用上次/);
});

test('funds identify the failed statement step without treating a missing balance as zero',()=>{
  const funds={payouts_since:months(now).lastMonth,payouts:[{paid_at:now-1,amount:'32.4500',currency:'CNY'}]};
  const entry={observedAt:now,value:{funds}};
  const scope=()=>query('funds',{},[{key:'x',name:'模拟泰国店',region:'TH',summary:{funds:entry}}],false);
  for(const [issue,error,text] of [
    ['settled_request','failed','已结算金额读取失败'],['adjustment_missing','incomplete','调整金额未返回'],
    ['paid_format','failed','已付款金额格式异常'],['unsettled_currency_missing','failed','未结算金额缺少币种'],
    ['settled_currency_invalid','failed','已结算币种格式异常'],['paid_currency_mismatch','failed','已付款币种与其他项不一致'],
    ['adjustment_limited','limited','调整金额读取受平台限流'],['paid_denied','denied','已付款金额无读取权限']
  ]){
    Object.assign(funds,{statement_error:error,statement_issue:issue});
    const view=scope(),html=render(view);
    assert.ok(html.includes(text),text);
    assert.equal(view.visible[0].transit,null);
    assert.match(html,/32\.45 人民币/);
    assert.doesNotMatch(html,/摘要未读全|沿用上次摘要/);
  }
  Object.assign(funds,{statement_error:'failed',statement_issue:'paid_request',
    statement:{currency:'THB',settled_amount:'4',adjustment_amount:'0',paid_amount:'2',unsettled_amount:'1'}});
  assert.equal(scope().visible[0].transit,30000n);
  assert.match(render(scope()),/已付款金额读取失败，沿用上次摘要/);
  funds.statement_issue='untrusted_debug_message';
  assert.doesNotMatch(render(scope()),/untrusted_debug_message/);
});

test('146–149 a payment-only result retains its time and never claims that the entire site is unsynced',()=>{
  const entry={observedAt:now,value:{funds:{statement_error:'failed',payouts_since:months(now).lastMonth,
    payouts:[{paid_at:now-1,amount:'10.0000',currency:'CNY'}]}}};
  const scope=query('funds',{},[{key:'x',name:'模拟甲',region:'US',summary:{funds:entry}}],false);
  assert.equal(scope.summary.known,0);
  assert.equal(scope.summary.current,100000n);
  assert.equal(scope.visible[0].transit,null);
  const html=render(scope);
  assert.match(html,/回款 <time title="2026-12-15 08:00"/);
  assert.match(html,/摘要未读全/);
  assert.doesNotMatch(html,/未同步|尚未同步|暂无同步数据|请登录星轨插件|沿用上次/);
  const funds=shops[0].summary.funds.value.funds;
  const only={observedAt:now,value:{funds:{statement:funds.statement,payouts_error:'failed'}}};
  const reverse=render(query('funds',{},[{key:'y',summary:{funds:only}}],false));
  assert.match(reverse,/回款读取失败/);
  assert.doesNotMatch(reverse,/尚未同步回款|沿用上次/);
});

test('132/133/146/152 per-field clocks still mark older data without a repeated error code',()=>{
  const old=Date.parse('2026-11-30T20:30+08:00');
  const {funds,deposit}=structuredClone(shops[0].summary);
  const partial=mergeFinance({...funds,observedAt:old},'funds',now,{funds:{statement:funds.value.funds.statement}});
  const html=render(query('funds',{},[{key:'x',summary:{funds:partial}}],false));
  assert.match(html,/摘要 <time title="2026-12-15 08:00"/);
  assert.match(html,/回款 <time title="2026-11-30 20:30"/);
  assert.match(html,/回款沿用上次/);
  const {deposit_flows,deposit_refunds,...account}=deposit.value;
  const retained=mergeFinance({...deposit,observedAt:old},'deposit',now,account);
  const status=render(query('deposits',{},[{key:'a',summary:publicShopSummary({deposit:retained},true)}],false));
  assert.match(status,/流水沿用上次/);
  assert.match(status,/退款沿用上次/);
});

test('T17: permission denials remain per section and a failed first read has no saved amounts or timestamp',()=>{
  const entry={failedAt:now,value:{funds:{statement_error:'denied',payouts_error:'denied'}}};
  const shop={key:'a',summary:{funds:entry}};
  const html=render(query('funds',{},[shop],false));
  assert.match(html,/摘要无读取权限/);
  assert.match(html,/回款无读取权限/);
  assert.doesNotMatch(html,/沿用上次|请登录星轨插件|暂无同步数据|<time title=/);
  assert.doesNotMatch(render(query('home',{},[shop],false)),/最近成功读取/);
  const {funds,deposit}=structuredClone(shops[0].summary);
  funds.value.funds.payouts_error='denied';
  deposit.value.deposit_account.refunds_error='denied';
  shop.summary={funds,deposit};
  const kept=render(query('funds',{},[shop],false));
  assert.match(kept,/回款无读取权限，沿用上次/);
  assert.doesNotMatch(kept,/摘要无读取权限|沿用上次摘要/);
  const status=render(query('deposits',{},[shop],false));
  assert.match(status,/退款无读取权限/);
  assert.doesNotMatch(status,/流水无读取权限/);
});

test('T17: separate successful reads keep their own clocks without reporting failures',()=>{
  const old=Date.parse('2026-12-14T20:30+08:00');
  const {funds,deposit}=structuredClone(shops[0].summary);
  funds.observedAt=deposit.observedAt=now;
  funds.fieldObservedAt={statement:old};
  deposit.fieldObservedAt={deposit_flows:old};
  const shop={key:'a',summary:{funds,deposit}};
  const page=name=>render(query(name,{},[shop],false));
  assert.doesNotMatch(page('home'),/最近读取失败或不完整/);
  assert.match(page('deposits'),/<small>流水沿用上次<\/small>/);
  const statement=page('funds');
  assert.match(statement,/同步于 2026-12-14 20:30（北京时间）/);
  assert.doesNotMatch(statement,/本次未读全/);
  funds.fieldObservedAt={payouts:old};
  const scope=query('funds',{},[shop],false);
  scope.openPayouts=new Map([[shop,{key:shop.key,entry:funds}]]);
  assert.match(render(scope),/笔 · 同步于 2026-12-14 20:30/);
  assert.doesNotMatch(render(scope),/本次未读全/);
  funds.value.funds.payouts_error='failed';
  assert.match(render(scope),/本次未读全，沿用上次记录/);
  assert.match(page('home'),/1 家最近读取失败或不完整/);
});

test('132/137/140: the 11 sample flows agree with the signed-in list projection and drawer',()=>{
  const flows=shops.flatMap(shop=>shop.summary.deposit.value.deposit_flows.map(row=>[shop.region,row]));
  assert.equal(flows.length,11);
  assert.deepEqual(flows.filter(([,row])=>row.flow_type!==1)
    .map(([site,r])=>[site,r.flow_sub_type,flowType(r),flowStatus(r),withdrawalSucceeded(r)]).sort(),[
    ['GB',40,'提现','成功',true],['MY',20,'冻结/扣款','成功',false],['PH',21,'冻结/扣款','待处理',false],
    ['SG',40,'提现','成功',true],['SG',40,'提现','失败',false]].sort());
  assert.equal(flows.filter(([,row])=>flowType(row)==='充值' && flowStatus(row)==='成功').length,6);
  for(const shop of shops) {
    const projected=publicShopSummary(shop.summary,true).deposit;
    const a=depositRow(shop),b=depositRow({summary:{deposit:projected}});
    assert.deepEqual([a.state,a.recent,a.last?.create_time],[b.state,b.recent,b.last?.create_time]);
    assert.doesNotMatch(JSON.stringify(projected),/flow_id|refund_id|payment_method|statement_id/);
  }
});

test('137–140: only type 4 + status 3 or the equivalent legacy label confirms a withdrawal',()=>{
  const shop=structuredClone(shops.at(-1));
  const data=shop.summary.deposit.value;
  for(const [flow_type,status,label,state] of [
    [4,3,'成功','full'],['4','3','成功','full'],[4,'成功','成功','full'],[4,2,'待处理','unknown'],
    [4,4,'失败','none'],[4,'失败','失败','none'],[4,0,0,'unknown'],[4,null,'—','unknown'],
    [4,'03','03','unknown'],[4,23,23,'unknown'],[5,3,'成功','none'],[2,3,'成功','none']
  ]) {
    const flow={flow_type,status,create_time:now-9000,quote_amount:'-50.0000'};
    data.deposit_flows=[flow];
    assert.equal(flowStatus(flow),label);
    assert.equal(withdrawalSucceeded(flow),state==='full');
    for (const summary of [shop.summary,publicShopSummary(shop.summary,true)]) {
      const row=depositRow({summary});
      assert.equal(row.state,state);
      assert.equal(row.recent,state==='full'?500000n:null);
    }
  }
  for(const [flow_type,label] of [[5,'充值/提现'],[0,'类型 0'],['04','类型 04'],['constructor','类型 constructor'],[null,'—']])
    assert.equal(flowType({flow_type}),label);
  data.deposit_flows=[{flow_type:4,status:3},{flow_type:4,status:2}];
  assert.equal(depositRow(shop).state,'unknown');
  data.deposit_flows.pop();
  data.flows_capped=true;
  assert.equal(depositRow(shop).state,'unknown');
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
  assert.equal(money(1n),'0.0001');
  assert.equal(money(-1n),'−0.0001');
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
  assert.equal(read().currentSum,null);
  assert.equal(read().current.count,null);
  assert.equal(read().current.partial,true);
  delete entry.value.funds.payouts;
  assert.equal(read().currentSum,null);
  assert.equal(read().current.count,null);
});

test('T09–T10: old inconsistent balances and partial statements never contribute a made-up amount',()=>{
  const deposit={observedAt:now,value:{deposit_balance:'12.3450',deposit_currency:'USD',
    deposit_account:{opened:true,available_balance:'12345.0000'}}};
  const shop={key:'a',summary:publicShopSummary({deposit},true,now)};
  assert.equal(depositRow(shop).balance,null);
  assert.match(homeDeposits([shop],{},now).html,/1 家保证金余额待核对/);
  assert.equal(financeScope([shop],{page:'deposits'},now,{USD:'7'}).summary.estimate,null);
  const statement={currency:'THB',settled_amount:'80',adjustment_amount:'5',unsettled_amount:'20'};
  shop.summary.funds={observedAt:now,value:{funds:{statement}}};
  const read=()=>financeScope([shop],{page:'funds'},now,{THB:'1'});
  for (const [paid,expected] of [[null,null],['0','105'],['25','80']]) {
    statement.paid_amount=paid;
    assert.equal(read().rows[0].transit,units(expected));
    assert.equal(read().summary.estimate,units(expected));
  }
  statement.currency=null;
  assert.equal(read().rows[0].transit,null);
  assert.match(render(read()),/摘要待核对/);
});

test('T13: an empty partial month remains unknown in rows and totals, while confirmed records stay visible',()=>{
  const {lastMonth,thisMonth}=months(now);
  const shop=values=>({key:'a',summary:publicShopSummary({funds:{observedAt:now,value:{funds:values}}},true,now)});
  const read=values=>financeScope([shop(values)],{page:'funds'},now);
  for (const data of [
    {payouts_since:thisMonth+1},{payouts_since:lastMonth,payouts_capped:true},{payouts_since:null},
    {payouts_since:lastMonth,payouts:[{payment_status:20,paid_at:null}]},
    {payouts_since:lastMonth,payouts:[{payment_status:null,paid_at:now}]},
  ]) {
    const scope=read({payouts:[],...data});
    assert.equal(scope.rows[0].current.count,null);
    assert.equal(scope.rows[0].current.sum,null);
    assert.equal(scope.summary.current,null);
    assert.equal(scope.summary.paymentCoverage,0);
    assert.match(render(scope),/回款覆盖有限/);
    assert.doesNotMatch(render(scope),/>0\.00<|¥0\.00/);
  }
  const full=read({payouts_since:lastMonth,payouts:[]});
  assert.equal(full.summary.current,0n);
  assert.equal(full.rows[0].current.count,0);
  const partial=read({payouts_since:thisMonth+1,payouts:[{paid_at:now,currency:'CNY',amount:'1.25'}]});
  assert.equal(partial.summary.current,units('1.25'));
  assert.match(render(partial),/已读 1 笔/);
  const tiny={payouts_since:lastMonth,payouts:[{paid_at:now,currency:'CNY',amount:'0.0049'}]};
  const pair=financeScope([shop(tiny),{...shop(tiny),key:'b'}],{page:'funds'},now);
  assert.equal(pair.summary.current,units('0.01'));
  const small={paid_at:now,currency:'THB',amount:'0.0050'};
  const single=shop({payouts_since:lastMonth,payouts:[small,small]});
  assert.equal(fundsRow(single,months(now),{THB:'0.01'}).currentSum,units('0.0001'));
});

test('T14: no inferred freeze or stale top-up request, active ignored stores still count',()=>{
  const shop={key:'a',ignored:true,summary:{identity:{observedAt:now,value:{shop_status:3}},
    deposit:{observedAt:now,value:{deposit_balance:'25',deposit_currency:'THB',deposit_account:{opened:true,
      margin_freeze_amount:'0',margin_withdraw_freeze_amount:'0',enough:false,margin_payable_amount:'2'}}}}};
  const home=()=>homeDeposits([shop],{},now);
  const list=()=>financeScope([shop],{page:'deposits',issue:'due'},now);
  assert.equal(list().rows[0].frozen,0n);
  assert.equal(list().groups[0].locked,units('25'));
  assert.match(home().html,/封店余额/);
  assert.doesNotMatch(home().html,/封店冻结/);
  assert.equal(home().due,1);
  shop.shelved=true;
  assert.equal(home().due,0);
  assert.equal(list().total,0);
  shop.shelved=false;
  const entry=shop.summary.deposit;
  entry.failedAt=now;
  assert.equal(home().unknownDue,1);
  assert.equal(home().due,0);
  assert.equal(list().total,0);
  delete entry.failedAt;
  entry.observedAt=now-30*86400000;
  assert.equal(list().total,1);
  entry.observedAt--;
  assert.equal(home().unknownDue,1);
  assert.equal(home().due,0);
  assert.equal(list().total,0);
  assert.equal(list().base[0].balance,units('25'));
});

test('145/148/152: direct and projected records reject conflicting status even with a success timestamp',()=>{
  const period=months(now);
  const sample=shops.flatMap(s=>s.summary.funds.value.funds.payouts);
  assert.equal(sample.length,85);
  assert.ok(sample.every(r=>r.payment_status===20 && paymentLabel(r,now)==='付款成功'));
  const payment=(payment_status,paid_at,amount='500.0000')=>({payment_status,paid_at,amount,currency:'CNY'});
  const payouts=[payment(20,period.thisMonth-1,'1.0000'),payment(20,period.thisMonth,'2.0000'),
    payment(0,now-1),payment(10,period.thisMonth-1),payment(99,now),payment(null,now),
    payment(20,null),payment(20,now+1),payment(20,0)];
  const entry={observedAt:now,value:{funds:{payouts,payouts_since:period.lastMonth}}};
  const summary={funds:entry};
  const list=publicShopSummary(summary,true,now);
  assert.deepEqual(list.funds.value.funds.payouts.map(r=>r.amount),['1.0000','2.0000']);
  assert.equal(publicShopSummary(summary,true,now+1).funds.value.funds.payouts.length,3);
  assert.equal(payouts.length,9);
  assert.doesNotMatch(JSON.stringify(list),/payment_status|payment_id/);
  for (const data of [summary,list]) {
    const row=fundsRow({summary:data},period);
    assert.equal(row.current.count,1);
    assert.equal(row.previous.count,1);
    assert.equal(row.currentSum,20000n);
    assert.equal(row.previousSum,10000n);
    assert.equal(row.latest.paid_at,period.thisMonth);
  }
  assert.deepEqual(payouts.map(r=>paymentLabel(r,now)),['付款成功','付款成功','未确认付款','未确认付款','未确认付款','待核对','待核对','待核对','待核对']);
  assert.equal(paymentLabel({paid_at:now},now),'付款成功');
  assert.equal(paymentLabel({paid_at:now,payment_status:10},now),'未确认付款');
});

test('103/130: a successful unopened account without a currency stays distinct from a missing snapshot',()=>{
  const shop={summary:{deposit:{observedAt:now,value:{deposit_balance:'0',deposit_account:{opened:false}}}}};
  const card=homeDeposits([shop]);
  assert.equal(card.due,0);
  assert.match(card.html,/1 家已同步但未开户/);
  assert.doesNotMatch(card.html,/尚未同步|请登录星轨插件/);
  const mixed=homeDeposits([shop,{},shops[1]]);
  assert.match(mixed.html,/1 家已同步但未开户，1 家尚未同步/);
  assert.match(mixed.html,/1,500\.00/);
  assert.match(homeDeposits([{}]).html,/尚未同步保证金。请登录星轨插件.*店铺后台.*按权限定期同步/);
  assert.doesNotMatch(homeDeposits([{}]).html,/商品列表首页/);
  assert.doesNotMatch(homeDeposits([{shelved:true}]).html,/请登录星轨插件|尚未同步保证金/);
});

test('137–138: retained withdrawal history cannot establish full withdrawal from a new zero balance',()=>{
  const old=structuredClone(shops[0].summary.deposit);
  const fresh={...old.value,deposit_balance:'0.0000',deposit_account:{...old.value.deposit_account,flows_error:'failed'}};
  delete fresh.deposit_flows;
  assert.equal(depositRow(shops[0]).state,'part');
  const merged=mergeFinance(old,'deposit',now,fresh);
  const shop={key:'retained',summary:publicShopSummary({deposit:merged},true)};
  const scope=query('deposits',{},[shop],false);
  assert.equal(scope.total,1);
  assert.equal(scope.summary.withdrawn,0);
  assert.equal(scope.visible[0].state,'unknown');
  assert.equal(scope.visible[0].recent,900000n);
  assert.equal(scope.groups[0].full,null);
  assert.match(render(scope),/已提取店铺<\/span><strong>—<\/strong>/);
  const noWithdrawal={...shop,summary:{deposit:{...old,value:{...old.value,deposit_flows:[]}}}};
  const known=query('deposits',{},[noWithdrawal],false);
  assert.equal(known.groups[0].full,0);
  assert.match(render(known),/已提取店铺<\/span><strong>0<\/strong>/);
  assert.match(render(scope),/流水沿用上次/);
  assert.equal(query('deposits',{withdraw:'full'},[shop],false).total,0);
  for(const [margin_amount,state] of [['90.0000','part'],['0.0000','full'],[null,'unknown']]) {
    const restored=mergeFinance(merged,'deposit',now+1,{...old.value,deposit_balance:'0.0000',
      deposit_account:{...old.value.deposit_account,available_balance:'0.0000',margin_amount}});
    const refreshed={summary:{deposit:restored}};
    assert.equal(depositRow(refreshed).state,state);
    assert.equal(query('deposits',{withdraw:'full'},[refreshed],false).total,state==='full'?1:0);
  }
});

test('145–149: retained payout snapshot cannot manufacture a zero for a month never read',()=>{
  const {thisMonth,lastMonth}=months(now);
  const prior={observedAt:thisMonth-1,value:{funds:{payouts:[],payouts_since:lastMonth-86400000}}};
  const statement=shops[0].summary.funds.value.funds.statement;
  const merged=mergeFinance(prior,'funds',now,{funds:{statement,payouts_error:'failed'}});
  const old={key:'old',summary:publicShopSummary({funds:merged},true)};
  const scope=query('funds',{},[old],false);
  assert.equal(scope.summary.known,1);
  assert.equal(scope.summary.current,null);
  assert.equal(scope.summary.paymentCoverage,0);
  assert.equal(scope.summary.previous,0n);
  assert.equal(scope.summary.previousPaymentCoverage,1);
  assert.equal(scope.visible[0].current.count,null);
  assert.match(render(scope),/已有记录未覆盖该月/);
  const fresh={key:'first',summary:{funds:{observedAt:thisMonth,value:{funds:{payouts:[],payouts_since:thisMonth}}}}};
  const recent=query('funds',{},[fresh],false);
  assert.equal(recent.summary.current,0n);
  assert.equal(recent.summary.previous,null);
  assert.equal(recent.summary.previousPaymentCoverage,0);
  const both=query('funds',{},[old,fresh],false);
  assert.equal(both.summary.paymentCoverage,1);
  assert.equal(both.summary.previousPaymentCoverage,1);
  assert.equal(both.summary.current,null);
  assert.equal(both.summary.previous,null);
  assert.match(render(both),/仅计已读的付款成功记录/);
});

test('148/149/151: the moving US receipt crosses Beijing midnight once and all three public sort orders reconcile',()=>{
  const view=(stamp,sort='')=>websiteScope(demoShops(stamp),readView(new URL(pageUrl('funds',{sort}),'https://test.invalid')),stamp,{demo:true});
  const crossing=Date.parse('2026-12-17T23:34:26.443+08:00');
  const before=view(crossing-1),after=view(crossing);
  assert.equal(after.summary.current-before.summary.current,units('608.26'));
  assert.equal(before.summary.previous-after.summary.previous,units('608.26'));
  const us=scope=>scope.rows.find(r=>r.shop.region==='US');
  assert.equal(us(after).current.count,us(before).current.count+1);
  assert.equal(us(before).previous.count,us(after).previous.count+1);
  const stamp=Date.parse('2026-12-18T00:28:00+08:00');
  for(const [sort,order] of [['','VN PH SG ID TH MY US GB'],['asc','GB US MY TH ID SG PH VN'],['current','PH ID GB MY SG US TH VN']]){
    const s=view(stamp,sort);
    assert.equal(s.rows.map(r=>r.shop.region).join(' '),order);
    assert.equal(s.summary.current,units('51539.81'));
    assert.equal(s.summary.previous,units('91045.54'));
    assert.equal(s.summary.estimate,units('111043.10'));
  }
});

test('147/149/150/151: round a single shop once in yuan, including just below half a cent',()=>{
  const shop=(key,currency,amount)=>({key,sellerId:key,region:'TH',summary:{funds:{observedAt:now,value:{
    funds:{statement:{currency,settled_amount:amount,adjustment_amount:'0',paid_amount:'0',unsettled_amount:'0'}}
  }}}});
  const scope=(list,rates)=>financeScope(list,{page:'funds'},now,rates);
  for(const [currency,rate,amount,expected] of [
    ['THB',demoRates.THB,'2.23','0.46'],
    ['PHP',demoRates.PHP,'1.51','0.18'],
    ['VND',demoRates.VND,'17.50','0.00'],
    ['USD','1.00499','1','1.00'],
    ['USD','1.005','1','1.01'],
    ['USD','1.005','-1','-1.00'],
    ['USD','1.005000000001','-1','-1.01'],
    ['GBP','8.04','-0.125','-1.00'],
    ['GBP','8.04','0.125','1.01'],
    ['THB',demoRates.THB,'9876543210123456.7890','2059259259310740.74']
  ]){
    const s=scope([shop('1',currency,amount)],{[currency]:rate});
    assert.equal(s.rows[0].transit,units(amount));
    assert.equal(s.summary.estimate,units(expected),amount);
    assert.equal(s.groups[0].estimate,s.summary.estimate);
    assert.equal(s.rows[0].estimate,s.summary.estimate,currency+' '+amount);
  }
  // Rounding each row first must not change the currency subtotal.
  const both=scope([shop('a','THB','2.23'),shop('b','THB','2.23')],demoRates);
  assert.deepEqual(both.rows.map(row=>row.estimate),[4600n,4600n]);
  assert.equal(both.summary.estimate,9300n);
  assert.equal(both.groups[0].estimate,9300n);
  assert.equal(scope([shop('z','THB','2.23')]).rows[0].estimate,null);
  const demo=query('funds');
  for(const row of demo.rows)assert.equal(row.estimate,demo.groups.find(g=>g.currency===row.currency).estimate);
  assert.equal(demo.summary.estimate,units('111043.10'));
});

test('150–151: missing rates preserve same-currency order, signed values, real zeros and unknown amounts',()=>{
  const make=(key,n,amounts=[['USD',n]])=>({key,summary:{funds:{observedAt:now,value:{funds:{
    statement:{currency:'THB',settled_amount:n,adjustment_amount:'0',paid_amount:'0',unsettled_amount:'0'},
    payouts_since:months(now).lastMonth,payouts:amounts.map(([currency,amount])=>({paid_at:now,amount,currency}))
  }}}}});
  const list=[make('none','0',[]),make('small','5',[['USD','3'],['USD','2']]),make('high','90'),
    make('negative','-2'),{key:'missing'},make('higher','90.0001')];
  const rank=(sort,rows=list)=>query('funds',{sort},rows,false).rows.map(r=>r.shop.key);
  assert.deepEqual(rank(''),['higher','high','small','none','negative','missing']);
  assert.deepEqual(rank('asc'),['negative','none','small','high','higher','missing']);
  assert.deepEqual(rank('current'),rank(''));
  const multi=[make('mixed','100',[['USD','5'],['CNY','1']]),make('incomplete','99',[['USD','40'],['USD',null]]),
    make('a','2',[['JPY','90']]),make('b','1',[['JPY','100']]),make('empty','0',[])];
  assert.deepEqual(rank('current',multi),['b','a','empty','mixed','incomplete']);
  const page=query('funds',{sort:'current'},multi,false);
  assert.equal(page.summary.current,null);
  assert.match(render(page),/仅在同币种内排序/);
  assert.equal(page.rows[2].currentSum,0n);
});

test('135/136/138/139: quote the currency subtotal once, keep shortage separate from a payable and retain the original sort when no rates exist',()=>{
  const store=(key,currency,balance,enough=true,payable='0',shelved=false)=>({key,name:key,shelved,summary:{deposit:{
    observedAt:now,value:{deposit_balance:balance,deposit_currency:currency,deposit_flows:[],
      deposit_account:{opened:true,enough,margin_payable_amount:payable,margin_withdrawable_amount:balance}}
  }}});
  const source=[store('a','USD','0.0049',false),store('b','USD','0.0049',true,'5'),
    store('c','THB','1',false,'1'),store('d','JPY','0'),store('e','SGD','50',true,'20',true)];
  const read=(view={},rates={USD:'1.0',THB:'0.15'})=>financeScope(source,{page:'deposits',...view},now,rates);
  const full=read();
  assert.equal(full.summary.estimate,units('0.16'));
  assert.deepEqual(full.valuationByCard.estimate.missing,['SGD']);
  assert.deepEqual(full.valuationByCard.estimate.used,['THB','USD']);
  assert.match(render(full),/新加坡元 没有汇率，未计入人民币合计/);
  assert.match(render(full),/1 泰铢 ≈ 0\.1500 元/);
  assert.match(render(full),/1 美金 ≈ 1\.00 元/);
  assert.doesNotMatch(render(full),/日元 没有汇率|演示汇率/);
  assert.equal(read({currency:'USD'}).summary.estimate,full.summary.estimate);
  assert.equal(read({shelf:'only'}).summary.estimate,null);
  assert.equal(read({shelf:'active'}).valuationByCard.estimate.missing.length,0);
  assert.equal(read({},{USD:'0',THB:'NaN',SGD:'-7',JPY:'<img>'}).summary.estimate,null);
  assert.deepEqual(read({},Object.create({SGD:'30'})).valuationByCard.estimate.used,[]);
  const keys=options=>read(options).rows.map(row=>row.shop.key);
  assert.deepEqual(keys({issue:'payable',sort:'balance',direction:'asc'}),['c','b']);
  assert.deepEqual(keys({issue:'not_enough'}),['c','a']);
  assert.deepEqual(keys({issue:'due'}),['c','a','b']);
  assert.deepEqual(keys({issue:'payable',shelf:'only'}),['e']);
  assert.deepEqual(keys({issue:'bad'}),keys({}));
  const ranked=read({sort:'available',groupSort:'balance'},{USD:'1.00',THB:'0.15',SGD:'0.001'});
  assert.equal(ranked.rows[0].shop.key,'c');
  assert.equal(ranked.groups[0].currency,'THB');
  assert.equal(read({sort:'available'},{}).rows[0].shop.key,'e');
});

test('137: only an explicit first freeze supplies the time, independent of flows, dates, and shop closure',()=>{
  const closed=structuredClone(shops.find(shop=>shop.region==='VN'));
  const entry=closed.summary.deposit;
  const show=()=>render(query('deposits',{},[closed],false));
  entry.first_frozen_at=Date.parse('2026-12-12T13:02+08:00');
  entry.value.deposit_flows=[{flow_type:2,create_time:now}];
  assert.match(show(),/冻结于 2026-12-12 13:02/);
  for(const missing of [null,0,-1,Number.MAX_SAFE_INTEGER,'2026-12-12','<svg>']){
    entry.first_frozen_at=missing;
    assert.doesNotMatch(show(),/冻结于|<svg>/);
    assert.doesNotMatch(show(),/封店，暂时取不出/);
  }
  delete entry.first_frozen_at;
  assert.equal(depositRow(closed).frozenAt,entry.value.deposit_account.frozen_at);
  entry.value.deposit_account.frozen_at=null;
  closed.snapshot.shop_status=2;
  assert.doesNotMatch(show(),/冻结于|封店，暂时取不出/);
});

test('149–151: scope follows shelving, mixed currencies use only confirmed quotes, statements and payment months stay separate',()=>{
  const payout=(currency,amount,paid_at=now)=>({currency,amount,paid_at,exchange_rate:'88.88',settle_currency:'GBP'});
  const make=(key,currency,amount,payouts=[],shelved=false)=>({key,shelved,summary:{funds:{observedAt:now,value:{funds:{
    statement:{currency,settled_amount:amount,paid_amount:'0',unsettled_amount:'0',adjustment_amount:'0'},payouts
  }}}}});
  const list=[make('a','THB','100',[payout('JPY','60'),payout('CNY','2.12'),payout('GBP','5',months(now).thisMonth-1)]),
    make('b','USD','2',[payout('THB','6')]),make('c','CNY','5'),make('d','EUR','20',[payout('EUR','2')],true)];
  const read=(view={},rates={USD:'6.7',THB:'0.1'})=>financeScope(list,{page:'funds',...view},now,rates);
  const scope=read();
  assert.equal(scope.summary.estimate,units('28.40'));
  assert.equal(scope.summary.current,units('2.72'));
  assert.equal(scope.summary.previous,null);
  assert.deepEqual(scope.valuationByCard.estimate.missing,['EUR']);
  assert.deepEqual(scope.valuationByCard.current.missing,['EUR','JPY']);
  assert.deepEqual(scope.valuationByCard.previous.missing,['GBP']);
  assert.deepEqual(scope.rows.map(r=>r.shop.key),['b','a','c','d']);
  assert.deepEqual(read({sort:'asc'}).rows.map(r=>r.shop.key),['c','a','b','d']);
  assert.deepEqual(read({shop:'b'}).summary,scope.summary);
  assert.deepEqual(read({shelf:'active'}).valuationByCard.current.missing,['JPY']);
  assert.equal(read({shelf:'only'}).summary.current,null);
  const no=read({},{});
  assert.equal(no.summary.estimate,units('5'));
  assert.equal(no.summary.current,units('2.12'));
  assert.equal(no.summary.previous,null);
  assert.match(render(no),/欧元、泰铢、美金 没有汇率/);
  assert.match(render(scope),/欧元、日元 没有汇率/);
  assert.match(render(scope),/英镑 没有汇率/);
  assert.doesNotMatch(render(scope),/88\.88|1 人民币 ≈/);
  const signed=financeScope([make('a','USD','-5.005'),make('b','SGD','10')],{page:'funds'},now,{USD:'1',SGD:'1.000496'});
  assert.deepEqual(signed.groups.map(group=>group.estimate),[units('10'),units('-5')]);
  assert.equal(signed.summary.estimate,units('5'));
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
