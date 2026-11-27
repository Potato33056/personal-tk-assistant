// Actual build and column controls with an isolated merchant adapter.
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4491',reports=path.resolve('reports');
const dist=path.resolve(process.argv.includes('--source')?'src':'dist'),files=new Set(await fs.readdir(dist));
const metricSchema=JSON.parse(await fs.readFile(path.join(dist,'product-metrics.json'),'utf8'));
const report={passed:false,realStore:false,realAI:false,unexpectedRequests:[],errors:[],layouts:[]};
const platform=`export const isExtension=false;
export const download=async()=>{};export const allowProvider=async()=>{};
export const callAI=async()=>{throw Error('No provider calls in product header fixture');};
export const context=async()=>({connected:true,canReadProducts:true,epoch:0,url:'https://seller-th.tiktok.com/homepage'});
export const loadSaved=async()=>({});export const readLocal=async()=>({});
self.preferenceGates=[];export const saveLocal=async()=>{if(self.holdPreferenceSave)await new Promise(resolve=>self.preferenceGates.push(resolve));};export const providerScope=()=>'';
const shop={sellerId:'1234567890123456789',region:'TH',origin:'https://seller-th.tiktok.com'};
const products=Array.from({length:3},(_,index)=>({
  id:String(9007199254740993001n+BigInt(index)),title:'ของเล่นเสริมพัฒนาการเด็ก '+index,price:'100',stock:10,
}));
export const readProducts=async options=>{
  if(self.failNextProductList&&!options.scopeOnly){self.failNextProductList=false;await new Promise(resolve=>self.releaseListFailure=resolve);throw Error('隔离测试商品读取失败');}
  return options.scopeOnly?{context:shop}:{products:options.countOnly?[]:products,total:products.length,pageSize:50,context:shop,metricsToken:'fixture',warnings:[]};
};
const keys=${JSON.stringify(metricSchema.options.map(item=>item.key))};
export const readProductMetrics=async()=>({
  stats:products.map((row,index)=>[row.id,Object.fromEntries(keys.map(key=>[key,key==='product_card_ctr'?(index+1)/100:index+1]))]),warnings:[],
});`;
await fs.mkdir(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900}});
  await context.route('**/*',async route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin){report.unexpectedRequests.push(url.href);return route.abort();}
    if(name==='platform.js')return route.fulfill({contentType:'text/javascript; charset=utf-8',body:platform});
    return files.has(name)?route.fulfill({path:path.join(dist,name)}):route.fulfill({status:404});
  });
  const page=await context.newPage();page.on('pageerror',error=>report.errors.push(error.message));
  await page.goto(origin+'/app.html?view=products');
  await page.locator('.product-data-row').first().waitFor();
  assert.deepEqual(await page.locator('.metric-data button').evaluateAll(nodes=>nodes.map(node=>node.dataset.sort)),metricSchema.defaultMetrics);
  await page.locator('[data-sort=product_card_ctr]').click();
  assert.match(await page.locator('[data-sort=product_card_ctr]').textContent(),/ ↑$/);
  await page.locator('[data-sort=product_card_ctr]').click();
  assert.match(await page.locator('[data-sort=product_card_ctr]').textContent(),/ ↓$/);
  await page.locator('[data-sort=product_card_ctr]').press('Enter');
  assert.equal(await page.locator('[data-sort=product_card_ctr]').textContent(),'商品卡点击率');
  assert.equal(await page.locator('[data-sort=product_card_ctr]').evaluate(node=>document.activeElement===node),true);

  await page.getByRole('button',{name:'筛选商品',exact:true}).click();
  await page.evaluate(()=>self.failNextProductList=true);
  await page.getByRole('button',{name:'重新加载商品数据',exact:true}).click();
  await page.waitForFunction(()=>typeof self.releaseListFailure==='function');
  const search=page.locator('#product-filters [name=keyword]');
  assert.equal(await page.locator('#product-filters [type=submit]').isDisabled(),true);
  assert.equal(await page.locator('[data-action=reset-filter]').isEnabled(),true);
  await search.click();await page.keyboard.type('unsent');
  await search.evaluate(input=>{self.editingProductKeyword=input;input.setSelectionRange(2,4);self.releaseListFailure();});
  await page.getByText('隔离测试商品读取失败',{exact:true}).waitFor();
  assert.deepEqual(await search.evaluate(input=>[input===self.editingProductKeyword,document.activeElement===input,input.selectionStart,input.selectionEnd]),[true,true,2,4]);
  await page.keyboard.type('XYZ');assert.equal(await search.inputValue(),'unXYZnt');
  await page.locator('[data-action=reset-filter]').click();
  await page.getByRole('button',{name:'重新加载商品数据',exact:true}).click();
  await page.getByText('隔离测试商品读取失败',{exact:true}).waitFor({state:'hidden'});

  for(const width of [1440,390]){
    await page.setViewportSize({width,height:900});
    if(!await page.locator('#product-filters').isVisible())await page.getByRole('button',{name:'筛选商品',exact:true}).click();
    if(!await page.locator('#exposure-filters').isVisible())await page.getByRole('button',{name:'曝光筛选',exact:true}).click();
    const keyword=page.locator('#product-filters [name=keyword]'),age=page.locator('#product-filters [name=days]');
    const exposure=page.locator('#exposure-filters input[type=number]').first();
    const operator=page.locator('#exposure-filters').getByRole('combobox').first();
    await keyword.click();await page.keyboard.type('unsent draft');
    await age.click();await page.keyboard.type('4.5');
    await exposure.click();await page.keyboard.type('1.5');
    await operator.click();
    await page.getByRole('listbox').getByRole('option',{name:'大于',exact:true}).click({timeout:2000});
    assert.equal(await keyword.inputValue(),'unsent draft','typing must enter the draft before selection');
    const first=page.locator('[data-select]').first(),master=page.locator('[data-select-all]');
    await first.click();assert.equal(await keyword.inputValue(),'unsent draft');assert.equal(await age.inputValue(),'4.5');
    assert.equal(await exposure.inputValue(),'1.5');assert.equal(await operator.textContent(),'大于');
    assert.equal(await first.evaluate(node=>document.activeElement===node),true);
    assert.equal(await master.evaluate(node=>node.indeterminate),true);
    await first.press('Space');assert.equal(await first.isChecked(),false);assert.equal(await first.evaluate(node=>document.activeElement===node),true);
    await master.focus();await master.press('Space');assert.equal(await page.locator('[data-select]:checked').count(),3);
    assert.equal(await master.evaluate(node=>node.indeterminate),false);assert.equal(await master.evaluate(node=>document.activeElement===node),true);
    await master.press('Space');assert.equal(await page.locator('[data-select]:checked').count(),0);
    await keyword.click();await keyword.press('End');await keyword.pressSequentially(' applied');
    await page.locator('#product-filters [type=submit]').click();assert.equal(await page.locator('.product-data-row').count(),0);
    await page.locator('[data-action=reset-filter]').click();assert.equal(await page.locator('.product-data-row').count(),3);
    assert.equal(await keyword.inputValue(),'');assert.equal(await age.inputValue(),'');assert.equal(await exposure.inputValue(),'1.5');
    await exposure.click();await page.locator('#exposure-filters [type=submit]').click();assert.equal(await page.locator('.product-data-row').count(),2);
    await page.locator('[data-action=reset-exposure]').click();assert.equal(await page.locator('.product-data-row').count(),3);
    assert.equal(await exposure.inputValue(),'');
  }
  const exposureForm=page.locator('#exposure-filters'),exposureMenu=page.getByRole('listbox',{name:'曝光筛选运算符'});
  assert.equal(await exposureForm.getByRole('combobox').count(),20);
  for(const [index,trigger] of (await exposureForm.getByRole('combobox').all()).entries()){
    const id=await trigger.getAttribute('data-exposure-key'),input=exposureForm.locator(`[name="val:${id}"]`);
    await trigger.click();await exposureMenu.getByRole('option',{name:'等于',exact:true}).click();
    assert.equal(await trigger.textContent(),'等于');
    await input.click();await page.keyboard.type(`${index}.5`);assert.equal(await input.inputValue(),`${index}.5`);
  }
  const firstOperator=exposureForm.getByRole('combobox').first();
  await firstOperator.press('ArrowDown');await page.keyboard.press('Home');await page.keyboard.press('Enter');
  assert.equal(await firstOperator.textContent(),'大于');
  await firstOperator.click();await exposureMenu.getByRole('option',{name:'小于',exact:true}).click();
  assert.equal(await firstOperator.textContent(),'小于');
  await firstOperator.click();await page.keyboard.press('Escape');assert.equal(await firstOperator.getAttribute('aria-expanded'),'false');
  await exposureForm.getByRole('button',{name:'重置',exact:true}).click();
  assert.ok((await exposureForm.locator('input[type=number]').evaluateAll(inputs=>inputs.every(input=>input.value===''))));
  const groups=['基础指标','商品卡','视频指标'];
  assert.deepEqual(await exposureForm.getByRole('heading',{level:3}).allTextContents(),groups);
  for(const [index,name] of groups.entries()){
    const group=exposureForm.getByRole('region',{name,exact:true});
    assert.equal(await group.getByRole('combobox').count(),[3,8,9][index]);
    assert.equal(await group.getByRole('spinbutton').count(),[3,8,9][index]);
  }
  const desktopPhotos=[[2560,1305],[1920,1080],[1440,900]];
  for(const [width,height,columns,groupColumns] of [[2560,1305,3,2],[2200,1080,3,2],[1920,1080,3,1],[1440,900,3,1],[1024,768,2,1],[390,844,1,1],[320,568,1,1]]){
    await page.setViewportSize({width,height});
    const geometry=await exposureForm.evaluate(form=>{
      const panel=form.getBoundingClientRect(),layout=form.querySelector('.exposure-groups').getBoundingClientRect();
      const productFilter=document.querySelector('#product-filters').getBoundingClientRect();
      const groupNodes=[...form.querySelectorAll('.exposure-group')];
      const groups=groupNodes.map(group=>group.getBoundingClientRect());
      const groupColumns=groupNodes.map(group=>new Set([...group.querySelectorAll('.exposure-row')].map(row=>Math.round(row.getBoundingClientRect().left))).size);
      const reset=form.querySelector('[data-action="reset-exposure"]').getBoundingClientRect();
      const rowsFit=[...form.querySelectorAll('.exposure-row')].every(row=>{
        const label=row.querySelector('label').getBoundingClientRect(),operator=row.querySelector('button').getBoundingClientRect();
        const value=row.querySelector('[type="number"]').getBoundingClientRect(),unit=row.querySelector('.exposure-value > span').getBoundingClientRect();
        return label.right<=operator.left&&operator.right<=value.left&&value.width>=64&&value.right<=unit.left&&unit.right<=row.getBoundingClientRect().right+1;
      });
      return {columns:new Set(groups.map(group=>Math.round(group.left))).size,groupColumns,rowsFit,
        panelInsets:[layout.left-panel.left,panel.right-layout.right],
        leftDifference:panel.left-productFilter.left,rightDifference:panel.right-productFilter.right,
        groupWidths:groups.map(group=>group.width),columnGaps:groups.slice(1).map((group,index)=>group.left-groups[index].right),
        rightGroupInset:layout.right-groups.at(-1).right,
        actionsAligned:Math.abs(reset.right-layout.right)<=1,overflow:form.scrollWidth-form.clientWidth};
    });
    assert.equal(geometry.columns,columns,JSON.stringify(geometry));
    assert.deepEqual(geometry.groupColumns,[1,groupColumns,groupColumns],JSON.stringify(geometry));
    assert.ok(geometry.rowsFit&&geometry.overflow<=1,JSON.stringify(geometry));
    assert.ok(Math.abs(geometry.panelInsets[0]-geometry.panelInsets[1])<=1&&Math.abs(geometry.leftDifference)<=1&&Math.abs(geometry.rightDifference)<=1,JSON.stringify(geometry));
    if(columns===3)assert.ok(geometry.actionsAligned&&Math.abs(geometry.rightGroupInset)<=1,JSON.stringify(geometry));
    if(groupColumns===2)assert.ok(Math.abs(geometry.groupWidths[0]-440)<=1&&Math.abs(geometry.groupWidths[1]-geometry.groupWidths[2])<=1&&geometry.columnGaps.every(value=>Math.abs(value-20)<=1),JSON.stringify(geometry));
    if(width===2560){
      await page.locator('.main').evaluate(node=>node.scrollTop=0);
      await page.mouse.move(5,5);
      assert.ok((await page.locator('.product-table').boundingBox()).y<height);
      const png=await page.screenshot({path:path.join(reports,'0.2.59-product-filters-full-2560x1305.png'),animations:'disabled'});
      assert.equal(png.readUInt32BE(16),width);
      assert.equal(png.readUInt32BE(20),height);
    }
  }
  await page.getByRole('button',{name:'筛选商品',exact:true}).click();
  for(const [width,height] of desktopPhotos){
    await page.setViewportSize({width,height});
    await page.locator('.main').evaluate(node=>node.scrollTop=0);
    await exposureForm.screenshot({path:path.join(reports,`exposure-filter-${width}x${height}.png`)});
  }
  await page.setViewportSize({width:1440,height:900});
  await page.getByRole('button',{name:'列',exact:true}).click();
  await page.evaluate(()=>self.holdPreferenceSave=true);
  await page.locator('[data-metric=order_cnt]').click();
  assert.equal(await page.locator('.metric-data').count(),5,'column changes must update immediately while preference persistence is pending');
  assert.equal(await page.locator('[data-metric=order_cnt]').evaluate(node=>document.activeElement===node),true);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  await page.evaluate(()=>{self.holdPreferenceSave=false;self.preferenceGates.splice(0).forEach(resolve=>resolve());});
  await page.waitForTimeout(100);
  assert.equal(await page.locator('dialog[open]').count(),0,'a late preference save must not reopen the closed column dialog');

  async function measure(kind,width,containerWidth){
    await page.setViewportSize({width,height:900});
    await page.locator('.main').evaluate((node,value)=>{node.style.width=value?value+'px':'';},containerWidth);
    const data=await page.locator('.product-table-wrap').evaluate(wrap=>{
      const table=wrap.querySelector('table'),main=wrap.closest('.main');
      return {viewport:innerWidth,container:wrap.clientWidth,table:table.getBoundingClientRect().width,mainWidth:main.clientWidth,mainScroll:main.scrollWidth,
        headers:[...table.querySelectorAll('thead th')].map(th=>{
          const button=th.querySelector('button'),range=document.createRange();range.selectNodeContents(button||th);
          const textLines=new Set([...range.getClientRects()].map(rect=>Math.round(rect.top)));
          const style=getComputedStyle(th),label=button||th;
          return {text:label.textContent,width:th.getBoundingClientRect().width,contentWidth:th.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight),textWidth:range.getBoundingClientRect().width,lines:textLines.size,whiteSpace:getComputedStyle(label).whiteSpace};
        })};
    });
    for(const header of data.headers){
      assert.ok(header.lines<=1,`${kind}/${width}: wrapped ${header.text}`);
      assert.ok(header.textWidth<=header.contentWidth+1,`${kind}/${width}: clipped ${header.text}`);
    }
    assert.ok(data.mainScroll<=data.mainWidth+1,`${kind}/${width}: main overflow`);
    const before=await page.locator('.cell-select,.cell-product').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().x));
    await page.locator('.product-table-wrap').evaluate(node=>node.scrollLeft=node.scrollWidth);
    const after=await page.locator('.cell-select,.cell-product').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().x));
    if(width>=900)assert.deepEqual(after,before,`${kind}/${width}: frozen columns moved`);
    assert.equal(await page.locator('.product-table-wrap').evaluate(node=>node.scrollLeft>0),data.table>data.container+1);
    await page.locator('.product-table-wrap').evaluate(node=>node.scrollLeft=0);
    report.layouts.push({kind,...data});
  }
  for(const [width,container] of [[1440,null],[1024,null],[390,null],[1440,480]])await measure('default',width,container);
  await page.setViewportSize({width:1440,height:900});await page.locator('.main').evaluate(node=>node.style.width='');
  await page.getByRole('button',{name:'列',exact:true}).click();
  for(const item of metricSchema.options)await page.locator(`[data-metric="${item.key}"]`).check();
  assert.equal(await page.locator('[data-metric]:checked').count(),23);
  await page.getByRole('button',{name:'取消',exact:true}).click();
  assert.equal(await page.locator('.metric-data').count(),23);
  for(const [width,container] of [[1440,null],[1024,null],[390,null],[1440,480]])await measure('all-23',width,container);
  assert.deepEqual(report.errors,[]);assert.deepEqual(report.unexpectedRequests,[]);
  report.passed=true;console.log(JSON.stringify({passed:true,layouts:report.layouts.length,metrics:23,realStore:false,realAI:false}));
}catch(error){report.failure={message:error.message,stack:error.stack};throw error;}
finally{await fs.writeFile(path.join(reports,'product-metric-header-check.json'),JSON.stringify(report,null,2));await browser.close();}
