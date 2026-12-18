import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {selectionMarkup, mountSelection} from '../operations-service/web-selection.js';
import {selectionCategories,categoryRows} from '../operations-service/web-selection-tree.js';
import {thaiCategories} from '../operations-service/web-selection-th.js';
import {categoryMenus} from '../operations-service/web-selection-menus.js';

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
  assert.doesNotMatch(html, /演示|赠送|充值|余额|会员|套餐|付费|剩余次数|查询上限|data-ops-filter-form|data-sort=|<iframe|<img| action=/);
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

test('泰国默认折叠 28 个一级类目，按官网顺序保留所有二级和末级，不生成平台类目 ID', () => {
  assert.deepEqual(labels(), [
    '家居用品','厨房用品','家纺布艺','家电','女装与女士内衣','穆斯林时尚','鞋靴','美妆个护','手机与数码',
    '电脑办公','宠物用品','母婴用品','运动与户外','玩具和爱好','家具','五金工具','家装建材','汽车与摩托车',
    '时尚配件','保健','图书&杂志&音频','儿童时尚','男装与男士内衣','箱包','收藏品','珠宝与衍生品','食品饮料','二手'
  ]);
  const groups=thaiCategories.flatMap(([,children])=>children);
  assert.equal(groups.length,213);
  assert.equal(groups.flatMap(([,children])=>children).length,2033);
  assert.deepEqual(groups.find(([label])=>label==='蜜蜡')[1].slice(-2),['蜜蜡摆挂件','蜜蜡半成品']);
  assert.deepEqual(groups.at(-1)[1].slice(-2),['旅行包','洗漱包']);
  assert.doesNotMatch(selectionMarkup(),/data-category-id|category_id|600001/);
});

test('176 分支展开、折叠、父子联动、半选和跨分支选择使用同一组末级选项',()=>{
  const tree=selectionCategories();
  const entry=name=>tree.rows().find(item=>item.label===name);
  const pick=(name,checked)=>tree.select(entry(name).key,checked);
  const open=name=>tree.toggle(entry(name).key);
  assert.equal(tree.rows().length,28);
  assert.equal(entry('家居收纳'),undefined);
  open('家居用品');
  assert.equal(entry('收纳盒'),undefined);
  open('家居收纳');
  pick('家居收纳',true);
  assert.deepEqual(tree.labels(),['收纳盒','收纳篮','衣架和衣夹','收纳包','收纳架','收纳瓶罐','挂钩']);
  assert.equal(entry('家居用品').partial,true);
  assert.equal(entry('家居收纳').checked,true);
  assert.equal(entry('收纳篮').checked,true);
  pick('收纳盒',false);
  assert.equal(tree.labels().length,6);
  assert.equal(entry('家居收纳').partial,true);
  open('家居用品');
  assert.equal(entry('收纳篮'),undefined);
  pick('厨房用品',true);
  assert.equal(tree.labels().length,79);
  open('家居用品');
  assert.equal(entry('收纳篮').checked,true);
  pick('家居用品',true);
  assert.equal(tree.labels().length,160);
  assert.ok(entry('家居用品').checked&&!entry('家居用品').partial);
  pick('厨房用品',false);
  assert.equal(tree.labels().length,87);
  tree.clear();
  assert.deepEqual(tree.labels(),[]);
  assert.equal(tree.rows().length,28);
});

test('176 搜索保留上下级，选择后清空搜索，两个同层同名末级互不覆盖',()=>{
  const tree=selectionCategories();
  const find=value=>{tree.search(value);return tree.rows().map(row=>row.label);};
  assert.deepEqual(find(' .* '),[]);
  assert.deepEqual(find('收纳盒'),['家居用品','家居收纳','收纳盒','母婴用品','哺育用品','奶瓶收纳盒&干燥架']);
  assert.equal(find('家居收纳').length,9);
  assert.deepEqual(find('割草机'),['五金工具','园林工具','割草机','割草机']);
  const [root,group,a,b]=tree.rows();
  assert.notEqual(a.key,b.key);
  tree.toggle(group.key);
  assert.deepEqual(tree.rows().map(row=>row.label),[root.label,group.label]);
  tree.toggle(group.key);
  tree.select(b.key,true);
  assert.equal(tree.rows().filter(row=>row.depth===0).length,28);
  assert.equal(tree.rows().find(x=>x.key===a.key).checked,false);
  tree.select(a.key,true);
  assert.deepEqual(tree.labels(),['割草机','割草机']);
  tree.select(b.key,false);
  assert.deepEqual(tree.labels(),['割草机']);
  assert.equal(tree.rows().find(x=>x.key===a.key).checked,true);
  assert.equal(selectionCategories().labels().length,0);
  assert.match(categoryRows(tree.rows()),/data-partial/);
  assert.doesNotMatch(categoryRows([{...a,label:'"><img src=x>'}]),/<img/);
});

function fixture() {
  const form = new EventTarget();
  const status = {textContent:''};
  const menu = new EventTarget();
  const summary = {textContent:''};
  const trigger = {querySelector:()=>summary,focus:()=>{trigger.focused=true;}};
  const search = Object.assign(new EventTarget(),{value:'',focus:()=>{search.focused=true;}});
  const empty = {hidden:true};
  const list = {innerHTML:'',querySelectorAll:()=>[],querySelector:()=>null};
  const caption = {textContent:''};
  menu.matches = ()=>menu.open;
  menu.hidePopover = ()=>{menu.open=false;};
  menu.querySelector = selector=>({'[data-selection-category-search]':search,'[data-selection-category-empty]':empty,'.selection-options':{},
    '[data-selection-category-rows]':list,'[data-selection-category-summary]':caption})[selector];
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
  form.querySelectorAll = selector=>selector==='[data-selection-sort]:enabled' ? buttons.filter(b=>b.dataset.selectionSort!=='growth') :
    selector==='[data-selection-sort]'?buttons:[];
  const click = name=>buttons.find(button=>button.dataset.selectionSort===name).dispatchEvent(new Event('click'));
  const active = ()=>buttons.filter(b=>b.closest('th').sort).map(b=>[b.dataset.selectionSort,b.closest('th').sort]);
  return {form,status,click,active,menu,summary,trigger,search,list,empty,caption};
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
  Object.assign(first.form,{name:'whiteLabel',checked:true});
  first.form.dispatchEvent(new Event('change'));
  assert.deepEqual(first.active(),[['growth','descending']]);
  current=second.form;
  mountSelection(host);
  second.click('price');
  assert.deepEqual(second.active(),[['price','descending']]);
  assert.deepEqual(first.active(),[['growth','descending']]);
  assert.equal(second.form.dispatchEvent(new Event('submit',{cancelable:true})),false);
  assert.match(second.status.textContent,/未发送查询/);
  assert.equal(first.status.textContent,'');
  assert.equal(second.form.dispatchEvent(new Event('reset',{cancelable:true})),true);
  assert.deepEqual(second.active(),[['sales','descending']]);
  assert.match(second.status.textContent,/待接入/);
});

test('类目字面过滤保留勾选，Escape 归还焦点，切换站点和重置均清空选择', () => {
  const {form,menu,trigger,search,list,empty,summary,caption}=fixture();
  mountSelection(form);
  assert.equal(trigger.popoverTargetElement,menu);
  menu.open=true;
  menu.dispatchEvent(new Event('toggle'));
  assert.equal(search.focused,true);
  const filter = text=>{
    search.value=text;
    search.dispatchEvent(new Event('input'));
    return list.innerHTML;
  };
  Object.assign(menu,{dataset:{categoryKey:'0.0'},checked:true});
  menu.dispatchEvent(new Event('change'));
  assert.equal(summary.textContent,'收纳盒 + 6');
  assert.match(caption.textContent,/已选 7 项/);
  assert.equal(filter('.*'),'');
  assert.equal(empty.hidden,false);
  assert.match(filter('&'),/图书&amp;杂志&amp;音频/);
  assert.equal(empty.hidden,true);
  assert.equal(summary.textContent,'收纳盒 + 6');
  const cancel = Object.assign(new Event('keydown',{cancelable:true}),{key:'Escape'});
  assert.equal(menu.dispatchEvent(cancel),false);
  assert.equal(menu.open,false);
  assert.equal(trigger.focused,true);
  Object.assign(form,{name:'country',value:'JP'});
  form.dispatchEvent(new Event('change'));
  assert.equal(search.value,'');
  assert.equal(trigger.disabled,false);
  assert.equal(menu.ariaLabel,'日本商品类目');
  assert.equal(summary.textContent,'请选择');
  assert.match(list.innerHTML,/食品饮料/);
  assert.doesNotMatch(list.innerHTML,/checked|data-partial/);
  form.value='US';
  form.dispatchEvent(new Event('change'));
  form.value='TH';
  form.dispatchEvent(new Event('change'));
  assert.equal(menu.ariaLabel,'泰国商品类目');
  assert.equal(trigger.disabled,false);
  assert.match(list.innerHTML,/家居用品/);
  assert.doesNotMatch(list.innerHTML,/checked|data-partial/);
  menu.dispatchEvent(new Event('change'));
  menu.open=true;
  form.dispatchEvent(new Event('reset'));
  assert.equal(menu.open,false);
  assert.equal(summary.textContent,'请选择');
  assert.doesNotMatch(list.innerHTML,/checked|data-partial/);
});

test('176: each observed station uses its own full menu and clears selection, search and expansion',()=>{
  const {form,menu,trigger,search,list,summary}=fixture();
  const html=selectionMarkup();
  mountSelection(form);
  const codes=[...html.matchAll(/name="country" value="([A-Z]+)"[^>]*>\s*<span>(\S+) /g)]
    .map(([,code,name])=>[code,name]);
  assert.deepEqual([...categoryMenus.keys()],codes.map(([code])=>code));
  for(const [code,name] of codes){
    const tree=categoryMenus.get(code);
    assert.ok(tree,code);
    const hash=createHash('sha256').update(JSON.stringify(tree)).digest('hex');
    assert.equal(hash,'8315ecb0899ed69a778a64cbab22db835f5c91702ef42ba2bac2aeaeda2f9078',code);
    Object.assign(form,{name:'country',value:code});
    form.dispatchEvent(new Event('change'));
    assert.equal(menu.ariaLabel,name+'商品类目');
    assert.equal(trigger.disabled,false);
    assert.equal(summary.textContent,'请选择');
    assert.equal(search.value,'');
    assert.equal(list.innerHTML,categoryRows(selectionCategories(tree).rows()));
    Object.assign(menu,{dataset:{categoryKey:'0.0.0'},checked:true});
    menu.dispatchEvent(new Event('change'));
    assert.equal(summary.textContent,'收纳盒');
    search.value='割草机';
    search.dispatchEvent(new Event('input'));
    assert.equal(list.innerHTML.match(/value="割草机"/g)?.length,2);
  }
  form.value='XX';
  form.dispatchEvent(new Event('change'));
  assert.ok(trigger.disabled);
  assert.equal(list.innerHTML,'');
  form.value='US';
  form.dispatchEvent(new Event('change'));
  form.dispatchEvent(new Event('reset'));
  assert.equal(menu.ariaLabel,'泰国商品类目');
  assert.equal(list.innerHTML,categoryRows(selectionCategories().rows()));
});
