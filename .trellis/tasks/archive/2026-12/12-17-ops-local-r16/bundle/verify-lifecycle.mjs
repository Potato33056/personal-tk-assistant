import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {setTimeout as delay} from 'node:timers/promises';

const cwd=fileURLToPath(new URL('./check/Xinggui-R16/',import.meta.url));
const origin='http://127.0.0.1:18441';
const start=async (busy=false)=>{
  const child=spawn('cmd.exe',['/d','/c','启动本机运营中心.cmd','--no-open'],{cwd,windowsHide:true,stdio:['pipe','pipe','pipe']});
  const done=new Promise(r=>child.on('exit',r));
  let out='',err='';
  child.stdout.setEncoding('utf8').on('data',s=>out+=s);
  child.stderr.setEncoding('utf8').on('data',s=>err+=s);
  child.stdin.on('error',()=>{});
  const stop=async()=>{
    child.stdin.end('stop\r\n');
    const exit=await Promise.race([done,delay(15000,-1,{ref:false})]);
    assert.equal(exit,busy?1:0,'unexpected launcher exit');
  };
  try{
    for(let n=0;n<180 && child.exitCode===null && !out.includes('临时密码') && !err;n++)await delay(250);
    if(busy){
      assert.match(err,/18441 已在使用/);
      assert.ok(!out.includes('临时密码'));
      await stop();
      return;
    }
    const password=out.match(/临时密码\s+([0-9a-f]{20})/u)?.[1];
    assert.ok(password && out.includes(origin+'/tk') && !err);
    return {password,stop};
  }catch(e){await stop().catch(()=>{});throw e}
};
const api=async (path,options)=>fetch(origin+'/api/v1/'+path,{...options,signal:AbortSignal.timeout(10000)});
async function login(password,expected=200){
  const res=await api('login',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({username:'r16-demo',password})});
  assert.equal(res.status,expected);
  await res.json();
  return res.headers.get('set-cookie')?.split(';')[0];
}
async function overview(cookie,expected){
  const res=await api('overview',{headers:{cookie}});
  assert.equal(res.status,expected);
  await res.json();
}
const a=await start();
let cookie;
try{
  cookie=await login(a.password);
  await overview(cookie,200);
  await start(true);
  await overview(cookie,200);
  console.log('Conflicting launch did not print a password or interrupt the initial session.');
}finally{await a.stop()}
const b=await start();
try{
  assert.ok(b.password!==a.password);
  await overview(cookie,401);
  await login(a.password,401);
  await overview(await login(b.password),200);
  console.log('Restart rotated the temporary login. Old session and password expired, new login OK.');
}finally{await b.stop()}
