// Only the human-readable type and punishment are used here. Numeric
// punishment codes, reasons and appeal status are independent seller fields.
// The first matching family wins for each phrase, including a funds freeze.
const typeFamilies=[
  ['严重违规',['严重','critical','severe','serious','berat','schwerwiegend','crític','grave','nghiêm trọng']],
  ['订单履约',['履约','fulfil','order','pemenuhan','pesanan','órdenes','pedidos','bestellung','đơn hàng','logístic','atendimento']],
  ['服务指标',['服务','service','layanan','servicio','serviço','dịch vụ','dienst']],
  ['政策合规',['政策','合规','policy','compliance','polític','kebijakan','chính sách','richtlinie']]
];

export const penaltyOrder=['商品冻结','商品下架','降曝光','联盟取消','违规扣分','限单',
  '关店/店铺暂停','发品受限','资金提现冻结','仅通知','其他处罚'];
const penaltyFamilies=[
  ['仅通知',['未产生违规处罚','仅通知','informational','no enforcement','notification only','aviso','pemberitahuan','thông báo']],
  ['资金提现冻结',['提现','资金','结算','withdraw','fund','settlement','retirada','saque','penarikan','rút tiền','auszahlung']],
  ['违规扣分',['违规分','poin','pontos','điểm','punkte']],
  ['联盟取消',['联盟','达人','affiliate','afilia','creator','tiếp thị liên kết']],
  ['限单',['订单量','订单创建','最大订单','order creation','order limit','order cap','orders limited','orders are limited',
    'order volume','límite de pedidos','limite de pedidos','batas pesanan','giới hạn đơn hàng','bestelllimit']],
  ['关店/店铺暂停',['关店','封店','店铺暂停','店铺关闭','店铺已关闭','closure','shop closed','shop is closed','shop suspen',
    'store suspen','encerramento','fechamento','penutupan toko','đóng cửa hàng','schließung']],
  ['发品受限',['发品','上架权限','发布商品','listing permission','listing privilege','listing right','listing ban',
    'product listing terminated','product listing suspended','product listing restricted','product listing disabled',
    'product listing is restricted','product listing is disabled','publicação de produtos','unggah produk','đăng sản phẩm']],
  ['商品冻结',['冻结','freeze','frozen','froze','congel','dibekukan','đóng băng','eingefroren']],
  ['商品下架',['下架','移除','删除','暂停销售','deactivat','removal','remove','delist','takedown','taken down',
    'remoção','removido','dihapus','diturunkan','eliminad','entfern']],
  ['降曝光',['曝光','visib','visível','visibilitas','hiển thị','sichtbar']]
];

function family(text,rules,fallback) {
  const normalized=text.toLowerCase().replace(/\s+/g,' ');
  return rules.find(([,terms])=>terms.some(term=>normalized.includes(term)))?.[0] ?? fallback;
}

export function violationCategory(record) {
  const type=record.type ?? record.violation_type;
  if (typeof type!=='string' || !type.trim() || /^\d+$/.test(type.trim())) return '类别待核对';
  // Preserve the legacy explicit negative. Do not promote it to a severe
  // incident merely because the two Chinese characters are present.
  if (type.trim()==='非严重违规') return '其他';
  return family(type,typeFamilies,'其他');
}

export function violationTypeText(record) {
  const raw=record.violation_type || record.type;
  return raw==null || String(raw).trim()===violationCategory(record) ? '' : String(raw).trim();
}
export const isSevere=record=>violationCategory(record)==='严重违规';

function parts(record) {
  if (typeof record.punishment!=='string') return [];
  return record.punishment.split(/[；;\n]+/).map(t=>t.trim()).filter(Boolean);
}

export function punishments(record) {
  const groups=new Set();
  for (const text of parts(record)) {
    // Past versions also stored literal display labels.
    groups.add(penaltyOrder.includes(text) ? text : family(text,penaltyFamilies,'其他处罚'));
  }
  return penaltyOrder.filter(name=>groups.has(name));
}

export function matchesPenalty(record,value) {
  return record.punishment===value || parts(record).includes(value) || punishments(record).includes(value);
}
