// Only imported by the disposable loopback commerce test. All detection
// evidence here is synthetic, written to that run's in-memory database.
import assert from 'node:assert/strict';
import path from 'node:path';
import {catalog, sites} from './operations-commerce-seller.mjs';

const minute = 60_000;
const hour = 60 * minute;
const [th,us] = sites;
const firstID = catalog(th)[0].product_id;
const selector = '[data-xg-native-risk]';
const firstBadge = selector+'[data-xg-native-risk="'+firstID+'"]';

export function badgeSellerHTML(site) {
  const products = catalog(site).slice(0,2).map(({product_id,product_name})=>({product_id,product_name}));
  return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <style>body{font:14px system-ui;margin:0;color:#142236}main{max-width:860px;margin:240px auto 20px;padding:12px}
      table{border-collapse:collapse;width:100%}td{padding:14px;border-bottom:1px solid #cad4e2}</style>
    <main><h2>${site.name} · 商品管理</h2><div id="product-table-container"><table><tbody>
      ${products.map(p=>`<tr data-row="${p.product_id}"><td><input type="checkbox"></td>
        <td><div class="content-product">${p.product_name}</div>
          <span data-id="product.manage.table.columns.id">ID: ${p.product_id}</span></td><td>0</td></tr>`).join('')}
    </tbody></table></div><ul><li class="core-pagination-item core-pagination-item-active">1</li>
      <li class="core-pagination-item core-pagination-item-next" aria-disabled="false">下一页</li></ul></main>
    <script>
      const table=document.querySelector('table');
      const props={rowKey:'product_id',data:${JSON.stringify(products)},rowSelection:{selectedRowKeys:[]},
        pagination:{current:1,pageSize:2,total:5}};
      const root={stateNode:{}},parent={memoizedProps:props,return:root},leaf={stateNode:table,return:parent};
      root.stateNode.current=root;root.child=parent;parent.child=leaf;table.__reactFiber$fixture=leaf;
    </script></html>`;
}

async function putEvidence(db,site,level,reason,detected_at) {
  const {rows} = await db.query('SELECT shop_key FROM operations_shops WHERE seller_id=$1',[site.sellerId]);
  assert.equal(rows.length,1);
  const evidence = {title:catalog(site)[0].product_name,level,detected_at,removed:false,reasons:[reason],
    samples:[{title:'模拟比对样本',category:'知识产权'}], private:'PRIVATE'};
  await db.query(`INSERT INTO operations_product_evidence (shop_key,product_id,evidence) VALUES ($1,$2,$3)
    ON CONFLICT (shop_key,product_id) DO UPDATE SET evidence=EXCLUDED.evidence`,
    [rows[0].shop_key,firstID,JSON.stringify(evidence)]);
}

async function cache(control,site) {
  const values = await control.evaluate(id=>chrome.storage.local.get(null).then(all=>Object.entries(all)
    .filter(([k])=>k.startsWith('operationsProductRisks:')&&k.includes(id)).map(([,v])=>v)),site.sellerId);
  assert.equal(values.length,1);
  assert.doesNotMatch(JSON.stringify(values),/PRIVATE|模拟比对样本/);
  return values[0];
}

async function expectBadge(page,origin,level,reason,scanned) {
  const badge = page.locator(firstBadge+'[data-level="'+level+'"]');
  await badge.waitFor();
  assert.equal(await page.locator(selector).count(),1);
  assert.deepEqual(await badge.locator('li').allTextContents(),[reason]);
  assert.equal(await badge.locator('a').getAttribute('href'),origin+'/tk/products');
  assert.equal(await page.locator('tbody input:checked').count(),0);
  const summary = page.locator('.tk-risk-summary');
  if (scanned) {
    await summary.waitFor({state:'attached'});
    assert.match(await summary.textContent(),/上次同步 今天，发现 1 个疑似侵权商品（1 个仍在售）/);
  } else assert.equal(await summary.count(),0);
}

export async function checkCommerceBadges({account,actions,checkpoint,context,control,db,directory,
  groups,natural,origin,post,read,report,saved,sleepTo}) {
  assert.equal(catalog(us)[0].product_id,firstID);
  const flags = async enabled=>{
    const reply=await control.evaluate(input=>chrome.runtime.sendMessage(input),{
      type:'OPERATIONS_PRODUCT_FLAGS',accountOrigin:origin,accountUsername:account.username,
      ...(enabled===undefined?{}:{name:'risk_badges_enabled',enabled})
    });
    assert.equal(reply?.ok,true,reply?.error);
    assert.deepEqual(reply.data,{risk_badges_enabled:enabled??false,product_auto_sync_enabled:false});
  };
  const reads = ()=>actions(0,'products/risks').length;
  const visit = async site=>{
    const page = await context.newPage();
    await page.goto(site.pageOrigin+'/product/manage');
    await page.evaluate(({origin,sellerId,region})=>fetch(origin+'/api/v1/product/local/products/list?oec_seller_id='+sellerId+'&aid=6556',
      {headers:{'x-tt-oec-region':region,'agw-js-conv':'str'}}).then(r=>r.json()),
      {origin:site.origin,sellerId:site.sellerId,region:site.region});
    return page;
  };
  const open = async (site,level,reason,scanned,expectedReads)=>{
    const start = reads();
    const page = await visit(site);
    await expectBadge(page,origin,level,reason,scanned);
    assert.equal(reads()-start,expectedReads,site.region+' badge fetches');
    return page;
  };
  await flags();
  await flags(true);
  await putEvidence(db,th,'high','图片相似',null);
  await read(th,groups,'full');
  const pending = await cache(control,th);
  assert.equal(pending.detected_at,null);
  const thDue = pending.fetched_at+hour;
  assert.ok(thDue>Date.now()+14*minute && thDue<=Date.now()+15*minute);
  const usScan=Date.now();
  await putEvidence(db,us,'medium','标题相似',usScan);
  await read(us,groups,'full');
  const regular = await cache(control,us);
  assert.equal(regular.detected_at,usScan);
  const usDue = regular.fetched_at+hour;
  assert.ok(usDue>Date.now()+59*minute && usDue<=Date.now()+hour);
  const completions=actions(0,'products/complete');
  assert.equal(completions.length,2);
  const thAfterSync=thDue-15*minute, usAfterSync=regular.fetched_at;
  assert.ok(thAfterSync>=completions[0].at && usAfterSync>=completions[1].at);
  report.badges = {thAfterSync,thDue,usAfterSync,usDue};
  const snapshots = await Promise.all(sites.map(saved));
  const calls = report.calls.length;
  const a = await open(th,'high','图片相似',false,0);
  const b = await open(us,'medium','标题相似',true,0);
  await a.bringToFront();
  await a.locator(firstBadge).focus();
  await a.locator(firstBadge+' a').waitFor();
  await a.screenshot({path:path.join(directory,'badges-th.png')});
  await b.bringToFront();
  await b.locator(firstBadge).focus();
  await b.locator(firstBadge+' a').waitFor();
  await b.screenshot({path:path.join(directory,'badges-us.png')});
  await checkpoint('Same item, different badges in two merchant tabs. A pending scan has no detection summary.');
  await flags(false);
  for (const page of [a,b]) await page.locator(selector+',.tk-risk-summary').first().waitFor({state:'detached'});
  await flags(true);
  await expectBadge(a,origin,'high','图片相似',false);
  await expectBadge(b,origin,'medium','标题相似',true);
  assert.equal(actions(calls,'products/risks').length,0);
  await checkpoint('Both open tabs cleared on disable and reused their own authorized cache after re-enable.');
  {
    // Simulate leaving both seller tabs open across Personal Center logout.
    // The same numeric product ID must still resolve to each site's own risk.
    const beforeLogin=report.calls.length;
    await control.locator('[data-ops-action=logout]').click();
    await control.locator('[data-ops-action=confirm-logout]').click();
    const form=control.locator('[data-ops-login]');
    await form.waitFor();
    assert.equal(await form.locator('[name=password]').inputValue(),'');
    for (const page of [a,b]) {
      await page.locator(selector+',.tk-risk-summary').first().waitFor({state:'detached'});
    }
    assert.equal(actions(beforeLogin,'logout').length,1);
    assert.equal(actions(beforeLogin,'login').length,0);
    assert.equal(actions(calls,'products/risks').length,0);
    await form.locator('[name=origin]').fill(origin);
    await form.locator('[name=username]').fill(account.username);
    await form.locator('[name=password]').fill(account.password);
    await form.locator('button[type=submit]').click();
    await control.locator('[data-ops-action=logout]').waitFor();
    await expectBadge(a,origin,'high','图片相似',false);
    await expectBadge(b,origin,'medium','标题相似',true);
    assert.equal(actions(beforeLogin,'login').length,1);
    assert.ok(actions(beforeLogin,'shops/status').length>=2);
    assert.equal(actions(calls,'products/risks').length,0);
    assert.deepEqual(await cache(control,th),pending);
    assert.deepEqual(await cache(control,us),regular);
    await checkpoint('Personal Center logout cleared both seller tabs. A single sign-in rechecked grants and restored each site without a scan.');
  }
  if (!natural) {
    // A second device turns off the owner's shared preference. Do not poll.
    // The next ordinary settings read in this extension confirms the change.
    const {credential}=await post('login',account);
    await post('product-flags',{name:'risk_badges_enabled',enabled:false},credential);
    await flags();
    for (const page of [a,b]) {
      await page.locator(selector+',.tk-risk-summary').first().waitFor({state:'detached',timeout:4000});
    }
    assert.equal(actions(calls,'products/risks').length,0);
    await flags(true);
    await expectBadge(a,origin,'high','图片相似',false);
    await expectBadge(b,origin,'medium','标题相似',true);
    await checkpoint('A second session disabled badges. Reading settings cleared both open tabs without a scan.');
    assert.deepEqual(await Promise.all(sites.map(saved)),snapshots);
    // Only the short run enables the test service's mock unbind. An actual
    // unbind also clears the old request sequence, never the saved snapshots.
    const {rows:[grant]}=await db.query('SELECT revision FROM operations_bindings WHERE binding_key=$1',[th.bindingKey]);
    await post('shops/unbind',{bindingKey:th.bindingKey,revision:grant.revision},credential);
    const reopened=await visit(th);
    await a.locator(selector).waitFor({state:'detached',timeout:6000});
    assert.equal(await reopened.locator(selector+',.tk-risk-summary').count(),0);
    assert.equal(await control.evaluate(id=>chrome.storage.local.getKeys().then(keys=>
      keys.some(key=>key.startsWith('operationsProductRisks:')&&key.includes(id))),th.sellerId),false);
    await expectBadge(b,origin,'medium','标题相似',true);
    assert.deepEqual(await cache(control,us),regular);
    await reopened.close();
    await post('logout',{},credential);
    snapshots[0]={...snapshots[0],written:null,seq:null};
    await checkpoint('Mock revocation cleared only TH on its next visit. The US tab and cache remained intact.');
  }
  await a.close();
  await b.close();
  if (natural) {
    const before=reads();
    await putEvidence(db,th,'medium','标题相似',Date.now());
    await sleepTo(thDue-minute);
    assert.equal(reads(),before);
    await (await open(th,'high','图片相似',false,0)).close();
    assert.ok(Date.now()<thDue);
    await checkpoint('Before 15 min, TH still used the pending scan. No idle polling.');
    await sleepTo(thDue+2000);
    await (await open(th,'medium','标题相似',true,1)).close();
    assert.ok(actions(calls,'products/risks').at(-1).at>=thDue);
    const refreshed=await cache(control,th);
    assert.ok(refreshed.fetched_at>=thDue);
    assert.deepEqual(await cache(control,us),regular);
    await checkpoint('At 15 min, reopening TH fetched only its new scan and displayed the summary.');
    await putEvidence(db,us,'high','图片相似',Date.now());
    await sleepTo(usDue-minute);
    assert.equal(reads(),before+1);
    await (await open(us,'medium','标题相似',true,0)).close();
    assert.ok(Date.now()<usDue);
    await checkpoint('Before 1 h, US still used its initial scan without a background fetch.');
    await sleepTo(usDue+2000);
    await (await open(us,'high','图片相似',true,1)).close();
    assert.ok(actions(calls,'products/risks').at(-1).at>=usDue);
    assert.ok((await cache(control,us)).fetched_at>=usDue);
    assert.deepEqual(await cache(control,th),refreshed);
    await checkpoint('At 1 h, reopening US fetched its own scan only. Both site clocks remained independent.');
  }
  assert.deepEqual(await Promise.all(sites.map(saved)),snapshots);
  for (const action of ['summary/start','products/begin','products/upload','products/complete']) {
    assert.equal(actions(calls,action).length,0,action);
  }
  assert.equal(actions(calls,'products/risks').length,natural?2:0);
  await checkpoint('Badge reads did not resubmit a catalog or change health, finance or product snapshots.');
}
