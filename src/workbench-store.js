import {initialWorkbenchState,clone,fail} from './workbench-model.js';
const NAME='personal-tk-product-workbench-v1';
/** A synchronous mutator runs inside one readwrite transaction, including its read. */
export function createWorkbenchStore({indexedDB=globalThis.indexedDB,name=NAME}={}){
 let opening;
 const open=()=>opening??=new Promise((resolve,reject)=>{if(!indexedDB)return reject(fail('此浏览器无法使用商品工作台数据库。'));const r=indexedDB.open(name,1);r.onupgradeneeded=()=>r.result.createObjectStore('state');r.onsuccess=()=>{r.result.onversionchange=()=>{r.result.close();opening=null};resolve(r.result)};r.onerror=()=>{opening=null;reject(r.error)};});
 async function operate(mutator){const db=await open();return new Promise((resolve,reject)=>{const tx=db.transaction('state',mutator?'readwrite':'readonly'),object=tx.objectStore('state');let answer;const r=object.get('current');r.onsuccess=()=>{try{const state=r.result||initialWorkbenchState();answer=mutator?mutator(state):clone(state);if(answer?.then)throw new Error('Workbench transaction mutators must be synchronous');if(mutator){state.revision=(state.revision||0)+1;object.put(state,'current')}}catch(error){answer=error;tx.abort()}};tx.oncomplete=()=>resolve(clone(answer));tx.onabort=()=>reject(answer instanceof Error?answer:tx.error||new Error('工作台记录未能保存。'));tx.onerror=()=>{};});}
 return {read:()=>operate(),change:mutator=>operate(mutator),async close(){if(opening)(await opening).close();opening=null}};
}
export function createMemoryWorkbenchStore(value=initialWorkbenchState()){let state=clone(value),queue=Promise.resolve();return {read:async()=>{await queue;return clone(state)},change(mutator){const next=queue.then(()=>{const draft=clone(state),answer=mutator(draft);if(answer?.then)throw new Error('Synchronous transaction required');draft.revision++;state=draft;return clone(answer)});queue=next.catch(()=>{});return next;},close:async()=>{}};}
