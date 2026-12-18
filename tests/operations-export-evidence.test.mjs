// #181. These are the public shop collector's formatter calls. The cloud
// ranking widget is a separate page and its download format is still unknown.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const original=new URL('../../tk-aurora-3.3.2-audit/recovered/',import.meta.url);
const formatter=new URL('project/common/exportPlus__chance__lKgjT.js',original);
const source=new URL('project/pages/exportTools__chance__2clbN.js',original);
const embed=new URL('modules/80b9e075cf8a4784337d.js',original);
const parity={skip:[formatter,source,embed].every(path=>existsSync(path))?false:'未配置极光 v3.3.2 原包'};
const product=(id,sold=0)=>({productId:id,title:'模拟商品 '+id,
  link:'https://shop.invalid/items/'+id,mainImage:'https://shop.invalid/300:300/'+id,
  fullPrice:'THB 23',priceNumber:'23',sold});

function collect(){
  const calls=[];
  const factory=runInNewContext(readFileSync(formatter,'utf8'),{a3_0x3e214e(){},a3_0x2e04(){}},
    {timeout:1000,contextCodeGeneration:{strings:false,wasm:false}});
  const exposed={};
  const record=type=>(table,name)=>calls.push({type,table,name});
  factory(id=>{
    if(id==='@parcel/transformer-js/src/esmodule-helpers.js')
      return {defineInteropFlag(){},export(target,name,get){Object.defineProperty(target,name,{get});}};
    assert.equal(id,'../methods');
    return {exportStringArrayToCSV:record('csv'),exportStringArrayToXLS:record('xlsx')};
  },{},exposed);
  return {calls,exposed};
}

test('181: local collection and the externally embedded ranking are separate in the 3.3.2 package',parity,()=>{
  const tool=readFileSync(source,'utf8'),panel=readFileSync(embed,'utf8');
  assert.match(panel,/\/embed\/tiktok-selection\?country=/);
  assert.doesNotMatch(panel,/exportProductsDB|exportProductsNormal|exportProductsToExcel/);
  assert.doesNotMatch(tool,/\/embed\/tiktok-selection/);
  assert.match(tool,/exportProductsDB\.getAll\(\)/);
  assert.match(tool,/export-tools-mode", "normal"/);
  const split=tool.indexOf('.length > 5000');
  assert.ok(split>tool.indexOf('exportProductsDB.getAll()'));
  const normal=tool.indexOf('exportProductsNormal',split);
  const templates=tool.indexOf('exportProductsToExcel',split);
  assert.ok(normal>split&&templates>normal);
  assert.ok(tool.includes('products-normal-part'));
});

test('181: local normal export has eight fields and one row for each supplied synthetic product',parity,()=>{
  const {calls,exposed}=collect();
  const inputs=[product('9007199254740993223'),product('9007199254740993224',73)];
  exposed.exportProductsNormal(inputs);
  assert.equal(calls.length,1);
  const [{type,table}]=calls;
  assert.equal(type,'csv');
  assert.equal(table.length,3);
  assert.ok(table.every(row=>row.length===8));
  for(const [i,item] of inputs.entries()){
    const row=table[i+1];
    assert.equal(row[0],item.productId);
    assert.equal(row[1],item.title);
    assert.equal(row[3],item.mainImage);
    assert.equal(row[6],String(item.sold));
    assert.ok(row[7]);
  }
});

test('181: the two TikTok and two Miaoshou formats expand local products by color and size',parity,()=>{
  const {calls,exposed}=collect();
  const types=Array.from(exposed.AVAILABLE_TEMPLATES,t=>t.type);
  assert.deepEqual(types,['tiktok-short-sleeve','tiktok-hoodie','miaoshou-tshirt','miaoshou-hoodie']);
  const items=[product('9007199254740993223'),product('9007199254740993224',12)];
  for(const type of types){
    const tk=type.startsWith('tiktok');
    const first=tk?6:9;
    exposed.exportProductsToExcel(type,items);
    const output=calls.shift();
    assert.equal(output.type,tk?'csv':'xlsx');
    assert.ok(output.name.endsWith('.'+output.type));
    const rows=output.table.slice(first);
    assert.equal(rows.length,24);
    assert.equal(output.table[tk?0:8].length,tk?42:22);
    assert.ok(rows.every(row=>row.length===(tk?42:22)));
    for(let i=0;i<items.length;i++){
      const block=rows.slice(i*12,(i+1)*12);
      assert.equal(block[0][tk?2:1],items[i].title);
      assert.ok(block[0][tk?4:3].startsWith(items[i].mainImage.replace('300:300','800:800')));
      assert.equal(new Set(block.map(r=>r[tk?16:14])).size,2);
      assert.equal(new Set(block.map(r=>r[tk?19:15])).size,6);
      if(!tk)assert.ok(block.every(r=>r[6]===items[i].productId));
    }
    assert.throws(()=>exposed.exportProductsToExcel(type,[]),/不能为空/);
    assert.equal(calls.length,0);
  }
  assert.ok(items.every(i=>i.mainImage.includes('300:300')));
});
