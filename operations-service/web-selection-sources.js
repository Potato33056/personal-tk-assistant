import {operationsEscape as e} from '../src/operations-ui.js';
import {picture} from './web-products.js';
import {fenText,medianText,sameQuoteItem,sourceDetails} from './web-selection-source-model.js';

const names={available:'国内有货',low:'利润不够',unknown:'模拟同款'};
function label({supply,quote,owner}){
  if(!quote)return '国内同款';
  if(!quote.count)return owner?'暂无同款'+(quote.profit!=null?'<small>利润 '+fenText(quote.profit)+'</small>':''):'暂无模拟同款';
  return `<b>${owner&&supply==='unknown'?'同款待核对':names[supply]} · ${quote.count} 家</b>
    <small>进价 ${medianText(quote.medianTwice)} · 利润 ${fenText(quote.profit)}</small>`;
}
export function sourceControl(row){
  if(row.owner&&!row.quote)return '<span>暂无报价</span>'+(row.estimate?.profit!=null?'<small>利润 '+fenText(row.estimate.profit)+'</small>':'');
  return `<button type="button" data-selection-source="${row.supply||'new'}" aria-haspopup="dialog"
    aria-expanded="false" aria-controls="sample-sources" title="${row.owner?'查看自备报价':'查看本机模拟货源'}">${label(row)}</button>`;
}
function markup(row,{offers}){
  const details=offers.map(offer=>{
    const url='/tk/selection/sample/'+row.site+'/'+row.id+'/'+offer.id;
    return `<li>${picture({illustration:row.illustration})}<div>
      <div class="selection-offer-name">${e(offer.name)}</div>
      <div class="selection-amounts"><span>拿货 ${fenText(offer.buy)}</span><span>成本 ${fenText(offer.cost)}</span>
        <span data-tone="${offer.profit===null?'neutral':offer.profit<0?'danger':'good'}">利润 ${fenText(offer.profit)}</span></div>
      ${row.owner?'':`<a href="${url}" target="_blank" rel="noopener noreferrer" aria-label="打开链接 · ${e(offer.name)}">打开链接 ↗</a>`}
    </div></li>`;
  }).join('');
  if(row.owner)return `<p class="selection-source-note">自备报价 · 可确认同款的前十条候选，缺少总成本时利润留空。</p>
    ${offers.length?`<ul tabindex="0" aria-label="自备国内货源">${details}</ul>`:'<p role="status">清单没有确认的同款。</p>'}`;
  return `<p class="selection-source-note">本机模拟 · 仅打开样例，未查询 1688。金额仅供演示。</p>
    ${offers.length?`<ul tabindex="0" aria-label="模拟国内货源">${details}</ul>`:'<p role="status">本机没有这件商品的同款样例。</p>'}`;
}

export function sourcePanel(form,{request,expired,preview}){
  const panel=document.createElement('div');
  panel.className='selection-sources';
  panel.popover='auto';
  panel.id='sample-sources';
  panel.setAttribute('role','dialog');
  panel.setAttribute('aria-labelledby','selection-source-title');
  panel.innerHTML=`<header><h3 id="selection-source-title">国内货源</h3>
    <span></span><button type="button" data-source-close aria-label="关闭货源" autofocus>×</button></header>
    <div class="selection-source-body"></div>`;
  form.append(panel);
  const body=panel.querySelector('.selection-source-body'),close=panel.querySelector('[data-source-close]');
  const remembered=new Map();
  let current;
  const active=entry=>entry===current&&form.isConnected&&entry.button.isConnected&&panel.matches(':popover-open');
  const dismiss=()=>{
    const button=current?.button;
    if(panel.matches(':popover-open'))panel.hidePopover();
    if(button?.isConnected)button.focus({preventScroll:true});
  };
  panel.addEventListener('beforetoggle',event=>{
    if(event.newState!=='closed')return;
    current?.button.setAttribute('aria-expanded','false');
    current=null;
    body.replaceChildren();
  });
  close.addEventListener('click',dismiss);
  panel.addEventListener('keydown',event=>{
    if(event.key!=='Escape')return;
    event.preventDefault();event.stopPropagation();dismiss();
  });
  async function load(entry){
    const {row,button}=entry;
    body.innerHTML='<p role="status">正在读取本机货源…</p>';
    try{
      const reply=await request('selection/sources',{site:row.site,id:row.id});
      if(!active(entry))return;
      const data=sourceDetails(reply,row);
      if(!row.quote){
        row.supply=data.supply;
        row.quote=data.quote;
        remembered.set(row.id,row);
        button.dataset.selectionSource=row.supply;
        button.innerHTML=label(row);
      }
      body.innerHTML=markup(row,data);
      if(preview)body.querySelectorAll('li a').forEach((link,i)=>preview(link,row,data.offers[i]));
    }catch(err){
      if(!active(entry))return;
      if(err.status===401){dismiss();return expired();}
      body.innerHTML='<p role="status">未读到完整的本机货源。</p><button type="button">重试</button>';
      const retry=body.querySelector('button');
      retry.addEventListener('click',()=>{
        close.focus({preventScroll:true});
        void load(entry);
      },{once:true});
    }
  }
  return {
    show(button,row){
      if(!row||!form.isConnected)return;
      if(panel.matches(':popover-open'))dismiss();
      panel.querySelector('header span').textContent='商品售价 '+(row.yuan==null?'—':'≈ '+fenText(Math.round(row.yuan*100)));
      current={button,row};
      button.setAttribute('aria-expanded','true');
      panel.showPopover({source:button});
      void load(current);
    },
    merge(rows){
      const previous=new Map(remembered);
      remembered.clear();
      for(const row of rows){
        const last=previous.get(row.id);
        if(!last||row.quote||!sameQuoteItem(last,row))continue;
        row.supply=last.supply;
        row.quote=last.quote;
        remembered.set(row.id,row);
      }
      return rows;
    },
    close(reset=false){
      if(reset)remembered.clear();
      if(panel.matches(':popover-open'))panel.hidePopover();
    }
  };
}
