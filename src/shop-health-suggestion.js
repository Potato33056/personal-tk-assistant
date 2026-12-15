// A suggestion is merchant-provided HTML. Parse it off-document and build a new
// fragment with text and formatting only. Never import attributes or resource nodes.
const formatting=new Set(['p','div','span','br','strong','b','i','em','u','s','small','sub','sup',
  'ol','ul','li','h1','h2','h3','h4','h5','h6','blockquote','pre','code','hr',
  'table','thead','tbody','tfoot','tr','th','td','caption']);
const discard=new Set(['script','style','template','iframe','object','embed','svg','math','noscript']);

export function suggestionContent(container,html){
  const doc=container.ownerDocument,template=doc.createElement('template');
  template.innerHTML=html;
  function append(parent,node){
    if(node.nodeType===3){
      if(node.data.trim()||!node.data.includes('\n'))parent.append(node.data);
      return;
    }
    if(node.nodeType!==1||discard.has(node.localName))return;
    const tag=node.localName;
    let target=parent;
    if(formatting.has(tag))target=doc.createElement(tag);
    else if(tag==='a'){
      try{
        const url=new URL(node.getAttribute('href'));
        if(url.protocol==='https:'&&!url.username&&!url.password){
          target=doc.createElement('a');
          target.href=url.href;target.rel='noopener noreferrer';target.target='_blank';
        }
      }catch{ /* Keep the link text when there is no verifiable destination. */ }
    }else if(tag==='img'&&node.getAttribute('alt'))parent.append(node.getAttribute('alt'));
    if(target!==parent)parent.append(target);
    for(const child of node.childNodes)append(target,child);
  }
  for(const node of template.content.childNodes)append(container,node);
  if(!container.textContent.trim())container.textContent='暂无建议内容';
}

export const violationTitle=record=>record.violation_type||record.reason||record.record_id||'违规记录';

export function openHealthSuggestion(host,trigger,record,signal){
  if(!record?.suggestion||host.querySelector('.health-suggestion'))return;
  const dialog=host.ownerDocument.createElement('dialog');
  dialog.className='health-suggestion';
  dialog.setAttribute('aria-labelledby','health-suggestion-title');
  dialog.innerHTML=`<div class="modal-layout">
    <header class="modal-head"><h2 id="health-suggestion-title"></h2>
      <button type="button" class="modal-close" aria-label="关闭" title="关闭" autofocus>×</button></header>
    <div class="modal-body"><div class="health-suggestion-content"></div></div>
  </div>`;
  dialog.querySelector('h2').textContent=violationTitle(record);
  suggestionContent(dialog.querySelector('.health-suggestion-content'),record.suggestion);
  const dispose=()=>{dialog.remove();signal.removeEventListener('abort',dispose);};
  signal.addEventListener('abort',dispose,{once:true});
  dialog.addEventListener('close',()=>{
    dispose();
    if(trigger.isConnected&&!signal.aborted)trigger.focus({preventScroll:true});
  },{once:true});
  dialog.querySelector('button').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',event=>{if(event.target===dialog)dialog.close();});
  host.append(dialog);
  dialog.showModal();
}
