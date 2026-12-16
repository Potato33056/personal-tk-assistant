import {supplyQuote} from './web-selection-source-model.js';

// Synthetic ranked quotes only. Each tuple is an independently specified
// [purchase, total cost, profit] snapshot in fen. An explicit false represents
// a known rejected candidate. The figures are not reusable shipping rates.
const known={
  'demo-01':[5000,3650,[[2800,8700,5000],false,[2730,8630,5070],[2940,8840,4860]]],
  'demo-02':[2000,1429,[[6800,12000,2000],[6200,11400,2600],[6950,12150,1850]]],
  'demo-04':[6200,4247,[
    [1650,8550,6050],[990,7890,6710],[1568,8468,6132],[1300,8200,6400],[1480,8380,6220],
    [1220,8120,6480],[1410,8310,6290],[1520,8420,6180],[1800,8700,5900],[1590,8490,6110]
  ]],
  'demo-05':[3000,2013,[[4150,11750,3150],[4500,12100,2800],[4300,11900,3000],false,[4300,11900,3000]]],
  'demo-22':[7000,3518,[[3800,12900,7000],[3940,13040,6860],[3750,12850,7050]]],
  'demo-29':[6000,2691,[[4200,16600,5700],[3900,16300,6000],[3620,16020,6280]]],
  'demo-30':[4200,1858,[[5950,18350,4250],[6000,18400,4200],[6250,18650,3950]]]
};
const manual={
  'demo-03':[4500,3147,[[3000,9800,4500],[3100,9900,4400],false,[2800,9600,4700]]],
  'demo-09':[null,null,[[3500,10100,6300],false,[3100,9700,6700]]],
  'demo-28':[null,null,[[2450,null,null],[2300,null,null],[2520,null,null]]],
  'demo-32':[-600,-259,[[15200,23800,-600],[15400,24000,-800],[14900,23500,-300]]]
};
export const preloaded=row=>Object.hasOwn(known,row.id);

export function sampleQuotes(row){
  const [profit,marginBps,values]=known[row.id]??manual[row.id]??[null,null,[]];
  const ranked=values.map((value,i)=>{
    if(value===false)return {match:false};
    const [buy,cost,profit]=value;
    return {match:true,id:'offer-'+String(i+1).padStart(2,'0'),name:'模拟货源 '+(i+1)+' · '+row.title,buy,cost,profit};
  });
  return supplyQuote(ranked,{profit,marginBps});
}
