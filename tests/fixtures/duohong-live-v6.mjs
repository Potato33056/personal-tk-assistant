// Only this fixture synthesizes the ERP display code. The extension must read it
// back from both the native list and a freshly opened child editor.
export const origin = 'https://fx.obrase.com';
export const listPath = '/hpiApp/web-shell/home2.html';
export const editorPath = '/hpiApp/web-shel/dist/dialog.html';

function order(suffix, ...lines) {
  const id = '57812026121700' + suffix;
  return {
    id, shop:'TikTok_TEST-' + suffix[0] + '_墨西哥', status:'已付款',
    lines:lines.map(([sku, attributes, quantity, production], index) => ({
      child:'hpi.DAO.itao_utf8.Order.C123T' + id + 'S' + index,
      product:'173801155894088' + suffix + index, sku, attributes, quantity,
      factory:'520005', model:'', material:'', color:'', image:'6', code:'520005----6', ...production
    }))
  };
}

const originalCode = '7990000000000123001';
export const samples = {
  fresh:order('1206', ['631003-MX-000175-TYJT-GD','iPhone 16 Pro Max',2]),
  old:order('1235', ['001729463512850012034','iPhone 17 Pro Max',2]),
  mixed:order('2273', ['631003MX000186-TYJT-JH','iPhone 16 Pro Max',1], ['1729463534600017019','iPhone 16',3]),
  arrival:order('2427', ['631003MX000312-TYJT-GD','iPhone 15 Pro',1]),
  ambiguous:order('1321', ['631003MX000229-TYJT-GD','iPhone 16 Pro',1]),
  oldPair:order('3401',
    ['7910000000000001001','White-2, iPhone 15.',1,{factory:'',code:originalCode}],
    ['7910000000000001002','White-2, iPhone 14 Pro.',2,{factory:'',code:originalCode,image:'93'}]),
  oldSuffix:order('3402',
    ['7910000000000001003','White-2, iPhone 17 Pro Max.',1,
      {factory:originalCode,model:'07',image:'',code:originalCode + '-07'}])
};

function installList(initial) {
  const fixture = window.erpFixture = {
    orders:initial, saves:[], pushes:[], opened:[], wrongActions:[], confirmations:[],
    cancelled:[], factorySelections:[], factoryChanges:[], modelQueries:[],
    withholdPush:false, ambiguousMaterial:false, split:false
  };
  const table = document.getElementById('orders');
  const selected = () => Array.from(table.querySelectorAll('input[type=checkbox]:checked'), box => box.value);
  const summary = () => { document.getElementById('selected').textContent = '已选： ' + selected().length + ' 条记录'; };
  const lineRow = (line,i) => `<tr class="dropDiv" iindex="${i}">
    <td></td><td><a>Funda simulada</a> <input type="text" value="${line.code}"> ${line.attributes}
      <span>SKUID:${line.sku}</span> <span>商品ID:${line.product}</span>
      <img title="复制商品ID" alt="复制商品ID" width="9" height="10"></td>
    <td><input type="number" value="${line.quantity}"></td>
    <td><img title="修改子订单New" alt="修改子订单New" width="12" height="12"></td>
    <td>PRIVATE-ROW<input aria-label="出库数量" type="number" value="0"></td>
  </tr>`;
  fixture.draw = () => {
    document.querySelector('.statusTab sup').textContent = fixture.orders.length;
    document.getElementById('total').firstChild.nodeValue = '总共 1 页, ' + fixture.orders.length + ' 条记录，每页 ';
    document.getElementById('empty').hidden = fixture.orders.length > 0;
    table.innerHTML = fixture.orders.map(order => `<tr class="vm bg-muted small-tr tr-top"><td colspan="2"><label class="cp"><input type="checkbox" value="${order.id}"></label>
      ${order.shop} ${order.id} <img title="复制订单号" alt="复制订单号" width="9" height="10"></td>
      <td>合计：${order.lines.length}</td><td>PRIVATE-BUYER</td><td><button type="button">${order.status}</button>
        ${order.flag?'<div><i class="fa fa-flag">&#xf024;</i> '+order.flag+'</div>':''}
        ${order.buyer?'<div><i class="fa fa-comment">&#xf075;</i> '+order.buyer+'</div>':''}</td></tr>
      <tr><td colspan="99"><div class="box-body no-padding"><table><tbody>
        ${order.lines.map(lineRow).join('')}
      </tbody></table></div></td></tr>`).join('');
    summary();
  };
  table.addEventListener('change', summary);
  table.addEventListener('click', event => {
    if (event.target.title !== '修改子订单New') return;
    const row = event.target.closest('tr');
    const id = row.closest('table').closest('tr').previousElementSibling.querySelector('input').value;
    const order = fixture.orders.find(order => order.id===id);
    const child = order.lines[Number(row.getAttribute('iindex'))].child;
    fixture.opened.push(child);
    const layer = document.createElement('div');
    layer.className = 'layui-layer layui-layer-iframe edit-trade-layer';
    layer.innerHTML = `<div class="layui-layer-content"><iframe style="width:1120px;height:600px"
      src="/hpiApp/web-shel/dist/dialog.html#/editTrade?tid=${order.id}&v=1&moId=${child}&invoiceStatus="></iframe></div>`;
    document.body.append(layer);
  });
  fixture.close = () => document.querySelector('.edit-trade-layer')?.remove();
  fixture.save = (id, fields) => {
    const order = fixture.orders.find(order => order.id === id);
    const changed = [];
    for (const line of order.lines) {
      const values = fields.find(field => field.child === line.child);
      // A sibling can have an opaque platform code even with empty controls.
      if (Object.keys(values).every(key => line[key] === values[key])) continue;
      const code = [values.factory,values.material,values.model,values.color,values.image].join('-');
      changed.push(line.child);
      Object.assign(line, values, {code});
    }
    fixture.saves.push({id,changed,opened:fixture.opened.length,lines:structuredClone(order.lines)});
    fixture.close();
    fixture.draw();
  };
  document.getElementById('all').onclick = () => fixture.wrongActions.push('推送全部订单');
  document.getElementById('send').onclick = () => {
    const chosen = selected();
    fixture.confirmations.push(chosen);
    const popup = document.createElement('div');
    popup.className = 'layui-layer layui-layer-dialog';
    popup.setAttribute('role','dialog');
    popup.setAttribute('aria-modal','true');
    popup.innerHTML = `<div class="layui-layer-content"><p>订单号：${chosen.join('、')}</p>
      <label><input type="checkbox" ${fixture.split ? 'checked' : ''}>拆单推送</label>
      <label><input type="checkbox">多工厂拆单推送</label></div>
      <div class="layui-layer-btn"><button type="button">确定</button><button type="button">取消</button></div>`;
    const [commit, cancel] = popup.querySelectorAll('button');
    cancel.onclick = () => popup.remove();
    commit.onclick = () => {
      if (popup.querySelector('input:checked')) fixture.wrongActions.push('拆单推送');
      if (chosen.length !== 1 || chosen.join() !== selected().join()) fixture.wrongActions.push('范围错误');
      fixture.pushes.push(...chosen);
      if (!fixture.withholdPush) {
        for (const order of fixture.orders) if (chosen.includes(order.id)) order.status = '已推工厂';
      }
      popup.remove();
      fixture.draw();
    };
    document.body.append(popup);
  };
  fixture.draw();
}

function installEditor() {
  const fixture = parent.erpFixture;
  const params = new URLSearchParams(location.hash.split('?')[1]);
  const order = fixture.orders.find(order => order.id === params.get('tid'));
  const catalogue = {
    请选择工厂:['520005 /'],
    型号:['苹果16PROMAX','苹果17PROMAX','苹果16','苹果15PRO','苹果16PRO','苹果15','苹果14PRO'],
    材质:fixture.ambiguousMaterial ? ['天眼阶梯','天眼阶梯'] : ['天眼阶梯[光油]','天眼阶梯','仿原水晶壳'],
    颜色:['黑色[0]','古董白[0]','酒红','橙色[0]']
  };
  const field = name => `<div class="el-select custom-select"><div class="el-input">
    <input class="el-input__inner" placeholder="${name}" readonly></div></div>`;

  function attachCatalogue(input, value, {options, onSelect} = {}) {
    const name = input.placeholder;
    const child = input.closest('[data-moid]').dataset.moid;
    const popup = document.createElement('div');
    popup.className = 'el-select-dropdown el-popper popper-wrapper';
    popup.hidden = true;
    const list = document.createElement('ul');
    popup.append(list);
    document.body.append(popup);
    const close = () => {
      input.value = value;
      input.placeholder = name;
      input.readOnly = true;
      popup.hidden = true;
    };
    input.value = value;
    input.onclick = () => {
      list.replaceChildren();
      for (const text of options ? options() : catalogue[name]) {
        const item = document.createElement('li');
        item.className = 'el-select-dropdown__item';
        item.innerHTML = name==='型号' && value==='07'
          ? `<span>${text} <img alt=""><span>${text}</span><img alt=""></span>`
          : `<span>${text}</span> <span>${text}</span>`;
        item.onmousedown = event => event.preventDefault();
        item.onclick = () => {
          const previous = value;
          value = text;
          close();
          onSelect?.(previous,text);
        };
        list.append(item);
      }
      popup.hidden = false;
      input.readOnly = name === '请选择工厂';
      if (name==='型号' && value==='07') { input.placeholder=value; input.value=''; }
      input.focus();
    };
    input.oninput = () => {
      if (name === '型号') fixture.modelQueries.push([child,input.value]);
      for (const item of list.children) item.hidden = !item.textContent.includes(input.value);
      // V6 restores the old tail in the still-open field after filtering.
      if (name==='型号' && value==='07') queueMicrotask(()=>{if(!popup.hidden) input.value=value;});
    };
    input.onblur = close;
    return {read:() => value, clear:() => { value = ''; close(); }};
  }
  const readLines = order.lines.map(line => {
    const group = document.createElement('div');
    group.className = 'mb-2 bg-blue-100';
    group.dataset.moid = line.child;
    group.innerHTML = `<div class="goodsItem">
      <div>属性: <span>${line.attributes}</span></div><div>编码: <span>${line.editorCode??line.code}</span></div><div>平台编码: <span></span></div>
      <div>商品ID: <span>${line.product}</span> skuID: <span>${line.sku}</span> 一级编码: <span>TEST-10</span></div></div>
      <div class="flex items-center px-4 mt-1">
        <div class="el-select"><input class="el-input__inner" placeholder="请选择工厂" readonly></div>
        ${field('型号')}${field('材质')}${field('颜色')}
        <input placeholder="图片" value="${line.image}"><input type="number" value="${line.quantity}">
      </div>`;
    document.querySelector('.overflow-auto').append(group);
    const input = name => group.querySelector('input[placeholder="' + name + '"]');
    const number = label => label.split('/')[0].trim();
    const initial = line.factory === '520005' ? line.factory + ' /' : line.factory;
    const factory = attachCatalogue(input('请选择工厂'), initial, {
      onSelect(previous,next) {
        fixture.factorySelections.push(line.child);
        if (previous && number(previous) !== number(next)) {
          const before = model.read();
          if (before!=='07') model.clear();
          fixture.factoryChanges.push([line.child,number(previous),number(next),before,model.read()]);
        }
      }
    });
    // A split legacy reference initially exposes only its numeric suffix.
    // The production catalogue belongs to the newly selected factory.
    const model = attachCatalogue(input('型号'), line.model, {
      options:() => number(factory.read()) === '520005' ? catalogue.型号 : [line.model].filter(Boolean)
    });
    const material = attachCatalogue(input('材质'), line.material);
    const color = attachCatalogue(input('颜色'), line.color);
    let image = line.image;
    input('图片').oninput = event => { image = event.target.value; };
    return () => ({
      child:line.child, factory:number(factory.read()),
      model:model.read(), material:material.read(), color:color.read(), image,
      quantity:Number(group.querySelector('input[type=number]').value)
    });
  });
  document.getElementById('cancel').onclick = () => {
    fixture.cancelled.push(params.get('moId'));
    fixture.close();
  };
  document.getElementById('save').onclick = () => fixture.save(order.id,readLines.map(read => read()));
  document.getElementById('combined').onclick = () => fixture.wrongActions.push('修改并推送');
}

const pager = `<div class="pull-right el-pagination is-background"><button class="btn-prev" disabled>上一页</button>
  <ul class="el-pager"><li class="number active">1</li></ul><button class="btn-next" disabled>下一页</button></div>`;
export const listHtml = `<!doctype html><meta charset="utf-8"><header>欢迎您, TEST_ACCOUNT 公司id:654321</header>
  <main id="orderV2"><div class="btn-group statusTab status-wp"><label class="btn btn-default">全部</label>
    <label class="btn btn-default buttons_bgc active"><span>待审核</span><sup>1</sup></label>
    <label class="btn btn-default">待推送</label><label class="btn btn-default">已推工厂</label></div>
    <div id="total">总共 1 页, 1 条记录，每页 <select><option>15</option></select></div><div id="empty" hidden>抱歉，没有查询到相关的订单</div>
    <div class="footer fixed footer-toolbox df animated bounce fadeInUp">
      <div id="send" class="auth_订单管理_订单推送 cp bg-danger m-r-sm" style="cursor:pointer">订单推送</div>
      <div class="footer-fixed-btnBox"><button type="button" id="all">推送全部订单</button></div>
    </div>
    <div class="pagenate clearfix"><ul class="pagination pull-left"><li class="page-item m-l-md">
      <a id="selected"></a></li></ul></div>${pager}
    <table class="table table-condensed table-responsive">
      <tbody><tr><th></th><th>商品信息</th><th>数量</th><th>订单状态</th><th>买家信息</th></tr></tbody>
      <tbody class="no-translate" id="orders"></tbody>
    </table>${pager}
  </main><script>(${installList.toString()})(${JSON.stringify([samples.fresh])})</script>`;

export const editorHtml = `<!doctype html><meta charset="utf-8">
  <div class="el-radio-group" role="radiogroup">
    <label class="el-radio-button el-radio-button--normal is-active" role="radio" aria-checked="true">
      <input type="radio" class="el-radio-button__orig-radio" name="method" value="方式1" checked hidden>
      <span class="el-radio-button__inner">方式1</span></label>
    <label class="el-radio-button el-radio-button--normal" role="radio" aria-checked="false">
      <input type="radio" class="el-radio-button__orig-radio" name="method" value="方式2" hidden>
      <span class="el-radio-button__inner">方式2</span></label>
  </div>
  <div class="middle"><div class="overflow-auto"></div></div>
  <div class="bottom flex"><button type="button" id="cancel">取消</button>
    <button type="button" id="combined">修改并推送</button><button type="button" id="save">确定</button></div>
  <script>(${installEditor.toString()})()</script>`;
