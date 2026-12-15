// Public image identifiers and comparison primitives from the 3.3.2
// product-fingerprint contract. These values alone do not classify a product.
export const PRODUCT_FP_ALGO='area32-dct64-v1';
export function productImageAddress(value) {
  if (typeof value!=='string' || !/^https:\/\//i.test(value)) return null;
  try {
    const url=new URL(value);
    if (url.username||url.password||url.port||!/(^|\.)(ibyteimg\.com|tiktokcdn(?:-us|-eu)?\.com)$/i.test(url.hostname)) return null;
    const uri=url.pathname.slice(1).split('~')[0].slice(0,255);
    if (!uri) return null;
    url.hash='';
    url.pathname=url.pathname.replace(/~tplv-([a-z0-9]+)-.+/i,'~tplv-$1-resize-jpeg:300:300.jpeg');
    return {uri,url:url.href};
  } catch {return null;}
}

export function normalizedTitle(text) {
  return text.normalize('NFKC').toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
export function titleSimilarity(a,b) {
  const tokens=s=>new Set(normalizedTitle(s).split(' ').filter(Boolean));
  const left=tokens(a), right=tokens(b);
  let common=0,total=0;
  for(const token of new Set([...left,...right])) {
    const weight=/\p{N}/u.test(token)?2:1;
    total+=weight;
    if(left.has(token) && right.has(token)) common+=weight;
  }
  return total?common/total:0;
}

const cosines=Float64Array.from({length:256},(_,i)=>Math.cos((2*(i%32)+1)*Math.floor(i/32)*Math.PI/64));
function hashBlock(gray) {
  // Accumulate in raster order. Re-associating the separable transform
  // changes bit ties on solid pixels and near-uniform product photos.
  const coeffs=new Float64Array(64);
  for(let n=0;n<64;n++) {
    const row=Math.floor(n/8),column=n%8;
    let sum=0;
    for(let y=0;y<32;y++) {
      const cy=cosines[row*32+y];
      for(let x=0;x<32;x++) sum+=gray[y*32+x]*cosines[column*32+x]*cy;
    }
    coeffs[n]=sum*(column?1:Math.SQRT1_2)*(row?1:Math.SQRT1_2);
  }
  const median=coeffs.slice(1).sort()[31];
  let bits=0n;
  for(let bit=1;bit<64;bit++) if(coeffs[bit]>median) bits|=1n<<BigInt(bit);
  return bits.toString(16).padStart(16,'0');
}

function sample(gray,stride,left,top,w,h) {
  const out=new Uint8Array(1024);
  for(let i=0;i<1024;i++) {
    const u=i%32,v=Math.floor(i/32);
    const x0=u*w/32,x1=(u+1)*w/32,y0=v*h/32,y1=(v+1)*h/32;
    let intensity=0,weight=0;
    for(let y=Math.floor(y0);y<y1;y++) {
      const dy=Math.min(y1,y+1)-Math.max(y0,y);
      for(let x=Math.floor(x0);x<x1;x++) {
        const dx=Math.min(x1,x+1)-Math.max(x0,x);
        intensity+=gray[(y+top)*stride+x+left]*dx*dy;
        weight+=dx*dy;
      }
    }
    out[i]=Math.round(intensity/weight);
  }
  return out;
}

export function imageFingerprint(data,width,height,channels=4) {
  if (![width,height].every(n=>Number.isSafeInteger(n)&&n>0) || ![3,4].includes(channels) ||
      data?.length!==width*height*channels) throw Error('商品图像尺寸无效');
  const gray=new Float64Array(width*height);
  const corners=[0,width-1,width*(height-1),width*height-1];
  const color=[0,1,2].map(c=>corners.reduce((sum,i)=>sum+data[i*channels+c],0)/4);
  let x0=width,x1=-1,y0=height,y1=-1;
  for(let i=0;i<gray.length;i++) {
    const pos=i*channels;
    const r=data[pos],g=data[pos+1],b=data[pos+2];
    gray[i]=.299*r+.587*g+.114*b;
    if(Math.abs(r-color[0])>24 || Math.abs(g-color[1])>24 || Math.abs(b-color[2])>24) {
      const x=i%width,y=Math.floor(i/width);
      x0=Math.min(x0,x);x1=Math.max(x1,x);
      y0=Math.min(y0,y);y1=Math.max(y1,y);
    }
  }
  const pixels=sample(gray,width,0,0,width,height);
  const mean=pixels.reduce((a,b)=>a+b,0)/pixels.length;
  const variance=pixels.reduce((a,b)=>a+(b-mean)**2,0)/pixels.length;
  const hash=hashBlock(pixels);
  const w=x1-x0+1,h=y1-y0+1;
  const crop=w>=width*.2 && h>=height*.2 && (w<width*.98 || h<height*.98);
  const trimmed=crop?hashBlock(sample(gray,width,x0,y0,w,h)):null;
  return {algo:PRODUCT_FP_ALGO,hash,trimHash:trimmed===hash?null:trimmed,lowInformation:variance<25};
}

export function imageDistance(left,right) {
  let best=64;
  for(const x of [left.hash,left.trimHash].filter(Boolean)) for(const y of [right.hash,right.trimHash].filter(Boolean)) {
    if(!/^[a-f0-9]{16}$/.test(x)||!/^[a-f0-9]{16}$/.test(y)) throw Error('商品指纹格式错误');
    let bits=BigInt('0x'+x)^BigInt('0x'+y);
    let count=0;
    while(bits) { bits&=bits-1n;count++; }
    best=Math.min(best,count);
  }
  return best;
}

export async function readFingerprint(value) {
  const target=productImageAddress(value);
  if(!target) return null;
  let bitmap;
  try {
    const response=await fetch(target.url,{credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(15000)});
    if(!response.ok) return null;
    bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
    const {width,height}=bitmap;
    const ctx=new OffscreenCanvas(width,height).getContext('2d',{willReadFrequently:true});
    ctx.drawImage(bitmap,0,0);
    return imageFingerprint(ctx.getImageData(0,0,width,height).data,width,height);
  } catch {return null;}
  finally {bitmap?.close();}
}
