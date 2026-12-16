// Fixed, owner-local examples only. The keys are not TikTok or cloud IDs.
// Their corresponding WebM previews are drawn in the signed-in browser.
const library=[
  ['generated','g-lamp','窗边台灯','lamp',true,false],
  ['generated','g-flask','午后随行杯','flask',true,true],
  ['generated','g-archived','旧素材','lamp',true,false,'deleted'],
  ['generated','g-marked','带水印样片','flask',true,false,'watermarked'],
  ['generated','g-bag','周末帆布包','bag',true,false],
  ['generated','g-desk','晚间阅读灯','lamp',true,false],
  ['assets','a-bag','周末帆布包','bag',false,false],
  ['assets','a-flask','午后随行杯','flask',true,true],
  ['assets','a-lamp','书桌与灯光','lamp',false,false],
].map(([source,key,name,scene,generated,posted,blocked])=>({source,key,name,scene,generated,posted,blocked}));
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const show=({source,key,name,scene,generated,posted})=>({source,key,name,scene,generated,posted});

export function sampleVideoSource(input){
  const {source,after,key}=input||{};
  if(!['generated','assets'].includes(source)||Object.keys(input).length!==2)
    fail(400,'请从生成记录或资产库选一条视频。');
  const records=library.filter(row=>row.source===source);
  if(Object.hasOwn(input,'key')){
    const current=records.find(row=>row.key===key);
    if(!current||current.blocked==='deleted')fail(404,'原视频已不可用，请重新选择。');
    if(current.blocked)fail(409,'带水印的视频不可选，请选择无水印的视频。');
    return {sample:true,video:show(current)};
  }
  const eligible=records.filter(row=>!row.blocked);
  const start=after===''?0:eligible.findIndex(row=>row.key===after)+1;
  if(!start&&after!=='')fail(400,'请重新打开视频列表。');
  const rows=eligible.slice(start,start+(source==='assets'?eligible.length:2)).map(show);
  return {sample:true,source,after,rows,next:start+rows.length<eligible.length?rows.at(-1).key:''};
}
