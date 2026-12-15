// The public site's counts illustrate different scopes. Nothing here enters an
// overview response, an account store, a sync, or a write request.
export function demoShops(now) {
  const day = 86400000;
  const examples = [
    ['SG','晴岛文具',100], ['US','野径家居',96,'北美家居店'], ['MY','榕树小铺',91],
    ['TH','海风百货',86], ['PH','飞鸟旅行',72], ['VN','白桦生活',41], ['ID','远岚日用',null]
  ];
  return examples.map(([region,name,score,remark], index) => {
    const key = 'demo-' + region;
    const observedAt = now - (index + 1) * 600000;
    const section = {observedAt, complete:true, attempt:'complete'};
    const violations = Array.from({length:6}, (_, n) => {
      const sequence = n * examples.length + index;
      const open = sequence < 12;
      return {
        record_id:'V-' + region + '-' + n, create_time:now - (sequence + 1) * 3600000,
        type:sequence < 5 ? '严重违规' : '政策合规', reason:n % 2 ? '商品规格信息不一致' : '商品图片与说明不一致',
        punishment:n % 2 ? '商品冻结' : '商品下架', can_appeal:open,
        appeal_deadline:open ? now + (sequence < 4 ? (sequence + 1) * 0.6 : sequence + 1) * day : null,
        appeal_status_label:open ? '未申诉' : sequence < 15 ? '申诉中' : '无需申诉',
        suggestion:'请核对商品图片、规格及详情页中的说明。'
      };
    });
    const reviews = Array.from({length:4}, (_, n) => ({
      review_id:'R-' + region + '-' + n, review_time:now - (n + 1) * day, star_level:1 + n % 2,
      is_replied:!index || n === 3, product_name:'便携水杯', product_id:'P-' + region + '-' + n,
      review_text:n % 2 ? '收到的颜色与图片不同。' : '杯盖有划痕。',
      reply_text:!index || n === 3 ? '已收到您的反馈，我们会核对商品。' : ''
    }));
    const summary = region === 'ID' ? undefined : {
      count:{observedAt,value:{count:[120,83,52,16,0,24][index]}},
      sps:{observedAt,value:{sps_score:[4.9,4.7,4.2,3.8,null,0][index]},
        ...(region === 'TH' ? {failedAt:now-60000} : {})},
      ...(region === 'MY' ? {growth:{observedAt,value:{order_limit:30}}} : {}),
      ...(region === 'PH' ? {growth:{observedAt,value:{order_limit:0}}} : {})
    };
    return {key, name, region, remark, sellerId:'DEMO-' + region, shopCode:'EX-' + region, ignored:false, summary,
      snapshot:{score:{...section,value:score}, shop_status:region === 'VN' ? 3 : 2,
        violations:{...section, records:violations,total:violations.length},
        reviews:{...section, records:reviews,total:reviews.length}}};
  });
}
