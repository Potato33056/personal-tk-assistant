const {createDeskSession}=libs['duohong-desk-session'];
const {savePlan}=libs['duohong-order-flow'];
const {orderRow,tableHead}=libs.view;
const by=id=>document.getElementById(id);
const root=document.documentElement;
const look=libs['ui-appearance'].createUiAppearance({root,external:true});
for(const field of ['theme','density']) by(field).onchange=()=>look.sync({[field]:by(field).value});
const target=1, base=samples.orders[target];
const desk=by('desk');
const panels=libs.panel.deskPanels(document,new AbortController().signal);
const modal=document.querySelector('dialog');
const guides=[
  ['找到尾号 3401 的订单，点「匹配工厂和型号」','左边带蓝线的订单有两行商品。匹配只查询模拟目录，不保存。'],
  ['逐行核对型号和数量，点「保存工厂和型号」','苹果15 × 1，苹果14PRO × 2。确认窗里可以先取消，返回后再核对。'],
  ['模拟保存成功。点「补齐资料」查看下一步','两行的工厂和型号都已保存。状态变成「待补齐」，还不能推单。']
];
const fail=()=>{throw new Error('练习数据不一致。请重新开始。')};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let session,controller,rows,queried,writes,approved,busy=false;
const adapter={
  capabilities:{save:false,push:false},
  async read(){
    assertIntegrity();
    return {orders:structuredClone(rows),page:1,total:3,status:'待审核',accountScope:'practice',
      connection:{tabId:0,documentId:'offline',scope:'practice',page:1},
      nativeDesk:{records:[],autoSave:false,autoPush:false}};
  },
  pending:async()=>[],
  async lookup(connection,order,line){
    const i=order.lines.indexOf(line);
    if(connection.scope!=='practice'||order.id!==base.id||order.shop!==base.shop||
        line.skuId!==base.lines[i]?.skuId||queried.includes(i))fail();
    queried.push(i);
    return {factory:samples.factory,model:samples.models[i]};
  },
  async send(connection,command){
    if(!approved||writes||command.action!=='save'||command.automatic||connection.scope!=='practice'||
      command.orderId!==base.id||command.shop!==base.shop||command.proof!==base.deskProof||
      !same(queried,[0,1])||command.changes.length!==2) fail();
    const copy=structuredClone(base);
    for(const [i,change] of command.changes.entries()){
      const line=copy.lines[i];
      if(change.child!==i||change.stage!=='basic'||line.skuId!==change.skuId||line.productId!==change.productId||
          line.quantity!==change.quantity||!same(change.patch,{factory:samples.factory,model:samples.models[i]})) fail();
      line.values={...change.patch};
      line.confirmed='basic';
    }
    rows[target]=copy;
    ++writes;
    assertIntegrity();
    return {outcome:'verified'};
  }
};
function assertIntegrity(){
  if(rows.length!==3||![0,2].every(i=>same(rows[i],samples.orders[i]))||
      (!writes&&!same(rows[target],base))) fail();
}
async function run(task){
  if(busy)return;
  busy=true;
  desk.setAttribute('aria-busy','true');
  by('error').hidden=true;
  try{await task();assertIntegrity()}
  catch(e){
    by('error').hidden=false;
    by('error').textContent='本次练习未完成，请在新版 Edge 或 Chrome 中重新开始。没有连接真实订单。';
    console.error(e);
  }finally{busy=false;desk.setAttribute('aria-busy','false')}
}
function render(focus=false){
  const s=session.state;
  const row=s.orders[target];
  const phase=row.matchNeeded?0:row.status==='ready'?1:row.status==='partial'?2:-1;
  if(phase<0||s.issue||s.autoPush||s.autoSave||writes!==Number(phase===2)) fail();
  desk.innerHTML=tableHead(s)+s.orders.map(o=>orderRow(s,o)).join('');
  const active=desk.querySelector('article[data-index="1"]');
  const selector=['[data-dh="match-order"]','[data-dh="save"]','.desk-actions [data-dh="edit"]'][phase];
  const action=active.querySelector(selector);
  if(!action||action.disabled)fail();
  for(const node of desk.querySelectorAll('button,input')){
    if(node===action)continue;
    if(node.matches('.desk-value')){const span=document.createElement('span');span.className='practice-model';span.textContent=node.textContent;node.replaceWith(span)}
    else node.remove();
  }
  for(const item of desk.querySelectorAll('article:not([data-index="1"]) .desk-actions'))item.textContent='仅对照';
  active.dataset.sample='target';
  action.setAttribute('aria-describedby','reason');
  desk.dataset.phase=phase;
  by('action').textContent=guides[phase][0];
  by('reason').textContent=guides[phase][1];
  document.querySelectorAll('.steps li').forEach((li,i)=>{
    li.classList.toggle('complete',i<phase);
    if(i===phase)li.setAttribute('aria-current','step');else li.removeAttribute('aria-current');
  });
  if(focus)action.focus();
}
function confirmOrder(){
  const row=session.state.orders[target];
  if(modal.open||writes||row.status!=='ready')return;
  const plan=savePlan(row).map(item=>({order:row,item}));
  if(plan.length!==2)fail();
  panels.confirmSave(plan,0,()=>run(async()=>{
    approved=true;
    try{await session.save([row]);render(true)}finally{approved=false}
  }));
  by('dh-order-title').textContent='确认模拟保存';
  modal.querySelector('p').textContent='核对两行的工厂、型号和数量。仅在本页练习，标为「保留」的字段不改动。';
  modal.querySelector('footer [data-dismiss]').textContent='取消';
  modal.querySelector('footer [data-dismiss]').focus();
  const labels=[...modal.querySelectorAll('th')].map(th=>th.textContent);
  modal.querySelectorAll('tbody tr').forEach(tr=>[...tr.cells].forEach((td,i)=>td.dataset.label=labels[i]));
}
modal.addEventListener('close',()=>{
  if(!writes&&!approved)by('reason').textContent='已取消，匹配结果还在。当前没有保存，可以重新核对。';
});
function explain(){
  if(!writes||session.state.orders[target].status!=='partial')return;
  const list=by('next');
  list.replaceChildren();
  for(const [i,line] of session.state.orders[target].lines.entries()){
    session.edit(target,i);
    const {mode,values}=session.state.editor;
    if(mode!=='complete')fail();
    const fields=[['material','材质'],['color','颜色'],['design','图片名称']].filter(([k])=>!values[k]).map(([,v])=>v);
    const p=document.createElement('p');
    p.textContent='第 '+(i+1)+' 行　'+values.model+' × '+line.quantity+'　待确认'+fields.join('、');
    list.append(p);
  }
  by('finish').hidden=false;
  by('action').textContent='练习完成。两行资料仍待补齐';
  by('reason').textContent='已在本页模拟保存 1 单，推单 0 单。点击「重新练习」即可恢复样例。';
  by('finish').focus();
}
desk.onclick=event=>{
  const button=event.target.closest('article[data-index="1"] button');
  if(!button||event.detail>1||busy||modal.open||!desk.contains(button))return;
  run(async()=>{
    if(button.dataset.dh==='match-order'){await session.matchOrder(target);render(true)}
    else if(button.dataset.dh==='save')confirmOrder();
    else if(button.dataset.dh==='edit')explain();
  });
};
function start(focus){
  run(async()=>{
    controller?.abort();
    controller=new AbortController();
    rows=structuredClone(samples.orders);
    queried=[];writes=0;approved=false;
    by('finish').hidden=true;
    by('next').replaceChildren();
    session=createDeskSession({storage:{getItem:()=>null,setItem:fail},adapter,signal:controller.signal});
    await session.refresh();
    render(focus);
  });
}
by('reset').onclick=()=>{if(!modal.open)start(true)};
start(false);
