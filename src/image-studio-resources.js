// CrossBorderResources 2f69:46–82 and 249–284. Keep the six website cards and local callback distinct.
export const IMAGE_STUDIO_RESOURCE_ENTRIES=[
  {mode:'product-set',title:'AI商品套图',path:'/image-studio/product-set'},
  {mode:'a-plus',title:'A+详情页',path:'/image-studio/a-plus'},
  {mode:'style-copy',title:'爆款图复制',path:'/image-studio/style-copy'},
  {mode:'batch-set',title:'批量套图',path:'/image-studio/batch-set'},
  {mode:'six-grid',title:'AI商品六宫格',path:'/image-studio/six-grid'},
  {mode:'retouch',title:'AI商品精修',path:'/image-studio/retouch'}
];
export function imageStudioResourceMode(value){return IMAGE_STUDIO_RESOURCE_ENTRIES.find(item=>item.mode===value||item.path===value)?.mode??null;}
export function openImageStudioResource(value,onOpen){
  const mode=imageStudioResourceMode(value);
  if(!mode||typeof onOpen!=='function')return false;
  onOpen(mode);return true;
}
