import {operationsEscape as e} from '../src/operations-ui.js';
import {illustrate,sampleClip} from './web-sample-video.js';

const route='publishing/library';
const sources=['generated','assets'];
const invalid=()=>{throw new Error('无法核对本机视频来源，请重新选择。');};
const fields=['key','name','scene','generated','source','posted'];
function valid(row,source){
  return row?.source===source&&typeof row.key==='string'&&/^[ga]-[a-z]+$/.test(row.key)&&
    row.key[0]===source[0]&&typeof row.name==='string'&&!!row.name.trim()&&
    ['lamp','bag','flask'].includes(row.scene)&&typeof row.posted==='boolean'&&
    typeof row.generated==='boolean'&&(source!=='generated'||row.generated)&&Object.keys(row).length===fields.length;
}
export function videoBatch(reply,{source,after},previous=[]){
  if(!sources.includes(source)||reply?.sample!==true||reply.source!==source||reply.after!==after||
    !Array.isArray(reply.rows)||!reply.rows.every(row=>valid(row,source))||
    typeof reply.next!=='string'||(reply.next&&reply.next!==reply.rows.at(-1)?.key))invalid();
  const rows=[...previous,...reply.rows];
  if(new Set(rows.map(r=>r.key)).size!==rows.length)invalid();
  return {rows,after:reply.next};
}
export function matchVideo(reply,item){
  if(!sources.includes(item?.source)||reply?.sample!==true||!valid(reply.video,item.source)||
    !fields.every(k=>item[k]===reply.video[k]))invalid();
  return reply.video;
}
export const sourceName=item=>item?.source==='generated'?'生成记录':item?.source==='assets'?'资产库':'本地文件';

export async function prepareSample(request,item,signal){
  const {source,key}=item;
  const result=await request(route,{source,key});
  signal.throwIfAborted();
  return sampleClip(matchVideo(result,item),signal);
}

export function chooseSample(ctx,button,onChoose){
  const source=button.dataset.library;
  if(!sources.includes(source))return;
  const generated=source==='generated';
  const title=generated?'选一条视频':'从资产库选';
  const dialog=ctx.openDialog(ctx.body,button,title,`<small>${generated?'生成记录 · 只列出仍可播放的无水印视频':'资产库 · 按素材原始来源标注 AI 生成'} · 本机模拟</small>
    <div class="pub-source-grid" data-bank="${source}"></div>
    <p role="status" data-source-status></p>
    <button type="button" data-source-more hidden>读更早的视频</button>`,'publisher');
  dialog.insertAdjacentHTML('beforeend','<footer><button type="button" data-close>取消</button></footer>');
  const grid=dialog.querySelector('.pub-source-grid'),message=dialog.querySelector('[data-source-status]');
  const more=dialog.querySelector('[data-source-more]');
  let rows=[],after='',busy=false;
  const alive=()=>dialog.isConnected&&dialog.open;
  async function load(){
    if(!alive()||busy)return;
    const input={source,after};
    busy=true;more.disabled=true;
    message.classList.remove('pub-error');
    message.textContent=after?'正在读更早的视频…':'正在读取视频…';
    try{
      const result=await ctx.request(route,input);
      if(!alive())return;
      const batch=videoBatch(result,input,rows);
      const fresh=batch.rows.slice(rows.length);
      const nodes=fresh.map(item=>{
        const b=document.createElement('button');
        b.type='button';b.dataset.sourceVideo=item.key;
        b.innerHTML=`<canvas aria-hidden="true"></canvas><span><strong>${e(item.name)}</strong>
          <small>${item.generated?'平台生成':'自行上传'} · 4 秒</small>
          ${item.posted?'<span class="web-pill">发过</span>':''}</span>`;
        illustrate(b.querySelector('canvas'),item);
        b.onclick=()=>{if(!alive())return;dialog.close();onChoose(item);};
        return b;
      });
      grid.append(...nodes);
      if(after)nodes[0]?.focus();
      ({rows,after}=batch);
      more.hidden=!after;
      more.textContent='读更早的视频';
      message.textContent=rows.length?(after?'已读 '+rows.length+' 条':'共 '+rows.length+' 条'):
        generated?'没有能发的视频，请选择无水印的生成记录。':'资产库暂无可用视频。';
    }catch(error){
      if(!alive())return;
      if(error.status===401){dialog.close();return ctx.expired();}
      more.hidden=false;more.textContent='重试';
      message.textContent='视频没读到，请重试。';
      message.classList.add('pub-error');
    }finally{busy=false;more.disabled=false;}
  }
  more.onclick=load;
  void load();
}
