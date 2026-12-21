// A spanning worker can see regular and private tabs at the same time.
export const sameBrowserContext=(chrome,tab)=>Boolean(tab?.incognito)===Boolean(chrome.extension?.inIncognitoContext);

// A tab ID and URL survive same-URL reloads. Only the current top document
// can supply a seller context for an automatic read.
export async function sellerDocument(chrome,tabId,url) {
  const frame=await chrome.webNavigation.getFrame({tabId,frameId:0}).catch(()=>null);
  if(frame?.url===url && !frame.errorOccurred && (!frame.documentLifecycle || frame.documentLifecycle==='active')) {
    return frame.documentId;
  }
}

export async function discoverSellerPages(chrome,epochs,isMerchant) {
  const tabs=await chrome.tabs.query({status:'complete',discarded:false});
  const candidates=tabs.filter(t=>t.id>0 && !t.discarded && !t.frozen && !t.pendingUrl &&
    sameBrowserContext(chrome,t) && isMerchant(t.url))
    .sort((a,b)=>Number(b.active===true)-Number(a.active===true));
  const pages=await Promise.all(candidates.map(async({id,url})=>{
    const epoch=epochs.get(id)||0;
    const documentId=await sellerDocument(chrome,id,url);
    if(!documentId || (epochs.get(id)||0)!==epoch)return;
    return {sender:{tab:{id,url},url,frameId:0,documentId},epoch};
  }));
  return pages.filter(Boolean);
}
