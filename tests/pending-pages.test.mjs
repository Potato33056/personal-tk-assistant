import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {renderPendingPage} from '../src/pending-pages.js';
const ui=JSON.parse(await fs.readFile(new URL('../src/original-ui.json',import.meta.url),'utf8'));
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const helpers={esc,btn:(label,action,attrs='')=>`<button ${action?`data-action="${action}" ${attrs}`:'disabled'}>${esc(label)}</button>`,
  fields:fields=>fields.map(field=>`<input disabled aria-label="${esc(field.label)}">`).join('')};

test('pending health pages distinguish missing data and preserve checkbox/sort/export control types',()=>{
  for(const id of ['violations','reviews']){
    const html=renderPendingPage(ui.pages[id],helpers);
    assert.match(html,/不代表真实统计或真实空列表/);
    assert.match(html,/<input type="checkbox" disabled>全选/);
    assert.match(html,/<button disabled>导出<\/button>/);
    assert.match(html,/<h2>筛选<\/h2>/);
    assert.doesNotMatch(html,/<button disabled>(筛选|全选)<\/button>/);
    assert.match(html,/选择一个店铺查看健康明细/);
    assert.doesNotMatch(html,/暂无已同步违规记录|近30天暂无1-2星差评/);
    assert.match(html,/尚未读取统计/);
  }
});

test('resources open six 星轨 modes and never navigate to a vendor, even with stale metadata',()=>{
  const html=renderPendingPage(ui.pages.resources,{...helpers,onOpenImageStudio:true});
  assert.deepEqual([...html.matchAll(/data-action="open-resource-studio" data-mode="([^"]+)"/g)].map(match=>match[1]),
    ['product-set','a-plus','style-copy','batch-set','six-grid','retouch']);
  assert.match(html,/data-nav="studio"/);
  assert.match(html,/尚未接入视频生成/);
  assert.doesNotMatch(html,/href=|<iframe|站斧浏览器|TK SOU|tksou\.com|zhanfubrowser\.com/);
  const url='https://retired.invalid/';
  const old={...ui.pages.resources,videoLinks:[{url}],imageWorkspaceUrl:url,imageOptions:ui.pages.resources.imageOptions.map(item=>({...item,url}))};
  assert.equal(renderPendingPage(old,{...helpers,onOpenImageStudio:true}),html);
  assert.doesNotMatch(renderPendingPage(old,helpers),/data-nav|data-action|href=/);
});

test('rankings without an active extension give instructions only',()=>{
  const rankings=renderPendingPage({...ui.pages.rankings,fallbackUrl:'https://retired.invalid/'},helpers);
  assert.match(rankings,/暂无可用的选品清单/);
  assert.doesNotMatch(rankings,/<iframe|token=|href=/);
  assert.equal(renderPendingPage({id:'other'},helpers),null);
});

test('packaged schema and rendered version history carry no retired website or service controls',async()=>{
  assert.equal(ui.brand,'星轨');
  assert.doesNotMatch(JSON.stringify(ui),/极光|91jiguang|requiresOriginalService|VIP线路|fallbackUrl|imageWorkspaceUrl|videoLinks/i);
  assert.doesNotMatch(JSON.stringify([ui.pages.rankings,ui.pages.resources]),/https?:/);
  const log=await fs.readFile(new URL('../CHANGELOG.md',import.meta.url),'utf8');
  assert.doesNotMatch(log,/极光|91jiguang|原作者/i);
});

test('retired sites have no navigation, message handlers or active runtime configuration',async()=>{
  for(const dir of ['src','operations-service']){
    const base=new URL('../'+dir+'/',import.meta.url);
    for(const file of await fs.readdir(base)){
      if(!/\.(?:css|html|m?js|json)$/.test(file)||file.startsWith('acceptance'))continue;
      const text=await fs.readFile(new URL(file,base),'utf8');
      // The address is still needed in the two guards for saved settings.
      const source=file==='operations-model.js'?text.replace("retired = '91jiguang.com'",''):
        file==='server.mjs'?text.replace(String.raw`/(^|\.)91jiguang\.com\.*$/i.test(url.hostname)`,''):text;
      assert.doesNotMatch(source,/极光|91jiguang|jg-embed|原作者|VIP线路/i,file);
    }
  }
});
