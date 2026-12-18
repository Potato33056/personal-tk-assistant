import {pair} from './dial.mjs';
import {runSide} from './side.mjs';
const check=process.argv[2]==='check';
try{
  const {account,forward,stage}=await pair(check);
  await runSide({role:'peer',account,forward,stage,check});
}catch(e){
  process.exitCode=1;
  console.error('联测未完成。请保留本窗口。请勿发送验证码或个人资料。');
  if(check)console.error(e.name,e.stack?.split('\n').filter(s=>s.includes('.mjs:')).slice(0,3));
}
