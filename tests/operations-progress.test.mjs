import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {parseInventory,verifyOpenGroups,verificationRows,compareProgress,renderProgress,releaseHistory} from '../tools/operations-progress.mjs';
import {openItems,renderOpen} from '../tools/operations-open.mjs';

const note=name=>readFileSync(new URL('../notes/operations-'+name+'.md',import.meta.url),'utf8');
const first=note('phase1-progress'),added=note('inventory-items'),index=note('inventory');

test('release markers stay within the requested history, including R31 to R33 source rebuilds',()=>{
  const base=['a08d080','b36d8e9','59ff74c'];
  const labels=history=>releaseHistory(history).map(row=>row[0]).slice(3);
  assert.deepEqual(labels(['f631cfc47bd66d51a5b1eb079040e7ce70d91f39','f46b921','6652986',...base]),['R29','R30']);
  assert.deepEqual(labels(['4a02221','f631cfc','f46b921','6652986',...base]),['R29','R30','R31']);
  const prior=['4a02221','f631cfc','f46b921','6652986',...base];
  assert.deepEqual(labels(['f3e28fc',...prior]),['R29','R30','R31']);
  assert.deepEqual(labels(['f023e34','f3e28fc',...prior]),['R29','R30','R31','R32']);
  assert.deepEqual(labels(['36abbce','f3e28fc',...prior]),['R29','R30','R31','R32']);
  assert.deepEqual(labels(['870d9a2','36abbce','f3e28fc',...prior]),['R29','R30','R31','R32','R33']);
  assert.deepEqual(labels(['ec815c5','f46b921','6652986',...base]),['R29','R30']);
  assert.throws(()=>releaseHistory(base),/R8/);
  assert.throws(()=>releaseHistory(['1234567','a08d080','59ff74c']),/R7/);
});

test('the 206 operations items are unique, consecutive and match the open groups exactly',()=>{
  const rows=parseInventory(first,added);
  assert.deepEqual(rows.map(x=>x.id),Array.from({length:206},(_,i)=>i+1));
  assert.equal(rows[94].group,'一期');
  assert.equal(rows[95].group,'导航与大盘');
  const groups=verifyOpenGroups(index,rows);
  assert.equal(groups.size,rows.filter(row=>row.status!=='已完成').length);
  for(const row of rows)assert.equal(groups.has(row.id),row.status!=='已完成');
});

test('every open item has one verification note and resolved IDs cannot remain in the evidence table',()=>{
  const groups=verifyOpenGroups(index,parseInventory(first,added));
  const entries=verificationRows(index,groups);
  assert.equal(entries.size,groups.size);
  assert.deepEqual([...entries.keys()].sort((a,b)=>a-b),[...groups.keys()].sort((a,b)=>a-b));
  for(const [id,{category,local,needed}] of entries) {
    assert.ok(category.length&&local.length&&needed.length,id);
    assert.notEqual(local,needed);
    assert.doesNotMatch(local+needed,/undefined|\[object Object\]/,String(id));
  }
  const evidence=new Map([[173,'品牌词'],[179,'报价'],[181,'导出'],[190,'保留要求'],
    [193,'采纳'],[200,'试听'],[204,'只读'],[206,'重绑']]);
  for(const [id,term] of evidence)assert.ok(entries.get(id).local.includes(term),id+' '+term);
  const start=index.indexOf('<a id="verification"></a>');
  const doc=index.slice(start),row=doc.match(/^\| \d{2,3} \| .*$/m)?.[0];
  assert.throws(()=>verificationRows(index.slice(0,start),groups),/缺失/);
  if(row) {
    assert.throws(()=>verificationRows(doc.replace(row,''),groups),/缺少核验说明/);
    assert.throws(()=>verificationRows(doc.replace(row,row+'\n'+row),groups),/核验编号重复/);
    assert.throws(()=>verificationRows(doc.replace(row,row.replace(/\d+/,'999')),groups),/不属于未结/);
    assert.throws(()=>verificationRows(doc.replace(row,row.split('|').slice(0,4).join('|')+' |'),groups),/内容不全/);
  }
});

test('standalone checklist covers every unresolved ID exactly once with its title, evidence and next check',()=>{
  const data=openItems(),doc=renderOpen(data),expected=parseInventory(first,added).filter(row=>row.status!=='已完成');
  assert.equal(data.total,206);
  assert.equal(note('open').replaceAll('\r\n','\n').trimEnd(),doc.trimEnd());
  const found=[...doc.matchAll(/^\| (\d{2,3}) \| ([^|]+) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|$/gm)];
  assert.equal(found.length,expected.length);
  assert.deepEqual(found.map(r=>Number(r[1])).sort((a,b)=>a-b),expected.map(r=>r.id));
  for(const [,number,title,status,checked,needed] of found){
    const item=expected.find(r=>r.id===Number(number));
    assert.equal(item.title,title);
    assert.equal(item.status,status);
    assert.ok(checked.trim()&&needed.trim());
  }
  for(const [,target] of doc.matchAll(/\]\(#(open-\d+)\)/g))
    assert.equal(doc.split('<a id="'+target+'"></a>').length,2);
});

test('owner progress names every non-timed external comparison once and keeps the two totals separate',()=>{
  const {open,total}=openItems(),doc=note('personal');
  const rows=[...doc.matchAll(/^\| (\d{2,3}) \| ([^|]+) \| ([^|]+) \| ([^|]+) \|\r?$/gm)];
  const timed=open.filter(r=>r.category==='实体机联测').map(r=>r.id).sort();
  assert.deepEqual(timed,['03','09','10','128','40','41','43']);
  const expected=open.filter(r=>!timed.includes(r.id)).sort((a,b)=>Number(a.id)-Number(b.id));
  assert.deepEqual(rows.map(r=>[r[1],r[2]]),expected.map(r=>[r.id,r.title]));
  const states=['已验','自备','仅模拟','待接入'];
  const counts=states.map(s=>rows.filter(r=>r[3]===s).length);
  assert.deepEqual(counts,[38,6,6,2]);
  assert.equal(rows.find(r=>r[1]==='200')[3],'已验');
  assert.ok(open.some(r=>r.id==='200'),'personal audio mixing is separate from the platform music catalog');
  const remaining=rows.filter(r=>r[3]!=='已验').map(r=>r[1]).sort();
  const cooperation=doc.split('<a id="inputs-18"></a>')[1].split('## 验收入口')[0];
  const grouped=[...cooperation.matchAll(/^\| \d \| ([0-9、]+) \|/gm)].flatMap(r=>r[1].split('、'));
  assert.deepEqual(grouped.sort(),remaining);
  assert.equal(counts.reduce((a,b)=>a+b),rows.length);
  assert.ok(doc.includes((total-open.length)+'/'+total)&&doc.includes((total-open.length+counts[0])+'/'+total));
});

test('a missing, duplicate, unmapped, misclassified or shifted row fails verification',()=>{
  const one=first.match(/^\| 01 \| .*$/m)[0];
  assert.throws(()=>parseInventory(first.replace(one,''),added),/缺少编号/);
  assert.throws(()=>parseInventory(first+'\n'+one,added),/编号重复/);
  assert.throws(()=>parseInventory(first.replace(one,one.replace('已完成','开发完毕')),added),/未知状态/);
  assert.throws(()=>parseInventory(first,added.replace('| 96 |','| 95 |')),/所属分表/);
  assert.throws(()=>parseInventory(first.replace(one,one+' extra |'),added),/列数/);
  const rows=parseInventory(first,added);
  rows[0].status='待验证';
  assert.throws(()=>verifyOpenGroups(index,rows),/分组和逐项/);
});

test('status changes, edited notes, reopened checks and new completions have separate counters',()=>{
  const make=(id,status,note='保留记录')=>({id,status,note});
  const before=[make(1,'待验证'),make(2,'部分实现'),make(3,'尚未实现'),make(4,'缺少原版依据'),make(5,'已完成'),make(6,'已完成')];
  const after=[make(1,'已完成'),make(2,'部分实现','回读通过'),make(3,'部分实现','模拟完成'),make(4,'缺少原版依据'),make(5,'已完成','复测'),make(6,'待验证')];
  const {counts,changes}=compareProgress(before,after);
  assert.deepEqual(counts,{all:6,initial:4,open:4,new:1,moved:1,edited:1,reopen:1,same:1,done:0,revised:1});
  assert.deepEqual(changes.map(item=>item.kind),['new','edited','moved','same','revised','reopen']);
  assert.equal(compareProgress(before,before).counts.done,2);
  assert.equal(compareProgress(before,before).counts.revised,0);
  assert.throws(()=>compareProgress(before,after.toReversed()),/编号错位/);
});

test('stand-alone progress report embeds text safely and pins its inline script',()=>{
  const payload='</script><img src=x onerror=alert(1)>';
  const html=renderProgress({versions:[{note:payload}]});
  assert.equal(html.includes(payload),false);
  assert.equal(html.match(/<script\b/g).length,1);
  assert.equal(html.includes("default-src 'none'"),true);
  const script=html.match(/<script type="module">([\s\S]+?)<\/script>/)[1];
  const hash=createHash('sha256').update(script.replaceAll('\r\n','\n')).digest('base64');
  assert.ok(html.includes("script-src 'sha256-"+hash+"'"));
});
