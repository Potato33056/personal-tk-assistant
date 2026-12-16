import {operationsEscape as e} from '../src/operations-ui.js';
import {publishingName,publisherConnection} from './web-publish-model.js';

const titles={connect:'连接 TikTok 账号',reconnect:'重新连接',disconnect:'断开 TikTok 账号？'};

// Stand in for the provider's choice and consent with explicitly fictional
// accounts. No identity, approval code, URL or token can be supplied by hand.
export function confirmPublisher(ctx,button,action,row) {
  const {root,rows,available,state,openDialog}=ctx;
  const pick=action==='connect',drop=action==='disconnect';
  if(state.pending||state.blocked||!root.isConnected||(pick?!available.length:!row))return;
  const choice=pick?`<label>选择模拟账号<select data-provider-choice>
    <option value="">请选择</option>${available.map(r=>`<option value="${e(r.key)}">${e(publishingName(r))}</option>`).join('')}
    </select></label>`:`<strong>${e(publishingName(row))}</strong>`;
  const detail=drop?'断开后需要重新连接才能发视频。国家、标签和备注会清空，重新连接也无法恢复。已发布的视频不受影响。':
    !pick&&!row.reconnect?'这个账号仍能发视频。重新连接后，可以查看模拟账号和视频数据。':
    '在本机模拟发布和查看视频数据。广告账号和店铺授权保持不变。';
  const dialog=openDialog(root,button,titles[action],`<div class="pub-fields">${choice}
    <p>${detail}</p><small>本机模拟 · 不会打开 TikTok 或更改真实授权。</small>
    <p role="alert"></p></div>`,'publisher');
  dialog.insertAdjacentHTML('beforeend',`<footer><button type="button" data-close>取消</button>
    <button type="button" class="${drop?'pub-remove':'primary'}" data-confirm-connection ${pick?'disabled':''}>${drop?'断开 1 个账号':pick?'确认连接':'确认重新连接'}</button></footer>`);
  const select=dialog.querySelector('select'),confirm=dialog.querySelector('[data-confirm-connection]');
  if(select)select.onchange=()=>{confirm.disabled=!available.some(r=>r.key===select.value);};
  confirm.onclick=()=>{
    if(!dialog.open||!dialog.isConnected||confirm.disabled||state.pending||state.blocked)return;
    const account=pick?available.find(r=>r.key===select.value):row;
    if(!account)return;
    const draft={action,key:account.key,revision:account.revision};
    try {
      const expected=publisherConnection({sample:true,accounts:rows,available},draft);
      confirm.disabled=true;
      dialog.close();
      void ctx.save(draft,expected);
    } catch(err) {dialog.querySelector('[role=alert]').textContent=err.message;}
  };
  (select||dialog.querySelector('footer [data-close]')).focus();
}

export function disconnectedPanel(ctx){
  const {body,state}=ctx;
  body.innerHTML=`<section class="ops-panel web-auth-required web-ads-empty">
    <h3>先连接你的 TikTok 账号</h3>
    <p>仅连接本机模拟账号，登录店铺或广告账户不会授予发布权限。</p>
    <button type="button" class="primary" data-connect-publisher>连接 TikTok 账号</button></section>`;
  const button=body.querySelector('[data-connect-publisher]');
  ctx.lock=()=>{button.disabled=!!state.pending||state.blocked||!ctx.available.length;};
  button.onclick=()=>confirmPublisher(ctx,button,'connect');
  ctx.lock();
}
