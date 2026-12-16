// The offline publishing exercise needs four seconds of seekable, silent,
// all-keyframe video, even in background tabs where MediaRecorder can stall.
// Only frames drawn here (or by the fixture tests) enter this WebM writer.
const encoder=new TextEncoder();
const number=(n,float=false)=>{
  const v=new DataView(new ArrayBuffer(float?8:4));
  if(float)v.setFloat64(0,n);else v.setUint32(0,n);
  return new Uint8Array(v.buffer);
};
function tag(id,...parts){
  const body=parts.map(p=>typeof p==='string'?encoder.encode(p):p);
  const length=body.reduce((n,p)=>n+p.length,0);
  const key=Uint8Array.from(id.match(/../g),pair=>parseInt(pair,16));
  const out=new Uint8Array(key.length+4+length);
  out.set(key);out.set(number(0x10000000+length),key.length);
  let start=key.length+4;
  for(const bytes of body){out.set(bytes,start);start+=bytes.length;}
  return out;
}
const uint=(id,n)=>tag(id,number(n));
function vp8(data){
  const word=i=>String.fromCharCode(...data.subarray(i,i+4));
  if(word(0)==='RIFF'&&word(8)==='WEBP'){
    const view=new DataView(data.buffer,data.byteOffset,data.length);
    for(let i=12;i+8<=data.length;){
      const size=view.getUint32(i+4,true);
      if(!size||i+8+size>data.length)break;
      if(word(i)==='VP8 ')return data.subarray(i+8,i+8+size);
      i+=8+size+(size%2);
    }
  }
  throw new Error('浏览器无法生成本机样片，请改用上传视频。');
}
export function webmFrames(frames){
  const header=tag('1a45dfa3',uint('4286',1),uint('42f7',1),uint('42f2',4),uint('42f3',8),
    tag('4282','webm'),uint('4287',2),uint('4285',2));
  const info=tag('1549a966',uint('2ad7b1',1e6),tag('4d80','fixture'),tag('5741','fixture'),tag('4489',number(4000,true)));
  const track=tag('1654ae6b',tag('ae',uint('d7',1),uint('73c5',1),uint('83',1),tag('86','V_VP8'),
    uint('23e383',100000000),tag('e0',uint('b0',360),uint('ba',640))));
  const images=frames.map(vp8);
  const blocks=Array.from({length:40},(_,i)=>{
    const t=i*100;
    return tag('a3',Uint8Array.of(0x81,t>>8,t&255,0x80),images[Math.floor(i*images.length/40)]);
  });
  const segment=tag('18538067',info,track,tag('1f43b675',uint('e7',0),...blocks));
  const result=new Uint8Array(header.length+segment.length);
  result.set(header);result.set(segment,header.length);
  return result;
}

// Render thumbnails and frames with the same scene and proportions.
export function illustrate(canvas,item,frame=0){
  canvas.width=360;canvas.height=640;
  const c=canvas.getContext('2d',{alpha:false});
  const palette={lamp:['#ddc7a2','#874533','#213f39'],flask:['#90c4cf','#135065','#f8e7c0'],bag:['#d5dfcb','#426353','#b55638']};
  const [wall,table,ink]=palette[item.scene];
  const box=(x,y,w,h,r,color)=>{c.fillStyle=color;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();};
  const ellipse=(x,y,w,h,color)=>{c.fillStyle=color;c.beginPath();c.ellipse(x,y,w,h,0,0,2*Math.PI);c.fill();};
  const sun=85+frame*5;
  const light=c.createLinearGradient(0,60,360,440);
  light.addColorStop(0,'#fff6df');light.addColorStop(0.7,wall);light.addColorStop(1,table);
  box(0,0,360,640,0,light);
  ellipse(sun,198,56,56,'#fff0bf');
  c.save();c.transform(1,0,-0.52,1,frame*5,0);
  box(192,-10,32,480,0,'#ffffff38');box(244,-10,126,480,0,'#ffffff3c');
  c.restore();
  box(0,420,360,220,0,table);
  ellipse(194,452,136,19,'#19191242');
  c.save();c.translate(180,450);c.scale(1+frame/250,1+frame/250);c.translate(-180,-450);
  if(item.scene==='lamp'){
    ellipse(180,447,77,13,ink);
    box(172,247,16,197,6,ink);
    ellipse(180,269,33,36,'#ffdf91');
    c.fillStyle=ink;c.beginPath();c.arc(180,274,98,Math.PI,Math.PI*2);c.fill();
    ellipse(180,273,98,10,'#e9b275');
    ellipse(153,440,45,4,'#ffffff34');
  }else if(item.scene==='flask'){
    box(114,213,132,240,36,ink);box(128,193,104,28,8,table);
    box(120,170,120,36,11,table);box(132,230,15,189,7,'#fffefb7f');
    box(207,224,23,216,12,'#b460381f');
    box(114,301,132,72,1,table);
    ellipse(180,337,18,18,wall);
  }else{
    c.strokeStyle=ink;c.lineWidth=16;c.beginPath();
    c.moveTo(130,274);c.bezierCurveTo(130,139,230,139,230,274);c.stroke();
    box(77,247,206,205,21,'#f5e2b9');box(77,247,206,20,7,'#e6c690');
    box(122,247,15,108,3,ink);box(222,247,15,108,3,ink);
    box(121,326,117,90,11,ink);ellipse(180,342,6,6,'#f9e9bb');
  }
  c.restore();
  c.fillStyle=table;c.font='bold 20px sans-serif';c.fillText('星轨  /  模拟样片',28,57);
  c.fillStyle='#fff9e9';c.font='bold 31px sans-serif';c.fillText(item.name,28,536,302);
  box(28,581,304,4,2,'#ffffff55');box(28,581,Math.round(304*(frame+1)/20),4,2,'#fff9e9');
}

export async function sampleClip(item,signal){
  const canvas=document.createElement('canvas');
  const frames=[];
  const encode=async i=>{
    illustrate(canvas,item,i);
    const image=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.86));
    if(!image)throw new Error('本机样片暂时无法播放。');
    return new Uint8Array(await image.arrayBuffer());
  };
  // toBlob snapshots the canvas when called. Keep only a few encodes
  // in flight so a cancelled preview can stop between batches.
  for(let i=0;i<20;i+=5){
    signal.throwIfAborted();
    frames.push(...await Promise.all(Array.from({length:5},(_,j)=>encode(i+j))));
  }
  signal.throwIfAborted();
  return new File([webmFrames(frames)],item.name+'.webm',{type:'video/webm'});
}
