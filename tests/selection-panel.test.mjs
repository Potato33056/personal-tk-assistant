import test from 'node:test';
import assert from 'node:assert/strict';
import {rankingPanel,domesticImage,domesticUrl,domesticThumbnail} from '../src/selection-panel.js';
import {selectionPath,validSelectionInput} from '../src/selection-sample.js';

test('175/176/179: local selection forwards only the expected fields of three fixture actions',()=>{
  const site={site:'TH'},item={...site,id:'demo-03'},favorite={...item,marked:true,revision:1};
  for(const [path,input] of [['selection/list',site],['selection/sources',item],['selection/favorite',favorite]]){
    assert.ok(validSelectionInput(path,input));
    for(const bad of [null,{},[],{...input,site:'th'},{...input,site:['TH']},{...input,credential:'x'},{...input,url:'https://other.invalid'}])
      assert.equal(validSelectionInput(path,bad),false);
  }
  for(const path of ['selection/export','selection/../logout','login','shops/unbind','selection/list?site=TH'])
    assert.equal(validSelectionInput(path,site),false);
  for(const revision of [-1,null,'1',0.5,Number.MAX_SAFE_INTEGER+1])assert.equal(validSelectionInput('selection/favorite',{...favorite,revision}),false);
  assert.equal(validSelectionInput('selection/sources',{...item,id:'seller-99'}),false);
  assert.equal(validSelectionInput('selection/sources',{...item,id:'seller-99'},true),true);
});

const image='https://images.example.invalid/photo.png?a=1&b=2#id';

test('销量榜单只使用当前地区和内滚动参数，空值或非地区信息回退 TH',()=>{
  for(const [value,expected] of [['LOCAL-MX','MX'],['vn','VN'],['LOCAL-th','TH'],['','TH'],[null,'TH'],['GB&token=secret','TH']]){
    assert.equal(selectionPath(value),'/embed/tiktok-selection?country='+expected+'&scroll=inner');
  }
});

test('同款查询仅传一张有效 HTTP(S) 图片，保留嵌套查询参数和原预览',()=>{
  const url=new URL(domesticUrl('  '+image+'  '));
  assert.equal(url.origin+url.pathname,'https://aibuy.1688.com/landingpage');
  assert.deepEqual([...url.searchParams],[['bizType','cbu'],['customerId','cbu'],['outImageAddress',image]]);
  assert.equal(domesticImage('http://images.example.invalid/a b.jpg'),'http://images.example.invalid/a%20b.jpg');
  for(const bad of [null,{},'','//images.invalid','https:photo.jpg','https:///bad','http://','https://a\\b.png',
    'https://a\n.invalid','javascript:void(0)','data:image/png;base64,AA','file:///abc','https://user:pw@images.invalid/a']){
    assert.equal(domesticUrl(bad),'');
    assert.equal(domesticThumbnail(bad,'','<preview>',String),'<preview>');
  }
});

test('榜单初始化期间不渲染旧配置中的回退链接或框架',()=>{
  assert.doesNotMatch(rankingPanel({fallbackUrl:'https://untrusted.invalid/'},String),/<iframe|href=|untrusted/i);
});
