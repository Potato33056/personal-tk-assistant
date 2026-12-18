import assert from 'node:assert/strict';

// Intercept this tab only. The two sites share a seller ID and a clock but
// have different currencies and payout identifiers. Neither detail is present
// in the initial list and no other site's records should be read.
export async function checkPayouts(context,origin,shops,now) {
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  const errors=[],reads=[];
  page.on('pageerror',error=>errors.push(error.message));
  const sites=shops.slice(0,2);
  assert.equal(sites[0].sellerId,sites[1].sellerId);
  const overview=structuredClone(shops);
  const details=sites.map(({key},index)=>{
    const currency=index?'MXN':'THB',amount=index?'31.14':'55.08';
    const statement={currency,settled_amount:amount,adjustment_amount:'0',paid_amount:'0',unsettled_amount:'0'};
    const payout={amount,currency,paid_at:now-1000};
    overview[index].summary={funds:{observedAt:now,value:{funds:{statement,payouts:[payout]}}}};
    const record={...payout,payment_id:'900719925474099330'+index,payment_status:20,
      settle_amount:amount,settle_currency:currency,exchange_rate:index?'1.000000':'0.12345678901234567890'};
    return {key,group:'funds',entry:{observedAt:now,value:{funds:{statement,payouts:[record]}}}};
  });
  let outcome='';
  const routeName=origin+'/api/v1/finance/details';
  await page.route(origin+'/api/v1/overview',route=>route.fulfill({json:{healthEnabled:true,shops:overview}}));
  await page.route(routeName,async route=>{
    const body=route.request().postDataJSON();
    reads.push(body);
    const index=sites.findIndex(site=>site.key===body.key);
    if(index<0)return route.fulfill({status:400,json:{error:'未选中该店'}});
    const json=structuredClone(details[index]);
    if(outcome==='site')json.key=sites[1-index].key;
    if(outcome==='time')json.entry.observedAt--;
    if(outcome==='revision')json.entry.readRevision=1;
    return route.fulfill({json});
  });
  const at=s=>page.locator(s);
  const button=i=>at('[data-money-detail='+JSON.stringify(sites[i].key)+']');
  const payouts=at('.money-inline');
  const expected=i=>details[i].entry.value.funds.payouts[0];
  const read=async i=>{
    await button(i).click();
    await payouts.getByText(expected(i).payment_id,{exact:true}).waitFor();
  };
  const check=async ids=>{
    const got=await payouts.evaluateAll(rows=>rows.map(row=>[
      row.previousElementSibling.querySelector('.money-expand[aria-expanded=true]').dataset.moneyDetail,
      row.querySelector('tbody tr td:nth-child(2)').innerText,
      row.querySelector('tbody tr td:nth-child(4)').innerText,
      row.querySelector('tbody tr td:nth-child(6)').innerText
    ]));
    assert.equal(got.length,ids.length);
    for(const i of ids){
      const row=got.find(([key])=>key===sites[i].key);
      assert.equal(row?.[1],expected(i).payment_id);
      assert.ok(row[2].includes(expected(i).amount));
      assert.equal(row[3],expected(i).exchange_rate);
    }
  };
  const filter=(name,value)=>at('[data-money-filters] [name='+name+']').selectOption(value);
  const refresh=async()=>{
    await at('#session [data-action=refresh]').click();
    await at('#workspace[aria-busy=true]').waitFor({state:'detached'});
  };
  async function holdRead(){
    let respond;
    const waiting=new Promise(resolve=>{respond=resolve;});
    await page.route(routeName,route=>respond(route),{times:1});
    await button(0).click();
    const route=await waiting;
    return async status=>{
      const finished=page.waitForEvent('requestfinished',request=>request===route.request());
      await route.fulfill({status,json:status===200?details[0]:{error:'已失效'}});
      await finished;
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
    };
  }
  try {
    await page.goto(origin+'/tk/funds');
    await read(0);
    await read(1);
    await filter('sort','asc');
    await check([0,1]);
    await filter('currency','MXN');
    await check([1]);
    await filter('currency','');
    await at('[data-page-number="2"]').click();
    await check([]);
    await at('[data-page-number="1"]').click();
    await check([0,1]);
    assert.deepEqual(reads,sites.map(({key})=>({key,group:'funds',observedAt:now})));
    await button(0).click();
    await at('[data-money-size]').selectOption('50');
    await check([1]);
    await refresh();
    await check([]);
    for(outcome of ['site','time','revision']){
      await button(0).click();
      await payouts.getByText('明细和列表不一致，请刷新列表。',{exact:true}).waitFor();
      await filter('sort',outcome==='time'?'asc':'current');
      await check([]);
    }
    outcome='';
    overview[0].summary.funds.readRevision=details[0].entry.readRevision=2;
    await refresh();
    await read(0);
    assert.deepEqual(reads.at(-1),{key:sites[0].key,group:'funds',observedAt:now,readRevision:2});
    await filter('sort','asc');
    await check([0]);
    await button(0).click();
    await read(1);
    const deposit=at('.web-nav a[href="/tk/deposits"]').first();
    if(!await deposit.isVisible())await deposit.locator('xpath=ancestor::details/summary').click();
    await deposit.click();
    await at('.money-stores:not(.money-funds)').waitFor();
    await page.goBack();
    await button(1).waitFor();
    await check([]);
    const old=await holdRead();
    await filter('sort','current');
    await old(200);
    await check([]);
    await filter('sort','');
    await check([]);
    const previous=await holdRead();
    await refresh();
    await read(1);
    await previous(401);
    await check([1]);
    const expired=await holdRead();
    await filter('sort','asc');
    await check([1]);
    await expired(401);
    await at('#session').waitFor({state:'hidden'});
    await check([]);
    assert.equal(await page.getByText(expected(1).payment_id,{exact:true}).count(),0);
    assert.deepEqual(errors,[]);
  }finally{
    await page.close();
  }
}
