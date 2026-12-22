// Xinggui's own format. Explicit examples keep their original sample labels.
import {csvCell} from './web-export.js';
import {appealFilterLabel, officialName, regionName, shelfTargets} from './web-filters.js';
import {penaltyLookup} from './web-product-model.js';
import {when} from './web-table.js';
import {financeSyncInfo, localDepositNote, stateLabel, units} from './web-money.js';
import {punishments, violationCategory} from './web-violation-groups.js';

const titles={deposits:'保证金',funds:'在途资金',violations:'违规记录'};
const blank='—';
const date=value=>value?when(value):blank;

// Stored amounts are signed 1/10000 units. Do not round through Number or
// format a missing amount as a paid zero. Keep at least two decimal places.
function decimal(value) {
  if(typeof value!=='bigint')return blank;
  const n=value<0n?-value:value;
  const fraction=String(n%10000n).padStart(4,'0').replace(/0{1,2}$/,'');
  return (value<0n?'-':'')+n/10000n+'.'+fraction;
}

function cell(value,sample) {
  if(typeof value==='bigint')return '"'+decimal(value)+'"';
  if(!sample&&value===blank)return '""';
  return csvCell(value??(sample?blank:''));
}

function payout(month) {
  if(month.count==null)return blank;
  if(!month.count)return '0.00';
  const values=[...month.currencies].map(([code,n])=>code+' '+decimal(n));
  if(month.incomplete)values.push('金额待核对');
  return values.join(' / ')||blank;
}

function columns(page,period) {
  if(page==='violations')return ['记录 ID','违规时间（北京）','违规类别','违规类型','违规原因','处罚','处罚原文','申诉状态','申诉截止（北京）'];
  if(page==='deposits')return ['币种','保证金余额','可提金额','冻结金额','冻结时间（北京）','待补缴','最近提取金额',
    '最近提取时间（北京）','提取状态','人工标记时间（北京）','账户同步（北京）','流水同步（北京）','数据提示'];
  return ['币种','在途资金','其中未结算',period.current,period.current+'笔数',period.previous,period.previous+'笔数',
    '最近回款币种','最近回款金额','最近付款成功（北京）','摘要同步（北京）','回款同步（北京）','数据提示'];
}

function values(page,row) {
  if(page==='violations') {
    const r=row.record;
    return [r.record_id,date(r.create_time),violationCategory(r),r.violation_type||r.type||blank,r.reason||blank,
      punishments(r).join(' / ')||blank,r.punishment||blank,appealFilterLabel(r),date(r.appeal_deadline)];
  }
  const {synced,flowAt,payoutAt,notices:hints,earlier}=financeSyncInfo(row);
  hints.push(...earlier);
  if(row.local)hints.push(localDepositNote);
  if(!synced&&!payoutAt&&!hints.length)hints.push('未同步');
  if(page==='deposits') {
    if(row.account?.opened===false)hints.push('未开户');
    if(row.shortage)hints.push('平台判定不足额');
    if(row.entry?.value?.flows_capped)hints.push('流水覆盖有限');
    if(row.entry?.value?.refunds_capped)hints.push('退款覆盖有限');
    return [row.currency,row.balance,row.available,row.frozen,date(row.frozenAt),row.due,row.recent,
      date(row.last?.create_time),stateLabel[row.state],date(row.markedAt),date(synced),date(flowAt),hints.join(' / ')];
  }
  if(row.partial)hints.push('回款覆盖有限');
  return [row.currency,row.transit,row.unsettled,payout(row.current),row.current.count,payout(row.previous),row.previous.count,
    row.latest?.currency,units(row.latest?.amount),date(row.latest?.paid_at),date(synced),date(payoutAt),hints.join(' / ')];
}

export function sampleSheet(scope) {
  const {view:{page},rows}=scope;
  if(!Object.hasOwn(titles,page)||!scope.sheetRevision||scope.demo||!rows.length||rows.length!==scope.total)
    throw new Error('无法生成星轨样表。');
  return sheetFile(scope,rows,true);
}
export function ownerSheet(scope,rows) {
  if(!scope.ownerExport||scope.demo||!rows.length)throw new Error('暂无可导出的数据。');
  return sheetFile(scope,rows,false);
}

// An editable, owner-only companion to the unchanged violations report.
// Unpaired tickets have a blank ID. Never transfer current listing images,
// guessed IDs or signed media URLs into this spreadsheet.
export function penaltyWorksheet(scope,rows,overview){
  if(!scope.ownerExport||scope.demo||scope.view.page!=='violations')throw new Error('请重新打开违规记录。');
  const grants=shelfTargets(overview.shops,overview.bindings),indexes=new Map();
  const lines=[['授权标识','店铺 ID','站点','记录 ID','商品 ID','历史标题','历史主图','店铺','违规原因']];
  let skipped=0;
  for(const {shop,record} of rows){
    const id=record.record_id,grant=grants.get(shop.key);
    if(!indexes.has(shop))indexes.set(shop,penaltyLookup(shop));
    const {tickets,byRecord}=indexes.get(shop);
    if(!grant||!/^\d{1,32}$/.test(id)||!tickets.get(id)){skipped++;continue;}
    const links=byRecord.get(id)??[{product_id:record.product_id}];
    for(const link of links){
      lines.push([grant.binding.bindingKey,shop.sellerId,shop.region,id,link.product_id||'',link.title||'','',
        officialName(shop),record.reason||'']);
    }
  }
  const csv='\ufeff'+lines.map(line=>line.map(csvCell).join(',')).join('\r\n')+'\r\n';
  return {filename:'penalties.csv',blob:new Blob([csv],{type:'text/csv;charset=utf-8'}),count:lines.length-1,skipped};
}
function sheetFile({view:{page},shops,period},rows,sample) {
  const title=titles[page];
  const label=sample?'星轨样表':'星轨';
  const lines=[[label+' · '+title,'店铺','店铺备注','店铺 ID','国家 / 地区','站点',...columns(page,period)]];
  const sites=new Set(shops);
  for(const row of rows) {
    const {shop}=row;
    if(!sites.has(shop))throw new Error('请刷新店铺后重试。');
    lines.push([sample?'模拟店':title,officialName(shop),shop.remark||'',shop.sellerId,regionName(shop),shop.region,...values(page,row)]);
  }
  const csv='\ufeff'+lines.map(line=>line.map(v=>cell(v,sample)).join(',')).join('\r\n')+'\r\n';
  return {filename:label+'-'+title+'.csv',blob:new Blob([csv],{type:'text/csv;charset=utf-8'})};
}
