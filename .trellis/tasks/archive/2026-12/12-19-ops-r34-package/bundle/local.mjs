// R34 Windows portable entry. Does not use deployment variables, certificates or an existing profile.
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {realpath,access,mkdir} from 'node:fs/promises';
import {once} from 'node:events';
import {createInterface} from 'node:readline/promises';
import {Writable} from 'node:stream';
import {PGlite} from '@electric-sql/pglite';
import {createOperationsService,lockDatabaseDirectory} from './server.mjs';
import {loadOwnerData} from './owner-data.mjs';
const base=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const dir=join(base,'data');
const port=18456,host='127.0.0.1',webOrigin='http://'+host+':'+port;
const username='xinggui';
let db,release,service,lines,closing=false;
async function stop(){
  if(closing)return;
  closing=true;
  lines?.close();
  if(service?.listening){
    const closed=once(service,'close');
    service.close();
    service.closeIdleConnections();
    await closed;
  }
  try{await db?.close();}finally{await release?.();}
  console.log('本机服务已关闭。');
}
async function start(){
  console.log('星轨 R34 · 本机运营中心');
  await mkdir(dir,{recursive:true});
  const actual=await realpath(dir);
  if(actual.toLowerCase()!==dir.toLowerCase())throw Error('请在全新目录解压并启动。');
  release=await lockDatabaseDirectory(actual);
  db=new PGlite(actual);
  await db.waitReady;
  const existing=await db.query("SELECT 1 FROM pg_tables WHERE schemaname='public' AND tablename='operations_owner'");
  const owner=existing.rows.length?(await db.query('SELECT username FROM operations_owner WHERE singleton=1')).rows[0]:null;
  if(owner&&owner.username!==username)throw Error('此目录属于其他服务，请保留原目录，在新目录完整解压。');
  const silent=new Writable({write(_chunk,_encoding,done){done();}});
  lines=createInterface({input:process.stdin,output:silent,terminal:!!process.stdin.isTTY});
  let password;
  if(!owner){
    console.log('首次使用，请为本机账号 xinggui 设置密码。输入时不显示字符，按回车保存。');
    password=await lines.question('');
    if(!password.trim()||password.length>256)throw Error('密码不能为空或超过 256 个字符。请重新启动。');
  }
  const file=join(base,'owner-data.json');
  const supplied=await access(file).then(()=>true,()=>false);
  const ownerData=supplied?await loadOwnerData(file):undefined;
  service=await createOperationsService({db,webOrigin,requireOwner:true,username,password,ownerData});
  password=undefined;
  service.listen(port,host);
  await once(service,'listening');
  console.log('运营中心已启动。请在独立浏览器配置中打开以下网址。');
  console.log('网页       '+webOrigin+'/tk');
  console.log('插件地址   '+webOrigin);
  console.log('账号       '+username+'   使用首次设置的密码');
  console.log('仅限本机。请勿连接比特 R5、广州服务或真店。');
  console.log('保持本窗口开启。要退出时在此按回车，等待提示关闭。');
  for(const signal of ['SIGTERM','SIGINT','SIGBREAK'])process.once(signal,()=>void stop());
  await lines.question('');
  await stop();
}
try{await start();}
catch(error){
  console.error(error.code==='EADDRINUSE'?'端口 18456 已被占用。请检查是否已有本机服务在运行。':error.message);
  process.exitCode=1;
  await stop();
}
