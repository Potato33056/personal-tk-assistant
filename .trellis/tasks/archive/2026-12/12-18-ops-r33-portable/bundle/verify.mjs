import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as wait} from 'node:timers/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';

const base=fileURLToPath(new URL('.',import.meta.url));
const build=process.argv[2];
assert.match(build,/^[a-z0-9-]+$/);
const output=path.join(base,build);
const cwd=path.join(output,'check/Xinggui/程序');
const origin='http://127.0.0.1:18455';
const report=[],bad=[],external=[],posts=[];
let kit,browser;
async function start(again=false,duplicate=false) {
  const child=spawn('cmd.exe',['/d','/c','单独启动运营中心.cmd','--no-open'],{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const done=new Promise(res=>child.once('exit',res));
  child.stdin.on('error',()=>{});
  let log='',err='';
  child.stdout.setEncoding('utf8').on('data',s=>log+=s);
  child.stderr.setEncoding('utf8').on('data',s=>err+=s);
  const close=async()=>{if(child.exitCode===null)child.stdin.end('\r\n');return await done;};
  try{
    for(let i=0;i<720&&!log.includes('本次密码')&&child.exitCode===null&&!err;i++)await wait(250);
    if(duplicate){
      assert.match(err,/18455/);assert.notEqual(await close(),0);return;
    }
    assert.ok(!err,'启动报错 '+err.substring(0,80));
    const password=log.match(/本次密码\s+([A-Za-z0-9_-]{12})/u)?.[1];
    assert.ok(password&&log.includes('xinggui-local')&&log.includes(origin+'/tk'),'整合启动未确认');
    assert.equal(log.includes('已读取此目录'),again);
    const r=await fetch(origin+'/api/health');
    assert.deepEqual(await r.json(),{ok:true,fixtures:true});
    for(const suffix of ['shops/bind','sync/start','sync/finish','summary/start','products/start']){
      const deny=await fetch(origin+'/api/v1/device/'+suffix,{method:'POST',body:'{}'});
      assert.equal(deny.status,403);
    }
    return {password,close};
  }catch(e){await close();throw e;}
}
try{
  kit=await start(process.argv.includes('--retry'));
  console.log('Launched packaged Node and CMD. Merchant writes blocked.');
  await start(false,true);
  browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve(base,'..')),headless:true,
    args:['--disable-background-networking','--disable-extensions','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  const ctx=await browser.newContext({locale:'zh-CN',viewport:{width:1536,height:960},serviceWorkers:'block'});
  await ctx.route(/^https?:/,r=>{const url=new URL(r.request().url());if(url.origin===origin)return r.continue();external.push(url.origin);return r.abort();});
  const page=await ctx.newPage();
  page.setDefaultTimeout(22000);
  page.on('pageerror',e=>bad.push(e.message));
  page.on('response',r=>{if(r.status()>=400&&r.status()!==401)bad.push([r.status(),new URL(r.url()).pathname]);});
  page.on('request',r=>{if(r.method()==='POST')posts.push(new URL(r.url()).pathname);});
  const el=s=>page.locator(s);
  const goto=async(part,selector)=>{
    const response=await page.goto(origin+'/tk'+part);
    assert.equal(response.status(),200);
    await el(selector).first().waitFor();
    if(part==='/intro'){
      const retained=await page.evaluate(async()=>(await fetch('/api/v1/overview')).ok);
      assert.equal(retained,true);
    }else await el('#session').waitFor();
    if(!report.includes(part))report.push(part);
    console.log('Signed',part||'/tk',selector);
  };
  const shot=name=>page.screenshot({path:path.join(output,name+'.png'),animations:'disabled'});
  const login=async()=>{
    await page.goto(origin+'/tk');
    if(!await el('#login').isVisible())await el('#guest-login').click();
    assert.equal(await el('#login [name=username]').inputValue(),'xinggui-local');
    assert.equal(await el('#login [name=password]').inputValue(),'');
    await el('#login [name=password]').fill(kit.password);
    await el('#login button[type=submit]').click();
    await el('#session').waitFor();
    assert.match(await el('#session').innerText(),/本机模拟/);
  };
  const sheet=async(name,n)=>{
    const [d]=await Promise.all([page.waitForEvent('download'),el('[data-read-csv]').press('Enter')]);
    assert.equal(d.suggestedFilename(),'星轨样表-'+name+'.csv');
    const bytes=[];for await(const c of await d.createReadStream())bytes.push(c);
    const [header,...rows]=Buffer.concat(bytes).toString().trim().split('\r\n');
    assert.ok(header.startsWith('"星轨样表 · '+name+'"'));
    assert.equal(rows.length,n);assert.ok(rows.every(r=>r.startsWith('"模拟店",')));
    assert.ok(rows.some(r=>r.includes('北美整合店')));
    await d.saveAs(path.join(output,d.suggestedFilename()));await d.delete();
  };
  await login();
  await goto('','.overview-tasks');await shot('home');
  await goto('/shops','[data-remark-site]');
  assert.equal(await el('[data-remark-site]').count(),7);
  if(!process.argv.includes('--retry')||!await el('tr').filter({hasText:'北美整合店'}).count()){
    await el('tr').filter({hasText:'北美家居店'}).locator('[data-remark-site]').click();
    await el('#web-remark-field').fill('北美整合店');await el('button[form=web-remark-form]').click();
  }
  await el('tr').filter({hasText:'北美整合店'}).first().waitFor();
  await goto('/health','[data-shop-reviews]');await el('[data-shop-reviews]').filter({hasText:'101 / 153'}).click();
  await el('dialog.web-reviews [data-review-next]').click();
  assert.equal(await el('dialog.web-reviews footer [role=status]').innerText(),'共 101 条 · 2 / 6');
  await page.keyboard.press('Escape');
  await el('[data-shop-trigger]').click();
  await el('#shop-choices [role=option]').filter({hasText:'DEMO-PH'}).click();
  const selected=new URL(page.url()).searchParams.get('shop');
  assert.ok(selected);
  const appeal=el('.metrics-health a').filter({hasText:'临期申诉'});
  assert.equal(await appeal.locator('strong').innerText(),'1');
  await appeal.click();
  await el('[data-ops-record]').first().waitFor();
  assert.equal(new URL(page.url()).searchParams.get('shop'),selected);
  assert.equal(await el('[data-ops-record]').count(),1);
  console.log('PH single store retained through appeal click.');
  await goto('/deposits','.money-stores');await el('[data-money-filters] [name=withdraw]').selectOption('all');await sheet('保证金',8);
  await goto('/funds','.money-stores');await sheet('在途资金',8);await shot('funds');
  await goto('/violations','[data-ops-record]');await sheet('违规记录',42);
  await goto('/products','.catalog-table tbody tr');
  console.log('Products',await el('.catalog-table tbody tr').count());await shot('products');
  await goto('/keywords','[data-product=import]');await el('.catalog-table tbody tr').first().waitFor();
  await goto('/penalty-library','[name=region]');await el('.catalog-table tbody tr').first().waitFor();
  await goto('/selection','.selection-sample');
  const form=el('.selection-sample');
  const select=async()=>{
    await form.locator('[type=submit]').click();
    await form.locator('[data-selection-status]').filter({hasText:'只显示样例'}).waitFor();
  };
  await select();
  assert.equal(await form.locator('.selection-pages span').innerText(),'共 32 条 · 1 / 4');
  if(!process.argv.includes('--retry')){
    await form.locator('tbody tr').first().locator('[data-item-star]').click();
    await form.locator('[data-selection-status]').filter({hasText:'已收藏 ·'}).waitFor();
  }
  for(const site of ['US','JP','SG','MY','PH','VN','MX','GB','TH']){
    await form.locator('[name=country][value="'+site+'"]').check();
    assert.equal(await form.locator('tbody tr').count(),0);
    await form.locator('[name=category]').click();
    const modal=el('[data-selection-categories]');
    await modal.waitFor();
    assert.equal(await modal.locator('input:is(:checked,:indeterminate)').count(),0);
    await el('[data-selection-category-search]').fill('收纳盒');
    await modal.getByRole('checkbox',{name:'收纳盒',exact:true}).check();
    await page.keyboard.press('Escape');
    for(let i=0;i<2;i++){
      await select();
      assert.deepEqual(await form.locator('tbody tr .selection-leaf').allTextContents(),Array(7).fill('收纳盒'));
      assert.doesNotMatch(await form.innerText(),/剩余次数|充值余额|会员|付费|购买套餐|使用上限/);
    }
  }
  await shot('selection-nine-sites');
  console.log('All nine menus. Two reads per site, seven selected results each.');
  await goto('/ads','[data-advertising]:not([aria-busy]) .ad-content h3');
  assert.equal(await el('[name=adAccount] option').count(),5);await shot('ads');
  await goto('/ads/bc','[data-center-detail=advertisers]');
  assert.equal(await el('[data-bc-ad]').count(),4);
  await goto('/ads/rules','[data-rule=starter]');await el('[data-rule=starter]').click();
  assert.equal(await el('[data-template]').count(),9);
  await goto('/ads/publish','[data-post="sample-post-0"] a');
  assert.equal(await el('[data-post]').count(),9);await shot('publish');
  await goto('/intro','.intro-world .intro-grid');
  assert.equal(posts.filter(s=>s==='/api/v1/login').length,1);
  console.log('One sign-in, full navigation, 8/8/42 exports, no external requests',report.length);
  const previous=kit.password;
  const cookie=(await ctx.cookies(origin)).find(c=>c.name==='xinggui_session');
  assert.ok(cookie);
  assert.equal(await kit.close(),0);
  kit=await start(true);
  assert.ok(kit.password!==previous);
  const r=await fetch(origin+'/api/v1/overview',{headers:{cookie:cookie.name+'='+cookie.value}});
  assert.equal(r.status,401);
  await login();
  await goto('/shops','[data-remark-site]');
  assert.equal(await el('tr').filter({hasText:'北美整合店'}).count(),1);
  await goto('/selection','.selection-sample');
  await form.locator('[name=favorite]').check();await select();
  assert.equal(await form.locator('tbody tr').count(),1);
  await goto('/funds','.money-stores');await sheet('在途资金',8);
  await el('select[name=theme]').selectOption('dark');
  await el('select[name=density]').selectOption('compact');
  await shot('dark-compact');
  for(const width of [1024,390,320]){
    await page.setViewportSize({width,height:844});
    await el('[data-mobile-nav]').waitFor();
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await el('[data-mobile-nav]').click();
    const nav=el('dialog.mobile-navigation[open]');await nav.waitFor();
    assert.equal(await nav.locator('a:not([target]):visible').count(),15);
    await page.keyboard.press('Escape');
  }
  assert.deepEqual(bad,[]);assert.deepEqual(external,[]);
  console.log('One account across a restart. Verified retained remark/favorite, expired cookie, new password, compact dark and 15 links. PASS');
}finally{
  await browser?.close();
  if(kit)await kit.close();
  if(bad.length||external.length)console.log('Unexpected responses',JSON.stringify({bad,external}));
}
