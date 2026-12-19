// Values in fen and basis points are supplied by the sample record. Nothing in
// this module estimates a freight tariff, fee schedule, tax or outlier cutoff.
const money=n=>Number.isSafeInteger(n)&&Math.abs(n)<=Number.MAX_SAFE_INTEGER/2;
const nonnegative=n=>money(n)&&n>=0;
const optional=(n,test)=>n===null||test(n);
const reject=()=>{throw new Error('模拟货源数据还不完整，请重试。');};

export function supplyStatus(quote){
  if(quote===null)return null;
  if(!quote||!Number.isInteger(quote.count)||quote.count<0||quote.count>10||
      !(quote.count?nonnegative(quote.medianTwice):quote.medianTwice===null)||
      !optional(quote.profit,money)||!optional(quote.marginBps,money))reject();
  if(quote.count<3||quote.profit===null||quote.marginBps===null)return 'unknown';
  return quote.profit>=2500&&quote.marginBps>=2500?'available':'low';
}
export function supplyQuote(ranked,estimate){
  if(!Array.isArray(ranked))reject();
  const seen=new Set(),offers=[];
  // Input is already ranked. Do not backfill a discarded candidate with #11.
  for(const entry of ranked.slice(0,10)){
    if(entry?.match===false)continue;
    if(entry?.match!==true||typeof entry.id!=='string'||!/^offer-(?:0[1-9]|10)$/.test(entry.id)||
       seen.has(entry.id)||!nonnegative(entry.buy)||!optional(entry.cost,nonnegative)||!optional(entry.profit,money)||
       typeof entry.name!=='string'||!entry.name.trim())reject();
    offers.push(entry);seen.add(entry.id);
  }
  const prices=offers.map(item=>item.buy).sort((a,b)=>a-b);
  const count=offers.length,middle=Math.floor(count/2);
  // Twice the median preserves half a fen for even groups before presentation.
  const medianTwice=count?prices[middle]+prices[Math.floor((count-1)/2)]:null;
  const quote={count,medianTwice,profit:estimate?.profit??null,marginBps:estimate?.marginBps??null};
  return {quote,supply:supplyStatus(quote),offers};
}

export function validQuote(row){
  try{return supplyStatus(row.quote)===row.supply;}
  catch{return false;}
}

// A manual quote can survive a favorite toggle or new sales figures, but it
// belongs to one listing and the prices at which the profit was computed.
export function sameQuoteItem(a,b){
  return a.site===b.site&&a.id===b.id&&a.shop===b.shop&&a.title===b.title&&
    a.illustration===b.illustration&&a.price===b.price&&a.yuan===b.yuan;
}

export function sourceDetails(result,row){
  if(!(row.owner?result?.owner===true:result?.sample===true)||!sameQuoteItem(result,row)||
     !result.quote||!Array.isArray(result.offers)||result.offers.length>10)reject();
  const data=supplyQuote(result.offers,result.quote);
  if(data.offers.length!==result.offers.length||result.supply!==data.supply)reject();
  for(const key of Object.keys(data.quote)){
    if(data.quote[key]!==result.quote[key]||(row.quote&&data.quote[key]!==row.quote[key]))reject();
  }
  return data;
}

const fenFormat=new Intl.NumberFormat('zh-CN',{minimumFractionDigits:2,maximumFractionDigits:2});
const yuanFormat=new Intl.NumberFormat('zh-CN',{maximumFractionDigits:3});
export const fenText=value=>value==null?'—':'¥'+fenFormat.format(value/100);
export const medianText=value=>value==null?'—':'¥'+yuanFormat.format(value/200);
