import {readInfringementCache} from './operations-infringement-result.js';

const scopeKeys=['sellerId','region','origin'];
// Existing cache entries have only the snapshot's scope. A narrower scope on
// a task or a recovered receipt can never be widened by reusing the snapshot.
export function matchesTkCheckShop(record,context){
  return !!record&&scopeKeys.every(key=>record[key]===undefined||record[key]===context[key]);
}

// Only an account-scoped receipt source may supply this snapshot. A raw product,
// a penalty or an operations-centre badge never constitutes a single check.
export function tkCheckLookup(context,snapshot,now=Date.now()){
  const matches=context?.sellerId && context.region && context.origin && snapshot?.account &&
    scopeKeys.every(key=>snapshot[key]===context[key]);
  const enabled=!!(matches&&(snapshot.current?.size||snapshot.cache?.size));
  const get=product=>{
    if(!enabled||!product?.id||!product.image)return null;
    const input={title:product.title,imageUrl:product.image,country:context.region};
    const current=snapshot.current?.get(product.id);
    const valid=matchesTkCheckShop(current,context)&&readInfringementCache(current,input,snapshot.account,now);
    if(valid)return {result:valid,current:true};
    if(!product.title)return null;
    const entry=snapshot.cache?.get(product.id);
    const cached=matchesTkCheckShop(entry,context)&&readInfringementCache(entry,input,snapshot.account,now);
    return cached?{result:cached,current:false}:null;
  };
  return {enabled,get};
}

const hit=info=>info.titleInfringement||info.imageInfringement;

export function matchesTkCheck(info,status='all',minimum=0){
  if(status==='all'&&minimum===0)return true;
  if(!info)return false;
  if(status==='safe')return !hit(info);
  return (status==='all'||status==='infringed')&&hit(info)&&info.infringementProbability>=minimum;
}

// Apply to the entire filtered and sorted list before paging. A nonempty
// selection with no visible matches must never fall back to the whole list.
export function tkCheckScope(rows,selected,lookup){
  const targets=[],unchecked=[];
  let matched=0,cached=0;
  for(const product of rows){
    if(selected.size&&!selected.has(product.id))continue;
    matched++;
    if(!product.image)continue;
    const check=lookup?.get(product);
    targets.push(product);
    if(!check?.current)unchecked.push(product);
    if(check&&!check.current)cached++;
  }
  return {filtered:rows.length,selected:selected.size,matched,missing:matched-targets.length,
    targets,unchecked,cached,checked:targets.length-unchecked.length};
}

function beijingTime(at){
  if(!Number.isFinite(at))return '';
  const date=new Date(at+8*3600000);
  return Number.isFinite(date.getTime())?date.toISOString().slice(0,16).replace('T',' '):'';
}

export function tkCheckDisplay(info,now=Date.now()){
  const time=beijingTime(info.checkedAt);
  const today=beijingTime(now).slice(0,10);
  const day=time.slice(0,10);
  const stamp=day===today?'':day.slice(0,4)===today.slice(0,4)?day.slice(5):day;
  const details=[];
  let level='safe',label='未发现侵权';
  if(hit(info)){
    const p=info.infringementProbability;
    level=p>=80?'high':p>=50?'medium':'low';
    label={high:'高风险',medium:'中风险',low:'低风险'}[level];
    if(!info.titleVoided&&info.infringementProbabilityText)label+=' '+info.infringementProbabilityText;
    if(info.titleInfringement)details.push('标题侵权 · '+(info.titleReason||'—'));
    if(info.imageInfringement)details.push('主图侵权 · '+(info.imageReason||'—'));
    if(info.titleVoided)details.push('旧标题结论因品牌词误判已作废，标题需重新检测。');
  }else if(!info.titleChecked&&info.imageChecked)details.push('只检测了主图');
  else if(info.titleChecked&&!info.imageChecked)details.push('只检测了标题');
  if(time)details.push('检测时间 '+time+'（北京时间）');
  return {label,level,details,stamp};
}

export function tkCheckScopeMarkup(scope,{loaded,total,loading}){
  const {selected,matched,filtered,missing,targets,unchecked,checked,cached}=scope;
  const lines=[selected?
    `勾选 ${selected} 件，筛选后保留 ${matched} 件。`:
    `未勾选商品，按所有页的筛选结果核对，共 ${filtered} 件。`];
  if(loading||loaded<total)lines.push(`商品还未读完，仅统计已读取的 ${loaded} 件。`);
  if(!matched)lines.push(selected?'已勾选商品都不在当前筛选结果中。':'当前没有可选商品。');
  else if(!targets.length)lines.push('所选商品中没有主图，无法进行侵权检测。');
  else if(missing)lines.push(`已排除缺主图的 ${missing} 件。`);
  if(cached)lines.push(`其中 ${cached} 件有历史结果，可用于筛选。`);
  const choices=checked&&unchecked.length
    ? `<fieldset disabled><legend>本轮已检测 ${checked} 件</legend>
      <label><input type="radio" checked name="tk-recheck">仅检测本轮未检测的 ${unchecked.length} 件</label>
      <label><input type="radio" name="tk-recheck">全部重新检测 ${targets.length} 件</label></fieldset>`
    : checked?'<p>本轮商品已全部检测。修改标题或主图后可重新核对。</p>':'';
  const action=targets.length?`<button type="button" disabled>${checked&&!unchecked.length?'强制重新检测':'开始检测'}</button>`:'';
  return `<div class="tk-check-scope">
    <strong>符合检测条件的商品共 ${targets.length} 件</strong>
    <p>${lines.join('')}</p>${choices}
    <p class="muted">原版检测需极光账号和配额，授权暂缓接入。本次没有提交检测。</p>
    ${action}
    </div>`;
}
