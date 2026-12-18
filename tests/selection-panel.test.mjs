import test from 'node:test';
import assert from 'node:assert/strict';
import {rankingUrl,rankingMessage,domesticImage,domesticUrl,domesticThumbnail} from '../src/selection-panel.js';
import {validSelectionInput} from '../src/selection-sample.js';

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
});

const origin='https://vi.91jiguang.com',image='https://images.example.invalid/photo.png?a=1&b=2#id';

test('销量榜单只使用当前地区和内滚动参数，空值或非地区信息回退 TH',()=>{
  for(const [value,expected] of [['LOCAL-MX','MX'],['vn','VN'],['LOCAL-th','TH'],['','TH'],[null,'TH'],['GB&token=secret','TH']]){
    assert.equal(rankingUrl(value),origin+'/embed/tiktok-selection?country='+expected+'&scroll=inner');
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

test('榜单消息仅接受当前榜单 frame、正确来源与约定消息结构，拒绝登录和支付通道',()=>{
  const source={},match={source:'jg-embed',type:'openDomesticMatch',imageUrl:image,title:'  手机壳 '};
  const receive=(data,overrides={})=>rankingMessage({source,origin,data,...overrides},source);
  assert.deepEqual(receive(match),{type:'match',image,title:'手机壳'});
  for(const overrides of [{source:{}},{source:null},{origin:'null'},{origin:origin+'.invalid'},{origin:'http://vi.91jiguang.com'}]){
    assert.equal(receive(match,overrides),null);
  }
  for(const data of [null,{},'openDomesticMatch',{...match,source:'other'},{...match,imageUrl:'data:text/html,test'},
    {...match,type:'ready'},{...match,type:'auth-channel'},{...match,type:'openPayment'}]){
    assert.equal(receive(data),null);
  }
  const resize=height=>receive({source:'jg-embed',type:'resize',height});
  for(const height of [480,'52.2'])assert.deepEqual(resize(height),{type:'loaded'});
  for(const height of [0,-1,'',null,NaN,Infinity,'Infinity',true,['1'],{}])assert.equal(resize(height),null);
});
