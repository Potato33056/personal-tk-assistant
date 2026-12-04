import {fail,fingerprint,safeProductImage,compact,hasModel,expandModels} from './workbench-model.js';
import {createMiaoshouImageHistory} from './miaoshou-page-tools-history.js';

export const shortcutTitleKey=(accountScope,source,id,site)=>'personal:miaoshouTitleResult:'+JSON.stringify([accountScope,source,id,site||'']);
const shortcutError=message=>fail(message,'WORKBENCH_SHORTCUT_REVIEW');

export function checkShortcutTitle(title,rules){
 if(typeof title!=='string'||title.trim().length<25||title.trim().length>255)
  throw shortcutError('快捷标题须为 25–255 字符，请先检查快捷标题。');
 if((rules.forbidden_terms||[]).some(term=>compact(title).includes(compact(term))))
  throw shortcutError('快捷标题含禁用词，请先复核。');
 return title.trim();
}

export function shortcutDraft(draft,title,models,sku){
 return {...draft,title,models:models.filter(model=>hasModel(title,model)&&hasModel(expandModels(sku.join('\n')),model))};
}

export function shortcutImages(sourceUrls,choices){
 const additions=choices.map(item=>item.url);
 const images=[...sourceUrls,...new Set(additions.filter(url=>!sourceUrls.includes(url)))];
 if(!images.length||images.length>30||images.some(url=>!safeProductImage(url)))
  throw shortcutError('来源图和选中的快捷结果须为有效 HTTPS 图片，合计最多 30 张。请先复核图片。');
 return images.slice(sourceUrls.length);
}

export function createWorkbenchShortcutReader({storage,readTask}){
 const history=createMiaoshouImageHistory({storage,readTask});
 return async function shortcutChoices(scope){
  const {accountId,erpId,site,shopId}=scope;
  if(!accountId||!erpId||!['MX','TIKTOKGLOBAL'].includes(site)||site==='MX'&&!shopId||site==='TIKTOKGLOBAL'&&shopId)
   throw shortcutError('快捷结果必须属于同一件 TikTok 待发布商品及其当前墨西哥或通用编辑范围。');
  const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('account:'+accountId));
  const accountScope=Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
  const titleKey=shortcutTitleKey(accountScope,'tiktok',erpId,site),pendingKey='miaoshou-page-pending:'+accountScope;
  const titleRunKey='miaoshou-generation:'+accountScope+':'+JSON.stringify(['tiktok',erpId,['title',site]]);
  const local=await storage.get([titleKey,pendingKey,titleRunKey]);
  if(local[pendingKey])throw shortcutError('妙手快捷工具仍有待核对的写入，请先在原工具核验。');
  const choices=[],saved=local[titleKey];
  if(saved?.titleOptimized===true&&saved.site===site&&(Array.isArray(saved.shopIds)?saved.shopIds.includes(shopId):site==='TIKTOKGLOBAL')&&
     (!local[titleRunKey]||local[titleRunKey].status==='confirmed')){
   const ref={kind:'title',site,receipt:saved.actionId||fingerprint(saved)};
   choices.push({ref,kind:'title',title:saved.optimizedTitle,originalTitle:saved.originalTitle,site,shopId});
  }
  for(const entry of await history.list({accountScope,source:'tiktok',productId:erpId})){
   if(entry.accountId!==accountId||entry.accountScope!==accountScope||entry.source!=='tiktok'||entry.productId!==erpId||
      !['edit','studio'].includes(entry.job)||entry.active||entry.blocked||entry.failed||
      entry.scope?.site!==site||(entry.scope.shopId||'')!==shopId)continue;
   for(const slot of entry.slots){
    const saved=slot.receipt,candidate=slot.candidates.find(candidate=>candidate.ref===saved?.candidateRef);
    if(!slot.written||!candidate?.available||!['main','sku','detail'].includes(slot.kind)||
       !Number.isInteger(saved.targetIndex)||saved.targetIndex<0||!saved.currentUrl)continue;
    const ref={kind:'image',historyKey:entry.key,slotKey:slot.key,receipt:fingerprint(saved)};
    choices.push({ref,kind:'image',site,shopId,job:entry.job,position:slot.kind,index:saved.targetIndex,url:saved.currentUrl});
   }
  }
  return choices;
 };
}

export function resolveShortcutRefs(refs,choices,rules){
 const picked=refs.map(ref=>choices.find(choice=>fingerprint(choice.ref)===fingerprint(ref)));
 if(picked.some(value=>!value))throw shortcutError('快捷结果已变化，或与账号、商品、站点或店铺不符，请重新选择。');
 const titles=picked.filter(choice=>choice.kind==='title'),images=picked.filter(choice=>choice.kind==='image');
 if(titles.length>1||new Set(images.map(image=>image.position+':'+image.index)).size!==images.length)
  throw shortcutError('选择的快捷结果在同一图位或标题字段发生冲突，请只保留一个。');
 if(titles.length&&(typeof titles[0].originalTitle!=='string'||!titles[0].originalTitle.trim()))
  throw shortcutError('快捷标题缺少可核对的原始标题，请先复核原回执。');
 return {title:titles.length?checkShortcutTitle(titles[0].title,rules):'',originalTitle:titles[0]?.originalTitle,images,picked};
}
