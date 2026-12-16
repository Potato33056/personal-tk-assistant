import test from 'node:test';
import assert from 'node:assert/strict';
import {demoShops} from '../operations-service/web-demo.js';
import {riskSeries} from '../operations-service/web-charts.js';
import {readView,websiteScope,pageUrl} from '../operations-service/web-filters.js';
import {isSevere,violationCategory,violationTypeText,penaltyOrder,punishments,matchesPenalty} from '../operations-service/web-violation-groups.js';
import {renderWebsite} from '../operations-service/web-dashboard.js';

const now=Date.UTC(2026,11,16,8);
const scope=(shops,page,query={})=>websiteScope(shops,readView(new URL(pageUrl(page,query),'https://example.invalid')),now);
const site=(region,rows)=>({key:region,sellerId:'90071992547409983',region,name:'模拟 '+region,
  snapshot:{violations:{records:rows,total:rows.length,observedAt:now,complete:true}}});

test('107: classify only the type, with a stable priority and independent raw wording',()=>{
  const examples={
    严重违规:['严重违反','Critical violation','Serious','SEVERE','Pelanggaran berat','Schwerwiegend','Grave','Nghiêm trọng','crítico'],
    订单履约:['履约违规','Order fulfillment','订单履约服务','Logística','Bestellung','Pedidos','Pemenuhan','đơn hàng','atendimento'],
    服务指标:['商家服务指标','customer service','layanan','Dienstleistung','Servicio','Serviço','Dịch vụ'],
    政策合规:['政策违反','合规处罚','Policy compliance','Richtlinie','Kebijakan','Chính sách','Política'],
    其他:['其他','未见过的原文','非严重违规'],
    类别待核对:[undefined,null,0,8,' 17 ','   ']
  };
  for (const [name,types] of Object.entries(examples)) for (const type of types) {
    const row=Object.freeze({type,reason:'严重违规',punishment:'政策合规',punishment_types:[1,2]});
    assert.equal(violationCategory(row),name,String(type));
    assert.equal(isSevere(row),name==='严重违规');
    if (typeof type==='string' && type.trim()!==name) assert.equal(violationTypeText(row),type.trim());
  }
  assert.equal(violationCategory({type:'  Serious  order policy  '}),'严重违规');
  assert.equal(violationCategory({type:'订单履约服务'}),'订单履约');
  assert.equal(violationCategory({type:'Customer service policy'}),'服务指标');
  assert.equal(violationCategory({violation_type:'政策合规违规'}),'政策合规');
  assert.equal(violationTypeText({type:'服务指标',violation_type:'服务指标违规'}),'服务指标违规');
});

test('108,126: each confirmed phrase uses the corresponding group, independently of numeric codes and order',()=>{
  const phrases={
    商品冻结:['商品已冻结','Item Frozen','dibekukan','đóng băng','eingefroren','congelado'],
    商品下架:['商品被移除','暂停销售','removed','Product deactivated','taken down','delisted','dihapus','entfernt'],
    降曝光:['店铺曝光度降低','Visibility reduced','hiển thị','Sichtbar'],
    联盟取消:['达人权限','店铺联盟计划已取消','Affiliate','Creator','tiếp thị liên kết'],
    违规扣分:['AHR 违规分：7 分','Violation points','Pontos','Punkte','Điểm'],
    限单:['每日订单创建数量已受限','最大订单','Orders are limited','Order cap','Batas pesanan','límite de pedidos','Bestelllimit'],
    '关店/店铺暂停':['封店','店铺暂停运营','shop is closed','store suspension','Penutupan toko','Schließung'],
    发品受限:['暂停发布商品','上架权限','Product listing suspended','listing ban','listing rights','unggah produk','đăng sản phẩm'],
    资金提现冻结:['资金冻结','暂停资金提现功能','withdrawal frozen','funds','settlement','Rút tiền','Auszahlung'],
    仅通知:['通知：未产生违规处罚。','No enforcement','Notification only','Pemberitahuan','Aviso','Thông báo'],
    其他处罚:['活动权限已暂停','店铺订单已取消','<img src=x>']
  };
  assert.deepEqual(Object.keys(phrases),penaltyOrder);
  for (const [expected,terms] of Object.entries(phrases)) for (const text of terms){
    const row=Object.freeze({punishment:text,punishment_types:[20,99],reason:'其他'});
    assert.deepEqual(punishments(row),[expected],text);
    assert.ok(matchesPenalty(row,text));
    assert.ok(matchesPenalty(row,expected));
  }
  assert.deepEqual(punishments({punishment:'通知：未产生违规处罚。资金冻结'}),['仅通知']);
  assert.deepEqual(punishments({punishment:'； ;\n\r\n  '}),[]);
  assert.deepEqual(punishments({punishment_types:[0,1,2]}),[]);
  const combined=Object.values(phrases).reverse().flat().join('；');
  assert.deepEqual(punishments({punishment:combined}),penaltyOrder);
  for(const sep of ['；',';','\n','\r\n']){
    const punishment=['Exposure 降曝光','违规分：7 分','AHR 违规分：3 分','资金冻结','商品冻结','商品下架'].join(sep);
    assert.deepEqual(punishments({punishment}),['商品冻结','商品下架','降曝光','违规扣分','资金提现冻结']);
  }
});

test('107,108,126: chart counts, groups and legacy text filters select the same tickets across duplicate numbers',()=>{
  const first={record_id:'x',type:'Serious policy violation',create_time:now,punishment:'资金冻结；违规分：7 分；AHR 违规分：3 分'};
  const shops=[site('TH',[first,first,{...first,record_id:'y',type:'服务指标违规',punishment:'商品已冻结'}]),
    site('MY',[{...first,type:'订单履约违规',punishment:'发布商品受限；<svg onload=1>'}])];
  const home=scope(shops,'home');
  const series=riskSeries(home);
  assert.deepEqual(Object.fromEntries(series.categories),{严重违规:1,服务指标:1,订单履约:1});
  assert.deepEqual(Object.fromEntries(series.penalties),{违规扣分:1,资金提现冻结:1,商品冻结:1,发品受限:1,其他处罚:1});
  for(const [punishment,n] of series.penalties) {
    const result=scope(shops,'violations',{punishment});
    assert.equal(result.total,n);
    const html=renderWebsite(result,{empty:false,demo:false});
    assert.doesNotMatch(html,/<svg onload/);
    assert.equal(result.rows[0].shop.region,['发品受限','其他处罚'].includes(punishment)?'MY':'TH');
  }
  for(const punishment of [first.punishment,'资金冻结','违规分：7 分']){
    const result=scope(shops,'violations',{punishment});
    assert.equal(result.total,1);
    assert.ok(renderWebsite(result,{empty:false,demo:false}).includes('value="'+punishment+'" selected'));
  }
  assert.equal(scope(shops,'violations',{keyword:'Serious policy'}).total,1);
  assert.equal(scope(shops,'violations',{keyword:'严重违规'}).total,1);
  assert.deepEqual(scope(shops,'health',{kind:'severe'}).stores,[shops[0]]);
  assert.deepEqual(scope(shops,'violations',{kind:'severe'}).rows.map(r=>r.record),[first]);
});

test('107,108: all 127 active example groups keep one type per ticket and one entry per distinct penalty',()=>{
  const examples=demoShops(now).filter(s=>!s.shelved);
  assert.equal(examples.length,7);
  for(let mask=1;mask<128;mask++){
    const sites=examples.filter((s,i)=>(mask & (1<<i))!==0);
    const series=riskSeries(scope(sites,'home'));
    assert.equal(series.categories.reduce((total,[,n])=>total+n,0),sites.reduce((n,s)=>n+s.snapshot.violations.total,0));
    const totals=new Map(series.penalties);
    for (const punishment of penaltyOrder) assert.equal(scope(sites,'violations',{punishment}).total,totals.get(punishment)||0);
  }
});
