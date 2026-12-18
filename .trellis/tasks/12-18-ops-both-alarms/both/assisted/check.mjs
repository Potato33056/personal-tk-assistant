// For the invited second PC. Validate both local folders before asking for the single-use code.
// No connection is made until the user starts the pairing, and there is no automatic retry.
import {readFile,access} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import path from 'node:path';

const safe=(name)=>typeof name==='string'&&!/[\\:]/.test(name)&&name.split('/').every(p=>p&&p!=='.'&&p!=='..');
const root=fileURLToPath(new URL('.',import.meta.url));
export async function checkFiles(lab,both,expected,local=false){
  let step='01';
  try{
    await access(path.join(lab,'node/node.exe'));
    await access(path.join(lab,'runner/reports/tooling/chrome-win64/chrome.exe'));
    await access(path.join(lab,'node_modules/playwright-core/index.mjs'));
    step='02';
    for(const [file,hash] of Object.entries(expected)){
      if(!safe(file)||createHash('sha256').update(await readFile(path.join(both,file))).digest('hex')!==hash)throw Error();
    }
    step='03';
    const files=JSON.parse(await readFile(path.join(both,'modules.json'),'utf8'));
    const names=new Set();
    if(files.length!==310)throw Error();
    for(const [file,hash,changed] of files){
      if(!safe(file)||names.has(file))throw Error();
      names.add(file);
      const bytes=await readFile(path.join(changed?path.join(both,'changed'):path.join(lab,'runner/src'),file));
      if(createHash('sha256').update(bytes).digest('hex')!==hash)throw Error();
    }
    step='04';
    const p=JSON.parse(await readFile(path.join(both,'peers.json'),'utf8'));
    if(p.port!==44339||(!local&&!Object.values(networkInterfaces()).flat().some(a=>a.address===p.peer&&!a.internal)))throw Error();
    return 'ok';
  }catch{return step}
}
const message={
  '01':'没有读到原 XG29 的运行文件。请确认解压完整，并把文件夹放在同一层。',
  '02':'没能核对完整的 XG32-clock 联测包。请使用本轮的原文件。',
  '03':'310 个插件文件未对齐。请保留原 XG29 和 XG32-clock 文件。',
  '04':'当前电脑的局域网地址与本次配对不符。请确认使用原第二台电脑和相同网络。'
};
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  console.log('正在离线检查 XG29 和 XG32-clock，不会修改原文件。');
  const lab=path.join(root,'../XG29'),both=path.join(root,'../XG32-clock');
  const key=JSON.parse(await readFile(path.join(root,'package-check.json'),'utf8'));
  const step=await checkFiles(lab,both,key);
  if(step!=='ok'){
    process.exitCode=1;
    console.log('检查 '+step+'。'+message[step]);
  }else{
    console.log('文件与设备通过，请在下一行输入联测码。');
    const {pair}=await import(pathToFileURL(path.join(both,'dial.mjs')));
    const {runSide}=await import(pathToFileURL(path.join(both,'side.mjs')));
    let connected=false;
    try{
      const {account,forward,stage}=await pair(false);
      connected=true;
      const status=async(step,values)=>{
        const result=await stage(step,values);
        if(step==='four')console.log('首轮已登记。长时间等待期间每 10 分钟会显示一次当前时间。');
        return result;
      };
      const started=Date.now();
      const pulse=setInterval(()=>{
        console.log('本机仍在运行，已过 '+Math.floor((Date.now()-started)/60000)+' 分钟。请保留窗口。');
      },600000).unref();
      try{await runSide({role:'peer',account,forward,stage:status,check:false})}
      finally{clearInterval(pulse)}
    }catch(e){
      process.exitCode=1;
      const code=connected?'08':e.code==='ERR_ASSERTION'?'05':['ETIMEDOUT','EHOSTUNREACH','ECONNREFUSED','ENETUNREACH'].includes(e.code)?'06':'07';
      console.log('检查 '+code+'。'+({ '05':'配对未通过，联测码可能失效或已用过。',
        '06':'主机暂时连不上。','07':'首次连接未完成。','08':'已完成配对，但本轮未完成。'})[code]);
      console.log('请留住窗口，只告诉主机检查编号，不要发送联测码。');
    }
  }
}
