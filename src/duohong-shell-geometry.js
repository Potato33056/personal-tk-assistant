// All dimensions below are in a rectified 80 × 144 case, independent of the print resolution.
const width = 80, height = 144, pad = 6;
const clamp = value => Math.min(1, Math.max(0, value));
const rays = Array.from({length: 32}, (_, i) => [Math.cos(i * Math.PI / 16), Math.sin(i * Math.PI / 16)]);

function rectified(bitmap, frame, scale = 1) {
  const [x,y,rightX,rightY,bottomX,bottomY] = frame.map((v,i) => v * (i % 2 ? bitmap.height : bitmap.width));
  const ux=rightX-x, uy=rightY-y, vx=bottomX-x, vy=bottomY-y, det=ux*vy-uy*vx;
  const canvas = new OffscreenCanvas((width+pad*2)*scale, (height+pad*2)*scale);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0,0,canvas.width,canvas.height);
  const a=width*vy/det, b=-height*uy/det, c=-width*vx/det, d=height*ux/det;
  ctx.setTransform(scale*a, scale*b, scale*c, scale*d, scale*(pad-a*x-c*y), scale*(pad-b*x-d*y));
  ctx.drawImage(bitmap,0,0);
  const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const gray=new Float32Array(pixels.length/4);
  for(let i=0;i<gray.length;i++) gray[i]=.2126*pixels[4*i]+.7152*pixels[4*i+1]+.0722*pixels[4*i+2];
  const stride=canvas.width;
  return (x,y) => gray[(Math.round(y*scale)+pad*scale)*stride+Math.round(x*scale)+pad*scale];
}

// Compare the weakest, median and strongest straight sides of a camera aperture.
// Long edges shared by adjacent pixels count more than a single dark printed line.
function aperture(I) {
  const side=(x,y,dx,dy,tx,ty,start,end)=>{
    let total=0,count=0;
    for(let j=start;j<=end;j+=2){
      const xx=x+j*tx, yy=y+j*ty;
      const outside=(I(xx-dx*4,yy-dy*4)+I(xx-dx*3,yy-dy*3))/2;
      const inside=Math.min(I(xx,yy),I(xx+dx,yy+dy),I(xx+2*dx,yy+2*dy));
      total+=Math.min(115,Math.max(0,outside-inside));count++;
    }
    return total/count;
  };
  const across=[],down=[];
  for(let l=0;l<=16;l+=2)for(let r=26;r<=77;r+=2){
    if(r-l<22||r-l>70)continue;
    const start=Math.round((r-l)*.25),end=r-l-start,top=[],bottom=[];
    for(let t=0;t<=16;t+=2)top[t]=side(l,t,0,1,1,0,start,end);
    for(let b=23;b<=62;b+=2)bottom[b]=side(l,b,0,-1,1,0,start,end);
    across.push({l,r,top,bottom});
  }
  for(let t=0;t<=16;t+=2)for(let b=23;b<=62;b+=2){
    if(b-t<21)continue;
    const start=Math.round((b-t)*.25),end=b-t-start,left=[],right=[];
    for(let l=0;l<=16;l+=2)left[l]=side(l,t,1,0,0,1,start,end);
    for(let r=26;r<=77;r+=2)right[r]=side(r,t,-1,0,0,1,start,end);
    down.push({t,b,left,right});
  }
  let best={strength:-1};
  for(const {l,r,top,bottom} of across)for(const {t,b,left,right} of down){
    const a=left[l],c=right[r],v=top[t],z=bottom[b];
    const low=Math.min(a,c),high=Math.max(a,c),low2=Math.min(v,z),high2=Math.max(v,z);
    const min=Math.min(low,low2),max=Math.max(high,high2);
    const middle=Math.min(Math.max(low,low2),Math.min(high,high2));
    const score=(.2*(a+c+v+z)+.2*min+.1*middle-.1*max)/115;
    if(score>best.strength)best={l,t,r,b,strength:score};
  }
  return best;
}

// Three or four supported sides distinguish a raised pocket from bars in the print.
function pocket(I) {
  // All candidate pockets reuse the same horizontal and vertical edges. Prefix
  // sums for even and odd pixel positions preserve the two-pixel sample spacing.
  const lines = new Map();
  function edge(x, y, dx, dy, length) {
    const origin = dx ? x : y;
    const fixed = dx ? y : x;
    const key = (dx ? 0 : height) + fixed;
    let sums = lines.get(key);
    if (!sums) {
      const limit = dx ? width : height;
      sums = [new Float64Array(limit + 2), new Float64Array(limit + 2)];
      for (let j = 0; j < limit; j++) {
        const pixelX = dx ? j : fixed;
        const pixelY = dx ? fixed : j;
        const difference = (I(pixelX - dy * 2, pixelY + dx * 2) - I(pixelX + dy * 2, pixelY - dx * 2)) / 55;
        sums[0][j + 2] = sums[0][j] + clamp(difference);
        sums[1][j + 2] = sums[1][j] + clamp(-difference);
      }
      lines.set(key, sums);
    }
    const samples = Math.ceil((length - 4) / 2);
    const start = origin + 2;
    const end = start + 2 * samples;
    return Math.max(sums[0][end] - sums[0][start], sums[1][end] - sums[1][start]) / samples;
  }
  let best=0;
  for(let l=3;l<=20;l+=3)for(let r=58;r<=77;r+=3)for(let t=43;t<=88;t+=4) {
    const top=edge(l,t,1,0,r-l);
    for(let b=Math.max(105,t+40);b<=140;b+=4){
      const sides=[top,edge(l,b,1,0,r-l),edge(l,t,0,1,b-t),edge(r,t,0,1,b-t)].sort((a,b)=>a-b);
      best=Math.max(best,.4*sides[0]+.3*sides[1]+.2*sides[2]+.1*sides[3]);
    }
  }
  return best;
}

function lensEvidence(I) {
  const points=[];
  for(let x=6;x<=73;x+=2)for(let y=6;y<=43;y+=2)for(const r of [4,6,8]){
    let score=0,hits=0;
    for(let i=0;i<32;i+=2){
      const [dx,dy]=rays[i],delta=I(x+dx*(r+2),y+dy*(r+2))-I(x+dx*(r-2),y+dy*(r-2));
      score+=clamp(delta/65);
      if(delta>24)hits++;
    }
    if(hits>=12)points.push({x,y,r,score:score/16});
  }
  const selected=[];
  for(const p of points.sort((a,b)=>b.score-a.score)){
    if(selected.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>=p.r+q.r))selected.push(p);
    if(selected.length===3)break;
  }
  return selected.reduce((sum,p)=>sum+p.score,0)/3;
}

// Project rotated line gradients into cumulative sums so that all four sides of a
// proposed case can be tested in constant time, even with fingers or another phone nearby.
function caseFrames(bitmap) {
  const size=128,stride=size+1,canvas=new OffscreenCanvas(size,size);
  const ctx=canvas.getContext('2d',{willReadFrequently:true}),buckets=new Map();
  const vert=new Float32Array(size*stride),horiz=new Float32Array(size*stride);
  const edge=(s,line,start,end)=>(s[line*stride+end]-s[line*stride+start])/(end-start);
  for(let angle=-42;angle<=42;angle+=6){
    const radians=angle*Math.PI/180,co=Math.cos(radians),si=Math.sin(radians);
    ctx.resetTransform();ctx.fillStyle='white';ctx.fillRect(0,0,size,size);
    ctx.translate(64,64);ctx.rotate(-radians);ctx.drawImage(bitmap,-64,-64,size,size);
    const px=ctx.getImageData(0,0,size,size).data;
    const delta=(i,j)=>Math.min(1,(Math.abs(px[i]-px[j])+Math.abs(px[i+1]-px[j+1])+Math.abs(px[i+2]-px[j+2]))/135);
    for(let y=0;y<size;y++)for(let x=0;x<size;x++){
      const i=(y*size+x)*4;
      const dx=x>1&&x<size-2?delta(i-8,i+8):0,dy=y>1&&y<size-2?delta(i-size*8,i+size*8):0;
      vert[x*stride+y+1]=vert[x*stride+y]+Math.max(0,dx-.45*dy);
      horiz[y*stride+x+1]=horiz[y*stride+x]+Math.max(0,dy-.45*dx);
    }
    const back=(u,v)=>[(64+(u-64)*co-(v-64)*si)/size,(64+(u-64)*si+(v-64)*co)/size];
    for(let h=66;h<=124;h+=4)for(let w=Math.ceil(h*.4);w<=h*.66;w+=3){
      const a=Math.round(w*.13),b=Math.round(h*.14);
      for(let y=2;y+h<size-1;y+=2)for(let x=2;x+w<size-1;x+=2){
        const l=edge(vert,x,y+b,y+h-b),r=edge(vert,x+w,y+b,y+h-b);
        const top=edge(horiz,y,x+a,x+w-a),bottom=edge(horiz,y+h,x+a,x+w-a);
        const score=.3*(l+r)+.16*(top+bottom)+.13*Math.min(l,r,top,bottom)-.04*Math.abs(w/h-.5)-.03*Math.abs((x+w/2)/size-.5);
        const key=Math.round((x+w/2)/10)+16*(Math.round((y+h/2)/14)+16*(Math.floor(angle/18)+3+8*Math.floor(h/18)));
        if(score>(buckets.get(key)?.score??-1))buckets.set(key,{frame:[...back(x,y),...back(x+w,y),...back(x,y+h)],score});
      }
    }
  }
  const unique=[];
  for(const pose of [...buckets.values()].sort((a,b)=>b.score-a.score)){
    if(unique.some(p=>pose.frame.every((v,i)=>Math.abs(v-p.frame[i])<.065)))continue;
    unique.push(pose);
    if(unique.length>=45)break;
  }
  return unique;
}

function identifySubject(bitmap,bounds) {
  const [x,y,w,h]=bounds,ratio=w*bitmap.width/(h*bitmap.height);
  if(ratio>.34&&ratio<.70&&w<.72&&h>.48)return {frame:[x,y,x+w,y,x,y+h],clean:true};
  let best;
  for(const pose of caseFrames(bitmap)){
    const I=rectified(bitmap,pose.frame),lens=lensEvidence(I),card=pocket(I);
    const [x,y,rx,ry,bx,by]=pose.frame;
    const corners=[x,y,rx,ry,bx,by,rx+bx-x,ry+by-y];
    const clipping=Math.max(0,...corners.map(v=>Math.max(-v,v-1)));
    const score=pose.score+.34*lens+.70*Math.max(0,card-.5)*(lens>.35?1:.25)-clipping;
    if(!best||score>best.score)best={frame:pose.frame,lens,card,score,clean:false};
  }
  return best;
}

function refineFrame(bitmap,pose) {
  const f=pose.frame,dx=f[2]-f[0],dy=f[3]-f[1],hx=f[4]-f[0],hy=f[5]-f[1];
  const w=Math.hypot(dx,dy),h=Math.hypot(hx,hy),aspect=.486;
  if(pose.clean||w/h<aspect*1.18)return f;
  const size=224,ctx=new OffscreenCanvas(size,size).getContext('2d');
  ctx.drawImage(bitmap,0,0,size,size);
  const px=ctx.getImageData(0,0,size,size).data,U=[dx/w,dy/w],V=[hx/h,hy/h];
  function index(x,y) {
    const xx=Math.round(x*size),yy=Math.round(y*size);
    return xx<1||yy<1||xx>=size-1||yy>=size-1 ? -1 : (yy*size+xx)*4;
  }
  function edge(x,y,normal,tangent,length) {
    const bins=[];
    for(let block=0;block<5;block++){
      let sum=0;
      for(let i=0;i<5;i++){
        const t=.10+.80*(block*5+i)/24,xx=x+tangent[0]*length*t,yy=y+tangent[1]*length*t;
        const a=index(xx+normal[0]*.009,yy+normal[1]*.009),b=index(xx-normal[0]*.009,yy-normal[1]*.009);
        if(a>=0&&b>=0)sum+=clamp((Math.abs(px[a]-px[b])+Math.abs(px[a+1]-px[b+1])+Math.abs(px[a+2]-px[b+2]))/150);
      }
      bins.push(sum/5);
    }
    bins.sort((a,b)=>a-b);return (bins[1]+bins[2]+bins[3])/3;
  }
  let score=-1,frame=f;
  for(let sx=-.12;sx<=.15;sx+=.04)for(let sy=-.09;sy<=.10;sy+=.03)
    for(let sw=.90;sw<=1.19;sw+=.04)for(let ar=aspect-.055;ar<aspect+.06;ar+=.0275){
      const x=f[0]+dx*sx+hx*sy,y=f[1]+dy*sx+hy*sy,ww=w*sw,hh=ww/ar;
      const rx=x+ww*U[0],ry=y+ww*U[1],bx=x+hh*V[0],by=y+hh*V[1];
      const e=[edge(x,y,V,U,ww),edge(bx,by,V,U,ww),edge(x,y,U,V,hh),edge(rx,ry,U,V,hh)].sort((a,b)=>a-b);
      const strength=.15*e[0]+.35*e[1]+.30*e[2]+.20*e[3]-.1*Math.abs(Math.log(ar/aspect));
      if(strength>score){score=strength;frame=[x,y,rx,ry,bx,by];}
    }
  return frame;
}

function primaryLenses(I) {
  const found=[];
  for(let y=5;y<=48;y++)for(let x=4;x<75;x++)for(let r=3;r<=9;r++){
    let core=0,contrast=0;
    const quadrant=[0,0,0,0];
    for(let k=0;k<32;k++){
      const [a,b]=rays[k],dark=I(x+.53*r*a,y+.53*r*b),inside=I(x+(r-1.2)*a,y+(r-1.2)*b),outside=I(x+(r+1.8)*a,y+(r+1.8)*b);
      core+=dark/32;contrast+=Math.max(0,outside-dark)/32;quadrant[k>>3]+=clamp((outside-inside)/55)/8;
    }
    if(core>117||contrast<23)continue;
    quadrant.sort((a,b)=>a-b);
    const confidence=.45*quadrant[0]+.35*quadrant[1]+.20*quadrant[2];
    if(confidence>=.36)found.push({x,y,r,confidence});
  }
  const lenses=[];
  for(const p of found.sort((a,b)=>b.confidence-a.confidence)){
    if(lenses.every(q=>Math.hypot(p.x-q.x,p.y-q.y)>p.r+q.r+1))lenses.push(p);
    if(lenses.length===5)break;
  }
  return lenses;
}

function texture(I,lenses) {
  let hits=0,n=0;
  const edge=(x,y)=>Math.max(Math.abs(I(x+1,y)-I(x-1,y)),Math.abs(I(x,y+1)-I(x,y-1)));
  for(let y=54;y<=112;y+=2)for(let x=18;x<=62;x+=2){if(edge(x,y)>32)hits++;n++;}
  const [a,b]=lenses.filter(p=>p.confidence>=.65&&p.r>=4);
  if(!b)return 0;
  let flat=0,count=0;
  for(let y=Math.max(3,Math.min(a.y,b.y)-6);y<=Math.min(51,Math.max(a.y,b.y)+7);y++)
    for(let x=Math.max(3,Math.min(a.x,b.x)-6);x<=Math.min(76,Math.max(a.x,b.x)+7);x++){
      if(lenses.some(p=>Math.hypot(x-p.x,y-p.y)<p.r+1))continue;
      if(edge(x,y)<10)flat++;
      count++;
    }
  return .70*clamp((hits/n-.22)/.30)*clamp((.55-flat/Math.max(1,count))/.32)*clamp((Math.min(a.confidence,b.confidence)-.60)/.18);
}

function normalField(bitmap,size) {
  const ctx=new OffscreenCanvas(size,size).getContext('2d');
  ctx.drawImage(bitmap,0,0,size,size);
  const pixels=ctx.getImageData(0,0,size,size).data,gray=new Float32Array(size*size);
  const gx=new Float32Array(gray.length),gy=new Float32Array(gray.length);
  for(let i=0;i<gray.length;i++) gray[i]=.2126*pixels[i*4]+.7152*pixels[i*4+1]+.0722*pixels[i*4+2];
  for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    const i=y*size+x;
    gx[i]=(gray[i+1]-gray[i-1])*.5;gy[i]=(gray[i+size]-gray[i-size])*.5;
  }
  return {gray,gx,gy,size};
}

function signedNormal(field,x,y,dx,dy,tangentWeight,contrast) {
  if(x<2||y<2||x>=field.size-2||y>=field.size-2)return 0;
  const index=y*field.size+x, gx=field.gx[index],gy=field.gy[index];
  const radial=gx*dx+gy*dy, tangent=Math.abs(gy*dx-gx*dy);
  return Math.sign(radial)*clamp((Math.abs(radial)-tangentWeight*tangent)/contrast);
}

const circleDirections=count=>Array.from({length:count},(_,i)=>[Math.cos(i*2*Math.PI/count),Math.sin(i*2*Math.PI/count)]);
const coarseRays=circleDirections(40),fineRays=circleDirections(64);

function ringCenter(bitmap,frame) {
  const size=256,field=normalField(bitmap,size),f=frame.map(v=>v*size);
  const ux=f[2]-f[0],uy=f[3]-f[1],vx=f[4]-f[0],vy=f[5]-f[1],width=Math.hypot(ux,uy);
  const lo=Math.max(7,Math.round(width*.18)),hi=Math.floor(width*.43),sectors=new Float32Array(8);
  const rings=new Float32Array((hi+1)*16);
  let best={score:0,x:(f[0]+ux*.5+vx*.53)/size,y:(f[1]+uy*.5+vy*.53)/size};
  for(let cx=.40;cx<=.605;cx+=.025)for(let cy=.405;cy<=.65;cy+=.02)for(const ar of [.88,1,1.1]){
    const ox=f[0]+cx*ux+cy*vx,oy=f[1]+cx*uy+cy*vy;
    rings.fill(0);
    for(let r=lo;r<=hi;r++)for(let j=0;j<40;j++){
      const [dx,dy]=coarseRays[j],value=signedNormal(field,Math.round(ox+r*dx),Math.round(oy+ar*r*dy),dx,dy,.8,9);
      rings[r*16+(value>=0?0:8)+Math.floor(j/5)]+=Math.abs(value)/5;
    }
    for(let r=lo;r<=hi;r++)for(let t=Math.max(3,Math.round(width*.042));t<=width*.125&&r+t<=hi;t++){
      for(let a=0;a<=8;a+=8)for(let b=0;b<=8;b+=8){
        for(let k=0;k<8;k++)sectors[k]=Math.min(rings[r*16+a+k],rings[(r+t)*16+b+k]);
        sectors.sort();
        const score=(sectors[1]+sectors[2]+sectors[3]+sectors[4]+sectors[5])/5;
        if(score>best.score)best={score,x:ox/size,y:oy/size};
      }
    }
  }
  return best;
}

// A physical band has opposite normal gradients at its two boundaries and a relatively
// even interior. Compare support across eight arcs to discount a single printed curve.
function ringEvidence(bitmap,frame) {
  const center=ringCenter(bitmap,frame),size=384,field=normalField(bitmap,size);
  const w=Math.hypot(frame[2]-frame[0],frame[3]-frame[1])*size;
  const first=Math.max(1,Math.round(w*.18)-2),last=Math.ceil(w*.46+2);
  const values=new Float32Array((last+1)*64),positive=new Float32Array(values.length),negative=new Float32Array(values.length);
  const light=new Float32Array(64),quality=new Float32Array(last+1),sectors=new Float32Array(8);
  let best=0;
  for(let dy=-.08;dy<=.081;dy+=.02)for(let dx=-.08;dx<=.081;dx+=.02)for(const ar of [.90,.95,1,1.05,1.10]){
    const ox=center.x*size+dx*w,oy=center.y*size+dy*w;
    for(let r=first;r<=last;r++){
      let rough=0;
      for(let j=0;j<64;j++){
        const [cx,cy]=fineRays[j],x=Math.round(ox+r*cx),y=Math.round(oy+r*ar*cy);
        const val=signedNormal(field,x,y,cx,cy,.6,6);
        values[r*64+j]=val;light[j]=field.gray[y*size+x]||0;rough+=Math.abs(val)/64;
      }
      light.sort();quality[r]=(1-.55*rough)*Math.exp(-(light[51]-light[12])/88);
    }
    for(let r=first+1;r<last;r++)for(let j=0;j<64;j++){
      const i=r*64+j;
      positive[i]=Math.max(0,values[i-64],values[i],values[i+64]);
      negative[i]=-Math.min(0,values[i-64],values[i],values[i+64]);
    }
    for(let r=Math.round(w*.19);r<=w*.38;r++)for(let t=Math.max(4,Math.round(w*.055));t<=w*.12&&r+t<=w*.43;t+=2){
      for(let polarity=0;polarity<2;polarity++){
        const inner=polarity?negative:positive,outer=polarity?positive:negative;
        sectors.fill(0);
        for(let j=0;j<64;j++)sectors[j>>3]+=Math.min(inner[r*64+j],outer[(r+t)*64+j])/8;
        sectors.sort();
        const coverage=(sectors[1]+sectors[2]+sectors[3]+sectors[4]+sectors[5]+sectors[6])/6;
        best=Math.max(best,coverage*quality[r+Math.round(t/2)]);
      }
    }
  }
  return best;
}

export function readShellGeometry(bitmap,frame,bounds) {
  const pose=frame?{frame}:identifySubject(bitmap,bounds);
  if(!pose)return null;
  let I=rectified(bitmap,pose.frame),lenses=primaryLenses(I);
  const original=I;
  const shell=!frame&&lenses.filter(p=>p.r>=4&&p.confidence>=.65).length>=2?refineFrame(bitmap,pose):pose.frame;
  if(shell!==pose.frame){I=rectified(bitmap,shell);lenses=primaryLenses(I);}
  const result={frame:shell,window:aperture(I),lenses:lenses.filter(p=>p.confidence>=.65&&p.r>=4).slice(0,2)};
  if(!frame){
    result.clean=pose.clean;
    result.lensWeight=pose.clean?texture(I,lenses):0;
    result.wallet=(pose.card??pocket(original))>=.63&&(pose.lens??lensEvidence(I))>=.36;
    result.ring=ringEvidence(bitmap,pose.frame);
  }
  return result;
}

export function apertureDistance(a,b) {
  return (Math.abs(a.l-b.l)+Math.abs((a.r-a.l)-(b.r-b.l)))/width
    +(Math.abs(a.t-b.t)+Math.abs((a.b-a.t)-(b.b-b.t)))/height;
}

export function lensDistance(first,second) {
  if(first.length<2||second.length<2)return 1;
  const [a,b]=first[0].x<=first[1].x?first:[first[1],first[0]];
  const [c,d]=second[0].x<=second[1].x?second:[second[1],second[0]];
  return .18*clamp(Math.abs(a.x+b.x-c.x-d.x)/40)+.14*clamp(Math.abs(a.y+b.y-c.y-d.y)/36)
    +.22*clamp(Math.abs((b.x-a.x)-(d.x-c.x))/18)+.22*clamp(Math.abs((b.y-a.y)-(d.y-c.y))/18)
    +.18*clamp((Math.abs(a.r-c.r)+Math.abs(b.r-d.r))/6)+.06*(1-Math.min(c.confidence,d.confidence));
}
