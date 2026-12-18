// Check harness data are independent from the live pair. No non-loopback access.
import {randomUUID} from 'node:crypto';
import {writeFile,readFile} from 'node:fs/promises';
import {pathToFileURL,fileURLToPath} from 'node:url';
import path from 'node:path';
import assert from 'node:assert/strict';
const folder=fileURLToPath(new URL('.',import.meta.url));
const name=process.argv[2];
assert.match(name,/^pair-r29-[A-Za-z0-9]{6}$/);
const root=path.join(folder,'..',name);
const {createOperationsService}=await import(pathToFileURL(path.join(root,'operations-service/server.mjs')));
const {PGlite}=await import(pathToFileURL(path.join(root,'operations-service/node_modules/@electric-sql/pglite/dist/index.js')));
const db=new PGlite();
const origin='http://127.0.0.1:38493',account={username:'r29-lan-test',password:randomUUID()};
const app=await createOperationsService({db,webOrigin:origin,...account,fixtureMode:true});
await new Promise((resolve,reject)=>app.once('error',reject).listen(38493,'127.0.0.1',resolve));
await writeFile(path.join(folder,'private-test2.json'),JSON.stringify({origin,...account}),{flag:'wx'});
console.log('Isolated preflight service ready');
let stopped=false;
async function stop(){
 if(stopped)return; stopped=true;
 app.closeAllConnections();await new Promise(resolve=>app.close(resolve));await db.close();
}
const poll=setInterval(async()=>{
 if(stopped)return clearInterval(poll);
 if((await readFile(path.join(folder,'preflight2','done.flag'),'utf8').catch(()=>'' )).trim()==='finish')await stop();
},3000);
poll.unref();
setTimeout(stop,70*60_000).unref();
