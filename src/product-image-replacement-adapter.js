import {parseSellerJson} from './seller-json.js';
import {buildProductImageEditRequest,productImageChangesSaved} from './product-image-replacement-model.js';
export const PRODUCT_IMAGE_OPERATIONS=Object.freeze({
  productDetail:{method:'GET',path:'/api/v1/product/local/product/get'},productAuditDetail:{method:'GET',path:'/api/v1/product/audit/product/get'},
  productEditSchema:{method:'POST',path:'/api/v1/product/comp/get_schema_v2'},updateProductImages:{method:'POST',path:'/api/v1/product/local/product/edit'},
  imageUploadToken:{method:'GET',path:'/api/v1/multimedia/image/upload_token/get'},imageGet:{method:'GET',path:'/api/v1/multimedia/image/get'}
});
const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
const code=value=>typeof value==='number'&&Number.isFinite(value)?value:typeof value==='string'&&value.trim()!==''&&Number.isFinite(Number(value))?Number(value):null;
function responseData(response){let payload=response.payload;if(payload===undefined)try{payload=parseSellerJson(response.text);}catch{}
  return {response,payload,codes:[code(payload?.code),code(payload?.data?.code),code(payload?.base_resp?.code)].filter(value=>value!==null)};}
const verification=result=>result.response.headerChallenge||result.response.verificationRequired||result.codes.includes(10000);
const verifiedError=()=>Object.assign(new Error('请在商家后台完成人工验证后重试'),{verificationRequired:true});
const productId=value=>{if(typeof value!=='string'||!/^\d+$/.test(value)||!/[1-9]/.test(value))throw new Error('商品 ID 缺失或无效，请重新读取商品');return value;};
export function createProductImageReplacementAdapter({requestMerchant,assertScope,invalidate=async()=>{}}={}){
  const locks=new Set();
  const request=async(operation,query,body,scope)=>{await assertScope(scope);const response=await requestMerchant(operation,query,body,scope);await assertScope(scope);return responseData(response);};
  const read=async(operation,query,body,scope)=>{const result=await request(operation,query,body,scope);if(verification(result))throw verifiedError();
    if(result.response.ok===false||code(result.payload?.code)!==0)throw new Error(result.payload?.message||result.payload?.msg||'读取商品编辑数据失败');return result.payload;};
  const readDetail=async(id,scope)=>{productId(id);await assertScope(scope);const detail=await read('productDetail',{product_id:id,seller_id:scope.sellerId},undefined,scope),product=detail.data?.product;
    if(!object(product)||product.product_id!==id)throw new Error('商品详情 ID 不匹配');return {productId:id,sellerId:scope.sellerId,region:scope.region,product};};
  const readSnapshot=async(id,scope)=>{const detail=await readDetail(id,scope),schemaResponse=await read('productEditSchema',{seller_id:scope.sellerId},{schema_context:{page:3,product_id:id,get_audit_version:false},components:[],scene_param:{product_type_add_list:['ProductType_Normal']}},scope);
    const schema=schemaResponse.data?.schema_context?schemaResponse.data:schemaResponse;if(schema.schema_context?.product_id!==id)throw new Error('商品编辑表单 ID 不匹配');return {...detail,schema};};
  return {readDetail,readSnapshot,async update(id,changes,scope){
    productId(id);if(!Array.isArray(changes)||!changes.length)return {code:-1,msg:'没有需要替换的图片',outcomeUnknown:false};const key=JSON.stringify([scope.sellerId,scope.region,id]);
    if(locks.has(key))return {code:-1,msg:'该商品正在修改，请等待当前请求完成',outcomeUnknown:false};locks.add(key);let attempted=false,invalidated=false;
    const clear=async()=>{if(attempted&&!invalidated){invalidated=true;await invalidate(id,scope);}};
    try{
      const snapshot=await readSnapshot(id,scope),body=buildProductImageEditRequest(snapshot.product,snapshot.schema,changes);await assertScope(scope);
      attempted=true;const result=await request('updateProductImages',{seller_id:scope.sellerId},body,scope);await clear();
      const data=result.payload?.data,accepted=result.response.ok!==false&&code(result.payload?.code)===0&&data?.product_id===id&&typeof data.is_in_audit==='boolean'&&Array.isArray(data.sale_platform_statuses)&&data.sale_platform_statuses.length>0&&data.sale_platform_statuses.every(value=>object(value)&&code(value.code)===0);
      if(!accepted){
        const rejected=result.codes.find(value=>value!==0&&value!==10000),hasHints=object(data)&&(typeof data.product_id==='string'&&data.product_id.trim()||typeof data.is_in_audit==='boolean'||Array.isArray(data.sale_platform_statuses)&&data.sale_platform_statuses.length||data.success_tip||Array.isArray(data.tip_messages)&&data.tip_messages.length);
        const pureVerification=rejected===undefined&&!hasHints&&result.codes.includes(10000);
        if(rejected!==undefined){attempted=false;return {code:-1,msg:result.payload?.message||result.payload?.msg||'商品图片修改失败，错误码 '+rejected,outcomeUnknown:false};}
        if(verification(result)){if(pureVerification)attempted=false;return {code:-1,msg:'请在商家后台完成人工验证后核对商品图片',verificationRequired:true,outcomeUnknown:!pureVerification};}
        return {code:-1,msg:'商品修改返回结果无法完整确认，请到商家后台核验，勿直接重复提交',outcomeUnknown:true};
      }
      attempted=false;const saved={productId:id,isInAudit:data.is_in_audit,status:data.is_in_audit?'pending_review':'updated',message:typeof data.success_tip==='string'&&data.success_tip||(data.is_in_audit?'已提交审核':'更新成功'),verification:'unconfirmed'};
      // Preserve the source's distinction between accepted submission and read-back confirmation.
      try{const back=await read(data.is_in_audit?'productAuditDetail':'productDetail',{product_id:id,seller_id:scope.sellerId},undefined,scope);
        if(back.data?.product?.product_id===id&&productImageChangesSaved(back.data.product,changes))saved.verification='confirmed';else saved.verificationMessage='接口已提交，但暂未读回目标修改，请稍后刷新核验，勿重复提交';
      }catch(error){saved.verificationMessage='接口已提交，读回核验未完成：'+error.message;}
      return {code:0,data:{...saved,changes}};
    }catch(error){return {code:-1,msg:error.message||String(error),outcomeUnknown:attempted&&error.requestNotSent!==true,...(error.verificationRequired?{verificationRequired:true}:{})};}
    finally{try{await clear();}catch{}locks.delete(key);}
  }};
}

const itemKey=item=>item.groupId+':'+item.sourceId+':'+item.resultIndex;
export function createProductImageReplacementRunner({assertScope,upload,update,saveRecords=async()=>{},onProgress=()=>{},now=()=>Date.now()}={}){
  const jobs=[],items=new Map(),listeners=new Set(),recordListeners=new Set();let running=false,idle=Promise.resolve();
  const snapshot=()=>({running,items:new Map(items),queuedJobs:jobs.length});
  const publish=()=>{const value=snapshot();onProgress(value);for(const listener of listeners)listener(value);};
  const recordsFor=(job,item,status,message,verification)=>({id:itemKey(item),sellerId:job.sellerId,region:job.region,productId:job.productId,productName:job.productName,groupId:item.groupId,sourceId:item.sourceId,resultIndex:item.resultIndex,resultUrl:item.resultUrl,target:{...item.target},status,...(message?{message}:{}),...(verification?{verification}:{}),updatedAt:now()});
  const save=async records=>{if(!records.length)return;try{await saveRecords(records);}catch{}for(const listener of recordListeners)try{listener(records);}catch{}};
  const setPhase=(job,item,phase)=>{items.set(itemKey(item),{phase,productId:job.productId,target:item.target});publish();};
  const release=values=>{for(const value of values)items.delete(itemKey(value));publish();};
  const runJob=async job=>{
    const scope={sellerId:job.sellerId,region:job.region};try{await assertScope(scope);}catch(error){await save(job.items.map(item=>recordsFor(job,item,'failed',error.message)));release(job.items);return;}
    let stopped='',cursor=0;const uploaded=Array(job.items.length),failed=new Set();
    await Promise.all(Array.from({length:Math.min(2,job.items.length)},async()=>{for(;;){const index=cursor++;if(index>=job.items.length)return;const item=job.items[index];if(stopped)continue;setPhase(job,item,'uploading');
      try{uploaded[index]={item,asset:await upload({url:item.resultUrl},scope)};}catch(error){const message=error.message||String(error);if(/店铺.*切换|店铺.*不一致|账号.*切换|尚未接入/.test(message))stopped=message;failed.add(item);await save([recordsFor(job,item,'failed',message)]);release([item]);}
    }}));
    const ready=uploaded.filter(Boolean),skipped=job.items.filter(item=>!failed.has(item)&&!ready.some(value=>value.item===item));if(skipped.length){await save(skipped.map(item=>recordsFor(job,item,'failed',stopped||'替换已停止')));release(skipped);}
    if(!ready.length)return;for(const {item}of ready)setPhase(job,item,'submitting');await save(ready.map(({item})=>recordsFor(job,item,'submitting')));
    let result;try{await assertScope(scope);}catch(error){result={code:-1,msg:error.message||String(error),outcomeUnknown:false};}
    if(!result)try{result=await update(job.productId,ready.map(({item,asset})=>({kind:item.target.kind,mode:item.target.mode,index:item.target.index,...(item.target.imageId?{imageId:item.target.imageId}:{}),image:asset})),scope);}catch(error){result={code:-1,msg:error.message||String(error),outcomeUnknown:true};}
    const status=result.code===0&&result.data?result.data.status==='pending_review'?'pending_review':'updated':result.verificationRequired?'verification_required':result.outcomeUnknown?'unknown':'failed';
    const message=result.code===0?undefined:status==='unknown'?(result.msg||'提交结果未知')+'（请到商家后台核对，避免重复替换）':status==='verification_required'?(result.msg||'TikTok 要求安全验证')+'；完成验证后可重新替换':result.msg||'替换失败';
    await save(ready.map(({item})=>recordsFor(job,item,status,message,result.data?.verification)));release(ready.map(({item})=>item));
  };
  const drain=async()=>{if(running)return;running=true;publish();try{for(let job=jobs.shift();job;job=jobs.shift())try{await runJob(job);}catch(error){const remaining=job.items.filter(item=>items.has(itemKey(item)));await save(remaining.map(item=>recordsFor(job,item,'failed',error.message)));release(remaining);}}finally{running=false;publish();}};
  return {enqueue(values){let added=0;for(const job of values){productId(job.productId);if(!job.sellerId||!job.region)throw new Error('目标店铺或地区缺失，请重新选择商品');const accepted=job.items.filter(item=>!items.has(itemKey(item)));if(!accepted.length)continue;jobs.push({...job,items:accepted});for(const item of accepted)setPhase(job,item,'queued');added+=accepted.length;}
    if(added){publish();if(!running)idle=drain();}return added;},getSnapshot:snapshot,subscribe(listener){listeners.add(listener);return()=>listeners.delete(listener);},onRecords(listener){recordListeners.add(listener);return()=>recordListeners.delete(listener);},whenIdle:()=>idle};
}
