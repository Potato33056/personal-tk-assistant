import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context=vm.createContext({URL,URLSearchParams});vm.runInContext(fs.readFileSync(new URL('../src/page-policy.js',import.meta.url),'utf8'),context);
const {resolve,defaults}=context.TKPagePolicy;
const seller='https://seller-us.tiktok.com/';
test('主入口仅在原卖家站点显示，公开TikTok、联盟及伪造后缀不显示',()=>{
  assert.equal(resolve(seller+'product/manage').mainEntry,true);
  for(const url of ['https://www.tiktok.com/','https://www.tiktok.com/@creator','https://affiliate-us.tiktok.com/','https://seller-us.tiktok.com/affiliate/','https://seller-us.tiktok.com.attacker.test/product/manage','http://seller-us.tiktok.com/product/manage'])assert.equal(resolve(url).mainEntry,false,url);
});
test('商品、编辑、商机和促销的路由条件分别保留',()=>{
  assert.equal(resolve(seller+'product/manage').tools[0].id,'products');
  assert.equal(resolve(seller+'product/local/edit/1').tools[0].id,'edit');
  for(const path of ['product/opportunity','opportunity-center/clue','opportunity-center/global-search','product-supply/business-opportunity/list'])assert.equal(resolve(seller+path).tools[0].id,'opportunities');
  assert.equal(resolve(seller+'promotion/marketing-tools/management?tab=2').tools.length,0);
  assert.equal(resolve(seller+'promotion/marketing-tools/management?tab=3').tools[0].id,'flashsales');
});
test('妙手、达人、带货视频及榜单分开识别，不统一显示商品工具',()=>{
  const cases=[['https://erp.91miaoshou.com/tiktok/collect_box/items','miaoshou'],['https://erp.91miaoshou.com/mercadolibre/collect_box/items','mercado'],['https://www.tiktok.com/@example/video/123','creator'],['https://www.fastmoss.com/e-commerce/hotvideo','fastmoss'],[seller+'shoppable-videos/inspiration','videos'],[seller+'compass/marketing/product-rankings','rankings']];
  for(const [url,id] of cases)assert.equal(resolve(url).tools[0].id,id);
  assert.equal(resolve('https://www.fastmoss.com/').supported,false);
});
test('v3.3.2 public gather labels cover country home, search, shop and SHEIN without opening seller tools',()=>{
  for(const [url,label] of [
    ['https://shop.tiktok.com/MX/','采集 MX 站首页商品'],
    ['https://shop.tiktok.com/mx/c/mobile','采集数据'],
    ['https://www.tiktok.com/shop/mx/s/phone','采集数据'],
    ['https://www.tiktok.com/shop/store/123','采集数据'],
    ['https://www.shein.com.mx/pdsearch/phone','采集数据'],
    ['https://us.shein.com/pdsearch/phone','采集数据']
  ]){
    const route=resolve(url),tool=route.tools.find(item=>item.id==='public-export');
    assert.equal(tool?.gatherLabel,label,url);
    assert.equal(route.canOpenMain,false);assert.equal(route.canReadProducts,false);
  }
  for(const url of ['https://www.tiktok.com/mx/','https://www.tiktok.com/mx/creator','https://shop.tiktok.com.evil.test/mx/',
    'https://www.shein.com.mx/anything','https://seller-mx.tiktok.com/mx/c/mobile'])assert.ok(!resolve(url).tools.some(item=>item.id==='public-export'),url);
});
test('九项开关默认开启并可以分别关闭，业务控件不冒充已接通',()=>{
  assert.equal(Object.keys(defaults).length,9);assert.ok(Object.values(defaults).every(Boolean));
  assert.equal(resolve(seller+'product/manage',{showTikTokSellerBtn:false}).mainEntry,false);
  assert.equal(resolve(seller+'product/manage',{showPluginWindowLite:false}).tools.length,0);
  assert.equal(resolve(seller+'product/opportunity',{showAutoSubmitToolBar:false}).tools.length,0);
  assert.equal(resolve('https://www.tiktok.com/@example',{showTikTokCreatorTools:false}).supported,false);
  assert.equal(resolve(seller+'product/manage').tools[0].buttons.some(button=>button.view),false);
});
test('上下文指纹包含店铺和原页面路由，不保留无关凭据参数',()=>{
  const first=resolve(seller+'product/manage?oec_seller_id=1&token=private');
  assert.notEqual(first.contextKey,resolve(seller+'product/manage?oec_seller_id=2').contextKey);
  assert.equal(first.contextKey.includes('private'),false);
  assert.notEqual(first.contextKey,resolve(seller+'product/opportunity?oec_seller_id=1').contextKey);
});

test('平台入口只在多鸿 V6 和妙手采集箱开放，不授予 TK 卖家数据权限',()=>{
  const duohong='https://fx.obrase.com/hpiApp/web-shell/home2.html';
  for(const [url,platform,view] of [
    [duohong+'#/orderV6?from=menu','duohong','workbench-orders'],
    ['https://erp.91miaoshou.com/tiktok/collect_box/items','miaoshou','miaoshou-native'],
    ['https://erp.91miaoshou.com/#/tiktok/collect_box','miaoshou','miaoshou-native'],
    ['https://erp.91miaoshou.com/#/common_collect_box/items','miaoshou','miaoshou-native']
  ]){
    const route=resolve(url);
    assert.equal(route.platform,platform);
    assert.equal(route.mainEntry,true);assert.equal(route.canOpenMain,true);
    assert.equal(route.canReadProducts,false);assert.equal(route.canReadOpportunities,false);
    assert.equal(route.defaultView,view);
  }
  for(const url of [duohong+'#/orderV6other',duohong.replace('fx.obrase.com','fx.obrase.com.invalid')+'#/orderV6',
    'https://erp.91miaoshou.com/tiktok/item/item','https://erp.91miaoshou.com/tiktok/collect_box/items/other'])
    assert.equal(resolve(url).canOpenMain,false,url);
  const hidden=resolve('https://erp.91miaoshou.com/tiktok/collect_box/items',{showMiaoshouDrawerBtn:false});
  assert.equal(hidden.mainEntry,false);assert.equal(hidden.canOpenMain,true);
});
