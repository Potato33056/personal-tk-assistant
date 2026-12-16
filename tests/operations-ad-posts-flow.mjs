import assert from 'node:assert/strict';

export async function exercisePostLink(t,{page,base,api,ready,at,calls,fit,shot}){
  const publication=base+'/publish';
  const submissions=()=>calls.filter(c=>c==='POST '+api+'submit').length;
  const dialog=at('.web-ad-studio[open]');
  const d=selector=>dialog.locator(selector);
  const link=i=>at('[data-post="sample-post-'+i+'"] a');
  const store=d('[name=planStore]');
  const products=d('[data-white-item]');
  const clips=d('[data-white-video]');
  const close=()=>d('header [data-close]').click();
  const pick=()=>d('[data-white-done]').click();
  const submit=async()=>{
    await d('[data-accept]').click();
    await at('[data-studio-result]').filter({hasText:'成功 1'}).waitFor();
    await ready();
  };
  const records=async()=>{
    await page.goto(publication);
    await link(0).waitFor();
  };
  await t.test('202: previous records open a scoped draft only, bad routes, draft inbox and missing ownership have no actions',async()=>{
    await records();
    const before=submissions();
    assert.equal(await at('[data-post]').count(),9);
    assert.equal(await at('[data-post] a').count(),5);
    for(const i of [2,3,4,5])assert.equal(await link(i).count(),0);
    await at('[data-published]').scrollIntoViewIfNeeded();
    await fit();await shot('linked-history',false);
    await link(0).click();await store.waitFor();
    assert.equal(page.url(),base);
    assert.equal(await store.locator('option').count(),3);
    assert.match(await store.innerText(),/家居/);
    assert.doesNotMatch(await store.innerText(),/花园|小物/);
    await store.selectOption('s1');
    await products.first().click();
    assert.equal(await clips.count(),1);
    await clips.first().check();await pick();
    assert.match(await dialog.innerText(),/能折叠的收纳盒/);
    await store.selectOption('s2');
    await products.first().click();
    assert.equal(await d('[data-white-video]:checked').count(),0);
    await close();
    await page.goto(base+'?hang=780000000000000003');
    await d('[role=alert]').filter({hasText:'权限'}).waitFor();
    assert.equal(await store.count(),0);await close();
    await page.goto(base+'?hang=123');
    await at('[data-ad-error]').filter({hasText:'请从已发布'}).waitFor();
    assert.equal(await dialog.count(),0);
    assert.equal(submissions(),before);
  });
  await t.test('202: product first, video cannot be attached twice. Manual selection and confirmation round trip',async()=>{
    await records();
    const before=submissions();
    await link(1).click();
    await store.selectOption('s4');await d('[data-studio-error]').filter({hasText:'先指定商品'}).waitFor();
    await d('[data-products]').click();
    await d('[data-product]').first().check();await d('[data-pick-done]').click();
    await d('[data-white]').click();
    assert.equal(await products.count(),1);await products.first().click();
    assert.equal(await clips.count(),1);
    await d('[data-white-query]').fill('');
    assert.equal(await clips.count(),3);
    assert.ok(await clips.last().isDisabled());
    await close();await records();await link(0).click();
    await store.selectOption('s1');await products.first().click();await clips.first().check();
    await d('[data-white-switch]').click();await products.nth(1).click();
    assert.equal(await clips.count(),2);assert.ok(await clips.first().isDisabled());
    await clips.last().check();
    for(const width of [320,390,768,1280,1440]){
      await page.setViewportSize({width,height:900});await fit();
      if([390,1440].includes(width))await shot('link-product-'+width,false);
    }
    await pick();
    await d('[data-field=name]').fill('模拟白号转入 · 收纳和换季');
    await d('[data-plan-next]').click();
    await d('[data-plan-confirm]').waitFor();
    assert.equal(submissions(),before);
    assert.match(await dialog.innerText(),/其中白号 2 条/);
    await shot('link-preview',false);
    await d('[data-plan-confirm]').click();
    await at('[data-studio-result]').filter({hasText:'成功 1'}).waitFor();await ready();
    assert.equal(submissions(),before+1);
    await at('[name=adQuery]').fill('模拟白号转入');
    await at('[data-studio=materials]').click();
    await d('.studio-videos').waitFor();
    assert.equal(await d('tbody tr').count(),2);
    assert.equal(await d('[data-place]').count(),0);
    assert.match(await dialog.innerText(),/挂商品 · 收纳盒/);
    assert.match(await dialog.innerText(),/挂商品 · 桌面整理架/);
    await close();
  });
  await t.test('202: attach a published video in an existing plan, preview and cancel first, no cross-account action',async()=>{
    await page.goto(base);await ready();
    const before=submissions();
    const open=async key=>{
      await at('[data-studio=materials][data-id="'+key+'"]').click();
      await d('[data-material-refresh]').waitFor();
    };
    await open('8102/11001');
    assert.equal(await d('[data-place]').count(),0);
    await close();await open('8101/11001');
    const select=async()=>{
      await d('[data-place]').click();await products.first().click();
      await clips.first().check();await pick();
    };
    await select();await d('[data-return]').click();assert.equal(submissions(),before);
    await select();await submit();assert.equal(submissions(),before+1);
    await open('8101/11001');assert.match(await dialog.innerText(),/挂商品 · 收纳盒/);
    await close();
  });
}
