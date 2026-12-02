import test from 'node:test';
import assert from 'node:assert/strict';
import {createErpPanelBinding} from '../src/erp-panel-binding.js';

test('ERP drawer registration pins its actual frame and both browser documents across worker restarts',async()=>{
  const panel=crypto.randomUUID(), proof=crypto.randomUUID(), storage={};
  const scope={platform:'duohong',epoch:3,scopeKey:'orderV6',url:'https://fx.obrase.com/hpiApp/web-shell/home2.html#/orderV6'};
  const sender={frameId:8,documentId:'iframe-1',url:'chrome-extension://demo/app.html?panel='+panel,tab:{id:24}};
  let connected=true, topId='top-1';
  const api={
    storage:{session:{get:async key=>({[key]:storage[key]}),set:async values=>Object.assign(storage,values),remove:async key=>delete storage[key]}},
    scripting:{executeScript:async()=>[{documentId:topId,result:scope.url}]},
    tabs:{sendMessage:async(tabId,message,target)=>({
      ok:connected&&tabId===24&&target.documentId===topId&&message.panel===panel&&message.epoch===scope.epoch&&
        (!Object.hasOwn(message,'proof')||message.proof===proof)
    })}
  };
  const open=()=>createErpPanelBinding(api,async()=>({...scope})), binding=open();
  assert.equal(await binding.attach(sender,{panel,proof:'wrong'}),false);
  assert.equal(await binding.attach(sender,{panel,proof}),true);
  assert.equal((await open().check(sender,'duohong')).topId,'top-1');
  for(const changed of [{documentId:'other-frame-document'},{frameId:9},{url:'chrome-extension://demo/app.html'},{tab:{id:25}}])
    await assert.rejects(()=>binding.check({...sender,...changed},'duohong'));
  await assert.rejects(()=>binding.check(sender,'miaoshou'));
  connected=false;await assert.rejects(()=>binding.check(sender));connected=true;
  topId='top-reloaded';await assert.rejects(()=>binding.check(sender));topId='top-1';
  scope.epoch++;await assert.rejects(()=>binding.check(sender));
  await binding.clear(24);
  assert.equal(Object.keys(storage).length,0);
});
