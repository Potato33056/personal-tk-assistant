import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
import {duohongOrders as orders,makeDuohongOrderPage} from './fixtures/duohong-orders-page.mjs';
import {checkNativeOrderStatus} from './fixtures/check-duohong-status.mjs';
import {clickOrderAction} from './fixtures/duohong-list-actions.mjs';
import {checkListDrafts} from './fixtures/duohong-list-checks.mjs';

const origin='https://fx.obrase.com';
const url=origin+'/hpiApp/web-shell/home2.html#/orderV6';
const reports=path.resolve('reports');
const temp=await fs.mkdtemp(path.join(reports,'duohong-test-'));
const extension=path.join(temp,'extension');
const artwork = ['image13.jpeg','image12.jpeg'].map(name=>path.join('src','workbench-assets','images',name));
const designImages = await Promise.all(artwork.map(async file => (await fs.readFile(file)).toString('base64')));
const manifest=JSON.parse(await fs.readFile('dist/manifest.json','utf8'));
assert.ok(!manifest.host_permissions.includes(origin+'/*'));
// Pregrant the test origin in this isolated manifest copy.
manifest.host_permissions.push(origin+'/*');
await fs.cp('dist',extension,{recursive:true});
await fs.writeFile(path.join(extension,'manifest.json'),JSON.stringify(manifest));

const fixture=makeDuohongOrderPage();

const report={simulated:true,checks:[],errors:[]};
let context;
try{
  context=await chromium.launchPersistentContext(path.join(temp,'chrome'),{
    executablePath:testChromeExecutable(reports),headless:true,
    ignoreDefaultArgs:['--disable-extensions'],
    args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging'],
    viewport:{width:1600,height:1100}
  });
  await context.route('https://**/*',route=>{
    const src=new URL(route.request().url());
    if(src.origin!==origin)return route.abort();
    const index=/^\/fixture-artwork-(0|1)\.jpeg$/.exec(src.pathname)?.[1];
    if(index!==undefined)return route.fulfill({path:artwork[Number(index)],contentType:'image/jpeg'});
    return route.request().isNavigationRequest()?route.fulfill({contentType:'text/html',body:fixture}):route.abort();
  });
  let worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  if(!worker){
    const cdp=await context.newCDPSession(context.pages()[0]);
    await cdp.send('Extensions.loadUnpacked',{path:extension});
    worker=context.serviceWorkers()[0]||await context.waitForEvent('serviceworker',{timeout:8000});
  }
  const base='chrome-extension://'+new URL(worker.url()).hostname+'/';
  const app=await context.newPage();
  app.on('pageerror',error=>report.errors.push(error.message));
  await app.goto(base+'app.html');
  const vision=await app.evaluate(async ()=>{
    const {describeImage,rankShells,rankPrints,confirmedPrint}=await import('./duohong-vision.js');
    const {matchEntryMaterials}=await import('./duohong-auto-entry.js');
    const describe=async (purpose,{rim='#332433',camera='compact',pattern='tiles',ring=false,inset=false}={})=>{
      const canvas=new OffscreenCanvas(180,248);
      const target=canvas.getContext('2d');
      target.fillStyle='#fcfcfc';
      target.fillRect(0,0,180,248);
      target.fillStyle=rim;
      target.beginPath();
      target.roundRect(31,16,118,214,16);
      target.fill();
      target.fillStyle='#eeba8b';
      target.fillRect(43,31,94,183);
      for(let y=80;y<209;y+=12){
        for(let x=47;x<(inset?122:133);x+=12){
          const alternate=((x-47)/12+(y-80)/12)%2;
          target.fillStyle=pattern==='tiles'?(alternate?'#391640':'#fabf91'):(alternate?'#7599cb':'#e4edea');
          target.fillRect(x,y,pattern==='tiles'?12:4,12);
        }
      }
      target.fillStyle='#181921';
      target.fillRect(44,31,camera==='compact'?34:79,camera==='compact'?35:50);
      for(const x of camera==='compact'?[54,67]:[55,81,108]){
        target.fillStyle='#a4a8ad';
        target.beginPath();
        target.arc(x,44,5,0,2*Math.PI);
        target.fill();
      }
      if(ring){
        target.strokeStyle='#ffffef';
        target.lineWidth=5;
        target.beginPath();
        target.arc(90,132,33,0,2*Math.PI);
        target.stroke();
      }
      return describeImage(await canvas.convertToBlob(),purpose);
    };
    const order=await describe('order');
    const references=[
      {name:'同印花但开孔不同',descriptor:await describe('material',{camera:'wide',ring:true})},
      {name:'同壳体但印花不同',descriptor:await describe('material',{pattern:'stripes'})}
    ];
    const designs=[
      {name:'同壳体不同印花.jpg',descriptor:await describe('design',{pattern:'stripes'})},
      {name:'同印花设计稿.jpg',descriptor:await describe('design',{rim:'#b46b56',camera:'wide'})}
    ];
    const materialRank=rankShells(order,references);
    const printRank=rankPrints(order,designs);
    const tie=rankPrints(order,[designs[1],{...designs[1],name:'重复印花.png'}]);
    const insetOrder=await describe('order',{inset:true});
    const insetReference={name:references[1].name,descriptor:await describe('material',{pattern:'stripes',inset:true})};
    const matchingShell=matchEntryMaterials(insetOrder,[insetReference,references[0]]).matchedMaterial?.name;
    const ambiguousShell=matchEntryMaterials(insetOrder,[insetReference,{...insetReference,name:'同结构另一种表面工艺'}]).matchedMaterial;
    return {material:materialRank[0].entry.name,matchingShell,ambiguousShell,print:printRank[0].entry.name,
      chosen:confirmedPrint(order,printRank)?.name,tie:confirmedPrint(order,tie)?.name??null};
  });
  assert.deepEqual(vision,{material:'同壳体但印花不同',matchingShell:'同壳体但印花不同',ambiguousShell:null,
    print:'同印花设计稿.jpg',chosen:'同印花设计稿.jpg',tie:null});
  report.checks.push('structural ranking ignores a competing identical print; print ranking ignores different rim and camera; unique file name and tied-result review');
  const croppedReferences=await app.evaluate(async()=>{
    const {loadMaterialCatalogue,indexMaterials,matchEntryMaterials}=await import('./duohong-auto-entry.js');
    const {describeImage}=await import('./duohong-vision.js');
    const signal=new AbortController().signal;
    const catalogue=await loadMaterialCatalogue(signal);
    const references=await indexMaterials(catalogue,signal);
    const results=[];
    for(const [name,box] of [['透明卡包壳',[0.205,0.064,0.61,0.87]],['彩银壳',[0.07,0.073,0.46,0.90]]]){
      const ref=catalogue.find(r=>r.name===name);
      const bitmap=await createImageBitmap(await (await fetch(ref.url)).blob());
      const canvas=new OffscreenCanvas(120,205);
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';
      ctx.fillRect(0,0,120,205);
      ctx.drawImage(bitmap,box[0]*bitmap.width,box[1]*bitmap.height,box[2]*bitmap.width,box[3]*bitmap.height,10,12,100,181);
      bitmap.close();
      const source=await describeImage(await canvas.convertToBlob({type:'image/jpeg',quality:0.85}),'order');
      results.push(matchEntryMaterials(source,references).materials.map(r=>r.name));
    }
    return {count:references.length,annotated:catalogue.filter(r=>r.shellFrame?.length===6).length,results};
  });
  assert.equal(croppedReferences.count,103);
  assert.equal(croppedReferences.annotated,103);
  assert.ok(croppedReferences.results[0].includes('透明卡包壳'),croppedReferences.results[0].join(','));
  assert.ok(croppedReferences.results[1].includes('彩银壳'),croppedReferences.results[1].join(','));
  report.checks.push('103 reviewed shell frames decode; isolated wallet and plain shell crops retrieve their catalogue entries');
  const rpc=(action,payload={})=>app.evaluate(({action,payload})=>chrome.runtime.sendMessage({type:'DUOHONG_ORDERS',action,payload}),{action,payload});
  assert.equal((await rpc('read')).ok,false,'missing tab is distinct from an empty list');
  const native=await context.newPage();
  await native.goto(url);
  const pageClicks=()=>native.evaluate(()=>window.fixturePages);
  const denied=await app.evaluate(async()=>{
    const [tab]=await chrome.tabs.query({url:'https://fx.obrase.com/*'});
    const [outcome]=await chrome.scripting.executeScript({target:{tabId:tab.id,frameIds:[0]},world:'ISOLATED',
      func:()=>chrome.runtime.sendMessage({type:'DUOHONG_ORDERS',action:'read',payload:{}})});
    return outcome.result;
  });
  assert.equal(denied.ok,false,'website content script cannot call the privileged bridge');
  const first=await rpc('read');
  assert.equal(first.ok,true,first.error);
  assert.equal(first.data.status,'待审核');
  assert.equal(first.data.page,1);
  assert.equal(first.data.pages,2);
  assert.equal(first.data.total,16);
  assert.equal(first.data.pageSize,15);
  assert.equal(first.data.orders[0].id,orders[0][0]);
  assert.equal(first.data.orders[0].status,'已付款');
  assert.deepEqual(first.data.orders[0].lines.map(line=>line.skuId),orders[0][2].map(line=>line[1]));
  assert.deepEqual(first.data.orders[0].lines.map(line=>line.quantity),[1,2]);
  assert.deepEqual(first.data.orders[0].lines.map(line=>line.image),[
    origin+'/fixture-artwork-0.jpeg',origin+'/fixture-artwork-1.jpeg?variant=1'
  ],'each child has its own sibling thumbnail, including a signed style URL');
  assert.doesNotMatch(JSON.stringify(first),/PRIVATE-FIXTURE-/);
  const second=await rpc('page',{direction:'next',connection:first.data.connection});
  assert.equal(second.ok,true,second.error);
  assert.equal(await pageClicks(),1,'dual paginators click exactly once on next');
  assert.equal(second.data.page,2);
  assert.equal(second.data.orders[0].id,orders[1][0]);
  assert.deepEqual(second.data.orders[0].lines.map(line=>line.skuId),orders[1][2].map(line=>line[1]),'page snapshot waits for associated child lines');
  assert.equal((await rpc('page',{direction:'next',connection:first.data.connection})).ok,false);
  await native.evaluate(()=>{document.querySelector('#company').textContent='公司id:654322';});
  assert.equal((await rpc('page',{direction:'previous',connection:second.data.connection})).ok,false);
  await native.evaluate(()=>{document.querySelector('#company').textContent='公司id:654321';});
  assert.equal((await rpc('page',{direction:'previous',connection:second.data.connection})).ok,false);
  const reread=await rpc('read');
  assert.equal(reread.ok,true,reread.error);
  const back=await rpc('page',{direction:'previous',connection:reread.data.connection});
  assert.equal(back.ok,true,back.error);
  assert.equal(await pageClicks(),2,'dual paginators click exactly once on previous');
  assert.equal((await rpc('page',{direction:'next',connection:first.data.connection})).ok,false,'returning to page 1 does not revive its old connection');
  await checkNativeOrderStatus(native,rpc);
  assert.equal((await rpc('save')).ok,false);
  assert.equal((await rpc('push')).ok,false);
  await native.evaluate(()=>{
    const marker=document.querySelectorAll('img[alt="复制商品ID"]')[1];
    marker.alt=marker.title='未识别商品按钮';
  });
  assert.equal((await rpc('read')).code,'DUOHONG_PARSE','a missing product marker cannot hide a line');
  await native.evaluate(()=>{
    const marker=document.querySelector('img[alt="未识别商品按钮"]');
    marker.alt=marker.title='复制商品ID';
  });
  await native.evaluate(()=>{
    document.querySelector('.dropDiv').className='unrecognized-native-child';
  });
  assert.equal((await rpc('read')).code,'DUOHONG_PARSE','unrecognized nested child cannot be parsed through its aggregate wrapper');
  await native.evaluate(()=>{document.querySelector('.unrecognized-native-child').className='dropDiv';});
  await native.evaluate(()=>{
    const [header,items]=document.querySelector('tbody').rows;
    const secondHeader=header.cloneNode(true);
    secondHeader.className='fixture-extra';
    secondHeader.cells[0].innerHTML='<input type="checkbox"><a>TikTok_TEST-3_墨西哥</a> 987654321098765433';
    const secondItems=items.cloneNode(true);
    secondItems.className='fixture-extra';
    header.parentElement.append(secondHeader,secondItems);
  });
  assert.equal((await rpc('read')).code,'DUOHONG_PARSE','a header without its order marker cannot merge its products into the previous order');
  await native.evaluate(()=>document.querySelectorAll('.fixture-extra').forEach(row=>row.remove()));
  await native.evaluate(()=>{
    const login=document.createElement('aside');
    login.id='fixture-login';
    login.setAttribute('aria-modal','true');
    login.innerHTML='<label>重新登录<input type="password"></label>';
    document.body.append(login);
  });
  assert.equal((await rpc('read')).code,'DUOHONG_LOGIN','login overlay hides prior orders even while the old welcome header is visible');
  await native.evaluate(()=>document.querySelector('#fixture-login').remove());
  report.checks.push('trusted sender, original string IDs, no buyer data, real previous/next, account and stale page rejection');

  await app.locator('[data-nav="workbench-orders"]').click();
  await app.getByRole('heading',{name:'订单匹配与推单',exact:true}).waitFor();
  await app.locator('[data-dh="legacy"]').click();
  const read=app.locator('[data-duohong-action="read"]');
  await read.click();
  await app.getByRole('heading',{name:'订单 ' + orders[0][0],exact:true}).waitFor();
  await clickOrderAction(app,'line-photo',{child:1});
  const childImage = app.locator('dialog[open] [data-duohong-photo-view] img');
  assert.match(await childImage.getAttribute('src'),/fixture-artwork-1\.jpeg/);
  await app.locator('[data-photo-close]').first().click();
  await app.waitForFunction(()=>document.activeElement?.matches('[data-duohong-action="line-photo"][data-child="1"]'));
  await clickOrderAction(app,'line-draft',{child:1});
  const dialog=app.locator('dialog[open]:has([data-duohong-panel])');
  await dialog.getByRole('article',{name:'子单 2',exact:true}).waitFor();
  assert.equal(await dialog.locator('.dh-entry-line').count(),1);
  assert.equal(await dialog.locator('[data-entry-field="quantity"]').inputValue(),'2');
  assert.deepEqual(await dialog.locator('.dh-order-notes dd p').allTextContents(),
    first.data.orders[0].notes.map(note => note.text), 'a child draft shows the notes of its parent order');
  await app.keyboard.press('Escape');
  report.checks.push('list opens child 2 original photo and full draft directly, preserving identity, quantity and photo focus');
  await native.evaluate(()=>{document.querySelector('[data-fixture-thumbnail]').style.visibility='hidden';});
  await clickOrderAction(app,'order-draft');
  await dialog.getByText(/iPhone 15 Pro Max/).first().waitFor();
  assert.equal(await dialog.locator('.dh-entry-line').count(),2,'each native nested line appears exactly once');
  // Exercise real Chromium directory handles, storage and traversal. Only the desktop picker is replaced.
  await app.evaluate(async ([flowers,stars])=>{
    const root=await navigator.storage.getDirectory();
    const designs=await root.getDirectoryHandle('designs',{create:true});
    const sub=await designs.getDirectoryHandle('sub',{create:true});
    for(const [folder,name,bytes] of [[designs,'flower.print.JPEG',flowers],[sub,'flower.print.jpg',flowers],[sub,'stars-a.jpeg',stars],[sub,'stars-b.jpeg',stars]]){
      const file=await folder.getFileHandle(name,{create:true});
      const stream=await file.createWritable();
      await stream.write(Uint8Array.from(atob(bytes),character=>character.charCodeAt(0)));
      await stream.close();
    }
    window.showDirectoryPicker=async options=>{
      window.fixturePickerOptions=options;
      return designs;
    };
  },designImages);
  await dialog.getByRole('button',{name:'管理图库范围',exact:true}).click();
  await dialog.getByRole('button',{name:'选择图库目录',exact:true}).click();
  await dialog.getByText('designs',{exact:true}).waitFor();
  assert.equal(await app.evaluate(()=>window.fixturePickerOptions.mode),'read');
  const recursive=dialog.getByRole('checkbox',{name:'包含子文件夹'});
  assert.equal(await recursive.isChecked(),true);
  await recursive.uncheck();
  await dialog.getByRole('button',{name:'同步图库',exact:true}).click();
  await dialog.getByText('已同步 1 张图片。',{exact:true}).waitFor();
  await recursive.check();
  await dialog.getByRole('button',{name:'同步图库',exact:true}).click();
  await dialog.getByText('已同步 4 张图片。',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'返回',exact:true}).click();
  await dialog.getByRole('article',{name:'子单 2',exact:true}).getByText('暂无预览',{exact:true}).waitFor();
  await native.evaluate(()=>{document.querySelector('[data-fixture-thumbnail]').style.visibility='visible';});
  const rotated=await rpc('read');
  assert.equal(rotated.ok,true,'another workbench read can rotate the current connection');
  await native.evaluate(()=>{document.querySelector('#shop-filter').selectedIndex=1;});
  await dialog.getByRole('button',{name:'自动匹配并填入'}).click();
  await dialog.getByRole('alert').filter({hasText:'多鸿订单页已变化'}).waitFor();
  await dialog.getByRole('button',{name:'刷新订单',exact:true}).waitFor();
  assert.equal(await dialog.locator('.dh-entry-candidates').count(),0,'changed filter does not populate any draft');
  await native.evaluate(()=>{document.querySelector('#shop-filter').selectedIndex=0;});
  const cdp=await context.newCDPSession(app);
  await cdp.send('ServiceWorker.enable');
  await cdp.send('ServiceWorker.stopAllWorkers');
  await cdp.detach();
  const stale=await rpc('read',{connection:rotated.data.connection});
  assert.equal(stale.code,'DUOHONG_SCOPE','worker restart drops the original in-memory connection');
  assert.equal((await rpc('page',{connection:rotated.data.connection,direction:'next'})).code,'DUOHONG_SCOPE');
  await app.evaluate(()=>{
    let granted=false;
    FileSystemDirectoryHandle.prototype.queryPermission=async ()=>granted?'granted':'prompt';
    const pick = window.showDirectoryPicker;
    window.showDirectoryPicker=async options=>{
      granted=true;
      return pick(options);
    };
    const decode=window.createImageBitmap;
    const pause=new Promise(resolve=>{window.fixtureResumeMatchingImages=resolve;});
    window.createImageBitmap=async (...args)=>{
      window.fixtureMatchingImagesStarted=true;
      await pause;
      return decode(...args);
    };
  });
  await dialog.getByRole('button',{name:'自动匹配并填入'}).click();
  await app.waitForFunction(()=>window.fixtureMatchingImagesStarted);
  const secondModel=dialog.getByRole('article',{name:'子单 2',exact:true}).locator('[data-entry-field="model"]');
  assert.equal(await secondModel.inputValue(),'三星GALAXYS23FE','the same click fills the model before image matching finishes');
  assert.equal(await secondModel.getAttribute('readonly'),'');
  await app.evaluate(()=>window.fixtureResumeMatchingImages());
  await dialog.getByText(/designs 需重新选择目录/).waitFor({timeout:30000});
  assert.equal(await dialog.locator('[data-entry-field="design"]').first().inputValue(),'');
  await app.evaluate(()=>{
    const read=FileSystemFileHandle.prototype.getFile;
    const pause=new Promise(resolve=>{window.fixtureResumeDesignFiles=resolve;});
    FileSystemFileHandle.prototype.getFile=async function(){
      await pause;
      return read.call(this);
    };
  });
  await dialog.getByRole('button',{name:'管理图库范围',exact:true}).click();
  await dialog.getByRole('button',{name:'选择图库目录',exact:true}).click();
  await dialog.getByText('可读取',{exact:true}).waitFor();
  assert.equal(await dialog.getByText('designs',{exact:true}).count(),1);
  await dialog.getByRole('button',{name:'返回',exact:true}).click();
  await dialog.getByRole('button',{name:'自动匹配并填入'}).click();
  const child2=dialog.getByRole('article',{name:'子单 2',exact:true});
  const peer=child2.locator('[data-kind="recordedMaterials"]').first();
  await peer.waitFor();
  assert.match(await peer.innerText(),/二合一光面菲林壳/);
  assert.equal(await peer.isEnabled(),true,'material references are available before the design directory finishes');
  await app.evaluate(()=>window.fixtureResumeDesignFiles());
  await dialog.getByRole('button',{name:'自动匹配并填入'}).waitFor({timeout:30000});
  assert.match(await dialog.locator('[data-entry-progress]').innerText(),/匹配完成 · 已搜索 4 张/);
  const child1=dialog.getByRole('article',{name:'子单 1',exact:true});
  const value=(row,field)=>row.locator('[data-entry-field="'+field+'"]').inputValue();
  assert.equal(await value(child1,'material'),'二合一光面菲林壳','existing production material wins over image suggestions');
  assert.equal(await value(child2,'material'),'闪钻星星壳');
  assert.equal(await value(child1,'design'),'flower.print','remove only the final image extension');
  assert.equal(await value(child2,'design'),'','same-looking files remain review candidates');
  const secondPhoto=child2.getByRole('button',{name:'预览子单 2 图片',exact:true});
  const viewer=app.locator('dialog.dh-photo-modal[open]');
  const orderStage=viewer.getByRole('region',{name:'订单图预览',exact:true});
  const applyDesign=viewer.getByRole('button',{name:'使用此图',exact:true});
  await secondPhoto.scrollIntoViewIfNeeded();
  const entryBody=dialog.locator('.modal-body');
  const scrollBefore=await entryBody.evaluate(body=>body.scrollTop);
  await secondPhoto.click();
  await viewer.getByRole('heading',{name:'子单 2 · 图片预览',exact:true}).waitFor();
  assert.equal(await orderStage.getByRole('img').getAttribute('src'),origin+'/fixture-artwork-1.jpeg?variant=1');
  assert.equal(await orderStage.getByRole('img').evaluate(image=>getComputedStyle(image).objectFit),'contain');
  await orderStage.hover();
  await app.mouse.wheel(0,-150);
  await app.waitForFunction(()=>document.querySelector('.dh-photo-stage')?.dataset.zoom==='1.25');
  assert.equal(await orderStage.evaluate(stage=>stage.scrollWidth>stage.clientWidth),true);
  assert.equal(await applyDesign.isEnabled(),false);
  const picker=viewer.getByRole('combobox',{name:'对照设计稿',exact:true});
  assert.deepEqual((await picker.locator('option').allTextContents()).slice(1),
    await child2.locator('[data-kind="designs"] span').allTextContents());
  await picker.selectOption({label:'stars-b.jpeg'});
  const designStage=viewer.getByRole('region',{name:'本地设计稿预览',exact:true});
  await designStage.getByRole('img').waitFor();
  await app.waitForFunction(()=>[...document.querySelectorAll('.dh-photo-canvas img')].every(image=>image.complete&&image.naturalWidth>0));
  assert.equal(await applyDesign.isEnabled(),true);
  assert.equal(await value(child2,'design'),'','opening and switching previews do not write the draft');
  assert.equal(await orderStage.getAttribute('data-zoom'),'1.25');
  await app.screenshot({path:path.join(reports,'duohong-entry-photo-preview.png'),animations:'disabled'});
  await app.keyboard.press('Escape');
  await viewer.waitFor({state:'hidden'});
  await app.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='预览子单 2 图片');
  assert.equal(await entryBody.evaluate(body=>body.scrollTop),scrollBefore);
  assert.equal(await value(child2,'design'),'');
  const firstDesign=child2.getByRole('button',{name:'stars-a.jpeg',exact:true});
  assert.equal(await firstDesign.getAttribute('title'),'designs/sub/stars-a.jpeg');
  await firstDesign.click();
  assert.equal(await picker.locator('option:checked').innerText(),'stars-a.jpeg');
  await app.setViewportSize({width:390,height:844});
  assert.equal(await viewer.locator('.modal-body').evaluate(body=>body.scrollWidth<=body.clientWidth+1),true);
  await app.setViewportSize({width:1600,height:1100});
  await applyDesign.click();
  await viewer.waitFor({state:'hidden'});
  assert.equal(await value(child2,'design'),'stars-a');
  assert.equal(await value(child1,'design'),'flower.print','candidate only fills the selected child');
  const secondDesignField=child2.locator('[data-entry-field="design"]');
  await secondDesignField.fill('stars-a.WEBP');
  await secondDesignField.press('Tab');
  assert.equal(await value(child2,'design'),'stars-a','manual entry also drops a supported image extension');
  assert.equal(await value(child2,'quantity'),'2');
  assert.equal(await child2.locator('.dh-thumbnail img').getAttribute('src'),origin+'/fixture-artwork-1.jpeg?variant=1');
  await child2.getByRole('button',{name:'查全部广墨材质',exact:true}).click();
  const search=dialog.getByRole('searchbox',{name:'搜索材质'});
  await search.fill('透明天使眼');
  await dialog.getByRole('button',{name:'透明天使眼',exact:true}).click();
  assert.equal(await value(child2,'material'),'透明天使眼','an unranked catalogue entry can be chosen for this row');
  assert.equal(await value(child1,'material'),'二合一光面菲林壳');
  assert.equal(await native.evaluate(()=>window.fixtureWrites),0);
  await app.screenshot({path:path.join(reports,'duohong-auto-entry-trial.png')});
  await app.setViewportSize({width:390,height:844});
  assert.equal(await dialog.locator('.modal-body').evaluate(body=>body.scrollWidth<=body.clientWidth+1),true);
  await app.setViewportSize({width:1600,height:1100});
  report.checks.push('local recursive folder, independent child images, distinct materials and filenames, ambiguous filename review, zero native writes');
  report.checks.push('child photo fit and wheel zoom, responsive side-by-side design review, Escape preserves draft and scroll, explicit use fills the same child without extension');
  report.checks.push('original material stays intact, same-product reference arrives before the design library, full catalogue correction stays within the child');
  report.checks.push('matching preview recovers after worker restart and token rotation, changed query offers refresh');
  report.checks.push('reselecting a remembered folder preserves its ID and recursive setting, then matching reads its designs');
  report.checks.push('Galaxia model resolved and rendered during the same matching click before images finish');
  assert.equal(await dialog.locator('[data-duohong-action="entry-copy"]').count(),0);
  await child1.locator('[data-entry-field="color"]').fill('核对颜色[0]');
  await app.keyboard.press('Escape');
  const activeOrder=app.locator('article.dh-order').first();
  const secondListChild=activeOrder.locator('[data-order-line]').nth(1);
  const inlineDesign=secondListChild.locator('[data-list-field="design"]');
  await clickOrderAction(app,'line-design',{index:0,child:1});
  await picker.selectOption({label:'stars-b.jpeg'});
  await applyDesign.click();
  await viewer.waitFor({state:'hidden'});
  assert.equal(await inlineDesign.inputValue(),'stars-b');
  assert.equal(await activeOrder.locator('[data-list-field="design"]').first().inputValue(),'flower.print');
  for (const [width,height] of [[1366,768],[1080,540]]) {
    await app.setViewportSize({width,height});
    await app.locator('.dh-scroll').evaluate(list=>list.scrollTop=0);
    await app.screenshot({path:path.join(reports,'duohong-entry-inline-'+manifest.version+'-'+width+'x'+height+'.png')});
  }
  await app.setViewportSize({width:1600,height:1100});
  await inlineDesign.fill('stars-a');
  await inlineDesign.press('Tab');
  await app.reload();
  await app.locator('[data-dh="legacy"]').click();
  await clickOrderAction(app,'order-draft');
  await dialog.getByText('已恢复本次浏览会话核对过的录单字段。',{exact:true}).waitFor();
  assert.equal(await value(child1,'color'),'核对颜色[0]');
  assert.equal(await value(child2,'design'),'stars-a');
  assert.equal(await value(child2,'material'),'透明天使眼');
  assert.equal(await value(child1,'design'),'','unconfirmed automatic results are not saved as operator edits');
  await child2.getByRole('button',{name:'恢复子单 2 原字段',exact:true}).click();
  assert.equal(await value(child2,'design'),'');
  assert.equal(await value(child1,'color'),'核对颜色[0]');
  await app.keyboard.press('Escape');
  await clickOrderAction(app,'order-draft');
  assert.equal(await value(child2,'design'),'','reset also removes saved edits for that line');
  assert.equal(await value(child1,'color'),'核对颜色[0]');
  assert.equal(await native.evaluate(()=>window.fixtureWrites),0);
  report.checks.push('manual edits survive reload; resetting one child removes only that draft; draft fields have no copy controls');
  await app.keyboard.press('Escape');
  await app.locator('[data-duohong-workbench] .wb-toolbar [data-duohong-action="gallery"]').click();
  await dialog.getByText('designs',{exact:true}).waitFor();
  await app.keyboard.press('Escape');
  await app.goto(base+'app.html?view=workbench-orders&gallery=1');
  await dialog.getByText('designs',{exact:true}).waitFor();
  const counters=await app.evaluate(async ()=>{
    const {loadDesignScopes,loadDesignIndex}=await import('./duohong-library.js');
    const [scope]=await loadDesignScopes();
    const cached=await loadDesignIndex(scope.id);
    return {recursive:scope.recursive,entries:cached.images.length,hasFile:'file' in cached.images[0]};
  });
  assert.deepEqual(counters,{recursive:true,entries:4,hasFile:false});
  await app.evaluate(()=>{
    const decode=window.createImageBitmap;
    window.fixtureDesignDecodes=0;
    window.createImageBitmap=(...args)=>{
      window.fixtureDesignDecodes++;
      return decode(...args);
    };
    window.showDirectoryPicker=async ()=>{throw new DOMException('Cancelled','AbortError');};
  });
  await dialog.getByRole('button',{name:'选择图库目录',exact:true}).click();
  await dialog.getByText('designs',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'同步图库',exact:true}).click();
  await dialog.getByText('已同步 4 张图片。',{exact:true}).waitFor();
  assert.equal(await app.evaluate(()=>window.fixtureDesignDecodes),0,'reopened library reuses unchanged descriptors');
  await app.evaluate(async bytes=>{
    const root=await navigator.storage.getDirectory();
    const designs=await root.getDirectoryHandle('designs');
    const sub=await designs.getDirectoryHandle('sub');
    const file=await sub.getFileHandle('new.jpeg',{create:true});
    const stream=await file.createWritable();
    await stream.write(Uint8Array.from(atob(bytes),character=>character.charCodeAt(0)));
    await stream.close();
  },designImages[0]);
  await dialog.getByRole('button',{name:'同步图库',exact:true}).click();
  await dialog.getByText('已同步 5 张图片。',{exact:true}).waitFor();
  assert.equal(await app.evaluate(()=>window.fixtureDesignDecodes),1,'only a newly added design is decoded');
  await dialog.locator('[data-library-drop]').evaluate((node,bytes)=>{
    const data=Uint8Array.from(atob(bytes),c=>c.charCodeAt(0));
    const child={isFile:true,name:'print.jpg',fullPath:'/临时设计稿/子目录/print.jpg',file:resolve=>resolve(new File([data],'print.jpg',{type:'image/jpeg'}))};
    const folder=(name,items)=>({isDirectory:true,name,createReader(){const entries=[...items];return {readEntries(resolve){resolve(entries.splice(0,1));}};}});
    const root=folder('临时设计稿',[folder('子目录',[child])]);
    const event=new Event('drop',{bubbles:true,cancelable:true});
    Object.defineProperty(event,'dataTransfer',{value:{items:[{webkitGetAsEntry:()=>root}]}});
    node.dispatchEvent(event);
  },designImages[1]);
  await dialog.getByText('本页目录 · 临时设计稿',{exact:true}).waitFor();
  await dialog.getByRole('button',{name:'同步图库',exact:true}).click();
  await dialog.getByText('已同步 6 张图片。',{exact:true}).waitFor();
  report.checks.push('read-only directory picker, recursive toggle, cancel keeps scope, restart restores scope, incremental local index');
  await app.keyboard.press('Escape');
  await app.locator('[data-duohong-action="next"]').click();
  await app.getByRole('heading',{name:'订单 ' + orders[1][0],exact:true}).waitFor();
  assert.equal(await pageClicks(),3);
  await app.locator('[data-duohong-action="previous"]').click();
  await app.getByRole('heading',{name:'订单 ' + orders[0][0],exact:true}).waitFor();
  assert.equal(await pageClicks(),4);
  await app.screenshot({path:path.join(reports,'duohong-orders-readonly.png')});
  for(const [width,height] of [[1024,768],[390,844]]){
    await app.setViewportSize({width,height});
    assert.ok(await app.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  }
  const beforeHide=await rpc('read');
  assert.equal(beforeHide.ok,true,beforeHide.error);
  await native.evaluate(()=>{document.querySelector('#shop-filter').selectedIndex=1;});
  assert.equal((await rpc('read',{connection:beforeHide.data.connection})).code,'DUOHONG_SCOPE');
  await native.evaluate(()=>{document.querySelector('#shop-filter').selectedIndex=0;});
  const beforeStatus=await rpc('read');
  assert.equal(beforeStatus.ok,true,beforeStatus.error);
  const setStatus=label=>native.evaluate(label=>{
    for(const tab of document.querySelectorAll('#orderV2 .statusTab > label')){
      tab.classList.toggle('active',tab.firstElementChild.firstChild.textContent.trim()===label);
    }
  },label);
  await setStatus('待推送云仓');
  assert.equal((await rpc('read',{connection:beforeStatus.data.connection})).code,'DUOHONG_SCOPE');
  const warehouse=await rpc('read');
  assert.equal(warehouse.ok,true,warehouse.error);
  assert.equal(warehouse.data.status,'待推送云仓');
  await setStatus('待审核');
  const aligned=await rpc('read');
  assert.equal(aligned.ok,true,aligned.error);
  const setLowerActive=page=>native.evaluate(page=>{
    const lower=document.querySelectorAll('#orderV2 .el-pager')[1];
    for(const number of lower.children)number.classList.toggle('active',Number(number.textContent)===page);
  },page);
  await setLowerActive(2);
  assert.equal((await rpc('read')).code,'DUOHONG_BUSY','synchronized native paginators are required for a snapshot');
  assert.equal((await rpc('page',{direction:'next',connection:aligned.data.connection})).ok,false);
  assert.equal(await pageClicks(),4,'contradictory page numbers prevent either button from being clicked');
  await setLowerActive(1);
  const beforeHiddenPage=await rpc('read');
  assert.equal(beforeHiddenPage.ok,true,beforeHiddenPage.error);
  const setNextVisibility=visibility=>native.evaluate(value=>{
    document.querySelector('.btn-next').style.visibility=value;
  },visibility);
  await setNextVisibility('hidden');
  assert.equal((await rpc('page',{direction:'next',connection:beforeHiddenPage.data.connection})).ok,false);
  await setNextVisibility('');
  const nativeBefore=await rpc('read');
  assert.equal(nativeBefore.ok,true,nativeBefore.error);
  await native.evaluate(()=>{
    const next=document.querySelector('.btn-next');
    const form=document.createElement('form');
    form.addEventListener('submit',event=>{event.preventDefault();window.fixtureWrites++;});
    const submit=document.createElement('button');
    submit.className='btn-next';
    submit.setAttribute('aria-label','下一页');
    submit.textContent='下一页';
    next.replaceWith(form);
    form.append(submit);
  });
  assert.equal((await rpc('page',{direction:'next',connection:nativeBefore.data.connection})).ok,false);
  report.writes=await native.evaluate(()=>window.fixtureWrites);
  report.pageChanges=await pageClicks();
  assert.equal(report.writes,0);
  assert.equal(report.pageChanges,4);
  await checkListDrafts(app,native,reports);
  report.checks.push('six inline entry fields, list and full-draft edits agree, per-child manual values survive rerun and reload, one-click material correction and undo, batch-only advance and responsive list');
  assert.deepEqual(report.errors,[]);
  report.checks.push('installed UI, preview, gallery entry, one click per hop across mirrored native paginators, disagreement and unsafe controls rejected, narrow layout, zero writes');
  report.passed=true;
}catch(error){
  report.error=error.stack;
  throw error;
}finally{
  await context?.close();
  await fs.writeFile(path.join(reports,'duohong-orders-smoke.json'),JSON.stringify(report,null,2));
}
console.log(JSON.stringify(report));
