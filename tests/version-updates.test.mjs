import test from 'node:test';
import assert from 'node:assert/strict';
import {readOriginalVersions,sortOriginalVersions,renderOriginalVersions,ORIGINAL_VERSION_URLS,VERSION_LOG_TYPES} from '../src/version-updates.js';
import {readSourceReference,sourceOnly} from './source-reference.mjs';

test('version list accepts the three original envelopes and sorts numeric versions',()=>{
  const versions=[{version:'3.2.2'},{version:'3.10.0'},{version:'3.2.12'}];
  for(const data of [versions,{list:versions},{data:versions}]){
    for(const payload of [data,{code:0,data}])assert.deepEqual(sortOriginalVersions(payload).map(item=>item.version),['3.10.0','3.2.12','3.2.2']);
  }
  assert.throws(()=>sortOriginalVersions({code:1,data:{list:versions}}),/未返回版本数据/);
  assert.deepEqual(versions.map(item=>item.version),['3.2.2','3.10.0','3.2.12']);
});
test('public source endpoint is GET without author credentials and uses its configured fallback',async()=>{
  const calls=[];
  const result=await readOriginalVersions({fetchImpl:async(url,init)=>{
    calls.push({url,init});if(calls.length===1)throw new Error('fixture offline');
    return new Response(JSON.stringify({list:[{version:'3.2.2',logs:[]}]}));
  }});
  assert.deepEqual(calls.map(call=>call.url),ORIGINAL_VERSION_URLS);
  assert.ok(calls.every(({init})=>init.method==='GET'&&init.credentials==='omit'&&init.headers===undefined&&init.body===undefined));
  assert.equal(result[0].version,'3.2.2');
});
test('public updates preserve loading/error/empty and escape remote content, with only real badges',()=>{
  assert.match(renderOriginalVersions({loading:true}),/加载中/);
  assert.match(renderOriginalVersions({error:'fixture unavailable'}),/role="alert">fixture unavailable/);
  const empty=renderOriginalVersions({version:'0.2.37'});assert.match(empty,/暂无版本信息/);assert.doesNotMatch(empty,/<span class="pill">最新/);
  const html=renderOriginalVersions({version:'0.2.37',items:[{version:'3.2.7',date:'2026-01-01',highlight:'<img src=x>',logs:[{type:'feature',content:'<script>x</script>'},{type:'breaking',content:'重要'}]}]});
  assert.match(html,/当前个人版 v0.2.37/);assert.match(html,/>最新<\/span>/);assert.doesNotMatch(html,/>当前<\/span>/);
  assert.ok(html.includes('&lt;script&gt;x&lt;/script&gt;'));assert.ok(html.includes('&lt;img src=x&gt;'));assert.doesNotMatch(html,/<select|data-filter/);
  assert.deepEqual(Object.values(VERSION_LOG_TYPES),['新功能','修复','优化','性能','重要']);
});
test('original API request is explicitly public and original component has the same envelope and label rules',sourceOnly,()=>{
  const api=readSourceReference('project/api/api__background__aeUlp.js');
  const fragment=api.match(/_0x4d4e97 = async \(\) =>[\s\S]*?(?=\n\s*_0x2acf7e =)/)?.[0];
  assert.match(fragment, /\/api\/plugin\/version-list/);assert.match(fragment,/method: "GET"/);assert.doesNotMatch(fragment,/authorization|token|JWT|headers/);
  const owner=readSourceReference('modules/d651eb65228b7a63ab50.js');
  for(const label of Object.values(VERSION_LOG_TYPES))assert.ok(owner.includes('label: "'+label+'"'));
  assert.match(owner,/Array\.isArray\(_0x3c7d3b\.data\)/);assert.match(owner,/_0x3c7d3b\.data\.list/);assert.match(owner,/_0x3c7d3b\.data\.data/);
});
