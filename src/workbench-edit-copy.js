import {cleanText,expandModels,fail,hasModel,listedPhoneModels,preferredSupportedModels,validateDraft,words} from './workbench-model.js';

export function editModelEvidence(supplier,sku,settings){
  const supplierText=expandModels([supplier.title,supplier.description,supplier.features,...(supplier.specifications||[])].join('\n'));
  const skuText=expandModels(sku.join('\n'));
  const candidates=new Map([...listedPhoneModels(supplierText),...listedPhoneModels(skuText),...settings.latestModels].map(name=>[words(name),name]));
  const supported=[...candidates.values()].filter(name=>hasModel(supplierText,name)&&hasModel(skuText,name));
  return {
    sourceId:supplier.sourceId,
    sourceModels:[...candidates.values()].filter(name=>hasModel(supplierText,name)),
    skuModels:[...candidates.values()].filter(name=>hasModel(skuText,name)),
    supported,
    latest:preferredSupportedModels(supported,settings),
    sku:[...sku]
  };
}

export function editTitleModels(title,evidence){
  const models=evidence.supported.filter(name=>hasModel(title,name));
  if(!evidence.latest.some(name=>models.includes(name)))throw fail('标题至少要包含一款货源和当前 SKU 共同支持的最新机型。','WORKBENCH_MODEL_REVIEW');
  return models;
}

export function emptyEditDescription(supplier,titleModels){
  if(!/\b(?:fundas?|carcasas?|estuches?|cases?)\b/i.test(supplier.title+' '+supplier.category))
    throw fail('原描述为空，且货源资料无法核实商品类型。','WORKBENCH_DESCRIPTION_REVIEW');
  return 'Funda para celular compatible con '+titleModels.join(', ')+'.';
}

export function validateEditCopy(draft,evidence,settings,rules){
  const checked=validateDraft(draft,evidence.supported,evidence.sku,settings,rules);
  const titleModels=editTitleModels(checked.title,evidence);
  if(/<\/?[a-z][^>]*>|https?:\/\//i.test(checked.title+'\n'+checked.description))
    throw fail('标题和描述须使用纯文本。','WORKBENCH_DESCRIPTION_REVIEW');
  const described=[...listedPhoneModels(checked.description),...evidence.supported.filter(name=>hasModel(checked.description,name))];
  if(described.some(name=>!titleModels.some(model=>words(model)===words(name))))
    throw fail('描述中的适配机型与标题不一致，请核对。','WORKBENCH_DESCRIPTION_REVIEW');
  return checked;
}

export function cleanEditSupplier(proof){
  return {
    sourceId:String(proof?.sourceId||''),
    title:cleanText(proof?.title,400),
    description:cleanText(proof?.description,12000),
    features:cleanText(proof?.features,4500),
    category:cleanText(proof?.category,750),
    specifications:Array.isArray(proof?.specifications)?proof.specifications.map(value=>cleanText(value,400)).filter(Boolean):[]
  };
}
