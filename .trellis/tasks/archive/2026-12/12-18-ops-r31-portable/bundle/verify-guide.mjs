import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';

const here=fileURLToPath(new URL('.',import.meta.url));
const tag=process.argv[2];
assert.match(tag,/^[a-z0-9-]+$/);
const dir=path.join(here,tag,'check/Xinggui');
const {chromium}=await import(pathToFileURL(path.join(dir,'程序/node_modules/playwright-core/index.mjs')));
const url=pathToFileURL(path.join(dir,'旧订单三步图解.html')).href;
const browser=await chromium.launch({executablePath:path.join(dir,'程序/chrome-win64/chrome.exe'),
  headless:true,args:['--disable-background-networking','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
  const errors=[];
  const page=await browser.newPage();
  page.on('pageerror',error=>errors.push(error.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text())});
  await page.route(/^https?:/,r=>{errors.push('External');return r.abort()});
  for (const [width,colorScheme] of [[1440,'light'],[1366,'dark'],[820,'light'],[390,'light'],[320,'dark']]){
    await page.setViewportSize({width,height:860});
    await page.emulateMedia({colorScheme});
    await page.goto(url);
    for(const [i,name] of ['match','check','fill'].entries()){
      const box=page.locator('article:visible');
      const shot=box.locator('img');
      assert.equal(await box.count(),1);
      assert.equal(await box.getAttribute('class'),name);
      assert.equal(await shot.evaluate(image=>image.naturalWidth),1560);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const img=await shot.boundingBox(),mark=await box.locator('.mark').boundingBox();
      const x=img.x+1467/1560*img.width,y=img.y+(i===2?370:358)/1000*img.height;
      assert.ok(x>=mark.x && x<mark.x+mark.width && y>=mark.y && y<mark.y+mark.height);
      if(!i&&[1440,390,320].includes(width))await page.screenshot({path:path.join(here,tag,'guide-'+width+'.png'),fullPage:true});
      if(i===2)await box.locator('.next').press('Enter');
      else await box.locator('.mark').click();
    }
    await page.locator('.match').waitFor();
    await page.locator('nav a').nth(2).click();
    await page.locator('.fill').waitFor();
    assert.deepEqual(errors,[]);
    console.log('OK',width,colorScheme,'three steps, target centres, keyboard, nav.');
  }
}finally{await browser.close();}
