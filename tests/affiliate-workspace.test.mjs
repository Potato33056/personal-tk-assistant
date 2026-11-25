import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {resolveAffiliateWorkspaceIdentity} from '../src/affiliate-workspace.js';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
const context=vm.createContext({URL});
const helpers={defineInteropFlag(){},export:(object,key,get)=>Object.defineProperty(object,key,{get}),interopDefault:value=>({default:value?.default??value})};
async function parcel(file,dependencies){const source=readSourceReference('project/common/'+file);for(const name of new Set(source.match(/\ba\d*_[a-z0-9]+\b/g)))context[name]=()=>'';const exports={};vm.runInContext(source,context)(name=>name.includes('esmodule-helpers')?helpers:dependencies[name]??{}, {},exports);return exports;}
const storage=(id='9007199254740993123',region='US')=>({getItem:key=>key==='ecom_seller_base_account_info'?JSON.stringify({value:{data:{shop:{shop_id:id,region}}}}):null});
const plain=value=>JSON.parse(JSON.stringify(value));
test('original identity factory agrees for URL, local account fallback and all explicit/global mismatch conditions',sourceOnly,async()=>{
  const capabilities=await parcel('affiliateMarketCapabilities__chance__aIM5J.js',{'./constantRegion':{OM_REGIONS:[]}});
  const original=await parcel('affiliateWorkspace__chance__e8Qfo.js',{'~common/affiliateMarketCapabilities':capabilities,'~common/affiliateGlobalSeller':{AFFILIATE_ACCOUNT_INFO_STORAGE_KEY:'ecom_seller_base_account_info'}});
  const cases=[
    ['https://affiliate.tiktokshopglobalselling.com/platform/homepage?shop_id=9007199254740993123&shop_region=LOCAL-UK',storage()],
    ['https://affiliate-us.tiktok.com/platform/homepage',storage()],
    ['https://affiliate-us.tiktok.com/platform/homepage?shop_region=GB',storage('123','UK')],
    ['https://affiliate-us.tiktok.com/platform/homepage?shop_region=TH',storage()],
    ['https://affiliate-us.tiktok.com/platform/homepage?shop_id=&shop_region=US',storage()],
    ['https://affiliate-us.tiktok.com/platform/homepage?shop_region=US&shop_region=US',storage()],
    ['https://affiliate.tiktokshopglobalselling.com/platform/homepage',storage()],
    ['https://affiliate.tiktokglobalshop.com/platform/homepage',storage()],
    ['https://seller-us.tiktok.com/affiliate/dashboard',storage()],
    ['https://seller.tiktokglobalshop.com/affiliate/dashboard',storage()],
    ['https://seller-us.tiktok.com/product/manage?shop_id=123&shop_region=US',storage()],
    ['https://affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=ZZ',storage()],
    ['https://affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=US&shop_region=TH',storage()],
    ['https://affiliate-us.tiktok.com:444/platform/homepage?shop_id=123&shop_region=US',storage()],
    ['https://user:password@affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=US',storage()],
    ['https://not-affiliate.example/platform/homepage?shop_id=123&shop_region=US',storage()],
    ['http://affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=US',storage()]
  ];
  for(const [url,store]of cases)assert.deepEqual(resolveAffiliateWorkspaceIdentity(url,store),plain(original.resolveAffiliateWorkspaceIdentity(url,store)),url);
});
test('identity URL, native fallback and invalid/global route guards run without the optional original source',()=>{
  assert.deepEqual(resolveAffiliateWorkspaceIdentity('https://affiliate.tiktokshopglobalselling.com/platform/homepage?shop_id=123&shop_region=LOCAL-UK',storage()),{shopId:'123',shopRegion:'GB',sellerKey:'123GB'});
  assert.deepEqual(resolveAffiliateWorkspaceIdentity('https://affiliate-us.tiktok.com/platform/homepage',storage('456','LOCAL-TH')),{shopId:'456',shopRegion:'TH',sellerKey:'456TH'});
  for(const url of ['https://affiliate.tiktokshopglobalselling.com/platform/homepage','https://affiliate-us.tiktok.com/platform/homepage?shop_region=TH','https://affiliate-us.tiktok.com/platform/homepage?shop_region=US&shop_region=US','https://seller-us.tiktok.com/product/manage?shop_id=123&shop_region=US','http://affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=US','https://user:password@affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=US'])assert.equal(resolveAffiliateWorkspaceIdentity(url,storage()),null,url);
});
test('raw numeric native long IDs remain exact, unavailable native account is null and MAIN helper refuses a different document URL',()=>{
  const store={getItem:()=>'{"value":{"data":{"shop":{"shop_id":9007199254740993123,"region":"US"}}}}'};
  assert.deepEqual(resolveAffiliateWorkspaceIdentity('https://affiliate-us.tiktok.com/platform/homepage',store),{shopId:'9007199254740993123',shopRegion:'US',sellerKey:'9007199254740993123US'});
  assert.equal(resolveAffiliateWorkspaceIdentity('https://affiliate-us.tiktok.com/platform/homepage',{getItem:()=>'{broken'}),null);
  assert.equal(resolveAffiliateWorkspaceIdentity('https://affiliate-us.tiktok.com/platform/homepage?shop_id=123&shop_region=US',null,true),null);
});
test('recovered original shell tree proves default closed, exact floating label, 90-percent right drawer and missing native identity warning',sourceOnly,async()=>{
  const element=(type,props)=>({type,props}),shell=await parcel('../components/AffiliateWorkspaceDrawer__chance__7uAJb.js',{
    'react/jsx-runtime':{jsx:element,jsxs:element},react:{useState:value=>[value,()=>{}],useEffect(){}},'~common/brand':{brandText:value=>value},
    '@arco-design/web-react':{Drawer:'Drawer',Alert:'Alert'},'lucide-react':{ChevronsRight:'ChevronsRight'},'~components/FloatingButton':'FloatingButton','~components/AffiliateCrmEmbed':'AffiliateCrmEmbed',
    '~common/affiliateWorkspace':{AFFILIATE_AUTO_OPEN_PARAM:'jufeng_auto_open'},'./index.module.css':{},'./useAffiliateWorkspaceIdentity':()=>null,'./useAffiliateWorkspaceUrl':()=> 'https://affiliate-us.tiktok.com/platform/homepage'});
  const walk=node=>Array.isArray(node)?node.flatMap(walk):node&&typeof node==='object'?[node,...walk(node.props?.children)]:[];
  const tree=walk(shell.default({})),drawer=tree.find(node=>node.type==='Drawer'),entry=tree.find(node=>node.type==='FloatingButton'),warning=tree.find(node=>node.type==='Alert');
  assert.equal(drawer.props.visible,false);assert.equal(drawer.props.width,'90%');assert.equal(drawer.props.placement,'right');assert.equal(drawer.props.closable,false);assert.equal(drawer.props.footer,null);
  assert.equal(entry.props.label.props.children,'TK极光 | 达人邀约');assert.equal(warning.props.title,'还没有读到当前 Affiliate 店铺信息');assert.match(warning.props.content,/Seller Center/);assert.ok(tree.some(node=>node.type==='span'&&node.props.children==='收起'));
});
