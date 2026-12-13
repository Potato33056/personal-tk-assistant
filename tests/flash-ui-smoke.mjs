// Isolated UI contract for flash sales and product discounts. Both share a mock shop.
// node tests/flash-ui-smoke.mjs [--source]    (defaults to the isolated build)
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4598',reports=path.resolve('reports','flash-ui');
const directory=path.resolve(process.argv.includes('--source')?'src':'dist');
const files=new Set(await fs.readdir(directory));
const shop={sellerId:'9007199254740993111',region:'MX',origin:'https://seller-mx.tiktok.com',timeZone:'America/Mexico_City'};
const names=['海盐蓝波纹防摔手机壳','樱桃红透明软壳','磨砂磁吸手机壳','鼠尾草绿格纹手机壳','紫雾星芒镜面手机壳','日落橘撞色保护壳','黑白棋盘格手机壳','海岸印花磨砂软壳'];
const catalog=Array.from({length:114},(_,i)=>{
  const price=100+i%13*10,activities=i%4?[]:['商品折扣','周末特惠'];
  return {
    id:String(9007199254740993011n+BigInt(i)),name:names[i%names.length]+' · '+(i===100?'LongProductName'.repeat(10):'iPhone '+(16-i%4)),
    stock:1280-i,image:origin+'/case-'+i+'.svg',activities,activityTypes:activities.length?[11]:[],
    activityDetails:activities.map((name,j)=>({id:String(8900011100000000011n+BigInt(j)),name,promotionDetailType:11})),
    priceRange:{lowest_price:'$'+price+'.00',highest_price:'$'+(price+20)+'.00',lowest_price_value:String(price)},
    skus:[0,1].map(j=>({sku_id:String(9107199254740993011n+BigInt(i*2+j)),sku_name:j?'加厚版':'轻薄版',inventory_quantity:640-i,
      sale_price_range:{lowest_price_value:String(price+j*20),lowest_price:'$'+(price+j*20)}}))
  };
});
const platform=`
  export const isExtension=false,download=()=>{},loadSaved=async()=>({jg_flash_sale_advantage_closed:true});
  const shop=${JSON.stringify(shop)},products=${JSON.stringify(catalog)},saved={};
  const excluded=new Map([[products.at(-1).id,products.at(-1)]]);
  const calls=self.fixture={reads:0,occupancy:0,creates:[],schedules:0};
  export const context=async()=>({connected:true,canReadProducts:true,epoch:0,url:shop.origin+'/homepage'});
  export const readLocal=async()=>saved,saveLocal=async data=>Object.assign(saved,data);
  export const readFlashExclusions=async()=>new Map(excluded);
  export const watchFlashExclusions=()=>()=>{},refreshFlashExclusions=async()=>{},saveFlashSnapshot=async()=>{};
  export const savePromotionPreferences=async(kind,prefs)=>prefs;
  export const acknowledgeFlashSale=async()=>{self.pending=null;};
  export const readOpportunities=async()=>({categories:[{id:'88',path:['88'],label:'手机配件'}]});
  export const readFlashSaleProducts=async(page,expected,epoch,category,options={})=>{
    if(options.abnormalCheckPeriod){calls.occupancy++;return {total:products.length,occupancy:[]};}
    calls.reads++;
    return {products,total:products.length,context:shop,local:true,pending:self.pending};
  };
  export const readFlashSaleSchedulePage=async(page,status)=>{
    calls.schedules++;
    const now=Math.floor(Date.now()/1000);
    return {total:status===2?1:0,promotions:status===2?[{id:'1111',status,promotionDetailType:9,start:now-900,end:now+1800}]:[]};
  };
  export const createFlashSaleBatch=req=>new Promise((resolve,reject)=>{
    calls.creates.push(req);
    self.reply=unknown=>{
      if(unknown==='denied')return resolve({status:'failed',message:'模拟无创建权限',stop:true});
      if(!unknown)return resolve({status:'created',id:'123456'});
      self.pending={name:req.name,start:req.start,end:req.end};
      reject(Object.assign(Error('模拟回执超时'),{outcomeUnknown:true}));
    };
  });
`;
const sizes=[[1536,960],[1366,768],[1280,800],[1024,768],[768,880],[390,844],[320,640]];
const errors=[],report={layoutChecks:0,dialogs:[],captures:[]};
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1536,height:960},serviceWorkers:'block',reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1);
    if(url.origin!==origin){errors.push(url.href);return route.abort();}
    if(file==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});
    const match=file.match(/^case-(\d+)\.svg$/);
    if(match){
      const color=['#31587e','#cf6a7c','#67717d','#749172','#8a75a1','#e7955d','#444e5c','#7da2be'][Number(match[1])%8];
      return route.fulfill({contentType:'image/svg+xml',body:`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60">
        <rect width="60" height="60" rx="7" fill="${color}" fill-opacity=".17"/>
        <g transform="rotate(12 30 30)"><rect x="16" y="5" width="28" height="50" rx="6" fill="${color}"/>
        <rect x="18" y="7" width="13" height="13" rx="4" fill="#ecf2f9"/><path stroke="#213049" stroke-linecap="round" stroke-width="4" d="M22 11h.1M27 14h.1M22 16h.1"/>
        <circle cx="30" cy="33" r="8.5" fill="none" stroke="#f1f6ff" stroke-width="2"/></g></svg>`});
    }
    return files.has(file)?route.fulfill({path:path.join(directory,file)}):route.fulfill({status:404});
  });
  const page=await context.newPage(),preferences=await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror',error=>errors.push(error.message));
  const find=selector=>page.locator(selector),action=name=>find('[data-action="'+name+'"]');
  const form=find('#flash-activity'),create=form.locator('button[type=submit]'),overview=find('[data-flash-overview]');
  const field=name=>form.locator('[name="'+name+'"]'),price=field('lowestSkuDiscount');
  const select=i=>find('[data-flash-select="'+catalog[i].id+'"]'),dialog=find('dialog[open]');
  const snapshot=()=>page.evaluate(()=>self.fixture);
  const desktop=()=>page.setViewportSize({width:1536,height:960});
  async function appearance(theme,density='standard'){
    // Exercise real cross-window storage updates, including when a modal owns focus.
    await preferences.evaluate(([theme,density])=>{
      localStorage.setItem('xinggui.ui.theme',theme);
      localStorage.setItem('xinggui.ui.density',density);
    },[theme,density]);
    await find('html[data-xg-theme="'+theme+'"][data-xg-density="'+density+'"]').waitFor();
  }
  async function snap(name){
    await page.mouse.move(0,0);
    await find('#toast.visible').waitFor({state:'hidden'});
    await page.screenshot({path:path.join(reports,name+'.png'),animations:'disabled'});
    report.captures.push(name);
  }
  async function fit(stage){
    const layout=await page.evaluate(()=>{
      const modal=document.querySelector('dialog[open]');
      const scope=modal||document;
      const areas=[document.documentElement,...scope.querySelectorAll(modal?'.modal-layout, .modal-foot':'main, .flash-v2, #flash-activity, #flash-search, .flash-results')];
      const overflow=areas.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]);
      const rect=modal?.getBoundingClientRect();
      return {overflow,width:innerWidth,height:innerHeight,inBounds:!rect||rect.left>=-1&&rect.top>=-1&&rect.right<=innerWidth+1&&rect.bottom<=innerHeight+1};
    });
    assert.ok(layout.inBounds&&!layout.overflow.length,stage+' '+JSON.stringify(layout));
    report.layoutChecks++;
  }
  async function inspectDialog(name,content){
    await content.waitFor();
    for(const theme of ['light','dark']){
      await appearance(theme);
      await fit(name);
      await snap(name+'-'+theme);
      await page.setViewportSize({width:320,height:640});
      await appearance(theme,'compact');
      await fit(name+' narrow');
      await desktop();
    }
    await appearance('light');
    report.dialogs.push(name);
  }
  const escape=async()=>{await page.keyboard.press('Escape');await dialog.waitFor({state:'hidden'});};
  const go=async()=>{
    await page.goto(origin+'/app.html?view=flashsales');
    await find('#flash-activity button[type=submit]:enabled').waitFor();
  };
  await preferences.goto(origin+'/app.css');
  await go();
  await find('.flash-workspace.flash-v2').waitFor();
  const fold=name=>form.locator('details[data-flash-fold="'+name+'"] summary');
  const advanced=field('groupSize'),limit=field('limitTotal');
  assert.equal(await advanced.isVisible(),false);
  assert.equal(await limit.isVisible(),false);
  assert.match(await overview.innerText(),/113\s*件/);
  assert.match(await form.locator('.flash-estimate').innerText(),/6\s*场.*2\s*组.*12\s*个/);
  const baseline=await snapshot();
  for(const theme of ['light','dark']){
    await appearance(theme);
    await snap('main-'+theme);
    await fold('limits').click();await fold('advanced').click();
    assert.equal(await advanced.inputValue(),'70');
    assert.ok(await limit.isVisible());
    await snap('expanded-'+theme);
    for(const density of ['standard','compact']){
      await appearance(theme,density);
      for(const [width,height] of sizes){
        await page.setViewportSize({width,height});
        await fit(theme+' '+density);
        if(width===320||width===1366)await create.click({trial:true});
        if(width>=1280){
          const [list,config]=await Promise.all([find('.flash-results').boundingBox(),form.boundingBox()]);
          assert.ok(list.x+list.width<=config.x+1,'desktop keeps products left of the form');
        }
      }
    }
    await desktop();
    await fold('advanced').click();await fold('limits').click();
  }
  await appearance('light');
  assert.deepEqual(await snapshot(),baseline);
  await fold('advanced').click();
  await advanced.fill('120');
  assert.match(await form.locator('.flash-estimate').innerText(),/2\s*组.*12\s*个/,'a draft must not change grouping');
  await advanced.fill('70');
  await fold('advanced').click();
  await page.locator('.flash-config-groups').evaluate(node=>node.scrollTop=0);

  await create.click();
  const confirmation=find('[data-flash-confirm]');
  await inspectDialog('confirm',confirmation);
  const counts=()=>confirmation.locator('[data-flash-count]').allTextContents();
  assert.deepEqual(await counts(),['113','6','12']);
  assert.match(await confirmation.innerText(),/70\s*件.*43\s*件/);
  assert.equal(await find('[data-flash-renew-after-create]').isChecked(),false);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  assert.deepEqual(await snapshot(),baseline,'cancel must not query occupancy or submit');
  await action('open-flash-sku-batch').click();
  await inspectDialog('sku',find('[data-flash-sku-batch]'));
  assert.equal(await find('[data-flash-sku]').count(),20);
  await escape();
  await action('flash-schedule').click();
  await inspectDialog('schedule',find('[data-flash-schedule]'));
  assert.equal(await find('#flash-auto-renew-form [name=scope]').inputValue(),'all');
  await escape();
  await action('flash-more').click();
  await find('[data-promotion-category] summary').waitFor();
  await find('[data-promotion-exclusions]').waitFor();
  await select(0).check();
  await price.fill('17.5');
  await appearance('dark','compact');
  assert.ok(await price.evaluate(input=>input===document.activeElement));
  assert.equal(await price.inputValue(),'17.5');
  assert.match(await form.locator('[data-equivalent=lowestSkuDiscount]').innerText(),/8\.25\s*折/);
  assert.ok(await select(0).isChecked());
  await price.fill('20');
  await find('[data-action=flash-page][data-page="2"]').first().click();
  await select(100).check();
  await fit('long product name on second page');
  await find('#flash-search [name=productIds]').fill(catalog[0].id);
  await find('#flash-search [type=submit]').click();
  await select(0).waitFor();
  assert.match(await find('#tk-promotion-target').innerText(),/隐藏.*1\s*件/);
  await snap('selected-hidden-dark');
  await field('extensionCount').fill('0');
  await fold('limits').click();
  await field('limitUser').fill('7');
  await fold('limits').click();
  await create.click();
  await confirmation.waitFor();
  assert.deepEqual(await counts(),['2','1','1']);
  await escape();
  await action('preview-flash-skus').first().click();
  const sku=find('[data-flash-sku]').first();
  await sku.locator('[data-flash-sku-price]').fill('25');
  await sku.locator('[data-flash-sku-limit]').fill('3');
  assert.equal(await sku.locator('[data-flash-sku-preview]').innerText(),'75.00');
  await dialog.getByRole('button',{name:'完成设置'}).click();
  await appearance('light');
  assert.equal((await snapshot()).creates.length,0);
  await create.click();
  await confirmation.waitFor();
  await find('#flash-title-prefix').fill('模拟秒杀');
  await action('confirm-flash').click();
  await page.waitForFunction(()=>typeof self.reply==='function');
  const calls=await snapshot();
  assert.equal(calls.occupancy,1);
  assert.equal(calls.creates.length,1);
  const [request]=calls.creates;
  assert.match(request.name,/^模拟秒杀-/);
  assert.deepEqual(request.products.map(item=>item.product_id),[catalog[0].id,catalog[100].id]);
  assert.equal(request.products[0].skus[0].flash_sale_price,'75.00');
  assert.equal(request.products[0].skus[0].total_purchase_limit.purchase_max_quantity,3);
  assert.equal(request.products[0].skus[1].flash_sale_price,'96.00');
  for(const sku of request.products.flatMap(product=>product.skus)){
    assert.deepEqual(sku.user_purchase_limit,{limit_dimension:1,purchase_max_quantity:7});
  }
  await action('flash-task-progress').click();
  const task=find('[data-flash-task-progress]');
  await inspectDialog('progress',task);
  await escape();
  assert.ok(await create.isDisabled());
  assert.deepEqual(await snapshot(),calls,'closing progress or toggling appearance must not resubmit');
  await page.evaluate(()=>self.reply(false));
  await dialog.getByText(/创建成功 1 个秒杀活动/).waitFor();
  await snap('success-light');
  assert.equal((await snapshot()).creates.length,1);
  await escape();

  // A transport error must expose the original task for review and not trigger retries.
  await go();
  await select(1).check();await create.click();await action('confirm-flash').click();
  await page.waitForFunction(()=>typeof self.reply==='function');
  await page.evaluate(()=>self.reply(true));
  await dialog.locator('[data-action=ack-flash]').waitFor();
  assert.match(await dialog.innerText(),/创建结果待核对/);
  await appearance('dark');
  await snap('pending-dark');
  await escape();
  assert.match(await find('#tk-promotion-target').innerText(),/待核对/);
  assert.equal((await snapshot()).creates.length,1);
  await page.goto(origin+'/app.html?view=discounts');
  await find('.flash-workspace--discount.flash-v2 #flash-activity button[type=submit]:enabled').waitFor();
  const toggle=name=>form.locator('[data-flash-fold="'+name+'"] summary').click();
  const discountBaseline=await snapshot();
  const timeHint=form.locator('[data-discount-duration]');
  assert.match(await timeHint.innerText(),/88\s*天/);
  assert.equal(await field('start').getAttribute('step'),'1');
  assert.equal(await find('[data-action=flash-schedule],[name=timeType],[name=mode],[data-flash-page-size]').count(),0);
  assert.equal(await field('limitUser').isVisible(),false);
  assert.equal(await field('groupSize').isVisible(),false);
  assert.match(await create.innerText(),/全店创建折扣.*113/);
  for(const theme of ['light','dark']){
    await appearance(theme);
    await snap('discount-main-'+theme);
    await toggle('limits');await toggle('advanced');
    assert.equal(await field('groupSize').inputValue(),'1000');
    await snap('discount-expanded-'+theme);
    for(const density of ['standard','compact']){
      await appearance(theme,density);
      for(const [width,height] of sizes){
        await page.setViewportSize({width,height});
        await fit('discount '+theme+' '+density);
        assert.equal(await find('.flash-candidate-row').first().evaluate(row=>row.offsetHeight),84);
        if(width===320||width===1366)await create.click({trial:true});
      }
    }
    await desktop();
    await toggle('advanced');await toggle('limits');
    await find('.flash-config-groups').evaluate(node=>node.scrollTop=0);
  }
  await appearance('light');
  await toggle('advanced');
  await field('groupSize').fill('10');
  assert.match(await overview.innerText(),/预计创建 1 个活动/,'unsaved group size is a draft');
  await field('groupSize').fill('1000');await toggle('advanced');
  const end=await field('end').inputValue();
  await field('end').fill(await field('start').inputValue());
  await form.locator('[data-flash-time-hint].warning').waitFor();
  await field('end').fill(end);
  assert.match(await timeHint.innerText(),/88\s*天/);
  await create.click();
  const confirmDiscount=find('[data-promotion-confirm=discounts]');
  await inspectDialog('discount-confirm',confirmDiscount);
  assert.deepEqual(await confirmDiscount.locator('[data-flash-count]').allTextContents(),['113','88 天','1']);
  assert.equal(await find('[data-flash-renew-after-create]').count(),0);
  assert.equal(await find('#flash-title-prefix').inputValue(),'极光折扣');
  assert.equal(await action('confirm-flash').innerText(),'确定创建');
  assert.match(await confirmDiscount.innerText(),/分组以提交时保存的设置为准/);
  await escape();
  await action('open-flash-sku-batch').click();
  await inspectDialog('discount-bulk',find('[data-discount-sku]'));
  assert.equal(await find('[data-flash-sku]').count(),20);
  assert.equal(await find('[data-batch-mode],[data-flash-sku-mode]').count(),0);
  await find('[data-sku-all]').check();
  assert.match(await find('.flash-sku-count').innerText(),/226/);
  await escape();
  assert.deepEqual(await snapshot(),discountBaseline);
  await action('flash-more').click();
  await find('[data-promotion-category] summary').click();
  await find('[data-promotion-category-id="88"]').click();
  assert.match(await action('flash-more').innerText(),/待查询/);
  await create.click();
  assert.match(await confirmDiscount.innerText(),/有筛选条件尚未查询/);
  assert.match(await confirmDiscount.innerText(),/113 个商品/);
  await escape();
  await action('reset-flash-filters').click();
  assert.deepEqual(await snapshot(),discountBaseline);
  await select(0).check();await select(1).check();
  await find('#flash-search [name=productIds]').fill(catalog[0].id);
  await find('#flash-search [type=submit]').click();
  assert.match(await overview.innerText(),/隐藏.*1\s*件/);
  await price.fill('25');
  assert.match(await form.locator('[data-equivalent=lowestSkuDiscount]').innerText(),/7\.5\s*折/);
  await toggle('limits');await field('limitUser').fill('7');await toggle('limits');
  await action('preview-flash-skus').first().click();
  await find('[data-flash-sku-price]').first().fill('30');
  await find('[data-flash-sku-limit]').first().fill('3');
  await dialog.getByRole('button',{name:'完成设置'}).click();
  await create.click();
  await confirmDiscount.waitFor();
  assert.match(await confirmDiscount.innerText(),/含筛选隐藏的 1 件/);
  assert.match(await confirmDiscount.innerText(),/1 个 SKU 优先/);
  await snap('discount-selected-light');
  await find('#flash-title-prefix').fill('模拟折扣');
  await action('confirm-flash').click();
  await page.waitForFunction(()=>typeof self.reply==='function');
  const discountCalls=await snapshot();
  assert.equal(discountCalls.occupancy,0);
  assert.equal(discountCalls.creates.length,1);
  const [discountRequest]=discountCalls.creates;
  assert.equal(discountRequest.kind,'discounts');
  assert.match(discountRequest.name,/^模拟折扣-.*批次1\/1/);
  assert.deepEqual(discountRequest.products.map(p=>p.product_id),[catalog[0].id,catalog[1].id]);
  assert.deepEqual(discountRequest.products.map(p=>p.skus.map(s=>s.discount_percentage)),[['30','20'],['25','20']]);
  assert.equal(discountRequest.products[0].skus[0].total_purchase_limit.purchase_max_quantity,3);
  assert.deepEqual(discountRequest.products[0].user_purchase_limit,{limit_dimension:4,purchase_max_quantity:7});
  await action('flash-task-progress').click();
  await inspectDialog('discount-progress',find('[data-flash-task-progress]'));
  await escape();
  assert.deepEqual(await snapshot(),discountCalls);
  await page.evaluate(()=>self.reply(true));
  await dialog.locator('[data-action=ack-flash]').waitFor();
  await appearance('dark');await snap('discount-pending-dark');
  assert.match(await dialog.innerText(),/商品折扣待核对/);
  await escape();
  assert.match(await overview.innerText(),/待核对/);
  assert.equal((await snapshot()).creates.length,1);
  await action('flash-task-progress').click();
  await dialog.locator('[data-action=ack-flash]').click();
  await dialog.waitFor({state:'hidden'});
  await action('flash-task-progress').click();
  assert.match(await dialog.innerText(),/商品折扣有未确认结果/);
  assert.equal(await dialog.locator('[data-action=ack-flash]').count(),0);
  assert.equal((await snapshot()).creates.length,1);
  await escape();
  await page.reload();
  await find('#flash-activity button[type=submit]:enabled').waitFor();
  await select(0).check();await create.click();await action('confirm-flash').click();
  await page.waitForFunction(()=>typeof self.reply==='function');
  await page.evaluate(()=>self.reply('denied'));
  await dialog.getByText(/商品折扣创建失败：成功 0，失败 1/).waitFor();
  assert.equal((await snapshot()).creates.length,1);
  assert.deepEqual(errors,[]);
  await fs.writeFile(path.join(reports,'check.json'),JSON.stringify(report,null,2));
  console.log('Promotion offline UI and payload checks passed',JSON.stringify(report));
}finally{await browser.close();}
