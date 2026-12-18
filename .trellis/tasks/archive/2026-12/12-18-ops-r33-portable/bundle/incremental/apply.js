// Source and output are pinned to separately checked, complete 4 MiB block lists.
// A file never leaves this page. Only a verified, new ZIP is offered for download.
const el=id=>document.getElementById(id);
const media=matchMedia('(prefers-color-scheme: dark)');
function display(){
  const selected=el('theme').value;
  document.documentElement.dataset.xgTheme=selected==='system'?(media.matches?'dark':'light'):selected;
  document.documentElement.dataset.xgDensity=el('density').value;
}
el('theme').onchange=el('density').onchange=display;
media.addEventListener('change',display);
const {block,sources,output,filename,pieces}=plan;
el('digest').textContent=output.sha;
const bar=el('progress').parentElement;
const bytes=Uint8Array.from(atob(payload),ch=>ch.charCodeAt(0));
let running=false,cancelled=false,link='';
function checkActive(){if(cancelled)throw Error('stopped')}
function step(index){
  document.querySelectorAll('.patch ol li').forEach((li,i)=>{
    li.classList.toggle('done',i<index);
    if(index===i)li.setAttribute('aria-current','step');
    else li.removeAttribute('aria-current');
  });
}
function show(title,hint,msg='',kind=''){
  el('state').textContent=title;
  el('hint').textContent=hint;
  el('status').dataset.kind=kind;
  el('status').textContent=msg;
}
function update(n,total){
  const p=Math.floor(n*100/total);
  el('pct').textContent=p+'%';
  el('progress').value=p;
}
async function validate(data,record,i,reason){
  checkActive();
  const digest=await crypto.subtle.digest('SHA-256',data);
  const hex=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(record.blocks[i]!==hex)throw Error(reason);
  checkActive();
}
async function build(file,k){
  const source=sources[k], total=source.bytes+output.bytes;
  const read=async i=>{
    const data=new Uint8Array(await file.slice(i*block,(i+1)*block).arrayBuffer());
    await validate(data,source,i,'source');
    return data;
  };
  for(let i=0;i<source.blocks.length;i++){
    await read(i);
    update(Math.min((i+1)*block,source.bytes),total);
  }
  show('正在生成并核对 R33','旧包已核对。完成后可保存一份独立的 ZIP。');
  const chunks=[];
  let cacheIndex=-1,cache,changed=0,used=0,written=0;
  const buf=new Uint8Array(block);
  for(const piece of pieces){
    const literal=piece.length===1;
    let left=piece[0],start=literal?changed:piece[k+1];
    if(literal)changed+=left;
    while(left){
      checkActive();
      const index=Math.floor(start/block);
      if(!literal&&index!==cacheIndex){
        cache=await read(index);
        cacheIndex=index;
      }
      const view=literal?bytes:cache;
      const offset=literal?start:start%block;
      const n=Math.min(left,block-used,view.length-offset);
      if(n<=0||written+n>output.bytes)throw Error('output');
      buf.set(view.subarray(offset,offset+n),used);
      left-=n;used+=n;start+=n;written+=n;
      if(used===block||written===output.bytes){
        const encoded=buf.subarray(0,used);
        await validate(encoded,output,chunks.length,'output');
        chunks.push(new Blob([encoded]));
        used=0;
        update(source.bytes+written,total);
      }
    }
  }
  if(changed!==bytes.length||written!==output.bytes||used||chunks.length!==output.blocks.length)throw Error('output');
  const zip=new Blob(chunks,{type:'application/zip'});
  if(zip.size!==output.bytes)throw Error('output');
  return zip;
}
function detach(){
  if(link)URL.revokeObjectURL(link);
  link='';
  el('save').removeAttribute('href');
  el('save').hidden=el('after').hidden=true;
}
async function prepare(file){
  if(running||!file)return;
  running=true;cancelled=false;
  detach();
  el('filename').hidden=false;
  el('filename').textContent=file.name;
  bar.hidden=true;
  el('choose').disabled=true;
  el('choose').classList.add('primary');
  update(0,1);
  const k=sources.findIndex(x=>x.bytes===file.size);
  try{
    if(k<0)throw Error('source');
    if(!globalThis.crypto?.subtle)throw Error('unsupported');
    step(1);
    bar.hidden=el('cancel').hidden=false;
    el('cancel').disabled=false;
    show('正在核对 '+sources[k].version,'请保持原 ZIP 和本页打开。核对期间可更改主题或密度。');
    const zip=await build(file,k);
    checkActive();
    link=URL.createObjectURL(zip);
    el('save').href=link;
    el('save').download=filename;
    el('save').hidden=el('after').hidden=false;
    el('choose').classList.remove('primary');
    show('R33 整包已就绪','原包和新包均已逐块核对。点击保存后，等浏览器下载完成再关闭本页。','已核对 '+zip.size.toLocaleString('zh-CN')+' 字节。','ready');
    step(2);
    el('save').focus();
  }catch(e){
    step(0);
    bar.hidden=true;
    const stopped=cancelled||e.message==='stopped';
    const message=e.message==='source'?'文件与 R32 或 R31 完整原包不一致。请重新选择原始 ZIP。':
      e.message==='unsupported'?'当前浏览器不支持本机校验。请使用新版 Chrome 或 Edge。':
      '请确认原包可以读取，或直接使用 R33 整包。';
    show(stopped?'已停止核对':'无法生成新版','原包未修改。没有生成下载文件。',stopped?'可以重新选择旧包。':message,stopped?'':'error');
  }finally{
    running=false;
    el('choose').textContent='重新选择压缩包';
    el('choose').disabled=false;
    el('cancel').hidden=true;
  }
}
el('cancel').onclick=()=>{if(running){cancelled=true;el('cancel').disabled=true}};
el('choose').onclick=()=>{if(!running)el('zip').click()};
el('zip').onchange=()=>{
  const file=el('zip').files[0];
  el('zip').value='';
  prepare(file);
};
addEventListener('pagehide',e=>{if(!e.persisted)detach()});
display();
