import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {createHash} from 'node:crypto';
import {pushDuohongOrder} from '../src/duohong-push-page.js';

// This in-memory model deliberately counts clicks independently from outcomes.
// The MV3 fixture exercises the actual native selectors in an isolated browser.
function fixture(change = {}) {
  const location = new URL('https://fx.obrase.com/hpiApp/web-shell/home2.html#/orderV6');
  const account = ['TEST', '12345'];
  const id = '001234567890123456';
  const shop = 'TikTok_TEST';
  const lines = ['00-图-TYJT-GD', '12345678901234567'].map((skuId, i) => ({
    skuId, productId:'00123456789012345' + i, nativeChild:'sample-' + i, attributes:'iPhone 16 Pro Max',
    quantity:i + 1, code:'520005-材质-A-苹果16PROMAX-白色[0]-图-' + i
  }));
  if (change.keyless) for (const line of lines) delete line.nativeChild;
  if (change.mixed) delete lines[1].nativeChild;
  if (change.repeat) {
    lines[1].productId=lines[0].productId;
    lines[1].skuId=lines[0].skuId;
    if (change.differentAttributes) lines[1].attributes='iPhone 16 Pro';
  }
  const salt = '12345678-1234-1234-1234-123456789abc';
  const viewProof = createHash('sha256').update(salt + ':' + JSON.stringify([location.href, account, '1', []])).digest('hex');
  const command = {salt, viewProof, status:'待审核', order:{id,shop,status:'已付款',lines,notes:[]}};
  const events = [];
  const node = (text = '', props = {}) => ({
    innerText:text, textContent:text, isConnected:true, children:[], cells:[], selectors:{},
    matches:()=>false, closest:()=>null, contains:()=>false, getClientRects:()=>[{}], getAttribute:()=>null,
    querySelectorAll(selector) {return this.selectors[selector] ?? [];},
    querySelector(selector) {return this.querySelectorAll(selector)[0] ?? null;},
    ...props
  });
  const marker = (name, row, cell) => node('', {
    getAttribute:key=>key==='title'?name:null, closest:q=>q==='tr'?row:q==='td,th'?cell:null
  });
  const markers = '[title],[alt],[aria-label],[data-original-title],[data-tooltip]';
  const button = (name, click) => node(name, {click, matches:q=>q==='button', type:'button'});
  const actions = 'button,a,[role="button"]';
  const boxes = 'input[type="checkbox"]';
  const header = node('', {cells:['商品信息','数量','订单状态'].map(name=>node(name))});
  const parent = node('', {matches:q=>!!change.keyless && q==='tr.vm.bg-muted.small-tr.tr-top'});
  const orderCell = node(shop + ' ' + id);
  const handle = marker('复制订单号',parent,orderCell);
  const paid = button('已付款');
  paid.closest = q=>q==='tr'?parent:null;
  const checkbox = node('', {checked:!!change.preselected,value:change.misdirected?'999999999999999999':id,closest:q=>q==='tr'?parent:null,
    click(){events.push(this.checked?'deselect':'select'); this.checked=!this.checked;}});
  if (change.noValue) checkbox.value='on';
  if (!change.wrongCell) orderCell.selectors['label.cp > input[type="checkbox"]']=[checkbox];
  const other = node('', {checked:!!change.other});
  parent.selectors = {[markers]:[handle],button:[paid],[boxes]:[checkbox]};
  const rows=structuredClone(lines);
  if (change.addKey) rows[1].nativeChild='unexpected';
  if (change.loseKey) delete rows[1].nativeChild;
  const children = rows.map((line,index)=>{
    const title = node('Funda simulada');
    const item = node(title.innerText+' '+line.attributes+' SKUID:'+line.skuId+' 商品ID:'+line.productId);
    const qty = node('', {value:String(line.quantity)});
    const count = node('', {selectors:{'input[type="number"],[role="spinbutton"]':[qty]}});
    const child = node('', {getAttribute:key=>key==='data-moid'?line.nativeChild??null:
      key==='index'||key==='iindex'?String(index):null,
      cells:[item,count],matches:q=>q==='tr.dropDiv',qty});
    item.selectors = {a:[title], 'input[type="text"],input:not([type])':[node('', {value:line.code})]};
    child.selectors[markers] = [marker('复制商品ID',child,item)];
    return child;
  });
  const nested = node('', {selectors:{':scope > tbody > tr':children}});
  const wrapper = node('', {selectors:{':scope > td[colspan] > div.box-body.no-padding > table':[nested]}});
  const table = node('', {rows:[header,parent,wrapper]});
  table.querySelectorAll = q=>q.startsWith(boxes)?[checkbox,other]:
    q==='tr[data-moid]'?children.filter(row=>row.getAttribute('data-moid')!=null):[];
  const page = node('1');
  const pager = node('', {selectors:{':scope > ul.el-pager > li.number.active':[page]}});
  const tab = node('待审核 (2)', {matches:q=>q==='.buttons_bgc'});
  const root = node('', {selectors:{
    '.btn-group.statusTab.status-wp > label.btn.btn-default.active':[tab],
    'div.pull-right.el-pagination.is-background':[pager,pager],
    'table.table.table-condensed.table-responsive':[table]
  }});
  if (change.keyless) {
    const currentCount=()=>!checkbox.checked ? change.startCount??0 : change.lateCount && layer ? 2 : change.count??1;
    const link=node('', {children:Array.from({length:12},()=>node())});
    Object.defineProperty(link,'innerText',{get:()=> '总共 1 页，1 条记录 每页 15 条 已选： '+currentCount()+' 条记录'});
    const pagerBox=node('', {children:[node(),node()]});
    Object.defineProperty(pagerBox,'innerText',{get:()=> link.innerText+' 上一页 下一页'});
    root.selectors['div.pagenate.clearfix > ul.pagination.pull-left > li.page-item.m-l-md > a']=[link];
    root.selectors['span,div,label,p,strong,small,li,b,em']=change.anchorOnly?[]:[pagerBox];
  }
  let layer;
  const open = button('订单推送',()=>{
    events.push('open');
    if (change.noDialog) return;
    const refs = change.foreignId?'999999999999999999':id;
    const options = ['拆单推送','多工厂拆单推送'].map((name,i)=>{
      const option=node('', {checked:i===change.split});
      option.labels=[node(name,{control:option})];
      return option;
    });
    if (change.mutate) children[1].qty.value='9';
    if (change.reorder) children.reverse();
    if (change.recode) children[1].cells[0].selectors['input[type="text"],input:not([type])'][0].value='不同编码';
    if (change.lateKey) rows[1].nativeChild='late-key';
    if (change.switchPage) page.innerText='2';
    if (change.selectOther) other.checked=true;
    const confirm=button('确定',()=>events.push('confirm'));
    const cancel=button('取消',()=>{events.push('cancel');layer.isConnected=false;});
    layer=node((change.noRef?'':'订单号：'+refs)+' 拆单推送 多工厂拆单推送', {contains:()=>true,
      selectors:{[boxes]:options,[actions]:[confirm,cancel,...(change.duplicate?[button('确定',confirm.click)]:[])]}});
  });
  const allOrders=button('推送全部订单',()=>events.push('unsafe'));
  root.selectors[actions]=[allOrders];
  if (!change.footer || change.duplicateEntry) root.selectors[actions].push(open);
  if (change.footer) {
    const selector=':scope > div.footer.fixed.footer-toolbox.df.animated.bounce.fadeInUp > div.auth_订单管理_订单推送.cp.bg-danger.m-r-sm';
    const native=node('订单推送',{click:open.click,cursor:'pointer'});
    if (change.noPointer) native.cursor='default';
    root.selectors[selector]=change.allOnly?[allOrders]:[native,allOrders];
  }
  const welcome = node('欢迎您, TEST 公司id:12345');
  const document = node('', {body:node(),createTreeWalker() {
    let end=false;
    return {nextNode(){if(end) return false;end=true;return true;},
      currentNode:{nodeValue:welcome.innerText,parentElement:welcome}};
  }});
  document.querySelectorAll = q=>q==='#orderV2'?[root]:q.startsWith('[aria-modal=')&&layer?[layer]:[];
  const window = {};
  window.top=window;
  let elapsed=0;
  const run = () => vm.runInNewContext('(' + pushDuohongOrder.toString() + ')(command)', {
    command, window, location, document, NodeFilter:{SHOW_TEXT:4}, crypto, TextEncoder,
    setTimeout(fn,ms){elapsed+=ms;fn();},Date:{now:()=>elapsed},getComputedStyle:el=>({visibility:'visible',cursor:el.cursor})
  });
  return {run,command,events,checkbox,other};
}

test('serializable push selects only this paid parent and submits once without claiming verification', async () => {
  const f=fixture();
  assert.equal((await f.run()).outcome,'submitted');
  assert.deepEqual(f.events,['select','open','confirm']);
  const selected=fixture({preselected:true});
  assert.equal((await selected.run()).outcome,'submitted');
  assert.deepEqual(selected.events,['open','confirm']);
});

test('invalid view, another selection or incomplete native child identities stop before any click', async () => {
  const preselected=fixture({other:true});
  assert.equal((await preselected.run()).outcome,'unsent');
  assert.deepEqual(preselected.events,[]);
  assert.equal(preselected.other.checked,true);
  const wrong=fixture({misdirected:true});
  assert.equal((await wrong.run()).outcome,'unsent');
  assert.deepEqual(wrong.events,[]);
  for (const mutate of [
    c=>{c.viewProof='a'.repeat(64);}, c=>{c.order.status='退款中';},
    c=>{c.order.lines.pop();}, c=>{c.order.lines[1].nativeChild='sample-0';},
    c=>{c.order.lines[0].code='';}, c=>{c.order.notes.push({kind:'flag',text:'核对'});}
  ]) {
    const f=fixture();
    mutate(f.command);
    assert.equal((await f.run()).outcome,'unsent');
    assert.deepEqual(f.events,[]);
  }
});

test('the observed V6 footer div requires the exact label, pointer and a unique actionable entry', async () => {
  const native=fixture({footer:true});
  assert.equal((await native.run()).outcome,'submitted');
  assert.deepEqual(native.events,['select','open','confirm']);
  for (const change of [{allOnly:true},{noPointer:true},{duplicateEntry:true}]) {
    const f=fixture({footer:true,...change});
    assert.equal((await f.run()).outcome,'unsent');
    assert.deepEqual(f.events,['select','deselect']);
  }
});

test('V6 rows with only index/iindex require a unique ordered product, SKU and purchase tuple', async () => {
  for (const change of [{keyless:true,noRef:true}, {keyless:true,noRef:true,anchorOnly:true},
    {keyless:true,repeat:true,differentAttributes:true}, {repeat:true}]) {
    const f=fixture({footer:true,...change});
    assert.equal((await f.run()).outcome,'submitted');
    assert.deepEqual(f.events,['select','open','confirm']);
  }
  for (const change of [{keyless:true,repeat:true},{mixed:true},{keyless:true,addKey:true},{loseKey:true},
    {keyless:true,wrongCell:true},{keyless:true,noValue:true}]) {
    const f=fixture(change);
    assert.equal((await f.run()).outcome,'unsent');
    assert.deepEqual(f.events,[]);
  }
});

test('the V6 selection summary and every unkeyed child must still match immediately before confirmation', async () => {
  const stale=fixture({keyless:true,footer:true,startCount:1,anchorOnly:true});
  assert.equal((await stale.run()).outcome,'unsent');
  assert.deepEqual(stale.events,[]);
  for (const count of [0,2,'1,001']) {
    const f=fixture({keyless:true,footer:true,count});
    assert.equal((await f.run()).outcome,'unsent');
    assert.deepEqual(f.events,['select','deselect']);
  }
  for (const change of [{reorder:true},{recode:true},{mutate:true},{lateKey:true},{split:1},{lateCount:true,anchorOnly:true}]) {
    const f=fixture({keyless:true,footer:true,...change});
    assert.equal((await f.run()).outcome,'unsent');
    assert.deepEqual(f.events,['select','open','cancel','deselect']);
  }
});

test('a changed order, ambiguous confirmation or split option cancels and restores only our own checkbox', async () => {
  for (const change of [{mutate:true},{split:0},{split:1},{foreignId:true},{duplicate:true},{selectOther:true}]) {
    const f=fixture(change);
    const result=await f.run();
    assert.equal(result.outcome,'unsent');
    assert.ok(result.detail);
    assert.deepEqual(f.events,['select','open','cancel','deselect']);
    assert.equal(f.other.checked,!!change.selectOther);
  }
  const selected=fixture({preselected:true,split:1});
  assert.equal((await selected.run()).outcome,'unsent');
  assert.deepEqual(selected.events,['open','cancel']);
  assert.equal(selected.checkbox.checked,true);
});

test('a lost confirmation leaves an unknown result and never retries the push action', async () => {
  for (const change of [{noDialog:true},{switchPage:true}]) {
    const f=fixture(change);
    assert.equal((await f.run()).outcome,'unknown');
    assert.deepEqual(f.events,['select','open']);
  }
});
