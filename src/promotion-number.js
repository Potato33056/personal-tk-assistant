// Arco InputNumber: 160cf0466d50caa95508:116–123,170–189,235–250.
// Step affects the next increment, not the grid of values a user may type.
function number(value){
  if(value==null||typeof value==='string'&&!value.trim())return null;
  const converted=Number(value);
  return Number.isFinite(converted)?converted:null;
}
function decimal(value){
  const [mantissa,exponent='0']=String(value).toLowerCase().split('e');
  const [integer,fraction='']=mantissa.split('.');
  return {units:BigInt(integer+fraction),scale:fraction.length-Number(exponent)};
}
function inputDecimal(value,converted){
  // Preserve a typed decimal until the final Number conversion, including rounding at a half boundary.
  const text=typeof value==='string'?value.trim():'';
  return decimal(converted!==0&&/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text)?text:converted);
}
const power=places=>10n**BigInt(places);
const align=(value,scale)=>value.units*power(scale-value.scale);
function add(left,right,direction){
  const scale=Math.max(left.scale,right.scale);
  return {units:align(left,scale)+BigInt(direction)*align(right,scale),scale};
}
function less(left,right){
  const scale=Math.max(left.scale,right.scale);
  return align(left,scale)<align(right,scale);
}
function bound(value,fallback){
  if(value==null||value==='')return fallback;
  const converted=Number(value);
  return Number.isNaN(converted)?fallback:converted;
}
function bounds(options){return {min:bound(options.min,-Infinity),max:bound(options.max,Infinity)};}
function clamp(value,{min,max}){
  if(Number.isFinite(min)&&less(value,decimal(min)))return decimal(min);
  if(Number.isFinite(max)&&less(decimal(max),value))return decimal(max);
  return value;
}
function finish(value,options){
  value=clamp(value,bounds(options));
  if(typeof options.precision==='number'&&Number.isFinite(options.precision)){
    // The source raises an explicit precision to the literal step's fractional width.
    const step=options.step===undefined?1:options.step;
    const precision=Math.max(String(step).split('.')[1]?.length??0,Math.trunc(options.precision));
    if(value.scale>precision){
      const divisor=power(value.scale-precision),negative=value.units<0n;
      const absolute=negative?-value.units:value.units;
      const rounded=absolute/divisor+(absolute%divisor*2n>=divisor?1n:0n);
      value={units:negative?-rounded:rounded,scale:precision};
    }
  }
  const result=Number(`${value.units}e${-value.scale}`);
  return Number.isFinite(result)?result:'';
}

export function normalizePromotionNumber(value,options={}){
  const converted=number(value);
  return converted===null?'':finish(inputDecimal(value,converted),options);
}

export function stepPromotionNumber(value,options={},direction=1){
  const converted=number(value),range=bounds(options);
  if(converted===null){
    // Both arrows initialize an empty value before applying any step.
    const initial=range.min===-Infinity||range.min<=0&&range.max>=0?0:range.min;
    return Number.isFinite(initial)?finish(decimal(initial),options):'';
  }
  const step=number(options.step===undefined?1:options.step);
  if(step===null)return finish(inputDecimal(value,converted),options);
  const sign=direction===-1||['minus','down','decrease','ArrowDown'].includes(direction)?-1:1;
  return finish(add(inputDecimal(value,converted),inputDecimal(options.step===undefined?1:options.step,step),sign),options);
}
