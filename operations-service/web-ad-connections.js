import {operationsEscape as e} from '../src/operations-ui.js';

const validScope=s=>Number.isSafeInteger(s?.revision)&&s.revision>=0&&Array.isArray(s.ids)&&
  s.ids.every(id=>typeof id==='string'&&/^\d+$/.test(id))&&new Set(s.ids).size===s.ids.length;
const same=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
const invalid=()=>{throw new Error('广告报表不完整，请刷新列表核对广告账户。');};
export function checkAdScope(result){
  const scope=result?.sampleAdScope;
  if(result?.sample!==true||!validScope(scope)||!Array.isArray(result.accounts)||
    !same(scope.ids,result.accounts.map(a=>a?.id))||(scope.ids.length===0)!==!!result.disconnected)invalid();
  return scope;
}
export function verifyAdChoices(result,scope){
  if(!validScope(result)||result?.sample!==true||result.revision!==scope.revision||
     !same(result.ids,scope.ids)||typeof result.id!=='string'||!/^[a-f0-9-]{36}$/.test(result.id)||
     !Number.isSafeInteger(result.expires)||!Array.isArray(result.choices)||!result.choices.length||
     !result.choices.every(c=>typeof c?.name==='string'&&c.name.trim()&&typeof c.id==='string'&&/^\d+$/.test(c.id)&&
       /^[A-Z]{3}$/.test(c.currency)))invalid();
  const ids=new Set(result.choices.map(c=>c.id));
  if(ids.size!==result.choices.length||!scope.ids.every(id=>ids.has(id)))invalid();
  return result;
}
export function checkedAdResult(scope,input,result){
  const expected=input.action==='disconnect'?scope.ids.filter(id=>id!==input.account):
    [...new Set([...scope.ids,...input.accounts])];
  if(!validScope(result)||result?.sample!==true||result.action!==input.action||
    result.revision!==scope.revision+1||!same(expected,result.ids))invalid();
  return {revision:result.revision,ids:expected};
}

export function adConnectionButtons(selected=''){
  return `<button type="button" data-ad-connect>连接账户</button>
    <button type="button" data-ad-disconnect ${selected?'':'disabled title="请先选择一个广告户"'}>断开</button>`;
}
export function noAdvertisers(){
  return `<section class="ops-panel web-auth-required web-ads-empty">
    <h3>还没有连接广告账户</h3><p>连接模拟账户后，可以按广告户查看计划、店铺和广告报表。</p>
    <button type="button" class="primary" data-ad-connect>连接广告账户</button>
    <small>本机模拟 · 不会跳转或更改实际投放。</small>
    <p role="alert" class="ad-error" data-ad-error></p>
  </section>`;
}

export function bindAdConnections(root,state,{request,expired,openDialog,listen,reset,read}){
  const path='advertising/connection';
  let busy=false;
  const message=text=>{
    const error=root.querySelector('[data-ad-error]');
    if(error)error.textContent=text;
  };
  function lock(value){
    busy=value;
    const buttons=root.querySelectorAll('[data-ad-connect],[data-ad-disconnect]');
    for(const b of buttons)b.disabled=value||(b.hasAttribute('data-ad-disconnect')&&!read()?.account);
  }
  async function submit(scope,input){
    if(busy||!root.isConnected)return;
    lock(true);
    root.setAttribute('aria-busy','true');
    const rest=root.querySelector('.ad-content');
    if(rest)rest.inert=true;
    message('正在核对广告账户连接…');
    try{
      const receipt=checkedAdResult(scope,input,await request(path,input));
      const report=await request('advertising/report',{account:'',period:'14'});
      const current=checkAdScope(report);
      if(receipt.revision!==current.revision||!same(receipt.ids,current.ids))invalid();
      if(!root.isConnected)return;
      await reset(report,input.action==='disconnect'?'已断开 1 个模拟广告户，平台计划未改变。':
        '已核对 '+current.ids.length+' 个模拟广告账户。');
      busy=false;
    }catch(error){
      if(!root.isConnected)return;
      if(error.status===401)return expired();
      // A lost reply may follow a successful change. The next operation
      // starts only after a fresh overview, never from the old report.
      root.removeAttribute('aria-busy');
      root.innerHTML=`<section class="ops-panel ad-section" role="alert">
        <h3>请先核对广告账户</h3>
        <p>${e(error.status===409||error.status===403?error.message:'连接结果尚未确认。')}请点页头「刷新列表」核对，避免重复提交。</p>
      </section>`;
    }
  }
  function disconnect(button,{scope,selected}){
    if(!selected||!scope.ids.includes(selected.id))return;
    const dialog=openDialog(root,button,'断开这个广告账户？',
      `<strong>${e(selected.name)} · ${e(selected.id)} · ${e(selected.currency)}</strong>
       <p>断开后，要重新连接才能查看数据和修改广告。原有计划保持原状态，其他广告户仍可使用。</p>
       <p>已同步的计划、报表和修改记录保留在本次模拟服务中。未确认的操作仍可用原编号核对。</p>
       <small>仅断开本机模拟账户，不会影响 TikTok 上的广告。</small>`,'publisher');
    dialog.insertAdjacentHTML('beforeend',`<footer><button type="button" data-close>取消</button>
      <button type="button" class="pub-remove" data-ad-confirm>断开 1 个广告户</button></footer>`);
    dialog.querySelector('footer [data-close]').focus();
    dialog.querySelector('[data-ad-confirm]').onclick=()=>{
      if(!dialog.open||!dialog.isConnected||busy)return;
      dialog.close();
      void submit(scope,{action:'disconnect',account:selected.id,revision:scope.revision});
    };
  }
  async function connect(button,{scope}){
    const revision=scope.revision;
    lock(true);
    message('正在读取可连接的模拟广告户…');
    let offer;
    try{
      offer=verifyAdChoices(await request(path,{action:'begin',revision}),scope);
    } catch(error){
      if(!root.isConnected)return;
      if(error.status===401)return expired();
      message(error.message);
      return;
    } finally{lock(false);}
    if(!button.isConnected)return;
    message('');
    const dialog=openDialog(root,button,scope.ids.length?'连接更多广告户':'连接 TikTok 广告户',
      `<p>仅限本机模拟。正式连接需要登录 TikTok 广告账号，确认授权并选择广告户，在 1 小时内返回原账号。</p>
      <div class="ad-consent" role="group" aria-label="模拟广告账户">
        ${offer.choices.map(c=>`<label><input type="checkbox" data-ad-choice="${e(c.id)}" ${scope.ids.includes(c.id)?'checked disabled':''}>
          <span>${e(c.name)}<small>${e(c.id)} · ${e(c.currency)}${scope.ids.includes(c.id)?' · 已连接':''}</small></span></label>`).join('')}
      </div>
      <p>本次只增加所选账号。需要断开时，请返回广告页单独选择广告户。</p>`,'publisher');
    dialog.insertAdjacentHTML('beforeend',`<footer><span aria-live="polite"></span>
      <button type="button" data-close>取消</button>
      <button type="button" data-ad-confirm class="primary" disabled>确认连接</button></footer>`);
    const choices=()=>Array.from(dialog.querySelectorAll('[data-ad-choice]:checked:not(:disabled)'),b=>b.dataset.adChoice);
    const ok=dialog.querySelector('[data-ad-confirm]');
    const paint=()=>{
      const n=choices().length;
      ok.disabled=!n;
      dialog.querySelector('footer span').textContent=offer.choices.length===scope.ids.length?'模拟广告户均已连接':'新增 '+n+' 个广告户';
    };
    let sent=false;
    dialog.addEventListener('close',()=>{
      if(!sent)void request(path,{action:'cancel',revision,id:offer.id}).catch(()=>{});
    },{once:true});
    dialog.onchange=paint;
    paint();
    (dialog.querySelector('[data-ad-choice]:enabled')||dialog.querySelector('footer [data-close]')).focus();
    ok.onclick=()=>{
      if(!dialog.isConnected||!dialog.open||ok.disabled||busy||sent)return;
      const accounts=choices();
      if(!accounts.length)return;
      sent=true;dialog.close();
      void submit(scope,{action:'confirm',revision,id:offer.id,accounts});
    };
  }
  listen('click',event=>{
    const button=event.target.closest('[data-ad-connect],[data-ad-disconnect]');
    if(!button||button.disabled||busy||root.hasAttribute('aria-busy'))return;
    const data=read();
    if(!data?.scope)return;
    if(state.pending||state.studioWait)return message('请先核对上次模拟调整的结果。');
    if(button.hasAttribute('data-ad-connect'))void connect(button,data);
    else disconnect(button,data);
  });
}
