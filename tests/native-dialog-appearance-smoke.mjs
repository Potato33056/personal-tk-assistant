import assert from 'node:assert/strict';
import path from 'node:path';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';

const origin='http://127.0.0.1:4414';
const files=new Set(['ui-theme.css','ui-appearance.js','native-dialog-style.js','design-directory.html','design-directory.js']);
const browser=await chromium.launch({executablePath:testChromeExecutable(path.resolve('reports')),headless:true});
try {
  const context=await browser.newContext({colorScheme:'dark'});
  const rejected=[], errors=[];
  await context.route('**/*',route=>{
    const url=new URL(route.request().url()),file=url.pathname.slice(1);
    if(url.origin===origin){
      if(file==='duohong-library.js')return route.fulfill({contentType:'text/javascript',body:
        'export async function chooseDesignDirectory(){throw new DOMException("cancelled","AbortError")}'});
      if(file==='fixture')return route.fulfill({contentType:'text/html',body:
        '<!doctype html><meta charset="utf-8"><style>body{margin:0}#merchant{color:#654321;background:#abccee}</style><dialog id="merchant">宿主弹窗</dialog><div id="stage"></div>'});
      if(files.has(file))return route.fulfill({path:path.resolve('src',file)});
    }
    rejected.push(url.href);
    return route.abort();
  });
  for(const shadow of [true,false]){
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(origin+'/fixture');
    const snapshots=await page.evaluate(async shadow=>{
      const {createUiAppearance}=await import('/ui-appearance.js');
      const {nativeDialogCSS,nativeDialogLayout}=await import('/native-dialog-style.js');
      const root=shadow?document.querySelector('#stage').attachShadow({mode:'open'}):document.body;
      const target=shadow?root:document.documentElement;
      const merchant=document.querySelector('#merchant');
      const outside=()=>[getComputedStyle(merchant).backgroundColor,getComputedStyle(merchant).color,
        document.documentElement.dataset.xgTheme,getComputedStyle(document.body).colorScheme];
      const before=outside();
      const appearance=createUiAppearance({root:target,external:true});
      const style=document.createElement('style');
      style.textContent=(await (await fetch('/ui-theme.css')).text())+nativeDialogCSS;
      const dialog=document.createElement('dialog');
      dialog.innerHTML='<form><h3>采集设置</h3><label>目标件数<input autofocus value="12"></label><label><input type="checkbox" checked>保留选择</label><p class="native-dialog-warning">等待核验</p><textarea disabled></textarea><footer><button type="submit">确认</button></footer></form>';
      const input=dialog.querySelector('input');
      let submissions=0;
      dialog.querySelector('form').addEventListener('submit',event=>{event.preventDefault();submissions++;});
      nativeDialogLayout(dialog,{form:true});
      root.append(style,dialog);
      dialog.showModal();
      input.setSelectionRange(0,1);
      const read=()=>{
        const css=selector=>getComputedStyle(selector?dialog.querySelector(selector):dialog);
        return {outside:outside(),surface:css().backgroundColor,ink:css().color,scheme:css().colorScheme,
          field:css('input').backgroundColor,warning:css('p').backgroundColor,disabled:css('textarea').backgroundColor,
          primary:css('button').backgroundColor,height:css('button').height,padding:css('.native-dialog-body').paddingTop,
          preserved:input===dialog.querySelector('input')&&input.form===dialog.querySelector('form')&&
            dialog.getRootNode().activeElement===input&&input.value==='12'&&input.selectionEnd===1&&
            dialog.querySelector('[type=checkbox]').checked&&submissions===0};
      };
      const light=read();
      appearance.sync({theme:'system',density:'compact'});
      const dark=read();
      appearance.sync({theme:'light',density:'standard'});
      const restored=read();
      appearance.sync({theme:'system',density:'compact'});
      return {before,light,dark,restored};
    },shadow);
    const {before,light,dark,restored}=snapshots;
    if(shadow){
      assert.deepEqual(light.outside,before);
      assert.deepEqual(dark.outside,before);
    }
    assert.ok(light.preserved&&dark.preserved);
    assert.deepEqual(restored,light);
    assert.deepEqual([light.scheme,light.surface,light.ink,light.height,light.padding],
      ['light','rgb(255, 255, 255)','rgb(23, 36, 59)','36px','20px']);
    assert.deepEqual([dark.scheme,dark.surface,dark.ink,dark.height,dark.padding],
      ['dark','rgb(23, 36, 58)','rgb(234, 240, 250)','32px','16px']);
    assert.deepEqual([dark.field,dark.warning,dark.disabled,dark.primary],
      [dark.surface,'rgb(71, 55, 38)','rgb(14, 23, 38)','rgb(53, 102, 206)']);
    await page.setViewportSize({width:320,height:480});
    const dialog=page.locator('dialog.tk-native-dialog');
    assert.equal(await dialog.evaluate(node=>getComputedStyle(node).colorScheme),'dark');
    assert.equal(await dialog.locator('button').evaluate(node=>node.getBoundingClientRect().height>=44),true);
    assert.ok(await dialog.evaluate(node=>node.getBoundingClientRect().right<=innerWidth&&node.getBoundingClientRect().bottom<=innerHeight));
    await page.emulateMedia({colorScheme:'light'});
    await page.waitForFunction(shadow=>{
      const root=shadow?document.querySelector('#stage').shadowRoot:document;
      return getComputedStyle(root.querySelector('dialog.tk-native-dialog')).colorScheme==='light';
    },shadow);
    assert.equal(await dialog.evaluate(node=>getComputedStyle(node).backgroundColor),light.surface);
    await page.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    await page.close();
  }
  const directory=await context.newPage();
  directory.on('pageerror',error=>errors.push(error.message));
  await directory.goto(origin+'/design-directory.html');
  const picker=directory.getByRole('button',{name:'选择文件夹'});
  await picker.click();
  await directory.getByText('已取消，可重新选择。').waitFor();
  assert.equal(await picker.isEnabled(),true);
  for(const width of [520,390,320]){
    await directory.setViewportSize({width,height:280});
    for(const theme of ['light','dark'])for(const density of ['standard','compact']){
      const layout=await picker.evaluate((button,{theme,density})=>{
        Object.assign(document.documentElement.dataset,{xgTheme:theme,xgDensity:density});
        const rect=button.getBoundingClientRect();
        return [getComputedStyle(button.closest('main')).backgroundColor,document.documentElement.scrollWidth<=innerWidth,
          rect.height>=44,rect.bottom<=innerHeight,document.querySelector('[role=status]').textContent];
      },{theme,density});
      assert.deepEqual(layout,[theme==='light'?'rgb(255, 255, 255)':'rgb(23, 36, 58)',true,true,true,'已取消，可重新选择。']);
    }
  }
  await directory.close();
  assert.deepEqual(errors,[]);
  assert.deepEqual(rejected,[]);
  console.log('Native dialog appearance passed in shadow and standalone roots, no external requests.');
}finally{
  await browser.close();
}
