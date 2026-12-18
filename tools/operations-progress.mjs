// Build a stand-alone, read-only comparison from the two committed inventories.
// Release points use the package sources. R30 uses the commit containing
// the service overlay and its reproducible two-branch build instructions.
// Starting with R31 the anchor is the operations parent of the packaged workbench merge.
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

const root=fileURLToPath(new URL('../',import.meta.url));
const files=['notes/operations-phase1-progress.md','notes/operations-inventory-items.md'];
const labels=['已完成','部分实现','待验证','缺少原版依据','尚未实现'];
const releases=[
  ['12 月 16 日 09:34','59ff74c',102,'同账号联测及长列表复核。'],
  ['R7','b36d8e9',102,'补充八站资金明细、评价看图、工单和商品互查、违规筛选及同步失败提示。'],
  ['R8','a08d080',102,'复核商品预检、安装引导、冻结时间、健康页差评率及概览。'],
  ['R9','79e534d',116,'核对普通差评率排序、健康风险、违规分组、保证金及月回款。'],
  ['R10','b6dbbca',119,'本机样例覆盖视频账号分组、封面、数据与导出。'],
  ['R11','072320d',129,'本机样例覆盖广告概览、建计划、视频选用、模板和规则试运行。'],
  ['R12','ab4ceb3',131,'补充店铺备注、评价明细和翻页。只读助手只查本机样例。'],
  ['R13','ab24a51',132,'本机验证三种视频来源，复核账号连接、撤销和判罚补查。'],
  ['R14','0bd9ec6',134,'本机验证泰国选品样本、白牌筛选、涨量和货源明细。'],
  ['R15','333253a',134,'提供逐项离线对照和模拟升级，保留超时后的核对提示及侵权检测旧任务。'],
  ['R16','568a00b',142,'复核商品与指标时间、保证金及在途金额、健康评价窗口和每批 200 条的违规差评同步。'],
  ['R17','c40afbf',142,'复核退款单、个人词导入、品牌词范围、临期筛选，以及本机广告记录、直发和草稿。'],
  ['R18','d03a1ca',142,'复核店铺搁置、商品读取、差评回复、保证金和大盘待办。列出每项未结依据。'],
  ['R19','782614e',142,'复核模拟排期创建和取消的结果，核对同账号的店铺、差评和资金。'],
  ['R20','2ec12da',142,'复核个人中心首次访问授权和多页同时登录，防止迟到的申请覆盖已登录账号。'],
  ['R21','76d1f89',142,'八张列表支持页码，资金明细可独立排序。三张星轨样表只供本机模拟店，原版格式待核。'],
  ['R22','628a3dc',142,'违规按店名和备注搜索，处理建议与原文分列。核对侵权品牌国家来源和主图指纹状态。'],
  ['R23','aa0f617',142,'复核店铺主表与健康分组，区分账户、流水、摘要及回款时间。词库和判罚库保留未提交的搜索内容。'],
  ['R24','192d570',142,'对齐演示日期和风险统计，复核店铺、违规、保证金、回款和健康详情。切换发布账号后重新核对选择和导出范围。'],
  ['R25','3daab7c',142,'补足窄屏菜单和五条待办，收紧旧评价共享字段。同步须核对绑定和保存结果，登录变化后原列表失效。'],
  ['R26','63c04c6',142,'更新功能介绍的总览、店铺安全和保证金演示。复查退款单字段、分项读取及写入时的登录有效期。'],
  ['R27','57517c8',142,'复核首次下载星轨样表时的筛选和登录、在途估算、同款提示、货源报价和广告连接。'],
  ['R28','7b9f20c',142,'复核跨端限流等待、登录到期回滚、只读助手参数和窄屏菜单。'],
  ['R29','6652986',142,'补查同一商品的多张有效工单，核对退款金额及币种、断开账号后迟到的报表和视频。'],
  ['R30','f46b921',145,'运营中心与新版商品工作台整合。两台电脑复验同步提示、混选忽略和四份绑定五个站点。原包内的历史清单保留 R29 时点。'],
  ['R31','f631cfc',145,'本机离线包双击打开运营中心和商品工作台。已复核双行旧单的匹配、取消、逐行保存和升级回退。工作台修复不额外计入 206 项。'],
  ['R32','f3e28fc',145,'双击体验保留工作台直达。核对多鸿旧编码尾号和双行旧单。原包计时函数对照已通过，实体机到期结果按观察时间另记。'],
  ['R33','36abbce',146,'整合多鸿整页匹配和备注筛选。按原筛选打开健康卡片，复查旧检测和九站类目。星轨本机模拟查询不计次。独立扩展 ZIP 不包含网页服务。'],
];
function ensure(ok,reason){if(!ok)throw new Error(reason);}
function plain(value){
  return value.replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replaceAll('`','').replaceAll('**','').trim();
}

export function parseInventory(first,supplement){
  const rows=new Map();
  for(const [index,doc] of [first,supplement].entries()){
    let group='一期';
    for(const line of doc.split(/\r?\n/)){
      if(index&&line.startsWith('## '))group=plain(line.slice(3));
      if(!/^\| \d{2,3} \|/.test(line))continue;
      const parts=line.split('|').map(plain);
      const id=Number(parts[1]);
      ensure(id>0&&id<=206&&Number(id>95)===index,'编号不在所属分表 '+id);
      ensure(!rows.has(id),'编号重复 '+id);
      const [status,note]=index?[parts[3],parts[9]]:[parts[4],parts[5]];
      ensure(labels.includes(status),'未知状态 '+id+' '+status);
      ensure(parts[2]&&note&&parts.length===(index?13:8),'列数或说明有误 '+id);
      rows.set(id,{id,group,title:parts[2],status,note,scope:parts[index?5:6]});
    }
  }
  return Array.from({length:206},(_,i)=>{
    ensure(rows.has(i+1),'缺少编号 '+(i+1));
    return rows.get(i+1);
  });
}

export function verifyOpenGroups(doc,items){
  const body=doc.split('<a id="remaining"></a>')[1]?.split('## 菜单逐页查验')[0];
  ensure(body,'未找到未结案分组');
  const groups=new Map();
  for(const line of body.split(/\r?\n/)){
    if(!/^\| [^|]+ \| \d+ \| /.test(line))continue;
    const [,group,count,ranges]=line.split('|').map(x=>x.trim());
    let size=0;
    for(const range of ranges.split('、')){
      ensure(/^\d{1,3}(?:～\d{1,3})?$/.test(range),'无效编号范围 '+range);
      const [start,end=start]=range.split('～').map(Number);
      ensure(start>0&&start<=end&&end<=206,'无效编号范围 '+range);
      for(let id=start;id<=end;id++){
        ensure(!groups.has(id),'待办重复 '+id);
        groups.set(id,group);size++;
      }
    }
    ensure(size===Number(count),'分组数量不符 '+group);
  }
  for(const row of items)ensure(groups.has(row.id)===(row.status!=='已完成'),'分组和逐项未结状态不符 '+row.id);
  return groups;
}

// Current evidence belongs only to the revision that supplied it. Historical
// snapshots retain their own status and notes, even for the same ID.
export function verificationRows(doc,groups) {
  const sections=doc.split('<a id="verification"></a>');
  ensure(sections.length===2,'未结核验说明缺失或重复');
  const table=sections[1].split('\n## 大盘还原与验收')[0];
  const result=new Map();
  for(const line of table.split(/\r?\n/)){
    if(!/^\| \d/.test(line))continue;
    const parts=line.split('|').map(plain);
    const [,raw,category,local,needed]=parts;
    ensure(parts.length===6&&/^\d{2,3}$/.test(raw)&&category&&local&&needed,'未结说明列数或内容不全 '+raw);
    const id=Number(raw);
    ensure(groups.has(id),'编号不属于未结事项 '+raw);
    ensure(!result.has(id),'核验编号重复 '+raw);
    result.set(id,{category,local,needed});
  }
  for(const key of groups.keys())ensure(result.has(key),'缺少核验说明 '+key);
  return result;
}

// Kept self-contained so the report and the command line use exactly the same rules.
export function compareProgress(from,to){
  const changes=to.map((row,i)=>{
    const before=from[i],previous=before.status==='已完成',done=row.status==='已完成';
    if(before.id!==row.id)throw new Error('编号错位 '+row.id);
    const moved=row.status!==before.status;
    const edited=row.note!==before.note;
    const kind=done?(previous?(edited?'revised':'done'):'new'):previous?'reopen':moved?'moved':edited?'edited':'same';
    return {before,row,kind,open:!done};
  });
  const counts={all:changes.length,initial:0,open:0,new:0,moved:0,edited:0,reopen:0,same:0,done:0,revised:0};
  for(const item of changes){
    counts[item.kind]++;
    if(item.before.status!=='已完成')counts.initial++;
    if(item.open)counts.open++;
  }
  if(counts.initial-counts.new+counts.reopen!==counts.open)throw new Error('未结总数不符');
  return {changes,counts};
}

function git(args,options={}){
  return execFileSync('git',args,{cwd:root,windowsHide:true,encoding:'utf8',maxBuffer:16*1024*1024,...options});
}
function blobs(names){
  const raw=git(['cat-file','--batch'],{input:names.join('\n')+'\n',encoding:null});
  let next=0;
  return names.map(name=>{
    const nl=raw.indexOf(10,next);
    const header=raw.toString('ascii',next,nl).match(/^[a-f0-9]+ blob (\d+)$/);
    ensure(header,'本地 Git 缺少 '+name+'，请在含完整提交的开发仓库中生成。');
    const end=nl+1+Number(header[1]);
    ensure(raw[end]===10,'Git 文件读取不完整 '+name);
    next=end+1;
    return raw.toString('utf8',nl+1,end);
  });
}
function stamp(seconds){
  const date=new Date((Number(seconds)+8*3600)*1000);
  return date.toISOString().slice(5,16).replace('T',' ');
}
// A report for an older checkout must not compare with later releases or
// count its own commit twice. Keep the requested tree as the final snapshot.
export function releaseHistory(history){
  const [current,...parents]=history;
  const prior=new Set(parents.map(hash=>hash.slice(0,7)));
  const selected=releases.filter(([,hash])=>hash!==current.slice(0,7)&&prior.has(hash));
  ensure(releases.slice(0,3).every(item=>selected.includes(item)),'请使用含 R7、R8 基线的完整本地历史，并选择 R8 之后的提交');
  return selected;
}
export function buildProgress(revision='HEAD'){
  ensure(revision==='HEAD'||/^[a-f0-9]{7,40}$/.test(revision),'仅接受本地提交号');
  const history=git(['rev-list',revision+'^{commit}','--']).trim().split(/\r?\n/);
  const definitions=[...releaseHistory(history),['本次源码',history[0],null,'详见下方各编号的核验记录。']];
  const hashes=git(['log','--no-walk=unsorted','--pretty=format:%H %ct',...definitions.map(x=>x[1]),'--'])
    .trim().split(/\r?\n/).map(line=>line.split(' '));
  ensure(hashes.length===definitions.length,'版本与当前源码不得有重复提交');
  const requests=hashes.flatMap(([hash])=>files.map(file=>hash+':'+file));
  const last=hashes.at(-1)[0];
  const sources=blobs([...requests,last+':notes/operations-inventory.md']);
  const versions=definitions.map(([label,ref,count,summary],i)=>{
    const [hash,time]=hashes[i];
    ensure(ref==='HEAD'||hash.startsWith(ref),'提交顺序不符 '+label);
    const items=parseInventory(sources[2*i],sources[2*i+1]);
    const done=items.filter(row=>row.status==='已完成').length;
    if(count!=null)ensure(done===count,'该版本的完成数量不符 '+label+' '+done);
    return {label,hash:hash.slice(0,7),time:stamp(time),summary,items,done};
  });
  const groups=verifyOpenGroups(sources.at(-1),versions.at(-1).items);
  const evidence=sources.at(-1).includes('<a id="verification"></a>')?
    [...verificationRows(sources.at(-1),groups)]:[];
  const changedIds=(i,j)=>compareProgress(versions[i].items,versions[j].items).changes
    .filter(item=>['moved','edited'].includes(item.kind)).map(item=>item.row.id);
  const early=changedIds(0,1),late=changedIds(1,2);
  const overlap=early.filter(id=>late.includes(id));
  const combined=changedIds(0,2);
  ensure(early.length===39&&late.length===26&&overlap.length===13&&combined.length===52&&
    [...early,...late].every(id=>combined.includes(id)),'R7、R8 两段历史记录不一致');
  return {versions,groups:[...groups],evidence,labels,early:early.length,late:late.length,overlap};
}

export function renderProgress(report){
  const read=name=>readFileSync(resolve(root,name),'utf8');
  const template=read('tools/operations-progress.html');
  const embedded=JSON.stringify(report).replaceAll('<','\\u003c').replaceAll('>','\\u003e').replaceAll('&','\\u0026');
  const script=read('src/ui-appearance.js')+'\n'+compareProgress.toString()+'\nconst report='+embedded+';\n';
  const html=template.replace('/* theme */',()=>read('src/ui-theme.css')).replace('/* data */',()=>script);
  const code=html.match(/<script type="module">([\s\S]+?)<\/script>/)?.[1];
  ensure(code,'进度页缺少本地脚本');
  const hash=createHash('sha256').update(code.replaceAll('\r\n','\n')).digest('base64');
  return html.replace('SCRIPT_HASH',()=>hash);
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const report=buildProgress(process.argv[2]);
  const {versions}=report;
  for(const [i,v] of versions.entries()){
    const {counts}=compareProgress(versions[Math.max(0,i-1)].items,v.items);
    console.log(v.label,v.hash,v.time,{done:v.done,open:counts.open,new:counts.new,moved:counts.moved,edited:counts.edited,revised:counts.revised});
  }
  const until=compareProgress(versions[0].items,versions[2].items).counts;
  ensure(until.open===104&&until.moved+until.edited===52&&until.new===0,'09:34 到 R8 的历史记录不符');
  const since=compareProgress(versions[2].items,versions.at(-1).items);
  console.log('09:34 到 R8',until,'R8 至本次',since.counts);
  console.log('新完成的编号',since.changes.filter(x=>x.kind==='new').map(x=>x.row.id).join('、'));
  if(!process.argv.includes('--check')){
    const output=resolve(root,'reports','ops-progress',versions.at(-1).hash,'星轨-206项进度对照.html');
    mkdirSync(dirname(output),{recursive:true});
    writeFileSync(output,renderProgress(report));
    console.log(output);
  }
}
