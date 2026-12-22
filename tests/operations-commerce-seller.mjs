// Synthetic seller responses for the loopback extension + website test.
// The sites deliberately share item IDs and ledger references, but not amounts.
export const sites = [
  {region:'TH', name:'模拟泰国店', sellerId:'9007199254740993201', globalId:'9107199254740993201',
    subject:'9007199254740996801', currency:'THB', balance:'205.01', payout:'400.34', score:204, sps:4.6},
  {region:'US', name:'模拟美国店', sellerId:'9007199254740993202', globalId:'9107199254740993202',
    subject:'9007199254740996802', currency:'USD', balance:'310.29', payout:'900.71', score:172, sps:3.1}
].map(site => ({...site, pageOrigin:'https://seller-' + site.region.toLowerCase() + '.tiktok.com',
  origin:site.region==='US'?'https://seller.us.tiktokshopglobalselling.com':'https://api16-normal-sg.tiktokshopglobalselling.com',
  bindingKey:site.globalId + site.region, revision:1, failSps:false}));
export const merchantHosts=Object.fromEntries(sites.flatMap(s=>[[s.pageOrigin,s.region],[s.origin,s.region]]));

export function catalog(site) {
  return Array.from({length:5}, (_,i) => ({
    product_id:String(9007199254740993010n + BigInt(i)),
    product_name:site.region + ' 模拟商品 ' + (i + 1) + (i === 0 && site.revision > 1 ? ' 更新' : ''),
    categories:[{level:3, id:'9007199254740993901', name:'模拟类目'}],
    total_sku_count:2, skus:[{seller_sku:site.region + '-' + i}, {seller_sku:'PRIVATE'}],
    price_range:{min_sale_price:'0.10', max_sale_price:'15.50'}, product_status:2,
    edit_time:{create_time:111, update_time:222 + i + (i === 0 ? site.revision : 0)}, buyer:'PRIVATE'
  }));
}

export function merchantResponse(site, url, method, body) {
  const {region, sellerId, globalId, currency, balance, score, sps} = site;
  const param = key => url.searchParams.get(key);
  const money = amount => ({amount, currency});
  if (param('oec_seller_id') && param('oec_seller_id') !== sellerId) throw new Error('Wrong merchant for ' + region);
  switch (url.pathname) {
    case '/api/v3/seller/common/get':
      return {seller:{seller_id:sellerId, shop_region:region, seller_type:1, shop_code:region + '-SHOP',
        shop_status:2, shop_name:site.name}, global_seller:{global_seller_id:globalId, base_region:region},
        ubo_region:'PRIVATE', base_region:'PRIVATE'};
    case '/api/v1/product/local/products/list': {
      const products = catalog(site);
      const start = (Number(param('page_number') || 1) - 1) * 2;
      return {total_product_count:products.length, page_size:2, products:products.slice(start, start+2)};
    }
    case '/api/v2/insights/seller/ttp/product/list':
      return {items:[]};
    case '/api/v1/seller/experience-score/score-overview':
      return site.failSps ? null : {overview:{score:sps, version:{switchStage:2}}};
    case '/api/v1/seller/growth_center/novice/record/get':
      return {ShopNoviceModel:{ShopId:sellerId, CountryCode:region, NoviceStatus:2}, OrderLimit:region === 'US' ? 0 : 30};
    case '/passport/account/info/v2/':
      return {user_id_str:site.subject, email:'PRIVATE'};
    case '/api/v1/seller/governance_margin/account/get':
      if (param('shop_id') !== site.subject || param('sale_type') !== '1') throw new Error('Wrong deposit account for ' + region);
      return {opened:true, currency, available_balance:balance, margin_amount:'250',
        margin_payable_amount:region==='US'?'0':balance==='227.82'?'22.18':'44.99',
        margin_withdrawable_amount:'35', margin_freeze_amount:'8', margin_withdraw_freeze_amount:'1.35',
        enough:region === 'US'};
    case '/api/v1/seller/governance_margin/flow/list':
      return {count:1, records:[{flow_id:'fl-'+param('flow_type'), quote_display:'-14.00', buyer:'PRIVATE'}]};
    case '/api/v1/finance/acquiring/security_deposit_refund/order/list':
      if (method !== 'POST' || JSON.parse(body).biz_scenario !== 2) throw new Error('Wrong refund lookup');
      return {total:1, records:[{refund_id:'rf-1', refund_amount:money('2.00'), bank:'PRIVATE'}]};
    case '/api/v1/pay/statement/order/list':
      return {sum_settlement_amount:money(param('tradeType') === '1' ? '100' : '-5')};
    case '/api/v1/pay/statement/list/detail':
      return {sum_payable_amount:money('70')};
    case '/api/v1/pay/statement/stat/info':
      return {to_settle_amount_stat:{amount:money('20')}};
    case '/api/v1/pay/payout/seller/payment/list':
      return {payment_records:[{payment_id:'9007199254740993333', payment_start_time:Date.now()-60000,
        payment_status:20, payment_success_time:Date.now(), payment_amount:{amount:site.payout, currency:'CNY'}, payer:'PRIVATE'}]};
    case '/api/v1/account/ahr/score':
      return {score};
    case '/api/v1/seller/growth_center/shop/violation/records/list':
      return {total:0, records:[]};
    default:
      throw new Error('Unexpected fixture route ' + url.pathname);
  }
}

// Runs inside the copied extension, including after a worker restart. Forward
// only the expected synthetic calls. Never forward a live cookie or header.
export function installCommerceTransport({origin, hosts}) {
  const local = self.fetch.bind(self);
  self.fetch = (input, init) => {
    const url = new URL(typeof input === 'string' ? input : input.url || input);
    // These first-page and silent loader regressions predate independent scheduling.
    // operations-{profiles,summary}-mv3-smoke exercise the current scheduler.
    if (url.origin === origin) {
      if (url.pathname === '/api/v1/device/summary/start') {
        const {autoSyncVersion,metricVersion,...body}=JSON.parse(init.body);
        return local(input,{...init,body:JSON.stringify(body)});
      }
      if (['/api/v1/device/login','/api/v1/device/health'].includes(url.pathname)) {
        return local(input,init).then(async response=>{
          if (!response.ok) return response;
          const {autoSyncVersion,...reply}=await response.json();
          return Response.json(reply);
        });
      }
    }
    if (url.protocol === 'chrome-extension:' || url.origin === origin) return local(input, init);
    const region = hosts[url.origin];
    if (!region) throw Error('Isolated merchant fixture only');
    return local(origin + '/__merchant/' + region + url.pathname + url.search, {
      credentials:'omit', redirect:'error', method:init?.method, body:init?.body
    });
  };
}
