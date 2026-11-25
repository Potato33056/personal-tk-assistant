export const promotionExclusionPrefix=({sellerId,region})=>`flash-excluded:${region}:${sellerId}:`;

export function promotionExclusionSnapshot(product,excludedAt=Date.now()){
  const {id,name,image,priceRange,stock,activities,activityDetails,activityTypes,overlapping}=product;
  return {id,name,image,priceRange,stock,activities,activityDetails,activityTypes,overlapping,excludedAt};
}

// All panels mutate these keys through the worker's one scoped queue.
export function createPromotionExclusionStore(storage){
  const queues=new Map();
  return function update(context,{action,products=[],ids=[]},assertCurrent=async()=>{}){
    const prefix=promotionExclusionPrefix(context);
    const operation=(queues.get(prefix)||Promise.resolve()).catch(()=>{}).then(async()=>{
      await assertCurrent();
      if(action==='restore'){
        await storage.remove(ids.map(id=>prefix+id));
        return;
      }
      const keys=products.map(product=>prefix+product.id),current=await storage.get(keys),changes={};
      for(const product of products){
        const key=prefix+product.id,previous=current[key];
        if(action==='refresh'&&!previous)continue;
        const snapshot=promotionExclusionSnapshot(product,previous?.excludedAt||Date.now());
        if(JSON.stringify(previous)!==JSON.stringify(snapshot))changes[key]=snapshot;
      }
      await assertCurrent();
      if(Object.keys(changes).length)await storage.set(changes);
    });
    queues.set(prefix,operation);
    operation.finally(()=>{if(queues.get(prefix)===operation)queues.delete(prefix);}).catch(()=>{});
    return operation;
  };
}
