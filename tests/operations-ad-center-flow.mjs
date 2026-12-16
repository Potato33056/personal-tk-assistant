import assert from 'node:assert/strict';

export async function exerciseCenters(t,{page,base,at,ready,api,fit,shot,calls,intercept}) {
  const title=at('[data-ad-center]');
  const loaded=async tab=>at('[data-ad-center]:not([aria-busy]) [data-center-detail="'+tab+'"]').waitFor();
  const select=at('[name=bc]');
  const go=async tab=>{await at('[data-bc-tab="'+tab+'"]').click();await loaded(tab);};
  const rows=sel=>at('[data-center-detail] '+sel);
  await t.test('185: three business center tabs, connected status, platform roles and read-only assignment preview',async()=>{
    await page.goto(base+'/bc');
    await loaded('advertisers');
    assert.equal(await select.inputValue(),'9101');
    assert.equal(await rows('[data-bc-ad]').count(),4);
    assert.equal(await rows('[data-bc-plan]').count(),3);
    assert.match(await title.innerText(),/管理员/);
    assert.match(await rows('[data-bc-ad="8104"]').innerText(),/0.00 USD/);
    assert.match(await rows('[data-bc-ad="8201"]').innerText(),/审核中/);
    await shot('center-ads');
    const count=calls.length;
    await go('accounts');
    assert.equal(await rows('[data-bc-account]').count(),6);
    assert.equal(await rows('.bc-eligible').count(),2);
    assert.equal(await rows('[data-bc-link]').count(),3);
    assert.match(await rows('[data-bc-account="103"]').innerText(),/只当广告/);
    assert.doesNotMatch(await rows('[data-bc-account="103"]').innerText(),/能挂车/);
    assert.doesNotMatch(await rows('[data-bc-account="104"]').innerText(),/能挂车/);
    assert.match(await rows('[data-bc-account="105"]').innerText(),/—/);
    assert.ok(await title.getByText('授权新号',{exact:true}).isDisabled());
    await at('[data-bc-link="101"]').click();
    const dialog=at('dialog.web-bc-link[open]');
    assert.deepEqual(await dialog.locator('input').evaluateAll(x=>x.map(v=>v.value)),['8102','8104']);
    await dialog.locator('input').first().check();
    assert.match(await dialog.innerText(),/已选 1 个/);
    assert.ok(await dialog.getByText('绑定',{exact:true}).isDisabled());
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await go('shops');
    assert.equal(await rows('[data-bc-shop]').count(),5);
    assert.match(await rows('[data-bc-shop="s2"]').innerText(),/合作伙伴/);
    assert.match(await rows('[data-bc-shop="s6"]').innerText(),/还没授权/);
    assert.match(await rows('[data-bc-shop="s7"]').innerText(),/—/);
    assert.equal(calls.length,count);
    await shot('center-stores');
  });
  await t.test('185: member permissions, switched centers and multiple viewport sizes isolate data',async()=>{
    await select.selectOption('9102');await loaded('shops');
    assert.equal(await rows('[data-bc-shop]').count(),2);
    assert.doesNotMatch(await rows('table').innerText(),/合作方.*家居|US|北美/);
    await go('accounts');
    assert.equal(await rows('[data-bc-account]').count(),2);
    assert.equal(await rows('[data-bc-link]').count(),0);
    assert.equal(await rows('.bc-eligible').count(),1);
    await at('[data-center-refresh]').click();await loaded('accounts');
    assert.equal(await select.inputValue(),'9102');
    const count=calls.length;
    for(const [theme,density] of [['light','standard'],['dark','compact'],['system','standard']]){
      await at('#appearance [name=theme]').selectOption(theme);
      await at('#appearance [name=density]').selectOption(density);
      for(const width of [2560,1440,980,640,390,320]){
        await page.setViewportSize({width,height:820});await fit();
        assert.equal(await at('[data-bc-tab=accounts]').getAttribute('aria-pressed'),'true');
        assert.equal(await select.inputValue(),'9102');
        if(width===390&&theme==='dark')await shot('center-mobile');
      }
    }
    assert.equal(calls.length,count);
    await page.setViewportSize({width:1440,height:900});
    await select.selectOption('9101');await loaded('accounts');
    await shot('center-accounts');
  });
  await t.test('185: stale and invalid replies are discarded, advertiser navigation includes the correct ID',async()=>{
    let release,announce;
    const blocked=new Promise(r=>{release=r;});
    const first=new Promise(r=>{announce=r;});
    intercept(async(route,reply,input)=>{
      if(input.center==='9102'){announce();await blocked;}
    });
    await select.selectOption('9102');
    await first;
    assert.equal(await at('[data-bc-account]').count(),0);
    await select.selectOption('9101');await loaded('accounts');
    const response=page.waitForResponse(r=>r.url().endsWith(api+'center'));
    release();await response;
    await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
    assert.equal(await rows('[data-bc-account]').count(),6);
    intercept(async(route,reply)=>{
      const data=JSON.parse(reply.body);data.id='9102';
      await route.fulfill({status:200,json:data});return true;
    });
    await at('[data-center-refresh]').click();
    await title.locator('[role=alert]').waitFor();
    assert.equal(await rows('[data-bc-account]').count(),0);
    intercept(null);
    await at('[data-center-retry]').click();
    await loaded('accounts');
    await go('advertisers');
    await at('[data-bc-plan="8102"]').click();
    await ready();
    assert.equal(page.url(),base+'?advertiser=8102');
    assert.equal(await at('[name=adAccount]').inputValue(),'8102');
    const ids=await at('[data-ad-plan]').evaluateAll(xs=>xs.map(x=>x.dataset.adPlan));
    assert.equal(ids.length,4);
    assert.ok(ids.every(id=>id.startsWith('8102/')));
    await page.goBack();await loaded('advertisers');
    await page.goto(base+'?advertiser=8201');
    await at('[data-ad-error]').filter({hasText:'未找到'}).waitFor();
    assert.equal(await at('.ad-plans').count(),0);
    await at('[data-advertising] a[href="/tk/ads"]').click();await ready();
    assert.equal(await at('[name=adAccount]').inputValue(),'');
    await page.goto(base+'?advertiser=8102');await ready();
  });
}
