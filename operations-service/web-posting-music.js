import {operationsEscape as e} from '../src/operations-ui.js';
import {publishingCountries} from './web-publish-model.js';
import {checkMusic,demoSound,musicRegion,readMusicSamples} from './web-posting-sound.js';
import {renderLocalMix} from './web-local-mix.js';

const marketOptions=[...publishingCountries].map(([key,title])=>`<option value="${key}">${e(title)}</option>`).join('');
const slider=(key,text)=>`<label><span>${text} <output data-volume="${key}">50</output></span>
  <input type="range" min="0" max="100" step="1" value="50" aria-label="${text}" data-volume-input="${key}"></label>`;
const content=`<div class="pub-music">
  <div class="web-between"><h3>音乐 <small>选填</small></h3><div class="pub-checks">
    <button type="button" data-pick-audio>选本机音频</button>
    <input type="file" data-local-audio hidden accept="audio/*" aria-label="选择本机试听音频">
    <button type="button" data-open-music aria-expanded="false">选音乐</button>
    <button type="button" data-remove-music hidden>去掉</button>
  </div></div>
  <div data-music-choice></div>
  <section data-music-chooser hidden>
    <div class="web-between"><strong>本周热门 · 模拟</strong>
      <select aria-label="看哪个国家的热门">${marketOptions}</select></div>
    <small>这里使用本机合成的测试音。没有接入 TikTok 商用曲库。</small>
    <div data-music-results></div>
    <button type="button" data-no-track>不加了</button>
  </section>
  <audio data-demo-audio preload="none"></audio>
  <div class="pub-sliders" hidden>
    ${slider('volume','音乐音量')+slider('originalVolume','视频原声音量')}
    <button type="button" data-mix-audio aria-pressed="false">合并试听</button>
    <small>合并试听从片头播放，音乐循环，原视频不变。</small>
    <div data-render-controls hidden>
      <button type="button" data-render-mix>保存混音 WebM</button>
      <small>约需一段视频的时长。请保留此页，只使用有权使用的音频。</small>
    </div>
  </div>
  <p role="status" data-music-status></p>
</div>`;
const time=n=>Math.floor(n/60)+':'+String(n%60).padStart(2,'0');
const audition=track=>`<button type="button" data-audition="${track.key}"
  aria-label="试听 ${e(track.name)}" ${track.preview?'':'disabled'}>试听</button>`;

export function mountMusic(root,ctx,video){
  root.innerHTML=content;
  const at=s=>root.querySelector(s),audio=at('audio'),open=at('[data-open-music]'),remove=at('[data-remove-music]');
  const picker=at('select'),chooser=at('[data-music-chooser]'),results=at('[data-music-results]');
  const choice=at('[data-music-choice]'),sliders=at('.pub-sliders'),status=at('[data-music-status]');
  const mix=at('[data-mix-audio]');
  const local=at('[data-local-audio]'),pick=at('[data-pick-audio]');
  open.hidden=!!ctx.localOnly;
  const save=at('[data-render-mix]');
  let account=null,region='US',list=[],selected=null,chosen,revision=0,current,rendering;
  const checkLevels=()=>{
    if(!chosen?.file)return checkMusic(selected);
    if(!selected.volume&&!selected.originalVolume)throw new Error('音乐和视频原声都已关闭，请至少保留一种声音。');
  };
  const label=(text='',error=false)=>{
    status.textContent=text;
    status.classList.toggle('pub-error',error);
  };
  function cancelMix(){
    if(!rendering)return;
    rendering.abort();rendering=null;
    save.textContent='保存混音 WebM';
    label('已取消本机混音。');
  }
  save.onclick=async()=>{
    if(rendering)return cancelMix();
    if(!ctx.localOnly||!chosen?.file)return;
    try{checkLevels();}catch(error){label(error.message,true);return;}
    stop();video.pause();
    const job=rendering=new AbortController();
    save.textContent='取消混音';
    label('正在准备本机混音…');
    try{
      const file=await renderLocalMix(video.src,chosen.file,selected,job.signal,seconds=>{
        if(rendering===job)label('正在混音，已处理 '+seconds+' 秒。');
      });
      if(job.signal.aborted||!root.isConnected)return;
      const a=document.createElement('a');
      a.download='星轨-本机混音.webm';
      a.href=URL.createObjectURL(file);
      try{a.click();label('已生成混音视频，请查看浏览器下载。');}
      finally{setTimeout(()=>URL.revokeObjectURL(a.href),1000);}
    }catch(error){
      if(!job.signal.aborted)label(error.message||'本机混音未完成。',true);
    }finally{
      if(job===rendering){rendering=null;save.textContent='保存混音 WebM';}
    }
  };
  function refreshPlay(){
    for(const btn of root.querySelectorAll('[data-audition]')){
      const track=list.find(t=>t.key===btn.dataset.audition)||chosen;
      if(!track)continue;
      const playing=track.key===current?.key&&!current?.video;
      btn.textContent=playing?'停止试听':'试听';
      btn.setAttribute('aria-label',btn.textContent+' '+track.name);
      btn.setAttribute('aria-pressed',String(playing));
    }
    mix.textContent=current?.video?'停止合并试听':'合并试听';
    mix.setAttribute('aria-pressed',String(!!current?.video));
  }
  const stop=()=>{
    if(!current)return;
    const {url,video:prior}=current;
    current=null;
    audio.pause();
    audio.loop=false;
    if(prior){
      video.pause();
      video.muted=prior.muted;
      video.volume=prior.volume;
      if(video.currentSrc===prior.src&&video.readyState)video.currentTime=prior.time;
    }
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(url);
    refreshPlay();
  };
  const levels=()=>{
    if(!current?.video)return;
    audio.volume=selected.volume/100;
    video.volume=selected.originalVolume/100;
    video.muted=!video.volume;
  };
  const play=async (track,together=false)=>{
    cancelMix();
    const again=track.key===current?.key&&!!current?.video===together;
    stop();
    if(again||!track.preview)return;
    if(together){
      try{checkLevels();}
      catch(err){label(err.message,true);return;}
    }
    video.pause();
    const clip={key:track.key,url:URL.createObjectURL(track.file||demoSound(track.key.split('-')[0],track.key))};
    current=clip;
    audio.src=clip.url;
    audio.playbackRate=together?video.playbackRate:1;
    audio.volume=1;
    if(together){
      clip.video={muted:video.muted,volume:video.volume,time:video.currentTime,src:video.currentSrc};
      video.currentTime=0;
      audio.loop=true;
      levels();
    }
    refreshPlay();
    try{await Promise.all([audio.play(),together&&video.play()]);}
    catch{
      if(current!==clip)return;
      stop();label('试听失败，请重新选择。',true);
    }
  };
  audio.addEventListener('ended',()=>{if(audio.ended)stop();});
  audio.addEventListener('error',()=>{if(current&&audio.error){stop();label('试听中断，请重试。',true);}});
  const events=new AbortController(),onVideo=(name,handler)=>video.addEventListener(name,handler,{signal:events.signal});
  onVideo('play',()=>{if(!current?.video)stop();});
  onVideo('pause',()=>{if(current?.video&&video.paused)stop();});
  onVideo('ended',()=>{if(current?.video)stop();});
  onVideo('seeked',()=>{if(current?.video&&audio.duration)audio.currentTime=video.currentTime%audio.duration;});
  onVideo('ratechange',()=>{if(current?.video)audio.playbackRate=video.playbackRate;});
  mix.addEventListener('click',()=>{if(chosen)void play(chosen,true);});
  function update(){
    const description=chosen?.file?(ctx.localOnly?'本机音频 · 仅在此页使用':'本机试听 · 音频不上传、不随任务保存'):
      chosen?publishingCountries.get(selected.country)+' · '+chosen.artist+' · '+time(chosen.durationSec)+' · 从头开始放':'';
    choice.innerHTML=selected?`<div class="pub-song">
      <div><strong>${e(chosen.name)}</strong><small>${e(description)}</small></div>
      ${audition(chosen)}</div>`:'<small>不加音乐，保留视频原声</small>';
    sliders.hidden=remove.hidden=!selected;
    at('[data-render-controls]').hidden=!ctx.localOnly||!chosen?.file;
    mix.hidden=!chosen?.preview;
    if(selected){
      for(const slider of sliders.querySelectorAll('input')){
        const key=slider.dataset.volumeInput;
        slider.value=selected[key];
        at('[data-volume="'+key+'"]').textContent=selected[key];
      }
    }
    open.textContent=chooser.hidden?(selected?'换一首':'选音乐'):'收起';
    open.setAttribute('aria-expanded',String(!chooser.hidden));
    open.disabled=!account;
    pick.textContent=chosen?.file?'换本机音频':'选本机音频';
  }

  const load=async()=>{
    const ticket=++revision,country=picker.value;
    stop();list=[];results.replaceChildren();
    label('正在读取模拟音乐…');
    try{
      const data=await ctx.request('publishing/music',{country});
      if(!root.isConnected||ticket!==revision)return;
      list=readMusicSamples(data,country);
      label(list.length?'':'该国家没有本周模拟曲目，请换个国家。');
      results.innerHTML=list.map((t,i)=>`<div class="pub-song">
        <div><strong>${t.rank}. ${e(t.name)}</strong><small>${e(t.artist)} · ${time(t.durationSec)}</small></div>
        <div class="pub-checks">${audition(t)}
          <button type="button" data-use-track="${i}" ${selected?.key===t.key?'disabled':''}>${selected?.key===t.key?'已选':'用这首'}</button></div>
      </div>`).join('');
    }catch(err){
      if(!root.isConnected||ticket!==revision)return;
      if(err.status===401)return ctx.expired();
      label('未读到模拟音乐，请重试。',true);
      results.innerHTML='<button type="button" data-reload-music>重试</button>';
    }
  };
  const clear=()=>{
    revision++;cancelMix();stop();
    list=[];results.replaceChildren();chooser.hidden=true;
    label();update();
  };
  const drop=()=>{selected=null;chosen=null;clear();};
  pick.addEventListener('click',()=>local.click());
  local.addEventListener('change',()=>{
    const file=local.files[0];
    local.value='';
    if(!file)return;
    chosen={key:'local',name:file.name,file,preview:true};
    selected={key:'local',volume:selected?.volume??50,originalVolume:selected?.originalVolume??50};
    clear();pick.focus();
  });
  open.addEventListener('click',()=>{
    if(!chooser.hidden){clear();return;}
    stop();
    picker.value=selected?.country||region;
    chooser.hidden=false;
    update();void load();
  });
  picker.addEventListener('change',load);
  at('[data-no-track]').addEventListener('click',()=>{drop();open.focus();});
  remove.addEventListener('click',()=>{drop();open.focus();});
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button||button.disabled)return;
    if(button.hasAttribute('data-reload-music'))return void load();
    if(button.hasAttribute('data-use-track')){
      const track=list[Number(button.dataset.useTrack)];
      if(!track)return;
      selected={country:picker.value,key:track.key,volume:selected?.volume??50,originalVolume:selected?.originalVolume??50};
      chosen=track;
      clear();open.focus();
    }else if(button.hasAttribute('data-audition')){
      const track=list.find(t=>t.key===button.dataset.audition)||
        (chosen?.key===button.dataset.audition?chosen:null);
      if(track)void play(track);
    }
  });
  sliders.addEventListener('input',event=>{
    const key=event.target.dataset.volumeInput;
    if(!selected||!['volume','originalVolume'].includes(key))return;
    const wasRendering=!!rendering;
    cancelMix();
    selected[key]=event.target.valueAsNumber;
    levels();
    at('[data-volume="'+key+'"]').textContent=selected[key];
    try{checkLevels();label(wasRendering?'音量已调整，请重新保存混音。':'');}
    catch(err){label(err.message,true);}
  });
  update();
  return {
    account(profile){
      if(account===profile?.key)return;
      account=profile?.key;
      region=musicRegion(profile?.country);
      const hadTrack=!!selected;
      drop();
      if(hadTrack)label('切换了模拟账号，请为当前账号重新选曲。');
    },
    read(){
      stop();
      if(chosen?.file)return '本机音频仅供试听，模拟任务保留视频原声。';
      try{return checkMusic(selected);}
      catch(err){
        label(err.message,true);
        sliders.querySelector('input').focus();
        return null;
      }
    },
    clear,
    stop(){revision++;cancelMix();stop();events.abort();chosen=selected=null;}
  };
}
