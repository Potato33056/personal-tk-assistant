import {operationsEscape as e} from '../src/operations-ui.js';
import {publishingName} from './web-publish-model.js';
import {appendTopic,checkCaption,checkDuration,videoCaption} from './web-video-model.js';
import {coverControls,mountCover} from './web-video-cover.js';
import {getFrame,readVideo,releaseVideo,sendSample} from './web-video-reader.js';
import {mountPostingControls} from './web-posting-controls.js';
import {mountPostSettings} from './web-posting-settings.js';
import {mountMusic} from './web-posting-music.js';
import {chooseSample,prepareSample,sourceName} from './web-video-sources.js';

const editor=`<section class="ops-panel pub-editor">
  <div class="web-between"><h3>视频素材</h3>
    <div class="operations-controls">
      <button type="button" data-library="generated">从生成记录选</button>
      <button type="button" data-library="assets">从资产库选</button>
      <button type="button" data-pick-video>上传视频</button>
    </div>
    <input type="file" aria-label="上传视频" accept=".mp4,.mov,.webm,video/mp4,video/quicktime,video/webm" hidden>
  </div>
  <small>生成记录和资产库提供本机样片。上传文件仅在本机核对大小，不保存。支持 MP4、MOV 和 WebM，3 秒到 10 分钟，最大 500 MB。</small>
  <div class="pub-loading" hidden>
    <progress aria-label="本机模拟上传" max="100"></progress>
    <button type="button" data-cancel-video>取消</button>
  </div>
  <p data-media-status role="status"></p>
  <button type="button" data-retry-video hidden>重试</button>
  <div class="pub-edit" hidden>
    <div class="pub-player"><video playsinline controls preload="metadata" aria-label="视频预览"></video>
      <small data-video-label></small></div>
    <section class="pub-fields">
      <div data-posting-time></div>
      <div class="pub-fields" data-post-edit>
      <label>标题<textarea rows="3" maxlength="2200" aria-label="标题" placeholder="可以不写标题"></textarea></label>
      <label>话题<input type="text" aria-label="话题" autocomplete="off" placeholder="输入后按回车，不用打 #"></label>
      <div class="pub-chips" data-topics></div>
      <div class="pub-chips" data-recent-topics></div>
      <div class="web-between"><small data-topic-count></small><small data-text-count></small></div>
      <div data-caption-preview></div>
      <div data-cover-editor></div>
      <div data-post-music></div>
      <div data-post-settings></div>
      </div>
      <p role="alert"></p>
      <div class="web-between"><small>离开页面或刷新会清空本次素材。</small>
        <button type="button" class="primary" data-next-video>下一步，确认</button></div>
    </section>
  </div>
</section>`;

function topicControls(root,recent) {
  const at=s=>root.querySelector(s);
  const title=at('textarea'),input=at('[aria-label=话题]'),chips=at('[data-topics]'),warning=at('[role=alert]');
  let topics=[];
  const render=()=>{
    const caption=videoCaption(title.value,topics);
    at('[data-topic-count]').textContent=topics.length+' / 10 个话题';
    at('[data-text-count]').textContent=caption.length+' / 2200 字';
    at('[data-caption-preview]').textContent=caption;
    warning.textContent=caption.length>2200?'标题和话题合计不能超过 2200 字。':'';
    chips.innerHTML=topics.map((t,i)=>`<button type="button" data-topic="${i}" aria-label="移除话题 ${e(t)}">#${e(t)} ×</button>`).join('');
    const choices=recent.map((t,i)=>topics.some(tag=>tag.toLowerCase()===t.toLowerCase())?'':
      `<button type="button" data-recent="${i}">#${e(t)}</button>`).join('');
    at('[data-recent-topics]').innerHTML=choices?'<small>最近用过</small>'+choices:'';
  };
  const accept=()=>{
    topics=appendTopic(topics,input.value);
    input.value='';render();
  };
  input.addEventListener('keydown',event=>{
    if(event.key!=='Enter'||event.isComposing||event.keyCode===229)return;
    event.preventDefault();
    try{accept();}catch(err){warning.textContent=err.message;}
  });
  title.addEventListener('input',render);
  at('[data-recent-topics]').addEventListener('click',event=>{
    const button=event.target.closest('[data-recent]');
    if(!button)return;
    try{
      topics=appendTopic(topics,recent[Number(button.dataset.recent)]);
      render();input.focus();
    }catch(err){warning.textContent=err.message;}
  });
  chips.addEventListener('click',event=>{
    const btn=event.target.closest('[data-topic]');
    if(!btn)return;
    topics.splice(Number(btn.dataset.topic),1);
    render();input.focus();
  });
  render();
  return ()=>{accept();return checkCaption(title.value,topics);};
}

function review({root,openDialog,receipts},button,clip,account,caption,choice,{timing,options,music}) {
  const plan=timing.read(account,clip);
  if(!plan)return;
  const confirmSample=dialog=>{
    const draft=plan.mode==='inbox';
    dialog.insertAdjacentHTML('beforeend',`<footer>
      <button type="button" data-close>返回修改</button>
      <button type="button" class="primary" data-confirm-post></button></footer>`);
    receipts.confirm(dialog,{action:draft?'inbox':'direct',id:crypto.randomUUID(),
      account:account.key,revision:account.revision,durationMs:Math.round(clip.seconds*1000),
      source:clip.item?.source||'upload',item:clip.item?.key??null,ai:draft?null:options.ai()},
      draft?'确认模拟草稿':'确认模拟直发');
  };
  if(plan.mode==='inbox'){
    const dialog=openDialog(root,button,'确认模拟草稿',`<div class="pub-fields">
      <h3>发到草稿箱</h3><p>${e(publishingName(account))}</p>
      <h3>视频</h3><p data-confirm-source>${e(clip.name)} · ${clip.seconds.toFixed(1)} 秒 · ${sourceName(clip.item)}</p>
      <p>草稿由你在 TikTok 收件箱中打开后决定是否发布。AI 视频请在发布前开启「AI 生成内容」。</p>
      <small>只添加本机模拟记录，不会投递素材或公开发布。</small><p role="alert" data-time-error></p>
    </div>`,'video-review');
    return confirmSample(dialog);
  }
  const settings=options.read();
  if(settings===null)return;
  const sound=music.read();
  if(sound===null)return;
  const dialog=openDialog(root,button,'确认视频信息',`<div class="pub-review">
    <div class="pub-thumb"><div data-confirm-cover></div><small>主页封面 · ${e(choice.text)}</small></div>
    <div class="pub-fields"><h3>发到</h3><p>${e(publishingName(account))}</p>
      <h3>什么时候</h3><p data-confirm-time>${e(plan.label)}</p>
      <h3>视频</h3><p data-confirm-source>${e(clip.name)} · ${clip.seconds.toFixed(1)} 秒 · ${sourceName(clip.item)}</p>
      <h3>标题和话题</h3><p class="web-original" data-confirm-caption>${e(caption||'未填写')}</p>
      <h3>音乐</h3><p data-confirm-music>${e(sound)}</p>
      <h3>其他</h3><p data-confirm-options>${e(settings)}</p>
      <small>${plan.mode==='later'?'只记录本机模拟排期。到点前可取消，不会发布。':receipts?'只添加本机模拟记录，不会发布到 TikTok。':'仅本机预览。未连接 TikTok，不能提交发布或草稿。'}</small>
      <p role="alert" data-time-error></p>
    </div>
  </div>`,'video-review');
  const canvas=document.createElement('canvas');
  canvas.width=choice.canvas.width;canvas.height=choice.canvas.height;
  canvas.getContext('2d').drawImage(choice.canvas,0,0);
  canvas.setAttribute('aria-label',choice.text);
  dialog.querySelector('[data-confirm-cover]').append(canvas);
  if(receipts&&plan.mode==='now')confirmSample(dialog);
  else timing.confirm(dialog,plan);
}

// Normal website, without a publisher grant. No request function, sample
// library or task controls are passed to the local player.
export function mountLocalPreview(tabs){
  const root=document.createElement('section');
  root.className='pub-work';
  root.innerHTML=`<section class="ops-panel pub-editor" data-local-preview>
    <div class="web-between"><h3>本机预览</h3>
      <div class="operations-controls">
        <button type="button" data-local-pick>选择视频</button>
        <button type="button" data-local-cancel hidden>取消读取</button>
        <button type="button" data-local-clear hidden>清空素材</button>
      </div>
    </div>
    <small>可预览 MP4、MOV 和 WebM，3 秒到 10 分钟，最大 500 MB。视频和音频仅在此页播放，离开即清空。</small>
    <p role="status" data-media-status></p>
    <div class="pub-edit" hidden><div class="pub-player"><small data-video-label></small></div>
      <section class="pub-fields" data-post-music></section></div>
  </section>`;
  tabs.after(root);
  const at=s=>root.querySelector(s),input=document.createElement('input'),pick=at('[data-local-pick]');
  input.type='file';
  input.accept='.mp4,.mov,.webm,video/mp4,video/quicktime,video/webm';
  const cancel=at('[data-local-cancel]'),clear=at('[data-local-clear]'),edit=at('.pub-edit');
  const status=at('[role=status]'),sound=at('[data-post-music]');
  let work,clip,music;
  const discard=()=>{
    music?.stop();music=null;sound.replaceChildren();
    if(clip){releaseVideo(clip.video);clip.video.remove();URL.revokeObjectURL(clip.url);clip=null;}
    at('[data-video-label]').textContent='';
    clear.hidden=edit.hidden=true;pick.textContent='选择视频';
  };
  const finish=()=>{
    work?.abort();work=null;cancel.hidden=true;pick.hidden=false;
    status.textContent='';status.classList.remove('pub-error');
  };
  const dispose=()=>{finish();discard();};
  cancel.onclick=()=>{finish();pick.focus();};
  clear.onclick=()=>{dispose();pick.focus();};
  pick.onclick=()=>input.click();
  input.onchange=async()=>{
    const file=input.files[0];input.value='';
    if(!file||!root.isConnected)return;
    finish();music?.clear();
    const job=work=new AbortController();
    cancel.hidden=false;pick.hidden=true;
    status.textContent='正在读取本机视频…';
    try{
      const next=await readVideo(file,job.signal);
      if(job!==work||!root.isConnected){releaseVideo(next.video);URL.revokeObjectURL(next.url);return;}
      finish();discard();
      clip=next;
      next.video.controls=true;next.video.muted=false;
      next.video.setAttribute('aria-label','本机视频预览');
      at('.pub-player').prepend(next.video);
      at('[data-video-label]').textContent=file.name+' · '+clip.seconds.toFixed(1)+' 秒';
      music=mountMusic(sound,{localOnly:true},next.video);
      edit.hidden=clear.hidden=false;pick.textContent='更换视频';
    }catch(error){
      if(job!==work)return;
      finish();
      status.textContent=error.message+(clip?' 保留原视频。':'');
      status.classList.add('pub-error');
    }
  };
  return dispose;
}

export function mountVideoEditor(ctx) {
  const {body,rows,state,expired}=ctx;
  body.insertAdjacentHTML('beforeend',editor);
  const root=body.querySelector('.pub-editor'),at=s=>root.querySelector(s);
  const source=at('[aria-label=上传视频]'),pick=at('[data-pick-video]'),next=at('[data-next-video]');
  const libraries=root.querySelectorAll('[data-library]');
  const player=at('video'),edit=at('.pub-edit'),coverRoot=at('[data-cover-editor]');
  const loading=at('.pub-loading'),progress=at('progress'),status=at('[data-media-status]'),retry=at('[data-retry-video]');
  const caption=topicControls(root,ctx.recentTopics);
  const options=mountPostSettings(at('[data-post-settings]'));
  const music=mountMusic(at('[data-post-music]'),ctx,player);
  let work,clip,cover,failed,inboxMode=false;
  const ready=()=>{
    next.disabled=!!work || (inboxMode&&!ctx.receipts);
  };
  const durationHint=profile=>{
    const alert=at('[role=alert]');
    alert.textContent='';
    if(!clip||!profile)return;
    try{checkDuration(clip.seconds,profile.maxVideoSeconds);}
    catch(error){alert.textContent=error.message;}
  };
  const timing=mountPostingControls(at('[data-posting-time]'),ctx,{
    account:profile=>{options.account(profile);music.account(profile);durationHint(profile);},
    mode:key=>{
      const inbox=key==='inbox';
      if(inbox)music.clear();
      at('[data-post-edit]').hidden=inbox;
      next.textContent=inbox?(ctx.receipts?'核对模拟草稿':'发到草稿箱'):'下一步，确认';
      inboxMode=inbox;
      ready();
      durationHint(rows.find(r=>r.key===state.publishKey));
    }
  });
  const tell=(text,error=false)=>{
    status.textContent=text;
    status.classList.toggle('pub-error',error);
  };
  const drop=entry=>{
    if(!entry)return;
    releaseVideo(entry.video);URL.revokeObjectURL(entry.url);
  };
  const busy=value=>{
    loading.hidden=!value;ready();pick.disabled=value;
    for(const button of libraries)button.disabled=value;
    if(value){progress.removeAttribute('value');music.clear();}
    if(clip)edit.inert=value;
  };
  const cancel=()=>{
    if(!work)return;
    work.abort();
    work=null;failed=null;
    busy(false);
    tell('已取消本次选择。'+(clip?'保留原视频。':''));
  };
  const load=async selection=>{
    if(!selection)return;
    const {item}=selection;
    cancel();retry.hidden=true;failed=null;
    const operation=new AbortController();
    work=operation;
    const {signal}=operation;
    let candidate;
    try{
      progress.setAttribute('aria-label',item?'读取本机样片':'本机模拟上传');
      busy(true);
      if(item)tell('正在核对'+sourceName(item)+'中的视频…');
      const file=item?await prepareSample(ctx.request,item,signal):selection.file;
      signal.throwIfAborted();
      tell('正在检查视频格式、时长和画面…');
      candidate=await readVideo(file,signal);
      const first=await getFrame(candidate,0,signal);
      signal.throwIfAborted();
      if(!item){
        tell('正在传到本机模拟服务…');
        await sendSample(file,candidate.type,signal,percent=>{
          if(signal.aborted)return;
          progress.value=percent;
          tell('正在传到本机模拟服务 '+percent+'%');
        });
      }
      if(signal.aborted||!root.isConnected)return;
      cover?.stop();releaseVideo(player);drop(clip);
      clip={...candidate,item,name:item?.name||file.name};
      candidate=null;
      player.src=clip.url;
      at('[data-video-label]').textContent=clip.name+' · '+clip.seconds.toFixed(1)+' 秒 · '+sourceName(item);
      options.video(!!item?.generated);
      coverRoot.innerHTML=coverControls;
      cover=mountCover(coverRoot,clip,first,expired);
      edit.hidden=false;
      pick.textContent='更换视频';
      durationHint(rows.find(r=>r.key===state.publishKey));
      tell((item?'已选'+sourceName(item)+'样片。':'本机模拟传输完成。')+'请核对标题、话题和封面。');
    }catch(err){
      if(signal.aborted||!root.isConnected)return;
      if(err.status===401)return expired();
      tell(err.message+(clip?' 保留原视频。':''),true);
      if(!item||![404,409].includes(err.status)){failed=selection;retry.hidden=false;}
    }finally{
      drop(candidate);
      if(work===operation){work=null;busy(false);}
    }
  };
  pick.addEventListener('click',()=>source.click());
  for(const button of libraries)button.addEventListener('click',()=>{
    if(!work)chooseSample(ctx,button,item=>void load({item}));
  });
  source.addEventListener('change',()=>{
    const file=source.files[0];source.value='';
    if(file)void load({file});
  });
  at('[data-cancel-video]').addEventListener('click',cancel);
  retry.addEventListener('click',()=>load(failed));
  next.addEventListener('click',()=>{
    if(!clip||work)return;
    at('[role=alert]').textContent='';
    try{
      const account=rows.find(r=>r.key===state.publishKey&&!r.reconnect);
      if(!account)throw new Error('请先选择可用的模拟发布账号。');
      checkDuration(clip.seconds,account.maxVideoSeconds);
      const inbox=timing.inbox();
      review(ctx,next,clip,account,inbox?'':caption(),inbox?null:cover.read(),{timing,options,music});
    }catch(err){at('[role=alert]').textContent=err.message;}
  });
  return ()=>{
    work?.abort();work=null;cover?.stop();timing.stop();music.stop();
    releaseVideo(player);drop(clip);clip=cover=failed=null;
  };
}
