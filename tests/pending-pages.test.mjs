import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {renderPendingPage} from '../src/pending-pages.js';
const ui=JSON.parse(await fs.readFile(new URL('../src/original-ui.json',import.meta.url),'utf8'));
const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;');
const helpers={esc,btn:label=>`<button disabled>${esc(label)}</button>`,fields:fields=>fields.map(field=>`<input disabled aria-label="${esc(field.label)}">`).join(''),version:'0.2.34'};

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

test('resource links preserve all original paths, partner query and safe new-tab attributes',()=>{
  const html=renderPendingPage(ui.pages.resources,helpers);
  for(const path of ['/video-generator','/video-studio','/video-to-prompt','/image-studio/product-set','/image-studio/a-plus','/image-studio/style-copy','/image-studio/batch-set','/image-studio/six-grid','/image-studio/retouch'])assert.ok(html.includes('https://vi.91jiguang.com'+path));
  assert.match(html,/https:\/\/www.zhanfubrowser.com\/register\?code=8588/);
  assert.match(html,/https:\/\/www.tksou.com/);
  assert.equal((html.match(/target="_blank" rel="noopener noreferrer"/g)||[]).length,12);
  assert.doesNotMatch(html,/iframe|fetch\(|全部已上线/);
});

test('pending rankings and updates do not fabricate remote state or author version records',()=>{
  const rankings=renderPendingPage(ui.pages.rankings,helpers);
  assert.match(rankings,/销量榜单在当前浏览器加载失败/);
  assert.match(rankings,/href="https:\/\/vi\.91jiguang\.com\/tiktok-selection" target="_blank" rel="noopener noreferrer">点击跳转查看/);
  assert.doesNotMatch(rankings,/<iframe|token=/);
  const updates=renderPendingPage(ui.pages.updates,helpers);
  assert.match(updates,/当前个人版 v0.2.34/);
  assert.match(updates,/新功能 · 修复 · 优化 · 性能 · 重要/);
  assert.match(updates,/尚未读取版本信息/);
  assert.equal(renderPendingPage({id:'other'},helpers),null);
});
