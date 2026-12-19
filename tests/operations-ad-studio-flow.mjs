import assert from 'node:assert/strict';

export async function exerciseStudio(t,{page,context,base,api,ready,at,calls,choose,fit,shot,intercept,advance}){
  const dialog=at('dialog.web-ad-studio[open]');
  const d=sel=>dialog.locator(sel);
  const open=async(action,id)=>{
    await at('[data-studio="'+action+'"]'+(id?'[data-id="'+id+'"]':'')).click();
    await d('footer button').first().waitFor();
  };
  const start=async()=>{
    intercept(null);await page.goto(base);await ready();
    await page.setViewportSize({width:1440,height:900});
  };
  const finished=async label=>{await at('[data-studio-result]').filter({hasText:label}).waitFor();await ready();};
  const submitCount=()=>calls.filter(c=>c==='POST '+api+'submit').length;
  const preview=()=>d('[data-plan-next]').click();
  const confirm=()=>d('[data-plan-confirm]').click();
  const close=()=>d('header [data-close]').click();
  const field=k=>d('[data-field="'+k+'"]');
  const accept=()=>d('[data-accept]').click();
  const video=id=>d('[data-video="'+id+'"]');
  const accountShop='8101/11001';
  await t.test('187: single-shop manual product selection, validation and appearance do not mutate',async()=>{
    await start();
    const n=submitCount();
    await open('create');
    assert.ok(await d('[data-plan-next]').isDisabled());
    await d('[name=planStore]').selectOption('s1');
    assert.match(await dialog.innerText(),/8101.*America\/Los_Angeles/);
    await d('[name=scope][value=some]').check();
    await d('[data-products]').click();
    await d('[data-product-query]').fill('收纳');
    assert.equal(await d('[data-product]').count(),1);
    await d('[data-products-all]').check();
    await d('[data-pick-done]').click();
    assert.equal(await field('raw').inputValue(),'90071992547100001');
    await field('raw').fill('90071992547100001，x');
    await preview();assert.match(await d('[data-studio-error]').innerText(),/商品 ID/);
    await field('raw').fill('90071992547100001');
    await field('target').fill('1.25');await preview();assert.match(await d('[data-studio-error]').innerText(),/一位/);
    await field('target').fill('2.1');
    await field('name').fill('本机计划 <b>文字</b>');
    await d('[data-end-type]').check();
    await field('end').fill('2026-12-14T16:00');await preview();
    assert.match(await d('[data-studio-error]').innerText(),/结束时间/);
    await field('end').fill('2026-12-20T16:30');
    const count=calls.length;
    for(const [width,theme] of [[1440,'light'],[320,'dark'],[390,'dark'],[768,'system'],[1280,'light']]){
      await page.setViewportSize({width,height:880});
      await page.evaluate(value=>{
        const change=(name,v)=>{
          const select=document.querySelector('#appearance [name='+name+']');
          select.value=v;select.dispatchEvent(new Event('change',{bubbles:true}));
        };
        change('theme',value);change('density',value==='dark'?'compact':'standard');
      },theme);
      assert.equal(await field('name').inputValue(),'本机计划 <b>文字</b>');
      await fit();
      if([1440,390].includes(width)){
        await d('.web-content').evaluate(el=>el.scrollTop=0);
        await shot('create-'+width,false);
      }
    }
    assert.equal(calls.length,count);
    await preview();assert.match(await d('[data-plan-confirmation]').innerText(),/<b>文字<\/b>/);
    assert.equal(await d('[data-plan-confirmation] b').count(),0);
    await d('[data-plan-back]').click();
    await d('[name=planStore]').selectOption('s4');
    assert.match(await dialog.innerText(),/8103/);
    assert.equal(await field('raw').inputValue(),'');
    assert.equal(await d('[name=scope][value=all]').isDisabled(),true);
    await close();
    assert.equal(submitCount(),n);
  });
  await t.test('188: scoped creator grant, video URL filtering, eligibility, and a manually selected campaign',async()=>{
    await start();
    await open('create');
    await d('[name=planStore]').selectOption('s1');
    await d('[name=mode][value=custom]').check();
    await d('[data-videos]').click();
    const id='730000000000001008';
    await d('[data-video-query]').fill('https://www.tiktok.com/@sample_creator1/video/'+id+'?demo=1');
    assert.equal(await d('[data-video]').count(),1);
    assert.ok(await video(id).isDisabled());
    await d('[data-return]').click();
    for(const [code,message] of [['invited','邀约'],['valid','已给当前广告户授权']]){
      await d('[data-creator]').click();await d('[data-code]').selectOption(code);
      await accept();await accept();await d('[role=status]').filter({hasText:message}).waitFor();
      await accept();await d('[data-videos]').waitFor();
    }
    await d('[data-videos]').click();
    assert.ok(await video('730000000000001009').isDisabled());
    await video(id).check();
    await fit();await shot('creator',false);
    await accept();
    await field('name').fill('已授权视频 · 本机验证');
    await preview();assert.match(await dialog.innerText(),/手选 1 条/);
    await confirm();await finished('成功 1');
    await at('[name=adQuery]').fill('已授权视频');
    assert.equal(await at('[data-ad-plan]').count(),1);
    await open('materials','8101/15001');
    assert.match(await dialog.innerText(),/仅供查看/);
    assert.equal(await d('[data-clip]').count(),0);
    await close();
  });
  await t.test('187: bulk draft uses one plan per shop, independent currencies and review after a lost response',async()=>{
    await start();
    const n=submitCount();
    await open('multi');
    await d('[data-every]').check();
    assert.equal(await d('[data-include]:checked').count(),4);
    assert.ok(await d('[data-include="3"]').isDisabled());
    await field('target').first().fill('3.2');
    await d('[data-fill]').click();
    assert.equal(await d('[data-plan-row="2"] [data-field=target]').inputValue(),'3.2');
    await d('[data-plan-row="1"] [data-field=budget]').fill('143.22');
    await fit();await shot('create-multi',false);
    await preview();
    assert.equal(await d('[data-plan-confirmation]').count(),4);
    assert.match(await dialog.innerText(),/143\.22 USD/);
    assert.match(await dialog.innerText(),/950 THB/);
    intercept(async(route,reply,input)=>{
      if(input.action==='multi'){await route.abort();return true;}
    });
    await confirm();
    await at('[data-studio-check]').waitFor();
    assert.ok(await at('[data-studio=create]').isDisabled());
    assert.ok(await at('[data-ad-toggle]').first().isDisabled());
    intercept(null);await page.reload();await ready();
    await at('[data-studio-check]').click();await finished('成功 4');
    assert.equal(submitCount(),n+1);
    assert.equal(await at('[data-studio-result] li').count(),4);
  });
  await t.test('187: edit product list, concurrent revision conflict, retry after refresh and remove end time',async()=>{
    await start();
    const other=await context.newPage();
    try{
      await other.goto(base);
      await open('edit',accountShop);
      await field('name').fill('不会覆盖另一窗口');
      await preview();
      await other.locator('[data-studio=edit][data-id="'+accountShop+'"]').click();
      const peer=other.locator('.web-ad-studio[open]');
      await peer.locator('[data-field=name]').fill('模拟新标题');
      await peer.locator('[data-field=raw]').fill('90071992547100001');
      await peer.locator('[data-end-type]').check();
      await peer.locator('[data-field=end]').fill('2026-12-30T06:00');
      await peer.locator('[data-plan-next]').click();
      await peer.locator('[data-plan-confirm]').click();
      await other.locator('[data-studio-result]').filter({hasText:'成功 1'}).waitFor();
      await confirm();await finished('计划有变');
      await open('edit',accountShop);
      assert.equal(await field('name').inputValue(),'模拟新标题');
      assert.equal(await field('raw').inputValue(),'90071992547100001');
      assert.equal(await field('end').inputValue(),'2026-12-30T06:00');
      await d('[data-end-type]').uncheck();await preview();await confirm();await finished('成功 1');
      await open('edit',accountShop);assert.ok(!await d('[data-end-type]').isChecked());await close();
    }finally{await other.close();}
  });
  await t.test('189: material tabs, missing metrics, operator cancellation, remove and restore after separate 20-minute windows',async()=>{
    await start();
    const tab=k=>d('[data-material-tab="'+k+'"]').click();
    const show=()=>open('materials','8102/11001');
    const reload=async()=>{await at('[data-ad-reload]').click();await ready();await show();};
    await open('materials',accountShop);
    assert.equal(await d('[data-clip]').count(),4);
    await close();
    await show();
    await tab('auth');
    assert.equal(await d('[data-clip]').count(),0);
    assert.equal(await d('.ad-num').first().textContent(),'—');
    await tab('idle');
    assert.equal(await d('[data-clip]').count(),5);
    await tab('running');
    await d('[data-all-clips]').check();
    await d('[data-video-change]').click();await d('[data-return]').click();
    assert.equal(await d('[data-clip]:checked').count(),3);
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:850});await fit();
      if(width===390||width===1440)await shot('materials-'+width,false);
    }
    await d('[data-video-change]').click();await accept();await finished('3 条已提交');
    await show();
    assert.equal(await d('[data-clip]:disabled').count(),3);
    await close();advance(1200000);await reload();await tab('removed');
    assert.equal(await d('[data-clip]').count(),4);
    await d('[data-clip]').first().check();
    await d('[data-video-change]').click();await accept();await finished('1 条已提交');
    advance(1200000);await reload();
    assert.equal(await d('[data-clip]').count(),1);
    assert.match(await dialog.innerText(),/排队中/);
    await close();
  });
  await t.test('182/187–189/193: history separates accepted and observed results across accounts and sizes',async()=>{
    await start();
    const n=submitCount(),panel=at('.web-ad-adjust[open]');
    const rows=panel.locator('[data-ad-history-row]');
    const show=async id=>{
      await choose(id);
      await at('[data-ad-history]').click();
      await rows.first().waitFor();
    };
    await show('');
    for(const label of ['移除视频','加回视频']){
      const matching=rows.filter({hasText:label});
      assert.equal(await matching.count(),2);
      assert.match(await matching.first().innerText(),/已生效/);
      assert.match(await matching.last().innerText(),/已受理/);
    }
    const actions=rows.locator('[data-caption="操作"]');
    assert.equal(await actions.filter({hasText:'批量新建计划'}).count(),4);
    assert.equal(await actions.filter({hasText:'授权视频'}).count(),2);
    assert.equal(await rows.filter({hasText:'计划有变'}).count(),1);
    assert.match(await panel.innerText(),/模拟新标题/);
    assert.doesNotMatch(await panel.innerText(),/不会覆盖另一窗口/);
    for(const width of [1440,768,390,320]){
      await page.setViewportSize({width,height:850});
      await fit();
      if(width<680){
        assert.ok(await panel.locator('.ad-targets').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        assert.ok(await rows.locator('[data-caption]').evaluateAll(cells=>cells.every(td=>td.dataset.caption.length<=3)));
      }
      if(width===390||width===1440)await shot('studio-history-'+width,false);
    }
    await page.keyboard.press('Escape');
    await page.setViewportSize({width:1440,height:900});
    await show('8102');
    assert.ok((await rows.locator('[data-caption="广告户"]').allInnerTexts()).every(s=>s.includes('8102')));
    await page.keyboard.press('Escape');
    await choose('');
    assert.equal(submitCount(),n);
  });
}
