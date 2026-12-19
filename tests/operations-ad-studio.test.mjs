import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {createAdStudio} from '../operations-service/advertising-studio.mjs';
import {advertisingReport,initialCampaigns} from '../operations-service/advertising-samples.mjs';
import {mockAdChanges} from '../operations-service/advertising-changes.mjs';
import {readAdjustments} from '../operations-service/web-ad-batch-model.js';
import {newPlan,readStudio,readStudioResult,productIds,selectedPlan,checkCampaign,videoReason,
  matchesVideo,creativeStates} from '../operations-service/web-ad-studio-model.js';

const now=Date.UTC(2026,11,15,8,0);
const scope={shop:'s1',account:'8101',id:'11001',revision:1};
const range={start:'2026-12-02',end:'2026-12-15'};
const key=(action,...rows)=>({id:randomUUID(),action,rows});
const info=(params=scope,r=null)=>({...params,range:r});
function audit(){
  const accounts=['8101','8102','8103'],access=new Set(accounts);
  const roster=accounts.map(id=>({id,currency:id==='8103'?'THB':'USD'}));
  const plans=initialCampaigns(now),changes=mockAdChanges(plans,{active:()=>roster.filter(a=>access.has(a.id))});
  const studio=createAdStudio(plans,now,null,changes.recordStudio);
  const history=(account='',before=0)=>{
    const query={account,before};
    return readAdjustments(changes.history(query,access),query,roster);
  };
  return {changes,studio,history,access,roster};
}

test('184/187/193: plan edits and batch adjustments share a scoped chronological history, including conflicts',()=>{
  const {studio,changes,history,access,roster}=audit();
  const initial=selectedPlan(studio.read(info(),now).plan);
  const input=key('edit',{...initial,name:'柜子 <b>模拟</b>',budget:157.07,target:3.4,products:initial.products.slice(0,1)});
  const first=studio.apply(input,now);
  assert.equal(first.rows[0].outcome,'changed');
  const row=history('8101').rows[0];
  assert.equal(row.action,'edit');
  assert.equal(row.name,'柜子 <b>模拟</b>');
  assert.match(row.before,/120\.00 USD/);
  assert.match(row.after,/157\.07 USD/);
  assert.match(row.before,/ROI.*2\.8/);
  assert.match(row.after,/ROI.*3\.4/);
  assert.ok(row.before.includes(initial.products[1]));
  assert.ok(!row.after.includes(initial.products[1]));
  assert.deepEqual(studio.apply(input,now+5),first);
  assert.deepEqual(studio.review({id:input.id}),first);
  assert.equal(history('8101').rows.length,1);
  assert.equal(history('8102').rows.length,0);
  assert.equal(studio.apply({...input,id:randomUUID()},now+9).rows[0].outcome,'failed');
  const conflict=history().rows[0];
  assert.equal(conflict.outcome,'failed');
  assert.equal(conflict.before,conflict.after);
  changes.apply(key('budget',{id:scope.id,account:'8101',revision:2,value:180}),now+10);
  assert.deepEqual(history().rows.map(r=>[r.sequence,r.action]),[[3,'budget'],[2,'edit'],[1,'edit']]);
  assert.deepEqual(history().rows.at(-1),row);
  access.delete('8101');
  assert.equal(history().rows.length,0);
  assert.throws(()=>history('8101'),{status:403});
  access.add('8101');
  assert.deepEqual(history().rows.at(-1),row);
  for(const patch of [{outcome:'accepted'},{action:'delete'},{currency:'THB'},{after:42},{id:''}]){
    const page=history('8101',2);
    Object.assign(page.rows[0],patch);
    assert.throws(()=>readAdjustments(page,{account:'8101',before:2},roster),/核对/);
  }
});

test('188/189/193: results never include an authorization code, a pending material stays pending until observed',()=>{
  const {studio,history,access}=audit();
  const store=studio.read({},now).stores[0];
  const authorize=key('authorize',{shop:store.id,account:store.owner,code:'valid'});
  studio.apply(authorize,now);
  assert.equal(history().rows[0].action,'authorize');
  assert.doesNotMatch(JSON.stringify(history()),/valid|code|https?:|requestId/);
  const videos=[store.videos[0].id,store.videos[1].id];
  const input=key('remove',{...scope,videos});
  const accepted=studio.apply(input,now);
  assert.equal(accepted.rows[0].outcome,'accepted');
  const submitted=history().rows[0];
  assert.equal(submitted.outcome,'accepted');
  assert.match(submitted.after,/待移除/);
  studio.settle(now+20*60000-1);
  assert.deepEqual(history().rows[0],submitted);
  access.delete(scope.account);
  studio.settle(now+20*60000);
  assert.equal(history().rows.length,0);
  access.add(scope.account);
  studio.settle(now+21*60000);
  assert.equal(history().rows[0].outcome,'changed');
  assert.match(history().rows[0].after,/已移除/);
  assert.deepEqual(history().rows[1],submitted);
  assert.deepEqual(studio.review({id:input.id}),accepted);
  assert.equal(history().rows.length,3);
});

test('189/193: a late conflicting edit sees the already observed material state',()=>{
  const {studio,history}=audit();
  const videos=[studio.read({},now).stores[0].videos[0].id];
  studio.apply(key('remove',{...scope,videos}),now);
  studio.apply(key('remove',{...scope,videos}),now+20*60000);
  const [failure,settled,pending]=history().rows;
  assert.deepEqual([failure.outcome,settled.outcome,pending.outcome],['failed','changed','accepted']);
  assert.equal(failure.before,settled.after);
  assert.equal(failure.after,settled.after);
});

test('182/187/193: only the owned part of a multi-shop change is visible, later pages use a stable cursor',()=>{
  const {studio,history,access}=audit();
  const stores=studio.read({},now).stores.filter(s=>s.all);
  const rows=stores.map(s=>newPlan(s,now));
  const input=key('multi',...rows);
  const result=studio.apply(input,now);
  assert.equal(history().rows.length,rows.length);
  for(const item of result.rows){
    const row=history(item.account).rows.find(r=>r.id===item.id);
    assert.equal(row.action,'multi');
    assert.equal(row.outcome,item.outcome);
    assert.equal(row.before,'');
  }
  access.delete('8103');
  assert.ok(history().rows.every(r=>r.account!=='8103'));
  access.add('8103');
  for(let i=0;i<21;i++)studio.apply(key('create',rows[0]),now);
  const page=history();
  assert.equal(page.more,true);
  studio.apply(key('create',rows[0]),now);
  const next=history('',page.rows.at(-1).sequence);
  assert.equal(next.rows.length,rows.length+1);
  assert.ok(!JSON.stringify(page).includes(input.id));
});
function setup(){
  const plans=initialCampaigns(now),s=createAdStudio(plans,now);
  const view=(input,time=now)=>readStudio(s.read(input,time),input);
  const apply=(input,time=now)=>readStudioResult(s.apply(input,time),input.id,input);
  const {stores}=view({});
  return {plans,s,view,apply,stores,row:newPlan(stores[0],now)};
}
test('187: storefront assignment, major IDs, product availability and control-specific limits',()=>{
  const {row,stores:[store,other]}=setup();
  const [a,b]=store.products.map(p=>p.id);
  assert.ok(BigInt(a)>BigInt(Number.MAX_SAFE_INTEGER));
  assert.deepEqual(productIds([a,b,a,'123','bad'].join('、 ')),{ids:[a,b,'123'],errors:['bad']});
  assert.deepEqual(productIds('01，02;03；04,'),{ids:['01','02','03','04'],errors:[]});
  assert.deepEqual(productIds('2'.repeat(32)+' '+('2'.repeat(33))).ids,['2'.repeat(32)]);
  assert.match(row.name,/模拟家居 · US_2026-12-15 00:00:00/);
  const scoped={...row,scope:'some',products:[a]};
  assert.equal(checkCampaign(scoped,store,now),'');
  for(const changes of [{shop:other.id},{account:'8102'},{budget:0},{budget:'100'},{target:2.11},{name:' '},
    {budget:2.222},{products:[a,a]},{products:[]},{products:[Number(a)]},{products:[other.products[0].id]},
    {products:[store.products[5].id]},{profiles:[other.profiles[0].id]},{name:'a'.repeat(513)},{junk:1}])
    assert.ok(checkCampaign({...scoped,...changes},store,now),JSON.stringify(changes));
  assert.equal(checkCampaign({...scoped,name:'a'.repeat(512)},store,now),'');
  store.products=Array.from({length:401},(_,i)=>({id:String(i+1)}));
  const count=n=>store.products.slice(0,n).map(s=>s.id);
  const prior={...scoped,id:'1',revision:1,editable:true,detail:true,roiBidding:true};
  for(const [length,edit,pass] of [[50,false,true],[51,false,false],[400,true,true],[401,true,false]]){
    const item={...scoped,products:count(length),...(edit?{id:'1',revision:1}:{})};
    assert.equal(!checkCampaign(item,store,now,edit?prior:null),pass);
  }
});
test('187: start and end are local to each account, DST gaps, duplicated instants and invalid dates fail closed',()=>{
  const {row,stores:[store]}=setup();
  const timing=(start,end)=>checkCampaign({...row,start,end},store,now);
  assert.equal(timing('','2026-12-15T00:01'),'');
  assert.equal(timing('2026-12-17T23:00','2026-12-18T00:01'),'');
  assert.equal(timing('',''),'');
  for(const values of [['','2026-12-15T00:00'],['','2026-02-31T00:00'],['2026-12-17T23:00','2026-12-17T23:00'],
    ['2027-03-14T02:30',''],['','2027-11-07T01:30'],[null,''],['','2026-12-15 19:30']])
    assert.ok(timing(...values),JSON.stringify(values));
});
test('187: one whole-store plan per eligible shop, partial success, no invented metrics or historic spend',()=>{
  const {plans,s,stores,apply,view}=setup();
  const rows=stores.map(store=>({...newPlan(store,now),scope:'all'}));
  const command=key('multi',...rows);
  const before=advertisingReport(plans,{period:'14',account:''},now);
  const result=apply(command);
  assert.deepEqual(result.rows.map(r=>r.outcome),['changed','changed','changed','failed','changed']);
  assert.match(result.rows[3].reason,/所有商品/);
  assert.equal(plans.length,22);
  const after=advertisingReport(plans,{period:'14',account:''},now);
  assert.deepEqual(after.summary,before.summary);
  assert.ok(after.plans.slice(-4).every(p=>p.cost===null&&p.orders===null&&p.roi===null));
  const card=view(info({shop:'s5',account:'8103',id:result.rows[4].id,revision:1},range));
  assert.equal(card.materials.rows.length,0);
  assert.equal(card.materials.card.cost,null);
  assert.deepEqual(apply(command),result);
  assert.deepEqual(s.review({id:command.id}),result);
  const newAction=structuredClone(command);newAction.rows[0].budget=222;
  assert.throws(()=>apply(newAction),{status:409});
  assert.throws(()=>apply(key('multi',rows[0],rows[0])),{status:400});
  const items=Array.from({length:51},(_,i)=>({...rows[0],shop:'s'+(10+i)}));
  assert.throws(()=>apply(key('multi',...items)),{status:400});
  assert.equal(apply(key('multi',...items.slice(0,50))).rows.length,50);
  assert.equal(apply(key('multi',{...rows[0],profiles:[]})).rows[0].outcome,'failed');
  assert.equal(plans.length,22);
});
test('187: concurrent budget changes fence stale edits. Only editable fields are applied to this shop and plan',()=>{
  const {s,view,plans,apply}=setup();
  const entry=selectedPlan(view(info()).plan);
  const other=structuredClone(plans.find(p=>p.account==='8102'&&p.id===entry.id));
  const edited={...entry,name:'新的计划',end:'2026-12-24T23:42',products:entry.products.slice(0,1)};
  for(const changed of [{scope:'all'},{start:'2026-12-21T00:01'},{mode:'custom'},{profiles:[]},{products:[]},{shop:'s3'}]){
    assert.equal(apply(key('edit',{...edited,...changed})).rows[0].outcome,'failed');
  }
  mockAdChanges(plans).apply(key('budget',{account:scope.account,id:scope.id,revision:1,value:112.11}),now);
  assert.equal(apply(key('edit',edited)).rows[0].outcome,'failed');
  assert.throws(()=>view(info()),{status:409});
  const input={...edited,budget:112.11,revision:2};
  assert.equal(apply(key('edit',input)).rows[0].outcome,'changed');
  const actual=view(info({...scope,revision:3})).plan;
  assert.deepEqual(selectedPlan(actual),{...input,revision:3});
  assert.equal(apply(key('edit',{...selectedPlan(actual),end:''})).rows[0].outcome,'changed');
  assert.equal(view(info({...scope,revision:4})).plan.end,'');
  assert.deepEqual(plans.find(p=>p.account==='8102'&&p.id===entry.id),other);
  assert.throws(()=>s.read({account:scope.account},now),{status:400});
});

test('188: title and pasted links search the local catalog, including product matching and grant expiry',()=>{
  const {row,stores,apply,view}=setup(),store=stores[0];
  const [clip,second]=store.videos;
  const url='https://www.tiktok.com/'+clip.author+'/video/'+clip.id;
  assert.ok(matchesVideo(clip,'怎么选'));
  assert.ok(matchesVideo(clip,url+'?demo=1#ignored'));
  assert.ok(!matchesVideo(second,url));
  assert.ok(!matchesVideo(clip,url.replace('.com/','.com.invalid/')));
  assert.ok(!matchesVideo(clip,url.replace('www','user@www')));
  const manual={...row,mode:'custom',profiles:[],scope:'some',products:[clip.product],videos:[clip.id]};
  assert.equal(checkCampaign(manual,store,now),'');
  for(const id of [second.id,stores[1].videos[0].id,store.videos[7].id,store.videos[8].id,store.videos[10].id]){
    assert.equal(apply(key('create',{...manual,videos:[id]})).rows[0].outcome,'failed');
  }
  assert.deepEqual(videoReason(store.videos[8],[],now),'投放授权已过期');
  assert.equal(checkCampaign({...manual,videos:[]},store,now),'请手选 1～50 条视频。');
  const result=apply(key('create',manual)).rows[0];
  const input={...scope,id:result.id};
  const peek=view(info(input,range));
  assert.deepEqual(hermetic(peek.materials.rows),[[clip.id,'queued',null]]);
  assert.equal(apply(key('remove',{...input,videos:[clip.id]})).rows[0].outcome,'failed');
  function hermetic(items){return items.map(v=>[v.id,v.status,v.cost]);}
});
test('188: creator grant is local, scoped, expiring and independent from invitations',()=>{
  const {view,apply,row,stores}=setup();
  const command={shop:row.shop,account:row.account};
  for(const code of ['expired','wrongShop','noProduct','invited'])
    assert.equal(apply(key('authorize',{...command,code})).rows[0].outcome,'failed');
  assert.throws(()=>apply(key('authorize',{...command,code:'#not-an-example'})),{status:400});
  assert.equal(apply(key('authorize',{...command,account:'8102',code:'valid'})).rows[0].outcome,'failed');
  const video=stores[0].videos[7];
  const manual={...row,mode:'custom',profiles:[],videos:[video.id]};
  assert.equal(apply(key('create',manual)).rows[0].outcome,'failed');
  const grant=key('authorize',{...command,code:'valid'});
  const second=info({...scope,id:'11002',shop:'s2'},range);
  const otherBefore=view(second);
  assert.equal(view(info(scope,range)).materials.rows[7].status,'auth');
  assert.equal(apply(grant).rows[0].outcome,'changed');
  assert.equal(view(info(scope,range)).materials.rows[7].status,'queued');
  assert.deepEqual(view(second),otherBefore);
  assert.deepEqual(view({}).stores.map(s=>s.videos[7].authorized),[true,false,false,false,false]);
  assert.equal(apply(key('create',manual)).rows[0].outcome,'changed');
  assert.match(apply(key('create',manual),now+86400000).rows[0].reason,/过期/);
  assert.equal(setup().stores[0].videos[7].authorized,false);
});
test('189: costs, orders and ratios reflect the chosen window. Unknown values never become zeros',()=>{
  const {view}=setup();
  const full=view(info(scope,range)).materials.rows;
  const one=view(info(scope,{...range,start:range.end})).materials.rows;
  assert.ok(full[0].cost>one[0].cost);
  assert.equal(full[0].roi,full[0].revenue/full[0].cost);
  assert.ok(Number.isInteger(full[0].orders));
  assert.equal(full[7].orders,null);
  assert.equal(full[7].cost,null);
  assert.equal(full[7].roi,null);
  assert.deepEqual([...new Set(full.map(r=>creativeStates[r.status][0]))],['在投','没在投','要授权','已移除']);
  assert.ok(view(info({...scope,id:'11009'},range)).materials.rows.every(v=>v.cost===null&&v.orders===null&&v.roi===null));
  assert.throws(()=>view(info(scope,{start:range.end,end:range.start})),{status:400});
});
test('189: accepted, pending, removed and added are separate. Other plans, auth and product cards are untouched',()=>{
  const {view,apply,plans,s}=setup();
  const list=view(info(scope,range)).materials.rows;
  const ids=list.slice(0,2).map(v=>v.id);
  const move=(action,revision,videos=ids)=>key(action,{...scope,revision,videos});
  const minute=60000;
  for(const videos of [[ids[0],list[7].id],[list[9].id],['444']])assert.equal(apply(move('remove',1,videos)).rows[0].outcome,'failed');
  assert.throws(()=>apply(move('remove',1,[ids[0],ids[0]])),{status:400});
  assert.throws(()=>apply(move('remove',1,Array.from({length:401},(_,i)=>String(i)))),{status:400});
  const issue=move('remove',1);
  assert.equal(apply(issue).rows[0].outcome,'accepted');
  assert.equal(apply(issue).rows[0].count,2);
  assert.equal(apply(move('remove',2)).rows[0].outcome,'failed');
  const pending=view(info({...scope,revision:2},range),now+20*minute-1).materials.rows;
  assert.deepEqual(pending.map(v=>v.status),list.map(v=>v.status));
  assert.equal(pending[0].pending,'remove');
  s.settle(now+20*minute);
  assert.equal(view(info({...scope,revision:3},range),now+20*minute).materials.rows[0].status,'removed');
  assert.equal(apply(move('restore',3),now+20*minute).rows[0].outcome,'accepted');
  assert.equal(view(info({...scope,revision:5},range),now+40*minute).materials.rows[0].status,'queued');
  assert.ok(plans.slice(1).every(p=>p.revision===1));
});
test('187–189: malformed responses, duplicate operation IDs, off-scope receipts and late requests',()=>{
  const {row,apply,view,s,plans}=setup();
  const command=key('create',row);
  const result=apply(command);
  assert.throws(()=>readStudioResult({...result,rows:[{...result.rows[0],account:'999'}]},command.id,command));
  assert.throws(()=>readStudioResult({...result,rows:[]},command.id,command));
  const lost=key('create',row);
  assert.equal(s.review({id:lost.id}).state,'notApplied');
  assert.throws(()=>apply(lost),{status:409});
  assert.equal(plans.length,19);
  assert.throws(()=>readStudio({...view({}),stores:[null]},{}));
  const input=info(scope,range);
  const data=view(input);
  data.materials.rows[0].cost=-1;
  assert.throws(()=>readStudio(data,input));
  data.stores[0].videos[7].authorized=true;
  assert.ok(!view(input).stores[0].videos[7].authorized);
  assert.throws(()=>readStudio(view(input),info({...scope,shop:'s2'},range)));
});
