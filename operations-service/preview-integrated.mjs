// Portable, isolated mock kit. This is neither a migration nor a general server.
import {createServer} from 'node:http';
import {execFile} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {lstat,mkdir,readFile,realpath,writeFile} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {PGlite} from '@electric-sql/pglite';
import {createOperationsService,lockDatabaseDirectory,passwordHash} from './server.mjs';
import {previewShopPlan} from './preview-shops.mjs';
import {previewPictures,seedPreviewCatalog} from './preview-catalog.mjs';

const host='127.0.0.1',port=18450;
const webOrigin='http://'+host+':'+port;
const username='xinggui-local';
const signature='xinggui-ops-isolated-preview-v1\n';
const databaseName='本机模拟数据';
const deviceRoutes=new Set(['login','handoff','logout','overview','health','product-flags','shops/status',
  'shops/ignore','shops/unbind','shops/unbind-receipt','products/risks','selection/list','selection/sources','selection/favorite']
  .map(s=>'/api/v1/device/'+s));
const guardMessage='本机整合包仅供模拟店使用，不能绑定或同步商家数据。';
const unknown='本机模拟数据目录无法核对。已停止启动，请保留原目录并将整包解压到另一新目录。';

function serve(getService,req,res){
  function deny(status,error){
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
    res.end(JSON.stringify({error}));
  }
  const service=getService();
  if(req.headers.host!==host+':'+port)return deny(421,'请使用本机启动窗口显示的地址。');
  if(!service)return deny(503,'本机服务准备中，请稍后刷新。');
  let url;
  try{url=new URL(req.url,webOrigin);}catch{return deny(400,'地址无效。');}
  if(url.origin!==webOrigin||!req.url.startsWith('/')||req.url.startsWith('//'))return deny(400,'地址无效。');
  if(url.pathname.startsWith('/api/v1/device/')&&!deviceRoutes.has(url.pathname))return deny(403,guardMessage);
  service.emit('request',req,res);
}

async function directoryForKit(base){
  const root=await realpath(base);
  const dir=join(root,databaseName);
  const marker=join(dir,'preview.txt');
  const data=join(dir,'store');
  let first=true;
  try{await mkdir(dir);}
  catch(error){
    if(error.code!=='EEXIST')throw error;
    first=false;
    try{
      for(const file of [dir,marker,data]){
        const entry=await lstat(file);
        if(entry.isSymbolicLink()||(file===marker?!entry.isFile():!entry.isDirectory())||await realpath(file)!==file)
          throw new Error();
      }
      if(await readFile(marker,'utf8')!==signature)throw new Error();
    }catch{throw new Error(unknown);}
  }
  return {first,dir,marker,data};
}

export async function launchSuite(base) {
  const here=await realpath(base);
  const password=randomBytes(9).toString('base64url');
  let db,service,release,closed=false;
  // Reserve the port before touching any account or data, including on retry.
  const listener=createServer((req,res)=>serve(()=>service,req,res));
  async function close(){
    if(closed)return;
    closed=true;
    try{
      if(listener.listening){
        const ended=once(listener,'close');
        listener.close();
        listener.closeIdleConnections();
        await ended;
      }
    }finally{
      service?.emit('close');
      try{await db?.close();}finally{await release?.();}
    }
  }
  try{
    listener.listen(port,host);
    await once(listener,'listening');
    release=await lockDatabaseDirectory(join(here,databaseName));
    const {first,marker,data}=await directoryForKit(here);
    const now=Date.now();
    const plan=previewShopPlan(webOrigin,now);
    db=new PGlite(data);
    await db.waitReady;
    if(!first){
      const {rows:[saved]}=await db.query('SELECT username FROM operations_owner WHERE singleton=1');
      const {rows}=await db.query('SELECT shop_key,origin FROM operations_shops');
      if(saved?.username!==username||rows.length!==plan.keys.length||
          rows.some(row=>row.origin!==webOrigin||!plan.keys.includes(row.shop_key)))throw new Error(unknown);
    }
    const app=await createOperationsService({db,webOrigin,username,password,requireOwner:true,fixtureMode:true,
      publishSamples:true,adsSamples:true,selectionSamples:true,selectionEmbed:true,sampleSheetKeys:plan.keys,
      previewCatalog:previewPictures(db,plan.keys)});
    if(first){
      await plan.populate(db);
      await db.transaction(tx=>seedPreviewCatalog(tx,webOrigin,username,plan.keys,now));
      await writeFile(marker,signature,{flag:'wx'});
    }else{
      // Keep the same synthetic owner and its business rows. Credentials only
      // work for one launch, as in the three original temporary previews.
      const hash=passwordHash(password);
      await db.transaction(async tx=>{
        await tx.query('UPDATE operations_owner SET password_hash=$1 WHERE singleton=1 AND username=$2',[hash,username]);
        await tx.query('UPDATE operations_sessions SET expires_at=0,handoff_digest=NULL,handoff_expires_at=NULL WHERE expires_at>0');
        await tx.query('UPDATE operations_devices SET expires_at=0 WHERE expires_at IS NULL OR expires_at>0');
      });
    }
    service=app;
    return {close,first,webOrigin,username,password};
  }catch(error){
    await close();
    throw error;
  }
}

async function main(){
  const headless=process.argv.includes('--no-open');
  const base=fileURLToPath(new URL('../',import.meta.url));
  console.log('星轨运营中心 · 本机模拟店　正在准备，请稍候…');
  try{
    const kit=await launchSuite(base);
    const url=kit.webOrigin+'/tk';
    console.log(kit.first?'首次已生成模拟店。':'已读取此目录的模拟店。');
    console.log('店铺、资金、商品、选品、广告和发布使用同一个本机账号。');
    console.log('网址      '+url);
    console.log('本机账号  '+kit.username);
    console.log('本次密码  '+kit.password);
    console.log('在网页点击「登录」，填入本次密码。请勿使用真实账号或真实素材。');
    console.log('店铺操作、个人词、收藏和模拟排期在此目录保存。广告规则试算和预算调整在重启后重置。');
    console.log('关闭网页后仍可访问上面的网址。在此窗口按回车保存退出。');
    async function finish(){
      process.stdin.pause();
      try{await kit.close();console.log('本机运营中心已关闭。');}
      catch{console.error('未能确认正常关闭，请保留当前目录。');process.exitCode=1;}
    }
    for(const signal of ['SIGINT','SIGTERM','SIGBREAK'])process.once(signal,finish);
    process.stdin.once('data',finish);
    if(!headless)execFile('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true},error=>{
      if(error)console.log('请用独立测试浏览器打开 '+url);
    });
  }catch(error){
    console.error(error.code==='EADDRINUSE'?'本机端口 18450 正在使用，请回到已打开的窗口或先关闭上一次演示。':
      error.message===unknown?unknown:'启动失败，请保留原目录，检查完整解压和写入权限。');
    process.exitCode=1;
  }
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)await main();
