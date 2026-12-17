import {chromium,testChromeExecutable} from '../../tests/browser-runtime.mjs';
import {captureTestMedia} from '../../tests/operations-publishing-media.mjs';
import {fileURLToPath} from 'node:url';
import {mkdir,writeFile} from 'node:fs/promises';
const out=new URL('./out/模拟素材/',import.meta.url);
const browser=await chromium.launch({executablePath:testChromeExecutable(fileURLToPath(new URL('../',import.meta.url))),
  headless:true,args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND']});
try{
 const page=await browser.newPage();
 await page.route('**/*',r=>r.abort());
 const {video,cover}=await captureTestMedia(page);
 await mkdir(out,{recursive:true});
 for(const {name,buffer} of [video,cover]){
   await writeFile(new URL(name,out),buffer,{flag:'wx'});
   console.log(name,buffer.length);
 }
}finally{await browser.close();}
