// Exercise the real panel with synthetic product data. All requests stay inside the test route.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium, testChromeExecutable} from './browser-runtime.mjs';

const reports = path.resolve('reports');
const root = path.resolve(process.argv.includes('--source') ? 'src' : 'dist');
const files = new Set(await fs.readdir(root));
const origin = 'https://opportunities.invalid';
await fs.mkdir(reports, {recursive:true});

const platform = `
export const isExtension=false;
export const context=async()=>({connected:true,canReadProducts:true,canReadOpportunities:true,epoch:0,url:'https://seller-th.tiktok.com/homepage'});
export const loadSaved=async()=>({});
export const providerScope=()=>'';
export const download=async()=>{throw Error('Unexpected download in panel layout test')};
self.demo={reads:[],saved:{},omitted:[]};
export const readLocal=async()=>self.demo.saved;
export const saveLocal=async values=>Object.assign(self.demo.saved,values);
const scope={sellerId:'1234567890123456789',region:'TH',origin:'https://seller-th.tiktok.com'};
const types=[{name:'热搜词',val:111,extraGet:{opportunity_type:2},extraPost:{opportunity_type:2}},{name:'热门商品',val:222,extraPost:{opportunity_type:3}}];
const names=['复古波纹防摔手机壳','透明磨砂磁吸手机壳','牛油果绿硅胶保护套','海盐蓝渐变手机壳','蜜桃粉镜头全包软壳','深紫星空防摔保护套','琥珀橙轻薄手机壳','石墨灰磁吸支架手机壳'];
export const readOpportunities=async options=>{
  self.demo.reads.push(options);
  if(options.categories)return {categories:[{id:'78',label:'手机壳',name:'手机壳',path:['78']}],nativeCategories:[]};
  const type=types.find(entry=>entry.val===options.opportunityType)||types[0];
  const page=options.page||1,pageSize=options.pageSize||100,total=168;
  const opportunities=Array.from({length:Math.min(pageSize,total-(page-1)*pageSize)},(_,index)=>{
    const i=(page-1)*pageSize+index;
    return {lead_id:String(7702437620249171764n+BigInt(i)),lead_name:names[i%names.length],
      category_path:'手机与数码 / 手机配件 / 手机壳',level3_cate_name_key:'magellan_78',
      clue_tag_info_list:i%3===0?[{tag_name:'高潜力'}]:[],pic_url:[location.origin+'/case-'+i%8+'.svg'],
      search_volume:String(28642-i*126),online_products:String(128+i*19),l30d_sales_volume:String(5630-i*21),
      search_volume_ring_ratio:i%4===2?'-4.25%':'12.6%',online_products_ring_ratio:i%2?'.04':'-.027'};
  });
  return {opportunities,types,typeConfig:type,opportunityType:type.val,page,pageSize,total,hasMore:page*pageSize<total,context:scope,categoryInfos:options.categoryInfos||[]};
};
export const readOpportunitySubmissionProducts=async()=>({products:Array.from({length:58},(_,i)=>({
  product_id:String(100001+i),product_name:names[i%8],total_stock:38+i,category_id:'78',
  image:location.origin+'/case-'+i%8+'.svg',min_price:19+i,stats:{impression_cnt:80+i,unit_sold_cnt:i}
})).filter(product=>!self.demo.omitted.includes(product.product_id))});
`;

function caseSvg(index) {
  const color = ['#9b355e','#ac98c4','#639379','#4577aa','#cf7586','#615591','#be692e','#3e485e'][index];
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
    <rect width="64" height="64" fill="${color}" opacity=".15"/>
    <g transform="rotate(${index%2 ? 14 : -14} 32 32)">
      <rect x="17" y="6" width="30" height="53" rx="6" fill="${color}"/>
      <rect x="19" y="8" width="26" height="49" rx="5" fill="none" stroke="white" opacity=".45"/>
      <rect x="21" y="10" width="12" height="13" rx="3" fill="#192330"/>
      <circle cx="25" cy="14" r="2.4" fill="#718399"/><circle cx="29" cy="19" r="2.4" fill="#718399"/>
      <circle cx="32" cy="36" r="9" fill="none" stroke="white" opacity=".55" stroke-width="2"/>
    </g></svg>`;
}

function layout(panel) {
  const table=panel.querySelector('table'), wrap=panel.querySelector('.table-wrap');
  const filters=panel.querySelector('.opportunity-query-fields');
  const boxes=Array.from(filters.children,node=>node.getBoundingClientRect());
  const input=getComputedStyle(filters.firstElementChild);
  const sources=table.querySelectorAll('tr:first-child [data-opportunity-collection-action]');
  const before=wrap.scrollLeft;
  wrap.scrollLeft=wrap.scrollWidth;
  const match=table.querySelector('[data-action=opportunity-match]').getBoundingClientRect();
  const viewport=wrap.getBoundingClientRect();
  const checks={
    fits:document.documentElement.scrollWidth===innerWidth && panel.scrollWidth<=panel.clientWidth+1,
    controlsFit:['.opportunity-topline','.opportunity-query-fields','.opportunity-submit-options','footer'].every(selector=>{
      const node=panel.querySelector(selector);
      return node.scrollWidth<=node.clientWidth+1;
    }),
    typeSize:input.fontSize==='14px',
    density:boxes[0].height===(innerWidth<=390?44:document.documentElement.dataset.xgDensity==='compact'?32:36),
    reachable:match.left>=viewport.left && match.right<=viewport.right,
    aligned:innerWidth<1296 || sources[0].offsetTop===sources[1].offsetTop,
    pairs:innerWidth>390 || (boxes[0].top===boxes[1].top && boxes[2].top===boxes[3].top),
    scroll:innerWidth>390 || (wrap.scrollLeft>0 && match.height>=44)
  };
  wrap.scrollLeft=before;
  return checks;
}

const browser=await chromium.launch({headless:true,executablePath:testChromeExecutable(reports)});
const report={passed:false,realStore:false,realWrites:false,errors:[],unexpected:[],layouts:[]};
try {
  const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:'reduce'});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),name=url.pathname.slice(1);
    if(url.origin!==origin){report.unexpected.push(url.href);return route.abort();}
    if(name==='platform.js')return route.fulfill({contentType:'text/javascript',body:platform});
    const image=/^case-([0-7])\.svg$/.exec(name);
    if(image)return route.fulfill({contentType:'image/svg+xml',body:caseSvg(Number(image[1]))});
    return files.has(name)?route.fulfill({path:path.join(root,name)}):route.fulfill({status:404});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  page.on('pageerror',error=>report.errors.push(error.message));
  const panel=page.locator('.opportunity-panel');
  const search=panel.locator('input[name=keyword]');
  const submit=panel.locator('[data-op-action=submit]');
  const picker=page.locator('[data-opportunity-product-picker]');
  const chooseProducts=panel.locator('[data-op-action=choose-products]');
  const pickerRows=picker.locator('[data-picker-product]');
  const pickerAction=action=>picker.locator('[data-picker-action='+action+']');
  const pickerSummary=picker.locator('.opportunity-picker-scope [role=status]');
  const waitList=()=>panel.locator('[aria-busy=false] tr[data-lead-id]').first().waitFor().catch(async error=>{
    throw new Error((await page.locator('body').innerText()).slice(0,800),{cause:error});
  });
  await page.goto(origin+'/app.html?view=opportunities');
  for(const theme of ['light','dark'])for(const density of ['standard','compact']){
    await page.setViewportSize({width:1440,height:900});
    await page.evaluate(({theme,density})=>{
      localStorage.setItem('xinggui.ui.theme',theme);
      localStorage.setItem('xinggui.ui.density',density);
    },{theme,density});
    await page.reload();
    await waitList();
    await page.locator('html[data-xg-theme='+theme+'][data-xg-density='+density+']').waitFor();
    await page.evaluate(()=>document.fonts.ready);
    if(density==='standard'){
      await panel.locator('tbody img').first().evaluate(img=>img.decode());
      await page.screenshot({path:path.join(reports,'tk-opportunities-'+theme+'.png')});
      await chooseProducts.click();
      await picker.getByText(/请先点「加载全店商品」/).waitFor();
      await pickerAction('load').click();
      await pickerRows.first().check();
      await pickerAction('next').click();
      await pickerRows.first().check();
      assert.match(await pickerSummary.innerText(),/本页已选 1 件 · 其他页 1 件 · 筛选外 0 件/);
      await picker.locator('tbody img').first().evaluate(img=>img.decode());
      await page.screenshot({path:path.join(reports,'tk-opportunities-picker-'+theme+'.png')});
      for(const width of [1024,390,320]){
        await page.setViewportSize({width,height:720});
        assert.ok(await picker.evaluate(host=>['.modal-body','.modal-foot','.opportunity-picker-controls'].every(selector=>{
          const element=host.querySelector(selector);
          return element.scrollWidth<=element.clientWidth+1;
        })),theme+' picker '+width);
      }
      await pickerAction('cancel').click();
      assert.equal(await submit.innerText(),'一键提报全店商品');
    }
    for(const width of [1440,1366,1296,1024,768,390,320]){
      await page.setViewportSize({width,height:900});
      const checks=await panel.evaluate(layout);
      if(width===1296)assert.deepEqual(await panel.locator('thead th').evaluateAll(cells=>
        cells.slice(1,5).map(cell=>Math.round(cell.getBoundingClientRect().width))),[105,90,120,105]);
      report.layouts.push({theme,density,width,checks});
      assert.ok(Object.values(checks).every(Boolean),JSON.stringify(report.layouts.at(-1)));
    }
  }
  await panel.locator('.opportunity-collect-menu summary').click();
  for(const action of ['collect-amazon','collect-1688']){
    const option=panel.locator('[data-op-action='+action+']');
    assert.ok(await option.evaluate(node=>node.getBoundingClientRect().left>=0 && node.getBoundingClientRect().right<=innerWidth));
  }
  await panel.locator('.opportunity-collect-menu summary').click();
  await page.setViewportSize({width:1440,height:900});
  assert.ok(await panel.locator('[data-op-action=records]').isDisabled());
  assert.equal(await panel.locator('tbody [type=checkbox]').count(),0);
  assert.equal(await submit.innerText(),'一键提报全店商品');
  assert.ok(await panel.locator('[data-op-skip-repeat]').isChecked());
  assert.match(await panel.locator('#opportunity-search-hint').innerText(),/先搜索再导出/);
  assert.match(await panel.locator('#opportunity-scope').innerText(),/提报时会同时更新商品标题/);
  await panel.getByRole('button',{name:'热门商品',exact:true}).click();
  await waitList();
  assert.equal(await panel.locator('.opportunity-title-warning').count(),0);
  await chooseProducts.click();
  await picker.getByRole('button',{name:'加载全店商品'}).click();
  await pickerRows.last().check();
  assert.ok(await picker.locator('.table-wrap').evaluate(node=>node.scrollTop>0));
  await pickerAction('next').click();
  await pickerRows.first().check();
  await picker.locator('[data-picker-query]').fill('100050');
  await pickerAction('search').click();
  assert.match(await pickerSummary.innerText(),/本页已选 1 件 · 其他页 0 件 · 筛选外 1 件/);
  await pickerAction('unselect').click();
  assert.match(await pickerSummary.innerText(),/本页已选 0 件 · 其他页 0 件 · 筛选外 1 件/);
  await picker.getByRole('button',{name:'确定（1 个商品）'}).click();
  assert.equal(await submit.innerText(),'提报已选商品 (1)');
  assert.match(await panel.locator('#opportunity-clear-hint').innerText(),/清空已选商品后恢复全店提报/);
  await chooseProducts.click();
  await pickerAction('all').click();
  assert.match(await pickerSummary.innerText(),/本页已选 50 件 · 其他页 8 件/);
  await pickerAction('clear').click();
  assert.match(await picker.locator('#opportunity-picker-apply-hint').innerText(),/全店范围/);
  await pickerAction('cancel').click();
  await page.evaluate(()=>self.demo.omitted=['100051']);
  await chooseProducts.click();
  await pickerAction('load').click();
  await picker.getByText(/已选商品全部缺失/).waitFor();
  await pickerAction('cancel').click();
  assert.equal(await submit.innerText(),'提报已选商品 (1)');
  await search.fill('手机壳');
  const before=await page.evaluate(()=>self.demo.reads.length);
  await page.locator('[data-xg-toggle=light]').click();
  await page.locator('html[data-xg-theme=light]').waitFor();
  assert.equal(await search.inputValue(),'手机壳');
  await panel.locator('[data-action=clear-opportunities]').click();
  assert.equal(await search.inputValue(),'');
  assert.equal(await page.evaluate(()=>self.demo.reads.length),before);
  await panel.locator('[data-action=next-opportunities]').click();
  await waitList();
  assert.equal(await page.evaluate(()=>self.demo.reads.at(-1).page),2);
  assert.equal(await panel.locator('.opportunity-scope strong').innerText(),'已选 1 个商品');
  await panel.locator('[data-op-action=clear-products]').click();
  assert.equal(await submit.innerText(),'一键提报全店商品');
  await page.evaluate(()=>self.demo.saved['opportunity-pending:TH:1234567890123456789']={pending:true});
  await panel.locator('form [type=submit]').click();
  await waitList();
  await panel.locator('.opportunity-pending').waitFor();
  assert.ok(await submit.isDisabled());
  assert.ok(await panel.locator('[data-op-action=acknowledge]').isEnabled());
  assert.deepEqual(report.errors,[]);
  assert.deepEqual(report.unexpected,[]);
  report.passed=true;
  console.log('商品机会双主题与密度、'+report.layouts.length+' 组布局、标题提示、批量采集菜单、跨页选品与筛选外保留、失效提示、待核对保护通过');
} finally {
  await fs.writeFile(path.join(reports,'tk-opportunities-ui-check.json'),JSON.stringify(report,null,2));
  await browser.close();
}
