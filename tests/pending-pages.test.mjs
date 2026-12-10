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

test('the resources page removes the two partner links and preserves the original tool entries',()=>{
  const html=renderPendingPage(ui.pages.resources,{...helpers,onOpenImageStudio:true});
  assert.deepEqual([...html.matchAll(/data-action="open-resource-studio" data-mode="([^"]+)"/g)].map(match=>match[1]),
    ['product-set','a-plus','style-copy','batch-set','six-grid','retouch']);
  const links=[...html.matchAll(/href="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(links,[...ui.pages.resources.videoLinks.map(item=>item.url),ui.pages.resources.imageWorkspaceUrl,
    ...ui.pages.resources.imageOptions.map(item=>item.url)]);
  assert.equal(links.length,10);
  assert.doesNotMatch(html,/站斧浏览器|TK SOU|tksou\.com|zhanfubrowser\.com/);
});

test('the rankings placeholder preserves its original browser fallback',()=>{
  const rankings=renderPendingPage(ui.pages.rankings,helpers);
  assert.match(rankings,/href="https:\/\/vi\.91jiguang\.com\/tiktok-selection" target="_blank" rel="noopener noreferrer">点击跳转查看/);
  assert.doesNotMatch(rankings,/<iframe|token=/);
  assert.equal(renderPendingPage({id:'other'},helpers),null);
});
