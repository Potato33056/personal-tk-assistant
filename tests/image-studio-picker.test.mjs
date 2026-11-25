import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {imageStudioPickerCategoryIds,filterImageStudioPickerProducts,imageStudioPickerMediaGroup,imageStudioPickerCapacity,renderImageStudioPicker} from '../src/image-studio-picker.js';
const expected={sellerId:'1234567890123456789',region:'TH'};
test('picker filters the already-loaded shop cache using name/ID substrings and category descendants',()=>{
  const products=[{id:'9007199254740993001',title:'BLUE 杯子',categoryId:'child'},
    {product_id:'9007199254740993002',product_name:'Red 耳机',category_id:'other',second_category_id:'leaf'}];
  const categories=[{id:'root',children:[{id:'child',children:[{id:'leaf'}]}]}];
  assert.deepEqual([...imageStudioPickerCategoryIds(categories,'root')],['root','child','leaf']);
  assert.deepEqual(filterImageStudioPickerProducts(products,{keyword:'blue'}),[products[0]]);
  assert.deepEqual(filterImageStudioPickerProducts(products,{keyword:'93002'}),[products[1]]);
  assert.deepEqual(filterImageStudioPickerProducts(products,{categoryId:'root',categories}),products);
  assert.deepEqual(filterImageStudioPickerProducts(products,{categoryId:'other',keyword:'blue',categories}),[]);
});
test('media groups retain real product and image metadata, clear/dedupe URLs, and reject an explicit different scope',()=>{
  const product={id:'11',title:'缓存标题'},url='https://p16-oec-va.ibyteimg.com/tos-maliva-i-abc/image~tplv-xyz:100:100.webp?signature=a%2Fb';
  const detail={productId:'11',productName:'真实标题',sellerId:expected.sellerId,region:'TH',countryName:'目标国家',images:[
    {id:'i1',url,source:'main',label:'主图 1'},{id:'i2',url,source:'sale',label:'重复'},{id:'i3',url:'https://example.invalid/detail.png',source:'detail',label:'详情'}]};
  const group=imageStudioPickerMediaGroup(product,detail,expected);
  assert.equal(group.productName,'真实标题');assert.equal(group.countryName,'');assert.equal(group.images.length,2);
  assert.equal(group.images[0].id,'i1');assert.match(group.images[0].url,/:800:800.webp\?signature=a%2Fb$/);
  for(const changed of [{productId:'12'},{sellerId:'other'},{region:'US'}])assert.throws(()=>imageStudioPickerMediaGroup(product,{...detail,...changed},expected),/所属店铺/);
});
test('source capacity excludes duplicate already-added URLs and product step uses twelve items',()=>{
  assert.equal(imageStudioPickerCapacity(6,['one','one','two']),4);
  assert.equal(imageStudioPickerCapacity(1,['one']),0);
  const state={products:Array.from({length:13},(_,i)=>({id:String(i+1),title:`商品 ${i+1}`})),categories:[],keyword:'',categoryId:'',page:1,
    step:'products',maxCount:6,existingUrls:[],selectedProducts:new Set(),selectedImages:[],groups:[],ready:true};
  const html=renderImageStudioPicker(state);
  assert.equal((html.match(/data-picker-product=/g)??[]).length,12);assert.match(html,/1 \/ 2/);
  assert.doesNotMatch(html,/使用这个 ID|替换到这个商品/);
});
test('the actual original picker opens its cached-products step without a current product detail',sourceOnly,()=>{
  const jsx=(type,props)=>({type,props}),module={exports:{}},states=[];
  const factory=vm.runInNewContext(readSourceReference('modules/3a70d88538c1dc150766.js'),{a3_0x147ff1(){}},{timeout:1000});
  factory(name=>{
    if(name.includes('esmodule-helpers'))return {defineInteropFlag(){},interopDefault:value=>({default:value}),export(target,key,getter){Object.defineProperty(target,key,{get:getter});}};
    if(name==='react/jsx-runtime')return {jsx,jsxs:jsx};
    if(name==='react')return {useState:value=>{states.push(value);return [value,()=>{}];},useRef:value=>({current:value}),useMemo:callback=>callback(),useEffect(){},useCallback:callback=>callback};
    if(name.includes('ProductOpportunityContext'))return {useProductOpportunityContext:()=>({cacheScope:null,currentRegion:null,nativeCategories:[]})};
    return {};
  },module,module.exports);
  const tree=module.exports.AiAgentProductImagePicker({visible:true,onClose(){},onConfirm(){},existingUrls:[],maxCount:6});
  const nodes=[];const visit=node=>{if(Array.isArray(node)){node.forEach(visit);return;}if(node&&typeof node==='object'){nodes.push(node);visit(node.props?.children);visit(node.props?.footer);}};visit(tree);
  assert.ok(nodes.some(node=>node.props?.title?.props?.children?.includes('选择商品图片')));
  assert.ok(nodes.some(node=>node.props?.children==='请先在商品管理加载商品，再回来选择图片。'));
  assert.ok(nodes.some(node=>node.props?.children==='下一步：选择图片'&&node.props.disabled));
  assert.equal(states[0],'products');
});
