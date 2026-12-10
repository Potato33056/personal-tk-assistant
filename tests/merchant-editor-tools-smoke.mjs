import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4399';
const reference=path.resolve('../tk-aurora-analysis/project');
const editSource=await fs.readFile(path.join(reference,'components/ProductEdit__chance__jujg9.js'),'utf8');
const qualSource=await fs.readFile(path.join(reference,'pages/qualification__chance__iMYLI.js'),'utf8');
const methodsSource=await fs.readFile(path.join(reference,'common/methods__chance__6AR8E.js'),'utf8');
const extract=(source,start,end)=>source.slice(source.indexOf(start),source.indexOf(end)).trim();
const oracles={suggest:extract(editSource,'function _0x18a1ac()','async function _0x836fa8()'),
  update:extract(editSource,'function _0x3a13fd()','let _0x5edcee'),labels:editSource.match(/let _0x511407 = (\[[^;]+\]);/)[1],
  products:extract(qualSource,'function _0xd16e59()','_0x175749.default ='),trim:extract(methodsSource,'function _0x2dfc6a(','function _0x4b8ab3(')};
const fixture=`<!doctype html><meta charset="utf-8"><main></main><aside></aside><script type="module">
self.editor=await import('/merchant-editor-tools.js');self.qualification=await import('/qualification-tools.js');self.ready=true;
self.clock=0;self.wait=async ms=>{self.clock+=ms;await self.onWait?.(ms);};
self.editorFixture=({native=true,dialogs=true,message=false}={})=>{
 document.querySelector('aside').innerHTML='';document.querySelector('main').innerHTML=\`<form><div contenteditable="true">description</div>
 <input data-id="product.publish.product_name" value="Original legitimate product title with actual details"><div id="preview-product-legal-properties">
 <div class="core-radio-group" data-legal="unset"><label>Yes</label><label>No</label></div><div class="core-radio-group" data-legal="set"><label class="core-radio-checked">Yes</label><label>No</label></div></div>
 <section id="productlisting_CB_size_chart_title"><button type="button" class="core-switch core-switch-checked">Chart</button><input id="rows-0" value=""></section>
 <div><label>*Region Of Origin</label><div class="core-select"></div></div><div class="core-trigger-position-bottom"><span class="core-select-option">Mainland China</span></div>
 <div id="brand"><label>品牌</label><button type="button" id="brand-apply" class="core-btn-secondary core-btn-size-small">应用</button></div>
 <div id="attribute"><label>material</label><button type="button" id="attr-apply" class="core-btn-secondary core-btn-size-small">AI 建议</button></div>
 <button type="button" id="update" class="core-btn-primary"><span>Update</span></button></form>\`;
 self.log=[];self.marked=false;self.events=[];self.clock=0;self.onWait=null;self.current=true;
 for(const label of document.querySelectorAll('[data-legal] label'))label.onclick=()=>{self.log.push('legal:'+label.textContent);label.classList.add('core-radio-checked');};
 const chart=document.querySelector('.core-switch');chart.onclick=()=>{self.log.push('chart');chart.classList.remove('core-switch-checked');};
 const select=document.querySelector('.core-select');select.onclick=()=>self.log.push('origin-open');document.querySelector('.core-select-option').onclick=()=>{self.log.push('origin');select.textContent='Mainland China';};
 for(const button of document.querySelectorAll('.core-btn-secondary'))button.onclick=()=>self.log.push(button.id);
 const input=document.querySelector('input[data-id]');for(const type of ['input','change','keydown','keypress','keyup','blur','focusout'])input.addEventListener(type,()=>self.events.push(type));
 document.querySelector('#update').onclick=()=>{if(!self.marked)throw Error('missing durable claim');self.log.push('update');
  if(message){const status=document.createElement('p');status.className='core-message-content';status.textContent='真实平台提示';document.querySelector('main').append(status);return;}
  if(!dialogs){document.querySelector('#update').remove();return;}
  const modal=document.createElement('div');modal.className='core-modal-footer';modal.innerHTML='<button type="button" class="core-btn-primary">Confirm</button>';document.querySelector('main').append(modal);
  modal.querySelector('button').onclick=()=>{self.log.push('confirm');modal.remove();const sync=document.createElement('div');sync.role='dialog';sync.innerHTML='<div class="core-modal-title">同步商品</div><div class="core-modal-footer"><button type="button" class="core-btn-primary">Sync</button></div>';document.querySelector('main').append(sync);
   sync.querySelector('button').onclick=()=>{self.log.push('sync');sync.remove();document.querySelector('#update').remove();};};};
 if(!native)document.querySelectorAll('.core-btn-secondary').forEach(node=>node.remove());
};
self.runEditor=(options={},deps={})=>self.editor.runMerchantEditor({url:'https://seller-th.tiktok.com/product/edit/9007199254740993456',...options},{document,wait:self.wait,now:()=>self.clock,assertCurrent:async()=>{if(!self.current)throw Object.assign(new Error('shop changed'),{scopeChanged:true});},markPending:async()=>{self.marked=true;},...deps});
</script>`;
const report={realStore:false,realNetworkRequests:0,checks:[]};
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try{
  const context=await browser.newContext();const files=new Set(await fs.readdir('src'));
  await context.route('**/*',route=>{const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:fixture});const file=url.pathname.slice(1);return files.has(file)?route.fulfill({path:path.resolve('src',file)}):route.fulfill({status:404});});
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));await page.goto(origin+'/fixture.html');await page.waitForFunction(()=>self.ready);
  const oracleResult=await page.evaluate(oracles=>{
    self.editorFixture();const _0x30a1ac=()=>{},_0x25077b=()=>{},_0x3aa030=()=>{};
    const sourceSuggestions=eval('('+oracles.suggest+')'),_0x511407=JSON.parse(oracles.labels),sourceUpdate=eval('('+oracles.update+')'),sourceTrim=eval('('+oracles.trim+')');
    const titles=['a'.repeat(260),'word '.repeat(80),'same title','x'.repeat(253)+',,,'];
    const edit={sourceSuggestions:sourceSuggestions().map(node=>node.id),ownSuggestions:self.editor.merchantEditorSuggestionControls().map(node=>node.id),sourceUpdate:sourceUpdate().id,ownUpdate:self.editor.merchantEditorUpdateButton().id,
      trimMatches:titles.every(title=>sourceTrim(title)===self.editor.trimMerchantEditorTitle(title))};
    const cls='text-neutral-text3 text-sm flex items-center leading-sm mt-2';document.querySelector('main').innerHTML='<table><tbody>'+[['123','Live'],['124','可售'],['125','Draft'],['126','']].map(([id,status])=>'<tr><td><div class="'+cls+'">ID: '+id+'</div>'+(status?'<span class="theme-arco-tag-content">'+status+'</span>':'')+'</td></tr>').join('')+'</tbody></table><div class="'+cls+'">ID: 127</div>';
    const sourceProducts=eval('('+oracles.products+')');return {...edit,sourceProducts:sourceProducts().map(row=>row.id),ownProducts:self.qualification.qualificationProducts().map(row=>row.id)};
  },oracles);
  assert.deepEqual(oracleResult.sourceSuggestions,oracleResult.ownSuggestions);assert.deepEqual(oracleResult.ownSuggestions,['attr-apply']);assert.equal(oracleResult.sourceUpdate,oracleResult.ownUpdate);assert.equal(oracleResult.trimMatches,true);assert.deepEqual(oracleResult.sourceProducts,oracleResult.ownProducts);assert.deepEqual(oracleResult.ownProducts,['123','124','126']);
  report.checks.push('actual recovered helpers agree on native Update/AI candidates, brand exclusion, 255-word trim and qualification eligibility');

  const native=await page.evaluate(async()=>{self.editorFixture();const result=await self.runEditor({config:{closeSizeTable:true}});return {result,log:self.log,marked:self.marked,alreadySelected:document.querySelector('[data-legal="set"] .core-radio-checked').textContent};});
  assert.equal(native.result.status,'success');assert.equal(native.result.submitted,true);assert.equal(native.result.nativeSuggestionCount,1);assert.equal(native.alreadySelected,'Yes');
  assert.deepEqual(native.log,['chart','legal:No','origin-open','origin','attr-apply','attr-apply','update','confirm','sync']);assert.equal(native.marked,true);
  report.checks.push('native DOM flow fills only unset legal values/origin, closes incomplete enabled chart, applies source suggestions twice and confirms Update/synchronization');
  const german=await page.evaluate(async()=>{
    self.editorFixture();
    document.querySelector('[data-legal="unset"] label:last-child').textContent='Nein';
    document.querySelector('form label + .core-select').previousElementSibling.textContent='＊ Herkunftsland';
    document.querySelector('#brand label').textContent='Marke';
    document.querySelector('#update span').textContent='Aktualisieren';
    self.onWait=()=>{const title=document.querySelector('.core-modal-title');if(title)title.textContent='Produkte synchronisieren';};
    const steps=[],result=await self.runEditor({}, {onProgress:event=>steps.push(event.message)});
    return {result,steps,log:self.log};
  });
  assert.equal(german.result.status,'success');
  assert.deepEqual(german.log,['legal:Nein','origin-open','origin','attr-apply','attr-apply','update','confirm','sync']);
  assert.ok(german.steps.includes('点击更新'));assert.ok(german.steps.includes('等待提交结果'));
  report.checks.push('German legal answer, brand exclusion, origin and synchronization follow the source editor phases');

  const own=await page.evaluate(async()=>{self.editorFixture({native:false,dialogs:false});const title='Actual own service generated title with original product facts';const result=await self.runEditor({config:{nativeAi:false,isAiTitle:true},previewTitle:title});return {result,title:document.querySelector('input[data-id]').value,events:self.events,log:self.log};});
  assert.equal(own.result.status,'success');assert.equal(own.title,'Actual own service generated title with original product facts');for(const type of ['input','change','keydown','keypress','keyup','blur','focusout'])assert.ok(own.events.includes(type));assert.equal(own.log.filter(item=>item==='update').length,1);
  const noSuggestions=await page.evaluate(async()=>{self.editorFixture({native:false,dialogs:false});const result=await self.runEditor();return {result,clock:self.clock};});
  assert.equal(noSuggestions.result.status,'success');assert.equal(noSuggestions.result.nativeSuggestionCount,0);assert.ok(noSuggestions.clock>=15000,'source times out missing native suggestions and continues Update');
  report.checks.push('own confirmed title uses native React events; source 15-second absence of native suggestions continues without inventing a failure');

  const unknown=await page.evaluate(async()=>{self.editorFixture({message:true});const result=await self.runEditor({config:{nativeAi:false}});return {result,log:self.log};});assert.equal(unknown.result.status,'pending');assert.match(unknown.result.message,/点了更新但没确认提交成功.*真实平台提示/);assert.equal(unknown.log.filter(item=>item==='update').length,1);
  const completed=await page.evaluate(async()=>{
    self.editorFixture({message:true});
    self.onWait=()=>{if(document.querySelector('.core-message-content'))document.querySelector('#update')?.remove();};
    return self.runEditor({config:{nativeAi:false}});
  });
  assert.equal(completed.status,'success');assert.equal(completed.submitted,true);
  const missing=await page.evaluate(async()=>{
    self.editorFixture();
    return self.runEditor({config:{nativeAi:false}},{onProgress:event=>{if(event.message==='点击更新')document.querySelector('#update').remove();}});
  });
  assert.equal(missing.status,'failure');assert.equal(missing.submitted,false);assert.match(missing.message,/编辑页没找到「更新」按钮/);
  const timeout=await page.evaluate(async()=>{
    self.editorFixture();document.querySelector('#update').onclick=()=>self.log.push('update');
    const result=await self.runEditor({config:{nativeAi:false}},{timeoutMs:1000});return {result,log:self.log};
  });
  assert.equal(timeout.result.status,'pending');assert.equal(timeout.result.submitted,true);assert.equal(timeout.result.message,'点了更新但没确认提交成功');assert.equal(timeout.log.filter(item=>item==='update').length,1);
  report.checks.push('Update disappearance takes precedence over a page toast; a missing button before submission is a failure and a timeout afterward is pending');
  const changed=await page.evaluate(async()=>{self.editorFixture({native:false});const result=await self.runEditor({config:{nativeAi:false}},{markPending:async()=>{self.marked=true;self.current=false;}});return {result,log:self.log};});assert.equal(changed.result.submitted,false);assert.equal(changed.result.scopeChanged,true);assert.equal(changed.log.includes('update'),false);
  const stopped=await page.evaluate(async()=>{self.editorFixture();let stop=false;document.querySelector('#attr-apply').onclick=()=>{self.log.push('attr-apply');stop=true;};return self.runEditor({}, {shouldStop:()=>stop});});assert.equal(stopped.status,'stopped');assert.equal(stopped.submitted,false);
  report.checks.push('ambiguous native message is pending without retry; scope change after awaited durable claim and user Stop prevent Update');

  const authoritative=await page.evaluate(async()=>{
    self.editorFixture({native:false,dialogs:false});const host=document.querySelector('aside');
    const controller=self.editor.mountMerchantEditorTools(host,{intent:{url:'https://seller-th.tiktok.com/product/edit/123',config:{nativeAi:false,isAiTitle:true}},document,wait:self.wait,now:()=>self.clock,
      bridge:{assertCurrent:async()=>{},markPending:async()=>{self.marked=true;},resolveTitle:async()=>{throw Object.assign(new Error('paid response lost'),{outcomeUnknown:true});},complete:async()=>({status:'pending',submitted:false,message:'真实本人服务结果待确认'}),stop:async()=>{}}});
    const result=await controller.promise;const state={...controller.state};controller.destroy();return {result,state,updates:self.log.filter(item=>item==='update').length};
  });assert.equal(authoritative.result.status,'pending');assert.equal(authoritative.state.status,'pending');assert.equal(authoritative.state.message,'真实本人服务结果待确认');assert.equal(authoritative.updates,0);
  report.checks.push('editor UI uses durable worker outcome so an uncertain paid request cannot appear as an ordinary failure');

  const pagination=await page.evaluate(async()=>{
    document.querySelector('main').innerHTML='<div id="GEC-main"><button class="theme-arco-pagination-item">prev</button><button class="theme-arco-pagination-item" id="first">1</button><button class="theme-arco-pagination-item theme-arco-pagination-item-active" id="second">2</button><button class="theme-arco-pagination-item theme-arco-pagination-item-next theme-arco-pagination-item-disabled">next</button></div>';
    self.clock=0;const main=document.querySelector('#GEC-main');let firstClicks=0,waitingSpinner=0;
    document.querySelector('#first').onclick=()=>{firstClicks++;document.querySelector('#second').classList.remove('theme-arco-pagination-item-active');document.querySelector('#first').classList.add('theme-arco-pagination-item-active');const spin=document.createElement('div');spin.className='theme-arco-spin theme-arco-spin-loading';main.append(spin);};
    const wait=async ms=>{self.clock+=ms;if(main.querySelector('.theme-arco-spin')){waitingSpinner++;main.querySelector('.theme-arco-spin').remove();}};
    const next=await self.qualification.nextQualificationPage({isFirst:true},{document,wait,now:()=>self.clock});
    const ended=await self.qualification.nextQualificationPage({isFirst:true},{document,wait,now:()=>self.clock});return {next,ended,firstClicks,waitingSpinner};
  });assert.deepEqual(pagination,{next:true,ended:false,firstClicks:1,waitingSpinner:1});
  const stopLoop=await page.evaluate(async()=>{
    const host=document.querySelector('aside');let edited=0,next=0,stops=0,release;const hold=new Promise(resolve=>release=resolve);
    const controller=self.qualification.mountQualificationTools(host,{document,bridge:{state:async()=>({pending:null}),readPage:()=>({items:[{id:'123'}],hasNext:true}),editProducts:async()=>{edited++;await hold;return {successCount:1,failCount:0,pendingCount:0};},nextPage:async()=>{next++;return true;},stop:async()=>{stops++;}}});
    const running=controller.start();while(!edited)await Promise.resolve();await controller.stop();release();await running;const result={edited,next,stops,state:{...controller.state}};controller.destroy();return result;
  });assert.equal(stopLoop.edited,1);assert.equal(stopLoop.next,0);assert.equal(stopLoop.stops,1);assert.equal(stopLoop.state.running,false);assert.match(stopLoop.state.message,/已取消/);
  report.checks.push('real spinner/last-page source wrap returns to first, first-page disabled ends; cancel during active edit prevents another page or batch');
  assert.deepEqual(errors,[]);assert.equal(report.realNetworkRequests,0);await fs.writeFile('reports/merchant-editor-tools-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await browser.close();}
