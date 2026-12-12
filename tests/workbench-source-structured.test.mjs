import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSupplierProduct} from '../src/workbench-page-source.js';
import {screenWorkbenchSource} from '../src/workbench-executor.js';

const sourceId='74215',url='https://www.shein.com.mx/Funda-p-'+sourceId+'.html';
const title='Funda para iPhone',category='Fundas para teléfonos móviles';
const fields=[['Tipo','Funda para teléfono'],['Material','TPU']];
function inline(details=fields,id=sourceId,canonical=sourceId,full){
  const rows=list=>list.map(([attr_name,attr_value])=>({attr_name,attr_value}));
  const productDescriptionInfo={productDetails:rows(details),completeProductDetails:full&&rows(full)};
  const productInfo={goods_id:id,goods_name:title,cate_name:category,productDescriptionInfo};
  const raw={canonicalInfo:{goods_id:canonical},modules:{productInfo}};
  return 'window.gbRawData = '+JSON.stringify(raw)+'; window.OTHER = true;';
}

async function read(script,{collectionDetails=true,gate='',dom='Material:\nLana'}={}){
  let now=0,clicks=0;
  const window={};
  const element=innerText=>({innerText,getClientRects:()=>[{}],closest:()=>null,querySelectorAll:()=>[]});
  const description={...element('Descripción'),getAttribute:key=>key==='aria-expanded'?String(clicks>0):null,
    click(){clicks++;}};
  const document={
    scripts:script?[{src:'',textContent:script}]:[],
    querySelector:()=>null,
    querySelectorAll(selector){
      if(gate&&selector.includes(gate))return [element('')];
      if(selector.includes('[data-testid=product-title]'))return [element(title)];
      if(selector.startsWith('.product-intro__breadcrumb'))return [element(category)];
      if(selector==='button,[role="button"]')return [description];
      if(selector.startsWith('.product-intro__attr')&&clicks)return [element(dom)];
      return [];
    }
  };
  const isolated=vm.runInNewContext('('+readSupplierProduct.toString()+')',{
    URL,location:new URL(url),document,window,getComputedStyle:()=>({visibility:'visible'}),
    Date:{now:()=>now},setTimeout(callback,ms){now+=ms;callback();}
  });
  const result=await isolated(sourceId,{expectedUrl:url,requireImage:false,collectionDetails});
  assert.deepEqual(window,{},'inline page code must never run');
  return {result,clicks};
}

test('matching SHEIN details are read directly without opening the description',async()=>{
  const script=inline([...fields,['Color','Azul } claro']]);
  for(const body of [script,'\n    '+script.replace('; window.OTHER = true;', '\n    document.dispatchEvent(new Event("ready"))')]){
    const {result,clicks}=await read(body);
    assert.equal(clicks,0);
    assert.equal(result.sourceId,sourceId);
    assert.equal(result.collectionDetailsReady,true);
    assert.match(result.features,/TPU/);
    assert.equal(screenWorkbenchSource(result).accepted,true);
  }
});

test('structured attributes retain composition, included accessory and finish exclusions',async()=>{
  for(const [name,value,term] of [['Composición','100% Cachemira','cachemira'],
    ['Accesorios incluidos','Correa','correa'],['Acabado','Espejo','espejo']]){
    const {result,clicks}=await read(inline([...fields,[name,value]]));
    assert.equal(clicks,0);
    const screened=screenWorkbenchSource(result);
    assert.equal(screened.accepted,false);
    assert.equal(screened.matchedTerm,term);
  }
});

test('missing, malformed, executable or incomplete data falls back to the original DOM screening',async()=>{
  for(const script of ['', 'window.gbRawData = {"modules":', 'window.gbRawData = (window.ran = true, {});',
    inline([]),inline([['Color','Azul']]),inline([['Material','Cargando...']])]){
    const {result,clicks}=await read(script);
    assert.equal(clicks,1);
    assert.equal(result.collectionDetailsReady,true);
    assert.equal(screenWorkbenchSource(result).matchedTerm,'lana');
  }
});

test('neither a mismatched product ID nor a conflicting canonical ID can authorize the item',async()=>{
  for(const script of [inline(fields,'83216'),inline(fields,sourceId,'83216'),inline()+'\n'+inline(fields,'83216')]){
    const {result,clicks}=await read(script);
    assert.equal(result.scopeChanged,true);
    assert.equal(result.requestNotSent,true);
    assert.equal(clicks,0);
  }
});

test('DOM fallback retains material and accessory warnings from incomplete same-ID fields',async()=>{
  const dom='Tipo:\nFunda para teléfono';
  const partial=await read(inline([['Material','Lana']]),{dom});
  assert.equal(partial.clicks,1);
  assert.equal(screenWorkbenchSource(partial.result).matchedTerm,'lana');
  const extra=inline(fields,sourceId,sourceId,[...fields,['Accesorios','Correa']]);
  const full=await read(extra,{dom});
  assert.equal(full.clicks,1);
  assert.equal(screenWorkbenchSource(full.result).matchedTerm,'correa');
});

test('grouped values on a folded page match the individual SHEIN attribute rows',async()=>{
  const grouped=[...fields,['Características','Antihuellas, Ligero'],['Color','Azul "claro" {1}']];
  const full=[...fields,['Características','Antihuellas'],['Características','Ligero'],grouped.at(-1)];
  const {result,clicks}=await read(inline(grouped,Number(sourceId),sourceId,full));
  assert.equal(clicks,0);
  assert.match(result.features,/Antihuellas, Ligero/);
  assert.match(result.features,/Azul "claro" \{1\}/);
});

test('login and captcha gates take priority over matching structured details',async()=>{
  for(const gate of ['input[type=password]','iframe[src*=captcha]']){
    const {result,clicks}=await read(inline(),{gate});
    assert.equal(result.verification,true);
    assert.equal(result.requestNotSent,true);
    assert.equal(clicks,0);
  }
});

test('ordinary source reads do not consume collection-only fields or expand the description',async()=>{
  const {result,clicks}=await read(inline(),{collectionDetails:false});
  assert.equal(result.title,title);
  assert.equal(result.features,'');
  assert.equal(result.collectionDetailsReady,undefined);
  assert.equal(clicks,0);
});
