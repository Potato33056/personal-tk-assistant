// Deliberately independent of Chrome, site tabs, grants, real stores and production storage.
import {orderKey,orderRevision} from './duohong-order-flow.js';

const scope = 'offline-demo-v1';
const storageKey = 'xinggui.dh.' + scope;
const availableModels = ['苹果16PROMAX','苹果17PROMAX','苹果16','苹果16PRO','苹果15PRO','苹果14PROMAX','苹果15','三星GALAXYA55','三星GALAXYS26ULTRA'];
const factory = '520005';

function sampleOrders() {
  function line(sampleImage, skuId, attributes, quantity=1, confirmed='', values={}) {
    return {sampleImage,skuId,productId:'81000000000000000'+sampleImage,attributes,quantity,confirmed,
      title:'模拟手机壳 '+(sampleImage+1),code:'',image:'',values};
  }
  function saved(model, material, color, design) { return {factory,model,material,color,design}; }
  function order(suffix,shop,lines,pushed=false,notes=[]) {
    return {id:'57812026121700'+suffix,shop,lines,status:'已付款',pushed,notes};
  }
  return [
    order('1206','晴空一店',[line(0,'631003MX000175-TYJT-GD','iPhone 16 Pro Max',1,'full',
      saved('苹果16PROMAX','天眼阶梯','古董白','631003MX000175'))],true),
    order('1235','晴空二店',[line(2,'1729463512850012034','iPhone 17 Pro Max',2,'basic',{factory,model:'苹果17PROMAX'})]),
    order('1273','春日小铺',[
      line(1,'631003MX000186-EHYGMFLK-BS','iPhone 16 Pro Max',1,'full',saved('苹果16PROMAX','二合一光面菲林壳','白色','631003MX000186')),
      line(5,'1729463534600017019','iPhone 16',1,'basic',{factory,model:'苹果16'})
    ],false,[{kind:'buyer',text:'请将两件一起发货'}]),
    order('1427','晴空二店',[line(6,'1729463512850012910','iPhone 15 Pro',2,'full',
      saved('苹果15PRO','直边液态','暗夜绿','631003MX000312'))]),
    order('1321','晴空一店',[line(3,'631003MX000229-TYJT-XX','iPhone 16 Pro')]),
    order('1386','春日小铺',[line(4,'1729463534600018651','Samsung Galaxy A 系列')]),
    order('1452','晴空一店',[line(7,'631003MX000338-TYJT-JH','iPhone 14 Pro Max',1,'full',
      saved('苹果14PROMAX','天眼阶梯','酒红','631003MX000338'))],true)
  ];
}

export function createDemoOrders(storage,{delayBatchReceipt=true}={}) {
  const read = () => JSON.parse(storage.getItem(storageKey));
  const write = state => storage.setItem(storageKey, JSON.stringify(state));
  if (!read()) write({orders:sampleOrders(), receipts:{},sequence:0});
  let page = 1;
  const pageSize = 15;
  const makeSnapshot = () => {
    const {orders} = read();
    return {accountScope:scope,connection:{tabId:0,documentId:'simulated',scope,page},page,pageSize,
      total:orders.length,pages:Math.ceil(orders.length/pageSize),status:'待审核',statusOptions:[],
      availableModels:[...availableModels],factoryOptions:[{code:factory,name:'广墨'}],
      orders:orders.slice((page-1)*pageSize,page*pageSize)};
  };
  function seed() {
    const state=read();
    const arrivals=sampleOrders().slice(0,3);
    for (const order of arrivals) {
      order.id = '578120261218' + String(++state.sequence).padStart(6,'0');
      order.pushed = false;
      for (const l of order.lines) { l.confirmed=''; l.values={}; }
    }
    state.orders.unshift(...arrivals);
    write(state);
  }
  function submit(action, batch) {
    const state = read();
    const results = batch.map(({claim,changes,revision},i) => {
      const {key,operation} = claim;
      const order = state.orders.find(o => orderKey(o) === key);
      const result = {scope,key,operation,action};
      if (claim.scope !== scope || claim.action !== action || !order || order.pushed ||
        orderRevision(order) !== revision || state.receipts[operation]) return {...result,outcome:'rejected',detail:'模拟订单已变化'};
      if (action === 'save') {
        for (const change of changes) {
          const l = order.lines[change.child];
          if (l.skuId !== change.skuId || l.productId !== change.productId || l.quantity !== change.quantity)
            return {...result,outcome:'rejected',detail:'模拟子单已变化'};
          l.values = {...l.values, ...change.patch};
          if (change.reviewed) l.reviewed = {...l.values};
          l.confirmed = change.stage;
        }
        if (!claim.automatic) order.notesChecked = true;
      } else if (action === 'push' && order.lines.every(l => l.confirmed === 'full') &&
          !(claim.automatic && order.lines.some(l => /^\d+$/.test(l.skuId)))) {
        order.pushed = true;
      } else return {...result,outcome:'rejected',detail:'模拟资料不完整或需要人工推送'};
      state.receipts[operation] = {...result,revision:orderRevision(order)};
      // Model a lost acknowledgement. A later explicit lookup sees the saved receipt.
      if (delayBatchReceipt && action === 'push' && !claim.automatic && i === 1) return null;
      return {...result,outcome:'submitted'};
    });
    write(state);
    return results.filter(Boolean);
  }
  function verify({operation}) {
    const state = read(), record = state.receipts[operation];
    const order=record && state.orders.find(o=>orderKey(o)===record.key);
    if (!record || !order || record.revision !== orderRevision(order)) return null;
    return {...record,outcome:'verified'};
  }
  return {capabilities:{save:true,push:true}, read:makeSnapshot, seed,submit,verify,
    page(direction) {
      const next=page+(direction==='next'?1:-1);
      if(next>0&&next<=makeSnapshot().pages) page=next;
      return makeSnapshot();
    }};
}
