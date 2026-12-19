import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {currencies,priceText,yuanText,selectionRows,selectionReading,selectionSheet,selectionPage,selectionFilter,checkedFavorite,
  recentGrowth,whiteLabel} from '../operations-service/web-selection-model.js';
import {hasSelectionPath,selectionCategories} from '../operations-service/web-selection-tree.js';
import {categoryMenus} from '../operations-service/web-selection-menus.js';

const origin='http://127.0.0.1:18442',enabled={origin,selectionSamples:true};
const star={site:'TH',id:'demo-01',marked:true,revision:0};
const query='selection/list',write='selection/favorite';
const ui={key:'sales',descending:true,size:10,page:1};

for(const [mode,options] of [['no opt-in',{origin}],['no fixture',{...enabled,fixtureMode:false}],['non-loopback',{selectionSamples:true}]]){
  test('176: no sample routes or claims with '+mode,async t=>{
    const f=await fixture(t,{...options,selectionEmbed:true}),web=await f.website(),device=await f.device();
    assert.equal(Object.hasOwn((await f.request('overview',web)).data,'selectionSample'),false);
    await f.request(query,web,{site:'TH'},404);
    await f.request(write,web,star,404);
    await f.request('selection/sources',web,{site:'TH',id:'demo-01'},404);
    await f.request('device/selection/list',device,{site:'TH'},404);
    await f.request('device/selection/favorite',device,star,404);
    await f.request('device/selection/sources',device,{site:'TH',id:'demo-01'},404);
    assert.equal((await f.db.query("SELECT to_regclass('operations_sample_favorites') AS present")).rows[0].present,null);
  });
}
test('175–178: nine signed-in boards with explicit dual prices and separate website permissions',async t=>{
  const f=await fixture(t,enabled),web=await f.website(),device=await f.device();
  assert.equal((await f.request('overview',web)).data.selectionSample,true);
  assert.equal(Object.hasOwn((await f.request('device/overview',device)).data,'selectionSample'),false);
  for(const [route,input] of [[query,{site:'TH'}],[write,star]]){
    await f.request(route,{origin},input,401);
    await f.request(route,device,input,403);
    await f.request(route,{...web,origin:'https://example.invalid'},input,403);
    await f.request('device/'+route,device,input,404);
    await f.request(route,web,undefined,404);
  }
  const currency={US:'USD',JP:'JPY',TH:'THB',SG:'SGD',MY:'MYR',PH:'PHP',VN:'VND',MX:'MXN',GB:'GBP'};
  assert.deepEqual(currencies,currency);
  for(const [site,unit] of Object.entries(currency)){
    const {data}=await f.request(query,web,{site});
    const rows=selectionRows(data,site);
    assert.equal(rows.length,32);
    assert.equal(new Set(rows.map(p=>p.id)).size,32);
    for(const row of rows){
      assert.ok(priceText(row).startsWith(unit+' '));
      assert.equal(row.site,site);
      assert.equal(row.marked,false);
      if(row.category)assert.ok(hasSelectionPath(categoryMenus.get(site),row.category),site+' '+row.id);
    }
    assert.deepEqual(rows.filter(row=>!row.category).map(row=>row.id),['demo-16','demo-17','demo-18','demo-19'],site);
    const picker=selectionCategories(categoryMenus.get(site));
    picker.search('收纳盒');
    picker.select(picker.rows().find(r=>r.label==='收纳盒').key,true);
    const filtered=selectionPage(rows,{category:picker.filter()},ui);
    assert.deepEqual(filtered.items.map(r=>r.id).sort(),
      ['demo-01','demo-07','demo-09','demo-15','demo-23','demo-25','demo-31'],site);
    assert.equal(yuanText(rows[27].yuan),'—');
    assert.equal(yuanText(rows[0].yuan),'¥137');
    assert.equal(rows[26].growth,null);
    assert.equal(rows[11].growth,-3);
    const white=selectionPage(rows,{}, {...ui,size:20,white:true,key:'growth'});
    assert.equal(white.items[0].id,'demo-04');
    assert.ok(white.items.every((r,i)=>!i||r.growth<=white.items[i-1].growth));
    for(const [index,row] of rows.entries()){
      assert.equal(whiteLabel(row),![6,7,8,9,11,12,13,14,15,16,17,18,20,24,25,26].includes(index),row.id);
    }
    const both=selectionPage(rows,{}, {...ui,white:true,stock:true,key:'growth'});
    assert.deepEqual(both.items.map(r=>r.id),['demo-04','demo-01','demo-29','demo-22']);
  }
  for(const payload of [{},{site:['US']},{site:'toString'},{site:'GB',keyword:'a'},{site:'TH',category:'2.1.3'},{site:'th'}])
    await f.request(query,web,payload,400);
  for(const payload of [{marked:1},{revision:0.1},{revision:-1},{revision:2147483647},{site:'ZZ'},{id:'demo-01',price:2}])
    await f.request(write,web,{...star,...payload},400);
  await f.request(write,web,{...star,id:'demo-99'},404);
  f.advance(24*3600*1000);
  await f.request(write,web,star,401);
  await f.request(query,web,{site:'TH'},401);
});
test('176: only one writer wins and stale or cross-site favorites need a fresh read',async t=>{
  const f=await fixture(t,enabled),a=await f.website(),b=await f.website();
  const get=async site=>(await f.request(query,b,{site})).data.items[0];
  const replies=await Promise.all([a,b].map(web=>f.request(write,web,star,[200,409])));
  assert.deepEqual(replies.map(r=>r.status).sort(),[200,409]);
  const success=replies.find(r=>r.status===200).data;
  assert.deepEqual(checkedFavorite(success,star),{marked:true,revision:1});
  for(const invalid of [{site:'US'},{id:'demo-02'},{marked:false},{revision:3},{sample:false}])
    assert.throws(()=>checkedFavorite({...success,...invalid},star),/核对/);
  assert.equal((await get('US')).marked,false);
  assert.equal((await get('TH')).marked,true);
  await f.restart();
  assert.equal((await get('TH')).revision,1);
  await f.request(write,b,{...star,revision:1},409);
  await f.request(write,b,{...star,revision:0,marked:false},409);
  await f.request(write,a,{...star,revision:1,marked:false});
  assert.equal((await get('TH')).revision,2);
  await f.request(write,b,star,409);
  assert.equal((await get('TH')).marked,false);
});
test('176/177/179/181: retain usable items, skip duplicates and foreign rows and export only available values',async()=>{
  const row={site:'TH',id:'demo-01',title:'折叠收纳盒',shop:'模拟',category:null,illustration:null,price:5,yuan:0,
    sales:20,previous:10,rating:0,comments:0,exclusions:[],supply:null,quote:null,revision:0,marked:false};
  const result={site:'TH',sample:true,items:[row]};
  assert.equal(selectionRows(result,'TH')[0].growth,10);
  for(const patch of [{site:'GB'},{sample:1},{items:null}])
    assert.throws(()=>selectionRows({...result,...patch},'TH'),/不完整/);
  for(const patch of [{site:'GB'},{id:'demo-01?a'},{title:null},{price:-1},{sales:1.5}]){
    const page=selectionReading({...result,items:[row,row,{...row,id:'demo-02',...patch}]},'TH');
    assert.equal(page.skipped,2);
    assert.deepEqual(page.rows.map(r=>r.id),[row.id]);
  }
  for(const patch of [{illustration:30},{previous:'1'},{rating:6},{category:[]},
    {category:['家居收纳','保温杯']},{category:['园林工具','割草机']},{category:[0,'收纳盒']},
    {yuan:NaN},{comments:undefined},{exclusions:['not-known']},{supply:'unknown'},{marked:'yes'}]){
    const [saved]=selectionRows({...result,items:[{...row,...patch}]},'TH');
    assert.equal(saved[Object.keys(patch)[0]],null);
  }
  const csv=await selectionSheet([{...row,title:'=1+2',marked:null,quote:{count:3,medianTwice:453,profit:-51,marginBps:null}}],'TH').text();
  assert.match(csv,/"'=1\+2"/);
  assert.match(csv,/""\,"3","2.265","-0.51",""\r\n$/);
  assert.throws(()=>selectionSheet([row],'GB'),/不完整/);
});
test('176/177: inclusive price and volume, partial words, nulls last, page boundaries and no mutation',()=>{
  const rows=Array.from({length:32},(_,i)=>({sales:i,price:100.5+i,title:'Test '+i,shop:'模拟店 '+i,rating:i===0?null:i%5,marked:i===12}));
  const criteria=selectionFilter({keyword:'  TESt 1 ',shop:'店 1',minPrice:'112.50',maxPrice:'114.5',maxSales:'13'});
  const read=options=>selectionPage(rows,criteria,{...ui,...options}).items.map(r=>r.sales);
  assert.deepEqual(read({}),[13,12]);
  assert.deepEqual(read({descending:false}),[12,13]);
  assert.deepEqual(read({favorite:true}),[12]);
  const page=selectionPage(rows,{}, {...ui,size:20,page:7});
  assert.deepEqual([page.total,page.pages,page.index,page.items.length],[32,2,2,12]);
  const tail=selectionPage(rows,{}, {...ui,page:4});
  assert.deepEqual(tail.items.map(r=>r.sales),[1,0]);
  for(const descending of [true,false])
    assert.equal(selectionPage(rows,{}, {...ui,key:'rating',page:4,descending}).items.at(-1).rating,null);
  assert.equal(rows[0].sales,0);
  assert.equal(selectionPage([],{},ui).pages,1);
  for(const fields of [{minSales:'-1'},{minSales:'1.1'},{minPrice:'1e8'},{maxPrice:'NaN'},
    {maxSales:'9007199254740993'},{minPrice:'2.0',maxPrice:'1'},{minSales:'2',maxSales:'1'}])
    assert.throws(()=>selectionFilter(fields),err=>!!err.key);
});
test('176: reject partial, duplicate and ambiguous sample paths even across departments',()=>{
  const menu=[['甲',[['标签',['重复','重复','同名','唯一']]]],['乙',[['标签',['同名']]]]];
  const tree=selectionCategories(menu);
  tree.select('0',true);
  for(const value of [null,{},['标签'],['标签','同名'],['标签','重复'],['标签','唯一','额外'],['乙','唯一']]){
    assert.equal(hasSelectionPath(menu,value),false);
    assert.equal(tree.filter()(value),false);
  }
  assert.equal(hasSelectionPath(undefined,['标签','唯一']),false);
  assert.equal(hasSelectionPath(menu,['标签','唯一']),true);
  assert.equal(tree.filter()(['标签','唯一']),true);
  assert.equal(selectionCategories(menu).filter(),null);
});
test('176: Thai parent filters resolve by unambiguous path and freeze the applied selection',()=>{
  const c=selectionCategories();
  assert.equal(c.filter(),null);
  c.search('家居收纳');
  c.select(c.rows().find(n=>n.label==='家居收纳').key,true);
  const active=c.filter();
  c.clear();
  assert.equal(active(['家居收纳','收纳盒']),true);
  assert.equal(active(['家居收纳','收纳篮']),true);
  assert.equal(active(['饮具','收纳盒']),false);
  assert.equal(active(null),false);
  c.search('割草机');
  const same=c.rows().filter(n=>n.label==='割草机');
  assert.equal(same.length,2);
  c.select(same[0].key,true);
  assert.equal(c.filter()(['园林工具','割草机']),false);
});
test('178: only known clear screens, exact boundaries and positive adjacent deltas qualify',()=>{
  const row={title:'A',exclusions:[],sales:10,rating:0,previous:9};
  assert.equal(whiteLabel(row),true);
  assert.equal(whiteLabel({...row,rating:4.2,sales:3000}),true);
  assert.equal(recentGrowth({sales:0,previous:0}),0);
  assert.equal(recentGrowth({sales:42,previous:null}),null);
  for(const patch of [{title:'Shop Official Home'},{exclusions:null},{sales:3001},{sales:9,previous:8},{rating:4.19},
    {rating:null},{previous:10},{previous:11},{previous:null},...['brand','officialStore','ip','food','drug','powered',
      'liquidCosmetic'].map(k=>({exclusions:[k]}))])
    assert.equal(whiteLabel({...row,...patch}),false);
});
