import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {trialContentSecurityPolicy} from '../tools/trial-policy.mjs';
const reportDir=path.resolve('reports');await fs.mkdir(reportDir,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reportDir),headless:true});
const report={externalRequests:0,checks:[],errors:[],realStore:false,realAI:false};
const trialOrigin='http://127.0.0.1:4320';
const trialFiles=new Set(await fs.readdir(path.resolve('dist')));
function routeTrial(context){
  return context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.href==='https://aibuy.1688.com/landingpage/home/inventory/products.html?bizType=cbu&customerId=cbu')
      return route.fulfill({contentType:'text/html; charset=utf-8',body:'<main>原货盘入口模拟</main>'});
    if(url.origin==='https://cdn.jsdelivr.net'&&url.pathname.startsWith('/npm/@fawazahmed0/currency-api@')){
      const currency=url.pathname.split('/').at(-1).split('.')[0];
      return route.fulfill({headers:{'access-control-allow-origin':'*'},json:{[currency]:{cny:1,usd:.14,eur:.13,thb:4.76}}});
    }
    if(url.origin!==trialOrigin){report.externalRequests++;return route.abort();}
    if(url.pathname==='/api/bootstrap')return route.fulfill({json:{token:'test-token'}});
    const filename=url.pathname.slice(1);
    if(trialFiles.has(filename))return route.fulfill({path:path.resolve('dist',filename),
      ...(filename.endsWith('.html')?{headers:{'content-security-policy':trialContentSecurityPolicy}}:{})});
    return route.fulfill({status:404});
  });
}
try{
  const context=await browser.newContext({viewport:{width:1280,height:960},colorScheme:'light'});
  await routeTrial(context);
  const page=await context.newPage();page.on('pageerror',e=>report.errors.push(e.message));
  await page.goto('http://127.0.0.1:4320/app.html');await page.getByRole('heading',{name:'商品管理',exact:true}).waitFor();
  assert.deepEqual(await page.locator('thead th').allTextContents(),['','商品信息','价格/促销价','库存','总曝光','商品卡点击率','浏览次数','销量','操作']);
  assert.equal(await page.locator('[data-nav]:not([data-nav^="workbench"], [data-nav="operations"])').count(),14);
  assert.equal(await page.locator('[data-nav="operations"]').count(),1);
  assert.deepEqual(await page.locator('[data-nav^="workbench"]').evaluateAll(nodes=>nodes.map(node=>node.dataset.nav)),['workbench','workbench-publish','workbench-orders','workbench-tasks']);report.checks.push('14 original menus plus operations and 4 workbench pages; original four default metrics; no fabricated records');
  await page.getByRole('button',{name:'列',exact:true}).click();assert.equal(await page.locator('[data-metric]').count(),23);
  await page.locator('[data-metric="pv"]').click();assert.equal(await page.locator('[data-metric="pv"]').isChecked(),true);assert.match(await page.locator('#metric-warning').textContent(),/至少需要选择 4/);
  await page.locator('[data-metric="order_cnt"]').click();assert.equal(await page.locator('thead th').filter({hasText:'订单数'}).count(),1);
  await page.locator('[data-metric="order_cnt"]').click();await page.getByRole('button',{name:'取消',exact:true}).click();report.checks.push('23 column options; minimum guard; actual header updates');
  await page.getByRole('button',{name:'曝光筛选',exact:true}).click();assert.equal(await page.locator('#exposure-filters input[type=number]').count(),20);
  await page.getByRole('button',{name:'曝光筛选',exact:true}).click();report.checks.push('20 distinct original exposure filters');
  await page.getByRole('button',{name:'筛选商品',exact:true}).click();
  for(const name of ['days','updateDays']){
    const input=page.locator(`#product-filters [name="${name}"]`);
    await input.fill('4.5');assert.equal(await input.evaluate(element=>element.checkValidity()),true);
  }
  await page.getByRole('button',{name:'筛选商品',exact:true}).click();
  report.checks.push('original fractional product age filters remain valid');
  await page.getByRole('button',{name:'AI智能体',exact:true}).click();assert.equal(await page.locator('[data-studio-type]').count(),10);assert.equal(await page.getByRole('button',{name:'提交任务',exact:true}).isEnabled(),true);
  await page.locator('[data-studio-type="product-set"]').click();assert.equal(await page.locator('[data-image-studio-form] [type="submit"]').isEnabled(),true);
  assert.equal(await page.locator('[data-image-studio-form] [name="modelCode"]').count(),1);
  await page.locator('[data-studio-type="retouch"]').click();assert.equal(await page.locator('[data-image-studio-form] [type="submit"]').isEnabled(),true);
  await page.locator('[data-studio-type="free"]').click();report.checks.push('10 original creation types; supported own-provider modes enabled');
  await page.getByRole('button',{name:'插件配置',exact:true}).first().click();
  await page.locator('[name="apiKey"]').fill('offline-test-key');await page.locator('[name="textModel"]').fill('offline-text-model');
  await page.locator('#ai-settings').getByRole('button',{name:'保存',exact:true}).click();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('personal-tk-v1')).settings.apiKey),undefined);
  await page.locator('#provider-preset').selectOption('deepseek');assert.equal(await page.locator('[name="apiKey"]').inputValue(),'');assert.equal(await page.locator('[name="textModel"]').inputValue(),'');
  report.checks.push('Key absent from persistent settings; changing provider clears old Key/models');
  await page.locator('#provider-preset').selectOption('openai');
  await page.locator('[name="apiKey"]').fill('offline-test-key');await page.locator('[name="textModel"]').fill('offline-text-model');await page.locator('[name="imageModel"]').fill('offline-image-model');await page.locator('#ai-settings').getByRole('button',{name:'保存',exact:true}).click();
  const aiInputs=[],generationBases=[],pixel='iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aD1sAAAAASUVORK5CYII=';
  let aiTimeout=false;
  await page.route('**/api/ai',route=>{const {operation,input,config}=route.request().postDataJSON();
    if(operation==='listModels')return route.fulfill({status:404,json:{error:'夹具网关未提供模型目录'}});
    aiInputs.push(input);generationBases.push(config.baseUrl);
    if(aiTimeout)return route.fulfill({status:400,json:{code:'TIMEOUT',error:'已提交，结果暂未确认'}});
    return route.fulfill({json:{
    images:Array.from({length:input.count??1},()=>({url:'data:image/png;base64,'+pixel,mimeType:'image/png'})),id:'offline-fixture'}});});
  const savedBase=await page.locator('[name="baseUrl"]').inputValue();
  await page.locator('[name="baseUrl"]').fill(savedBase+'/other-gateway-prefix');
  assert.equal(await page.locator('[name="apiKey"]').inputValue(),'');
  await page.locator('[name="apiKey"]').fill('offline-draft-key');
  await page.getByRole('button',{name:'获取模型列表',exact:true}).click();
  await page.getByText('夹具网关未提供模型目录',{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('personal-tk-v1')).settings.baseUrl),savedBase);
  await page.getByRole('button',{name:'AI智能体',exact:true}).click();await page.locator('#image-form textarea').fill('仅供自动化检查的输入，不是真实商品');await page.getByRole('button',{name:'提交任务',exact:true}).click();await page.locator('.task img').waitFor();assert.match(await page.locator('.task .pill').textContent(),/已完成/);report.checks.push('image generation UI handles local stub result without real AI call');
  assert.equal(generationBases[0],savedBase);
  report.checks.push('failed model discovery with a different gateway prefix does not change active configuration');
  await page.locator('#image-form [name="image"]').setInputFiles({name:'reference.gif',mimeType:'image/gif',buffer:Buffer.from('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7','base64')});
  await page.waitForFunction(()=>document.querySelector('.preview-image')?.src.startsWith('data:image/gif;'));
  await page.locator('#image-form [name="size"]').fill('auto');
  await page.locator('#image-form [name="count"]').fill('2');
  await page.getByRole('button',{name:'提交任务',exact:true}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.task img').length===3);
  assert.deepEqual([aiInputs.at(-1).size,aiInputs.at(-1).count],['auto',2]);
  assert.ok(aiInputs.at(-1).image.startsWith('data:image/gif;'));
  await page.locator('#image-form [name="size"]').fill('768x1024');
  await page.locator('#image-form [name="image"]').setInputFiles({name:'large-reference.png',mimeType:'image/png',buffer:Buffer.concat([Buffer.from(pixel,'base64'),Buffer.alloc(16*1024*1024)])});
  await page.waitForFunction(()=>document.querySelector('.preview-image')?.src.startsWith('data:image/png;')&&document.querySelector('.preview-image').src.length>20*1024*1024);
  assert.equal(await page.locator('#image-form [name="size"]').inputValue(),'768x1024');
  assert.equal(await page.locator('#image-form [name="count"]').inputValue(),'2');
  assert.equal(aiInputs.length,2);
  report.checks.push('GIF and reference above 15MB accepted; free size/count forwarded once; file changes preserve chosen fields');
  aiTimeout=true;
  await page.locator('#image-form [name="image"]').setInputFiles([]);
  await page.locator('#image-form textarea').fill('超时状态测试');
  await page.getByRole('button',{name:'提交任务',exact:true}).click();
  await page.locator('.task .pill').filter({hasText:'待核对'}).waitFor();
  report.checks.push('a timed-out paid request is shown as unconfirmed');
  aiTimeout=false;
  await page.locator('[data-studio-type="retouch"]').click();
  await page.locator('[data-image-studio-form] [name="sourceImages"]').setInputFiles({name:'retouch.png',mimeType:'image/png',buffer:Buffer.from(pixel,'base64')});
  await page.locator('.studio-reference').waitFor();
  await page.locator('[data-image-studio-form] [name="productCategory"]').fill('玻璃杯');
  const description='保留原商品刻字'+'😀'.repeat(1100);
  await page.locator('[data-image-studio-form] [name="description"]').fill(description);
  assert.equal(await page.locator('[data-image-studio-form] [name="description"]').inputValue(),description);
  await page.locator('[data-image-studio-form] [type="submit"]').click();
  const retouch=page.locator('.task').filter({hasText:'商品精修图'});
  try{await retouch.locator('img').waitFor({timeout:6000});}
  catch(error){throw new Error(`Retouch did not produce a result. Requests: ${aiInputs.length}. UI: ${await page.locator('main').innerText()}. Toast: ${await page.locator('#toast').textContent()}`,{cause:error});}
  assert.ok(aiInputs.at(-1).images[0].startsWith('data:image/png;'));
  assert.match(aiInputs.at(-1).prompt,/保留原商品刻字/);
  assert.match(aiInputs.at(-1).prompt,/商品类目：玻璃杯/);
  assert.ok(aiInputs.at(-1).prompt.includes('😀'.repeat(1100)));
  assert.equal(aiInputs.length,4);
  for(const mode of ['product-set','a-plus','multi-angle']){
    await page.locator(`[data-studio-type="${mode}"]`).click();
    await page.locator('[data-image-studio-form] [name="count"][value="3"]').check();
    const before=aiInputs.length;
    await page.locator('[data-image-studio-form] [type="submit"]').click();
    for(let attempt=0;attempt<300&&aiInputs.length<before+1;attempt++)await new Promise(resolve=>setTimeout(resolve,10));
    await page.waitForFunction(()=>![...document.querySelectorAll('.task .pill')].some(node=>node.textContent==='生成中')&&!document.querySelector('[data-image-studio-form] [type="submit"]').disabled);
    assert.equal(aiInputs.length,before+1);assert.equal(aiInputs.at(-1).count,3);assert.equal(aiInputs.at(-1).images.length,1);
    assert.equal(aiInputs.at(-1).size,'1024x1024');
  }
  await page.locator('[data-studio-type="batch-set"]').click();
  await page.locator('[data-image-studio-form] [name="sourceImages"]').setInputFiles({name:'second-product.png',mimeType:'image/png',buffer:Buffer.concat([Buffer.from(pixel,'base64'),Buffer.from([2])])});
  await page.locator('[name="productName:0"]').fill('模拟款一');await page.locator('[name="productName:1"]').fill('模拟款二');
  const beforeBatch=aiInputs.length;
  await page.locator('[data-image-studio-form] [type="submit"]').click();
  for(let attempt=0;attempt<300&&aiInputs.length<beforeBatch+2;attempt++)await new Promise(resolve=>setTimeout(resolve,10));
  await page.waitForFunction(()=>![...document.querySelectorAll('.task .pill')].some(node=>node.textContent==='生成中')&&!document.querySelector('[data-image-studio-form] [type="submit"]').disabled);
  assert.equal(aiInputs.length,beforeBatch+2);assert.ok(aiInputs.slice(-2).every(input=>input.count===3&&input.images.length===1));
  assert.notEqual(aiInputs.at(-1).images[0],aiInputs.at(-2).images[0]);
  report.checks.push('all four set modes call the configured own provider; three-image counts and separate batch product references reach real app task/history wiring');
  await page.reload();
  await retouch.locator('img').waitFor();
  assert.equal(await page.locator('.task').count(),8,'history initially loads only the visible eight complete records');
  assert.equal(await page.getByRole('button',{name:'加载更多任务',exact:true}).count(),1,'older stored records remain available through paging');
  await page.getByRole('searchbox',{name:'按商品 ID 或提示词筛选'}).fill('商品精修图');
  // History search reads the compact index after a debounce, then fetches only
  // matching full records. Wait for that result before asserting its contents.
  await page.waitForFunction(()=>document.querySelectorAll('.task').length===1&&document.querySelector('.task')?.textContent.includes('商品精修图'));
  assert.equal(await page.locator('.task').count(),1);
  assert.equal(await page.getByRole('button',{name:'加载更多任务',exact:true}).count(),0,'a one-record filtered result does not advertise unrelated pages');
  await retouch.getByRole('button',{name:'预览',exact:true}).click();
  await page.getByRole('dialog').locator('.studio-result-preview').waitFor();
  await page.getByRole('dialog').getByRole('button',{name:'关闭',exact:true}).click();
  await retouch.getByRole('button',{name:'删除本机记录',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'确认删除',exact:true}).click();
  await page.getByText('没有符合筛选条件的任务',{exact:true}).waitFor();
  report.checks.push('retouch sends one request and local history survives reload, filters, previews and deletes');
  await page.evaluate(()=>{
    const saved=JSON.parse(localStorage.getItem('personal-tk-v1'));
    saved.settings.baseUrl+='/changed-after-save';
    localStorage.setItem('personal-tk-v1',JSON.stringify(saved));
  });
  await page.reload();
  await page.locator('[data-nav="settings"]').click();
  assert.equal(await page.locator('[name="apiKey"]').inputValue(),'');
  report.checks.push('a reloaded session never pairs a key with a different saved API path');
  for(const id of ['opportunities','collections','flashsales','discounts','violations','reviews','hotsale','rankings','exchange','resources','updates']){await page.locator('[data-nav="'+id+'"]').click();assert.equal(await page.locator('main h1').count(),1);assert.equal(await page.getByText('[object Object]',{exact:false}).count(),0);}
  report.checks.push('all pages render without object labels or script errors');
  const clean=await browser.newContext({viewport:{width:1280,height:960},colorScheme:'light'});
  await routeTrial(clean);
  const shot=await clean.newPage();await shot.goto('http://127.0.0.1:4320/app.html');await shot.locator('thead').waitFor();await shot.screenshot({path:path.join(reportDir,'trial-products.png'),fullPage:true});
  await shot.keyboard.press('Tab');
  assert.equal(await shot.locator(':focus').getAttribute('class'),'skip-link');
  await shot.keyboard.press('Enter');
  assert.equal(await shot.locator(':focus').getAttribute('id'),'workspace');
  report.checks.push('keyboard skip link reaches the active workspace');
  assert.equal(await shot.locator('[data-nav] > svg.nav-icon').count(),19);
  const iconShapes=await shot.locator('[data-nav] > svg').evaluateAll(icons=>icons.map(icon=>icon.innerHTML));
  assert.equal(new Set(iconShapes).size,19);
  await shot.locator('[data-action="nav-collapse"]').click();
  assert.equal(await shot.locator('.nav-collapse').getAttribute('aria-expanded'),'false');
  assert.equal(await shot.locator('[data-nav="products"] .nav-label').isVisible(),false);
  assert.equal(await shot.locator('[data-nav="products"] svg').isVisible(),true);
  assert.equal(await shot.locator('[data-nav="settings"]').getAttribute('title'),'插件配置');
  await shot.locator('[data-nav="settings"]').click();
  await shot.getByRole('heading',{name:'插件配置',exact:true}).waitFor();
  await shot.reload();await shot.locator('.shell.nav-collapsed').waitFor();
  await shot.screenshot({path:path.join(reportDir,'taste-nav-collapsed.png')});
  await shot.locator('[data-action="nav-collapse"]').click();
  assert.equal(await shot.locator('.nav-collapse').getAttribute('aria-expanded'),'true');
  assert.equal(await shot.locator('[data-nav="products"] .nav-label').isVisible(),true);
  report.checks.push('19 distinct local SVG icons; collapsed navigation keeps icons, accessible names and tooltips; selection and collapse persist after reload');
  await shot.locator('[data-nav="exchange"]').click();
  await shot.getByRole('img',{name:'历史汇率走势'}).waitFor();
  await shot.getByText('1.00 人民币 = 0.14000000 美元',{exact:true}).waitFor();
  const fromAmount=shot.getByRole('spinbutton',{name:'源货币金额',exact:true}),toAmount=shot.getByRole('spinbutton',{name:'目标货币金额',exact:true});
  await fromAmount.click();await shot.keyboard.press('Control+a');await shot.keyboard.type('12.5');
  assert.equal(await toAmount.inputValue(),'1.75');
  await toAmount.click();await shot.keyboard.press('Control+a');await shot.keyboard.type('7');
  assert.equal(await fromAmount.inputValue(),'50.00');
  await shot.getByRole('button',{name:'交换货币',exact:true}).click();
  assert.equal(await shot.locator('[data-rate-base]').inputValue(),'USD');
  assert.equal(await shot.locator('[data-rate-target]').inputValue(),'CNY');
  await shot.getByRole('button',{name:'近一个月',exact:true}).click();
  assert.equal(await shot.getByRole('button',{name:'近一个月',exact:true}).getAttribute('aria-pressed'),'true');
  await shot.getByRole('button',{name:'计算器模式',exact:true}).click();
  for(const key of ['清空','2','+','3','='])await shot.locator(`[data-rate-key="${key}"]`).click();
  await shot.getByText('人民币 5',{exact:true}).waitFor();
  const base=shot.locator('[data-rate-calc-base]');
  await shot.locator('[data-rate-currency="USD"] td').nth(1).click();
  assert.equal(await base.inputValue(),'USD');
  await shot.locator('[data-rate-currency="EUR"] td').nth(2).click();
  assert.equal(await base.inputValue(),'EUR');
  await shot.getByRole('button',{name:'2+3 = 5',exact:true}).click();
  await shot.getByRole('button',{name:'清空历史',exact:true}).click();
  assert.equal(await shot.getByRole('button',{name:'清空历史',exact:true}).count(),0);
  report.checks.push('currency amounts convert in both directions; swap, period, entire currency row, keypad and history match the source controls');
  await shot.locator('[data-nav="hotsale"]').click();
  await shot.frameLocator('.hotsale-frame').getByText('原货盘入口模拟',{exact:true}).waitFor();
  report.checks.push('cross-border inventory uses the original embedded 1688 route with a local stub');
  await shot.locator('[data-nav="rankings"]').click();
  await shot.getByRole('heading',{name:'销量榜单',exact:true}).waitFor();
  assert.equal(await shot.getByRole('link',{name:'点击跳转查看'}).getAttribute('href'),'https://vi.91jiguang.com/tiktok-selection');
  report.checks.push('the rankings browser fallback is retained');
  await shot.locator('[data-nav="resources"]').click();
  await shot.getByRole('heading',{name:'跨境资源',exact:true}).waitFor();
  assert.equal(await shot.getByRole('link',{name:'制作带货视频'}).getAttribute('href'),'https://vi.91jiguang.com/video-generator');
  assert.equal(await shot.getByRole('link',{name:'网站创作',exact:true}).count(),6);
  assert.equal(await shot.getByRole('link',{name:/站斧浏览器|TK SOU/}).count(),0);
  assert.equal(await shot.locator('[data-action="open-resource-studio"]').count(),6);
  await shot.locator('[data-action="open-resource-studio"][data-mode="retouch"]').click();
  assert.equal(await shot.locator('[data-studio-type="retouch"]').getAttribute('aria-pressed'),'true');
  report.checks.push('the six in-plugin studio entries remain available and retouch opens in the plugin');
  await shot.locator('[data-nav="updates"]').click();
  const {version}=JSON.parse(await fs.readFile('dist/manifest.json','utf8'));
  await shot.getByText('星轨 v'+version,{exact:true}).waitFor();
  await shot.locator('.version-card').getByText(/希音跳转后自动回填入箱/).waitFor();
  const changelog=await fs.readFile('dist/CHANGELOG.md','utf8');
  const releaseCount=(changelog.match(/^## \d+\.\d+\.\d+(?:\s|$)/gm)||[]).length;
  assert.ok(releaseCount>1);
  assert.equal(await shot.locator('.version-card').count(),releaseCount);
  assert.ok((await shot.locator('.version-card').first().innerText()).includes(version));
  assert.equal(await shot.locator('main a[href], main iframe').count(),0);
  report.checks.push('version navigation renders the bundled 星轨 changelog in full');
  const menus=await shot.locator('[data-nav]').evaluateAll(links=>links.map(link=>link.dataset.nav));
  const sizes=[];
  const menuToggle=shot.getByRole('button',{name:'主菜单',exact:true});
  for(const [width,height] of [[1920,1080],[1440,900],[1024,768],[820,1180],[768,1024],[844,390],[681,600],[680,600],[390,844],[320,568],[480,320]]){
    await shot.setViewportSize({width,height});
    const compact=width<=680;
    await shot.waitForFunction(compact=>document.querySelector('#workspace-nav').hasAttribute('popover')===compact,compact);
    if(compact){
      assert.equal(await menuToggle.isVisible(),true);
      await menuToggle.focus();
      await shot.keyboard.press('Enter');
      await shot.locator('#workspace-nav:popover-open').waitFor();
      assert.equal(await shot.locator('#workspace-nav [data-nav]').count(),19);
      const menu=await shot.locator('#workspace-nav').boundingBox();
      assert.ok(menu.x>=0&&menu.y>=0&&menu.x+menu.width<=width&&menu.y+menu.height<=height);
      await shot.keyboard.press('Escape');
      await shot.locator('#workspace-nav:popover-open').waitFor({state:'hidden'});
      assert.equal(await menuToggle.evaluate(button=>button===document.activeElement),true);
    }
    for(const id of menus){
      const nav=shot.locator('[data-nav="'+id+'"]');
      if(compact)await menuToggle.click();
      if(id==='operations'){
        // The development-only operations dashboard opens in its own tab.
        const opened=clean.waitForEvent('page');
        await nav.click();
        const dashboard=await opened;
        await dashboard.locator('[data-operations-workspace]').waitFor();
        assert.equal(new URL(dashboard.url()).searchParams.get('view'),'operations');
        assert.equal(await dashboard.locator('[data-nav="operations"]').getAttribute('aria-current'),'page');
        assert.ok(await dashboard.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        await dashboard.close();
        if(compact)await shot.locator('#workspace-nav:popover-open').waitFor({state:'hidden'});
        continue;
      }
      await nav.click();
      assert.equal(await nav.getAttribute('aria-current'),'page');
      if(compact)await shot.locator('#workspace-nav:popover-open').waitFor({state:'hidden'});
      const bounds=await shot.locator('main').evaluate(main=>({
        viewport:innerWidth,document:document.documentElement.scrollWidth,content:main.scrollWidth,available:main.clientWidth
      }));
      assert.equal(bounds.document,bounds.viewport,`${id} document overflow at ${width}`);
      assert.ok(bounds.content<=bounds.available+1,`${id} content overflow at ${width}: ${JSON.stringify(bounds)}`);
      if(id==='products'){
        const catalog=await shot.locator('.empty-message').evaluate(message=>{
          const text=new Range();text.selectNodeContents(message);
          const wrap=message.closest('.table-wrap'),bounds=wrap.getBoundingClientRect();
          const label=text.getBoundingClientRect();
          return {emptyVisible:label.left>=bounds.left&&label.right<=bounds.right,canScroll:wrap.scrollWidth>wrap.clientWidth};
        });
        assert.ok(catalog.emptyVisible,`product empty message should appear without scrolling at ${width}`);
        if(width<=680)assert.ok(catalog.canScroll,`product headers should retain their widths under trial CSP at ${width}`);
      }
      if(width===1440&&['products','studio','settings','flashsales'].includes(id)){
        await shot.screenshot({path:path.join(reportDir,`taste-${id}-desktop.png`)});
      }
      if([390,768,844].includes(width)&&id==='products'){
        await shot.screenshot({path:path.join(reportDir,`0.2.41-products-${width}x${height}.png`)});
        if(width===390){
          await menuToggle.click();
          await shot.screenshot({path:path.join(reportDir,'0.2.41-mobile-navigation.png')});
          await shot.keyboard.press('Escape');
        }
      }
    }
    sizes.push({width,height,views:menus.length});
  }
  report.widths=sizes;
  assert.deepEqual(report.errors,[]);
  await fs.writeFile(path.join(reportDir,'browser-smoke.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
