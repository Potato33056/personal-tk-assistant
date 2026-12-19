import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseInventory,verifyOpenGroups,verificationRows} from './operations-progress.mjs';

const root=new URL('../notes/',import.meta.url);
const categories=['实体机联测','安装地址','数据来源','服务规则','原站账号','导出原件','平台授权'];
const states=['部分实现','待验证','缺少原版依据','尚未实现'];
const escape=s=>s.replaceAll('|','\\|');

export function openItems(){
  const read=name=>readFileSync(new URL(name,root),'utf8');
  const items=parseInventory(read('operations-phase1-progress.md'),read('operations-inventory-items.md'));
  const overview=read('operations-inventory.md');
  const evidence=verificationRows(overview,verifyOpenGroups(overview,items));
  const open=items.filter(r=>evidence.has(r.id)).map(({id,title,status})=>({
    id:String(id).padStart(2,'0'),title,status,...evidence.get(id)
  }));
  for(const row of open){
    if(!categories.includes(row.category)||!states.includes(row.status))
      throw new Error('请核对未结类别或状态 '+row.id);
  }
  return {total:items.length,open};
}

export function renderOpen({total,open}){
  const lines=['# 星轨 TK 运营中心 · 未结 '+open.length+' 项','',
    '共 '+total+' 项，已完成 '+(total-open.length)+' 项。余下的 '+open.length+' 项中，'+
      states.map(s=>s+' '+open.filter(r=>r.status===s).length+' 项').join('、')+'。','',
    '本页按极光原版核对。星轨自用的功能进度与数据要求见[自用执行表](operations-personal.md)。模拟店、实体机和原站结果分开记录。','',
    '[206 项总表](operations-inventory.xlsx) · [一期 01～95](operations-phase1-progress.md#逐项进度) · [增补 96～206](operations-inventory-items.md) · [证据说明](operations-inventory.md#verification) · [原版依据与缺口](operations-original-evidence.md)','',
    '<a id="by-status"></a>','','## 按进度查编号','',
    '| 当前进度 | 项数 | 原编号 |','| --- | ---: | --- |'];
  for(const state of states){
    const ids=open.filter(row=>row.status===state).map(row=>row.id);
    lines.push('| '+state+' | '+ids.length+' | '+(ids.join('、')||'—')+' |');
  }
  lines.push('','## 按主要缺口查明细','','| 主要缺口 | 项数 | 原编号 |','| --- | ---: | --- |');
  const groups=categories.map(category=>[category,open.filter(r=>r.category===category)]).filter(([,rows])=>rows.length);
  for(const [name,rows] of groups)lines.push('| ['+name+'](#open-'+rows[0].id+') | '+rows.length+' | '+rows.map(r=>r.id).join('、')+' |');
  for(const [name,rows] of groups){
    lines.push('','<a id="open-'+rows[0].id+'"></a>','','## '+name+' · '+rows.length+' 项','',
      '| 编号 | 事项 | 进度 | 本机已验证 | 还差什么 |','| --- | --- | --- | --- | --- |');
    for(const r of rows)lines.push('| '+[r.id,r.title,r.status,r.local,r.needed].map(escape).join(' | ')+' |');
  }
  return lines.join('\n')+'\n';
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const data=openItems(),doc=renderOpen(data);
  const file=new URL('operations-open.md',root);
  if(process.argv.includes('--check')){
    if(readFileSync(file,'utf8').replaceAll('\r\n','\n')!==doc)throw new Error('请用 node tools/operations-open.mjs 更新未结清单');
  }else writeFileSync(file,doc);
  console.log(data.open.length+' / '+data.total+' · '+fileURLToPath(file));
}
