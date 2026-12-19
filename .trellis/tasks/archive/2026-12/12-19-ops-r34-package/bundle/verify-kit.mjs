import assert from 'node:assert/strict';
import {mkdtemp,readFile,cp,writeFile,stat} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {setTimeout as wait} from 'node:timers/promises';
import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';
import {operationsShopKey} from './combined/src/operations-model.js';
const here=fileURLToPath(new URL('.',import.meta.url));
const root=await mkdtemp(join(here,'qa-'));
const src=join(here,'service-final','XG34-Service');
const cwd=join(root,'测试服务');
await cp(src,cwd,{recursive:true});
assert.ok(!(await stat(join(cwd,'data')).catch(()=>null)));
const pass=randomUUID();
const shop={name:'本机模拟甲店',bindingKey:'9007199254740994123SG',sellerId:'9007199254740993234',region:'SG',origin:'https://seller-sg.tiktok.com'};
const addon=join(root,'ext');
await cp(join(here,'combined','dist'),addon,{recursive:true});
const path=join(addon,'manifest.json');
const m=JSON.parse(await readFile(path,'utf8'));
assert.equal(m.version,'0.2.118.34');
const local='http://127.0.0.1/*';
assert.ok(m.optional_host_permissions.includes(local));
m.host_permissions=[local];
m.optional_host_permissions=m.optional_host_permissions.filter(k=>k!==local);
await writeFile(path,JSON.stringify(m));
async function browser(origin,account,mode){
  const ctx=await chromium.launchPersistentContext(join(root,'browser-'+mode),{executablePath:testChromeExecutable(join(here,'..')),headless:true,
    ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+addon,'--load-extension='+addon,'--enable-unsafe-extension-debugging','--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']});
  try{
    ctx.setDefaultTimeout(20000);
    const worker=ctx.serviceWorkers()[0]??await ctx.waitForEvent('serviceworker');
    const errors=[];
    await ctx.route(/^https?:/,route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const ext=await ctx.newPage();
    ext.on('pageerror',e=>errors.push(e.message.slice(0,120)));
    const app='chrome-extension://'+new URL(worker.url()).host+'/app.html?view=';
    await ext.goto(app+'account');
    const send=msg=>ext.evaluate(body=>chrome.runtime.sendMessage(body),msg);
    const result=await send({type:'OPERATIONS_LOGIN',origin,...account,onlyWhenSignedOut:true});
    assert.ok(result.ok,result.error);
    assert.equal(result.data.username,account.username);
    const summary=await send({type:'OPERATIONS_OVERVIEW',accountOrigin:origin,accountUsername:account.username});
    assert.ok(summary.ok,summary.error);
    const web=await ctx.newPage();
    web.on('pageerror',e=>errors.push(e.message.slice(0,160)));
    const res=await ctx.request.post(origin+'/api/v1/login',{headers:{Origin:origin},data:account});
    assert.equal(res.status(),200);
    await web.goto(origin+'/tk');
    await web.locator('body').getByText('数据大盘',{exact:true}).first().waitFor();
    const links=await web.locator('a[href^="/tk"]').evaluateAll(nodes=>[...new Set(nodes.map(a=>a.getAttribute('href').split('?')[0]))]);
    const pages=['/tk','/tk/shops','/tk/health','/tk/violations','/tk/products','/tk/deposits','/tk/funds','/tk/selection','/tk/ads','/tk/ads/publish'];
    for(const url of pages){
      const response=await web.goto(origin+url);
      assert.equal(response.status(),200,url);
      await web.locator('#workspace').waitFor();
      await web.waitForFunction(()=>document.querySelector('#workspace')?.innerText.trim().length>30);
      assert.doesNotMatch(await web.locator('#workspace').innerText(),/加载失败|无法加载|HTTP 500/);
    }
    await web.goto(origin+'/tk/products');
    await web.locator('#workspace').getByText('侵权商品',{exact:true}).first().waitFor();
    await web.screenshot({path:join(here,mode+'-web.png')});
    assert.deepEqual(errors,[]);
    console.log(mode,'MV3 login + website, direct pages',pages.length,'links',links.length);
  }finally{await ctx.close();}
}
async function exercise(mode){
  const demo=mode==='demo',port=demo?18457:18456;
  const origin='http://127.0.0.1:'+port;
  const cmd=demo?'查看模拟店.cmd':'启动本机运营中心.cmd';
  const child=spawn(process.env.ComSpec,['/d','/c',cmd],{cwd,windowsHide:true,stdio:'pipe'});
  let output='',stderr='',input=false,code=null;
  child.stdout.setEncoding('utf8').on('data',v=>output+=v);
  child.stderr.setEncoding('utf8').on('data',v=>stderr+=v);
  const end=once(child,'exit').then(([c])=>code=c);
  try{
    for(let i=0;i<1000;i++){
      if(output.includes('请为本机账号')&&!input){
        assert.equal(mode,'fresh');
        input=true;child.stdin.write(pass+'\r\n');
      }
      if((demo?output.includes('本次密码')&&output.includes('按回车'):output.includes('保持本窗口开启')))break;
      if(code!==null||stderr.length)throw Error('Service failed '+stderr.slice(0,240));
      await wait(100);
    }
    assert.ok(output.includes(origin+'/tk'),mode+' start URL');
    assert.ok(!output.includes(pass));
    const account=demo?{username:'xinggui-local',password:output.match(/本次密码\s+([\w-]+)/)?.[1]}:{username:'xinggui',password:pass};
    assert.ok(account.password);
    const post=async(route,body,headers={})=>{
      const r=await fetch(origin+'/api/v1/'+route,{method:'POST',headers:{'Content-Type':'application/json',origin,...headers},body:JSON.stringify(body)});
      assert.equal(r.status,200,route+' '+r.status);
      return r;
    };
    const check=await (await fetch(origin+'/api/health')).json();
    assert.ok(check.ok);assert.equal(!!check.fixtures,demo);
    const session=await post('login',account);
    const cookie=session.headers.get('set-cookie').split(';')[0];
    const overview=async()=> (await fetch(origin+'/api/v1/overview',{headers:{cookie}})).json();
    const data=await overview();
    assert.ok(Array.isArray(data.shops));
    const device=await (await post('device/login',{...account,browserId:randomUUID()})).json();
    const headers={authorization:'Bearer '+device.credential};
    assert.ok(device.credential);
    if(demo){
      assert.ok(data.shops.length>0&&data.advertisingSample&&data.selectionSample&&data.publishingSample);
      const denied=await fetch(origin+'/api/v1/device/shops/bind',{method:'POST',headers:{...headers,'Content-Type':'application/json'},body:JSON.stringify({shop})});
      assert.equal(denied.status,403);
    }else{
      if(mode==='fresh'){
        assert.equal(data.shops.length,0);
        await post('device/shops/bind',{shop},headers);
      }else assert.equal(data.shops.length,1);
      const status=await (await post('device/shops/status',{shop,ownCheck:true},headers)).json();
      assert.ok(status.bound);
      const payload={key:operationsShopKey(shop),bindingKey:shop.bindingKey,revision:status.checkRevision,requestId:randomUUID(),checkedAt:Date.now(),
        productId:'9234567890123456789',signature:'0'.repeat(64),score:85,titleHit:true,imageHit:false};
      const saved=await (await post('device/products/own-check',payload,headers)).json();
      assert.ok(saved.saved&&!saved.matched);
      assert.equal((await overview()).shops.length,1);
    }
    console.log(mode,'CLI, login, shops',data.shops.length,'verified');
    if(mode!=='fresh')await browser(origin,account,mode);
  }finally{
    if(code===null)child.stdin.end('\r\n');
    await Promise.race([end,wait(20000,0,{ref:false}).then(()=>{throw Error('stop timeout')})]);
    assert.equal(code,0,stderr.slice(0,650));
  }
}
for(const mode of ['fresh','restart','demo'])await exercise(mode);
console.log('PASS both packaged CMD launchers and shutdown, clean local db, simulated binding and AI receipt, restart, 2 separate profiles and demo isolation');
