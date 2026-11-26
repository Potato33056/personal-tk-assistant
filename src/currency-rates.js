const rateSource='https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api';
const regionCurrencies=Object.freeze({
  CN:'CNY',US:'USD',MY:'MYR',VN:'VND',PH:'PHP',SG:'SGD',TH:'THB',JP:'JPY',
  ES:'EUR',GB:'GBP',DE:'EUR',FR:'EUR',IE:'EUR',SA:'SAR',IT:'EUR',ID:'IDR',UK:'GBP',
  NO:'NOK',BR:'BRL',MX:'MXN',PL:'PLN',NL:'EUR',BE:'EUR',CZ:'CZK',AT:'EUR',
  GR:'EUR',PT:'EUR',HU:'HUF'
});
const currencies=[
  ['CNY','人民币','¥','🇨🇳'],['USD','美元','$','🇺🇸'],['EUR','欧元','€','🇪🇺'],
  ['JPY','日元','¥','🇯🇵'],['GBP','英镑','£','🇬🇧'],['HKD','港币','HK$','🇭🇰'],
  ['SGD','新加坡元','S$','🇸🇬'],['MYR','马来西亚令吉','RM','🇲🇾'],['THB','泰铢','฿','🇹🇭'],
  ['VND','越南盾','₫','🇻🇳'],['PHP','菲律宾比索','₱','🇵🇭'],['IDR','印尼盾','Rp','🇮🇩'],
  ['KRW','韩元','₩','🇰🇷'],['AUD','澳元','A$','🇦🇺'],['CAD','加元','C$','🇨🇦'],
  ['NOK','挪威克朗','kr','🇳🇴'],['PLN','波兰兹罗提','zł','🇵🇱'],['CZK','捷克克朗','Kč','🇨🇿'],
  ['HUF','匈牙利福林','Ft','🇭🇺'],['BRL','巴西雷亚尔','R$','🇧🇷'],['MXN','墨西哥比索','$','🇲🇽'],
  ['INR','印度卢比','₹','🇮🇳'],['SAR','沙特里亚尔','﷼','🇸🇦']
].map(([code,name,symbol,flag])=>Object.freeze({code,name,symbol,flag}));
const supported=new Set(currencies.map(currency=>currency.code));
const southeastAsia=new Set(['MYR','VND','PHP','SGD','THB','IDR']);
const cachePrefix='tk-currency-rate:';
const dayKey=date=>date.toISOString().slice(0,10);
const validRate=rate=>typeof rate==='number'&&Number.isFinite(rate)&&rate>0;

export function currencyDefaults(region){
  const code=typeof region==='string'?region.replace(/^LOCAL-/,''):'';
  const currency=Object.hasOwn(regionCurrencies,code)?regionCurrencies[code]:undefined;
  return {chart:currency&&currency!=='CNY'?currency:'USD',calculator:currency||'CNY'};
}
export function currencyInfoForRegion(region){
  const code=regionCurrencies[String(region||'').toUpperCase().replace(/^LOCAL-/,'')];
  return currencies.find(currency=>currency.code===code);
}

export function currenciesForRegion(region){
  const preferred=currencyDefaults(region).chart;
  const [yuan]=currencies;
  if(southeastAsia.has(preferred)){
    const regional=currencies.filter(currency=>southeastAsia.has(currency.code)&&currency.code!==preferred);
    return [yuan,currencies.find(currency=>currency.code===preferred),...regional,
      ...currencies.filter(currency=>currency.code!=='CNY'&&!southeastAsia.has(currency.code))];
  }
  return [yuan,currencies.find(currency=>currency.code===preferred),
    ...currencies.filter(currency=>currency.code!=='CNY'&&currency.code!==preferred)];
}

export function createCurrencyRateClient({request=(...args)=>fetch(...args),storage,now=()=>new Date()}={}){
  const memory=new Map(),pending=new Map();
  let generation=0;
  function cacheGet(key){
    try{return memory.get(key)??JSON.parse(storage?.getItem(cachePrefix+key)??'null');}
    catch{return null;}
  }
  function cacheSet(key,data){
    const entry={data,timestamp:now().getTime()};
    memory.set(key,entry);
    try{storage?.setItem(cachePrefix+key,JSON.stringify(entry));}catch{/* Memory cache remains usable. */}
  }
  function clean(){
    const cutoff=now().getTime()-7*86400000;
    for(const [key,value] of memory)if(value.timestamp<cutoff)memory.delete(key);
    try{
      for(let index=(storage?.length??0)-1;index>=0;index--){
        const key=storage.key(index);
        if(key?.startsWith(cachePrefix)&&Number(cacheGet(key.slice(cachePrefix.length))?.timestamp??0)<cutoff)storage.removeItem(key);
      }
    }catch{/* Storage can be disabled by the browser. */}
  }
  function clear(){
    generation++;
    memory.clear();pending.clear();
    for(let index=(storage?.length??0)-1;index>=0;index--){
      const key=storage.key(index);
      if(key?.startsWith(cachePrefix))storage.removeItem(key);
    }
  }
  async function requestRates(base,version){
    const key=base.toLowerCase();
    try{
      const response=await request(`${rateSource}@${version}/v1/currencies/${key}.json`,{
        headers:{Accept:'application/json'},credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)
      });
      if(!response.ok)return null;
      const data=(await response.json())?.[key];
      return data&&typeof data==='object'&&!Array.isArray(data)?data:null;
    }catch{return null;}
  }
  async function current(base){
    if(!supported.has(base))return null;
    const key=`current:${dayKey(now())}:${base}`;
    const cached=cacheGet(key);
    if(cached)return cached.data;
    if(pending.has(key))return pending.get(key);
    const version=generation;
    const job=requestRates(base,'latest').then(rates=>{
      if(rates&&version===generation)cacheSet(key,rates);
      return rates;
    }).finally(()=>{if(pending.get(key)===job)pending.delete(key);});
    pending.set(key,job);
    return job;
  }
  async function history(base,target,days){
    if(!supported.has(base)||!supported.has(target)||!Number.isInteger(days)||days<1||days>365)return [];
    const key=`history:${base}:${target}:${days}`,cached=cacheGet(key),today=now();
    const lookup=rates=>rates?.[target.toLowerCase()];
    if(cached&&today.getTime()-cached.timestamp<3600000){
      const todayRate=lookup(await current(base));
      return cached.data.map(point=>point.date===dayKey(today)&&validRate(todayRate)?{...point,rate:todayRate}:point);
    }
    const dates=Array.from({length:days-1},(_,index)=>{
      const date=new Date(today);
      date.setDate(date.getDate()-days+1+index);
      return dayKey(date);
    });
    const version=generation;
    const daily=dates.map(async date=>({date,rate:lookup(await requestRates(base,date))}));
    const values=await Promise.all([...daily,current(base).then(rates=>({date:dayKey(today),rate:lookup(rates)}))]);
    const points=values.filter(point=>validRate(point.rate));
    if(version===generation)cacheSet(key,points);
    return points;
  }
  return {current,history,clean,clear};
}

export function evaluateCurrencyExpression(value){
  const normalized=value.replace(/\s+/g,'').replace(/(\d+\.?\d*)%/g,(_,percent)=>String(parseFloat(percent)/100));
  const terms=normalized.split(/([+-])/);
  let result=0,sign=1;
  for(const term of terms){
    if(term==='+'||term==='-'){sign=term==='+'?1:-1;continue;}
    if(!term)continue;
    const factors=term.split(/([*/])/);
    let subtotal=parseFloat(factors[0]);
    for(let index=1;index<factors.length;index+=2){
      const value=parseFloat(factors[index+1]);
      if(factors[index]==='*')subtotal*=value;
      else{
        if(value===0)throw new Error('除数不能为0');
        subtotal/=value;
      }
    }
    result+=sign*subtotal;
  }
  return result;
}

let storage;
try{storage=globalThis.localStorage;}catch{/* The extension can run without persistence. */}
const rates=createCurrencyRateClient({storage});
export const clearCurrencyRateCache=()=>rates.clear();

export function currencyTrendSummary(points){
  if(!points.length)return '';
  const first=points[0].rate,last=points.at(-1).rate,change=last-first;
  const sign=change>=0?'+':'';
  return `${sign}${change.toFixed(6)} (${sign}${(first?change/first*100:0).toFixed(2)}%)`;
}

function drawHistory(canvas,points){
  const context=canvas.getContext('2d');
  const width=canvas.width,height=canvas.height,gutter=44;
  const values=points.map(point=>point.rate),max=Math.max(...values),min=Math.min(...values);
  const gap=(max-min||Math.abs(max)||1)*.1,range=max-min+2*gap;
  const coordinates=points.map(({rate},index)=>[
    gutter+(points.length===1?.5:index/(points.length-1))*(width-gutter-24),
    14+(max+gap-rate)/range*(height-46)
  ]);
  context.font='13px system-ui';
  context.fillStyle='#64748b';context.strokeStyle='#94a3b8';context.lineWidth=1;
  context.beginPath();context.moveTo(gutter,10);context.lineTo(gutter,height-28);context.lineTo(width-16,height-28);context.stroke();
  for(const index of new Set([0,Math.floor((points.length-1)/2),points.length-1])){
    const [x]=coordinates[index];context.fillText(points[index].date.slice(5),Math.min(x-5,width-48),height-8);
  }
  context.strokeStyle='#1672bd';context.fillStyle='#1672bd';context.lineWidth=2;
  context.beginPath();
  for(const [index,[x,y]] of coordinates.entries())index===0?context.moveTo(x,y):context.lineTo(x,y);
  context.stroke();
  for(const [x,y] of coordinates){context.beginPath();context.arc(x,y,3,0,2*Math.PI);context.fill();}
  const detail=canvas.nextElementSibling;
  function show(index){detail.textContent=`${points[index].date} · 汇率 ${points[index].rate.toFixed(6)}`;}
  show(points.length-1);
  canvas.addEventListener('pointermove',event=>{
    const rect=canvas.getBoundingClientRect(),mouseX=(event.clientX-rect.left)*width/rect.width;
    const index=Math.max(0,Math.min(points.length-1,Math.round((mouseX-gutter)/(width-gutter-24)*(points.length-1))));
    show(index);
  });
}

let workspace;
export function mountCurrencyWorkspace(host,region){
  const previous=workspace;
  previous?.controller.abort();
  workspace=null;
  if(!host)return;
  const defaults=currencyDefaults(region),list=currenciesForRegion(region);
  const state=previous?.region===region?previous.state:{mode:'chart',base:'CNY',target:defaults.chart,from:'1',to:'',
    direction:'from',days:7,calculatorBase:defaults.calculator,expression:'100',calculations:[],error:''};
  const controller=new AbortController();
  const {signal}=controller;
  workspace={state,region,controller};
  const name=code=>list.find(currency=>currency.code===code)?.name??code;
  const options=selected=>list.map(({code,name,flag})=>
    `<option value="${code}" ${selected===code?'selected':''}>${flag} ${name} (${code})</option>`).join('');
  let revision=0,activeRate=null,calculatorRates=null;
  function render(){
    host.innerHTML=`<div class="secondary-workspace currency-workspace"><div class="toolbar currency-mode-tabs" aria-label="汇率模式">
      <button type="button" data-rate-mode="chart" aria-pressed="${state.mode==='chart'}">图表模式</button>
      <button type="button" data-rate-mode="calculator" aria-pressed="${state.mode==='calculator'}">计算器模式</button>
      </div><section class="surface currency-panel" aria-label="汇率计算">${state.mode==='chart'?chartMarkup():calculatorMarkup()}</section></div>`;
    if(state.mode==='chart')void loadChart();
    else void loadCalculator();
  }
  function chartMarkup(){
    return `<div class="fields currency-amounts">
      <div class="field currency-amount"><label class="field">源货币<select data-rate-base>${options(state.base)}</select></label>
        <input type="number" step="any" aria-label="源货币金额" data-rate-amount="from"></div>
      <div class="field currency-amount"><label class="field">目标货币<select data-rate-target>${options(state.target)}</select></label>
        <input type="number" step="any" aria-label="目标货币金额" data-rate-amount="to"></div>
      </div><div class="toolbar currency-conversion"><button type="button" data-rate-swap>交换货币</button><p role="status" data-rate-current></p></div>
      <div class="currency-history"><div class="currency-history-head"><h2>汇率走势</h2><div class="toolbar" aria-label="走势时间"><button type="button" data-rate-days="7" aria-pressed="${state.days===7}">近一周</button>
      <button type="button" data-rate-days="30" aria-pressed="${state.days===30}">近一个月</button></div></div>
      <div data-rate-history></div></div>`;
  }
  function convert(){
    if(validRate(activeRate)){
      const amount=parseFloat(state[state.direction]);
      if(state.direction==='from')state.to=Number.isNaN(amount)?'':(amount*activeRate).toFixed(2);
      else if(!Number.isNaN(amount))state.from=(amount/activeRate).toFixed(2);
    }
    for(const input of host.querySelectorAll('[data-rate-amount]')){
      if(input.value!==state[input.dataset.rateAmount])input.value=state[input.dataset.rateAmount];
    }
  }
  async function loadChart(){
    const update=++revision,{base,target,days}=state;
    const valid=()=>!signal.aborted&&update===revision;
    activeRate=null;convert();
    const current=host.querySelector('[data-rate-current]'),history=host.querySelector('[data-rate-history]');
    current.textContent='正在获取汇率…';
    history.textContent='加载中…';
    const getCurrent=rates.current(base).then(table=>{
      if(!valid())return;
      activeRate=table?.[target.toLowerCase()];
      current.textContent=validRate(activeRate)?`1.00 ${name(base)} = ${activeRate.toFixed(8)} ${name(target)}`:'无法获取汇率';
      convert();
    });
    const getHistory=rates.history(base,target,days).then(points=>{
      if(!valid())return;
      if(!points.length){history.textContent='暂无历史数据';return;}
      history.innerHTML=`<p data-rate-trend>${base}→${target} · 涨跌幅 ${currencyTrendSummary(points)}</p><canvas class="currency-chart" width="720" height="215" role="img" aria-label="历史汇率走势"></canvas><p class="muted"></p>`;
      drawHistory(history.querySelector('canvas'),points);
    });
    await Promise.all([getCurrent,getHistory]);
  }
  function calculatorMarkup(){
    const keys=['⌫','清空','%','/','7','8','9','*','4','5','6','-','1','2','3','+','0','.','='];
    return `<label class="field currency-calculator-base">基础货币<select data-rate-calc-base>${options(state.calculatorBase)}</select></label>
      <div class="split currency-calculator"><section class="currency-rate-list"><div class="table-wrap" data-rate-calculator-results></div></section><section class="currency-calculator-pad">
      <p aria-live="polite" data-rate-calculator-output></p>
      <p role="alert" data-rate-calculator-error></p>
      <div class="currency-keypad" aria-label="计算器键盘">
      ${keys.map(key=>`<button type="button" data-rate-key="${key}" ${key==='='?'class="primary"':''}>${key}</button>`).join('')}</div>
      <div data-rate-calculations></div></section></div>`;
  }
  function renderCalculation(){
    host.querySelector('[data-rate-calculator-output]').textContent=`${name(state.calculatorBase)} ${state.expression}`;
    host.querySelector('[data-rate-calculator-error]').textContent=state.error;
    const history=host.querySelector('[data-rate-calculations]');
    history.replaceChildren();
    if(state.calculations.length){
      const heading=document.createElement('h3');heading.textContent='计算历史';
      const clear=document.createElement('button');clear.type='button';clear.dataset.rateClear='';clear.textContent='清空历史';
      const actions=document.createElement('div');actions.className='toolbar';
      for(const [index,item] of state.calculations.entries()){
        const button=document.createElement('button');button.type='button';button.dataset.rateCalculation=index;
        button.textContent=`${item.expression} = ${item.result}`;actions.append(button);
      }
      history.append(heading,clear,actions);
    }
    const results=host.querySelector('[data-rate-calculator-results]');
    if(calculatorRates===null){results.textContent='正在获取汇率…';return;}
    const amount=parseFloat(state.expression)||0;
    results.innerHTML=`<table aria-label="各币种金额"><thead><tr><th>货币</th><th>金额</th><th>汇率</th></tr></thead>
      <tbody>${list.map(({code,name,symbol,flag})=>{
        const rate=code===state.calculatorBase?1:calculatorRates[code.toLowerCase()];
        return `<tr data-rate-currency="${code}"><td><button type="button" aria-pressed="${code===state.calculatorBase}">${flag} ${name}</button></td>
          <td>${validRate(rate)?(amount*rate).toFixed(2):'0.00'} ${symbol}</td>
          <td>${code!==state.calculatorBase&&validRate(rate)?rate.toFixed(4):'—'}</td></tr>`;
      }).join('')}</tbody></table>`;
  }
  async function loadCalculator(){
    const update=++revision;
    calculatorRates=null;renderCalculation();
    const table=await rates.current(state.calculatorBase);
    if(signal.aborted||update!==revision)return;
    calculatorRates=table??{};renderCalculation();
  }
  function applyKey(key){
    let expression=state.expression;
    state.error='';
    if(/^\d$/.test(key))expression=expression==='0'||!expression?key:expression+key;
    else if(['+','-','*','/','%'].includes(key))expression=expression.replace(/[+*/%\-]$/,'')+key;
    else if(key==='.'&&!expression.includes('.'))expression+='.';
    else if(key==='⌫')expression=expression.slice(0,-1)||'0';
    else if(key==='清空')expression='0';
    else if(key==='='){
      try{
        const result=String(evaluateCurrencyExpression(expression));
        state.calculations=[{expression,result},...state.calculations].slice(0,10);
        expression=result;
      }catch(error){state.error='计算错误: '+error.message;}
    }
    state.expression=expression;renderCalculation();
  }
  host.addEventListener('input',event=>{
    const direction=event.target.dataset.rateAmount;
    if(!direction)return;
    state.direction=direction;state[direction]=event.target.value;convert();
  },{signal});
  host.addEventListener('change',event=>{
    const target=event.target;
    if(target.hasAttribute('data-rate-base')){state.base=target.value;void loadChart();}
    if(target.hasAttribute('data-rate-target')){state.target=target.value;void loadChart();}
    if(target.hasAttribute('data-rate-calc-base')){state.calculatorBase=target.value;void loadCalculator();}
  },{signal});
  host.addEventListener('click',event=>{
    const currency=event.target.closest('[data-rate-currency]');
    if(currency){
      state.calculatorBase=currency.dataset.rateCurrency;
      host.querySelector('[data-rate-calc-base]').value=state.calculatorBase;
      void loadCalculator();
      return;
    }
    const button=event.target.closest('button');
    if(!button)return;
    const action=button.dataset;
    if(action.rateMode&&action.rateMode!==state.mode){
      state.mode=action.rateMode;
      if(state.mode==='chart')Object.assign(state,{base:'CNY',target:defaults.chart,from:'1',to:'',direction:'from',days:7});
      else Object.assign(state,{calculatorBase:defaults.calculator,expression:'100',calculations:[],error:''});
      render();
      host.querySelector(`[data-rate-mode="${state.mode}"]`)?.focus();
    }else if(action.rateSwap!==undefined){[state.base,state.target]=[state.target,state.base];render();}
    else if(action.rateDays&&Number(action.rateDays)!==state.days){state.days=Number(action.rateDays);render();}
    else if(action.rateKey)applyKey(action.rateKey);
    else if(action.rateClear!==undefined){state.calculations=[];renderCalculation();}
    else if(action.rateCalculation!==undefined){state.expression=state.calculations[Number(action.rateCalculation)].result;renderCalculation();}
  },{signal});
  document.addEventListener('keydown',event=>{
    if(!host.isConnected||state.mode!=='calculator'||event.ctrlKey||event.metaKey||event.altKey)return;
    const control={Enter:'=',Escape:'清空',Backspace:'⌫'}[event.key];
    if(event.key==='Enter'&&event.target instanceof HTMLButtonElement)return;
    if(control||/^[\d.+*/=\-]$/.test(event.key)){event.preventDefault();applyKey(control||event.key);}
  },{signal});
  rates.clean();render();
}
