import test from 'node:test';
import assert from 'node:assert/strict';
import {infringementKey} from '../src/operations-infringement-result.js';
import {matchesTkCheck,tkCheckDisplay,tkCheckLookup,tkCheckScope,tkCheckScopeMarkup} from '../src/tk-infringement.js';

const now=Date.UTC(2026,11,16,16,1),day=86400000;
const context={origin:'https://seller.example.invalid',sellerId:'mock-shop',region:'TH'};
const account='first';
const products=Array.from({length:101},(_,index)=>({
  id:String(9007199254740993n+BigInt(index)),title:'商品 '+index,image:'https://images.example.invalid/'+index
}));
const data={titleInfringement:false,imageInfringement:true,titleChecked:true,imageChecked:true,
  titleReason:'',imageReason:'示例图形',infringementProbability:80,infringementProbabilityText:'80%'};
function entry(product,checkedAt=now){
  return {key:infringementKey({title:product.title,imageUrl:product.image,country:context.region},account),
    version:'2026-10-09-v2',info:data,checkedAt};
}
function example(){
  return {...context,account,current:new Map([[products[0].id,entry(products[0])]]),
    cache:new Map([[products[1].id,entry(products[1],now-day)],[products[0].id,entry(products[0],now-day)]])};
}

test('166 no selection includes all filtered TK pages, hidden selections do not broaden scope',()=>{
  const rows=products.map((p,i)=>i===96?{...p,image:''}:p);
  const all=tkCheckScope(rows,new Set());
  assert.equal(all.matched,101);
  assert.equal(all.targets.length,100);
  assert.equal(all.targets.at(-1).id,products[100].id);
  const selected=new Set([products[0].id,products[96].id,products[100].id]);
  assert.deepEqual(tkCheckScope(rows.slice(1),selected).targets,[products[100]]);
  assert.equal(tkCheckScope(rows.slice(2,10),selected).targets.length,0);
  assert.equal(tkCheckScope([],selected).targets.length,0);
  assert.match(tkCheckScopeMarkup(all,{loaded:101,total:105}),/已读取的 101 件.*缺主图的 1 件/);
  assert.equal(selected.size,3);
});

test('166 loaded history filters TK results but is not a successful check in this round',()=>{
  const state=example(),lookup=tkCheckLookup(context,state,now);
  const scope=tkCheckScope(products,new Set(),lookup);
  assert.equal(scope.cached,1);
  assert.equal(scope.checked,1);
  assert.deepEqual(scope.unchecked,products.slice(1));
  assert.equal(lookup.get(products[0]).result.checkedAt,now);
  assert.equal(lookup.get(products[1]).result.checkedAt,now-day);
  assert.match(tkCheckScopeMarkup(scope,{loaded:101,total:101}),/fieldset disabled.*type="radio" checked.*未检测的 100 件.*全部重新检测 101 件/s);
  assert.equal(tkCheckLookup(context,state,now+14*day).get(products[1]),null);
  assert.equal(tkCheckLookup(context,state,now+15*day).get(products[0]),null);
  assert.equal(tkCheckLookup(context,{...state,account:'other'},now).get(products[0]),null);
  for(const field of ['origin','sellerId','region']){
    assert.equal(tkCheckLookup({...context,[field]:'other'},state,now).get(products[0]),null);
  }
  for(const field of ['id','image','title']){
    assert.equal(lookup.get({...products[0],[field]:'changed'}),null);
  }
  const fake={...products[0],InfringementInfo:data,risk:true,penalty:true};
  assert.equal(tkCheckLookup(context,null,now).get(fake),null);
  assert.equal(tkCheckLookup(null,state,now).get(fake),null);
});

test('166 explicit receipt identity narrows the map index, while legacy image and title keys still work',()=>{
  const p=products[0],state=example(),lookup=tkCheckLookup(context,state,now);
  const stored={...entry(p),...context,productId:p.id,userScope:account};
  for(const delta of [{productId:products[1].id},{productId:Number(p.id)},{userScope:'other'},{sellerId:'different'}]){
    state.current.set(p.id,{...stored,...delta});
    state.cache.set(p.id,entry(p,now-day));
    assert.equal(lookup.get(p).current,false);
    state.cache.set(p.id,{...stored,...delta});
    assert.equal(lookup.get(p),null);
    state.current.set(p.id,stored);
    assert.equal(lookup.get(p).current,true);
  }
  state.current.set(p.id,entry(p));
  assert.equal(lookup.get(p).current,true);
});

test('166 TK inclusive probability threshold, unknown and safe results stay distinct',()=>{
  for(const minimum of [0,40,50,60,70,80,90]){
    for(const status of ['all','safe','infringed']){
      const unrestricted=status==='all'&&!minimum;
      assert.equal(matchesTkCheck(null,status,minimum),unrestricted);
      assert.equal(matchesTkCheck({...data,imageInfringement:false},status,minimum),unrestricted||status==='safe');
      for(const p of [0,39.9,40,49.9,50,60,70,79.99,80,90,100]){
        for(const title of [false,true]){
          const result={...data,titleInfringement:title,imageInfringement:!title,infringementProbability:p};
          assert.equal(matchesTkCheck(result,status,minimum),status!=='safe'&&p>=minimum);
        }
      }
    }
  }
});

test('166 risk thresholds, voided title, single component and Beijing date labels',()=>{
  const display=values=>tkCheckDisplay({...data,...values},now);
  for(const [p,level] of [[49.9,'low'],[50,'medium'],[79.99,'medium'],[80,'high']]){
    assert.equal(display({infringementProbability:p}).level,level);
  }
  assert.equal(display({checkedAt:now}).stamp,'');
  assert.equal(display({checkedAt:now-120000}).stamp,'12-16');
  assert.match(display({checkedAt:now-120000}).details.at(-1),/2026-12-16 23:59（北京时间）/);
  assert.equal(display({checkedAt:Date.UTC(2025,11,31,15,59)}).stamp,'2025-12-31');
  assert.equal(display({checkedAt:NaN}).stamp,'');
  for(const [key,kind] of [['titleChecked','主图'],['imageChecked','标题']]){
    assert.deepEqual(display({[key]:false,imageInfringement:false}).details,['只检测了'+kind]);
  }
  const snapshot=example();
  snapshot.current.get(products[0].id).info={...data,titleReason:' 标题含判罚库品牌词 示例',titleInfringement:true};
  const check=tkCheckLookup(context,snapshot,now).get(products[0]).result;
  const visible=tkCheckDisplay(check,now);
  assert.equal(visible.label,'高风险');
  assert.doesNotMatch(visible.details.join(' '),/80%|标题侵权|判罚库/);
  assert.match(visible.details.join(' '),/主图侵权.*标题需重新检测/);
  assert.ok(matchesTkCheck(check,'infringed',80));
});
