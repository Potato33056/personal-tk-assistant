// Real promotion workspaces, local products and mocked create/read paths only.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4597',reports=path.resolve('reports');
const dist=path.resolve(process.argv.includes('--source')?'src':'dist'),files=new Set(await fs.readdir(dist));
const shop={sellerId:'9007199254740993881',region:'TH',origin:'https://seller-th.tiktok.com',timeZone:'Asia/Bangkok'};
const names=['Urban Daypack กระเป๋าเป้สะพายหลัง น้ำหนักเบา','Mini Trek กระเป๋าเดินทางใบเล็ก',
  'Everyday Canvas กระเป๋าสะพายผ้าแคนวาส','Oxford Classic Laptop Backpack','Studio Pack กระเป๋าใส่โน้ตบุ๊ก',
  'Outdoor Explorer 20L กระเป๋าเป้กันน้ำ','Daily Carry กระเป๋าแฟชั่นเรียบง่าย','กระเป๋าเป้สะพายหลังสำหรับการเดินทาง'];
const products=Array.from({length:114},(_,i)=>{
  const price=279+i*31%325,activities=i%3===0?['夏季特惠']:i%3===1?['店铺折扣']:[];
  return {id:String(9007199254740993011n+BigInt(i)),name:names[i%names.length]+' '+(i+1),
    image:origin+'/bag-'+i+'.svg',stock:176+i*7%121,
    priceRange:{lowest_price:'฿'+price+'.00',highest_price:'฿'+(price+70)+'.00',lowest_price_value:String(price)},
    activities,activityTypes:activities.length?[11]:[],
    skus:[{sku_id:String(9107199254740993011n+BigInt(i)),sku_name:'Canvas',inventory_quantity:176,
      sale_price_range:{lowest_price_value:String(price),lowest_price:'฿'+price}}]};
});
const platform=`export const isExtension=false;
const shop=${JSON.stringify(shop)},products=${JSON.stringify(products)};
const excluded=new Map([[products.at(-1).id,products.at(-1)]]);
export const loadSaved=async()=>({jg_flash_sale_advantage_closed:true});
export const saveLocal=async()=>{},readLocal=async()=>({}),download=()=>{};
export const context=async()=>({connected:true,canReadProducts:true,epoch:0,url:shop.origin+'/homepage'});
export const readOpportunities=async()=>({categories:[{id:'90',parentId:'0',name:'背包'}]});
export const readFlashSaleProducts=async(page,expected,epoch,category,options={})=>({
  products:options.countOnly?[]:products,total:products.length,pending:self.pending,local:true,context:shop,
});
export const readFlashExclusions=async()=>new Map(excluded);
export const excludeFlashProduct=async(scope,product)=>excluded.set(product.id,product);
export const restoreFlashProducts=async(scope,ids)=>ids.forEach(id=>excluded.delete(id));
export const watchFlashExclusions=()=>()=>{},refreshFlashExclusions=async()=>{},saveFlashSnapshot=async()=>{};
export const savePromotionPreferences=async(kind,config)=>config;
self.calls=[];
export const createFlashSaleBatch=request=>new Promise((resolve,reject)=>{
  self.calls.push(request.products.map(row=>row.product_id));
  self.finish=()=>{
    if(request.kind==='discounts'){
      self.pending={name:request.name,start:request.start,end:request.end};
      reject(Object.assign(Error('模拟：提交结果未知'),{outcomeUnknown:true}));
    }else resolve({status:'failed',message:'模拟：没有创建权限',code:17003134,stop:true});
  };
});`;

function bag(i){
  const color=['#718cb3','#cb9779','#647b70','#67586b','#937344','#275c73','#b18ba0','#796452'][i%8];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 60 60">
    <rect width="60" height="60" fill="#edf1f5"/><ellipse cx="30" cy="53" rx="19" ry="3" fill="#253445" opacity=".16"/>
    <rect x="25" y="6" width="10" height="8" rx="3" fill="none" stroke="#303e50" stroke-width="3"/>
    <rect x="11" y="21" width="38" height="29" rx="7" fill="#4d5660"/>
    <rect x="14" y="10" width="32" height="43" rx="11" fill="${color}"/>
    <path d="M17 34V23Q17 12 30 12T43 23V34" stroke="#253445" opacity=".45" stroke-width="1.5" fill="none"/>
    <rect x="25" y="21" width="10" height="5" rx="1" fill="#fff5db"/>
    <rect x="17" y="33" width="26" height="16" rx="3" fill="#182333" opacity=".24"/>
    <path d="M18 37H42M36 37V41" stroke="#fff5db" stroke-width="1.3"/>
  </svg>`;
}

await fs.mkdir(reports,{recursive:true});
const errors=[],browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  for(const kind of ['flashsales','discounts']){
    const discount=kind==='discounts',label=discount?'商品折扣':'秒杀',file=discount?'discount':'flash';
    const context=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light'});
    await context.route('**/*',route=>{
      const url=new URL(route.request().url()),name=url.pathname.slice(1);
      if(url.origin!==origin){errors.push(url.href);return route.abort();}
      if(name==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});
      const image=name.match(/^bag-(\d+)\.svg$/);
      if(image)return route.fulfill({contentType:'image/svg+xml',body:bag(Number(image[1]))});
      return files.has(name)?route.fulfill({path:path.join(dist,name)}):route.fulfill({status:404});
    });
    const page=await context.newPage();
    page.setDefaultTimeout(8500);
    page.on('pageerror',error=>errors.push(error.message));
    const find=selector=>page.locator(selector),action=name=>find('[data-action="'+name+'"]');
    const rows=find('.flash-candidate-row'),target=find('#tk-promotion-target');
    const select=i=>find('[data-flash-select="'+products[i].id+'"]');
    const form=find('#flash-activity'),create=form.locator('button[type=submit]');
    const price=form.locator('[name=lowestSkuDiscount]');
    const search=find('#flash-search'),keyword=search.locator('[name=keyword]');
    async function check(width,height,density='standard'){
      await page.setViewportSize({width,height});
      await page.evaluate(d=>document.documentElement.dataset.xgDensity=d,density);
      const layout=await page.evaluate(()=>{
        const main=document.querySelector('main'),list=main.querySelector('.flash-table-wrap');
        const id=list.querySelector('.product-id'),query=main.querySelector('#flash-search');
        return {overflow:Math.max(document.documentElement.scrollWidth-innerWidth,main.scrollWidth-main.clientWidth,
          query.scrollWidth-query.clientWidth,id.scrollWidth-id.clientWidth),width:innerWidth,
          heights:[...list.querySelectorAll('.flash-candidate-row')].map(row=>row.offsetHeight),
          scrollable:list.scrollWidth>list.clientWidth,
          input:document.querySelector('#flash-activity [name=lowestSkuDiscount]').parentElement.offsetHeight};
      });
      assert.ok(layout.overflow<=1,JSON.stringify(layout));
      assert.ok(layout.heights.length&&layout.heights.every(h=>h===(discount?84:60)),JSON.stringify(layout));
      if(width<=600)assert.ok(layout.scrollable);
      else assert.equal(layout.input,density==='standard'?36:32);
    }
    await page.goto(origin+'/app.html?view='+kind);
    await find('#flash-activity button[type=submit]:enabled').waitFor();
    assert.equal(await create.getAttribute('aria-label'),'全店创建'+label+'活动');
    assert.equal(await action('flash-schedule').count(),discount?0:1);
    assert.equal(await form.locator('[name=timeType]').count(),discount?0:2);
    assert.equal(await form.locator('[name=mode]').count(),discount?0:2);
    assert.equal(await form.locator('[name=start]:visible,[name=end]:visible').count(),discount?2:0);
    assert.match(await target.innerText(),/113 件.*全店可参与/s);
    assert.equal(await rows.count(),24);
    const colors=[];
    for(const theme of ['light','dark']){
      if(theme==='dark')await find('[data-xg-toggle]').click();
      await find('html[data-xg-theme="'+theme+'"]').waitFor();
      await check(1440,900);
      colors.push(await form.evaluate(node=>getComputedStyle(node).backgroundColor));
      await page.mouse.move(0,0);
      await find('#toast.visible').waitFor({state:'detached'});
      assert.equal(await find('dialog[open]').count(),0);
      await page.screenshot({path:path.join(reports,'tk-'+file+'-'+theme+'.png'),animations:'disabled'});
      await check(1366,768,'compact');
    }
    assert.notEqual(colors[0],colors[1]);
    await find('[data-flash-all]').check();
    const pageCount=discount?113:100;
    assert.match(await target.innerText(),new RegExp(pageCount+' 件'));
    await find('[data-flash-all]').uncheck();
    await select(0).check();
    await price.fill('17');
    await keyword.fill('Oxford Classic');
    await find('[data-xg-toggle]').click();
    await find('html[data-xg-theme=light]').waitFor();
    assert.equal(await price.inputValue(),'17');
    assert.equal(await keyword.inputValue(),'Oxford Classic');
    assert.ok(await select(0).isChecked());
    await search.locator('[type=submit]').click();
    assert.match(await target.innerText(),/含筛选隐藏的 1 件/);
    await action('reset-flash-filters').click();
    await select(0).waitFor();
    assert.ok(!await select(0).isChecked());
    await action('flash-exclude').first().click();
    await page.getByRole('button',{name:'已排除（2）'}).waitFor();
    assert.match(await target.innerText(),/112 件/);
    await find('[data-view=excluded]').click();
    assert.match(await target.innerText(),/112 件.*已排除商品不参与/s);
    await find('[data-action=flash-restore][data-id="'+products[0].id+'"]').click();
    await page.getByRole('button',{name:'已排除（1）'}).waitFor();
    await find('[data-view=available]').click();
    await search.locator('[name=productIds]').fill(products[1].id);
    await search.locator('[type=submit]').click();
    assert.match(await target.innerText(),/1 件.*筛选后可参与/s);
    await create.click();
    await find('[data-flash-scope]').waitFor();
    assert.match(await find('[data-flash-scope]').innerText(),/当前筛选 1 个商品/);
    await action('close-modal').click();
    await action('reset-flash-filters').click();
    await check(1024,768);
    await check(768,880,'compact');
    await check(390,844);
    await check(320,640,'compact');
    const table=find('.flash-table-wrap');
    await table.evaluate(el=>el.scrollTo(el.scrollWidth,el.scrollHeight));
    await select(pageCount-1).waitFor();
    assert.ok(await table.evaluate(el=>{
      const area=el.getBoundingClientRect(),action=el.querySelector('.flash-candidate-row:last-child .flash-row-actions').getBoundingClientRect();
      return action.left>=area.left&&action.right<=area.right+1&&action.bottom<=area.bottom+1;
    }));
    await table.evaluate(el=>el.scrollTo(0,0));
    await check(1440,900);
    await select(0).check();
    await create.click();
    await find('[data-flash-scope]').waitFor();
    assert.match(await find('[data-flash-scope]').innerText(),/1个商品参与/);
    assert.deepEqual(await page.evaluate(()=>self.calls),[]);
    await action('confirm-flash').click();
    await page.waitForFunction(()=>!!self.finish);
    assert.deepEqual(await page.evaluate(()=>self.calls),[[products[0].id]]);
    assert.ok(await find('[data-promotion-progress-action=stop]').isVisible());
    await page.evaluate(()=>self.finish());
    await find('dialog[open]').waitFor();
    assert.match(await find('dialog[open]').innerText(),discount?/结果待确认活动/:/创建失败活动/);
    await action('close-modal').click();
    if(discount){
      await find('[data-flash-notices] [data-action=ack-flash]').waitFor();
      await action('flash-task-progress').click();
      await find('dialog[open] [data-action=ack-flash][data-pending-name]').waitFor();
      await page.keyboard.press('Escape');
      await find('dialog[open]').waitFor({state:'detached'});
      assert.match(await target.innerText(),/待核对/);
    }else assert.equal(await find('[data-promotion-progress-failed]').innerText(),'1');
    assert.deepEqual(await page.evaluate(()=>self.calls),[[products[0].id]]);
    assert.deepEqual(errors,[]);
    await context.close();
  }
  console.log('TK 秒杀管理、商品折扣双主题、两档密度、六档宽度、创建范围、进度及待核对通过（隔离模拟）。');
}finally{await browser.close();}
