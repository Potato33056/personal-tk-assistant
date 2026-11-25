import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';

const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const start=app.indexOf('async function submitFlashPlan(){'),end=app.indexOf('function infringementFilters(',start);
assert.ok(start>=0&&end>start);
const confirmation=app.slice(start,end);
function harness(){
  let resume,entered;
  const reading=new Promise(resolve=>entered=resolve),gate=new Promise(resolve=>resume=resolve),writes=[],preferences=[],refreshes=[];
  const scope={kind:'discounts',config:{groupSize:70}},expected={timeZone:'UTC',region:'TH',sellerId:'seller'};
  const products=Array.from({length:25},(_,index)=>({product_id:String(index+1)}));
  const context={flashSale:scope,flashTask:null,flashPlan:{scope,expected,config:{groupSize:70},batches:[products],discount:true,discountPeriod:{},local:false},
    modal:{open:true,querySelector:()=>({value:'模拟'}) ,close(){this.open=false;}},
    platform:{readLocal:async()=>{entered();return gate;},savePromotionPreferences:async(...value)=>{preferences.push(value);return {};},
      createFlashSaleBatch:async request=>{writes.push(request);return {status:'created',id:'id-'+writes.length};}},
    groupSizeKey:()=> 'discountGroupSize',FLASH_MAX_GROUP_SIZE:2000,DISCOUNT_GROUP_SIZE:1000,FLASH_GROUP_SIZE:70,
    Intl,Date,crypto:{randomUUID},structuredClone,saved:{},ctx:{epoch:0},promotionPreferenceKey:()=> 'preferences',
    notifyPanel(){},render(){},renderFlashTask(){},toast(){},waitForNextPromotionBatch:async()=>true,
    discountSchedule:()=>[{start:1000,end:2000}],loadFlashSale:options=>{refreshes.push(options);}};
  vm.createContext(context);vm.runInContext(confirmation+';globalThis.confirm=submitFlashPlan;',context);
  return {context,reading,resume,writes,preferences,refreshes,products};
}
test('cancel while saved group read is pending never submits or saves the abandoned confirmation',async()=>{
  const h=harness(),pending=h.context.confirm();await h.reading;
  h.context.modal.open=false;h.resume({discountGroupSize:10});await pending;
  assert.equal(h.writes.length,0);assert.equal(h.preferences.length,0);assert.equal(h.context.flashTask,null);
});
test('scope change during saved group read cannot continue the previous shop confirmation',async()=>{
  const h=harness(),pending=h.context.confirm();await h.reading;
  h.context.flashSale={kind:'discounts',config:{}};h.resume({discountGroupSize:10});await pending;
  assert.equal(h.writes.length,0);assert.equal(h.preferences.length,0);assert.equal(h.context.flashTask,null);
});
test('confirmed creation reads latest saved size and refreshes before any result dialog close',async()=>{
  const h=harness(),pending=h.context.confirm();await h.reading;h.resume({discountGroupSize:10});await pending;
  assert.deepEqual(h.writes.map(request=>request.products.length),[10,10,5]);
  assert.deepEqual(h.writes.flatMap(request=>request.products),h.products);
  assert.match(h.writes[0].name,/批次1\/3/);assert.equal(h.context.flashTask.running,false);
  assert.equal(h.context.flashTask.results.length,3);assert.equal(h.context.flashSale.config.groupSize,10);
  assert.deepEqual(h.refreshes.map(value=>JSON.parse(JSON.stringify(value))),[{reload:true}]);
});
test('category creation refreshes both the independent full-shop dataset and active category',async()=>{
  const h=harness();h.context.flashSale.query={categoryId:'77'};
  const pending=h.context.confirm();await h.reading;h.resume({discountGroupSize:10});await pending;
  assert.deepEqual(h.refreshes.map(value=>JSON.parse(JSON.stringify(value))),[{reload:true,background:true},{reload:true}]);
});
