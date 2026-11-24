import test from 'node:test';
import assert from 'node:assert/strict';
import {collectionScope,collectionPage,collectionCsv,addCollectionRecords,readCollectionRecords,removeCollectionRecords,collectedOpportunityPlatforms} from '../src/collection-workspace.js';

const seller={sellerId:'9007199254740993123',region:'TH',origin:'https://seller-th.tiktok.com'};
const rows=[
  {id:'first',platform:'1688',product_name:'Rattan tray',product_id:'9007199254740993124',shop_name:'Design Outlet',collection_time:10,collection_status:'success'},
  {id:'second',platform:'1688',product_name:'Lamp',product_id:'200',shop_name:'RATTAN studio',collection_time:20,collection_status:'failed'},
  {id:'third',platform:'amazon',product_name:'Rattan chair',product_id:'A3',collection_time:30,collection_status:'success',sync_to_miaoshou:true},
  {id:'fourth',platform:'1688',product_name:'Untimed',product_id:'400',collection_status:'collecting'}
];

test('opportunity badges use exact source IDs and deduplicate each collected platform',()=>{
  const first='9007199254740993124',second='9007199254740993125';
  const records=[
    {source_opportunity_id:first,platform:'1688'},
    {source_opportunity_id:first,platform:'1688'},
    {source_opportunity_id:first,platform:'amazon'},
    {source_opportunity_id:second,platform:'amazon'},
    {source_opportunity_id:second,platform:'invalid'},
    {source_opportunity_id:Number(first),platform:'amazon'},
    {source_opportunity_id:'other-lead',platform:'1688'}
  ];
  assert.deepEqual(collectedOpportunityPlatforms(records,[first,second]),new Map([
    [first,new Set(['1688','amazon'])],[second,new Set(['amazon'])]
  ]));
});

test('collection records require a known HTTPS shop scope and preserve precise seller IDs',async()=>{
  assert.deepEqual(JSON.parse(collectionScope(seller)),[seller.origin,'TH','9007199254740993123']);
  assert.equal(collectionScope({...seller,region:'th'}),collectionScope(seller));
  for(const changed of [{sellerId:'9007199254740993124'},{region:'US'},{origin:'https://seller.tiktokshopglobalselling.com'}]){
    assert.notEqual(collectionScope({...seller,...changed}),collectionScope(seller));
  }
  assert.equal(collectionScope({...seller,sellerId:9007199254740993123}),'');
  assert.equal(collectionScope({...seller,origin:'http://seller-th.tiktok.com'}),'');
  await assert.rejects(readCollectionRecords(),/未确认当前店铺/);
  await assert.rejects(addCollectionRecords(seller,[{id:'1',platform:'unknown'}]),/缺少有效/);
  await assert.rejects(removeCollectionRecords(seller,'unknown'),/无法识别/);
});

test('source and case-insensitive name, ID and shop filtering use collection time order and exact paging',()=>{
  const current=collectionPage(rows,{platform:'1688',keyword:'RaTtAn',pageSize:1,page:2});
  assert.deepEqual(current.matching.map(row=>row.id),['second','first']);
  assert.deepEqual(current.rows.map(row=>row.id),['first']);
  assert.equal(current.pages,2);
  assert.deepEqual(current.stats,{total:4,success:2,failed:1,synced:1,1688:3,amazon:1});
  assert.deepEqual(collectionPage(rows,{platform:'amazon',keyword:'rattan'}).rows.map(row=>row.id),['third']);
  assert.deepEqual(collectionPage(rows,{keyword:'9007199254740993124'}).rows.map(row=>row.id),['first']);
  assert.deepEqual(collectionPage(rows,{page:4,pageSize:2}).rows.map(row=>row.id),['fourth']);
  assert.equal(collectionPage(rows,{keyword:'unmatched'}).page,1);
});

test('collection export keeps original 19 columns and literal IDs, protects formula cells and escapes punctuation',()=>{
  const csv=collectionCsv([{...rows[0],product_name:'  =SUM(2,3)',shop_name:'Studio "A"',product_images:['a','b'],min_price:0.95,
    max_price:1.25,country:'CN',sales_count:0,rating:0,review_count:0,source_opportunity_id:'9007199254740993125'}]);
  const [header,record]=csv.split('\r\n');
  assert.ok(header.startsWith('\ufeff"商品链接","名称","图片链接"'));
  assert.equal(header.split(',').length,19);
  assert.ok(header.endsWith('"评分","评论数","来源商机","采集时间"'));
  assert.ok(record.includes("\"'  =SUM(2,3)\""));
  assert.ok(record.includes('"a|b","0.95","1.25","Studio ""A"""'));
  assert.ok(record.includes('"9007199254740993124","CN","1688","0"'));
  assert.ok(record.includes('"9007199254740993125"'));
});
