// Rebuild the offline land bands from public-domain Natural Earth land polygons.
// https://github.com/nvkelso/natural-earth-vector/blob/master/geojson/ne_110m_land.geojson
// Run at repository root with the local path to the GeoJSON as a single argument.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const input=await readFile(process.argv[2]);
const digest=createHash('sha256').update(input).digest('hex');
assert.equal(digest,'9e0729ee253ca7d7a5c4ae9395fb1902264c5377c52e224d13dd85010e2835d9');
const {features}=JSON.parse(input);
const polygons=features.flatMap(({geometry:{type,coordinates}})=>{
  assert.ok(type==='Polygon'||type==='MultiPolygon');
  return type==='Polygon'?[coordinates]:coordinates;
});
const rows=180;
const bands=[];
let samples=0;
for(let row=0;row<rows;row++){
  const latitude=89.5-row;
  const count=Math.max(2,Math.round(360*Math.cos(latitude*Math.PI/180)));
  const inside=new Uint8Array(count);
  for(const rings of polygons){
    const intersections=[];
    for(const ring of rings){
      for(let j=1;j<ring.length;j++){
        const [a,b]=ring[j-1], [x,y]=ring[j];
        if((b>latitude)!==(y>latitude))intersections.push(a+(latitude-b)*(x-a)/(y-b));
      }
    }
    intersections.sort((a,b)=>a-b);
    assert.equal(intersections.length%2,0);
    for(let i=0;i<intersections.length;i+=2){
      const start=Math.ceil((180+intersections[i])*count/360-0.5);
      const end=Math.ceil((180+intersections[i+1])*count/360-0.5);
      for(let x=Math.max(0,start);x<Math.min(count,end);x++)inside[x]=1;
    }
  }
  const spans=[count];
  for(let i=0;i<=count;i++){
    if((inside[i]||0)!==(inside[i-1]||0))spans.push(i);
    samples+=inside[i]||0;
  }
  assert.equal(spans.length%2,1);
  bands.push(spans);
}
console.log({polygons:polygons.length,rows,samples});
assert.ok(samples>11500 && samples<13500);
const file='// Natural Earth 1:110m land (public domain). Rows from 89.5° N to 89.5° S.\n'+
  '// Each row is the sample count followed by [start, end) spans of land.\n'+
  '// Offline source and generator are documented in notes/operations-same-account-handoff.md#ops-intro-demos.\n'+
  'export const landBands=[\n  '+bands.map(row=>JSON.stringify(row)).join(',\n  ')+'\n];\n';
const target='operations-service/web-intro-land.js';
if(process.argv[3]==='--check')assert.equal(await readFile(target,'utf8'),file);
else await writeFile(target,file,{flag:'wx'});
