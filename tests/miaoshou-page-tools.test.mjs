import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {buildMiaoshouPageList,miaoshouDuplicateTargets,miaoshouPaginationPages,normalizeMiaoshouPageList,readAllMiaoshouPages,miaoshouSelectedItem,miaoshouExportWorkbook,miaoshouExportSheet,normalizeMiaoshouInfringement} from '../src/miaoshou-page-tools.js';
import {buildMiaoshouItemInfoBody,buildMiaoshouSaveBody,miaoshouSkuImages,miaoshouDetailImages,applyMiaoshouImageEdits,createMiaoshouPageClient} from '../src/miaoshou-page-tools-adapter.js';
const clone=value=>JSON.parse(JSON.stringify(value));
test('retired title brand verdict is discarded and a separate image verdict stays available',()=>{
  const retired={titleReason:'  标题含判罚库品牌词',titleInfringement:true,imageInfringement:false,infringementProbabilityText:'80%'};
  assert.equal(normalizeMiaoshouInfringement(retired),null);
  const mixed={...retired,imageInfringement:true,imageReason:'图片证据',checkedAt:100};
  assert.deepEqual(normalizeMiaoshouInfringement(mixed),{...mixed,titleReason:'',titleChecked:false,titleVoided:true,titleInfringement:false,infringementProbabilityText:''});
  assert.equal(mixed.titleInfringement,true);
});
test('TikTok selection pins supplier, ERP ID and unique shop without guessing from authShopId',()=>{
  const row={id:'90071992547409999',sourceId:'00123',itemUrl:'https://www.shein.com.mx/p-p-00123.html',shopId:'authorized-owner',
    imageTargets:[{site:'MX',shopId:'actual-shop',shopName:'Store MX'}]},account={accountId:'acct'};
  assert.deepEqual([miaoshouSelectedItem(row,account).id,miaoshouSelectedItem(row,account).sid,miaoshouSelectedItem(row,account).shopId],[row.id,'00123','actual-shop']);
  assert.match(miaoshouSelectedItem({...row,sourceId:'999'}).reason,/不一致/);
  assert.match(miaoshouSelectedItem({...row,itemUrl:'https://other.example/p-p-00123.html'}).reason,/链接/);
  assert.equal(miaoshouSelectedItem({...row,imageTargets:[{site:'TIKTOKGLOBAL'}]}).shopId,'');
  assert.match(miaoshouSelectedItem({...row,imageTargets:[...row.imageTargets,{site:'US',shopId:'other'}]}).reason,/多个/);
});
test('exports preserve distinct ERP rows, supplier ID, actual currency, zero and false in XLSX',async()=>{
  const raw={collectBoxDetailId:'90071992547409999',sourceItemId:'000123',title:'同名手机壳',currency:'MXN',price:0,stock:0,
    originalTitle:'原始标题',optimizedTitle:'新标题',titleOptimized:false,InfringementInfo:{imageInfringement:false},gmtCreate:'2026-12-03 10:00:00'};
  const rows=normalizeMiaoshouPageList({total:2,detailList:[raw,{...raw,collectBoxDetailId:'99',currency:undefined}]},'tiktok').products;
  const sheet=miaoshouExportSheet(rows,'tiktok');
  assert.equal(sheet.data.length,2);assert.equal(sheet.data[0]['妙手商品 ID'],raw.collectBoxDetailId);assert.equal(sheet.data[0]['货源 ID'],'000123');
  assert.equal(sheet.data[0].货币,'MXN');assert.equal(sheet.data[1].货币,'');assert.equal(sheet.data[0].库存,0);assert.equal(sheet.data[0].是否已优化,false);assert.equal(sheet.data[0].图片是否侵权,false);
  const xml=await miaoshouExportWorkbook(rows,'tiktok').text();assert.match(xml,/<row r="3">/);assert.match(xml,/90071992547409999/);assert.match(xml,/MXN/);assert.match(xml,/>false<\/t>/);
  const store=normalizeMiaoshouPageList({total:1,itemList:[{platformItemId:'1',sellCnt:19,stock:0,gmtPlatformCreate:'created',gmtModify:'updated'}]},'store').products;
  const exported=miaoshouExportSheet(store,'store').data[0];assert.equal(exported.销量,19);assert.equal(exported.库存,0);assert.equal(exported.发布时间,'created');assert.equal(exported.更新时间,'updated');
});
function original(relative,dependencies={}){const exports={};vm.runInNewContext(readSourceReference(relative),{a3_0x147ff1(){},a3_0x10f8(){},_0x61643e(){},_0x18aadf(){},a14_0x38d6(){},a0_0x59b2(){},URL,URLSearchParams})(name=>name.includes('esmodule-helpers')?{defineInteropFlag(){},export(target,key,getter){Object.defineProperty(target,key,{get:getter});},interopDefault:value=>({default:value})}:dependencies[name]||{}, {},exports);return exports;}
const owner='project/background/miaoshouItemEdit__background__f0wjX.js';
test('Miaoshou source list queries match original jRJx7 including fixed unpublished/onsale and real group/shop filters',sourceOnly,()=>{
  const source=readSourceReference('project/components/aiTool__chance__jRJx7.js'),start=source.indexOf('(_0x517e8c, _0x548744, _0x2d0f00'),end=source.indexOf('_0x4850bb =',start),groups=['1','2'],shops=['3','4'];
  const build=vm.runInNewContext('('+source.slice(start,end).trim().replace(/,$/,'')+')',{_0x118285(){},URLSearchParams,_0xd0d3d7:shops,_0x462b9a:groups});
  for(const type of ['public','tiktok','store']){const actual=buildMiaoshouPageList({source:type,page:3,pageSize:300,productName:'原名',productId:'12, 34',groups,shops}),expected=build(type,3,300,'原名','12, 34',shops);assert.equal(actual.body,expected.pageParams.toString());}
});
test('Miaoshou detail/save bodies and main/SKU/detail extraction and structural edits match original f0wjX',sourceOnly,()=>{
  const source=original(owner),raw={imgUrls:['a','b','c'],notes:'<p>文字</p><p><img src="a" /></p><img alt="b" src="b">',skuPropertyList:[{attrName:'色',attrValueList:[{attrValue:'红',imgUrl:'a',imgUrls:['a']},{attrValue:'蓝',imgUrl:'b'}]}]};
  for(const type of ['public','tiktok'])for(const kind of ['title','images','skuImage','notes']){assert.equal(buildMiaoshouItemInfoBody(type,['11','22'],kind,'GB'),source.buildMiaoshouItemInfoListBody(type,['11','22'],kind,'GB'));assert.equal(buildMiaoshouSaveBody(type,kind,[raw]),source.buildMiaoshouSaveBody(type,kind,[raw]));}
  assert.deepEqual(miaoshouSkuImages(raw),clone(source.extractSkuImages(raw)));assert.deepEqual(miaoshouDetailImages(raw),clone(source.extractDetailImages(raw)));
  for(const kind of ['main','sku','detail']){const edits=[{target:0,url:'new',mode:'replace'},{target:1,url:'b',mode:'remove'},{target:2,url:'append',mode:'append'}];assert.deepEqual(applyMiaoshouImageEdits(kind,raw,edits),clone(source.applyImageEdits(kind,raw,edits)));}
  const legacy={colorMap:{red:{imgUrl:'a',name:'红'}},skuMap:{one:{skuImgUrl:'a',other:'preserved'}}};assert.deepEqual(applyMiaoshouImageEdits('sku',legacy,[{target:0,url:'new',mode:'replace'}]),clone(source.applyImageEdits('sku',legacy,[{target:0,url:'new',mode:'replace'}])));
});
function apiFixture(source,conflict=false){let state={[source==='public'?'commonCollectBoxDetailId':'detailId']:'1',title:'原名',imgUrls:['https://img.example.test/a.jpg','https://img.example.test/b.jpg'],notes:'<p><img src="https://img.example.test/d.jpg" /></p>',version:1,...(source==='tiktok'?{site:'TH',shopId:'shop1'}:{})},saved=0;const calls=[];
  const request=async(path,text)=>{const body=new URLSearchParams(text);calls.push({path,body:String(body)});if(path.includes('uploadPictureLink'))return {result:'success',picturePath:'https://erp-images.example.test/new.jpg'};
    if(path.includes('getCollectItemInfoList')||path.includes('getCommonCollectBoxDetailList'))return {result:'success',[source==='public'?'commonCollectItemInfoList':'collectItemInfoList']:[clone(state)]};
    saved++;if(conflict&&saved===1){state.version++;return {result:'success',errorMap:{1:'数据发生变动，请重新打开弹窗'}};}
    const items=JSON.parse(body.get(source==='public'?'commonCollectItemInfoList':'collectItemInfoList'));state=clone(items[0]);return {result:'success',successNum:1};};return {request,calls,get state(){return state;}};}
test('Miaoshou titles preserve source fresh raw fields/255 trim, explicit conflict retry once, and actual readback results',sourceOnly,async()=>{
  const source=original(owner);for(const type of ['public','tiktok'])for(const conflict of [false,true]){const expectedApi=apiFixture(type,conflict),actualApi=apiFixture(type,conflict),items=[{id:'1',title:' '+('new'.repeat(100))+' ',site:'TH'}];
    const expected=await source.saveMiaoshouTitles(type,items,expectedApi.request),actual=await createMiaoshouPageClient({request:actualApi.request}).saveTitles(type,items);assert.deepEqual(actual,clone(expected));assert.deepEqual(actualApi.calls,expectedApi.calls);assert.equal(actualApi.state.title.length,255);assert.equal(actualApi.state.version,conflict?2:1);
  }
});
test('Miaoshou image upload/replace/remove/append and explicit conflict readback match original full f0wjX runtime',sourceOnly,async()=>{
  const source=original(owner);for(const type of ['public','tiktok'])for(const versionConflict of [false,true]){const expectedApi=apiFixture(type,versionConflict),actualApi=apiFixture(type,versionConflict),edits=[{kind:'main',index:0,sourceUrl:'https://img.example.test/a.jpg',resultUrl:'https://generated.example.test/new.jpg',mode:'replace'},{kind:'main',index:1,sourceUrl:'https://img.example.test/b.jpg',mode:'remove'},{kind:'detail',index:0,resultUrl:'https://generated.example.test/new.jpg',mode:'append'}],scope=type==='tiktok'?{site:'TH',shopId:'shop1'}:undefined;
    const expected=await source.replaceMiaoshouItemImages(type,'1',edits,expectedApi.request,scope),actual=await createMiaoshouPageClient({request:actualApi.request}).replaceImages(type,'1',edits,scope);assert.deepEqual({...actual,results:actual.results.map(({targetIndex,removedIndex,...row})=>row)},clone(expected));assert.deepEqual(actualApi.calls,expectedApi.calls);
  }
});
test('Miaoshou duplicate deletion/offsale policies and pagination are original source functions',sourceOnly,()=>{
  const source=original('project/components/duplicateTitle__chance__guOUx.js',{'~components/ProductOpportunityModal/utils':{getProductTitleKey:value=>(value??'').trim()}}),pager=original('project/components/PaginationTool__chance__kAFlN.js');
  const rows=[{id:'1',title:' Same ',shopId:'a',stock:5},{id:'2',title:'Same',shopId:'a',stock:0},{id:'3',title:'Same',shopId:'b',stock:0},{id:'4',title:'Same',shopId:'b',stock:0},{id:'5',title:'same',shopId:'a',stock:0}];for(const strategy of ['keep-one','keep-one-per-shop']){assert.deepEqual(miaoshouDuplicateTargets(rows,{mode:'delete',strategy}),clone(source.getDuplicateMiaoshouProductsToDelete(rows,strategy)));assert.deepEqual(miaoshouDuplicateTargets(rows,{mode:'offsale',strategy}),clone(source.getDuplicateMiaoshouProductsToOffsale(rows,strategy)));}for(const page of [1,4,9])assert.deepEqual(miaoshouPaginationPages(page,10),clone(pager.getPaginationPages(page,10)));
});
test('Miaoshou real-list schema failures stay visible and source all-page scan uses1000 and at most2 readers',async()=>{
  assert.throws(()=>normalizeMiaoshouPageList({result:'success'},'public'),/缺少真实商品数组/);assert.throws(()=>normalizeMiaoshouPageList({result:'success',detailList:[]},'public'),/缺少真实总数/);assert.throws(()=>normalizeMiaoshouPageList({result:'fail',reason:'rejected',detailList:[],total:0},'public'),/rejected/);let active=0,max=0;const calls=[];const result=await readAllMiaoshouPages(async options=>{calls.push(options);active++;max=Math.max(active,max);await new Promise(resolve=>setImmediate(resolve));active--;return {products:[{id:String(options.page)}],total:4500};},{source:'public'});assert.deepEqual(result.products.map(row=>row.id),['1','2','3','4','5']);assert.equal(max,2);assert.equal(calls.every(call=>call.pageSize===1000),true);
});
