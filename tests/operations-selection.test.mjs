import assert from 'node:assert/strict';
import test from 'node:test';
import {selectionMarkup, mountSelection} from '../operations-service/web-selection.js';

test('登录后选品仅呈现九个单选站点，默认泰国，筛选开关全关', () => {
  const html = selectionMarkup();
  assert.match(html, /按国家和类目筛选 TikTok 爆品，一键匹配国内货源。/);
  assert.match(html, /需要对应国家网络，点击商品标题可查看详情采集。/);
  const radios = [...html.matchAll(/<input type="radio" name="country" value="([A-Z]{2})"( checked)?>\s*<span>(\S+) <b>\1<\/b>/g)];
  assert.deepEqual(radios.map(([,code,,label])=>[code,label]), [
    ['US','美国'],['JP','日本'],['TH','泰国'],['SG','新加坡'],['MY','马来'],
    ['PH','菲律宾'],['VN','越南'],['MX','墨西哥'],['GB','英国']
  ]);
  assert.deepEqual(radios.filter(match=>match[2]).map(match=>match[1]), ['TH']);
  assert.deepEqual([...html.matchAll(/<input type="checkbox" role="switch" name="\w+">([^<]+)/g)].map(m=>m[1]),
    ['我的收藏','潜力白牌','国内有货']);
  assert.deepEqual([...html.matchAll(/<label>([^<>]+)<(?:input|button) /g)].map(m=>m[1]),
    ['商品标题关键词','店铺名称','选择类目','最低价','最高价','最低销量','最高销量']);
  assert.match(html, /<button type="button" name="category"[^>]+aria-haspopup="dialog">/);
  assert.match(html, /type="submit"[^>]*>查询/);
  assert.match(html, /type="reset">重置/);
});

test('选品保留空表和独立总数，不套用演示店、收费额度或伪造返回值', () => {
  const html = selectionMarkup();
  assert.match(html, /选品榜待接入/);
  assert.match(html, /<input type="checkbox" disabled aria-label="全选商品">/);
  assert.match(html, /data-selection-export disabled[^>]*>导出数据/);
  assert.match(html, /<tbody><\/tbody>/);
  assert.match(html, /暂无数据/);
  assert.match(html, /<span>共 — 条<\/span>/);
  assert.match(html, /<select name="pageSize"[^>]*><option value="10" selected>10 条\/页<\/option><option value="20">20 条\/页<\/option><\/select>/);
  assert.match(html, /data-selection-sort="growth" disabled[^>]*>近期涨量<span aria-hidden="true">↓<\/span>/);
  assert.doesNotMatch(html, /演示|赠送|充值|余额|data-ops-filter-form|data-sort=|<iframe|<img| action=/);
  assert.match(html, /href="https:\/\/vi\.91jiguang\.com\/tk\/selection" target="_blank" rel="noopener noreferrer"/);
  const headers = [...html.matchAll(/<th scope="col"[^>]*>([\s\S]*?)<\/th>/g)];
  assert.deepEqual(headers.map(([,h])=>h.replace(/<[^>]+>|[↕↓\s]/g,'')),
    ['','商品信息','国内同款','售价','销量','近期涨量','评分','评论','收藏']);
  assert.deepEqual(headers.filter(([h])=>h.includes('aria-sort=')).map(([h])=>h.match(/aria-sort="(\w+)"[\s\S]+data-selection-sort="(\w+)"/).slice(1)),
    [['descending','sales']]);
});

function labels() {
  return [...selectionMarkup().matchAll(/name="categoryLabel" value="([^"]+)">\1<\/label>/g)]
    .map(match=>match[1].replaceAll('&amp;','&'));
}

test('泰国只列已见一级标签，不生成平台类目 ID', () => {
  assert.deepEqual(labels(), [
    '家居用品','厨房用品','家纺布艺','家电','女装与女士内衣','穆斯林时尚','鞋靴','美妆个护','手机与数码',
    '电脑办公','宠物用品','母婴用品','运动与户外','玩具和爱好','家具','五金工具','家装建材','汽车与摩托车',
    '时尚配件','保健','图书&杂志&音频','儿童时尚','男装与男士内衣','箱包','收藏品','珠宝与衍生品'
  ]);
});

function fixture() {
  const form = new EventTarget();
  const status = {textContent:''};
  const menu = new EventTarget();
  const summary = {textContent:''};
  const trigger = {querySelector:()=>summary,focus:()=>{trigger.focused=true;}};
  const search = Object.assign(new EventTarget(),{value:'',focus:()=>{search.focused=true;}});
  const empty = {hidden:true};
  const choices = labels().map(value=>{
    const label = {hidden:false};
    return {value,checked:false,closest:()=>label};
  });
  menu.matches = ()=>menu.open;
  menu.hidePopover = ()=>{menu.open=false;};
  menu.querySelector = selector=>({'[data-selection-category-search]':search,'[data-selection-category-empty]':empty,'.selection-options':{}})[selector];
  menu.querySelectorAll = selector=>selector==='[name=categoryLabel]' ? choices : [];
  const buttons = [...selectionMarkup().matchAll(/data-selection-sort="(\w+)"/g)].map(([,key])=>{
    const button = new EventTarget();
    const heading = {
      sort: key==='sales' ? 'descending' : null,
      getAttribute:()=>heading.sort,
      setAttribute:(_,value)=>{heading.sort=value;},
      removeAttribute:()=>{heading.sort=null;}
    };
    return Object.assign(button,{dataset:{selectionSort:key},closest:()=>heading,querySelector:()=>({})});
  });
  form.matches = selector=>selector==='[data-selection-form]';
  form.querySelector = selector=>({'[data-selection-status]':status,'[name=category]':trigger,'[data-selection-categories]':menu})[selector];
  form.querySelectorAll = selector=>selector==='[data-selection-sort]:enabled' ? buttons.filter(b=>b.dataset.selectionSort!=='growth') : [];
  const click = name=>buttons.find(button=>button.dataset.selectionSort===name).dispatchEvent(new Event('click'));
  const active = ()=>buttons.filter(b=>b.closest('th').sort).map(b=>[b.dataset.selectionSort,b.closest('th').sort]);
  return {form,status,click,active,menu,summary,trigger,search,choices,empty};
}

test('查询只显示未接入提示，重置恢复销量降序，重复挂载不触发双切换或影响其他面板', () => {
  const first = fixture(), second = fixture();
  let current = null;
  const host = {matches:()=>false,querySelector:()=>current};
  mountSelection(host);
  current=first.form;
  mountSelection(host);
  mountSelection(first.form);
  first.click('sales');
  assert.deepEqual(first.active(),[['sales','ascending']]);
  first.click('growth');
  assert.deepEqual(first.active(),[['sales','ascending']]);
  current=second.form;
  mountSelection(host);
  second.click('price');
  assert.deepEqual(second.active(),[['price','descending']]);
  assert.deepEqual(first.active(),[['sales','ascending']]);
  assert.equal(second.form.dispatchEvent(new Event('submit',{cancelable:true})),false);
  assert.match(second.status.textContent,/未发送查询/);
  assert.equal(first.status.textContent,'');
  assert.equal(second.form.dispatchEvent(new Event('reset',{cancelable:true})),true);
  assert.deepEqual(second.active(),[['sales','descending']]);
  assert.match(second.status.textContent,/待接入/);
});

test('类目字面过滤保留勾选，Escape 归还焦点，切换站点和重置均清空选择', () => {
  const {form,menu,trigger,search,choices,empty,summary}=fixture();
  mountSelection(form);
  assert.equal(trigger.popoverTargetElement,menu);
  menu.open=true;
  menu.dispatchEvent(new Event('toggle'));
  assert.equal(search.focused,true);
  const filter = text=>{
    search.value=text;
    search.dispatchEvent(new Event('input'));
    return choices.filter(choice=>!choice.closest('label').hidden).map(choice=>choice.value);
  };
  choices[0].checked=true;
  menu.dispatchEvent(new Event('change'));
  assert.equal(summary.textContent,'家居用品');
  assert.deepEqual(filter('.*'),[]);
  assert.equal(empty.hidden,false);
  assert.deepEqual(filter('&'),['图书&杂志&音频']);
  assert.equal(empty.hidden,true);
  assert.equal(choices[0].checked,true);
  const cancel = Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'});
  assert.equal(menu.dispatchEvent(cancel),false);
  assert.equal(menu.open,false);
  assert.equal(trigger.focused,true);
  Object.assign(form,{name:'country',value:'JP'});
  form.dispatchEvent(new Event('change'));
  assert.equal(trigger.disabled,true);
  assert.equal(search.value,'');
  assert.ok(choices.every(item=>item.disabled&&!item.checked));
  form.value='TH';
  form.dispatchEvent(new Event('change'));
  assert.equal(trigger.disabled,false);
  assert.ok(choices.every(item=>!item.disabled&&!item.checked));
  choices[1].checked=true;
  menu.open=true;
  form.dispatchEvent(new Event('reset'));
  assert.equal(menu.open,false);
  assert.equal(summary.textContent,'请选择');
  assert.ok(choices.every(item=>!item.checked));
});
