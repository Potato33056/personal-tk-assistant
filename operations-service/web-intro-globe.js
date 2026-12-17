// All coordinates and annotations are for the independent examples on /tk/intro.
const sites=[
  ['全球',48,26,''],['美国',-99,38,'保证金 $28,400'],['英国',-3,53,'健康分 98.2'],
  ['马来西亚',102,4,'申诉剩 2 天'],['印尼',113,-3,'无违规'],['泰国',101,15,'3 条差评未回复'],['越南',107,16,'1 件疑似侵权']
];
const radians=Math.PI/180;
const radius=134;
function point(lng,lat) {
  const a=lng*radians,b=lat*radians;
  return [Math.sin(a)*Math.cos(b),Math.sin(b),Math.cos(a)*Math.cos(b)];
}
const routes=sites.slice(1).map(([,lng,lat])=>point(lng,lat));
const hub=point(102,25);
function grid() {
  const curves=[];
  for(let lon=-180;lon<180;lon+=30)curves.push(Array.from({length:61},(_,i)=>point(lon,i*3-90)));
  for(let lat=-60;lat<=60;lat+=30)curves.push(Array.from({length:121},(_,i)=>point(i*3-180,lat)));
  return curves;
}
function land(bands) {
  const dots=[];
  bands.forEach(([count,...spans],row)=>{
    for(let i=0;i<spans.length;i+=2){
      for(let x=spans[i];x<spans[i+1];x++)dots.push(...point((x+.5)*360/count-180,89.5-row));
    }
  });
  return new Float32Array(dots);
}
let geometry;
function landGeometry() {
  return geometry??=import('./web-intro-land.js').then(({landBands})=>land(landBands));
}

export function globeMarkup() {
  return `<div class="intro-world">
    <div class="intro-map">
      <canvas width="600" height="600" aria-hidden="true"></canvas>
      <svg viewBox="0 0 300 300" tabindex="0" aria-label="示例站点地球，拖动或按方向键旋转" role="img">
        <circle cx="150" cy="150" r="${radius}" class="intro-sphere"/><path class="intro-grid"/>
        <g class="intro-routes"></g>
      </svg>
      <div class="intro-labels"></div>
    </div>
    <small>拖动或按方向键旋转地球</small>
    <div role="group" aria-label="选择示例站点" class="intro-sites">
      ${sites.map(([name],i)=>`<button type="button" data-site="${i}" aria-label="${name}${i?'，'+sites[i][3]:''}" aria-pressed="${!i}">${name}</button>`).join('')}
    </div>
    <small>演示数据 · 与账号店铺无关</small>
  </div>`;
}
const clamp=(x,min,max)=>Math.max(min,Math.min(max,x));

export function installGlobe(panel) {
  const map=panel.querySelector('.intro-map');
  const globe=map.querySelector('svg');
  const labels=map.querySelector('.intro-labels');
  const ctx=map.querySelector('canvas').getContext('2d');
  const buttons=panel.querySelectorAll('[data-site]');
  const mesh=grid();
  const path=globe.querySelector('.intro-grid');
  const marks=globe.querySelector('.intro-routes');
  let [,lng,lat]=sites[0];
  let start,dots,selected=0,frame=0;

  function draw() {
    lat=clamp(lat,-80,80);
    const a=Math.cos(lng*radians),b=Math.sin(lng*radians);
    const c=Math.cos(lat*radians),d=Math.sin(lat*radians);
    // Cull the far hemisphere before projecting the dots and the site routes.
    const project=([x,y,z])=>{
      const r=x*b+z*a;
      if(y*d+r*c<0)return null;
      return [150+radius*(x*a-z*b),150-radius*(y*c-r*d)];
    };
    if(dots&&ctx){
      ctx.clearRect(0,0,600,600);
      ctx.fillStyle='#172f51';
      for(let i=0;i<dots.length;i+=3){
        const x=dots[i],y=dots[i+1],z=dots[i+2],r=x*b+z*a;
        if(y*d+r*c<0)continue;
        const px=300+2*radius*(x*a-z*b),py=300-2*radius*(y*c-r*d);
        ctx.fillRect(px-1,py-1,2,2);
      }
    }
    let segments='';
    for(const line of mesh){
      let op='M';
      for(const p of line){
        const xy=project(p);
        if(!xy){op='M';continue;}
        segments+=op+xy[0].toFixed(1)+','+xy[1].toFixed(1);
        op='L';
      }
    }
    path.setAttribute('d',segments);
    const center=project(hub);
    const visible=routes.map(project);
    marks.innerHTML=visible.map((p,i)=>{
      if(!p)return '';
      const [x,y]=p;
      const arc=center?`<path d="M${x},${y} Q${(x+center[0])/2+13},${(y+center[1])/2-24} ${center.join(',')}"/>`:'';
      return `${arc}<circle cx="${x}" cy="${y}" r="${selected===i+1?5:3}"><title>${sites[i+1][0]}</title></circle>`;
    }).join('')+(center?`<circle class="intro-hub" cx="${center[0]}" cy="${center[1]}" r="4"/>`:'');
    // Keep labels separate and inside the viewport even at the poles.
    const placed=[];
    const candidates=selected?[[visible[selected-1],selected]]:[[visible[1],2],[center,0],[visible[2],3]];
    const entries=[];
    for(const [p,index] of candidates){
      if(!p)continue;
      const [,y0]=p;
      const top=[y0-22,y0+21,y0-52,y0+51].find(y=>y>=13&&y<=287&&placed.every(v=>Math.abs(v-y)>30));
      if(top===undefined)continue;
      placed.push(top);
      const [name,,,detail]=sites[index];
      const tag=index?name+' · '+detail:'运营中心';
      const item=document.createElement('span');
      item.dataset.label=index;
      item.style.left=clamp(p[0],85,215)/3+'%';
      item.style.top=top/3+'%';
      item.textContent=tag;
      entries.push(item);
    }
    labels.replaceChildren(...entries);
  }
  function render(){
    if(frame)return;
    frame=requestAnimationFrame(()=>{frame=0;if(map.isConnected)draw();});
  }
  buttons.forEach((button,i)=>button.addEventListener('click',()=>{
    selected=i;
    [,lng,lat]=sites[i];
    buttons.forEach((b,n)=>b.setAttribute('aria-pressed',String(i===n)));
    draw();
  }));
  globe.addEventListener('pointerdown',event=>{
    if(!event.isPrimary||event.button!==0)return;
    globe.setPointerCapture(event.pointerId);
    start={x:event.clientX,y:event.clientY,lng,lat};
  });
  globe.addEventListener('pointermove',event=>{
    if(!start||!globe.hasPointerCapture(event.pointerId))return;
    lng=start.lng-(event.clientX-start.x)*.6;
    lat=start.lat+(event.clientY-start.y)*.6;
    render();
  });
  globe.addEventListener('lostpointercapture',()=>{start=null;});
  globe.addEventListener('keydown',event=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(event.key))return;
    event.preventDefault();
    lng+=event.key==='ArrowRight'?12:event.key==='ArrowLeft'?-12:0;
    lat+=event.key==='ArrowUp'?10:event.key==='ArrowDown'?-10:0;
    draw();
  });
  draw();
  if(ctx)landGeometry().then(result=>{if(map.isConnected){dots=result;draw();}}).catch(()=>{
    // Keep the local grid, keyboard and all demo buttons usable if the land file is unavailable.
    geometry=null;
  });
}
