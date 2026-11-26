// A response may arrive between mousedown and click. Wait for the click to
// finish before replacing its target or changing the dialog's dimensions.
export function afterPointerClick(host,{signal,accept=()=>true}={}){
  const win=host.ownerDocument.defaultView;
  let pressed,pending;
  const apply=update=>{
    if(signal?.aborted)return;
    if(pressed!==undefined){pending=update;return;}
    pending=undefined;
    update();
  };
  const release=event=>{
    if(pressed===undefined||(event.type==='blur'?event.target!==win:event.pointerId!==pressed))return;
    pressed=undefined;
    if(pending)win.setTimeout(()=>{if(pending)apply(pending);},0);
  };
  host.addEventListener('pointerdown',event=>{
    if(event.isPrimary&&event.button===0&&accept(event.target))pressed=event.pointerId;
  },{signal});
  for(const type of ['pointerup','pointercancel','blur'])win.addEventListener(type,release,{capture:true,signal});
  return apply;
}
