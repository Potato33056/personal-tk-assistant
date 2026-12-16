import {getFrame,readCover,sendSample} from './web-video-reader.js';
import {checkFrame,lastFrameMs} from './web-video-model.js';

export const coverControls=`<section class="pub-cover">
  <div class="web-between"><h3>封面</h3><div role="group" class="product-pair" aria-label="封面来源">
    <button type="button" data-cover="first" aria-pressed="true">默认封面</button>
    <button type="button" data-cover="frame" aria-pressed="false">选一帧</button>
    <button type="button" data-cover="upload" aria-pressed="false">上传图片</button>
  </div></div>
  <div data-mode="first">默认使用视频第一帧。</div>
  <div data-mode="frame" hidden>
    <div class="pub-strip" aria-label="视频画面"></div>
    <label class="pub-position"><input type="range" aria-label="选第几秒" min="0" step="0.1" value="0">
      <output></output></label>
  </div>
  <div data-mode="upload" hidden>
    <button type="button" data-pick-cover>选择封面图</button>
    <input type="file" aria-label="上传封面图" accept="image/jpeg,image/png,image/webp" hidden>
    <small>JPG、PNG、WebP，20 MB 以内。宽高至少 360 像素，建议竖图 1080 × 1920。</small>
  </div>
  <p class="pub-cover-state" role="status"></p>
  <button type="button" data-retry-cover hidden>重试</button>
  <div class="pub-thumb"><div data-sample-cover></div><small data-cover-caption></small></div>
</section>`;

export function mountCover(root,clip,first,expired) {
  const at=sel=>root.querySelector(sel);
  const position=at('[type=range]'),strip=at('.pub-strip'),photo=at('[type=file]');
  const sample=at('[data-sample-cover]'),status=at('.pub-cover-state');
  const retry=at('[data-retry-cover]'),choose=at('[data-pick-cover]');
  let mode='first',picture,failed,ms=0,active,selection,thumbnails;
  const last=lastFrameMs(clip.seconds);
  position.max=String(last/1000);
  function explain(text='',error=false){
    status.textContent=text;
    status.classList.toggle('pub-error',error);
  }
  function present(canvas,text) {
    selection={canvas,text};
    canvas.setAttribute('role','img');
    canvas.setAttribute('aria-label',text);
    sample.replaceChildren(canvas);
    at('[data-cover-caption]').textContent=text;
  }
  function clear() {
    selection=null;sample.replaceChildren();at('[data-cover-caption]').textContent='';
    retry.hidden=true;explain();
  }
  function stop(){
    active?.abort();thumbnails?.abort();
  }
  function handle(err,signal) {
    if(signal.aborted||!root.isConnected)return;
    if(err.status===401)return expired();
    explain(err.message,true);
    retry.hidden=false;
  }
  function uploaded() {
    const {width,height,scaled,canvas}=picture;
    present(canvas,'上传的图片 · '+width+' × '+height);
    explain([scaled?'已等比缩小。':'',width>height?'横图在主页会裁成竖图。':''].join(''));
  }
  async function upload(file) {
    if(!file)return;
    active?.abort();active=new AbortController();
    const {signal}=active;
    failed=file;picture=null;clear();
    explain('正在检查封面图…');
    try {
      const next=await readCover(file,signal);
      await sendSample(next.blob,'image/jpeg',signal,p=>explain('正在传到本机模拟服务 '+p+'%'),true);
      if(signal.aborted||!root.isConnected)return;
      picture=next;failed=null;choose.textContent='换一张';uploaded();
    }catch(err){handle(err,signal);}
  }
  async function frame(value) {
    stop();active=new AbortController();
    const {signal}=active;
    clear();
    ms=value;
    position.value=String(ms/1000);
    at('output').textContent=(ms/1000).toFixed(1)+' 秒';
    explain('正在读取画面…');
    try {
      const canvas=await getFrame(clip,ms,signal);
      if(signal.aborted||!root.isConnected)return;
      present(canvas,'视频第 '+(ms/1000).toFixed(1)+' 秒');
      explain();
    }catch(err){handle(err,signal);}
  }
  async function buildStrip() {
    if(strip.childElementCount===8)return;
    thumbnails?.abort();thumbnails=new AbortController();
    const {signal}=thumbnails;
    for(let i=strip.childElementCount;i<8;i++) {
      const offset=Math.round(last/100*i/7)*100;
      try{
        const canvas=await getFrame(clip,offset,signal,true);
        if(signal.aborted||!root.isConnected)return;
        const button=document.createElement('button');
        button.type='button';
        button.setAttribute('aria-label','用第 '+(offset/1000).toFixed(1)+' 秒的画面');
        button.append(canvas);
        button.addEventListener('click',()=>pickFrame(offset));
        strip.append(button);
      }catch{return;} // Slider seeking remains available when a thumbnail fails.
    }
  }
  async function pickFrame(value) {
    await frame(value);
    if(mode==='frame'&&ms===value&&selection&&root.isConnected)void buildStrip();
  }
  function switchTo(next) {
    stop();clear();mode=next;
    for(const b of root.querySelectorAll('[data-cover]'))b.setAttribute('aria-pressed',String(b.dataset.cover===mode));
    for(const panel of root.querySelectorAll('[data-mode]'))panel.hidden=panel.dataset.mode!==mode;
    if(mode==='first')present(first,'视频第一帧');
    if(mode==='frame')void pickFrame(ms);
    if(mode==='upload'){
      if(picture)uploaded();
      else if(failed){explain('未完成图片读取，请重试或更换。',true);retry.hidden=false;}
    }
  }
  for(const b of root.querySelectorAll('[data-cover]'))b.addEventListener('click',()=>{
    if(b.dataset.cover!==mode)switchTo(b.dataset.cover);
  });
  position.addEventListener('input',()=>pickFrame(Math.round(Number(position.value)*1000)));
  choose.addEventListener('click',()=>photo.click());
  photo.addEventListener('change',()=>{
    const file=photo.files[0];photo.value='';
    void upload(file);
  });
  retry.addEventListener('click',()=>mode==='upload'?upload(failed):pickFrame(ms));
  switchTo('first');
  return {stop,read(){
    if(!selection)throw new Error(mode==='upload'?'请先选取并完成封面图传输。':'请先选择可读取的视频画面。');
    if(mode==='frame')checkFrame(ms,clip.seconds);
    return selection;
  }};
}
