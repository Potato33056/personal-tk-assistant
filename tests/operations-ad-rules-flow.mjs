import assert from 'node:assert/strict';

export async function exerciseRules(t,{page,base,api,ready,at,calls,choose,fit,shot,intercept}){
  const url=base+'/rules',root=at('[data-ad-rules]'),edit=at('.web-rule-editor[open]');
  const d=s=>edit.locator(s),act=(key,target=root)=>target.locator('[data-rule="'+key+'"]').first();
  const main=async()=>{await at('[data-ad-rules]:not([aria-busy]) [data-rule-main]').waitFor();};
  const open=async()=>{await page.goto(url);await main();};
  const changes=()=>calls.filter(c=>c==='POST '+api+'rules-change').length;
  const writes=()=>calls.filter(c=>['adjust','submit'].some(k=>c==='POST '+api+k)).length;
  const group=at('[data-group="0"]');
  const was=writes();
  async function submit(button){
    const wait=page.waitForResponse(r=>r.url().endsWith(api+'rules'));
    await button.click();await wait;await main();
  }
  const save=()=>submit(d('[data-save]'));
  const close=()=>d('header [data-close]').click();
  const preview=async()=>{
    await d('[data-preview]').click();
    await d('[data-preview-output] h3').waitFor();
  };
  await t.test('192: nine templates, individual ROI overrides, independent schedules, whole shop exclusions and narrow layouts',async()=>{
    await page.setViewportSize({width:1440,height:900});
    await open();
    const before=changes();
    await act('starter').click();
    assert.equal(await d('[data-template]').count(),9);
    assert.equal(await d('[data-enabled]:checked').count(),6);
    const param=(i,k)=>d('[data-template="'+i+'"] [data-param="'+k+'"]');
    await d('[data-break-even]').fill('2.4');
    assert.equal(await param(2,'roi').inputValue(),'2.4');
    assert.equal(await param(3,'roi').inputValue(),'3.6');
    assert.equal(await param(6,'roi').inputValue(),'2.4');
    await param(3,'roi').fill('4');
    await d('[data-template="2"] [data-frequency]').selectOption('daily');
    await d('[data-break-even]').scrollIntoViewIfNeeded();
    await shot('rule-starters',false);
    await d('[data-whole=s3]').check();
    assert.equal(await d('[data-one="8102/11001"]').isDisabled(),true);
    assert.equal(await d('[data-one="8102/12003"]').isChecked(),false);
    assert.equal(await d('[data-one="8102/12004"]').count(),0);
    await d('[data-one="8102/12003"]').check();
    assert.match(await d('[data-scope-total]').innerText(),/大促计划/);
    await d('[data-one="8102/12003"]').uncheck();
    await d('[data-scope-search]').fill('花架');
    assert.equal(await d('[data-one]').count(),1);
    await d('[data-scope-search]').clear();
    await d('[data-whole=s1]').check();
    await d('[data-whole=s2]').check();
    await preview();
    assert.ok(await d('[data-result=hit]').count()>0);
    assert.equal(changes(),before);
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:880});
      await fit();
      if(width===390){
        await d('[data-scope-total]').scrollIntoViewIfNeeded();await shot('rule-scope-390',false);
      }
    }
    await save();
    assert.equal(await group.locator('[data-rule-index]').count(),6);
    assert.match(await group.innerText(),/ROI ≥ 4/);
    assert.match(await group.locator('[data-rule-index="2"]').innerText(),/每天一次/);
    assert.equal(await at('[data-rule-log] [data-no-record]').count(),1);
    await submit(act('trial',group));
    assert.match(await at('[data-rule-notice]').innerText(),/未修改广告/);
    assert.ok(await at('[data-rule-log] [data-result=hit]').count()>0);
    assert.equal(await at('[data-rule-log] [data-result=miss]').count(),0);
    await at('[data-log-filter]').selectOption('failed');
    assert.match(await at('[data-rule-log]').innerText(),/读取计划详情失败/);
    await at('[data-log-filter]').selectOption('unknown');
    assert.match(await at('[data-rule-log]').innerText(),/未读到/);
    await at('[data-log-filter]').selectOption('executed');
    await at('[data-history-example] summary').click();
    assert.match(await at('[data-history-example]').innerText(),/历史示例/);
    assert.equal(writes(),was);
  });
  await t.test('190/192: budget and CPA generators, condition limits, edit, copy, batch and retained log',async()=>{
    await open();
    await at('#appearance [name=theme]').selectOption('dark');
    await at('#appearance [name=density]').selectOption('compact');
    await main();
    await act('generator').click();
    assert.equal(await d('[data-generation] li').count(),4);
    await d('[data-param=usage]').fill('9');
    assert.match(await d('[data-generation]').innerText(),/10～100/);
    await d('[data-generator]').selectOption('cpa');
    assert.equal(await d('[data-param=scale]').inputValue(),'500');
    await d('[data-destination]').selectOption({index:1});
    await shot('rule-generator-dark',false);
    await save();
    assert.equal(await group.locator('[data-rule-index]').count(),10);
    await act('create',group).click();
    assert.equal(await d('[data-starter] option').count(),8);
    await d('[data-starter]').selectOption('3');
    for(let i=0;i<4;i++)await d('[data-add-condition]').click();
    assert.equal(await d('[data-add-condition]').isDisabled(),true);
    await d('[data-save]').click();
    assert.match(await d('[data-rule-error]').innerText(),/条件/);
    await d('[data-starter]').selectOption('6');
    await d('[data-rule-name]').fill('试跑 <b>100</b>');
    await d('[data-number=value]').fill('150');
    await preview();
    await fit();
    await save();
    assert.match(await group.innerText(),/<b>100<\/b>/);
    const last=group.locator('[data-rule-index="10"]');
    await act('edit',last).click();
    assert.equal(await d('[data-number=value]').inputValue(),'150');
    await d('[data-goal]').selectOption('video');
    await d('[data-clock-type]').selectOption('interval');
    assert.equal(await d('[data-time=value] option[value="30"]').count(),0);
    await d('[data-time-period]').check();
    await d('[data-time=from]').selectOption('23');
    await d('[data-time=to]').selectOption('23');
    await d('[data-preview]').click();
    assert.match(await d('[data-rule-error]').innerText(),/不能相同/);
    await close();
    await submit(act('trial',group));
    assert.match(await at('[data-rule-notice]').innerText(),/[1-9]\d* 条冲突/);
    await shot('rules-dark');
    const total=await at('[data-rule-log] h3').innerText();
    await group.locator('[data-pick-all]').check();
    await submit(act('disable',group.locator('[data-chosen]')));
    assert.equal(await act('trial',group).isDisabled(),true);
    await submit(act('duplicate',group));
    const copy=at('[data-group="1"]');
    assert.match(await copy.innerText(),/副本/);
    assert.match(await copy.innerText(),/0 个计划 · 11 条试运行/);
    await act('delete',copy).click();await submit(at('[data-confirm-remove]'));
    assert.equal(await copy.count(),0);
    assert.equal(await at('[data-rule-log] h3').innerText(),total);
    await group.locator('[data-pick-all]').check();
    await submit(act('enable',group.locator('[data-chosen]')));
    await submit(act('offGroup',group));
    assert.equal(await act('trial',group).isDisabled(),true);
    await submit(act('onGroup',group));
    for(const width of [320,390,768,1440,2560]){
      await page.setViewportSize({width,height:900});await fit();
      if(width===390)await shot('rule-log-mobile');
    }
    await page.setViewportSize({width:1440,height:900});
    await at('#appearance [name=theme]').selectOption('light');
    await at('#appearance [name=density]').selectOption('standard');
    await main();
  });
  await t.test('191: failed response cannot cause a second trial, refresh reconciles the receipt without ad writes',async()=>{
    await open();
    const before=changes();
    intercept(async(route,reply,input)=>{
      if(input.action==='trial'){await route.abort();return true;}
    });
    await act('all').click();
    await act('review').waitFor();
    intercept(null);
    await page.reload();await main();
    assert.equal(await at('[data-rule-main][inert]').count(),1);
    await submit(act('review'));
    assert.equal(changes(),before+1);
    assert.equal(await act('review').count(),0);
    assert.equal(writes(),was);
    await at('[data-rule-log]').scrollIntoViewIfNeeded();
    await shot('rule-logs',false);
  });
  await t.test('190: add a single plan from advertising, preserve same-number plan in another account',async()=>{
    await page.goto(base);await ready();await choose('8102');
    await at('[data-ad-select="8102/11001"]').check();
    await at('[data-ad-assign]').click();
    await d('[data-group-name]').fill('只看东岸');
    await d('[data-save]').click();
    await at('[data-ad-receipt]').filter({hasText:'已保存'}).waitFor();
    await ready();
    assert.match(await at('[data-ad-plan="8102/11001"]').innerText(),/只看东岸/);
    await choose('8101');
    assert.doesNotMatch(await at('[data-ad-plan="8101/11001"]').innerText(),/只看东岸/);
    assert.equal(writes(),was);
  });
  await page.goto(base);await ready();
}
