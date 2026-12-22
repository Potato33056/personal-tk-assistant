// Shared by the extension and the operations service. Never forward raw
// merchant objects, display-only amounts or inferred currencies.
export const productMetricKeys = [
  'pv','unit_sold_cnt','order_cnt','gmv','impression_cnt',
  'video_listing_impression_cnt','video_pv','video_uv','video_buyer_cnt','video_ctr','video_cvr','video_gmv','video_unit_sold_cnt',
  'product_card_listing_impression_cnt','product_card_pv','product_card_uv','product_card_buyer_cnt','product_card_ctr',
  'product_card_cvr','product_card_gmv','product_card_unit_sold_cnt','product_card_order_cnt','add_to_cart_users_cnt'
];

// Match the workbench's inclusive calendar dates, including DST transitions.
export function recentProductDates(days=7, now=Date.now()) {
  const today=new Date(now),start=new Date(today);
  start.setDate(start.getDate()-days);
  return [start,today].map(date=>[date.getFullYear(),date.getMonth()+1,date.getDate()].map(value=>String(value).padStart(2,'0')).join('-'));
}

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const decimal = value => {
  if (typeof value === 'number' && value >= 0 && value <= Number.MAX_SAFE_INTEGER) value = String(value);
  if (typeof value === 'string' && /^\d+(\.\d+)?$/.test(value.trim())) return value.trim();
};
const currency = value => typeof value === 'string' && /^[A-Za-z]{3}$/.test(value.trim()) ? value.trim().toUpperCase() : undefined;
const count = value => {
  if (Number.isSafeInteger(value) && value >= 0) return value;
  if (typeof value !== 'string' || !/^\d+$/.test(value.trim())) return;
  return Number.isSafeInteger(Number(value)) ? Number(value) : value.trim();
};

export function normalizeProductStats(raw) {
  const result = {};
  if (!record(raw)) return result;
  for (const key of productMetricKeys) {
    const value = raw[key];
    if (value == null) continue;
    if (key.endsWith('gmv')) {
      const amount = decimal(record(value) ? value.amount : value);
      const code = currency(value.currency ?? value.currency_code);
      if (amount != null) result[key] = {amount, ...(code ? {currency:code} : {})};
    } else if (/_(ctr|cvr)$/.test(key)) {
      const rate = typeof value === 'number' ? value : Number(decimal(value));
      if (rate >= 0 && rate <= 1) result[key] = rate;
    } else {
      const number = count(value);
      if (number != null) result[key] = number;
    }
  }
  return result;
}

export function normalizeProductOffer(raw) {
  const result = {};
  if (!record(raw)) return result;
  const stock = count(raw.stock);
  if (Number.isSafeInteger(stock)) result.stock = stock;
  for (const key of ['min_promotion_price','max_promotion_price']) {
    const amount = decimal(raw[key]);
    if (amount != null) result[key] = amount;
  }
  const code = currency(raw.currency);
  if (code) result.currency = code;
  if (Array.isArray(raw.promotions)) {
    const promotions = [];
    for (const row of raw.promotions) {
      if (!record(row)) continue;
      const id = Number.isSafeInteger(row.promotion_id) ? String(row.promotion_id) : row.promotion_id;
      const name = typeof row.promotion_name === 'string' ? row.promotion_name.trim() : '';
      const item = {};
      if (typeof id === 'string' && /^\d{1,32}$/.test(id)) item.promotion_id = id;
      if (name && !name.includes('\0')) item.promotion_name = name;
      if (item.promotion_id || item.promotion_name) promotions.push(item);
    }
    if (!raw.promotions.length || promotions.length) result.promotions = promotions;
  }
  return result;
}
