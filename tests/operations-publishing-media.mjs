import assert from 'node:assert/strict';

// Construct a four-second all-keyframe WebM from the browser's four
// opaque VP8 test pictures. This also works in headless, hidden tabs where
// MediaRecorder may only write a WebM header and never deliver a frame.
function testClip(images) {
  const u32=n=>{const b=Buffer.alloc(4);b.writeUInt32BE(n);return b;};
  const element=(id,...parts)=>{
    const body=Buffer.concat(parts.map(p=>typeof p==='string'?Buffer.from(p):p));
    assert.ok(body.length<0xfffffff);
    return Buffer.concat([Buffer.from(id,'hex'),u32(0x10000000+body.length),body]);
  };
  const uint=(id,n)=>element(id,u32(n));
  const frames=images.map(arr=>{
    const b=Buffer.from(arr);
    assert.equal(b.toString('ascii',8,12),'WEBP');
    for(let i=12;i+8<b.length;){
      const size=b.readUInt32LE(i+4);
      if(b.toString('ascii',i,i+4)==='VP8 ')return b.subarray(i+8,i+8+size);
      i+=8+size+(size%2);
    }
    assert.fail('Missing test VP8 image');
  });
  const header=element('1a45dfa3',uint('4286',1),uint('42f7',1),uint('42f2',4),uint('42f3',8),
    element('4282','webm'),uint('4287',2),uint('4285',2));
  const duration=Buffer.alloc(8);duration.writeDoubleBE(4000);
  const info=element('1549a966',uint('2ad7b1',1e6),element('4d80','fixture'),element('5741','fixture'),element('4489',duration));
  const track=element('1654ae6b',element('ae',uint('d7',1),uint('73c5',1),uint('83',1),element('86','V_VP8'),
    uint('23e383',100000000),element('e0',uint('b0',360),uint('ba',640))));
  const blocks=Array.from({length:40},(_,i)=>{
    const t=i*100;
    return element('a3',Buffer.from([0x81,t>>8,t&255,0x80]),frames[Math.floor(i/10)]);
  });
  return Buffer.concat([header,element('18538067',info,track,element('1f43b675',uint('e7',0),...blocks))]);
}

// Synthetic colour bars exercise actual browser video decoding and seeking.
// No external media, store data or user files are required.
export async function captureTestMedia(page) {
  const bytes=await page.evaluate(async()=>{
    const canvas=document.createElement('canvas');
    canvas.width=360;canvas.height=640;
    const g=canvas.getContext('2d',{alpha:false});
    const paint=(color,n)=>{
      g.fillStyle=color;g.fillRect(0,0,360,640);
      g.fillStyle='#ffffff';g.font='bold 38px sans-serif';g.fillText('星轨 · 模拟',48,170);
      g.font='bold 140px sans-serif';g.fillText('0'+n,80,360);
      g.fillRect(44,500,n*66,10);
    };
    const frames=[];
    for(const [i,shade] of ['#1666cc','#713faa','#087955','#c44c18'].entries()){
      paint(shade,i+1);
      const frame=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.86));
      frames.push([...new Uint8Array(await frame.arrayBuffer())]);
    }
    const picture=async(w,h)=>{
      canvas.width=w;canvas.height=h;
      g.fillStyle='#70348f';g.fillRect(0,0,w,h);g.fillStyle='#ffffff';g.font='bold 144px sans-serif';
      g.fillText('封面图',w*.32,h*.5);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      return [...new Uint8Array(await blob.arrayBuffer())];
    };
    return {frames,small:await picture(359,700),cover:await picture(1440,2560)};
  });
  return {
    video:{buffer:testClip(bytes.frames),name:'本机色卡.webm',mimeType:'video/webm'},
    small:{buffer:Buffer.from(bytes.small),name:'小.png',mimeType:'image/png'},
    cover:{buffer:Buffer.from(bytes.cover),name:'竖图.png',mimeType:'image/png'},
  };
}

export async function previewMedia({page,shot,fit,calls,publish}) {
  const at=sel=>page.locator(sel);
  const {video,small,cover}=await captureTestMedia(page);
  const source=at('.pub-editor [type=file][aria-label=上传视频]');
  const photo=at('.pub-editor [aria-label=上传封面图]');
  const wait=message=>at('[data-media-status]').filter({hasText:message}).waitFor({timeout:15000});
  const photoStatus=message=>at('.pub-cover-state').filter({hasText:message}).waitFor();
  const next=at('[data-next-video]');
  const control=mode=>at('[data-cover="'+mode+'"]');
  const dialog=at('dialog[open]');
  const beforeMedia=calls.length;
  const sends=()=>calls.slice(beforeMedia).filter(c=>c.startsWith('POST '+publish));
  const firstPixel=()=>at('[data-sample-cover] canvas').evaluate(c=>[...c.getContext('2d').getImageData(4,4,1,1).data]);
  await source.setInputFiles({name:'空文件.mp4',mimeType:'video/mp4',buffer:Buffer.alloc(0)});
  await wait('文件为空');
  await source.setInputFiles({name:'出错.webm',mimeType:'video/webm',buffer:Buffer.from('invalid')});
  await wait('无法播放');
  let release;
  const hold=new Promise(resolve=>{release=resolve;});
  const started=page.waitForRequest(req=>req.url().endsWith(publish+'video'),{timeout:15000});
  await page.route('**/api/v1/publishing/video',async route=>{
    await hold;
    await route.abort().catch(()=>{});
  },{times:1});
  await source.setInputFiles(video);
  await Promise.race([started,at('[data-media-status].pub-error').waitFor({timeout:16000}).then(async()=>{
    throw new Error(await at('[data-media-status]').innerText());
  })]);
  await at('[data-cancel-video]').click();
  release();
  await wait('已取消');
  assert.equal(await next.isVisible(),false);
  await page.route('**/api/v1/publishing/video',route=>route.fulfill({status:200,json:{sample:true,received:1,type:'video/webm'}}),{times:1});
  await source.setInputFiles(video);
  await wait('回执');
  assert.equal(await next.isVisible(),false);
  await at('[data-retry-video]').click();
  await wait('模拟传输完成');
  assert.equal(sends().filter(c=>c.endsWith('/video')).length,1);
  const initial=await firstPixel();
  const title=at('.pub-editor [aria-label=标题]'),topic=at('.pub-editor [aria-label=话题]');
  await at('[data-recent]').first().click();
  assert.equal(await at('[data-topic]').count(),1);
  assert.equal(await at('[data-recent]').count(),2);
  await at('[data-topic]').click();
  assert.equal(await at('[data-recent]').count(),3);
  await title.fill('星轨  #本机');
  await topic.fill('本机 #预览 #Review #review');
  await topic.press('Enter');
  assert.equal(await at('[data-topic]').count(),3);
  assert.equal(await at('[data-caption-preview]').innerText(),'星轨  #本机 #预览 #Review');
  await title.fill('长'.repeat(2200));
  await next.click();
  await at('.pub-editor [role=alert]').filter({hasText:'2200'}).waitFor();
  assert.equal(await dialog.count(),0);
  await title.fill('星轨模拟片段');
  await at('[data-topic]').last().click();
  await control('frame').click();
  await at('.pub-strip button').nth(7).waitFor();
  await at('.pub-strip button').nth(4).click();
  await at('[data-cover-caption]').filter({hasText:'视频第'}).waitFor();
  assert.notDeepEqual(await firstPixel(),initial);
  const slider=at('.pub-position input');
  await slider.focus();
  await slider.press('End');
  await at('[data-cover-caption]').filter({hasText:'视频第'}).waitFor();
  assert.equal(await slider.inputValue(),await slider.getAttribute('max'));
  const start=calls.length;
  for(const [theme,density,width] of [['dark','compact',320],['system','standard',768],['light','standard',1440]]){
    await at('#appearance [name=theme]').selectOption(theme);
    await at('#appearance [name=density]').selectOption(density);
    await page.setViewportSize({width,height:900});
    await fit();
    assert.equal(await title.inputValue(),'星轨模拟片段');
    assert.ok(await slider.isVisible());
  }
  assert.equal(calls.length,start);
  await shot('video-frames');
  await next.click();
  await dialog.waitFor();
  assert.ok((await dialog.innerText()).includes('@sample_orbit_th'));
  assert.equal(await at('[data-confirm-caption]').innerText(),'星轨模拟片段 #本机 #预览');
  assert.equal(await dialog.getByRole('button',{name:'确认发布',exact:true}).count(),0);
  assert.ok(await dialog.getByRole('button',{name:'确认模拟直发'}).isEnabled());
  await dialog.getByRole('button',{name:'返回修改'}).click();
  await dialog.waitFor({state:'detached'});
  assert.equal(await title.inputValue(),'星轨模拟片段');
  await control('first').click();
  assert.deepEqual(await firstPixel(),initial);
  await control('upload').click();
  await next.click();
  await at('.pub-editor [role=alert]').filter({hasText:'封面图'}).waitFor();
  await photo.setInputFiles(small);
  await photoStatus('360');
  await photo.setInputFiles(cover);
  await photoStatus('等比缩小');
  assert.equal(await at('[data-cover-caption]').innerText(),'上传的图片 · 1080 × 1920');
  await at('#appearance [name=theme]').selectOption('dark');
  await page.setViewportSize({width:390,height:850});
  await next.click();await dialog.waitFor();await fit();await shot('video-cover-confirm');
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'detached'});
  await source.setInputFiles({name:'错误.mov',mimeType:'video/quicktime',buffer:Buffer.from('no')});
  await wait('保留原视频');
  assert.equal(await at('[data-cover-caption]').innerText(),'上传的图片 · 1080 × 1920');
  await page.setViewportSize({width:1440,height:900});
  await source.setInputFiles({...video,name:'替换后.webm'});
  await wait('模拟传输完成');
  assert.ok((await at('[data-video-label]').innerText()).includes('替换后'));
  assert.equal(await at('[data-cover-caption]').innerText(),'视频第一帧');
  assert.equal(await title.inputValue(),'星轨模拟片段');
  assert.equal(sends().filter(c=>c.endsWith('/cover')).length,1);
  assert.equal(sends().filter(c=>c.endsWith('/video')).length,2);
}
