import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {chromium,testChromeExecutable} from './browser-runtime.mjs';
const reports=path.resolve('reports'),extension=await fs.mkdtemp(path.join(reports,'image-replacement-worker-extension-')),profile=await fs.mkdtemp(path.join(reports,'image-replacement-worker-profile-'));
await fs.mkdir(path.join(extension,'src'));
for(const file of ['product-image-replacement-upload.js','seller-json.js'])await fs.copyFile(path.join('src',file),path.join(extension,'src',file));
await fs.writeFile(path.join(extension,'manifest.json'),JSON.stringify({manifest_version:3,name:'Local replacement bitmap regression',version:'1.0',background:{service_worker:'background.js',type:'module'}}));
await fs.writeFile(path.join(extension,'background.js'),`import {prepareProductReplacementImage} from './src/product-image-replacement-upload.js';
  self.probeBitmap=async()=>{const canvas=new OffscreenCanvas(600,600);canvas.getContext('2d').fillRect(0,0,600,600);const blob=await canvas.convertToBlob({type:'image/webp'});
  const prepared=await prepareProductReplacementImage({bytes:new Uint8Array(await blob.arrayBuffer()),mimeType:blob.type});
  const small=new OffscreenCanvas(599,600);small.getContext('2d').fillRect(0,0,599,600);const smallBlob=await small.convertToBlob({type:'image/png'});let rejected='';try{await prepareProductReplacementImage({bytes:new Uint8Array(await smallBlob.arrayBuffer()),mimeType:smallBlob.type});}catch(error){rejected=error.message;}
  return {bitmap:typeof createImageBitmap,canvas:typeof OffscreenCanvas,width:prepared.width,height:prepared.height,mimeType:prepared.mimeType,first:[...prepared.bytes.slice(0,2)],smallRejected:rejected};};`);
const context=await chromium.launchPersistentContext(profile,{executablePath:testChromeExecutable(reports),headless:true,ignoreDefaultArgs:['--disable-extensions'],args:['--disable-extensions-except='+extension,'--load-extension='+extension,'--enable-unsafe-extension-debugging']});
try{
  let worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker',{timeout:2000}).catch(()=>null);
  if(!worker){const page=context.pages()[0]||await context.newPage(),cdp=await context.newCDPSession(page);await cdp.send('Extensions.loadUnpacked',{path:extension});worker=context.serviceWorkers()[0]??await context.waitForEvent('serviceworker');}
  const result=await worker.evaluate(()=>self.probeBitmap());assert.equal(result.bitmap,'function');assert.equal(result.canvas,'function');assert.equal(result.width,600);assert.equal(result.height,600);assert.equal(result.mimeType,'image/jpeg');assert.deepEqual(result.first,[255,216]);assert.match(result.smallRejected,/599×600.*600×600/);
  const report={realNetworkRequests:0,realUpload:false,realProductWrites:false,serviceWorker:true,...result};await fs.writeFile(path.join(reports,'product-image-replacement-worker-check.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
}finally{await context.close();}
