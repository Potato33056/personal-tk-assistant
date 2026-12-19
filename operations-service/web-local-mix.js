// User-selected, same-page media only. Capture the decoded video track from
// a separate player, never the microphone, the screen or another tab.
function prepare(element,url,signal){
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    const done=error=>{
      element.onloadeddata=element.onerror=null;
      signal.removeEventListener('abort',abort);
      if(error)reject(error);else resolve();
    };
    const abort=()=>done(signal.reason);
    element.onerror=()=>done(new Error('音频或视频无法读取，请重新选择。'));
    element.onloadeddata=()=>done();
    element.preload='auto';
    signal.addEventListener('abort',abort,{once:true});
    element.src=url;
  });
}

export async function renderLocalMix(videoUrl,file,{volume,originalVolume},signal,progress){
  const video=document.createElement('video'),music=new Audio();
  const type='video/webm;codecs=vp8,opus';
  if(!video.captureStream||!globalThis.AudioContext||!globalThis.MediaRecorder?.isTypeSupported(type))
    throw new Error('此浏览器暂不支持保存混音 WebM，仍可合并试听。');
  const ctx=new AudioContext(),url=URL.createObjectURL(file);
  let captured,output,recorder;
  const chunks=[];
  try{
    video.playsInline=true;
    music.loop=true;
    await Promise.all([ctx.resume(),prepare(video,videoUrl,signal),prepare(music,url,signal)]);
    signal.throwIfAborted();
    const mix=ctx.createMediaStreamDestination();
    for(const [player,level] of [[video,originalVolume],[music,volume]]){
      const gain=ctx.createGain();
      gain.gain.value=level/100;
      ctx.createMediaElementSource(player).connect(gain).connect(mix);
    }
    captured=video.captureStream();
    if(!captured.getVideoTracks().length)throw new Error('未能读取视频画面。');
    output=new MediaStream([...captured.getVideoTracks(),...mix.stream.getAudioTracks()]);
    recorder=new MediaRecorder(output,{mimeType:type});
    await new Promise((resolve,reject)=>{
      const failed=()=>reject(new Error('本机混音中断，请检查文件后重试。'));
      signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
      video.onerror=music.onerror=recorder.onerror=failed;
      recorder.ondataavailable=event=>{if(event.data?.size)chunks.push(event.data);};
      recorder.onstop=()=>video.ended&&chunks.length?resolve():failed();
      video.ontimeupdate=()=>progress(Math.floor(video.currentTime));
      video.onended=()=>{if(recorder.state!=='inactive')recorder.stop();};
      recorder.start(1000);
      Promise.all([video.play(),music.play()]).catch(failed);
    });
    signal.throwIfAborted();
    return new Blob(chunks,{type:'video/webm'});
  }finally{
    if(recorder&&recorder.state!=='inactive')recorder.stop();
    for(const stream of [output,captured])for(const track of stream?.getTracks()||[])track.stop();
    for(const player of [music,video]){
      player.onended=player.onerror=player.ontimeupdate=null;
      player.pause();player.removeAttribute('src');player.load();
    }
    URL.revokeObjectURL(url);
    await ctx.close();
  }
}
