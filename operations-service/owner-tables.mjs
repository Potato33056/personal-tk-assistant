// Local owner opt-in. Only read the three fixed sibling tables. A CSV cannot
// select a path, a different account or an online source.
import {readFile} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {csvCell} from './web-export.js';

function records(text){
  const rows=[];
  let row=[],cell='',quoted=false,closed=false;
  for(let i=0;i<text.length;i++){
    const ch=text[i];
    if(quoted){
      if(ch!=='"')cell+=ch;
      else if(text[i+1]==='"'){cell+='"';i++;}
      else{quoted=false;closed=true;}
    }else if(ch===','||ch==='\r'||ch==='\n'){
      row.push(cell);cell='';closed=false;
      if(ch===',')continue;
      if(row.some(s=>s.trim()))rows.push(row);
      row=[];
      if(ch==='\r'&&text[i+1]==='\n')i++;
    }else if(closed)throw new Error('引号后缺少分隔符');
    else if(ch==='"'&&!cell)quoted=true;
    else cell+=ch;
  }
  if(quoted)throw new Error('引号未闭合');
  if(row.length||cell.trim())rows.push([...row,cell]);
  return rows;
}

// Reverse only the prefix used by our own exporter for spreadsheet safety.
function value(s){
  if(s.startsWith("'")&&csvCell(s.slice(1))==='"'+s.replaceAll('"','""')+'"')return s.slice(1);
  return s;
}
async function table(root,file,required){
  try{
    const text=await readFile(join(root,file),'utf8');
    const [header=[],...body]=records(text.replace(/^\ufeff/,''));
    const names=header.map(v=>v.trim());
    if(file==='selection.csv'&&names[0]==='星轨选品 · 自备清单')names[0]='站点';
    if(!required.every(name=>names.includes(name))||names.some((v,i)=>v&&names.indexOf(v)!==i))
      throw new Error('表头缺失或重复');
    const rows=[];
    for(const line of body){
      if(line.length>names.length)continue;
      rows.push(Object.fromEntries(names.map((name,i)=>[name,value(line[i]??'')])));
    }
    if(rows.length!==body.length)console.warn(file+' 已跳过 '+(body.length-rows.length)+' 行多余列。');
    return rows;
  }catch(e){
    if(e.code!=='ENOENT')console.warn(file+' 未读取，请核对 UTF-8、表头与引号。其他清单照常使用。');
    return [];
  }
}

const numeric=v=>/^\d+(?:\.\d+)?$/.test(v?.trim())?Number(v):null;
function fen(v){
  const match=/^(\d+)(?:\.(\d{1,2}))?$/.exec(v?.trim());
  if(!match)return null;
  const amount=Number(match[1]+(match[2]??'').padEnd(2,'0'));
  return Number.isSafeInteger(amount)?amount:null;
}
const key=(site,id)=>JSON.stringify([site,id]);
function listing(r){
  const sales=numeric(r['销量']),growth=r['涨量']?.trim();
  let previous=numeric(r['前期销量']);
  if(!r['前期销量']?.trim()&&sales!==null&&/^-?\d+$/.test(growth)&&Number.isSafeInteger(Number(growth)))
    previous=sales-Number(growth);
  return {site:r['站点'].trim(),id:r['商品 ID'].trim(),title:r['商品标题'],shop:r['店铺'],
    price:numeric(r['售价']),currency:r['币种']?.trim(),yuan:numeric(r['折合人民币']),cost:fen(r['总成本（元）']),
    category:r['类目']?.split(' / '),sales,previous,rating:numeric(r['评分']),comments:numeric(r['评价数'])};
}
export async function withOwnerTables(file,data){
  if(data?.tables!==true||!data.username)return data;
  const root=dirname(file instanceof URL?fileURLToPath(file):file);
  const [items,quotes,links]=await Promise.all([
    table(root,'selection.csv',['站点','商品 ID','商品标题','店铺','售价','销量']),
    table(root,'offers.csv',['站点','商品 ID','同款','进价（元）']),
    table(root,'penalties.csv',['授权标识','店铺 ID','站点','记录 ID','商品 ID'])
  ]);
  const offers=new Map();
  for(const r of quotes){
    const k=key(r['站点'].trim(),r['商品 ID'].trim());
    if(!offers.has(k))offers.set(k,[]);
    offers.get(k).push({name:r['货源'],match:r['同款'].trim()==='是',buy:fen(r['进价（元）']),cost:fen(r['总成本（元）'])});
  }
  if(items.length||offers.size){
    const all=[...(Array.isArray(data.selection)?data.selection:[]),...items.map(listing)];
    if(all.length)data.selection=all.map(r=>{
      const extra=offers.get(key(r?.site,r?.id));
      return extra?{...r,offers:[...(Array.isArray(r.offers)?r.offers:[]),...extra]}:r;
    });
  }
  if(links.length)data.penalties=[...(Array.isArray(data.penalties)?data.penalties:[]),
    ...links.map(r=>({bindingKey:r['授权标识'].trim(),sellerId:r['店铺 ID'].trim(),region:r['站点'].trim(),
      record_id:r['记录 ID'].trim(),product_id:r['商品 ID'].trim(),title:r['历史标题'],image_url:r['历史主图']?.trim()}))];
  return data;
}
