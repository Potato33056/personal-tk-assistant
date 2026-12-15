const sites=[['全球',100,20],['美国',-99,38],['英国',-3,53],['马来西亚',102,4],
  ['印尼',113,-3],['泰国',101,15],['越南',107,16]];
const notes=[
  ['多店总览','在一个页面查看每家店的健康、违规、评价和资金。筛选店铺或站点可缩小范围。','/tk','进入数据大盘'],
  ['店铺安全','从临期、严重违规和未回复差评进入明细。可申诉且 3 天内到期的记录会标红。','/tk/health','查看健康与评价'],
  ['保证金','美元、英镑和马币分别汇总。进入店铺查看应缴、冻结、可提、流水和退款记录。','/tk/deposits','查看保证金管理']
];
export function introduction() {
  return `<section class="ops-panel intro-feature">
    <div class="intro-text"><small>星轨 · TK运营中心</small><h3>查看店铺风险和保证金</h3>
      <div role="group" class="operations-controls web-shelf-tabs" aria-label="介绍主题">
        ${['总览','店铺安全','保证金'].map((s,i)=>`<button type="button" data-intro="${i}" aria-pressed="${!i}">${s}</button>`).join('')}</div>
      ${notes.map(([name,description,url,action],i)=>`<article ${i?'hidden':''}><h3>${name}</h3><p>${description}</p>
        <a href="${url}">${action} →</a></article>`).join('')}
      <div class="intro-example"><small>演示数据</small><b data-example></b></div>
    </div>
    <div class="intro-world"><svg viewBox="0 0 300 300" tabindex="0" aria-label="示例站点地球，按左右方向键旋转" role="img"></svg>
      <small>拖动或按方向键旋转 · 仅展示示例站点</small>
      <div class="operations-controls web-shelf-tabs" role="group" aria-label="选择示例站点">
        ${sites.map(([name],i)=>`<button type="button" data-site="${i}" aria-pressed="${!i}">${name}</button>`).join('')}</div>
    </div>
  </section><section class="ops-panel web-intro">
    <h3>从绑定店铺到查看待办</h3>
    <ol>
      <li><strong>登录星轨插件</strong><p>在各店铺的浏览器使用同一个星轨账号。首次使用请在「健康与评价」开启健康统计。</p></li>
      <li><strong>打开商家后台并确认绑定</strong><p>进入「扣分违规」或「差评管理」，选择「同步当前店铺」，核对店名和站点再确认。后续在商家后台使用插件时，符合条件的店铺会自动同步。</p></li>
      <li><strong>在网页查看最近一次同步</strong><p>刷新列表只读取已有记录。尚未更新的店铺保留上次结果，读取失败时请核对各项时间。</p></li>
    </ol>
    <div class="operations-controls"><a href="/tk/health">健康与评价</a>查看健康分、近 30 天差评和回复情况。</div>
    <div class="operations-controls"><a href="/tk/violations">违规记录</a>查看申诉截止时间、处罚和已有的处理建议。3 天内到期的可申诉记录标红。</div>
  </section>`;
}

export function mountGlobe(root) {
  const panel=root.querySelector('.intro-feature');
  const globe=panel.querySelector('svg');
  let lng=sites[0][1],lat=sites[0][2],start,topic=0,site=0;
  const rad=Math.PI/180;
  function project(lon,latitude) {
    const a=(lon-lng)*rad,b=latitude*rad,c=lat*rad;
    const z=Math.sin(b)*Math.sin(c)+Math.cos(b)*Math.cos(a)*Math.cos(c);
    if(z<0) return null;
    return [(150+134*Math.sin(a)*Math.cos(b)).toFixed(1),(150-134*(Math.sin(b)*Math.cos(c)-Math.cos(b)*Math.cos(a)*Math.sin(c))).toFixed(1)];
  }
  function curve(points) {
    let on=false;
    return points.map(([x,y])=>{
      const point=project(x,y);
      const next=point?(on?'L':'M')+point.join(','):'';
      on=!!point;
      return next;
    }).join('');
  }
  function draw() {
    lat=Math.min(80,Math.max(-80,lat));
    const angles=Array.from({length:121},(_,i)=>-180+i*3);
    const mesh=angles.filter(n=>n%30===0).map(a=>curve(angles.map(v=>[a,v/2]))+
      (Math.abs(a)<90?curve(angles.map(v=>[v,a])):'')).join(' ');
    const nodes=sites.slice(1).map(([name,x,y],i)=>{
      const point=project(x,y);
      if(!point) return '';
      return `<circle cx="${point[0]}" cy="${point[1]}" r="${i+1===site?6:3}" class="intro-node"><title>${name}</title></circle>`;
    });
    globe.innerHTML=`<circle cx="150" cy="150" r="134" class="intro-sphere"/><path d="${mesh}" class="intro-grid"/>${nodes.join('')}`;
    panel.querySelector('[data-example]').textContent=['在用 7 家 · 待处理违规 15 条 · 搁置 1 家','健康分 96.8 · 临期申诉 1 条 · 未回复差评 3 条',
      'USD 28,400 · GBP 6,200 · MYR 14,500'][topic];
  }
  panel.addEventListener('click',event=>{
    const b=event.target.closest('[data-intro],[data-site]');
    if(!b) return;
    for(const button of b.parentNode.querySelectorAll('button')) button.setAttribute('aria-pressed',String(button===b));
    if(b.hasAttribute('data-intro')) {
      topic=Number(b.dataset.intro);
      panel.querySelectorAll('article').forEach((a,i)=>a.hidden=i!==topic);
    } else {
      site=Number(b.dataset.site);
      [,lng,lat]=sites[site];
    }
    draw();
  });
  globe.addEventListener('pointerdown',e=>{
    globe.setPointerCapture(e.pointerId);
    start={x:e.clientX,y:e.clientY,lng,lat};
  });
  globe.addEventListener('pointermove',e=>{
    if(!start||!globe.hasPointerCapture(e.pointerId))return;
    lng=start.lng-(e.clientX-start.x)*.6;
    lat=start.lat+(e.clientY-start.y)*.6;
    draw();
  });
  globe.addEventListener('lostpointercapture',()=>{start=null;});
  globe.addEventListener('keydown',e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)) return;
    e.preventDefault();
    lng+=e.key==='ArrowRight'?12:e.key==='ArrowLeft'?-12:0;
    lat+=e.key==='ArrowUp'?10:e.key==='ArrowDown'?-10:0;
    draw();
  });
  draw();
}
