import assert from 'node:assert/strict';
import {join} from 'node:path';
import {readFile} from 'node:fs/promises';
import {unzip} from './operations-video-zip.mjs';

// Compare browser-downloaded rows against the page, across every page and
// including the missing thumbnail. Check the relationship, not just the count.
async function verifyDownload(page,path,expected) {
  const entries=unzip(await readFile(path));
  const text=path=>entries.get(path).toString();
  const {records,anchors}=await page.evaluate(([sheet,draw,rels])=>{
    const parse=xml=>{
      const doc=new DOMParser().parseFromString(xml,'application/xml');
      if(doc.querySelector('parsererror'))throw Error('invalid XML');
      return doc;
    };
    const rows=[...parse(sheet).getElementsByTagName('row')];
    const records=rows.slice(1).map(r=>[...r.children].map(c=>c.textContent));
    const links=new Map([...parse(rels).documentElement.children].map(e=>[e.getAttribute('Id'),e.getAttribute('Target')]));
    const anchors=[...parse(draw).documentElement.children].map(a=>{
      const part=name=>a.getElementsByTagNameNS('*',name)[0];
      return [Number(part('row').textContent)-1,Number(part('col').textContent),
        links.get(part('blip').getAttribute('r:embed'))];
    });
    return {records,anchors};
  },[text('xl/worksheets/sheet1.xml'),text('xl/drawings/drawing1.xml'),text('xl/drawings/_rels/drawing1.xml.rels')]);
  assert.equal(records.length,expected.length);
  assert.equal(anchors.length,expected.filter(v=>v.png).length);
  const targets=new Map(anchors.map(([row,col,link])=>[row,[col,link]]));
  assert.equal(targets.size,anchors.length);
  for(const [i,v] of expected.entries()){
    const [account,caption,time,duration,...remaining]=records[i];
    assert.equal(account,v.user);
    assert.equal(caption,v.caption);
    assert.equal(time.slice(0,16),v.time);
    assert.equal(duration,String(v.duration));
    assert.deepEqual(remaining.slice(0,4),v.metrics);
    assert.ok(remaining[4].startsWith('https://media.example.invalid/'+v.user.slice(1)+'/'));
    if(!v.png){assert.equal(targets.has(i),false);assert.equal(remaining[5],'—');continue;}
    const [col,link]=targets.get(i);
    assert.equal(col,9);
    assert.ok(link.startsWith('../media/'));
    const bytes=entries.get('xl/'+link.slice(3));
    assert.ok(bytes.equals(Buffer.from(v.png,'base64')),'cover row '+(i+2));
  }
}
async function visible(rows){
  return rows.evaluateAll(list=>list.map(row=>{
    const [cover,user,time,...counts]=row.cells;
    const [m,s]=cover.querySelector('small').innerText.split(':').map(Number);
    const text=cover.querySelector('.pub-video-cell > span:last-child').firstChild.textContent;
    return {user:user.innerText,caption:text==='（没写文案）'?'':text,time:time.innerText,duration:m*60+s,
      metrics:counts.map(c=>c.innerText.replace(/[,—]/g,'')),
      png:cover.querySelector('canvas')?.toDataURL().split(',')[1]};
  }));
}

export async function previewData({page,shot,fit,calls,tab,directory,hook}) {
  const at=s=>page.locator(s);
  const picker=at('.pub-video-list select'),download=at('[data-video-export]');
  const status=text=>at('.pub-video-list [role=status]').filter({hasText:text}).waitFor();
  const rows=at('[data-video-results] tbody tr'),totals=at('.pub-video-cards strong');
  const sort=key=>at('[data-table=videos][data-sort="'+key+'"]');
  const pick=async(key,text)=>{await picker.selectOption(key);await status(text);};
  const save=async (file,expected)=>{
    const [result]=await Promise.all([page.waitForEvent('download',{timeout:10000}),download.click()])
      .catch(async err=>{err.message+=' · '+await at('.pub-video-list [role=status]').textContent();throw err;});
    assert.match(result.suggestedFilename(),/^TikTok视频数据-\d{4}-\d{2}-\d{2}\.xlsx$/);
    await result.saveAs(join(directory,file+'.xlsx'));
    await verifyDownload(page,join(directory,file+'.xlsx'),expected);
  };
  await tab('accounts');
  await at('[data-account-stats=sample-orbit-us]').click();
  await status('已读 11 条');
  assert.equal(await picker.inputValue(),'sample-orbit-us');
  assert.equal(await rows.count(),11);
  assert.equal(await rows.filter({hasText:'@sample_orbit_th'}).count(),0);
  assert.equal(await at('[data-video-cover] canvas').count(),10);
  assert.equal(await at('[data-video-cover]').nth(1).textContent(),'—');
  assert.deepEqual(await totals.allTextContents(),['850','2,420','11','8,320']);
  await save('stats-single',await visible(rows));
  await status('已生成 11 条');
  const n=calls.length;
  await pick('sample-garden','尚无可查看');
  assert.equal(await rows.count(),0);
  assert.equal(calls.length,n);
  assert.ok(await download.isDisabled());
  await pick('sample-food','还没有公开');
  assert.deepEqual(await totals.allTextContents(),['0','0','0','—']);
  assert.ok(await download.isDisabled());

  // A late reply from the all-accounts view cannot populate another selection.
  const {promise,resolve}=Promise.withResolvers();
  let paused=false;
  hook(async input=>{if(input.account==='all'&&input.offset===16){paused=true;await promise;}});
  try{
    await pick('all','已读 16 条');
    assert.ok(await download.isDisabled());
    await pick('sample-orbit-us','已读 11 条');
    assert.ok(paused);
  }finally{resolve();}
  hook((input,reply)=>{if(input.offset===16)reply.status=503;});
  await pick('sample-orbit-th','未能读完');
  assert.equal(await rows.count(),16);
  assert.equal(await rows.filter({hasText:'@sample_orbit_us'}).count(),0);
  assert.ok(await download.isDisabled());
  hook();
  await at('[data-reload-videos]').click();
  await status('已读 32 条');
  assert.ok(await download.isEnabled());

  await pick('all','已读 43 条');
  assert.equal(await rows.count(),20);
  assert.match(await at('.pub-video-notes').textContent(),/需要重新连接/);
  assert.deepEqual(await totals.allTextContents(),['4,450','18,948','43','20,620']);
  assert.match(await at('.pub-video-cards').textContent(),/点赞 1,453 · 评论 90/);
  assert.match(await at('.pub-video-cards').textContent(),/近 7 天新增 69/);
  assert.match(await rows.first().innerText(),/2026-12-12 13:30/);
  const start=calls.length;
  for(const [theme,density] of [['light','standard'],['dark','compact'],['system','standard']]){
    await at('#appearance [name=theme]').selectOption(theme);
    await at('#appearance [name=density]').selectOption(density);
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:840});
      await fit();
      if(width===1440&&theme==='light')await shot('video-stats');
      if(width===320&&theme==='dark')await shot('video-stats-small');
    }
  }
  for(const [i,key] of ['createdAt','views','likes','comments','shares'].entries()){
    if(i)await sort(key).click();
    assert.match(await sort(key).getAttribute('aria-label'),/当前降序/);
    await sort(key).click();
    assert.match(await sort(key).getAttribute('aria-label'),/当前升序/);
    assert.match(await rows.first().locator('td').nth(i+2).innerText(),i?/^0$/:/^2026-11-11/);
  }
  await sort('views').click();
  const expected=await visible(rows);
  for(let i=0;i<2;i++){
    await at('[data-video-page="1"]').click();
    expected.push(...await visible(rows));
  }
  assert.equal(await rows.count(),3);
  assert.equal(await rows.last().locator('td').nth(3).innerText(),'0');
  await shot('video-stats-last');
  assert.equal(calls.length,start);
  await save('stats',expected);
  await status('已生成 43 条');

  // If the account set changes just as the file is ready, discard the file.
  const downloads=[];
  const track=d=>downloads.push(d);
  page.on('download',track);
  hook((input,reply)=>{reply.status=403;});
  await download.click();
  await status('可见数据已发生变化');
  assert.ok(await download.isDisabled());
  assert.equal(await rows.count(),0);
  assert.deepEqual(downloads,[]);
  for(const change of ['lastPage','report','scope']){
    hook();
    await at('[data-reload-videos]').click();
    await status('已读 43 条');
    let intercepted=false;
    hook((input,reply)=>{
      if(input.offset!==(change==='lastPage'?32:0))return;
      const data=JSON.parse(reply.body);
      if(change==='lastPage')data.entries.at(-1).views++;
      if(change==='report')data.reports[0].views++;
      if(change==='scope')data.version+='-changed';
      reply.body=JSON.stringify(data);
      intercepted=true;
    });
    await download.click();
    await status('可见数据已发生变化');
    assert.ok(intercepted);
    assert.equal(await rows.count(),0);
    assert.equal(await totals.count(),0);
    assert.ok(await picker.isDisabled());
    assert.ok(await download.isDisabled());
    assert.deepEqual(downloads,[]);
  }
  page.off('download',track);
  hook();
  await at('[data-reload-videos]').click();
  await status('已读 43 条');
}

// Read from a separate tab while the operator disconnects the original
// selection. Re-fetching must not expand a single account to all accounts.
export async function watchSelectedAccount(context,base){
  const viewer=await context.newPage();
  const at=s=>viewer.locator(s);
  const status=text=>at('.pub-video-list [role=status]').filter({hasText:text}).waitFor();
  const select=at('.pub-video-list select'),downloads=[];
  viewer.on('download',d=>downloads.push(d));
  await viewer.goto(base+'?tab=data');
  await select.selectOption('sample-orbit-th');
  await status('已读 32 条');
  return async()=>{
    try{
      await at('[data-video-export]').click();
      await status('可见数据已发生变化');
      await at('[data-reload-videos]').click();
      await status('原先选择的账号已断开');
      assert.equal(await select.inputValue(),'');
      assert.equal(await at('.pub-video-list option[value=sample-orbit-th]').count(),0);
      assert.equal(await at('.pub-video-cards strong,[data-video-results] tr').count(),0);
      assert.ok(await at('[data-video-export]').isDisabled());
      await select.selectOption('sample-orbit-us');
      await status('已读 11 条');
      assert.deepEqual(await at('.pub-video-cards strong').allTextContents(),['850','2,420','11','8,320']);
      assert.ok(await at('[data-video-export]').isEnabled());
      assert.deepEqual(downloads,[]);
    }finally{await viewer.close();}
  };
}
