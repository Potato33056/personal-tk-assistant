import test from 'node:test';
import assert from 'node:assert/strict';
import {pickNativeOpportunityCollection,collectNativeOpportunitySimilar,NATIVE_OPPORTUNITY_GATHER_DEFAULTS} from '../src/native-opportunity-collection.js';
const scope={sellerId:'7496314056348436617',region:'TH',origin:'https://seller-th.tiktok.com'};
const rows=[1,7,30,4].map((price,index)=>({offerId:String(9007199254740993001n+BigInt(index)),priceInfo:{price:String(price)},promotionURL:'https://detail.1688.com/offer/'+index+'.html'}));
test('native single gathering retains original slice-first and price-min-or-price-max semantics, distinct from ranking',()=>{
  assert.equal(NATIVE_OPPORTUNITY_GATHER_DEFAULTS.imageGatherCount,3);
  assert.deepEqual(pickNativeOpportunityCollection(rows,{imageGatherCount:2,priceMin:5,priceMax:6}),[rows[1]]);
  assert.deepEqual(pickNativeOpportunityCollection(rows,{imageGatherCount:2,priceMax:5}),[rows[0]]);
  assert.deepEqual(pickNativeOpportunityCollection(rows,{imageGatherCount:1,priceMin:5}),[]);
});
test('原生商机未确认或上传前切店时，主图和商品链接均不发送',async()=>{
  const reads=[],image='https://actual.example/image.png';
  const deps={storage:{get:async()=>({})},readAccount:async()=>reads.push('account'),searchRaw:async()=>reads.push('image'),sync:async()=>reads.push('erp')};
  const bound={context:scope,verifyCurrent:async()=>{if(reads.length)throw Error('切店');}};
  for(const uploadConfirmed of [undefined,false,'true',1]){
    await assert.rejects(collectNativeOpportunitySimilar({image,uploadConfirmed},bound,deps),{requestNotSent:true});
  }
  assert.deepEqual(reads,[]);
  await assert.rejects(collectNativeOpportunitySimilar({image,uploadConfirmed:true},bound,deps),/切店/);
  assert.deepEqual(reads,['account']);
});
test('native gather uses actual raw promotion URLs, real ERP receipt and internal ACK; unknown never acknowledges or replays',async()=>{
  for(const status of ['synced','unknown']){
    const sent=[],acks=[],pending={operationId:'actual-operation',startedAt:123};let verified=0;
    const result=await collectNativeOpportunitySimilar({image:'https://actual.example/image.png',uploadConfirmed:true}, {context:scope,verifyCurrent:async()=>verified++},{
      storage:{get:async()=>({'tk-gather-config':{imageGatherCount:2,priceMin:5}})},readAccount:async()=>{},searchRaw:async input=>{
        assert.deepEqual(input,{imageUrl:'https://actual.example/image.png',maxResults:2,uploadConfirmed:true});return rows;
      },
      sync:async options=>{sent.push(options);return {status,pending};},acknowledge:async(...args)=>acks.push(args)});
    assert.deepEqual(sent[0].urls,[rows[1].promotionURL]);assert.equal(verified,3);assert.equal(acks.length,status==='synced'?1:0);assert.equal(result.pending,status==='synced'?null:pending);
  }
});
