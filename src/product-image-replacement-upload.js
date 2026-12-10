// Local merchant upload protocol: 5aX1j/db13c (ImageX), e198dc (content uploader).
import {parseSellerJson} from './seller-json.js';
export const IMAGEX_API_VERSION='2018-08-01',IMAGEX_SERVICE='imagex',PRODUCT_IMAGE_MIN_EDGE=600;
const IMAGEX_GATEWAY_PATH='/top/v1';
const text=value=>typeof value==='string'?value.trim():typeof value==='number'?String(value):'';
function uploadAddress(value){
  const address=text(value);
  if(!address)return {host:'',path:''};
  try{
    const url=new URL(/^https?:\/\//i.test(address)?address:'https://'+address.replace(/^\/\//,''));
    return {host:url.host,path:url.pathname.replace(/\/+$/,'')};
  }catch{return {host:'',path:''};}
}
export function parseImageUploadToken(payload){const input=payload&&typeof payload==='object'?payload:{};
  if('code'in input&&Number(input.code)!==0)throw new Error('获取 TikTok 图片上传凭证失败：'+(text(input.message)||text(input.msg)||'code='+input.code));
  const data=input.data&&typeof input.data==='object'?input.data:input;
  const address=uploadAddress(data.web_upload_domain?.normal??data.upload_domain??data.host);
  const direct=/(^|[.-])imagex[.-]|\.(bytevcloudapi|byteplusapi|volcengineapi)\.com$/i.test(address.host);
  const token={
    accessKeyId:text(data.access_key_id??data.AccessKeyId??data.accessKeyId),secretAccessKey:text(data.secret_access_key??data.SecretAccessKey??data.secretAccessKey),
    sessionToken:text(data.session_token??data.SessionToken??data.sessionToken),serviceId:text(data.service_id??data.ServiceId??data.serviceId),region:text(data.region??data.Region),
    host:address.host,path:address.path||(direct?'/':IMAGEX_GATEWAY_PATH),fallbackHost:uploadAddress(data.web_upload_domain?.fallback).host||undefined,
    currentTime:text(data.current_time??data.CurrentTime)||undefined,expiredTime:text(data.expired_time??data.ExpiredTime)||undefined};
  for(const [field,label]of [['accessKeyId','AccessKeyId'],['secretAccessKey','SecretAccessKey'],['sessionToken','SessionToken'],['serviceId','service_id'],['region','region'],['host','web_upload_domain']])if(!token[field])throw new Error('TikTok 图片上传凭证缺少 '+label);return token;
}
export const imageTokenClockOffset=(token,now=Date.now())=>{const time=token.currentTime?Date.parse(token.currentTime):NaN;return Number.isFinite(time)?time-now:0;};
export const imageTokenExpiresAt=token=>{const time=token.expiredTime?Date.parse(token.expiredTime):NaN;return Number.isFinite(time)?time:0;};
let crcTable;
export function crc32Hex(bytes){if(!crcTable)crcTable=Uint32Array.from({length:256},(_,index)=>{let value=index;for(let bit=0;bit<8;bit++)value=1&value?3988292384^value>>>1:value>>>1;return value>>>0;});
  let crc=4294967295;for(const byte of bytes)crc=crcTable[(crc^byte)&255]^crc>>>8;return ((4294967295^crc)>>>0).toString(16).padStart(8,'0');}
const encoder=new TextEncoder(),hex=bytes=>Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
const subtle=()=>{if(!globalThis.crypto?.subtle)throw new Error('当前环境不支持 WebCrypto，无法签名上传请求');return globalThis.crypto.subtle;};
const sha=async value=>hex(await subtle().digest('SHA-256',typeof value==='string'?encoder.encode(value):value));
const hmac=async(key,value)=>subtle().sign('HMAC',await subtle().importKey('raw',key,{name:'HMAC',hash:'SHA-256'},false,['sign']),encoder.encode(value));
const encode=value=>encodeURIComponent(value).replace(/[!'()*]/g,character=>'%'+character.charCodeAt(0).toString(16).toUpperCase());
export const amzDate=date=>date.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
export const canonicalQuery=query=>Object.keys(query).sort().map(key=>encode(key)+'='+encode(query[key])).join('&');
export async function signImageXRequest({method,host,path='/',canonicalUri,query,body,token,date}){
  const timestamp=amzDate(date),day=timestamp.slice(0,8),bodyHash=await sha(body??''),canonicalHeaders={'x-amz-date':timestamp,'x-amz-security-token':token.sessionToken};
  if(body!==undefined)canonicalHeaders['x-amz-content-sha256']=bodyHash;
  const names=Object.keys(canonicalHeaders).sort(),headerText=names.map(key=>key+':'+canonicalHeaders[key].trim()+'\n').join(''),signedHeaders=names.join(';');
  const encodePath=value=>value.split('/').map(encode).join('/')||'/';
  const requestPath=path.startsWith('/')?path:'/'+path;
  const request=[method,encodePath(canonicalUri||requestPath),canonicalQuery(query),headerText,signedHeaders,bodyHash].join('\n'),scope=day+'/'+token.region+'/'+IMAGEX_SERVICE+'/aws4_request';
  const toSign=['AWS4-HMAC-SHA256',timestamp,scope,await sha(request)].join('\n');
  const dateKey=await hmac(encoder.encode('AWS4'+token.secretAccessKey),day),regionKey=await hmac(dateKey,token.region),serviceKey=await hmac(regionKey,IMAGEX_SERVICE),signingKey=await hmac(serviceKey,'aws4_request'),signature=hex(await hmac(signingKey,toSign));
  const headers={'X-Amz-Date':timestamp,'x-amz-security-token':token.sessionToken,Authorization:'AWS4-HMAC-SHA256 Credential='+token.accessKeyId+'/'+scope+', SignedHeaders='+signedHeaders+', Signature='+signature};
  if(body!==undefined)Object.assign(headers,{'Content-Type':'application/json','X-Amz-Content-Sha256':bodyHash});return {url:'https://'+host+encodePath(requestPath)+'?'+canonicalQuery(query),headers};
}
const randomUploadId=()=>Array.from({length:11},()=> 'abcdefghijklmnopqrstuvwxyz0123456789'[Math.floor(36*Math.random())]).join('');
export function buildApplyImageUploadQuery(serviceId,size,nonce=randomUploadId()){if(!Number.isInteger(size)||size<=0)throw new Error('上传文件大小无效');return {Action:'ApplyImageUpload',Version:IMAGEX_API_VERSION,ServiceId:serviceId,FileSize:String(size),s:nonce};}
export const buildCommitImageUploadQuery=serviceId=>({Action:'CommitImageUpload',Version:IMAGEX_API_VERSION,ServiceId:serviceId,SkipMeta:'true'});
const responseError=(payload,label)=>{const error=payload.ResponseMetadata?.Error,message=error?(text(error.Code)+' '+text(error.Message)).trim():text(payload.message)||text(payload.Message);return new Error(label+'失败'+(message?'：'+message:''));};
export function parseApplyImageUploadResponse(payload){const input=payload&&typeof payload==='object'?payload:{},address=input.Result?.UploadAddress,store=Array.isArray(address?.StoreInfos)?address.StoreInfos[0]:undefined,uploadHost=Array.isArray(address?.UploadHosts)?text(address.UploadHosts[0]):'';
  if(!store||!text(store.StoreUri)||!text(store.Auth)||!uploadHost||!text(address.SessionKey))throw responseError(input,'申请图片上传');const fallback=Array.isArray(input.Result?.FallbackUploadAddress?.UploadHosts)?text(input.Result.FallbackUploadAddress.UploadHosts[0]):'';
  return {storeUri:text(store.StoreUri),auth:text(store.Auth),uploadId:text(store.UploadID)||undefined,uploadHost,sessionKey:text(address.SessionKey),...(fallback?{fallbackUploadHost:fallback}:{})};}
export const buildTosUploadUrl=(uploadHost,storeUri)=>'https://'+uploadHost+'/upload/v1/'+storeUri;
export function assertTosUploadResponse(payload,crc){const input=payload&&typeof payload==='object'?payload:{};if(Number(input.code)!==2000)throw new Error('图片直传失败：'+(text(input.message)||'code='+input.code));const received=text(input.data?.crc32).toLowerCase();if(received&&received!==crc.toLowerCase())throw new Error('图片直传校验不一致，请重试');}
export function parseCommitImageUploadResponse(payload){const input=payload&&typeof payload==='object'?payload:{},result=Array.isArray(input.Result?.Results)?input.Result.Results[0]:undefined;
  if(!result||!text(result.Uri))throw responseError(input,'提交图片上传');if(result.UriStatus!==undefined&&Number(result.UriStatus)!==2000)throw new Error('提交图片上传失败：UriStatus='+result.UriStatus);
  const plugin=Array.isArray(input.Result?.PluginResult)?input.Result.PluginResult[0]:undefined,width=Number(plugin?.ImageWidth),height=Number(plugin?.ImageHeight);return {uri:text(result.Uri),...(width>0&&height>0?{width,height}:{})};}
export function parseMultimediaImageResponse(payload,uri){const input=payload&&typeof payload==='object'?payload:{};if(Number(input.code)!==0)throw new Error('读取已上传图片失败：'+(text(input.message)||text(input.msg)||'code='+input.code));
  const image=input.data?.image,url=Array.isArray(image?.url_list)?text(image.url_list[0]):'';if(!image||text(image.uri)!==uri||!/^https:\/\//i.test(url))throw new Error('读取已上传图片失败：返回的图片与上传结果不一致');
  const width=Number(image.width),height=Number(image.height);if(!(width>0&&height>0))throw new Error('读取已上传图片失败：缺少图片尺寸');return {uri:text(image.uri),url,width,height};}
export async function prepareProductReplacementImage(input){
  let bytes=input.bytes instanceof Uint8Array?input.bytes:input.bytes?new Uint8Array(input.bytes):Uint8Array.from(atob(input.base64||''),character=>character.charCodeAt(0)),mimeType=(input.mimeType||'').toLowerCase().replace(/^image\/jpg$/,'image/jpeg');
  const bitmap=await createImageBitmap(new Blob([bytes],{type:mimeType||'application/octet-stream'})),{width,height}=bitmap;
  try{if(!['image/jpeg','image/png'].includes(mimeType)){
    const canvas=typeof document!=='undefined'?document.createElement('canvas'):new OffscreenCanvas(width,height);canvas.width=width;canvas.height=height;const context=canvas.getContext('2d');if(!context)throw new Error('无法转换图片格式');context.drawImage(bitmap,0,0);
    const blob=canvas.convertToBlob?await canvas.convertToBlob({type:'image/jpeg',quality:0.92}):await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',0.92));if(!blob)throw new Error('无法转换图片格式');bytes=new Uint8Array(await blob.arrayBuffer());mimeType='image/jpeg';
  }}finally{bitmap.close();}
  if(width<PRODUCT_IMAGE_MIN_EDGE||height<PRODUCT_IMAGE_MIN_EDGE)throw new Error(`图片 ${width}×${height} 小于商家后台要求的 600×600，请换更大的结果图`);return {bytes,mimeType,width,height};
}
function validUploadUrl(value){const url=new URL(value);if(url.protocol!=='https:'||url.username||url.password||url.port||!url.hostname.includes('.')||/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)||/(?:^|\.)(?:localhost|local|internal|home\.arpa)\.?$/i.test(url.hostname))throw new Error('商家返回的图片上传地址无效');return url.href;}
export function createProductImageUploader({requestMerchant,assertScope,readImage,prepareImage=prepareProductReplacementImage,fetch:fetcher=globalThis.fetch,now=()=>Date.now(),nonce}={}){
  const tokens=new Map();
  const merchant=async(operation,query,scope)=>{await assertScope(scope);const response=await requestMerchant(operation,query,undefined,scope);await assertScope(scope);let payload=response.payload;
    if(payload===undefined)try{payload=parseSellerJson(response.text);}catch{throw new Error('商家图片接口响应格式无效');}if(response.headerChallenge||Number(payload?.code)===10000)throw Object.assign(new Error('请在商家后台完成人工验证后重试图片上传'),{verificationRequired:true});if(response.ok===false)throw new Error('商家图片接口请求失败：'+response.status);return payload;};
  const tokenFor=async scope=>{const key=scope.sellerId+':'+scope.region,cached=tokens.get(key);if(cached)try{const data=await cached;if(now()+60000<data.expiresAt)return data;}catch{}
    const pending=(async()=>{const token=parseImageUploadToken(await merchant('imageUploadToken',{seller_id:scope.sellerId},scope));return {token,expiresAt:imageTokenExpiresAt(token)||now()+300000,clockOffset:imageTokenClockOffset(token,now())};})();
    tokens.set(key,pending);pending.catch(()=>{if(tokens.get(key)===pending)tokens.delete(key);});return pending;};
  const request=async(url,options,scope,label,timeout=60000)=>{await assertScope(scope);const response=await fetcher(validUploadUrl(url),{...options,mode:'cors',credentials:'omit',signal:AbortSignal.timeout(timeout)});await assertScope(scope);let payload;
    try{payload=parseSellerJson(await response.text());}catch{if(label==='图片直传')payload={code:response.status};else throw new Error(label+'失败：图片服务返回的不是接口数据 ('+response.status+')，上传地址可能不对');}return {response,payload};};
  const imageRequest=async(url,options,scope,label)=>{const {response,payload}=await request(url,options,scope,label);if(!response.ok){const error=payload?.ResponseMetadata?.Error;throw new Error((label+'失败：'+response.status+(error?' '+(error.Code||'')+' '+(error.Message||''):'')).trim());}return payload;};
  return {async upload(candidate,scope){
    await assertScope(scope);if(typeof readImage!=='function')throw new Error('生成图片读取接口未接入');const image=await prepareImage(await readImage(candidate,scope));await assertScope(scope);
    const {token,clockOffset}=await tokenFor(scope),date=()=>new Date(now()+clockOffset);
    let canonicalUri=token.path;
    async function apply(){
      const {url,headers}=await signImageXRequest({method:'GET',host:token.host,path:token.path,canonicalUri,
        query:buildApplyImageUploadQuery(token.serviceId,image.bytes.length,nonce?.()),token,date:date()});
      return parseApplyImageUploadResponse(await imageRequest(url,{method:'GET',headers},scope,'申请图片上传'));
    }
    let address;
    try{address=await apply();}catch(error){
      if(token.path==='/'||!/SignatureDoesNotMatch/i.test(error.message))throw error;
      canonicalUri='/';address=await apply();
    }
    const crc=crc32Hex(image.bytes);
    const upload=async uploadHost=>{const {response,payload}=await request(buildTosUploadUrl(uploadHost,address.storeUri),{method:'POST',body:image.bytes,headers:{Authorization:address.auth,'Content-CRC32':crc,'Content-Type':'application/octet-stream','X-Storage-U':scope.sellerId}},scope,'图片直传',120000);
      if(!response.ok&&response.status>=500)throw Object.assign(new Error('图片直传失败 ('+response.status+')'),{retryable:true});assertTosUploadResponse(payload,crc);};
    try{await upload(address.uploadHost);}catch(error){if(!address.fallbackUploadHost||!error.retryable)throw error;await upload(address.fallbackUploadHost);}
    const body=JSON.stringify({SessionKey:address.sessionKey}),commit=await signImageXRequest({method:'POST',host:token.host,path:token.path,canonicalUri,query:buildCommitImageUploadQuery(token.serviceId),body,token,date:date()});
    const committed=parseCommitImageUploadResponse(await imageRequest(commit.url,{method:'POST',headers:commit.headers,body},scope,'提交图片上传'));
    return parseMultimediaImageResponse(await merchant('imageGet',{seller_id:scope.sellerId,image_uri:committed.uri,width:String(committed.width||image.width),height:String(committed.height||image.height)},scope),committed.uri);
  },clear(){tokens.clear();}};
}
