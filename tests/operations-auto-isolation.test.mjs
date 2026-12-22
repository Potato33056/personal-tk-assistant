import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate} from 'node:timers/promises';
import {createAutoSync,autoStatusKey} from '../src/operations-auto-sync.js';
import {operationsShopKey} from '../src/operations-model.js';

const a={sellerId:'9007199254740993234',bindingKey:'9007199254740994123SG',name:'甲',region:'SG',origin:'https://seller-sg.tiktok.com'};
const b={...a,sellerId:'9007199254740993245',bindingKey:'9007199254740994234SG',name:'乙'};
const account={origin:'https://operations.invalid',username:'one',credential:'first-device'};
const now=()=>Date.UTC(2026,11,15);

// Hold the first merchant read or service reply until a second event has entered the same worker.
function fixture(delay='read'){
  const started=Promise.withResolvers(),release=Promise.withResolvers();
  const memory={},status={},events=[];
  const store=data=>({
    get:async key=>structuredClone(key===null?data:{[key]:data[key]}),
    set:async patch=>Object.assign(data,structuredClone(patch)),
    remove:async key=>{delete data[key];}
  });
  let current=account,allowed=true,documentId,sequence=0;
  const hold=async step=>{
    if(sequence===1&&step===delay){started.resolve();await release.promise;}
  };
  const chrome={
    alarms:{get:async()=>undefined,create:async()=>{},clear:async()=>true},
    permissions:{contains:async()=>allowed},
    storage:{local:store(memory),session:store(status)},
    scripting:{executeScript:async()=>[{frameId:0,documentId,result:null}]}
  };
  const sync=createAutoSync({chrome,now,storedSession:async()=>current,checkReceipt:async()=>{},
    request:async(connection,route,body)=>{
      events.push({route,user:connection.username,...body});
      if(route==='auto/start'){
        sequence++;
        if(delay==='denied'){
          await hold('denied');
          throw Object.assign(new Error('expired'),{status:401});
        }
        return {autoId:'task'+sequence,expiresAt:now()+60000,
          healthEnabled:false,productEnabled:false,metricVersion:1,metricSequence:sequence,
          financeVersion:1,metricDue:['deposit','statement']};
      }
      if(route==='auto/finish')return {released:true};
      if(route==='summary/status')return {groups:null};
      if(route==='summary/finish'){await hold('reply');return {saved:true};}
      throw new Error('Unexpected '+route);
    },
    readMetric:async({shop},group)=>{
      await hold('read');
      return group==='deposit'?{deposit_balance:shop===a?'12.34':'56.78'}:
        {funds:{statement:{currency:'USD',settled_amount:'80.0000',adjustment_amount:'5.0000',paid_amount:'0.0000',unsettled_amount:'20.0000'}}};
    }
  });
  const visit=(shop,id)=>{
    documentId=id;
    const check=async()=>{if(documentId!==id)throw Object.assign(new Error('changed'),{scopeChanged:true});};
    return sync.scan(current,{bound:{shop,tabId:1,documentId:id,url:shop.origin+'/home',assertPage:check,assertCurrent:check}});
  };
  const old=visit(a,'a1');
  return {old,visit,started:started.promise,release:release.resolve,memory,status,
    calls:route=>events.filter(event=>event.route===route),
    login:()=>{sync.cancel();current={...account,username:'two',credential:'second-device'};},
    permit:value=>{allowed=value;}};
}

test('a late merchant read cannot follow a same-origin seller switch into the next reservation',async()=>{
  const f=fixture();
  await f.started;
  const next=f.visit(b,'b1');
  f.release();
  await Promise.all([f.old,next]);
  const writes=f.calls('summary/finish');
  assert.deepEqual(writes.map(w=>[w.key,w.autoId,w.group]),['deposit','funds'].map(group=>[operationsShopKey(b),'task2',group]));
  assert.equal(writes[0].value.deposit_balance,'56.78');
  assert.deepEqual(f.calls('auto/finish').map(x=>x.autoId),['task1','task2']);
  assert.equal(f.calls('summary/status').length,0);
});

test('A to B to A while the first read is pending resumes on the new document without another click',async()=>{
  const f=fixture();
  await f.started;
  const away=f.visit(b,'b1'),back=f.visit(a,'a2'),latest=f.visit(a,'a3'),duplicate=f.visit(a,'a3');
  await setImmediate();
  f.release();
  await Promise.all([f.old,away,back,latest,duplicate]);
  assert.deepEqual(f.calls('auto/start').map(x=>x.shop.name),['甲','甲']);
  assert.deepEqual(f.calls('summary/finish').map(x=>[x.autoId,x.group]),[['task2','deposit'],['task2','funds']]);
  assert.deepEqual(f.memory,{});
});

test('a duplicate on a valid page shares one reservation and one set of writes',async()=>{
  const f=fixture();
  await f.started;
  const duplicate=f.visit(a,'a1');
  await setImmediate();
  f.release();
  await Promise.all([f.old,duplicate]);
  assert.equal(f.calls('auto/start').length,1);
  assert.deepEqual(f.calls('summary/finish').map(x=>x.group),['deposit','funds']);
});

test('a new document does not retry a rejected device credential',async()=>{
  const f=fixture('denied');
  await f.started;
  const next=f.visit(a,'a2');
  await setImmediate();
  f.release();
  await Promise.all([f.old,next]);
  assert.equal(f.calls('auto/start').length,1);
  assert.equal(f.calls('summary/finish').length,0);
});

test('a lost account cannot submit the next group or reuse an old receipt after a delayed upload reply',async()=>{
  const f=fixture('reply');
  await f.started;
  f.login();
  const next=f.visit(a,'a1');
  f.release();
  await Promise.all([f.old,next]);
  assert.deepEqual(f.calls('summary/finish').map(x=>[x.user,x.group]),[['one','deposit'],['two','deposit'],['two','funds']]);
  assert.deepEqual(f.calls('auto/finish').map(x=>[x.user,x.autoId]),[['one','task1'],['two','task2']]);
  assert.equal(f.calls('summary/status').length,0);
  assert.equal(f.status[autoStatusKey].account,JSON.stringify([account.origin,'two']));
  assert.deepEqual(Object.values(f.memory),[{sequence:1,group:'deposit'}]);
});

test('permission loss blocks writes and subsequent scans until restored',async()=>{
  const f=fixture();
  await f.started;
  f.permit(false);
  f.release();
  await f.old;
  assert.deepEqual(await f.visit(a,'a1'),{skipped:'permission'});
  assert.equal(f.calls('summary/finish').length,0);
  assert.equal(f.calls('auto/start').length,1);
  f.permit(true);
  await f.visit(a,'a1');
  assert.deepEqual(f.calls('summary/finish').map(x=>x.group),['deposit','funds']);
  assert.deepEqual(f.memory,{});
});
