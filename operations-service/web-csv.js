// Only query fields observed on the three website lists are supported.
// No page, page size, draft form values, translated column names or CSV data.
export const appealCodes=new Map([
  ['pending','pending'],['未申诉','unappealed'],['申诉中','appealing'],['申诉成功','succeeded'],
  ['申诉失败（可再申诉）','failed_retry'],['申诉失败（不可再申诉）','failed_final'],
  ['已过期','expired'],['无需申诉','no_need']
]);
export const penaltyCodes=new Map([
  ['商品冻结','freeze'],['商品下架','remove'],['降曝光','visibility'],['联盟取消','affiliate'],
  ['违规扣分','points'],['限单','order_limit'],['关店/店铺暂停','shop_close'],
  ['发品受限','listing_ban'],['资金提现冻结','withdraw_freeze'],['仅通知','notice'],['其他处罚','other']
]);
const withdraw=new Map([['open',''],['none','none'],['part','partial'],['full','completed'],
  ['manual','manual_completed'],['all','all']]);
const balance=new Map([['balance','balance'],['available','withdrawable'],['frozen','frozen'],
  ['recent','withdraw'],['synced','synced']]);
const shelf=new Map([['active','exclude'],['only','only'],['all','']]);
const banned=new Map([['yes','1'],['no','0']]);
const transit=new Map([['asc','transit_asc'],['current','payout_desc']]);
const nameByPage=new Map([['deposits','deposits.csv'],['funds','funds.csv'],['violations','tk-violations.csv']]);
const among=(...values)=>s=>values.includes(s);
const id=value=>/^\d{1,32}$/.test(value);
const bounded=text=>text.length<=80&&!/[\x00-\x1f\x7f]/.test(text);
const money={
  keyword:id,currency:s=>/^[A-Z]{3}$/.test(s),banned:among('0','1'),shelved:among('exclude','only')
};
const accepted=new Map([
  ['deposits',{...money,status:among(...withdraw.values()),issue:among('due','not_enough','payable'),
    sort:s=>/^(balance|withdrawable|frozen|withdraw|synced)_(asc|desc)$/.test(s)}],
  ['funds',{...money,sort:among(...transit.values())}],
  ['violations',{keyword:bounded,shop:id,country:s=>/^[A-Z]{2}$/.test(s),
    appeal:among(...appealCodes.values()),kind:among('severe'),punishment:among(...penaltyCodes.values()),
    reason:s=>s.length<=512&&!/[\x00-\x1f\x7f]/.test(s),dueSoon:among('1'),days:among('7','30','90'),
    dueDays:s=>/^(?:[1-9]|[1-8]\d|90)$/.test(s),sort:among('time_asc','deadline','deadline_desc')}]
]);

export function validCsvQuery(page,params) {
  const fields=accepted.get(page);
  if(!fields||params.has('dueDays')&&params.has('dueSoon'))return false;
  const seen=new Set();
  for(const [k,value] of params){
    if(!value||!Object.hasOwn(fields,k)||seen.has(k)||!fields[k](value))return false;
    seen.add(k);
  }
  return true;
}

function unsupported() {throw new Error('当前条件还不能完整用于导出，已保留原筛选。');}
function mapped(options,value) {
  if(!value)return '';
  if(!options.has(value))unsupported();
  return options.get(value);
}

export function csvQuery({view:v,shops,history}) {
  let selected='';
  if(v.shop) {
    const site=shops.find(s=>s.key===v.shop);
    if(!site||typeof site.sellerId!=='string'||!id(site.sellerId)||
        shops.filter(s=>s.sellerId===site.sellerId).length!==1)
      throw new Error('无法唯一确定所选店铺的站点，已停止导出。');
    selected=site.sellerId;
  }
  const params=new URLSearchParams();
  const set=(key,value)=>{if(value)params.set(key,value);};
  if(v.direction&&!['asc','desc'].includes(v.direction))unsupported();
  if(v.page==='violations') {
    // An inherited store-level restriction must never silently become all stores.
    if(history||v.storeQuery||v.storeKind||v.unreplied||v.status)unsupported();
    set('keyword',v.keyword);
    set('shop',selected);
    set('country',v.region);
    set('appeal',mapped(appealCodes,v.appeal));
    set('kind',v.kind);
    set('punishment',mapped(penaltyCodes,v.punishment));
    set('reason',v.reason);
    set('dueSoon',v.dueSoon);
    set('days',v.period);
    set('dueDays',v.dueDays);
    if(v.sort==='deadline')set('sort',v.direction==='desc'?'deadline_desc':'deadline');
    else if(v.sort&&v.sort!=='created')unsupported();
    else if(v.direction==='asc')set('sort','time_asc');
  }else {
    set('keyword',selected);
    set('currency',v.currency);
    if(v.page==='deposits')set('status',mapped(withdraw,v.withdraw));
    set('banned',mapped(banned,v.closed));
    set('shelved',mapped(shelf,v.shelf));
    if(v.page==='deposits') {
      set('issue',v.issue);
      if(v.sort)set('sort',mapped(balance,v.sort)+'_'+(v.direction||'desc'));
    }else set('sort',mapped(transit,v.sort));
  }
  if(!validCsvQuery(v.page,params))unsupported();
  return params;
}

export function csvName(page,header='') {
  const fallback=nameByPage.get(page);
  if(!fallback)unsupported();
  let name;
  if(page==='violations')name=/(?:^|;)\s*filename="([^"]+)"/i.exec(header)?.[1];
  else {
    const encoded=/(?:^|;)\s*filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
    try{if(encoded)name=decodeURIComponent(encoded.trim());}catch{}
  }
  if(!name||name.length>168||!/^[^. ].*\.csv$/i.test(name)||
    /[\\/:*?"<>|\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(name)||
    /^(con|aux|prn|nul|com[0-9]|lpt[0-9])\./i.test(name))return fallback;
  return name;
}

import {saveCsv,exportRows} from './web-export.js';

export function csvButton({csvSample,sheetRevision,ownerExport,total,view}) {
  if(!csvSample&&!sheetRevision&&!ownerExport)return '';
  const status='<span role="status" data-csv-progress></span>';
  if(ownerExport){
    const links=view.page==='violations'&&total?
      '<button type="button" data-penalty-sheet title="按已选或筛选范围生成本人清单，含店铺授权标识。仅填写已核实的商品号。">导出工单配对表</button>':'';
    return '<button type="button" data-read-csv'+(total?'':' disabled')+'>导出筛选结果 ('+total+')</button>'+links+status;
  }
  if(csvSample)return '<button type="button" data-read-csv>导出 CSV</button>'+status;
  const range=total?'当前筛选共 '+total+(view.page==='violations'?' 条':' 家')+'，含所有页':'没有符合条件的记录';
  return '<button type="button" data-read-csv'+(total?'':' disabled')+'>导出星轨样表 CSV</button>'+
    '<small>仅模拟店 · '+range+'</small>'+status;
}

export async function downloadCsv(scope,button,signal,onExpired) {
  const page=scope.view.page;
  const live=()=>button.isConnected&&!signal.aborted;
  const info=button.parentElement.querySelector('[data-csv-progress]');
  if(button.disabled||!info)return;
  button.disabled=true;
  info.textContent='正在导出…';
  let failure='导出失败，请稍后重试。';
  try{
    // First use may wait on a module fetch. Do not leave that gap between
    // checking the current session/list revision and creating the download.
    const selection=scope.ownerExport?exportRows(scope):null;
    const sheet=scope.sheetRevision||selection?await import('./web-sample-sheet.js'):null;
    if(!live())return;
    let path='/api/v1/overview';
    if(!sheet) {
      let query;
      try{query=csvQuery(scope);}
      catch(error){failure=error.message;throw error;}
      path='/api/v1/export/'+page+(query.size?'?'+query:'');
    }
    const response=await fetch(path,{
      signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),cache:'no-store',redirect:'error',
      credentials:'same-origin',headers:{Accept:sheet?'application/json':'text/csv'}
    });
    if(!live())return;
    if(response.status===401)return onExpired();
    if(response.status!==200)throw new Error();
    let blob,filename,summary;
    if(sheet) {
      // Keep the exact list snapshot. Never widen a filter by reconstructing
      // it from an incomplete export query or from unsubmitted form values.
      const latest=await response.json();
      if(!live())return;
      if(selection?latest?.ownerExport!==scope.ownerExport:latest?.sheetRevision!==scope.sheetRevision) {
        failure='账号或店铺数据已变化，请刷新列表后再导出。';
        throw new Error();
      }
      if(selection&&button.hasAttribute('data-penalty-sheet')){
        const table=sheet.penaltyWorksheet(scope,selection,latest);
        if(!table.count){info.textContent='此范围没有能唯一核对店铺和记录号的工单。';return;}
        ({blob,filename}=table);
        summary='已导出 '+table.count+' 行。'+(table.skipped?'跳过 '+table.skipped+' 条归属不明确的工单。':'')+'仅补已确认的商品，表格留在本机。';
      }else ({blob,filename}=selection?sheet.ownerSheet(scope,selection):sheet.sampleSheet(scope));
    } else {
      if(!/^text\/csv(?:\s*;|$)/i.test(response.headers.get('Content-Type')||''))throw new Error();
      blob=await response.blob();
      filename=csvName(page,response.headers.get('Content-Disposition')||'');
    }
    if(!live())return;
    if(!blob.size)throw new Error();
    saveCsv(blob,filename);
    info.textContent=summary??(selection?'已导出 '+selection.length+' 条。':scope.sheetRevision?'已生成星轨样表。':'');
  }catch{
    if(live())info.textContent=failure;
  }finally{
    if(button.isConnected) {
      button.disabled=false;
      if(signal.aborted)info.textContent='';
    }
  }
}
