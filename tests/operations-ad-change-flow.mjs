import assert from 'node:assert/strict';

export async function exerciseAdBatch(t,{page,context,base,api,ready,at,calls,choose,fit,shot,intercept}) {
  const operation=key=>at('[data-ad-operation="'+key+'"]');
  const select=id=>at('[data-ad-select="'+id+'"]');
  const row=id=>at('[data-ad-plan="'+id+'"]');
  const edit=id=>at('[data-ad-edit="'+id+'"]');
  const picked=at('[data-ad-picked]'),confirm=at('[data-ad-confirm]'),dialog=at('.web-ad-adjust[open]');
  const before=()=>calls.filter(c=>c==='POST '+api+'adjust').length;
  const cancel=()=>dialog.locator('footer [data-close]').click();
  const changes=dialog.locator('[data-ad-history-row]');
  const showHistory=async()=>{
    await at('[data-ad-history]').click();
    await changes.first().waitFor();
  };
  const receipt=part=>at('[data-ad-receipt]').filter({hasText:part}).waitFor();
  const clear=()=>at('[data-ad-clear]').click();
  const fill=async value=>{
    await at('[name=adFill]').fill(value);
    await at('[data-ad-fill]').click();
  };
  const verify=async part=>{await confirm.click();await receipt(part);await ready();};
  await t.test('184: page selection boundaries, clear, guarded edits, cancel and appearance',async()=>{
    const count=before();
    await choose('');
    assert.ok(await operation('enable').isDisabled());
    await at('[name=adSize]').selectOption('10');
    await at('[data-ad-all]').check();
    assert.match(await picked.textContent(),/已选 10/);
    await at('[data-ad-page="2"]').click();
    assert.equal(await at('[data-ad-all]').isChecked(),false);
    await at('[data-ad-all]').check();
    assert.match(await picked.textContent(),/已选 16/);
    await at('[data-ad-all]').uncheck();
    assert.match(await picked.textContent(),/已选 10/);
    await at('[data-ad-page="1"]').click();
    assert.equal(await at('[data-ad-all]').isChecked(),true);
    await at('[name=adQuery]').fill('收纳');
    assert.match(await picked.textContent(),/已选 1 /);
    await at('[name=adQuery]').fill('');
    assert.equal(await at('[data-ad-all]').evaluate(el=>el.indeterminate),true);
    const n=calls.length;
    await at('#appearance [name=theme]').selectOption('dark');
    await at('#appearance [name=density]').selectOption('compact');
    assert.equal(await select('8101/11001').isChecked(),true);
    assert.equal(calls.length,n);
    await clear();
    await at('[name=adSize]').selectOption('20');
    await at('[data-ad-all]').check();
    await operation('target').click();
    assert.equal(await dialog.locator('tbody tr').count(),16);
    for(const skip of ['不是按 ROI 出价','只能开关','计划详情没读到','与当前值相同'])
      assert.ok((await dialog.innerText()).includes(skip),skip);
    assert.ok(await confirm.isDisabled());
    await fill('2.33');
    assert.match(await dialog.innerText(),/最多一位小数/);
    assert.ok(await confirm.isDisabled());
    await fill('3.4');
    assert.ok(await confirm.isEnabled());
    await shot('batch-target',false);
    for(const width of [1280,768,390,320]){
      await page.setViewportSize({width,height:780});
      await fit();
      if(width<680){
        assert.equal(await dialog.locator('.ad-targets').evaluate(el=>el.scrollWidth<=el.clientWidth+1),true);
        assert.equal(await dialog.locator('[data-ad-edit]').first().isVisible(),true);
      }
      if(width===390)await shot('batch-mobile',false);
    }
    await cancel();
    assert.equal(before(),count);
    assert.match(await picked.textContent(),/已选 16/);
    await page.setViewportSize({width:1440,height:900});
    await clear();
  });
  await t.test('184: per-row mixed-currency budgets, skipped entries and two plans with the same number',async()=>{
    for(const id of ['8101/11001','8101/11006','8103/13001'])await select(id).check();
    await operation('budget').click();
    await fill('345.23');
    await edit('8101/11001').fill('0');
    assert.ok(await confirm.isDisabled());
    await edit('8101/11001').fill('233.127');
    assert.ok(await confirm.isDisabled());
    await edit('8101/11001').fill('233.12');
    assert.match(await dialog.innerText(),/将改 2 个，跳过 1 个/);
    await shot('batch-budget',false);
    await verify('已改 2 个');
    assert.match(await row('8101/11001').innerText(),/233.12 USD/);
    assert.match(await row('8101/11006').innerText(),/90.00 USD/);
    assert.match(await row('8102/11001').innerText(),/145.00 USD/);
    assert.match(await row('8103/13001').innerText(),/345.23 THB/);
    assert.equal(await at('[data-ad-select]:checked').count(),0);
    await select('8101/11001').check();
    await select('8102/11001').check();
    await operation('target').click();
    await fill('4.5');
    await verify('模拟改 ROI 目标 · 已改 2 个');
    assert.match(await row('8101/11001').innerText(),/4.50/);
    assert.match(await row('8102/11001').innerText(),/4.50/);
  });
  await t.test('184/193: manual history shows the original price and the confirmed result by advertiser and currency',async()=>{
    const count=before();
    await showHistory();
    assert.equal(await changes.count(),4);
    assert.match(await changes.filter({hasText:'233.12 USD'}).innerText(),/120\.00 USD/);
    assert.match(await changes.filter({hasText:'345.23 THB'}).innerText(),/8103/);
    assert.equal(await changes.filter({hasText:'4.50'}).count(),2);
    await shot('adjustments-dark',false);
    for(const width of [768,390,320]){
      await page.setViewportSize({width,height:800});
      await fit();
      if(width<680)assert.ok(await dialog.locator('.ad-targets').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
      if(width===390)await shot('adjustments-mobile',false);
    }
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1440,height:900});
    assert.equal(before(),count);
  });
  await t.test('184: status skip, isolated single toggle and a pre-existing plan in two independent tabs',async()=>{
    await choose('8101');
    await select('8101/11002').check();
    await select('8101/11003').check();
    await operation('enable').click();
    assert.match(await dialog.innerText(),/已经开着，跳过/);
    await verify('模拟开启 · 已改 1 个');
    assert.match(await row('8101/11003').innerText(),/投放中/);
    await row('8101/11003').locator('[data-ad-toggle]').click();
    await verify('模拟关闭 · 已改 1 个');
    const second=await context.newPage();
    try {
      await second.goto(base);
      await second.locator('[data-ad-toggle="8101/11002"]').waitFor();
      await select('8101/11001').check();
      await select('8101/11002').check();
      await operation('budget').click();
      await fill('251.11');
      await second.locator('[data-ad-toggle="8101/11002"]').click();
      await second.locator('[data-ad-confirm]').click();
      await second.locator('[data-ad-receipt]').filter({hasText:'已改 1 个'}).waitFor();
      await verify('已改 1 个，失败 1 个');
      assert.match(await at('[data-ad-receipt]').textContent(),/已有变更/);
      assert.match(await row('8101/11001').innerText(),/251.11/);
      assert.match(await row('8101/11002').innerText(),/已关/);
      assert.match(await row('8101/11002').innerText(),/60.00/);
      await shot('batch-conflict');
      await showHistory();
      const failed=changes.filter({hasText:'已有变更'});
      assert.equal(await failed.count(),1);
      assert.match(await failed.innerText(),/申请值 251\.11 USD/);
      for(const key of ['修改前','修改后'])assert.equal(await failed.locator('[data-caption="'+key+'"]').innerText(),'60.00 USD');
      assert.ok((await changes.allInnerTexts()).every(text=>text.includes('8101')&&!text.includes('8102')));
      await page.keyboard.press('Escape');
    } finally {await second.close();}
  });
  await t.test('184/193: response lost after an applied change, reload and lookup without a duplicate mutation',async()=>{
    const count=before();
    await select('8101/11001').check();
    await operation('disable').click();
    intercept(async route=>{await route.abort('timedout');return true;});
    await confirm.click();
    await receipt('待核对');
    assert.ok(await operation('disable').isDisabled());
    assert.ok(await row('8101/11001').locator('[data-ad-toggle]').isDisabled());
    await at('[data-ad-review]').click();
    await receipt('待核对');
    assert.equal(before(),count+1);
    intercept(null);
    await page.reload();
    await ready();
    await receipt('待核对');
    assert.match(await row('8101/11001').innerText(),/已关/);
    await showHistory();
    assert.match(await changes.first().innerText(),/关闭/);
    await page.keyboard.press('Escape');
    await receipt('待核对');
    assert.ok(await row('8101/11001').locator('[data-ad-toggle]').isDisabled());
    await at('[data-ad-review]').click();
    await receipt('模拟关闭 · 已改 1 个');
    assert.equal(before(),count+1);
    assert.equal(await page.evaluate(()=>sessionStorage.getItem('xinggui.sample.ad.pending')),null);
    assert.equal(await at('[data-ad-review]').count(),0);
    assert.equal(await row('8101/11001').locator('[data-ad-toggle]').isDisabled(),false);
    await choose('8102');
    await at('#appearance [name=theme]').selectOption('light');
    await at('#appearance [name=density]').selectOption('standard');
    await showHistory();
    assert.equal(await changes.count(),1);
    await shot('adjustments-light',false);
    await page.keyboard.press('Escape');
  });
  await t.test('184/193: a malformed reply is not confirmation, and a review never submits',async()=>{
    const count=before();
    await select('8102/12003').check();
    await operation('target').click();
    await fill('4.1');
    intercept(async(route,reply)=>{
      const result=JSON.parse(reply.body);
      result.rows[0].account='8101';
      await route.fulfill({status:200,json:result});
      return true;
    });
    await confirm.click();
    await receipt('待核对');
    await shot('batch-pending');
    intercept(null);
    await at('[data-ad-review]').click();
    await receipt('模拟改 ROI 目标 · 已改 1 个');
    assert.equal(before(),count+1);
    assert.match(await row('8102/12003').innerText(),/4.10/);
  });
}
