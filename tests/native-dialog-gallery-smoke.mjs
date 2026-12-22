import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const origin='http://127.0.0.1:4414',files=new Set(await fs.readdir('src'));
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
const report={realNetworkRequests:0,realStore:false,realAI:false,realERP:false,checks:[],screenshots:[]};
const cover='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#e4edf8"/><rect x="100" y="38" width="120" height="120" rx="12" fill="#80a1d6"/></svg>');
const viewports=process.env.TK_NATIVE_DIALOG_VIEWPORTS?JSON.parse(process.env.TK_NATIVE_DIALOG_VIEWPORTS):[
  {width:1440,height:900},{width:390,height:600},{width:320,height:568},{width:844,height:390}
];
const hasTouch=process.env.TK_NATIVE_DIALOG_TOUCH==='1';
const themeCss=await fs.readFile('src/ui-theme.css','utf8');
try{
  const context=await browser.newContext({hasTouch});
  await context.route('**/*',route=>{
    const url=new URL(route.request().url());if(url.origin!==origin){report.realNetworkRequests++;return route.abort();}
    if(url.pathname==='/fixture.html')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#edf2f8;font:14px system-ui}main{padding:18px}</style><main></main><div id="surface"></div>'});
    const file=url.pathname.slice(1);return files.has(file)?route.fulfill({path:path.resolve('src',file)}):route.fulfill({status:404});
  });
  for(const viewport of viewports){
    const page=await context.newPage(),errors=[];await page.setViewportSize(viewport);page.on('pageerror',error=>errors.push(error.message));
    for(const name of ['product-settings','product-prompt','product-no-traffic','opportunity-settings','flash-end','ranking-choice','ranking-login','video-select','affiliate']){
      await page.goto(origin+'/fixture.html');
      await page.evaluate(async({name,cover})=>{
        const shadow=document.querySelector('#surface').attachShadow({mode:'open'});
        shadow.innerHTML='<style>:host{color-scheme:dark;color:#fff}button,input,select,textarea{background:#141b2b;color:#fff}</style><div id="tool"></div>';
        const host=shadow.querySelector('#tool'),context={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'};
        self.visualCalls=[];
        if(name.startsWith('product-')){
          const module=await import('/native-product-tools.js');let config=module.cleanNativeProductConfig({showAiTitle:true,isAiTitle:true,enableCustomPrompt:true,customPrompt:'保留原标题语言，保留商品规格和真实属性。'});
          self.visualController=module.mountNativeProductTools(host,{bridge:{
            getState:async()=>({context,config,titleRegion:'TH',filter:{}}),
            selection:async()=>({context,status:'ready',products:[],selectedProductIds:[]}),
            savePreferences:async patch=>{self.visualCalls.push(patch);config={...config,...patch.config};return {context,config};},
            metrics:async()=>({context,stats:[]})
          }});
        }else if(name==='opportunity-settings'){
          const module=await import('/native-opportunity-tools.js');self.visualController=await module.mountNativeOpportunityTools(host,{
            request:async options=>{self.visualCalls.push(options);return {context,config:module.NATIVE_OPPORTUNITY_DEFAULTS};}
          });
        }else if(name==='flash-end'){
          const module=await import('/flash-sale-end.js');self.visualController=module.mountFlashSaleEnd(host,{bridge:{getPending:async()=>({context,pending:null,keyword:'星轨秒杀'}),list:async()=>{throw new Error('visual preview must not list real activities');}}});
        }else if(name.startsWith('ranking-')){
          const module=await import('/product-ranking-tools.js');self.visualController=module.mountProductRankingTools(host,{bridge:{
            getState:async()=>({context,capture:{kind:'overall',timeRange:'近30天'},range:{start:1,end:20}}),savePreferences:async value=>self.visualCalls.push(value),
            fetch:async()=>({context,items:[{productId:'1737519993283206281',rank:1,productName:'Actual ranking fixture',imageUrl:cover,productUrl:'https://www.tiktok.com/view/product/1737519993283206281'}]}),
            collect:async()=>{throw Object.assign(new Error('fixture ERP not logged in'),{requestNotSent:true,code:'miaoshou-login'});}
          }});
        }else if(name==='video-select'){
          const module=await import('/video-download-tools.js'),videos=Array.from({length:30},(_,index)=>({itemId:String(7497000000000000001n+BigInt(index)),coverUrl:cover,vv:100+index,likeCnt:10,playUrl:'https://fixture.invalid/not-requested.mp4'}));
          self.visualController=module.mountVideoDownloadTools(host,{request:async options=>{self.visualCalls.push(options);return {video:videos[0],videos,total:30};}});
        }else{
          const module=await import('/affiliate-workspace.js');self.visualController=module.mountAffiliateWorkspace(host,{readIdentity:async()=>({shopRegion:'TH',shopId:context.sellerId,sellerKey:context.sellerId+'TH'})});
        }
      },{name,cover});
      if(name==='product-settings')await page.locator('[data-native-action="settings"]').click();
      if(name==='product-prompt')await page.locator('[data-native-action="prompt"]').click();
      if(name==='product-no-traffic'){await page.locator('[data-native-action="cleanup"]').click();assert.equal(await page.locator('dialog[open]').evaluate(node=>node.getRootNode().activeElement?.hasAttribute('autofocus')),true);await page.locator('[data-native-detail]').check();}
      if(name==='opportunity-settings')await page.locator('[data-native-op-action="settings"]').click();
      if(name==='flash-end')await page.getByRole('button',{name:'批量结束秒杀活动（未开始状态）',exact:true}).click();
      if(name.startsWith('ranking-')){await page.locator('[data-ranking-action="collect"]').click();if(name==='ranking-login')await page.locator('[data-ranking-action="start"]').click();}
      if(name==='video-select')await page.locator('[data-video-action="select"]').click();
      if(name==='affiliate')await page.locator('[data-affiliate-open]').click();
      const dialog=page.locator('dialog[open]');await dialog.waitFor();
      if(name==='ranking-login')await page.getByRole('dialog',{name:'请先登录妙手ERP',exact:true}).waitFor();
      const info=await dialog.evaluate(node=>{
        const body=node.querySelector('.native-dialog-body'),head=node.querySelector('.native-dialog-head'),foot=node.querySelector('.native-dialog-foot'),box=node.getBoundingClientRect();
        const active=node.getRootNode().activeElement;
        return {background:getComputedStyle(node).backgroundColor,color:getComputedStyle(node).color,x:box.x,right:box.right,top:box.top,bottom:box.bottom,
          bodyCount:node.querySelectorAll('.native-dialog-body').length,bodyOverflow:getComputedStyle(body).overflowY,
          headBottom:head.getBoundingClientRect().bottom,bodyTop:body.getBoundingClientRect().top,bodyBottom:body.getBoundingClientRect().bottom,
          footerTop:foot?.getBoundingClientRect().top,footerBottom:foot?.getBoundingClientRect().bottom,
          active:active?.outerHTML,autofocus:active?.hasAttribute('autofocus')};
      });
      assert.equal(info.background,'rgb(255, 255, 255)');assert.equal(info.color,'rgb(23, 46, 82)');assert.equal(info.bodyCount,1);assert.equal(info.bodyOverflow,'auto');
      assert.ok(info.x>=-1&&info.right<=viewport.width+1&&info.top>=-1&&info.bottom<=viewport.height+1,JSON.stringify({name,viewport,info}));
      assert.ok(info.headBottom<=info.bodyTop+1);if(info.footerTop!==undefined){assert.ok(info.bodyBottom<=info.footerTop+1);assert.ok(info.footerBottom<=info.bottom+1);}
      assert.ok(info.bodyBottom-info.bodyTop>=20,'short viewports must retain a usable scroll body');
      if((viewport.width<720||hasTouch)&&name!=='affiliate')assert.ok(await dialog.locator('.native-dialog-head button,.native-dialog-foot button').evaluateAll(buttons=>buttons.every(button=>button.getBoundingClientRect().height>=44)),'narrow or touch dialog close and footer controls retain 44px touch targets');
      if(!['affiliate','product-no-traffic'].includes(name))assert.equal(info.autofocus,true,'original initial control must retain focus instead of a newly added header X: '+name);
      const before=await dialog.locator('.native-dialog-head').boundingBox();await dialog.locator('.native-dialog-body').evaluate(body=>body.scrollTop=body.scrollHeight);
      assert.deepEqual(await dialog.locator('.native-dialog-head').boundingBox(),before);
      const screenshot='native-gallery-'+name+'-'+viewport.width+'.png';await page.screenshot({path:path.join('reports',screenshot)});report.screenshots.push(screenshot);
      // Exercise the actual open dialogs, including any per-module CSS after the shared rules.
      const themed=await dialog.evaluate((node,css)=>{
        const root=node.getRootNode(),style=document.createElement('style'),focus=root.activeElement;
        style.textContent=css;root.prepend(style);
        return ['light','dark'].map(theme=>{
          root.host.dataset.xgTheme=theme;
          root.host.dataset.xgDensity=theme==='dark'?'compact':'standard';
          const body=node.querySelector('.native-dialog-body'),rect=node.getBoundingClientRect();
          return [getComputedStyle(node).backgroundColor,getComputedStyle(node).color,
            getComputedStyle(node.querySelector('.native-dialog-head')).backgroundColor,
            rect.x>=-1&&rect.right<=innerWidth+1&&rect.bottom<=innerHeight+1,
            root.activeElement===focus,body.clientHeight>=20,document.documentElement.dataset.xgTheme??''];
        });
      },themeCss);
      assert.deepEqual(themed,[
        ['rgb(255, 255, 255)','rgb(23, 36, 59)','rgb(255, 255, 255)',true,true,true,''],
        ['rgb(23, 36, 58)','rgb(234, 240, 250)','rgb(23, 36, 58)',true,true,true,'']
      ],name+' '+viewport.width);
      if(name==='product-prompt'){await page.locator('[data-native-prompt]').fill('Actual unchanged save selector');await page.locator('[data-native-action="save-prompt"]').click();assert.ok(await page.evaluate(()=>self.visualCalls.some(call=>call.config?.customPrompt==='Actual unchanged save selector')));}
      else if(name==='opportunity-settings'){await page.locator('[data-native-op-setting="count"]').fill('7');await page.locator('[data-native-op-setting="count"]').dispatchEvent('change');await page.locator('[data-native-op-action="save-settings"]').click();assert.ok(await page.evaluate(()=>self.visualCalls.some(call=>call.action==='save'&&call.config.count===7)));}
      else if(name==='video-select'){await page.locator('[data-select-video]').first().check();assert.equal(await page.locator('[data-select-count]').textContent(),'已选 1 个');await page.locator('[data-select-close]').click();}
      else if(name==='affiliate')await page.locator('[data-affiliate-collapse]').click();
      else await page.keyboard.press('Escape');
      assert.equal(await page.locator('dialog[open]').count(),0);await page.evaluate(()=>self.visualController.destroy?.()??self.visualController.dispose?.());
      report.checks.push(name+' '+viewport.width+': fallback, light and dark Shadow DOM, one scroll body, pinned original actions, viewport/focus/cancel preserved');
    }
    assert.deepEqual(errors,[]);await page.close();
  }
  assert.equal(report.realNetworkRequests,0);await fs.writeFile('reports/native-dialog-gallery-check.json',JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks.length,realNetworkRequests:0,report:'reports/native-dialog-gallery-check.json'}));
}finally{await browser.close();}
