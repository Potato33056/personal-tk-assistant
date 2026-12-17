import assert from 'node:assert/strict';
import {join} from 'node:path';

export async function checkLocalOffers(t,{page,base,context,intercept,offers,fit,appearance,id,read,reset,
  form,field,country,rows,star,message,login,statusOf,advance,directory}){
  const source=n=>id(n).locator('[data-selection-source]');
  const panel=form.locator('#sample-sources:popover-open');
  const close=async()=>{
    await page.keyboard.press('Escape');
    await panel.waitFor({state:'detached'});
  };
  const shot=async name=>page.screenshot({path:join(directory,name+'.png')});
  const ready=()=>panel.locator('.selection-source-note').waitFor();
  const show=async n=>{
    await source(n).click();
    await ready();
  };
  const checkFit=async()=>{
    await fit();
    const inside=await panel.evaluate(n=>{
      const rect=n.getBoundingClientRect(),body=n.querySelector('.selection-source-body');
      return rect.top>=0&&rect.left>=0&&rect.bottom<=innerHeight+1&&rect.right<=innerWidth+1&&
        n.scrollWidth<=n.clientWidth+1&&body.scrollWidth<=body.clientWidth+1;
    });
    assert.ok(inside,'offer panel must fit in viewport');
  };
  await t.test('179: known and manual offers, source rows, local links, dismissal and separate sample states',async()=>{
    await read();
    assert.match(await source('04').innerText(),/国内有货 · 10 家/);
    assert.match(await source('04').innerText(),/进价 ¥15 · 利润 ¥62.00/);
    assert.equal(offers.length,0);
    await source('04').focus();
    await page.keyboard.press('Enter');
    await ready();
    assert.deepEqual(offers,[{site:'TH',id:'demo-04'}]);
    assert.match(await panel.locator('header').innerText(),/商品售价 ≈ ¥146.00/);
    assert.equal(await panel.locator('li').count(),10);
    const first=panel.locator('li').first();
    assert.match(await first.innerText(),/拿货 ¥16.50.*成本 ¥85.50.*利润 ¥60.50/s);
    await checkFit();
    await shot('selection-offers');
    const [preview]=await Promise.all([context.waitForEvent('page'),first.locator('a').click()]);
    await preview.waitForLoadState();
    assert.equal(preview.url(),base+'/sample/TH/demo-04/offer-01');
    assert.match(await preview.locator('article').innerText(),/模拟货源 1 .*桌面收纳篮/);
    assert.ok(await preview.evaluate(()=>!window.opener));
    await preview.close();
    await close();
    assert.ok(await source('04').evaluate(n=>n===document.activeElement));
    assert.equal(await statusOf(base+'/sample/TH/demo-01/offer-02'),404);
    await show('09');
    assert.equal(await panel.locator('li').count(),2);
    await panel.locator('[data-source-close]').click();
    assert.match(await source('09').innerText(),/模拟同款 · 2 家/);
    assert.doesNotMatch(await source('09').innerText(),/国内有货/);
    await field('whiteLabel').check();
    await field('pageSize').selectOption('20');
    assert.equal(await source('03').innerText(),'国内同款');
    await show('03');
    assert.equal(await panel.locator('li').count(),3);
    await close();
    assert.match(await source('03').innerText(),/国内有货 · 3 家/);
    await field('inStock').check();
    assert.equal(await rows.count(),5);
    await star('03').click();
    await message('已收藏 ·');
    assert.match(await source('03').innerText(),/国内有货/);
    await star('03').click();
    await message('已取消收藏 ·');
    await country('US');
    await read();
    assert.equal(await rows.count(),4);
    await reset.click();
  });
  await t.test('179: missing quotes, insufficient margins, mixed prices and responsive quote lists',async()=>{
    await field('whiteLabel').check();
    await field('pageSize').selectOption('20');
    await read();
    assert.match(await source('05').innerText(),/利润不够/);
    await show('05');
    assert.equal(await panel.locator('li').count(),4);
    await close();
    await show('28');
    assert.match(await panel.locator('header').innerText(),/商品售价 —/);
    assert.match(await panel.locator('li').first().innerText(),/成本 —.*利润 —/s);
    await close();
    await show('32');
    assert.match(await panel.locator('li').first().innerText(),/利润 ¥-6.00/);
    assert.equal(await panel.locator('li').first().locator('[data-tone=danger]').count(),1);
    await close();
    await show('06');
    assert.match(await panel.innerText(),/没有这件商品/);
    await close();
    for(const [width,height,theme,density] of [[1280,720,'dark','compact'],[768,700,'light','standard'],
      [390,690,'system','compact'],[320,568,'dark','standard'],[640,320,'light','compact']]){
      await page.setViewportSize({width,height});
      await appearance(theme,density);
      await show('04');
      await checkFit();
      if(width===320||width===1280)await shot('selection-offers-'+width);
      const last=panel.locator('li a').last();
      await last.scrollIntoViewIfNeeded();
      assert.ok(await last.evaluate(n=>{
        const box=n.getBoundingClientRect(),panel=n.closest('[popover]').getBoundingClientRect();
        return box.top>=panel.top&&box.bottom<=panel.bottom+1;
      }));
      await close();
    }
    await page.setViewportSize({width:1440,height:900});
    await appearance('light','standard');
    await reset.click();
  });
  await t.test('176/179: a manual quote belongs to the current product and prices, even after a new query',async()=>{
    await reset.click();
    await field('whiteLabel').check();
    await field('pageSize').selectOption('20');
    await read();
    const change=async edit=>{
      intercept.catalog=items=>edit(items.find(row=>row.id==='demo-03'),items);
      await read();
    };
    const atStart=offers.length;
    try {
      await show('03');
      await close();
      await field('inStock').check();
      assert.equal(await rows.count(),5);
      await change(row=>{row.sales++;});
      assert.equal(await rows.count(),5);
      await change(row=>{row.yuan-=50;});
      assert.equal(await rows.count(),4);
      assert.equal(await id('03').count(),0);
      await field('inStock').uncheck();
      assert.equal(await source('03').innerText(),'国内同款');
      await read();
      assert.equal(await source('03').innerText(),'国内同款');
      assert.equal(offers.length,atStart+1);
      for(const edit of [r=>{r.price++;},r=>{r.yuan=null;},r=>{r.shop+=' 新';},r=>{r.title+=' 新';},
        r=>{r.illustration=0;},(r,items)=>items.splice(items.indexOf(r),1),
        (r,items)=>{const other=items.find(it=>it.id==='demo-02');r.supply=other.supply;r.quote=other.quote;}]){
        await show('03');
        await close();
        await change(edit);
        assert.doesNotMatch(await form.locator('tbody').innerText(),/利润 ¥45\.00/);
        await read();
        assert.equal(await source('03').innerText(),'国内同款');
      }
    }finally {delete intercept.catalog;await reset.click();}
  });
  await t.test('179: malformed quote, retry, late answer after switching site and expired session',async()=>{
    await read();
    intercept.next=async reply=>{
      const old=JSON.parse(reply.body);
      old.site='US';
      reply.body=JSON.stringify(old);
    };
    await source('04').click();
    await panel.getByText('重试').click();
    await ready();
    assert.equal(await panel.locator('li').count(),10);
    await close();
    let release,signal;
    const wait=new Promise(resolve=>{release=resolve;});
    const called=new Promise(resolve=>{signal=resolve;});
    intercept.next=async()=>{signal();await wait;};
    await source('09').click();
    await called;
    await close();
    await country('US');
    await read();
    const late=page.waitForResponse(r=>r.url().endsWith('/selection/sources'));
    release();
    await (await late).finished();
    assert.equal(await panel.count(),0);
    assert.equal(await source('09').innerText(),'国内同款');
    assert.match(await id('09').innerText(),/USD/);
    advance();
    await source('04').click();
    await page.locator('#login').waitFor();
    assert.equal(await panel.count(),0);
    assert.equal(await statusOf(base+'/sample/US/demo-04/offer-01'),401);
    await login();
  });
}
