// Run with --source to exercise src without building or changing any installed extension.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {operationsShopKey,violationHealth,accountViolationHealth} from '../src/operations-model.js';
import {downloadHealthWorkbook} from './operations-health-workbook.mjs';
import {demoShops} from '../operations-service/web-demo.js';

const origin='https://operations-health.invalid';
const root=path.resolve(process.argv.includes('--source')?'src':'dist');
const reports=path.resolve('reports'),out=path.join(reports,'operations-health-ui');
const now=Date.now(),day=86400000;
function shop(name,region,sellerId,score,replied,reason,review){
  const identity={name,region,sellerId,origin:'https://api-'+region.toLowerCase()+'.invalid'};
  const section={observedAt:now-3600000,complete:true,attempt:'complete'};
  // All three shops deliberately share record IDs. Two even share their seller ID.
  return {...identity,key:operationsShopKey(identity),ignored:false,boundAt:now-day*30,snapshot:{
    score:{...section,value:score},stats:{...section,value:{total_count:1,total_rate:.012,service_count:0,product_count:1,other_count:0}},
    violations:{...section,total:1,records:[{record_id:'7512300100000000001',create_time:now-day,type:'商品信息问题',
      reason,punishment:'商品已下架',suggestion:'核对商品信息后更新详情页。',can_appeal:true,appeal_deadline:now+day}]},
    reviews:{...section,total:27,neutral_review_count:3,positive_review_count:23,records:[{review_id:'7312200100000000001',review_time:now-day,
      star_level:2,is_replied:replied,reply_text:replied?'已为您安排更换。':'',review_text:review,product_name:'随行水杯',
      sku_specification:'海蓝 / 350 ml',order_id:'7612345678901234567'}]}
  }};
}
const shops=[
  shop('清迈生活馆','TH','7496000000000000123',188,false,'商品图片与实际颜色不符。','杯盖有明显划痕。'),
  shop('滨海家居','MX','7496000000000000123',172,true,'详情页缺少容量说明。','水杯外包装破损。'),
  shop('山野小铺','MX','7496000000000000124',0,false,'商品规格信息不一致。','商品颜色比图片深。')
];
const [a,b,c]=shops;
a.snapshot.shop_status=2;
a.snapshot.violations.records[0].appeal_status_label='模拟申诉状态';
a.snapshot.violations.records[0].suggestion=`<p>核对<b>商品规格</b> &amp; 详情。</p><ol><li>查看<a href="https://help.invalid/guide" onclick="throw 1">指南</a></li>
  <li><a href="javascript:throw 1">保留文字</a></li></ol><img src="https://unexpected.invalid/ad"><script>throw 1</script>
  <iframe src="https://unexpected.invalid/"></iframe><style>body { display:none }</style><p>${'长建议'.repeat(120)}完整结尾</p>`;
b.snapshot.violations.records[0].appeal_status=91;
b.snapshot.violations.records[0].suggestion='<style>body { display:none }</style>';
c.snapshot.violations.records[0].suggestion='';
b.snapshot.stats.value={total_count:4,total_rate:.024,service_count:1,service_rate:.006,product_count:3,other_count:0};
c.snapshot.shop_status=3;
// Legacy snapshots can omit the rating breakdown or status. Never label them zero or normal.
delete a.snapshot.reviews.neutral_review_count;
delete a.snapshot.reviews.positive_review_count;
const account={authenticated:true,origin:'https://ops.invalid',username:'模拟运营员'};
function install({shops,account,now}){
  const state=self.opsFixture={shops,account,enabled:true,writes:[],unexpected:[],reads:0,currentShopKey:shops[1].key};
  const values={}, listeners=new Set();
  const change=delta=>listeners.forEach(fn=>fn(delta,'local'));
  const local={
    get:async()=>structuredClone(values),
    set:async patch=>{
      const changes={};
      for(const [key,value] of Object.entries(patch)){
        changes[key]={oldValue:values[key],newValue:value};
        values[key]=value;
      }
      change(changes);
    }
  };
  state.signOut=()=>{
    state.account={authenticated:false};
    change({operationsAccountSession:{oldValue:account}});
  };
  async function sendMessage(message){
    const {type,accountOrigin,accountUsername,enabled,keys,ignored}=message;
    const ok=data=>({ok:true,data:structuredClone(data)});
    if(type==='CONTEXT')return ok({connected:true,platform:'tiktok',canReadProducts:true,epoch:7});
    if(type==='PANEL_STATE')return ok(null);
    if(type==='READ_SHOP_HEALTH'){
      state.reads++;
      return ok({context:{sellerId:'600001',region:'US',origin:'https://local.invalid'},finishedAt:now,warnings:[],
        shop:{shop_id:'600001',shop_name:'当前店模拟数据',region_code:'US',seller_shop_region:'US',health_score:198,
          recent_records:[],recent_negative_reviews:[],reviews_complete:true,violations_complete:true}});
    }
    if(type==='OPERATIONS_CONNECTION')return ok(state.account);
    if(type.startsWith('OPERATIONS_') && state.account.authenticated &&
       accountOrigin===account.origin && accountUsername===account.username && message.contextEpoch===7){
      if(type==='OPERATIONS_OVERVIEW'){
        if(state.readTimeout)return {ok:false,error:'signal timed out'};
        const result=ok({healthEnabled:state.enabled,shops,summary:state.summary,currentShopKey:message.includeCurrentShop?state.currentShopKey:''});
        if(state.delayRead)await new Promise(resolve=>state.release=resolve);
        return result;
      }
      if(type==='OPERATIONS_IGNORE'){
        state.writes.push({keys,ignored});
        for(const shop of shops)if(keys.includes(shop.key))shop.ignored=ignored;
        if(state.loseReceipt)return {ok:false,error:'signal timed out'};
        return ok({ok:true});
      }
      if(type==='OPERATIONS_HEALTH'){
        state.writes.push({enabled});
        state.enabled=enabled;
        return ok({healthEnabled:enabled});
      }
      if(type==='OPERATIONS_PRODUCT_FLAGS'){
        state.flags??={risk_badges_enabled:false,product_auto_sync_enabled:false};
        if(message.name){
          state.flagChanges??=[];
          state.flagChanges.push(message.name);
          state.flags[message.name]=enabled;
        }
        return ok({...state.flags});
      }
    }
    state.unexpected.push(type);
    return {ok:false,error:'Unexpected action or account scope'};
  }
  self.chrome={
    runtime:{id:'ops-health-fixture',getURL:file=>location.origin+'/'+file,getManifest:()=>({version:'0.2.118'}),onMessage:{addListener(){}},sendMessage},
    storage:{local,session:{get:async()=>({})},onChanged:{addListener:fn=>listeners.add(fn),removeListener:fn=>listeners.delete(fn)}}
  };
}

// Check both sheets in the actual download, including the row identity behind duplicate IDs.
let downloads=0;
async function verifyExport(page,expected,reviews=false){
  const book=await downloadHealthWorkbook(page,expected.length);
  assert.deepEqual(book.names,['店铺汇总',reviews?'差评明细':'违规明细']);
  assert.equal(book.summary.length,expected.length);
  assert.equal(book.details.length,expected.length);
  assert.doesNotMatch(JSON.stringify(book),/private-fixture-buyer|local-fixture-only/);
  for(const rows of [book.summary,book.details])assert.deepEqual(rows.map(row=>row[0]),expected.map(shop=>shop.name));
  for(const {name,region,snapshot,ordinary='—',actionable='-'} of expected){
    const summary=book.summary.find(row=>row[0]===name);
    assert.equal(summary[1],region==='TH'?'泰国':'墨西哥');
    assert.equal(summary[2],snapshot.shop_status===2?'正常':snapshot.shop_status===3?'关店':'-');
    assert.equal(summary[3],String(snapshot.score.value));
    assert.equal(summary[5],actionable,'Only use the explicit actionable count');
    assert.equal(summary[6],'1'); // Only one bad review among 27 ratings.
    assert.equal(summary[7],ordinary);
    assert.equal(summary[8],snapshot.stats.value.total_rate===.024?'2.4%':'1.2%');
    assert.deepEqual(summary.slice(9,12),['service_count','product_count','other_count'].map(key=>String(snapshot.stats.value[key]??'-')));
    const details=book.details.find(row=>row[0]===name);
    const item=(reviews?snapshot.reviews:snapshot.violations).records[0];
    assert.equal(details[3],reviews?item.review_text:item.reason);
    if(reviews)assert.equal(details[11],'-','Buyer names must stay out of shared workbooks');
    if(!reviews)assert.equal(details[6],String(item.appeal_status_label??item.appeal_status??'-'));
    if(!reviews)assert.equal(details[5],item.suggestion||'-');
    assert.equal(details.at(-1),reviews?item.review_id:item.record_id);
  }
  downloads++;
}

await fs.mkdir(out,{recursive:true});
const errors=[],shots=[];
const browser=await chromium.launch({executablePath:testChromeExecutable(reports),headless:true});
try{
  const context=await browser.newContext({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'Asia/Shanghai',
    serviceWorkers:'block',reducedMotion:'reduce'});
  await context.addInitScript(install,{shops,account,now});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!==origin||route.request().method()!=='GET'){errors.push(url.href);return route.abort();}
    if(!/^\/[\w-]+\.(js|html|css|json)$/.test(url.pathname))return route.fulfill({status:404});
    return route.fulfill({path:path.join(root,url.pathname.slice(1))});
  });
  const page=await context.newPage();
  page.setDefaultTimeout(7000);
  page.on('pageerror',err=>errors.push(err.message));
  const action=name=>page.locator('[data-health-action="'+name+'"]');
  const filter=name=>page.locator('[data-health-filter="'+name+'"]');
  const row=shop=>page.locator('.health-shop-row').filter({hasText:shop.name});
  const select=shop=>row(shop).locator('input');
  const details=page.locator('.health-details');
  const distribution=page.locator('.health-summary .health-distribution');
  const bars=()=>distribution.locator('.health-score-bars progress').evaluateAll(items=>items.map(item=>item.value));
  const suggestion=details.getByRole('button',{name:'查看官方建议'});
  const dialog=page.locator('dialog.health-suggestion[open]');
  const metrics=()=>page.locator('.health-stat').evaluateAll(rows=>Object.fromEntries(rows.map(row=>[row.querySelector('dt').textContent,row.querySelector('dd').textContent])));
  const writes=()=>page.evaluate(()=>opsFixture.writes);
  const loaded=()=>page.locator('[data-health-action=shared][aria-pressed=true]').waitFor();
  async function screenshots(mode){
    for(const theme of ['light','dark']){
      await page.evaluate(theme=>chrome.storage.local.set({'xinggui.ui.theme':theme}),theme);
      await page.locator('html[data-xg-theme='+theme+']').waitFor({state:'attached'});
      await page.evaluate(async()=>{await document.fonts.ready;document.activeElement?.blur();document.querySelector('.main').scrollTop=0;});
      await page.mouse.move(2,2);
      const name=mode+'-'+theme+'.png';
      await page.screenshot({path:path.join(out,name),animations:'disabled'});
      shots.push(name);
      for(const density of ['compact','standard']){
        await page.evaluate(density=>chrome.storage.local.set({'xinggui.ui.density':density}),density);
        await page.locator('html[data-xg-density='+density+']').waitFor({state:'attached'});
        for(const width of [1366,1024,768,390,320]){
          await page.setViewportSize({width,height:768});
          const overflow=await page.evaluate(()=>[document.documentElement,...document.querySelectorAll(
            '.main,.ops-sync,.health-workspace,.health-sources,.health-filters,.health-stat-grid,.health-master-detail,.health-shops,.health-details,.health-shop-row button,.health-issue,.health-line,.health-score-bars'
          )].filter(node=>node.scrollWidth>node.clientWidth+1).map(node=>[node.className,node.clientWidth,node.scrollWidth]));
          assert.deepEqual(overflow,[],mode+' '+theme+' '+density+' overflow at '+width);
          if(mode==='violations'&&(width===320||width===1366)){
            await suggestion.click();
            assert.equal(await dialog.locator('h2').innerText(),'商品信息问题');
            assert.equal(await dialog.locator('b').innerText(),'商品规格');
            assert.match(await dialog.innerText(),/保留文字/);
            assert.match(await dialog.innerText(),/完整结尾/);
            assert.equal(await dialog.locator('script,style,iframe,img,[onclick]').count(),0);
            assert.equal(await dialog.locator('a').count(),1);
            assert.equal(await dialog.locator('a').getAttribute('rel'),'noopener noreferrer');
            assert.equal(await dialog.evaluate(el=>el.clientWidth<=640&&el.clientWidth<=innerWidth*.92+1&&
              el.querySelector('.modal-body').scrollWidth<=el.querySelector('.modal-body').clientWidth+1),true);
            if(density==='standard'){
              const name='suggestion-'+theme+'-'+width+'.png';
              await page.screenshot({path:path.join(out,name),animations:'disabled'});shots.push(name);
            }
            await page.keyboard.press('Escape');
            await dialog.waitFor({state:'detached'});
            assert.equal(await suggestion.evaluate(el=>el===document.activeElement),true);
          }
        }
      }
      await page.setViewportSize({width:1440,height:900});
    }
  }
  await page.goto(origin+'/app.html?view=violations&panel=ops-health-fixture');
  await loaded();
  assert.equal(await page.evaluate(()=>opsFixture.reads),0);
  assert.equal(await page.locator('[data-health-shop]').first().getAttribute('data-health-shop'),b.key);
  assert.match(await row(b).innerText(),/当前店铺/);
  await verifyExport(page,[a,b,c]); // B is pinned ahead of A, the file still starts with A.
  await action('sort').click();
  assert.equal(await page.locator('[data-health-shop]').nth(1).getAttribute('data-health-shop'),c.key);
  await verifyExport(page,[a,b,c]);
  await action('sort').click();
  assert.doesNotMatch(await row(a).innerText(),/当前店铺/);
  await page.evaluate(()=>opsFixture.currentShopKey='');
  await action('refresh-shared').click();
  await row(b).getByText('当前店铺').waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>opsFixture.reads),0);
  await row(a).locator('button').click();
  assert.ok((await details.innerText()).includes(a.snapshot.violations.records[0].reason));
  assert.match(await details.innerText(),/申诉状态 模拟申诉状态/);
  assert.match(await row(a).innerText(),/违规 1 · 待处理 —/);
  assert.match(await row(a).innerText(),/泰国 · 同步 1小时前/);
  const exact=await page.evaluate(ms=>new Date(ms+8*3600000).toISOString().slice(0,16).replace('T',' '),now-3600000);
  for(const item of [row(a),details])assert.equal(await item.locator('time').getAttribute('title'),exact);
  assert.match(await details.innerText(),/最近同步 1小时前/);
  assert.match(await details.innerText(),/店铺 ID \d+ · 泰国/);
  assert.deepEqual(await bars(),[100,100,0,100,0]);
  await filter('ignoreStatus').selectOption('ignored');
  assert.deepEqual(await bars(),[0,0,0,0,0]);
  assert.match(await distribution.innerText(),/健康分分布 · 共 0 店/);
  await filter('ignoreStatus').selectOption('active');
  await row(a).locator('button').click();
  const allViolations=await metrics();
  assert.deepEqual(Object.keys(allViolations),['已绑定店铺','有违规店铺','关店','违规记录','待处理/可申诉']);
  assert.equal(allViolations['关店'],'1');
  assert.equal(allViolations['已绑定店铺'],'3');
  assert.equal(allViolations['待处理/可申诉'],'—');
  assert.equal(await details.locator('.health-detail-head .health-state').count(),0);
  await page.evaluate(()=>{
    opsFixture.summary={actionable_record_count:1};
    Object.assign(opsFixture.shops[0],{health_status:'watch',actionable_record_count:0});
    Object.assign(opsFixture.shops[1],{health_status:'action_required',actionable_record_count:1});
    opsFixture.shops[2].health_status='healthy';
  });
  await action('refresh-shared').click();
  await details.getByText('需关注',{exact:true}).waitFor();
  assert.match(await details.innerText(),/待处理\/可申诉 0/);
  assert.equal((await metrics())['待处理/可申诉'],'1');
  await verifyExport(page,[{...a,actionable:'0'},{...b,actionable:'1'},c]);
  assert.match(await page.locator('.health-metric-note').innerText(),/1 家店铺状态未知/);
  assert.ok(await filter('shopStatus').isEnabled());
  await screenshots('violations');
  await row(b).locator('button').click();
  await details.getByText('待处理',{exact:true}).waitFor();
  await row(c).locator('button').click();
  assert.equal(await details.locator('.health-detail-head .health-state').innerText(),'关店');
  const sites=demoShops(now).map(({sample,...s})=>({...s,...violationHealth(s.snapshot.violations)}));
  await page.evaluate(({sites,summary})=>{
    opsFixture.prior=opsFixture.shops.splice(0,opsFixture.shops.length,...sites);
    opsFixture.summary=summary;
  },{sites,summary:accountViolationHealth(sites)});
  await action('refresh-shared').click();
  await row(sites[0]).waitFor();
  assert.equal((await metrics())['违规记录'],'42');
  assert.equal((await metrics())['待处理/可申诉'],'15');
  for(const [index,badge] of [[0,'需关注'],[5,'关店'],[7,'暂无风险'],[3,'待处理']]){
    await row(sites[index]).locator('button').click();
    assert.equal(await details.locator('.health-detail-head .health-state').innerText(),badge);
  }
  const pendingBook=await downloadHealthWorkbook(page,8);
  downloads++;
  assert.deepEqual(pendingBook.summary.map(r=>r[5]),['0','2','3','5','3','1','1','0']);
  assert.equal(pendingBook.details.length,42);
  await filter('country').selectOption('TH');
  assert.equal(await page.locator('[data-health-shop]').count(),1);
  assert.equal((await metrics())['待处理/可申诉'],'15');
  await screenshots('pending-cases');
  await filter('country').selectOption('');
  await page.evaluate(()=>{
    opsFixture.shops.splice(0,opsFixture.shops.length,...opsFixture.prior);
    delete opsFixture.prior;
    delete opsFixture.summary;
    for(const shop of opsFixture.shops){delete shop.actionable_record_count;delete shop.health_status;}
  });
  await action('refresh-shared').click();
  await row(a).locator('button').click();
  assert.deepEqual(await metrics(),allViolations);
  assert.equal(await page.evaluate(()=>opsFixture.reads),0);
  assert.deepEqual(await writes(),[]);
  await filter('shopStatus').selectOption('normal');
  assert.equal(await page.locator('[data-health-shop]').count(),2);
  assert.equal(await row(a).count(),1);
  assert.match(await row(b).innerText(),/状态未知/);
  assert.match(await distribution.innerText(),/健康分分布 · 共 2 店/);
  assert.deepEqual(await bars(),[100,100,0,0,0]);
  await verifyExport(page,[a,b]);
  await filter('shopStatus').selectOption('banned');
  assert.equal(await page.locator('[data-health-shop]').count(),1);
  assert.match(await row(c).innerText(),/关店/);
  assert.match(await details.innerText(),/关店/);
  assert.equal(await suggestion.count(),0);
  await filter('shopStatus').selectOption('all');
  await filter('minHealthScore').fill('180');
  assert.equal(await page.locator('[data-health-shop]').count(),1);
  assert.match(await distribution.innerText(),/健康分分布 · 共 3 店/);
  assert.deepEqual(await bars(),[100,100,0,100,0]);
  assert.deepEqual(await metrics(),allViolations);
  await filter('minHealthScore').fill('');
  await action('current').click();
  await details.getByText('当前店模拟数据').waitFor();
  assert.equal(await page.evaluate(()=>opsFixture.reads),1);
  assert.ok(await filter('shopStatus').isDisabled());
  assert.equal((await metrics())['关店'],'—');
  assert.equal(await page.locator('[data-health-shop]').count(),1);
  await action('shared').click();
  await filter('keyword').fill(b.name);
  await verifyExport(page,[b]); // Click before debounce has to honor the displayed search.
  assert.match(await details.innerText(),/申诉状态代码 91/);
  await suggestion.click();
  assert.match(await dialog.innerText(),/暂无建议内容/);
  await dialog.getByRole('button',{name:'关闭'}).click();
  await dialog.waitFor({state:'detached'});
  assert.match(await distribution.innerText(),/健康分分布 · 共 3 店/);
  assert.deepEqual(await metrics(),allViolations);
  await filter('keyword').fill('');
  await row(a).waitFor();
  await filter('country').selectOption('MX');
  assert.match(await distribution.innerText(),/健康分分布 · 共 2 店/);
  assert.deepEqual(await metrics(),allViolations);
  await verifyExport(page,[b,c]);
  await select(b).check();
  await verifyExport(page,[b]);
  await action('ignore').click();
  await row(b).waitFor({state:'detached'});
  assert.match(await distribution.innerText(),/健康分分布 · 共 1 店/);
  assert.deepEqual(await metrics(),allViolations);
  assert.deepEqual(await writes(),[{keys:[b.key],ignored:true}]);
  await filter('ignoreStatus').selectOption('all');
  await page.locator('[data-health-select-all]').check();
  assert.equal(await page.locator('[data-health-select]:checked').count(),2);
  assert.match(await action('ignore').innerText(),/\(2\)/);
  assert.equal(await action('sort').count(),0);
  await action('clear').click();
  assert.equal(await action('sort').count(),1);
  assert.equal(await action('ignore').count(),0);
  await filter('ignoreStatus').selectOption('ignored');
  await select(b).check();
  if(process.argv.includes('--source'))await page.evaluate(()=>opsFixture.loseReceipt=true);
  await action('restore').click();
  if(process.argv.includes('--source')){
    const alert=page.locator('[data-health-notices] [role=alert]');
    await alert.filter({hasText:'无法确认店铺状态是否已更新'}).waitFor();
    assert.equal(await page.getByText(/signal timed out/).count(),0);
    assert.ok(await action('restore').isDisabled());
    assert.ok(await select(b).isChecked());
    assert.match(await row(b).innerText(),/忽略状态待核对/);
    assert.match(await details.innerText(),/上次为已忽略，请刷新核对/);
    await action('restore').dispatchEvent('click');
    assert.equal((await writes()).length,2);
    for(const [theme,width,density] of [['dark',1366,'standard'],['light',320,'compact']]){
      await page.evaluate(({theme,density})=>chrome.storage.local.set({'xinggui.ui.theme':theme,'xinggui.ui.density':density}),{theme,density});
      await page.locator('html[data-xg-theme='+theme+'][data-xg-density='+density+']').waitFor({state:'attached'});
      await page.setViewportSize({width,height:768});
      await page.evaluate(()=>document.querySelector('.main').scrollTop=0);
      assert.ok(await alert.evaluate(node=>node.scrollWidth<=node.clientWidth+1));
      assert.ok(await action('restore').isDisabled());
      assert.ok(await select(b).isChecked());
      const name='pending-restore-'+theme+'-'+width+'.png';
      await page.screenshot({path:path.join(out,name),animations:'disabled'});
      shots.push(name);
    }
    await page.evaluate(()=>{opsFixture.readTimeout=true;opsFixture.loseReceipt=false;});
    await action('refresh-shared').click();
    await alert.filter({hasText:'刷新超时'}).waitFor();
    assert.ok(await action('restore').isDisabled());
    await action('clear').click();
    await select(b).check();
    assert.ok(await action('restore').isDisabled());
    await page.evaluate(()=>{opsFixture.readTimeout=false;});
    await action('refresh-shared').click();
    await alert.waitFor({state:'detached'});
    await action('clear').click();
    await page.evaluate(()=>chrome.storage.local.set({'xinggui.ui.density':'standard'}));
    await page.setViewportSize({width:1440,height:900});
  }
  await row(b).waitFor({state:'detached'});
  await filter('ignoreStatus').selectOption('active');
  await row(b).waitFor();
  assert.deepEqual(await writes(),[{keys:[b.key],ignored:true},{keys:[b.key],ignored:false}]);

  await page.locator('[data-nav=reviews]').click();
  await loaded();
  assert.equal(await page.evaluate(()=>opsFixture.reads),1);
  assert.equal(await filter('country').inputValue(),'');
  assert.equal(await filter('sortBy').inputValue(),'basic_negative_review_rate');
  assert.equal(await filter('sortBy').locator('[value=basic_negative_review_rate]').isDisabled(),false);
  assert.match(await action('sort').innerText(),/差评率 高→低/);
  assert.equal((await metrics())['差评率'],'—');
  assert.match(await row(b).innerText(),/差评率 —/);
  assert.match(await row(b).innerText(),/差评 1 · 中评 3 · 好评 23/);
  assert.match(await row(a).innerText(),/差评 1 · 中评 — · 好评 —/);
  const order=()=>page.locator('[data-health-shop]').evaluateAll(nodes=>nodes.map(node=>node.dataset.healthShop));
  assert.deepEqual(await order(),[a.key,b.key,c.key]);
  // Seven public sample pairs plus one shop without a rate. No login,
  // fixture write or source-store calculation is required for this check.
  const published=demoShops(now).map(({sample,...s})=>s);
  await page.evaluate(examples=>{
    opsFixture.prior=opsFixture.shops.splice(0,opsFixture.shops.length,...examples);
    opsFixture.summary={basic_negative_review_rate:40/1183};
  },published);
  await action('refresh-shared').click();
  await row(published[0]).getByText('差评率 0.77%',{exact:true}).waitFor();
  assert.equal((await metrics())['差评率'],'3.4%');
  const sampleOrder=async()=> (await order()).map(k=>k.slice(5));
  assert.deepEqual(await sampleOrder(),['VN','PH','ID','MY','TH','US','SG','GB']);
  await action('sort').click();
  assert.deepEqual(await sampleOrder(),['SG','US','TH','MY','ID','PH','VN','GB']);
  await action('sort').click();
  await page.evaluate(()=>opsFixture.currentShopKey='demo-TH');
  await action('refresh-shared').click();
  await page.locator('[data-health-shop]').first().filter({hasText:published[3].name}).waitFor();
  assert.deepEqual(await sampleOrder(),['TH','VN','PH','ID','MY','US','SG','GB']);
  const sampleBook=await downloadHealthWorkbook(page,8);
  downloads++;
  assert.deepEqual(sampleBook.summary.map(r=>r[0]),published.map(s=>s.name));
  assert.deepEqual(sampleBook.summary.map(r=>r[7]),['0.77%','1.5%','4.2%','3.4%','6.0%','10.7%','5.6%','—']);
  assert.equal(sampleBook.details.length,40);
  await screenshots('reviews-seven-sites');
  await page.evaluate(()=>{
    opsFixture.shops.splice(0,opsFixture.shops.length,...opsFixture.prior);
    delete opsFixture.prior;
    opsFixture.currentShopKey='';
  });
  await page.evaluate(()=>{
    opsFixture.summary={basic_negative_review_rate:.018};
    opsFixture.shops[0].basic_negative_review_rate=0;
    opsFixture.shops[1].health_status='watch';
    const records=opsFixture.shops[1].snapshot.reviews.records;
    Object.assign(records[0],{user_name:'private-fixture-buyer',buyer_name:'private-fixture-buyer',
      raw_review:{buyer:'private-fixture-buyer'},review_image_urls:[{buyer:'private-fixture-buyer'}]});
    records.push({review_id:'high-1',star_level:4,review_text:'local-fixture-only'});
    opsFixture.shops[2].basic_negative_review_rate=.037;
  });
  await action('refresh-shared').click();
  await row(c).getByText('差评率 3.7%',{exact:true}).waitFor();
  assert.deepEqual(await order(),[c.key,a.key,b.key]);
  assert.equal((await metrics())['差评率'],'1.8%');
  await action('sort').click();
  assert.deepEqual(await order(),[a.key,c.key,b.key]);
  await action('sort').click();
  await row(b).locator('button').click();
  assert.doesNotMatch(await details.innerHTML(),/private-fixture-buyer|local-fixture-only|需关注/);
  await verifyExport(page,[{...a,ordinary:'0%'},b,{...c,ordinary:'3.7%'}],true);
  await screenshots('reviews-ordinary');
  await page.evaluate(()=>{
    delete opsFixture.summary;
    for(const shop of opsFixture.shops){delete shop.basic_negative_review_rate;delete shop.health_status;}
  });
  await action('refresh-shared').click();
  await row(c).getByText('差评率 —',{exact:true}).waitFor();
  assert.equal((await metrics())['差评率'],'—');
  await filter('sortBy').selectOption('negative_review_rate');
  assert.equal(await page.locator('[data-health-shop]').first().getAttribute('data-health-shop'),b.key);
  assert.match(await action('sort').innerText(),/商责差评率/);
  await verifyExport(page,[a,b,c],true);
  assert.match(await row(b).innerText(),/商责差评率 2\.4%/);
  await row(b).locator('button').click();
  assert.ok((await details.innerText()).includes(b.snapshot.reviews.records[0].review_text));
  assert.match(await details.innerText(),/最近差评 \d/);
  assert.match(await details.innerText(),/商责差评 4/);
  const breakdown=details.locator('.health-shop-issues');
  assert.match(await breakdown.innerText(),/服务问题 1 · 0\.60%/);
  assert.match(await breakdown.innerText(),/商品问题 3 · 75\.0%/);
  assert.match(await breakdown.innerText(),/其他问题 0 · 0%/);
  assert.match(await distribution.innerText(),/差评问题分布 · 3 家 · 共 6 条/);
  assert.match(await distribution.innerText(),/服务问题 1 · 16\.7%/);
  assert.equal(await distribution.locator('.health-issue-service progress').evaluate(el=>el.value),.17);
  const allReviews=await metrics();
  assert.deepEqual(Object.keys(allReviews),['已绑定店铺','差评率','近30天差评','有差评店铺','商品问题']);
  assert.equal(allReviews['商品问题'],'5');
  await screenshots('reviews');
  const reviewWrites=[];
  if(process.argv.includes('--source')){
    // One device ignored a shop. A restore then succeeds but its reply is lost.
    await page.evaluate(key=>{
      opsFixture.shops.find(s=>s.key===key).ignored=true;
      opsFixture.loseReceipt=true;
      chrome.storage.local.set({'xinggui.ui.theme':'light'});
    },b.key);
    await action('refresh-shared').click();
    await row(b).waitFor({state:'detached'});
    await filter('ignoreStatus').selectOption('ignored');
    await select(b).check();
    await action('restore').click();
    const alert=page.getByText(/无法确认店铺状态是否已更新/);
    await alert.waitFor();
    assert.equal(await alert.count(),1);
    assert.equal(await page.getByText(/signal timed out/).count(),0);
    assert.ok(await select(b).isChecked());
    assert.ok(await action('restore').isDisabled());
    assert.match(await row(b).innerText(),/忽略状态待核对/);
    assert.match(await details.innerText(),/上次为已忽略，请刷新核对/);
    assert.doesNotMatch(await details.innerText(),/已忽略，暂停同步/);
    await page.locator('html[data-xg-theme=light]').waitFor({state:'attached'});
    await page.evaluate(()=>document.querySelector('.main').scrollTop=0);
    const shot='pending-reviews-light-1440.png';
    await page.screenshot({path:path.join(out,shot),animations:'disabled'});
    shots.push(shot);
    await action('clear').click();
    await filter('ignoreStatus').selectOption('active');
    await row(b).waitFor({state:'detached'});
    await page.evaluate(()=>{opsFixture.loseReceipt=false;});
    await action('refresh-shared').click();
    await alert.waitFor({state:'detached'});
    await row(b).waitFor();
    assert.doesNotMatch(await row(b).innerText(),/忽略状态待核对|已忽略/);
    assert.deepEqual(await metrics(),allReviews);
    assert.equal(await page.locator('[data-health-select]:checked').count(),0);
    reviewWrites.push({keys:[b.key],ignored:false});
    assert.deepEqual((await writes()).slice(2),reviewWrites);
  }
  await filter('keyword').fill(b.name);
  await row(a).waitFor({state:'detached'});
  assert.match(await distribution.innerText(),/差评问题分布 · 3 家 · 共 6 条/);
  assert.deepEqual(await metrics(),allReviews);
  await filter('keyword').fill('');
  await row(a).waitFor();
  await filter('minNegativeReviewCount').fill('2');
  assert.match(await distribution.innerText(),/差评问题分布 · 0 家/);
  assert.equal((await metrics())['近30天差评'],'3');
  await filter('minNegativeReviewCount').fill('');
  await filter('replyStatus').selectOption('unreplied');
  assert.deepEqual(await metrics(),{...allReviews,'商品问题':'2'});
  assert.match(await distribution.innerText(),/差评问题分布 · 2 家 · 共 2 条/);
  await verifyExport(page,[a,c],true);
  await select(c).check();
  await action('current').click();
  assert.equal(await page.locator('[data-health-select]:checked').count(),0);
  await action('shared').click();
  assert.equal(await filter('sortBy').inputValue(),'negative_review_rate');
  await verifyExport(page,[c],true);
  await page.evaluate(()=>opsFixture.removed=opsFixture.shops.pop());
  await action('refresh-shared').click();
  await row(c).waitFor({state:'detached'});
  assert.equal(await action('export').isDisabled(),true,'Losing the selected shop must not export all rows');
  assert.equal(await action('ignore').count(),0);
  await action('clear').click();
  await page.evaluate(()=>opsFixture.shops.push(opsFixture.removed));
  await action('refresh-shared').click();
  await row(c).waitFor();
  await filter('replyStatus').selectOption('all');
  await filter('sortBy').selectOption('negative_review_count');
  await page.evaluate(()=>{
    const {reviews,stats}=opsFixture.shops[2].snapshot;
    reviews.records=[];reviews.total--;
    stats.value={service_count:null,product_count:1};
  });
  await action('refresh-shared').click();
  await row(c).locator('.health-shop-title b').filter({hasText:'好评 23'}).waitFor();
  await row(c).locator('button').click();
  assert.match(await breakdown.innerText(),/服务问题 — · —/);
  assert.match(await breakdown.innerText(),/商品问题 1 · —/);
  assert.match(await distribution.innerText(),/商品问题 5 · —/);
  await page.evaluate(()=>{
    for(const shop of opsFixture.shops)shop.snapshot.stats.value={total_count:0,service_count:0,product_count:0,other_count:0};
  });
  await action('refresh-shared').click();
  await distribution.getByText(/共 0 条/).waitFor();
  assert.match(await distribution.innerText(),/商品问题 0 · 0%/);
  assert.deepEqual(await distribution.locator('progress').evaluateAll(nodes=>nodes.map(node=>node.value)),[0,0,0]);

  await page.locator('[data-nav=settings]').click();
  const toggle=page.getByRole('switch',{name:'店铺健康统计'});
  await page.locator('[data-ops-health-switch]:enabled:checked').waitFor();
  await toggle.uncheck();
  await page.locator('[data-ops-health-switch]:enabled:not(:checked)').waitFor();
  await toggle.check();
  await page.locator('[data-ops-health-switch]:enabled:checked').waitFor();
  assert.deepEqual(await writes(),[{keys:[b.key],ignored:true},{keys:[b.key],ignored:false},...reviewWrites,{enabled:false},{enabled:true}]);
  const auto=page.getByRole('switch',{name:'商品自动同步'});
  const badges=page.getByRole('switch',{name:'商品风险徽标'});
  await auto.check();
  await page.locator('[data-ops-product-auto]:enabled:checked').waitFor();
  await badges.check();
  await page.locator('[data-ops-risk-badges]:enabled:checked').waitFor();
  await auto.uncheck();
  await page.locator('[data-ops-product-auto]:enabled:not(:checked)').waitFor();
  assert.equal(await badges.isChecked(),true);
  assert.equal(await toggle.isChecked(),true);
  assert.deepEqual(await page.evaluate(()=>opsFixture.flagChanges),
    ['product_auto_sync_enabled','risk_badges_enabled','product_auto_sync_enabled']);

  await page.locator('[data-nav=violations]').click();
  await loaded();
  assert.equal(await page.evaluate(()=>opsFixture.reads),1);
  assert.equal(await filter('country').inputValue(),'MX','Store filters must survive navigation within the same account');
  assert.equal(await row(a).count(),0);
  await filter('country').selectOption('');
  await select(a).check();
  await page.evaluate(()=>{opsFixture.delayRead=true;});
  await action('refresh-shared').click();
  await page.waitForFunction(()=>typeof opsFixture.release==='function');
  await row(a).locator('button').click();
  await suggestion.click();
  await dialog.waitFor();
  await page.evaluate(()=>{opsFixture.signOut();opsFixture.release();});
  await page.locator('[data-health-sources]').waitFor({state:'detached'});
  await page.locator('dialog.health-suggestion').waitFor({state:'detached'});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  assert.equal(await page.locator('[data-health-sources]').count(),0);
  assert.equal(await page.locator('[data-health-select]:checked').count(),0);
  for(const shop of shops)assert.equal(await row(shop).count(),0);
  assert.deepEqual(await page.evaluate(()=>opsFixture.unexpected),[]);
  assert.deepEqual(errors,[]);
  const report={passed:true,synthetic:true,shots,externalRequests:0,shops:shops.length,downloads,
    widths:[1440,1366,1024,768,390,320],themes:['light','dark'],densities:['standard','compact'],
    checks:['current seller pinned without merchant health reads','explicit local read only','local/shared switch','country and reply filters','checked and filtered rows in both XLSX sheets',
      'pending search at export','mixed selection count and toolbar','removed selection cannot broaden export',
      'source order across both sheets despite pinning and sorting','region and relative time with precise title',
      'largest-group score bars including empty scope','safe formatted advice, empty, escape, focus and sign-out',
      'ignore/restore only checked shop','health setting off/on','late overview after sign out',
      ...(process.argv.includes('--source')?['lost restore receipt, failed refresh, re-selection and readback without replay',
        'review management: cancel selection, switch to active and refresh once to see restored shop']:[]),
      'global totals vs distribution vs list','known and unknown shop status','shop sync and sorting metrics',
      'ordinary rate sorting with missing, nonzero and zero values','seven published rate pairs, pin, both directions and actual workbook','explicit actionable and risk fields only',
      '42 cases, 15 pending, three risk states, closure priority, country filter and workbook',
      'no shared buyer names in details or export','typed appeal label and numeric fallback','review issue counts and ratios']};
  await fs.writeFile(path.join(out,'result.json'),JSON.stringify(report,null,2));
  console.log(report);
}finally{await browser.close();}
