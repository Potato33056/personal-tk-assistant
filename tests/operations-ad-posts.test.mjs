import assert from 'node:assert/strict';
import test from 'node:test';
import {randomUUID} from 'node:crypto';
import {checkLinks,checkCampaign,newPlan,readStudio,readStudioResult,selectedPlan} from '../operations-service/web-ad-studio-model.js';
import {historyRows} from '../operations-service/web-ad-posts.js';
import {createAdStudio} from '../operations-service/advertising-studio.mjs';
import {mockAdChanges} from '../operations-service/advertising-changes.mjs';
import {readAdjustments} from '../operations-service/web-ad-batch-model.js';
import {initialCampaigns} from '../operations-service/advertising-samples.mjs';
import {publicationDirectory,publicationHistory} from '../operations-service/advertising-posts.mjs';
import {readView,pageUrl} from '../operations-service/web-filters.js';

const profiles=['sample-orbit-us','sample-orbit-th','sample-garden'].map(key=>({key,username:key.replaceAll('-','_'),displayName:'相同昵称'}));
const time=Date.UTC(2026,11,15,10);
const posts=publicationDirectory(profiles);
const command=(action,row)=>({action,rows:[row],id:randomUUID()});
const catalog=()=>{
  const plans=initialCampaigns(time),changes=mockAdChanges(plans);
  const studio=createAdStudio(plans,time,posts,changes.recordStudio);
  const view=input=>readStudio(studio.read(input,time),input);
  const apply=input=>readStudioResult(studio.apply(input,time),input.id,input);
  const {stores}=view({});
  const [s1,s2,s3,s4,s5]=stores;
  const link={product:s1.products[0].id,video:s1.white[0].id};
  const row={...newPlan(s1,time),mode:'custom',profiles:[],links:[link]};
  return {plans,view,apply,s1,s2,s3,s4,s5,link,row,changes};
};
test('202: published direct links use existing video permission, bound advertiser, and a known store owner',()=>{
  const history=publicationHistory(posts);
  const rows=historyRows(history,profiles);
  const masked={...history.rows[0],author:null,disconnected:true,eligible:false};
  const parse=value=>historyRows({sample:true,rows:[value]},profiles)[0];
  assert.equal(parse(masked).profile.displayName,'已断开的模拟账号');
  assert.equal(parse(masked).link,null);
  for(const patch of [{author:history.rows[0].author},{eligible:true},{owner:'unknown'}])
    assert.throws(()=>parse({...masked,...patch}));
  assert.equal(rows.length,9);
  assert.deepEqual(rows.filter(r=>r.link).map(r=>r.r.key),[0,1,6,7,8].map(i=>'sample-post-'+i));
  assert.ok(rows[0].link.endsWith('?hang='+rows[0].r.id));
  assert.equal(rows[2].r.status,'published');assert.equal(rows[2].link,null);
  for(const r of rows.slice(3,6))assert.equal(r.link,null);
  for(const mode of ['inbox','direct']){
    const changed={...history.rows[0],mode,status:mode==='inbox'?'published':'sending'};
    assert.equal(historyRows({sample:true,rows:[changed]},profiles)[0].link,null);
  }
  assert.equal(publicationDirectory(profiles.map(p=>({...p,reconnect:true}))).length,0);
  assert.equal(publicationDirectory(profiles.map(p=>({...p,username:'wrong'}))).some(r=>r.stores.length),false);
  assert.throws(()=>historyRows(history,[profiles[1]]));
  assert.throws(()=>historyRows({...history,rows:[history.rows[0],history.rows[0]]},profiles));
  assert.throws(()=>historyRows({sample:true,rows:[{...history.rows[0],id:1}]},profiles));
});
test('202: routing never truncates or silently redirects a post to another advertiser',()=>{
  const id='780000000000000001',path=pageUrl('ads',{hang:id});
  const read=s=>readView(new URL(s,'http://localhost'));
  assert.equal(read(path).hang,id);
  for(const url of [path+'&hang='+id,path+'&advertiser=8101','/tk/ads?hang=','/tk/ads?hang=123',path+'a'])assert.equal(read(url).hang,'invalid');
  assert.equal(pageUrl('ads/publish',{hang:id}),'/tk/ads/publish');
});
test('202: reject wrong store, unlinked account, product exclusions, duplicate videos and more than 50 picks',()=>{
  const {s1,s2,s3,s4,s5,link,row,apply,plans}=catalog();
  assert.equal(s1.white.length,2);assert.equal(s3.white.length,0);assert.equal(s4.white.length,3);
  assert.equal(checkCampaign(row,s1,time),'');
  assert.ok(checkLinks([{...link,product:s2.products[0].id}],s1,[]));
  assert.ok(checkLinks([link],s1,[s1.products[1].id]));
  assert.ok(checkLinks([{product:s5.products[0].id,video:s5.white.at(-1).id}],s5,[]));
  assert.ok(checkLinks([{...link,product:s1.products[5].id}],s1,[]));
  assert.ok(checkLinks([link,{...link,product:s1.products[1].id}],s1,[]));
  assert.ok(checkLinks([link],s1,[],[link.video]));
  assert.ok(checkLinks([link],s1,[],Array.from({length:50},(_,i)=>String(i))));
  assert.equal(checkLinks([link],s1,[],Array.from({length:49},(_,i)=>String(i))),'');
  for(const overrides of [{account:'8102'},{mode:'auto'},{links:[{...link,video:s4.white[0].id}]},
    {links:[{...link,video:posts[2].id}]},{links:[{...link,extra:1}]}]){
    assert.equal(apply(command('create',{...row,...overrides})).rows[0].outcome,'failed');
  }
  const unpaired=createAdStudio(plans,time);
  assert.equal(unpaired.apply(command('create',row),time).rows[0].outcome,'failed');
  assert.equal(plans.length,18);
});
test('202: explicit creation records the product and video only in the selected plan, no invented spend',()=>{
  const {row,view,apply,s1,plans}=catalog();
  const request=command('create',{...row,videos:[s1.videos[0].id]});
  const result=apply(request).rows[0];
  assert.equal(result.outcome,'changed');
  assert.equal(apply(request).rows[0].id,result.id);
  assert.equal(plans.length,19);
  const input={id:result.id,revision:1,account:row.account,shop:row.shop,range:{start:'2026-12-14',end:'2026-12-15'}};
  const {plan,materials}=view(input);
  assert.deepEqual(plan.links,row.links);
  assert.deepEqual(materials.rows.map(v=>v.id),[s1.videos[0].id,row.links[0].video]);
  assert.ok(materials.rows.every(v=>v.cost===null&&v.roi===null));
  assert.equal(apply(command('edit',{...selectedPlan(plan),links:[],name:'另一个'})).rows[0].outcome,'failed');
});

test('202: existing automatic plan only accepts eligible linked videos, once each. Other accounts and metrics are isolated',()=>{
  const {view,apply,link,s1,changes}=catalog();
  const row={account:'8101',id:'11001',shop:'s1',revision:1,links:[link]};
  const range={start:'2026-12-14',end:'2026-12-15'};
  const info={account:row.account,shop:row.shop,id:row.id,revision:row.revision,range};
  const second={...info,shop:'s3',account:'8102'};
  const before=view(second);
  for(const mismatch of [{account:'8102'},{id:'11006'},{revision:2},{links:[{...link,product:s1.products[4].id}]}])
    assert.equal(apply(command('attach',{...row,...mismatch})).rows[0].outcome,'failed');
  const task=command('attach',row);
  assert.equal(apply(task).rows[0].outcome,'changed');
  assert.equal(apply(task).rows[0].count,1);
  assert.equal(apply(command('attach',{...row,revision:2})).rows[0].outcome,'failed');
  const item=view({...info,revision:2}).materials.rows.at(-1);
  assert.deepEqual([item.attached,item.id,item.status,item.cost],[link.product,link.video,'queued',null]);
  assert.deepEqual(view(second),before);
  const query={account:row.account,before:0};
  const result=changes.history(query,new Set([row.account]));
  const {rows}=readAdjustments(result,query,[{id:row.account,currency:'USD'}]);
  assert.equal(rows.filter(r=>r.outcome==='changed').length,1);
  assert.deepEqual(rows.slice(0,2).map(r=>[r.before,r.after]),[
    ['已挂商品 1 条','已挂商品 1 条'],['已挂商品 0 条','已挂商品 1 条']]);
  assert.ok(!JSON.stringify(rows).includes(link.video));
});
