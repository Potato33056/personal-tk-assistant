import assert from 'node:assert/strict';

export async function exerciseConnections(t,{page,context,base,at,ready,choose,fit,shot,advance,intercept}) {
  const count=async n=>{
    await at('[name=adAccount]').waitFor();
    assert.equal(await at('[name=adAccount] option').count(),n+1);
  };
  const more=at('[data-ad-connect]'),leave=at('[data-ad-disconnect]'),confirm=at('[data-ad-confirm]');
  const result=at('.ad-connection-result');
  const received=[],cancel=at('dialog footer [data-close]');
  let dropNext=false;
  intercept(async(route,reply,input)=>{
    received.push([input.action,reply.status]);
    if(input.action==='disconnect'&&dropNext){dropNext=false;await route.abort('timedout');return true;}
    return false;
  });
  const join=async (...selected)=>{
    await more.click();
    for(const id of selected)await at('[data-ad-choice="'+id+'"]').check();
    await confirm.click();
    await result.filter({hasText:'已核对'}).waitFor();await ready();
  };
  const remove=async account=>{
    await choose(account);
    await leave.click();
    await confirm.click();
    await result.filter({hasText:'已断开'}).waitFor();
  };
  await t.test('182: explicit single advertiser scope, keyboard cancel, timed consent and no external login',async()=>{
    await page.goto(base);await ready();
    await count(4);
    assert.ok(await leave.isDisabled());
    await choose('8101');
    await leave.click();
    assert.match(await at('dialog').innerText(),/模拟北美 · 西岸.*8101/);
    assert.ok(await cancel.evaluate(n=>document.activeElement===n));
    await page.keyboard.press('Escape');
    assert.deepEqual(received,[]);
    await at('#appearance [name=theme]').selectOption('dark');
    await at('#appearance [name=density]').selectOption('compact');
    await page.setViewportSize({width:320,height:820});
    await leave.click();await fit();await shot('disconnect-compact',false);await cancel.click();
    await more.click();
    await at('[data-ad-choice="8201"]').waitFor();
    assert.equal(await at('[data-ad-choice]:disabled:checked').count(),4);
    assert.ok(await confirm.isDisabled());
    await fit();await shot('connect-compact',false);
    await cancel.click();
    await page.setViewportSize({width:1440,height:900});
    await at('#appearance [name=theme]').selectOption('light');
    await at('#appearance [name=density]').selectOption('standard');
    await more.click();
    await at('[data-ad-choice="8201"]').check();
    await shot('connect-confirm',false);
    advance(3600000);
    await confirm.click();
    await at('h3').filter({hasText:'请先核对广告账户'}).waitFor();
    assert.match(await at('[data-advertising]').innerText(),/一小时/);
    assert.deepEqual(received,[['begin',200],['cancel',200],['begin',200],['confirm',409]]);
    await at('#session [data-action=refresh]').click();
    await ready();await count(4);
    await join('8201');await count(5);
    await choose('8201');
    assert.equal(await at('.ad-plans tbody tr').count(),0);
    assert.match(await at('[data-advertising]').innerText(),/没有店铺/);
  });
  await t.test('182/183: a lost disconnect reply and a stale second tab are checked before any retry',async()=>{
    const stale=await context.newPage();
    try{
      await stale.goto(base);
      await stale.locator('[name=adAccount]').selectOption('8101');
      await stale.locator('[data-advertising]:not([aria-busy]) [data-ad-disconnect]').click();
      await choose('8101');
      await leave.click();
      await fit();await shot('disconnect-confirm',false);
      dropNext=true;
      await confirm.click();
      await at('h3').filter({hasText:'请先核对广告账户'}).waitFor();
      assert.equal(await more.count(),0);
      await stale.locator('[data-ad-confirm]').click();
      await stale.locator('h3').filter({hasText:'请先核对广告账户'}).waitFor();
      assert.match(await stale.locator('[data-advertising]').innerText(),/连接已变化/);
      assert.deepEqual(received.slice(-2),[['disconnect',200],['disconnect',409]]);
    }finally{await stale.close();}
    await page.goto(base);await ready();
    await count(4);
    assert.equal(await at('[name=adAccount] [value="8101"]').count(),0);
    await choose('8102');
    assert.match(await at('.ad-plans').innerText(),/院子里的花/);
    await join('8101');
    await count(5);
    await choose('8101');
    assert.match(await at('.ad-plans').innerText(),/春日收纳/);
  });
  await t.test('182/185/193: disconnect the last account, restore the original four without connecting publishers',async()=>{
    for(const id of ['8201','8104','8103','8102','8101'])await remove(id);
    assert.equal(await at('.ad-plans').count(),0);
    await at('[data-advertising] h3').filter({hasText:'还没有连接'}).waitFor();
    await fit();await shot('all-detached',false);
    for(const pageName of ['bc','rules']){
      await page.goto(base+'/'+pageName);
      const link=at('[data-ads-access] [data-go-ads]');
      await link.waitFor();
      assert.equal(await at('[data-ad-center],[data-ad-rules]').count(),0);
      await link.click();
      await at('[data-advertising] [data-ad-connect]').waitFor();
    }
    await join('8101','8102','8103','8104');
    await count(4);
    assert.ok(await leave.isDisabled());
    await fit();
    intercept(null);
  });
}
