import assert from 'node:assert/strict';

export async function checkSelectionPicker(page,capture,overflow) {
  const form=page.locator('[data-selection]');
  const trigger=form.locator('button[name=category]');
  const menu=form.locator('[data-selection-categories]');
  const search=menu.locator('[data-selection-category-search]');
  const box=name=>menu.getByRole('checkbox',{name,exact:true});
  const branch=name=>menu.getByRole('button',{name,exact:true});
  const focus=async locator=>assert.ok(await locator.evaluate(n=>document.activeElement===n));
  const open=async()=>{
    await trigger.click();
    await menu.locator('[data-selection-category-search]:focus').waitFor();
  };
  const close=async()=>{
    await page.keyboard.press('Escape');
    await menu.waitFor({state:'hidden'});
    await focus(trigger);
  };
  const verifyBounds=async(label,width)=>{
    await overflow(label,width);
    assert.deepEqual(await menu.evaluate(n=>{
      const r=n.getBoundingClientRect();
      return {inside:r.x>=0&&r.y>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1,
        horizontal:[n,...n.querySelectorAll('.selection-options,.selection-category-row')]
          .filter(el=>el.scrollWidth>el.clientWidth+1).length};
    }),{inside:true,horizontal:0},label+' '+width);
  };
  assert.equal(await form.locator('th[aria-sort="descending"] [data-selection-sort=growth]').count(),1);
  await open();
  await branch('展开家居用品').press('Enter');
  await focus(branch('收起家居用品'));
  await branch('展开家居收纳').press('Space');
  await box('家居收纳').press('Space');
  await box('收纳盒').press('Space');
  await focus(box('收纳盒'));
  assert.equal(await trigger.innerText(),'收纳篮 + 5');
  assert.ok(await box('家居收纳').evaluate(n=>n.indeterminate));
  assert.ok(await box('家居用品').evaluate(n=>n.indeterminate));
  await verifyBounds('selection-nested',1440);
  await capture('selection-tree-light');
  await close();
  for(const [theme,density] of [['dark','compact'],['system','standard'],['light','standard']]) {
    await page.locator('#appearance [name=theme]').selectOption(theme);
    await page.locator('#appearance [name=density]').selectOption(density);
    assert.equal(await trigger.innerText(),'收纳篮 + 5');
    await open();
    if(theme!=='dark')assert.equal(await search.inputValue(),'收纳盒');
    await search.fill('');
    assert.ok(await box('收纳篮').isChecked());
    await search.fill(' .* ');
    await menu.getByText('无匹配的类目').waitFor();
    await search.press('Enter');
    assert.doesNotMatch(await form.locator('[data-selection-status]').innerText(),/未发送查询/);
    await search.fill('收纳盒');
    assert.equal(await menu.getByRole('checkbox').count(),6);
    for (const [width,height] of [[1440,900],[1280,720],[1024,768],[768,442],[390,844],[320,640]]) {
      await page.setViewportSize({width,height});
      await trigger.evaluate(n=>n.scrollIntoView({block:'center'}));
      await verifyBounds('selection-search-'+theme+'-'+density,width);
      if(width===320&&theme==='dark')await capture('selection-tree-dark-320');
    }
    await close();
    await page.setViewportSize({width:1440,height:900});
  }
  await open();
  await search.fill('蜜蜡半成品');
  await box('蜜蜡半成品').click();
  await focus(box('蜜蜡半成品'));
  assert.equal(await search.inputValue(),'');
  assert.equal(await trigger.innerText(),'收纳篮 + 6');
  await close();
  await form.locator('[type=reset]').click();
  assert.equal(await trigger.innerText(),'请选择');
  assert.equal(await form.locator('th[aria-sort=descending] [data-selection-sort=sales]').count(),1);
  await open();
  assert.equal(await menu.getByRole('checkbox').count(),26);
  assert.equal(await menu.locator('input:is(:checked,:indeterminate)').count(),0);
  await close();
}
