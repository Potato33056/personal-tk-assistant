// Only manufacturer catalogues supply automatic model names. Product compatibility
// still requires independent source evidence and the applied ERP SKU template.
export const PHONE_MODEL_SOURCES=Object.freeze([
  {id:'apple',name:'Apple',url:'https://support.apple.com/en-us/108044'},
  {id:'google',name:'Google Pixel',url:'https://support.google.com/pixelphone/answer/7158570?hl=en'},
  {id:'samsung',name:'Samsung Galaxy',url:'https://www.samsung.com/us/smartphones/'}
]);
const day=86400000;
const text=html=>String(html).replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi,' ').replace(/<[^>]*>/g,' ').replace(/&#(?:x([0-9a-f]+)|(\d+));/gi,(_,hex,num)=>String.fromCodePoint(parseInt(hex||num,hex?16:10))).replace(/&(?:nbsp|amp|quot|apos|lt|gt);/gi,entity=>({'&nbsp;':' ','&amp;':'&','&quot;':'"','&apos;':"'",'&lt;':'<','&gt;':'>'}[entity.toLowerCase()])).replace(/\s+/g,' ').trim();
export function parsePhoneModels(id,html){
  const clean=text(html);let names=[];
  if(id==='apple')names=[...String(html).matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].map(match=>text(match[1])).filter(name=>/^iPhone (?:\d{1,2}(?:e|s)?(?: Plus| Pro Max| Pro| mini)?|Air|Duo|SE(?: \([^)]*generation\))?)$/i.test(name));
  if(id==='google')names=[...clean.matchAll(/\bPixel (?:\d{1,2}a?(?: Pro XL| Pro Fold| Pro| XL)?|Fold)\b/g)].map(match=>match[0]);
  if(id==='samsung'){
    const headings=[...String(html).matchAll(/<h[23]\b[^>]*>([\s\S]*?)<\/h[23]>/gi)].flatMap(match=>text(match[1]).split('|').map((name,index)=>index&&/^\s*[SA]\d/.test(name)?'Galaxy '+name.trim():name.trim()));
    names=[...(clean+' '+headings.join(' ')).matchAll(/\bGalaxy (?:[SA]\d{1,2}(?:\+| Ultra| FE| Edge)?|Note\s?\d{1,2}(?:\+| Ultra)?|Z (?:Fold|Flip)\s?\d{1,2})(?: 5G)?/g)].map(match=>match[0].replace(/(Fold|Flip|Note)\s*(\d)/,'$1 $2'));
  }
  names=[...new Set(names)];
  if(names.length<3||names.length>200)throw new Error('官方机型目录格式已变化，请重新核对来源。');
  return names;
}
export function usableModelSources(catalog,now=Date.now()){
  return (Array.isArray(catalog?.sources)?catalog.sources:[]).filter(source=>source&&PHONE_MODEL_SOURCES.some(known=>known.id===source.id&&known.url===source.url)&&Number.isFinite(source.checkedAt)&&source.checkedAt<=now&&now-source.checkedAt<=90*day&&Array.isArray(source.models)&&source.models.length>=3&&source.models.length<=200&&source.models.every(name=>typeof name==='string'&&name.trim()&&name.length<=160));
}
export function effectiveModelSettings(settings,catalog,now=Date.now()){
  if(settings.modelsMode!=='auto')return {...settings};
  const sources=usableModelSources(catalog,now);
  return {...settings,latestModels:[...new Set(sources.flatMap(source=>source.models))],modelsReferenceUrl:sources[0]?.url||'',modelsReviewedOn:sources.length?new Date(Math.min(...sources.map(source=>source.checkedAt))).toISOString().slice(0,10):''};
}
export function createPhoneModelCatalog({storage,fetcher=globalThis.fetch,seedLoader,now=Date.now}={}){
  const key='workbench-phone-models-v1';let cached,inflight;
  async function current(){
    if(cached)return cached;
    const stored=(await storage.get(key))[key];
    cached=stored?.version===1&&Array.isArray(stored.sources)?stored:await seedLoader();
    return cached;
  }
  async function refresh(){
    if(inflight)return inflight;
    inflight=(async()=>{
      const previous=await current();
      const sources=await Promise.all(PHONE_MODEL_SOURCES.map(async source=>{
        try{
          const response=await fetcher(source.url,{credentials:'omit',redirect:'error',cache:'no-store',signal:AbortSignal.timeout(18000)});
          if(!response.ok)throw new Error('HTTP '+response.status);
          const html=await response.text();if(html.length>5000000)throw new Error('目录响应过大');
          return {...source,models:parsePhoneModels(source.id,html),checkedAt:now(),error:''};
        }catch(error){
          const old=(previous.sources||[]).find(item=>item?.id===source.id);
          return {...source,...(old?{models:old.models,checkedAt:old.checkedAt}:{}),error:String(error.message||'读取失败').slice(0,180)};
        }
      }));
      const next={version:1,sources,attemptedAt:now()};
      await storage.set({[key]:next});cached=next;return next;
    })().finally(()=>{inflight=null;});
    return inflight;
  }
  return {async get({force=false}={}){const value=await current();if(force)return refresh();if(!value.attemptedAt||now()-value.attemptedAt>day)void refresh().catch(()=>{});return value;}};
}
