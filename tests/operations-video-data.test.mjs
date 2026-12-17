import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from '../operations-service/acceptance-fixture.mjs';
import {unzip} from './operations-video-zip.mjs';
import {allowedProfiles,readVideoBatch,recentLimit,orderVideos,videoTotals} from '../operations-service/web-video-data.js';
import {videoWorkbook} from '../operations-service/web-video-workbook.js';

const profiles=['th','us','restricted'].map((key,i)=>({
  key,revision:0,username:'demo_'+key,displayName:'同名号',statsReconnect:i===2,followers:100,likes:200,videos:2
}));
const first={owner:'th',key:'01',caption:'=1 + <b>&🍋\u0000',createdAt:Date.UTC(2026,11,16,16),durationSec:14,
  views:0,likes:0,comments:0,shares:null,shareUrl:'https://example.invalid/th',cover:0};
const second={...first,owner:'us',caption:'@user',views:20,shares:0,shareUrl:'',cover:null};
const input={sample:true,version:'th-0.us-0',account:'all',offset:0,entries:[first,second],done:true,total:2,reports:[]};
const read=(obj={})=>readVideoBatch(null,{...input,...obj},profiles,'all');

test('201: only the opted-in, authenticated website can read any sample videos',async t=>{
  const f=await fixture(t,{origin:'http://127.0.0.1',publishSamples:true});
  const web=await f.website();
  const items=(account='all',offset=0,status=200,headers=web)=>f.request('publishing/videos',headers,{account,offset},status);
  await items('all',0,401,{origin:web.origin});
  await items('all',0,403,{...web,origin:'https://example.invalid'});
  await items('all',0,403,await f.device());
  for(const key of ['sample-garden','sample-travel','fake'])await items(key,0,403);
  for(const offset of [-1,'0',1.5,null])await items('all',offset,400);
  await f.request('publishing/videos',web,{account:'all',offset:0,owner:'other'},400);
  await items('all',44,409);
  const {data:{accounts}}=await f.request('publishing/accounts',web);
  const collect=async key=>{
    let state;
    do{
      const {data}=await items(key,state?.entries.length||0);
      state=readVideoBatch(state,data,accounts,key);
    }while(!state.done);
    return state;
  };
  const all=await collect('all'),th=await collect('sample-orbit-th'),us=await collect('sample-orbit-us');
  assert.equal(all.entries.length,43);
  assert.equal(th.entries.length,32);
  assert.equal(us.entries.length,11);
  assert.deepEqual(all.entries,orderVideos([...th.entries,...us.entries]));
  assert.equal(all.totals.views,20620);
  assert.equal(all.totals.recentLikes,1453);
  assert.equal((await collect('sample-food')).totals.views,null);
  f.advance(86400000);
  await items('all',0,401);
});
test('194/201/206: an earlier roster cannot supply totals after another window disconnects or re-connects a profile',async t=>{
  const f=await fixture(t,{origin:'http://127.0.0.1',publishSamples:true});
  const a=await f.website(),b=await f.website();
  const profiles=async()=>(await f.request('publishing/accounts',a)).data;
  const page=async(account='all',offset=0)=>(await f.request('publishing/videos',a,{account,offset})).data;
  const {accounts:old}=await profiles();
  const {key,revision}=old.find(r=>r.key==='sample-orbit-th');
  const before=readVideoBatch(null,await page(),old,'all');
  const single=await page('sample-orbit-us');
  await f.request('publishing/connection',b,{action:'disconnect',key,revision});
  const first=await page(),current=await profiles();
  assert.throws(()=>readVideoBatch(null,first,old,'all'),{status:409});
  const remaining=readVideoBatch(null,first,current.accounts,'all');
  assert.equal(remaining.totals.followers,850);
  assert.equal(remaining.totals.videos,11);
  assert.equal(remaining.totals.views,8320);
  assert.equal(remaining.entries.length,11);
  assert.deepEqual(readVideoBatch(null,await page('sample-orbit-us'),old,'sample-orbit-us'),
    readVideoBatch(null,single,old,'sample-orbit-us'));
  const choice=current.available.find(r=>r.key===key);
  await f.request('publishing/connection',b,{action:'connect',key,revision:choice.revision});
  const renewed=await page(),next=await page('all',16);
  assert.throws(()=>readVideoBatch(null,renewed,old,'all'),{status:409});
  assert.throws(()=>readVideoBatch(before,next,old,'all'),{status:409});
  const latest=(await profiles()).accounts;
  assert.throws(()=>readVideoBatch(before,next,latest,'all'),{status:409});
  assert.equal(readVideoBatch(null,renewed,latest,'all').totals.followers,4450);
});
test('201: no sample data route on a normal local service',async t=>{
  const f=await fixture(t,{origin:'http://127.0.0.1',fixtureMode:false,publishSamples:true});
  const web=await f.website();
  await f.request('publishing/videos',web,{account:'all',offset:0},404);
});
test('201: aggregate exactly the visible accounts and reporting windows, preserve absent and zero',()=>{
  assert.equal(allowedProfiles(profiles,'all').length,2);
  assert.deepEqual(allowedProfiles([...profiles,{key:'unconfirmed'}],'unconfirmed'),[]);
  assert.equal(read().totals.views,null);
  assert.deepEqual(read().entries.map(x=>x.accountName),['@demo_th','@demo_us']);
  const report={days:7,views:10,likes:1,comments:0,shares:0};
  const recent=videoTotals(profiles.slice(0,2),[{...report,key:'th'},{...report,key:'us',days:6,likes:null}]);
  assert.equal(recent.days,7);
  assert.equal(recent.views,20);
  assert.equal(recent.recentLikes,null);
  assert.equal(recent.shares,0);
  assert.equal(recent.likes,400);
  assert.equal(videoTotals([{...profiles[0],followers:null}],[]).followers,null);
});
test('201: stale, duplicate, stalled and cross-account pages cannot complete a batch',()=>{
  const before=read({done:false,entries:[first]});
  const next={...input,offset:1,entries:[second]};
  const append=(obj={})=>readVideoBatch(before,{...next,...obj},profiles,'all');
  assert.deepEqual(append(),read());
  for(const props of [{sample:false},{offset:0},{account:'th'},{version:'b'},{done:false},{total:1},{entries:[first]},
    {done:false,entries:[]},{reports:[{key:'th'}]},{entries:[{...second,owner:'restricted'}]}])assert.throws(()=>append(props));
  for(const row of [{owner:'other'},{createdAt:0},{cover:-1},{views:'5'},{shares:undefined},{comments:2.5},{durationSec:-1}])
    assert.throws(()=>read({entries:[{...first,...row},second]}));
  assert.throws(()=>readVideoBatch(null,{...input,account:'th'},profiles,'th'));
  const entries=Array.from({length:recentLimit},(_,i)=>({...first,key:''+i}));
  assert.equal(read({entries,total:recentLimit}).total,2000);
  entries.push({...first,key:'past-limit'});
  assert.throws(()=>read({entries,total:recentLimit+1}));
});
test('201: missing counts sort after genuine zero in both directions, without mutating input',()=>{
  const items=[first,second,{...first,key:'different',shares:2}];
  for(const dir of ['desc','asc'])assert.equal(orderVideos(items,'shares',dir).at(-1),first);
  assert.deepEqual(orderVideos(items,'views'),[second,first,items[2]]);
  assert.equal(items[0],first);
});

test('201: XLSX preserves row order, PNG placement, blank measures, integers and literal captions',async()=>{
  const state=read();
  const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aRNEAAAAASUVORK5CYII=','base64');
  const blob=await videoWorkbook(state,orderVideos(state.entries,'views'),async()=>png);
  assert.equal(blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  const files=unzip(Buffer.from(await blob.arrayBuffer()));
  const sheet=files.get('xl/worksheets/sheet1.xml').toString();
  assert.equal(sheet.match(/<c /g).length,30);
  assert.match(sheet,/autoFilter ref="A1:J3"/);
  assert.match(sheet,/@demo_us.*?@demo_th/);
  assert.match(sheet,/2026-12-17 00:00:00/);
  assert.match(sheet,/=1 \+ &lt;b&gt;&amp;🍋<\/t>/);
  assert.match(sheet,/<c r="E3" s="\d"><v>0<\/v>/);
  assert.match(sheet,/<c r="H3" s="\d"\/>/);
  assert.doesNotMatch(sheet,/<f[ >]|hyperlink/);
  assert.deepEqual(files.get('xl/media/preview1.png'),png);
  assert.equal(files.has('xl/media/preview2.png'),false);
  assert.match(files.get('xl/drawings/drawing1.xml').toString(),/<xdr:col>9<\/xdr:col>.*<xdr:row>2<\/xdr:row>/);
  assert.match(files.get('xl/drawings/_rels/drawing1.xml.rels').toString(),/\.\.\/media\/preview1.png/);
  const missing=await videoWorkbook(state,state.entries,async()=>new Uint8Array([1]));
  const entries=unzip(Buffer.from(await missing.arrayBuffer()));
  assert.ok(![...entries.keys()].some(p=>/drawing|media/.test(p)));
  assert.doesNotMatch(entries.get('xl/worksheets/sheet1.xml').toString(),/drawing/);
});
test('201: incomplete, mixed-account, duplicate and canceled exports do not produce a workbook',async()=>{
  const state=read();
  const [one,two]=state.entries;
  await assert.rejects(videoWorkbook({...state,done:false},[one,two]));
  await assert.rejects(videoWorkbook(state,[one,one]));
  await assert.rejects(videoWorkbook(state,[one,{...two,owner:'unrelated'}]));
  const stop=new AbortController();
  await assert.rejects(videoWorkbook(state,[one,two],async()=>stop.abort(),stop.signal),{name:'AbortError'});
});
