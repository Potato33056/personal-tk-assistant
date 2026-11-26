// d651eb65228b7a63ab50 and api__background__aeUlp:550–552: public GET, no author login.
export const ORIGINAL_VERSION_URLS=['https://vi.91jiguang.com/api/plugin/version-list','https://vi2.91jiguang.com/api/plugin/version-list'];
export const VERSION_LOG_TYPES={feature:'新功能',fix:'修复',improve:'优化',optimize:'性能',breaking:'重要'};
export function sortOriginalVersions(payload){
  if(payload&&Object.hasOwn(payload,'code')&&(payload.code!==0||!payload.data))throw new Error('原版服务未返回版本数据');
  const data=payload&&Object.hasOwn(payload,'code')?payload.data:payload;
  const list=Array.isArray(data)?data:Array.isArray(data?.list)?data.list:Array.isArray(data?.data)?data.data:[];
  return [...list].sort((left,right)=>{
    const a=String(left.version).split('.').map(Number),b=String(right.version).split('.').map(Number);
    for(let i=0;i<Math.max(a.length,b.length);i++){const difference=(b[i]||0)-(a[i]||0);if(difference)return difference;}
    return 0;
  });
}
export async function readOriginalVersions({fetchImpl=fetch,signal}={}){
  let last;
  for(const url of ORIGINAL_VERSION_URLS){
    try{
      const response=await fetchImpl(url,{method:'GET',credentials:'omit',redirect:'error',signal:signal??AbortSignal.timeout(25000)});
      if(!response.ok)throw new Error('获取版本列表失败（HTTP '+response.status+'）');
      return sortOriginalVersions(await response.json());
    }catch(error){if(signal?.aborted)throw error;last=error;}
  }
  throw new Error('获取版本列表失败：'+(last?.message||'网络请求未完成'));
}
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');
export function renderOriginalVersions({items=[],loading=false,error='',version=''}){
  return `<div class="workspace-stack secondary-workspace versions-workspace"><div class="versions-context"><p>当前个人版 v${esc(version)}</p><p class="muted">以下为原版公开更新记录；个人版版本记录见项目 CHANGELOG。</p></div>
    ${error?`<p class="notice error" role="alert">${esc(error)}</p>`:''}
    ${loading?'<p class="surface secondary-empty" role="status">加载中...</p>':!items.length?'<p class="surface empty">暂无版本信息</p>':items.map((item,index)=>`<section class="surface version-card">
      <div class="group-head version-card-head"><h2>v${esc(item.version)} ${index===0?'<span class="pill">最新</span>':''}${item.version===version?'<span class="pill">当前</span>':''}</h2><time>${esc(item.date)}</time></div>
      ${item.highlight?`<p class="version-highlight">${esc(item.highlight)}</p>`:''}<div class="version-logs">${(Array.isArray(item.logs)?item.logs:[]).map(log=>`<p><span class="pill">${esc(VERSION_LOG_TYPES[log.type]||'')}</span> <span>${esc(log.content)}</span></p>`).join('')}</div></section>`).join('')}</div>`;
}
let mounted;
export function mountOriginalVersions(host,{read=readOriginalVersions,version=''}={}){
  if(mounted?.host===host)return;
  if(mounted&&host){mounted.host=host;host.innerHTML=renderOriginalVersions(mounted.state);return;}
  mounted?.controller.abort();mounted=null;if(!host)return;
  const controller=new AbortController(),entry={host,controller,state:{loading:true,items:[],error:'',version}};mounted=entry;
  const current=()=>mounted===entry&&entry.host.isConnected&&!controller.signal.aborted;
  const paint=()=>{if(current())entry.host.innerHTML=renderOriginalVersions(entry.state);};paint();
  Promise.resolve().then(()=>read({signal:controller.signal})).then(items=>{if(current())entry.state.items=items;},error=>{if(current())entry.state.error=error.message;})
    .finally(()=>{if(current()){entry.state.loading=false;paint();}});
}
