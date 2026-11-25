// 5tPBU PRODUCT_SELECTION_MAIN_WORLD_CODE: committed React table only, no DOM/whole-store fallback.
export function readNativeProductSelectionInPage(expectedUrl){
  const unavailable=error=>({status:'unavailable',products:[],selectedProductIds:[],error}),loading=()=>({status:'loading',products:[],selectedProductIds:[],error:'商品列表正在加载，请稍后重试'});
  const now=typeof performance!=='undefined'&&typeof performance.now==='function'?()=>performance.now():()=>Date.now(),deadline=now()+4,budgetExceeded={};let visits=0;
  const check=()=>{if(now()>deadline)throw budgetExceeded;},visit=()=>{if(++visits>2048)throw budgetExceeded;if((visits&15)===0)check();};
  try{
    if(location.href!==expectedUrl)return unavailable('商品页面已变化，请重新读取');
    const container=document.querySelector('#product-table-container'),table=container?.querySelector('table');if(!container||!table||container.getAttribute('aria-busy')==='true')return loading();
    const key=Object.keys(table).find(name=>name.startsWith('__reactFiber$'));if(!key)return unavailable('无法识别商品列表状态，请刷新官方页面后重试');
    const attached=table[key];let root=attached,depth=0;const ancestorsSeen=new Set();
    while(root?.return){visit();if(++depth>256||ancestorsSeen.has(root))return unavailable('商品列表层级异常，请刷新后重试');ancestorsSeen.add(root);root=root.return;}
    const current=root?.stateNode?.current;if(!current)return unavailable('无法读取已提交的商品列表，请刷新后重试');
    const candidates=new Set(),pending=[{fiber:attached,depth:0}];
    while(pending.length){const item=pending.pop();if(!item.fiber||candidates.has(item.fiber))continue;visit();if(item.depth>256)return unavailable('商品列表层级异常，请刷新后重试');candidates.add(item.fiber);if(item.fiber.return)pending.push({fiber:item.fiber.return,depth:item.depth+1});if(item.fiber.alternate)pending.push({fiber:item.fiber.alternate,depth:item.depth});}check();
    const stack=[{fiber:current,parent:null,depth:0}],seen=new Set();let found=null;
    while(stack.length){const entry=stack.pop(),fiber=entry.fiber;if(!fiber||seen.has(fiber))continue;visit();if(entry.depth>256)return unavailable('商品列表结构超出读取范围，请刷新后重试');seen.add(fiber);if(fiber.stateNode===table){found=entry;break;}
      let sibling=fiber.child;const siblingsSeen=new Set();while(sibling){visit();if(siblingsSeen.has(sibling))return unavailable('商品列表结构异常，请刷新后重试');siblingsSeen.add(sibling);if(candidates.has(sibling))stack.push({fiber:sibling,parent:entry,depth:entry.depth+1});sibling=sibling.sibling;}}
    check();if(!found)return loading();let candidate=null;
    for(let cursor=found;cursor;cursor=cursor.parent){visit();const props=cursor.fiber.memoizedProps;if(!props)continue;if(props.loading===true||props.loading?.spinning===true)return loading();if(props.rowKey==='product_id'&&!candidate&&Array.isArray(props.data)&&Array.isArray(props.rowSelection?.selectedRowKeys))candidate=props;}
    if(!candidate)return unavailable('官方商品列表结构已变化，暂时无法读取勾选信息');if(candidate.data.length>1000||candidate.rowSelection.selectedRowKeys.length>1000)return unavailable('商品数量超出当前页读取范围');
    const products=[],ids=new Set();
    for(let i=0;i<candidate.data.length;i++){if((i&31)===0)check();const item=candidate.data[i];if(!item||typeof item.product_id!=='string'||!/^\d+$/.test(item.product_id)||ids.has(item.product_id))return unavailable('商品 ID 数据异常，请刷新后重试');ids.add(item.product_id);const product={productId:item.product_id};if(typeof item.product_name==='string')product.productName=item.product_name.slice(0,1000);
      const cover=item.image&&(item.image.thumb_url_list?.[0]||item.image.url_list?.[0])||item.image_url||item.product_pic;if(typeof cover==='string'&&cover.length<=8192&&/^https?:\/\//i.test(cover))product.imageUrl=cover;products.push(product);}
    const selectedProductIds=[],selected=new Set();
    for(let i=0;i<candidate.rowSelection.selectedRowKeys.length;i++){if((i&31)===0)check();const id=candidate.rowSelection.selectedRowKeys[i];if(typeof id!=='string'||!ids.has(id))return unavailable('勾选商品与当前页不一致，请重新读取');if(!selected.has(id)){selected.add(id);selectedProductIds.push(id);}}
    const result={status:'ready',products,selectedProductIds},pagination=candidate.pagination;if(pagination&&typeof pagination==='object'){
      if(!Number.isSafeInteger(pagination.current)||pagination.current<1||!Number.isSafeInteger(pagination.pageSize)||pagination.pageSize<1||products.length>pagination.pageSize)return unavailable('当前页分页状态不完整，请稍后重试');result.pagination={current:pagination.current,pageSize:pagination.pageSize};if(Number.isSafeInteger(pagination.total)&&pagination.total>=0)result.pagination.total=pagination.total;}
    check();return result;
  }catch(error){return unavailable(error===budgetExceeded?'商品列表读取繁忙，请稍后重试':'读取商品勾选信息失败，请刷新官方页面后重试');}
}

// bgpUO:101–137 title tool uses rendered native rows and the actual checked-row class.
export function readNativeProductTitleInPage(expectedUrl){
  if(location.href!==expectedUrl)return null;
  const rows=[...document.querySelectorAll('span[data-id="product.manage.table.columns.id"]')].map(element=>({id:element.textContent?.split(':')[1]?.trim(),tr:element.closest('tr')})).filter(row=>row.id&&row.tr);
  const visibleIds=rows.map(row=>row.id),selectedIds=rows.filter(row=>row.tr.classList.contains('core-table-row-checked')).map(row=>row.id);
  if(selectedIds.length)return {visibleIds,selectedIds,targetIds:selectedIds,salesCount:0};
  const column=[...document.querySelectorAll('th')].findIndex(node=>['销量','Sales'].some(label=>(node.innerText||node.textContent||'').includes(label)));let salesCount=0;
  const targetIds=rows.filter(row=>{if(column<0)return true;const text=(row.tr.querySelector(`td:nth-child(${column+1})`)?.textContent||'').trim(),match=text.match(/([\d.]+)\s*([KM]?)/i),sold=match?Math.round(parseFloat(match[1])*(match[2].toUpperCase()==='K'?1000:match[2].toUpperCase()==='M'?1000000:1)):0;if(sold>0){salesCount++;return false;}return true;}).map(row=>row.id);
  return {visibleIds,selectedIds,targetIds,salesCount};
}
