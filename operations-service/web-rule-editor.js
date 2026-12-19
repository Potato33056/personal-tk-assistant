import {groupError,checkDirectory} from './web-rule-model.js';
import {installScope} from './web-rule-scope.js';
import {installRuleForm} from './web-rule-form.js';
import {installStarters,installGenerator} from './web-rule-presets.js';
import {trialPreview} from './web-rule-log.js';

const pendingKey='xinggui.sample.rule.pending';
const checkId=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id);
const ticket=data=>({version:data.version,snapshot:data.snapshot});
const readError='上一次规则操作的结果未知。请先核对记录，不要重复提交。';
const checked=(result,id)=>{
  if(!result?.sample||result.id!==id||!['notApplied','recorded'].includes(result.state)||
     result.state==='recorded'&&!['trial','save','delete','duplicate'].includes(result.action))
    throw new Error(readError);
  return result;
};
function message(result){
  if(result.state==='notApplied')return '上一次操作未生效。请先核对当前列表。';
  if(result.action==='trial')return '试运行命中 '+result.matched+' 条，写入 '+result.count+' 条记录。'+
    (result.conflicts?result.conflicts+' 条冲突。'+(Number.isInteger(result.projected)?'星轨试算共采纳 '+result.projected+' 条。':''):'')+'未修改广告。';
  if(result.action==='delete')return '规则组已删除。已保留历史记录。';
  if(result.action==='duplicate')return '已复制为试运行组。请重新分配店铺和计划。';
  return '已保存本机规则组。';
}
export function ruleSession(state,request){
  const pending=()=>{
    try{return state.rulePending||sessionStorage.getItem(pendingKey);}catch{return state.rulePending;}
  };
  function set(id){
    state.rulePending=id;
    try{if(id)sessionStorage.setItem(pendingKey,id);else sessionStorage.removeItem(pendingKey);}catch{}
  }
  async function load(){
    const data=checkDirectory(await request('advertising/rules',{}));
    if(typeof data.snapshot!=='string'||!/^[a-f0-9]{64}$/.test(data.snapshot))throw new Error('请刷新核对规则版本。');
    return data;
  }
  async function change(data,action,group){
    if(pending())throw new Error(readError);
    const id=crypto.randomUUID();
    set(id);
    try{
      const result=checked(await request('advertising/rules-change',{id,...ticket(data),action,group}),id);
      if(result.action!==action||result.state!=='recorded')throw new Error(readError);
      set(null);
      return message(result);
    }catch(error){
      if([400,401,403,404,409,413].includes(error.status)){set(null);throw error;}
      throw new Error(readError);
    }
  }
  async function review(){
    const id=pending();
    if(!checkId(id))throw new Error('未找到完整的待核对操作编号。');
    const result=checked(await request('advertising/rules-receipt',{id}),id);
    set(null);
    return message(result);
  }
  async function preview(data,group){
    const result=await request('advertising/rules-preview',{...ticket(data),group});
    if(!result?.sample||!result.preview||!Array.isArray(result.rows)||!result.rows.every(row=>row.executed===false))
      throw new Error('预览不完整，请重新核对。');
    return result.rows;
  }
  return {load,preview,change,review,pending};
}
const titles={starter:'新手模板',generator:'按我的数生成一套',scope:'分配店铺和计划',
  create:'新建规则',edit:'编辑规则',batch:'放进规则组'};
export function ruleDialog({root,button,openDialog,session,data,kind,initial,index,done,expired,selected=[]}){
  const withRules=['starter','generator','create','edit'].includes(kind);
  const dialog=openDialog(root,button,kind==='scope'&&!initial?'新建规则组':titles[kind],
    `<p>本机模拟 · 不会修改广告，重启模拟服务后清空。</p>
    <div class="rule-block" data-author></div>
    <section class="rule-block" data-scope></section>
    <div data-preview-output class="rule-block"></div>`,'rule-editor');
  dialog.insertAdjacentHTML('beforeend',`<footer>
    <span class="ad-error" role="alert" data-rule-error></span>
    <button type="button" data-close>取消</button>
    ${withRules?'<button type="button" data-preview>预览</button>':''}
    <button type="button" class="primary" data-save>保存</button></footer>`);
  const at=sel=>dialog.querySelector(sel),editor=at('[data-author]'),output=at('[data-preview-output]');
  const save=at('[data-save]'),alert=at('[data-rule-error]');
  const groupDraft=installScope(at('[data-scope]'),data,initial,kind,selected);
  const amount=n=>{save.textContent=(kind==='starter'?'添加 ':'生成 ')+n+' 条（试运行）';};
  const draft=kind==='starter'?installStarters(editor,amount):kind==='generator'?installGenerator(editor,amount):
    withRules?installRuleForm(editor,initial?.rules[index]):null;
  let busy=false,epoch=0;
  function changing(){
    epoch++;
    output.replaceChildren();
    alert.textContent='';
  }
  dialog.addEventListener('input',changing);
  dialog.addEventListener('click',event=>{
    if(event.target.closest('[data-add-condition],[data-remove-condition]'))changing();
  });
  dialog.addEventListener('click',event=>{
    if(busy&&(event.target===dialog||event.target.closest('[data-close]')))event.stopImmediatePropagation();
  },true);
  dialog.addEventListener('cancel',evt=>{if(busy)evt.preventDefault();});
  function compose(preview){
    const group=groupDraft();
    if(!group.name.trim()&&preview)group.name='预览';
    if(draft){
      const {error,rules}=draft();
      if(error)throw new Error(error);
      if(preview)group.rules=rules;
      else if(kind==='edit')group.rules[index]=rules[0];
      else group.rules.push(...rules);
    }
    const reason=groupError(group,data.groups,data);
    if(reason)throw new Error(reason);
    return group;
  }
  async function run(preview){
    if(busy||session.pending())return;
    busy=true;
    const current=++epoch;
    output.replaceChildren();
    alert.textContent='';
    save.disabled=true;
    if(at('[data-preview]'))at('[data-preview]').disabled=true;
    try{
      const group=compose(preview);
      if(preview){
        const rows=await session.preview(data,group);
        if(current!==epoch||!dialog.open||!dialog.isConnected)return;
        output.innerHTML=trialPreview(rows);
        output.scrollIntoView({block:'nearest'});
      }else{
        at('.web-content').inert=true;
        const msg=await session.change(data,'save',group);
        dialog.close();
        if(root.isConnected)await done(msg);
      }
    }catch(error){
      if(error.status===401){dialog.close();return expired();}
      if(session.pending()){dialog.close();if(root.isConnected)await done(error.message);return;}
      if(dialog.open&&current===epoch)alert.textContent=error.message;
    }finally{
      busy=false;
      at('.web-content').inert=false;
      save.disabled=false;
      if(at('[data-preview]'))at('[data-preview]').disabled=false;
    }
  }
  save.onclick=()=>void run(false);
  if(at('[data-preview]'))at('[data-preview]').onclick=()=>void run(true);
  return dialog;
}
