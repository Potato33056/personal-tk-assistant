import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..'),reports=path.join(root,'reports'),origin='https://seller-th.tiktok.com';fs.mkdirSync(reports,{recursive:true});
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true}),page=await browser.newPage({viewport:{width:1320,height:1000},hasTouch:true}),checks=[],errors=[],unexpected=[];
page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',async route=>{const url=new URL(route.request().url());if(url.origin===origin&&url.pathname.startsWith('/src/')){const file=path.join(root,url.pathname.slice(1));if(file.startsWith(path.join(root,'src')+path.sep)&&fs.existsSync(file))return route.fulfill({contentType:'text/javascript',body:fs.readFileSync(file,'utf8')});}
  if(url.origin===origin&&url.pathname==='/product/manage')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="zh-CN"><meta charset="utf-8"><style>body{font:14px system-ui;background:#f5f7fa;color:#142236;padding:20px}main{max-width:1000px;margin:auto}#host{padding:20px;border-radius:12px;border:1px solid #dce3ed;background:white;margin-bottom:20px}button,select,input{font:inherit;border:1px solid #dce3ed;border-radius:6px;padding:7px 10px;background:white;color:inherit}button{cursor:pointer}button:disabled{opacity:.5}table{border-collapse:collapse;width:100%;background:white}td,th{border:1px solid #dce3ed;padding:10px;text-align:left;overflow-wrap:anywhere}label{white-space:normal}h2{margin-top:0}</style><main><h2>商家商品管理 · 模拟</h2><div id="host"></div><div id="product-table-container"><table><thead><tr><th>勾选</th><th>商品</th><th>Sales</th></tr></thead><tbody><tr data-row="7496314056348436617"><td><input type="checkbox"></td><td><div class="content-product">原商品一</div><span data-id="product.manage.table.columns.id">ID: 7496314056348436617</span></td><td>0</td></tr><tr data-row="2"><td><input type="checkbox"></td><td><div class="content-product">原商品二</div><span data-id="product.manage.table.columns.id">ID: 2</span></td><td>5</td></tr><tr data-row="3"><td><input type="checkbox"></td><td><div class="content-product">缺少指标的原商品</div><span data-id="product.manage.table.columns.id">ID: 3</span></td><td>0</td></tr></tbody></table></div><ul><li class="core-pagination-item core-pagination-item-active">1</li><li class="core-pagination-item core-pagination-item-next core-pagination-item-disabled" aria-disabled="true">下一页</li></ul></main></html>'});
  unexpected.push(route.request().url());await route.abort();
});
try{
  await page.goto(origin+'/product/manage');await page.evaluate(async()=>{
    const module=await import('/src/native-product-tools.js'),adapter=await import('/src/native-product-adapter.js'),table=document.querySelector('table'),data=[{product_id:'7496314056348436617',product_name:'原商品一'},{product_id:'2',product_name:'原商品二'},{product_id:'3',product_name:'缺指标'}],props={rowKey:'product_id',data,rowSelection:{selectedRowKeys:[]},pagination:{current:1,pageSize:20,total:3}},root={stateNode:{}},parent={memoizedProps:props,return:root},leaf={stateNode:table,return:parent};root.stateNode.current=root;root.child=parent;parent.child=leaf;table.__reactFiber$fixture=leaf;
    table.addEventListener('change',event=>{const row=event.target.closest('tr');row.classList.toggle('core-table-row-checked',event.target.checked);props.rowSelection.selectedRowKeys=[...table.querySelectorAll('tbody tr[data-row]')].filter(tr=>tr.querySelector('input').checked).map(tr=>tr.dataset.row);});
    const context={sellerId:'7496314056348436617',region:'TH',origin:location.origin};window.fixture={module,adapter,context,props,opens:[],metrics:[],saved:[],busy:false,holdNext:false,wrongContext:false};const f=window.fixture;
    f.bridge={getState:async()=>({context,config:module.cleanNativeProductConfig(),titleRegion:'TH',showDay:30,filter:{isShowDetailConfigs:false,impression_cnt_range_min:0,impression_cnt_range_max:0}}),selection:async()=>({...adapter.readNativeProductSelectionInPage(location.href),context}),metrics:async options=>{f.metrics.push(options);if(f.holdNext){f.holdNext=false;await new Promise(resolve=>f.release=resolve);}return {context:f.wrongContext?{...context,sellerId:'different'}:context,stats:options.visibleIds.flatMap(id=>id==='7496314056348436617'?[[id,{order_cnt:0,impression_cnt:0,gmv:{amount_formatted:'฿0.00'},product_card_ctr:.025}]]:id==='2'?[[id,{order_cnt:5,impression_cnt:100}]]:[])};},open:async intent=>{f.opens.push(intent);return intent.action==='title'?{successCount:intent.targetIds.length,failCount:0,succeededIds:intent.targetIds}:{opened:true};},savePreferences:async value=>f.saved.push(value),close:async()=>{f.closed=true;}};
    f.riskReads=0;
    f.bridge.risks=async(expected)=>{
      if(expected.sellerId!==context.sellerId)throw Error('错误店铺');
      f.riskReads++;
      if(f.holdRisks)await new Promise(resolve=>f.releaseRisks=resolve);
      return {enabled:true,centerUrl:'https://operations.invalid/tk/products',
        summary:{total:2,on_sale:1,detected_at:Date.now(),days_ago:0},risks:[
          {product_id:'7496314056348436617',level:'high',reasons:['图片相似','<b>模拟标题</b>']},
          {product_id:'2',level:'medium',reasons:[],removed:true}
        ]};
    };
    f.shadow=document.querySelector('#host').attachShadow({mode:'open'});
    const tools=document.createElement('div');f.shadow.append(tools);
    f.ui=module.mountNativeProductTools(tools,{bridge:f.bridge,onBusy:value=>f.busy=value});
  });
  await page.getByText('已选 0 件').waitFor();assert.equal(await page.locator('[data-native-exposure]').isChecked(),false);assert.equal(await page.locator('[data-native-ai]').isChecked(),false);assert.equal(await page.locator('[data-native-action=video]').isDisabled(),true);assert.equal(await page.locator('[data-native-action=material]').count(),0);checks.push('原默认开关、真实未接视频及原素材默认隐藏');
  const badge=page.locator('[data-xg-native-risk][data-level=high]');
  await badge.waitFor();
  assert.equal(await page.locator('[data-xg-native-risk]').count(),2);
  assert.match(await page.locator('.tk-risk-summary').innerText(),/2 个疑似侵权商品（1 个仍在售）/);
  await badge.hover();
  const destination=badge.getByRole('link',{name:'去运营中心查看'});
  await destination.waitFor();
  assert.equal(await destination.getAttribute('href'),'https://operations.invalid/tk/products');
  assert.equal(await destination.getAttribute('target'),'_blank');
  assert.equal(await destination.getAttribute('rel'),'noopener noreferrer');
  assert.equal(await badge.locator('li b').count(),0);
  assert.match(await badge.innerText(),/<b>模拟标题<\/b>/);
  const removed=page.locator('[data-xg-native-risk][data-removed]');
  await removed.focus();
  assert.match(await removed.innerText(),/商品已下架/);
  assert.match(await removed.innerText(),/与判罚商品部分相似/);
  assert.equal(await page.locator('tr[data-row="2"] input').isChecked(),false);
  const openTips=page.locator('[data-xg-native-risk]>span:visible');
  assert.equal(await openTips.count(),1,'mouse and keyboard must not show two explanations at once');
  await page.keyboard.press('Tab');
  const removedLink=removed.getByRole('link');
  assert.equal(await removedLink.evaluate(a=>a===document.activeElement),true);
  await page.keyboard.press('Escape');
  assert.equal(await openTips.count(),0);
  assert.equal(await removed.evaluate(el=>document.activeElement===el),true);
  await page.keyboard.press('Enter');
  await removedLink.waitFor();
  await page.keyboard.press('Escape');
  assert.equal(await openTips.count(),0);
  await page.keyboard.press('Space');
  await removedLink.waitFor();
  await page.mouse.move(2,2);
  await page.keyboard.press('Escape');
  assert.equal(await openTips.count(),0);
  checks.push('同一时间只显示一个风险明细。Tab 可进入链接，Esc 返回徽标，回车和空格可重新展开');
  checks.push('高/中风险和已下架提示不修改选择，原因按纯文本，链接固定指向当前站点的侵权商品页');
  await page.locator('[data-native-action=download]').click();assert.deepEqual(await page.evaluate(()=>fixture.opens[0].targetIds),['7496314056348436617','2','3']);assert.equal(await page.evaluate(()=>fixture.opens[0].detailMode),'advanced');
  await page.locator('[data-native-ai]').check();assert.equal(await page.evaluate(()=>fixture.opens.length),1);await page.locator('[data-native-action=start]').click();await page.waitForFunction(()=>fixture.opens.length===2&&!fixture.busy);assert.deepEqual(await page.evaluate(()=>fixture.opens[1].targetIds),['7496314056348436617','3']);assert.equal(await page.evaluate(()=>fixture.opens[1].salesCount),1);await page.locator('[data-native-ai]').uncheck();checks.push('无勾选原图当前页；标题原DOM销量排除且只发iframe intent');
  await page.locator('tr[data-row="2"] input').check();
  await page.getByText('已选 1 件',{exact:true}).waitFor();
  await page.locator('tr[data-row="2"] input').uncheck();
  await page.getByText('已选 0 件',{exact:true}).waitFor();
  await page.locator('tr[data-row="2"] input').check();
  await page.getByText('已选 1 件',{exact:true}).waitFor();
  await page.locator('[data-native-action=image]').click();assert.deepEqual(await page.evaluate(()=>fixture.opens[2].targetIds),['2']);assert.deepEqual(await page.evaluate(()=>fixture.opens[2].selectedIds),['2']);checks.push('工具条实时同步勾选数，图片工作台仅收到真实选中 ID');
  await page.locator('[data-native-exposure]').check();await page.waitForFunction(()=>document.querySelectorAll('.tk-native-exposure').length===2);assert.equal(await page.locator('[data-native-day]').inputValue(),'30');assert.match(await page.locator('.tk-native-exposure').first().innerText(),/2.50%/);assert.match(await page.locator('.tk-native-exposure').first().innerText(),/订单数: 0/);assert.equal(await page.locator('.tk-native-exposure[data-product-id="3"]').count(),0);checks.push('原11字段真实0/率/currency显示，缺整行不伪0');
  await page.waitForTimeout(400);const before=await page.evaluate(()=>fixture.metrics.length);
  await page.evaluate(async()=>{
    const f=window.fixture;
    f.panels=[...document.querySelectorAll('.tk-native-exposure')];
    f.merchantState=()=>[document.documentElement,document.body,document.querySelector('table'),document.querySelector('tr[data-row="2"]')].map(node=>[
      node.getAttributeNames().map(key=>[key,node.getAttribute(key)]),getComputedStyle(node).backgroundColor,getComputedStyle(node).color
    ]);
    f.beforeTheme=f.merchantState();f.savedCount=f.saved.length;
    const style=document.createElement('style');style.textContent=await (await fetch('/src/ui-theme.css')).text();
    f.shadow.append(style);
    const {createUiAppearance}=await import('/src/ui-appearance.js');
    f.appearance=createUiAppearance({root:f.shadow,external:true});
  });
  await badge.focus();
  await destination.waitFor();
  for(const [mode,density,theme=mode] of [['light','standard'],['dark','standard'],['dark','compact'],
    ['system','compact','dark'],['system','compact','light'],['light','compact'],['light','standard']]){
    if(mode==='system')await page.emulateMedia({colorScheme:theme});
    await page.evaluate(values=>fixture.appearance.sync(values),{theme:mode,density});
    await page.waitForFunction(theme=>document.querySelector('#host').dataset.xgTheme===theme,theme,{timeout:3000});
    const actual=await page.evaluate(()=>[...document.querySelectorAll('.tk-native-exposure')].map((panel,index)=>{
      const css=getComputedStyle(panel);
      return [panel===fixture.panels[index],css.backgroundColor,css.color,css.paddingTop,getComputedStyle(panel.querySelector('div')).columnGap];
    }));
    const expected=[true,theme==='dark'?'rgb(27, 51, 88)':'rgb(240, 245, 255)',theme==='dark'?'rgb(234, 240, 250)':'rgb(23, 36, 59)',density==='compact'?'8px':'12px',density==='compact'?'12px':'16px'];
    assert.deepEqual(actual,[expected,expected],theme+' '+density);
    assert.deepEqual(await badge.evaluate(node=>[getComputedStyle(node).color,getComputedStyle(node).paddingTop]),
      [theme==='dark'?'rgb(255, 150, 158)':'rgb(191, 53, 65)',density==='compact'?'1px':'2px']);
    assert.deepEqual(await badge.evaluate(node=>[node===document.activeElement,node.getAttribute('aria-describedby')===node.querySelector('ul').id,
      getComputedStyle(node.firstElementChild).color,node.firstElementChild.offsetWidth>0]),
      [true,true,theme==='dark'?'rgb(234, 240, 250)':'rgb(23, 36, 59)',true]);
    if(mode==='dark'&&density==='compact')await page.screenshot({path:path.join(reports,'native-product-risk-dark.png')});
    assert.equal(await page.evaluate(()=>fixture.riskReads),1);
  }
  await page.keyboard.press('Escape');
  assert.equal(await badge.getAttribute('aria-describedby'),null);
  checks.push('打开风险说明时切换浅色、深色、跟随系统和密度，说明与商品 ID 保持关联，不移焦点或重读');
  await page.waitForTimeout(700);assert.equal(await page.evaluate(()=>fixture.metrics.length),before);checks.push('自身曝光插入不反复触发读取');
  assert.deepEqual(await page.evaluate(()=>fixture.merchantState()),await page.evaluate(()=>fixture.beforeTheme));
  assert.equal(await page.evaluate(()=>fixture.saved.length===fixture.savedCount),true);
  assert.equal(await page.locator('tr[data-row="2"] input').isChecked(),true);
  assert.equal(await page.locator('[data-native-exposure]').isChecked(),true);
  assert.equal(await page.locator('[data-native-day]').inputValue(),'30');
  checks.push('曝光条在主题延迟加载和浅深色、标准紧凑切换时原位更新，不改宿主属性、商品勾选和天数，不重读或保存');
  await page.locator('[data-native-action=cleanup]').click();await page.getByRole('dialog',{name:'筛选无流量商品'}).waitFor();assert.equal(await page.locator('[data-native-range]').count(),4);await page.locator('[data-native-detail]').check();assert.equal(await page.locator('[data-native-range]').count(),22);await page.locator('[data-native-detail]').uncheck();
  await page.locator('[data-native-action=confirm-cleanup]').click();await page.getByText(/成功勾选 1 个无流量商品/).waitFor();assert.equal(await page.locator('tr[data-row="7496314056348436617"] input').isChecked(),true);assert.equal(await page.locator('tr[data-row="2"] input').isChecked(),false);assert.equal(await page.locator('tr[data-row="3"] input').isChecked(),false);assert.equal(await page.evaluate(()=>fixture.opens.length),3);checks.push('原确认勾选只改原checkbox，无下架/AI/额外工作台动作，缺数据跳过');
  await page.evaluate(()=>fixture.holdNext=true);await page.locator('[data-native-day]').selectOption('7');await page.waitForFunction(()=>!!fixture.release);await page.locator('[data-native-day]').selectOption('15');await page.evaluate(()=>fixture.release());await page.waitForFunction(()=>document.querySelectorAll('.tk-native-exposure[data-show-day="15"]').length===2);assert.equal(await page.locator('.tk-native-exposure[data-show-day="7"]').count(),0);checks.push('切天数后晚到旧曝光丢弃，新日范围继续读取');
  await page.screenshot({path:path.join(reports,'native-product-tools-desktop.png'),fullPage:true});await page.setViewportSize({width:390,height:844});await page.locator('[data-native-action=cleanup]').click();await page.locator('[data-native-detail]').check();await page.screenshot({path:path.join(reports,'native-product-tools-mobile.png'),fullPage:true});const bounds=await page.getByRole('dialog').boundingBox();assert.ok(bounds.x>=0&&bounds.x+bounds.width<=391);checks.push('桌面及390px原11字段筛选modal无横向溢出');await page.locator('[data-native-action=cancel]').click();
  await page.evaluate(()=>{const row=document.querySelector('tr[data-row="7496314056348436617"]');row.querySelector('span').textContent='ID: 9';row.dataset.row='9';fixture.props.data[0].product_id='9';fixture.props.rowSelection.selectedRowKeys=['9'];});await page.waitForTimeout(500);assert.equal(await page.locator('.tk-native-exposure[data-product-id="7496314056348436617"]').count(),0);checks.push('原行复用ID变化清理旧曝光，不把旧stats挂新商品');
  assert.equal(await badge.count(),0);
  assert.equal(await removed.count(),1);
  await removed.tap();
  await removedLink.waitFor();
  const popover=await removed.locator('> span').boundingBox();
  assert.ok(popover.x>=0&&popover.x+popover.width<=390);
  await page.setViewportSize({width:320,height:844});
  await removed.scrollIntoViewIfNeeded();
  await page.waitForFunction(()=>{const pop=document.querySelector('[data-xg-native-risk]>span')?.getBoundingClientRect();
    return pop?.width>0&&pop.left>=0&&pop.right<=innerWidth&&pop.bottom<=innerHeight;},null,{timeout:3000});
  await page.setViewportSize({width:320,height:480});
  await removed.evaluate(el=>el.scrollIntoView({block:'center'}));
  await removed.tap();
  await removedLink.waitFor();
  await page.waitForFunction(()=>{const pop=document.querySelector('[data-xg-native-risk]>span')?.getBoundingClientRect();
    return pop?.width>0&&pop.left>=0&&pop.right<=innerWidth&&pop.top>=0&&pop.bottom<=innerHeight;},null,{timeout:3000});
  await page.screenshot({path:path.join(reports,'native-product-risk-320.png')});
  await page.locator('h2').tap();
  assert.equal(await openTips.count(),0);
  await page.setViewportSize({width:390,height:844});
  await removed.tap();
  await removedLink.waitFor();
  assert.equal(await page.locator('tr[data-row="2"] input').isChecked(),false);
  checks.push('触屏查看、点外部收起、390 缩到 320 像素不切断提示和链接，不改变商品选择');
  await page.evaluate(async()=>{
    const f=fixture;
    f.holdRisks=true;
    const waiting=f.ui.refreshRisks();
    await f.ui.refreshRisks(true);
    f.releaseRisks();
    await waiting;
  });
  assert.equal(await page.locator('[data-xg-native-risk],.tk-risk-summary').count(),0);
  checks.push('390px 徽标明细不溢出，复用商品行、关闭开关和迟到结果不残留旧徽标');
  await page.evaluate(()=>{fixture.wrongContext=true;void fixture.ui.refresh();});await page.getByText('页面或店铺已切换，本次曝光已丢弃').waitFor();assert.equal(await page.locator('.tk-native-exposure').count(),0);checks.push('错店指标整批丢弃并清旧展示');
  await page.evaluate(()=>{fixture.ui.destroy();fixture.appearance.destroy();});assert.equal(await page.locator('.tk-native-exposure-row').count(),0);assert.equal(await page.locator('.tk-native-exposure').count(),0);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);fs.writeFileSync(path.join(reports,'native-product-tools-check.json'),JSON.stringify({passed:true,checks,unexpectedRequests:unexpected,pageErrors:errors,scope:'真实 native renderer 和 MAIN 选择器，React 列表与指标请求使用离线样本。无真实店铺、AI 或商品写入',screenshots:['native-product-tools-desktop.png','native-product-tools-mobile.png','native-product-risk-dark.png','native-product-risk-320.png']},null,2));console.log(JSON.stringify({passed:true,checks:checks.length,unexpectedRequests:unexpected.length,report:'reports/native-product-tools-check.json'}));
}finally{await browser.close();}
