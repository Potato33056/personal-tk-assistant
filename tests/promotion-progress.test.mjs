import assert from 'node:assert/strict';
import vm from 'node:vm';
import {test} from 'node:test';
import {readSourceReference,sourceOnly} from './source-reference.mjs';
import {promotionProgressState,renderPromotionProgress} from '../src/promotion-progress.js';

function originalStatusBar(){
  const exports={},jsx=(type,props)=>({type,props});
  const helpers={defineInteropFlag(){},interopDefault:module=>({default:module}),export:(target,key,get)=>Object.defineProperty(target,key,{get})};
  const factory=vm.runInNewContext(readSourceReference('modules/d2b760c75ca81a8843e9.js'),{a3_0x147ff1(){}},{timeout:1000});
  factory(name=>name.includes('esmodule-helpers')?helpers:name==='react/jsx-runtime'?{jsx,jsxs:jsx}:new Proxy({},{get:(_,key)=>key}),{},exports);
  return exports.FlashSaleStatusBar;
}
function nodes(tree,result=[]){if(!tree||typeof tree!=='object')return result;result.push(tree);for(const child of [tree.props?.children].flat(Infinity))nodes(child,result);return result;}
function texts(tree){if(tree==null||typeof tree==='boolean')return '';if(typeof tree!=='object')return String(tree);return [tree.props?.children].flat(Infinity).map(texts).join('');}

test('status labels, counters, percentage and action callbacks follow the whole recovered source factory',sourceOnly,()=>{
  const render=originalStatusBar();
  for(const value of [{isRunning:true,total:7,current:2,success:1,failed:1,currentActivityName:'真实活动名称'},
    {isRunning:false,total:7,current:7,success:5,failed:2,currentActivityName:'completed name'},
    {isRunning:true,total:0,current:0,success:0,failed:0,runningLabel:'创建中'},
    {isRunning:false,total:3,current:1,success:0,failed:1,doneLabel:'创建完成'}]){
    let stopped=0,reset=0;
    const tree=render({...value,onStop:()=>stopped++,onReset:()=>reset++}),all=nodes(tree),original=texts(tree),state=promotionProgressState(value),html=renderPromotionProgress(value);
    assert.equal(all.find(node=>node.type==='Progress').props.percent,state.percent);
    for(const token of [value.isRunning?'创建中':'创建完成','进度：','成功：','失败：',value.isRunning?'停止':'重置']){assert.ok(original.includes(token));assert.ok(html.includes(token));}
    const action=all.find(node=>node.type==='Button');action.props.onClick();
    assert.equal(stopped,value.isRunning?1:0);assert.equal(reset,value.isRunning?0:1);
    assert.equal(html.includes('当前: '),!!value.isRunning&&!!value.currentActivityName);
  }
});

test('original owner visibility is running or processed; no floating, dialog, extra summary or ordinary close controls',sourceOnly,()=>{
  const owner=readSourceReference('modules/a5515a6e7f731bed0e9e.js');
  assert.match(owner,/_0x1b94a3\.isRunning \|\| _0x1b94a3\.current > 0/);
  assert.equal(renderPromotionProgress({isRunning:false,total:4,current:0}), '');
  assert.ok(renderPromotionProgress({isRunning:true,total:4,current:0}));
  const html=renderPromotionProgress({isRunning:false,total:4,current:1,success:1,failed:0});
  assert.ok(html.includes('重置'));assert.doesNotMatch(html,/dialog|modal|关闭|收起|展开|待确认|未提交|未完成/);
  assert.doesNotMatch(html,/position:\s*(fixed|absolute)|draggable/);
});

test('activity text is escaped and no merchant results are manufactured',()=>{
  const html=renderPromotionProgress({isRunning:true,total:1,current:0,success:0,failed:0,currentActivityName:'<img src=x onerror=alert(1)>'});
  assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img'));
  assert.match(html,/data-promotion-progress-success>0/);assert.match(html,/data-promotion-progress-failed>0/);
});
