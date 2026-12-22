// The public table quotes units of foreign currency per CNY. The finance UI
// consumes CNY per unit, with up to 12 decimal places for small denominations.
const currencies=new Set(Intl.supportedValuesOf('currency'));
currencies.delete('CNY');
const minute=60_000;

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

// One request for all currencies. Only the fixed public URL leaves the server.
export function fxQuotes(request=fetch,now=Date.now) {
  const cache=new Map();
  let pending,next=0;
  async function refresh() {
    const response=await request('https://fxapi.app/api/cny.json',{
      redirect:'error',signal:AbortSignal.timeout(8000)
    });
    if(!response.ok)return;
    const {base,timestamp,rates}=await response.json();
    const at=typeof timestamp==='string'&&timestamp.endsWith('Z')?Date.parse(timestamp):NaN;
    const age=now()-at;
    if(base!=='CNY'||!(age>=0&&age<15*minute)||!rates||typeof rates!=='object')return;
    for(const code of currencies) {
      const rate=reciprocal(rates[code]);
      if(rate&&(!cache.has(code)||at>cache.get(code).at))cache.set(code,{rate,at});
    }
  }
  return async codes=>{
    const pairs=[...new Set(codes)].filter(code=>currencies.has(code));
    if(pairs.length&&now()>=next&&!pending) {
      next=now()+5*minute;
      // A failed refresh never extends the lifetime of a previous quote.
      pending=refresh().catch(()=>{}).finally(()=>{pending=undefined;});
    }
    if(pairs.length)await pending;
    const rates={},fetchedAt={},stale=[];
    for(const code of pairs) {
      const quote=cache.get(code);
      if(!quote)continue;
      const age=now()-quote.at;
      if(age<0||age>=15*minute)continue;
      rates[code]=quote.rate;
      fetchedAt[code]=quote.at;
      if(age>=5*minute)stale.push(code);
    }
    return {rates,fetchedAt,stale};
  };
}
