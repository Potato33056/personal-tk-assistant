// Keep identifiers as text and spreadsheet formula characters inert.
export function csvCell(value) {
  let text=String(value??'');
  if(typeof value==='string'&&(/^[\s\p{Cf}\p{Cc}]*[=+\-@＝＋－＠]/u.test(text)||
      /^[\t\r\n]/.test(text)||/^(?:\d{15,}|0\d+)$/.test(text)))text="'"+text;
  return '"'+text.replaceAll('"','""')+'"';
}

export function saveCsv(blob,filename) {
  const link=document.createElement('a');
  link.download=filename;
  link.href=URL.createObjectURL(blob);
  try{document.body.append(link);link.click();}
  finally{link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);}
}

// Scope by the reading itself. Pagination creates new wrappers, while
// records from another store or refresh must never inherit a checkmark.
const identity=row=>row.record||row.shop;
export function exportRows({rows,chosen}) {
  return chosen?.size?rows.filter(r=>chosen.has(identity(r))):rows;
}

export function mountRowSelection(host,scope) {
  const {chosen,rows,visible}=scope;
  const button=host.querySelector('[data-read-csv]');
  const table=host.querySelector('.operations-scroll:is(.web-records,.money-stores) table');
  const retained=new Set(rows.map(identity));
  for(const item of chosen)if(!retained.has(item))chosen.delete(item);
  if(!table||!button||!visible.length)return;
  const check=(cell,label)=>{
    const input=document.createElement('input');
    input.type='checkbox';input.className='web-export-check';
    input.setAttribute('aria-label',label);
    cell.prepend(input);
    return input;
  };
  const all=check(table.tHead.rows[0].cells[0],'勾选本页');
  const clear=document.createElement('button');
  clear.type='button';clear.textContent='取消勾选';
  button.after(clear);
  const checks=Array.from(table.querySelectorAll(':scope > tbody > tr:not(.money-inline)'),(tr,i)=>{
    const row=visible[i],item=identity(row);
    const box=check(tr.cells[0],'勾选 '+(row.shop.name||row.shop.sellerId)+' '+(row.record?.record_id||row.shop.region));
    box.checked=chosen.has(item);
    box.onchange=()=>{if(box.checked)chosen.add(item);else chosen.delete(item);update();};
    return {box,item};
  });
  function update(){
    const total=checks.filter(({box})=>box.checked).length;
    all.checked=total===checks.length;
    all.indeterminate=total>0&&!all.checked;
    clear.hidden=!chosen.size;
    button.textContent=chosen.size?'导出已选 ('+chosen.size+')':'导出筛选结果 ('+rows.length+')';
    button.parentElement.querySelector('[data-csv-progress]').textContent='';
  }
  all.onchange=()=>{
    for(const {box,item} of checks){box.checked=all.checked;if(all.checked)chosen.add(item);else chosen.delete(item);}
    update();
  };
  clear.onclick=()=>{chosen.clear();for(const {box} of checks)box.checked=false;update();all.focus();};
  update();
}
