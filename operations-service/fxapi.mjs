import {readFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';

export const cacheFile=process.env.XINGGUI_OPERATIONS_FX_CACHE ||
  (process.platform==='win32' ? join(homedir(),'.xinggui-fx','rates.json') : '/var/cache/example-fx/rates.json');
export const refreshMs=300_000, lifetimeMs=900_000;
export const currencies=new Set(Intl.supportedValuesOf('currency'));
currencies.delete('CNY');
const failures=new Set(['timeout','network','limited','http','invalid','future','expired','not_updated']);

export async function readCache(file) {
  let text;
  try {text=await readFile(file,'utf8');}
  catch(error){return {issue:error.code==='ENOENT'?'missing_cache':'unreadable_cache'};}
  try {
    const record=JSON.parse(text);
    const {checkedAt,nextAt,quotes,issue,attempt}=record;
    if(Number.isSafeInteger(checkedAt)&&Number.isSafeInteger(nextAt)&&nextAt>checkedAt&&
      Number.isInteger(attempt)&&attempt>=0&&attempt<=5&&(attempt ? failures.has(issue) : issue===undefined)&&
      quotes&&typeof quotes==='object'&&!Array.isArray(quotes)&&
      (issue||Object.keys(quotes).length)&&Object.entries(quotes).every(([code,q])=>
        currencies.has(code)&&Number.isSafeInteger(q?.at)&&q.at<=checkedAt&&
        typeof q.rate==='string'&&/^(0|[1-9]\d{0,7})(\.\d{1,12})?$/.test(q.rate)&&Number(q.rate)>0))
      return record;
  }catch{/* A malformed snapshot must never supply a price. */}
  return {issue:'invalid_cache'};
}

// The authenticated service only reads the worker's published file. It never
// refreshes it or forwards any request parameters to an external service.
export function cachedQuotes(file=cacheFile,now=Date.now) {
  return async codes=>{
    const {quotes,checkedAt,nextAt,issue}=await readCache(file);
    const asOf=now(),result={rates:{},fetchedAt:{},stale:[],asOf,nextCheckMs:30_000};
    if(!quotes||checkedAt>asOf)return {...result,issue:quotes?'future':issue};
    const newest=Math.max(0,...Object.values(quotes).map(q=>q.at));
    const late=asOf-nextAt>30_000;
    let problem=late?'worker_late':issue;
    for(const code of new Set(codes)){
      if(!currencies.has(code))continue;
      const quote=quotes[code];
      if(!quote){problem??='missing_currency';continue;}
      const age=asOf-quote.at;
      if(age>=lifetimeMs){
        if(!problem||late)problem='expired';
        continue;
      }
      result.rates[code]=quote.rate;
      result.fetchedAt[code]=quote.at;
      if(quote.at<newest)problem??='missing_currency';
      if(issue||late||quote.at<newest||age>=refreshMs)result.stale.push(code);
    }
    if(problem)result.issue=problem;
    // Allow the worker time to publish. Recheck overdue snapshots promptly.
    if(nextAt>asOf)result.nextCheckMs=Math.min(refreshMs,Math.max(5000,nextAt-asOf+2000));
    return result;
  };
}
