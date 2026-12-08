/* Rules ported from the original workbench core.py, phone_case.py and engine.py. */
export const WORKBENCH_VERSION=1;
export const WORKBENCH_DEFAULTS=Object.freeze({temporaryShop:'',modelsMode:'auto',latestModels:[],modelsReferenceUrl:'',modelsReviewedOn:'',minimumConfidence:.9,maxApiCalls:30,maxCallsPerProduct:4});
export const WORKBENCH_STATUSES=Object.freeze({collected:'待改品',saved_verified:'待上架',needs_review:'待复核',published:'已上架',submitted:'上架处理中',publish_unknown:'上架待核对',publish_failed:'上架失败',collecting:'采集中',processing:'改品中',saving:'保存中',candidate:'待处理'});
export const clone=value=>structuredClone(value);
export const fail=(message,code='WORKBENCH_INVALID')=>Object.assign(new Error(message),{code,requestNotSent:true});
export const cleanText=(value,max=2000)=>typeof value==='string'?value.trim().slice(0,max):'';
export function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,canonical(value[k])]));return value;}
export const fingerprint=value=>JSON.stringify(canonical(value));
export function sourceId(value){let u;try{u=new URL(value);}catch{throw fail('请使用希音墨西哥站商品详情链接。');}const m=u.pathname.match(/(?:-p-|\/p-p-)(\d{1,20})\.html$/);if(u.protocol!=='https:'||!['www.shein.com.mx','shein.com.mx'].includes(u.hostname)||u.port||u.username||u.password||!m)throw fail('请使用希音墨西哥站商品详情链接。');return m[1];}
export const sourceUrl=sid=>'https://www.shein.com.mx/p-p-'+sid+'.html';
export function cleanSettings(input={},previous=WORKBENCH_DEFAULTS){
  if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!Object.hasOwn(WORKBENCH_DEFAULTS,k)))throw fail('工作台设置包含不支持的字段。');
  const s={...clone(WORKBENCH_DEFAULTS),...clone(previous),...clone(input)};
  if(!Object.hasOwn(input,'modelsMode')&&!Object.hasOwn(previous,'modelsMode'))s.modelsMode=s.latestModels?.length?'manual':'auto';
  if(!Object.hasOwn(input,'modelsMode')&&previous===WORKBENCH_DEFAULTS&&input.latestModels?.length)s.modelsMode='manual';
  if(!['auto','manual'].includes(s.modelsMode))throw fail('请选择有效的机型资料模式。');
  s.temporaryShop=cleanText(s.temporaryShop,160);s.modelsReferenceUrl=cleanText(s.modelsReferenceUrl);s.modelsReviewedOn=cleanText(s.modelsReviewedOn,10);
  if(!Array.isArray(s.latestModels)||s.latestModels.some(v=>typeof v!=='string'||!v.trim()||v.length>160))throw fail('最新机型需要为非空名称列表。');
  s.latestModels=[...new Set(s.latestModels.map(v=>v.trim()))];
  if(!Number.isFinite(s.minimumConfidence)||s.minimumConfidence<.5||s.minimumConfidence>1)throw fail('置信度需要在 0.90–1 之间。');
  s.minimumConfidence=Math.max(WORKBENCH_DEFAULTS.minimumConfidence,s.minimumConfidence);
  for(const [field,max] of [['maxApiCalls',1000],['maxCallsPerProduct',10]])if(!Number.isSafeInteger(s[field])||s[field]<1||s[field]>max)throw fail('AI 调用次数超出原工作台支持范围。');
  return s;
}
export function validateEditSettings(s,now=Date.now()){if(!s.temporaryShop)throw fail('请先选择已授权的改品店铺。');let u;try{u=new URL(s.modelsReferenceUrl);}catch{}if(!s.latestModels.length||u?.protocol!=='https:'||u.username||u.password)throw fail(s.modelsMode==='auto'?'自动机型资料尚未就绪，请在工作台设置中更新资料。':'请填写最新机型和 HTTPS 核对来源。');const date=Date.parse(s.modelsReviewedOn+'T00:00:00Z'),local=new Date(now),today=Date.UTC(local.getFullYear(),local.getMonth(),local.getDate()),age=(today-date)/86400000;if(!/^\d{4}-\d{2}-\d{2}$/.test(s.modelsReviewedOn)||!Number.isFinite(age)||age<0||age>90||new Date(date).toISOString().slice(0,10)!==s.modelsReviewedOn)throw fail('最新机型资料需要重新核对，日期须在近 90 天内。');}
export const compact=t=>String(t??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]/gu,'');
export const words=t=>String(t??'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/([a-z])(\d)/g,'$1 $2').replace(/(\d)([a-z])/g,'$1 $2').replace(/\bpromax\b/g,'pro max').replace(/\+/g,' plus ').replace(/[^a-z0-9]+/g,' ').trim();
export function preferredSupportedModels(models,settings){
  const known=models.filter(model=>settings.latestModels.some(name=>words(name)===words(model)));
  if(settings.modelsMode!=='auto')return known;
  // Manufacturer order is retained in the catalogue. Prefer the newest model
  // that this particular source AND its applied SKU template actually support.
  const ordered=settings.latestModels.filter(name=>known.some(model=>words(name)===words(model)));
  if(!ordered.length)return [];
  const first=words(ordered[0]),family=first.match(/^(iphone|pixel|galaxy [a-z]+)/)?.[0],generation=first.match(/\d+/)?.[0];
  return known.filter(model=>{const name=words(model);return name.startsWith(family||first)&&(generation?name.match(/\d+/)?.[0]===generation:name===first);});
}
const escapeRE=t=>t.replace(/[.*+?^$()|[\]{}\\]/g,'\\$&');
export function hasModel(text,model){return new RegExp('(?<!\\w)'+escapeRE(words(model))+'(?!\\w|\\s+(?:pro|max|plus|ultra|mini|fe|air|e)\\b)').test(words(text));}
export function expandModels(text){const out=[String(text??'')];for(const line of String(text??'').split('\n'))if(/^iphone\s/i.test(line.trim()))out.push(...line.trim().replace(/^iphone\s*/i,'').split('/').map(x=>'iPhone '+x.trim()));return out.join('\n');}
export function safeProductImage(value){
  try{
    const url=new URL(value),host=url.hostname.replace(/\.$/,'');
    if(url.protocol!=='https:'||url.username||url.password||!host.includes('.')||/^\d+(?:\.\d+){3}$/.test(host)||/\.(?:local|localhost|lan|internal|home)$/.test(host))return '';
    return url.href;
  }catch{return '';}
}
export function screenPhoneCase(e,catalog){const title=cleanText(e?.title,400),category=cleanText(e?.category,700),features=cleanText(e?.features,4000),image=safeProductImage(e?.image),r={title,category,features,image,accepted:false,reason:''};if(!title||!image)return {...r,reason:'来源详情缺少商品标题或可核对的主图。'};const h=words(title),c=words(category),product=h.split(/\b(?:con|incluye|with|includes|y|and)\b/)[0],imageName=words(e.imageLabel).split(/\b(?:con|incluye|with|includes|y|and)\b/)[0];const other=/\b(?:lenceria|brasieres?|sostenes?|bragas?|panties|panty|trusas?|ropa interior|calzoncillos?|boxers?|bralettes?|bikinis?|camisetas?|blusas?|pantalones?|vestidos?|leggings|faldas?|chaquetas?|sueteres?|sudaderas?|lingerie|underwear|bra|shirt|t shirt|blouse|pants|dress|swimwear|clothing|tablet|ipad|airpods|auriculares|laptops?|almohadas?|cojines?|edredon|screen protector|tempered glass protector|watch band|bolsos? para celular|protectores? (?:de |para )?(?:pantalla|lente|camara))\b/;if([product,c,imageName].some(t=>other.test(t)))return {...r,reason:'来源详情显示为服装、其他设备或配件，已跳过。'};if(!/\b(?:fundas?|carcasas?|estuches?|cases?)\b/.test(h)||!/\b(?:moviles?|celulares?|telefonos?|phone|smartphone|iphone|galaxy|redmi|xiaomi|huawei|pixel|motorola|oppo|honor|oneplus|poco)\b/.test(h+' '+c+' '+words(features))||/^(?:(?:\d+|una?|pieza|set|pcs) )*(?:cordon|correa|colgante|bolso|strap|lanyard)\b/.test(h))return {...r,reason:'来源详情未能确认是手机保护壳，已跳过。'};const text=words([title,category,features].join(' ')),names=(catalog?.entries||[]).map(x=>x.name).filter(x=>!x.includes('平板'));const groups=[[/\btpu\b|termoplastico de poliuretano|thermoplastic polyurethane/,['TPU']],[/\b(?:acrilico|acrylic|policarbonato|polycarbonate|pc)\b/,['亚克力','PC']],[/\b(?:magnetica|magnetico|magsafe|magnetic)\b/,['磁吸']],[/\b(?:transparente|transparent|clear)\b/,['透明']],[/\b(?:con soporte|kickstand|with stand)\b/,['支架']],[/\b(?:con tarjetero|billetera|card holder|wallet case)\b/,['卡包']],[/\b(?:cuero|piel sintetica|piel artificial|pu leather|leather)\b/,['皮壳','贴皮']],[/\b(?:esquinas reforzadas|reinforced corners|air cushion)\b/,['四角防摔','气囊']],[/\b(?:pedreria|rhinestones|cristales decorativos)\b/,['闪钻','水钻']],[/\b(?:ondulada|wavy|bordes ondulados)\b/,['波浪','波漾']],[/\b(?:electrochapad[oa]|galvanizad[oa]|electroplated)\b/,['电镀']]];return groups.some(([re,f])=>re.test(text)&&names.some(n=>f.some(v=>n.includes(v))))?{...r,accepted:true}:{...r,reason:'来源详情的材质或壳型无法对应到参考表，已跳过。'};}
const catalogBrackets=new Map([['(',')'],['[',']'],['{','}'],['〔','〕'],['〈','〉'],['《','》'],['「','」'],['『','』']]);
const catalogClosingBrackets=new Set(catalogBrackets.values());
function normalizeCatalogName(name){
  if(typeof name!=='string')return '';
  const text=name.trim().replace(/[\uff01-\uff5e\uff61-\uff65]/gu,char=>char.normalize('NFKC'))
    .replaceAll('【','[').replaceAll('】',']');
  const closers=[];
  for(const char of text){
    if(catalogBrackets.has(char))closers.push(catalogBrackets.get(char));
    else if(catalogClosingBrackets.has(char)&&closers.pop()!==char)return '';
  }
  return text+closers.reverse().join('');
}
export function resolveCatalogEntry(entries,name){
  if(typeof name!=='string'||!name.trim())return null;
  const exact=entries.filter(entry=>entry.name===name);
  if(exact.length)return exact.length===1?exact[0]:null;
  const normalized=normalizeCatalogName(name);
  if(!normalized)return null;
  const matches=entries.filter(entry=>normalizeCatalogName(entry.name)===normalized);
  return matches.length===1?matches[0]:null;
}
function catalogEvidence(entries){
  return entries.map(({name,legacy_name,sha256})=>{
    const legacy=normalizeCatalogName(legacy_name);
    // A spelling repair keeps existing analysis tied to the same reference image.
    return [legacy&&legacy===normalizeCatalogName(name)?legacy_name:name,sha256];
  });
}
export function analysisFingerprint(a,s,c){const {_review,_receipt,_imageHashes,...assessment}=a;return fingerprint({analysis:assessment,source:{text:s.text,sku:s.sku,urls:s.urls,imageHashes:s.imageHashes||[]},catalog:catalogEvidence(c.entries)});}
export function validateAnalysis(a,s,c,settings,review){
  if(!a||!resolveCatalogEntry(c.entries,a.template_name))throw fail('壳型或材质未在用户参考表中唯一匹配。');
  if(!Array.isArray(a.image_issues)||typeof a.needs_review!=='boolean'||!Number.isFinite(a.confidence)||a.confidence<0||a.confidence>1)
    throw fail('识图结果格式不完整。');
  const reviewed=review?.confirmed===true&&review.fingerprint===analysisFingerprint(a,s,c);
  const threshold=Math.max(WORKBENCH_DEFAULTS.minimumConfidence,settings.minimumConfidence??0);
  if(a.image_issues.length||a.needs_review||(a.confidence<threshold&&!reviewed))
    throw fail('来源图有风险或材质不确定，请先复核。','WORKBENCH_REVIEW');
  if(!cleanText(a.material_evidence)||!cleanText(a.case_type))throw fail('缺少可核对的材质或壳型依据。');
  if(!Array.isArray(a.supported_models)||!a.supported_models.length||a.supported_models.length>14)throw fail('来源机型证据不完整。');
  for(const m of a.supported_models)
    if(typeof m.name!=='string'||typeof m.evidence!=='string'||!m.name.trim()||!m.evidence.trim()||!s.text.includes(m.evidence)||!hasModel(expandModels(m.evidence),m.name))
      throw fail('来源机型证据无法核对。');
  return [...new Set(a.supported_models.map(x=>x.name))];
}
export function validateDraft(d,models,sku,settings,rules){if(!d||typeof d.title!=='string'||!d.title.trim()||typeof d.description!=='string'||!d.description.trim()||!Array.isArray(d.models)||!d.models.length||new Set(d.models).size!==d.models.length)throw fail('文案结果不完整。');if(d.title.length>Math.min(300,rules.title_max_characters||300))throw fail('标题超过 300 字符。');if(d.description.length>6000)throw fail('描述超过原工作台支持范围。');for(const text of [d.title,d.description,sku.join('\n')])if((rules.forbidden_terms||[]).some(term=>compact(text).includes(compact(term))))throw fail('文案或 SKU 含禁用词，请复核。');const supported=models.filter(m=>hasModel(expandModels(sku.join('\n')),m));if(!d.models.every(m=>supported.includes(m)&&hasModel(d.title,m)))throw fail('文案机型未同时得到来源与当前 SKU 支持。');for(const token of (d.title+'\n'+d.description).matchAll(/(?:iphone|galaxy|pixel)\s*[a-z]*\d+(?:\s*(?:pro\s*max|pro|plus|ultra|mini|fe|air|a|e|\+))?(?:\s*5g)?/gi))if(!supported.some(x=>words(x)===words(token[0])))throw fail('文案出现未核实的机型。');if(settings.modelsMode==='auto'&&settings.latestModels.some(model=>hasModel(d.title+'\n'+d.description,model)&&!supported.some(name=>words(name)===words(model))))throw fail('文案出现来源与 SKU 未共同支持的官方机型。');if(!d.models.some(m=>preferredSupportedModels(supported,settings).includes(m)))throw fail(settings.modelsMode==='auto'?'没有覆盖官方目录中已核实且实际支持的优先机型，请核对来源和 SKU。':'没有覆盖已配置的最新且实际支持的机型。');return d;}
export const collectionSourceId=row=>String(row.collectionReceiptSourceId||row.sid);
export function productFingerprint(products,shop,accountId){return fingerprint({products:products.map(x=>({id:x.id,sid:x.sid,...(x.collectionReceiptSourceId?{collectionReceiptSourceId:x.collectionReceiptSourceId}:{}),version:x.version,verified:x.verified,draft:x.draft,template:x.template,sourceImages:x.sourceImages,shortcutImageUrls:x.shortcutImageUrls,accountId:x.accountId})),shop,site:'MX',accountId});}
export function initialWorkbenchState(){return {version:WORKBENCH_VERSION,revision:0,settings:clone(WORKBENCH_DEFAULTS),products:[],runs:[],approvals:[],capability:null,events:[],runtime:{}};}
export function classifyWorkbenchIssue(error,row={},stage='',runId=''){
  const message=cleanText(error?.message||'操作未完成，请核对当前商品。',1200),code=String(error?.code||'WORKBENCH_ERROR');
  let kind='failure';
  if(error?.verification||error?.waiting)kind='verification';
  else if(row.pending||error?.outcomeUnknown||['submitted','publish_unknown'].includes(row.status))kind='unknown';
  else if(code==='WORKBENCH_SOURCE_REVIEW')kind='skip';
  else if(code==='WORKBENCH_PERMISSION'||error?.origins?.length)kind='permission';
  else if(/REVIEW|SOURCE_CHANGED|AI_RESPONSE|SCOPE|BUDGET|CAPABILITY|AI_CONFIG/.test(code))kind='review';
  return {kind,code,stage,message,runId,retryable:['failure','permission','review'].includes(kind)&&!row.pending};
}
export function verificationDifferences(actual,expected){
  return ['title','description','images','sku'].filter(field=>fingerprint(actual?.[field])!==fingerprint(expected?.[field]));
}
export function workbenchAnalysisProvenance(source,signature,settings,resources){return fingerprint({version:2,source:{text:source.text,urls:source.urls,sku:source.sku,imageHashes:source.imageHashes||[]},signature,latestModels:settings.latestModels,catalog:catalogEvidence(resources.catalog.entries),rules:resources.rules});}
export function workbenchCopyProvenance(analysis,source,sku,signature,settings,resources){return fingerprint({version:2,analysis:analysisFingerprint(analysis,source,resources.catalog),sku,signature,latestModels:settings.latestModels,...(settings.modelsMode==='auto'?{modelsMode:'auto',modelPolicy:1}:{}),rules:resources.rules});}
