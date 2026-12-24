const changelogUrl=new URL('./CHANGELOG.md',import.meta.url);
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;');

export function parseChangelog(markdown){
  const sections=markdown.split(/^##[ \t]+(\d+\.\d+\.\d+(?:\.\d+)?)[ \t]*([^\r\n]*)\r?$/m);
  const entries=[];
  for(let index=1;index<sections.length;index+=3){
    const [version,title,body]=sections.slice(index,index+3);
    const notes=body.split(/^##[ \t]/m,1)[0].split(/\r?\n/).map(line=>line.trim().replace(/^[-*]\s+/,'')
      .replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replaceAll('`','')).filter(Boolean);
    entries.push({version,title:title.trim(),notes});
  }
  return entries;
}

export async function readVersionUpdates({fetchImpl=fetch,signal}={}){
  const response=await fetchImpl(changelogUrl,{signal});
  if(!response.ok)throw new Error('读取星轨版本记录失败');
  return parseChangelog(await response.text());
}

export function renderVersionUpdates({items=[],loading=false,error='',version=''}){
  const content=loading?'<p class="surface secondary-empty" role="status">正在读取星轨版本记录…</p>':
    error?`<p class="notice error" role="alert">${esc(error)}</p>`:
    !items.length?'<p class="surface secondary-empty" role="status">暂无版本记录</p>':items.map(({version:entryVersion,title,notes},index)=>`<section class="surface version-card">
      <div class="group-head version-card-head"><h2>v${esc(entryVersion)}${title?' '+esc(title):''} ${index===0?'<span class="pill">最新</span>':''}${entryVersion===version?'<span class="pill">当前</span>':''}</h2></div>
      <ul class="version-logs">${notes.map(note=>`<li>${esc(note)}</li>`).join('')}</ul></section>`).join('');
  return `<div class="workspace-stack secondary-workspace versions-workspace"><div class="versions-context">
    <span>当前版本</span><p>星轨 v${esc(version)}</p><small>仅显示随插件提供的星轨更新记录</small>
    </div>${content}</div>`;
}

let mounted;
export function mountVersionUpdates(host,{version='',read=readVersionUpdates}={}){
  if(mounted?.host===host)return;
  if(mounted&&host){mounted.host=host;host.innerHTML=renderVersionUpdates(mounted.state);return;}
  mounted?.controller.abort();mounted=null;if(!host)return;
  const controller=new AbortController(),entry={host,controller,state:{loading:true,items:[],error:'',version}};
  mounted=entry;
  const current=()=>mounted===entry&&entry.host.isConnected&&!controller.signal.aborted;
  const paint=()=>{if(current())entry.host.innerHTML=renderVersionUpdates(entry.state);};
  paint();
  Promise.resolve().then(()=>read({signal:controller.signal})).then(items=>{if(current())entry.state.items=items;},
    error=>{if(current())entry.state.error=error.message;}).finally(()=>{if(current()){entry.state.loading=false;paint();}});
}
