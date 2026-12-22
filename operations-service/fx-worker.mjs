import {mkdir,rename,unlink,writeFile} from 'node:fs/promises';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';
import {cacheFile,currencies,readCache,refreshMs,lifetimeMs} from './fxapi.mjs';

// The public table quotes units of foreign currency per CNY. The finance UI
// consumes CNY per unit, with up to 12 decimal places for small denominations.
function reciprocal(value) {
  if(typeof value!=='number'||!Number.isFinite(value)||value<=0)return;
  const [whole,part='']=String(value).split('.');
  if(!/^\d+$/.test(whole)||!/^(\d{0,12})$/.test(part))return;
  const units=BigInt(whole+part);
  const scaled=(10n**BigInt(12+part.length)+units/2n)/units;
  if(!scaled||scaled>=10n**20n)return;
  const digits=String(scaled).padStart(13,'0');
  return (digits.slice(0,-12)+'.'+digits.slice(-12)).replace(/\.?0+$/,'');
}

async function fetchTable(request,now) {
  try {
    const response=await request('https://fxapi.app/api/cny.json',{
      redirect:'error',signal:AbortSignal.timeout(8000)
    });
    if(!response.ok){
      const retry=response.headers.get('Retry-After');
      const wait=/^\d+$/.test(retry)?Number(retry)*1000:Date.parse(retry)-now();
      await response.body?.cancel();
      return {issue:response.status===429?'limited':'http',wait};
    }
    const {base,timestamp,rates}=await response.json()??{};
    const at=typeof timestamp==='string'&&timestamp.endsWith('Z')?Date.parse(timestamp):NaN;
    if(base!=='CNY'||!Number.isFinite(at)||!rates||typeof rates!=='object')return {issue:'invalid'};
    const age=now()-at;
    if(age<0)return {issue:'future'};
    if(age>=lifetimeMs)return {issue:'expired'};
    const quotes={};
    let partial=false;
    for(const code of currencies){
      if(!Object.hasOwn(rates,code))continue;
      const rate=reciprocal(rates[code]);
      if(rate)quotes[code]={rate,at};
      else partial=true;
    }
    return Object.keys(quotes).length ? {at,quotes,partial} : {issue:'invalid'};
  }catch(error){
    if(error.name==='SyntaxError')return {issue:'invalid'};
    return {issue:error.name==='TimeoutError'?'timeout':'network'};
  }
}

// One worker owns this directory. The reader sees either complete snapshot,
// including during refresh and across restarts.
async function publish(file,record) {
  const tmp=file+'.'+process.pid+'.tmp';
  try{
    await writeFile(tmp,JSON.stringify(record),{mode:0o644,flush:true});
    await rename(tmp,file);
  }catch(error){
    await unlink(tmp).catch(()=>{});
    throw error;
  }
}

export async function updateRates(file=cacheFile,request=fetch,now=Date.now) {
  const previous=await readCache(file);
  const start=now();
  if(previous.checkedAt<=start&&previous.nextAt>start)return previous;
  const table=await fetchTable(request,now);
  const checkedAt=now(),quotes={};
  for(const [code,q] of Object.entries(previous.quotes??{})){
    if(q.at<=checkedAt&&checkedAt-q.at<lifetimeMs)quotes[code]=q;
  }
  let issue=table.issue;
  if(table.quotes){
    let updated=false;
    for(const [code,q] of Object.entries(table.quotes)){
      if(quotes[code]&&quotes[code].at>=q.at)continue;
      quotes[code]=q;
      updated=true;
    }
    if(!updated)issue='not_updated';
  }
  const attempt=issue?Math.min(5,(previous.attempt??0)+1):0;
  let delay=attempt ? Math.min(refreshMs,30_000*2**(attempt-1)) : refreshMs;
  if(Number.isSafeInteger(checkedAt+table.wait))delay=Math.max(delay,table.wait);
  const needsRefresh=table.partial||Object.values(quotes).some(q=>q.at!==table.at||checkedAt-q.at>=lifetimeMs-refreshMs);
  if(!issue&&needsRefresh)delay=30_000;
  const record={quotes,checkedAt,nextAt:checkedAt+delay,attempt,issue};
  await publish(file,record);
  return record;
}

if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1])){
  await mkdir(dirname(cacheFile),{recursive:true});
  for(;;){
    const state=await updateRates();
    if(state.issue)console.warn('fxapi.app',state.issue,'next check in seconds',Math.ceil((state.nextAt-Date.now())/1000));
    await sleep(Math.min(refreshMs,Math.max(1000,state.nextAt-Date.now())));
  }
}
