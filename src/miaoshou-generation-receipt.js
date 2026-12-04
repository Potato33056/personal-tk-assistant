// Chrome storage may reorder object keys. Compare JSON values, including nested output,
// while retaining the full operation/account/product receipt as the acknowledgement guard.
export function receiptToken(value){
  const sort=value=>Array.isArray(value)?value.map(sort):value&&typeof value==='object'?Object.fromEntries(Object.keys(value).sort().map(key=>[key,sort(value[key])])):value;
  return JSON.stringify(sort(JSON.parse(JSON.stringify(value))));
}
export function sameReceipt(marker,token){try{return receiptToken(marker)===receiptToken(JSON.parse(token));}catch{return false;}}
