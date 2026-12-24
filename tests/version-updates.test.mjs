import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {test} from 'node:test';
import {parseChangelog,readVersionUpdates,renderVersionUpdates} from '../src/version-updates.js';

test('the star changelog supplies all versions in file order, including older paragraphs without subtitles',async()=>{
  const markdown=await readFile(new URL('../CHANGELOG.md',import.meta.url),'utf8');
  const versionHeadings=[...markdown.matchAll(/^## (\d+(?:\.\d+){2,3})\b/gm)].map(match=>match[1]);
  const entries=parseChangelog(markdown);
  assert.deepEqual(entries.map(entry=>entry.version),versionHeadings);
  const {version}=JSON.parse(await readFile(new URL('../package.json',import.meta.url),'utf8'));
  const manifest=JSON.parse(await readFile(new URL('../src/manifest.json',import.meta.url),'utf8'));
  assert.equal(entries[0].version,manifest.version);
  assert.equal(entries[0].version,version.replace(/-dev\.(\d+)$/,'.$1'));
  assert.ok(!entries[0].notes.some(line=>line.startsWith('## ')));
  const previous=entries.find(entry=>entry.version==='0.2.115');
  assert.equal(previous.title,'希音跳转后自动回填入箱');
  assert.match(previous.notes[0],/后台按妙手账号合并核验/);
  assert.equal(entries.find(entry=>entry.version==='0.2.68').title,'');
  assert.match(entries.find(entry=>entry.version==='0.2.93').notes[0],/图库和录单草稿/);
});

test('updates load only the changelog next to the bundled app and preserve the abort signal',async()=>{
  const {signal}=new AbortController();
  const entries=await readVersionUpdates({signal,fetchImpl:async(url,options)=>{
    assert.equal(url.href,new URL('../src/CHANGELOG.md',import.meta.url).href);
    assert.equal(options.signal,signal);
    return new Response('## 1.2.3 星轨测试\r\n\r\n- 只显示本地内容。\r\n');
  }});
  assert.deepEqual(entries,[{version:'1.2.3',title:'星轨测试',notes:['只显示本地内容。']}]);
  await assert.rejects(readVersionUpdates({fetchImpl:async()=>new Response(null,{status:404})}),/读取星轨版本记录失败/);
});

test('version entries render as text with no navigation and keep the current version visible',()=>{
  const items=parseChangelog('## 1.2.3 星轨测试\n- [说明](notes/check.md) 与 `<img src="example">`\n## 1.2.2\n旧格式说明');
  const html=renderVersionUpdates({version:'1.2.2',items});
  assert.match(html,/星轨 v1\.2\.2/);
  assert.match(html,/说明 与 &lt;img/);
  assert.match(html,/v1\.2\.2 <span class="pill">当前/);
  assert.match(html,/旧格式说明/);
  assert.doesNotMatch(html,/<a\b|<img\b|notes\/check\.md/);
  assert.match(renderVersionUpdates({loading:true}),/正在读取星轨版本记录/);
  assert.match(renderVersionUpdates({}),/暂无版本记录/);
});
