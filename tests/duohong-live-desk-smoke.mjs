// Run against an isolated build: node tests/duohong-live-desk-smoke.mjs <extension-directory>
// All actions go through the extension UI. The ERP, including its editor iframe,
// exists only as routed HTML. Never open a user's browser profile or real shop.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {chromium, testChromeExecutable} from './browser-runtime.mjs';
import {samples, origin, listPath, editorPath, listHtml, editorHtml} from './fixtures/duohong-live-v6.mjs';

const build = path.resolve(process.argv[2] || process.env.TK_TEST_DIST || 'dist');
const executablePath = testChromeExecutable(path.resolve('reports'));
const temp = await fs.mkdtemp(path.join(os.tmpdir(),'xinggui-duohong-live-'));
const extension = path.join(temp,'extension');
const errors = [], unexpected = [];
const {fresh, old, mixed, arrival, ambiguous, oldPair, oldSuffix} = samples;

async function install() {
  await fs.cp(build,extension,{recursive:true});
  const manifestPath = path.join(extension,'manifest.json');
  const manifest = JSON.parse(await fs.readFile(manifestPath,'utf8'));
  // Simulate the optional grant in the private test copy only.
  assert.ok(manifest.optional_host_permissions.some(pattern => [origin + '/*','https://*/*'].includes(pattern)));
  assert.ok(!manifest.host_permissions.includes(origin + '/*'));
  manifest.host_permissions.push(origin + '/*');
  await fs.writeFile(manifestPath,JSON.stringify(manifest));
  return chromium.launchPersistentContext(path.join(temp,'profile'),{
    executablePath, headless:true, ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except=' + extension,'--load-extension=' + extension,
      '--enable-unsafe-extension-debugging','--host-resolver-rules=MAP * ~NOTFOUND',
      '--no-proxy-server','--disable-background-networking','--disable-sync','--no-first-run'],
    viewport:{width:1560,height:1000}, reducedMotion:'reduce'
  });
}

async function connect(context) {
  await context.route(/^https?:\/\//,route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin === origin && request.method() === 'GET' && request.resourceType() === 'document') {
      if (url.pathname === listPath) return route.fulfill({contentType:'text/html',body:listHtml});
      if (url.pathname === editorPath) return route.fulfill({contentType:'text/html',body:editorHtml});
    }
    if (url.pathname !== '/favicon.ico') unexpected.push([request.method(),url.origin,url.pathname]);
    return route.abort();
  });
  let worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:2000}).catch(() => null);
  if (!worker) {
    const cdp = await context.newCDPSession(context.pages()[0]);
    await cdp.send('Extensions.loadUnpacked',{path:extension});
    worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker',{timeout:10000});
  }
  const native = await context.newPage();
  const app = await context.newPage();
  for (const page of [native,app]) page.on('pageerror',error => errors.push(error.message));
  app.setDefaultTimeout(12000);
  await native.goto(origin + listPath + '#/orderV6');
  await app.goto('chrome-extension://' + new URL(worker.url()).hostname + '/app.html');
  return {native,app};
}

async function exercise(native, app) {
  const desk = app.locator('.dh-desk');
  const action = name => desk.locator('[data-dh="' + name + '"]');
  const row = order => desk.locator('article[aria-label="订单 ' + order.id + '"]');
  const control = (order,name) => row(order).locator('.desk-actions [data-dh="' + name + '"]');
  const idle = () => app.locator('.dh-desk[aria-busy=false]').waitFor({timeout:180000});
  const log = () => native.evaluate(() => {
    const {orders,opened,saves,pushes,confirmations,wrongActions,cancelled,factorySelections,factoryChanges,modelQueries} = window.erpFixture;
    return {orders,opened,saves,pushes,confirmations,wrongActions,cancelled,factorySelections,factoryChanges,modelQueries};
  });
  const entryShot = async name => {
    const directory = process.env.TK_DH_ENTRY_SHOTS?.trim();
    if (!directory) return;
    await fs.mkdir(directory,{recursive:true});
    if (app.viewportSize()?.width < 1440) await app.setViewportSize({width:1440,height:900});
    await row(oldPair).scrollIntoViewIfNeeded();
    await app.screenshot({path:path.join(directory,name + '.png'),animations:'disabled',caret:'hide'});
  };
  const refresh = async () => {
    await action('refresh').click();
    await idle();
  };
  const enter = async () => {
    const nav = app.locator('[data-nav="workbench-orders"]');
    await nav.waitFor();
    if (!await desk.count()) await nav.click();
    await idle();
    assert.equal(await action('seed').count(),0,'the isolated extension must use its native bridge, never the local demo');
    assert.equal(await action('auto-save').isChecked(),false);
    assert.equal(await action('auto-push').isChecked(),false);
  };
  const confirm = async name => {
    await app.locator('dialog[open] [data-confirm-' + name + ']').click();
    await idle();
  };
  const append = async (...orders) => {
    await native.evaluate(rows => {
      window.erpFixture.orders.push(...rows);
      window.erpFixture.draw();
    },orders);
    await refresh();
  };
  const checkStatus = async (order,text) => {
    assert.equal(await row(order).count(),1,'missing order ' + order.id);
    assert.equal((await row(order).locator('.desk-badge').innerText()).trim(),text,order.id);
  };
  const fields = (events,order) => events.orders.find(item => item.id === order.id).lines.map(line =>
    [line.child,line.sku,line.factory,line.model,line.material,line.color,line.image,line.quantity]);
  const expected = (line, model, material='', color='', image='6') =>
    [line.child,line.sku,'520005',model,material,color,image,line.quantity];
  const assertUnchanged = async before => {
    const now = await log();
    assert.deepEqual(now.saves,before.saves,'a read, cancellation or reconciliation must not save again');
    assert.deepEqual(now.pushes,before.pushes,'a read, cancellation or reconciliation must not push again');
    assert.deepEqual(now.wrongActions,[]);
  };

  await enter();
  assert.equal(await action('auto-match').isChecked(),true);
  assert.deepEqual((await log()).cancelled,[fresh.lines[0].child]);
  assert.equal(await desk.getByRole('progressbar').getAttribute('aria-valuenow'),'1');
  await checkStatus(fresh,'可录单');
  assert.doesNotMatch(await desk.innerText(),/PRIVATE-|hpi\.DAO/);
  const initial = await log();
  assert.deepEqual(initial.saves,[]);
  assert.deepEqual(initial.pushes,[]);
  await control(fresh,'save').click();
  await app.locator('dialog[open] [data-confirm-save]').waitFor();
  await app.keyboard.press('Escape');
  await app.locator('dialog[open]').waitFor({state:'hidden'});
  await assertUnchanged(initial);
  await control(fresh,'save').click();
  await confirm('save');
  await checkStatus(fresh,'待推送');
  const baseline = await log();
  assert.deepEqual(fields(baseline,fresh),[expected(fresh.lines[0],'苹果16PROMAX','天眼阶梯','古董白[0]','631003-MX-000175')]);
  assert.deepEqual(baseline.saves.map(s => s.changed),[[fresh.lines[0].child]]);
  assert.ok(baseline.opened.slice(baseline.saves[0].opened).includes(fresh.lines[0].child),'save must reopen the same native editor');
  assert.deepEqual(baseline.pushes,[]);
  console.log('已核对新单完整保存、取消和重开回读');

  // Each opt-in takes a fresh baseline. An already eligible order is not an arrival.
  for (const name of ['auto-save','auto-push']) {
    await action(name).click({force:true});
    await confirm('auto');
    assert.equal(await action(name).isChecked(),true);
  }
  await refresh();
  await assertUnchanged(baseline);
  await append(old,mixed,arrival);
  await checkStatus(old,'待补齐');
  await checkStatus(mixed,'待补齐');
  await checkStatus(arrival,'已推工厂');
  await checkStatus(fresh,'待推送');
  const arrived = await log();
  const sibling = expected(mixed.lines[0],'苹果16PROMAX','天眼阶梯','酒红','631003MX000186');
  assert.deepEqual(fields(arrived,old),[expected(old.lines[0],'苹果17PROMAX')]);
  assert.deepEqual(fields(arrived,mixed),[sibling,expected(mixed.lines[1],'苹果16')]);
  assert.deepEqual(fields(arrived,arrival),[expected(arrival.lines[0],'苹果15PRO','天眼阶梯','古董白[0]','631003MX000312')]);
  assert.deepEqual(arrived.saves.flatMap(s => s.changed).sort(),arrived.orders.flatMap(o => o.lines.map(line => line.child)).sort());
  assert.deepEqual(arrived.pushes,[arrival.id]);
  assert.deepEqual(arrived.confirmations,[[arrival.id]]);
  assert.equal(await control(old,'push').count() + await control(mixed,'push').count(),0);
  await refresh();
  await assertUnchanged(arrived);
  await action('demo').click();
  await idle();
  await action('back').click();
  await idle();
  assert.equal(await action('auto-save').isChecked(),false,'returning from demo must not resume live automation');
  assert.equal(await action('auto-push').isChecked(),false);
  await assertUnchanged(arrived);
  for (const name of ['auto-save','auto-push']) {
    await action(name).click({force:true});
    await confirm('auto');
  }
  console.log('已核对自动开关基准、纯数字链接、混合单和整单自动推送');

  await control(mixed,'edit').click();
  const field = name => app.locator('.dh-desk-editor [data-field="' + name + '"]');
  await field('material').selectOption('仿原水晶壳');
  await field('color').selectOption('橙色');
  await field('design').fill('631003MX000268');
  await action('apply').click();
  await app.locator('dialog[open] [data-confirm-save]').waitFor();
  await assertUnchanged(arrived);
  await confirm('save');
  await checkStatus(mixed,'待推送');
  const completed = await log();
  assert.deepEqual(fields(completed,mixed),[sibling,expected(mixed.lines[1],'苹果16','仿原水晶壳','橙色[0]','631003MX000268')]);
  assert.deepEqual(completed.saves.slice(arrived.saves.length).map(s => s.changed),[[mixed.lines[1].child]]);
  assert.deepEqual(completed.pushes,[arrival.id],'a mixed order must never follow the automatic push path');
  await control(mixed,'push').click();
  assert.match(await desk.locator('.desk-footer').innerText(),/1 单.*2 条子单.*4 件/);
  await desk.locator('.desk-footer [data-dh="cancel-push"]').click();
  await assertUnchanged(completed);
  assert.deepEqual((await log()).confirmations,completed.confirmations);

  // A native confirmation happened, but this list has no evidence of the result.
  await native.evaluate(() => { window.erpFixture.withholdPush = true; });
  await control(mixed,'push').click();
  await action('confirm-push').click();
  await idle();
  await checkStatus(mixed,'待核对');
  const pending = await log();
  assert.deepEqual(pending.pushes,[arrival.id,mixed.id]);
  assert.deepEqual(pending.confirmations,[[arrival.id],[mixed.id]]);
  assert.deepEqual(pending.wrongActions,[]);
  assert.equal(await control(mixed,'push').count() + await control(mixed,'save').count(),0);
  await refresh();
  await checkStatus(mixed,'待核对');
  await control(mixed,'verify').click();
  await idle();
  await checkStatus(mixed,'待核对');
  await assertUnchanged(pending);

  // The exact same shop and parent under a different company cannot resolve this receipt.
  const account = async company => {
    await native.evaluate(id => {
      document.querySelector('header').textContent = '欢迎您, TEST_ACCOUNT 公司id:' + id;
    },company);
    await app.reload();
    await enter();
  };
  await account('654322');
  assert.equal(await row(mixed).count(),1);
  assert.equal(await control(mixed,'verify').count(),0);
  await account('654321');
  await checkStatus(mixed,'待核对');
  await native.evaluate(id => {
    const fixture = window.erpFixture;
    fixture.orders.find(order => order.id === id).status = '已推工厂';
    fixture.draw();
  },mixed.id);
  await control(mixed,'verify').click();
  await idle();
  await checkStatus(mixed,'已推工厂');
  await refresh();
  await checkStatus(mixed,'已推工厂');
  await assertUnchanged(pending);
  console.log('已核对手动补齐、整单推送、回执丢失、账号隔离和只查不重发');

  // Two indistinguishable catalogue options must never reach the native save.
  await native.evaluate(() => { window.erpFixture.ambiguousMaterial = true; });
  await append(ambiguous);
  await control(ambiguous,'save').click();
  await confirm('save');
  assert.equal(await control(ambiguous,'push').count(),0);
  assert.ok((await log()).opened.includes(ambiguous.lines[0].child));
  await assertUnchanged(pending);
  assert.equal(await native.locator('.edit-trade-layer').count(),0,'an unsafe draft must be cancelled');
  // A preselected native split option invalidates whole-order authorization.
  // The original, manually saved order is still available under this account.
  await native.evaluate(() => {
    const fixture = window.erpFixture;
    fixture.ambiguousMaterial = false;
    fixture.withholdPush = false;
    fixture.split = true;
  });
  await refresh();
  await checkStatus(fresh,'待推送');
  await control(fresh,'push').click();
  await action('confirm-push').click();
  await idle();
  assert.deepEqual((await log()).confirmations,[...pending.confirmations,[fresh.id]]);
  await assertUnchanged(pending);
  assert.equal(await native.locator('.layui-layer-dialog, #orders input[type=checkbox]:checked').count(),0);
  await checkStatus(fresh,'待推送');
  console.log('已核对重复目录项和预选拆单的安全退出');
  // Real time, no explicit refresh after the new row appears. The first
  // visible page is empty and the push-only switch cannot submit a save.
  await native.evaluate(() => {
    const fixture=window.erpFixture;
    fixture.orders=[];
    fixture.split=false;
    fixture.draw();
  });
  await refresh();
  await action('auto-push').click({force:true});
  await confirm('auto');
  assert.equal(await action('auto-push').isChecked(),true);
  await app.bringToFront();
  await native.evaluate(sample=>{
    const fixture=window.erpFixture;
    fixture.orders=[sample];
    fixture.draw();
  },{...fresh,id:'578120261217001500'});
  await desk.getByText('578120261217001500',{exact:false}).first().waitFor({timeout:45000});
  await idle();
  assert.equal(await action('auto-push').isChecked(),true);
  await assertUnchanged(pending);
  console.log('已核对空白待审核第一页的定时读单，仅开自动推单不会自行保存');

  // Both old lines have the same opaque code. The other parent, with a
  // suffixed code, must not take part in this parent's matching or save.
  await action('auto-push').click({force:true});
  await idle();
  assert.equal(await action('auto-push').isChecked(),false);
  assert.equal(await action('auto-save').isChecked(),false);
  // Keep the explicit row and editor paths under test with automatic lookup disabled.
  await action('auto-match').click({force:true});
  assert.equal(await action('auto-match').isChecked(),false);
  await append(oldPair,oldSuffix);
  const beforeMatch = await log();
  const models = ['苹果15','苹果14PRO'];
  const children = oldPair.lines.map(line => line.child);
  const items = row(oldPair).locator('.desk-item');
  const codeTitle = item => item.locator('.desk-sku strong').getAttribute('title');
  await checkStatus(oldPair,'待匹配');
  await checkStatus(oldSuffix,'待匹配');
  assert.equal(await items.count(),2);
  for (const [i,line] of oldPair.lines.entries()) {
    const item = items.nth(i);
    assert.ok((await item.innerText()).includes(line.attributes));
    assert.ok((await codeTitle(item)).includes(line.code));
    assert.equal(await item.getByText(models[i],{exact:true}).count(),1);
  }
  assert.ok((await codeTitle(row(oldSuffix))).includes(oldSuffix.lines[0].code));
  const match = control(oldPair,'match-order');
  assert.equal(await match.count(),1);
  assert.equal((await match.innerText()).trim(),'匹配工厂和型号');
  assert.equal(await row(oldPair).locator('[data-dh=save]:enabled').count(),0);
  await entryShot('01-before-match');
  const size=app.viewportSize();
  const theme=await app.evaluate(()=>[document.documentElement.dataset.xgTheme,document.documentElement.dataset.xgDensity]);
  const layout=async (width,height,scheme,density)=>{
    await app.setViewportSize({width,height});
    await app.evaluate(([scheme,density])=>{
      const data=document.documentElement.dataset;
      if (scheme) data.xgTheme=scheme; else delete data.xgTheme;
      if (density) data.xgDensity=density; else delete data.xgDensity;
    },[scheme,density]);
    const overflow=await app.evaluate(()=>[document.documentElement,...document.querySelectorAll(
      '.main,.dh-desk,.desk-panel,.desk-head,.desk-filters,.desk-guide,.desk-footer,.dh-desk-editor,.dh-desk-scroll,.desk-next')]
      .filter(el=>el.scrollWidth>el.clientWidth+2).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(overflow,[],[width,height,scheme,density].join('/'));
  };
  await control(oldPair,'edit').click();
  const detail=row(oldPair).locator('.dh-desk-editor');
  assert.equal(await detail.locator('[data-field=factory]').isEditable(),false);
  assert.equal(await detail.locator('[data-field=model]').inputValue(),models[0]);
  assert.equal(await detail.getByRole('button',{name:'匹配工厂和型号'}).count(),1);
  assert.equal(await detail.locator('[data-dh=apply]').count(),0);
  for (const args of [[1366,768,'dark','compact'],[1080,540,'light','compact'],[768,850,'dark','standard'],
    [390,844,'light','standard'],[320,640,'dark','compact']]) await layout(...args);
  await layout(size.width,size.height,...theme);
  await detail.getByRole('button',{name:'取消',exact:true}).click();
  await action('tab').and(app.locator('[data-value=review]')).click();
  await match.click();
  await idle();
  assert.equal(await action('tab').and(app.locator('[data-value=all]')).getAttribute('aria-pressed'),'true');
  await checkStatus(oldPair,'可录单');
  const matched = await log();
  assert.deepEqual(matched.opened.slice(beforeMatch.opened.length),children);
  assert.deepEqual(matched.factorySelections.slice(beforeMatch.factorySelections.length),children);
  assert.deepEqual(matched.modelQueries.slice(beforeMatch.modelQueries.length),children.map((child,i) => [child,models[i]]));
  assert.deepEqual(matched.cancelled.slice(beforeMatch.cancelled.length),children);
  assert.deepEqual(matched.orders,beforeMatch.orders);
  assert.equal(await native.locator('.edit-trade-layer').count(),0);
  await assertUnchanged(pending);
  await entryShot('02-matched');

  const previewBasic = async (order,models) => {
    await control(order,'save').click();
    await app.locator('dialog[open] [data-confirm-save]').waitFor();
    const details = await app.locator('dialog[open] tbody tr').evaluateAll(rows =>
      rows.map(row => Array.from(row.cells,cell => cell.textContent.trim())));
    assert.deepEqual(details,order.lines.map((line,i) => [order.shop,order.id,line.sku,
      '520005',models[i],'保留','保留','保留',String(line.quantity)]));
  };
  await previewBasic(oldPair,models);
  await app.keyboard.press('Escape');
  await app.locator('dialog[open]').waitFor({state:'hidden'});
  await assertUnchanged(matched);
  assert.deepEqual((await log()).orders,beforeMatch.orders);
  await control(oldPair,'save').click();
  await confirm('save');
  await checkStatus(oldPair,'待补齐');
  assert.equal(await control(oldPair,'push').count(),0);
  const saved = await log();
  const writes = saved.saves.slice(matched.saves.length);
  assert.deepEqual(writes.map(s => [s.id,s.changed]),children.map(child => [oldPair.id,[child]]));
  for (const [i,write] of writes.entries()) {
    assert.equal(saved.opened[write.opened],children[i],'each saved child must be reopened for verification');
  }
  assert.deepEqual(writes[0].lines[1],oldPair.lines[1]);
  assert.deepEqual(writes[1].lines[0],writes[0].lines[0]);
  assert.deepEqual(fields(saved,oldPair),oldPair.lines.map((line,i) => expected(line,models[i],'','',line.image)));
  assert.deepEqual(saved.orders.find(order => order.id === oldSuffix.id),oldSuffix);
  assert.deepEqual(saved.confirmations,beforeMatch.confirmations);
  assert.deepEqual(saved.pushes,pending.pushes);
  assert.deepEqual(saved.wrongActions,[]);
  await entryShot('03-saved');
  console.log('已核对双行旧链接的工厂和型号匹配、取消、逐行保存及原值保留');

  // V6 misread the two parts of a legacy reference as editable production
  // fields. Matching may replace them only in the editor that gets cancelled.
  const suffix = oldSuffix.lines[0];
  const suffixModel = '苹果17PROMAX';
  assert.match(suffix.code,/^\d{19}-07$/);
  assert.deepEqual(fields(saved,oldSuffix),[[suffix.child,suffix.sku,suffix.code.slice(0,19),'07','','','',suffix.quantity]]);
  const checkReselections = (before,after,count) => {
    assert.deepEqual(after.factorySelections.slice(before.factorySelections.length),Array(count).fill(suffix.child));
    assert.deepEqual(after.factoryChanges.slice(before.factoryChanges.length),
      Array(count).fill([suffix.child,suffix.factory,'520005','07','07']));
    assert.deepEqual(after.modelQueries.slice(before.modelQueries.length),Array(count).fill([suffix.child,suffixModel]));
  };
  await action('tab').and(app.locator('[data-value=review]')).click();
  await control(oldSuffix,'edit').click();
  const single=row(oldSuffix).locator('.dh-desk-editor');
  await single.locator('[data-dh=lookup]').click();
  await idle();
  assert.equal(await single.locator('[data-field=factory]').inputValue(),'520005');
  assert.equal(await single.locator('[data-field=model]').inputValue(),suffixModel);
  const suffixMatch = await log();
  checkReselections(saved,suffixMatch,1);
  assert.deepEqual(suffixMatch.opened.slice(saved.opened.length),[suffix.child]);
  assert.deepEqual(suffixMatch.cancelled.slice(saved.cancelled.length),[suffix.child]);
  assert.equal(await native.locator('.edit-trade-layer').count(),0);
  assert.deepEqual(suffixMatch.orders,saved.orders);
  await single.getByRole('button',{name:'取消',exact:true}).click();
  await checkStatus(oldSuffix,'可录单');
  assert.equal(await control(oldSuffix,'save').isEnabled(),true);
  await assertUnchanged(saved);
  assert.deepEqual((await log()).orders,saved.orders);
  await previewBasic(oldSuffix,[suffixModel]);
  await assertUnchanged(saved);
  await confirm('save');
  await checkStatus(oldSuffix,'待补齐');
  assert.equal(await control(oldSuffix,'push').count(),0);
  const final = await log();
  // The worker verifies the catalogue again before reopening for the write.
  checkReselections(suffixMatch,final,2);
  const suffixWrites = final.saves.slice(saved.saves.length);
  assert.deepEqual(suffixWrites.map(write => [write.id,write.changed]),[[oldSuffix.id,[suffix.child]]]);
  assert.equal(final.opened[suffixWrites[0].opened],suffix.child);
  assert.deepEqual(fields(final,oldSuffix),[expected(suffix,suffixModel,'','','')]);
  assert.deepEqual(final.orders.filter(order => order.id !== oldSuffix.id),saved.orders.filter(order => order.id !== oldSuffix.id));
  assert.deepEqual(final.confirmations,saved.confirmations);
  assert.deepEqual(final.pushes,[arrival.id,mixed.id]);
  assert.equal(final.saves.length,9);
  await refresh();
  await checkStatus(oldSuffix,'待补齐');
  assert.equal(await control(oldSuffix,'save').count() + await control(oldSuffix,'push').count(),0);
  await assertUnchanged(final);
  console.log('已核对旧编码尾号误填、重选唯一工厂、按购买属性查型号、取消和确认保存后待补齐');
  const sample=(parent,end,notes={})=>{
    const copy=structuredClone(parent);
    copy.id=copy.id.slice(0,-4)+end;
    for (const [i,line] of copy.lines.entries()) line.child='hpi.DAO.itao_utf8.Order.C123T'+copy.id+'S'+i;
    return Object.assign(copy,notes);
  };
  const pair=sample(oldPair,'7111');
  const conflict=sample(oldSuffix,'7112',{flag:'定制款，确认前请勿推单'});
  Object.assign(conflict.lines[0],{factory:'520005',model:'苹果16',material:'天眼阶梯',color:'古董白[0]',
    image:'原图',editorCode:'520005-天眼阶梯-苹果16-古董白[0]-原图'});
  const note=sample(old,'7113',{flag:'请先核实购买型号',buyer:'请核对 iPhone 17 Pro Max，谢谢'});
  const combined=sample(mixed,'7114'),pure=sample(fresh,'7115'),suffixOrder=sample(oldSuffix,'7116');
  const batch=[pair,conflict,note,combined,pure,suffixOrder];
  await native.evaluate(rows=>{
    window.erpFixture.orders=rows;
    window.erpFixture.draw();
  },batch);
  await refresh();
  await checkStatus(pair,'待匹配');
  const atStart=await log();
  await action('auto-match').click({force:true});
  await desk.locator('.is-matching').waitFor();
  await action('run-match').click();
  await idle();
  assert.match(await desk.locator('.desk-match').innerText(),/已暂停/);
  assert.equal(await action('preview-save').isEnabled(),false);
  assert.equal(await native.locator('.edit-trade-layer').count(),0);
  await action('run-match').click();
  await idle();
  const scanned=await log();
  const visited=batch.flatMap(order=>order.lines.map(l=>l.child));
  assert.deepEqual(scanned.opened.slice(atStart.opened.length),visited);
  assert.deepEqual(scanned.cancelled.slice(atStart.cancelled.length),visited);
  assert.deepEqual(scanned.orders,batch);
  assert.equal(await desk.getByRole('progressbar').getAttribute('aria-valuenow'),'6');
  for (const item of [pair,combined,pure,suffixOrder]) await checkStatus(item,'可录单');
  await checkStatus(conflict,'待复核');
  await checkStatus(note,'待复核');
  await assertUnchanged(final);
  const tab=kind=>desk.locator('[data-dh=tab][data-value='+kind+']');
  assert.match(await tab('notes').innerText(),/2/);
  await tab('notes').click();
  assert.equal(await desk.locator('article').count(),2);
  assert.equal(await desk.locator('.desk-note.is-flag').count(),2);
  assert.equal(await row(note).locator('.desk-note.is-buyer span').textContent(),note.buyer);
  assert.doesNotMatch(await desk.innerText(),/PRIVATE-/);
  await control(conflict,'review-match').click();
  assert.match(await row(conflict).locator('.desk-review-detail').innerText(),/编码不同/);
  await action('keep-original').click();
  await checkStatus(conflict,'已保留');
  await row(note).locator('.desk-badge').click();
  await action('apply').click();
  await idle();
  await checkStatus(note,'可录单');
  assert.equal(await row(note).locator('.desk-note').count(),2);
  await action('preview-save').click();
  assert.match(await app.locator('dialog[open]').innerText(),/筛选 2 单，可保存 1 单，跳过 1 单/);
  await app.keyboard.press('Escape');
  await tab('all').click();
  await action('preview-save').click();
  const preview=app.locator('dialog[open]');
  assert.match(await preview.innerText(),/筛选 6 单，可保存 5 单，跳过 1 单/);
  assert.match(await preview.innerText(),/新链接 1 单.*旧链接 3 单.*混合单 1 单/);
  assert.equal(await preview.locator('table').last().locator('tbody tr').count(),7);
  await app.keyboard.press('Escape');
  for (const args of [[1440,900,'light','standard'],[1366,768,'dark','compact'],[1080,540,'light','compact'],
      [768,850,'dark','standard'],[390,844,'light','standard'],[320,640,'dark','compact']]) {
    await layout(...args);
    const directory=process.env.TK_DH_ENTRY_SHOTS;
    if (directory) await app.screenshot({path:path.join(directory,'page-'+args[0]+'.png'),animations:'disabled'});
  }
  await layout(size.width,size.height,...theme);
  await refresh();
  assert.deepEqual((await log()).opened,scanned.opened,'unchanged page should not reopen the same editors');
  await action('run-match').click();
  await idle();
  assert.deepEqual((await log()).opened.slice(scanned.opened.length),visited.filter(key=>key!==conflict.lines[0].child));
  await assertUnchanged(final);
  assert.deepEqual((await log()).orders,batch);
  assert.equal(await native.locator('.edit-trade-layer, #orders input:checked').count(),0);
  console.log('已核对 6 单 8 件本页匹配、暂停继续、保留冲突原单、备注筛选与复核、两种保存预览及重新匹配');
  assert.deepEqual(errors,[]);
  assert.deepEqual(unexpected,[]);
  console.log(JSON.stringify({simulated:true, passed:true, nativeSaves:final.saves.length,
    nativePushes:final.pushes.length, retriedSubmissions:0, externalRequests:unexpected.length}));
}

let context, pages;
try {
  context = await install();
  pages = await connect(context);
  await exercise(pages.native,pages.app);
} catch (error) {
  if (pages) {
    console.error(await pages.app.locator('.dh-desk').innerText({timeout:1000}).catch(() => '订单页未显示'));
    console.error(await pages.native.evaluate(() => {
      const {saves,pushes,opened,confirmations,wrongActions} = window.erpFixture;
      return {saves:saves.map(s => s.changed),pushes,opened,confirmations,wrongActions};
    }).catch(() => '模拟订单页未加载'));
  }
  console.error({errors,unexpected});
  throw error;
} finally {
  await context?.close();
  await fs.rm(temp,{recursive:true,force:true,maxRetries:3});
}
