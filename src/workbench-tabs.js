const storageKey='workbench-owned-tabs-v1';
const pools=new WeakMap();

export function workbenchTabPool(chromeApi){
  const storage=chromeApi.storage?.session;
  if(!storage)return null;
  if(pools.has(chromeApi))return pools.get(chromeApi);
  const leases=new Map();
  let queue=Promise.resolve();
  const serial=fn=>{
    const work=queue.then(fn);
    queue=work.catch(()=>{});
    return work;
  };
  const read=async()=> (await storage.get(storageKey))[storageKey]||[];
  const write=entries=>storage.set({[storageKey]:entries});
  const get=id=>chromeApi.tabs.get(id).catch(()=>null);
  const inScope=(entry,scope,kind)=>entry.accountId===scope.accountId&&entry.windowId===scope.windowId&&entry.kind===kind;
  const owned=(tab,entry)=>tab&&tab.windowId===entry.windowId;
  const idle=tab=>!tab.active&&!tab.pinned&&!tab.pendingUrl&&tab.status==='complete';

  const pool={
    take(scope,owner,kind,preferred,accept,protectedTabs,open){
      return serial(async()=>{
        let entries=await read();
        const protectedIds=await protectedTabs();
        const options=entries.filter(entry=>inScope(entry,scope,kind)).sort((a,b)=>Number(b.id===preferred)-Number(a.id===preferred)||b.touched-a.touched);
        for(const entry of options){
          const tab=await get(entry.id);
          if(!owned(tab,entry)){
            // A tab moved to another window becomes user-managed.
            entries=entries.filter(item=>item!==entry);
            continue;
          }
          const lease=leases.get(entry.id);
          if(lease===owner&&!protectedIds.has(entry.id))return {tab,reused:true,held:true};
          if(lease||protectedIds.has(entry.id)||!idle(tab)||!accept(tab.url))continue;
          leases.set(entry.id,owner);
          return {tab,reused:true,held:false};
        }
        const tab=await open();
        leases.set(tab.id,owner);
        await write([...entries,{...scope,kind,id:tab.id,touched:Date.now()}]);
        return {tab,reused:false,held:false};
      });
    },
    record(scope,kind,tabId,document){
      return serial(async()=>{
        const entries=await read(),entry=entries.find(item=>item.id===tabId&&inScope(item,scope,kind));
        if(!entry)return;
        Object.assign(entry,{url:document.url,documentId:document.documentId,touched:Date.now()});
        await write(entries);
      });
    },
    register(scope,kind,tab){
      return serial(async()=>{
        const entries=await read();
        await write([...entries.filter(entry=>entry.id!==tab.id),{...scope,kind,id:tab.id,touched:Date.now()}]);
      });
    },
    release(scope,owner,retained,protectedTabs,verify,onClosed){
      return serial(async()=>{
        const used=new Set();
        for(const [id,lease] of leases)if(lease===owner){used.add(id);leases.delete(id);}
        if(!used.size||!chromeApi.tabs.remove)return;
        const entries=await read(),protectedIds=await protectedTabs(),reaped=new Set();
        for(const entry of entries){
          const keep=retained[entry.kind];
          if(!inScope(entry,scope,entry.kind)||!used.has(keep)||entry.id===keep||protectedIds.has(entry.id)||leases.has(entry.id))continue;
          if((await get(keep))?.windowId!==scope.windowId)continue;
          const tab=await get(entry.id);
          if(!owned(tab,entry)){reaped.add(entry.id);continue;}
          if(!idle(tab)||!entry.documentId||tab.url!==entry.url||!await verify(tab,entry))continue;
          const current=await get(entry.id);
          if(!owned(current,entry)||!idle(current)||current.url!==entry.url||(await protectedTabs()).has(entry.id))continue;
          try{await chromeApi.tabs.remove(entry.id);}catch{continue;}
          reaped.add(entry.id);
          await onClosed(entry.kind,entry.id);
        }
        if(reaped.size)await write(entries.filter(entry=>!reaped.has(entry.id)));
      });
    }
  };
  pools.set(chromeApi,pool);
  return pool;
}
