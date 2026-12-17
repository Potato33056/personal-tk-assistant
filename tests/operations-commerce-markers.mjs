import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {openCommerceWebsite} from './operations-commerce-website.mjs';
import {sites} from './operations-commerce-seller.mjs';

// Use the signed-in website and the actual local account service. Intercept
// only the response being lost, after the service has persisted the change.
export async function checkDepositMarkers({context,origin,account,directory,checkpoint,report,crossMinute=false}) {
  const {page,el,shot,open,count}=await openCommerceWebsite({context,origin,account,directory});
  page.setDefaultTimeout(9000);
  const actions=()=>report.calls.filter(c=>c.path==='finance/mark').map(c=>c.status);
  const rows='.money-stores > table > tbody > tr';
  // Re-reading after a lost receipt can advance a relative time label. Compare
  // its absolute timestamp, the site and the rest of the row including controls.
  const savedRows=()=>el(rows).evaluateAll(list=>list.map(row=>{
    const copy=row.cloneNode(true);
    const clock=copy.querySelector('time[title]');
    const control=copy.querySelector('[data-money-mark]');
    if(!clock?.title||!clock.textContent.trim()||!control?.dataset.moneyMark)throw new Error('Missing sync time or site');
    clock.textContent=clock.title;
    return {site:control.dataset.moneyMark,disabled:control.disabled,cells:[...copy.cells].map(c=>c.textContent)};
  }));
  const row=(p,site)=>p.locator(rows).filter({hasText:site.name});
  const [th,us]=sites;
  const control=(p,site)=>row(p,site).locator('[data-money-mark]');
  const filter=(p,value)=>p.locator('[data-money-filters] select[name=withdraw]').selectOption(value);
  const status=(p,text)=>p.locator('#status').filter({hasText:text}).waitFor();
  const ready=p=>p.locator('#workspace:not([aria-busy]) .money-stats').waitFor();
  const confirm=p=>p.locator('dialog[open] [data-confirm-mark]').click();
  const refresh=async p=>{
    await p.locator('#session [data-action=refresh]').click();
    await ready(p);
  };
  const narrow=async()=>{
    const pass=await page.evaluate(()=>[document.documentElement,document.body,document.querySelector('dialog[open]')]
      .every(node=>!node||node.scrollWidth<=node.clientWidth+1));
    assert.ok(pass);
  };
  await open('/deposits');
  await count(rows,2);
  const before=await savedRows();
  const elapsed=()=>el(rows+' time').allTextContents();
  const labels=await elapsed(),started=Date.now();
  const active=control(page,th);
  assert.equal(await active.innerText(),'标记已提取');
  await active.click();
  const dialog=el('dialog[open]');
  assert.match(await dialog.innerText(),/只更新星轨标记/);
  assert.ok((await dialog.innerText()).includes(th.name));
  assert.ok(!(await dialog.innerText()).includes(us.name));
  await shot('marker-confirm-light');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.ok(await active.evaluate(b=>document.activeElement===b));
  await active.click();
  await el('[data-dismiss-mark]').click();
  assert.deepEqual(actions(),[]);

  const other=await context.newPage();
  other.setDefaultTimeout(9000);
  await other.goto(origin+'/tk/deposits?withdraw=all');
  await ready(other);
  await control(other,th).waitFor();
  await active.click();
  await confirm(page);
  await status(page,'已保存人工标记');
  await count(rows,1);
  assert.ok((await el(rows).innerText()).includes(us.name));
  assert.match(await el('.money-stats').innerText(),/含人工标记 1 家/);
  assert.equal(await control(page,us).innerText(),'标记已提取');
  await filter(page,'manual');
  await active.waitFor();
  assert.equal(await active.innerText(),'取消标记');
  assert.match(await row(page,th).innerText(),/人工标记于/);
  assert.ok((await row(page,th).innerText()).includes(th.balance));
  await shot('marker-saved');
  await filter(page,'full');
  await count(rows,0);
  await filter(page,'manual');
  await active.waitFor();
  await row(page,th).locator('[data-money-detail]').click();
  for(const id of ['fl-2','fl-5','rf-1'])await dialog.getByText(id,{exact:true}).waitFor();
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  await checkpoint('Manual marker counts with withdrawals but has a separate filter. Both seller ledger entries and the refund are unchanged.');

  const direct=await context.newPage();
  direct.setDefaultTimeout(9000);
  try {
    const link=origin+'/tk/deposits?shop='+th.sellerId+'&shopName='+encodeURIComponent(us.name);
    await direct.goto(link);
    await ready(direct);
    assert.equal(await direct.locator(rows).count(),1);
    assert.equal(await control(direct,th).innerText(),'取消标记');
    assert.equal(await direct.locator('[data-money-filters] select[name=withdraw]').inputValue(),'all');
    assert.equal(await row(direct,us).count(),0);
    await row(direct,th).locator('[data-money-detail]').click();
    await direct.locator('dialog[open]').getByText('rf-1',{exact:true}).waitFor();
    await direct.keyboard.press('Escape');
    await filter(direct,'');
    assert.equal(await direct.locator(rows).count(),0);
    await direct.reload();
    await ready(direct);
    assert.equal(await direct.locator(rows).count(),0);
    await direct.goto(link+'&shop='+us.sellerId);
    await ready(direct);
    assert.equal(await direct.locator(rows).count(),0);
    assert.equal(await direct.locator('[data-money-mark]').count(),0);
    assert.deepEqual(actions(),[200]);
  } finally {
    await direct.close();
  }
  await checkpoint('A unique store ID finds a marked deposit. Names never override identity. Duplicate IDs expose no rows or write action.');

  await control(other,th).click();
  await confirm(other);
  await status(other,'提取标记已变化');
  assert.ok(await control(other,th).isDisabled());
  await refresh(other);
  assert.equal(await control(other,th).innerText(),'取消标记');
  assert.deepEqual(actions(),[200,409]);
  await other.close();

  await el('#appearance [name=theme]').selectOption('dark');
  await el('#appearance [name=density]').selectOption('compact');
  await page.setViewportSize({width:320,height:780});
  await active.click();
  await narrow();
  await shot('marker-undo-compact');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(actions(),[200,409]);
  await page.setViewportSize({width:1440,height:900});
  await active.click();
  const endpoint=origin+'/api/v1/finance/mark';
  await page.route(endpoint,async route=>{
    const response=await route.fetch();
    assert.equal(response.status(),200);
    await route.abort('timedout');
  },{times:1});
  await confirm(page);
  await status(page,'尚未确认提取标记');
  assert.ok(await active.isDisabled());
  assert.deepEqual(actions(),[200,409,200]);
  await shot('marker-lost-reply');
  if(crossMinute)await wait(Math.max(0,started+61_000-Date.now()));
  await refresh(page);
  await count(rows,0);
  await filter(page,'');
  await count(rows,2);
  assert.deepEqual(await savedRows(),before);
  if(crossMinute){
    assert.notDeepEqual(await elapsed(),labels);
    await checkpoint('Relative labels advanced, site keys, absolute sync times, amounts and controls stayed identical.');
  }
  assert.equal(await active.innerText(),'标记已提取');
  assert.deepEqual(actions(),[200,409,200]);
  await checkpoint('Dismiss and Esc are read-only. Second tab conflicts. Lost cancellation reply blocks writes until re-read, no replay or cross-site change.');
  await page.close();
}
