import {publishingCountries} from './web-publish-model.js';

export const musicRegion=country=>publishingCountries.has(country)?country:'US';
const tones=['玻璃琴测试音','木琴测试音','无试听的测试曲目'];

// Local exercise only. These are not chart positions, platform identifiers,
// commercial recordings or evidence of permission to use a recording.
export function musicSamples(input){
  if(!publishingCountries.has(input?.country)||Object.keys(input).length!==1)
    throw Object.assign(new Error('请选择音乐所在的国家。'),{status:400});
  const {country}=input;
  const tracks=country==='IE'?[]:tones.map((name,i)=>({
    key:country+'-'+i,rank:i+1,name,artist:'星轨模拟',durationSec:i?10:8,preview:i<2
  }));
  return {sample:true,country,tracks};
}

export function readMusicSamples(data,country){
  const expected=musicSamples({country}).tracks;
  if(data?.sample!==true||data.country!==country||!Array.isArray(data.tracks)||
     data.tracks.length!==expected.length||data.tracks.some((track,i)=>
       !track||Object.keys(track).length!==Object.keys(expected[i]).length||
       Object.keys(expected[i]).some(k=>track[k]!==expected[i][k])))
    throw new Error('未能核对该国家的模拟曲目。');
  return data.tracks;
}

export function checkMusic(selected){
  if(selected===null)return '不加音乐，保留视频原声';
  const {country,key,volume,originalVolume}=selected;
  const track=musicSamples({country}).tracks.find(t=>t.key===key);
  if(!track)throw new Error('所选曲目与国家不符，请重新选择。');
  if(![volume,originalVolume].every(n=>Number.isInteger(n)&&n>=0&&n<=100))
    throw new Error('音乐和视频原声的音量都应在 0 至 100 之间。');
  if(volume===0&&originalVolume===0)throw new Error('音乐和视频原声都已关闭，请至少保留一种声音。');
  return `${track.name} · ${publishingCountries.get(country)} · 音乐音量 ${volume} · 视频原声 ${originalVolume}`;
}

// Create a quiet, locally synthesized mono WAV on explicit preview only.
// No microphone, network audio, derived video or executable media URL.
export function demoSound(country,key){
  const track=musicSamples({country}).tracks.find(t=>t.key===key);
  if(!track?.preview)throw new Error('该模拟曲目没有试听片段。');
  const hz=16000,n=track.durationSec*hz,pcm=new ArrayBuffer(44+n*2);
  const view=new DataView(pcm);
  const word=(pos,s)=>new Uint8Array(pcm,pos,s.length).set(new TextEncoder().encode(s));
  const short=(pos,v)=>view.setUint16(pos,v,true);
  const size=(pos,v)=>view.setUint32(pos,v,true);
  word(0,'RIFF');size(4,36+n*2);word(8,'WAVEfmt ');size(16,16);
  short(20,1);short(22,1);size(24,hz);size(28,hz*2);short(32,2);short(34,16);
  word(36,'data');size(40,n*2);
  const notes=track.rank===1?[392,523,659,587,523,494,392,330]:[262,330,392,330,294,349,440,392];
  const beat=hz/2;
  for(let i=0;i<n;i++){
    const t=(i%beat)/hz,p=2*Math.PI*notes[Math.floor(i/beat)%notes.length]*t;
    const env=Math.min(1,t*120,(.5-t)*80)*Math.exp(-(track.rank===1?5:12)*t);
    const value=(Math.sin(p)+.16*Math.sin(p*2.01))*.125*env;
    view.setInt16(44+i*2,Math.round(32767*value),true);
  }
  return new Blob([pcm],{type:'audio/wav'});
}
