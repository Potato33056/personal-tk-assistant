import {operationsEscape as e} from '../src/operations-ui.js';
import {pageSize} from './web-filters.js';
import {publishingName} from './web-publish-model.js';
import {table,when,sortButton} from './web-table.js';
import {allowedProfiles,orderVideos,readVideoBatch,recentLimit,videoFields} from './web-video-data.js';

const number=n=>n===null?'—':e(n.toLocaleString('zh-CN'));
const pad=n=>String(n).padStart(2,'0');
const lengthText=n=>n===null?'—':Math.floor(n/60)+':'+pad(n%60);
const accountOption=(profile,active)=>{
  const key=profile?.key||'all';
  return `<option value="${e(key)}"${key===active?' selected':''}>${profile?
    e(publishingName(profile)+(profile.statsReconnect?' · 需重新连接':'')):'全部账号'}</option>`;
};

// The offline examples have a fixed cover index, never an arbitrary URL.
function coverCanvas(row) {
  if(row.cover===null)return;
  const canvas=document.createElement('canvas');
  canvas.width=108;canvas.height=192;
  const paint=canvas.getContext('2d');
  if(!paint)return;
  const inks=['#2955a6','#08695e','#984d36','#72478f','#394678','#266e83'];
  const wash=paint.createLinearGradient(0,0,108,192);
  wash.addColorStop(0,inks[row.cover%inks.length]);wash.addColorStop(1,'#142a42');
  paint.fillStyle=wash;
  paint.fillRect(0,0,108,192);
  paint.fillStyle='rgba(255,255,255,.12)';
  paint.beginPath();paint.arc(86,53,53,0,Math.PI*2);paint.fill();
  paint.fillStyle='#ffffff';
  paint.font='bold 18px sans-serif';
  paint.fillText('星轨',12,30);
  paint.font='bold 44px sans-serif';
  paint.fillText(pad(row.cover+1),12,111);
  paint.font='bold 16px sans-serif';
  paint.fillText('模拟短片',12,168);
  canvas.setAttribute('role','img');
  canvas.setAttribute('aria-label','模拟短片封面 '+(row.cover+1));
  return canvas;
}

const metric=(title,value,detail='')=>`<div class="ops-panel ops-stat"><span>${title}</span><strong>${number(value)}</strong>
  ${detail?`<small>${detail}</small>`:''}</div>`;
function totalsMarkup(totals) {
  const growth=totals.reported?'近 '+totals.days+' 天新增 '+number(totals.newFollowers):'';
  return metric('粉丝',totals.followers,growth)+metric('获赞',totals.likes)+metric('作品',totals.videos)+
    metric('近 '+(totals.days||7)+' 天播放',totals.views,totals.reported?
        '点赞 '+number(totals.recentLikes)+' · 评论 '+number(totals.comments):'暂未取得统计');
}
function videoTable(entries,sort,dir,index) {
  const selected=entries.slice((index-1)*pageSize,index*pageSize);
  const heads=['视频','账号',...[...videoFields].map(([key,title])=>sortButton(key,title,sort,dir,'videos'))];
  const content=selected.map((v,i)=>`<tr>
    <td><div class="pub-video-cell"><span data-video-cover="${i}">—</span>
      <span>${e(v.caption||'（没写文案）')}<small>${lengthText(v.durationSec)}</small></span>
    </div></td>
    <td class="pub-wrap">${e(v.accountName)}</td>
    <td>${when(v.createdAt)}</td>
    <td>${number(v.views)}</td><td>${number(v.likes)}</td><td>${number(v.comments)}</td><td>${number(v.shares)}</td>
  </tr>`);
  const max=Math.ceil(entries.length/pageSize);
  const nav=`<div class="web-pages"><span>共 ${entries.length} 条 · 每页 ${pageSize} 条</span>
    <button type="button" data-video-page="-1" ${index===1?'disabled':''}>上一页</button>${index} / ${max}
    <button type="button" data-video-page="1" ${index>=max?'disabled':''}>下一页</button></div>`;
  return {content:table(heads,content,'视频数据','pub-table')+nav,selected};
}

export function mountVideoStats(ctx,request,reloadAccounts){
  const {body,rows,state,expired}=ctx;
  let account=state.statsKey||'all';
  if(account!=='all'&&!rows.some(r=>r.key===account))account='';
  body.innerHTML=`<section class="ops-panel web-list pub-video-list">
    <div class="web-between"><h3>视频数据</h3>
      <div class="pub-filter"><select aria-label="看哪个账号">${account?'':'<option value="" selected disabled>请选择账号</option>'}${[null,...rows].map(r=>accountOption(r,account)).join('')}</select>
        <button type="button" data-video-export disabled>导出表格</button></div>
    </div>
    <p class="pub-video-notes"></p>
    <div class="pub-video-cards"></div>
    <div class="pub-feedback"><p role="status" tabindex="-1"></p><button type="button" data-reload-videos hidden>重试</button></div>
    <div data-video-results></div>
    <p class="ops-foot">模拟统计仅作演示。正式数据可能比应用内延迟 1～2 天，每个账号最多读取最近 ${recentLimit} 条。</p>
  </section>`;
  const at=s=>body.querySelector(s);
  const feedback=at('[role=status]'),list=at('[data-video-results]'),cards=at('.pub-video-cards');
  const picker=at('select'),retry=at('[data-reload-videos]'),download=at('[data-video-export]');
  let batch,sorted=[],sort='createdAt',dir='desc',page=1,active,exporting=false,stale=false;
  const valid=op=>body.isConnected&&!op.signal.aborted&&active===op;
  const show=(message,error=false)=>{
    feedback.textContent=message;
    feedback.classList.toggle('pub-error',error);
  };
  const allowExport=()=>{
    download.disabled=exporting||!batch?.done||!batch.entries.length;
    download.title=exporting?'正在生成表格':batch?.done?'':'视频读完后才能导出';
  };
  const clearResults=()=>{
    batch=null;sorted=[];page=1;
    list.replaceChildren();cards.replaceChildren();allowExport();
  };
  const changed=()=>{
    stale=true;
    clearResults();
    at('.pub-video-notes').textContent='';
    picker.replaceChildren(new Option('请重新读取账号',''));
    picker.disabled=true;
    retry.textContent='重新读取';retry.hidden=false;
    show('可见数据已发生变化，请重新读取。',true);
  };
  const paint=(control)=>{
    sorted=orderVideos(batch.entries,sort,dir);
    if(!sorted.length){list.replaceChildren();return;}
    const left=at('.pub-table')?.scrollLeft||0;
    const result=videoTable(sorted,sort,dir,page);
    list.innerHTML=result.content;
    for(const holder of list.querySelectorAll('[data-video-cover]')){
      const canvas=coverCanvas(result.selected[Number(holder.dataset.videoCover)]);
      if(canvas)holder.replaceChildren(canvas);
    }
    if(control){
      const scroll=at('.pub-table');
      scroll.scrollLeft=left;
      if(control.dataset.sort)at('[data-sort="'+sort+'"]').focus({preventScroll:true});
      else{scroll.focus({preventScroll:true});scroll.scrollIntoView({block:'nearest'});}
    }
  };
  const read=async()=>{
    active?.abort();active=new AbortController();
    const op=active;
    exporting=false;retry.hidden=true;clearResults();
    if(stale){
      show('正在重新读取账号…');
      try{await reloadAccounts(op.signal);}
      catch(err){
        if(!valid(op))return;
        if(err.status===401)return expired();
        show('暂时无法重新读取账号，请重试。',true);retry.hidden=false;
      }
      return;
    }
    if(!account){show('原先选择的账号已断开，请选择其他账号。');return;}
    const profiles=allowedProfiles(rows,account);
    const denied=rows.filter(r=>r.statsReconnect&&(account==='all'||r.key===account));
    at('.pub-video-notes').textContent=denied.length?
      denied.map(publishingName).join('、')+' 需要重新连接才能看数据。':'';
    if(!profiles.length){show('尚无可查看视频数据的账号。');return;}
    show('正在读取视频数据…');
    try{
      do{
        const response=await request('publishing/videos',{account,offset:batch?.entries.length||0});
        if(!valid(op))return;
        batch=readVideoBatch(batch,response,rows,account);
        cards.innerHTML=totalsMarkup(batch.totals);
        paint();
        if(!batch.done)show('正在读取较早的视频，已读 '+batch.entries.length+' 条。读完后才能导出。');
      }while(!batch.done);
      show(batch.entries.length?'已读 '+batch.entries.length+' 条 · '+profiles.length+' 个账号。':'所选账号还没有公开的视频。');
      allowExport();
    }catch(err){
      if(!valid(op))return;
      if(err.status===401)return expired();
      if(err.status===403||err.status===409)return changed();
      show('未能读完视频，请重新读取。',true);retry.hidden=false;
    }
  };

  async function exportVideos(){
    if(download.disabled||exporting||!batch?.done)return;
    const op=active,records=sorted;
    exporting=true;allowExport();
    show('正在生成表格…');
    try{
      const {videoWorkbook}=await import('./web-video-workbook.js');
      if(!valid(op))return;
      const blob=await videoWorkbook(batch,records,async (row,index)=>{
        // Yield between small groups. Waiting for a separate browser idle
        // callback for every thumbnail can stall a long export in a busy tab.
        if(index%8===0){
          show('正在生成表格，已处理 '+index+' / '+records.length+' 条…');
          await new Promise(resolve=>setTimeout(resolve,0));
          op.signal.throwIfAborted();
        }
        const canvas=coverCanvas(row);
        if(!canvas)return null;
        const image=canvas.toDataURL('image/png').split(',')[1];
        return image?Uint8Array.from(atob(image),c=>c.charCodeAt(0)):null;
      },op.signal);
      if(!valid(op))return;
      // Check the signed-in scope again after encoding the images. Discard
      // a file that finished after sign-out or an account change.
      let check;
      do{
        const offset=check?.entries.length||0;
        const fresh=await request('publishing/videos',{account,offset});
        if(!valid(op))return;
        check=readVideoBatch(check,fresh,rows,account);
        if(check.total!==batch.total||JSON.stringify(check.reports)!==JSON.stringify(batch.reports)||
            JSON.stringify(check.entries.slice(offset))!==JSON.stringify(batch.entries.slice(offset,check.entries.length)))
          return changed();
      }while(!check.done);
      const link=document.createElement('a');
      link.href=URL.createObjectURL(blob);
      link.download='TikTok视频数据-'+when(Date.now()).slice(0,10)+'.xlsx';
      try{link.click();}
      finally{setTimeout(()=>URL.revokeObjectURL(link.href),30000);}
      show('已生成 '+records.length+' 条视频的表格。');
    }catch(err){
      if(!valid(op))return;
      if(err.status===401)return expired();
      if(err.status===403||err.status===409)return changed();
      show('表格未能导出，请重试。',true);
    }finally{
      if(valid(op)){exporting=false;allowExport();}
    }
  }
  picker.addEventListener('change',()=>{
    account=state.statsKey=picker.value;
    sort='createdAt';dir='desc';
    void read();
  });
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled||!batch)return;
    if(videoFields.has(button.dataset.sort)){
      sort=button.dataset.sort;dir=button.dataset.direction;page=1;
    }else if(button.hasAttribute('data-video-page')){
      page+=Number(button.dataset.videoPage);
    }else return;
    paint(button);
  });
  download.addEventListener('click',exportVideos);
  retry.addEventListener('click',read);
  void read();
  return ()=>{active?.abort();batch=null;sorted=[];};
}
