import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const reports=path.resolve('reports','sku-desk');
await fs.mkdir(reports,{recursive:true});
const origin='https://xinggui-orders.invalid';
const root=path.resolve(process.argv.includes('--source')?'src':'dist');
const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(path.resolve('reports')),
  args:['--disable-background-networking','--disable-sync','--no-first-run']});
const errors=[];
const layouts=[];
try {
  const context=await browser.newContext({serviceWorkers:'block',viewport:{width:1536,height:916},reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if (url.origin!==origin||route.request().method()!=='GET') {
      errors.push(url.origin);return route.abort();
    }
    const file=path.resolve(root,'.'+url.pathname);
    if (!file.startsWith(root+path.sep)) return route.abort();
    return route.fulfill({path:file}).catch(()=>route.fulfill({status:404}));
  });
  const page=await context.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.setDefaultTimeout(7000);
  const el=(action,index)=>page.locator('[data-dh="'+action+'"]'+(index!=null?'[data-index="'+index+'"]':''));
  const click=async(action,index)=>action==='edit'
    ?page.locator('.desk-actions [data-dh="edit"][data-index="'+index+'"]').click()
    :el(action,index).first().click();
  const field=key=>page.locator('[data-dh="field"][data-field="'+key+'"]').first();
  const wait=()=>page.locator('.dh-desk[aria-busy=false]').waitFor();
  const shot=async name=>{
    await page.mouse.move(2,2);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(reports,name+'.png'),animations:'disabled'});
  };
  const check=async name=>{
    await wait();
    const data=await page.evaluate(()=>{
      const overflow=[document.documentElement,...document.querySelectorAll('.main,.dh-desk,.desk-panel,.desk-head,.desk-filters,.desk-footer,.desk-tools,.dh-desk-editor,.dh-desk-confirm,.dh-desk-scroll')]
        .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.clientWidth,el.scrollWidth]);
      const box=document.querySelector('.dh-desk-scroll').getBoundingClientRect();
      const full=[...document.querySelectorAll('.dh-desk article')].filter(el=>{
        const r=el.getBoundingClientRect();return r.top>=box.top-1&&r.bottom<=Math.min(box.bottom,innerHeight)+1;
      }).length;
      return {overflow,full,width:innerWidth,height:innerHeight};
    });
    layouts.push({name,...data});
    await shot(name);
    assert.deepEqual(data.overflow,[],name);
    return data;
  };
  try {
    await page.goto(origin+'/app.html?view=workbench-orders');
    if (!await page.locator('.dh-desk').count()) await page.locator('[data-nav="workbench-orders"]').click();
    await click('demo');await wait();
    assert.equal(await el('auto-save').isChecked(),false);
    assert.equal(await el('auto-push').isChecked(),false);
    assert.equal(await page.locator('.dh-desk article').count(),7);
    await el('auto-save').check({force:true});
    await el('auto-push').check({force:true});
    await check('01-main');
    await click('sku-table');
    const search=page.getByRole('searchbox',{name:'搜索材质或缩写'});
    await search.fill('TYJT-GD');
    assert.match(await page.locator('.dh-order-panel tbody').innerText(),/天眼阶梯.*古董白/);
    await page.locator('.dh-order-panel [data-dismiss]').last().click();
    await click('edit',2);
    await field('material').selectOption('仿原水晶壳');
    await field('color').selectOption('橙色');
    await click('gallery');
    await page.getByRole('button',{name:'631003MX000268.png'}).click();
    assert.equal(await field('design').inputValue(),'631003MX000268');
    await check('02-complete');
    await click('apply');await wait();
    assert.equal(await el('push',2).count(),1);
    await page.locator('[data-dh="tab"][data-value="waiting"]').click();
    await el('select-all').check();
    await page.locator('button[data-dh="push"]:not([data-index])').click();
    await check('03-confirm');
    assert.match(await page.locator('.desk-footer').innerText(),/2 单.*3 条子单.*4 件/);
    await click('confirm-push');await wait();
    await check('04-unknown');
    assert.equal(await el('push',3).count(),0);
    await page.reload();await wait();
    assert.equal(await el('verify',3).count(),1);
    await click('verify',3);await wait();
    assert.equal(await el('result',3).count(),1);
    await click('records');
    assert.equal(await page.locator('.dh-order-panel tbody tr').count(),3);
    await page.keyboard.press('Escape');
    await click('edit',4);
    await page.locator('.desk-colors label').filter({hasText:'冷咖'}).click();
    await click('apply');await wait();
    assert.equal(await el('save',4).count(),1);
    await el('query').fill('TYJT-XX');
    assert.equal(await page.locator('.dh-desk article').count(),1);
    await click('reset');
    await el('auto-save').check({force:true});await el('auto-push').check({force:true});
    await click('seed');await wait();
    assert.equal(await el('result',0).count(),1);
    assert.equal(await el('push',1).count()+await el('push',2).count(),0);
    assert.match(await page.locator('.desk-footer').innerText(),/自动推送 1 单/);
    await click('refresh');await wait();
    await click('records');
    assert.equal(await page.locator('.dh-order-panel tbody tr').count(),7);
    await page.keyboard.press('Escape');
    for (const [width,height,theme,density] of [[1366,768,'dark','compact'],[1080,540,'light','compact'],[768,850,'dark','standard'],[390,844,'light','standard'],[320,640,'dark','compact']]) {
      await page.setViewportSize({width,height});
      await page.evaluate(([theme,density])=>{
        document.documentElement.dataset.xgTheme=theme;document.documentElement.dataset.xgDensity=density;
      },[theme,density]);
      const data=await check('screen-'+width);
      if (width>=1080) assert.ok(data.full>=(width===1366?7:4),JSON.stringify(data));
      if (width<=390) {
        await click('edit',2);
        await check('edit-'+width);
        await click('cancel-edit');
      }
    }
    await click('back');
    await wait();
    assert.equal(await el('auto-save').isEnabled(),false);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify(layouts));
  } catch(e) {
    await shot('failure');
    console.error(errors,layouts,await page.locator('body').innerText().then(t=>t.slice(0,850)));
    throw e;
  }
} finally {await browser.close();}
