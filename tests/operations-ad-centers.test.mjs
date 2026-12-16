import assert from 'node:assert/strict';
import test from 'node:test';
import {centerReport} from '../operations-service/advertising-centers.mjs';
import {linksForVideo,availableLinks,readCenter} from '../operations-service/web-bc-model.js';
import {centerPanel} from '../operations-service/web-bc.js';
import {adsMarkup} from '../operations-service/web-ads.js';
import {readView,pageUrl} from '../operations-service/web-filters.js';

const center=(id='')=>readCenter(centerReport({center:id}),id);
test('185: default, member and administrator see only the selected business center directory',()=>{
  const one=center(),two=center('9102');
  assert.equal(one.id,'9101');
  assert.equal(one.isAdmin,true);
  assert.equal(two.isAdmin,false);
  assert.deepEqual(one.advertisers.map(a=>a.id),['8101','8102','8104','8201']);
  assert.deepEqual(two.advertisers.map(a=>a.id),['8103']);
  for(const type of ['accounts','shops','advertisers']){
    assert.equal(one[type].some(r=>two[type].some(s=>s.id===r.id)),false);
  }
  assert.throws(()=>center('missing'),{status:404});
  for(const input of [null,{},[],{center:0},{center:'9101',isAdmin:true}]){
    assert.throws(()=>centerReport(input),{status:400});
  }
  assert.doesNotMatch(adsMarkup({page:'ads/bc'},true,false),/data-ad-center/);
  assert.match(adsMarkup({page:'ads/bc'},false,true),/data-ad-center/);
});
test('185: existing video permission and connected advertiser are both necessary',()=>{
  const data=center();
  assert.deepEqual(data.accounts.map(a=>linksForVideo(a,data).map(v=>v.id)),
    [['8101'],[],[],[],[],['8101','8102','8104']]);
  assert.deepEqual(data.accounts.map(a=>availableLinks(a,data).map(v=>v.id)),
    [['8102','8104'],['8101','8102','8104'],[],['8101','8102','8104'],[],[]]);
  const member=center('9102');
  assert.equal(linksForVideo(member.accounts[0],member).length,1);
  assert.equal(availableLinks(member.accounts[1],member).length,0);
  assert.doesNotMatch(centerPanel(member,'accounts'),/data-bc-link/);
  assert.equal(linksForVideo(data.accounts[0],member).length,0);
});
test('185: separate store and advertiser roles, null, zero, unassigned and unconnected are distinct',()=>{
  const data=center();
  assert.deepEqual(data.advertisers[0].stores,['模拟家居 · US','模拟运动 · US']);
  assert.equal(data.advertisers[2].balance,0);
  assert.deepEqual(data.advertisers[2].stores,[]);
  assert.equal(data.advertisers[3].stores,null);
  const html=centerPanel(data,'advertisers');
  assert.match(html,/0.00 USD/);
  assert.match(html,/还没有/);
  assert.match(html,/审核中/);
  assert.doesNotMatch(html,/advertiser=8201/);
  const shops=centerPanel(data,'shops');
  assert.match(shops,/模拟运动合作方/);
  assert.match(shops,/能管店/);
  assert.match(shops,/能投广告/);
  assert.match(shops,/还没授权/);
  assert.match(shops,/data-bc-shop="s7"[^]*?<td>—<\/td>/);
});
test('185: malformed or stale center responses cannot grant access or show an empty success',()=>{
  const input=centerReport({center:'9101'});
  for(const change of [r=>r.id='9102',r=>r.centers[0].count++,r=>r.advertisers[0].connected='yes',
    r=>r.accounts[2].roles='POST',r=>r.accounts[2].advertiserIds=['8103'],r=>r.shops[0].exclusive='8103',
    r=>r.accounts.push(r.accounts[0]),r=>r.shops[0].exclusiveKnown=false,r=>r.advertisers[0].spend7d='0']){
    const invalid=structuredClone(input);change(invalid);assert.throws(()=>readCenter(invalid,'9101'),/资料不完整/);
  }
  const safe=structuredClone(input);
  safe.isAdmin=true;
  safe.centers[0].isAdmin=false;
  safe.accounts[0].name='<img onerror=alert(1)>';
  const normalized=readCenter(safe,'9101');
  assert.equal(normalized.isAdmin,false);
  assert.doesNotMatch(centerPanel(normalized,'accounts'),/<img|data-bc-link/);
});
test('185: advertiser links preserve long IDs, invalid target is not treated as all',()=>{
  const id='9007199254740993128';
  const view=path=>readView(new URL(path,'https://example.invalid'));
  const url=pageUrl('ads',{advertiser:id});
  assert.equal(url,'/tk/ads?advertiser='+id);
  assert.equal(view(url).advertiser,id);
  assert.equal(view(url+'&advertiser=123').advertiser,'invalid');
  assert.equal(view('/tk/ads?advertiser=%3Cwrong%3E').advertiser,'invalid');
  assert.equal(pageUrl('ads/bc',{advertiser:id}),'/tk/ads/bc');
});
