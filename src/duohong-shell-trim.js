// Work in physical case coordinates (80 × 144). Two samples per unit preserve thin trim.
const width = 80, height = 144, padding = 10, scale = 2;
const stride = (width + padding * 2) * scale;
const origin = padding * scale * (stride + 1);
const clamp = value => Math.min(1, Math.max(0, value));
const pixel = (x, y) => origin + Math.round(y * scale) * stride + Math.round(x * scale);
const boundedPixel = (x,y) => pixel(
  Math.max(-padding,Math.min(width+padding-1/scale,x)),
  Math.max(-padding,Math.min(height+padding-1/scale,y)));

function caseSurface(bitmap, frame) {
  const [x, y, u, v, m, n] = frame.map((p, index) => p * (index % 2 ? bitmap.height : bitmap.width));
  const ux = u - x, uy = v - y, vx = m - x, vy = n - y, determinant = ux * vy - uy * vx;
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-6) return null;
  const canvas = new OffscreenCanvas(stride, (height + padding * 2) * scale);
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  const a = width * vy / determinant, b = -height * uy / determinant;
  const c = -width * vx / determinant, d = height * ux / determinant;
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale*a, scale*b, scale*c, scale*d, scale*(padding-a*x-c*y), scale*(padding-b*x-d*y));
  ctx.drawImage(bitmap, 0, 0);
  const rgba = ctx.getImageData(0,0,canvas.width,canvas.height).data;
  const lum = new Float32Array(rgba.length/4), chroma = new Uint8Array(lum.length);
  for (let i = 0; i < lum.length; i++) {
    const r = rgba[4*i], g = rgba[4*i+1], b = rgba[4*i+2];
    lum[i] = .2126*r + .7152*g + .0722*b;
    chroma[i] = Math.max(r,g,b) - Math.min(r,g,b);
  }
  return {rgba, lum, chroma};
}

const gridWidth = 88;
const directions = Array.from({length:8}, (_,i) => [Math.cos(i*Math.PI/4), Math.sin(i*Math.PI/4)]);
const outlinePoints = [];
for (const p of [.24,.38,.50,.62,.76]) outlinePoints.push([1,p,0],[p,1,2],[0,p,4],[p,0,6]);
for (const point of [[.944,.944,1],[.056,.944,3],[.056,.056,5],[.944,.056,7]]) outlinePoints.push(point,point);
let windows;

function cameraWindows() {
  if (windows) return windows;
  windows = [];
  for (let l=0;l<=24;l+=2) for (let t=0;t<=18;t+=2) for (let w=24;w<=74;w+=3) for (let h=24;h<=60;h+=3) {
    if (l+w>83 || t+h>68 || w/h<.65 || w/h>2.8) continue;
    const points = Int32Array.from(outlinePoints, ([x,y,d]) =>
      (d*70*gridWidth + Math.round(t+y*h)*gridWidth + Math.round(l+x*w))*3);
    windows.push({l,t,w,h,points});
  }
  return windows;
}

function cameraTrim(lum) {
  // Three directional edge profiles: narrow dark lip, filled dark plate and pale raised border.
  const weak = new Float32Array(8*gridWidth*70*3);
  const contribution = value => .6*value+(.4/.35)*Math.min(.35,value);
  for (const [d,[nx,ny]] of directions.entries()) {
    for (let y=0;y<70;y++) for (let x=0;x<gridWidth;x++) {
      const read = step => lum[pixel(Math.min(width+padding-.5,x+step*nx), y+step*ny)];
      const left = read(-1), center = read(0), right = read(1);
      const lo = Math.min(left,center,right), hi = Math.max(left,center,right);
      const inner = read(-4), outer = read(4), farInner = read(-7), farOuter = read(7);
      const k = (d*70*gridWidth+y*gridWidth+x)*3;
      // Cap each local contribution separately so one deep shadow cannot supply all four edges.
      weak[k] = contribution(clamp((125-lo)/95)*(.25+.75*clamp((Math.max(inner,outer)-lo)/38))*(.6+.4*clamp((Math.min(inner,outer)-lo)/28)));
      weak[k+1] = contribution(clamp((102-(inner+farInner)/2)/85)*(.26+.74*clamp((outer+farOuter-inner-farInner)/72)));
      weak[k+2] = contribution(clamp((hi-110)/110)*clamp((hi-(inner+outer)/2)/40));
    }
  }
  const peaks = [{s:-1},{s:-1},{s:-1}];
  for (const box of cameraWindows()) {
    let lip=0, plate=0, clear=0;
    for (const k of box.points) {lip+=weak[k];plate+=weak[k+1];clear+=weak[k+2];}
    const sums = [lip,plate,clear];
    for (let j=0;j<3;j++) {
      const s = sums[j]/box.points.length;
      if (s>peaks[j].s) peaks[j] = {s,l:box.l,t:box.t,w:box.w,h:box.h};
    }
  }
  return {lip:peaks[0], plate:peaks[1], clear:peaks[2]};
}

function cameraBackdrop(rgba, box) {
  const groups = new Map(), points = [];
  for (let y=.18;y<=.82;y+=.055) for (let x=.16;x<=.84;x+=.055) {
    const i=4*pixel(box.l+x*box.w,box.t+y*box.h);
    const r=rgba[i], g=rgba[i+1], b=rgba[i+2], key=Math.round(r/20)*256+Math.round(g/20)*16+Math.round(b/20);
    const group=groups.get(key) || [0,0,0,0];
    group[0]+=r;group[1]+=g;group[2]+=b;group[3]++;
    groups.set(key,group);points.push(i);
  }
  const [r,g,b,count]=[...groups.values()].sort((a,b)=>b[3]-a[3])[0];
  const bg=[r/count,g/count,b/count];
  const fraction=points.filter(i=>Math.max(...bg.map((v,j)=>Math.abs(v-rgba[i+j])))<35).length/points.length;
  return {bg,fraction};
}

// Pixel offsets are translation-invariant because the search centres are whole case units.
const sampleCount=48, bandFields=15;
let ringOffsets;
function bandTemplates() {
  if (ringOffsets) return ringOffsets;
  ringOffsets=[];
  for (let radius=18;radius<=32;radius+=1.5) for (const ratio of [.86,1,1.14]) for (const half of [1.3,2.3,3.2]) {
    const distances=[0,-half-2,half+2,-half*.45,half*.45,half+1.6,half+2.8,half+4,-half-1.6,-half-2.8,-half-4,half*.75,half+1,-half*.75,-half-1];
    const offsets=new Int32Array(sampleCount*bandFields);
    for(let i=0;i<sampleCount;i++) {
      const angle=i*Math.PI/24, dx=Math.cos(angle), dy=Math.sin(angle)*ratio;
      distances.forEach((d,j)=>{offsets[i*bandFields+j]=pixel((radius+d)*dx,(radius+d)*dy)-origin;});
    }
    ringOffsets.push(offsets);
  }
  return ringOffsets;
}

function circularRun(values) {
  let longest=0, span=0;
  for(let i=0;i<2*sampleCount;i++) {
    span=values[i%sampleCount]>.30?span+1:0;
    longest=Math.max(longest,Math.min(sampleCount,span));
  }
  return longest;
}

function whiteBand(surface, backdrop) {
  const {lum,chroma,rgba}=surface, levels=new Float32Array(sampleCount), strict=new Uint8Array(sampleCount);
  let nearBg;
  if(backdrop) {
    if(backdrop.fraction<=.15) return {s:0,supported:false,bright:0};
    const [r,g,b]=backdrop.bg;
    nearBg=Float32Array.from(lum,(_,i)=>clamp((58-Math.max(Math.abs(r-rgba[4*i]),Math.abs(g-rgba[4*i+1]),Math.abs(b-rgba[4*i+2])))/30));
  }
  let best={s:0,supported:false,bright:0};
  const sectors=new Float32Array(8), brightness=new Float32Array(sampleCount);
  for (let cx=30;cx<=50;cx+=2) for (let cy=60;cy<=88;cy+=2) {
    const center=pixel(cx,cy);
    for (const offsets of bandTemplates()) {
      sectors.fill(0);strict.fill(0);
      let sum=0, hits=0, sure=0, brightCount=0;
      for (let j=0;j<sampleCount;j++) {
        const k=j*bandFields, id=center+offsets[k], mid=lum[id], saturation=chroma[id];
        const l=lum[center+offsets[k+1]], r=lum[center+offsets[k+2]];
        const line=Math.min(mid,lum[center+offsets[k+3]],lum[center+offsets[k+4]]);
        let weight=0;
        if (nearBg) {
          if (line>185 && saturation<48) {
            const leftBg=Math.min(nearBg[center+offsets[k+5]],nearBg[center+offsets[k+6]],nearBg[center+offsets[k+7]]);
            const rightBg=Math.min(nearBg[center+offsets[k+8]],nearBg[center+offsets[k+9]],nearBg[center+offsets[k+10]]);
            const leftFlank=Math.min(lum[center+offsets[k+11]],lum[center+offsets[k+12]],lum[center+offsets[k+6]]);
            const rightFlank=Math.min(lum[center+offsets[k+13]],lum[center+offsets[k+14]],lum[center+offsets[k+9]]);
            const a=leftBg*clamp((line-r-8)/50)*clamp((leftFlank-35)/55);
            const b=rightBg*clamp((line-l-8)/50)*clamp((rightFlank-35)/55);
            const white=clamp((line-176)/62)*clamp((48-saturation)/33)*clamp((backdrop.fraction-.15)/.30);
            weight=white*Math.max(a,b)*(.62+.38*Math.min(leftBg,rightBg));
            if(white*Math.min(a,b)>.38){strict[j]=1;sure++;}
          }
        } else {
          weight=clamp((line-156)/62)*clamp((55-saturation)/35)*clamp((line-Math.max(l,r)-3)/38)*clamp((100-Math.abs(l-r))/70);
        }
        levels[j]=weight;sum+=weight;
        sectors[Math.floor(j/6)]+=weight/6;
        if(weight>.30)hits++;
        if(weight>.28)brightness[brightCount++]=mid;
      }
      let score=0;
      if(nearBg) {
        if(sure<3 || hits<5) continue;
        let far=0;
        for(let j=0;j<sampleCount;j++) if(levels[j]>.30) {
          let isolated=true;
          for(let k=-5;k<=5;k++) if(strict[(j+k+sampleCount)%sampleCount]){isolated=false;break;}
          if(isolated)far++;
        }
        if(far<2)continue;
        score=clamp(sure/7)*(.45*clamp(hits/14)+.30*clamp(far/5)+.25*clamp(circularRun(levels)/8));
      } else {
        const sectorsOn=sectors.reduce((n,v)=>n+(v>.27),0);
        if(!sectorsOn)continue;
        sectors.sort();
        score=(.35*sum/sampleCount+.30*sectors[6]+.16*sectors[5]+.19*clamp(circularRun(levels)/17))*clamp(sectorsOn/3);
      }
      if(score>best.s) {
        const bright=brightness.subarray(0,brightCount).sort();
        best={s:score,supported:true,bright:bright[bright.length>>1]||0};
      }
    }
  }
  return best;
}

const spokes=Array.from({length:32},(_,j)=>[Math.cos(j*Math.PI/16),Math.sin(j*Math.PI/16)]);
const median=values=>values.sort((a,b)=>a-b)[values.length>>1];

function apertureLip(lum, window) {
  const w=window.r-window.l, h=window.b-window.t, x=window.l+w/2, y=window.t+h/2;
  const sides=[[x,window.t,0,1,1,0,w],[x,window.b,0,1,1,0,w],[window.l,y,1,0,0,1,h],[window.r,y,1,0,0,1,h]];
  const strips=sides.map(([cx,cy,nx,ny,tx,ty,span])=>{
    let best;
    for(let offset=-5;offset<=5;offset+=.5){
      const strengths=[],lows=[],widths=[],shadows=[];
      for(let j=-5;j<=5;j++){
        const sx=cx+span*j*tx*.058+offset*nx, sy=cy+span*j*ty*.058+offset*ny;
        const read=d=>lum[pixel(sx+d*nx,sy+d*ny)];
        const a=read(-3.5), b=read(3.5), low=Math.min(read(-.6),read(0),read(.6));
        const threshold=low+.5*(Math.min(a,b)-low);
        let breadth=0;
        for(let t=-3;t<=3;t+=.5)if(read(t)<=threshold)breadth+=.5;
        strengths.push(Math.max(0,Math.min(a,b)-low)); lows.push(low);
        widths.push(breadth); shadows.push((a+b)/2-low);
      }
      const strength=median(strengths);
      if(!best || strength>best.strength)best={strength,low:median(lows),width:median(widths),dark:median(shadows)};
    }
    return best;
  });
  return Object.fromEntries(['strength','low','width','dark'].map(key=>[key,median(strips.map(side=>side[key]))]));
}

function lensCollars(lum,lenses) {
  return lenses.slice(0,2).map(({x,y,r})=>{
    const profile=[],gradient=[],spread=[];
    for(const t of [.30,.55,.80,1,1.16,1.33,1.52,1.74,2]){
      const read=(a,b,d)=>lum[boundedPixel(x+a*d,y+b*d)];
      const light=spokes.map(([a,b])=>read(a,b,r*t)).sort((a,b)=>a-b);
      profile.push(light[16]); spread.push(light[24]-light[7]);
      gradient.push(median(spokes.map(([a,b])=>read(a,b,r*t+.9)-read(a,b,r*t-.9))));
    }
    const floor=profile[0],range=Math.max(32,...profile.map(l=>l-floor));
    return {profile:profile.map(l=>(l-floor)/range),gradient:gradient.map(l=>Math.max(-1,Math.min(1,l/range))),spread:spread.map(l=>clamp(l/range))};
  });
}

let opticalTemplates;
function opticalOffsets() {
  if(opticalTemplates)return opticalTemplates;
  opticalTemplates=[];
  for(let radius=18;radius<=33;radius+=1.5)for(const ratio of [.90,1,1.12])for(const half of [1.3,2.5,3.8]) {
    const offsets=new Int32Array(32*5);
    for(const [j,[dx,dy]] of spokes.entries()) {
      [0,-half-2,half+2,-half*.42,half*.42].forEach((d,k)=>{
        offsets[j*5+k]=pixel(dx*(radius+d),dy*ratio*(radius+d))-origin;
      });
    }
    opticalTemplates.push({offsets,ratio:half/radius});
  }
  return opticalTemplates;
}

function opticalBand({lum,rgba}) {
  // Coherent light OR dark rings have a consistent sign and a narrow flat band along multiple quadrants.
  let best={s:0};
  const sector=new Float32Array(4),levels=new Float32Array(32),rough=new Float32Array(32);
  const change=new Float32Array(32),color=new Float32Array(32),deviation=new Float32Array(32);
  for(let cx=32;cx<=49;cx+=2)for(let cy=56;cy<=88;cy+=2){
    const center=pixel(cx,cy);
    for(const {offsets,ratio} of opticalOffsets()){
      sector.fill(0);
      let light=0,dark=0;
      for(let j=0;j<32;j++){
        const k=j*5,id=center+offsets[k],l=lum[id],a=l-lum[center+offsets[k+1]],b=l-lum[center+offsets[k+2]];
        const evidence=a*b>0?clamp(Math.min(Math.abs(a),Math.abs(b))/38):0;
        if(a>0)light+=evidence;else dark+=evidence;
        sector[j>>3]+=evidence/8;levels[j]=l;
        rough[j]=Math.abs(lum[center+offsets[k+3]]-lum[center+offsets[k+4]]);
        change[j]=Math.min(140,Math.max(-140,(a+b)/2));
      }
      sector.sort();
      const coverage=(.18*sector[0]+.33*sector[1]+.31*sector[2]+.18*sector[3])*(.60+.40*Math.max(light,dark)/(light+dark+.001));
      if(coverage<=best.s)continue;
      levels.sort();
      const brightness=levels[16];
      for(let j=0;j<32;j++)deviation[j]=Math.abs(levels[j]-brightness);
      const dispersion=deviation.sort()[16],s=coverage/(1+dispersion/62+rough.sort()[16]/45);
      if(s<=best.s)continue;
      const rgb=[];
      for(let c=0;c<3;c++){
        for(let j=0;j<32;j++)color[j]=rgba[(center+offsets[j*5])*4+c];
        rgb.push(color.sort()[16]);
      }
      best={s,brightness,chroma:Math.max(...rgb)-Math.min(...rgb),ratio,dispersion,contrast:change.sort()[16]};
    }
  }
  return best;
}

const smoothRing=raw=>{
  const u=clamp(((raw||0)-.30)/.22);
  return .75*u*u*(3-2*u);
};

export function analyzeTrim(bitmap, frame, geometry, isQuery, accessories=[]) {
  const surface=caseSurface(bitmap,frame);
  if(!surface) return null;
  const trim=cameraTrim(surface.lum);
  if(isQuery && trim.clear.s>.57 && trim.plate.s<.56 && !geometry.wallet) {
    trim.band=whiteBand(surface,cameraBackdrop(surface.rgba,trim.clear));
  } else if(!isQuery && accessories.includes('ring')) {
    trim.band=whiteBand(surface,null);
  }
  if(geometry.window){
    trim.edge=apertureLip(surface.lum,geometry.window);
    trim.collars=lensCollars(surface.lum,geometry.lenses||[]);
    if(isQuery?smoothRing(geometry.ring)>.05:accessories.includes('ring'))trim.optical=opticalBand(surface);
  }
  return trim;
}

function squareGeometry(query,reference,accessories) {
  const delta=(a,b,tolerance,scale)=>Math.max(0,Math.abs(a-b)-tolerance)/scale;
  return .4*(delta(query.w,reference.w,3,40)+delta(query.h,reference.h,3,45))+
    .25*(delta(query.l,reference.l,2,40)+delta(query.t,reference.t,2,45))+
    .8*Math.max(0,query.s-reference.s)+(accessories.length?.16:0);
}

function collarDistance(a,b) {
  if(a?.length!==2 || b?.length!==2)return 1;
  const compare=(u,v)=>{
    let sum=0;
    for(let i=2;i<=7;i++)sum+=.5*clamp(Math.abs(u.profile[i]-v.profile[i]))+
      .3*clamp(Math.abs(u.gradient[i]-v.gradient[i]))+.2*clamp(Math.abs(u.spread[i]-v.spread[i]));
    return sum/6;
  };
  return Math.min(compare(a[0],b[0])+compare(a[1],b[1]),compare(a[0],b[1])+compare(a[1],b[0]))/2;
}

function bandDistance(a,b) {
  return .28*clamp(Math.abs(a.brightness-b.brightness)/115)+.16*clamp(Math.abs(a.chroma-b.chroma)/75)+
    .24*clamp(Math.abs(a.ratio-b.ratio)/.12)+.17*clamp(Math.abs(a.dispersion-b.dispersion)/35)+
    .15*clamp(Math.abs(a.contrast-b.contrast)/120);
}

export function adjustTrimScores(query,references,accessories,scores) {
  if(!query?.trim || query.wallet) return scores;
  const {lip,plate,clear,band}=query.trim, window=query.window;
  const aspect=Math.max(lip.w/lip.h,lip.h/lip.w);
  const difference=Math.abs((window.r-window.l)-lip.w)+Math.abs((window.b-window.t)-lip.h);
  const square=clamp((plate.s-.55)/.22)*clamp((lip.s-.68)/.18)*clamp((1.55-aspect)/.32)*(.5+.5*clamp((difference-5)/22));
  const gain=smoothRing(query.ring);
  const partial=band?.supported ? clamp((clear.s-.57)/.21)*clamp((.56-plate.s)/.20)*clamp((band.s-.12)/.27)*(1-gain/.75) : 0;
  const {edge,collars,optical}=query.trim;
  const edgeWeight=edge?.dark>12 ? .45*clamp(((window.r-window.l)/width-.55)/.22)*clamp((edge.dark-12)/32)*(1-gain/.75) : 0;
  const collarWeight=collars?.length===2 ? .65*(query.lensWeight||0) : 0;
  const bandWeight=optical?.s>0?gain*clamp(optical.s/.4):0;
  if(!square && !partial && !edgeWeight && !collarWeight && !bandWeight) return scores;
  const distances=references.map((ref,i)=>ref?.trim ? squareGeometry(lip,ref.trim.lip,accessories[i]||[]) : Infinity);
  const ordered=distances.filter(Number.isFinite).sort((a,b)=>a-b);
  return scores.map((base,i)=>{
    if(!Number.isFinite(distances[i]))return base;
    const percentile=ordered.indexOf(distances[i])/Math.max(1,ordered.length-1);
    const ref=references[i].trim,refBand=ref.band;
    if(edgeWeight && ref.edge) {
      const distance=.40*clamp(Math.abs(edge.low-ref.edge.low)/120)+.34*clamp(Math.abs(edge.strength-ref.edge.strength)/90)+.26*clamp(Math.abs(edge.width-ref.edge.width)/3.5);
      base+=edgeWeight*(distance-.40);
    }
    if(collarWeight)base+=collarWeight*(collarDistance(collars,ref.collars)-.40);
    if(bandWeight && ref.optical?.s>0 && accessories[i]?.includes('ring'))base+=bandWeight*(bandDistance(optical,ref.optical)-.40);
    const ringSupport=partial && refBand && accessories[i]?.includes('ring') ?
      refBand.s*clamp(1-Math.abs(refBand.bright-band.bright)/140) : 0;
    return (1-square)*base+square*percentile-.68*partial*ringSupport;
  });
}
