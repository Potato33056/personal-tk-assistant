import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {erpPage} from '../src/workbench-page-erp.js';
import {inspectPage} from '../src/workbench-page-collector.js';
import {readSupplierProduct} from '../src/workbench-page-source.js';
import {screenWorkbenchSource} from '../src/workbench-executor.js';

const accountId='fixture-timeout-account',sourceId='74215',shop='MX fixture shop';
const erpUrl='https://erp.91miaoshou.com/tiktok/collect_box/items';
const buttonSelector='button,[role=button]';
const checkedInput=(checked=true)=>({checked});
const element=(textContent,selectors={},overrides={})=>({
  textContent,isConnected:true,parentElement:null,classList:[],
  closest:()=>null,contains:()=>false,getClientRects:()=>[{}],click:()=>{},
  querySelectorAll:selector=>selectors[selector]??[],
  ...overrides
});
const isolated=(fn,globals)=>vm.runInNewContext('('+fn.toString()+')',globals);
const getComputedStyle=()=>({visibility:'visible',opacity:'1'});

function erpFixture(document,browserState={}){
  let now=0;
  class HTMLInputElement {
    set value(value){this.entered=value;}
    dispatchEvent(){}
    getClientRects(){return [{}];}
  }
  const run=isolated(erpPage,{
    location:new URL(erpUrl),URL,document,getComputedStyle,HTMLInputElement,Event,
    __tkWorkbenchEditor:browserState,Date:{now:()=>now},
    setTimeout(callback,ms){now+=ms;callback();},
    async fetch(path){
      assert.equal(path,'/api/auth/account/getAccountInfo');
      return {ok:true,json:async()=>({result:'success',accountId})};
    }
  });
  return {now:()=>now,makeInput:()=>new HTMLInputElement(),
    run:(action,details={})=>run({action,sourceId,shop,scope:{url:erpUrl,accountId},...details})};
}

test('default ERP DOM wait stops at nine seconds before sending a missing-dialog submission',async()=>{
  const f=erpFixture(element(''));
  const result=await f.run('publishSubmit');
  assert.equal(f.now(),9000);
  assert.match(result.error,/未找到妙手发布确认窗口/);
  assert.equal(result.requestNotSent,true);
  assert.equal(result.outcomeUnknown,false);
});

test('store association result allows twelve seconds starting at confirmation and preserves uncertainty on timeout',async()=>{
  const all=element('全部',{}, {querySelector:()=>checkedInput()});
  const mexico=element('墨西哥',{}, {querySelector:()=>checkedInput()});
  const target=element(shop,{}, {querySelector:()=>checkedInput(selected),click:()=>{selected=!selected;}});
  let selected=false,selectorOpen=false,confirmedAt;
  const confirm=element('确定',{}, {click:()=>{confirmedAt=f.now();}});
  const selector=element('选择店铺',{
    'label.jx-radio:has(input[type=radio])':[all,mexico],
    'label.jx-checkbox':[target],
    [buttonSelector]:[confirm]
  });
  const row=element('货源：('+sourceId+')',{
    [buttonSelector]:[element('选择店铺',{}, {click:()=>{selectorOpen=true;}})]
  });
  const inputLabel=element('货源ID',{}, {matches:selector=>selector==='label'});
  const field=element('',{}, {children:[inputLabel],querySelectorAll:()=>[input]});
  const base=element('',{
    'label:has(input[value="notPublished"])':[all],'.jx-form-item':[field],
    '.pro-virtual-table__row':[row],[buttonSelector]:[element('搜索')]
  });
  const f=erpFixture({querySelectorAll(css){
    if(css==='.jx-dialog,.jx-overlay-message-box')return selectorOpen?[selector]:[];
    return base.querySelectorAll(css);
  }});
  const input=f.makeInput(),result=await f.run('prepareShop');
  assert.ok(confirmedAt>0,result.error);
  assert.equal(input.entered,sourceId);
  assert.equal(f.now()-confirmedAt,12000);
  assert.match(result.error,/店铺关联结果超时/);
  assert.equal(result.requestNotSent,false);
  assert.equal(result.outcomeUnknown,true);
});

test('fill opens a fresh editor and cancels before editing when the live SKU order changed',async()=>{
  let editorOpen=false,opens=0,cancels=0;
  const skuSelector='.scroll-menu-pane__content:has(.J_importSkuTemplate) input[placeholder="请输入选项名称"]';
  const editor=element('',{
    '.shop-name':[element(shop)],
    'a[href*="shein.com.mx"]':[element('',{}, {href:'https://www.shein.com.mx/p-p-'+sourceId+'.html'})],
    'iframe.tox-edit-area__iframe':[element('',{}, {contentDocument:{querySelector:()=>element('Original description')}})],
    [skuSelector]:[{value:'iPhone 16 Pro'},{value:'iPhone 16'}],
    [buttonSelector]:[element('取消',{}, {click:()=>{editorOpen=false;cancels++;}})]
  },{getClientRects:()=>editorOpen?[{}]:[]});
  const row=element('货源：('+sourceId+')',{
    [buttonSelector]:[element('编辑',{}, {click:()=>{editorOpen=true;opens++;}})]
  });
  const inputLabel=element('货源ID',{}, {matches:selector=>selector==='label'});
  const field=element('',{}, {children:[inputLabel],querySelectorAll:()=>[input]});
  const base=element('',{
    'label:has(input[value="notPublished"])':[element('',{}, {querySelector:()=>checkedInput()})],
    '.jx-form-item':[field],'.pro-virtual-table__row':[row],[buttonSelector]:[element('搜索')]
  });
  const f=erpFixture({querySelectorAll(css){
    if(css==='.collect-box-editor-dialog-V2')return editorOpen?[editor]:[];
    return base.querySelectorAll(css);
  }});
  const input=f.makeInput();
  const result=await f.run('fill',{expected:{sku:['iPhone 16','iPhone 16 Pro']}});
  assert.deepEqual([opens,cancels],[1,1]);
  assert.equal(result.code,'WORKBENCH_SOURCE_CHANGED');
  assert.equal(result.requestNotSent,true);
  assert.equal(result.outcomeUnknown,false);
});

test('release dialog closure is a submit receipt; an open dialog fifteen seconds after click keeps the result unknown',async()=>{
  for(const closesAfter of [14880,Infinity]){
    let clickedAt,clicks=0;
    const checkboxGroup=element('',{}, {querySelectorAll:()=>[target]});
    const target=element(shop,{}, {closest:css=>css==='[class*="checkbox-group"]'?checkboxGroup:null,querySelector:()=>checkedInput()});
    const confirm=element('确认发布',{}, {click:()=>{clicks++;clickedAt=f.now();}});
    const dialog=element('发布产品',{
      'label.jx-radio-button':[element('墨西哥 1')],
      'label.jx-checkbox':[target],
      'label.jx-radio':[element('立即发布',{}, {querySelector:()=>checkedInput()})],
      [buttonSelector]:[confirm]
    },{getClientRects:()=>clickedAt===undefined||f.now()-clickedAt<closesAfter?[{}]:[]});
    const f=erpFixture(element('',{'.goods-release-dialog':[dialog]}),{publish:{sourceId,shop,dialog}});
    const result=await f.run('publishSubmit');
    assert.equal(clicks,1);
    if(Number.isFinite(closesAfter)){
      assert.equal(f.now()-clickedAt,closesAfter);
      assert.equal(result.submitted,true);
      assert.deepEqual(Object.keys(result),['submitted']);
    }else{
      assert.equal(f.now()-clickedAt,15000);
      assert.equal(result.requestNotSent,false);
      assert.equal(result.outcomeUnknown,true);
      assert.match(result.error,/提交结果待核对/);
    }
  }
});

function collectorFixture({colors=[],selected=[],product=sourceId,withPanel=true,onClick=()=>{},search='',oldNotice}={}){
  let now=0,signal='',clicks=0,navigate;
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html';
  const visibleElement={matches:()=>false,getRootNode:()=>({})};
  const button=element('采集此商品',{}, {...visibleElement,click:()=>{clicks++;onClick(navigate);}});
  const panel=element('',{'.earth-wxt-collect-panel-button-group earth-wxt-button.earth-wxt-button':[button]},visibleElement);
  const radios=selected.map(label=>element('',{}, {getAttribute:name=>name==='aria-label'?label:'true'}));
  const signalParent=element('',{}, {matches:()=>false,getRootNode:()=>({})});
  const body=element('',{},visibleElement);
  const overlay=element('加载中',{}, {...visibleElement,parentElement:body,
    getBoundingClientRect:()=>({left:0,top:0,right:1280,bottom:720})});
  let fullscreenLoading=false;
  const makeNotice=(text,shown=true)=>{
    const parent=element(text,{}, {...visibleElement,parentElement:body,getClientRects:()=>shown?[{}]:[]});
    return {nodeType:3,textContent:text,parentElement:parent};
  };
  let notices=oldNotice?[makeNotice(oldNotice)]:[];
  let observeNotices;
  const listeners=new Set();
  const window={addEventListener(type,listener){if(type==='message')listeners.add(listener);},removeEventListener(type,listener){if(type==='message')listeners.delete(listener);}};
  function pluginMessage(kind,uuid,sid=sourceId){
    const message={uuid,key:'plwFetch','__$$__MESSAGE__$$__':true};
    if(kind==='request')message.data={params:[{method:'POST',url:'https://erp.91miaoshou.com/api/open/niu/push_collect_box',
      data:{isAutoPublish:0,itemSimpleDetails:JSON.stringify({[sid]:{itemId:sid}})}}]};
    else message.response={result:{result:'success'},error:null};
    for(const listener of listeners)listener({source:window,origin:new URL(url).origin,data:{type:'__$$earth_browser_extension$$__service_'+kind+'_key__',message}});
  }
  const inspect=isolated(inspectPage,{
    location:new URL(url+search),URL,window,getComputedStyle:node=>({...getComputedStyle(),position:node===overlay?'fixed':'static'}),Date:{now:()=>now},
    Node:{TEXT_NODE:3},NodeFilter:{SHOW_TEXT:4},setTimeout(){},
    navigation:{addEventListener(_type,listener){navigate=listener;},removeEventListener(){}},
    MutationObserver:class {
      constructor(callback){this.callback=callback;}
      observe(root){if(root===body)observeNotices=this.callback;}
      disconnect(){if(observeNotices===this.callback)observeNotices=undefined;}
    },
    document:{
      body,documentElement:{clientWidth:1280,clientHeight:720},
      scripts:[{textContent:'window.gbRawData = '+JSON.stringify({modules:{
        productInfo:{goods_id:product,title:'fixture } label'},
        saleAttr:{mainSaleAttribute:{info:colors.map(([attr_value,goods_id])=>({attr_name:'Color',attr_value,goods_id}))}}
      }})+'; window.unrelated = true;'}],
      querySelectorAll:css=>({'.earth-wxt-collect-panel':withPanel?[panel]:[],
        '.main-sales-attr__color-container [role="radio"]':radios,'*':[button]})[css]||[],
      createTreeWalker(root){
        const nodes=root===body?[...notices,...(fullscreenLoading?[{textContent:'加载中',parentElement:overlay}]:[])]:
          root===panel&&signal?[{textContent:signal,parentElement:signalParent}]:
          notices.filter(node=>node.parentElement===root);
        let index=-1;
        return {get currentNode(){return nodes[index];},nextNode(){return nodes[++index]||null;}};
      }
    }
  });
  return {inspect:(id=sourceId,observe=false)=>inspect(id,observe,{url}),pluginMessage,advance(at,text){now=at;signal=text;},
    setFullscreenLoading(shown){fullscreenLoading=shown;},
    addNotice(text,shown){
      const node=makeNotice(text,shown);
      notices.push(node);
      observeNotices?.([{type:'childList',addedNodes:[node]}]);
      return node;
    },
    oldNoticeChanged(){observeNotices?.([{type:'attributes',target:notices[0].parentElement}]);},
    removeNotices(){notices=[];},
    clicks:()=>clicks};
}

test('a toast, a different source and an unrelated reply cannot authorize a box check',()=>{
  const text='已提交采集任务，可前往采集箱查看或发布';
  const f=collectorFixture({oldNotice:text});
  assert.equal(f.inspect().submittedAt,undefined);
  f.oldNoticeChanged();
  f.addNotice(text,false);
  f.addNotice('采集成功');
  f.addNotice('Guía de tallas');
  assert.equal(f.inspect(sourceId,true).submittedAt,undefined);
  f.advance(14500,'正在采集');
  f.addNotice(text+'。');
  f.removeNotices();
  f.pluginMessage('request','wrong-source','999999');
  f.pluginMessage('response','wrong-source');
  f.pluginMessage('response','not-requested');
  assert.equal(f.inspect(sourceId,true).status,'collectionLoading');
  f.pluginMessage('request','current-submission');
  f.advance(14800,'正在采集');
  f.pluginMessage('response','current-submission');
  const result=f.inspect(sourceId,true);
  assert.deepEqual([result.status,result.sourceId,result.clickedAt,result.submittedAt,result.submissionId],['collectionSubmitted',sourceId,0,14800,'current-submission']);
  assert.equal(f.clicks(),1);
});

test('a full-page loading mask blocks a new click and a toast cannot authorize a box check',()=>{
  const f=collectorFixture({onClick(){
    f.setFullscreenLoading(true);
    f.addNotice('已提交采集任务，可前往采集箱查看或发布');
  }});
  f.setFullscreenLoading(true);
  assert.equal(f.inspect().requestNotSent,true);
  assert.equal(f.clicks(),0);
  f.setFullscreenLoading(false);
  const triggered=f.inspect();
  assert.equal(triggered.status,'collectionTriggered');
  assert.equal(triggered.submittedAt,undefined);
  f.removeNotices();
  f.addNotice('加载中'); // A label outside the full-screen mask is not the loading overlay.
  f.advance(8000,'');
  assert.equal(f.inspect(sourceId,true).status,'collectionLoading');
  f.setFullscreenLoading(false);
  assert.notEqual(f.inspect(sourceId,true).status,'collectionSubmitted');
  assert.equal(f.clicks(),1);
});

test('collection quiet requires twelve seconds after loading ends and a new loading signal resets the clock',()=>{
  const f=collectorFixture();
  assert.equal(f.inspect().status,'collectionTriggered');
  const observations=[
    [15000,'','collectionWaiting'],
    [16000,'正在采集','collectionLoading'],
    [17000,'','collectionAwaitingResult'],
    [28999,'','collectionAwaitingResult'],
    [29000,'正在采集','collectionLoading'],
    [30000,'','collectionAwaitingResult'],
    [41999,'','collectionAwaitingResult'],
    [42000,'','collectionQuiet']
  ];
  for(const [at,text,expected] of observations){
    f.advance(at,text);
    assert.equal(f.inspect(sourceId,true).status,expected);
  }
  assert.equal(f.clicks(),1);
});

test('the page refuses a busy dispatch synchronously and remembers an actual click on the document',()=>{
  const f=collectorFixture();
  f.advance(100,'正在采集');
  const busy=f.inspect();
  assert.equal(busy.status,'collectionLoading');
  assert.equal(busy.requestNotSent,true);
  assert.equal(f.clicks(),0);
  f.advance(500,'');
  assert.equal(f.inspect().status,'collectionTriggered');
  assert.equal(f.inspect().status,'collectionAlreadyDispatched');
  assert.equal(f.clicks(),1);
});

test('Step A opens only the description when detail attributes are unavailable in the DOM',async()=>{
  let now=0,opened=false,clicks=0;
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html';
  const selectors={
    '.product-intro__head-name,[data-testid=product-title],h1':[element('Funda para iPhone',{}, {innerText:'Funda para iPhone'})],
    '.product-intro__breadcrumb,.breadcrumb,[aria-label*=breadcrumb i]':[element('Fundas móviles',{}, {innerText:'Fundas móviles'})],
    'img.crop-image-container__img:not(.fsp-element),.product-intro__main img,[data-testid=product-image] img':[element('',{}, {src:'https://img.ltwebstatic.com/case.jpg'})],
    'button,[role="button"]':[element('Descripción',{}, {innerText:'Descripción',getAttribute:key=>key==='aria-expanded'?String(opened):null,click(){opened=true;clicks++;}})]
  };
  const read=isolated(readSupplierProduct,{URL,location:new URL(url+'?src_module=rewritten'),getComputedStyle,Date:{now:()=>now},
    setTimeout(callback,ms){now+=ms;callback();},
    document:{querySelector:()=>null,querySelectorAll(selector){
      if(selector.startsWith('.product-intro__attr')&&opened&&now>=2400)
        return [element('',{}, {innerText:'Material:\nTPU\nTipo:\nFunda para teléfono con soporte'})];
      return selectors[selector]||[];
    }}
  });
  const ordinary=await read(sourceId,{expectedUrl:url,requireCategory:true});
  assert.equal(ordinary.features,'');
  const collection=await read(sourceId,{expectedUrl:url,requireCategory:true,collectionDetails:true});
  assert.equal(collection.features,'Material:\nTPU\nTipo:\nFunda para teléfono con soporte');
  assert.equal(collection.collectionDetailsReady,true);
  assert.ok(now>=2400);
  assert.equal(clicks,1);
});

async function descriptionFixture(scenario){
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html',location=new URL(url);
  const clicks=[];
  let now=0,expanded='false',readyAt=Infinity;
  const description=element('Descripción',{}, {innerText:'Descripción',
    getAttribute:key=>key==='aria-expanded'?expanded:null,
    click(){
      clicks.push(now);
      if(scenario==='late'&&now>clicks[0]){expanded='true';readyAt=now+360;}
      if(scenario==='unknown')expanded=null;
      if(scenario==='open')expanded='true';
      if(scenario==='changed')location.pathname='/other-p-837157.html';
    }
  });
  const read=isolated(readSupplierProduct,{URL,location,getComputedStyle,Date:{now:()=>now},
    setTimeout(callback,ms){now+=ms;callback();},
    document:{querySelector:()=>null,querySelectorAll(selector){
      if(selector.includes('[data-testid=product-title]'))return [element('',{}, {innerText:'Funda para iPhone'})];
      if(selector==='button,[role="button"]')return scenario==='ambiguous'&&clicks.length?[description,{...description}]:[description];
      if(selector.includes('iframe[src*=captcha]')&&scenario==='challenge'&&clicks.length)return [element('')];
      if(selector.startsWith('.product-intro__attr')&&now>=readyAt)return [element('',{}, {innerText:'Material:\nTPU'})];
      return [];
    }}
  });
  const result=await read(sourceId,{expectedUrl:url,requireImage:false,collectionDetails:true});
  return {result,clicks,now,readyAt};
}

test('Step A retries a still-collapsed description after SHEIN missed the first click and waits for stable attributes',async()=>{
  const {result,clicks,now,readyAt}=await descriptionFixture('late');
  assert.equal(clicks.length,2);
  assert.ok(clicks[1]>clicks[0]);
  assert.equal(result.collectionDetailsReady,true);
  assert.equal(result.features,'Material:\nTPU');
  assert.ok(now>=readyAt+360&&now<=7500);
});

test('Step A caps description clicks within the original timeout and retries only a uniquely collapsed control',async()=>{
  for(const scenario of ['collapsed','unknown','open','ambiguous']){
    const {result,clicks,now}=await descriptionFixture(scenario);
    assert.equal(clicks.length,scenario==='collapsed'?3:1,scenario);
    assert.equal(now,7500,scenario);
    assert.equal(result.collectionDetailsReady,false,scenario);
  }
});

test('Step A stops before another description click on a challenge or product change',async()=>{
  for(const [scenario,flag] of [['challenge','verification'],['changed','scopeChanged']]){
    const {result,clicks}=await descriptionFixture(scenario);
    assert.equal(clicks.length,1);
    assert.equal(result[flag],true);
    assert.equal(result.requestNotSent,true);
  }
});

test('Step A keeps material and composition fields ahead of long product copy',async()=>{
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html';
  const product={'@type':'Product',name:'Funda para iPhone',material:'Silicona',description:'Texto promocional. '.repeat(300),
    additionalProperty:[{name:'Composición',value:'100% Cachemira'}]};
  const read=isolated(readSupplierProduct,{URL,location:new URL(url),getComputedStyle,
    document:{querySelector:()=>null,querySelectorAll:selector=>selector==='script[type="application/ld+json"]'
      ? [{textContent:JSON.stringify(product)}]:[]}
  });
  const result=await read(sourceId,{expectedUrl:url,requireImage:false,collectionDetails:true,observation:true});
  assert.match(result.features,/^Composición: 100% Cachemira\nMaterial: Silicona\n/);
  assert.equal(result.collectionDetailsReady,false);
});

test('Step A waits for populated, stable details before screening late composition',async()=>{
  let now=0;
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html';
  const heading=element('',{}, {innerText:'Funda de teléfono color burdeos'});
  const read=isolated(readSupplierProduct,{URL,location:new URL(url),getComputedStyle,Date:{now:()=>now},
    setTimeout(callback,ms){now+=ms;callback();},
    document:{querySelector:()=>null,querySelectorAll(selector){
      if(selector.includes('[data-testid=product-title]'))return [heading];
      if(!selector.startsWith('.product-intro__attr')||now<540)return [];
      const text=now<2160?'Material:\nSilicona\nComposición:\nCargando...':
        'Material:\nSilicona\nComposición:\n100% Cachemira\nTipo:\nFunda suave';
      return [element('',{}, {innerText:text})];
    }}
  });
  const options={expectedUrl:url,requireImage:false,collectionDetails:true};
  const early=await read(sourceId,{...options,observation:true});
  assert.equal(early.collectionDetailsReady,false);
  assert.equal(screenWorkbenchSource(early).accepted,false);
  const ready=await read(sourceId,options);
  assert.equal(now,2520);
  assert.equal(ready.collectionDetailsReady,true);
  assert.equal(screenWorkbenchSource(ready).matchedTerm,'cachemira');
});

test('Step A times out when a product title and schema material load without actual detail attributes',async()=>{
  let now=0;
  const url='https://www.shein.com.mx/p-p-'+sourceId+'.html';
  const product={'@type':'Product',name:'Funda para iPhone',material:'Silicona',description:'Carcasa protectora'};
  const read=isolated(readSupplierProduct,{URL,location:new URL(url),getComputedStyle,Date:{now:()=>now},
    setTimeout(callback,ms){now+=ms;callback();},
    document:{querySelector:()=>null,querySelectorAll(selector){
      if(selector==='script[type="application/ld+json"]')return [{textContent:JSON.stringify(product)}];
      if(selector.startsWith('.product-intro__attr'))return [element('',{}, {innerText:'Descripción\nMaterial:'})];
      return [];
    }}
  });
  const result=await read(sourceId,{expectedUrl:url,requireImage:false,collectionDetails:true});
  assert.equal(now,7500);
  assert.equal(result.collectionDetailsReady,false);
  assert.equal(screenWorkbenchSource(result).accepted,false);
});

test('collection binds the original product URL and the plugin panel regardless of duplicate color names',()=>{
  const alternate='837157',colors=[['Multicolor',alternate],['Multicolor',sourceId]];
  for(const options of [{selected:['Multicolor']},{selected:[]},{selected:['Multicolor','Multicolor']},{selected:['Multicolor'],product:alternate}]){
    const f=collectorFixture({colors,...options});
    assert.equal(f.inspect().status,'collectionTriggered');
    assert.equal(f.clicks(),1);
  }
  const wrongUrl=collectorFixture({colors,selected:['Multicolor']});
  assert.equal(wrongUrl.inspect(alternate).status,'sourceChanged');
  assert.equal(wrongUrl.clicks(),0);
  const outside=collectorFixture({colors,selected:['Multicolor'],withPanel:false});
  assert.equal(outside.inspect().status,'collectorMissing');
  assert.equal(outside.clicks(),0);
  const correct=collectorFixture({colors,selected:['Multicolor'],search:'?src_module=rewritten'});
  assert.equal(correct.inspect(null).status,'collectReady');
  assert.equal(correct.inspect().status,'collectionTriggered');
  assert.equal(correct.clicks(),1);
});

test('collector records a same-site variant navigation with source IDs and sanitized observation',()=>{
  const other='837157';
  const f=collectorFixture({onClick:notify=>notify({destination:{
    url:'https://www.shein.com.mx/p-p-'+other+'.html?fixture=private',sameDocument:true
  },navigationType:'replace',userInitiated:false})});
  f.advance(500,'');
  const receipt=f.inspect();
  assert.equal(receipt.clickedAt,500);
  assert.deepEqual([receipt.navigation.from,receipt.navigation.to,receipt.navigation.observer,receipt.navigation.at],
    [sourceId,other,'navigation.navigate',500]);
  assert.equal(JSON.stringify(receipt).includes('private'),false);
  assert.equal(f.clicks(),1);
});
