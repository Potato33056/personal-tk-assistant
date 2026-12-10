import {buildProductEditRequest} from './product-image-replacement-model.js';

export function buildTitleEditRequest(product,schema,title){
  if(typeof title!=='string')throw new Error('无法修改商品标题：请输入新标题');
  try{
    return buildProductEditRequest(product,schema,[],title);
  }catch(error){
    if(error.message.startsWith('无法修改商品图片：'))error.message=error.message.replace('无法修改商品图片：','无法修改商品标题：');
    throw error;
  }
}
