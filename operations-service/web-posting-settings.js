import {operationsEscape as e} from '../src/operations-ui.js';

const grants=[['comment','评论'],['duet','合拍'],['stitch','拼接']];
const option=(name,title,checked=false)=>`<label><input type="checkbox" data-allow="${name}" ${checked?'checked':''}>
  <span>${e(title)}</span></label>`;

export function mountPostSettings(root){
  root.innerHTML=`<details class="pub-post-options">
    <summary>更多设置<small data-option-summary></small></summary>
    <div role="group" aria-label="允许别人">
      <strong>允许别人</strong>
      <div class="pub-checks">${grants.map(([key,label])=>option(key,label,true)).join('')}</div>
      <small data-disabled-grants></small>
    </div>
    <div role="group" aria-label="发布声明">
      ${option('promotion','声明这条视频在推广商品或品牌')}
      <div class="pub-checks" data-promotion-target hidden>
        ${option('own','自己的商品或店铺')+option('paid','收了钱帮别人推广')}
      </div>
      <small data-choose-promotion hidden>请选择推广对象。声明推广不会自动关联商品。</small>
    </div>
    <div>
      ${option('ai','这条视频由 AI 生成')}
      <small data-ai-note>用 AI 制作的视频需要标注。发布后无法再更改该标记。</small>
    </div>
  </details>`;
  const at=s=>root.querySelector(s),check=key=>at('[data-allow="'+key+'"]');
  const group=at('[data-promotion-target]'),prompt=at('[data-choose-promotion]');
  const note=at('[data-ai-note]'),manual=note.textContent;
  let generated=false;
  const describe=()=>{
    const enabled=grants.flatMap(([key,label])=>check(key).checked&&!check(key).disabled?[label]:[]);
    const text=[enabled.length?'允许'+enabled.join('、'):'不允许评论、合拍、拼接'];
    if(check('promotion').checked){
      if(check('own').checked)text.push('推广自己的商品或店铺');
      if(check('paid').checked)text.push('收费推广');
    }
    if(generated||check('ai').checked)text.push('标注 AI 生成');
    return text.join(' · ');
  };
  const change=()=>{
    group.hidden=!check('promotion').checked;
    if(group.hidden)check('own').checked=check('paid').checked=false;
    prompt.hidden=group.hidden||check('own').checked||check('paid').checked;
    at('[data-option-summary]').textContent=describe();
  };
  root.addEventListener('change',change);
  change();
  return {
    ai:()=>generated||check('ai').checked,
    video(fixed){
      generated=fixed;
      check('ai').checked=generated;
      check('ai').disabled=generated;
      note.textContent=generated?'平台生成的视频在直发时固定标注 AI 生成。':manual;
      change();
    },
    account(profile){
      const blocked=[];
      for(const [key,label] of grants){
        const input=check(key);
        input.disabled=profile?.[key+'Disabled']===true;
        if(input.disabled)blocked.push(label);
      }
      const msg=at('[data-disabled-grants]');
      msg.textContent=blocked.length?'该模拟账号已关闭'+blocked.join('、')+'。':'';
      for(const [key] of grants){
        const input=check(key);
        if(input.disabled){
          if(!Object.hasOwn(input.dataset,'preferred'))input.dataset.preferred=String(input.checked);
          input.checked=false;
        }else if(Object.hasOwn(input.dataset,'preferred')){
          input.checked=input.dataset.preferred==='true';
          delete input.dataset.preferred;
        }
      }
      change();
    },
    read(){
      if(!prompt.hidden){
        at('details').open=true;
        check('own').focus();
        return null;
      }
      return describe();
    }
  };
}
