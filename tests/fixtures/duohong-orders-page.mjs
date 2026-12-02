export const duohongOrders=[
  ['987654321098765431','TikTok_TEST-1_墨西哥',[
    ['Funda simulada A','17380111585089275504','[A, iPhone 15 Pro Max','520005-二合一光面菲林壳-苹果15PROMAX-透明[0]-DEMO',1],
    ['Funda simulada B','17380111585089275505','Blanco con puntos negros, Galaxia S23FE','520005----无图',2]
  ]],
  ['987654321098765432','TikTok_TEST-2_墨西哥',[
    ['Funda simulada C','17380111585089275506','Rosa, iPhone 16','520005----6',3]
  ]]
];
function script(orders){
  window.fixtureWrites=0;
  window.fixturePages=0;
  window.fixtureStatusClicks=0;
  let status='待审核';
  const tabs=Array.from(document.querySelectorAll('#orderV2 .statusTab > label'));
  const paginators=Array.from(document.querySelectorAll('#orderV2 .el-pagination'));
  for(const button of document.querySelectorAll('.write'))button.onclick=()=>window.fixtureWrites++;
  const updatePaginator=(paginator,page)=>{
    for(const number of paginator.querySelectorAll('.el-pager li')){
      number.classList.toggle('active',Number(number.textContent)===page);
    }
    paginator.querySelector('.btn-prev').disabled=page===1;
    paginator.querySelector('.btn-next').disabled=page===2;
  };
  const draw=(page,delayLines=false)=>{
    const [id,shop,products]=orders[status==='待确认'?1:page-1];
    const rows=products.map(([title,sku,attributes,code,quantity],index)=>{
      const productImage = index === 0 ? '<img alt="款式图" width="48" height="48" src="/fixture-artwork-0.jpeg">' : '';
      const rowImage = index === 1 ? '<span data-fixture-thumbnail style="display:block;width:48px;height:48px;background-image:url(/fixture-artwork-1.jpeg?variant=1)"></span>' : '';
      return '<tr class="dropDiv"><td>'+rowImage+'</td><td>'+productImage+'<div class="product"><a title="'+title+'">'+title+'</a><input type="text" value="'+code+'"> <span>'+attributes+'</span> '+
      '<span title="'+sku+'">SKUID:'+sku+'</span><span title="17380115589408818800">商品ID:17380115589408818800</span>'+
      '<img alt="复制商品ID" title="复制商品ID"></div></td><td><div title="数量"><input type="number" min="1" value="'+quantity+'"></div></td>'+
      '<td><img alt="修改子订单New" title="修改子订单New"><button class="write">修改并推送</button></td><td>已付款</td></tr>';
    }).join('');
    const tbody=document.querySelector('#fixture-order');
    const oldLines=tbody.querySelector('.box-body > table > tbody')?.innerHTML;
    const notes=status==='待确认'?'<div><i class="fa fa-flag">&#xf024;</i> 定制款，待联系买家</div>':
      '<div><i class="fa fa-flag">&#xf024;</i><span>待买家回复</span></div>'+
      '<div><i class="fa fa-commenting">&#xf27a;</i> La personalización sería: S.Y</div>';
    tbody.innerHTML=status==='售后完成'?'<tr><td colspan="5">抱歉，没有查询到相关的订单</td></tr>':
      '<tr><td colspan="2"><input type="checkbox"><a>'+shop+'</a> '+id+
      '<img title="复制订单号" alt="复制订单号"></td><td>合计：3</td><td><button>已付款</button></td>'+
      '<td><div>PRIVATE-FIXTURE-RECIPIENT</div>'+notes+'<div><i class="fa fa-flag">&#xf024;</i></div>'+
      '<div>PRIVATE-FIXTURE-ADDRESS</div></td></tr><tr><td colspan="99"><div class="box-body no-padding"><table><tbody>'+
      (delayLines?oldLines:rows)+'</tbody></table></div></td></tr>';
    const attachWriteChecks=()=>document.querySelectorAll('.dropDiv .write').forEach(button=>button.onclick=()=>window.fixtureWrites++);
    attachWriteChecks();
    if(delayLines)setTimeout(()=>{
      tbody.querySelector('.box-body > table > tbody').innerHTML=rows;
      attachWriteChecks();
    },260);
    updatePaginator(paginators[0],page);
    if(delayLines)setTimeout(()=>updatePaginator(paginators[1],page),120);
    else updatePaginator(paginators[1],page);
  };
  for(const paginator of paginators){
    paginator.querySelector('.btn-next').onclick=()=>{window.fixturePages++;setTimeout(()=>draw(2,true),180);};
    paginator.querySelector('.btn-prev').onclick=()=>{window.fixturePages++;setTimeout(()=>draw(1),180);};
  }
  for(const tab of tabs)tab.onclick=()=>{
    window.fixtureStatusClicks++;
    for(const peer of tabs)peer.classList.toggle('active',peer===tab);
    status=tab.dataset.status;
    const root=document.querySelector('#orderV2');
    root.setAttribute('aria-busy','true');
    setTimeout(()=>{draw(1);root.removeAttribute('aria-busy');},220);
  };
  draw(1);
}
const paginator='<div class="pull-right el-pagination is-background">'+
  '<button type="button" class="btn-prev"><i class="el-icon el-icon-arrow-left"></i></button>'+
  '<ul class="el-pager"><li class="number active">1</li><li class="number">2</li></ul>'+
  '<button type="button" class="btn-next"><i class="el-icon el-icon-arrow-right"></i></button></div>';
export function makeDuohongOrderPage(orders=duohongOrders){
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>我的订单(新版本V6)</title></head><body>'+
  '<header><span>欢迎您,</span><span>TEST_ACCOUNT</span><span id="company">公司id:654321</span></header>'+
  '<div id="orderV2"><div class="btn-group statusTab status-wp">'+
  ['全部','待审核','待推送','待推送云仓','推送中','推送失败','已推工厂','售后完成','待确认'].map(label=>
    '<label data-status="'+label+'" class="btn btn-default buttons_bgc'+(label==='待审核'?' active':'')+'"><span>'+label+
    (label==='待审核'?' <i title="待审核订单">&#xf059;</i> <span class="badge">16</span>':'')+'</span></label>').join('')+'</div>'+
  '<label>筛选店铺<select id="shop-filter"><option>全部店铺</option><option>模拟店铺</option></select></label>'+
  '<div>全部 总共 2 页, 16 条记录, 已选：0 条记录，每页 <select aria-label="每页"><option selected>15</option></select> 条记录</div>'+paginator+
  '<table class="table table-condensed table-responsive"><thead><tr><th></th><th>商品信息</th><th>数量</th><th>订单状态</th><th>买家信息</th></tr></thead><tbody id="fixture-order" class="no-translate"></tbody></table>'+
  paginator+'<button class="write">订单推送</button><button class="write">保存</button></div>'+
  '<script>('+script.toString()+')('+JSON.stringify(orders)+')</script></body></html>';
}
