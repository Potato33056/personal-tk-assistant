import assert from 'node:assert/strict';
import {resolve,dirname} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const report=resolve(process.argv[2]);
const output=process.argv[3]?resolve(process.argv[3]):dirname(report);
const browser=await chromium.launch({executablePath:testChromeExecutable(resolve('reports')),headless:true});
const errors=[],external=[];
try{
  const context=await browser.newContext({locale:'zh-CN',colorScheme:'dark',offline:true,viewport:{width:1366,height:900}});
  const page=await context.newPage();
  page.setDefaultTimeout(4500);
  page.on('pageerror',err=>errors.push(err.message));
  page.on('console',event=>{if(event.type()==='error')errors.push(event.text());});
  page.on('request',request=>{if(request.url()!==pathToFileURL(report).href)external.push(request.url());});
  const find=value=>page.locator(value),kind=name=>find('[data-kind="'+name+'"]');
  await page.goto(pathToFileURL(report).href);
  assert.deepEqual(errors,[]);
  await find('.item').first().waitFor();
  const numbers=async()=>find('.totals strong').allTextContents();
  const initial=await numbers();
  assert.match(initial[0],/^104 → \d+$/);
  assert.equal(initial.slice(1).reduce((v,n)=>v+Number(n),0),104);
  const originalId=await find('.item').first().getAttribute('data-id');
  assert.equal(await find('html').getAttribute('data-xg-theme'),'light');
  await page.screenshot({path:resolve(output,'206-light.png')});
  await find('#interval').selectOption('0-2');
  assert.equal(await find('#evidence-filter').isVisible(),false);
  assert.equal(await find('.verification').count(),0);
  assert.deepEqual(await numbers(),['104 → 104','0','52','52']);
  assert.match(await find('#count').innerText(),/52 项/);
  await find('#status').selectOption('部分实现');
  assert.match(await find('#count').innerText(),/33 项/);
  await find('#query').fill('137');
  assert.equal(await find('.item').count(),1);
  await find('summary').last().focus();
  await page.keyboard.press('Enter');
  assert.match(await find('.item[open]').innerText(),/冻结/);
  await find('#density').selectOption('compact');
  await find('#theme').selectOption('system');
  await find('html[data-xg-theme="dark"][data-xg-theme-mode="system"]').waitFor({state:'attached'});
  await page.emulateMedia({colorScheme:'light'});
  await find('html[data-xg-theme="light"]').waitFor({state:'attached'});
  await find('#theme').selectOption('dark');
  assert.equal(await find('#query').inputValue(),'137');
  assert.equal(await find('.item[open]').count(),1);
  for(const width of [1440,1366,1024,768,390,320]){
    await page.setViewportSize({width,height:850});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true,'overflow at '+width);
    if(width===1366||width===320)await page.screenshot({path:resolve(output,'206-dark-'+width+'.png'),fullPage:true});
  }
  await find('#reset').click();
  await find('#next').click();
  assert.equal(await find('.item').first().getAttribute('data-id'),'21');
  assert.ok(await find('.item summary').first().evaluate(el=>el===document.activeElement));
  await find('#prev').click();
  assert.equal(await find('.item').first().getAttribute('data-id'),'1');
  await find('#section').selectOption('1');
  assert.match(await find('#count').innerText(),/95 项/);
  await find('#section').selectOption('2');
  assert.match(await find('#count').innerText(),/111 项/);
  await find('#query').fill('<img src=x onerror=alert(1)>');
  assert.ok(await find('#empty').isVisible());
  assert.equal(await find('img').count(),0);
  await page.setViewportSize({width:1366,height:900});
  await find('#interval').selectOption({index:0});
  assert.equal(await find('.item').first().getAttribute('data-id'),originalId);
  await find('#query').fill('第 80 项');
  await find('#widen').click();
  assert.equal(await find('#query').inputValue(),'第 80 项');
  assert.equal(await find('.item').count(),1);
  assert.match(await find('.item').innerText(),/取消店铺授权/);
  await kind('open').click();
  assert.match(await find('#count').innerText(),/未结/);
  const proof=find('#evidence');
  assert.equal(await proof.isVisible(),true);
  const reasons=await find('#evidence option').evaluateAll(nodes=>nodes.filter(n=>n.value)
    .map(n=>[n.value,Number(n.textContent.match(/\d+/)[0])]));
  const unresolved=Number(initial[0].split(' → ')[1]);
  assert.equal(reasons.reduce((n,[,c])=>n+c,0),unresolved);
  const unique=new Set();
  for (const [reason,count] of reasons) {
    await kind('new').click();
    await proof.selectOption(reason);
    assert.equal(await kind('open').getAttribute('aria-pressed'),'true');
    assert.ok((await find('#count').innerText()).endsWith(count+' 项'));
    for(let i=0;i<count;i+=20) {
      const matches=await find('.item').evaluateAll(items=>items.map(n=>[n.dataset.id,n.querySelector('.kind small')?.textContent]));
      assert.equal(matches.length,Math.min(count-i,20));
      for(const [id,label] of matches) {
        assert.equal(label,reason);
        assert.ok(!unique.has(id));
        unique.add(id);
      }
      if(i+20<count)await find('#next').click();
    }
  }
  assert.equal(unique.size,unresolved);
  await proof.selectOption('服务规则');
  await find('#query').fill('重绑条件');
  const revoke=find('.item[data-id="80"]');
  await revoke.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.match(await revoke.locator('.verification').innerText(),/本机可复查[\s\S]*模拟服务[\s\S]*还需核实[\s\S]*重绑/);
  for(const [theme,width] of [['dark',320],['light',1366]]){
    await find('#theme').selectOption(theme);
    await page.setViewportSize({width,height:900});
    await find('html[data-xg-theme="'+theme+'"]').waitFor({state:'attached'});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
    await page.screenshot({path:resolve(output,'206-evidence-'+theme+'.png'),fullPage:true});
  }
  await find('#theme').selectOption('dark');
  await find('#interval').selectOption('0-2');
  assert.equal(await proof.inputValue(),'');
  assert.equal(await proof.isVisible(),false);
  await find('#interval').selectOption({index:0});
  await proof.selectOption('导出原件');
  await find('#section').selectOption('1');
  assert.equal(await find('.item').count(),1);
  assert.equal(await find('.item').first().getAttribute('data-id'),'93');
  await find('#reset').click();
  assert.equal(await proof.inputValue(),'');
  await kind('all').click();
  await find('#query').fill('保证金');
  assert.ok(await find('.item').count()>1);
  await page.reload();
  await find('html[data-xg-theme=dark][data-xg-density=compact]').waitFor({state:'attached'});
  await find('#versions summary').click();
  const options=await find('#interval option').allTextContents();
  assert.equal(await find('#versions li').count(),options.length-1);
  assert.ok(options.includes('R14 至 R15'));
  assert.ok(options.includes('R15 至 R16'));
  assert.ok(options.includes('R16 至 R17'));
  assert.ok(options.includes('R17 至 R18'));
  await find('#interval').selectOption({label:'R17 至 R18'});
  assert.deepEqual((await numbers()).slice(0,2),['64 → 64','0']);
  assert.ok(options.includes('R18 至 R19'));
  await find('#interval').selectOption({label:'R18 至 R19'});
  assert.deepEqual((await numbers()).slice(0,2),['64 → 64','0']);
  assert.ok(options.includes('R19 至 R20'));
  await find('#interval').selectOption({label:'R19 至 R20'});
  assert.deepEqual((await numbers()).slice(0,2),['64 → 64','0']);
  assert.ok(options.includes('R20 至 R21'));
  await find('#interval').selectOption({label:'R20 至 R21'});
  assert.deepEqual((await numbers()).slice(0,2),['64 → 64','0']);
  assert.ok(options.includes('R21 至 R22'));
  await find('#interval').selectOption({label:'R21 至 R22'});
  assert.deepEqual((await numbers()).slice(0,2),['64 → 64','0']);
  assert.equal(options.at(-1),'R22 至 本次源码');
  await find('#interval').selectOption({label:'R15 至 R16'});
  assert.deepEqual((await numbers()).slice(0,2),['72 → 64','8']);
  const completedChanges=Number((await kind('revised').innerText()).split(' ').at(-1));
  assert.ok(completedChanges>0);
  await kind('revised').click();
  assert.equal(await find('.item').count(),Math.min(20,completedChanges));
  assert.match(await find('.item').first().innerText(),/已完成项更新/);
  assert.deepEqual((await numbers()).slice(0,2),['72 → 64','8']);
  assert.match(options.at(-1),/ 至 本次源码$/);
  for(let i=0;i<options.length;i++){
    await find('#interval').selectOption({index:i});
    const [range,...numbersInRange]=await numbers();
    assert.equal(numbersInRange.reduce((acc,n)=>acc+Number(n),0),Number(range.split(' → ')[0]));
  }
  assert.deepEqual(errors,[]);
  assert.deepEqual(external,[]);
  console.log({initial,intervals:options.length,external:external.length,errors:errors.length});
}finally{await browser.close();}
