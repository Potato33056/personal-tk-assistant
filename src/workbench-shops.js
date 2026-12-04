export const workbenchShopValue=shop=>String(shop?.id??shop?.name??'');
export const workbenchShopLabel=shop=>String(shop?.nick||shop?.label||shop?.name||shop?.id||'');
export function resolveWorkbenchShop(shops,value){
  const key=String(value??'');if(!key)return null;
  const exact=shops.filter(shop=>String(shop.id)===key);
  if(exact.length===1)return exact[0];
  const matches=shops.filter(shop=>[shop.name,shop.nick,shop.label].some(name=>name&&name===key));
  return matches.length===1?matches[0]:null;
}
