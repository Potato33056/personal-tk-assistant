// TK 极光 3.2.2 /api/plugin/clf 的 op.list，核对于 2026-11-23。
// 仅包含只读列表配置。相同的配置合并为一组，地区按原接口的键区分。
const marketsWithTabFilter = new Set([
  'US','MY','VN','PH','SG','TH','LOCAL-MY','LOCAL-VN','LOCAL-PH','LOCAL-SG','LOCAL-TH','LOCAL-BR'
]);
const marketsWithoutTabFilter = new Set([
  'GB','UK','IE','NO','AT','BE','CZ','DE','ES','FR','GR','HU','IT','NL','PL','PT','JP','ID','SA','BR','MX',
  'LOCAL-GB','LOCAL-UK','LOCAL-IE','LOCAL-NO','LOCAL-AT','LOCAL-BE','LOCAL-CZ','LOCAL-DE','LOCAL-ES',
  'LOCAL-FR','LOCAL-GR','LOCAL-HU','LOCAL-IT','LOCAL-NL','LOCAL-PL','LOCAL-PT','LOCAL-JP','LOCAL-ID','LOCAL-SA','LOCAL-MX'
]);
const usSearchSources = ['SEARCH_OUT_STOCK','SEARCH_BLUE_OCEAN','SEARCH_HOT_SEARCH','SEARCH_HOT_TRENDING',
  'SEARCH_BLUE_OCEAN_NEW','SEASONAL','FESTIVAL','PRODUCT_TO_WORD_SEARCH'];

export function opportunityTypesForRegion(region) {
  if(region==='LOCAL-US')return [
    {name:'精选产品',val:111111,extraGet:{theme_code:['most_wanted','global_best_seller']}},
    {name:'消费者热搜',val:222222,extraGet:{lead_source:[...usSearchSources],opportunity_type:2}},
    {name:'高爆短视频',val:333333,extraGet:{exclude_lead_source:[...usSearchSources],opportunity_type:2}},
    {name:'潜力机会',val:444444,extraGet:{exclude_theme_code:['top_picks','holiday_trends','global_best_seller'],opportunity_type:3}}
  ];
  if(!marketsWithTabFilter.has(region)&&!marketsWithoutTabFilter.has(region))return [];
  return [
    {name:'热搜词',val:111111,tab:'trending_keywords',type:2},
    {name:'热门商品',val:222222,tab:'high_potential_products',type:3}
  ].map(({name,val,tab,type})=>({name,val,extraGet:{tab,opportunity_type:type,
    ...(marketsWithTabFilter.has(region)?{tab_code_filter:[tab]}:{})}}));
}
