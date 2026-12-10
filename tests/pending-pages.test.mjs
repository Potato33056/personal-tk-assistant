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

test('the resources page retains all six local image workflows with no vendor or partner links',()=>{
  const html=renderPendingPage(ui.pages.resources,helpers);
  assert.deepEqual([...html.matchAll(/data-action="open-resource-studio" data-mode="([^"]+)"/g)].map(match=>match[1]),
    ['product-set','a-plus','style-copy','batch-set','six-grid','retouch']);
  assert.doesNotMatch(html,/<a\b|<iframe|https?:|站斧浏览器|TK SOU|网站创作/);
});

test('the rankings placeholder provides no external navigation',()=>{
  const rankings=renderPendingPage(ui.pages.rankings,helpers);
  assert.match(rankings,/销量榜单暂未接入/);
  assert.doesNotMatch(rankings,/<a\b|<iframe|https?:/);
  assert.equal(renderPendingPage({id:'other'},helpers),null);
});
